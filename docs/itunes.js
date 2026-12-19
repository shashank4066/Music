// Helpers for the official iTunes Search API. Music only uses it to fill in metadata and cover
// art for imported local files; 30-second preview clips are not shown or played. No full tracks
// are downloaded or unlocked.
function itunesArtwork(url,size=300){
  return String(url||'').replace(/\/\d+x\d+(?:bb|sr)?\.(jpg|png)$/i,'/'+size+'x'+size+'bb.$1');
}
function normalizeITunesTrack(item){
  if(!item||typeof item!=='object'||!item.previewUrl||!item.trackId)return null;
  const preview=String(item.previewUrl);
  if(!/^https:\/\//i.test(preview))return null;
  return {
    trackId:String(item.trackId),
    title:String(item.trackName||'iTunes track'),
    artist:String(item.artistName||'Unknown artist'),
    album:String(item.collectionName||'iTunes'),
    image:itunesArtwork(item.artworkUrl100,300)||itunesArtwork(item.artworkUrl60,300),
    preview,
    duration:30,
    genre:String(item.primaryGenreName||'Preview')
  };
}
function normalizeITunesSearch(json){
  const list=(json&&Array.isArray(json.results)&&json.results)||[];
  return list.map(normalizeITunesTrack).filter(Boolean);
}
function itunesSearchUrl(term,limit=15){
  return 'https://itunes.apple.com/search?'+new URLSearchParams({term,media:'music',entity:'song',limit:String(limit)});
}
// Used to enrich imported local files with official metadata and cover art (never audio).
function itunesKey(s){
  return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
}
function matchITunesMetadata(json,{title,artist}={}){
  const tKey=itunesKey(title);
  if(!tKey)return null;
  const list=normalizeITunesSearch(json);
  const candidates=list.filter(x=>{
    const k=itunesKey(x.title);
    return k===tKey||k.startsWith(tKey+' ')||k.endsWith(' '+tKey);
  });
  if(!candidates.length)return null;
  const aKey=itunesKey(artist),artistKnown=!!aKey&&!['local artist','unknown artist'].includes(aKey);
  let pick;
  if(artistKnown){
    pick=candidates.find(x=>{const k=itunesKey(x.artist);return k.includes(aKey)||aKey.includes(k)});
    if(!pick)return null;
  }else pick=candidates[0];
  return {title:pick.title,artist:pick.artist,album:pick.album,image:pick.image,genre:pick.genre};
}
if(typeof module!=='undefined'&&module.exports)module.exports={itunesArtwork,normalizeITunesTrack,normalizeITunesSearch,itunesSearchUrl,itunesKey,matchITunesMetadata};
