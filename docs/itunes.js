// Helpers for the official iTunes Search API: metadata, cover art and the free 30-second
// preview clips Apple publishes for songs. No full tracks are downloaded or unlocked.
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
if(typeof module!=='undefined'&&module.exports)module.exports={itunesArtwork,normalizeITunesTrack,normalizeITunesSearch,itunesSearchUrl};
