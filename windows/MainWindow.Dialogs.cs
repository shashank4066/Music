using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;

namespace MusicDesktop
{
    public partial class MainWindow
    {
        // =====================================================================
        // Settings page
        // =====================================================================

        FrameworkElement SettingsSection(string title, string subtitle, UIElement body)
        {
            StackPanel head = new StackPanel { Margin = new Thickness(0, 0, 0, 14) };
            head.Children.Add(Theme.Label(title, 19, Theme.TextBrush, FontWeights.Bold));
            if (!string.IsNullOrEmpty(subtitle))
            {
                TextBlock sub = Theme.Label(subtitle, 13.5, Theme.Muted, FontWeights.Normal, true);
                sub.Margin = new Thickness(0, 4, 0, 0);
                head.Children.Add(sub);
            }
            StackPanel inner = new StackPanel();
            inner.Children.Add(head);
            inner.Children.Add(body);
            Border card = new Border { Background = Theme.Panel, CornerRadius = new CornerRadius(12), Padding = new Thickness(24, 20, 24, 22), Margin = new Thickness(8, 8, 8, 6), Child = inner };
            return card;
        }

        TextBox StyledInput(string placeholder, string value = "", double width = 340, bool password = false)
        {
            Border box = new Border { Background = new SolidColorBrush(Color.FromRgb(0x27, 0x27, 0x27)), CornerRadius = new CornerRadius(8), Height = 42, Padding = new Thickness(12, 0, 12, 0), Width = width };
            Grid g = new Grid();
            TextBox tb = new TextBox { FontFamily = Theme.Font, FontSize = 14.5, Foreground = Theme.TextBrush, CaretBrush = Theme.Green, Background = Brushes.Transparent, BorderThickness = new Thickness(0), VerticalContentAlignment = VerticalAlignment.Center, Text = value ?? "" };
            TextBlock ph = Theme.Label(placeholder, 14, new SolidColorBrush(Color.FromRgb(0x88, 0x88, 0x88)));
            ph.IsHitTestVisible = false;
            ph.Visibility = string.IsNullOrEmpty(value) ? Visibility.Visible : Visibility.Collapsed;
            tb.TextChanged += (s, e) => { ph.Visibility = string.IsNullOrEmpty(tb.Text) ? Visibility.Visible : Visibility.Collapsed; };
            g.Children.Add(ph); g.Children.Add(tb);
            box.Child = g;
            box.Tag = new object[] { tb, ph };
            // The TextBox is exposed through a wrapper panel so callers can simply read the Tag or find it.
            TextBox real = tb;
            real.Name = "input";
            // keep the border attached via a proxy: return tb and store border for caller-built layouts
            tb.Tag = box;
            // put the TextBox inside the Border; caller adds the Border via Wrap.
            return tb;
        }

        // Input helper that returns the outer styled Border and exposes the TextBox through Tag.
        Border InputBox(string placeholder, string value, double width, out TextBox box)
        {
            Border boxBorder = new Border { Background = new SolidColorBrush(Color.FromRgb(0x27, 0x27, 0x27)), CornerRadius = new CornerRadius(8), Height = 42, Padding = new Thickness(12, 0, 12, 0), Width = width };
            Grid g = new Grid();
            TextBox tb = new TextBox { FontFamily = Theme.Font, FontSize = 14.5, Foreground = Theme.TextBrush, CaretBrush = Theme.Green, Background = Brushes.Transparent, BorderThickness = new Thickness(0), VerticalContentAlignment = VerticalAlignment.Center, Text = value ?? "" };
            TextBlock ph = Theme.Label(placeholder, 14, new SolidColorBrush(Color.FromRgb(0x88, 0x88, 0x88)));
            ph.IsHitTestVisible = false;
            ph.Visibility = string.IsNullOrEmpty(value) ? Visibility.Visible : Visibility.Collapsed;
            tb.TextChanged += (s, e) => { ph.Visibility = string.IsNullOrEmpty(tb.Text) ? Visibility.Visible : Visibility.Collapsed; };
            g.Children.Add(ph); g.Children.Add(tb);
            boxBorder.Child = g;
            box = tb;
            return boxBorder;
        }

        FrameworkElement BuildSettingsView()
        {
            StackPanel root = new StackPanel();
            StackPanel head = new StackPanel { Margin = new Thickness(16, 14, 16, 4) };
            head.Children.Add(Theme.Label("Settings", 30, Theme.TextBrush, FontWeights.Bold));
            head.Children.Add(Theme.Label("Profiles, taste, search and playback preferences — all stored on this PC.", 14.5, Theme.Muted));
            root.Children.Add(head);

            // ---- Profile ----
            StackPanel profileBody = new StackPanel();
            Border currentCard = new Border { Background = new SolidColorBrush(Color.FromRgb(0x22, 0x22, 0x22)), CornerRadius = new CornerRadius(10), Padding = new Thickness(16, 14, 16, 14), Margin = new Thickness(0, 0, 0, 14) };
            Grid cg = new Grid();
            Ui.SetColumns(cg, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            Border avatar = new Border { Width = 48, Height = 48, CornerRadius = new CornerRadius(24), Background = Theme.Green, Child = Theme.Label(InitialOf(State.name), 20, Theme.Black, FontWeights.Bold) };
            cg.Children.Add(avatar);
            StackPanel curInfo = new StackPanel { Margin = new Thickness(14, 0, 10, 0), VerticalAlignment = VerticalAlignment.Center };
            curInfo.Children.Add(Theme.Label(State.name ?? "Music Fan", 16.5, Theme.TextBrush, FontWeights.SemiBold));
            curInfo.Children.Add(Theme.Label("Active profile  •  " + State.likes.Count + " liked  •  " + State.custom.Count + " playlists  •  " + State.favorites.Count + " favorite artists", 12.5, Theme.Muted));
            Ui.Place(curInfo, 1, 0);
            cg.Children.Add(curInfo);
            Button editTaste = Theme.MakeButton(PillText("sparkles", "Edit taste"), "Pick favorite artists", () => ShowOnboarding(true, true), Theme.OutlinePill);
            editTaste.Padding = new Thickness(16, 9, 16, 9);
            editTaste.VerticalAlignment = VerticalAlignment.Center;
            Ui.Place(editTaste, 2, 0);
            cg.Children.Add(editTaste);
            currentCard.Child = cg;
            profileBody.Children.Add(currentCard);

            StackPanel nameRow = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 0, 0, 14) };
            TextBox nameBox;
            Border nameInput = InputBox("Display name", State.name ?? "", 300, out nameBox);
            nameRow.Children.Add(nameInput);
            Button saveName = Theme.MakeButton(PillText("check", "Save name"), "Save display name", () =>
            {
                string n = (nameBox.Text ?? "").Trim();
                if (n.Length == 0) { Toast("Enter a display name"); return; }
                if (n.Length > 32) n = n.Substring(0, 32);
                State.name = n;
                SaveNow();
                UpdateProfileChrome();
                Toast("Display name saved");
                RenderContent(true);
            }, Theme.OutlinePill);
            saveName.Padding = new Thickness(16, 9, 16, 9);
            saveName.Margin = new Thickness(10, 0, 0, 0);
            saveName.VerticalAlignment = VerticalAlignment.Center;
            nameRow.Children.Add(saveName);
            profileBody.Children.Add(nameRow);

