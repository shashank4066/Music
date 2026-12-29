using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using Path = System.Windows.Shapes.Path;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Wpf;

namespace MusicDesktop
{
    public partial class MainWindow : Window
    {
        // ---- Layout ----
        Grid RootGrid, MainAreaGrid, ContentWrap, ListeningView;
        StackPanel Content, SidebarLibrary, NavPanel, RightPanelContent;
        ScrollViewer ContentScroll;
        Border Sidebar, PlayerBar, RightPanel, VideoPanel, ToastBorder, ModalCard;
        Grid ModalLayer;
        TextBox SearchBox;
        TextBlock SearchPlaceholder, ToastText, VideoTitle;
        Button ClearSearchBtn, BackBtn, ForwardBtn;
        readonly Dictionary<string, Path> navIcons = new Dictionary<string, Path>();
        readonly Dictionary<string, TextBlock> navLabels = new Dictionary<string, TextBlock>();

        // ---- Player bar ----
        Border BarArt;
        TextBlock BarName, BarArtist, ElapsedLabel, TotalLabel;
        Button BarHeart, BarPlay, BarShuffle, BarPrev, BarNext, BarRepeat, BarQueue, BarNow, BarVideo, BarMute, BarArtButton;
        Slider SeekSliderCtl, VolumeSliderCtl;
        public WebView2 PlayerView;

        // ---- Runtime state ----
        public PlaybackEngine Engine;
        string route = "home";
        readonly List<string> history = new List<string>();
        int historyIndex = -1;
        string onlineKey = "";
        string onlineStatus = "idle";
        List<Track> onlineResults = new List<Track>();
        readonly Dictionary<string, List<Track>> onlineCache = new Dictionary<string, List<Track>>();
        readonly Dictionary<string, string> onlineErrors = new Dictionary<string, string>();
        int onlineToken = 0;
        DispatcherTimer searchDebounce, tickTimer, toastTimer;
        bool suppressSearch = false, userSeeking = false, userVolume = false, volumeDirty = false;
        string panel = "";
        bool showVideo = false;
        bool exiting = false, recorded = false;
        DateTime lastPoll = DateTime.MinValue;
        int tickCount = 0;

        // Library page filters
        string libFilter = "All";
        string libSort = "Recents";

        const int HOTKEY_PLAY = 0x7101, HOTKEY_NEXT = 0x7102, HOTKEY_PREV = 0x7103;

        [DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
        [DllImport("user32.dll")]
        static extern bool RegisterHotKey(IntPtr hwnd, int id, uint modifiers, uint vk);
        [DllImport("user32.dll")]
        static extern bool UnregisterHotKey(IntPtr hwnd, int id);

        AppState State { get { return MusicApp.State; } }

        Track Current
        {
            get { return MusicApp.Track(State.id) ?? MusicApp.Catalog.catalog[0]; }
        }

        string SearchText { get { return SearchBox == null ? "" : (SearchBox.Text ?? ""); } }

        public MainWindow()
        {
            Theme.InitStyles();
            SettingsData settings = MusicApp.Settings;
            Title = "Lofi Music";
            Background = Theme.Bg;
            MinWidth = 1040; MinHeight = 680;
            Width = Math.Max(1040, settings.width);
            Height = Math.Max(680, settings.height);
            if (settings.left.HasValue && settings.top.HasValue && OnScreen(settings.left.Value, settings.top.Value))
            {
                WindowStartupLocation = WindowStartupLocation.Manual;
                Left = settings.left.Value; Top = settings.top.Value;
            }
            else
            {
                WindowStartupLocation = WindowStartupLocation.CenterScreen;
                Width = Math.Min(Width, SystemParameters.WorkArea.Width - 40);
                Height = Math.Min(Height, SystemParameters.WorkArea.Height - 40);
            }
            UseLayoutRounding = true;
            SnapsToDevicePixels = true;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Display);
            TextOptions.SetTextRenderingMode(this, TextRenderingMode.ClearType);
            try
            {
                using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Music.ico"))
                {
                    if (s != null) Icon = BitmapFrame.Create(s, BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
                }
            }
            catch { }

            Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
            try
            {
                ResourceDictionary rd = (ResourceDictionary)System.Windows.Markup.XamlReader.Parse(@"
<ResourceDictionary xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'>
  <Style TargetType='ToolTip'>
    <Setter Property='Background' Value='#282828'/>
    <Setter Property='Foreground' Value='#FFFFFF'/>
    <Setter Property='BorderBrush' Value='#3A3A3A'/>
    <Setter Property='Padding' Value='9,6'/>
    <Setter Property='FontFamily' Value='Segoe UI'/>
    <Setter Property='FontSize' Value='12'/>
  </Style>
  <Style TargetType='ContextMenu'>
    <Setter Property='Background' Value='#252525'/>
    <Setter Property='Foreground' Value='#FFFFFF'/>
    <Setter Property='BorderBrush' Value='#3A3A3A'/>
    <Setter Property='BorderThickness' Value='1'/>
    <Setter Property='Padding' Value='4'/>
    <Setter Property='FontFamily' Value='Segoe UI'/>
    <Setter Property='FontSize' Value='13'/>
    <Setter Property='HasDropShadow' Value='False'/>
  </Style>
  <Style TargetType='MenuItem'>
    <Setter Property='Foreground' Value='#FFFFFF'/>
    <Setter Property='Background' Value='Transparent'/>
    <Setter Property='FontFamily' Value='Segoe UI'/>
    <Setter Property='FontSize' Value='13'/>
    <Setter Property='Padding' Value='10,6'/>
  </Style>
  <Style TargetType='Separator'>
    <Setter Property='Background' Value='#3A3A3A'/>
    <Setter Property='Margin' Value='6,4'/>
  </Style>
</ResourceDictionary>");
                Resources.MergedDictionaries.Add(rd);
            }
            catch (Exception ex) { MusicApp.Log("styles: " + ex.Message); }

            PlayerView = new WebView2 { Visibility = Visibility.Visible, HorizontalAlignment = HorizontalAlignment.Stretch, VerticalAlignment = VerticalAlignment.Stretch };

            Engine = new PlaybackEngine(PlayerView);
            Engine.PlayingChanged += OnEnginePlayingChanged;
            Engine.EndReached += OnEngineEndReached;
            Engine.Failed += OnEngineFailed;

            searchDebounce = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(380) };
            searchDebounce.Tick += OnSearchDebounce;
            toastTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2.8) };
            toastTimer.Tick += (s, e) => { toastTimer.Stop(); HideToast(); };
            tickTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
            tickTimer.Tick += OnTick;

            BuildShell();
            Loaded += OnWindowLoaded;
            Closing += OnWindowClosing;
            SourceInitialized += OnSourceInitialized;
            PreviewKeyDown += OnPreviewKeyDown;
            StateChanged += OnWindowStateChanged;
        }

        static bool OnScreen(double left, double top)
        {
            return left > SystemParameters.VirtualScreenLeft - 50 && top > SystemParameters.VirtualScreenTop - 50
                && left < SystemParameters.VirtualScreenLeft + SystemParameters.VirtualScreenWidth - 100
                && top < SystemParameters.VirtualScreenTop + SystemParameters.VirtualScreenHeight - 100;
        }

        // =====================================================================
        // Shell layout
        // =====================================================================

