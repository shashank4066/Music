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
            head.Children.Add(Theme.Label("Search and playback preferences are stored on this PC.", 14.5, Theme.Muted));
            root.Children.Add(head);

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
                Toast(MusicApp.Settings.closeToTray ? "Closing the window will keep music playing in the tray" : "Closing the window will quit Lofi Music");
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
            dataBody.Children.Add(Theme.Label("Saved songs, settings and cached artwork are stored only on this PC. Local audio files stay wherever they are on your disk.", 13, Theme.Muted, FontWeights.Normal, true));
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
            root.Children.Add(SettingsSection("Your data", "Your library stays on this device. Lofi Music checks GitHub for updates.", dataBody));

            // ---- About ----
            StackPanel aboutBody = new StackPanel();
            aboutBody.Children.Add(Theme.Label("Lofi Music for Windows  •  native desktop edition", 15, Theme.TextBrush, FontWeights.SemiBold));
            TextBlock about = Theme.Label("A native WPF app with a local catalog, playlists and personalized mixes. Online songs play in full through the official embedded YouTube IFrame Player; local MP3, M4A, WAV, FLAC, OGG and OPUS files stream straight from your disk.", 13.5, Theme.Muted, FontWeights.Normal, true);
            about.Margin = new Thickness(0, 8, 0, 0);
            aboutBody.Children.Add(about);
            aboutBody.Children.Add(Theme.MakeButton(PillText("rotate-ccw", "Check for updates"), "Check for updates", () => CheckForUpdates(true), Theme.OutlinePill));
            root.Children.Add(SettingsSection("About", "Version 2.3.1", aboutBody));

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

        void ImportLocalFiles() { ImportLocalFiles(null); }

        void ImportLocalFiles(Track source)
        {
            OpenFileDialog dlg = new OpenFileDialog
            {
                Multiselect = source == null,
                Title = source == null ? "Import audio files" : "Choose your own audio for " + source.name,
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
                    if (t != null)
                    {
                        if (source != null)
                        {
                            t.sourceId = source.id;
                            t.name = source.name;
                            t.artist = source.artist;
                            t.image = source.image;
                        }
                        added++;
                    }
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
            ShowConfirm("Remove from library?", "Remove “" + name + "” from your Lofi Music library? The audio file on your disk is not deleted.", "Remove", () =>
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

    }
}
