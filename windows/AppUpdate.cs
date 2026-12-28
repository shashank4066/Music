using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows;

namespace MusicDesktop
{
    public class AppUpdate
    {
        public int build { get; set; }
        public Dictionary<string,string> hashes { get; set; }
        public const string Base = "https://raw.githubusercontent.com/shashank4066/Music/main/downloads/";
        public const string Asset = "Music-Windows-x64.zip";
        public static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
        static readonly string[] Files = { "Music.exe", "build.txt", "player.html", "music.ico",
            "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.Wpf.dll", "WebView2Loader.dll", "LICENSE.txt", "NOTICE.txt" };

        public void Stage(byte[] bytes)
        {
            using (var sha=SHA256.Create()) {
                string digest=BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
                if (digest!=hashes[Asset]) throw new InvalidDataException("Download verification failed.");
            }
            var dir=Directory.CreateDirectory(Path.Combine(Root,".music-update-"+Guid.NewGuid().ToString("N")));
            using (var zip=new ZipArchive(new MemoryStream(bytes),ZipArchiveMode.Read)) {
                foreach (string file in Files) {
                    var entry=zip.GetEntry(file);
                    if (entry==null && file.EndsWith(".txt") && file!="build.txt") continue;
                    if (entry==null || entry.Length>32000000) throw new InvalidDataException();
                    entry.ExtractToFile(Path.Combine(dir.FullName,file));
                }
            }
            if (int.Parse(File.ReadAllText(Path.Combine(dir.FullName,"build.txt")))!=build) throw new InvalidDataException();
            Process.Start(new ProcessStartInfo(Path.Combine(dir.FullName,"Music.exe"),
                "--apply-update "+Process.GetCurrentProcess().Id) { WorkingDirectory=dir.FullName, UseShellExecute=false });
        }

        public static void Apply(string pid)
        {
            var stage=new DirectoryInfo(Root);
            if (!stage.Name.StartsWith(".music-update-") || stage.Parent==null) return;
            string dest=stage.Parent.FullName;
            var changed=new List<string>();
            string backup=Path.Combine(Root,"backup");
            try {
                try { using(var old=Process.GetProcessById(int.Parse(pid))) if (!old.WaitForExit(30000)) throw new TimeoutException(); }
                catch (ArgumentException) { }
                Directory.CreateDirectory(backup);
                foreach (string file in Files) {
                    string src=Path.Combine(Root,file), target=Path.Combine(dest,file);
                    if (!File.Exists(src)) continue;
                    string tmp=Path.Combine(Root,"new-"+file);
                    File.Copy(src,tmp);
                    if (File.Exists(target)) File.Replace(tmp,target,Path.Combine(backup,file));
                    else File.Move(tmp,target);
                    changed.Add(file);
                }
                Process.Start(new ProcessStartInfo(Path.Combine(dest,"Music.exe")) { WorkingDirectory=dest });
            } catch (Exception ex) {
                foreach (string file in changed) {
                    string saved=Path.Combine(backup,file);
                    try {
                        if (File.Exists(saved)) File.Copy(saved,Path.Combine(dest,file),true);
                        else File.Delete(Path.Combine(dest,file));
                    } catch { }
                }
                MessageBox.Show("Could not finish the update. Close Lofi Music and try again.\n"+ex.Message,"Lofi Music");
            }
        }
    }
    public partial class MainWindow
    {
        bool updating;
        async void CheckForUpdates(bool manual)
        {
            if (updating) { if (manual) Toast("Checking for updates…"); return; }
            updating=true;
            try {
                int current=int.Parse(File.ReadAllText(System.IO.Path.Combine(AppUpdate.Root,"build.txt")));
                using (var client=new HttpClient {Timeout=TimeSpan.FromSeconds(35),MaxResponseContentBufferSize=32000000}) {
                    string data=await client.GetStringAsync(AppUpdate.Base+"update.json");
                    var update=new JavaScriptSerializer().Deserialize<AppUpdate>(data);
                    if (update.build<=current) { if (manual) Toast("Lofi Music is up to date"); return; }
                    if (!IsLoaded || MessageBox.Show(this,"Lofi Music build "+update.build+" is available. Update and restart now?","Lofi Music update",
                        MessageBoxButton.YesNo,MessageBoxImage.Information,MessageBoxResult.No)!=MessageBoxResult.Yes) return;
                    manual=true;
                    Toast("Downloading update…");
                    var bytes=await client.GetByteArrayAsync(AppUpdate.Base+AppUpdate.Asset);
                    if (!IsLoaded) return;
                    update.Stage(bytes);
                    ExitApp();
                }
            } catch (Exception ex) {
                MusicApp.Log("Update: "+ex.Message);
                if (manual) Toast("Update unavailable. Check your connection and folder permissions.");
            } finally { updating=false; }
        }
    }
}
