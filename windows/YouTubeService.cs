using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace MusicDesktop
{
    public class SearchException : Exception
    {
        public string Code { get; private set; }
        public SearchException(string code, string message) : base(message) { Code = code; }
    }

    // Online song search: optional official Data API v3 key, free keyless search through public
    // Piped/Invidious mirrors (metadata only), and oEmbed for pasted YouTube links.
    // Playback always happens in the official embedded YouTube IFrame Player (player.html).
    public static class YouTubeService
    {
        public static readonly Regex YtId = new Regex("^[A-Za-z0-9_-]{11}$", RegexOptions.Compiled);
        static readonly HttpClient http = CreateClient();
        static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        static HttpClient CreateClient()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;
            ServicePointManager.DefaultConnectionLimit = 16;
            HttpClient c = new HttpClient();
            c.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) MusicDesktop/2.0");
            c.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            return c;
        }

        // ---- DTOs for the public JSON APIs ----

        public class PipedItem
        {
            public string url { get; set; }
            public string title { get; set; }
            public string uploaderName { get; set; }
            public double duration { get; set; }
            public string type { get; set; }
            public bool isShort { get; set; }
        }
        public class PipedResponse
        {
            public List<PipedItem> items { get; set; }
        }
        public class InvidiousItem
        {
            public string type { get; set; }
            public string videoId { get; set; }
            public string title { get; set; }
            public string author { get; set; }
            public double lengthSeconds { get; set; }
            public bool liveNow { get; set; }
            public bool isUpcoming { get; set; }
            public bool isShort { get; set; }
        }
        public class OEmbedInfo
        {
            public string title { get; set; }
            public string author_name { get; set; }
            public string thumbnail_url { get; set; }
        }
        public class ApiError
        {
            public List<ApiErrorItem> errors { get; set; }
        }
        public class ApiErrorItem { public string reason { get; set; } }
        public class ApiErrorEnvelope { public ApiError error { get; set; } }

        class OfficialSearchResponse
        {
            public List<OfficialSearchItem> items { get; set; }
        }
        class OfficialSearchItem
        {
            public OfficialId id { get; set; }
            public OfficialSnippet snippet { get; set; }
        }
        class OfficialId { public string videoId { get; set; } }
        class OfficialSnippet
        {
            public string title { get; set; }
            public string channelTitle { get; set; }
            public string videoOwnerChannelTitle { get; set; }
            public string liveBroadcastContent { get; set; }
            public OfficialThumbs thumbnails { get; set; }
        }
        class OfficialThumbs
        {
            public OfficialThumb medium { get; set; }
            public OfficialThumb high { get; set; }
            public OfficialThumb @default { get; set; }
        }
        class OfficialThumb { public string url { get; set; } }

        class OfficialVideosResponse { public List<OfficialVideo> items { get; set; } }
        class OfficialVideo
        {
            public string id { get; set; }
            public OfficialSnippet snippet { get; set; }
            public OfficialContentDetails contentDetails { get; set; }
            public OfficialStatus status { get; set; }
        }
        class OfficialContentDetails { public string duration { get; set; } }
        class OfficialStatus { public bool? embeddable { get; set; } }

        // ---- Parsing helpers ----

        public static int ParseDuration(string iso)
        {
            if (string.IsNullOrEmpty(iso)) return 0;
            Match m = Regex.Match(iso, "^P(?:(\\d+)D)?(?:T(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+(?:\\.\\d+)?)S)?)?$");
            if (!m.Success) return 0;
            return (int)Math.Round(Num(m.Groups[1].Value) * 86400 + Num(m.Groups[2].Value) * 3600 + Num(m.Groups[3].Value) * 60 + Num(m.Groups[4].Value));
        }

        static double Num(string s)
        {
            double v;
            return double.TryParse(s, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out v) ? v : 0;
        }

        public static string CleanTitle(string raw)
        {
            string title = Regex.Replace(raw ?? "", "\\s+", " ").Trim();
            title = Regex.Replace(title,
                "\\s*[([][^)\\]]*(?:official|lyrics?|audio|video|visuali[sz]er|m/v|hd|4k|remaster(?:ed)?|explicit|clean|full song|color coded|performance)[^)\\]]*[)\\]]",
                " ", RegexOptions.IgnoreCase);
            return Regex.Replace(title, "\\s+", " ").Trim();
        }

        // "Artist - Title (Official Video)" -> artist/title; otherwise the channel is the artist.
        public static void TitleParts(string rawTitle, string channel, string ownerChannel, out string artist, out string title)
        {
            string raw = Regex.Replace(rawTitle ?? "", "\\s+", " ").Trim();
            artist = Regex.Replace((ownerChannel ?? channel ?? "").Trim(), "\\s+-\\s+Topic$", "", RegexOptions.IgnoreCase).Trim();
            if (artist == "") artist = "Unknown artist";
            title = raw;
            Match dash = Regex.Match(raw, "^(.{1,60}?)\\s+[-–—]\\s+(.+)$");
            if (dash.Success)
            {
                artist = dash.Groups[1].Value.Trim();
                title = dash.Groups[2].Value.Trim();
            }
            title = CleanTitle(title);
            if (title == "") title = raw != "" ? raw : "Untitled track";
            if (artist == "") artist = "Unknown artist";
        }

        public static string VideoFromLink(string text)
        {
            string value = (text ?? "").Trim();
            if (value == "") return null;
            if (!Regex.IsMatch(value, "^https?://", RegexOptions.IgnoreCase)) value = "https://" + value;
            Uri uri;
            if (!Uri.TryCreate(value, UriKind.Absolute, out uri)) return null;
            string host = uri.Host.ToLowerInvariant();
            if (!Regex.IsMatch(host, "(^|\\.)(youtube\\.com|youtube-nocookie\\.com|youtu\\.be)$")) return null;
            string id = "";
            string path = uri.AbsolutePath;
            if (host == "youtu.be" || host.EndsWith(".youtu.be"))
            {
                Match m = Regex.Match(path, "^/([A-Za-z0-9_-]{11})(?:/|$)");
                id = m.Success ? m.Groups[1].Value : "";
            }
            else if (Regex.IsMatch(path, "^/watch/?$"))
            {
                id = QueryValue(uri.Query, "v");
            }
            else
            {
                Match m = Regex.Match(path, "^/(?:shorts|embed|live|v)/([A-Za-z0-9_-]{11})(?:/|$)");
                id = m.Success ? m.Groups[1].Value : "";
            }
            return YtId.IsMatch(id ?? "") ? id : null;
        }

        static string QueryValue(string query, string key)
        {
            foreach (string pair in (query ?? "").TrimStart('?').Split('&'))
            {
                int eq = pair.IndexOf('=');
                if (eq <= 0) continue;
                if (pair.Substring(0, eq) == key) return Uri.UnescapeDataString(pair.Substring(eq + 1).Replace('+', ' '));
            }
            return "";
        }

        // ---- Official Data API v3 (optional user key) ----

        static string OfficialSearchUrl(string term, string key, int limit)
        {
            return "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&videoSyndicated=true&maxResults=" + limit
                + "&q=" + Uri.EscapeDataString(term) + "&key=" + Uri.EscapeDataString(key);
        }

        static string OfficialVideosUrl(IEnumerable<string> ids, string key)
        {
            return "https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,snippet&id=" + string.Join(",", ids)
                + "&key=" + Uri.EscapeDataString(key);
        }

        public static async Task<List<Track>> OfficialSearch(string term, string key)
        {
            HttpResponseMessage r;
            try { r = await http.GetAsync(OfficialSearchUrl(term, key, 15)).ConfigureAwait(false); }
            catch { throw new SearchException("network", "Could not reach the search service"); }
            string body = await r.Content.ReadAsStringAsync().ConfigureAwait(false);
            if (!r.IsSuccessStatusCode)
            {
                string reason = "";
                try
                {
                    ApiErrorEnvelope env = json.Deserialize<ApiErrorEnvelope>(body);
                    if (env != null && env.error != null && env.error.errors != null && env.error.errors.Count > 0)
                        reason = env.error.errors[0].reason ?? "";
                }
                catch { }
                if (Regex.IsMatch(reason, "quota|rateLimit|dailyLimit", RegexOptions.IgnoreCase) || (int)r.StatusCode == 429)
                    throw new SearchException("rate_limit", "The free daily search limit is used up for now.");
                if (reason != "" || (int)r.StatusCode == 400 || (int)r.StatusCode == 403)
                    throw new SearchException("bad_key", "The search API key was rejected.");
                throw new SearchException("error", "Song search failed.");
            }
            OfficialSearchResponse data = null;
            try { data = json.Deserialize<OfficialSearchResponse>(body); } catch { }
            OfficialVideosResponse dataVideos = null;
            List<string> ids = new List<string>();
            if (data != null && data.items != null)
                foreach (OfficialSearchItem item in data.items)
                    if (item != null && item.id != null && !string.IsNullOrEmpty(item.id.videoId) && ids.Count < 15) ids.Add(item.id.videoId);
            if (ids.Count > 0)
            {
                try
                {
                    HttpResponseMessage vr = await http.GetAsync(OfficialVideosUrl(ids, key)).ConfigureAwait(false);
                    if (vr.IsSuccessStatusCode)
                    {
                        string vb = await vr.Content.ReadAsStringAsync().ConfigureAwait(false);
                        OfficialVideosResponse vd = json.Deserialize<OfficialVideosResponse>(vb);
                        if (vd != null && vd.items != null && vd.items.Count > 0) dataVideos = vd;
                    }
                }
                catch { }
            }
            return NormalizeOfficial(data, dataVideos);
        }

        static List<Track> NormalizeOfficial(OfficialSearchResponse search, OfficialVideosResponse videos)
        {
            Dictionary<string, int> durations = new Dictionary<string, int>();
            Dictionary<string, bool> embeddable = new Dictionary<string, bool>();
            Dictionary<string, string> titles = new Dictionary<string, string>();
            Dictionary<string, string> channels = new Dictionary<string, string>();
            if (videos != null && videos.items != null)
            {
                foreach (OfficialVideo v in videos.items)
                {
                    if (v == null || string.IsNullOrEmpty(v.id)) continue;
                    durations[v.id] = ParseDuration(v.contentDetails != null ? v.contentDetails.duration : "");
                    embeddable[v.id] = !(v.status != null && v.status.embeddable == false);
                    titles[v.id] = v.snippet != null ? (v.snippet.title ?? "") : "";
                    channels[v.id] = v.snippet != null ? (v.snippet.channelTitle ?? "") : "";
                }
            }
            List<Track> output = new List<Track>();
            HashSet<string> seen = new HashSet<string>();
            if (search == null || search.items == null) return output;
            foreach (OfficialSearchItem item in search.items)
            {
                if (item == null) continue;
                string vid = item.id != null ? (item.id.videoId ?? "") : "";
                if (!YtId.IsMatch(vid) || !seen.Add(vid)) continue;
                OfficialSnippet sn = item.snippet ?? new OfficialSnippet();
                if (!string.IsNullOrEmpty(sn.liveBroadcastContent) && sn.liveBroadcastContent != "none") continue;
                int duration = 0;
                if (videos != null)
                {
                    if (!durations.ContainsKey(vid) || !embeddable[vid]) continue;
                    duration = durations[vid];
                    if (duration > 0 && (duration < 45 || duration > 15 * 60)) continue;
                }
                string artist, title;
                TitleParts(sn.title ?? (titles.ContainsKey(vid) ? titles[vid] : ""), sn.channelTitle, sn.videoOwnerChannelTitle, out artist, out title);
                string image = "";
                string thumb = sn.thumbnails != null
                    ? ((sn.thumbnails.medium != null ? sn.thumbnails.medium.url : null)
                        ?? (sn.thumbnails.high != null ? sn.thumbnails.high.url : null)
                        ?? (sn.thumbnails.@default != null ? sn.thumbnails.@default.url : null))
                    : null;
                if (!string.IsNullOrEmpty(thumb) && Regex.IsMatch(thumb, "^https://[^/]*ytimg\\.com/", RegexOptions.IgnoreCase)) image = thumb;
                if (image == "") image = "https://i.ytimg.com/vi/" + vid + "/mqdefault.jpg";
                output.Add(MusicApp.MakeOnlineTrack(vid, title, artist, image, duration));
            }
            return output;
        }

        // ---- Keyless search via public mirrors ----

        public class KeylessSource
        {
            public string kind;
            public string url;
            public KeylessSource(string kind, string url) { this.kind = kind; this.url = url; }
        }

        public static readonly KeylessSource[] KeylessSources = new[]
        {
            new KeylessSource("piped", "https://api.piped.private.coffee"),
            new KeylessSource("piped", "https://pipedapi.ducks.party"),
            new KeylessSource("invidious", "https://invidious.f5.si"),
            new KeylessSource("invidious", "https://yt.chocolatemoo53.com"),
            new KeylessSource("piped", "https://pipedapi.kavin.rocks"),
            new KeylessSource("piped", "https://pipedapi.leptons.xyz"),
            new KeylessSource("piped", "https://pipedapi.reallyaweso.me"),
            new KeylessSource("piped", "https://api.piped.yt")
        };

        public static string KeylessUrl(KeylessSource source, string term)
        {
            string q = Uri.EscapeDataString((term ?? "").Trim());
            return source.kind == "invidious"
                ? source.url + "/api/v1/search?q=" + q + "&type=video&sort_by=relevance"
                : source.url + "/search?q=" + q + "&filter=videos";
        }

        public static List<Track> NormalizeKeyless(KeylessSource source, string body)
        {
            List<Track> output = new List<Track>();
            HashSet<string> seen = new HashSet<string>();
            if (source.kind == "invidious")
            {
                List<InvidiousItem> raw = null;
                try { raw = json.Deserialize<List<InvidiousItem>>(body); } catch { }
                if (raw == null) throw new FormatException("unexpected search response");
                foreach (InvidiousItem item in raw)
                {
                    if (output.Count >= 15) break;
                    if (item == null) continue;
                    if (item.type != "video" || item.liveNow || item.isUpcoming || item.isShort) continue;
                    string vid = item.videoId ?? "";
                    int duration = (int)Math.Round(item.lengthSeconds);
                    if (duration > 0 && (duration < 45 || duration > 15 * 60)) continue;
                    if (!YtId.IsMatch(vid) || !seen.Add(vid)) continue;
                    string artist, title;
                    TitleParts(item.title, item.author, item.author, out artist, out title);
                    output.Add(MusicApp.MakeOnlineTrack(vid, title, artist, "https://i.ytimg.com/vi/" + vid + "/mqdefault.jpg", duration));
                }
            }
            else
            {
                PipedResponse data = null;
                try { data = json.Deserialize<PipedResponse>(body); } catch { }
                if (data == null || data.items == null) throw new FormatException("unexpected search response");
                foreach (PipedItem item in data.items)
                {
                    if (output.Count >= 15) break;
                    if (item == null) continue;
                    if (item.type != "stream" || item.isShort) continue;
                    Match m = Regex.Match(item.url ?? "", "[?&]v=([A-Za-z0-9_-]{11})(?:&|$)");
                    string vid = m.Success ? m.Groups[1].Value : "";
                    double duration = Math.Round(item.duration);
                    if (!(duration >= 45 && duration <= 15 * 60)) continue;
                    if (!YtId.IsMatch(vid) || !seen.Add(vid)) continue;
                    string artist, title;
                    TitleParts(item.title, item.uploaderName, item.uploaderName, out artist, out title);
                    output.Add(MusicApp.MakeOnlineTrack(vid, title, artist, "https://i.ytimg.com/vi/" + vid + "/mqdefault.jpg", (int)duration));
                }
            }
            return output;
        }

        static async Task<List<Track>> FetchKeyless(KeylessSource source, string term, CancellationToken token)
        {
            using (HttpRequestMessage req = new HttpRequestMessage(HttpMethod.Get, KeylessUrl(source, term)))
            {
                req.Headers.Accept.Clear();
                req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
                using (HttpResponseMessage r = await http.SendAsync(req, token).ConfigureAwait(false))
                {
                    if (!r.IsSuccessStatusCode) throw new Exception("http " + (int)r.StatusCode);
                    string body = await r.Content.ReadAsStringAsync().ConfigureAwait(false);
                    return NormalizeKeyless(source, body);
                }
            }
        }

        public static async Task<List<Track>> KeylessYouTubeSearch(string term, IList<KeylessSource> sources = null, int timeoutMs = 7000, int batch = 4)
        {
            if (string.IsNullOrWhiteSpace(term)) throw new SearchException("unavailable", "Song search is unavailable");
            List<KeylessSource> list = (sources != null && sources.Count > 0 ? sources : KeylessSources).ToList();
            for (int i = 0; i < list.Count; i += batch)
            {
                List<Task<List<Track>>> pending = new List<Task<List<Track>>>();
                List<CancellationTokenSource> tokens = new List<CancellationTokenSource>();
                foreach (KeylessSource source in list.Skip(i).Take(batch))
                {
                    CancellationTokenSource cts = new CancellationTokenSource(timeoutMs);
                    tokens.Add(cts);
                    pending.Add(FetchKeyless(source, term, cts.Token));
                }
                int empty = 0;
                try
                {
                    while (pending.Count > 0)
                    {
                        Task<List<Track>> done = await Task.WhenAny(pending).ConfigureAwait(false);
                        pending.Remove(done);
                        if (done.IsFaulted || done.IsCanceled)
                        {
                            if (done.IsFaulted) { var ignored = done.Exception; }
                            continue;
                        }
                        List<Track> result = done.Result;
                        if (result != null && result.Count > 0) return result;
                        empty++;
                    }
                }
                finally
                {
                    foreach (CancellationTokenSource cts in tokens) { try { cts.Dispose(); } catch { } }
                }
                if (empty > 0) return new List<Track>();
            }
            throw new SearchException("unavailable", "Song search is unavailable");
        }

        // ---- Unified search: user key -> keyless mirrors ----

        public static async Task<List<Track>> Search(string term, string apiKey)
        {
            SearchException firstError = null;
            string key = (apiKey ?? "").Trim();
            if (key != "")
            {
                try { return await OfficialSearch(term, key).ConfigureAwait(false); }
                catch (SearchException ex)
                {
                    if (ex.Code == "bad_key") throw;
                    firstError = ex;
                }
            }
            try { return await KeylessYouTubeSearch(term).ConfigureAwait(false); }
            catch (SearchException ex) { throw firstError ?? ex; }
            catch { throw firstError ?? new SearchException("unavailable", "Song search is unavailable"); }
        }

        public static async Task<Track> OEmbed(string videoId)
        {
            string url = "https://www.youtube.com/oembed?url=" + Uri.EscapeDataString("https://www.youtube.com/watch?v=" + videoId) + "&format=json";
            try
            {
                using (HttpResponseMessage r = await http.GetAsync(url).ConfigureAwait(false))
                {
                    if (!r.IsSuccessStatusCode) return null;
                    string body = await r.Content.ReadAsStringAsync().ConfigureAwait(false);
                    OEmbedInfo info = json.Deserialize<OEmbedInfo>(body);
                    if (info == null) return null;
                    string artist, title;
                    TitleParts(info.title, info.author_name, info.author_name, out artist, out title);
                    string image = !string.IsNullOrEmpty(info.thumbnail_url) && Regex.IsMatch(info.thumbnail_url, "^https://[^/]*ytimg\\.com/|^https://i\\.ytimg\\.com/", RegexOptions.IgnoreCase)
                        ? info.thumbnail_url
                        : "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg";
                    return MusicApp.MakeOnlineTrack(videoId, title, artist, image, 0);
                }
            }
            catch { return null; }
        }
    }
}
