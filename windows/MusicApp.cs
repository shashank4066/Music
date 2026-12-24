using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

namespace MusicDesktop
{
    // Shared application state: catalog, profiles, settings and the local file library.
    // Everything is stored on this device under %LOCALAPPDATA%\Music\Desktop.
    public static class MusicApp
    {
        public static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Music", "Desktop");
        public static readonly string ArtCacheDir = Path.Combine(Root, "art");
        public static readonly string WebViewDir = Path.Combine(Root, "WebView2");
        public static readonly string ProfilesPath = Path.Combine(Root, "profiles.json");
        public static readonly string SettingsPath = Path.Combine(Root, "settings.json");
        public static readonly string LocalsPath = Path.Combine(Root, "locals.json");
        public static readonly string LogPath = Path.Combine(Root, "music.log");
        public static string InstallDir = AppDomain.CurrentDomain.BaseDirectory;

        public static CatalogData Catalog;
        public static Dictionary<string, string> IconData;
        public static string PlayerHtml;
        public static ProfilesFile Profiles;
        public static SettingsData Settings;
        public static List<Track> Locals = new List<Track>();
        public static List<Track> Extras = new List<Track>();
        public static List<Track> SearchResults = new List<Track>();
        static readonly Dictionary<string, Track> index = new Dictionary<string, Track>();
        static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        static readonly object saveLock = new object();

        public static AppState State
        {
            get { return Current.state; }
        }

        public static ProfileData Current
        {
            get
            {
                if (Profiles == null) Profiles = new ProfilesFile();
                ProfileData p = Profiles.profiles.FirstOrDefault(x => x.id == Profiles.activeId);
                if (p == null)
                {
                    p = Profiles.profiles.FirstOrDefault();
                    if (p != null) Profiles.activeId = p.id;
                }
                return p;
            }
        }

        public static void EnsureDirectories()
        {
            try
            {
                Directory.CreateDirectory(Root);
                Directory.CreateDirectory(ArtCacheDir);
                Directory.CreateDirectory(WebViewDir);
            }
            catch (Exception ex) { Log("mkdir: " + ex.Message); }
        }

        public static void Log(string message)
        {
            try
            {
                Directory.CreateDirectory(Root);
                File.AppendAllText(LogPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + message + Environment.NewLine);
            }
            catch { }
        }

        public static string Serialize(object value)
        {
            return json.Serialize(value);
        }

