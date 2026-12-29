'use strict';

// Source-level checks for the native Windows desktop app in windows/.
// (Runtime behaviour is exercised against the built Music.exe; these tests
// guard the pieces that are easy to regress while editing sources.)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const win = path.join(root, 'windows');
const read = (file) => fs.readFileSync(path.join(win, file), 'utf8');

test('Windows app is a native WPF project built from C# sources, not the old WebView2 page wrapper', () => {
  assert.equal(fs.existsSync(path.join(win, 'Music.cs')), false, 'old page wrapper must stay removed');
  for (const file of [
    'Program.cs', 'MainWindow.cs', 'MainWindow.Views.cs', 'MainWindow.Dialogs.cs',
    'PlaybackEngine.cs', 'MusicApp.cs', 'CatalogService.cs', 'YouTubeService.cs',
    'Theme.cs', 'Models.cs', 'player.html', 'build.ps1'
  ]) {
    assert.ok(fs.existsSync(path.join(win, file)), file + ' missing');
  }
  assert.match(read('Program.cs'), /\[STAThread\]/);
  assert.match(read('MainWindow.cs'), /class MainWindow\s*:\s*Window/);
  // Code-only WPF: no XAML pages or project files needed by the Roslyn build.
  const projectFiles = fs.readdirSync(win).filter((f) => /\.(xaml|csproj|sln)$/i.test(f));
  assert.deepEqual(projectFiles, []);
  const build = read('build.ps1');
  assert.match(build, /Get-ChildItem \(Join-Path \$root 'windows'\) -Filter \*\.cs/);
  assert.match(build, /\/resource:\$root\\windows\\catalog\.json,Music\.catalog\.json/);
  assert.match(build, /\/resource:\$root\\windows\\icons\.json,Music\.icons\.json/);
  assert.match(build, /\/resource:\$root\\windows\\player\.html,Music\.player\.html/);
  assert.match(build, /Compress-Archive -Path "\$Output\\\*" -DestinationPath "\$Output\.zip"/);
});

test('Embedded catalog and icon set were exported from the web app data', () => {
  const catalog = JSON.parse(read('catalog.json'));
  for (const key of ['catalog', 'artists', 'albums', 'mixes', 'daily', 'genres']) {
    assert.ok(Array.isArray(catalog[key]), key + ' should be an array');
  }
  assert.equal(catalog.catalog.length, 166);
  assert.equal(catalog.artists.length, 122);
  assert.equal(catalog.albums.length, 152);
  assert.equal(catalog.mixes.length, 18);
  assert.equal(catalog.daily.length, 8);
  for (const track of catalog.catalog) {
    assert.ok(track.id && track.name && track.artist, 'catalog track needs id, name and artist');
    assert.ok(/^[\w-]{11}$/.test(track.yt), 'catalog track needs a YouTube video id: ' + track.id);
    assert.equal(typeof track.duration, 'number');
  }
  const icons = JSON.parse(read('icons.json'));
  assert.ok(Object.keys(icons).length >= 90);
  for (const [name, data] of Object.entries(icons)) {
    assert.ok(typeof data === 'string' && data.length > 0, 'icon path missing for ' + name);
  }
});

test('Online songs play only through the official YouTube IFrame Player; local files stream privately', () => {
  const html = read('player.html');
  const engine = read('PlaybackEngine.cs');
  const service = read('YouTubeService.cs');

  // Official embedded player only - no stream extraction, proxying or third-party music service.
  assert.match(html, /youtube\.com\/iframe_api/);
  assert.match(html, /new YT\.Player\(/);
  const forbidden = [/yt-dlp/i, /youtubei\//i, /googlevideo/i, /videoplayback/i, /spotify/i];
  for (const pattern of forbidden) {
    assert.doesNotMatch(html, pattern);
    assert.doesNotMatch(engine, pattern);
    assert.doesNotMatch(service, pattern);
  }

  // Local files stream from a separate, non-mapped host name: WebView2 does not raise
  // WebResourceRequested for virtual-host-mapped host names (music.local serves player.html only).
  assert.match(html, /music-stream\.local\/local\//);
  assert.match(engine, /SetVirtualHostNameToFolderMapping\("music\.local"/);
  assert.match(engine, /AddWebResourceRequestedFilter\("https:\/\/music-stream\.local\/local\/\*"/);
  assert.match(engine, /Range/);
  assert.match(engine, /206/, 'local streaming must answer with 206 Partial Content');
});

test('Player protocol handles natural end of local files separately from a user pause', () => {
  const html = read('player.html');
  // Chromium fires "pause" right before "ended"; that pause must not be reported as a user pause.
  assert.match(html, /addEventListener\('pause', function \(\) \{ if \(audio\.ended\) return; localEvent\('pause'\); \}\);/);
  assert.match(html, /addEventListener\('ended', function \(\) \{ localEvent\('ended'\); \}\);/);
  const engine = read('PlaybackEngine.cs');
  assert.match(engine, /state == "ended"/);
  assert.match(engine, /Raise\(EndReached\)/);
});

test('Windows Party metadata stays aligned with the shared player and supports offline playback', () => {
  const web = fs.readFileSync(path.join(root,'docs','catalog.js'),'utf8');
  const expected = require('node:vm').runInNewContext(web + '\nJSON.stringify(partyTracks)');
  const data = JSON.parse(read('catalog.json'));
  assert.deepEqual(data.partyTracks.map(t=>[t.id,t.lang,t.level,t.styles]), JSON.parse(expected));
  assert.equal(read('MainWindow.Views.cs').match(/void PartyBuilder\(/g).length,1);
  assert.match(read('CatalogService.cs'), /S.source == "files"/);
  assert.match(read('MainWindow.cs'), /https:\/\/windows\.music\.invalid/);
});
