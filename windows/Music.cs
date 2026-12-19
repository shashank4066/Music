using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class MusicWindow : Form {
    const string Home = "https://music.invalid/";
    readonly WebView2 web = new WebView2();

    MusicWindow() {
        Text = "Music";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Width = 1320;
        Height = 840;
        MinimumSize = new Size(390, 550);
        BackColor = Color.Black;
        StartPosition = FormStartPosition.CenterScreen;
        web.DefaultBackgroundColor = Color.Black;
        web.Dock = DockStyle.Fill;
        Controls.Add(web);
        Shown += OnReady;
    }

    static void OpenExternal(string uri) {
        try {
            if (uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
        } catch { }
    }

    async void OnReady(object sender, EventArgs e) {
        try {
            string userData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Music", "Player");
            // Let queued songs, radio and autoplay continue without a fresh click, like the web app.
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var env = await CoreWebView2Environment.CreateAsync(null, userData, options);
            await web.EnsureCoreWebView2Async(env);
            var core = web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("music.invalid", Path.Combine(Application.StartupPath, "docs"), CoreWebView2HostResourceAccessKind.Deny);
            // The app itself stays on music.invalid. Links that leave the app open in the default
            // browser; YouTube's official embedded player and the search mirrors load normally.
            core.NavigationStarting += (s, a) => {
                if (a.Uri.StartsWith(Home, StringComparison.OrdinalIgnoreCase)) return;
                a.Cancel = true;
                OpenExternal(a.Uri);
            };
            core.NewWindowRequested += (s, a) => {
                a.Handled = true;
                OpenExternal(a.Uri);
            };
            core.PermissionRequested += (s, a) => {
                if (a.Uri != null && a.Uri.StartsWith(Home, StringComparison.OrdinalIgnoreCase))
                    a.State = CoreWebView2PermissionState.Allow;
            };
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = true;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Navigate(Home + "index.html");
        } catch (Exception err) {
            MessageBox.Show("Music needs Microsoft Edge WebView2 Runtime (included with Windows 10/11) and the complete extracted app folder.\n\n" + err.Message, "Music");
            Close();
        }
    }

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new MusicWindow());
    }
}