            profileBody.Children.Add(Theme.Label("Profiles on this PC", 13.5, Theme.Muted, FontWeights.SemiBold));
            StackPanel profList = new StackPanel { Margin = new Thickness(0, 8, 0, 8) };
            foreach (ProfileData prof in MusicApp.Profiles.profiles.ToList())
            {
                ProfileData p = prof;
                bool active = p.id == MusicApp.Profiles.activeId;
                Border rowB = new Border { Background = active ? new SolidColorBrush(Color.FromRgb(0x1D, 0x33, 0x26)) : new SolidColorBrush(Color.FromRgb(0x21, 0x21, 0x21)), CornerRadius = new CornerRadius(9), Padding = new Thickness(12, 9, 12, 9), Margin = new Thickness(0, 0, 0, 6) };
                Grid pg = new Grid();
                Ui.SetColumns(pg, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
                Border av = new Border { Width = 36, Height = 36, CornerRadius = new CornerRadius(18), Background = active ? Theme.Green : new SolidColorBrush(Color.FromRgb(0x53, 0x53, 0x53)), Child = Theme.Label(InitialOf(p.state.name), 15, active ? Theme.Black : Theme.TextBrush, FontWeights.Bold) };
                pg.Children.Add(av);
                StackPanel pinfo = new StackPanel { Margin = new Thickness(11, 0, 8, 0), VerticalAlignment = VerticalAlignment.Center };
                string pname = p.state.name ?? "Music Fan";
                pinfo.Children.Add(Theme.Label(pname, 14.5, Theme.TextBrush, FontWeights.SemiBold));
                string created = "";
                try { created = DateTimeOffset.FromUnixTimeMilliseconds(p.createdAt).LocalDateTime.ToString("d MMM yyyy"); } catch { }
                pinfo.Children.Add(Theme.Label((active ? "Active" : "Local profile") + (created != "" ? "  •  created " + created : ""), 12, active ? Theme.Green : Theme.Muted));
                Ui.Place(pinfo, 1, 0);
                pg.Children.Add(pinfo);
                StackPanel pbtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
                if (!active)
                {
                    Button sw = Theme.MakeButton(Theme.Label("Switch", 13, Theme.TextBrush, FontWeights.SemiBold), "Switch to " + pname, () => SwitchProfileTo(p.id), Theme.OutlinePill);
                    sw.Padding = new Thickness(14, 6, 14, 6);
                    pbtns.Children.Add(sw);
                }
                if (MusicApp.Profiles.profiles.Count > 1)
                {
                    string pid = p.id; string pn = pname; bool deletingActive = active;
                    Button del = Theme.IconBtn("trash-2", 17, "Delete profile", () => ShowConfirm("Delete profile?", "This removes “" + pn + "” and its likes, playlists and history from this PC. This cannot be undone.", "Delete", () =>
                    {
                        if (MusicApp.DeleteProfile(pid))
                        {
                            if (deletingActive) HandleProfileDeleted(pid);
                            else { MusicApp.RebuildIndex(); RenderAll(false); }
                            Toast("Profile deleted");
                        }
                    }));
                    del.Margin = new Thickness(6, 0, 0, 0);
                    pbtns.Children.Add(del);
                }
                Ui.Place(pbtns, 2, 0);
                pg.Children.Add(pbtns);
                rowB.Child = pg;
                profList.Children.Add(rowB);
            }
            profileBody.Children.Add(profList);
            Button newProfile = Theme.PrimaryButtonOf("user-plus", "New profile", () =>
            {
                PersistPosition(); SaveNow();
                ShowOnboarding(true, false);
            });
            newProfile.HorizontalAlignment = HorizontalAlignment.Left;
            profileBody.Children.Add(newProfile);
            root.Children.Add(SettingsSection("Profile", "Each profile keeps its own likes, playlists, favorite artists and listening history on this device. No password needed.", profileBody));

            // ---- Favorite artists ----
            StackPanel tasteBody = new StackPanel();
            tasteBody.Children.Add(Theme.Label("Tap an artist to add or remove them from your favorites. Favorites have the strongest influence on Daily Mixes and picks.", 13.5, Theme.Muted, FontWeights.Normal, true));
            WrapPanel artistWrap = new WrapPanel { Margin = new Thickness(0, 12, 0, 0) };
            foreach (ArtistInfo a in CatalogService.FavoriteArtistsOrdered().Take(34))
            {
                ArtistInfo artist = a;
                bool fav = State.favorites.Contains(artist.id);
                Button tile = new Button { Style = Theme.CardButton, Width = 112, Padding = new Thickness(6), Margin = new Thickness(0, 0, 4, 6), Background = fav ? new SolidColorBrush(Color.FromRgb(0x1B, 0x33, 0x25)) : Brushes.Transparent, ToolTip = fav ? "Remove " + artist.name + " from favorites" : "Add " + artist.name + " to favorites" };
                StackPanel sp = new StackPanel();
                Border art = Theme.Art(artist.image, 68, 68, 34, "user-round", 24);
                art.HorizontalAlignment = HorizontalAlignment.Center;
                sp.Children.Add(art);
                TextBlock nm = Theme.Label(artist.name, 12.5, fav ? Theme.Green : Theme.TextBrush, FontWeights.SemiBold);
                nm.TextAlignment = TextAlignment.Center; nm.TextWrapping = TextWrapping.Wrap; nm.TextTrimming = TextTrimming.CharacterEllipsis;
                nm.Margin = new Thickness(0, 6, 0, 0);
                nm.MaxHeight = 34;
                sp.Children.Add(nm);
                if (fav) sp.Children.Add(Theme.Label("Favorite", 10.5, Theme.Green));
                tile.Content = sp;
                tile.Click += (s, e) => ToggleFavoriteArtist(artist.id);
                artistWrap.Children.Add(tile);
            }
            tasteBody.Children.Add(artistWrap);
            root.Children.Add(SettingsSection("Favorite artists", State.favorites.Count + " selected. Favorites appear first on Home and shape every mix.", tasteBody));

            // ---- Online song search ----
            StackPanel searchBody = new StackPanel();
            searchBody.Children.Add(Theme.Label("Online songs play through the official embedded YouTube player. Keyless search uses free public Piped/Invidious mirrors; you can also add your own YouTube Data API v3 key for official search, or simply paste a YouTube link in the search box.", 13.5, Theme.Muted, FontWeights.Normal, true));
            StackPanel keyRow = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 14, 0, 0) };
            TextBox apiBox;
            Border apiInput = InputBox("YouTube Data API key (optional)", State.ytApiKey ?? "", 430, out apiBox);
            keyRow.Children.Add(apiInput);
            Button saveKey = Theme.MakeButton(PillText("check", "Save key"), "Save API key", () =>
            {
                ApplyApiKey((apiBox.Text ?? "").Trim());
                Toast(string.IsNullOrEmpty(State.ytApiKey) ? "API key removed — using free keyless search" : "Search API key saved");
                RenderContent(true);
            }, Theme.OutlinePill);
            saveKey.Padding = new Thickness(16, 9, 16, 9); saveKey.Margin = new Thickness(10, 0, 0, 0); saveKey.VerticalAlignment = VerticalAlignment.Center;
            keyRow.Children.Add(saveKey);
            if (!string.IsNullOrEmpty(State.ytApiKey))
            {
                Button clearKey = Theme.MakeButton(Theme.Label("Remove key", 13.5, Theme.TextBrush, FontWeights.SemiBold), "Remove API key", () =>
                {
                    ApplyApiKey("");
                    Toast("API key removed — using free keyless search");
                    RenderContent(true);
                }, Theme.FlatButton);
                clearKey.Padding = new Thickness(12, 8, 12, 8); clearKey.Margin = new Thickness(6, 0, 0, 0); clearKey.VerticalAlignment = VerticalAlignment.Center;
                keyRow.Children.Add(clearKey);
            }
            searchBody.Children.Add(keyRow);
            searchBody.Children.Add(Theme.Label(string.IsNullOrEmpty(State.ytApiKey) ? "Status: no API key saved — keyless search is active." : "Status: an API key is saved. If it is rejected, search falls back to this setting's error message.", 12.5, string.IsNullOrEmpty(State.ytApiKey) ? Theme.Muted : Theme.Green));
            ((TextBlock)searchBody.Children[searchBody.Children.Count - 1]).Margin = new Thickness(0, 10, 0, 0);
            root.Children.Add(SettingsSection("Online song search", "Optional. Keyless search works without any account or key.", searchBody));

