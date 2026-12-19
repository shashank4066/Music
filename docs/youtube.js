// Helpers for the official YouTube Data API v3 (search) and YouTube IFrame Player API
// (playback). Songs play in full through YouTube's own embedded player, which is free and
// ad-supported. No streams are extracted, redirected or cached.
const YT_ID=/^[A-Za-z0-9_-]{11}$/;
function parseYouTubeDuration(iso){
  const m=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(iso||''));
  if(!m)return 0;
  return Math.round((+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0));
}
// "Artist - Title (Official Video)" -> {artist,title}; otherwise the channel is the artist.
function youTubeTitleParts(snippet){
  const raw=String((snippet&&snippet.title)||'').replace(/\s+/g,' ').trim();
  let artist=String((snippet&&(snippet.videoOwnerChannelTitle||snippet.channelTitle))||'YouTube').replace(/\s+-\s+Topic$/i,'').trim()||'YouTube';
  let title=raw;
  const dash=raw.match(/^(.{1,60}?)\s+[-–—]\s+(.+)$/);
  if(dash){artist=dash[1].trim();title=dash[2].trim()}
  title=title
    .replace(/\s*[([][^)\]]*(?:official|lyrics?|audio|video|visuali[sz]er|m\/v|hd|4k|remaster(?:ed)?|explicit|clean|full song|color coded|performance)[^)\]]*[)\]]/gi,' ')
    .replace(/\s+/g,' ').trim();
  return {artist:artist||'YouTube',title:title||raw||'YouTube track'};
}
function youTubeThumb(item){
  const sn=(item&&item.snippet)||{},th=sn.thumbnails||{};
  const url=String((th.medium||th.high||th.default||{}).url||'');
  const vid=String(item&&item.id&&typeof item.id==='object'?(item.id.videoId||''):(item.id||''));
  if(/^https:\/\/[^/]*ytimg\.com\//i.test(url))return url;
  return YT_ID.test(vid)?'https://i.ytimg.com/vi/'+vid+'/mqdefault.jpg':'';
}
// Joins search.list results with videos.list details (duration, embeddability) and keeps
// full-length, playable songs only. Without details the duration filters are skipped.
function normalizeYouTubeSearch(searchJson,videosJson){
  const info=new Map();
  const vids=(videosJson&&Array.isArray(videosJson.items)&&videosJson.items)||[];
  for(const v of vids){
    if(!v||!v.id)continue;
    info.set(String(v.id),{
      duration:parseYouTubeDuration(v.contentDetails&&v.contentDetails.duration),
      embeddable:!(v.status&&v.status.embeddable===false),
      title:String((v.snippet&&v.snippet.title)||''),
      channel:String((v.snippet&&v.snippet.channelTitle)||'')
    });
  }
  const items=(searchJson&&Array.isArray(searchJson.items)&&searchJson.items)||[],out=[],seen=new Set();
  for(const item of items){
    if(!item||typeof item!=='object')continue;
    const vid=String(item.id&&typeof item.id==='object'?(item.id.videoId||''):(item.id||''));
    if(!YT_ID.test(vid)||seen.has(vid))continue;
    const sn=item.snippet||{};
    if(sn.liveBroadcastContent&&sn.liveBroadcastContent!=='none')continue;
    const extra=info.get(vid);
    if(videosJson){
      if(!extra||!extra.embeddable)continue;
      if(extra.duration&&(extra.duration<45||extra.duration>15*60))continue;
    }
    const parts=youTubeTitleParts({title:sn.title||(extra&&extra.title),videoOwnerChannelTitle:sn.videoOwnerChannelTitle,channelTitle:sn.channelTitle||(extra&&extra.channel)});
    seen.add(vid);
    out.push({
      videoId:vid,
      title:parts.title,
      artist:parts.artist,
      album:'YouTube',
      image:youTubeThumb(item),
      duration:(extra&&extra.duration)||0
    });
  }
  return out;
}
function youtubeSearchUrl(term,key,limit=15){
  return 'https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({part:'snippet',type:'video',videoCategoryId:'10',maxResults:String(limit),q:term,key});
}
function youtubeVideosUrl(ids,key){
  return 'https://www.googleapis.com/youtube/v3/videos?'+new URLSearchParams({part:'contentDetails,status,snippet',id:ids.join(','),key});
}
function youTubeOEmbedUrl(videoId){
  return 'https://www.youtube.com/oembed?'+new URLSearchParams({url:'https://www.youtube.com/watch?v='+videoId,format:'json'});
}
function youtubeWatchUrl(videoId){
  return 'https://www.youtube.com/watch?v='+videoId;
}
function youtubeVideoFromLink(text){
  const value=String(text||'').trim();
  if(!value)return null;
  let url;
  try{url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value)}catch{return null}
  const host=url.hostname.toLowerCase();
  if(!/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host))return null;
  let id='';
  if(host==='youtu.be'||host.endsWith('.youtu.be')){
    const m=/^\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(url.pathname);id=m?m[1]:'';
  }else if(/^\/watch\/?$/.test(url.pathname)){
    id=url.searchParams.get('v')||'';
  }else{
    const m=/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(url.pathname);id=m?m[1]:'';
  }
  return YT_ID.test(id)?id:null;
}
if(typeof module!=='undefined'&&module.exports)module.exports={parseYouTubeDuration,youTubeTitleParts,normalizeYouTubeSearch,youtubeSearchUrl,youtubeVideosUrl,youTubeOEmbedUrl,youtubeWatchUrl,youtubeVideoFromLink};
