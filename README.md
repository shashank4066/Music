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

## Background play on the web

Open **Settings → Background play** or tap the headphones under **Now Playing**. Start playback before switching apps or locking the phone. Leave the tab open.

- **Window Seat** is a 96-second original instrumental generated for this player. Tap **Play Window Seat on repeat** to listen without an account or imported files. It loads on demand, needs an initial connection and loops until paused or repeat is turned off.
- **Local Files** lets you listen to audio you import on this device. Use filenames like `Artist - Title.mp3`. If an online song has one exact artist and title match, **Play my copy here** stops the embed and starts your file near the same timestamp. Different edits can have different timing. Matching entries in the current queue also use your files. Saved playlists stay unchanged.
- **Open in YouTube** pauses this tab and passes the current video and timestamp to YouTube. [YouTube's embed rules](https://developers.google.com/youtube/terms/developer-policies) exclude background playback. Screen-off listening in the YouTube mobile app requires [Premium and Background Play](https://support.google.com/youtube/answer/6308116). This opens one song and leaves your queue here.

Lock-screen controls depend on the browser and OS. File playback waits when the next item needs the embedded player. Return to the tab and press **Next** to continue. Closing the tab, a system interruption or a suspended browser can stop playback.

### Testing a branch

Run `node --test tests/*.test.cjs` for the automated checks, then `node server.cjs` and open [the local player](http://127.0.0.1:4173/). The event tests simulate visibility changes and media controls. For device testing, use an HTTPS build in Safari on iPhone and Chrome on Android.

1. Start **Window Seat**, switch apps and lock the phone for two minutes. Check that it loops and that pause and resume work from the lock screen.
2. Play two imported files. Lock the phone near the end of the first file. Check the next title and use the available seek and skip controls. Pause before unlocking and verify the player stays paused.
3. Try a queue with a matching file followed by a YouTube-only entry. Verify the file continues from the selected spot, the online entry waits, and the saved playlist stays unchanged. Check that **Open in YouTube** pauses this player and opens the correct video.

## Desktop playback

Start a song and click its cover in the player bar to open **Now Playing**. The expanded view keeps the cover and upcoming songs side by side on wide screens. Press **Esc** to return to browsing. In the Linux local player, drag the divider to resize the cover and queue.

## Updating Music

Install a build with the updater once. After that, choose **Update and restart** when Music finds a newer build, or check manually.

- **Windows** — Settings → About → Check for updates. Keep the extracted folder writable.
- **Linux** — Check for updates in the title bar. Portable updates require Python 3 and a writable app folder. The Debian installer asks for system authorization.
- **Android** — Settings → Check for updates refreshes the bundled player from the verified APK. This updates the player interface and playback logic, leaving the installed Android code and permissions unchanged. Test builds use different signing keys. Replacing an old APK may require uninstalling it, which removes local app data.
- **Web and installed web apps** — Settings → Check for updates. Choose Later to finish listening first.

Native apps check the build number and SHA-256 hashes in [the update manifest](downloads/update.json) against the packages in this repository. They never download music as part of an update.