            // ---- Playback & window ----
            StackPanel playbackBody = new StackPanel();
            CheckBox closeTray = new CheckBox { Content = "Keep music playing in the system tray when the window is closed", Foreground = Theme.TextBrush, FontFamily = Theme.Font, FontSize = 14, IsChecked = MusicApp.Settings.closeToTray, VerticalContentAlignment = VerticalAlignment.Center, Focusable = false };
            closeTray.Click += (s, e) =>
            {
                MusicApp.Settings.closeToTray = closeTray.IsChecked == true;
                MusicApp.SaveSettings();
                Toast(MusicApp.Settings.closeToTray ? "Closing the window will keep music playing in the tray" : "Closing the window will quit Music");
            };
            playbackBody.Children.Add(closeTray);
            TextBlock keys = Theme.Label("Keyboard:  Space play/pause  •  Ctrl+← previous  •  Ctrl+→ next  •  Alt+←/→ seek 10s  •  Ctrl+↑/↓ volume  •  Ctrl+M mute  •  Ctrl+X shuffle  •  Ctrl+R repeat  •  Ctrl+S like  •  Ctrl+K search  •  Media keys on your keyboard work too.", 12.5, Theme.Muted, FontWeights.Normal, true);
            keys.Margin = new Thickness(0, 12, 0, 0);
            playbackBody.Children.Add(keys);
            root.Children.Add(SettingsSection("Playback & window", "Playback keeps running while the window is minimized or hidden in the tray.", playbackBody));

