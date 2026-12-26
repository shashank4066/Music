// Helpers for the official YouTube Data API v3 (optional keyed search), keyless search via public
// Piped/Invidious front-end APIs (metadata only), and the official YouTube IFrame Player API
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
  let artist=String((snippet&&(snippet.videoOwnerChannelTitle||snippet.channelTitle))||'').replace(/\s+-\s+Topic$/i,'').trim()||'Unknown artist';
  let title=raw;
  const dash=raw.match(/^(.{1,60}?)\s+[-–—]\s+(.+)$/);
  if(dash){artist=dash[1].trim();title=dash[2].trim()}
  title=title
    .replace(/\s*[([][^)\]]*(?:official|lyrics?|audio|video|visuali[sz]er|m\/v|hd|4k|remaster(?:ed)?|explicit|clean|full song|color coded|performance)[^)\]]*[)\]]/gi,' ')
    .replace(/\s+/g,' ').trim();
  return {artist:artist||'Unknown artist',title:title||raw||'Untitled track'};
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
      album:'Online',
      image:youTubeThumb(item),
      duration:(extra&&extra.duration)||0
    });
  }
  return out;
}
function youtubeSearchUrl(term,key,limit=15){
  return 'https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({part:'snippet',type:'video',videoCategoryId:'10',videoEmbeddable:'true',videoSyndicated:'true',maxResults:String(limit),q:term,key});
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
// Keyless search: public YouTube front-ends expose search results as JSON without any API key.
// Search is raced across mirrors (first usable list wins, first batch = the ones that usually
// respond fastest). Only video ids, titles and durations are read; thumbnails always point at
// i.ytimg.com and playback always happens in the official YouTube IFrame Player.
const YOUTUBE_KEYLESS_SOURCES=[
  {kind:'piped',base:'https://api.piped.private.coffee'},
  {kind:'piped',base:'https://pipedapi.ducks.party'},
  {kind:'invidious',base:'https://invidious.f5.si'},
  {kind:'invidious',base:'https://yt.chocolatemoo53.com'},
  {kind:'piped',base:'https://pipedapi.kavin.rocks'},
  {kind:'piped',base:'https://pipedapi.leptons.xyz'},
  {kind:'piped',base:'https://pipedapi.reallyaweso.me'},
  {kind:'piped',base:'https://api.piped.yt'}
];
function keylessSearchUrl(source,term){
  const q=encodeURIComponent(String(term||'').trim());
  return source.kind==='invidious'
    ? source.base+'/api/v1/search?q='+q+'&type=video&sort_by=relevance'
    : source.base+'/search?q='+q+'&filter=videos';
}
function normalizeKeylessSearch(source,json){
  const raw=source.kind==='invidious'?(Array.isArray(json)?json:null):(json&&Array.isArray(json.items)?json.items:null);
  if(!raw)throw Error('unexpected search response');
  const out=[],seen=new Set();
  for(const item of raw){
    if(out.length>=15)break;
    if(!item||typeof item!=='object')continue;
    let id='',title='',author='',duration=0;
    if(source.kind==='invidious'){
      if(item.type!=='video'||item.liveNow||item.isUpcoming||item.isShort)continue;
      id=String(item.videoId||'');title=item.title;author=item.author;duration=Math.round(+item.lengthSeconds||0);
      if(duration&&(duration<45||duration>15*60))continue;
    }else{
      if(item.type!=='stream'||item.isShort)continue;
      const m=/[?&]v=([A-Za-z0-9_-]{11})(?:&|$)/.exec(String(item.url||''));id=m?m[1]:'';
      title=item.title;author=item.uploaderName;duration=Math.round(+item.duration||0);
      // Piped reports -1/0 for live or unknown durations; skip those along with clips and mixes.
      if(!(duration>=45&&duration<=15*60))continue;
    }
    if(!YT_ID.test(id)||seen.has(id))continue;
    const parts=youTubeTitleParts({title,channelTitle:author});
    seen.add(id);
    out.push({videoId:id,title:parts.title,artist:parts.artist,album:'Online',image:'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg',duration});
  }
  return out;
}
function keylessUnavailable(){const e=Error('Song search is unavailable');e.code='unavailable';return e}
async function keylessYouTubeSearch(term,options={}){
  const sources=Array.isArray(options.sources)&&options.sources.length?options.sources:YOUTUBE_KEYLESS_SOURCES;
  const fetchImpl=options.fetch||(typeof fetch==='function'?fetch:null);
  const timeout=+options.timeout||7000,size=Math.max(1,+options.batch||4);
  if(!fetchImpl||!String(term||'').trim())throw keylessUnavailable();
  const race=group=>new Promise((resolve,reject)=>{
    let left=group.length,empty=0,failed=0,done=false;
    const finish=()=>{if(done||left>0)return;done=true;empty?resolve([]):reject(keylessUnavailable())};
    for(const source of group){
      const ctrl=typeof AbortController==='function'?new AbortController():null;
      const timer=setTimeout(()=>{try{ctrl&&ctrl.abort()}catch{}},timeout);
      Promise.resolve()
        .then(()=>fetchImpl(keylessSearchUrl(source,term),{headers:{Accept:'application/json'},signal:ctrl?ctrl.signal:undefined}))
        .then(r=>{if(!r||!r.ok)throw Error('http '+(r&&r.status));return r.json()})
        .then(json=>{
          if(done)return;
          let list=[];
          try{list=normalizeKeylessSearch(source,json)}catch{}
          if(list.length){done=true;resolve(list);return}
          empty++;left--;finish();
        },()=>{if(done)return;failed++;left--;finish()})
        .finally(()=>clearTimeout(timer));
    }
  });
  for(let i=0;i<sources.length;i+=size){
    try{return await race(sources.slice(i,i+size))}catch{}
  }
  throw keylessUnavailable();
}
if(typeof module!=='undefined'&&module.exports)module.exports={parseYouTubeDuration,youTubeTitleParts,normalizeYouTubeSearch,youtubeSearchUrl,youtubeVideosUrl,youTubeOEmbedUrl,youtubeWatchUrl,youtubeVideoFromLink,YOUTUBE_KEYLESS_SOURCES,keylessSearchUrl,normalizeKeylessSearch,keylessYouTubeSearch};
