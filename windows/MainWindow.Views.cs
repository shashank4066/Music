using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;

namespace MusicDesktop
{
    public partial class MainWindow
    {
        // =====================================================================
        // Shared view helpers
        // =====================================================================

        void PartyBuilder(string initial = "")
        {
            var parts = initial.StartsWith("p-mood-set-") ? initial.Substring("p-mood-set-".Length).Split('.') :
                new[] { "hpe", "", "flow", "mid", "", "" };
            string languages = parts[0], styles = parts[1], energy = parts[2], crowd = parts[3];
            var artists = parts[4].Split('_').Where(x => x.Length > 0).ToList();
            int seed = new Random().Next(10000000);
            int step = 0;
            var body = new StackPanel();
            void Draw()
            {
                body.Children.Clear();
                body.Children.Add(Heading("Build a party set   ·   " + (step + 1) + " of 3", 23));
                var pool = CatalogService.Matches(languages, styles, energy);
                void Choices(string title, string[] keys, string[] labels, Func<string,bool> selected, Action<string> change)
                {
                    body.Children.Add(Heading(title, 16));
                    var row = new WrapPanel { Margin = new Thickness(10, 0, 0, 0) };
                    for (int i = 0; i < keys.Length; i++)
                    {
                        string key = keys[i];
                        var b = Theme.MakeButton(Theme.Label((selected(key) ? "✓ " : "") + labels[i], 14,
                            selected(key) ? Theme.Green : Theme.TextBrush), labels[i], () => { change(key); Draw(); }, Theme.OutlinePill);
                        b.Margin = new Thickness(3);
                        row.Children.Add(b);
                    }
                    body.Children.Add(row);
                }
                if (step == 0)
                {
                    Choices("Languages", new[]{"h","p","e"}, new[]{"Hindi","Punjabi","English"}, k => languages.Contains(k),
                        k => languages = languages.Contains(k) ? languages.Replace(k,"") : languages + k);
                    Choices("Styles · optional", new[]{"d","t","r","e"}, new[]{"Dance & pop","Throwbacks","Hip-hop","Electronic"}, k => styles.Contains(k),
                        k => styles = styles.Contains(k) ? styles.Replace(k,"") : styles + k);
                }
                else if (step == 1)
                {
                    Choices("Energy", new[]{"peak","rise","flow","late"}, new[]{"Dance floor","Warm up","Mixed energy","Wind down"}, k => energy == k, k => energy = k);
                    Choices("Who’s here?", new[]{"small","mid","big"}, new[]{"Small group","House party","Big crowd"}, k => crowd == k, k => crowd = k);
                }
                else
                {
                    var names = pool.Select(x => MusicApp.Track(x.id)).GroupBy(t => t.artistId).Select(a => a.First()).OrderBy(t => t.artist).ToList();
                    artists.RemoveAll(id => !names.Any(t => t.artistId == id));
                    Choices("Prioritize up to 8 artists · optional", names.Select(t => t.artistId).ToArray(), names.Select(t => t.artist).ToArray(),
                        artists.Contains, k => { if (!artists.Remove(k) && artists.Count < 8) artists.Add(k); });
                }
                body.Children.Add(Heading(pool.Count == 0 ? "Try a different selection" : pool.Count + " matching songs", 15));
                var actions = new WrapPanel { Margin = new Thickness(12) };
                void Finish(bool play)
                {
                    string code = "p-mood-set-" + string.Join(".", languages, styles, energy, crowd, string.Join("_", artists), seed.ToString());
                    CloseModal();
                    Navigate(code);
                    if (play) PlayCollection(code);
                }
                actions.Children.Add(Theme.MakeButton(Theme.Label(step == 0 ? "Original Party mix" : "Back", 14, Theme.TextBrush), "Back", () => {
                    if (step == 0) { CloseModal(); Navigate("p-mood-party"); } else { step--; Draw(); }
                }, Theme.OutlinePill));
                if (step == 2) actions.Children.Add(Theme.MakeButton(Theme.Label("Preview", 14, Theme.TextBrush), "Preview", () => Finish(false), Theme.OutlinePill));
                var go = Theme.PrimaryButtonOf(null, step == 2 ? "Play set" : "Continue", () => {
                    if (step == 2) Finish(true); else { step++; Draw(); }
                });
                go.IsEnabled = pool.Count > 0;
                actions.Children.Add(go);
                body.Children.Add(actions);
            }
            Draw();
            OpenModal(new ScrollViewer { Content = body, MaxHeight = Math.Max(260, ActualHeight - 160), VerticalScrollBarVisibility = ScrollBarVisibility.Auto }, 640);
        }

        static string IconFor(CollectionInfo o)
        {
            if (o == null) return "music-2";
            if (o.Id == "liked") return "heart";
            if (o.Id == "discover") return "sparkles";
            if (o.Kind == "Artist") return "user-round";
            if (o.Kind == "Radio") return "radio";
            if (o.Kind == "History") return "history";
            if (o.Kind == "Folder") return "folder-open";
            if (o.Kind == "Album") return "disc-3";
            return "music-2";
        }

        FrameworkElement Heading(string text, double size = 24, double top = 16)
        {
            TextBlock tb = Theme.Label(text, size, Theme.TextBrush, FontWeights.Bold);
            tb.Margin = new Thickness(14, top, 8, 8);
            return tb;
        }

        bool IsCollectionPlaying(string collectionId)
        {
            return Engine != null && Engine.IsPlaying && State.source == collectionId;
        }

        Button OverlayPlayButton(string collectionId, double size = 42)
        {
            bool playing = IsCollectionPlaying(collectionId);
            Button b = new Button
            {
                Style = Theme.PlayCircleButton, Width = size, Height = size, Background = Theme.Green,
                Content = Theme.Icon(playing ? "pause" : "play", size * 0.46, Theme.Black, 2, true),
                ToolTip = playing ? "Pause" : "Play", HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom,
                Margin = new Thickness(0, 0, 8, 8)
            };
            Panel.SetZIndex(b, 3);
            b.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 12, ShadowDepth = 2, Opacity = 0.5, Color = Colors.Black };
            b.MouseEnter += (s, e) => Theme.AnimateScale(b, 1.08, 120);
            b.MouseLeave += (s, e) => Theme.AnimateScale(b, 1.0, 140);
            b.Click += (s, e) => PlayCollection(collectionId);
            return b;
        }

