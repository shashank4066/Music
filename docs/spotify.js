// Helpers for the official Spotify Web API, shared by the browser app and the optional Node server.
// Search and metadata come from the Web API; playback uses Spotify's official Web Playback SDK
// in the browser (Premium account required). No audio is extracted or redirected from other services.
function normalizeSpotifyTrack(item){
  if(!item||typeof item!=='object'||!item.id)return null;
  const artists=Array.isArray(item.artists)?item.artists:[];
  const artist=artists.map(a=>a&&a.name).filter(Boolean).join(', ')||'Spotify';
  const images=(item.album&&Array.isArray(item.album.images)&&item.album.images)||[];
  const image=(images.find(i=>i&&i.width>=300&&i.width<=500)||images[1]||images[0]||{}).url||'';
  return {
    spotifyId:String(item.id),
    title:String(item.name||'Spotify track'),
    artist,
    album:String((item.album&&item.album.name)||'Spotify'),
    image:String(image),
    duration:item.duration_ms?Math.round(Number(item.duration_ms)/100)/10:0,
    uri:String(item.uri||('spotify:track:'+item.id))
  };
}
function normalizeSpotifySearch(json){
  const items=(json&&json.tracks&&Array.isArray(json.tracks.items)&&json.tracks.items)||[];
  return items.map(normalizeSpotifyTrack).filter(Boolean);
}
function spotifyTrackFromLink(text){
  const value=String(text||'').trim();
  if(!value)return null;
  const uri=/^spotify:track:([A-Za-z0-9]{22})$/.exec(value);
  if(uri)return uri[1];
  let url;
  try{url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value)}catch{return null}
  if(!/(^|\.)spotify\.com$/i.test(url.hostname))return null;
  if(/^\/(?:intl-[a-z-]+\/)?embed\/track\//i.test(url.pathname))return null;
  const m=/^\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})\/?$/i.exec(url.pathname);
  return m?m[1]:null;
}
if(typeof module!=='undefined'&&module.exports)module.exports={normalizeSpotifyTrack,normalizeSpotifySearch,spotifyTrackFromLink};
