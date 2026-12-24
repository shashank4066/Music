using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using Path = System.Windows.Shapes.Path;
using MediaGeometry = System.Windows.Media.Geometry;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace MusicDesktop
{
    // Palette, icon geometry, control templates, artwork loading and small animation helpers.
    public static class Theme
    {
        public static readonly Color BgColor = Color.FromRgb(0x12, 0x12, 0x12);
        public static readonly Color PanelColor = Color.FromRgb(0x18, 0x18, 0x18);
        public static readonly Color GreenColor = Color.FromRgb(0x1E, 0xD7, 0x60);
        public static readonly Color MutedColor = Color.FromRgb(0xB3, 0xB3, 0xB3);
        public static readonly Color LineColor = Color.FromRgb(0x2A, 0x2A, 0x2A);

        public static readonly SolidColorBrush Bg = Freeze(new SolidColorBrush(BgColor));
        public static readonly SolidColorBrush SidebarBg = Freeze(new SolidColorBrush(Color.FromRgb(0x0A, 0x0A, 0x0A)));
        public static readonly SolidColorBrush Panel = Freeze(new SolidColorBrush(PanelColor));
        public static readonly SolidColorBrush Surface = Freeze(new SolidColorBrush(Color.FromRgb(0x1F, 0x1F, 0x1F)));
        public static readonly SolidColorBrush Surface2 = Freeze(new SolidColorBrush(Color.FromRgb(0x2A, 0x2A, 0x2A)));
        public static readonly SolidColorBrush Hover = Freeze(new SolidColorBrush(Color.FromRgb(0x25, 0x25, 0x25)));
        public static readonly SolidColorBrush HoverLight = Freeze(new SolidColorBrush(Color.FromRgb(0x30, 0x30, 0x30)));
        public static readonly SolidColorBrush Green = Freeze(new SolidColorBrush(GreenColor));
        public static readonly SolidColorBrush GreenDim = Freeze(new SolidColorBrush(Color.FromRgb(0x16, 0x8A, 0x3F)));
        public static readonly SolidColorBrush TextBrush = Freeze(new SolidColorBrush(Colors.White));
        public static readonly SolidColorBrush Muted = Freeze(new SolidColorBrush(MutedColor));
        public static readonly SolidColorBrush MutedDark = Freeze(new SolidColorBrush(Color.FromRgb(0x7A, 0x7A, 0x7A)));
        public static readonly SolidColorBrush Line = Freeze(new SolidColorBrush(LineColor));
        public static readonly SolidColorBrush Transparent = Freeze(new SolidColorBrush(Colors.Transparent));
        public static readonly SolidColorBrush Black = Freeze(new SolidColorBrush(Colors.Black));

        public static readonly FontFamily Font = new FontFamily("Segoe UI");

        static SolidColorBrush Freeze(SolidColorBrush b) { b.Freeze(); return b; }

        // ---- Icons (Geometry converted from the web app's lucide icon set) ----

        static readonly Dictionary<string, Geometry> geometryCache = new Dictionary<string, Geometry>();

        public static Geometry Geo(string name)
        {
            Geometry g;
            if (geometryCache.TryGetValue(name, out g)) return g;
            string data;
            if (MusicApp.IconData == null || !MusicApp.IconData.TryGetValue(name, out data) || string.IsNullOrEmpty(data))
            {
                if (MusicApp.IconData == null || !MusicApp.IconData.TryGetValue("circle", out data)) data = "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0";
            }
            try { g = MediaGeometry.Parse(data); g.Freeze(); }
            catch { g = Geometry.Empty; }
            geometryCache[name] = g;
            return g;
        }

        public static UIElement Icon(string name, double size, Brush stroke, double thickness = 2, bool filled = false)
        {
            Path p = new Path();
            p.Data = Geo(name);
            p.Width = size; p.Height = size;
            p.Stretch = Stretch.Uniform;
            p.StrokeLineJoin = PenLineJoin.Round;
            p.StrokeStartLineCap = PenLineCap.Round;
            p.StrokeEndLineCap = PenLineCap.Round;
            if (filled) { p.Fill = stroke; p.Stroke = null; }
            else { p.Stroke = stroke; p.Fill = null; p.StrokeThickness = thickness * 24.0 / Math.Max(12, size); }
            p.SnapsToDevicePixels = true;
            p.HorizontalAlignment = HorizontalAlignment.Center;
            p.VerticalAlignment = VerticalAlignment.Center;
            RenderOptions.SetEdgeMode(p, EdgeMode.Unspecified);
            return p;
        }

        public static TextBlock Label(string text, double size = 14, Brush brush = null, FontWeight? weight = null, bool wrap = false)
        {
            TextBlock tb = new TextBlock();
            tb.Text = text ?? "";
            tb.FontFamily = Font;
            tb.FontSize = size;
            tb.FontWeight = weight ?? FontWeights.Normal;
            tb.Foreground = brush ?? TextBrush;
            tb.TextTrimming = wrap ? TextTrimming.None : TextTrimming.CharacterEllipsis;
            tb.TextWrapping = wrap ? TextWrapping.Wrap : TextWrapping.NoWrap;
            tb.VerticalAlignment = VerticalAlignment.Center;
            return tb;
        }

        // ---- Styles ----

        public static Style FlatButton, PrimaryButton, PrimaryPill, OutlinePill, CardButton, NavButton, ChipButton, IconCircleButton, PlayCircleButton;

        static Style ParseStyle(string xaml)
        {
            return (Style)System.Windows.Markup.XamlReader.Parse(xaml);
        }

        public static void InitStyles()
        {
            if (FlatButton != null) return;
            FlatButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='0'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='8' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='{TemplateBinding HorizontalContentAlignment}' VerticalAlignment='{TemplateBinding VerticalContentAlignment}'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#2A2A2A'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Opacity' Value='0.65'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.4'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");

            ParsedStyleCard();
            ParsedStyleNav();
            ParsedStylePrimary();
            ParsedStylePills();
        }

        static void ParsedStyleCard()
        {
            CardButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='10'/>
  <Setter Property='HorizontalContentAlignment' Value='Stretch'/>
  <Setter Property='VerticalContentAlignment' Value='Stretch'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='10' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Stretch' VerticalAlignment='Stretch'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#1E1E1E'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#282828'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");
        }

        static void ParsedStyleNav()
        {
            NavButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='12,10'/>
  <Setter Property='HorizontalContentAlignment' Value='Left'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='8' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Left' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#1C1C1C'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#282828'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");
        }

        static void ParsedStylePrimary()
        {
            PrimaryButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='#1ED760'/>
  <Setter Property='Foreground' Value='#000000'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='22,11'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='22' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#3BE477'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#19B653'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.4'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");
            PrimaryPill = PrimaryButton;
        }

        static void ParsedStylePills()
        {
            OutlinePill = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='Foreground' Value='#FFFFFF'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='18,9'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' BorderBrush='#5A5A5A' BorderThickness='1' CornerRadius='20' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='BorderBrush' Value='#FFFFFF'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#2A2A2A'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.4'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");

            ChipButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='#242424'/>
  <Setter Property='Foreground' Value='#FFFFFF'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='14,7'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='16' Padding='{TemplateBinding Padding}' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#333333'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#3D3D3D'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");

            IconCircleButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='0'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='{TemplateBinding Background}' CornerRadius='20' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#2A2A2A'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#3A3A3A'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.35'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");
            PlayCircleButton = ParseStyle(@"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Button'>
  <Setter Property='Focusable' Value='False'/>
  <Setter Property='Cursor' Value='Hand'/>
  <Setter Property='BorderThickness' Value='0'/>
  <Setter Property='Padding' Value='0'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='Button'>
        <Border x:Name='bd' Background='#1ED760' CornerRadius='20' SnapsToDevicePixels='True'>
          <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='bd' Property='Background' Value='#3BE477'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='bd' Property='Background' Value='#19B653'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter Property='Opacity' Value='0.35'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>");
        }

        public static Button IconBtn(string icon, double size, string tip, Action click, Brush brush = null, double thickness = 2)
        {
            InitStyles();
            Button b = new Button { Style = FlatButton, Width = size + 18, Height = size + 18, ToolTip = tip, Content = Icon(icon, size, brush ?? Muted, thickness) };
            b.Click += (s, e) => { if (click != null) click(); };
            b.MouseEnter += (s, e) => { if (brush == null) SetIconBrush(b, TextBrush); };
            b.MouseLeave += (s, e) => { if (brush == null) SetIconBrush(b, Muted); };
            return b;
        }

        static void SetIconBrush(Button b, Brush brush)
        {
            Path p = b.Content as Path;
            if (p != null && p.Fill == null) p.Stroke = brush;
        }

        public static void SetIcon(Button b, string icon, Brush brush, double thickness = 2)
        {
            Path p = b.Content as Path;
            if (p == null) { b.Content = Icon(icon, 20, brush, thickness); return; }
            p.Data = Geo(icon);
            if (p.Fill != null) p.Fill = brush;
            else p.Stroke = brush;
        }

        public static Button MakeButton(UIElement content, string tip, Action click, Style style = null, Brush bg = null)
        {
            InitStyles();
            Button b = new Button { Style = style ?? FlatButton, Content = content, ToolTip = tip, HorizontalContentAlignment = HorizontalAlignment.Center, VerticalContentAlignment = VerticalAlignment.Center };
            if (bg != null) b.Background = bg;
            b.Click += (s, e) => { if (click != null) click(); };
            return b;
        }

        public static Button PrimaryButtonOf(string icon, string text, Action click)
        {
            StackPanel sp = new StackPanel { Orientation = Orientation.Horizontal };
            if (!string.IsNullOrEmpty(icon)) { sp.Children.Add(Icon(icon, 18, Black, 2.2)); sp.Children.Add(new Border { Width = 8 }); }
            sp.Children.Add(Label(text, 15, Black, FontWeights.SemiBold));
            Button b = MakeButton(sp, text, click, PrimaryButton);
            return b;
        }

        public static Border Pill(Border child, Brush bg, Thickness pad, double radius = 8)
        {
            return new Border { Background = bg, CornerRadius = new CornerRadius(radius), Padding = pad, Child = child };
        }

        // ---- Artwork loading with memory + disk cache ----

        static readonly HttpClient imgHttp = CreateImgHttp();
        static HttpClient CreateImgHttp()
        {
            HttpClient c = new HttpClient();
            c.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) MusicDesktop/2.0");
            c.Timeout = TimeSpan.FromSeconds(20);
            return c;
        }
        static readonly Dictionary<string, ImageSource> imageCache = new Dictionary<string, ImageSource>();
        static readonly HashSet<string> imageLoading = new HashSet<string>();

        static HttpClient ImgHttp() { return imgHttp; }

        public static ImageSource CachedImage(string url)
        {
            if (string.IsNullOrEmpty(url)) return null;
            lock (imageCache) { ImageSource s; return imageCache.TryGetValue(url, out s) ? s : null; }
        }

        public static void ClearImageCache()
        {
            lock (imageCache) imageCache.Clear();
            lock (imageLoading) imageLoading.Clear();
        }

        public static ImageSource GetImage(string url)
        {
            if (string.IsNullOrEmpty(url)) return null;
            ImageSource cached = CachedImage(url);
            if (cached != null) return cached;
            bool start = false;
            lock (imageLoading) { if (!imageLoading.Contains(url)) { imageLoading.Add(url); start = true; } }
            if (!start) return null;
            Task.Run(async () =>
            {
                try
                {
                    byte[] bytes = null;
                    string cacheFile = "";
                    try
                    {
                        Directory.CreateDirectory(MusicApp.ArtCacheDir);
                        cacheFile = System.IO.Path.Combine(MusicApp.ArtCacheDir, MusicApp.Hash(url) + ".img");
                        if (File.Exists(cacheFile)) bytes = File.ReadAllBytes(cacheFile);
                    }
                    catch { }
                    if (bytes == null)
                    {
                        try
                        {
                            bytes = await imgHttp.GetByteArrayAsync(url).ConfigureAwait(false);
                            if (bytes != null && bytes.Length > 200 && cacheFile != "") { try { File.WriteAllBytes(cacheFile, bytes); } catch { } }
                        }
                        catch { bytes = null; }
                    }
                    if (bytes != null && bytes.Length > 0)
                    {
                        using (MemoryStream ms = new MemoryStream(bytes))
                        {
                            BitmapImage bmp = new BitmapImage();
                            bmp.BeginInit();
                            bmp.CacheOption = BitmapCacheOption.OnLoad;
                            bmp.CreateOptions = BitmapCreateOptions.IgnoreColorProfile;
                            bmp.StreamSource = ms;
                            bmp.EndInit();
                            bmp.Freeze();
                            lock (imageCache)
                            {
                                if (imageCache.Count > 500) imageCache.Clear();
                                imageCache[url] = bmp;
                            }
                        }
                    }
                }
                catch { }
                finally { lock (imageLoading) { imageLoading.Remove(url); } }
            });
            return null;
        }

        // Fills a Border's Background with the artwork image once it is available (rounded corners for free).
        public static Border Art(string url, double width, double height, double radius = 8, string placeholderIcon = "music-2", double iconSize = 34, string fillColor = "")
        {
            LinearGradientBrush ph = new LinearGradientBrush(Color.FromRgb(0x33, 0x33, 0x33), Color.FromRgb(0x18, 0x18, 0x18), 45);
            if (!string.IsNullOrEmpty(fillColor))
            {
                try { Color c = (Color)ColorConverter.ConvertFromString(fillColor); ph = new LinearGradientBrush(c, Color.FromRgb(0x18, 0x18, 0x18), 45); }
                catch { }
            }
            ph.Freeze();
            Border b = new Border { Width = width, Height = height, CornerRadius = new CornerRadius(radius), Background = ph, ClipToBounds = true };
            if (!string.IsNullOrEmpty(placeholderIcon))
            {
                b.Child = new Grid { Children = { Icon(placeholderIcon, iconSize, new SolidColorBrush(Color.FromArgb(150, 255, 255, 255)), 2) } };
            }
            SetArt(b, url, placeholderIcon, iconSize);
            return b;
        }

        public static void SetArt(Border b, string url, string placeholderIcon = null, double iconSize = 34)
        {
            if (b == null || string.IsNullOrEmpty(url)) return;
            ImageSource src = GetImage(url);
            if (src != null) { ApplyArt(b, src); return; }
            b.Tag = url;
            ImageSource known = CachedImage(url);
            Task.Run(async () =>
            {
                // Poll briefly for the shared loader to finish (it is started by GetImage).
                for (int i = 0; i < 200; i++)
                {
                    ImageSource s = CachedImage(url);
                    if (s != null)
                    {
                        try
                        {
                            b.Dispatcher.BeginInvoke(new Action(() =>
                            {
                                if (b.Tag as string == url) ApplyArt(b, s);
                            }));
                        }
                        catch { }
                        return;
                    }
                    await Task.Delay(120).ConfigureAwait(false);
                }
            });
        }

        static void ApplyArt(Border b, ImageSource src)
        {
            ImageBrush brush = new ImageBrush(src) { Stretch = Stretch.UniformToFill };
            brush.Freeze();
            b.Background = brush;
            b.Child = null;
            b.Tag = null;
        }

        public static ImageBrush BrushFor(string url)
        {
            ImageSource src = GetImage(url);
            if (src == null) return null;
            ImageBrush brush = new ImageBrush(src) { Stretch = Stretch.UniformToFill };
            brush.Freeze();
            return brush;
        }

        // ---- Animations ----

        public static void FadeIn(FrameworkElement el, double offsetY = 10, int ms = 220, bool animate = true)
        {
            if (el == null) return;
            if (!animate) { el.Opacity = 1; return; }
            el.Opacity = 0;
            TranslateTransform tt = new TranslateTransform(0, offsetY);
            el.RenderTransform = tt;
            DoubleAnimation fade = new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(ms)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } };
            DoubleAnimation move = new DoubleAnimation(offsetY, 0, TimeSpan.FromMilliseconds(ms)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } };
            el.BeginAnimation(UIElement.OpacityProperty, fade);
            tt.BeginAnimation(TranslateTransform.YProperty, move);
        }

        public static void HoverGrow(FrameworkElement el, double scale = 1.04, double hoverOpacity = 1)
        {
            ScaleTransform st = new ScaleTransform(1, 1);
            el.RenderTransformOrigin = new Point(0.5, 0.5);
            el.RenderTransform = st;
            el.MouseEnter += (s, e) =>
            {
                el.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(hoverOpacity, TimeSpan.FromMilliseconds(140)));
            };
            el.MouseLeave += (s, e) =>
            {
                el.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(160)));
            };
        }

        public static void AnimateScale(UIElement el, double to, int ms = 140)
        {
            if (el == null) return;
            if (el.RenderTransform == null || el.RenderTransform == Transform.Identity) el.RenderTransformOrigin = new Point(0.5, 0.5);
            ScaleTransform st = el.RenderTransform as ScaleTransform;
            if (st == null) { st = new ScaleTransform(1, 1); el.RenderTransform = st; }
            DoubleAnimation a = new DoubleAnimation(to, TimeSpan.FromMilliseconds(ms)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } };
            st.BeginAnimation(ScaleTransform.ScaleXProperty, a);
            st.BeginAnimation(ScaleTransform.ScaleYProperty, a);
        }

        // ---- Input controls ----

        public static TextBox SearchTextBox(string placeholder, Action<string> changed = null)
        {
            TextBox tb = new TextBox { FontFamily = Font, FontSize = 15, Foreground = TextBrush, CaretBrush = Green, Background = Transparent, BorderThickness = new Thickness(0), VerticalContentAlignment = VerticalAlignment.Center, Padding = new Thickness(0, 0, 6, 0), AcceptsReturn = false };
            TextBoxHelper.SetPlaceholder(tb, placeholder);
            if (changed != null) tb.TextChanged += (s, e) => changed(tb.Text);
            return tb;
        }

        public static Slider SeekSlider(Action<double> seek, double width = 0)
        {
            Slider s = MakeSlider(0, 1000, 1);
            if (width > 0) s.Width = width;
            return s;
        }

        public static Slider MakeSlider(double min, double max, double smallChange)
        {
            Slider s = new Slider { Minimum = min, Maximum = max, SmallChange = smallChange, LargeChange = (max - min) / 10, IsMoveToPointEnabled = true, VerticalAlignment = VerticalAlignment.Center, Focusable = false };
            s.Template = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(@"
<ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Slider'>
  <Grid Background='Transparent' VerticalAlignment='Center' Height='18'>
    <Border Height='4' CornerRadius='2' Background='#4D4D4D' VerticalAlignment='Center'/>
    <Track x:Name='PART_Track'>
      <Track.DecreaseRepeatButton>
        <RepeatButton Command='{x:Static Slider.DecreaseLarge}'>
          <RepeatButton.Template><ControlTemplate TargetType='RepeatButton'><Border Background='#1ED760' Height='4' CornerRadius='2' VerticalAlignment='Center'/></ControlTemplate></RepeatButton.Template>
        </RepeatButton>
      </Track.DecreaseRepeatButton>
      <Track.IncreaseRepeatButton>
        <RepeatButton Command='{x:Static Slider.IncreaseLarge}'>
          <RepeatButton.Template><ControlTemplate TargetType='RepeatButton'><Border Background='Transparent' Height='4'/></ControlTemplate></RepeatButton.Template>
        </RepeatButton>
      </Track.IncreaseRepeatButton>
      <Track.Thumb>
        <Thumb x:Name='thumb'>
          <Thumb.Template>
            <ControlTemplate TargetType='Thumb'>
              <Ellipse x:Name='dot' Width='12' Height='12' Fill='#FFFFFF'/>
              <ControlTemplate.Triggers>
                <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='dot' Property='Fill' Value='#1ED760'/></Trigger>
                <Trigger Property='IsDragging' Value='True'><Setter TargetName='dot' Property='Fill' Value='#1ED760'/></Trigger>
              </ControlTemplate.Triggers>
            </ControlTemplate>
          </Thumb.Template>
        </Thumb>
      </Track.Thumb>
    </Track>
  </Grid>
</ControlTemplate>");
            return s;
        }

        public static Style ScrollBarStyle(bool horizontal)
        {
            string dir = horizontal ? "False" : "True";
            string cmdDec = horizontal ? "ScrollBar.PageLeftCommand" : "ScrollBar.PageUpCommand";
            string cmdInc = horizontal ? "ScrollBar.PageRightCommand" : "ScrollBar.PageDownCommand";
            string xaml = @"
<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='ScrollBar'>
  <Setter Property='Background' Value='Transparent'/>
  <Setter Property='Width' Value='" + (horizontal ? "Auto" : "10") + @"'/>
  <Setter Property='Height' Value='" + (horizontal ? "10" : "Auto") + @"'/>
  <Setter Property='Template'>
    <Setter.Value>
      <ControlTemplate TargetType='ScrollBar'>
        <Grid Background='Transparent'>
          <Track x:Name='PART_Track' IsDirectionReversed='" + dir + @"'>
            <Track.DecreaseRepeatButton>
              <RepeatButton Command='" + cmdDec + @"'><RepeatButton.Template><ControlTemplate TargetType='RepeatButton'><Border Background='Transparent'/></ControlTemplate></RepeatButton.Template></RepeatButton>
            </Track.DecreaseRepeatButton>
            <Track.Thumb>
              <Thumb>
                <Thumb.Template><ControlTemplate TargetType='Thumb'><Border x:Name='tb' Background='#4A4A4A' CornerRadius='4' Margin='2'/></ControlTemplate></Thumb.Template>
              </Thumb>
            </Track.Thumb>
            <Track.IncreaseRepeatButton>
              <RepeatButton Command='" + cmdInc + @"'><RepeatButton.Template><ControlTemplate TargetType='RepeatButton'><Border Background='Transparent'/></ControlTemplate></RepeatButton.Template></RepeatButton>
            </Track.IncreaseRepeatButton>
          </Track>
        </Grid>
      </ControlTemplate>
    </Setter.Value>
  </Setter>
</Style>";
            Style st = (Style)System.Windows.Markup.XamlReader.Parse(xaml);
            return st;
        }

        public static ScrollViewer Scroll(FrameworkElement content, bool vertical = true, bool horizontal = false)
        {
            ScrollViewer sv = new ScrollViewer { Content = content, VerticalScrollBarVisibility = vertical ? ScrollBarVisibility.Auto : ScrollBarVisibility.Disabled, HorizontalScrollBarVisibility = horizontal ? ScrollBarVisibility.Auto : ScrollBarVisibility.Disabled, PanningMode = PanningMode.None, Focusable = false };
            if (horizontal) sv.Resources.Add(typeof(ScrollBar), ScrollBarStyle(true));
            else if (vertical) sv.Resources.Add(typeof(ScrollBar), ScrollBarStyle(false));
            return sv;
        }
    }

    // Attached placeholder text for TextBox (WPF has no built-in placeholder).
    public static class TextBoxHelper
    {
        public static readonly DependencyProperty PlaceholderProperty = DependencyProperty.RegisterAttached("Placeholder", typeof(string), typeof(TextBoxHelper), new PropertyMetadata("", OnPlaceholderChanged));
        public static string GetPlaceholder(DependencyObject d) { return (string)d.GetValue(PlaceholderProperty); }
        public static void SetPlaceholder(DependencyObject d, string value) { d.SetValue(PlaceholderProperty, value); }

        static readonly Dictionary<TextBox, TextBlock> overlays = new Dictionary<TextBox, TextBlock>();

        static void OnPlaceholderChanged(DependencyObject d, DependencyPropertyChangedEventArgs e)
        {
            TextBox tb = d as TextBox;
            if (tb == null) return;
            tb.Loaded += (s, ev) => Attach(tb);
            tb.Unloaded += (s, ev) => { };
            if (tb.IsLoaded) Attach(tb);
        }

        static void Attach(TextBox tb)
        {
            if (overlays.ContainsKey(tb)) { overlays[tb].Text = GetPlaceholder(tb); return; }
            // The placeholder is shown by a Border overlay placed by the owner with Tag "placeholder-<text>".
            object host = tb.Tag;
            TextBlock block = host as TextBlock;
            if (block == null) return;
            overlays[tb] = block;
            block.Text = GetPlaceholder(tb);
            block.Visibility = string.IsNullOrEmpty(tb.Text) ? Visibility.Visible : Visibility.Collapsed;
            block.IsHitTestVisible = false;
            tb.TextChanged += (s, e) => { block.Visibility = string.IsNullOrEmpty(tb.Text) ? Visibility.Visible : Visibility.Collapsed; };
        }
    }

    // Minimal observable collection not needed: simple helpers for WPF layout.
    public static class Ui
    {
        public static Border Card(UIElement child, Brush bg, Thickness pad, double radius = 10, Brush border = null)
        {
            return new Border { Background = bg, Padding = pad, CornerRadius = new CornerRadius(radius), Child = child, BorderBrush = border, BorderThickness = border != null ? new Thickness(1) : new Thickness(0) };
        }

        public static StackPanel Stack(Orientation o, params UIElement[] children)
        {
            StackPanel sp = new StackPanel { Orientation = o };
            foreach (UIElement c in children) if (c != null) sp.Children.Add(c);
            return sp;
        }

        public static Grid Row(params UIElement[] children)
        {
            Grid g = new Grid();
            foreach (UIElement c in children)
            {
                if (c == null) continue;
                if (c is FrameworkElement) ((FrameworkElement)c).HorizontalAlignment = HorizontalAlignment.Left;
                g.Children.Add(c);
            }
            return g;
        }

        public static void SetColumns(Grid g, params GridLength[] widths)
        {
            for (int i = 0; i < widths.Length; i++) g.ColumnDefinitions.Add(new ColumnDefinition { Width = widths[i] });
        }

        public static void SetRows(Grid g, params GridLength[] heights)
        {
            for (int i = 0; i < heights.Length; i++) g.RowDefinitions.Add(new RowDefinition { Height = heights[i] });
        }

        public static void Place(UIElement el, int col, int row, int colSpan = 1)
        {
            Grid.SetColumn(el, col); Grid.SetRow(el, row); if (colSpan > 1) Grid.SetColumnSpan(el, colSpan);
        }
    }
}
