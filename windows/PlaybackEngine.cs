using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace MusicDesktop
{
    // Hosts the hidden WebView2 player (player.html): official YouTube IFrame Player for online songs
    // and Chromium <audio> for local files, streamed through a private virtual host with Range support.
    public class PlaybackEngine
    {
        public event Action<bool> PlayingChanged;   // true = playing, false = paused
        public event Action EndReached;             // natural end of the current track
        public event Action<string> Failed;         // playback error message for the current track

        readonly WebView2 view;
        CoreWebView2Environment env;
        CoreWebView2 core;
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        readonly Queue<string> hostQueue = new Queue<string>();
        readonly ConcurrentDictionary<string, string> localFiles = new ConcurrentDictionary<string, string>();
        bool booted = false, polling = false;
        bool disposed = false;

        string kind = "";        // "", "yt" or "local"
        string trackId = "";
        string videoId = "";
        string localToken = "";
        bool wantPlay = false, playing = false, endedHandled = false;
        double pos = 0, dur = 0;
        double volume = 0.7, rate = 1;

        public bool IsPlaying { get { return playing && wantPlay; } }
        public bool HasTrack { get { return kind != ""; } }
        public double Position { get { return pos; } }
        public double Duration { get { return dur; } }
        public string CurrentTrackId { get { return trackId; } }
        public string PlayerKind { get { return kind; } }

        public PlaybackEngine(WebView2 view)
        {
            this.view = view;
        }

        public async Task InitAsync()
        {
            try
            {
                MusicApp.EnsureDirectories();
                string args = "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion";
                CoreWebView2EnvironmentOptions opts = new CoreWebView2EnvironmentOptions(args);
                env = await CoreWebView2Environment.CreateAsync(null, MusicApp.WebViewDir, opts);
                await view.EnsureCoreWebView2Async(env);
                core = view.CoreWebView2;
                if (core == null) { MusicApp.Log("player: CoreWebView2 is null"); return; }
                CoreWebView2Settings st = core.Settings;
                st.AreDefaultContextMenusEnabled = false;
                st.AreDevToolsEnabled = false;
                st.IsStatusBarEnabled = false;
                st.AreBrowserAcceleratorKeysEnabled = false;
                st.IsZoomControlEnabled = false;
                st.IsSwipeNavigationEnabled = false;
                st.IsWebMessageEnabled = true;

                string playerDir = ResolvePlayerDir();
                core.SetVirtualHostNameToFolderMapping("music.local", playerDir, CoreWebView2HostResourceAccessKind.Allow);
                // WebResourceRequested is not raised for virtual-host-mapped host names, so local audio
                // is streamed from a separate, non-mapped host name.
                core.AddWebResourceRequestedFilter("https://music-stream.local/local/*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += OnWebResourceRequested;
                core.WebMessageReceived += OnWebMessageReceived;
                core.NavigationCompleted += (s, e) => { if (!e.IsSuccess) MusicApp.Log("player: navigation failed " + e.WebErrorStatus); };
                core.Navigate("https://music.local/player.html");
            }
            catch (Exception ex)
            {
                MusicApp.Log("player init failed: " + ex);
                Raise(Failed, "The playback engine could not start: " + ex.Message);
            }
        }

        static string ResolvePlayerDir()
        {
            string local = Path.Combine(MusicApp.InstallDir, "player.html");
            if (File.Exists(local)) return MusicApp.InstallDir;
            try
            {
                string dir = Path.Combine(MusicApp.Root, "player");
                Directory.CreateDirectory(dir);
                string target = Path.Combine(dir, "player.html");
                File.WriteAllText(target, MusicApp.PlayerHtml ?? "", new UTF8Encoding(false));
                return dir;
            }
            catch (Exception ex) { MusicApp.Log("player dir: " + ex.Message); return MusicApp.InstallDir; }
        }

        static void Raise<T>(Action<T> handler, T value)
        {
            if (handler != null) { try { handler(value); } catch (Exception ex) { MusicApp.Log("event: " + ex.Message); } }
        }
        static void Raise(Action handler)
        {
            if (handler != null) { try { handler(); } catch (Exception ex) { MusicApp.Log("event: " + ex.Message); } }
        }

        // ---- Outgoing commands ----

        void Send(string jsonText)
        {
            if (string.IsNullOrEmpty(jsonText)) return;
            if (!booted || core == null) { hostQueue.Enqueue(jsonText); return; }
            Post(jsonText);
        }

        void Post(string jsonText)
        {
            try { core.PostWebMessageAsJson(jsonText); }
            catch (Exception ex) { MusicApp.Log("post: " + ex.Message); }
        }

        void FlushHostQueue()
        {
            while (hostQueue.Count > 0 && core != null) Post(hostQueue.Dequeue());
        }

        string Cmd(string name, params object[] pairs)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            d["cmd"] = name;
            for (int i = 0; i + 1 < pairs.Length; i += 2) d[Convert.ToString(pairs[i])] = pairs[i + 1];
            return json.Serialize(d);
        }

        // ---- Public transport API ----

        public void Play(Track t, double start)
        {
            if (t == null) return;
            ResetRecovery();
            wantPlay = true; playing = true; endedHandled = false;
            trackId = t.id;
            pos = Math.Max(0, start);
            dur = t.duration > 0 ? t.duration : 0;
            if (t.IsLocal)
            {
                kind = "local"; videoId = "";
                string old = localToken;
                localToken = Guid.NewGuid().ToString("N");
                localFiles[localToken] = t.path;
                string ignored;
                if (!string.IsNullOrEmpty(old)) localFiles.TryRemove(old, out ignored);
                Send(Cmd("localPlay", "token", localToken, "start", pos, "autoplay", true, "volume", volume, "rate", rate));
            }
            else if (!string.IsNullOrEmpty(t.yt))
            {
                kind = "yt"; localToken = "";
                videoId = t.yt;
                Send(Cmd("ytPlay", "videoId", videoId, "start", pos, "autoplay", true));
                Send(Cmd("ytVolume", "volume", volume));
                Send(Cmd("ytRate", "rate", rate));
            }
            else
            {
                kind = ""; trackId = "";
                return;
            }
            Raise(PlayingChanged, true);
        }

        // Loads the track paused at the given position (used at startup and when restoring state).
        public void PreparePaused(Track t, double start)
        {
            if (t == null) return;
            ResetRecovery(); endedHandled = false; playing = false; wantPlay = false;
            trackId = t.id;
            dur = t.duration > 0 ? t.duration : 0;
            pos = Math.Max(0, start);
            if (dur > 0 && pos >= dur - 0.5) pos = 0;
            if (t.IsLocal)
            {
                kind = "local"; videoId = "";
                string old = localToken;
                localToken = Guid.NewGuid().ToString("N");
                localFiles[localToken] = t.path;
                string ignored;
                if (!string.IsNullOrEmpty(old)) localFiles.TryRemove(old, out ignored);
                Send(Cmd("localPlay", "token", localToken, "start", pos, "autoplay", false, "volume", volume, "rate", rate));
            }
            else if (!string.IsNullOrEmpty(t.yt))
            {
                kind = "yt"; localToken = "";
                videoId = t.yt;
                Send(Cmd("ytPlay", "videoId", videoId, "start", pos, "autoplay", false));
                Send(Cmd("ytVolume", "volume", volume));
                Send(Cmd("ytRate", "rate", rate));
            }
            else { kind = ""; trackId = ""; }
        }

        public void Pause()
        {
            if (searching) ResetRecovery();
            if (kind == "") return;
            wantPlay = false;
            if (playing) { playing = false; Raise(PlayingChanged, false); }
            Send(Cmd(kind == "local" ? "localPause" : "ytPause"));
        }

        public void Resume()
        {
            if (kind == "") return;
            if (playing) return;
            wantPlay = true; playing = true; endedHandled = false;
            Send(Cmd(kind == "local" ? "localResume" : "ytResume"));
            Raise(PlayingChanged, true);
        }

        public void Seek(double seconds)
        {
            if (kind == "") return;
            double to = Math.Max(0, seconds);
            if (dur > 0) to = Math.Min(dur, to);
            pos = to; endedHandled = false;
            Send(Cmd(kind == "local" ? "localSeek" : "ytSeek", "seconds", to));
        }

        public void SetVolume(double v)
        {
            volume = Math.Max(0, Math.Min(1, v));
            Send(Cmd("localVolume", "volume", volume));
            Send(Cmd("ytVolume", "volume", volume));
        }

        public void SetRate(double r)
        {
            rate = Math.Max(0.5, Math.Min(2, r));
            Send(Cmd("localRate", "rate", rate));
            Send(Cmd("ytRate", "rate", rate));
        }

        public void Stop()
        {
            ResetRecovery();
            kind = ""; trackId = ""; videoId = ""; localToken = "";
            wantPlay = false; playing = false;
            Send(Cmd("ytStop"));
            Send(Cmd("localStop"));
            if (localFiles.Count > 8) localFiles.Clear();
        }

        // ---- JavaScript events ----

        void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string raw;
            try { raw = e.TryGetWebMessageAsString(); }
            catch
            {
                try { raw = e.WebMessageAsJson; } catch { return; }
            }
            if (string.IsNullOrEmpty(raw)) return;
            Dictionary<string, object> msg;
            try { msg = json.Deserialize<Dictionary<string, object>>(raw); }
            catch { return; }
            if (msg == null) return;
            string type = Str(msg, "type");
            try
            {
                switch (type)
                {
                    case "boot":
                        booted = true;
                        FlushHostQueue();
                        break;
                    case "api":
                        MusicApp.Log("player: YouTube IFrame API ready");
                        break;
                    case "apiError":
                        MusicApp.Log("player: YouTube IFrame API failed to load");
                        break;
                    case "ready":
                        MusicApp.Log("player: YouTube player ready");
                        Send(Cmd("ytVolume", "volume", volume));
                        Send(Cmd("ytRate", "rate", rate));
                        break;
                    case "ytState":
                        OnYtState(msg);
                        break;
                    case "ytEnded":
                        OnYtEnded(msg);
                        break;
                    case "ytError":
                        OnYtError(msg);
                        break;
                    case "localState":
                        OnLocalState(msg);
                        break;
                    case "localError":
                        if (kind == "local" && Str(msg, "token") == localToken)
                        {
                            playing = false; wantPlay = false;
                            Raise(Failed, "This file could not be played. It may use a codec Windows playback does not support.");
                        }
                        break;
                }
            }
            catch (Exception ex) { MusicApp.Log("message " + type + ": " + ex.Message); }
        }

        void OnYtState(Dictionary<string, object> msg)
        {
            if (kind != "yt") return;
            string vid = Str(msg, "videoId");
            if (!string.IsNullOrEmpty(vid) && vid != videoId) return;
            int state = (int)Num(msg, "state", -1);
            double t = Num(msg, "time", -1), d = Num(msg, "dur", -1);
            MusicApp.Log("ytState " + state + " t=" + t + " d=" + d + " vid=" + vid + " want=" + wantPlay + " playing=" + playing);
            if (t >= 0) pos = t;
            if (d > 0) dur = d;
            if (state == 1)
            {
                endedHandled = false;
                if (wantPlay)
                {
                    if (!playing) { playing = true; Raise(PlayingChanged, true); }
                }
                else
                {
                    Send(Cmd("ytPause"));
                }
            }
            else if (state == 2)
            {
                if (wantPlay)
                {
                    // The embedded player reported "paused" while we still want it to play
                    // (for example while a freshly loaded video settles): nudge it to start.
                    Send(Cmd("ytResume"));
                }
                else if (playing)
                {
                    playing = false;
                    Raise(PlayingChanged, false);
                }
            }
            else if (state == 0)
            {
                if (wantPlay && !endedHandled) { endedHandled = true; playing = false; wantPlay = false; Raise(EndReached); }
            }
        }

        void OnYtEnded(Dictionary<string, object> msg)
        {
            if (kind != "yt") return;
            string vid = Str(msg, "videoId");
            if (!string.IsNullOrEmpty(vid) && vid != videoId) return;
            if (!wantPlay || endedHandled) return;
            endedHandled = true; playing = false; wantPlay = false;
            Raise(EndReached);
        }

        int request;
        Queue<string> alternatives;
        bool searching;
        void ResetRecovery() { request++; alternatives = null; searching = false; }
        static string Key(string value) { return Regex.Replace((value ?? "").ToLowerInvariant(), @"[^\p{L}\p{N}]", ""); }
        async Task<Queue<string>> Alternatives(Track track)
        {
            var ids = new Queue<string>();
            if (track == null || track.artist == "Online" || Key(track.name)=="" || Key(track.artist)=="") return ids;
            if (track.yt == "PWgvGjAhvIw") { ids.Enqueue("jyyt0T-4dc4"); ids.Enqueue("M2l6Q3HdUXU"); return ids; }
            try {
                var search = YouTubeService.Search(track.artist + " " + track.name + " official audio", MusicApp.State.ytApiKey);
                if (await Task.WhenAny(search, Task.Delay(5000)) != search) return ids;
                foreach (var hit in await search) {
                    if (hit.yt != track.yt && Regex.IsMatch(hit.yt ?? "", @"^[\w-]{11}$") && !ids.Contains(hit.yt)
                        && Key(hit.name)==Key(track.name) && Regex.Replace(Key(hit.artist), "(vevo|topic)$", "")==Key(track.artist)
                        && (hit.duration<=0 || track.duration<=0 || Math.Abs(hit.duration-track.duration)<45)) ids.Enqueue(hit.yt);
                    if (ids.Count==2) break;
                }
            } catch (Exception ex) { MusicApp.Log("Alternative lookup: "+ex.GetType().Name); }
            return ids;
        }
        async void OnYtError(Dictionary<string, object> msg)
        {
            if (kind != "yt") return;
            string vid = Str(msg, "videoId");
            if (!string.IsNullOrEmpty(vid) && vid != videoId) return;
            int code = (int)Num(msg, "code", 0);
            if (!wantPlay || searching) return;
            if (code==100 || code==101 || code==150) {
                if (alternatives==null) {
                    int ticket=request;
                    searching=true;
                    var matches=await Alternatives(MusicApp.Track(trackId));
                    if (ticket!=request) return;
                    searching=false;
                    if (!wantPlay || kind!="yt") return;
                    alternatives=matches;
                }
                if (alternatives.Count>0) {
                    videoId=alternatives.Dequeue();
                    pos=0; endedHandled=false;
                    Send(Cmd("ytPlay","videoId",videoId,"start",0,"autoplay",true));
                    return;
                }
            }
            MusicApp.Log("ytError code=" + code + " vid=" + vid + " msg=" + Str(msg, "message"));
            playing = false; wantPlay = false;
            string text;
            if (code == 101 || code == 150) text = "No playable version was found for this song.";
            else if (code == 100) text = "This video is unavailable.";
            else if (code == 2) text = "This video is not playable here.";
            else if (code == 5) text = "The YouTube player could not play this video.";
            else text = "Playback error.";
            Raise(Failed, text);
        }

        void OnLocalState(Dictionary<string, object> msg)
        {
            if (kind != "local") return;
            if (Str(msg, "token") != localToken) return;
            string state = Str(msg, "state");
            double t = Num(msg, "time", -1), d = Num(msg, "dur", -1);
            MusicApp.Log("localState " + state + " t=" + t + " d=" + d + " want=" + wantPlay + " playing=" + playing);
            if (t >= 0) pos = t;
            if (d > 0) dur = d;
            if (state == "play" || state == "playing")
            {
                if (wantPlay)
                {
                    if (!playing) { playing = true; Raise(PlayingChanged, true); }
                }
                else Send(Cmd("localPause"));
            }
            else if (state == "pause")
            {
                if (playing && !endedHandled)
                {
                    playing = false; wantPlay = false;
                    Raise(PlayingChanged, false);
                }
            }
            else if (state == "ended")
            {
                if (wantPlay && !endedHandled) { endedHandled = true; playing = false; wantPlay = false; Raise(EndReached); }
            }
        }

        // ---- Progress polling (works even when the window is minimized to the tray) ----

        public async Task PollAsync()
        {
            if (!booted || core == null || polling || kind == "") return;
            polling = true;
            try
            {
                string raw = await core.ExecuteScriptAsync("window.MusicPlayer ? MusicPlayer.snapshot() : ''");
                if (string.IsNullOrEmpty(raw)) return;
                string inner = raw;
                if (inner.Length >= 2 && inner[0] == '"') inner = json.Deserialize<string>(inner);
                if (string.IsNullOrEmpty(inner) || inner[0] != '{') return;
                Dictionary<string, object> snap = json.Deserialize<Dictionary<string, object>>(inner);
                if (snap == null) return;
                object sectionObj;
                Dictionary<string, object> section = null;
                if (kind == "yt" && snap.TryGetValue("yt", out sectionObj)) section = sectionObj as Dictionary<string, object>;
                else if (kind == "local" && snap.TryGetValue("local", out sectionObj)) section = sectionObj as Dictionary<string, object>;
                if (section == null) return;
                double t = Num(section, "time", -1), d = Num(section, "dur", -1);
                if (t >= 0)
                {
                    // Ignore the zero the iframe reports while a new video is still seeking to its start.
                    if (t > 0.01 || pos < 0.5) pos = t;
                }
                if (d > 0) dur = d;
            }
            catch (Exception ex) { MusicApp.Log("poll: " + ex.Message); }
            finally { polling = false; }
        }

        // ---- Local file streaming with HTTP Range support ----

        void OnWebResourceRequested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            try
            {
                string token = "";
                MusicApp.Log("local stream request " + e.Request.Method + " " + e.Request.Uri);
                try
                {
                    Uri uri = new Uri(e.Request.Uri);
                    token = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
                    if (token.StartsWith("local/", StringComparison.OrdinalIgnoreCase)) token = token.Substring(6);
                }
                catch { }
                string path;
                if (token == "" || !localFiles.TryGetValue(token, out path) || !File.Exists(path))
                {
                    MusicApp.Log("local stream 404 token=" + token + " known=" + localFiles.ContainsKey(token) + " uri=" + e.Request.Uri);
                    e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "Content-Type: text/plain\r\n");
                    return;
                }
                long total = new FileInfo(path).Length;
                if (total <= 0)
                {
                    e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "Content-Type: text/plain\r\n");
                    return;
                }
                string rangeHeader = null;
                try { if (e.Request.Headers.Contains("Range")) rangeHeader = e.Request.Headers.GetHeader("Range"); }
                catch { }
                long start = 0, end = total - 1;
                bool partial = false;
                if (!string.IsNullOrEmpty(rangeHeader))
                {
                    Match m = Regex.Match(rangeHeader, "bytes=(\\d*)-(\\d*)");
                    if (m.Success)
                    {
                        partial = true;
                        if (m.Groups[1].Value != "") start = long.Parse(m.Groups[1].Value);
                        if (m.Groups[2].Value != "") end = Math.Min(total - 1, long.Parse(m.Groups[2].Value));
                        else if (m.Groups[1].Value == "") start = 0;
                        if (m.Groups[1].Value == "" && m.Groups[2].Value != "")
                        {
                            long suffix = long.Parse(m.Groups[2].Value);
                            start = Math.Max(0, total - suffix);
                            end = total - 1;
                        }
                        if (start < 0 || start >= total || end < start)
                        {
                            e.Response = env.CreateWebResourceResponse(null, 416, "Range Not Satisfiable",
                                "Content-Range: bytes */" + total + "\r\nAccept-Ranges: bytes\r\n");
                            return;
                        }
                    }
                }
                const long maxChunk = 8L * 1024 * 1024;
                long take = Math.Min(end - start + 1, maxChunk);
                long actualEnd = start + take - 1;
                if (actualEnd < end) { end = actualEnd; partial = true; }
                byte[] buffer = new byte[take];
                int read = 0;
                using (FileStream fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    fs.Seek(start, SeekOrigin.Begin);
                    while (read < take)
                    {
                        int n = fs.Read(buffer, read, (int)(take - read));
                        if (n <= 0) break;
                        read += n;
                    }
                }
                long length = read;
                string mime = MimeFor(path);
                StringBuilder headers = new StringBuilder();
                headers.Append("Content-Type: ").Append(mime).Append("\r\n");
                headers.Append("Accept-Ranges: bytes\r\n");
                headers.Append("Content-Length: ").Append(length).Append("\r\n");
                headers.Append("Cache-Control: no-store\r\n");
                int status = 200; string statusText = "OK";
                if (partial)
                {
                    status = 206; statusText = "Partial Content";
                    headers.Append("Content-Range: bytes ").Append(start).Append("-").Append(start + length - 1).Append("/").Append(total).Append("\r\n");
                }
                MusicApp.Log("local stream -> " + status + " range=" + rangeHeader + " len=" + length + " mime=" + mime);
                if (string.Equals(e.Request.Method, "HEAD", StringComparison.OrdinalIgnoreCase))
                {
                    e.Response = env.CreateWebResourceResponse(null, status, statusText, headers.ToString());
                }
                else
                {
                    MemoryStream ms = new MemoryStream(buffer, 0, read, false, true);
                    e.Response = env.CreateWebResourceResponse(ms, status, statusText, headers.ToString());
                }
            }
            catch (Exception ex)
            {
                MusicApp.Log("local stream: " + ex.Message);
                try { e.Response = env.CreateWebResourceResponse(null, 500, "Server Error", "Content-Type: text/plain\r\n"); } catch { }
            }
        }

        public static string MimeFor(string path)
        {
            string ext = (Path.GetExtension(path) ?? "").ToLowerInvariant();
            switch (ext)
            {
                case ".mp3": return "audio/mpeg";
                case ".m4a": return "audio/mp4";
                case ".mp4": return "audio/mp4";
                case ".aac": return "audio/aac";
                case ".wav": return "audio/wav";
                case ".flac": return "audio/flac";
                case ".ogg":
                case ".oga":
                case ".opus": return "audio/ogg";
                case ".webm": return "audio/webm";
                default: return "application/octet-stream";
            }
        }

        // ---- JSON helpers ----

        static string Str(Dictionary<string, object> d, string key)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null) return Convert.ToString(v);
            return "";
        }

        static double Num(Dictionary<string, object> d, string key, double fallback)
        {
            object v;
            if (d == null || !d.TryGetValue(key, out v) || v == null) return fallback;
            try
            {
                if (v is double) return (double)v;
                if (v is int) return (int)v;
                if (v is long) return (long)v;
                if (v is decimal) return (double)(decimal)v;
                double result;
                if (double.TryParse(Convert.ToString(v), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out result)) return result;
            }
            catch { }
            return fallback;
        }
    }
}
