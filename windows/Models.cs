using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace MusicDesktop
{
    // A single playable song: either a catalog/online song played by the official YouTube embed,
    // or a local audio file streamed into the hidden player from this device.
    public class Track
    {
        public string id { get; set; }
        public string yt { get; set; }
        public string name { get; set; }
        public string artist { get; set; }
        public string album { get; set; }
        public string genre { get; set; }
        public int bpm { get; set; }
        public int seed { get; set; }
        public string image { get; set; }
        public string artistId { get; set; }
        public string albumId { get; set; }
        public double duration { get; set; }
        public string type { get; set; }
        public bool local { get; set; }
        public string sourceId { get; set; }
        public string path { get; set; }
        public bool enriched { get; set; }

        public Track()
        {
            id = yt = name = artist = album = genre = image = artistId = albumId = path = "";
            type = "Music";
            bpm = 100;
        }

        [ScriptIgnore]
        public bool IsLocal { get { return local; } }
        [ScriptIgnore]
        public bool IsOnline { get { return !local && !string.IsNullOrEmpty(yt); } }
        [ScriptIgnore]
        public bool IsCatalog { get { return !local && !string.IsNullOrEmpty(artistId); } }
        [ScriptIgnore]
        public string PlaybackKind { get { return IsLocal ? "local" : "yt"; } }

        public Track Clone()
        {
            return (Track)MemberwiseClone();
        }
    }

    public class ArtistInfo
    {
        public string id { get; set; }
        public string name { get; set; }
        public string artist { get; set; }
        public string kind { get; set; }
        public string image { get; set; }
    }

    public class AlbumInfo
    {
        public string id { get; set; }
        public string name { get; set; }
        public string artist { get; set; }
        public string artistId { get; set; }
        public string kind { get; set; }
        public string image { get; set; }
    }

    public class MixInfo
    {
        public string description { get; set; }
        public string id { get; set; }
        public string name { get; set; }
        public string kind { get; set; }
        public string image { get; set; }
        public List<string> ids { get; set; }
    }

    public class DailyInfo
    {
        public string id { get; set; }
        public string name { get; set; }
        public string kind { get; set; }
        public string seed { get; set; }
        public int offset { get; set; }
        public string image { get; set; }
    }

    public class PartyTrack
    {
        public string id { get; set; }
        public string lang { get; set; }
        public int level { get; set; }
        public string styles { get; set; }
    }

    public class CatalogData
    {
        public List<Track> catalog { get; set; }
        public List<ArtistInfo> artists { get; set; }
        public List<AlbumInfo> albums { get; set; }
        public List<PartyTrack> partyTracks { get; set; }
        public List<MixInfo> mixes { get; set; }
        public List<DailyInfo> daily { get; set; }
        public List<string> genres { get; set; }
        public CatalogData()
        {
            catalog = new List<Track>();
            artists = new List<ArtistInfo>();
            albums = new List<AlbumInfo>();
            mixes = new List<MixInfo>();
            daily = new List<DailyInfo>();
            genres = new List<string>();
        }
    }

    // A resolvable collection (playlist, mix, daily mix, artist, album, folder...) for views.
    public class CollectionInfo
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string Kind { get; set; }
        public string Image { get; set; }
        public string Artist { get; set; }
        public string ArtistId { get; set; }
        public string Description { get; set; }
        public List<string> Ids { get; set; }
        public bool Editable { get; set; }
        public string Seed { get; set; }
        public int Offset { get; set; }

        public CollectionInfo()
        {
            Id = Name = Kind = Image = Artist = ArtistId = Description = Seed = "";
            Ids = new List<string>();
        }
    }

    public class Playlist
    {
        public string id { get; set; }
        public string name { get; set; }
        public string description { get; set; }
        public List<string> ids { get; set; }
        public Playlist() { id = name = description = ""; ids = new List<string>(); }
    }

    public class AppState
    {
        public List<string> likes { get; set; }
        public List<string> saved { get; set; }
        public List<Playlist> custom { get; set; }
        public List<string> recent { get; set; }
        public Dictionary<string, int> plays { get; set; }
        public List<string> hidden { get; set; }
        public List<string> omitted { get; set; }
        public List<string> pins { get; set; }
        public bool shuffle { get; set; }
        public List<string> unshuffled { get; set; }
        public int repeat { get; set; }
        public bool auto { get; set; }
        public double volume { get; set; }
        public double lastVol { get; set; }
        public double speed { get; set; }
        public string id { get; set; }
        public List<string> queue { get; set; }
        public List<string> past { get; set; }
        public string source { get; set; }
        public double position { get; set; }
        public List<Track> youtube { get; set; }
        public string ytApiKey { get; set; }

        public AppState()
        {
            likes = new List<string>();
            saved = new List<string> { "p0", "p1", "p2", "p3", "p4", "p5", "r0", "r1", "r2", "a0", "a1" };
            custom = new List<Playlist>();
            recent = new List<string>();
            plays = new Dictionary<string, int>();
            hidden = new List<string>();
            omitted = new List<string>();
            pins = new List<string> { "liked" };
            shuffle = false;
            unshuffled = null;
            repeat = 0;
            auto = true;
            volume = 0.7;
            lastVol = 0.7;
            speed = 1;
            id = "ytfHI8X4OXluQ";
            queue = new List<string>();
            past = new List<string>();
            source = "p0";
            position = 0;
            youtube = new List<Track>();
            ytApiKey = "";
        }
    }

    public class ProfileData
    {
        public string id { get; set; }
        public long createdAt { get; set; }
        public AppState state { get; set; }
        public ProfileData() { id = ""; state = new AppState(); }
    }

    public class ProfilesFile
    {
        public string activeId { get; set; }
        public List<ProfileData> profiles { get; set; }
        public ProfilesFile() { activeId = ""; profiles = new List<ProfileData>(); }
    }

    public class SettingsData
    {
        public double width { get; set; }
        public double height { get; set; }
        public double? left { get; set; }
        public double? top { get; set; }
        public bool maximized { get; set; }
        public bool closeToTray { get; set; }
        public bool trayHintShown { get; set; }
        public SettingsData()
        {
            width = 1280;
            height = 840;
            closeToTray = true;
            maximized = false;
        }
    }
}