        void BuildShell()
        {
            // Content column
            Content = new StackPanel { Orientation = Orientation.Vertical, Margin = new Thickness(8, 4, 28, 36) };
            ContentScroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false, Content = Content, PanningMode = PanningMode.None };
            ContentScroll.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));

            // Content area: top bar + main view (+ floating video panel)
            Grid contentArea = new Grid();
            Ui.SetRows(contentArea, new GridLength(72), new GridLength(1, GridUnitType.Star));
            Border topBar = BuildTopBar();
            Ui.Place(topBar, 0, 0);
            contentArea.Children.Add(topBar);

            ContentWrap = new Grid();
            ContentWrap.Children.Add(ContentScroll);
            VideoPanel = BuildVideoPanel();
            ContentWrap.Children.Add(VideoPanel);
            Ui.Place(ContentWrap, 0, 1);
            contentArea.Children.Add(ContentWrap);

            // Main area: sidebar | content | optional right panel
            MainAreaGrid = new Grid();
            Ui.SetColumns(MainAreaGrid, new GridLength(268), new GridLength(1, GridUnitType.Star), new GridLength(0));
            Sidebar = BuildSidebar();
            Ui.Place(Sidebar, 0, 0);
            MainAreaGrid.Children.Add(Sidebar);
            Ui.Place(contentArea, 1, 0);
            MainAreaGrid.Children.Add(contentArea);
            RightPanel = BuildRightPanel();
            Ui.Place(RightPanel, 2, 0);
            MainAreaGrid.Children.Add(RightPanel);
            ListeningView = new Grid { Visibility = Visibility.Collapsed };
            Ui.Place(ListeningView, 0, 0, 3);
            MainAreaGrid.Children.Add(ListeningView);

            PlayerBar = BuildPlayerBar();

            // Toast
            ToastText = Theme.Label("", 14, Theme.TextBrush, FontWeights.Medium);
            ToastBorder = new Border
            {
                Background = new SolidColorBrush(Color.FromRgb(0x32, 0x32, 0x32)), CornerRadius = new CornerRadius(10),
                Padding = new Thickness(20, 11, 20, 11), HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, 118), Child = ToastText,
                Visibility = Visibility.Collapsed, IsHitTestVisible = false
            };
            ToastBorder.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 18, ShadowDepth = 2, Opacity = 0.45, Color = Colors.Black };
            Panel.SetZIndex(ToastBorder, 50);

            // Modal layer
            ModalLayer = new Grid { Background = new SolidColorBrush(Color.FromArgb(0xD8, 0, 0, 0)), Visibility = Visibility.Collapsed };
            Panel.SetZIndex(ModalLayer, 200);
            ModalCard = new Border
            {
                Background = Theme.Panel, CornerRadius = new CornerRadius(14), Padding = new Thickness(30),
                HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, MaxWidth = 640
            };
            ModalCard.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 40, ShadowDepth = 6, Opacity = 0.6, Color = Colors.Black };
            ModalLayer.Children.Add(ModalCard);

            // Window root
            Grid windowRoot = new Grid();
            Ui.SetRows(windowRoot, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            Ui.Place(MainAreaGrid, 0, 0);
            windowRoot.Children.Add(MainAreaGrid);
            Ui.Place(PlayerBar, 0, 1);
            windowRoot.Children.Add(PlayerBar);
            Grid.SetRowSpan(ModalLayer, 2);
            windowRoot.Children.Add(ModalLayer);
            Grid.SetRowSpan(ToastBorder, 2);
            windowRoot.Children.Add(ToastBorder);
            RootGrid = windowRoot;
            ContentRoot = windowRoot;
            base.Content = windowRoot;
        }

        Grid ContentRoot;

        Border BuildSidebar()
        {
            Grid g = new Grid { Background = Theme.SidebarBg };
            Ui.SetRows(g, GridLength.Auto, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);

            // Brand + main navigation
            StackPanel top = new StackPanel { Margin = new Thickness(18, 18, 14, 6) };
            Grid brand = new Grid { HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(6, 0, 0, 16) };
            Ui.SetColumns(brand, GridLength.Auto, GridLength.Auto);
            Border logo = new Border { Width = 32, Height = 32, CornerRadius = new CornerRadius(16), Background = Theme.Green, Child = Theme.Icon("audio-lines", 17, Theme.Black, 2.2) };
            brand.Children.Add(logo);
            TextBlock brandText = Theme.Label("Lofi Music", 22, Theme.TextBrush, FontWeights.Bold);
            brandText.Margin = new Thickness(10, 0, 0, 0);
            Ui.Place(brandText, 1, 0);
            brand.Children.Add(brandText);
            top.Children.Add(brand);

            NavPanel = new StackPanel();
            top.Children.Add(NavPanel);
            NavPanel.Children.Add(MakeNavButton("home", "house", "Home", () => Navigate("home")));
            NavPanel.Children.Add(MakeNavButton("search", "search", "Search", () => Navigate("search")));
            NavPanel.Children.Add(MakeNavButton("files", "folder-open", "Offline music", () => Navigate("files")));
            NavPanel.Children.Add(MakeNavButton("library", "library-big", "Your Library", () => Navigate("library")));
            Ui.Place(top, 0, 0);
            g.Children.Add(top);

            // Library header
            Grid libHead = new Grid { Margin = new Thickness(22, 12, 14, 4) };
            Ui.SetColumns(libHead, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            StackPanel libTitle = new StackPanel { Orientation = Orientation.Horizontal };
            libTitle.Children.Add(Theme.Icon("library-big", 18, Theme.Muted, 2));
            TextBlock lt = Theme.Label("YOUR LIBRARY", 11.5, Theme.Muted, FontWeights.SemiBold);
            lt.Margin = new Thickness(7, 0, 0, 0);
            libTitle.Children.Add(lt);
            libHead.Children.Add(libTitle);
            Button newPl = Theme.IconBtn("plus", 18, "Create playlist", () => { ShowPlaylistEditor(null); });
            Ui.Place(newPl, 1, 0);
            libHead.Children.Add(newPl);
            Ui.Place(libHead, 0, 1);
            g.Children.Add(libHead);

            SidebarLibrary = new StackPanel { Margin = new Thickness(8, 2, 8, 10) };
            ScrollViewer libScroll = new ScrollViewer { Content = SidebarLibrary, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false };
            libScroll.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
            Ui.Place(libScroll, 0, 2);
            g.Children.Add(libScroll);

            Border footer = new Border { BorderBrush = Theme.Line, BorderThickness = new Thickness(0, 1, 0, 0), Padding = new Thickness(10, 8, 10, 10) };
            Grid fg = new Grid();
            Ui.SetColumns(fg, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            fg.Children.Add(Theme.Label("Settings", 14, Theme.Muted));
            Button gear = Theme.IconBtn("settings", 19, "Settings", () => Navigate("settings"));
            gear.Margin = new Thickness(4, 0, 0, 0);
            Ui.Place(gear, 1, 0);
            fg.Children.Add(gear);
            footer.Child = fg;
            Ui.Place(footer, 0, 3);
            g.Children.Add(footer);
            return new Border { Child = g, BorderBrush = Theme.Line, BorderThickness = new Thickness(0, 0, 1, 0) };
        }

        Button MakeNavButton(string key, string icon, string label, Action click)
        {
            Button b = new Button { Style = Theme.NavButton, Margin = new Thickness(0, 1, 0, 1) };
            StackPanel sp = new StackPanel { Orientation = Orientation.Horizontal };
            Path p = (Path)Theme.Icon(icon, 23, Theme.Muted, 2);
            sp.Children.Add(p);
            TextBlock tb = Theme.Label(label, 15.5, Theme.Muted, FontWeights.SemiBold);
            tb.Margin = new Thickness(14, 0, 0, 0);
            sp.Children.Add(tb);
            b.Content = sp;
            b.Click += (s, e) => click();
            navIcons[key] = p;
            navLabels[key] = tb;
            return b;
        }

        Border BuildTopBar()
        {
            Border bar = new Border { Background = Theme.Bg, Padding = new Thickness(22, 0, 22, 0) };
            Grid g = new Grid();
            Ui.SetColumns(g, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);

            StackPanel left = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            BackBtn = Theme.IconBtn("chevron-left", 22, "Go back", GoBack, Theme.TextBrush);
            ForwardBtn = Theme.IconBtn("chevron-right", 22, "Go forward", GoForward, Theme.TextBrush);
            ForwardBtn.Margin = new Thickness(4, 0, 0, 0);
            left.Children.Add(BackBtn); left.Children.Add(ForwardBtn);
            g.Children.Add(left);

            // search box
            Border box = new Border { Height = 46, MaxWidth = 520, Background = new SolidColorBrush(Color.FromRgb(0x24, 0x24, 0x24)), CornerRadius = new CornerRadius(23), HorizontalAlignment = HorizontalAlignment.Stretch, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(12, 0, 12, 0) };
            Grid bg = new Grid();
            Ui.SetColumns(bg, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            UIElement sIcon = Theme.Icon("search", 20, Theme.Muted, 2);
            ((FrameworkElement)sIcon).Margin = new Thickness(16, 0, 10, 0);
            bg.Children.Add(sIcon);
            Grid inputWrap = new Grid { VerticalAlignment = VerticalAlignment.Center };
            SearchPlaceholder = Theme.Label("What do you want to play?", 15, new SolidColorBrush(Color.FromRgb(0x8F, 0x8F, 0x8F)));
            SearchPlaceholder.IsHitTestVisible = false;
            SearchBox = new TextBox { FontFamily = Theme.Font, FontSize = 15, Foreground = Theme.TextBrush, CaretBrush = Theme.Green, Background = Brushes.Transparent, BorderThickness = new Thickness(0), VerticalContentAlignment = VerticalAlignment.Center, Padding = new Thickness(0), AcceptsReturn = false };
            SearchBox.TextChanged += OnSearchTextChanged;
            SearchBox.PreviewKeyDown += (s, e) =>
            {
                if (e.Key == Key.Escape)
                {
                    if (SearchBox.Text.Length > 0) { SearchBox.Text = ""; e.Handled = true; }
                }
                else if (e.Key == Key.Enter)
                {
                    searchDebounce.Stop();
                    ApplySearchNow();
                    e.Handled = true;
                }
            };
            inputWrap.Children.Add(SearchPlaceholder);
            inputWrap.Children.Add(SearchBox);
            Ui.Place(inputWrap, 1, 0);
            bg.Children.Add(inputWrap);
            ClearSearchBtn = Theme.IconBtn("x", 18, "Clear search", () => { SearchBox.Text = ""; SearchBox.Focus(); }, Theme.Muted);
            ClearSearchBtn.Visibility = Visibility.Collapsed;
            ClearSearchBtn.Margin = new Thickness(0, 0, 5, 0);
            Ui.Place(ClearSearchBtn, 2, 0);
            bg.Children.Add(ClearSearchBtn);
            box.Child = bg;
            g.Children.Add(box);

            StackPanel right = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            Button settingsBtn = Theme.IconBtn("settings", 20, "Settings", () => Navigate("settings"));
            right.Children.Add(settingsBtn);
            g.Children.Add(right);
            Ui.Place(right, 2, 0);
            bar.Child = g;
            return bar;
        }

        Border BuildVideoPanel()
        {
            Border b = new Border
            {
                Width = 440, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom,
                Margin = new Thickness(0, 0, -700, -700), Background = Theme.Panel, CornerRadius = new CornerRadius(12),
                BorderBrush = Theme.Line, BorderThickness = new Thickness(1), IsHitTestVisible = false
            };
            Panel.SetZIndex(b, 20);
            b.Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 28, ShadowDepth = 4, Opacity = 0.55, Color = Colors.Black };
            Grid g = new Grid();
            Ui.SetRows(g, GridLength.Auto, new GridLength(248));
            Grid header = new Grid { Margin = new Thickness(14, 8, 8, 6) };
            Ui.SetColumns(header, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            VideoTitle = Theme.Label("Video", 13, Theme.TextBrush, FontWeights.SemiBold);
            header.Children.Add(VideoTitle);
            Button hide = Theme.IconBtn("x", 17, "Hide video", () => ToggleVideo());
            Ui.Place(hide, 1, 0);
            header.Children.Add(hide);
            g.Children.Add(header);
            Border host = new Border { Child = PlayerView, ClipToBounds = true, CornerRadius = new CornerRadius(0, 0, 12, 12) };
            Ui.Place(host, 0, 1);
            g.Children.Add(host);
            b.Child = g;
            return b;
        }

        Border BuildRightPanel()
        {
            Border b = new Border { Width = 360, Background = Theme.Panel, BorderBrush = Theme.Line, BorderThickness = new Thickness(1, 0, 0, 0), Visibility = Visibility.Collapsed };
            Grid g = new Grid();
            Ui.SetRows(g, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            Grid header = new Grid { Margin = new Thickness(20, 18, 12, 8) };
            Ui.SetColumns(header, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            TextBlock title = Theme.Label("Queue", 18, Theme.TextBrush, FontWeights.Bold);
            title.Name = "RightPanelTitle";
            header.Children.Add(title);
            Button close = Theme.IconBtn("x", 19, "Close panel", () => { panel = ""; UpdateRightPanel(); UpdatePlayerBar(); });
            Ui.Place(close, 1, 0);
            header.Children.Add(close);
            g.Children.Add(header);
            RightPanelContent = new StackPanel { Margin = new Thickness(16, 0, 16, 20) };
            ScrollViewer sv = new ScrollViewer { Content = RightPanelContent, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Focusable = false };
            sv.Resources.Add(typeof(ScrollBar), Theme.ScrollBarStyle(false));
            Ui.Place(sv, 0, 1);
            g.Children.Add(sv);
            b.Child = g;
            b.Tag = title;
            return b;
        }

        Border BuildPlayerBar()
        {
            Border bar = new Border { Background = new SolidColorBrush(Color.FromRgb(0x0B, 0x0B, 0x0B)), BorderBrush = Theme.Line, BorderThickness = new Thickness(0, 1, 0, 0), Height = 94, Padding = new Thickness(18, 0, 22, 0) };
            Grid g = new Grid();
            Ui.SetColumns(g, new GridLength(1, GridUnitType.Star), new GridLength(1.5, GridUnitType.Star), new GridLength(1, GridUnitType.Star));

            // ---- left: now playing info ----
            StackPanel left = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            BarArtButton = new Button { Style = Theme.FlatButton, Width = 58, Height = 58, ToolTip = "Now Playing view", Content = null };
            BarArt = new Border { Width = 58, Height = 58, CornerRadius = new CornerRadius(6), Background = new SolidColorBrush(Color.FromRgb(0x2A, 0x2A, 0x2A)), Child = new Grid() };
            BarArtButton.Content = BarArt;
            BarArtButton.Click += (s, e) => OpenPanel("now");
            left.Children.Add(BarArtButton);
            StackPanel info = new StackPanel { Margin = new Thickness(13, 0, 8, 0), VerticalAlignment = VerticalAlignment.Center, MaxWidth = 190 };
            BarName = Theme.Label("", 14.5, Theme.TextBrush, FontWeights.SemiBold);
            BarArtist = Theme.Label("", 12.5, Theme.Muted);
            BarArtist.Margin = new Thickness(0, 3, 0, 0);
            info.Children.Add(BarName); info.Children.Add(BarArtist);
            left.Children.Add(info);
            BarHeart = Theme.IconBtn("heart", 19, "Like", () => ToggleLike(Current.id), Theme.Muted);
            BarHeart.Margin = new Thickness(4, 0, 0, 0);
            left.Children.Add(BarHeart);
            g.Children.Add(left);

            // ---- center: transport + progress ----
            Grid center = new Grid { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(10, 0, 10, 0) };
            Ui.SetRows(center, GridLength.Auto, GridLength.Auto);
            StackPanel controls = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
            BarShuffle = Theme.IconBtn("shuffle", 18, "Shuffle", ToggleShuffle, Theme.Muted);
            BarPrev = Theme.IconBtn("skip-back", 21, "Previous", () => Previous());
            BarPlay = new Button { Style = Theme.PlayCircleButton, Width = 40, Height = 40, Margin = new Thickness(10, 0, 10, 0), ToolTip = "Play", Content = Theme.Icon("play", 19, Theme.Black, 2, true) };
            BarPlay.MouseEnter += (s, e) => Theme.AnimateScale(BarPlay, 1.07, 120);
            BarPlay.MouseLeave += (s, e) => Theme.AnimateScale(BarPlay, 1.0, 140);
            BarPlay.Click += (s, e) => TogglePlay();
            BarNext = Theme.IconBtn("skip-forward", 21, "Next", () => Next(false));
            BarRepeat = Theme.IconBtn("repeat", 18, "Repeat", CycleRepeat, Theme.Muted);
            controls.Children.Add(BarShuffle); controls.Children.Add(BarPrev); controls.Children.Add(BarPlay); controls.Children.Add(BarNext); controls.Children.Add(BarRepeat);
            center.Children.Add(controls);

            Grid progress = new Grid { Margin = new Thickness(0, 5, 0, 0) };
            Ui.SetColumns(progress, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            ElapsedLabel = Theme.Label("0:00", 11.5, Theme.Muted);
            ElapsedLabel.Width = 38; ElapsedLabel.TextAlignment = TextAlignment.Right;
            progress.Children.Add(ElapsedLabel);
            SeekSliderCtl = Theme.MakeSlider(0, 1000, 1);
            SeekSliderCtl.Margin = new Thickness(9, 0, 9, 0);
            // The Slider's own class handler consumes PreviewMouseLeftButtonDown to jump the thumb
            // to the click point (IsMoveToPointEnabled), so track the gesture on the parent row
            // where the tunnelling event is seen before the Slider handles it.
            progress.PreviewMouseLeftButtonDown += (s, e) => { if (SeekSliderCtl.IsMouseOver) userSeeking = true; };
            progress.PreviewMouseLeftButtonUp += (s, e) =>
            {
                if (!userSeeking) return;
                userSeeking = false;
                SeekTo(SeekSliderCtl.Value / 1000.0 * DurationForSeek());
            };
            SeekSliderCtl.ValueChanged += (s, e) => { if (userSeeking) ElapsedLabel.Text = Fmt(SeekSliderCtl.Value / 1000.0 * DurationForSeek()); };
            Ui.Place(SeekSliderCtl, 1, 0);
            progress.Children.Add(SeekSliderCtl);
            TotalLabel = Theme.Label("0:00", 11.5, Theme.Muted);
            TotalLabel.Width = 38;
            Ui.Place(TotalLabel, 2, 0);
            progress.Children.Add(TotalLabel);
            Ui.Place(progress, 0, 1);
            center.Children.Add(progress);
            Ui.Place(center, 1, 0);
            g.Children.Add(center);

            // ---- right: extra controls ----
            StackPanel right = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center };
            BarNow = Theme.IconBtn("square-play", 19, "Now Playing view", () => OpenPanel("now"), Theme.Muted);
            BarQueue = Theme.IconBtn("list-music", 20, "Queue", () => OpenPanel("queue"), Theme.Muted);
            BarVideo = Theme.IconBtn("video", 18, "Show video", ToggleVideo, Theme.Muted);
            BarVideo.Visibility = Visibility.Collapsed;
            BarMute = Theme.IconBtn("volume-2", 19, "Mute", ToggleMute, Theme.Muted);
            VolumeSliderCtl = Theme.MakeSlider(0, 100, 1);
            VolumeSliderCtl.Width = 96;
            VolumeSliderCtl.Margin = new Thickness(4, 0, 8, 0);
            VolumeSliderCtl.ValueChanged += (s, e) =>
            {
                if (!userVolume) return; // programmatic sync from state, not a user drag
                SetVolume(VolumeSliderCtl.Value / 100.0);
                volumeDirty = true;
            };
            // Same idea as the seek slider: set the "user is dragging" flag on the parent before
            // the Slider's class handler moves the thumb and raises ValueChanged.
            right.PreviewMouseLeftButtonDown += (s, e) => { if (VolumeSliderCtl.IsMouseOver) userVolume = true; };
            right.PreviewMouseLeftButtonUp += (s, e) => { if (userVolume) { userVolume = false; SaveVolumeIfDirty(); } };
            right.Children.Add(BarNow); right.Children.Add(BarQueue); right.Children.Add(BarVideo); right.Children.Add(BarMute); right.Children.Add(VolumeSliderCtl);
            g.Children.Add(right);
            Ui.Place(right, 2, 0);
            bar.Child = g;
            return bar;
        }

        // =====================================================================
        // Window lifecycle
        // =====================================================================

        void OnSourceInitialized(object sender, EventArgs e)
        {
            try
            {
                IntPtr hwnd = new WindowInteropHelper(this).Handle;
                int dark = 1;
                try { DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int)); } catch { }
                try { DwmSetWindowAttribute(hwnd, 19, ref dark, sizeof(int)); } catch { }
                int caption = 0x000B0B0B;
                try { DwmSetWindowAttribute(hwnd, 35, ref caption, sizeof(int)); } catch { }
                HwndSource src = HwndSource.FromHwnd(hwnd);
                if (src != null) { hwndSource = src; src.AddHook(WndProc); }
                try { RegisterHotKey(hwnd, HOTKEY_PLAY, 0x4000, 0xB3); } catch { }
                try { RegisterHotKey(hwnd, HOTKEY_NEXT, 0x4000, 0xB0); } catch { }
                try { RegisterHotKey(hwnd, HOTKEY_PREV, 0x4000, 0xB1); } catch { }
                SetForegroundWindow(hwnd);
            }
            catch (Exception ex) { MusicApp.Log("hwnd: " + ex.Message); }
        }

        [DllImport("user32.dll")]
        static extern bool SetForegroundWindow(IntPtr hWnd);

        IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            const int WM_HOTKEY = 0x0312;
            if (msg == WM_HOTKEY)
            {
                int id = wParam.ToInt32();
                if (id == HOTKEY_PLAY) { TogglePlay(); handled = true; }
                else if (id == HOTKEY_NEXT) { Next(false); handled = true; }
                else if (id == HOTKEY_PREV) { Previous(); handled = true; }
            }
            return IntPtr.Zero;
        }

        async void OnWindowLoaded(object sender, RoutedEventArgs e)
        {
            if (MusicApp.Settings.maximized) WindowState = WindowState.Maximized;
            SetupTray();
            InitPlayback();
            RenderAll(false);
            CheckNetwork();
            tickTimer.Start();
            try { await Engine.InitAsync(); }
            catch (Exception ex) { MusicApp.Log("engine init: " + ex.Message); }
            Dispatcher.BeginInvoke(new Action(() =>
            {
                StartEnginePrepared();
            }), DispatcherPriority.ApplicationIdle);
        }

        bool enginePreparedOnce = false;

        void InitPlayback()
        {
            // Track metadata goes into the bar right away; the engine is prepared once the hidden
            // player page has booted (or earlier - commands are queued until then).
            Track t = Current;
            State.position = Math.Max(0, State.position);
            UpdatePlayerBar();
            UpdateVideoPanel();
            UpdateRightPanel();
        }

        void StartEnginePrepared()
        {
            if (enginePreparedOnce) return;
            enginePreparedOnce = true;
            Track t = Current;
            double pos = Math.Max(0, State.position);
            if (pos < 1.5) pos = 0;
            if (!offline || t.IsLocal) Engine.PreparePaused(t, pos);
        }

        void OnWindowClosing(object sender, CancelEventArgs e)
        {
            if (!exiting && MusicApp.Settings.closeToTray && tray != null)
            {
                e.Cancel = true;
                PersistPosition();
                SaveVolumeIfDirty();
                MusicApp.SaveLibrary();
                SaveWindowSettings();
                MusicApp.SaveSettings();
                Hide();
                if (!MusicApp.Settings.trayHintShown)
                {
                    MusicApp.Settings.trayHintShown = true;
                    MusicApp.SaveSettings();
                    try { tray.ShowBalloonTip(3000, "Lofi Music", "Lofi Music keeps playing in the background. Click the tray icon to reopen.", System.Windows.Forms.ToolTipIcon.None); } catch { }
                }
                return;
            }
            exiting = true;
            try { tickTimer.Stop(); } catch { }
            PersistPosition();
            SaveVolumeIfDirty();
            MusicApp.SaveLibrary();
            SaveWindowSettings();
            MusicApp.SaveSettings();
            try { if (tray != null) { tray.Visible = false; tray.Dispose(); tray = null; } } catch { }
            try
            {
                IntPtr hwnd = new WindowInteropHelper(this).Handle;
                UnregisterHotKey(hwnd, HOTKEY_PLAY); UnregisterHotKey(hwnd, HOTKEY_NEXT); UnregisterHotKey(hwnd, HOTKEY_PREV);
                if (hwndSource != null) hwndSource.RemoveHook(WndProc);
            }
            catch { }
            if (Application.Current != null) Application.Current.Shutdown();
        }

        void SaveWindowSettings()
        {
            if (WindowState == WindowState.Normal)
            {
                MusicApp.Settings.width = ActualWidth;
                MusicApp.Settings.height = ActualHeight;
                MusicApp.Settings.left = Left;
                MusicApp.Settings.top = Top;
                MusicApp.Settings.maximized = false;
            }
            else MusicApp.Settings.maximized = WindowState == WindowState.Maximized;
        }

        void OnWindowStateChanged(object sender, EventArgs e)
        {
            if (WindowState == WindowState.Normal && IsLoaded && !showVideo) UpdateVideoPanel();
        }

        void OnPreviewKeyDown(object sender, KeyEventArgs e)
        {
            bool typing = Keyboard.FocusedElement is TextBox;
            // With Alt held, WPF reports the real key in SystemKey (e.Key == Key.System).
            Key key = e.Key == Key.System ? e.SystemKey : e.Key;
            if (key == Key.K && Keyboard.Modifiers == ModifierKeys.Control) { FocusSearch(); e.Handled = true; return; }
            if (key == Key.F && Keyboard.Modifiers == ModifierKeys.Control) { FocusSearch(); e.Handled = true; return; }
            if (key == Key.Escape)
            {
                if (ModalLayer.Visibility == Visibility.Visible) { CloseModal(); e.Handled = true; return; }
                if (panel != "") { panel = ""; UpdateRightPanel(); UpdatePlayerBar(); e.Handled = true; return; }
            }
            if (typing || (key == Key.Space && Keyboard.FocusedElement is Button)) return;
            if (key == Key.Space) { if (!e.IsRepeat) TogglePlay(); e.Handled = true; }
            else if (key == Key.MediaPlayPause) { TogglePlay(); e.Handled = true; }
            else if (key == Key.MediaNextTrack) { Next(false); e.Handled = true; }
            else if (key == Key.MediaPreviousTrack) { Previous(); e.Handled = true; }
            else if (key == Key.Left && Keyboard.Modifiers == ModifierKeys.Control) { Previous(); e.Handled = true; }
            else if (key == Key.Right && Keyboard.Modifiers == ModifierKeys.Control) { Next(false); e.Handled = true; }
            else if (key == Key.Left && Keyboard.Modifiers == ModifierKeys.Alt) { SeekTo(Engine.Position - 10); e.Handled = true; }
            else if (key == Key.Right && Keyboard.Modifiers == ModifierKeys.Alt) { SeekTo(Engine.Position + 10); e.Handled = true; }
            else if (key == Key.Up && Keyboard.Modifiers == ModifierKeys.Control) { SetVolume(State.volume + 0.05); e.Handled = true; }
            else if (key == Key.Down && Keyboard.Modifiers == ModifierKeys.Control) { SetVolume(State.volume - 0.05); e.Handled = true; }
            else if (key == Key.M && Keyboard.Modifiers == ModifierKeys.Control) { ToggleMute(); e.Handled = true; }
            else if (key == Key.X && Keyboard.Modifiers == ModifierKeys.Control) { ToggleShuffle(); e.Handled = true; }
            else if (key == Key.R && Keyboard.Modifiers == ModifierKeys.Control) { CycleRepeat(); e.Handled = true; }
            else if (key == Key.S && Keyboard.Modifiers == ModifierKeys.Control) { ToggleLike(Current.id); e.Handled = true; }
            else if (key == Key.BrowserBack) { GoBack(); e.Handled = true; }
            else if (key == Key.BrowserForward) { GoForward(); e.Handled = true; }
        }

        void FocusSearch()
        {
            if (panel == "now") OpenPanel("now");
            SearchBox.Focus();
            SearchBox.SelectAll();
        }

        // =====================================================================
        // Navigation
        // =====================================================================

        void Navigate(string r, bool pushHistory = true, bool animate = true)
        {
            if (panel == "now") panel = "";
            if (r == null) r = "home";
            if (pushHistory)
            {
                if (historyIndex < history.Count - 1) history.RemoveRange(historyIndex + 1, history.Count - historyIndex - 1);
                if (history.Count == 0 || history[history.Count - 1] != r)
                {
                    history.Add(r);
                    if (history.Count > 60) history.RemoveAt(0);
                    historyIndex = history.Count - 1;
                }
            }
            route = r;
            RenderAll(animate);
        }

        void GoBack()
        {
            if (historyIndex <= 0) return;
            historyIndex--;
            route = history[historyIndex];
            RenderAll(true);
        }

        void GoForward()
        {
            if (historyIndex >= history.Count - 1) return;
            historyIndex++;
            route = history[historyIndex];
            RenderAll(true);
        }

        void OpenPanel(string which)
        {
            panel = panel == which ? "" : which;
            if (panel == "now" && showVideo) { showVideo = false; UpdateVideoPanel(); }
            UpdateRightPanel();
            UpdatePlayerBar();
        }

        void UpdateNavButtons()
        {
            BackBtn.IsEnabled = historyIndex > 0;
            ForwardBtn.IsEnabled = historyIndex < history.Count - 1;
        }

        void UpdateNavActive()
        {
            foreach (KeyValuePair<string, Path> kv in navIcons)
            {
                bool active = kv.Key == route;
                kv.Value.Stroke = active ? Theme.TextBrush : Theme.Muted;
                kv.Value.StrokeThickness = active ? 2.5 : 2;
                navLabels[kv.Key].Foreground = active ? Theme.TextBrush : Theme.Muted;
            }
        }

        void RenderAll(bool animate)
        {
            RenderSidebarLibrary();
            RenderContent(false, animate);
            UpdatePlayerBar();
            UpdateVideoPanel();
            UpdateRightPanel();
        }

        void RenderContent(bool preserveScroll = false, bool animate = false)
        {
            if (Content == null) return;
            double scroll = preserveScroll ? ContentScroll.VerticalOffset : 0;
            UpdateNavActive();
            UpdateNavButtons();
            Content.Children.Clear();
            FrameworkElement view = null;
            try
            {
                if (route == "home") view = BuildHomeView();
                else if (route == "search") view = BuildSearchView();
                else if (route == "library") view = BuildLibraryPage();
                else if (route == "settings") view = BuildSettingsView();
                else
                {
                    CollectionInfo col = CatalogService.ResolveCollection(route);
                    view = col != null ? BuildCollectionView(col) : BuildNotFoundView();
                }
            }
            catch (Exception ex)
            {
                MusicApp.Log("render " + route + ": " + ex);
                StackPanel err = new StackPanel { Margin = new Thickness(24, 40, 24, 24) };
                err.Children.Add(Theme.Label("Something went wrong showing this page.", 22, Theme.TextBrush, FontWeights.Bold));
                err.Children.Add(Theme.Label(ex.Message, 14, Theme.Muted, FontWeights.Normal, true));
                view = err;
            }
            if (view != null)
            {
                Content.Children.Add(view);
                if (animate) Theme.FadeIn(view, 12, 240);
            }
            if (preserveScroll)
            {
                Dispatcher.BeginInvoke(new Action(() => { try { ContentScroll.ScrollToVerticalOffset(scroll); } catch { } }), DispatcherPriority.Loaded);
            }
            else ContentScroll.ScrollToTop();
        }

        StackPanel BuildNotFoundView()
        {
            StackPanel sp = new StackPanel { Margin = new Thickness(26, 50, 24, 24) };
            sp.Children.Add(Theme.Label("This page isn't here", 30, Theme.TextBrush, FontWeights.Bold));
            sp.Children.Add(Theme.Label("It may have been removed from your library.", 15, Theme.Muted));
            Button home = Theme.PrimaryButtonOf("house", "Go home", () => Navigate("home"));
            home.HorizontalAlignment = HorizontalAlignment.Left;
            home.Margin = new Thickness(0, 20, 0, 0);
            sp.Children.Add(home);
            return sp;
        }

        // =====================================================================
        // Sidebar library
        // =====================================================================

        void RenderSidebarLibrary()
        {
            if (SidebarLibrary == null) return;
            SidebarLibrary.Children.Clear();
            AppState s = State;
            List<string> ids = new List<string>();
            ids.AddRange(s.pins);
            ids.AddRange(s.custom.Select(c => c.id));
            ids.AddRange(s.saved);
            ids.AddRange(new[] { "liked", "youtube", "files" });
            ids = ids.Distinct().ToList();
            string current = route;
            foreach (string id in ids)
            {
                CollectionInfo col = CatalogService.ResolveCollection(id);
                if (col == null) continue;
                if (id == "youtube" && col.Ids.Count == 0) continue;
                if (id == "files" && col.Ids.Count == 0 && MusicApp.AllLocalTracksReady().Count == 0) { }
                Button b = new Button { Style = Theme.NavButton, Padding = new Thickness(8, 6, 8, 6), Margin = new Thickness(0, 1, 0, 1), Tag = id, HorizontalContentAlignment = HorizontalAlignment.Stretch, ToolTip = col.Name };
                if (id == current) b.Background = Theme.Surface;
                Grid g = new Grid();
                Ui.SetColumns(g, GridLength.Auto, new GridLength(1, GridUnitType.Star));
                bool round = col.Kind == "Artist";
                Border art = Theme.Art(col.Image, 42, 42, round ? 21 : 5, col.Id == "liked" ? "heart" : (col.Kind == "Artist" ? "user-round" : "music-2"), 18);
                g.Children.Add(art);
                StackPanel lines = new StackPanel { Margin = new Thickness(10, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
                lines.Children.Add(Theme.Label(col.Name, 14, Theme.TextBrush, FontWeights.Medium));
                string sub = CatalogService.Describe(col);
                if (s.pins.Contains(col.Id)) sub = "Pinned • " + sub;
                lines.Children.Add(Theme.Label(sub, 12, Theme.Muted));
                Ui.Place(lines, 1, 0);
                g.Children.Add(lines);
                b.Content = g;
                string target = id;
                b.Click += (s2, e2) => Navigate(target);
                SidebarLibrary.Children.Add(b);
            }
        }

        // =====================================================================
        // Search box + online search state
        // =====================================================================

        void OnSearchTextChanged(object sender, TextChangedEventArgs e)
        {
            if (SearchPlaceholder != null) SearchPlaceholder.Visibility = string.IsNullOrEmpty(SearchBox.Text) ? Visibility.Visible : Visibility.Collapsed;
            if (ClearSearchBtn != null) ClearSearchBtn.Visibility = string.IsNullOrEmpty(SearchBox.Text) ? Visibility.Collapsed : Visibility.Visible;
            if (suppressSearch) return;
            searchDebounce.Stop();
            searchDebounce.Start();
        }

        void OnSearchDebounce(object sender, EventArgs e)
        {
            searchDebounce.Stop();
            ApplySearchNow();
        }

        void ApplySearchNow()
        {
            string q = SearchText.Trim();
            if (q.Length == 0)
            {
                if (route == "search") { RenderContent(false); }
                return;
            }
            if (route != "search") Navigate("search", true, true);
            else RenderContent(false);
        }

        void SetSearchText(string text)
        {
            suppressSearch = true;
            SearchBox.Text = text ?? "";
            suppressSearch = false;
            if (SearchPlaceholder != null) SearchPlaceholder.Visibility = string.IsNullOrEmpty(SearchBox.Text) ? Visibility.Visible : Visibility.Collapsed;
            if (ClearSearchBtn != null) ClearSearchBtn.Visibility = string.IsNullOrEmpty(SearchBox.Text) ? Visibility.Collapsed : Visibility.Visible;
        }

        void PrepareOnline(string q)
        {
            string key = q.Trim().ToLowerInvariant();
            if (key != onlineKey)
            {
                onlineKey = key;
                onlineStatus = "idle";
                onlineResults = new List<Track>();
            }
            string trimmed = q.Trim();
            if (key.Length < 2 || YouTubeService.VideoFromLink(trimmed) != null)
            {
                onlineStatus = "idle";
                onlineResults = new List<Track>();
                return;
            }
            if (onlineStatus == "pending" || onlineStatus == "ok") return;
            List<Track> cached;
            if (onlineCache.TryGetValue(key, out cached)) { onlineStatus = "ok"; onlineResults = cached; return; }
            string err;
            if (onlineErrors.TryGetValue(key, out err)) { onlineStatus = err; onlineResults = new List<Track>(); return; }
            StartOnlineSearch(key, trimmed);
        }

        void StartOnlineSearch(string key, string term)
        {
            onlineStatus = "pending";
            onlineResults = new List<Track>();
            int token = ++onlineToken;
            string apiKey = State.ytApiKey ?? "";
            Task.Run(async () =>
            {
                OnlineOutcome outcome = new OnlineOutcome();
                try { outcome.List = await YouTubeService.Search(term, apiKey).ConfigureAwait(false); }
                catch (SearchException ex) { outcome.Error = ex.Code; }
                catch { outcome.Error = "error"; }
                return outcome;
            }).ContinueWith(t =>
            {
                OnlineOutcome outcome = (!t.IsFaulted && !t.IsCanceled && t.Result != null) ? t.Result : new OnlineOutcome { Error = "error" };
                Dispatcher.BeginInvoke(new Action(() => OnOnlineSearchDone(token, key, outcome)));
            });
        }

        void OnOnlineSearchDone(int token, string key, OnlineOutcome outcome)
        {
            if (token != onlineToken) return;
            if (!string.IsNullOrEmpty(outcome.Error))
            {
                string code = outcome.Error == "bad_key" || outcome.Error == "rate_limit" ? outcome.Error : "error";
                onlineErrors[key] = code;
                if (onlineKey == key)
                {
                    onlineStatus = code;
                    onlineResults = new List<Track>();
                    if (route == "search" && SearchText.Trim().ToLowerInvariant() == key) RenderContent(true);
                }
                return;
            }
            List<Track> list = outcome.List ?? new List<Track>();
            foreach (Track t in list) t.image = t.image ?? "";
            if (onlineCache.Count > 40 && !onlineCache.ContainsKey(key))
            {
                string keep = key;
                onlineCache.Clear();
                onlineErrors.Clear();
            }
            onlineCache[key] = list;
            MusicApp.RegisterOnline(list);
            if (onlineKey == key)
            {
                onlineStatus = "ok";
                onlineResults = list;
                if (route == "search" && SearchText.Trim().ToLowerInvariant() == key) RenderContent(true);
            }
        }

        void RetryOnline()
        {
            string q = SearchText.Trim();
            string key = q.ToLowerInvariant();
            onlineErrors.Remove(key);
            onlineCache.Remove(key);
            onlineKey = "";
            onlineStatus = "idle";
            onlineToken++;
            RenderContent(false);
        }

        // =====================================================================
        // Playback
        // =====================================================================

        void PersistPosition()
        {
            if (Engine != null && Engine.HasTrack && Engine.CurrentTrackId == Current.id)
            {
                State.position = Engine.Position;
            }
            else if (string.IsNullOrEmpty(Engine == null ? "" : Engine.CurrentTrackId) || Engine.CurrentTrackId != Current.id)
            {
                // keep whatever position the state already had
            }
        }

        void SaveNow()
        {
            MusicApp.SaveLibrary();
        }

        void SaveVolumeIfDirty()
        {
            if (!volumeDirty) return;
            volumeDirty = false;
            MusicApp.SaveLibrary();
        }

        double DurationForSeek()
        {
            double dur = Engine != null && Engine.CurrentTrackId == Current.id && Engine.Duration > 0 ? Engine.Duration : 0;
            if (dur <= 0) dur = Current.duration;
            return dur > 0 ? dur : 0;
        }

        void TogglePlay()
        {
            Track t = Current;
            if (Engine == null) return;
            if (offline && !t.IsLocal) { Navigate("files"); return; }
            if (Engine.HasTrack && Engine.CurrentTrackId == t.id)
            {
                if (Engine.IsPlaying)
                {
                    Engine.Pause();
                    PersistPosition();
                    SaveNow();
                }
                else
                {
                    double dur = Engine.Duration > 0 ? Engine.Duration : t.duration;
                    if (dur > 1 && Engine.Position >= dur - 0.8)
                    {
                        State.position = 0;
                        Engine.Play(t, 0);
                        SaveNow();
                    }
                    else
                    {
                        if (!enginePreparedOnce) { enginePreparedOnce = true; }
                        Engine.Resume();
                    }
                }
            }
            else
            {
                enginePreparedOnce = true;
                Engine.Play(t, Math.Max(0, State.position));
            }
        }

        void PlayTrack(string id, IEnumerable<string> queue, string source, bool autoplay = true, bool keepPast = true)
        {
            Track t = MusicApp.Track(id);
            if (t == null) return;
            AppState s = State;
            PersistPosition();
            if (offline && !t.IsLocal) { Navigate("files"); return; }
            string oldId = s.id;
            if (keepPast && oldId != id && MusicApp.Track(oldId) != null)
            {
                s.past.Remove(oldId);
                s.past.Insert(0, oldId);
                if (s.past.Count > 80) s.past.RemoveRange(80, s.past.Count - 80);
            }
            s.id = id;
            s.queue = MusicApp.Clean(queue ?? Enumerable.Empty<string>());
            if (offline) { s.queue.RemoveAll(key => MusicApp.Track(key)?.IsLocal != true); source = "files"; }
            if (!string.IsNullOrEmpty(source)) s.source = source;
            s.position = 0;
            recorded = false;
            enginePreparedOnce = true;
            if (autoplay) Engine.Play(t, 0);
            else Engine.PreparePaused(t, 0);
            SaveNow();
            RenderAll(false);
            ContentScroll.ScrollToTop();
        }

        static List<string> Shuffled(List<string> list)
        {
            List<string> a = new List<string>(list);
            Random rnd = new Random();
            for (int i = a.Count - 1; i > 0; i--)
            {
                int j = rnd.Next(i + 1);
                string tmp = a[i]; a[i] = a[j]; a[j] = tmp;
            }
            return a;
        }

        void StartList(IEnumerable<string> ids, string startId, string source)
        {
            List<string> list = MusicApp.Clean(ids);
            if (list.Count == 0) { Toast("Add some songs first"); return; }
            if (State.shuffle)
            {
                list = Shuffled(list);
                if (!string.IsNullOrEmpty(startId) && list.Contains(startId))
                {
                    list.Remove(startId);
                    list.Insert(0, startId);
                }
            }
            int idx = string.IsNullOrEmpty(startId) ? 0 : list.IndexOf(startId);
            if (idx < 0) idx = 0;
            PlayTrack(list[idx], list.Skip(idx + 1).ToList(), string.IsNullOrEmpty(source) ? "p0" : source);
        }

        void PlayCollection(string id)
        {
            CollectionInfo col = CatalogService.ResolveCollection(id);
            if (col == null) return;
            if (State.source == id && Engine != null && Engine.CurrentTrackId == State.id && Engine.IsPlaying && State.id == col.Ids.FirstOrDefault())
            {
                TogglePlay();
                return;
            }
            if (col.Ids.Count == 0) { Toast("This playlist is empty"); return; }
            StartList(col.Ids, null, id);
        }

        void Next(bool natural = false)
        {
            AppState s = State;
            Track cur = Current;
            if (natural && s.repeat == 2)
            {
                s.position = 0;
                Engine.Play(cur, 0);
                UpdatePlayerBar();
                return;
            }
            if (s.queue.Count > 0)
            {
                string nextId = s.queue[0];
                PlayTrack(nextId, s.queue.Skip(1).ToList(), s.source, true, true);
                return;
            }
            if (s.repeat == 1)
            {
                CollectionInfo col = CatalogService.ResolveCollection(s.source ?? "");
                List<string> ids = col != null && col.Ids.Count > 0 ? col.Ids : new List<string> { s.id };
                StartList(ids, null, s.source);
                return;
            }
            bool mood = s.source == "files" || (s.source ?? "").StartsWith("p-mood-");
            if (mood && (s.auto || !natural))
            {
                var pool = CatalogService.ResolveCollection(s.source).Ids;
                var choices = pool.Where(id => id != s.id).ToList();
                if (choices.Count > 0)
                {
                    StartList(pool, s.shuffle ? Shuffled(choices)[0] : choices[0], s.source);
                    return;
                }
            }
            if (!mood && (s.auto || !natural) && cur.type == "Music")
            {
                List<string> ids = CatalogService.Suggestions(cur);
                if (ids.Count > 0)
                {
                    PlayTrack(ids[0], new List<string>(), "radio");
                    return;
                }
            }
            Engine.Pause();
            Engine.Seek(0);
            s.position = 0;
            SaveNow();
            UpdatePlayerBar();
            UpdateRightPanel();
        }

        void Previous()
        {
            AppState s = State;
            if (Engine.Position > 3 || s.past.Count == 0 ||
                ((s.source == "files" || (s.source ?? "").StartsWith("p-mood-")) && !CatalogService.ResolveCollection(s.source).Ids.Contains(s.past[0])))
            {
                SeekTo(0);
                return;
            }
            string id = s.past[0];
            s.past.RemoveAt(0);
            Track t = MusicApp.Track(id);
            if (t == null) { SeekTo(0); return; }
            List<string> queue = new List<string> { s.id };
            queue.AddRange(s.queue);
            PlayTrack(id, queue, s.source, true, false);
        }

        void SeekTo(double seconds)
        {
            double dur = DurationForSeek();
            double to = Math.Max(0, seconds);
            if (dur > 0) to = Math.Min(dur, to);
            State.position = to;
            if (Engine.HasTrack && Engine.CurrentTrackId == Current.id) Engine.Seek(to);
            ElapsedLabel.Text = Fmt(to);
        }

        void ToggleShuffle()
        {
            State.shuffle = !State.shuffle;
            SaveNow();
            Toast(State.shuffle ? "Shuffle on" : "Shuffle off");
            UpdatePlayerBar();
            UpdateRightPanel();
        }

        void CycleRepeat()
        {
            State.repeat = (State.repeat + 1) % 3;
            SaveNow();
            Toast(State.repeat == 0 ? "Repeat off" : State.repeat == 1 ? "Repeat all" : "Repeat one");
            UpdatePlayerBar();
            UpdateRightPanel();
        }

        void SetVolume(double v)
        {
            v = Math.Max(0, Math.Min(1, v));
            State.volume = v;
            if (v > 0.001) State.lastVol = v;
            if (Engine != null) Engine.SetVolume(v);
            if (VolumeSliderCtl != null && Math.Abs(VolumeSliderCtl.Value - v * 100) > 0.5) VolumeSliderCtl.Value = v * 100;
            UpdateVolumeIcon();
        }

        void ToggleLike(string id)
        {
            Track t = MusicApp.Track(id);
            if (t == null) return;
            AppState s = State;
            if (s.likes.Contains(id)) s.likes.Remove(id);
            else
            {
                s.likes.Insert(0, id);
                Toast("Added to Liked Songs");
            }
            SaveNow();
            UpdatePlayerBar();
            if (route != "search" && route != "settings") RenderContent(true);
            RenderSidebarLibrary();
            UpdateRightPanel();
        }

        void Enqueue(string id, bool next = false)
        {
            if (MusicApp.Track(id) == null) return;
            if (next) State.queue.Insert(0, id);
            else State.queue.Add(id);
            SaveNow();
            Toast(next ? "Playing next" : "Added to queue");
            UpdateRightPanel();
        }

        void JumpQueue(int index)
        {
            List<string> q = State.queue;
            if (index < 0 || index >= q.Count) return;
            string id = q[index];
            List<string> rest = q.Skip(index + 1).ToList();
            PlayTrack(id, rest, State.source, true, false);
        }

        void RemoveFromQueue(int index)
        {
            if (index < 0 || index >= State.queue.Count) return;
            State.queue.RemoveAt(index);
            SaveNow();
            UpdateRightPanel();
        }

        void ClearQueue()
        {
            State.queue.Clear();
            SaveNow();
            UpdateRightPanel();
        }

        void RemoveTrackEverywhere(string id)
        {
            if (string.IsNullOrEmpty(id)) return;
            AppState s = State;
            bool wasCurrent = s.id == id;
            List<string> fallbackList = null;
            if (wasCurrent)
            {
                fallbackList = s.queue.Count > 0 ? s.queue.ToList() : MusicApp.Catalog.catalog.Select(t => t.id).Take(6).ToList();
                PersistPosition();
            }
            s.likes.Remove(id); s.queue.Remove(id); s.past.Remove(id); s.recent.Remove(id); s.hidden.Remove(id);
            foreach (Playlist p in s.custom) p.ids.Remove(id);
            s.plays.Remove(id);
            MusicApp.RemoveYouTubeTrack(id);
            if (wasCurrent)
            {
                string nextId = fallbackList != null && fallbackList.Count > 0 ? fallbackList[0] : MusicApp.Catalog.catalog[0].id;
                List<string> rest = fallbackList != null ? fallbackList.Skip(1).ToList() : new List<string>();
                s.position = 0;
                Track t = MusicApp.Track(nextId);
                if (t != null)
                {
                    s.id = nextId; s.queue = MusicApp.Clean(rest); s.source = "p0";
                    Engine.Play(t, 0);
                }
                else
                {
                    s.id = MusicApp.Catalog.catalog[0].id;
                    Engine.PreparePaused(MusicApp.Catalog.catalog[0], 0);
                }
            }
            SaveNow();
            RenderAll(false);
        }

        void OnEnginePlayingChanged(bool playing)
        {
            Dispatcher.BeginInvoke(new Action(() =>
            {
                Track t = Current;
                if (playing)
                {
                    if (!recorded)
                    {
                        int n;
                        State.plays.TryGetValue(t.id, out n);
                        State.plays[t.id] = n + 1;
                        recorded = true;
                    }
                    if (State.recent.Count == 0 || State.recent[0] != t.id)
                    {
                        State.recent.Remove(t.id);
                        State.recent.Insert(0, t.id);
                        if (State.recent.Count > 50) State.recent.RemoveRange(50, State.recent.Count - 50);
                    }
                    SaveNow();
                    RenderSidebarLibrary();
                }
                else
                {
                    PersistPosition();
                    SaveNow();
                }
                UpdatePlayerBar();
                UpdateRightPanel();
                if (route != "search" && route != "settings") RenderContent(true);
            }));
        }

        void OnEngineEndReached()
        {
            Dispatcher.BeginInvoke(new Action(() => { Next(true); }));
        }

        void OnEngineFailed(string message)
        {
            string failedId=Engine.CurrentTrackId;
            Dispatcher.BeginInvoke(new Action(() =>
            {
                if (State.id!=failedId) return;
                Toast(message);
                AppState s = State;
                if (s.queue.Count > 0)
                {
                    string nextId = s.queue[0];
                    string msg = message + " Playing the next song.";
                    Toast(msg);
                    PlayTrack(nextId, s.queue.Skip(1).ToList(), s.source, true, true);
                }
                else
                {
                    PersistPosition();
                    SaveNow();
                    UpdatePlayerBar();
                }
            }));
        }

        readonly string listenerSession = Guid.NewGuid().ToString("N") + ":" + Guid.NewGuid().ToString("N");
        readonly System.Net.Http.HttpClient listenerClient = new System.Net.Http.HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        TextBlock listenerLabel;
        string listenerText = "";
        bool reporting, lastPlaying, offline;
        DateTime nextReport;
        async void RefreshListeners()
        {
            bool playing = Engine.IsPlaying;
            if (reporting || (playing == lastPlaying && DateTime.UtcNow < nextReport)) return;
            reporting = true;
            try
            {
                bool post = playing || lastPlaying;
                lastPlaying = playing;
                nextReport = DateTime.UtcNow.AddSeconds(25);
                using (var req = new System.Net.Http.HttpRequestMessage(post ? System.Net.Http.HttpMethod.Post : System.Net.Http.HttpMethod.Get,
                    "https://lofimusic-listeners.immensedrake1.chatgpt.site/listeners"))
                {
                    req.Headers.Add("Origin", "https://windows.music.invalid");
                    if (post) req.Content = new System.Net.Http.StringContent(listenerSession + (playing ? ":1" : ":0"));
                    using (var response = await listenerClient.SendAsync(req))
                    {
                        response.EnsureSuccessStatusCode();
                        var data = MusicApp.Deserialize<Dictionary<string,int>>(await response.Content.ReadAsStringAsync(), null);
                        listenerText = "Lofi listeners online: " + data["count"];
                    }
                }
            }
            catch { listenerText = ""; }
            finally
            {
                reporting = false;
                if (listenerLabel != null) listenerLabel.Text = listenerText;
            }
        }

        void CheckNetwork()
        {
            bool disconnected = !System.Net.NetworkInformation.NetworkInterface.GetIsNetworkAvailable();
            if (disconnected == offline) return;
            offline = disconnected;
            nextReport = DateTime.MinValue;
            if (!offline) { Toast("Back online"); return; }
            listenerText = "";
            if (Current.IsLocal)
            {
                State.queue.RemoveAll(id => MusicApp.Track(id)?.IsLocal != true);
                State.source = "files";
            }
            else Engine.Pause();
            Navigate("files");
            Toast("Offline · Play music from this PC");
        }

        async void OnTick(object sender, EventArgs e)
        {
            if (Engine == null) return;
            tickCount++;
            if (tickCount % 10 == 0) CheckNetwork();
            if (!offline) RefreshListeners();
            if ((DateTime.UtcNow - lastPoll).TotalMilliseconds > 330 && Engine.HasTrack)
            {
                lastPoll = DateTime.UtcNow;
                try { await Engine.PollAsync(); } catch { }
            }
            UpdateProgressUI();
            Track cur = Current;
            if (cur != null && cur.IsLocal && Engine.CurrentTrackId == cur.id && Engine.Duration > 0.5 && cur.duration <= 0)
            {
                // The file's real length is only known once the audio metadata has loaded.
                cur.duration = Engine.Duration;
                SaveNow();
                if (route != "search" && route != "settings") RenderContent(true);
            }
            if (tickCount % 48 == 0 && Engine.IsPlaying)
            {
                PersistPosition();
                SaveNow();
            }
        }

        void UpdateProgressUI()
        {
            if (Engine == null) return;
            Track t = Current;
            double pos = Engine.CurrentTrackId == t.id ? Engine.Position : Math.Max(0, State.position);
            double dur = Engine.CurrentTrackId == t.id && Engine.Duration > 0 ? Engine.Duration : t.duration;
            double length = dur > 0 ? dur : 0;
            if (!userSeeking)
            {
                SeekSliderCtl.Value = length > 0 ? Math.Max(0, Math.Min(1000, pos / length * 1000)) : 0;
                ElapsedLabel.Text = Fmt(pos);
            }
            TotalLabel.Text = Fmt(length);
        }

        void UpdatePlayerBar()
        {
            if (BarName == null) return;
            Track t = Current;
            AppState s = State;
            // art + text
            BarArt.Tag = null;
            BarArt.Child = null;
            BarArt.Background = new SolidColorBrush(Color.FromRgb(0x2A, 0x2A, 0x2A));
            if (!string.IsNullOrEmpty(t.image))
            {
                ImageSource cached = Theme.CachedImage(t.image);
                if (cached != null) { ImageBrush ib = new ImageBrush(cached) { Stretch = Stretch.UniformToFill }; ib.Freeze(); BarArt.Background = ib; }
                else
                {
                    BarArt.Child = new Grid { Children = { Theme.Icon(t.IsLocal ? "file-audio-2" : "music-2", 22, Theme.Muted, 2) } };
                    Theme.SetArt(BarArt, t.image, null);
                }
            }
            else
            {
                BarArt.Child = new Grid { Children = { Theme.Icon(t.IsLocal ? "file-audio-2" : "music-2", 22, Theme.Muted, 2) } };
            }
            BarName.Text = t.name;
            BarArtist.Text = t.artist;
            BarArtButton.ToolTip = t.name + " — " + t.artist + "\nClick for Now Playing view";

            bool liked = s.likes.Contains(t.id);
            BarHeart.Content = Theme.Icon("heart", 19, liked ? Theme.Green : Theme.Muted, 2, liked);
            BarHeart.ToolTip = liked ? "Remove from Liked Songs" : "Add to Liked Songs";
            System.Windows.Automation.AutomationProperties.SetName(BarHeart, BarHeart.ToolTip.ToString());

            bool playing = Engine != null && Engine.IsPlaying;
            string playIcon = playing ? "pause" : "play";
            if (!Equals(BarPlay.Tag, playIcon))
            {
                BarPlay.Tag = playIcon;
                BarPlay.Content = Theme.Icon(playIcon, 19, Theme.Black, 2, true);
                BarPlay.ToolTip = playing ? "Pause" : "Play";
                System.Windows.Automation.AutomationProperties.SetName(BarPlay, BarPlay.ToolTip.ToString());
            }

            BarShuffle.ToolTip = s.shuffle ? "Shuffle on" : "Shuffle off";
            SetIconColor(BarShuffle, s.shuffle ? Theme.Green : Theme.Muted);
            SetIconColor(BarRepeat, s.repeat > 0 ? Theme.Green : Theme.Muted);
            if (!Equals(BarRepeat.Tag, s.repeat)) { BarRepeat.Tag = s.repeat; BarRepeat.Content = Theme.Icon(s.repeat == 2 ? "repeat-1" : "repeat", 18, s.repeat > 0 ? Theme.Green : Theme.Muted, 2); }
            BarRepeat.ToolTip = s.repeat == 0 ? "Repeat off" : s.repeat == 1 ? "Repeat all" : "Repeat one";
            System.Windows.Automation.AutomationProperties.SetName(BarRepeat, BarRepeat.ToolTip.ToString());
            System.Windows.Automation.AutomationProperties.SetName(BarShuffle, BarShuffle.ToolTip.ToString());
            SetIconColor(BarNow, panel == "now" ? Theme.Green : Theme.Muted);
            SetIconColor(BarQueue, panel == "queue" ? Theme.Green : Theme.Muted);

            bool online = !t.IsLocal && !string.IsNullOrEmpty(t.yt);
            if (!online) showVideo = false;
            BarVideo.Visibility = online ? Visibility.Visible : Visibility.Collapsed;
            SetIconColor(BarVideo, showVideo ? Theme.Green : Theme.Muted);
            BarVideo.Content = Theme.Icon(showVideo ? "video-off" : "video", 18, showVideo ? Theme.Green : Theme.Muted, 2);
            BarVideo.ToolTip = showVideo ? "Hide video" : "Show video";

            if (VolumeSliderCtl != null && !userVolume)
            {
                double target = Math.Max(0, Math.Min(1, s.volume)) * 100;
                if (Math.Abs(VolumeSliderCtl.Value - target) > 0.5) VolumeSliderCtl.Value = target;
            }
            UpdateVolumeIcon();
            UpdateProgressUI();
        }

        void UpdateVolumeIcon()
        {
            if (BarMute == null) return;
            double v = State.volume;
            string icon = v <= 0.001 ? "volume-x" : v < 0.5 ? "volume-1" : "volume-2";
            if (!Equals(BarMute.Tag, icon))
            {
                BarMute.Tag = icon;
                BarMute.Content = Theme.Icon(icon, 19, v <= 0.001 ? Theme.Green : Theme.Muted, 2);
            }
            BarMute.ToolTip = v <= 0.001 ? "Unmute" : "Mute";
            System.Windows.Automation.AutomationProperties.SetName(BarMute, BarMute.ToolTip.ToString());
        }

        void ToggleMute()
        {
            if (State.volume > 0.001)
            {
                State.lastVol = State.volume > 0 ? State.volume : 0.7;
                SetVolume(0);
            }
            else SetVolume(State.lastVol > 0.01 ? State.lastVol : 0.7);
            SaveNow();
            UpdatePlayerBar();
        }

        static void SetIconColor(Button b, Brush brush)
        {
            Path p = b == null ? null : b.Content as Path;
            if (p == null) return;
            if (p.Fill != null) p.Fill = brush; else p.Stroke = brush;
        }

        void ToggleVideo()
        {
            Track t = Current;
            bool online = !t.IsLocal && !string.IsNullOrEmpty(t.yt);
            if (!online) { showVideo = false; UpdateVideoPanel(); return; }
            if (panel == "now") OpenPanel("now");
            showVideo = !showVideo;
            UpdateVideoPanel();
            UpdatePlayerBar();
            if (panel == "now") UpdateRightPanel();
        }

        void UpdateVideoPanel()
        {
            if (VideoPanel == null) return;
            Track t = Current;
            bool online = !t.IsLocal && !string.IsNullOrEmpty(t.yt);
            if (!online) showVideo = false;
            // The playback WebView2 must stay visible to Chromium (collapsing it makes the YouTube
            // player stall on buffering), so when the video is hidden the whole panel is parked
            // just outside the window instead of being collapsed.
            VideoPanel.Visibility = Visibility.Visible;
            VideoPanel.IsHitTestVisible = showVideo;
            VideoPanel.Margin = showVideo ? new Thickness(0, 0, 26, 22) : new Thickness(0, 0, -700, -700);
            PlayerView.Visibility = Visibility.Visible;
            if (showVideo) VideoTitle.Text = t.name;
        }

        // =====================================================================
        // Right panel: queue / now playing
        // =====================================================================

        void UpdateRightPanel()
        {
            if (RightPanel == null || RightPanelContent == null) return;
            TextBlock title = RightPanel.Tag as TextBlock;
            bool open = panel == "queue";
            ListeningView.Children.Clear();
            ListeningView.Visibility = panel == "now" ? Visibility.Visible : Visibility.Collapsed;
            if (panel == "now") BuildNowPanel(Current);
            RightPanel.Visibility = open ? Visibility.Visible : Visibility.Collapsed;
            if (MainAreaGrid.ColumnDefinitions.Count >= 3) MainAreaGrid.ColumnDefinitions[2].Width = new GridLength(open ? 360 : 0);
            if (!open) return;
            if (title != null) title.Text = panel == "queue" ? "Queue" : "Now Playing";
            RightPanelContent.Children.Clear();
            Track t = Current;
            BuildQueuePanel(t);
        }

        void BuildQueuePanel(Track t)
        {
            AppState s = State;
            RightPanelContent.Children.Add(SectionLabel("Now playing"));
            RightPanelContent.Children.Add(BuildQueueRow(t, -1, false, true));
            RightPanelContent.Children.Add(SectionLabelWithAction("Next up", "Clear", s.queue.Count > 0 ? (Action)ClearQueue : null));
            if (s.queue.Count == 0) RightPanelContent.Children.Add(Theme.Label("Your queue is empty.", 13, Theme.Muted));
            else
            {
                for (int i = 0; i < s.queue.Count; i++)
                {
                    Track qt = MusicApp.Track(s.queue[i]);
                    if (qt == null) continue;
                    int idx = i;
                    RightPanelContent.Children.Add(BuildQueueRow(qt, idx, true, false));
                }
            }
            List<string> recs = CatalogService.Suggestions(t);
            List<Track> group = new List<Track>();
            foreach (string id in recs) { Track rt = MusicApp.Track(id); if (rt != null) group.Add(rt); }
            if (group.Count > 0)
            {
                RightPanelContent.Children.Add(SectionLabel("Recommended"));
                foreach (Track rt in group) RightPanelContent.Children.Add(BuildQueueRow(rt, -1, false, false));
            }
        }

        FrameworkElement BuildQueueRow(Track t, int queueIndex, bool removeX, bool current)
        {
            Grid g = new Grid { Margin = new Thickness(0, 2, 0, 2) };
            Ui.SetColumns(g, GridLength.Auto, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            Button main = new Button { Style = Theme.FlatButton, Padding = new Thickness(6, 5, 6, 5), HorizontalContentAlignment = HorizontalAlignment.Stretch };
            Grid inner = new Grid();
            Ui.SetColumns(inner, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            inner.Children.Add(Theme.Art(t.image, 40, 40, 5, t.IsLocal ? "file-audio-2" : "music-2", 16));
            StackPanel lines = new StackPanel { Margin = new Thickness(10, 0, 6, 0), VerticalAlignment = VerticalAlignment.Center };
            lines.Children.Add(Theme.Label(t.name, 13.5, current ? Theme.Green : Theme.TextBrush, FontWeights.Medium));
            lines.Children.Add(Theme.Label(t.artist, 12, Theme.Muted));
            Ui.Place(lines, 1, 0);
            inner.Children.Add(lines);
            main.Content = inner;
            main.Click += (s, e) =>
            {
                if (queueIndex >= 0) JumpQueue(queueIndex);
                else if (current) TogglePlay();
                else PlayTrack(t.id, State.queue.ToList(), "radio");
            };
            g.Children.Add(main);
            Button action = null;
            if (removeX)
            {
                int idx = queueIndex;
                action = Theme.IconBtn("x", 16, "Remove from queue", () => RemoveFromQueue(idx));
            }
            else if (!current)
            {
                action = Theme.IconBtn("plus", 16, "Play next", () => Enqueue(t.id, true));
            }
            if (action != null)
            {
                action.Width = 30; action.Height = 30;
                Ui.Place(action, 2, 0);
                g.Children.Add(action);
            }
            return g;
        }

        void BuildNowPanel(Track t)
        {
            Grid grid = ListeningView;
            grid.Background = new LinearGradientBrush(Color.FromRgb(45, 38, 65), Color.FromRgb(12, 13, 17), 32);
            Grid stage = new Grid { Margin = new Thickness(32, 16, 32, 28) };
            Ui.SetColumns(stage, new GridLength(1.65, GridUnitType.Star), new GridLength(1, GridUnitType.Star));
            Ui.SetRows(stage, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            grid.Children.Add(stage);
            Grid top = new Grid { Margin = new Thickness(0, 0, 0, 14) };
            Ui.Place(top, 0, 0, 2);
            stage.Children.Add(top);
            Button close = Theme.IconBtn("chevron-down", 25, "Close Now Playing (Esc)", () => OpenPanel("now"));
            close.HorizontalAlignment = HorizontalAlignment.Left;
            top.Children.Add(close);
            TextBlock heading = Theme.Label("Now Playing", 17, Theme.TextBrush, FontWeights.SemiBold);
            heading.HorizontalAlignment = HorizontalAlignment.Center;
            heading.VerticalAlignment = VerticalAlignment.Center;
            top.Children.Add(heading);
            Button queue = SmallPillButton("list-music", "Queue", () => OpenPanel("queue"));
            queue.HorizontalAlignment = HorizontalAlignment.Right;
            top.Children.Add(queue);

            Grid left = new Grid { Margin = new Thickness(0, 0, 32, 0) };
            Ui.SetRows(left, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            Ui.Place(left, 0, 1);
            stage.Children.Add(left);
            Grid space = new Grid { ClipToBounds = true };
            left.Children.Add(space);
            Border art = Theme.Art(t.image, double.NaN, double.NaN, 16, t.IsLocal ? "file-audio-2" : "music-2", 90);
            art.HorizontalAlignment = HorizontalAlignment.Center;
            art.VerticalAlignment = VerticalAlignment.Center;
            double ratio = !string.IsNullOrEmpty(t.yt) ? 16.0 / 9 : 1;
            space.SizeChanged += (sender, args) =>
            {
                art.Width = Math.Min(args.NewSize.Width, args.NewSize.Height * ratio);
                art.Height = art.Width / ratio;
            };
            if (t.IsLocal && string.IsNullOrEmpty(t.image)) Theme.LoadLocalCover(art, t.path);
            space.Children.Add(art);
            StackPanel details = new StackPanel { Margin = new Thickness(0, 15, 0, 0) };
            Ui.Place(details, 0, 1);
            left.Children.Add(details);
            TextBlock name = Theme.Label(t.name, 32, Theme.TextBrush, FontWeights.Bold);
            name.ToolTip = t.name;
            details.Children.Add(name);
            details.Children.Add(Theme.Label(t.artist, 19, Theme.Muted));
            WrapPanel actions = new WrapPanel { Margin = new Thickness(0, 14, 0, 0) };
            if (!string.IsNullOrEmpty(t.yt))
            {
                actions.Children.Add(SmallPillButton("video", "Show video", ToggleVideo));
                actions.Children.Add(SmallPillButton("link", "Copy link", () => CopyLink(t.yt)));
            }
            if (!string.IsNullOrEmpty(t.artistId))
                actions.Children.Add(SmallPillButton("user-round", "View artist", () => Navigate(t.artistId)));
            details.Children.Add(actions);

            Grid queueArea = new Grid();
            Ui.SetRows(queueArea, GridLength.Auto, new GridLength(1, GridUnitType.Star));
            Border card = new Border { Background = new SolidColorBrush(Color.FromArgb(165, 12, 13, 17)),
                CornerRadius = new CornerRadius(18), Padding = new Thickness(20), Child = queueArea };
            Ui.Place(card, 1, 1);
            stage.Children.Add(card);
            queueArea.Children.Add(Theme.Label("Up next", 23, Theme.TextBrush, FontWeights.Bold));
            StackPanel rows = new StackPanel();
            ScrollViewer scroll = Theme.Scroll(rows);
            Ui.Place(scroll, 0, 1);
            queueArea.Children.Add(scroll);
            if (State.queue.Count > 0)
            {
                rows.Children.Add(SectionLabelWithAction("In your queue", "Clear", ClearQueue));
                for (int i = 0; i < State.queue.Count; i++)
                {
                    Track item = MusicApp.Track(State.queue[i]);
                    if (item != null) rows.Children.Add(BuildQueueRow(item, i, true, false));
                }
            }
            rows.Children.Add(SectionLabelWithAction("Recommended", State.auto ? "Autoplay on" : "Autoplay off", () =>
            {
                State.auto = !State.auto;
                SaveNow();
                UpdateRightPanel();
            }));
            foreach (string id in CatalogService.Suggestions(t, 14))
            {
                Track suggestion = MusicApp.Track(id);
                if (suggestion != null) rows.Children.Add(BuildQueueRow(suggestion, -1, false, false));
            }
        }

        Button SmallPillButton(string icon, string text, Action click)
        {
            StackPanel sp = new StackPanel { Orientation = Orientation.Horizontal };
            sp.Children.Add(Theme.Icon(icon, 15, Theme.TextBrush, 2));
            TextBlock tb = Theme.Label(text, 12.5, Theme.TextBrush, FontWeights.SemiBold);
            tb.Margin = new Thickness(6, 0, 0, 0);
            sp.Children.Add(tb);
            return Theme.MakeButton(sp, text, click, Theme.ChipButton);
        }

        void CopyLink(string videoId)
        {
            try
            {
                Clipboard.SetText("https://www.youtube.com/watch?v=" + videoId);
                Toast("Link copied");
            }
            catch { Toast("Could not copy the link"); }
        }

        TextBlock SectionLabel(string text)
        {
            TextBlock tb = Theme.Label(text, 12.5, Theme.Muted, FontWeights.SemiBold);
            tb.Margin = new Thickness(4, 16, 0, 8);
            return tb;
        }

        FrameworkElement SectionLabelWithAction(string text, string actionText, Action action)
        {
            Grid g = new Grid { Margin = new Thickness(4, 16, 0, 8) };
            Ui.SetColumns(g, new GridLength(1, GridUnitType.Star), GridLength.Auto);
            g.Children.Add(Theme.Label(text, 12.5, Theme.Muted, FontWeights.SemiBold));
            if (action != null)
            {
                Button b = Theme.MakeButton(Theme.Label(actionText, 12, Theme.TextBrush, FontWeights.SemiBold), actionText, action, Theme.FlatButton);
                b.Padding = new Thickness(8, 4, 8, 4);
                Ui.Place(b, 1, 0);
                g.Children.Add(b);
            }
            return g;
        }

        // =====================================================================
        // Toast + modal helpers
        // =====================================================================

        void Toast(string text)
        {
            if (ToastBorder == null) return;
            ToastText.Text = text ?? "";
            ToastBorder.Visibility = Visibility.Visible;
            ToastBorder.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(150)));
            toastTimer.Stop();
            toastTimer.Start();
        }

        void HideToast()
        {
            DoubleAnimation fade = new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(220));
            fade.Completed += (s, e) => { if (ToastBorder != null && toastTimer != null && !toastTimer.IsEnabled) ToastBorder.Visibility = Visibility.Collapsed; };
            ToastBorder.BeginAnimation(UIElement.OpacityProperty, fade);
        }

        void OpenModal(FrameworkElement content, double maxWidth = 640)
        {
            ModalCard.MaxWidth = maxWidth;
            ModalCard.Child = content;
            ModalLayer.Visibility = Visibility.Visible;
            if (!SystemParameters.ClientAreaAnimation) {
                ModalCard.BeginAnimation(UIElement.OpacityProperty, null);
                ModalCard.Opacity = 1; ModalCard.RenderTransform = Transform.Identity;
                return;
            }
            ModalCard.Opacity = 0;
            ModalCard.RenderTransform = new TranslateTransform(0, 16);
            ModalCard.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(180)));
            ((TranslateTransform)ModalCard.RenderTransform).BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(16, 0, TimeSpan.FromMilliseconds(200)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });
        }

        void CloseModal()
        {
            ModalLayer.Visibility = Visibility.Collapsed;
            ModalCard.Child = null;
        }

        // =====================================================================
        // Tray icon
        // =====================================================================

        System.Windows.Forms.NotifyIcon tray;
        HwndSource hwndSource;

        void SetupTray()
        {
            try
            {
                tray = new System.Windows.Forms.NotifyIcon();
                try { tray.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location); } catch { }
                if (tray.Icon == null) tray.Icon = System.Drawing.SystemIcons.Application;
                tray.Text = "Lofi Music";
                System.Windows.Forms.ContextMenuStrip menu = new System.Windows.Forms.ContextMenuStrip();
                System.Windows.Forms.ToolStripMenuItem toggle = new System.Windows.Forms.ToolStripMenuItem("Play", null, (s, e) => OnUi(TogglePlay));
                System.Windows.Forms.ToolStripMenuItem next = new System.Windows.Forms.ToolStripMenuItem("Next", null, (s, e) => OnUi(() => Next(false)));
                System.Windows.Forms.ToolStripMenuItem prev = new System.Windows.Forms.ToolStripMenuItem("Previous", null, (s, e) => OnUi(Previous));
                System.Windows.Forms.ToolStripMenuItem show = new System.Windows.Forms.ToolStripMenuItem("Open Lofi Music", null, (s, e) => OnUi(ShowFromTray));
                System.Windows.Forms.ToolStripMenuItem quit = new System.Windows.Forms.ToolStripMenuItem("Quit", null, (s, e) => OnUi(ExitApp));
                menu.Items.Add(toggle); menu.Items.Add(next); menu.Items.Add(prev); menu.Items.Add(new System.Windows.Forms.ToolStripSeparator());
                menu.Items.Add(show); menu.Items.Add(quit);
                menu.Opening += (s, e) => { toggle.Text = Engine != null && Engine.IsPlaying ? "Pause" : "Play"; };
                tray.ContextMenuStrip = menu;
                tray.DoubleClick += (s, e) => OnUi(ShowFromTray);
                tray.Visible = true;
            }
            catch (Exception ex) { MusicApp.Log("tray: " + ex.Message); tray = null; }
        }

        void OnUi(Action action)
        {
            try { Dispatcher.BeginInvoke(action); } catch { }
        }

        public void RestoreFromExternalLaunch()
        {
            ShowFromTray();
        }

        void ShowFromTray()
        {
            Show();
            if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
            Activate();
            Topmost = true;
            Topmost = false;
            Focus();
        }

        void ExitApp()
        {
            exiting = true;
            try { Close(); } catch { }
        }

        // =====================================================================
        // Formatting helpers
        // =====================================================================

        public static string Fmt(double seconds)
        {
            if (double.IsNaN(seconds) || double.IsInfinity(seconds) || seconds < 0) seconds = 0;
            int s = (int)Math.Floor(seconds);
            int h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
            if (h > 0) return h + ":" + m.ToString("00") + ":" + sec.ToString("00");
            return m + ":" + sec.ToString("00");
        }

        public static string FmtLong(double seconds)
        {
            if (double.IsNaN(seconds) || double.IsInfinity(seconds) || seconds <= 0) return "";
            int s = (int)Math.Round(seconds);
            int h = s / 3600, m = (s % 3600) / 60;
            if (h > 0) return h + " hr " + m + " min";
            if (m > 0) return m + " min";
            return s + " sec";
        }
    }

    public class OnlineOutcome
    {
        public List<Track> List;
        public string Error;
    }
}
