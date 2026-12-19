// Only Music's packaged assets can be requested from this app's own origin. The only remote
// origins the app may contact are Spotify's official Web API, accounts, image and Web Playback
// SDK hosts, Apple's iTunes Search API hosts for local-file metadata and cover art (30-second
// previews are not used), YouTube's official Data API, image and IFrame Player hosts for free
// full-song playback, and the public
// Piped/Invidious front-end APIs used only if the user has no YouTube API key, for keyless
// search results (never for streams: playback always uses YouTube's official embedded player).
// No ad, analytics, tracker or stream-ripping origins are allowed.
const files=['index.html','style.css','app.js','catalog.js','icons.js','synth.js','spotify.js','itunes.js','youtube.js','art.webp','sans.woff2','manifest.webmanifest','icon192.png','icon180.png','icon512.png','story0.mp3','story1.mp3','story2.mp3','story3.mp3','NOTICE.txt','policy.js','sw.js'];
const externalHosts=['scdn.co','spotify.com','spotifycdn.com','itunes.apple.com','mzstatic.com','youtube.com','youtube-nocookie.com','ytimg.com','googleapis.com','api.piped.private.coffee','pipedapi.ducks.party','invidious.f5.si','yt.chocolatemoo53.com','pipedapi.kavin.rocks','pipedapi.leptons.xyz','pipedapi.reallyaweso.me','api.piped.yt'];
function externalAsset(url){
  if(!url||url.protocol!=='https:')return false;
  const host=String(url.hostname||'').toLowerCase();
  return externalHosts.some(suffix=>host===suffix||host.endsWith('.'+suffix));
}
function permitted(url,scope){
  if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return false;
  const asset=url.pathname.slice(scope.pathname.length);
  if(!files.includes(asset||'index.html'))return false;
  return !Array.from(url.searchParams.keys()).some(k=>/^(ad|ads|adtag|adsystem|tracker|tracking|gclid|fbclid|utm_.*)$/i.test(k));
}
if(typeof module!=='undefined')module.exports={files,permitted,externalAsset,externalHosts};
