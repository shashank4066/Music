#!/usr/bin/env bash
# Builds the Linux desktop app and packages it as a portable tar.gz and a Debian/Ubuntu .deb.
# Needs gcc, pkg-config, libgtk-3-dev, libwebkit2gtk-4.1-dev (or 4.0) and dpkg-dev.
# Usage: bash linux/build.sh [output-dir]   (default: build/linux)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/build/linux}"
version="2.0.0"

if pkg-config --exists webkit2gtk-4.1; then
  webkit="webkit2gtk-4.1"; deb_dep="libwebkit2gtk-4.1-0"
elif pkg-config --exists webkit2gtk-4.0; then
  webkit="webkit2gtk-4.0"; deb_dep="libwebkit2gtk-4.0-37"
else
  echo "WebKitGTK development files not found (install libwebkit2gtk-4.1-dev or libwebkit2gtk-4.0-dev)" >&2
  exit 1
fi

rm -rf "$out"
mkdir -p "$out"
# shellcheck disable=SC2046
gcc -O2 -Wall -Wextra -o "$out/Music" "$root/linux/music.c" \
  $(pkg-config --cflags gtk+-3.0 "$webkit") \
  $(pkg-config --libs gtk+-3.0 "$webkit") -pthread

# Portable folder: run ./Music from inside it.
portable="$out/portable/Music-Linux-x64"
mkdir -p "$portable/docs"
install -m 755 "$out/Music" "$portable/Music"
cp -r "$root/docs/." "$portable/docs/"
cat > "$portable/README.txt" <<'EOF'
Music for Linux (x64)
=====================
Full songs play free through YouTube's official embedded player (no API key needed for search);
imported local audio files and personal mixes are also supported.

Run:
  ./Music

Requirements:
  GTK 3 and WebKitGTK 2.40+ (webkit2gtk-4.1 / webkit2gtk4.1).
  Debian/Ubuntu 24.04+:  sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0
  Fedora 39+:            sudo dnf install gtk3 webkit2gtk4.1
  Arch Linux:            sudo pacman -S gtk3 webkit2gtk-4.1

The app folder must stay next to the Music executable (it serves the bundled docs folder
through a private 127.0.0.1-only address).
EOF
tar -C "$out/portable" -czf "$out/Music-Linux-x64.tar.gz" Music-Linux-x64

# Debian package (installs to /usr/bin/music with docs in /usr/share/music/docs).
deb="$out/deb"
mkdir -p "$deb/DEBIAN" "$deb/usr/bin" "$deb/usr/share/music/docs" \
  "$deb/usr/share/applications" "$deb/usr/share/icons/hicolor/512x512/apps" \
  "$deb/usr/share/icons/hicolor/192x192/apps"
install -m 755 "$out/Music" "$deb/usr/bin/music"
cp -r "$root/docs/." "$deb/usr/share/music/docs/"
install -m 644 "$root/docs/icon512.png" "$deb/usr/share/icons/hicolor/512x512/apps/music.png"
install -m 644 "$root/docs/icon192.png" "$deb/usr/share/icons/hicolor/192x192/apps/music.png"
cat > "$deb/usr/share/applications/music.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Music
Comment=Play full songs free through YouTube's official player and your own files
Exec=/usr/bin/music
Icon=music
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupWMClass=Music
EOF
installed="$(du -sk "$deb/usr" | cut -f1)"
cat > "$deb/DEBIAN/control" <<EOF
Package: music-player
Version: $version
Section: sound
Priority: optional
Architecture: amd64
Installed-Size: $installed
Depends: libgtk-3-0, $deb_dep
Maintainer: shashank4066 <https://github.com/shashank4066>
Homepage: https://github.com/shashank4066/Music
Description: Music - full songs via YouTube's official player, local files and mixes
 A desktop music player using the same web app as the hosted version: free full-length
 songs through YouTube's official embedded player with keyless search, plus local audio
 imports, personal mixes and optional Spotify.
EOF
dpkg-deb --build --root-owner-group "$deb" "$out/Music-Linux-amd64.deb"
echo "Built $out/Music-Linux-x64.tar.gz and $out/Music-Linux-amd64.deb"
