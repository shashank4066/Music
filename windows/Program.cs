using System;
using System.Threading;
using System.Windows;
using System.Windows.Threading;

namespace MusicDesktop
{
    public static class Program
    {
        [STAThread]
        public static void Main(string[] args)
        {
            if (args.Length==2 && args[0]=="--apply-update") { AppUpdate.Apply(args[1]); return; }
            bool created = false;
            Mutex mutex = new Mutex(true, "Local\\MusicDesktop.SingleInstance", out created);
            EventWaitHandle activate = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\MusicDesktop.Activate");
            if (!created)
            {
                // Another instance is already running: ask it to show its window and exit.
                try { activate.Set(); } catch { }
                return;
            }

            try
            {
                MusicApp.Load();
            }
            catch (Exception ex)
            {
                MessageBox.Show("Lofi Music could not start: " + ex.Message, "Lofi Music", MessageBoxButton.OK, MessageBoxImage.Error);
                return;
            }

            Application app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            app.DispatcherUnhandledException += (s, e) =>
            {
                MusicApp.Log("unhandled: " + e.Exception);
                e.Handled = true;
                try { MessageBox.Show("Something went wrong: " + e.Exception.Message, "Lofi Music"); } catch { }
            };

            MainWindow window = null;
            try
            {
                window = new MainWindow();
                app.MainWindow = window;
                window.Show();
            }
            catch (Exception ex)
            {
                MusicApp.Log("window: " + ex);
                MessageBox.Show("Lofi Music could not open its window: " + ex.Message, "Lofi Music", MessageBoxButton.OK, MessageBoxImage.Error);
                app.Shutdown();
                return;
            }

            // A second launch signals this event; bring the existing window back.
            Thread watcher = new Thread(() =>
            {
                while (true)
                {
                    try
                    {
                        if (!activate.WaitOne()) continue;
                    }
                    catch { break; }
                    try
                    {
                        app.Dispatcher.BeginInvoke(new Action(() =>
                        {
                            if (window == null) return;
                            window.RestoreFromExternalLaunch();
                        }));
                    }
                    catch { break; }
                }
            });
            watcher.IsBackground = true;
            watcher.Start();

            app.Run();

            try { activate.Dispose(); } catch { }
            try { mutex.ReleaseMutex(); } catch { }
            mutex.Dispose();
        }
    }
}