            // ---- Data ----
            StackPanel dataBody = new StackPanel();
            dataBody.Children.Add(Theme.Label("Data folder", 13, Theme.Muted, FontWeights.SemiBold));
            TextBlock path = Theme.Label(MusicApp.Root, 13, Theme.TextBrush, FontWeights.Normal, true);
            path.Margin = new Thickness(0, 4, 0, 12);
            dataBody.Children.Add(path);
            dataBody.Children.Add(Theme.Label("Profiles, saved songs, settings and cached artwork are stored only on this PC. Local audio files stay wherever they are on your disk.", 13, Theme.Muted, FontWeights.Normal, true));
            StackPanel dataBtns = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 14, 0, 0) };
            Button openFolder = Theme.MakeButton(PillText("folder-open", "Open data folder"), "Open data folder", () =>
            {
                try { Process.Start("explorer.exe", MusicApp.Root); } catch { Toast("Could not open the folder"); }
            }, Theme.OutlinePill);
            openFolder.Padding = new Thickness(16, 9, 16, 9);
            dataBtns.Children.Add(openFolder);
            Button clearArt = Theme.MakeButton(PillText("trash-2", "Clear artwork cache"), "Clear cached artwork", () =>
            {
                try
                {
                    if (Directory.Exists(MusicApp.ArtCacheDir))
                        foreach (string f in Directory.GetFiles(MusicApp.ArtCacheDir)) { try { File.Delete(f); } catch { } }
                    Theme.ClearImageCache();
                    Toast("Artwork cache cleared");
                }
                catch { Toast("Could not clear the artwork cache"); }
            }, Theme.OutlinePill);
            clearArt.Padding = new Thickness(16, 9, 16, 9); clearArt.Margin = new Thickness(10, 0, 0, 0);
            dataBtns.Children.Add(clearArt);
            dataBody.Children.Add(dataBtns);
            root.Children.Add(SettingsSection("Your data", "Nothing leaves this device except search requests and artwork loading.", dataBody));

            // ---- About ----
            StackPanel aboutBody = new StackPanel();
            aboutBody.Children.Add(Theme.Label("Music for Windows  •  native desktop edition", 15, Theme.TextBrush, FontWeights.SemiBold));
            TextBlock about = Theme.Label("A native WPF app with a local catalog, profiles, playlists and taste-driven mixes. Online songs play in full through the official embedded YouTube IFrame Player; local MP3, M4A, WAV, FLAC, OGG and OPUS files stream straight from your disk.", 13.5, Theme.Muted, FontWeights.Normal, true);
            about.Margin = new Thickness(0, 8, 0, 0);
            aboutBody.Children.Add(about);
            root.Children.Add(SettingsSection("About", "Version 2.0", aboutBody));

            return root;
        }

        static string InitialOf(string name)
        {
            string n = (name ?? "").Trim();
            return n.Length > 0 ? n.Substring(0, 1).ToUpperInvariant() : "M";
        }

        void ApplyApiKey(string key)
        {
            State.ytApiKey = key ?? "";
            SaveNow();
            onlineCache.Clear();
            onlineErrors.Clear();
            onlineKey = "";
            onlineStatus = "idle";
            onlineResults = new List<Track>();
            onlineToken++;
        }

        void ToggleFavoriteArtist(string artistId)
        {
            if (MusicApp.Catalog.artists.All(a => a.id != artistId)) return;
            if (State.favorites.Contains(artistId)) State.favorites.Remove(artistId);
            else State.favorites.Add(artistId);
            SaveNow();
            RenderContent(true);
            RenderSidebarLibrary();
        }

        void ResetOnlineState()
        {
            onlineCache.Clear();
            onlineErrors.Clear();
            onlineKey = "";
            onlineStatus = "idle";
            onlineResults = new List<Track>();
            onlineToken++;
        }

        void SwitchProfileTo(string id)
        {
            if (id == MusicApp.Profiles.activeId) return;
            PersistPosition();
            SaveNow();
            Engine.Pause();
            Engine.Stop();
            MusicApp.SwitchProfile(id);
            ResetOnlineState();
            enginePreparedOnce = false;
            recorded = false;
            RenderAll(false);
            StartEnginePrepared();
            ContentScroll.ScrollToTop();
            Toast("Switched to " + (State.name ?? "profile"));
        }

        void HandleProfileDeleted(string deletedId)
        {
            // The active profile was deleted; MusicApp already switched to the first remaining one.
            Engine.Pause();
            Engine.Stop();
            ResetOnlineState();
            enginePreparedOnce = false;
            recorded = false;
            MusicApp.RebuildIndex();
            RenderAll(false);
            StartEnginePrepared();
        }

        // =====================================================================
        // Playlists
        // =====================================================================

        Playlist CreatePlaylist(string name)
        {
            string id;
            do { id = "pl" + Guid.NewGuid().ToString("N").Substring(0, 8); } while (State.custom.Any(p => p.id == id));
            Playlist p = new Playlist { id = id, name = string.IsNullOrWhiteSpace(name) ? "My Playlist" : name.Trim(), description = "", ids = new List<string>() };
            State.custom.Add(p);
            SaveNow();
            return p;
        }

        string CreatePlaylistWithPrompt()
        {
            string auto = "My Playlist " + (State.custom.Count + 1);
            // If a dialog is already open, just use the auto name.
            Playlist p = CreatePlaylist(auto);
            Toast("Created playlist “" + p.name + "”");
            RenderSidebarLibrary();
            return p.id;
        }

        void AddToPlaylist(string pid, string trackId)
        {
            Playlist p = State.custom.FirstOrDefault(x => x.id == pid);
            if (p == null) return;
            if (MusicApp.Track(trackId) == null) return;
            if (p.ids.Contains(trackId)) { Toast("Already in " + p.name); return; }
            p.ids.Add(trackId);
            SaveNow();
            Toast("Added to " + p.name);
            RenderSidebarLibrary();
            if (route == pid) RenderContent(true);
        }

        void DeletePlaylist(string id)
        {
            Playlist p = State.custom.FirstOrDefault(x => x.id == id);
            if (p == null) return;
            ShowConfirm("Delete playlist?", "Delete “" + p.name + "”? The songs stay in your library.", "Delete", () =>
            {
                State.custom.RemoveAll(x => x.id == id);
                State.pins.Remove(id);
                State.saved.Remove(id);
                SaveNow();
                CloseModal();
                if (route == id) Navigate("home");
                else RenderAll(false);
                Toast("Playlist deleted");
            });
        }

        void ShowPlaylistEditor(string id)
        {
            Playlist existing = string.IsNullOrEmpty(id) ? null : State.custom.FirstOrDefault(x => x.id == id);
            if (existing == null && !string.IsNullOrEmpty(id)) return;
            StackPanel sp = new StackPanel();
            sp.Children.Add(Theme.Label(existing == null ? "Create playlist" : "Edit playlist", 24, Theme.TextBrush, FontWeights.Bold));
            TextBlock sub = Theme.Label(existing == null ? "Give your playlist a name. You can add songs from any track menu." : "Rename this playlist or change its description.", 13.5, Theme.Muted, FontWeights.Normal, true);
            sub.Margin = new Thickness(0, 6, 0, 18);
            sp.Children.Add(sub);
            sp.Children.Add(Theme.Label("Name", 12.5, Theme.Muted, FontWeights.SemiBold));
            TextBox nameBox;
            Border nb = InputBox("Playlist name", existing != null ? existing.name : "", 520, out nameBox);
            nb.Margin = new Thickness(0, 6, 0, 14);
            nb.HorizontalAlignment = HorizontalAlignment.Left;
            sp.Children.Add(nb);
            sp.Children.Add(Theme.Label("Description", 12.5, Theme.Muted, FontWeights.SemiBold));
            TextBox descBox;
            Border db = InputBox("What is this playlist about? (optional)", existing != null ? existing.description : "", 520, out descBox);
            db.Margin = new Thickness(0, 6, 0, 20);
            db.HorizontalAlignment = HorizontalAlignment.Left;
            sp.Children.Add(db);

            StackPanel buttons = new StackPanel { Orientation = Orientation.Horizontal };
            Button save = Theme.PrimaryButtonOf("check", existing == null ? "Create" : "Save", () =>
            {
                string name = (nameBox.Text ?? "").Trim();
                if (name.Length == 0) { Toast("Give the playlist a name"); return; }
                if (name.Length > 60) name = name.Substring(0, 60);
                string desc = (descBox.Text ?? "").Trim();
                if (desc.Length > 180) desc = desc.Substring(0, 180);
                Playlist target = existing;
                if (target == null)
                {
                    target = CreatePlaylist(name);
                    target.description = desc;
                    SaveNow();
                    CloseModal();
                    Navigate(target.id);
                    Toast("Playlist created");
                }
                else
                {
                    target.name = name; target.description = desc;
                    SaveNow();
                    CloseModal();
                    RenderAll(false);
                    Toast("Playlist updated");
                }
            });
            buttons.Children.Add(save);
            Button cancel = Theme.MakeButton(Theme.Label("Cancel", 14, Theme.TextBrush, FontWeights.SemiBold), "Cancel", CloseModal, Theme.FlatButton);
            cancel.Padding = new Thickness(18, 10, 18, 10);
            cancel.Margin = new Thickness(8, 0, 0, 0);
            buttons.Children.Add(cancel);
            if (existing != null)
            {
                Button del = Theme.MakeButton(PillText("trash-2", "Delete playlist"), "Delete playlist", () => DeletePlaylist(existing.id), Theme.OutlinePill);
                del.Padding = new Thickness(16, 9, 16, 9);
                del.Margin = new Thickness(16, 0, 0, 0);
                buttons.Children.Add(del);
            }
            sp.Children.Add(buttons);
            OpenModal(sp, 600);
            nameBox.Focus();
            nameBox.SelectAll();
        }

        void ShowAddSongsDialog(string playlistId)
        {
            Playlist p = State.custom.FirstOrDefault(x => x.id == playlistId);
            if (p == null) return;
            StackPanel sp = new StackPanel();
            sp.Children.Add(Theme.Label("Add songs", 24, Theme.TextBrush, FontWeights.Bold));
            TextBlock sub = Theme.Label("Add songs to “" + p.name + "”. Tap the plus next to any song.", 13.5, Theme.Muted);
            sub.Margin = new Thickness(0, 6, 0, 14);
            sp.Children.Add(sub);
            TextBox filterBox;
            Border fb = InputBox("Filter songs by title or artist", "", 520, out filterBox);
            fb.HorizontalAlignment = HorizontalAlignment.Left;
            fb.Margin = new Thickness(0, 0, 0, 12);
            sp.Children.Add(fb);

            StackPanel list = new StackPanel();
            List<Track> pool = new List<Track>();
            HashSet<string> seen = new HashSet<string>();
            foreach (Track t in MusicApp.AllLocalTracksReady()) if (seen.Add(t.id)) pool.Add(t);
            foreach (Track t in State.youtube) if (seen.Add(t.id)) pool.Add(t);
            foreach (Track t in MusicApp.Catalog.catalog) if (seen.Add(t.id)) pool.Add(t);
            List<Border> rows = new List<Border>();
            foreach (Track t in pool)
            {
                Track track = t;
                Border row = new Border { Background = Brushes.Transparent, CornerRadius = new CornerRadius(6), Padding = new Thickness(6, 5, 6, 5) };
                Grid g = new Grid();
                Ui.SetColumns(g, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
                g.Children.Add(Theme.Art(track.image, 38, 38, 4, track.IsLocal ? "file-audio-2" : "music-2", 16));
                StackPanel lines = new StackPanel { Margin = new Thickness(10, 0, 8, 0), VerticalAlignment = VerticalAlignment.Center };
                lines.Children.Add(Theme.Label(track.name, 14, Theme.TextBrush, FontWeights.Medium));
                lines.Children.Add(Theme.Label(track.artist + "  •  " + (track.IsLocal ? "Local file" : track.album), 12, Theme.Muted));
                Ui.Place(lines, 1, 0);
                g.Children.Add(lines);
                bool inPlaylist = State.custom.First(x => x.id == playlistId).ids.Contains(track.id);
                Button add = new Button { Style = Theme.FlatButton, Width = 34, Height = 34, Content = Theme.Icon(inPlaylist ? "circle-check" : "circle-plus", 19, inPlaylist ? Theme.Green : Theme.Muted, 2), ToolTip = inPlaylist ? "Added" : "Add to playlist" };
                add.Click += (s, e) =>
                {
                    Playlist live = State.custom.FirstOrDefault(x => x.id == playlistId);
                    if (live == null) return;
                    if (!live.ids.Contains(track.id))
                    {
                        live.ids.Add(track.id);
                        SaveNow();
                        add.Content = Theme.Icon("circle-check", 19, Theme.Green, 2);
                        add.ToolTip = "Added";
                        RenderSidebarLibrary();
                    }
                };
                add.MouseEnter += (s, e) => { if (!State.custom.First(x => x.id == playlistId).ids.Contains(track.id)) add.Content = Theme.Icon("circle-plus", 19, Theme.TextBrush, 2); };
                add.MouseLeave += (s, e) => { if (!State.custom.First(x => x.id == playlistId).ids.Contains(track.id)) add.Content = Theme.Icon("circle-plus", 19, Theme.Muted, 2); };
                Ui.Place(add, 2, 0);
                g.Children.Add(add);
                row.Child = g;
                row.Tag = (track.name + " " + track.artist).ToLowerInvariant();
                row.MouseEnter += (s, e) => row.Background = Theme.Surface;
                row.MouseLeave += (s, e) => row.Background = Brushes.Transparent;
                rows.Add(row);
                list.Children.Add(row);
            }
            filterBox.TextChanged += (s, e) =>
            {
                string q = (filterBox.Text ?? "").Trim().ToLowerInvariant();
                foreach (Border r in rows)
                {
                    string hay = r.Tag as string ?? "";
                    r.Visibility = q.Length == 0 || hay.Contains(q) ? Visibility.Visible : Visibility.Collapsed;
                }
            };
            ScrollViewer sv = new ScrollViewer { Content = list, Height = 330, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false };
            sv.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
            sp.Children.Add(sv);
            Button done = Theme.PrimaryButtonOf("check", "Done", () =>
            {
                CloseModal();
                RenderAll(false);
                Toast("Playlist updated");
            });
            done.HorizontalAlignment = HorizontalAlignment.Left;
            done.Margin = new Thickness(0, 16, 0, 0);
            sp.Children.Add(done);
            OpenModal(sp, 620);
        }

        // =====================================================================
        // Confirm dialog
        // =====================================================================

        void ShowConfirm(string title, string message, string confirmLabel, Action onConfirm)
        {
            StackPanel sp = new StackPanel();
            sp.Children.Add(Theme.Label(title, 22, Theme.TextBrush, FontWeights.Bold));
            TextBlock msg = Theme.Label(message, 14, Theme.Muted, FontWeights.Normal, true);
            msg.Margin = new Thickness(0, 10, 0, 22);
            sp.Children.Add(msg);
            StackPanel buttons = new StackPanel { Orientation = Orientation.Horizontal };
            Button ok = Theme.PrimaryButtonOf(null, confirmLabel, () => { CloseModal(); onConfirm(); });
            buttons.Children.Add(ok);
            Button cancel = Theme.MakeButton(Theme.Label("Cancel", 14, Theme.TextBrush, FontWeights.SemiBold), "Cancel", CloseModal, Theme.FlatButton);
            cancel.Padding = new Thickness(18, 10, 18, 10);
            cancel.Margin = new Thickness(8, 0, 0, 0);
            buttons.Children.Add(cancel);
            sp.Children.Add(buttons);
            OpenModal(sp, 460);
        }

        // =====================================================================
        // Local audio files
        // =====================================================================

        void ImportLocalFiles()
        {
            OpenFileDialog dlg = new OpenFileDialog
            {
                Multiselect = true,
                Title = "Import audio files",
                Filter = "Audio files|*.mp3;*.m4a;*.wav;*.flac;*.ogg;*.oga;*.opus;*.aac;*.wma;*.mp4;*.webm|All files|*.*"
            };
            bool? ok = dlg.ShowDialog(this);
            if (ok != true) return;
            int added = 0;
            foreach (string path in dlg.FileNames)
            {
                try
                {
                    Track t = MusicApp.AddLocalFile(path);
                    if (t != null) added++;
                }
                catch (Exception ex) { MusicApp.Log("import: " + ex.Message); }
            }
            if (added > 0)
            {
                MusicApp.SaveLocals();
                SaveNow();
                Toast(added == 1 ? "Imported 1 audio file" : "Imported " + added + " audio files");
                if (route == "files") RenderAll(false);
                else { RenderSidebarLibrary(); Navigate("files"); }
            }
            else Toast("No new audio files were imported");
        }

        void RemoveLocalTrack(string id)
        {
            Track t = MusicApp.Track(id);
            if (t == null || !t.IsLocal) return;
            string name = t.name;
            ShowConfirm("Remove from library?", "Remove “" + name + "” from your Music library? The audio file on your disk is not deleted.", "Remove", () =>
            {
                CloseModal();
                bool wasCurrent = State.id == id;
                bool wasPlaying = wasCurrent && Engine.IsPlaying;
                List<string> fallback = State.queue.Count > 0 ? State.queue.ToList() : new List<string>();
                if (State.source == "files")
                {
                    CollectionInfo fc = CatalogService.ResolveCollection("files");
                    if (fc != null) fallback = fc.Ids.Where(x => x != id).ToList();
                }
                PersistPosition();
                if (wasCurrent) { State.id = ""; State.position = 0; } // keep the current id empty so RemoveLocalTrack does not pick a catalog song
                MusicApp.RemoveLocalTrack(id);
                MusicApp.RebuildIndex();
                if (wasCurrent)
                {
                    Engine.Stop();
                    string nextId = fallback.FirstOrDefault(x => MusicApp.Track(x) != null) ?? MusicApp.Catalog.catalog[0].id;
                    List<string> rest = fallback.Where(x => x != nextId && MusicApp.Track(x) != null).ToList();
                    State.id = nextId; State.queue = rest; State.position = 0; State.source = "p0";
                    Track nt = MusicApp.Track(nextId);
                    if (nt != null) Engine.PreparePaused(nt, 0);
                }
                SaveNow();
                RenderAll(false);
                Toast("Removed from your library");
            });
        }

        // =====================================================================
        // Onboarding / taste picker overlay
        // =====================================================================

        bool onboardingCreateProfile = false, forceTasteOnly = false;
        HashSet<string> onboardingPicks = new HashSet<string>();

        void ShowOnboarding(bool createNewProfile, bool tasteOnly)
        {
            MusicApp.Log("onboarding: show create=" + createNewProfile + " tasteOnly=" + tasteOnly + " onboarded=" + State.onboarded);
            onboardingShown = true;
            onboardingCreateProfile = createNewProfile && !tasteOnly;
            forceTasteOnly = tasteOnly;
            onboardingPicks = new HashSet<string>(tasteOnly ? State.favorites : new List<string>());
            bool firstRun = !tasteOnly && !createNewProfile;
            string startName = tasteOnly ? (State.name ?? "") : (firstRun && State.name != "Music Fan" ? State.name : "");

            StackPanel sp = new StackPanel();
            // brand
            StackPanel brand = new StackPanel { Orientation = Orientation.Horizontal };
            brand.Children.Add(new Border { Width = 30, Height = 30, CornerRadius = new CornerRadius(15), Background = Theme.Green, Child = Theme.Icon("audio-lines", 16, Theme.Black, 2.2) });
            TextBlock bt = Theme.Label("Music", 19, Theme.TextBrush, FontWeights.Bold);
            bt.Margin = new Thickness(9, 0, 0, 0);
            brand.Children.Add(bt);
            sp.Children.Add(brand);

            TextBlock h1 = Theme.Label(tasteOnly ? "Your favorite artists" : "Pick the artists you love", 30, Theme.TextBrush, FontWeights.Bold, true);
            h1.Margin = new Thickness(0, 16, 0, 8);
            sp.Children.Add(h1);
            TextBlock sub = Theme.Label(tasteOnly ? "Favorites have the strongest influence on Daily Mixes, picks and your home feed." : "Choose a few favorites to shape your Daily Mixes, picks and home feed. You can change these anytime in Settings.", 14.5, Theme.Muted, FontWeights.Normal, true);
            sp.Children.Add(sub);

            if (!tasteOnly)
            {
                StackPanel nameRow = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 18, 0, 4) };
                TextBlock nl = Theme.Label("Your name", 13.5, Theme.Muted, FontWeights.SemiBold);
                nl.VerticalAlignment = VerticalAlignment.Center;
                nl.Margin = new Thickness(0, 0, 12, 0);
                nameRow.Children.Add(nl);
                TextBox nb;
                Border nborder = InputBox("What should we call you?", startName, 300, out nb);
                nb.MaxLength = 32;
                nameRow.Children.Add(nborder);
                sp.Children.Add(nameRow);

                TextBlock pickLabel = Theme.Label("Choose your favorites  •  " + onboardingPicks.Count + " selected", 13.5, Theme.Muted, FontWeights.SemiBold);
                pickLabel.Margin = new Thickness(0, 16, 0, 8);
                sp.Children.Add(pickLabel);

                WrapPanel wrap = new WrapPanel();
                List<ArtistInfo> artistsList = CatalogService.TopArtistsForOnboarding();
                Action refreshTiles = null;
                refreshTiles = () =>
                {
                    wrap.Children.Clear();
                    pickLabel.Text = "Choose your favorites  •  " + onboardingPicks.Count + " selected";
                    foreach (ArtistInfo a in artistsList)
                    {
                        ArtistInfo artist = a;
                        bool picked = onboardingPicks.Contains(artist.id);
                        Button tile = new Button { Style = Theme.CardButton, Width = 116, Padding = new Thickness(6), Margin = new Thickness(0, 0, 4, 4), Background = picked ? new SolidColorBrush(Color.FromRgb(0x1B, 0x33, 0x25)) : Brushes.Transparent, ToolTip = artist.name };
                        Grid tg = new Grid();
                        StackPanel inner = new StackPanel();
                        Border art = Theme.Art(artist.image, 70, 70, 35, "user-round", 24);
                        art.HorizontalAlignment = HorizontalAlignment.Center;
                        inner.Children.Add(art);
                        TextBlock nm = Theme.Label(artist.name, 12.5, picked ? Theme.Green : Theme.TextBrush, FontWeights.SemiBold);
                        nm.TextAlignment = TextAlignment.Center; nm.TextWrapping = TextWrapping.Wrap; nm.TextTrimming = TextTrimming.CharacterEllipsis;
                        nm.Margin = new Thickness(0, 6, 0, 0); nm.MaxHeight = 34;
                        inner.Children.Add(nm);
                        tg.Children.Add(inner);
                        if (picked)
                        {
                            Border badge = new Border { Width = 22, Height = 22, CornerRadius = new CornerRadius(11), Background = Theme.Green, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(0, -2, -2, 0), Child = Theme.Icon("check", 12, Theme.Black, 3) };
                            Panel.SetZIndex(badge, 2);
                            tg.Children.Add(badge);
                        }
                        tile.Content = tg;
                        tile.Click += (s, e) =>
                        {
                            if (onboardingPicks.Contains(artist.id)) onboardingPicks.Remove(artist.id);
                            else onboardingPicks.Add(artist.id);
                            refreshTiles();
                        };
                        wrap.Children.Add(tile);
                    }
                };
                refreshTiles();

                ScrollViewer sv = new ScrollViewer { Content = wrap, Height = 300, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false, Margin = new Thickness(0, 0, 0, 6) };
                sv.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
                sp.Children.Add(sv);

                StackPanel footer = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 14, 0, 0) };
                Button start = Theme.PrimaryButtonOf("check", createNewProfile ? "Create profile & start listening" : "Start listening", () =>
                {
                    string name = (nb.Text ?? "").Trim();
                    CompleteOnboarding(name, onboardingPicks);
                });
                footer.Children.Add(start);
                Button skip = Theme.MakeButton(Theme.Label("Skip for now", 14, Theme.Muted, FontWeights.SemiBold), "Skip", () => CompleteOnboarding("", onboardingPicks), Theme.FlatButton);
                skip.Padding = new Thickness(16, 10, 16, 10);
                skip.Margin = new Thickness(10, 0, 0, 0);
                footer.Children.Add(skip);
                sp.Children.Add(footer);
            }
            else
            {
                // taste-only editor in settings
                WrapPanel wrap = new WrapPanel { Margin = new Thickness(0, 16, 0, 0) };
                List<ArtistInfo> artistList = CatalogService.FavoriteArtistsOrdered().Take(40).ToList();
                Action refresh = null;
                refresh = () =>
                {
                    wrap.Children.Clear();
                    foreach (ArtistInfo a in artistList)
                    {
                        ArtistInfo artist = a;
                        bool picked = onboardingPicks.Contains(artist.id);
                        Button tile = new Button { Style = Theme.CardButton, Width = 116, Padding = new Thickness(6), Margin = new Thickness(0, 0, 4, 4), Background = picked ? new SolidColorBrush(Color.FromRgb(0x1B, 0x33, 0x25)) : Brushes.Transparent, ToolTip = artist.name };
                        Grid tg = new Grid();
                        StackPanel inner = new StackPanel();
                        Border art = Theme.Art(artist.image, 70, 70, 35, "user-round", 24);
                        art.HorizontalAlignment = HorizontalAlignment.Center;
                        inner.Children.Add(art);
                        TextBlock nm = Theme.Label(artist.name, 12.5, picked ? Theme.Green : Theme.TextBrush, FontWeights.SemiBold);
                        nm.TextAlignment = TextAlignment.Center; nm.TextWrapping = TextWrapping.Wrap; nm.TextTrimming = TextTrimming.CharacterEllipsis;
                        nm.Margin = new Thickness(0, 6, 0, 0); nm.MaxHeight = 34;
                        inner.Children.Add(nm);
                        tg.Children.Add(inner);
                        if (picked)
                        {
                            Border badge = new Border { Width = 22, Height = 22, CornerRadius = new CornerRadius(11), Background = Theme.Green, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(0, -2, -2, 0), Child = Theme.Icon("check", 12, Theme.Black, 3) };
                            Panel.SetZIndex(badge, 2);
                            tg.Children.Add(badge);
                        }
                        tile.Content = tg;
                        tile.Click += (s, e) =>
                        {
                            if (onboardingPicks.Contains(artist.id)) onboardingPicks.Remove(artist.id); else onboardingPicks.Add(artist.id);
                            refresh();
                        };
                        wrap.Children.Add(tile);
                    }
                };
                refresh();
                ScrollViewer sv = new ScrollViewer { Content = wrap, Height = 360, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false, Margin = new Thickness(0, 12, 0, 0) };
                sv.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
                sp.Children.Add(sv);
                StackPanel footer = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 16, 0, 0) };
                Button save = Theme.PrimaryButtonOf("check", "Save favorites", () =>
                {
                    State.favorites = onboardingPicks.Where(id => MusicApp.Catalog.artists.Any(a => a.id == id)).Distinct().ToList();
                    SaveNow();
                    onboardingShown = false; forceTasteOnly = false;
                    CloseModal();
                    RenderAll(false);
                    Toast("Favorite artists updated");
                });
                footer.Children.Add(save);
                Button cancel = Theme.MakeButton(Theme.Label("Cancel", 14, Theme.TextBrush, FontWeights.SemiBold), "Cancel", () =>
                {
                    onboardingShown = false; forceTasteOnly = false;
                    CloseModal();
                }, Theme.FlatButton);
                cancel.Padding = new Thickness(16, 10, 16, 10);
                cancel.Margin = new Thickness(10, 0, 0, 0);
                footer.Children.Add(cancel);
                sp.Children.Add(footer);
            }
            OpenModal(sp, tasteOnly ? 820 : 860);
        }

        void CompleteOnboarding(string name, HashSet<string> picks)
        {
            MusicApp.Log("onboarding: complete name=" + name + " picks=" + (picks == null ? -1 : picks.Count));
            bool createNew = onboardingCreateProfile && !forceTasteOnly;
            ProfileData target;
            if (createNew)
            {
                PersistPosition();
                SaveNow();
                Engine.Pause();
                Engine.Stop();
                target = MusicApp.CreateProfile(string.IsNullOrWhiteSpace(name) ? "Music Fan" : name.Trim());
            }
            AppState s = MusicApp.State;
            if (!string.IsNullOrWhiteSpace(name)) s.name = name.Trim().Length > 32 ? name.Trim().Substring(0, 32) : name.Trim();
            else if (s.name == "Music Fan" && !string.IsNullOrEmpty((s.name ?? ""))) { }
            s.favorites = (picks ?? new HashSet<string>()).Where(id => MusicApp.Catalog.artists.Any(a => a.id == id)).Distinct().ToList();
            s.onboarded = true;
            MusicApp.SanitizeState(s);
            SaveNow();
            onboardingShown = false;
            onboardingCreateProfile = false;
            forceTasteOnly = false;
            CloseModal();
            ResetOnlineState();
            enginePreparedOnce = false;
            recorded = false;
            Engine.Stop();
            RenderAll(false);
            StartEnginePrepared();
            Navigate("home", true, true);
            string first = (s.name ?? "").Trim().Split(' ').FirstOrDefault();
            Toast(string.IsNullOrEmpty(first) || first == "Music" && s.name == "Music Fan" ? "Welcome to Music" : "Welcome, " + first + "!");
        }
    }
}
