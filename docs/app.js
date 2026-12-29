(()=>{
'use strict';
const $=id=>document.getElementById(id), audio=$('audio'), dialog=$('dialog');
audio.crossOrigin='anonymous';
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const svg=(name,size=22,fill=false)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="${fill?1.2:2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.music}</svg>`;
const logo=`<svg viewBox="0 0 40 40" class="logo" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="currentColor"/><path d="M8 17v6M14 12v16M20 7v26M26 14v12M32 16v8" stroke="var(--ink,#000)" stroke-width="3.4" stroke-linecap="round"/></svg>`;
const btn=(a,icon,label,cls='',size=21,fill=false)=>`<button class="icon ${cls}" data-do="${h(a)}" aria-label="${h(label)}" title="${h(label)}">${svg(icon,size,fill)}</button>`;
const chip=(a,name,active=false)=>`<button class="chip ${active?'chosen':''}" data-do="${h(a)}">${h(name)}</button>`;
const option=(a,icon,name)=>`<button class="option" data-do="${h(a)}">${svg(icon,19)}${h(name)}</button>`;
const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'–:––';
const clock=n=>n<60?Math.ceil(n)+' sec':Math.floor(n/3600)?Math.floor(n/3600)+' hr '+Math.floor(n%3600/60)+' min':Math.floor(n/60)+' min';
const qty=n=>n+' song'+(n===1?'':'s');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// ---- Device library ----
const libraryKey='music:library:v2';
const rawStored=key=>{try{return localStorage.getItem(key)}catch{return null}};
const readJSON=(key,fallback)=>{try{const raw=rawStored(key);return raw?JSON.parse(raw):fallback}catch{return fallback}};
const writeJSON=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const removeStored=key=>{try{localStorage.removeItem(key)}catch{}};

const defaults={
  likes:[],saved:['p0','p1','p2','p3','p4','p5','r0','r1','r2','a0','a1'],
  custom:[],recent:[],plays:{},hidden:[],omitted:[],searches:[],pins:['liked'],
  shuffle:false,repeat:0,auto:true,volume:.7,speed:1,marks:{},id:catalog[0].id,queue:[],past:[],source:'radio',position:0,
  youtube:[],onlineHistory:[],ytApiKey:''
};
let saved={},state={...defaults};
// Old demo entries and removed integrations are cleaned out of saved arrays on load.
const obsoleteId=id=>id==='previews'||/^it\d+$/.test(String(id))||id===('s'+'potify')||/^sp[A-Za-z0-9]{10,}$/.test(String(id));
function sanitizeState(raw){
  raw=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  const next={...defaults};
  for(const k of Object.keys(defaults)){
    const v=raw[k],d=defaults[k];
    if(v===undefined)continue;
    if(Array.isArray(d)){if(Array.isArray(v))next[k]=v}
    else if(d&&typeof d==='object'){if(v&&typeof v==='object'&&!Array.isArray(v))next[k]=v}
    else if(typeof v===typeof d)next[k]=v;
  }
  for(const k of ['pins','saved','likes','recent','omitted','hidden','queue','past'])if(Array.isArray(next[k]))next[k]=next[k].filter(id=>!obsoleteId(id));
  if(Array.isArray(next.custom))for(const p of next.custom)if(Array.isArray(p?.ids))p.ids=p.ids.filter(id=>!obsoleteId(id));
  if(typeof next.ytApiKey!=='string')next.ytApiKey='';

  return next;
}
const save=()=>writeJSON(libraryKey,state);
function loadLibrary(){
  // Only migrate the library already open on this device, never another user's data.
  const prior=readJSON('music:session',null);
  const active=prior?.type==='account'&&typeof prior.id==='string'
    ?readJSON('music-v1:acct:'+prior.id,null):null;
  const existing=readJSON(libraryKey,null);
  saved=existing||active||readJSON('music-v1:guest',null)||readJSON('music-v1',{})||{};
  state=sanitizeState(saved);
  if(!existing){
    if(active)state.ytApiKey='';
    if(save())removeStored('music:session');
  }
}

let toastTimer,installPrompt,timer,deadline=0,search='',libKind='',libQuery='',libSort='Recents',libOpen=false;
let panel='',full=false,sort='Custom order',filter='',activeList=[],trackUrl,recorded=false,showVideo=false;

const mobile=()=>matchMedia('(max-width: 760px)').matches;
let db,locals=[],tracks=[];
const ytErr=(code,text)=>{const e=Error(text||code);e.code=code;return e};
const ytSaved=()=>Array.isArray(state.youtube)?state.youtube:[];
let ytState={key:'',status:'idle',results:[]},ytCache=new Map(),ytDebounce=0,ytReqToken=0,ytPendingKey='',ytServer=false,ytExtra=[];
let ytPlayer=null,ytApiPromise=null,ytPlayerPromise=null,ytReady=false,ytActive=false,ytLoadedFor='',ytPaused=true,ytPos=0,ytAt=0,ytDuration=0,ytAdvancing=false,ytWantPlay=false;
// Background playback: mobile browsers stop the embedded player while the page is hidden.
// Remember the spot (ytResumePos), the last live position (ytLastPos) and whether playback was
// interrupted by backgrounding (ytBgPaused) so it can pick up again when the page is visible.
let resumeTimer;
let ytBgPaused=false,ytResumePos=0,ytLastPos=0,ytBgNotice=false,mediaPosAt=0;
let trackMap=new Map();
function syncTracks(){
  // Keep the currently playing track resolvable even after its search results change.
  const active=tracks.find(t=>t.id===state.id&&t.yt);
  const next=[...state.onlineHistory,...ytSaved(),...ytExtra,...locals,...ytState.results,...catalog];
  if(active&&!next.some(t=>t.id===active.id))next.push(active);
  trackMap=new Map(next.map(t=>[t.id,t]));
  tracks=[...trackMap.values()];
}
syncTracks();
// O(1) lookups: rendering a large library or search list calls this many times per row.
const track=id=>trackMap.get(id);
const now=()=>track(state.id)||catalog[0];
const isSong=id=>!!track(id);
const clean=ids=>ids.filter(isSong);
const offline=()=>navigator.onLine===false;
const route=()=>offline()?'files':location.hash.slice(1)||'home';
// Unplayed, transient search results should not change Home or the next song.
const recs=(anchor,off=0)=>recommend(tracks.filter(t=>t.local||t.artistId||state.plays[t.id]||state.likes.includes(t.id)||ytSaved().some(x=>x.id===t.id)),state,anchor,off);
// Playback engine: catalog and online songs use the official YouTube IFrame Player embedded in
// the page, while local files play from the <audio> element.
function isPaused(){return ytActive?ytPaused:audio.paused}
function mediaTime(){return ytActive?ytTime():audio.currentTime}
function mediaDuration(){return ytActive?(ytDuration||now().duration||0):audio.duration}
function message(text){
  clearTimeout(toastTimer);$('toasts').textContent=text;$('toasts').classList.add('visible');
  toastTimer=setTimeout(()=>$('toasts').classList.remove('visible'),2600);
}
// Generated listening guides — see tests/build-pages.cjs
const guides={"p-mood-guide-arijit-singh-songs":{"id":"p-mood-guide-arijit-singh-songs","name":"Arijit Singh Songs","kind":"Playlist","description":"Listen to Arijit Singh songs online for free. Follow Kesariya and Apna Bana Le with O Maahi, Channa Mereya and Tum Hi Ho.","ids":["ytBddP6PYo2gs","ytElZfdU54Cp8","yt1tsCjcq0G-U","ytdXKrpx6cZQg","ytQ1STE4r4Yww","ytUmqb9KENgmk"]},"p-mood-guide-study":{"id":"p-mood-guide-study","name":"Lofi Study Music","kind":"Playlist","description":"Study with gentle lofi beats and piano. Aruarian Dance and Snowfall ease into quieter instrumentals for reading or revision.","ids":["ytqYcoJpqCha4","ytLkhPi6J5Xg0","ytB1ElJGOfUuc","yt7maJOI3QMu0","yt0kYc55bXJFI","ytghIiUJviN6w","ytOlaTeXX3uH8"]},"p-mood-guide-focus":{"id":"p-mood-guide-focus","name":"Focus Music for Work","kind":"Playlist","description":"Listen to instrumental focus music by Tycho, Bonobo, Kiasmos and Hans Zimmer. A steady electronic pulse builds into cinematic themes.","ids":["ytW8VdVY8diqs","ytS0Q4gqBUs7c","ytsfyyHlRQ_c0","ytJuSsvM8B4Jc","ytc56t7upa8Bk","yt18GFDP5bLLs"]},"p-mood-guide-sad":{"id":"p-mood-guide-sad","name":"Sad Lofi & Heartbreak Songs","kind":"Playlist","description":"Play sad lofi and late-night heartbreak songs. Hear Idealism and Joji alongside Husn, Channa Mereya and Tum Hi Ho.","ids":["ytB1ElJGOfUuc","ytqnFcVpItds4","ytjJPMnTXl63E","ytNgsWGfUlwJI","ytgJLVTKhTnog","ytQ1STE4r4Yww","ytUmqb9KENgmk"]},"p-mood-guide-nature":{"id":"p-mood-guide-nature","name":"Music for a Quiet Walk","kind":"Playlist","description":"A nature-inspired instrumental playlist for a walk or a window seat. Listen to Kerala, Awake and On the Nature of Daylight.","ids":["ytS0Q4gqBUs7c","ytW8VdVY8diqs","ytInyT9Gyoz_o","yt0kYc55bXJFI","yt18GFDP5bLLs","yt7maJOI3QMu0"]},"p-mood-guide-chillhop":{"id":"p-mood-guide-chillhop","name":"Chillhop & Mellow Beats","kind":"Playlist","description":"Play chillhop, lofi beats and laid-back vocals by Nujabes, Idealism, Powfu and more. Start with Feather and Aruarian Dance.","ids":["ythQ5x8pHoIPA","ytqYcoJpqCha4","ytLkhPi6J5Xg0","ytjJPMnTXl63E","ytqnFcVpItds4","ytV0X-SWiDr1g"]},"p-mood-guide-ambient":{"id":"p-mood-guide-ambient","name":"Ambient Music & Soft Piano","kind":"Playlist","description":"Unwind with Brian Eno, Max Richter and Joep Beving. This quiet ambient playlist moves from sustained synths to solo piano and lofi.","ids":["ytOlaTeXX3uH8","ytInyT9Gyoz_o","ytghIiUJviN6w","yt0kYc55bXJFI","ytB1ElJGOfUuc"]},"p-mood-guide-sleep":{"id":"p-mood-guide-sleep","name":"Soft Music for Sleep","kind":"Playlist","description":"Wind down with Yiruma, Joep Beving and Brian Eno. Play a quiet bedtime sequence of piano, soft beats and ambient music.","ids":["yt7maJOI3QMu0","ytghIiUJviN6w","yt0kYc55bXJFI","ytB1ElJGOfUuc","ytOlaTeXX3uH8"]},"p-mood-guide-coffee":{"id":"p-mood-guide-coffee","name":"Coffee Shop Music","kind":"Playlist","description":"A coffee shop playlist of acoustic pop, soft R&B and indie songs. Play Coffee, Sunflower, Best Part and cold/mess.","ids":["ytC6CeA6vRtW4","ytV0X-SWiDr1g","ythKgl5-lkT8U","ytuzS3WG6__G4","ytL9l8zCOwEII","ytIl7Nv270zNk"]},"p-mood-guide-relax":{"id":"p-mood-guide-relax","name":"Relaxing Songs & Lofi Beats","kind":"Playlist","description":"Relax with soft guitar, lofi and Hindi love songs. Listen to Dreams, Tum Se Hi and Jeena Jeena in a gentle evening mix.","ids":["ytqYcoJpqCha4","ytC6CeA6vRtW4","ytPgagPdVM7bk","ytCb6wuzOurPc","ytIGCKGFWJlgw","ytQI8VrXkffcg"]},"p-mood-guide-vaporwave":{"id":"p-mood-guide-vaporwave","name":"Vaporwave Mood & Retro Synths","kind":"Playlist","description":"Explore a vaporwave-inspired mix of hazy instrumentals and retro synth-pop, from Snowfall to Blinding Lights.","ids":["ytB1ElJGOfUuc","ytOlaTeXX3uH8","ytW8VdVY8diqs","ytfHI8X4OXluQ","ytH5v3kku4y6Q","ytsfyyHlRQ_c0"]},"p-mood-guide-gaming":{"id":"p-mood-guide-gaming","name":"Gaming Music","kind":"Playlist","description":"Play gaming music that builds from electronic instrumentals to high-energy tracks by Alan Walker, Skrillex and Imagine Dragons.","ids":["ytW8VdVY8diqs","ytsfyyHlRQ_c0","ytpsn_rs_a5O0","ytJRfuAukYTKg","ytcR2XilcGYOo","yt7wtfhZwyrcc","ytPsO6ZnUZI0g"]},"p-mood-guide-melancholy":{"id":"p-mood-guide-melancholy","name":"Melancholy Indie Songs","kind":"Playlist","description":"Listen to reflective indie songs and ballads, from Skinny Love and cold/mess to Yellow and Someone Like You.","ids":["yt95FyXUHv8hk","ytIl7Nv270zNk","ytsElE_BfQ67s","ytG6Kspj3OO0s","ytyKNxeF4KMsY","ythLQl3WQQoQ0"]},"p-mood-guide-morning":{"id":"p-mood-guide-morning","name":"Morning Songs","kind":"Playlist","description":"Start the morning with Sunflower, Sofia, Lover and Apna Bana Le. A free playlist of indie pop, Punjabi and Hindi songs.","ids":["ytV0X-SWiDr1g","ytL9l8zCOwEII","yt3K66ntQkJko","ytElZfdU54Cp8","ytdvgZkm1xWPE","ytIcrbM1l_BoI"]},"p-mood-guide-synth":{"id":"p-mood-guide-synth","name":"Synth & Electronic Music","kind":"Playlist","description":"Hear pulsing electronic music and synth-pop, from Kiasmos and Tycho to Alan Walker, The Weeknd and Dua Lipa.","ids":["ytsfyyHlRQ_c0","ytW8VdVY8diqs","ytpsn_rs_a5O0","ytkOkQ4T5WO9E","ytfHI8X4OXluQ","ytTUVcZfQe-Kw"]},"p-mood-guide-jazzhop":{"id":"p-mood-guide-jazzhop","name":"Jazzhop & Soulful Beats","kind":"Playlist","description":"Start with the jazz-influenced beats of Nujabes and move into soulful R&B with Daniel Caesar, Frank Ocean and SZA.","ids":["ytqYcoJpqCha4","ythQ5x8pHoIPA","ythKgl5-lkT8U","ytuzS3WG6__G4","ytLDY_XyxBu8A"]}};
function collection(id){
  if(!id)return null;
  const custom=state.custom.find(x=>x.id===id);if(custom)return {...custom,image:track(custom.ids[0])?.image||'',kind:'Playlist',editable:true};
  const guide=guides[id];
  if(guide?.ids){
    const ids=guide.ids.filter(key=>isSong(key)&&!state.hidden.includes(key));
    return {...guide,ids,image:track(ids[0])?.image||''};
  }
  if(id.startsWith('p-mood-set-')){
    const p=partySettings(id);
    return p?partySet(p,state.hidden):null;
  }
  if(id.startsWith('p-mood-')){
    const mood=moodMixes.find(m=>m.id===id);
    if(!mood)return null;
    const ids=mood.ids.filter(key=>isSong(key)&&!state.hidden.includes(key));
    return {...mood,ids,image:track(ids[0])?.image||mood.image};
  }
  const mix=mixes.find(x=>x.id===id);if(mix)return mix;
  const dailyMix=daily.find(x=>x.id===id);
  if(dailyMix){
    const seedTrack=track(dailyMix.seed)||catalog[0],picks=diverse(recs(seedTrack,dailyMix.offset||0),13,2);
    const ids=values([...(!state.hidden.includes(seedTrack.id)?[seedTrack.id]:[]),...picks]).slice(0,14);
    return {...dailyMix,image:track(ids[0])?.image||dailyMix.image||'',ids};
  }
  if(id==='liked'){const ids=clean(state.likes);return {id,name:'Liked Songs',image:track(ids[0])?.image||'',ids,kind:'Playlist'};}
  if(id==='youtube'){const ids=ytSaved().map(t=>t.id);return {id,name:'Saved songs',image:track(ids[0])?.image||'',ids,kind:'Playlist'};}
  if(id==='files'){const ids=locals.map(t=>t.id);return {id,name:'Offline music',description:offline()?'You’re offline. Play audio saved on this device.':'Import your own audio to listen without internet. YouTube songs require a connection.',image:track(ids[0])?.image||'',ids,kind:'Folder'};}
  if(id==='history'){const ids=clean(state.recent);return {id,name:'Recently played',image:track(ids[0])?.image||'',ids,kind:'History'};}
  if(id==='discover'){const ids=diverse(recommend(tracks,state,null,9,7),18,2);return {id,name:'Discover Weekly',image:track(ids[0])?.image||'',ids,kind:'Playlist'};}
  if(id==='radio'){const cur=now(),ids=diverse(recs(cur),18,2);return {id,name:cur.name+' Radio',image:cur.image||'',ids,kind:'Radio'};}
  const artist=artists.find(a=>a.id===id);
  if(artist)return {...artist,kind:'Artist',ids:catalog.filter(t=>t.artistId===id).map(t=>t.id)};
  const album=albums.find(a=>a.id===id);
  if(album)return {...album,ids:catalog.filter(t=>t.albumId===id).map(t=>t.id)};
  return null;
}
function item(id){return track(id)||collection(id)}
function describe(o){
  if(o.id==='liked')return 'Playlist • '+qty(o.ids.length);
  if(o.id==='youtube')return qty(o.ids.length)+' saved';
  if(o.id==='files')return o.ids.length+' files';
  if(o.kind==='Artist')return 'Artist';
  if(o.kind==='Album')return 'Album • '+o.artist;
  if(o.kind==='Playlist')return 'Playlist • '+(o.editable?'You':'Lofi Music');
  return o.artist||o.kind;
}
// Fetch large artwork only on surfaces where a thumbnail would be upscaled.
const resolvedCovers=new Map();
function coverSources(url){
  const yt=/^(https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/)[^/?]+(?:\?.*)?$/.exec(url);
  if(yt)return [...new Set(['maxresdefault','sddefault','hqdefault'].map(size=>yt[1]+size+'.jpg').concat(url))];
  if(/^https:\/\/[^/]+\.mzstatic\.com\//.test(url))return [...new Set([itunesArtwork(url,1200),itunesArtwork(url,600),url])];
  return [url];
}
function tryNextCover(img){
  const key=img.dataset.original;
  if(key){
    const urls=coverSources(key),index=urls.indexOf(img.getAttribute('src'));
    if(index>=0&&index+1<urls.length){
      resolvedCovers.delete(key);
      img.src=urls[index+1];
      return;
    }
  }
  const cover=img.parentElement;
  if(!cover)return;
  cover.classList.remove('photo');
  cover.classList.add('emptyart');
  cover.innerHTML=svg('music-2',32);
}
document.addEventListener('load',e=>{
  const img=e.target,key=img.dataset?.original;
  if(!key)return;
  if(img.naturalWidth<=120&&img.getAttribute('src')!==key){tryNextCover(img);return}
  if(resolvedCovers.size>=200)resolvedCovers.clear();
  resolvedCovers.set(key,img.getAttribute('src'));
},true);
function art(o,extra=''){
  if(!o)return '';
  if(o.image){
    const large=extra==='coverHD';
    const src=large?(resolvedCovers.get(o.image)||coverSources(o.image)[0]):o.image;
    return `<span class="art photo ${o.image.startsWith('https://i.ytimg.com/')&&o.kind!=='Artist'?'wide':''} ${o.kind==='Artist'?'round':''} ${extra}"><img src="${h(src)}" ${large?'data-original="'+h(o.image)+'" fetchpriority="high"':'loading="lazy"'} alt="" decoding="async" referrerpolicy="no-referrer"></span>`;
  }
  const icon=o.id==='liked'?svg('heart',32,true):svg('music-2',32);
  return `<span class="art ${o.id==='liked'?'purple':'emptyart'} ${o.kind==='Artist'?'round':''} ${extra}">${icon}</span>`;
}
function heart(id){
  const yes=state.likes.includes(id);
  return btn('like:'+id,yes?'circle-check':'circle-plus',yes?'Remove from Liked Songs':'Add to Liked Songs',yes?'green':'',20);
}
function playBtn(id,cls=''){
  const on=!isPaused()&&(track(id)?state.id===id:state.source===id);
  return btn('play:'+id,on?'pause':'play',(on?'Pause ':'Play ')+item(id).name,'disc '+cls,23,true);
}
function tile(o){
  return `<article class="tile"><button data-do="open:${o.id}" class="tilelink">${art(o)}<b>${h(o.name)}</b></button>${playBtn(o.id,'hoverplay')}</article>`;
}
function card(o){
  if(!o)return '';
  const caption=o.id==='discover'?'Fresh picks based on your taste':o.kind==='Playlist'?values(o.ids.map(id=>track(id)?.artist)).slice(0,3).join(', '):o.kind==='Artist'?'Artist':o.artist||o.kind;
  return `<article class="card"><button class="cardlink" data-do="open:${o.id}">${art(o)}<b>${h(o.name)}</b><span class="caption">${h(caption)}</span></button>${playBtn(o.id,'hoverplay')}${btn('context:'+o.id,'ellipsis','Options for '+o.name,'cardmore',18)}</article>`;
}
let sections={};
function shelf(name,ids,key,all=false){
  if(!ids.length)return '';
  sections[key]={name,ids};
  return `<section class="shelf"><div class="heading"><h2>${h(name)}</h2>${!all&&ids.length>4?'<button class="showall" data-do="open:all-'+key+'">Show all</button>':''}</div><div class="cards ${all?'allcards':''}">${ids.map(id=>card(item(id))).join('')}</div></section>`;
}
function moveButton(dir,i){
  const up=dir==='up',disabled=up?i===0:i===state.queue.length-1;
  const html=btn(dir+':'+i,up?'arrow-up':'arrow-down',up?'Move up':'Move down','',16);
  return disabled?html.replace('<button ','<button disabled '):html;
}
function row(id,i,mode=''){
  const t=track(id); if(!t)return '';
  const queue=mode==='queue',active=state.id===id;
  const action=queue?'jump:'+i:mode==='current'?'toggle':mode==='suggestion'?'suggest':'row:'+id;
  return `<div class="song ${active?'active':''} ${mode}" data-song="${id}">
    <button class="songtitle" data-do="${action}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>
    ${queue?moveButton('up',i)+moveButton('down',i)+btn('unqueue:'+i,'x','Remove from queue','',17):
      `<button class="albumname" data-do="open:${t.local?'files':t.albumId||'youtube'}">${h(t.album)}</button>${heart(id)}<span class="duration">${fmt(t.duration)}</span>${btn('context:'+id,'ellipsis','Options for '+t.name,'',19)}`}
  </div>`;
}
function rows(ids){
  activeList=clean(ids);
  return `<div class="songlist">${activeList.map((id,i)=>row(id,i)).join('')}</div>`;
}

const nativePlayer=location.hostname==='music.invalid'||(location.hostname==='127.0.0.1'&&location.pathname==='/index.html');
const standalone=matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen), (display-mode: window-controls-overlay)');
let installed=false,webUpdate=null;
function canInstall(){return !nativePlayer&&!installed&&!standalone.matches&&!navigator.standalone}
function top(){
  $('top').innerHTML=`<div class="brand"><button data-do="home">${logo}Lofi Music</button>${btn('back','chevron-left','Go back','',24)}${btn('forward','chevron-right','Go forward','',24)}</div>
    <div class="find">${btn('home','house','Home','homebtn',25,route()==='home')}<label class="searchbox">${svg('search',25)}<input id="query" value="${h(search)}" autocomplete="off" placeholder="What do you want to play?" aria-label="Search music">${btn('browse','panels-top-left','Browse','',23)}</label></div>
    <div class="tools">${canInstall()?`<button class="install" data-do="install">${svg('circle-arrow-down',17)}Install App</button>`:''}${btn('open:history','history','Listening history','',20)}${btn('settings','settings','Settings')}</div>`;
  $('mobile').innerHTML=[['home','house','Home'],['browse','search','Search'],['open:library','library-big','Library'],['open:files','folder-open','Offline'],['create','plus','Create']].map(([a,icon,name],i)=>{
    const active=['home','search','library','files'][i]===route();
    return `<button class="${active?'white':''}" data-do="${a}">${svg(icon,24,i===0&&active)}${name}</button>`;
  }).join('');
}

function library(){
  const ids=values([...state.pins,'files',...state.custom.map(c=>c.id),...state.saved,'liked','youtube']);
  let list=ids.map(collection).filter(Boolean).filter(x=>(!libKind||x.kind+'s'===libKind)&&x.name.toLowerCase().includes(libQuery.toLowerCase()));
  if(libSort==='Recents'&&state.recent.length){
    const rank=o=>{const pin=state.pins.indexOf(o.id);if(pin>=0)return pin-1000;
      const recent=state.recent.findIndex(id=>o.ids.includes(id));return recent<0?100:recent};
    list.sort((a,b)=>rank(a)-rank(b));
  }
  if(libSort==='Alphabetical')list.sort((a,b)=>a.name.localeCompare(b.name));
  if(libSort==='Creator')list.sort((a,b)=>describe(a).localeCompare(describe(b)));
  const content=`<div class="libhead"><button data-do="collapse" class="libtitle" title="Your Library">${svg('library-big',23)}<b>Your Library</b></button><button data-do="create" class="create">${svg('plus',18)}Create</button>${btn('widen','maximize-2','Expand library','',17)}</div>
  <div class="libfilters">${['Playlists','Artists','Albums'].map(k=>chip('libkind:'+k,k,libKind===k)).join('')}</div>
  <div class="libtools">${btn('libsearch','search','Search in Your Library','',18)}${libOpen?`<input id="libquery" aria-label="Search in Your Library" placeholder="Your Library" value="${h(libQuery)}">`:''}<button data-do="sortlib">${libSort}${svg('list',18)}</button></div>
  <div class="libitems">${list.map(x=>`<button class="libitem ${route()===x.id?'selected':''}" data-do="open:${x.id}" title="${h(x.name)}">${art(x)}<span class="lines"><b>${h(x.name)}</b><small>${state.pins.includes(x.id)?svg('pin',14,true):''}${h(describe(x))}</small></span></button>`).join('')||'<p>No matching items</p>'}</div>`;
  $('library').innerHTML=content;
  if(route()==='library')$('main').innerHTML='<div class="libpage">'+content.replace('id="libquery"','id="libquery2"')+'</div>';
}
function diverse(ids,count=12,maxPerArtist=2){
  const seen=new Map(),out=[];
  for(const id of ids){
    const t=track(id);if(!t)continue;
    const key=t.artistId||t.artist||t.id,n=seen.get(key)||0;
    if(n>=maxPerArtist)continue;
    seen.set(key,n+1);out.push(id);
    if(out.length>=count)break;
  }
  return out;
}
function suggestions(t,count=6){
  const blocked=new Set([t.id,...state.queue,...state.recent.slice(0,10),...state.past.slice(0,6)]);
  if((state.source==='files'||state.source?.startsWith('p-mood-')))return collection(state.source).ids.filter(id=>!blocked.has(id)).slice(0,count);
  return diverse(recs(t).filter(id=>!blocked.has(id)),count,1);
}
function moodPicker(){
  const symbols=['sparkles','car','audio-lines','moon','headphones','heart'];
  return `<section class="moods" aria-labelledby="mood-title"><div class="heading"><h2 id="mood-title">Moods & events</h2></div>
    <div class="moodgrid">${moodMixes.map((mix,i)=>`<button data-do="${mix.id==='p-mood-party'?'party':'open:'+mix.id}" title="${h(mix.description)}">${svg(symbols[i],21)}${h(mix.name)}</button>`).join('')}</div></section>`;
}
const exploreMusic=document.querySelector('.exploreMusic')?.outerHTML||'';
function home(ranked=recs()){
  const visible=id=>isSong(id)&&!state.hidden.includes(id)&&!state.omitted.includes(id);
  const history=state.recent.filter(visible);
  const lead=track(history[0]||state.likes.find(visible)||ranked.find(visible));
  const used=new Set(history.slice(0,9));
  if(lead)used.add(lead.id);
  function picks(ids){
    const list=diverse(ids.filter(id=>visible(id)&&!used.has(id)),10,1);
    list.forEach(id=>used.add(id));
    return list;
  }
  const related=lead&&history.length?picks(recs(lead)):[];
  const fresh=id=>!state.plays[id]&&!state.likes.includes(id);
  const discover=picks([...ranked.filter(fresh),...ranked.filter(id=>!fresh(id))]);
  const banner=lead?`<section class="spotlight">${art(lead,'coverHD')}
    <div class="spotcopy"><small>${history.length?'Jump back in':'Song of the day'}</small>
    <h1>${h(lead.name)}</h1><p>${h(lead.artist)}</p>${listenerBadge()}
    <div class="spotactions">${playBtn(lead.id)}${heart(lead.id)}${btn('context:'+lead.id,'ellipsis','Song options')}</div></div>
    ${btn('settings','settings','Settings','mobileprefs')}</section>`:btn('settings','settings','Settings');
  const shortcuts=values([...state.custom.map(p=>p.id),'liked','p1','p2','p0','p4','p6','p10','p9'])
    .filter(id=>!state.omitted.includes(id)&&item(id)).slice(0,8);
  return banner+moodPicker()+shelf('Picked for you',discover,'picks')+
    shelf('Because you played '+(lead?.name||''),related,'because')+
    shelf('Recently played',history.slice(1,9),'recents')+
    '<div class="quick">'+shortcuts.map(id=>tile(item(id))).join('')+'</div>'+
    shelf('Made for you',daily.map(x=>x.id),'daily')+(!nativePlayer&&!offline()?exploreMusic:'');
}

function searchKey(value){
  const q=String(value??'').trim();
  return q.length>=2?q.toLowerCase():'';
}
function searchEmptyHTML(){
  const q=search.trim(),key=searchKey(q);
  if(!q||youtubeVideoFromLink(q))return '';
  const yt=key&&ytState.key===key?ytState:null;
  const hasOnline=!!(yt&&yt.status==='ok'&&yt.results.length);
  const pending=!!key&&(!yt||yt.status==='pending');
  if(hasOnline||pending)return '';
  return '<div class="empty"><h2>Nothing in your library for “'+h(search)+'”</h2>Search above for songs, import your own audio files, or paste a video link.</div>';
}
function paintSearchEmpty(){
  const box=$('searchempty');
  if(box&&box.dataset.empty==='1')box.innerHTML=searchEmptyHTML();
}
function results(){
  const q=search.trim().toLowerCase();
  const field=`<div class="mobilequery"><h1>Search</h1><input aria-label="Search" id="qmobile" type="search" value="${h(search)}" placeholder="What do you want to play?"></div>`;
  if(!q)return field+shelf('Explore playlists',mixes.map(x=>x.id),'explore',true);
  const group=values([...mixes,...daily,...state.custom,...albums,...artists].filter(o=>(o.name+' '+(o.artist||'')).toLowerCase().includes(q)).map(o=>o.id));
  const ids=[...catalog,...locals,...ytSaved()].filter(t=>[t.name,t.artist,t.album,t.genre,t.type].join(' ').toLowerCase().includes(q)).map(t=>t.id);
  const localEmpty=!ids.length&&!group.length;
  const youtube=`<section class="ytsection" id="ytsearch" aria-label="Songs"><div id="ytresults">${ytResultsHTML()}</div></section>`;
  return field+(ids.length?'<h2>Songs</h2>'+rows(ids):'')+shelf('Artists, albums and playlists',group,'matches',true)+(localEmpty?`<div id="searchempty" data-empty="1">${searchEmptyHTML()}</div>`:'')+youtube;
}
// ---- Song playback: local files (enhanced with iTunes metadata/artwork) ----
async function enhanceLocalTrack(t){
  if(!t||t.image)return false;
  const artistKnown=t.artist&&!['Local artist','Unknown artist'].includes(t.artist);
  const q=[artistKnown?t.artist:'',t.name].filter(Boolean).join(' ').trim();
  if(!q||q.length>140)return false;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
  try{
    const r=await fetch(itunesSearchUrl(q,5),{signal:ctrl.signal});
    if(!r.ok)return false;
    const meta=matchITunesMetadata(await r.json(),{title:t.name,artist:artistKnown?t.artist:''});
    if(!meta)return false;
    if(meta.title)t.name=meta.title;
    if(meta.artist)t.artist=meta.artist;
    if(meta.album)t.album=meta.album;
    if(meta.genre)t.genre=meta.genre;
    if(meta.image)t.image=meta.image;
    return true;
  }catch{return false}
  finally{clearTimeout(timer)}
}
// ---- Online songs: official Data API v3 search + official IFrame Player playback ----
function ytTrack(r){
  if(!r||!r.videoId)return null;
  return {id:'yt'+r.videoId,yt:r.videoId,name:r.title||'Untitled track',artist:r.artist||'Unknown artist',album:r.album||'Online',genre:'Online',image:r.image||('https://i.ytimg.com/vi/'+r.videoId+'/mqdefault.jpg'),duration:+r.duration||0,type:'Music'};
}
function ytRow(t,i){
  const active=state.id===t.id,saved=ytSaved().some(x=>x.id===t.id);
  return `<div class="song ytsong ${active?'active':''}" data-song="${t.id}">
    <button class="songtitle" data-do="ytrow:${t.id}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}${t.duration?' · '+fmt(t.duration):''}</small></span></button>
    ${btn('ytadd:'+t.id,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','addbtn '+(saved?'green':''),19)}
    ${btn('enqueue:'+t.id,'list-end','Add to queue','',19)}
    ${btn('context:'+t.id,'ellipsis','Options for '+t.name,'',19)}
  </div>`;
}
function ytResultsHTML(){
  const key=searchKey(search);if(!key)return '';
  const trimmed=search.trim(),linkId=youtubeVideoFromLink(trimmed);
  if(linkId){
    const t=ytTrack({videoId:linkId,title:'Video link',artist:'Online'}),saved=ytSaved().some(x=>x.id===t.id);
    return `<div class="linkcard">${art(t)}<div class="lines"><b>Video link</b><small>Play this video as a song</small></div>${btn('ytlink:'+linkId,'play','Play song','importbtn',22)}${btn('ytlinksave:'+linkId,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','importbtn '+(saved?'green':''),22)}</div>`;
  }
  const st=ytState.key===key?ytState:null;
  if(!st||st.status==='pending')return `<p class="hint loading">${svg('audio-lines',18)} Searching for songs…</p>`;
  if(st.status==='bad_key')return `<div class="hint"><p>The search API key saved in Settings was rejected. Fix the key there, or remove it to use the free keyless search.</p>${option('ytsettings','settings','Search settings')}</div>`;
  if(st.status==='rate_limit')return `<div class="hint"><p>The free daily search limit is used up for now. Paste a video link to play a song, or try searching again tomorrow.</p></div>`;
  if(st.status==='error')return `<div class="hint"><p>Song search is temporarily unavailable — the free public search mirrors did not respond. Paste a video link to play a song, or try again in a moment.</p>${option('ytretry','refresh-cw','Try again')}${option('ytsettings','settings','Search settings')}</div>`;
  if(!st.results.length)return `<p class="hint">No songs found for “${h(trimmed)}”.</p>`;
  return `<div class="songlist">${st.results.map((t,i)=>ytRow(t,i)).join('')}</div>`;
}
function paintYTResults(){const box=$('ytresults');if(box)box.innerHTML=ytResultsHTML();paintSearchEmpty()}
function setYTSearch(key,status,list){
  ytState={key,status,results:(list||[]).map(ytTrack).filter(Boolean)};
  syncTracks();paintYTResults();
}
const ytHasUserKey=()=>!!(state.ytApiKey||'').trim();
function syncYTSearch(){
  if(route()!=='search'){clearTimeout(ytDebounce);return}
  const q=search.trim(),key=searchKey(q);
  if(!key||youtubeVideoFromLink(q)){clearTimeout(ytDebounce);ytReqToken++;ytPendingKey='';return}
  if(ytState.key===key&&['ok','bad_key','error','rate_limit'].includes(ytState.status))return;
  if(ytPendingKey===key)return;
  clearTimeout(ytDebounce);
  if(ytCache.has(key)){setYTSearch(key,'ok',ytCache.get(key));return}
  ytPendingKey=key;ytState={key,status:'pending',results:[]};
  ytDebounce=setTimeout(()=>runYTSearch(q,key),380);
}
async function runYTSearch(q,key){
  if(ytPendingKey===key)ytPendingKey='';
  const token=++ytReqToken;
  try{
    const list=await ytSearchAPI(q);
    if(token!==ytReqToken)return;
    ytCache.set(key,list);if(ytCache.size>40)ytCache.delete(ytCache.keys().next().value);
    if(searchKey(search)!==key||route()!=='search')return;
    setYTSearch(key,'ok',list);
  }catch(err){
    if(token!==ytReqToken||searchKey(search)!==key||route()!=='search')return;
    const code=err&&err.code;
    setYTSearch(key,code==='bad_key'?'bad_key':code==='rate_limit'?'rate_limit':'error',[]);
  }
}
async function ytOfficialSearch(q,key){
  let r;
  try{r=await fetch(youtubeSearchUrl(q,key,15))}catch{throw ytErr('network','Could not reach the search service')}
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
    const reason=String((data&&data.error&&data.error.errors&&data.error.errors[0]&&data.error.errors[0].reason)||'');
    if(/quota|rateLimit|dailyLimit/i.test(reason)||r.status===429)throw ytErr('rate_limit');
    if(reason||r.status===400||r.status===403)throw ytErr('bad_key');
    throw ytErr('error');
  }
  const items=Array.isArray(data.items)?data.items:[],ids=items.map(x=>x&&x.id&&x.id.videoId).filter(Boolean).slice(0,15);
  let videos;
  if(ids.length){
    try{
      const vr=await fetch(youtubeVideosUrl(ids,key));
      if(vr.ok){const vd=await vr.json();if(vd&&Array.isArray(vd.items)&&vd.items.length)videos=vd}
    }catch{}
  }
  return normalizeYouTubeSearch(data,videos);
}
async function ytSearchAPI(q){
  let firstErr=null;
  // 1) Self-hosted server proxy (uses the server's API key, or keyless search server-side).
  if(ytServer){
    let r=null;
    try{r=await fetch('/api/youtube/search?q='+encodeURIComponent(q))}catch{}
    if(r&&r.ok){const d=await r.json().catch(()=>({}));if(Array.isArray(d.results))return d.results}
    if(r&&r.status===429)firstErr=ytErr('rate_limit');
    if(r&&r.status===503){ytServer=false;firstErr=firstErr||ytErr('error')}
  }
  // 2) The user's own free official YouTube Data API v3 key, when saved in Settings.
  const key=(state.ytApiKey||'').trim();
  if(key){
    try{return await ytOfficialSearch(q,key)}
    catch(err){
      // A wrong key should be reported; quota or network trouble falls back to keyless search.
      if(err&&err.code==='bad_key')throw err;
      firstErr=firstErr||err;
    }
  }
  // 3) Keyless search through public Piped/Invidious mirrors (no API key needed).
  try{return await keylessYouTubeSearch(q)}
  catch{throw firstErr||ytErr('unavailable','Song search is unavailable')}
}
async function saveYTTrack(t){
  if(!t||!t.yt)return;
  const list=ytSaved();
  if(!list.some(x=>x.id===t.id)){
    list.unshift({id:t.id,yt:t.yt,name:t.name,artist:t.artist,album:'Online',genre:'Online',image:t.image||'',duration:t.duration||0,type:'Music'});
    state.youtube=list;ytExtra=ytExtra.filter(x=>x.id!==t.id);syncTracks();save();
  }
  library();paintMain();paintYTResults();
}
async function removeYTTrack(id){
  state.onlineHistory=state.onlineHistory.filter(t=>t.id!==id);
  const wasSaved=ytSaved().some(x=>x.id===id);
  state.youtube=ytSaved().filter(x=>x.id!==id);
  await removeTrackEverywhere(id);
  syncTracks();save();render();
  message(wasSaved?'Removed from your saved songs':'Removed');
}
async function ytLinkMeta(videoId){
  const key=(state.ytApiKey||'').trim();
  if(key){
    try{
      const r=await fetch(youtubeVideosUrl([videoId],key));
      if(r.ok){
        const d=await r.json(),v=d&&Array.isArray(d.items)&&d.items[0];
        if(v){
          const parts=youTubeTitleParts({title:(v.snippet||{}).title,channelTitle:(v.snippet||{}).channelTitle});
          return {videoId,title:parts.title,artist:parts.artist,image:'https://i.ytimg.com/vi/'+videoId+'/mqdefault.jpg',duration:parseYouTubeDuration(v.contentDetails&&v.contentDetails.duration)};
        }
      }
      if(r.status===404||r.status===400)return null;
    }catch{}
  }
  try{
    const r=await fetch(youTubeOEmbedUrl(videoId));
    if(r.ok){
      const d=await r.json(),parts=youTubeTitleParts({title:d.title,channelTitle:d.author_name});
      return {videoId,title:parts.title,artist:parts.artist,image:/^https:\/\//.test(String(d.thumbnail_url||''))?d.thumbnail_url:'',duration:0};
    }
    if(r.status===400||r.status===404)return null;
  }catch{}
  // Unknown metadata is fine: the link can still be played without a key.
  return {videoId,title:'Video link',artist:'Online',image:'',duration:0};
}
async function resolveYTLink(videoId){
  if(!/^[A-Za-z0-9_-]{11}$/.test(videoId||''))return null;
  const id='yt'+videoId,existing=track(id);
  if(existing&&existing.yt)return existing;
  const meta=await ytLinkMeta(videoId);if(!meta)return null;
  const rec=ytTrack(meta);if(!rec)return null;
  if(!ytExtra.some(x=>x.id===rec.id))ytExtra.push(rec);
  syncTracks();
  return track(rec.id)||rec;
}
async function playYTLink(videoId){
  message('Loading song…');
  const t=await resolveYTLink(videoId);
  if(!t){message('That link could not be opened');return}
  select(t.id,[],'ytlink',true);
}
async function saveYTLink(videoId){
  const t=await resolveYTLink(videoId);
  if(!t){message('That link could not be opened');return}
  await saveYTTrack(t);
  message('Added to your saved songs');
}
function ytSettings(){
  const hasKey=ytHasUserKey();
  modal('Online search & playback',`<p>Songs play through the official embedded player, with its ads kept intact. <b>Searching needs no API key:</b> Lofi Music looks up matching songs through public search mirrors and plays them in the official player. No streams are extracted, proxied or downloaded.</p>
    <div class="dialogactions">${hasKey?`<p class="connected">${svg('circle-check',18)} Official search is ready</p>${option('ytclear','x','Remove API key')}`:`<p class="note">Using free keyless search. Public mirrors are run by volunteers, so search can occasionally be slow or unavailable — pasting a video link always works${ytServer?', and this server searches for you':''}.</p>`}${ytServer&&hasKey?'<p class="note">This server can also search for you. Playback still uses the official embedded player.</p>':''}</div>
    <p><b>Optional:</b> add your own free search API key for faster official search (about 100 searches per day on the free quota). It is stored only in this browser and is never required.</p>
    <div class="steps">
      <p><b>1.</b> Open <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud Console → Data API v3</a> and click <b>Enable</b>. No billing is needed.</p>
      <p><b>2.</b> Go to <b>Credentials → Create credentials → API key</b> and copy the key.</p>
      <p><b>3.</b> Recommended: restrict the key to HTTP referrers <code>${h(location.origin)}/*</code> and to the Data API v3.</p>
      <p><b>4.</b> Paste the key here and save.</p>
    </div>
    <form id="ytkeyform"><input id="ytkey" aria-label="Search API key" placeholder="Optional: search API key" value="${h(state.ytApiKey||'')}" autocomplete="off" spellcheck="false"><button class="primary">Save</button></form>
    <div class="dialogactions"><p class="note">Pasted video links work with or without a key. Online playback needs an internet connection. Phone browsers pause online songs when the browser is in the background or the screen locks; Lofi Music resumes from the same spot when you come back.</p></div>`);
  $('ytkeyform').onsubmit=e=>{
    e.preventDefault();state.ytApiKey=$('ytkey').value.trim();save();
    ytState={key:'',status:'idle',results:[]};ytCache.clear();syncTracks();
    dialog.close();render();
    message(state.ytApiKey?'Search API key saved — using official search':'Search API key cleared — using free keyless search');
  };
  setTimeout(()=>{if(!hasKey)$('ytkey')?.focus({preventScroll:true})},0);
}
function applyVolume(){
  audio.volume=state.volume;
  if(ytPlayer&&ytReady){try{ytPlayer.setVolume(Math.round(Math.max(0,Math.min(1,state.volume))*100))}catch{}}
}
async function removeTrackEverywhere(id,fallback){
  if(state.id===id)select(fallback||catalog[0].id,[],'p0',false,false);
  for(const k of ['likes','queue','past','recent','hidden'])state[k]=exclude(state[k]||[],id);
  for(const p of state.custom)p.ids=exclude(p.ids,id);
  delete state.plays[id];delete state.marks[id];
}
function detail(o){
  let ids=clean(o.ids);
  const liked=o.id==='liked',history=o.id==='history',files=o.id==='files',youtube=o.id==='youtube',artist=o.kind==='Artist';
  const more=o.editable?btn('edit:'+o.id,'pencil','Edit playlist')+btn('addsongs:'+o.id,'list-plus','Add songs'):
    files?btn('import','upload','Import audio'):youtube?btn('ytadd','plus','Add a song'):liked||history?'':artist?`<button class="outline" data-do="save:${o.id}">${state.saved.includes(o.id)?'Following':'Follow'}</button>`:btn('save:'+o.id,state.saved.includes(o.id)?'circle-check':'circle-plus','Save to Your Library',state.saved.includes(o.id)?'green':'',30);
  const count=ids.length;
  const by=o.artist||(o.editable||liked||files||history||youtube?'You':'Lofi Music');
  const artistAlbums=artist?albums.filter(a=>a.artistId===o.id).map(a=>a.id):[];
  const also=artist?shelf('Albums',artistAlbums,'album'):o.kind==='Album'?shelf('More like this',recs(track(ids[0])).slice(0,8),'similar'):o.editable&&count?shelf('Recommended',recs(track(ids[0])).filter(id=>!ids.includes(id)).slice(0,8),'additions'):'';
  const duration=ids.reduce((n,id)=>n+(track(id).duration||0),0);
  if(filter)ids=ids.filter(id=>(track(id).name+' '+track(id).artist).toLowerCase().includes(filter.toLowerCase()));
  if(sort!=='Custom order')ids.sort((a,b)=>sort==='Duration'?track(a).duration-track(b).duration:track(a)[sort==='Title'?'name':'artist'].localeCompare(track(b)[sort==='Title'?'name':'artist']));
  return `<div class="hero">${art(o,'coverHD')}<div><small>${o.kind}</small><h1>${h(o.name)}</h1>
  <div class="description">${h(o.description||'')}</div><b>${h(by)}</b> • ${qty(count)}${duration?' • '+clock(duration):''}</div></div>
  ${o.id==='p-mood-party'||o.id.startsWith('p-mood-set-')?`<button class="partyEdit" data-do="party:${o.id}">${svg('sparkles',17)}${o.id==='p-mood-party'?'Build a party set':'Edit party set'}</button>`:''}
  <div class="actions">${playBtn(o.id)}${btn('shuffle','shuffle','Shuffle',state.shuffle?'green':'',25)}${more}${btn('context:'+o.id,'ellipsis','More options','',25)}<label>${svg('search',18)}<input id="filter" placeholder="Filter" value="${h(filter)}" aria-label="Filter tracks"></label><button data-do="sort">${sort} ${svg('list',17)}</button></div>
  ${ids.length?'<div class="tablehead"><span>#　 Title</span><span>Album</span>'+svg('clock-3',16)+'</div>'+rows(ids):`<div class="empty"><h2>${filter?'No matches':liked?'Songs you like will appear here':youtube?'Search for songs above, or paste a video link in the search box':files?'Import your own MP3, M4A, WAV, FLAC or OGG files — free, on this device':history?'Your history starts with a play':'Add your first song'}</h2><button class="primary" data-do="${files?'import':o.editable?'addsongs:'+o.id:youtube?'ytadd':'browse'}">${files?'Choose files':o.editable?'Add songs':youtube?'Add a song':'Find music'}</button></div>`}
  ${also}`;
}
function heroImage(o){
  if(o&&o.image)return o.image;
  if(o&&Array.isArray(o.ids)){for(const id of o.ids){const t=track(id);if(t&&t.image)return t.image}}
  return '';
}
function paintMain(){
  const r=route(),m=$('main'),o=collection(r),section=sections[r.slice(4)];
  m.className=r==='home'?'feed':o?'detail':'other';
  const ranked=r==='home'?recs():[];
  const lead=r==='home'?track([...state.recent,...state.likes,...ranked].find(id=>isSong(id)&&!state.hidden.includes(id)&&!state.omitted.includes(id))):null;
  const banner=heroImage(o||lead);

  m.style.setProperty('--hero-img',banner?'url("'+banner.replace(/"/g,'%22')+'")':'none');
  m.classList.toggle('has-banner',!!banner&&(r==='home'||!!o));
  m.style.setProperty('--color',o?.id==='liked'?'#51379d':'#3b334e');
  if(r==='library'){library();return}
  m.innerHTML=(r!=='home'&&r!=='search'?btn('back','chevron-left','Back','mobileback',26):'')+
    (r==='home'?home(ranked):r==='search'?results():o?detail(o):section?shelf(section.name,section.ids,'expanded',true):home());
  if(r==='search')syncYTSearch();
}
function controls(big=false){
  const playing=!isPaused();
  return `<div class="controls">${btn('shuffle','shuffle','Shuffle',state.shuffle?'green dot':'',big?25:19)}
  ${btn('prev','skip-back','Previous','',big?31:21,true)}
  ${btn('toggle',playing?'pause':'play',playing?'Pause':'Play','playbutton',big?32:20,true)}
  ${btn('next','skip-forward','Next','',big?31:21,true)}
  ${btn('repeat',state.repeat===2?'repeat-1':'repeat','Repeat',state.repeat?'green dot':'',big?25:19)}</div>`;
}
function progress(){
  return `<div class="progress"><span class="elapsed">0:00</span><input class="seek" aria-label="Seek" type="range" min="0" max="1000" value="0"><span class="total">${fmt(now().duration)}</span></div>`;
}
function desktopQueue(){
  const box=$('desktopQueue');
  if(!box||!full||mobile())return;
  const scroll=box.scrollTop;
  const picks=suggestions(now(),10);
  box.innerHTML=`<div class="sidehead"><h2>Up next</h2>${state.queue.length?'<button data-do="clear">Clear queue</button>':chip('autoplay','Autoplay '+(state.auto?'on':'off'),state.auto)}</div>
    ${state.queue.map((id,i)=>row(id,i,'queue')).join('')}
    ${state.queue.length||!state.auto?'<h3>Recommended</h3>':''}
    ${picks.map((id,i)=>row(id,i,'suggestion')).join('')}
    ${!picks.length&&!state.queue.length?'<p>No more suggestions. Add songs from your library.</p>':''}`;
  box.scrollTop=scroll;
}
function playback(){
  const focused=controlRef(document.activeElement),queueTop=$('desktopQueue')?.scrollTop||0;
  const wasFull=!$('expanded').hidden;
  const t=now(),vol=state.volume,paused=isPaused(),videoBtn=t.yt?btn('video',showVideo?'video-off':'video',showVideo?'Hide video':'Show video',showVideo?'green':'',18):'';
  $('player').hidden=offline()&&!t.local;
  $('player').dataset.songId=t.id;
  $('player').innerHTML=`<div class="current"><button class="info" data-do="expand">${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>${heart(t.id)}${btn('toggle',paused?'play':'pause',paused?'Play':'Pause','phoneplay',24,true)}</div>
  <div class="transport">${controls()}${progress()}</div>
  <div class="utilities">${btn('panel:now','square-play','Now Playing view',panel==='now'?'green':'',18)}
  ${btn('timer','timer','Sleep timer',deadline?'green':'',18)}${btn('panel:queue','list-music','Queue',panel==='queue'?'green':'',20)}
  ${btn('mute',vol===0?'volume-x':vol<.5?'volume-1':'volume-2','Mute or unmute','',19)}
  <input type="range" aria-label="Volume" class="volume" min="0" max="100" value="${vol*100}" style="--pct:${vol*100}%">
  ${videoBtn}${btn('expand','maximize-2','Expand player','',18)}</div>`;
  $('player').style.setProperty('--tint','#484848');
  $('expanded').hidden=!full;
  if(!full)$('expanded').replaceChildren();
  if(full){
    $('expanded').style.setProperty('--tint','#302841');
    const cover=t.image?(resolvedCovers.get(t.image)||t.image):'';
    $('expanded').style.setProperty('--backdrop',cover?'url('+JSON.stringify(cover)+')':'none');
    $('expanded').innerHTML=`<div class="bigwrap"><div class="bighead">${btn('closefull','chevron-down','Close player','',28)}<div class="playingSource"><b>${h(collection(state.source)?.name||'Now Playing')}</b>${listenerBadge()}</div>${btn('context:'+t.id,'ellipsis','Song options','',25)}</div>
    <div class="playerStage"><div class="coverStage ${t.yt?'landscape':''}">${t.yt&&showVideo?'<div class="ytph" id="ytph"></div>':art(t,'coverHD')}</div><div class="bigtitle"><div class="lines"><b title="${h(t.name)}">${h(t.name)}</b><small title="${h(t.artist)}">${h(t.artist)}</small></div>${heart(t.id)}</div>
    ${progress()}${controls(true)}<div class="bigfoot">${btn('timer','timer','Sleep timer')}${t.yt?videoBtn:`<button data-do="speed">${state.speed}×</button>`}${btn('share:'+t.id,'share-2','Share') }${btn('panel:queue','list-music','Queue','phoneQueue')}
    <div class="desktopVolume">${btn('mute',vol===0?'volume-x':vol<.5?'volume-1':'volume-2','Mute or unmute')}<input type="range" aria-label="Volume" class="volume" min="0" max="100" value="${vol*100}" style="--pct:${vol*100}%"></div></div></div>
    <aside id="desktopQueue" aria-label="Up next"></aside></div>`;
  }
  syncYTBox();side();tick();syncToggles();syncVolume();
  if($('desktopQueue'))$('desktopQueue').scrollTop=queueTop;
  if(wasFull!==full){
    for(const id of ['top','workspace','player','mobile'])$(id).inert=full;
    const target=full?$('expanded').querySelector('[data-do="closefull"]'):
      mobile()&&panel?$('panel').querySelector('[data-do="closepanel"]'):$('player').querySelector('.info');
    target?.focus({preventScroll:true});
  }else restoreControl(focused);
}
function side(){
  desktopQueue();
  const el=$('panel');el.hidden=!panel;
  if(!panel)return;
  const t=now();
  const recommendations=suggestions(t,5);
  const suggested=(id,i)=>row(id,i,'suggestion');
  const source=t.yt?'Playing online':t.local?'On this device':'Playing';
  el.innerHTML=`<div class="sidehead"><h3>${panel==='queue'?'Queue':'Now Playing'}</h3>${btn('closepanel','x','Close panel')}</div>`+
    (panel==='queue'?`<h4>Now playing</h4>${row(t.id,0,'current')}<div class="sidehead"><h4>Next up</h4><button data-do="clear">Clear queue</button></div>${state.queue.map((id,i)=>row(id,i,'queue')).join('')||'<p>Your queue is empty.</p>'}
    <h4>Recommended</h4>${recommendations.map(suggested).join('')}`:
    `<button class="sideart" data-do="expand">${art(t,'coverHD')}</button><div class="bigtitle"><div class="lines"><b title="${h(t.name)}">${h(t.name)}</b><small title="${h(t.artist)}">${h(t.artist)}</small></div>${heart(t.id)}</div>
    <div class="box"><h3>${h(t.album)}</h3><p>${t.yt?'Online':h(t.genre)}</p>
    ${source}${t.yt?option('ytcopy:'+t.id,'link','Copy link'):t.artistId?option('open:'+t.artistId,'user-round','View artist'):''}</div>
    <div class="sidehead"><h4>Next in queue</h4><button data-do="panel:queue">Open queue</button></div>${state.queue[0]?row(state.queue[0],0,'queue'):state.auto?recommendations.slice(0,1).map(suggested).join(''):''}`);
}
function tick(){
  const time=ytActive?ytTime():(audio.getAttribute('src')?audio.currentTime:state.position||0);
  const raw=ytActive?(ytDuration||now().duration||0):(audio.duration||now().duration||0);
  const length=Number.isFinite(raw)&&raw>0?raw:1;
  document.querySelectorAll('.elapsed').forEach(e=>e.textContent=fmt(time));
  document.querySelectorAll('.total').forEach(e=>e.textContent=fmt(length));
  document.querySelectorAll('.seek').forEach(e=>{e.value=Math.round(1000*time/length);e.setAttribute('aria-valuetext',fmt(time)+' of '+fmt(length));e.style.setProperty('--pct',time/length*100+'%')});
  syncMediaSession();
}
function render(){document.body.classList.toggle('offline',offline());top();library();paintMain();playback()}
function go(id){
  if(full){full=false;playback()}
  if(mobile()){panel='';side()}
  if(route()===id){navigate();return}
  location.hash=id;
}
function navigate(){
  clearTimeout(searchPaintTimer);searchPaintTimer=0;
  const r=route();filter='';sort='Custom order';if(r!=='search')search='';
  if(isSong(r)){select(r,[],null,false);full=true;history.replaceState(null,'','#home')}
  if(r==='home')sections={};
  const paint=()=>{render();$('main').scrollTop=0};
  if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    try{document.startViewTransition(paint);return}catch{}
  }
  paint();
}
window.addEventListener('hashchange',navigate);
function persistPosition(){
  if(ytActive){
    // Keep the live spot instead of the zero the player reports after a mobile background stop.
    if(state.id===ytLoadedFor)state.position=ytResumePoint();
    save();return;
  }
  if(!audio.getAttribute('src'))return;
  state.position=audio.currentTime||0;
  save();
}
function pauseMedia(){if(ytActive){ytPause();handlePause()}else audio.pause()}
// ---- YouTube IFrame Player engine (official API: https://developers.google.com/youtube/iframe_api_reference) ----
function ytTime(){
  if(!ytActive)return 0;
  if(ytBgPaused)return ytResumePos||0;
  if(ytPlayer&&ytReady){
    try{const c=ytPlayer.getCurrentTime();if(Number.isFinite(c))return Math.max(0,c)}catch{}
  }
  return ytPaused?ytPos:Math.min(ytDuration||now().duration||Infinity,ytPos+Math.max(0,Date.now()-ytAt)/1000);
}
function ytResumePoint(){
  if(ytBgPaused)return ytResumePos||0;
  const cur=ytTime();
  return document.hidden&&ytResumePos>0.25&&cur<0.25?ytResumePos:cur;
}
function ytLoadApi(){
  if(window.YT&&window.YT.Player)return Promise.resolve(window.YT);
  if(ytApiPromise)return ytApiPromise;
  ytApiPromise=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ytApiPromise=null;reject(ytErr('sdk_timeout','Player API did not load'))},15000);
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)};
    if(!document.querySelector('script[data-yt-api]')){
      const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.async=true;s.dataset.ytApi='1';
      s.onerror=()=>{clearTimeout(timer);ytApiPromise=null;reject(ytErr('sdk','Player API is unavailable'))};
      document.head.appendChild(s);
    }
  });
  return ytApiPromise;
}
async function ytEnsurePlayer(){
  if(ytPlayer&&ytReady)return ytPlayer;
  if(ytPlayerPromise)return ytPlayerPromise;
  ytPlayerPromise=(async()=>{
    const YT=await ytLoadApi();
    if(ytPlayer&&ytReady)return ytPlayer;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(ytErr('sdk_timeout','Player did not start')),15000);
      const player=new YT.Player('ytplayer',{
        width:'240',height:'135',
        playerVars:{autoplay:0,controls:0,disablekb:1,fs:0,iv_load_policy:3,modestbranding:1,playsinline:1,rel:0,origin:location.origin},
        events:{
          onReady:()=>{
            clearTimeout(timer);ytPlayer=player;ytReady=true;
            // The shield above the iframe owns all pointer and focus input, so the player chrome stays hidden.
            try{const fr=player.getIframe&&player.getIframe();if(fr){fr.setAttribute('tabindex','-1');fr.setAttribute('aria-hidden','true')}}catch{}
            applyVolume();
            try{ytPlayer.setPlaybackRate(state.speed)}catch{}
            resolve(player);
          },
          onStateChange:onYTState,
          onError:onYTError
        }
      });
      ytPlayer=player;
    });
    return ytPlayer;
  })();
  try{return await ytPlayerPromise}catch(err){ytPlayer=null;ytReady=false;ytPlayerPromise=null;throw err}
}
function onYTState(e){
  if(!ytActive||ytAdvancing)return;
  const s=e&&e.data;
  if(s===1){ // playing
    const wasPaused=ytPaused;
    ytPaused=false;ytWantPlay=true;ytBgPaused=false;ytResumePos=0;
    try{
      const d=ytPlayer.getDuration();
      if(d>0&&Math.abs((now().duration||0)-d)>1.5){
        ytDuration=d;const t=now();t.duration=Math.round(d);
        const saved=ytSaved().find(x=>x.id===t.id);if(saved){saved.duration=t.duration;save()}
      }
    }catch{}
    if(wasPaused||!recorded)handlePlay();else syncPlaying();
  }else if(s===2){ // paused
    if(!ytPaused){
      ytPaused=true;
      // Hidden mobile pages have playback stopped by the embedded player. This is not a user
      // pause (ytWantPlay stays true), so remember where we were and resume when visible again.
      if(document.hidden&&ytWantPlay){
        const cur=ytTime(),pos=cur>0.25?cur:ytLastPos;
        ytBgPaused=true;
        if(!(ytResumePos>0.25)||(pos>0.25&&Math.abs(pos-ytResumePos)>1.5))ytResumePos=pos;
      }
      handlePause();
    }
  }else if(s===0){ // ended
    ytPaused=true;ytWantPlay=false;ytBgPaused=false;ytResumePos=0;
    ytAdvance();
  }
  tick();
}
// Retry only matching embeds, preserving library identity and queue.
let recovery=null;
function matchingVideos(t,results){
  const norm=v=>String(v||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const key=norm(t.name),artist=norm(t.artist);
  if(!key||!artist||artist==='online'||artist==='unknownartist')return [];
  return [...new Set(results.filter(x=>x&&/^[\w-]{11}$/.test(x.videoId)&&x.videoId!==t.yt&&
    norm(x.title)===key&&norm(x.artist).replace(/(?:vevo|topic)$/,'')===artist&&
    (!t.duration||!x.duration||Math.abs(t.duration-x.duration)<45)).map(x=>x.videoId))].slice(0,2);
}
async function onYTError(e){
  if(!ytActive||!ytWantPlay||ytAdvancing||ytLoadedFor!==state.id)return;
  const t=now(),code=e&&e.data;
  if([100,101,150].includes(code)){
    if(!recovery)recovery={busy:false,ids:null};
    const r=recovery;
    if(r.busy)return;
    r.busy=true;
    if(!r.ids){
      message('Looking for another version of this song…');
      if(t.yt==='PWgvGjAhvIw')r.ids=['jyyt0T-4dc4','M2l6Q3HdUXU'];
      else{
        let matches=[];
        try{if(t.artist!=='Online')matches=await Promise.race([ytSearchAPI(t.artist+' '+t.name+' official audio'),new Promise(done=>setTimeout(()=>done([]),5000))])}catch{}
        r.ids=matchingVideos(t,matches);
      }
    }
    r.busy=false;
    if(r!==recovery||!ytActive||!ytWantPlay||state.id!==t.id)return;
    if(r.ids.length){
      ytPos=0;ytAt=Date.now();ytResumePos=0;
      try{ytPlayer.loadVideoById(r.ids.shift());return}catch{}
    }
  }
  ytPaused=true;ytWantPlay=false;ytLoadedFor='';recovery=null;
  const reason=code===153?'YouTube could not identify this player.':[100,101,150].includes(code)?'No playable embed found for '+t.name+'.':'Playback error.';
  if(state.queue.length&&code!==153){
    message(reason+' Playing the next song.');
    select(state.queue[0],state.queue.slice(1),state.source);return;
  }
  playback();
  modal('Playback unavailable','<p>'+h(reason)+'</p><a target="_blank" rel="noopener" href="'+h(youtubeWatchUrl(t.yt))+'">Open on YouTube</a>');
}
function ytAdvance(){
  if(ytAdvancing)return;
  ytAdvancing=true;next(true);
}
function ytPause(){
  if(recovery?.busy){recovery=null;ytLoadedFor=""}
  if(!ytActive)return;
  ytPaused=true;ytWantPlay=false;ytPos=ytTime();ytAt=Date.now();ytLastPos=ytPos;ytBgPaused=false;ytResumePos=0;
  try{ytPlayer&&ytReady&&ytPlayer.pauseVideo()}catch{}
}
function ytSeek(sec){
  if(!ytActive)return;
  const dur=ytDuration||now().duration||0;
  const to=Math.max(0,dur?Math.min(dur,sec):sec);
  ytPos=to;ytAt=Date.now();ytLastPos=to;ytResumePos=to;
  try{if(ytPlayer&&ytReady)ytPlayer.seekTo(to,true)}catch{}
  tick();
}
async function ytPlay(t){
  if(!ytActive||!t.yt)return;
  ytAdvancing=false;ytWantPlay=true;
  // After a background stop the player has lost its place; seek back to it before resuming.
  const resumeAt=ytBgPaused&&ytLoadedFor===t.id?ytResumePos||0:0;
  try{
    const player=await ytEnsurePlayer();
    if(!ytActive||now().id!==t.id||!ytWantPlay)return;
    if(ytLoadedFor!==t.id){
      const start=Math.max(0,state.position||state.marks[t.id]||0);
      recovery=null;ytLoadedFor=t.id;
      if(start>1)player.loadVideoById({videoId:t.yt,startSeconds:start});
      else player.loadVideoById(t.yt);
    }else{
      if(resumeAt>0.5){try{player.seekTo(resumeAt,true)}catch{}}
      player.playVideo();
    }
  }catch(err){
    if(!ytActive)return;
    message('The player could not start. Check your connection and try again.');
    ytPaused=true;ytWantPlay=false;playback();
  }
}
function syncYTBox(){
  const box=$('ytbox'),t=now(),show=ytActive&&!!t.yt,visible=show&&showVideo;
  // The iframe stays mounted and playing while hidden: the audio-only class only moves it off screen.
  box.hidden=!show;
  box.classList.toggle('audio-only',show&&!showVideo);
  box.classList.toggle('big',visible&&full);
  if(!show)return;
  if(visible&&full){
    const ph=$('ytph');
    if(ph){
      const r=ph.getBoundingClientRect();
      if(r.width>0&&r.height>0){
        box.style.left=r.left+'px';box.style.top=r.top+'px';box.style.width=r.width+'px';box.style.height=r.height+'px';
        box.style.right='auto';box.style.bottom='auto';
      }
    }
  }else{
    for(const k of ['left','top','width','height','right','bottom'])box.style[k]='';
  }
}
function loadSong(){
  recovery=null;
  if(trackUrl){URL.revokeObjectURL(trackUrl);trackUrl=undefined}
  const t=now();
  const artwork=t.image?[{src:t.image}]:[{src:'icon512.png',sizes:'512x512',type:'image/png'}];
  const setMeta=()=>{if('mediaSession' in navigator&&'MediaMetadata' in window)navigator.mediaSession.metadata=new MediaMetadata({title:t.name,artist:t.artist,album:t.album,artwork})};
  ytAdvancing=false;
  if(t.yt){
    // Online songs play inside the official iframe; it is hidden by default but keeps playing.
    audio.pause();audio.removeAttribute('src');try{audio.load()}catch{}
    if(ytLoadedFor!==t.id){ytPaused=true;ytPos=0;ytAt=Date.now();ytDuration=t.duration||0;ytWantPlay=false;ytBgPaused=false;ytResumePos=0;ytLastPos=0}
    ytActive=true;
    applyVolume();setMeta();syncYTBox();return;
  }
  ytActive=false;ytLoadedFor='';ytWantPlay=false;ytBgPaused=false;ytResumePos=0;ytLastPos=0;
  try{ytPlayer&&ytReady&&ytPlayer.stopVideo()}catch{}
  trackUrl=URL.createObjectURL(t.blob);
  audio.src=trackUrl;
  audio.volume=state.volume;audio.playbackRate=state.speed;
  const start=state.position||state.marks[t.id]||0;
  if(start>0)audio.currentTime=start;
  setMeta();syncYTBox();
}
function resume(){
  if(offline()&&!now().local){message('Import audio to listen offline');return}
  const t=now();
  if(t.yt){
    if(!ytActive)loadSong();
    ytPlay(t);
    return;
  }
  if(state.equalizer?.some(n=>n))connectEQ();
  if(eqContext?.state==='suspended')eqContext.resume();
  if(!audio.getAttribute('src'))loadSong();
  audio.play().catch(e=>{if(e.name!=='AbortError')message('Playback unavailable. Try another track or format.')});
}
function select(id,queue,source,autoplay=true,keepPast=true){
  if(!track(id))return;
  if(offline()&&!track(id).local){message('This song needs internet');return}
  if(offline()){source='files';queue=queue.filter(key=>track(key)?.local)}
  persistPosition();
  if(keepPast&&state.id!==id)state.past=[state.id,...state.past].slice(0,80);
  state.id=id;state.queue=clean(queue);state.source=source;state.position=0;recorded=false;
  loadSong();save();if(autoplay)resume();playback();
}
function playSingle(id){
  if(state.id===id){if(isPaused())resume();else pauseMedia();return}
  select(id,state.source==='radio'?exclude(state.queue,id):[],'radio');
}
function startList(ids,id,source){
  let list=clean(ids);
  if(!list.length){message('Add some songs first');return}
  if(state.shuffle){list=shuffled(list);if(id)list=[id,...exclude(list,id)]}
  const start=Math.max(0,list.indexOf(id));
  select(list[start],list.slice(start+1),source);
}
function next(natural=false){
  if(natural&&state.repeat===2){
    if(ytActive){ytSeek(0);ytPaused=false;ytAt=Date.now();ytPlay(now())}
    else{audio.currentTime=0;resume()}
    return;
  }
  if(state.queue.length){select(state.queue[0],state.queue.slice(1),state.source);return}
  if(state.repeat===1){
    const ids=collection(state.source||'')?.ids||[state.id];startList(ids,null,state.source);return;
  }
  if((state.auto||!natural)&&now().type==='Music'){
    if((state.source==='files'||state.source?.startsWith('p-mood-'))){
      const pool=collection(state.source).ids;
      const choices=pool.filter(id=>id!==state.id);
      if(choices.length){
        const first=state.shuffle?shuffled(choices)[0]:choices[0];
        startList(pool,first,state.source);return;
      }
    }else{
      const [id]=suggestions(now(),1);if(id){select(id,[],'radio');return}
    }
  }
  if(ytActive){ytPause();ytPos=0;ytAt=Date.now();state.position=0;try{ytPlayer&&ytReady&&ytPlayer.seekTo(0,true)}catch{}}
  else{audio.pause();audio.currentTime=0;persistPosition()}
  playback();
}
function previous(){
  if(mediaTime()>3||!state.past.length){seek(0);return}
  if((state.source==='files'||state.source?.startsWith('p-mood-'))&&!collection(state.source).ids.includes(state.past[0])){seek(0);return}
  const [id,...rest]=state.past;state.past=rest;select(id,[state.id,...state.queue],state.source,true,false);
}
function seek(seconds){
  if(ytActive){ytSeek(seconds);return}
  if(!audio.getAttribute('src'))loadSong();
  audio.currentTime=Math.max(0,Math.min(audio.duration||now().duration,seconds));tick();
}
// A pause/resume needs a new glyph, not a new cover, queue or slider.
function syncPlaying(){
  if($('player').dataset.songId!==state.id){playback();return}
  const paused=isPaused(),label=paused?'Play':'Pause';
  for(const b of document.querySelectorAll('.playbutton,.phoneplay')){
    if(b.title===label)continue;
    b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML=svg(paused?'play':'pause',b.classList.contains('phoneplay')?24:b.closest('#expanded')?32:20,true);
  }
  const num=$('panel').querySelector('.current .num');
  if(num)num.innerHTML=paused?'1':svg('audio-lines',16);
  tick();
}
function handlePlay(){
  state.recent=[state.id,...exclude(state.recent,state.id)].slice(0,50);
  const current=now();
  if(current.yt&&!current.artistId){
    // Retain search-result metadata for the banner after a reload, without saving any media.
    state.onlineHistory=[current,...state.onlineHistory.filter(t=>t.id!==current.id&&state.recent.includes(t.id))];
  }
  if(!recorded){state.plays[state.id]=(state.plays[state.id]||0)+1;recorded=true}
  save();syncPlaying();library();paintMain();
}
function handlePause(){persistPosition();syncPlaying();paintMain()}
audio.onended=()=>{if(!ytActive)next(true)};
audio.onpause=()=>{if(!ytActive)handlePause()};
audio.onplay=()=>{if(!ytActive)handlePlay()};
audio.ontimeupdate=tick;
setInterval(()=>{if(!ytActive&&!audio.paused)persistPosition()},5000);
// Online progress, duration sync and natural end detection (the iframe player has no timeupdate event).
let ytTicks=0;
setInterval(()=>{
  if(!ytActive)return;
  tick();
  if(ytLoadedFor!==state.id||ytPaused||ytAdvancing)return;
  try{const c=ytPlayer&&ytReady?ytPlayer.getCurrentTime():NaN;if(Number.isFinite(c)&&c>=0&&(c>0.05||ytLastPos<1))ytLastPos=c}catch{}
  if(++ytTicks%12===0)persistPosition();
},400);
window.addEventListener('resize',()=>{if(ytActive)syncYTBox()});
matchMedia('(max-width: 760px)').addEventListener('change',()=>{if(full)playback()});
$('expanded').addEventListener('scroll',()=>{if(ytActive&&full)syncYTBox()});
window.addEventListener('pagehide',persistPosition);
document.addEventListener('freeze',persistPosition);
document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches?.('.art.photo img'))return;
  tryNextCover(img);
},true);
// Online songs in the embedded player are stopped by the browser while a phone tab is in the
// background. Keep the intended play state and pick up from the saved second when the page is
// visible again, so returning to the browser continues the song automatically.
function onVisibilityChange(){
  clearTimeout(resumeTimer);
  if(document.hidden){
    persistPosition();
    if(ytActive&&ytLoadedFor===state.id&&!ytPaused){
      const cur=ytTime(),pos=cur>0.25?cur:ytLastPos;
      if(pos>0.25||!ytResumePos)ytResumePos=Math.max(0,pos);
    }
    return;
  }
  if(ytActive&&ytLoadedFor===state.id&&ytPaused&&ytWantPlay){
    const interruptedId=state.id;
    resumeTimer=setTimeout(()=>{
      if(state.id!==interruptedId)return;
      if(document.hidden||!ytActive||ytLoadedFor!==state.id||!ytPaused||!ytWantPlay)return;
      if(!ytBgNotice){ytBgNotice=true;message('Your browser pauses online songs in the background - resuming where you left off')}
      ytPlay(now());playback();
    },120);
  }
}
document.addEventListener('visibilitychange',onVisibilityChange);
window.addEventListener('pageshow',onVisibilityChange);
window.addEventListener('focus',onVisibilityChange);
// Keep the OS media controls in sync with the embedded player, including its playback position.
function syncMediaSession(){
  if(!('mediaSession' in navigator))return;
  try{navigator.mediaSession.playbackState=isPaused()?'paused':'playing'}catch{}
  const stamp=Date.now();
  if(stamp-mediaPosAt<800)return;
  mediaPosAt=stamp;
  try{
    const d=mediaDuration(),p=mediaTime();
    if(Number.isFinite(d)&&d>0&&Number.isFinite(p))navigator.mediaSession.setPositionState({duration:d,playbackRate:state.speed||1,position:Math.min(d,Math.max(0,p))});
  }catch{}
}
if('mediaSession' in navigator)for(const [key,fn] of Object.entries({play:resume,pause:()=>pauseMedia(),nexttrack:()=>next(),previoustrack:previous,seekto:d=>seek(d.seekTime),seekbackward:d=>seek(mediaTime()-((d&&d.seekOffset)||10)),seekforward:d=>seek(mediaTime()+((d&&d.seekOffset)||10))})){
  try{navigator.mediaSession.setActionHandler(key,fn)}catch{}
}
function modal(title,content){
  dialog.innerHTML=`<div class="sidehead"><h2>${h(title)}</h2>${btn('dismiss','x','Close')}</div>${content}`;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
// Party setup stays local. A shared URL includes the filters and order seed.
function partyBuilder(id){
  const initial=partySettings(id||'');
  const p=initial||{lang:'hp',style:'',energy:'peak',crowd:'mid',artists:[],seed:0};
  let step=0;
  modal('Build a party set','<div id="partySetup"></div>');
  const root=$('partySetup');
  const pick=(field,key,name,selected,detail='')=>`<button type="button" data-party="${field}" value="${h(key)}" aria-pressed="${selected}"><span>${h(name)}</span>${detail?`<small>${h(detail)}</small>`:''}</button>`;
  function draw(){
    const tracks=partyMatches(step?p:{...p,energy:'flow'},state.hidden);
    const artists=new Map(tracks.map(([id])=>{const t=track(id);return [t.artistId,t.artist]}));
    if(step===2)p.artists=p.artists.filter(a=>artists.has(a));
    const heading=['What should we play?','Set the pace','Pick favourite artists'][step];
    const options=(field,labels,notes={})=>Object.entries(labels).map(([key,name])=>pick(field,key,name,
      ['lang','style'].includes(field)?p[field].includes(key):p[field]===key,notes[key])).join('');
    let body;
    if(step===0){
      body=`<p>Choose one or more languages.</p><div class="partyChoices triple">${options('lang',partyLanguages)}</div>
        <h4>Styles <span>Optional</span></h4><div class="partyChoices">${options('style',partyStyles)}</div>
        <p>Leave styles open to include every genre.</p>`;
    }else if(step===1){
      body=`<div class="partyChoices">${options('energy',partyEnergy,{peak:'High energy only',rise:'Build up slowly',flow:'Play a variety',late:'Ease into slower songs'})}</div>
        <h4>Who’s here?</h4><div class="partyChoices triple">${options('crowd',partyCrowds,{small:'Up to 6',mid:'7–20',big:'21+'})}</div>
        <p>${{small:'Familiar throwbacks come first.',mid:'We’ll balance favourites and fresh picks.',big:'Dance tracks take priority.'}[p.crowd]}</p>`;
    }else{
      body=`<p>Choose up to 8 artists to hear them earlier, or leave this open.</p>
        <div class="partyChoices artists">${[...artists].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,name])=>pick('artist',key,name,p.artists.includes(key))).join('')}</div>`;
    }
    const candidates=tracks.length;
    root.innerHTML=`<div class="partySteps" aria-label="Step ${step+1} of 3">${[0,1,2].map(i=>`<span class="${i<=step?'done':''}"></span>`).join('')}</div>
      <div class="partyBody"><h3 tabindex="-1">${heading}</h3>${body}</div>
      <div class="partySummary" role="status">${candidates?qty(candidates)+' · '+clock(tracks.reduce((n,[id])=>n+track(id).duration,0)):!p.lang?'Select a language to continue.':'No matches. Try another style or energy.'}</div>
      <div class="partyFoot"><button data-party="${step?'back':'original'}">${step?'Back':'Original Party mix'}</button>
      ${step===2?'<button class="partyPreview" data-party="next">Preview</button>':''}
      <button class="primary" data-party="${step===2?'start':'next'}" ${candidates?'':'disabled'}>${step===2?'Play set':'Continue'}</button></div>`;
    if(step===2&&p.artists.length>=8)root.querySelectorAll('[data-party=artist][aria-pressed=false]').forEach(b=>b.disabled=true);
  }
  root.onclick=e=>{
    const b=e.target.closest('[data-party]');if(!b||b.disabled)return;
    const field=b.dataset.party,key=b.value,scroll=root.querySelector('.partyBody').scrollTop;
    if(field==='original'){dialog.close();go('p-mood-party');return}
    if((field==='next'||field==='start')&&step===2){
      p.seed=Math.floor(Math.random()*1000000);
      const set=partySet(p,state.hidden);
      dialog.close();go(set.id);
      if(field==='start'&&set.ids.length)startList(set.ids,null,set.id);
      return;
    }
    if(field==='next')step++;
    else if(field==='back')step--;
    else if(field==='artist')p.artists=toggleIn(p.artists,key);
    else if(field==='lang'||field==='style')p[field]=p[field].includes(key)?p[field].replace(key,''):p[field]+key;
    else p[field]=key;
    draw();
    if(field==='back'||field==='next')root.querySelector('h3').focus({preventScroll:true});
    else{
      root.querySelector('.partyBody').scrollTop=scroll;
      root.querySelector('[data-party="'+field+'"][value="'+key+'"]')?.focus({preventScroll:true});
    }
  };
  draw();
}
function playlistEditor(id,seed){
  const list=id?collection(id):null;
  modal(list?'Edit details':'Create playlist',`<form id="editlist"><input aria-label="Name" required maxlength="80" id="listname" placeholder="Playlist name" value="${h(list?.name||'')}"><textarea aria-label="Description" maxlength="280" id="description" placeholder="Add a description (optional)">${h(list?.description||'')}</textarea><button class="primary">${list?'Save':'Create'}</button></form>`);
  $('listname').focus();
  $('editlist').onsubmit=e=>{
    e.preventDefault();const name=$('listname').value.trim();if(!name)return;
    const obj={name,description:$('description').value.trim()};
    const pid=id||'u'+uid();
    if(id)Object.assign(state.custom.find(x=>x.id===id),obj);
    else state.custom.unshift({...obj,id:pid,ids:seed?[seed]:[]});
    dialog.close();save();render();go(pid);
  };
}
function context(id){
  const t=track(id),o=item(id),inList=state.custom.find(x=>x.id===route());
  if(!o)return;
  if(o.id==='youtube'&&!t){modal(o.name,option('ytadd','plus','Add a song')+option('browse','search','Search music'));return}
  const pinned=state.pins.includes(id);
  const ytSavedItem=!!t?.yt&&ytSaved().some(x=>x.id===id);
  const options=[
    ['play:'+id,'play','Play'],
    ...(t?[
      ['like:'+id,'heart',state.likes.includes(id)?'Remove from Liked Songs':'Add to Liked Songs'],
      ['choose:'+id,'list-plus','Add to playlist'],
      ...(t.yt?[[ 'offline:'+id,'circle-arrow-down',locals.some(x=>x.sourceId===id)?'Play offline copy':'Add your file for offline listening']]:[]),
      ['nextup:'+id,'list-music','Play next'],
      ['enqueue:'+id,'list-end','Add to queue'],
      ...(inList?.ids.includes(id)?[['remove:'+id,'circle-minus','Remove from playlist'],['first:'+id,'arrow-up','Move to top']]:[]),
      ...(t.yt?[
        ...(!ytSavedItem&&!t.artistId?[['ytadd:'+id,'circle-plus','Add to your saved songs']]:[]),
        ['ytcopy:'+id,'link','Copy link'],
        ...(ytSavedItem?[['ytforget:'+id,'trash-2','Remove from your saved songs']]:[]),
        ...(t.artistId?[['open:'+t.artistId,'user-round','Go to artist']]:[]),
        ...(t.albumId?[['open:'+t.albumId,'album','Go to album']]:[]),
        ['radio:'+id,'radio','Go to song radio']
      ]:[
        ...(t.artistId?[['open:'+t.artistId,'user-round','Go to artist']]:[]),
        ...(t.albumId?[['open:'+t.albumId,'album','Go to album']]:[]),
        ['radio:'+id,'radio','Go to song radio'],
        ...(t.local?[['forget:'+id,'trash-2','Remove from this device']]:[])
      ]),
      ['hide:'+id,'circle-minus',state.hidden.includes(id)?'Allow in recommendations':'Not interested']
    ]:[
      ...(!o.editable&&!['liked','history','files','youtube','radio'].includes(id)?[['save:'+id,'library-big',state.saved.includes(id)?'Remove from Your Library':'Save to Your Library']]:[]),
      ...(o.editable||state.saved.includes(id)||id==='liked'?[['pin:'+id,'pin',pinned?'Unpin from library':'Pin in library']]:[]),
      ...(o.editable?[['edit:'+id,'pencil','Edit details'],['addsongs:'+id,'list-plus','Add songs'],['delete:'+id,'trash-2','Delete playlist']]:[]),
      ['enqueue:'+id,'list-end','Add to queue']
    ]),
    ...(route()==='home'?[['omit:'+id,'circle-minus','Remove from Home shortcuts']]:[]),
    ...(!t?.local&&!t?.yt&&!o.editable&&!['liked','files','history','radio','youtube'].includes(id)?[['share:'+id,'share-2','Share']]:[])
  ];
  modal(o.name,options.map(v=>option(...v)).join(''));
}
const presets={Flat:[0,0,0,0,0,0],Bass:[6,4,1,0,0,0],Vocal:[-3,-1,2,4,3,0],Acoustic:[3,2,0,2,3,3]};
const bands=[60,150,400,1000,2400,10000];
let eqContext,eqNodes,preamp;
function updateEQ(){
  if(!eqNodes)return;
  eqNodes.forEach((node,i)=>node.gain.setTargetAtTime(state.equalizer[i],eqContext.currentTime,.02));
  preamp.gain.setTargetAtTime(Math.pow(10,-Math.max(0,...state.equalizer)/20),eqContext.currentTime,.02);
}
function connectEQ(){
  if(eqContext||!window.AudioContext)return;
  eqContext=new AudioContext();
  const source=eqContext.createMediaElementSource(audio);
  preamp=eqContext.createGain();
  eqNodes=bands.map((freq,i)=>{
    const f=eqContext.createBiquadFilter();f.type=i===0?'lowshelf':i===5?'highshelf':'peaking';
    f.frequency.value=freq;f.Q.value=1;return f;
  });
  source.connect(preamp);eqNodes.reduce((node,next)=>node.connect(next),preamp).connect(eqContext.destination);
  eqContext.resume();updateEQ();
}
function showEqualizer(){
  if(!window.AudioContext){message('Equalizer unavailable on this device');return}
  state.equalizer=state.equalizer||presets.Flat.slice();
  connectEQ();updateEQ();
  modal('Equalizer','<div class="eqpresets">'+Object.keys(presets).map(p=>chip('preset:'+p,p,presets[p].join()===state.equalizer.join())).join('')+'</div>'+
    bands.map((freq,i)=>'<label class="eqrow"><span>'+freq+' Hz</span><input aria-label="'+freq+' Hz" data-band="'+i+'" type="range" min="-12" max="12" value="'+state.equalizer[i]+'" style="--pct:'+((state.equalizer[i]+12)/24*100)+'%"><span>'+state.equalizer[i]+' dB</span></label>').join(''));
}
function makePrompt(){
  modal('Prompted playlist','<p>Describe the music you want. Lofi Music looks for artists, genres, moods and tempos in your library.</p><form id="promptform"><textarea maxlength="180" id="prompt" required aria-label="Describe your mix" placeholder="Chill electronic music for a night drive"></textarea><button class="primary">Make playlist</button></form>');
  $('prompt').focus();
  $('promptform').onsubmit=e=>{
    e.preventDefault();const input=$('prompt').value.trim();if(!input)return;
    const ids=promptedMix(input,tracks,state);
    if(!ids.length){message('No songs available');dialog.close();return}
    const id='u'+uid();
    state.custom.unshift({id,ids,name:input.slice(0,70),description:'Made from your library'});
    dialog.close();save();render();go(id);
  };
}
function settings(){
  modal('Settings',

    option('import','upload','Import audio files')+option('open:files','folder-open','Offline music')+
    option('open:history','history','Listening history')+
    option('auto',state.auto?'circle-check':'circle-plus','Autoplay similar songs · '+(state.auto?'On':'Off'))+
    option('speed','audio-lines','Playback speed · '+state.speed+'×')+option('timer','timer','Sleep timer')+
    option('equalizer','sliders-horizontal','Equalizer')+option('stats','history','Your listening stats')+
    option('ytsettings','play','Online search & playback · '+(ytHasUserKey()?'Official API key':ytServer?'Server search':'Free search (no key)'))+
    option('resetprefs','rotate-ccw','Restore hidden songs and tiles')+
    (canInstall()?option('install','circle-arrow-down','Install App'):'')+
    (!nativePlayer&&'serviceWorker' in navigator?option('checkupdate','rotate-ccw',webUpdate?'Update and restart':'Check for updates'):'')+
    (location.hostname==='music.invalid'?option('androidupdate','rotate-ccw','Check for updates'):'')+option('keys','keyboard','Keyboard shortcuts')+
    '<p>Your library and listening history stay on this device. Likes and plays help choose your recommendations.</p>');

}
function choices(title,prefix,list){
  modal(title,list.map(v=>option(prefix+':'+v,'chevron-right',v)).join(''));
}
function addToPlaylist(pid,id){
  const list=state.custom.find(x=>x.id===pid);if(!list)return;
  if(!list.ids.includes(id))list.ids.push(id);
  save();library();paintMain();message('Added to '+list.name);
}
// Share links point at whatever public address the app is opened on (for example a custom
// domain) and fall back to the hosted site inside native apps that use a loopback address.
function shareBase(){
  const host=location.hostname;
  if(/^https?:$/.test(location.protocol)&&host&&!['localhost','127.0.0.1','music.invalid'].includes(host)&&!host.endsWith('.local'))return location.origin+location.pathname;
  return 'https://lofimusic.in/';
}
async function share(id){
  const shared=track(id);
  if(shared?.local){message('Local audio stays on this device');return}
  const url=shared?.yt?youtubeWatchUrl(shared.yt):shareBase()+'#'+id;
  try{
    if(navigator.share)await navigator.share({title:item(id).name,url});
    else {await navigator.clipboard.writeText(url);message('Link copied')}
  }catch(err){if(err.name!=='AbortError')modal('Share link','<input readonly value="'+h(url)+'">')}
}
async function act(spec,el){
  const [a,id,arg]=spec.split(':');
  if(dialog.open)dialog.close();
  const t=now();
  switch(a){
    case 'dismiss':break;
    case 'party':partyBuilder(id);break;
    case 'home':go('home');break;
    case 'back':if(history.length>1)history.back();else go('home');break;
    case 'forward':history.forward();break;
    case 'browse':search='';go('search');break;
    case 'open':if(track(id))playSingle(id);else go(id);break;
    case 'collapse':if(mobile())go('library');else $('workspace').classList.toggle('compact');break;
    case 'widen':$('workspace').classList.remove('compact');$('workspace').classList.toggle('widen');break;
    case 'libkind':libKind=libKind===id?'':id;library();break;
    case 'libsearch':libOpen=!libOpen;libQuery='';library();$(route()==='library'?'libquery2':'libquery')?.focus();break;
    case 'sortlib':choices('Sort Your Library','libsort',['Recents','Alphabetical','Creator']);break;
    case 'libsort':libSort=id;library();break;
    case 'sort':choices('Sort by','order',['Custom order','Title','Artist','Duration']);break;
    case 'order':sort=id;paintMain();break;
    case 'toggle':if(isPaused())resume();else pauseMedia();break;
    case 'video':showVideo=!showVideo;playback();break;
    case 'play':
      if(!isPaused()&&(isSong(id)?state.id===id:state.source===id)){pauseMedia();break}
      if(isSong(id))playSingle(id);
      else startList(route()===id&&activeList.length&&collection(id).ids.includes(activeList[0])?activeList:collection(id).ids,null,id);
      break;
    case 'row':if(route()==='search')playSingle(id);else if(id===state.id&&(!route().startsWith('p-mood-')||state.source===route())&&(ytActive||audio.getAttribute('src')))act('toggle');else startList(activeList,id,route());break;
    case 'ytrow':playSingle(id);break;
    case 'next':next();break;
    case 'prev':previous();break;
    case 'fast':seek(mediaTime()+15);break;
    case 'rewind':seek(mediaTime()-15);break;
    case 'shuffle':
      state.shuffle=!state.shuffle;
      if(state.shuffle){state.unshuffled=[...state.queue];state.queue=shuffled(state.queue)}
      else if(state.unshuffled){const old=state.unshuffled;state.queue.sort((a,b)=>old.indexOf(a)-old.indexOf(b));delete state.unshuffled}
      message('Shuffle '+(state.shuffle?'on':'off'));syncToggles();side();break;
    case 'repeat':state.repeat=(state.repeat+1)%3;message(['Repeat off','Repeat all','Repeat one'][state.repeat]);syncToggles();break;
    case 'mute':if(state.volume){state.lastVol=state.volume;state.volume=0}else state.volume=state.lastVol||.7;
      applyVolume();syncVolume();break;
    case 'expand':full=true;playback();break;
    case 'closefull':full=false;playback();break;
    case 'panel':if(id==='now'&&!mobile()){full=true;playback();break}panel=panel===id&&!full?'':id;full=false;playback();break;
    case 'closepanel':panel='';playback();break;
    case 'like':{
      state.likes=toggleIn(state.likes,id);
      message(state.likes.includes(id)?'Added to Liked Songs':'Removed from Liked Songs');
      const yes=state.likes.includes(id);
      for(const b of document.querySelectorAll('button[data-do="like:'+CSS.escape(id)+'"]')){
        b.classList.toggle('green',yes);
        b.title=yes?'Remove from Liked Songs':'Add to Liked Songs';
        b.setAttribute('aria-label',b.title);
        b.innerHTML=svg(yes?'circle-check':'circle-plus',20);
      }
      library();
      if(route()==='liked')paintMain();
      break;
    }
    case 'save':state.saved=toggleIn(state.saved,id);if(!state.saved.includes(id))state.pins=exclude(state.pins,id);
      message(state.saved.includes(id)?'Saved to Your Library':'Removed from Your Library');render();break;
    case 'context':context(id);break;
    case 'radio':sections.station={name:track(id).name+' Radio',ids:recs(track(id)).slice(0,16)};go('all-station');break;
    case 'hide':state.hidden=toggleIn(state.hidden,id);message(state.hidden.includes(id)?'Hidden from recommendations':'Recommendations restored');render();break;
    case 'omit':state.omitted=values([...state.omitted,id]);message('Removed from Home shortcuts');paintMain();break;
    case 'resetprefs':state.omitted=[];state.hidden=[];render();message('Hidden items restored');break;
    case 'pin':state.pins=toggleIn(state.pins,id);library();break;
    case 'suggest':select(el.closest('[data-song]').dataset.song,state.queue,state.source);break;
    case 'nextup':state.queue.unshift(id);side();message('Playing next');break;
    case 'enqueue':state.queue.push(...(track(id)?[id]:collection(id).ids));side();message('Added to queue');break;
    case 'unqueue':state.queue.splice(+id,1);side();break;
    case 'clear':state.queue=[];side();break;
    case 'up':case 'down':{
      const pos=+id+(a==='up'?-1:1);
      if(pos>=0&&pos<state.queue.length)state.queue.splice(pos,0,state.queue.splice(+id,1)[0]);
      const scope=el.closest('#desktopQueue,#panel')?.id;
      side();
      const moved=$(scope)?.querySelector('[data-do="jump:'+pos+'"]')?.closest('.song');
      if(moved){
        const target=moved.querySelector('[data-do="'+a+':'+pos+'"]:enabled')||moved.querySelector('.songtitle');
        target.focus({preventScroll:true});
        moved.scrollIntoView({block:'nearest'});
      }
      break;
    }
    case 'jump':select(state.queue[+id],state.queue.slice(+id+1),state.source);break;
    case 'create':modal('Create',option('newlist','list-plus','New playlist')+option('prompt','sparkles','Prompted playlist')+option('import','upload','Import audio files'));break;
    case 'prompt':makePrompt();break;
    case 'equalizer':showEqualizer();break;
    case 'preset':state.equalizer=presets[id].slice();showEqualizer();break;
    case 'stats':{
      const stats=Object.entries(state.plays).filter(([key])=>track(key)).sort((a,b)=>b[1]-a[1]);
      modal('Your listening stats','<p>'+stats.length+' different tracks • '+state.likes.length+' liked</p>'+stats.slice(0,10).map(([key,n],i)=>option('play:'+key,'play',(i+1)+'. '+track(key).name+' · '+n+(n===1?' play':' plays'))).join(''));break;
    }
    case 'newlist':playlistEditor(null,id);break;
    case 'edit':playlistEditor(id);break;
    case 'choose':modal('Add to playlist',option('newlist:'+id,'plus','New playlist')+state.custom.map(p=>option('add:'+p.id+':'+id,'list-music',p.name)).join(''));break;
    case 'addsongs':{
      const p=collection(id);
      modal('Add songs',tracks.filter(t=>!p.ids.includes(t.id)).map(t=>option('addmore:'+id+':'+t.id,'circle-plus',t.name+' · '+t.artist)).join('')||'<p>All tracks added.</p>');break;
    }
    case 'addmore':addToPlaylist(id,arg);act('addsongs:'+id);break;
    case 'add':addToPlaylist(id,arg);break;
    case 'remove':case 'first':{
      const p=state.custom.find(p=>p.id===route());p.ids=exclude(p.ids,id);if(a==='first')p.ids.unshift(id);render();break;
    }
    case 'delete':modal('Delete playlist?',option('confirm:'+id,'trash-2','Delete '+collection(id).name)+option('dismiss','x','Cancel'));break;
    case 'confirm':state.custom=state.custom.filter(x=>x.id!==id);state.pins=exclude(state.pins,id);go('home');library();break;
    case 'offline':{
      const copy=locals.find(x=>x.sourceId===id);
      if(copy){select(copy.id,[],'files');break}
      modal('Offline music','<p>This stream requires internet. Choose your own audio file for '+h(track(id).name)+' to save a copy on this device.</p>'+option('attach:'+id,'upload','Choose audio file'));
      break;
    }
    case 'attach':$('files').dataset.source=id;$('files').multiple=false;$('files').click();break;
    case 'import':delete $('files').dataset.source;$('files').multiple=true;$('files').click();break;
    case 'forget':modal('Remove local copy?',option('drop:'+id,'trash-2','Remove '+track(id).name)+option('dismiss','x','Cancel'));break;
    case 'drop':removeFile(id);break;
    case 'settings':settings();break;

    case 'autoplay':state.auto=!state.auto;side();break;
    case 'auto':state.auto=!state.auto;settings();break;
    case 'speed':choices('Playback speed','rate',['0.75','1','1.25','1.5','1.75','2']);break;
    case 'rate':
      if(ytActive&&ytPlayer&&ytReady){try{ytPlayer.setPlaybackRate(+id)}catch{}}
      state.speed=+id;audio.playbackRate=+id;playback();message('Speed · '+id+'×');break;
    case 'timer':modal('Sleep timer',[5,10,15,30,45,60].map(n=>option('sleep:'+n,'moon',n+' minutes')).join('')+(deadline?option('sleep:0','x','Cancel · '+Math.ceil((deadline-Date.now())/60000)+' min left'):''));break;
    case 'sleep':clearTimeout(timer);deadline=+id?Date.now()+id*60000:0;
      if(deadline)timer=setTimeout(()=>{pauseMedia();deadline=0;playback()},+id*60000);
      playback();message(deadline?'Stopping in '+id+' minutes':'Sleep timer off');break;
    case 'share':share(id);break;
    case 'ytadd':{
      if(!id){
        search='';go('search');setTimeout(()=>{(mobile()?$('qmobile'):$('query'))?.focus()},60);break;
      }
      const tr=track(id);if(tr&&tr.yt){await saveYTTrack(tr);message('Added to your saved songs')}break;
    }
    case 'ytforget':await removeYTTrack(id);break;
    case 'ytcopy':{
      const tr=track(id),url=tr&&tr.yt?youtubeWatchUrl(tr.yt):'';
      if(url){try{await navigator.clipboard.writeText(url);message('Link copied')}catch{modal('Link','<input readonly value="'+h(url)+'">')}}
      break;
    }
    case 'ytsettings':ytSettings();break;
    case 'ytretry':ytState={key:'',status:'idle',results:[]};ytPendingKey='';ytReqToken++;if(route()==='search')paintMain();break;
    case 'ytclear':state.ytApiKey='';save();ytState={key:'',status:'idle',results:[]};ytCache.clear();syncTracks();ytSettings();if(route()==='search')paintMain();message('Search API key removed');break;
    case 'ytlink':await playYTLink(id);break;
    case 'ytlinksave':await saveYTLink(id);break;
    case 'androidupdate':if(location.hostname==='music.invalid')location.href='/check-update';break;
    case 'checkupdate':
      if(webUpdate){applyUpdate();break}
      try{
        const reg=await navigator.serviceWorker.getRegistration();
        if(!reg)throw Error();
        await reg.update();
        if(reg.waiting){webUpdate=reg.waiting;message('Update ready. Choose Update and restart in Settings.')}
        else message(reg.installing?'Preparing update…':'Lofi Music is up to date.');
      }catch{message('Could not check for updates. Try again when online.')}
      break;
    case 'install':{
      if(!canInstall())break;
      const release='https://github.com/shashank4066/Music/releases/download/apps-latest/';
      modal('Install Lofi Music',`<nav class="downloads" aria-label="Download Lofi Music">
        <a href="${release}Music-Android.apk" download>${svg('circle-arrow-down',22)}<span>Android<small>APK · Android 8.0+ · Debug build</small></span></a>
        <a href="${release}Music-Windows-x64.zip" download>${svg('circle-arrow-down',22)}<span>Windows<small>ZIP · 64-bit · Extract and run Music.exe</small></span></a>
      </nav>
      ${installPrompt?option('installweb','circle-arrow-down','Install web app'):'<p>To install the web app, choose Install or Add to Home Screen in your browser menu.</p>'}
      <p>On iPhone or iPad, open Safari and tap Share → Add to Home Screen.</p>`);
      break;
    }
    case 'installweb':
      if(canInstall()&&installPrompt){installPrompt.prompt();installPrompt=null}
      break;
    case 'keys':modal('Keyboard shortcuts','<p>Space　Play or pause</p><p>← / →　Seek 10 seconds</p><p>Shift + ← / →　Previous or next</p><p>M　Mute</p><p>Ctrl + K　Search</p><p>Escape　Close player or queue</p>');break;
  }
  save();
}
function useStore(mode,fn){
  return new Promise((resolve,reject)=>{
    if(!db)return reject(Error('Storage unavailable'));
    const tx=db.transaction('audio',mode), req=fn(tx.objectStore('audio'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error);
  });
}
async function localLibrary(){
  try{
    db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('music-library',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('audio',{keyPath:'id'});
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    locals=await useStore('readonly',s=>s.getAll());
  }catch{message('Local imports need browser storage.')}
  locals=locals.filter(t=>t&&t.blob).map(t=>({...t,type:'Music',album:t.album||'Local Files'}));
  syncTracks();
  // Keep saved ids that still exist in the new catalog or the local library.
  const validCollection=id=>!!collection(id);
  state.likes=clean(state.likes);state.recent=clean(state.recent);state.hidden=clean(state.hidden);
  state.omitted=values(state.omitted.filter(validCollection));
  state.queue=clean(state.queue);state.past=clean(state.past);
  state.saved=values(state.saved.filter(validCollection));state.pins=values(state.pins.filter(validCollection));
  state.custom=state.custom.filter(p=>p&&p.id&&Array.isArray(p.ids)).map(p=>({...p,ids:clean(p.ids)}));
  if(!track(state.id)){state.id=catalog[0].id;state.position=0}
  if(state.source&&!isSong(state.source)&&!collection(state.source))state.source='p0';
  if(!saved.id)state.id=recs()[0]||catalog[0].id;
  window.addEventListener('offline',networkChanged);
  window.addEventListener('online',networkChanged);
  if(offline())prepareOffline();
  navigate();
}
function prepareOffline(){
  full=false;panel='';showVideo=false;
  if(dialog.open)dialog.close();
  if(!now().local){
    if(ytActive)pauseMedia();
    const first=locals.find(t=>t.sourceId===state.id)||locals[0];
    if(first)select(first.id,exclude(locals.map(t=>t.id),first.id),'files',false,false);
  }else{
    state.source='files';state.queue=state.queue.filter(id=>track(id)?.local);
  }
  state.unshuffled=[];save();
}
function networkChanged(){
  if(offline())prepareOffline();
  navigate();
  message(offline()?'Offline · Playing from this device':'Back online');
}
async function removeFile(id){
  await useStore('readwrite',s=>s.delete(id));
  if(state.id===id){
    const other=locals.find(t=>t.id!==id);
    if(other)select(other.id,[],'files',false,false);
    else{audio.pause();state.id=catalog[0].id;state.position=0;state.queue=[];state.source='p0';loadSong()}
  }
  locals=locals.filter(t=>t.id!==id);syncTracks();
  for(const k of ['likes','queue','past','recent','hidden'])state[k]=exclude(state[k],id);
  for(const p of state.custom)p.ids=exclude(p.ids,id);
  delete state.plays[id];delete state.marks[id];save();render();message('Removed local copy');
}
function getDuration(file){
  const url=URL.createObjectURL(file), el=new Audio();
  return new Promise(resolve=>{
    const finish=d=>{clearTimeout(timer);URL.revokeObjectURL(url);resolve(d)};
    const timer=setTimeout(()=>finish(0),12000);
    el.onloadedmetadata=()=>finish(Number.isFinite(el.duration)?el.duration:0);
    el.onerror=()=>finish(0);el.preload='metadata';el.src=url;
  });
}
$('files').onchange=async e=>{
  const source=track(e.target.dataset.source);
  const files=[...e.target.files].slice(0,source?1:undefined);
  delete e.target.dataset.source;e.target.multiple=true;
  e.target.value='';if(!files.length)return;
  let added=0;const imported=[];
  for(const blob of files){
    const duration=await getDuration(blob);if(!duration)continue;
    let parts=blob.name.replace(/\.[^.]+$/,'').split(' - ').map(s=>s.trim()).filter(Boolean);
    if(parts.length>1&&/^\d{1,3}[.)]?$/.test(parts[0]))parts=parts.slice(1); // drop leading track numbers
    const name=parts.length>1?parts.slice(1).join(' - '):(parts[0]||'Local audio');
    const artist=parts.length>1?parts[0]:'Local artist';
    const t={id:'f'+uid(),local:true,name,artist,album:'Local Files',genre:'Local',blob,duration,type:'Music'};
    if(source)Object.assign(t,{name:source.name,artist:source.artist,sourceId:source.id,image:source.image});
    try{
      // Persist actual bytes even if the Android document picker grants temporary access.
      t.blob=new Blob([await blob.arrayBuffer()],{type:blob.type});
      await useStore('readwrite',s=>s.put(t));locals.unshift(t);syncTracks();imported.push(t);added++}catch{message('Storage full or unavailable');break}
  }
  if(added){if(offline()&&!now().local)prepareOffline();go('files');render();message('Imported '+added+' of '+files.length+' files')}
  else message('Imported 0 of '+files.length+' files');
  // Enrich local files in the background with artwork and metadata from the iTunes Search API.
  // Audio always stays the imported file; one request at a time to respect iTunes rate limits.
  if(imported.length&&!source&&!offline())(async()=>{
    let changed=false;
    for(const t of imported){
      if(await enhanceLocalTrack(t)){
        changed=true;
        try{await useStore('readwrite',s=>s.put(t))}catch{}
      }
      await new Promise(r=>setTimeout(r,150));
    }
    if(changed){
      save();
      const active=document.activeElement,typing=active&&active.matches&&active.matches('input,textarea');
      library();
      if(!typing)paintMain();
      playback();
    }
  })();
};
let longTimer,suppress=false;
document.addEventListener('click',e=>{
  if(suppress){suppress=false;e.preventDefault();return}
  if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();return}
  const el=e.target.closest('[data-do]');
  if(!el||el.disabled)return;
  e.preventDefault();
  const ref=controlRef(el),keyboard=e.detail===0;
  act(el.dataset.do,el).then(()=>{
    const target=keyboard?restoreControl(ref):ref?.();
    clickFeedback(target);
  });
});
function menuTarget(el){
  return el.closest('[data-song]')?.dataset.song||el.closest('article')?.querySelector('[data-do^="open:"]')?.dataset.do.slice(5)||el.closest('.libitem')?.dataset.do.slice(5);
}
document.addEventListener('contextmenu',e=>{const id=menuTarget(e.target);if(id){e.preventDefault();context(id)}});
document.addEventListener('pointerdown',e=>{
  suppress=false;const id=menuTarget(e.target);
  if(id&&e.pointerType==='touch')longTimer=setTimeout(()=>{suppress=true;context(id)},550);
});
for(const event of ['pointermove','pointerup','pointercancel'])document.addEventListener(event,()=>clearTimeout(longTimer));
function refocus(id,pos){
  const el=$(id);if(!el)return;el.focus({preventScroll:true});try{el.setSelectionRange(pos,pos)}catch{}
}
// Typing is painted on a short trailing debounce so fast input never re-renders the whole
// search page for every keystroke. Leaving the search box flushes the pending paint.
let searchPaintTimer=0;
function flushSearchPaint(){
  clearTimeout(searchPaintTimer);searchPaintTimer=0;
  if(route()==='search'){paintMain();$('main').scrollTop=0}
}
document.addEventListener('input',e=>{
  const el=e.target,id=el.id,v=el.value,pos=el.selectionStart;
  if(el.classList.contains('volume')){state.volume=Math.max(0,Math.min(1,+v/100));applyVolume();syncVolume();save()}
  if(el.dataset.band!==undefined){state.equalizer[el.dataset.band]=+v;el.nextElementSibling.textContent=v+' dB';el.style.setProperty('--pct',((+v+12)/24*100)+'%');updateEQ();save()}
  if(el.classList.contains('seek'))seek(+v/1000*mediaDuration());
  if(id==='query'||id==='qmobile'){
    search=v;
    const wasSearch=route()==='search';
    if(!wasSearch)history.pushState(null,'','#search');
    clearTimeout(searchPaintTimer);
    const paint=()=>{
      searchPaintTimer=0;paintMain();$('main').scrollTop=0;
      if(id==='qmobile'){const box=$('qmobile');if(box){box.focus({preventScroll:true});const end=box.value.length;try{box.setSelectionRange(end,end)}catch{}}}
    };
    // The first keystroke from another page switches to Search immediately; later keystrokes
    // wait briefly so the local results and shelves are rebuilt once, not on every letter.
    if(!wasSearch)paint();else searchPaintTimer=setTimeout(paint,110);
  }
  if(id==='filter'){clearTimeout(searchPaintTimer);searchPaintTimer=setTimeout(()=>{paintMain();refocus('filter',$('filter')?.value.length||0)},80)}
  if(id.startsWith('libquery')){libQuery=v;library();refocus(id,v.length)}
});
document.addEventListener('focusout',e=>{if((e.target.id==='query'||e.target.id==='qmobile')&&searchPaintTimer)flushSearchPaint()});

document.addEventListener('keydown',e=>{
  if(dialog.open)return;
  if(e.key==='Escape'){if(full)act('closefull');else act('closepanel');return}
  if(e.key==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();(mobile()?$('qmobile'):$('query'))?.focus();return}
  if(e.target.matches('input,textarea')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.code==='Space'){
    if(e.target.matches('button:focus-visible'))return;
    e.preventDefault();if(!e.repeat)act('toggle');
  }
  if(e.key==='m')act('mute');
  if(e.key==='ArrowRight')e.shiftKey?next():seek(mediaTime()+10);
  if(e.key==='ArrowLeft')e.shiftKey?previous():seek(mediaTime()-10);
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('appinstalled',()=>{installed=true;installPrompt=null;top()});
standalone.addEventListener?.('change',top);
// Leave new versions waiting until the player closes or a listener restarts from Settings.
let restartRequested=false;
function applyUpdate(){
  if(!webUpdate)return;
  persistPosition();save();restartRequested=true;webUpdate.postMessage('activate');
}
if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)&&!nativePlayer){
  // Another tab may activate a new version while this one is playing.
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    webUpdate=null;
    if(restartRequested){restartRequested=false;location.reload()}
  });
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
    const watch=()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{
      if(w.state==='installed'&&navigator.serviceWorker.controller)webUpdate=w;
    })};
    reg.addEventListener('updatefound',watch);watch();
    if(reg.waiting)webUpdate=reg.waiting;
    setInterval(()=>reg.update().catch(()=>{}),6*3600000);
  }).catch(()=>message('Offline cache unavailable'));
}
if(/^https?:$/.test(location.protocol)&&location.hostname!=='music.invalid'&&!location.hostname.endsWith('.github.io')&&location.hostname!=='github.io'){
  fetch('/api/youtube/status').then(r=>r.ok?r.json():null).then(d=>{
    if(!d||!d.configured)return;
    ytServer=true;
    if(route()==='search'&&!['ok','pending'].includes(ytState.status)){ytState={key:'',status:'idle',results:[]};ytPendingKey='';paintMain()}
  }).catch(()=>{});
}
// Preserve the control the listener used when a larger view has to be rebuilt.
function controlRef(el){
  if(!el?.matches('button[data-do],input.volume,input.seek'))return null;
  const scope=el.closest('#desktopQueue,#player,#expanded,#panel,#main,#library,#mobile,#top');
  if(!scope)return null;
  const selector=el.dataset.do?'button[data-do="'+CSS.escape(el.dataset.do)+'"]':el.matches('.volume')?'input.volume':'input.seek';
  const index=[...scope.querySelectorAll(selector)].indexOf(el);
  return ()=>{
    if(el.isConnected)return el;
    return $(scope.id)?.querySelectorAll(selector)[index];
  };
}
function restoreControl(ref){
  const el=ref?.();
  if(el&&el.getClientRects().length&&!dialog.open&&document.activeElement===document.body)
    el.focus({preventScroll:true});
  return el;
}
function syncToggles(){
  for(const b of document.querySelectorAll('[data-do="repeat"],[data-do="shuffle"]')){
    const repeat=b.dataset.do==='repeat',on=repeat?!!state.repeat:state.shuffle;
    b.classList.toggle('green',on);
    b.classList.toggle('dot',on&&!!b.closest('.controls'));
    b.setAttribute('aria-pressed',String(!!on));
    if(repeat){
      const label=['Repeat off','Repeat all','Repeat one'][state.repeat];
      b.title=label;b.setAttribute('aria-label',label);
      b.innerHTML=svg(state.repeat===2?'repeat-1':'repeat',b.closest('#expanded')?25:19);
    }
  }
}
function syncVolume(){
  const vol=state.volume,icon=vol===0?'volume-x':vol<.5?'volume-1':'volume-2';
  for(const b of document.querySelectorAll('[data-do="mute"]')){
    if(b.dataset.icon!==icon){b.innerHTML=svg(icon,b.closest('#expanded')?22:19);b.dataset.icon=icon}
    b.title=vol?'Mute':'Unmute';b.setAttribute('aria-label',b.title);
  }
  for(const input of document.querySelectorAll('input.volume')){
    if(Number(input.value)!==Math.round(vol*100))input.value=Math.round(vol*100);
    input.style.setProperty('--pct',input.value+'%');
    input.setAttribute('aria-valuetext',input.value+'%');
  }
}
function clickFeedback(b){
  if(!b||!b.isConnected||!b.getClientRects().length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const icon=b.querySelector(':scope > svg');
  if(!icon?.animate)return;
  const liked=b.dataset.do.startsWith('like:')&&b.classList.contains('green');
  const direction=({prev:-1,next:1})[b.dataset.do];
  const frames=direction?['translateX(0)','translateX('+direction*3+'px)','translateX(0)']:
    liked?['scale(.76)','scale(1.22)','scale(1)']:['scale(.89)','scale(1.045)','scale(1)'];
  icon.animate(frames.map(transform=>({transform})),{duration:liked?270:185,easing:'cubic-bezier(.2,.65,.3,1)'});
}
// Shared only by tabs that have recently played audio. Never send track metadata.
const presenceURL='https://lofimusic-listeners.immensedrake1.chatgpt.site/listeners';
const webPresence=['https://lofimusic.in','https://www.lofimusic.in','https://music.invalid'].includes(location.origin);
let listenerCount=null;
function listenerBadge(){
  return webPresence?`<span class="listeners" title="Active Lofi Music sessions in the last 75 seconds" ${listenerCount===null?'hidden':''}>Lofi listeners online: <strong>${listenerCount??''}</strong></span>`:'';
}
function monitorListeners(){
  if(!webPresence)return;
  const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const tab=randomId(),key='lofi:presence';
  let listener='',active=false,last=0,request=0,leaving=false;
  function playing(){
    if(leaving)return false;
    try{return ytActive?!!(ytReady&&!ytPaused&&ytPlayer?.getPlayerState()===1):
      !audio.paused&&!audio.ended&&audio.readyState>=3}catch{return false}
  }
  function show(count){
    listenerCount=count;
    document.querySelectorAll('.listeners').forEach(el=>{
      el.hidden=count===null;
      el.querySelector('strong').textContent=count??'';
    });
  }
  async function refresh(force=false){
    if(globalThis.navigator?.onLine===false){show(null);return}
    const now=Date.now(),on=playing();
    if(!force&&on===active&&now-last<25000)return;
    if(!on&&!active&&(document.hidden||leaving))return;
    const seq=++request,post=on||active;
    if(on){
      const prior=readJSON(key,null);
      if(prior?.until>now&&/^[0-9a-f]{32}$/.test(prior.id))listener=prior.id;
      else if(!active||!listener)listener=randomId();
      writeJSON(key,{id:listener,until:now+90000});
    }
    active=on;last=now;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
    try{
      const response=await fetch(presenceURL,{method:post?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',
        body:post?listener+':'+tab+':'+(on?'1':'0'):undefined,keepalive:leaving,signal:controller.signal});
      if(!response.ok)throw Error();
      const {count}=await response.json();
      if(seq===request)show(Number.isSafeInteger(count)&&count>=0?count:null);
    }catch{if(seq===request)show(null)}finally{clearTimeout(timer)}
  }
  setInterval(()=>refresh(),1500);
  window.addEventListener('pagehide',()=>{leaving=true;refresh(true)});
  window.addEventListener('pageshow',()=>{leaving=false;refresh()});
  window.addEventListener('online',()=>refresh(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)});
  refresh();
}
async function boot(){
  monitorListeners();
  loadLibrary();
  syncTracks();
  await localLibrary();
  save();
}
boot();
})();
