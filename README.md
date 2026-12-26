# Lofi Music

[Open the web player](https://lofimusic.in/) · [View the latest release](https://github.com/shashank4066/Music/releases/tag/apps-latest)

## Downloads

| Platform | Download | Getting started |
| --- | --- | --- |
| Windows x64 | [Windows ZIP](https://github.com/shashank4066/Music/releases/download/apps-latest/Music-Windows-x64.zip) | Extract the entire archive and open `Music.exe`. Online playback uses Microsoft Edge WebView2. |
| Debian / Ubuntu x64 | [Linux DEB](https://github.com/shashank4066/Music/releases/download/apps-latest/Music-Linux-amd64.deb) | Open the package with your software installer. Built on Ubuntu 24.04. |
| Other compatible Linux x64 systems | [Linux tar.gz](https://github.com/shashank4066/Music/releases/download/apps-latest/Music-Linux-x64.tar.gz) | Extract the archive, open the extracted folder and run `./Music`. Requires GTK 3, WebKitGTK and GStreamer. |
| Android 8.0+ | [Android APK](https://github.com/shashank4066/Music/releases/download/apps-latest/Music-Android.apk) | This is a debug build. A different signing key may prevent an in-place update. |
| iPhone / iPad | [Web player](https://lofimusic.in/) | Open in Safari and select **Share → Add to Home Screen**. The native iOS build is for the simulator only. |

## Desktop playback

Start a song and click its cover in the player bar to open **Now Playing**. The expanded view keeps the cover and upcoming songs side by side on wide screens. Press **Esc** to return to browsing. In the Linux local player, drag the divider to resize the cover and queue.

## Updating Music

Install a build with the updater once. After that, choose **Update and restart** when Music finds a newer build, or check manually.

- **Windows** — Settings → About → Check for updates. Keep the extracted folder writable.
- **Linux** — Check for updates in the title bar. Portable updates require Python 3 and a writable app folder. The Debian installer asks for system authorization.
- **Android** — Settings → Check for updates refreshes the bundled player from the verified APK. This updates the player interface and playback logic, leaving the installed Android code and permissions unchanged. Test builds use different signing keys. Replacing an old APK may require uninstalling it, which removes local app data.
- **Web and installed web apps** — Settings → Check for updates. Choose Later to finish listening first.

Native apps check the build number and SHA-256 hashes in [the update manifest](downloads/update.json) against the packages in this repository. They never download music as part of an update.
