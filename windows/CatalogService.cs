using System;
using System.Collections.Generic;
using System.Linq;

namespace MusicDesktop
{
    public class ShelfData
    {
        public string Key { get; set; }
        public string Name { get; set; }
        public List<string> Ids { get; set; }
        public ShelfData() { Key = Name = ""; Ids = new List<string>(); }
    }

    public class HomeData
    {
        public string Title { get; set; }
        public List<string> Pins { get; set; }
        public List<ShelfData> Shelves { get; set; }
        public HomeData() { Title = "Made For You"; Pins = new List<string>(); Shelves = new List<ShelfData>(); }
    }

    public class SearchResults
    {
        public List<string> Songs { get; set; }
        public List<string> Groups { get; set; }
        public List<string> Explore { get; set; }
        public SearchResults() { Songs = new List<string>(); Groups = new List<string>(); Explore = new List<string>(); }
    }

    // Collections, recommendations and mix building - the same taste logic the web app uses,
    // computed on this device from the embedded catalog and the active profile.
    public static class CatalogService
    {
        static AppState S { get { return MusicApp.State; } }

        static CollectionInfo Make(string id, string name, string kind, IEnumerable<string> ids, string image, string artist = "")
        {
            return new CollectionInfo
            {
                Id = id, Name = name, Kind = kind, Image = image ?? "", Artist = artist ?? "",
                Ids = (ids ?? Enumerable.Empty<string>()).ToList()
            };
        }

        static string ImageOf(IEnumerable<string> ids)
        {
            foreach (string id in ids)
            {
                Track t = MusicApp.Track(id);
                if (t != null && !string.IsNullOrEmpty(t.image)) return t.image;
            }
            return "";
        }

        public static CollectionInfo ResolveCollection(string id)
        {
            if (string.IsNullOrEmpty(id) || MusicApp.Catalog == null) return null;
            AppState s = S;
            if (s == null) return null;
            Playlist custom = s.custom.FirstOrDefault(x => x.id == id);
            if (custom != null)
            {
                CollectionInfo c = Make(custom.id, custom.name, "Playlist", custom.ids, ImageOf(custom.ids), s.name);
                c.Description = custom.description;
                c.Editable = true;
                return c;
            }
            MixInfo mix = MusicApp.Catalog.mixes.FirstOrDefault(x => x.id == id);
            if (mix != null)
            {
                return Make(mix.id, mix.name, "Playlist", mix.ids, mix.image);
            }
            DailyInfo daily = MusicApp.Catalog.daily.FirstOrDefault(x => x.id == id);
            if (daily != null)
            {
                Track seed = MusicApp.Track(daily.seed) ?? MusicApp.Catalog.catalog[0];
                List<string> picks = Diverse(Recommend(MusicApp.AllTracks(), s, seed, daily.offset), 13, 2);
                List<string> ids = new List<string>();
                if (!s.hidden.Contains(seed.id)) ids.Add(seed.id);
                ids.AddRange(picks);
                ids = ids.Distinct().Take(14).ToList();
                CollectionInfo c = Make(daily.id, daily.name, "Playlist", ids, ImageOf(ids) is string img && img != "" ? img : daily.image);
                return c;
            }
            if (id == "liked")
            {
                List<string> ids = Clean(s.likes);
                return Make("liked", "Liked Songs", "Playlist", ids, ImageOf(ids));
            }
            if (id == "youtube")
            {
                List<string> ids = s.youtube.Select(t => t.id).ToList();
                return Make("youtube", "Saved songs", "Playlist", ids, ImageOf(ids));
            }
            if (id == "files")
            {
                List<string> ids = MusicApp.AllLocalTracksReady().Select(t => t.id).ToList();
                return Make("files", "Local Files", "Folder", ids, ImageOf(ids));
            }
            if (id == "history")
            {
                List<string> ids = Clean(s.recent);
                return Make("history", "Recently played", "History", ids, ImageOf(ids));
            }
            if (id == "discover")
            {
                List<string> ids = Diverse(Recommend(MusicApp.AllTracks(), s, null, 9, 7), 18, 2);
                return Make("discover", "Discover Weekly", "Playlist", ids, ImageOf(ids));
            }
            if (id == "radio")
            {
                Track cur = Now();
                List<string> ids = Diverse(Recommend(MusicApp.AllTracks(), s, cur), 18, 2);
                return Make("radio", cur.name + " Radio", "Radio", ids, cur.image ?? "");
            }
            ArtistInfo artist = MusicApp.Catalog.artists.FirstOrDefault(a => a.id == id);
            if (artist != null)
            {
                List<string> ids = MusicApp.Catalog.catalog.Where(t => t.artistId == id).Select(t => t.id).ToList();
                return Make(artist.id, artist.name, "Artist", ids, artist.image ?? "", artist.name);
            }
            AlbumInfo album = MusicApp.Catalog.albums.FirstOrDefault(a => a.id == id);
            if (album != null)
            {
                List<string> ids = MusicApp.Catalog.catalog.Where(t => t.albumId == id).Select(t => t.id).ToList();
                return Make(album.id, album.name, "Album", ids, album.image ?? "", album.artist ?? "");
            }
            return null;
        }