        public static T Deserialize<T>(string raw, T fallback)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(raw)) return fallback;
                T value = json.Deserialize<T>(raw);
                return value == null ? fallback : value;
            }
            catch (Exception ex) { Log("json: " + ex.Message); return fallback; }
        }

        public static string ResourceText(string name)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(name))
            {
                if (s == null) throw new InvalidOperationException("Missing embedded resource " + name);
                using (StreamReader r = new StreamReader(s, Encoding.UTF8))
                    return r.ReadToEnd();
            }
        }

        public static void Load()
        {
            EnsureDirectories();
            Catalog = Deserialize(ResourceText("Music.catalog.json"), new CatalogData());
            if (Catalog.catalog == null) Catalog.catalog = new List<Track>();
            if (Catalog.artists == null) Catalog.artists = new List<ArtistInfo>();
            if (Catalog.albums == null) Catalog.albums = new List<AlbumInfo>();
            if (Catalog.mixes == null) Catalog.mixes = new List<MixInfo>();
            if (Catalog.daily == null) Catalog.daily = new List<DailyInfo>();
            if (Catalog.genres == null) Catalog.genres = new List<string>();
            try
            {
                string icons = ResourceText("Music.icons.json");
                IconData = Deserialize(icons, new Dictionary<string, string>());
            }
            catch (Exception ex) { Log("icons: " + ex.Message); IconData = new Dictionary<string, string>(); }
            try { PlayerHtml = ResourceText("Music.player.html"); } catch (Exception ex) { Log("player: " + ex.Message); PlayerHtml = ""; }

            string pRaw = null, sRaw = null, lRaw = null;
            try { if (File.Exists(ProfilesPath)) pRaw = File.ReadAllText(ProfilesPath, Encoding.UTF8); } catch { }
            try { if (File.Exists(SettingsPath)) sRaw = File.ReadAllText(SettingsPath, Encoding.UTF8); } catch { }
            try { if (File.Exists(LocalsPath)) lRaw = File.ReadAllText(LocalsPath, Encoding.UTF8); } catch { }

            Profiles = Deserialize(pRaw, new ProfilesFile());
            if (Profiles.profiles == null) Profiles.profiles = new List<ProfileData>();
            Profiles.profiles = Profiles.profiles.Where(p => p != null).ToList();
            foreach (ProfileData p in Profiles.profiles)
            {
                if (string.IsNullOrEmpty(p.id)) p.id = Guid.NewGuid().ToString("N").Substring(0, 10);
                if (p.state == null) p.state = NewState();
                SanitizeState(p.state);
            }
            if (Profiles.profiles.Count == 0)
            {
                ProfileData first = new ProfileData { id = Guid.NewGuid().ToString("N").Substring(0, 10), createdAt = NowMs() };
                first.state = NewState();
                Profiles.profiles.Add(first);
                Profiles.activeId = first.id;
            }
            if (Profiles.profiles.All(p => p.id != Profiles.activeId)) Profiles.activeId = Profiles.profiles[0].id;

            Settings = Deserialize(sRaw, new SettingsData());
            if (Settings.width < 980 || Settings.height < 620) { Settings.width = 1280; Settings.height = 840; }

            Locals = Deserialize(lRaw, new List<Track>()) ?? new List<Track>();
            Locals = Locals.Where(t => t != null && !string.IsNullOrEmpty(t.path) && File.Exists(t.path)).ToList();
            foreach (Track t in Locals)
            {
                t.local = true;
                t.type = "Music";
                if (string.IsNullOrEmpty(t.name)) t.name = Path.GetFileNameWithoutExtension(t.path);
                if (string.IsNullOrEmpty(t.album)) t.album = "Local Files";
                if (string.IsNullOrEmpty(t.artist)) t.artist = "Local file";
                if (string.IsNullOrEmpty(t.genre)) t.genre = "Local";
                if (t.bpm <= 0) t.bpm = 100;
            }
            RebuildIndex();
            foreach (ProfileData p in Profiles.profiles)
            {
                if (p.state != null && !string.IsNullOrEmpty(p.state.id) && Track(p.state.id) == null)
                {
                    p.state.id = Catalog.catalog.Count > 0 ? Catalog.catalog[0].id : "";
                    p.state.position = 0;
                }
            }
            SaveProfiles();
        }

        public static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        public static AppState NewState()
        {
            AppState s = new AppState();
            if (Catalog != null)
            {
                if (Catalog.catalog.Count > 0) s.id = Catalog.catalog[0].id;
                MixInfo mix = Catalog.mixes != null ? Catalog.mixes.FirstOrDefault(x => x.id == "p0") : null;
                if (mix != null && mix.ids != null) s.queue = mix.ids.Skip(1).ToList();
            }
            return s;
        }

        public static void SanitizeState(AppState s)
        {
            if (s.likes == null) s.likes = new List<string>();
            if (s.saved == null) s.saved = new List<string>();
            if (s.custom == null) s.custom = new List<Playlist>();
            if (s.recent == null) s.recent = new List<string>();
            if (s.plays == null) s.plays = new Dictionary<string, int>();
            if (s.hidden == null) s.hidden = new List<string>();
            if (s.omitted == null) s.omitted = new List<string>();
            if (s.pins == null) s.pins = new List<string> { "liked" };
            if (s.queue == null) s.queue = new List<string>();
            if (s.past == null) s.past = new List<string>();
            if (s.youtube == null) s.youtube = new List<Track>();
            if (s.favorites == null) s.favorites = new List<string>();
            s.custom = s.custom.Where(p => p != null && !string.IsNullOrEmpty(p.id)).ToList();
            foreach (Playlist p in s.custom)
            {
                if (p.ids == null) p.ids = new List<string>();
                if (p.name == null) p.name = "Playlist";
                if (p.description == null) p.description = "";
            }
            if (string.IsNullOrEmpty(s.name)) s.name = "Music Fan";
            if (string.IsNullOrEmpty(s.id) && Catalog != null && Catalog.catalog.Count > 0) s.id = Catalog.catalog[0].id;
            if (string.IsNullOrEmpty(s.source)) s.source = "p0";
            if (s.volume < 0 || s.volume > 1) s.volume = 0.7;
            if (s.lastVol <= 0 || s.lastVol > 1) s.lastVol = 0.7;
            if (s.speed <= 0 || s.speed > 4) s.speed = 1;
            s.favorites = s.favorites.Where(id => Catalog != null && Catalog.artists.Any(a => a.id == id)).Distinct().ToList();
            s.custom = s.custom.GroupBy(p => p.id).Select(g => g.First()).ToList();
            // Drop old demo entries that no longer resolve to real songs or collections.
            List<string> valid = s.likes.Concat(s.saved).Concat(s.recent).Concat(s.hidden).Concat(s.omitted)
                .Concat(s.queue).Concat(s.past).Concat(s.pins).Concat(s.youtube.Select(t => t.id))
                .Concat(s.custom.SelectMany(p => p.ids)).Distinct().ToList();
            RebuildIndex();
            HashSet<string> songs = new HashSet<string>(index.Keys);
            s.likes = s.likes.Where(songs.Contains).Distinct().ToList();
            s.recent = s.recent.Where(songs.Contains).Distinct().ToList();
            s.hidden = s.hidden.Where(songs.Contains).Distinct().ToList();
            s.queue = s.queue.Where(songs.Contains).Distinct().ToList();
            s.past = s.past.Where(songs.Contains).Distinct().ToList();
            foreach (Playlist p in s.custom) p.ids = p.ids.Where(songs.Contains).Distinct().ToList();
            if (s.youtube == null) s.youtube = new List<Track>();
            s.youtube = s.youtube.Where(t => t != null && !string.IsNullOrEmpty(t.yt)).ToList();
            s.plays = s.plays.Where(kv => songs.Contains(kv.Key)).ToDictionary(kv => kv.Key, kv => kv.Value);
            RebuildIndex();
        }

        public static string Hash(string value)
        {
            using (SHA1 sha = SHA1.Create())
            {
                byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(value ?? ""));
                StringBuilder b = new StringBuilder();
                for (int i = 0; i < bytes.Length; i++) b.Append(bytes[i].ToString("x2"));
                return b.ToString();
            }
        }

        public static List<Track> AllLocalTracksReady()
        {
            return Locals.Where(t => t != null && !string.IsNullOrEmpty(t.path) && File.Exists(t.path)).ToList();
        }

        public static void RebuildIndex()
        {
            index.Clear();
            if (Catalog != null)
                foreach (Track t in Catalog.catalog) if (t != null && !string.IsNullOrEmpty(t.id)) index[t.id] = t;
            foreach (Track t in Locals) if (t != null && !string.IsNullOrEmpty(t.id)) index[t.id] = t;
            if (Profiles != null)
                foreach (ProfileData p in Profiles.profiles)
                    if (p != null && p.state != null && p.state.youtube != null)
                        foreach (Track t in p.state.youtube) if (t != null && !string.IsNullOrEmpty(t.id) && !string.IsNullOrEmpty(t.yt)) index[t.id] = t;
            foreach (Track t in Extras) if (t != null && !string.IsNullOrEmpty(t.id)) index[t.id] = t;
            foreach (Track t in SearchResults) if (t != null && !string.IsNullOrEmpty(t.id)) index[t.id] = t;
        }

        public static Track Track(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            Track t;
            return index.TryGetValue(id, out t) ? t : null;
        }

        public static List<Track> AllTracks()
        {
            // Order matches the player's resolution priority (online + extras + local + catalog).
            List<Track> list = new List<Track>();
            foreach (Track t in State.youtube) list.Add(t);
            list.AddRange(Extras);
            list.AddRange(Locals);
            list.AddRange(SearchResults);
            list.AddRange(Catalog.catalog);
            return list;
        }

        public static List<string> Clean(IEnumerable<string> ids)
        {
            List<string> list = new List<string>();
            if (ids == null) return list;
            HashSet<string> seen = new HashSet<string>();
            foreach (string id in ids)
            {
                if (string.IsNullOrEmpty(id) || !index.ContainsKey(id) || !seen.Add(id)) continue;
                list.Add(id);
            }
            return list;
        }

        public static void SaveProfiles()
        {
            WriteAtomic(ProfilesPath, Serialize(Profiles));
        }

        public static void SaveSettings()
        {
            WriteAtomic(SettingsPath, Serialize(Settings));
        }

        public static void SaveLocals()
        {
            WriteAtomic(LocalsPath, Serialize(Locals));
        }

        static void WriteAtomic(string path, string text)
        {
            try
            {
                lock (saveLock)
                {
                    Directory.CreateDirectory(Root);
                    string tmp = path + ".tmp";
                    File.WriteAllText(tmp, text, new UTF8Encoding(false));
                    if (File.Exists(path))
                    {
                        try { File.Replace(tmp, path, null); }
                        catch { File.Copy(tmp, path, true); try { File.Delete(tmp); } catch { } }
                    }
                    else File.Move(tmp, path);
                }
            }
            catch (Exception ex) { Log("save " + Path.GetFileName(path) + ": " + ex.Message); }
        }

        // ---- Track helpers ----

        public static string VideoIdFromTrackId(string id)
        {
            if (string.IsNullOrEmpty(id)) return "";
            return id.StartsWith("yt", StringComparison.Ordinal) && id.Length == 13 ? id.Substring(2) : "";
        }

        public static Track MakeOnlineTrack(string videoId, string title, string artist, string image, double duration)
        {
            return new Track
            {
                id = "yt" + videoId,
                yt = videoId,
                name = string.IsNullOrWhiteSpace(title) ? "Online song" : title.Trim(),
                artist = string.IsNullOrWhiteSpace(artist) ? "Online" : artist.Trim(),
                album = "Online",
                genre = "Online",
                image = string.IsNullOrEmpty(image) ? "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg" : image,
                duration = duration,
                type = "Music",
                bpm = 100,
                seed = Math.Max(1, (title ?? "").Length)
            };
        }

        public static Track SaveableOnline(Track t)
        {
            return new Track
            {
                id = t.id,
                yt = t.yt,
                name = t.name,
                artist = t.artist,
                album = "Online",
                genre = "Online",
                image = t.image ?? "",
                duration = t.duration,
                type = "Music",
                bpm = 100,
                seed = t.seed > 0 ? t.seed : Math.Max(1, (t.name ?? "").Length)
            };
        }

        // Online search results are remembered for this session so they can be played, queued and saved.
        public static void RegisterOnline(IEnumerable<Track> list)
        {
            if (list == null) return;
            bool changed = false;
            HashSet<string> have = new HashSet<string>(Extras.Select(t => t.id));
            foreach (Track t in list)
            {
                if (t == null || string.IsNullOrEmpty(t.id) || string.IsNullOrEmpty(t.yt)) continue;
                if (index.ContainsKey(t.id) || !have.Add(t.id)) continue;
                Extras.Add(t);
                changed = true;
                if (Extras.Count > 600) Extras.RemoveAt(0);
            }
            if (changed) RebuildIndex();
        }

        public static Track SaveYouTubeTrack(Track t)
        {
            if (t == null || string.IsNullOrEmpty(t.yt)) return null;
            AppState s = State;
            Track existing = s.youtube.FirstOrDefault(x => x.id == t.id);
            if (existing == null)
            {
                existing = SaveableOnline(t);
                s.youtube.Insert(0, existing);
            }
            RebuildIndex();
            SaveProfiles();
            return existing;
        }

        public static void RemoveYouTubeTrack(string id)
        {
            State.youtube.RemoveAll(x => x.id == id);
            RebuildIndex();
        }

        public static string LocalTrackId(string path)
        {
            return "local-" + Hash((path ?? "").ToLowerInvariant()).Substring(0, 16);
        }

        public static Track AddLocalFile(string path)
        {
            string full = Path.GetFullPath(path);
            if (!File.Exists(full)) return null;
            string id = LocalTrackId(full);
            Track existing = Locals.FirstOrDefault(t => t.id == id);
            if (existing != null) return existing;
            string stem = Path.GetFileNameWithoutExtension(full);
            string artist = "Local file", title = stem;
            int dash = stem.IndexOf(" - ", StringComparison.Ordinal);
            if (dash > 0 && dash + 3 < stem.Length)
            {
                artist = stem.Substring(0, dash).Trim();
                title = stem.Substring(dash + 3).Trim();
            }
            Track t = new Track
            {
                id = id,
                yt = "",
                name = string.IsNullOrWhiteSpace(title) ? stem : title,
                artist = string.IsNullOrWhiteSpace(artist) ? "Local file" : artist,
                album = "Local Files",
                genre = "Local",
                image = "",
                bpm = 100,
                seed = Math.Max(1, stem.Length),
                duration = 0,
                type = "Music",
                local = true,
                path = full,
                enriched = false
            };
            Locals.Add(t);
            RebuildIndex();
            SaveLocals();
            SaveProfiles();
            return t;
        }

        public static void RemoveLocalTrack(string id)
        {
            Locals.RemoveAll(t => t.id == id);
            AppState s = State;
            s.likes.Remove(id); s.queue.Remove(id); s.past.Remove(id); s.recent.Remove(id); s.hidden.Remove(id);
            foreach (Playlist p in s.custom) p.ids.Remove(id);
            s.plays.Remove(id);
            if (s.id == id)
            {
                s.id = Catalog.catalog.Count > 0 ? Catalog.catalog[0].id : "";
                s.position = 0;
            }
            RebuildIndex();
            SaveLocals();
            SaveProfiles();
        }

        public static ProfileData CreateProfile(string name)
        {
            ProfileData p = new ProfileData { id = Guid.NewGuid().ToString("N").Substring(0, 10), createdAt = NowMs() };
            p.state = NewState();
            p.state.name = string.IsNullOrWhiteSpace(name) ? "Music Fan" : name.Trim();
            Profiles.profiles.Add(p);
            Profiles.activeId = p.id;
            SaveProfiles();
            return p;
        }

        public static void SwitchProfile(string id)
        {
            if (Profiles.profiles.Any(p => p.id == id))
            {
                Profiles.activeId = id;
                RebuildIndex();
                SaveProfiles();
            }
        }

        public static bool DeleteProfile(string id)
        {
            if (Profiles.profiles.Count <= 1 || Profiles.profiles.All(p => p.id != id)) return false;
            Profiles.profiles.RemoveAll(p => p.id == id);
            if (Profiles.activeId == id) Profiles.activeId = Profiles.profiles[0].id;
            RebuildIndex();
            SaveProfiles();
            return true;
        }
    }
}
