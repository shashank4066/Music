using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class MusicWindow : Form {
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
    async void OnReady(object sender, EventArgs e) {
        try {
            string userData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Music", "Player");
            var env = await CoreWebView2Environment.CreateAsync(null, userData);
            await web.EnsureCoreWebView2Async(env);
            var core = web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("music.invalid", Path.Combine(Application.StartupPath, "docs"), CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting += (s, a) => { if (!a.Uri.StartsWith("https://music.invalid/", StringComparison.OrdinalIgnoreCase)) a.Cancel = true; };
            core.NewWindowRequested += (s, a) => { a.Handled = true; };
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = true;
            core.Navigate("https://music.invalid/index.html");
        } catch (Exception err) {
            MessageBox.Show("Music needs Microsoft Edge WebView2 Runtime and the complete extracted app folder.\n\n" + err.Message, "Music");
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