        public static Track Now()
        {
            return MusicApp.Track(S.id) ?? MusicApp.Catalog.catalog[0];
        }

        public static string Describe(CollectionInfo o)
        {
            if (o == null) return "";
            if (o.Id == "liked") return "Playlist • " + Qty(o.Ids.Count);
            if (o.Id == "youtube") return Qty(o.Ids.Count) + " saved";
            if (o.Id == "files") return o.Ids.Count + " files";
            if (o.Kind == "Artist") return "Artist";
            if (o.Kind == "Album") return "Album • " + o.Artist;
            if (o.Id == "history") return "History";
            if (o.Id == "discover") return "Playlist • " + Qty(o.Ids.Count);
            if (o.Kind == "Radio") return "Radio • " + Qty(o.Ids.Count);
            if (o.Kind == "Playlist") return (o.Editable ? "Playlist • " + S.name : "Playlist") + " • " + Qty(o.Ids.Count);
            return o.Artist != "" ? o.Artist : o.Kind;
        }

        public static string Caption(CollectionInfo o)
        {
            if (o == null) return "";
            if (o.Id == "discover") return "Fresh picks based on your taste";
            if (o.Kind == "Playlist")
            {
                string artists = string.Join(", ", o.Ids.Select(id => MusicApp.Track(id)).Where(t => t != null).Select(t => t.artist).Distinct().Take(3));
                return artists;
            }
            if (o.Kind == "Artist") return "Artist";
            return o.Artist != "" ? o.Artist : o.Kind;
        }

        public static string Qty(int n)
        {
            return n + (n == 1 ? " song" : " songs");
        }

        public static List<string> Clean(IEnumerable<string> ids)
        {
            return MusicApp.Clean(ids);
        }