        FrameworkElement MakeCard(string id)
        {
            Track song = MusicApp.Track(id);
            if (song != null)
            {
                Button tile = new Button { Style = Theme.CardButton, Width = 186, ToolTip = song.name + " · " + song.artist };
                StackPanel body = new StackPanel { Width = 164 };
                body.Children.Add(Theme.Art(song.image ?? "", 164, 164, 8, "music-2", 46));
                TextBlock title = Theme.Label(song.name, 14.5, Theme.TextBrush, FontWeights.SemiBold);
                title.Margin = new Thickness(0, 10, 0, 3);
                body.Children.Add(title);
                body.Children.Add(Theme.Label(song.artist, 12.5, Theme.Muted));
                tile.Content = body;
                tile.Click += (sender, args) => PlaySingle(song.id);
                tile.ContextMenu = BuildTrackMenu(song, null, "radio");
                return tile;
            }
            CollectionInfo o = CatalogService.ResolveCollection(id);
            if (o == null) return null;
            const double artSize = 164;
            Button card = new Button { Style = Theme.CardButton, Width = 186, Margin = new Thickness(0, 0, 4, 0), Tag = o.Id };
            // clip so the play badge is not cut off
            StackPanel sp = new StackPanel { ClipToBounds = false };
            Grid artWrap = new Grid { Width = artSize, Height = artSize, ClipToBounds = false };
            bool round = o.Kind == "Artist";
            Border art = Theme.Art(o.Image, artSize, artSize, round ? artSize / 2 : 8, IconFor(o), 46, o.Id == "liked" ? "#4B2E9A" : (o.Id == "discover" ? "#1D5A3A" : ""));
            artWrap.Children.Add(art);
            // subtle zoom layer for hover feedback
            Border gloss = new Border { CornerRadius = new CornerRadius(round ? artSize / 2 : 8), Background = new SolidColorBrush(Color.FromArgb(0, 0, 0, 0)), IsHitTestVisible = false };
            artWrap.Children.Add(gloss);
            artWrap.Children.Add(OverlayPlayButton(o.Id));
            sp.Children.Add(artWrap);
            TextBlock name = Theme.Label(o.Name, 14.5, Theme.TextBrush, FontWeights.SemiBold);
            name.Margin = new Thickness(2, 10, 2, 0);
            sp.Children.Add(name);
            TextBlock caption = Theme.Label(CatalogService.Caption(o), 12.5, Theme.Muted);
            caption.Margin = new Thickness(2, 3, 2, 2);
            sp.Children.Add(caption);
            card.Content = sp;
            if (SystemParameters.ClientAreaAnimation) card.MouseEnter += (s, e) => { art.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0.82, TimeSpan.FromMilliseconds(150))); };
            if (SystemParameters.ClientAreaAnimation) card.MouseLeave += (s, e) => { art.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(180))); };
            card.Click += (s, e) => Navigate(o.Id);
            card.ContextMenu = BuildCollectionMenu(o);
            return card;
        }

        FrameworkElement BuildShelf(string name, IEnumerable<string> ids, string key, bool horizontal = true)
        {
            StackPanel cards = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(6, 0, 6, 6) };
            int count = 0;
            foreach (string id in ids)
            {
                FrameworkElement card = MakeCard(id);
                if (card == null) continue;
                cards.Children.Add(card);
                count++;
            }
            if (count == 0) return null;
            StackPanel section = new StackPanel { Margin = new Thickness(0, 0, 0, 14) };
            Grid head = new Grid { Margin = new Thickness(14, 16, 10, 4) };
            Ui.SetColumns(head, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            head.Children.Add(Theme.Label(name, 22, Theme.TextBrush, FontWeights.Bold));
            section.Children.Add(head);
            ScrollViewer sv = Theme.Scroll(cards, false, true);
            sv.Margin = new Thickness(0);
            section.Children.Add(sv);
            return section;
        }

        // =====================================================================
        void PlaySingle(string id)
        {
            if (State.id == id) TogglePlay();
            else PlayTrack(id, State.source == "radio" ? State.queue.Where(x => x != id).ToList() : new List<string>(), "radio");
        }
        // Home
        // =====================================================================

        FrameworkElement BuildHomeView()
        {
            HomeData data = CatalogService.Home();
            StackPanel root = new StackPanel();
            Track lead = data.Lead;

            listenerLabel = Theme.Label(listenerText, 14, Theme.Green, FontWeights.SemiBold);
            listenerLabel.Margin = new Thickness(14, 4, 0, 4);
            root.Children.Add(listenerLabel);
            // Hero
            Grid hero = new Grid { Height = 252, Margin = new Thickness(8, 6, 8, 10) };
            LinearGradientBrush heroBg = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
            heroBg.GradientStops.Add(new GradientStop(Color.FromRgb(0x3B, 0x29, 0x63), 0));
            heroBg.GradientStops.Add(new GradientStop(Color.FromRgb(0x22, 0x1A, 0x33), 0.6));
            heroBg.GradientStops.Add(new GradientStop(Color.FromRgb(0x17, 0x17, 0x17), 1));
            heroBg.Freeze();
            Border heroBorder = new Border { CornerRadius = new CornerRadius(16), Background = heroBg };
            hero.Children.Add(heroBorder);

            Grid heroInner = new Grid { Margin = new Thickness(30, 24, 30, 26) };
            Ui.SetColumns(heroInner, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            StackPanel text = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            TextBlock eyebrow = Theme.Label(lead != null && State.recent.Contains(lead.id) ? "JUMP BACK IN" : "SONG OF THE DAY", 12, new SolidColorBrush(Color.FromRgb(0xB9, 0xA8, 0xE8)), FontWeights.SemiBold);
            text.Children.Add(eyebrow);
            TextBlock h1 = Theme.Label(lead?.name ?? "Lofi Music", 36, Theme.TextBrush, FontWeights.Bold);
            h1.Margin = new Thickness(0, 8, 0, 6);
            text.Children.Add(h1);
            TextBlock sub = Theme.Label(lead?.artist ?? "Browse your library", 14.5, new SolidColorBrush(Color.FromRgb(0xD0, 0xCB, 0xDB)), FontWeights.Normal, true);
            sub.MaxWidth = 520; sub.HorizontalAlignment = HorizontalAlignment.Left;
            sub.Margin = new Thickness(0, 0, 0, 16);
            text.Children.Add(sub);
            StackPanel heroButtons = new StackPanel { Orientation = Orientation.Horizontal };
            Button playDaily = Theme.PrimaryButtonOf("play", lead == null ? "Browse songs" :
                (State.id == lead.id && Engine.IsPlaying ? "Pause" : "Play"), () =>
            {
                if (lead != null) PlaySingle(lead.id);
                else Navigate("search");
            });
            heroButtons.Children.Add(playDaily);
            Button openDiscover = Theme.MakeButton(Theme.Label("Discover Weekly", 14, Theme.TextBrush, FontWeights.SemiBold), "Open Discover Weekly", () => Navigate("discover"), Theme.OutlinePill);
            openDiscover.Margin = new Thickness(10, 0, 0, 0);
            openDiscover.Padding = new Thickness(20, 11, 20, 11);
            heroButtons.Children.Add(openDiscover);
            text.Children.Add(heroButtons);
            heroInner.Children.Add(text);

            string heroArt = lead?.image ?? "";
            if (!string.IsNullOrEmpty(heroArt))
            {
                Border art = Theme.Art(heroArt, 168, 168, 18, "music-2", 54);
                art.VerticalAlignment = VerticalAlignment.Center;
                art.Margin = new Thickness(24, 0, 6, 0);
                art.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 30, ShadowDepth = 6, Opacity = 0.5, Color = Colors.Black };
                Ui.Place(art, 1, 0);
                heroInner.Children.Add(art);
            }
            hero.Children.Add(heroInner);
            root.Children.Add(hero);

            root.Children.Add(Heading("Moods & events", 22, 12));
            WrapPanel moods = new WrapPanel { Margin = new Thickness(14, 2, 6, 12) };
            string[] symbols = { "sparkles", "car", "audio-lines", "moon", "headphones", "heart" };
            foreach (MixInfo mood in MusicApp.Catalog.mixes.Where(m => m.id.StartsWith("p-mood-")))
            {
                string moodId = mood.id;
                Button choice = Theme.MakeButton(PillText(symbols[moods.Children.Count % symbols.Length], mood.name),
                    mood.description, () => { if (moodId == "p-mood-party") PartyBuilder(); else Navigate(moodId); }, Theme.OutlinePill);
                choice.Padding = new Thickness(15, 10, 15, 10);
                choice.Margin = new Thickness(0, 0, 8, 8);
                moods.Children.Add(choice);
            }
            root.Children.Add(moods);

            // Quick pins
            if (data.Pins.Count > 0)
            {
                UniformGrid pins = new UniformGrid { Columns = 4, Margin = new Thickness(4, 0, 4, 12) };
                foreach (string pinId in data.Pins)
                {
                    CollectionInfo o = CatalogService.ResolveCollection(pinId);
                    if (o == null) continue;
                    Button b = new Button { Style = Theme.CardButton, Padding = new Thickness(8), Margin = new Thickness(4, 4, 4, 4), Height = 62, Tag = pinId };
                    b.Background = Theme.Surface;
                    Grid pg = new Grid();
                    Ui.SetColumns(pg, GridLength.Auto, new GridLength(1, GridUnitType.Star));
                    Border art = Theme.Art(o.Image, 46, 46, o.Kind == "Artist" ? 23 : 5, IconFor(o), 18, o.Id == "liked" ? "#4B2E9A" : "");
                    pg.Children.Add(art);
                    TextBlock lbl = Theme.Label(o.Name, 14, Theme.TextBrush, FontWeights.SemiBold);
                    lbl.Margin = new Thickness(11, 0, 4, 0);
                    Ui.Place(lbl, 1, 0);
                    pg.Children.Add(lbl);
                    b.Content = pg;
                    string target = pinId;
                    b.Click += (s, e) => Navigate(target);
                    pins.Children.Add(b);
                }
                root.Children.Add(pins);
            }

            // Shelves
            foreach (ShelfData shelf in data.Shelves)
            {
                FrameworkElement view = BuildShelf(shelf.Name, shelf.Ids, shelf.Key);
                if (view != null) root.Children.Add(view);
            }
            if (root.Children.Count == 0) root.Children.Add(Heading("Welcome to Lofi Music", 28));
            return root;
        }

        // =====================================================================
        // Collection / playlist / artist / album page
        // =====================================================================

        FrameworkElement BuildCollectionView(CollectionInfo col)
        {
            StackPanel root = new StackPanel();
            bool liked = col.Id == "liked", files = col.Id == "files", youtube = col.Id == "youtube", artist = col.Kind == "Artist", history = col.Id == "history";

            // hero
            Grid hero = new Grid { Margin = new Thickness(8, 6, 8, 4) };
            LinearGradientBrush heroBg = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
            Color c1 = col.Id == "liked" ? Color.FromRgb(0x3D, 0x27, 0x86) : col.Id == "discover" ? Color.FromRgb(0x1C, 0x53, 0x3A) : col.Kind == "Artist" ? Color.FromRgb(0x45, 0x2E, 0x38) : Color.FromRgb(0x33, 0x2B, 0x4C);
            heroBg.GradientStops.Add(new GradientStop(c1, 0));
            heroBg.GradientStops.Add(new GradientStop(Color.FromRgb(0x1C, 0x1C, 0x1C), 1));
            heroBg.Freeze();
            hero.Children.Add(new Border { CornerRadius = new CornerRadius(16), Background = heroBg });

            Grid inner = new Grid { Margin = new Thickness(26, 24, 26, 24) };
            Ui.SetColumns(inner, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            bool round = col.Kind == "Artist";
            Border art = Theme.Art(col.Image, 192, 192, round ? 96 : 10, IconFor(col), 64, liked ? "#4B2E9A" : "");
            art.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 26, ShadowDepth = 6, Opacity = 0.5, Color = Colors.Black };
            inner.Children.Add(art);
            StackPanel text = new StackPanel { Margin = new Thickness(26, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
            string kindLabel = col.Kind == "Playlist" ? (col.Editable ? "PLAYLIST" : (col.Id.StartsWith("p") || col.Id.StartsWith("d") ? "MIX" : "PLAYLIST")) : col.Kind.ToUpperInvariant();
            text.Children.Add(Theme.Label(kindLabel, 12, new SolidColorBrush(Color.FromRgb(0xDD, 0xD5, 0xEE)), FontWeights.SemiBold));
            TextBlock h1 = Theme.Label(col.Name, 42, Theme.TextBrush, FontWeights.Bold, true);
            h1.Margin = new Thickness(0, 8, 0, 6);
            text.Children.Add(h1);
            if (!string.IsNullOrEmpty(col.Description))
            {
                TextBlock desc = Theme.Label(col.Description, 14, Theme.Muted, FontWeights.Normal, true);
                desc.Margin = new Thickness(0, 0, 0, 6);
                desc.MaxWidth = 560; desc.HorizontalAlignment = HorizontalAlignment.Left;
                text.Children.Add(desc);
            }
            double total = 0;
            foreach (string id in col.Ids) { Track t = MusicApp.Track(id); if (t != null) total += t.duration; }
            string meta = (col.Id == "liked" || files || history || youtube || col.Editable ? ("You") : (col.Artist != "" ? col.Artist : "Lofi Music"));
            string metaLine = meta + "  •  " + CatalogService.Qty(col.Ids.Count);
            if (total > 0) metaLine += "  •  " + FmtLong(total);
            text.Children.Add(Theme.Label(metaLine, 13.5, Theme.Muted));
            Ui.Place(text, 1, 0);
            inner.Children.Add(text);
            hero.Children.Add(inner);
            root.Children.Add(hero);

            // actions
            StackPanel actions = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(16, 16, 8, 12) };
            bool playingThis = IsCollectionPlaying(col.Id);
            Button play = Theme.PrimaryButtonOf(playingThis ? "pause" : "play", playingThis ? "Pause" : "Play", () => PlayCollection(col.Id));
            play.Padding = new Thickness(28, 13, 28, 13);
            actions.Children.Add(play);

            StackPanel shSp = new StackPanel { Orientation = Orientation.Horizontal };
            shSp.Children.Add(Theme.Icon("shuffle", 17, State.shuffle ? Theme.Green : Theme.TextBrush, 2));
            TextBlock shTb = Theme.Label("Shuffle", 14, Theme.TextBrush, FontWeights.SemiBold);
            shTb.Margin = new Thickness(8, 0, 0, 0);
            shSp.Children.Add(shTb);
            Button shuffleBtn = Theme.MakeButton(shSp, "Shuffle", ToggleShuffle, Theme.OutlinePill);
            shuffleBtn.Padding = new Thickness(20, 12, 20, 12);
            shuffleBtn.Margin = new Thickness(12, 0, 0, 0);
            actions.Children.Add(shuffleBtn);

            if (col.Editable)
            {
                Button edit = Theme.MakeButton(PillText("pencil", "Edit"), "Edit playlist", () => ShowPlaylistEditor(col.Id), Theme.OutlinePill);
                edit.Padding = new Thickness(20, 12, 20, 12); edit.Margin = new Thickness(10, 0, 0, 0);
                actions.Children.Add(edit);
            }
            if (col.Id.StartsWith("p-mood-set-") || col.Id == "p-mood-party")
            {
                var tools = new WrapPanel { Margin = new Thickness(14, 0, 0, 10) };
                tools.Children.Add(Theme.MakeButton(PillText("sparkles", "Build a party set"), "Choose party music", () => PartyBuilder(col.Id), Theme.OutlinePill));
                if (col.Id.StartsWith("p-mood-set-"))
                    tools.Children.Add(Theme.MakeButton(PillText("link", "Copy set link"), "Share on lofimusic.in", () => {
                        try { Clipboard.SetText("https://lofimusic.in/#" + col.Id); Toast("Party link copied"); }
                        catch { Toast("Clipboard unavailable"); }
                    }, Theme.OutlinePill));
                root.Children.Add(tools);
            }
            if (files)
            {
                Button import = Theme.MakeButton(PillText("upload", "Import audio"), "Import audio files", ImportLocalFiles, Theme.OutlinePill);
                import.Padding = new Thickness(20, 12, 20, 12); import.Margin = new Thickness(10, 0, 0, 0);
                actions.Children.Add(import);
            }
            if (youtube)
            {
                Button add = Theme.MakeButton(PillText("search", "Find songs"), "Search for songs", () => { FocusSearch(); }, Theme.OutlinePill);
                add.Padding = new Thickness(20, 12, 20, 12); add.Margin = new Thickness(10, 0, 0, 0);
                actions.Children.Add(add);
            }
            if (artist)
            {
                bool following = State.saved.Contains(col.Id);
                Button follow = Theme.MakeButton(PillText(following ? "circle-check" : "circle-plus", following ? "Following" : "Follow"), "Follow artist", () => ToggleFollowArtist(col.Id), Theme.OutlinePill);
                follow.Padding = new Thickness(20, 12, 20, 12); follow.Margin = new Thickness(10, 0, 0, 0);
                actions.Children.Add(follow);
            }
            Button more = Theme.IconBtn("ellipsis", 22, "More options", null, Theme.TextBrush);
            more.Margin = new Thickness(8, 0, 0, 0);
            more.Click += (s, e) =>
            {
                ContextMenu cm = BuildCollectionMenu(col);
                cm.PlacementTarget = more; cm.Placement = PlacementMode.Bottom; cm.IsOpen = true;
            };
            actions.Children.Add(more);

            if (col.Editable && col.Ids.Count > 0)
            {
                Button addSongs = Theme.IconBtn("list-plus", 20, "Add songs from your library", () => ShowAddSongsDialog(col.Id));
                actions.Children.Add(addSongs);
            }
            root.Children.Add(actions);

            List<string> ids = col.Ids.Where(id => MusicApp.Track(id) != null).ToList();
            if (ids.Count == 0)
            {
                StackPanel empty = new StackPanel { Margin = new Thickness(20, 34, 20, 30), HorizontalAlignment = HorizontalAlignment.Left };
                string title = liked ? "Songs you like will appear here" : youtube ? "Search for songs above, or paste a video link in the search box" : files ? "Import your own MP3, M4A, WAV, FLAC or OGG files — free, and they stay on this device" : history ? "Your history starts with a play" : col.Editable ? "Add your first songs" : "Nothing here yet";
                empty.Children.Add(Theme.Label(title, 19, Theme.TextBrush, FontWeights.SemiBold, true));
                empty.Children.Add(Theme.Label("Songs you add show up here, ready to play.", 14, Theme.Muted, FontWeights.Normal, true));
                Button cta = files ? Theme.PrimaryButtonOf("upload", "Choose files", ImportLocalFiles)
                    : col.Editable ? Theme.PrimaryButtonOf("list-plus", "Add songs", () => ShowAddSongsDialog(col.Id))
                    : youtube ? Theme.PrimaryButtonOf("search", "Find music", () => FocusSearch())
                    : Theme.PrimaryButtonOf("search", "Find music", () => Navigate("search"));
                cta.HorizontalAlignment = HorizontalAlignment.Left; cta.Margin = new Thickness(0, 16, 0, 0);
                empty.Children.Add(cta);
                root.Children.Add(empty);
            }
            else
            {
                // table header
                Grid head = new Grid { Margin = new Thickness(16, 8, 16, 6) };
                Ui.SetColumns(head, new GridLength(34), new GridLength(5, GridUnitType.Star), new GridLength(3, GridUnitType.Star), new GridLength(44), new GridLength(60), new GridLength(40));
                TextBlock numHead = Theme.Label("#", 12, Theme.Muted); numHead.HorizontalAlignment = HorizontalAlignment.Center; head.Children.Add(numHead);
                TextBlock titleHead = Theme.Label("TITLE", 11.5, Theme.Muted, FontWeights.SemiBold); titleHead.Margin = new Thickness(12, 0, 0, 0); Ui.Place(titleHead, 1, 0); head.Children.Add(titleHead);
                TextBlock albumHead = Theme.Label("ALBUM", 11.5, Theme.Muted, FontWeights.SemiBold); Ui.Place(albumHead, 2, 0); head.Children.Add(albumHead);
                UIElement clock = Theme.Icon("clock-3", 15, Theme.Muted, 2); ((FrameworkElement)clock).HorizontalAlignment = HorizontalAlignment.Center; Ui.Place(clock, 4, 0); head.Children.Add(clock);
                root.Children.Add(head);
                Border line = new Border { Height = 1, Background = Theme.Line, Margin = new Thickness(16, 0, 16, 6) };
                root.Children.Add(line);
                for (int i = 0; i < ids.Count; i++)
                {
                    FrameworkElement row = BuildTrackRow(ids[i], i, ids, col.Id, true);
                    if (row != null) root.Children.Add(row);
                }
                if (col.Kind == "Album" || artist || col.Editable)
                {
                    string anchorId = ids.Count > 0 ? ids[0] : null;
                    Track anchor = anchorId != null ? MusicApp.Track(anchorId) : null;
                    if (anchor != null)
                    {
                        List<string> recIds = CatalogService.Recommend(MusicApp.AllTracks(), State, anchor)
                            .Where(id => !ids.Contains(id)).Take(10).ToList();
                        FrameworkElement similar = BuildShelf(col.Kind == "Album" ? "More like this" : col.Editable ? "Recommended to add" : "More from this artist", recIds, "similar");
                        if (similar != null)
                        {
                            Border spacer = new Border { Height = 16 };
                            root.Children.Add(spacer);
                            root.Children.Add(similar);
                        }
                    }
                }
                if (col.Kind == "Artist")
                {
                    List<string> albumIds = MusicApp.Catalog.albums.Where(a => a.artistId == col.Id).Select(a => a.id).ToList();
                    FrameworkElement albumsShelf = BuildShelf("Albums", albumIds, "albums");
                    if (albumsShelf != null) { root.Children.Add(new Border { Height = 14 }); root.Children.Add(albumsShelf); }
                }
            }
            return root;
        }

        StackPanel PillText(string icon, string text)
        {
            StackPanel sp = new StackPanel { Orientation = Orientation.Horizontal };
            sp.Children.Add(Theme.Icon(icon, 17, Theme.TextBrush, 2));
            TextBlock tb = Theme.Label(text, 14, Theme.TextBrush, FontWeights.SemiBold);
            tb.Margin = new Thickness(8, 0, 0, 0);
            sp.Children.Add(tb);
            return sp;
        }

        void ToggleFollowArtist(string artistId)
        {
            if (string.IsNullOrEmpty(artistId)) return;
            if (State.saved.Contains(artistId)) { State.saved.Remove(artistId); Toast("Unfollowed artist"); }
            else { State.saved.Add(artistId); Toast("Added to Your Library"); }
            SaveNow();
            RenderContent(true);
            RenderSidebarLibrary();
        }

        FrameworkElement BuildTrackRow(string id, int index, List<string> contextIds, string contextSource, bool showAlbum)
        {
            Track t = MusicApp.Track(id);
            if (t == null) return null;
            bool active = State.id == id;
            bool playing = active && Engine.IsPlaying;
            Border wrap = new Border { CornerRadius = new CornerRadius(6), Background = Brushes.Transparent, Margin = new Thickness(8, 0, 8, 2) };
            Grid g = new Grid { Height = 56 };
            Ui.SetColumns(g, new GridLength(34), new GridLength(5, GridUnitType.Star), new GridLength(3, GridUnitType.Star), new GridLength(44), new GridLength(60), new GridLength(40));

            // index / equalizer marker
            if (active && playing) g.Children.Add(Theme.Icon("audio-lines", 17, Theme.Green, 2.2));
            else
            {
                TextBlock num = Theme.Label((index + 1).ToString(), 13.5, active ? Theme.Green : Theme.Muted);
                num.HorizontalAlignment = HorizontalAlignment.Center;
                g.Children.Add(num);
            }

            // title cell
            Button titleBtn = new Button { Style = Theme.FlatButton, HorizontalContentAlignment = HorizontalAlignment.Stretch, Padding = new Thickness(4, 4, 4, 4) };
            Grid tg = new Grid();
            Ui.SetColumns(tg, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            Border art = Theme.Art(t.image, 40, 40, 4, IconForTrack(t), 17);
            tg.Children.Add(art);
            StackPanel lines = new StackPanel { Margin = new Thickness(11, 0, 6, 0), VerticalAlignment = VerticalAlignment.Center };
            lines.Children.Add(Theme.Label(t.name, 14.5, active ? Theme.Green : Theme.TextBrush, FontWeights.Medium));
            lines.Children.Add(Theme.Label(t.artist, 12.5, Theme.Muted));
            Ui.Place(lines, 1, 0);
            tg.Children.Add(lines);
            titleBtn.Content = tg;
            titleBtn.Click += (s, e) => StartList(contextIds, id, contextSource);
            Ui.Place(titleBtn, 1, 0);
            g.Children.Add(titleBtn);

            // album cell
            string albumText = t.IsLocal ? "Local Files" : t.album;
            if (!string.IsNullOrEmpty(t.albumId) && MusicApp.Catalog.albums.Any(a => a.id == t.albumId))
            {
                Button albumBtn = new Button { Style = Theme.FlatButton, HorizontalContentAlignment = HorizontalAlignment.Left, Padding = new Thickness(6, 5, 6, 5) };
                albumBtn.Content = Theme.Label(albumText, 13.5, Theme.Muted);
                albumBtn.MouseEnter += (s, e) => albumBtn.Foreground = Theme.TextBrush;
                string albumId = t.albumId;
                albumBtn.Click += (s, e) => Navigate(albumId);
                Ui.Place(albumBtn, 2, 0);
                g.Children.Add(albumBtn);
            }
            else
            {
                TextBlock album = Theme.Label(t.IsLocal ? albumText : (string.IsNullOrEmpty(t.yt) ? albumText : "Online"), 13.5, Theme.Muted);
                album.Margin = new Thickness(6, 0, 6, 0);
                Ui.Place(album, 2, 0);
                g.Children.Add(album);
            }

            // like
            Button heart = MakeHeartButton(t.id);
            heart.HorizontalAlignment = HorizontalAlignment.Center;
            Ui.Place(heart, 3, 0);
            g.Children.Add(heart);

            // duration
            TextBlock dur = Theme.Label(Fmt(t.duration), 13, Theme.Muted);
            dur.HorizontalAlignment = HorizontalAlignment.Right; dur.Margin = new Thickness(0, 0, 14, 0);
            Ui.Place(dur, 4, 0);
            g.Children.Add(dur);

            // more
            Button more = Theme.IconBtn("ellipsis", 18, "Options for " + t.name, null);
            more.HorizontalAlignment = HorizontalAlignment.Center;
            more.Click += (s, e) =>
            {
                ContextMenu cm = BuildTrackMenu(t, contextIds, contextSource);
                cm.PlacementTarget = more; cm.Placement = PlacementMode.Bottom; cm.IsOpen = true;
            };
            Ui.Place(more, 5, 0);
            g.Children.Add(more);

            wrap.Child = g;
            Brush activeBg = active ? new SolidColorBrush(Color.FromRgb(0x1B, 0x26, 0x1E)) : Brushes.Transparent;
            wrap.Background = activeBg;
            wrap.MouseEnter += (s, e) => { if (!active) wrap.Background = new SolidColorBrush(Color.FromRgb(0x1E, 0x1E, 0x1E)); };
            wrap.MouseLeave += (s, e) => { wrap.Background = activeBg; };
            wrap.ContextMenu = BuildTrackMenu(t, contextIds, contextSource);
            return wrap;
        }

        static string IconForTrack(Track t)
        {
            if (t == null) return "music-2";
            if (t.IsLocal) return "file-audio-2";
            if (t.id == StateIdForIcon) return "music-2";
            return "music-2";
        }
        const string StateIdForIcon = "__none__";

        Button MakeHeartButton(string trackId)
        {
            bool liked = State.likes.Contains(trackId);
            Button b = new Button { Style = Theme.FlatButton, Width = 34, Height = 34, Content = Theme.Icon("heart", 18, liked ? Theme.Green : Theme.Muted, 2, liked), ToolTip = liked ? "Remove from Liked Songs" : "Add to Liked Songs" };
            b.Click += (s, e) => ToggleLike(trackId);
            b.MouseEnter += (s, e) => { if (!State.likes.Contains(trackId)) SetIconColorManual(b, Theme.TextBrush); };
            b.MouseLeave += (s, e) => { if (!State.likes.Contains(trackId)) SetIconColorManual(b, Theme.Muted); };
            return b;
        }

        static void SetIconColorManual(Button b, Brush brush)
        {
            System.Windows.Shapes.Path p = b.Content as System.Windows.Shapes.Path;
            if (p == null) return;
            if (p.Fill != null) p.Fill = brush; else p.Stroke = brush;
        }

        // ---- Context menus ----

        ContextMenu BuildCollectionMenu(CollectionInfo col)
        {
            ContextMenu cm = MakeMenu();
            if (col == null) return cm;
            cm.Items.Add(MenuItemFor("Play", () => PlayCollection(col.Id)));
            cm.Items.Add(MenuItemFor("Shuffle play", () =>
            {
                if (!State.shuffle) { State.shuffle = true; SaveNow(); }
                StartList(col.Ids, null, col.Id);
            }));
            List<string> targets = new List<string> { "liked" };
            foreach (Playlist p in State.custom) targets.Add(p.id);
            if (col.Editable)
            {
                cm.Items.Add(new Separator());
                cm.Items.Add(MenuItemFor("Edit playlist", () => ShowPlaylistEditor(col.Id)));
                cm.Items.Add(MenuItemFor("Add songs", () => ShowAddSongsDialog(col.Id)));
                cm.Items.Add(MenuItemFor("Delete playlist", () => DeletePlaylist(col.Id)));
                return cm;
            }
            if (col.Kind == "Artist")
            {
                cm.Items.Add(new Separator());
                cm.Items.Add(MenuItemFor(State.saved.Contains(col.Id) ? "Unfollow artist" : "Follow artist", () => ToggleFollowArtist(col.Id)));
                return cm;
            }
            if (col.Kind == "Album")
            {
                cm.Items.Add(new Separator());
                cm.Items.Add(MenuItemFor("Remove album from Your Library", () =>
                {
                    State.saved.Remove(col.Id);
                    foreach (string id in col.Ids) { State.likes.Remove(id); }
                    SaveNow(); RenderAll(false);
                }));
                return cm;
            }
            if (col.Id == "discover" || col.Id == "radio" || col.Id.StartsWith("d") || col.Id.StartsWith("p") || col.Id == "files" || col.Id == "history" || col.Id == "youtube") return cm;
            // saved collections (mixes / liked)
            cm.Items.Add(new Separator());
            bool saved = State.saved.Contains(col.Id);
            cm.Items.Add(MenuItemFor(saved ? "Remove from Your Library" : "Save to Your Library", () =>
            {
                if (saved) State.saved.Remove(col.Id); else { State.saved.Add(col.Id); Toast("Saved to Your Library"); }
                SaveNow(); RenderSidebarLibrary(); RenderContent(true);
            }));
            return cm;
        }

        static ContextMenu MakeMenu()
        {
            ContextMenu cm = new ContextMenu();
            cm.Placement = PlacementMode.MousePoint;
            return cm;
        }

        static MenuItem MenuItemFor(string header, Action click)
        {
            MenuItem mi = new MenuItem { Header = header };
            mi.Click += (s, e) => { if (click != null) click(); };
            return mi;
        }

        ContextMenu BuildTrackMenu(Track t, List<string> contextIds, string contextSource)
        {
            ContextMenu cm = MakeMenu();
            if (t == null) return cm;
            List<string> ids = contextIds != null ? contextIds.ToList() : new List<string> { t.id };
            cm.Items.Add(MenuItemFor("Play", () => StartList(ids, t.id, contextSource)));
            cm.Items.Add(MenuItemFor("Play next", () => Enqueue(t.id, true)));
            cm.Items.Add(MenuItemFor("Add to queue", () => Enqueue(t.id, false)));
            cm.Items.Add(new Separator());
            bool liked = State.likes.Contains(t.id);
            cm.Items.Add(MenuItemFor(liked ? "Remove from Liked Songs" : "Add to Liked Songs", () => ToggleLike(t.id)));

            // add to playlist submenu
            MenuItem addTo = new MenuItem { Header = "Add to playlist" };
            foreach (Playlist p in State.custom)
            {
                string pid = p.id;
                addTo.Items.Add(MenuItemFor(p.name, () => AddToPlaylist(pid, t.id)));
            }
            if (addTo.Items.Count > 0) addTo.Items.Add(new Separator());
            addTo.Items.Add(MenuItemFor("New playlist…", () =>
            {
                string newId = CreatePlaylistWithPrompt();
                if (newId != null) AddToPlaylist(newId, t.id);
            }));
            cm.Items.Add(addTo);

            if (!t.IsLocal && !string.IsNullOrEmpty(t.yt))
            {
                Track copy = MusicApp.AllLocalTracksReady().FirstOrDefault(x => x.sourceId == t.id);
                if (copy == null) cm.Items.Add(MenuItemFor("Add your file for offline listening…", () => ImportLocalFiles(t)));
                else cm.Items.Add(MenuItemFor("Play offline copy", () => StartList(new[] { copy.id }, copy.id, "files")));
                bool savedYt = State.youtube.Any(x => x.id == t.id);
                cm.Items.Add(new Separator());
                cm.Items.Add(MenuItemFor(savedYt ? "Remove from Saved songs" : "Save to Saved songs", () => ToggleSaveTrack(t)));
            }
            if (t.IsLocal)
            {
                cm.Items.Add(new Separator());
                cm.Items.Add(MenuItemFor("Remove from library", () => RemoveLocalTrack(t.id)));
            }

            bool hasNav = false;
            if (!string.IsNullOrEmpty(t.artistId) && MusicApp.Catalog.artists.Any(a => a.id == t.artistId))
            {
                cm.Items.Add(new Separator());
                string aid = t.artistId;
                cm.Items.Add(MenuItemFor("Go to artist", () => Navigate(aid)));
                hasNav = true;
            }
            if (!string.IsNullOrEmpty(t.albumId) && MusicApp.Catalog.albums.Any(a => a.id == t.albumId))
            {
                if (!hasNav) { cm.Items.Add(new Separator()); hasNav = true; }
                string alid = t.albumId;
                cm.Items.Add(MenuItemFor("Go to album", () => Navigate(alid)));
            }
            if (!t.IsLocal && !string.IsNullOrEmpty(t.yt))
            {
                cm.Items.Add(new Separator());
                string vid = t.yt;
                cm.Items.Add(MenuItemFor("Copy YouTube link", () => CopyLink(vid)));
            }
            return cm;
        }

        // =====================================================================
        // Search
        // =====================================================================

        FrameworkElement BuildSearchView()
        {
            string q = SearchText.Trim();
            StackPanel root = new StackPanel();
            if (q.Length == 0)
            {
                StackPanel head = new StackPanel { Margin = new Thickness(16, 14, 16, 4) };
                head.Children.Add(Theme.Label("Search", 30, Theme.TextBrush, FontWeights.Bold));
                head.Children.Add(Theme.Label("Find songs, artists, albums and playlists — or paste a YouTube link.", 14.5, Theme.Muted));
                root.Children.Add(head);
                WrapPanel wrap = new WrapPanel { Margin = new Thickness(8, 14, 8, 8) };
                foreach (MixInfo mix in MusicApp.Catalog.mixes)
                {
                    FrameworkElement card = MakeCard(mix.id);
                    if (card != null) wrap.Children.Add(card);
                }
                root.Children.Add(Heading("Explore playlists", 22, 6));
                root.Children.Add(wrap);
                return root;
            }

            // local results
            SearchResults local = CatalogService.Search(q);
            bool anyLocal = local.Songs.Count > 0 || local.Groups.Count > 0;
            if (local.Groups.Count > 0)
            {
                FrameworkElement groups = BuildShelf("Artists, albums and playlists", local.Groups, "matches");
                if (groups != null) root.Children.Add(groups);
            }
            if (local.Songs.Count > 0)
            {
                root.Children.Add(Heading("Songs", 22, 14));
                int shown = 0;
                foreach (string id in local.Songs)
                {
                    if (shown >= 80) break;
                    FrameworkElement row = BuildTrackRow(id, shown, local.Songs, "search", true);
                    if (row == null) continue;
                    root.Children.Add(row);
                    shown++;
                }
            }

            // online section
            string linkId = YouTubeService.VideoFromLink(q);
            if (linkId != null)
            {
                Track existing = MusicApp.Track("yt" + linkId);
                bool saved = existing != null && State.youtube.Any(x => x.id == existing.id);
                string art = existing != null && !string.IsNullOrEmpty(existing.image) ? existing.image : "https://i.ytimg.com/vi/" + linkId + "/mqdefault.jpg";
                Border card = new Border { Background = Theme.Panel, CornerRadius = new CornerRadius(12), Padding = new Thickness(16), Margin = new Thickness(14, 20, 14, 10), BorderBrush = Theme.Line, BorderThickness = new Thickness(1) };
                Grid cg = new Grid();
                Ui.SetColumns(cg, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
                cg.Children.Add(Theme.Art(art, 74, 74, 6, "video", 26));
                StackPanel lines = new StackPanel { Margin = new Thickness(16, 0, 12, 0), VerticalAlignment = VerticalAlignment.Center };
                lines.Children.Add(Theme.Label("YouTube link", 16, Theme.TextBrush, FontWeights.SemiBold));
                lines.Children.Add(Theme.Label(existing != null && existing.name != "Video link" ? existing.name + " — " + existing.artist : "Play this video as a song through the embedded player.", 13.5, Theme.Muted));
                Ui.Place(lines, 1, 0);
                cg.Children.Add(lines);
                StackPanel btns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
                string vid = linkId;
                btns.Children.Add(Theme.PrimaryButtonOf("play", "Play", () => PlayYouTubeLink(vid)));
                Button save = Theme.MakeButton(PillText(saved ? "circle-check" : "circle-plus", saved ? "Saved" : "Save"), "Save to your library", () => ToggleSaveLink(vid), Theme.OutlinePill);
                save.Margin = new Thickness(10, 0, 0, 0); save.Padding = new Thickness(18, 11, 18, 11);
                btns.Children.Add(save);
                Ui.Place(btns, 2, 0);
                cg.Children.Add(btns);
                card.Child = cg;
                root.Children.Add(Heading("From a link", 22, 16));
                root.Children.Add(card);
                return root;
            }

            if (!anyLocal)
            {
                StackPanel empty = new StackPanel { Margin = new Thickness(16, 16, 16, 6) };
                empty.Children.Add(Theme.Label("Nothing in your library for “" + q + "”", 22, Theme.TextBrush, FontWeights.Bold, true));
                empty.Children.Add(Theme.Label("Searching online for songs — you can also import your own audio files or paste a YouTube link.", 14, Theme.Muted, FontWeights.Normal, true));
                root.Children.Add(empty);
            }

            if (q.Length < 2) return root;
            PrepareOnline(q);
            string key = q.ToLowerInvariant();
            string status = onlineKey == key ? onlineStatus : "idle";
            List<Track> results = onlineKey == key ? onlineResults : new List<Track>();
            root.Children.Add(Heading("Online songs", 22, 20));
            if (status == "pending" || status == "idle")
            {
                root.Children.Add(BuildHintRow("audio-lines", "Searching for songs…", null));
            }
            else if (status == "bad_key")
            {
                root.Children.Add(BuildHintRow("key", "The search API key saved in Settings was rejected. Fix the key there, or remove it to use the free keyless search.", "Search settings", () => Navigate("settings")));
            }
            else if (status == "rate_limit")
            {
                root.Children.Add(BuildHintRow("clock-3", "The free daily search limit is used up for now. Paste a YouTube link to play a song, or try searching again tomorrow.", null));
            }
            else if (status == "error")
            {
                root.Children.Add(BuildHintRow("cloud-off", "Song search is temporarily unavailable — the free public search mirrors did not respond. Paste a YouTube link to play a song, or try again in a moment.", "Try again", RetryOnline));
            }
            else if (status == "ok")
            {
                if (results.Count == 0) root.Children.Add(BuildHintRow("search", "No songs found for “" + q + "”.", null));
                else
                {
                    List<string> resIds = results.Select(t => t.id).ToList();
                    for (int i = 0; i < results.Count; i++)
                        root.Children.Add(BuildOnlineRow(results[i], i, resIds));
                }
            }
            return root;
        }

        FrameworkElement BuildHintRow(string icon, string text, string actionLabel, Action action = null)
        {
            Border b = new Border { Background = Theme.Panel, CornerRadius = new CornerRadius(10), Padding = new Thickness(16, 14, 16, 14), Margin = new Thickness(14, 2, 14, 6) };
            Grid g = new Grid();
            Ui.SetColumns(g, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            UIElement ic = Theme.Icon(icon, 18, Theme.Muted, 2);
            ((FrameworkElement)ic).VerticalAlignment = VerticalAlignment.Center;
            ic.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0.45, 1, TimeSpan.FromMilliseconds(700)) { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever });
            g.Children.Add(ic);
            TextBlock tb = Theme.Label(text, 14, Theme.Muted, FontWeights.Normal, true);
            tb.Margin = new Thickness(12, 0, 10, 0);
            Ui.Place(tb, 1, 0);
            g.Children.Add(tb);
            if (action != null)
            {
                Button b2 = Theme.MakeButton(Theme.Label(actionLabel, 13, Theme.TextBrush, FontWeights.SemiBold), actionLabel, action, Theme.OutlinePill);
                b2.Padding = new Thickness(16, 8, 16, 8);
                Ui.Place(b2, 2, 0);
                g.Children.Add(b2);
            }
            b.Child = g;
            return b;
        }

        FrameworkElement BuildOnlineRow(Track t, int index, List<string> resultIds)
        {
            if (t == null) return null;
            bool active = State.id == t.id;
            bool playing = active && Engine.IsPlaying;
            bool saved = State.youtube.Any(x => x.id == t.id);
            Border wrap = new Border { CornerRadius = new CornerRadius(6), Background = active ? new SolidColorBrush(Color.FromRgb(0x1B, 0x26, 0x1E)) : Brushes.Transparent, Margin = new Thickness(8, 0, 8, 2) };
            Brush activeBg = wrap.Background;
            Grid g = new Grid { Height = 56 };
            Ui.SetColumns(g, new GridLength(34), new GridLength(5, GridUnitType.Star), new GridLength(3, GridUnitType.Star), new GridLength(42), new GridLength(42), new GridLength(40));

            if (active && playing) g.Children.Add(Theme.Icon("audio-lines", 17, Theme.Green, 2.2));
            else
            {
                TextBlock num = Theme.Label((index + 1).ToString(), 13.5, active ? Theme.Green : Theme.Muted);
                num.HorizontalAlignment = HorizontalAlignment.Center;
                g.Children.Add(num);
            }

            Button titleBtn = new Button { Style = Theme.FlatButton, HorizontalContentAlignment = HorizontalAlignment.Stretch, Padding = new Thickness(4) };
            Grid tg = new Grid();
            Ui.SetColumns(tg, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            tg.Children.Add(Theme.Art(t.image, 40, 40, 4, "music-2", 17));
            StackPanel lines = new StackPanel { Margin = new Thickness(11, 0, 6, 0), VerticalAlignment = VerticalAlignment.Center };
            lines.Children.Add(Theme.Label(t.name, 14.5, active ? Theme.Green : Theme.TextBrush, FontWeights.Medium));
            lines.Children.Add(Theme.Label(t.artist + (t.duration > 0 ? "  •  " + Fmt(t.duration) : ""), 12.5, Theme.Muted));
            Ui.Place(lines, 1, 0);
            tg.Children.Add(lines);
            titleBtn.Content = tg;
            titleBtn.Click += (s, e) => PlaySingle(t.id);
            Ui.Place(titleBtn, 1, 0);
            g.Children.Add(titleBtn);

            TextBlock album = Theme.Label(saved ? "Saved" : "Online", 13, Theme.Muted);
            album.Margin = new Thickness(6, 0, 6, 0);
            Ui.Place(album, 2, 0);
            g.Children.Add(album);

            Button add = new Button { Style = Theme.FlatButton, Width = 34, Height = 34, HorizontalAlignment = HorizontalAlignment.Center, Content = Theme.Icon(saved ? "circle-check" : "circle-plus", 18, saved ? Theme.Green : Theme.Muted, 2), ToolTip = saved ? "Saved in your library" : "Save to your library" };
            add.Click += (s, e) => ToggleSaveTrack(t);
            Ui.Place(add, 3, 0);
            g.Children.Add(add);

            Button queueBtn = Theme.IconBtn("list-end", 18, "Add to queue", () => Enqueue(t.id, false));
            queueBtn.Width = 34; queueBtn.Height = 34; queueBtn.HorizontalAlignment = HorizontalAlignment.Center;
            queueBtn.Content = Theme.Icon("list-end", 18, Theme.Muted, 2);
            Ui.Place(queueBtn, 4, 0);
            g.Children.Add(queueBtn);

            Button more = Theme.IconBtn("ellipsis", 18, "Options for " + t.name, null);
            more.Width = 34; more.Height = 34; more.HorizontalAlignment = HorizontalAlignment.Center;
            more.Content = Theme.Icon("ellipsis", 18, Theme.Muted, 2);
            more.Click += (s, e) =>
            {
                ContextMenu cm = BuildTrackMenu(t, resultIds, "search");
                cm.PlacementTarget = more; cm.Placement = PlacementMode.Bottom; cm.IsOpen = true;
            };
            Ui.Place(more, 5, 0);
            g.Children.Add(more);

            wrap.Child = g;
            wrap.MouseEnter += (s, e) => { if (!active) wrap.Background = new SolidColorBrush(Color.FromRgb(0x1E, 0x1E, 0x1E)); };
            wrap.MouseLeave += (s, e) => { wrap.Background = activeBg; };
            wrap.ContextMenu = BuildTrackMenu(t, resultIds, "search");
            return wrap;
        }

        // ---- Online save / link helpers ----

        void ToggleSaveTrack(Track t)
        {
            if (t == null || t.IsLocal || string.IsNullOrEmpty(t.yt)) return;
            if (State.youtube.Any(x => x.id == t.id))
            {
                MusicApp.RemoveYouTubeTrack(t.id);
                Toast("Removed from Saved songs");
            }
            else
            {
                MusicApp.SaveYouTubeTrack(t);
                Toast("Saved to your library");
            }
            SaveNow();
            RenderAll(false);
        }

        void PlayYouTubeLink(string videoId)
        {
            if (string.IsNullOrEmpty(videoId)) return;
            string id = "yt" + videoId;
            Track t = MusicApp.Track(id);
            if (t == null)
            {
                t = MusicApp.MakeOnlineTrack(videoId, "Video link", "Online", "", 0);
                MusicApp.RegisterOnline(new List<Track> { t });
            }
            PlayTrack(t.id, new List<string>(), "search");
            // Resolve the real title/artist/artwork in the background.
            Task.Run(async () => await YouTubeService.OEmbed(videoId).ConfigureAwait(false)).ContinueWith(task =>
            {
                if (task.Status != TaskStatus.RanToCompletion || task.Result == null) return;
                Track meta = task.Result;
                Dispatcher.BeginInvoke(new Action(() =>
                {
                    Track cur = MusicApp.Track(id);
                    if (cur == null) return;
                    cur.name = meta.name; cur.artist = meta.artist; cur.image = meta.image;
                    if (cur.duration <= 0) cur.duration = meta.duration;
                    UpdatePlayerBar();
                    UpdateRightPanel();
                    if (route == "search") RenderContent(true);
                }));
            });
        }

        void ToggleSaveLink(string videoId)
        {
            string id = "yt" + videoId;
            Track existing = MusicApp.Track(id);
            if (existing != null && State.youtube.Any(x => x.id == id))
            {
                MusicApp.RemoveYouTubeTrack(id);
                SaveNow(); Toast("Removed from Saved songs"); RenderAll(false);
                return;
            }
            string v = videoId;
            Task.Run(async () => await YouTubeService.OEmbed(v).ConfigureAwait(false)).ContinueWith(task =>
            {
                Dispatcher.BeginInvoke(new Action(() =>
                {
                    Track meta = (task.Status == TaskStatus.RanToCompletion ? task.Result : null) ?? MusicApp.Track("yt" + v) ?? MusicApp.MakeOnlineTrack(v, "Video link", "Online", "", 0);
                    MusicApp.SaveYouTubeTrack(meta);
                    // refresh name if metadata arrived later
                    Task.Run(async () =>
                    {
                        Track full = await YouTubeService.OEmbed(v).ConfigureAwait(false);
                        if (full == null) return;
                        Dispatcher.BeginInvoke(new Action(() =>
                        {
                            Track savedTrack = State.youtube.FirstOrDefault(x => x.id == "yt" + v);
                            if (savedTrack == null) return;
                            savedTrack.name = full.name; savedTrack.artist = full.artist; savedTrack.image = full.image;
                            SaveNow();
                            if (route == "search" || route == "youtube") RenderContent(true);
                            RenderSidebarLibrary();
                            UpdatePlayerBar();
                        }));
                    });
                    Toast("Saved to your library");
                    SaveNow();
                    RenderAll(false);
                }));
            });
        }

        // =====================================================================
        // Library page
        // =====================================================================

        FrameworkElement BuildLibraryPage()
        {
            StackPanel root = new StackPanel();
            Grid head = new Grid { Margin = new Thickness(16, 14, 16, 6) };
            Ui.SetColumns(head, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            StackPanel titles = new StackPanel();
            titles.Children.Add(Theme.Label("Your Library", 30, Theme.TextBrush, FontWeights.Bold));
            titles.Children.Add(Theme.Label("Playlists, mixes, artists and albums saved on this device.", 14.5, Theme.Muted));
            head.Children.Add(titles);
            Button create = Theme.MakeButton(PillText("plus", "Create playlist"), "Create playlist", () => ShowPlaylistEditor(null), Theme.OutlinePill);
            create.Padding = new Thickness(18, 10, 18, 10);
            create.VerticalAlignment = VerticalAlignment.Center;
            Button imp = Theme.MakeButton(PillText("upload", "Import"), "Import audio files", ImportLocalFiles, Theme.OutlinePill);
            imp.Padding = new Thickness(18, 10, 18, 10); imp.Margin = new Thickness(8, 0, 0, 0); imp.VerticalAlignment = VerticalAlignment.Center;
            StackPanel rightBtns = new StackPanel { Orientation = Orientation.Horizontal };
            rightBtns.Children.Add(imp); rightBtns.Children.Add(create);
            Ui.Place(rightBtns, 1, 0);
            head.Children.Add(rightBtns);
            root.Children.Add(head);

            // filters
            StackPanel chips = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(14, 8, 14, 4) };
            foreach (string f in new[] { "All", "Playlists", "Artists", "Albums" })
            {
                string filter = f;
                Button chip = Theme.MakeButton(Theme.Label(f, 13, Theme.TextBrush, FontWeights.SemiBold), "Filter by " + f, () =>
                {
                    libFilter = filter; RenderContent(true);
                }, Theme.ChipButton);
                chip.Background = libFilter == f ? Theme.Green : Theme.Surface;
                ((TextBlock)chip.Content).Foreground = libFilter == f ? Theme.Black : Theme.TextBrush;
                chip.Margin = new Thickness(0, 0, 8, 0);
                chips.Children.Add(chip);
            }
            TextBlock sortLabel = Theme.Label("Sorted by " + libSort, 12.5, Theme.Muted);
            sortLabel.Margin = new Thickness(12, 0, 0, 0);
            chips.Children.Add(sortLabel);
            foreach (string sopt in new[] { "Recents", "Alphabetical", "Creator" })
            {
                string sort = sopt;
                Button sbtn = Theme.MakeButton(Theme.Label(sopt, 12.5, libSort == sopt ? Theme.Green : Theme.Muted, FontWeights.SemiBold), "Sort library", () =>
                {
                    libSort = sort; RenderContent(true);
                }, Theme.FlatButton);
                sbtn.Padding = new Thickness(8, 4, 8, 4);
                sbtn.Margin = new Thickness(6, 0, 0, 0);
                chips.Children.Add(sbtn);
            }
            root.Children.Add(chips);

            // ids
            List<string> ids = new List<string>();
            ids.AddRange(State.pins);
            ids.AddRange(State.custom.Select(c => c.id));
            ids.AddRange(State.saved);
            ids.AddRange(new[] { "liked", "youtube", "files" });
            ids = ids.Distinct().ToList();
            List<CollectionInfo> items = new List<CollectionInfo>();
            foreach (string id in ids)
            {
                CollectionInfo o = CatalogService.ResolveCollection(id);
                if (o == null) continue;
                if (libFilter == "Playlists" && o.Kind != "Playlist") continue;
                if (libFilter == "Artists" && o.Kind != "Artist") continue;
                if (libFilter == "Albums" && o.Kind != "Album") continue;
                items.Add(o);
            }
            if (libSort == "Recents" && State.recent.Count > 0)
            {
                Func<CollectionInfo, int> rank = o =>
                {
                    int pin = State.pins.IndexOf(o.Id);
                    if (pin >= 0) return pin - 1000;
                    int rec = State.recent.FindIndex(id => o.Ids.Contains(id));
                    return rec < 0 ? 100 : rec;
                };
                items = items.OrderBy(rank).ToList();
            }
            else if (libSort == "Alphabetical") items = items.OrderBy(o => o.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
            else if (libSort == "Creator") items = items.OrderBy(o => CatalogService.Describe(o), StringComparer.CurrentCultureIgnoreCase).ToList();

            if (items.Count == 0)
            {
                StackPanel empty = new StackPanel { Margin = new Thickness(18, 30, 18, 20) };
                empty.Children.Add(Theme.Label("No matching items", 19, Theme.TextBrush, FontWeights.SemiBold));
                empty.Children.Add(Theme.Label("Try another filter, or create a playlist of your own.", 14, Theme.Muted));
                root.Children.Add(empty);
            }
            else
            {
                WrapPanel wrap = new WrapPanel { Margin = new Thickness(8, 12, 8, 8) };
                foreach (CollectionInfo o in items)
                {
                    FrameworkElement card = MakeCard(o.Id);
                    if (card != null) { ((FrameworkElement)card).Margin = new Thickness(0, 0, 4, 10); wrap.Children.Add(card); }
                }
                root.Children.Add(wrap);
            }
            return root;
        }
    }
}