        // Visible and local signals only. A rotating, deterministic tie-break keeps the feed stable for the day.
        public static List<string> Recommend(IEnumerable<Track> tracks, AppState prefs, Track anchor, int offset = 0, int period = 1)
        {
            List<Track> list = tracks == null ? new List<Track>() : tracks.Where(t => t != null).ToList();
            Dictionary<string, double> genre = new Dictionary<string, double>();
            Dictionary<string, double> artist = new Dictionary<string, double>();
            Dictionary<string, double> favGenre = new Dictionary<string, double>();
            List<string> likes = prefs.likes ?? new List<string>();
            Dictionary<string, int> plays = prefs.plays ?? new Dictionary<string, int>();
            List<string> hidden = prefs.hidden ?? new List<string>();
            List<string> saved = prefs.saved ?? new List<string>();
            List<string> recent = prefs.recent ?? new List<string>();
            HashSet<string> favArtist = new HashSet<string>(prefs.favorites ?? new List<string>());
            Dictionary<string, Track> byId = new Dictionary<string, Track>();
            foreach (Track t in list) if (!string.IsNullOrEmpty(t.id) && !byId.ContainsKey(t.id)) byId[t.id] = t;

            Action<Track, double> signal = (t, n) =>
            {
                if (t == null) return;
                string g = t.genre ?? "";
                double gv; genre.TryGetValue(g, out gv); genre[g] = gv + n;
                string a = !string.IsNullOrEmpty(t.artistId) ? t.artistId : (t.artist ?? "");
                double av; artist.TryGetValue(a, out av); artist[a] = av + n;
            };
            foreach (string id in likes) { Track t; if (byId.TryGetValue(id, out t)) signal(t, 3); }
            foreach (KeyValuePair<string, int> kv in plays) { Track t; if (byId.TryGetValue(kv.Key, out t)) signal(t, Math.Min(4, kv.Value * 0.8)); }
            foreach (string id in hidden) { Track t; if (byId.TryGetValue(id, out t)) signal(t, -3); }
            foreach (Track t in list)
            {
                if (!favArtist.Contains(t.artistId ?? "")) continue;
                string g = t.genre ?? "";
                double gv; favGenre.TryGetValue(g, out gv); favGenre[g] = gv + 0.5;
                signal(t, 0.35);
            }
            long day = (long)((DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds / (86400000.0 * period));
            Dictionary<string, double> scores = new Dictionary<string, double>();
            foreach (Track t in list)
            {
                if (t.type != "Music" || hidden.Contains(t.id) || (anchor != null && t.id == anchor.id)) continue;
                double sameArtist = 0;
                if (anchor != null)
                {
                    if (!string.IsNullOrEmpty(anchor.artistId) && !string.IsNullOrEmpty(t.artistId))
                        sameArtist = anchor.artistId == t.artistId ? 13 : 0;
                    else
                        sameArtist = anchor.artist == t.artist ? 13 : 0;
                }
                double affinity = anchor == null ? 0 : sameArtist
                    + (anchor.genre == t.genre ? 10 : 0)
                    + Math.Max(0, 4 - Math.Abs((anchor.bpm <= 0 ? 100 : anchor.bpm) - (t.bpm <= 0 ? 100 : t.bpm)) / 6.0);
                double favArtistBoost = !string.IsNullOrEmpty(t.artistId) && favArtist.Contains(t.artistId) ? 11 : 0;
                double fg; favGenre.TryGetValue(t.genre ?? "", out fg);
                double favGenreBoost = Math.Min(4.5, fg);
                double savedArtist = !string.IsNullOrEmpty(t.artistId) && saved.Contains(t.artistId) && !favArtist.Contains(t.artistId) ? 2 : 0;
                double g; genre.TryGetValue(t.genre ?? "", out g);
                string aKey = !string.IsNullOrEmpty(t.artistId) ? t.artistId : (t.artist ?? "");
                double a; artist.TryGetValue(aKey, out a);
                int seed = t.seed > 0 ? t.seed : (t.name ?? "").Length;
                double score = affinity + favArtistBoost + favGenreBoost + Math.Min(7, g) + Math.Min(6, a) + savedArtist
                    - (recent.Take(4).Contains(t.id) ? 2 : 0)
                    + Math.Sin((day + 7 * offset + 1) * seed) * 2;
                scores[t.id] = score;
            }
            return scores.Keys.OrderByDescending(k => scores[k]).ToList();
        }

        public static List<string> Diverse(IEnumerable<string> ids, int count = 12, int maxPerArtist = 2)
        {
            Dictionary<string, int> seen = new Dictionary<string, int>();
            List<string> output = new List<string>();
            foreach (string id in ids ?? Enumerable.Empty<string>())
            {
                Track t = MusicApp.Track(id);
                if (t == null) continue;
                string key = t.IsLocal ? t.id : (!string.IsNullOrEmpty(t.artistId) ? t.artistId : (!string.IsNullOrEmpty(t.artist) ? t.artist : t.id));
                int n; seen.TryGetValue(key, out n);
                if (n >= maxPerArtist) continue;
                seen[key] = n + 1;
                output.Add(id);
                if (output.Count >= count) break;
            }
            return output;
        }

        static List<string> RecsFor(Track anchor, int offset = 0)
        {
            return Recommend(MusicApp.AllTracks(), S, anchor, offset);
        }

        public static List<string> UniquePicks()
        {
            List<string> output = new List<string>();
            HashSet<string> seen = new HashSet<string>();
            foreach (string id in RecsFor(null))
            {
                Track t = MusicApp.Track(id);
                if (t == null) continue;
                string key = t.IsLocal ? t.id : (!string.IsNullOrEmpty(t.artistId) ? t.artistId : (!string.IsNullOrEmpty(t.artist) ? t.artist : t.id));
                if (seen.Add(key)) output.Add(id);
            }
            return output.Take(12).ToList();
        }

        public static List<ArtistInfo> FavoriteArtistsOrdered()
        {
            List<ArtistInfo> fav = S.favorites.Select(id => MusicApp.Catalog.artists.FirstOrDefault(a => a.id == id)).Where(a => a != null).ToList();
            List<ArtistInfo> rest = MusicApp.Catalog.artists.Where(a => !S.favorites.Contains(a.id)).ToList();
            fav.AddRange(rest);
            return fav;
        }

        public static HomeData Home()
        {
            AppState s = S;
            HomeData home = new HomeData();
            List<string> baseIds = new List<string> { "liked", "p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10", "p11" };
            List<string> pinCandidates = new List<string>();
            pinCandidates.AddRange(s.custom.Select(x => x.id));
            pinCandidates.AddRange(s.recent.Where(id => { Track t = MusicApp.Track(id); return t != null && t.type == "Music"; }).Take(2));
            if (s.youtube.Count > 0) pinCandidates.Add("youtube");
            pinCandidates.AddRange(s.favorites.Take(2));
            pinCandidates.AddRange(baseIds);
            foreach (string id in pinCandidates.Distinct())
            {
                if (s.omitted.Contains(id)) continue;
                if (ResolveCollection(id) == null) continue;
                home.Pins.Add(id);
                if (home.Pins.Count >= 8) break;
            }
            home.Title = !string.IsNullOrEmpty(s.name) && !new[] { "Music Fan", "Guest" }.Contains(s.name)
                ? "Made For " + s.name.Split(' ')[0]
                : "Made For You";

            ShelfData daily = new ShelfData { Key = "daily", Name = home.Title };
            daily.Ids = MusicApp.Catalog.daily.Select(x => x.id).ToList();
            home.Shelves.Add(daily);

            ShelfData picks = new ShelfData { Key = "picks", Name = "Picked for you", Ids = UniquePicks() };
            home.Shelves.Add(picks);

            if (s.favorites.Count > 0)
            {
                ArtistInfo fav = MusicApp.Catalog.artists.FirstOrDefault(a => a.id == s.favorites[0]);
                if (fav != null)
                {
                    Track favTrack = MusicApp.Catalog.catalog.FirstOrDefault(t => t.artistId == fav.id && !s.hidden.Contains(t.id));
                    if (favTrack != null)
                    {
                        home.Shelves.Add(new ShelfData
                        {
                            Key = "because",
                            Name = "Because you like " + fav.name,
                            Ids = Diverse(RecsFor(favTrack), 10, 2)
                        });
                    }
                }
            }

            List<string> recents = Clean(s.recent).Where(id => !s.omitted.Contains(id)).ToList();
            if (recents.Count > 0) home.Shelves.Add(new ShelfData { Key = "recents", Name = "Recently played", Ids = recents });

            home.Shelves.Add(new ShelfData
            {
                Key = "artists", Name = "Your favorite artists",
                Ids = FavoriteArtistsOrdered().Take(20).Select(a => a.id).ToList()
            });
            home.Shelves.Add(new ShelfData
            {
                Key = "more", Name = "More of what you like",
                Ids = new List<string> { "discover", "p8", "p6", "p9", "p10", "p1", "p11", "p4" }
            });
            home.Shelves.RemoveAll(x => x.Ids.Count == 0);
            return home;
        }

        public static SearchResults Search(string query)
        {
            string q = (query ?? "").Trim().ToLowerInvariant();
            SearchResults r = new SearchResults();
            if (q.Length == 0)
            {
                r.Explore = MusicApp.Catalog.mixes.Select(x => x.id).ToList();
                return r;
            }
            List<string> groupCandidates = new List<string>();
            groupCandidates.AddRange(MusicApp.Catalog.mixes.Select(o => o.id));
            groupCandidates.AddRange(MusicApp.Catalog.daily.Select(o => o.id));
            groupCandidates.AddRange(S.custom.Select(o => o.id));
            groupCandidates.AddRange(MusicApp.Catalog.albums.Select(o => o.id));
            groupCandidates.AddRange(MusicApp.Catalog.artists.Select(o => o.id));
            foreach (string id in groupCandidates.Distinct())
            {
                CollectionInfo o = ResolveCollection(id);
                if (o == null) continue;
                if ((o.Name + " " + (o.Artist ?? "")).ToLowerInvariant().Contains(q)) r.Groups.Add(id);
            }
            IEnumerable<Track> pool = MusicApp.Catalog.catalog.Concat(MusicApp.AllLocalTracksReady()).Concat(S.youtube);
            foreach (Track t in pool)
            {
                string hay = string.Join(" ", new[] { t.name, t.artist, t.album, t.genre, t.type }).ToLowerInvariant();
                if (hay.Contains(q)) r.Songs.Add(t.id);
            }
            r.Songs = r.Songs.Distinct().ToList();
            return r;
        }

        public static List<ArtistInfo> TopArtistsForOnboarding()
        {
            // Favorites first, then artists ordered by how many catalog songs they have.
            List<ArtistInfo> list = MusicApp.Catalog.artists.OrderByDescending(a => MusicApp.Catalog.catalog.Count(t => t.artistId == a.id)).ThenBy(a => a.name).ToList();
            return list.Take(28).ToList();
        }
    }
}
