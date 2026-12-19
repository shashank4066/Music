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
let saved={};
try{saved=JSON.parse(localStorage.getItem('music-v1'))||{}}catch{}
const state=Object.assign({
  name:'Music Fan',likes:[],saved:['p0','p1','p4','p3','p6','p2','r6','r13','r0','a7','a9'],
  custom:[],recent:[],plays:{},hidden:[],omitted:[],searches:[],pins:['liked'],
  shuffle:false,repeat:0,auto:true,volume:.7,speed:1,marks:{},id:'t17',queue:[],past:[],source:'p0',position:0,
  spotify:[],previews:[],youtube:[],ytApiKey:'',spClientId:'',spAuth:null
},saved);
if(!Array.isArray(state.spotify))state.spotify=[];
if(!Array.isArray(state.previews))state.previews=[];
if(!Array.isArray(state.youtube))state.youtube=[];
if(typeof state.ytApiKey!=='string')state.ytApiKey='';
if(!state.spAuth||typeof state.spAuth!=='object')state.spAuth=null;
const save=()=>{try{localStorage.setItem('music-v1',JSON.stringify(state))}catch{}};
let toastTimer,installPrompt,timer,deadline=0,search='',category='All',libKind='',libQuery='',libSort='Recents',libOpen=false;
let panel='',full=false,sort='Custom order',filter='',activeList=[],trackUrl,recorded=false;
const mobile=()=>matchMedia('(max-width: 760px)').matches;
let db,locals=[],tracks=[];
const spSaved=()=>Array.isArray(state.spotify)?state.spotify:[];
const spErr=(code,text)=>{const e=Error(text||code);e.code=code;return e};
let spSearchState={key:'',status:'idle',results:[]},spCache=new Map(),spDebounce=0,spReqToken=0,spPendingKey='',spServer=false;
let spPlayer=null,spSdkPromise=null,spDeviceId='',spReady=false,spActive=false,spLoadedFor='',spPaused=true,spPos=0,spAt=0,spDuration=0,spAdvancing=false,spRefreshing=null,spActivated=false;
const itSaved=()=>Array.isArray(state.previews)?state.previews:[];
let itState={key:'',status:'idle',results:[]},itCache=new Map(),itDebounce=0,itReqToken=0,itPendingKey='';
const ytSaved=()=>Array.isArray(state.youtube)?state.youtube:[];
let ytState={key:'',status:'idle',results:[]},ytCache=new Map(),ytDebounce=0,ytReqToken=0,ytPendingKey='',ytServer=false,ytExtra=[];
let ytPlayer=null,ytApiPromise=null,ytPlayerPromise=null,ytReady=false,ytActive=false,ytLoadedFor='',ytPaused=true,ytPos=0,ytAt=0,ytDuration=0,ytAdvancing=false,ytWantPlay=false;
function syncTracks(){
  // Keep the currently playing stream track (YouTube/Spotify) resolvable even after its
  // search results change or it is removed from the saved list mid-playback.
  const active=tracks.find(t=>t.id===state.id&&(t.yt||t.sp));
  const next=[...catalog,...spoken,...locals,...itSaved(),...spSaved(),...ytSaved(),...ytExtra,...(ytState.status==='ok'?ytState.results:[]),...(spSearchState.status==='ok'?spSearchState.results:[]),...(itState.status==='ok'?itState.results:[])];
  if(active&&!next.some(t=>t.id===active.id))next.push(active);
  tracks=next;
}
syncTracks();
const track=id=>tracks.find(t=>t.id===id);
const now=()=>track(state.id)||catalog[0];
const isSong=id=>!!track(id);
const clean=ids=>ids.filter(isSong);
const route=()=>location.hash.slice(1)||'home';
const recs=(anchor,off=0)=>recommend(tracks,state,anchor,off);
// Playback engine: local/catalog songs use the <audio> element, Spotify songs use the Web Playback
// SDK, and YouTube songs use the official YouTube IFrame Player embedded in the page.
function isPaused(){return spActive?spPaused:ytActive?ytPaused:audio.paused}
function spTime(){
  if(!spActive)return 0;
  if(spPaused)return spPos;
  const end=spDuration||now().duration||Infinity;
  return Math.min(end,spPos+Math.max(0,Date.now()-spAt)/1000);
}
function mediaTime(){return spActive?spTime():ytActive?ytTime():audio.currentTime}
function mediaDuration(){return spActive?(spDuration||now().duration||0):ytActive?(ytDuration||now().duration||0):audio.duration}
function message(text){
  clearTimeout(toastTimer);$('toasts').textContent=text;$('toasts').classList.add('visible');
  toastTimer=setTimeout(()=>$('toasts').classList.remove('visible'),2600);
}
function collection(id){
  if(!id)return null;
  const custom=state.custom.find(x=>x.id===id);if(custom)return {...custom,art:track(custom.ids[0])?.art??-2,kind:'Playlist',editable:true};
  const mix=mixes.find(x=>x.id===id);if(mix)return mix;
  const dailyMix=daily.find(x=>x.id===id);
  if(dailyMix){
    const seed=catalog[dailyMix.art*2], picks=recs(seed,dailyMix.art);
    return {...dailyMix,ids:[...(!state.hidden.includes(seed.id)?[seed.id]:[]),...picks].slice(0,14)};
  }
  if(id==='liked')return {id,name:'Liked Songs',art:-1,ids:clean(state.likes),kind:'Playlist'};
  if(id==='spotify')return {id,name:'Spotify',art:-3,ids:spSaved().map(t=>t.id),kind:'Playlist'};
  if(id==='youtube')return {id,name:'YouTube',art:-3,ids:ytSaved().map(t=>t.id),kind:'Playlist'};
  if(id==='previews')return {id,name:'Previews',art:-3,ids:itSaved().map(t=>t.id),kind:'Playlist'};
  if(id==='files')return {id,name:'Local Files',art:-2,ids:locals.map(t=>t.id),kind:'Folder'};
  if(id==='history')return {id,name:'Recently played',art:8,ids:clean(state.recent),kind:'History'};
  if(id==='discover')return {id,name:'Discover Weekly',art:9,ids:recommend(tracks,state,null,9,7).slice(0,18),kind:'Playlist'};
  if(id==='radio')return {id,name:now().name+' Radio',art:now().art,ids:recs(now()).slice(0,18),kind:'Radio'};
  if(id==='show'||id==='book'){
    const t=spoken[id==='show'?0:2];
    return {id,name:t.album,artist:t.artist,kind:id==='show'?'Podcast':'Audiobook',art:t.art,ids:spoken.filter(x=>x.type===t.type).map(x=>x.id)};
  }
  const index=Number(id.slice(1)),a=albums[index];
  if(a&&['r','a'].includes(id[0])){
    const artist=id[0]==='r';return {id,art:a.art,name:artist?a.artist:a.name,kind:artist?'Artist':'Album',artist:a.artist,ids:catalog.filter(t=>t.art===a.art).map(t=>t.id)};
  }
  if(id[0]==='g'&&genres[index])return {id,name:genres[index],art:catalog.find(t=>t.genre===genres[index]).art,kind:'Genre',ids:tracks.filter(t=>t.genre===genres[index]).map(t=>t.id)};
  return null;
}
function item(id){return track(id)||collection(id)}
function describe(o){
  if(o.id==='liked')return 'Playlist • '+qty(o.ids.length);
  if(o.id==='spotify')return qty(o.ids.length)+' saved';
  if(o.id==='youtube')return qty(o.ids.length)+' saved · full songs';
  if(o.id==='previews')return qty(o.ids.length)+' saved · 30s previews';
  if(o.id==='files')return o.ids.length+' files';
  if(o.kind==='Artist')return 'Artist';
  if(o.kind==='Album')return 'Album • '+o.artist;
  if(o.kind==='Playlist')return 'Playlist • '+(o.editable?state.name:'Music');
  return o.artist||o.kind;
}
function art(o,extra=''){
  if(o.image)return `<span class="art photo ${o.kind==='Artist'?'round':''} ${extra}"><img src="${h(o.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
  const n=o.art, mix=o.stripe, icon=n===-1?svg('heart',32,true):n<0?svg('music-2',32):'';
  const style=n>=0?`--x:${n%4*100/3}%;--y:${Math.floor(n/4)*100/3}%;`:'';
  return `<span class="art ${n===-1?'purple':n<0?'emptyart':''} ${o.kind==='Artist'?'round':''} ${mix?'mixart':''} ${extra}" style="${style}${mix?'--stripe:'+mix:''}">${icon}${mix?logo+'<b>'+h(o.name)+'</b>':''}</span>`;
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
  const caption=o.stripe?values(o.ids.map(id=>track(id)?.artist)).slice(0,3).join(', ')+ ' and more':o.id==='discover'?'Fresh picks based on your taste':o.kind==='Playlist'?values(o.ids.map(id=>track(id)?.artist)).slice(0,3).join(', '):o.kind==='Artist'?'Artist':o.artist||o.kind;
  return `<article class="card"><button class="cardlink" data-do="open:${o.id}">${art(o)}${o.stripe?'':'<b>'+h(o.name)+'</b>'}<span class="caption">${h(caption)}</span></button>${playBtn(o.id,'hoverplay')}${btn('context:'+o.id,'ellipsis','Options for '+o.name,'cardmore',18)}</article>`;
}
let sections={};
function shelf(name,ids,key,all=false){
  if(!ids.length)return '';
  sections[key]={name,ids};
  return `<section class="shelf"><div class="heading"><h2>${h(name)}</h2>${!all&&ids.length>4?'<button class="showall" data-do="open:all-'+key+'">Show all</button>':''}</div><div class="cards ${all?'allcards':''}">${ids.map(id=>card(item(id))).join('')}</div></section>`;
}
function row(id,i,mode=''){
  const t=track(id); if(!t)return '';
  const queue=mode==='queue',active=state.id===id;
  const action=queue?'jump:'+i:mode==='current'?'toggle':'row:'+id;
  return `<div class="song ${active?'active':''} ${mode}" data-song="${id}">
    <button class="songtitle" data-do="${action}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>
    ${queue?btn('up:'+i,'arrow-up','Move up','',16)+btn('down:'+i,'arrow-down','Move down','',16)+btn('unqueue:'+i,'x','Remove from queue','',17):
      `<button class="albumname" data-do="open:${t.local?'files':t.file?t.type==='Podcasts'?'show':'book':t.sp?'spotify':t.yt?'youtube':t.it?'previews':'a'+t.art}">${h(t.album)}</button>${heart(id)}<span class="duration">${fmt(t.duration)}</span>${btn('context:'+id,'ellipsis','Options for '+t.name,'',19)}`}
  </div>`;
}
function rows(ids){
  activeList=clean(ids);
  return `<div class="songlist">${activeList.map((id,i)=>row(id,i)).join('')}</div>`;
}
function top(){
  $('top').innerHTML=`<div class="brand"><button data-do="home">${logo}Music</button>${btn('back','chevron-left','Go back','',24)}${btn('forward','chevron-right','Go forward','',24)}</div>
    <div class="find">${btn('home','house','Home','homebtn',25,route()==='home')}<label class="searchbox">${svg('search',25)}<input id="query" value="${h(search)}" autocomplete="off" placeholder="What do you want to play?" aria-label="Search music">${btn('browse','panels-top-left','Browse','',23)}</label></div>
    <div class="profile"><button class="install" data-do="install">${svg('circle-arrow-down',17)}Install App</button>${btn('new','bell','What’s new','',19)}${btn('open:history','history','Listening history','',20)}${avatar()}</div>`;
  $('mobile').innerHTML=[['home','house','Home'],['browse','search','Search'],['open:library','library-big','Your Library'],['create','plus','Create']].map(([a,icon,name],i)=>{
    const active=['home','search','library'][i]===route();
    return `<button class="${active?'white':''}" data-do="${a}">${svg(icon,24,i===0&&active)}${name}</button>`;
  }).join('');
}
function avatar(){return `<button class="avatar" aria-label="Profile and settings" data-do="settings">${h(state.name[0].toUpperCase())}</button>`}
function library(){
  const ids=values([...state.pins,...state.custom.map(c=>c.id),...state.saved,'liked','spotify','youtube','previews','files']);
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
function home(){
  const spokenOnly=['Podcasts','Audiobooks'].includes(category);
  const base=['liked','p0','p1','p2','p3','p4','p5','p6','p7','p8','p9','p10'];
  const pins=values([...state.custom.map(x=>x.id),...state.recent.filter(id=>track(id)?.type==='Music').slice(0,2),...(spSaved().length?['spotify']:[]),...(ytSaved().length?['youtube']:[]),...(itSaved().length?['previews']:[]),...base]).filter(id=>!state.omitted.includes(id)).slice(0,8);
  return `<div class="homechips">${avatar()}${['All','Music','Podcasts','Audiobooks'].map(k=>chip('category:'+k,k,k===category)).join('')}</div>`+
   (spokenOnly?
   shelf(category==='Podcasts'?'Podcasts':'Audiobooks',[category==='Podcasts'?'show':'book'],'spoken')+'<h2>'+(category==='Podcasts'?'Episodes':'Chapters')+'</h2>'+rows(tracks.filter(t=>t.type===category).map(t=>t.id)):
   `<div class="quick">${pins.map(id=>tile(item(id))).join('')}</div>`+
   shelf(state.name==='Music Fan'?'Made For You':'Made For '+state.name,daily.map(x=>x.id),'daily')+
   shelf('Picked for you',uniquePicks(),'picks')+
   (state.recent.length?shelf('Recently played',clean(state.recent).filter(id=>!state.omitted.includes(id)),'recents'):'')+
   shelf('Your favorite artists',albums.map(a=>'r'+a.art),'artists')+
   shelf('More of what you like',['discover','p8','p6','p9','p10','p1','p11','p4'],'more')+
   (category==='All'?shelf('Podcasts and audiobooks',['show','book'],'spoken'):''));
}
function uniquePicks(){
  const ids=recs(),seen=new Set(),picks=[];
  for(const id of ids){
    const key=track(id).local?id:track(id).art;
    if(!seen.has(key)){picks.push(id);seen.add(key)}
  }
  return picks.slice(0,12);
}
function importCard(){
  return `<div class="importcard"><div class="lines"><b>Play full songs free — from YouTube or your files</b><small>Search YouTube above for whole songs through YouTube's official player, or import MP3, M4A, WAV, FLAC and OGG files that stay on this device. Artwork and metadata for local files are filled in from the iTunes Search API.</small></div><button class="primary" data-do="import">Import audio files</button></div>`;
}
function results(){
  const q=search.trim().toLowerCase();
  const field=`<div class="mobilequery"><h1>Search</h1><input aria-label="Search" id="qmobile" type="search" value="${h(search)}" placeholder="What do you want to play?"></div>`;
  if(!q)return field+importCard()+`<h2>Browse all</h2><div class="genres">${genres.map((g,i)=>{
    const a=albums.find(a=>a.genre===g);
    return `<button data-do="open:g${i}" style="background:${a.color}">${h(g)}${art(a)}</button>`;
  }).join('')}</div>`+shelf('Explore playlists',mixes.map(x=>x.id),'explore',true);
  const group=values([...mixes,...daily,...state.custom,...albums,...albums.map(a=>collection('r'+a.art)),collection('show'),collection('book')].filter(o=>o.name.toLowerCase().includes(q)).map(o=>o.id));
  const ids=tracks.filter(t=>[t.name,t.artist,t.album,t.genre,t.type].join(' ').toLowerCase().includes(q)).map(t=>t.id);
  const spLink=!!spotifyTrackFromLink(search.trim()),ytLink=!spLink&&!!youtubeVideoFromLink(search.trim());
  const youtube=spLink?'':`<section class="spsearch ytsearch" id="ytsearch"><div class="heading"><h2>YouTube · Full songs</h2><span class="spstatus">${ytHasUserKey()||ytServer?'Free · official player, full length':'Free · no API key needed'}</span></div><div id="ytresults">${ytResultsHTML()}</div></section>`;
  const previews=spLink||ytLink?'':`<section class="itsearch" id="itsearch"><div class="heading"><h2>30-second previews</h2><span class="spstatus">iTunes Search API · clips only, not full songs</span></div><div id="itresults">${itResultsHTML()}</div></section>`;
  const spotify=ytLink?'':`<section class="spsearch" id="spsearch"><div class="heading"><h2>Spotify</h2><span class="spstatus">${spSaved().length?'Library · '+spSaved().length+' saved':''}</span></div><div id="spresults">${spResultsHTML()}</div></section>`;
  return field+(ids.length?'<h2>Songs and episodes</h2>'+rows(ids):'')+shelf('Artists, albums and playlists',group,'matches',true)+(!ids.length&&!group.length&&!ytLink?'<div class="empty"><h2>Nothing in your library for “'+h(search)+'”</h2>Search YouTube for full songs below, import your own audio files, or paste a YouTube link.</div>':'')+youtube+previews+importCard()+spotify;
}
// ---- Spotify search (official Web API) ----
const spSearchKey=q=>q.toLowerCase().trim();
function spKeyForCurrent(){const q=search.trim();return q.length>=2?spSearchKey(q):''}
function spTrack(r){
  if(!r||!r.spotifyId)return null;
  return {id:'sp'+r.spotifyId,sp:r.spotifyId,uri:r.uri||('spotify:track:'+r.spotifyId),name:r.title||'Spotify track',artist:r.artist||'Spotify',album:r.album||'Spotify',genre:'Spotify',art:-3,image:r.image||'',duration:+r.duration||0,type:'Music'};
}
function spRow(t,i){
  const active=state.id===t.id,saved=spSaved().some(x=>x.id===t.id);
  return `<div class="song spsong ${active?'active':''}" data-song="${t.id}">
    <button class="songtitle" data-do="sprow:${t.id}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}${t.duration?' · '+fmt(t.duration):''}</small></span></button>
    <span class="spbadge">Spotify</span>
    ${btn('spadd:'+t.id,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','spaddbtn '+(saved?'green':''),19)}
    ${btn('enqueue:'+t.id,'list-end','Add to queue','',19)}
    ${btn('context:'+t.id,'ellipsis','Options for '+t.name,'',19)}
  </div>`;
}
function spLinkHTML(trackId){
  const t=spTrack({spotifyId:trackId,title:'Spotify track',artist:'Spotify',uri:'spotify:track:'+trackId});
  return `<div class="splinkcard">${art(t)}<div class="lines"><b>Spotify track link</b><small>Import this track's details from Spotify</small></div>${btn('spurl:'+trackId,'plus','Import from Spotify','spimport',22)}</div>`;
}
function spResultsHTML(){
  const key=spKeyForCurrent();if(!key)return '';
  const linkId=spotifyTrackFromLink(search.trim());
  if(linkId)return spLinkHTML(linkId);
  const st=spSearchState.key===key?spSearchState:null;
  if(!st||st.status==='pending')return `<p class="sphint spload">${svg('audio-lines',18)} Searching Spotify…</p>`;
  if(st.status==='need_auth')return `<div class="sphint"><p>Connect Spotify to search millions of songs in real time and play them with the Spotify Web Playback SDK (Premium required for in-app playback).</p>${option((state.spClientId?'spconnect':'spsettings'),'play',state.spClientId?'Connect Spotify':'Set up Spotify')}<p class="spnote">Or paste a Spotify track link in the search box.</p></div>`;
  if(st.status==='rate_limit')return `<div class="sphint"><p>Spotify is rate-limiting requests right now. Wait a moment and type again.</p></div>`;
  if(st.status==='error')return `<div class="sphint"><p>Spotify search failed. Check your connection or reconnect your Spotify account.</p>${option('spsettings','settings','Spotify settings')}</div>`;
  if(!st.results.length)return `<p class="sphint">No Spotify tracks for “${h(search.trim())}”.</p>`;
  return `<div class="songlist">${st.results.map((t,i)=>spRow(t,i)).join('')}</div>`;
}
function paintSPResults(){const box=$('spresults');if(box)box.innerHTML=spResultsHTML()}
function setSPSearch(key,status,list){
  spSearchState={key,status,results:(list||[]).map(spTrack).filter(Boolean)};
  syncTracks();paintSPResults();
}
function syncSPSearch(){
  if(route()!=='search'){clearTimeout(spDebounce);return}
  const q=search.trim(),key=spKeyForCurrent();
  if(!key||spotifyTrackFromLink(q)||youtubeVideoFromLink(q)){clearTimeout(spDebounce);spReqToken++;spPendingKey='';return}
  if(spSearchState.key===key&&['ok','need_auth','error','rate_limit'].includes(spSearchState.status))return;
  if(spPendingKey===key)return;
  clearTimeout(spDebounce);
  if(spCache.has(key)){setSPSearch(key,'ok',spCache.get(key));return}
  spPendingKey=key;spSearchState={key,status:'pending',results:[]};syncTracks();
  spDebounce=setTimeout(()=>runSPSearch(q,key),380);
}
async function runSPSearch(q,key){
  if(spPendingKey===key)spPendingKey='';
  const token=++spReqToken;
  try{
    const list=await spSearchAPI(q);
    if(token!==spReqToken)return;
    spCache.set(key,list);if(spCache.size>60)spCache.delete(spCache.keys().next().value);
    if(spKeyForCurrent()!==key||route()!=='search')return;
    setSPSearch(key,'ok',list);
  }catch(err){
    if(token!==spReqToken||spKeyForCurrent()!==key||route()!=='search')return;
    setSPSearch(key,err&&err.code==='need_auth'?'need_auth':err&&err.code==='rate_limit'?'rate_limit':'error',[]);
  }
}
async function spSearchAPI(q){
  // 1) Self-hosted server proxy using client credentials (search works before signing in).
  // Only tried when /api/spotify/status reported credentials; static hosting skips it.
  if(spServer){
    let r=null;
    try{r=await fetch('/api/spotify/search?q='+encodeURIComponent(q))}
    catch{throw spErr('network','Could not reach Spotify')}
    if(r.ok){const d=await r.json().catch(()=>({}));return Array.isArray(d.results)?d.results:[]}
    if(r.status===429)throw spErr('rate_limit');
    if(r.status===503){spServer=false}
    else throw spErr('error');
    // 503 means the server lost its credentials: fall through to the user's token.
  }
  // 2) Direct Web API call with the signed-in user's token.
  if(!state.spAuth||!state.spAuth.access)throw spErr('need_auth');
  let data;
  try{data=await spApi('/search?'+new URLSearchParams({q,type:'track',limit:'15'}))}
  catch(err){if(err&&err.code==='auth')throw spErr('need_auth');throw err}
  return ((data&&data.tracks&&data.tracks.items)||[]).map(normalizeSpotifyTrack).filter(Boolean);
}
// ---- iTunes Search API (free 30-second previews, no account needed) ----
function itTrack(r){
  if(!r||!r.trackId||!r.preview)return null;
  return {id:'it'+r.trackId,it:r.trackId,previewUrl:r.preview,name:r.title||'Preview',artist:r.artist||'Unknown artist',album:r.album||'iTunes',genre:r.genre||'Preview',art:-3,image:r.image||'',duration:30,type:'Music'};
}
function itRow(t,i){
  const active=state.id===t.id,saved=itSaved().some(x=>x.id===t.id);
  return `<div class="song itsong ${active?'active':''}" data-song="${t.id}">
    <button class="songtitle" data-do="itrow:${t.id}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)} · 30 sec preview</small></span></button>
    <span class="itbadge">Preview</span>
    ${btn('itadd:'+t.id,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','spaddbtn '+(saved?'green':''),19)}
    ${btn('enqueue:'+t.id,'list-end','Add to queue','',19)}
    ${btn('context:'+t.id,'ellipsis','Options for '+t.name,'',19)}
  </div>`;
}
function itResultsHTML(){
  const key=spKeyForCurrent();if(!key)return '';
  const st=itState.key===key?itState:null;
  if(!st||st.status==='pending')return `<p class="sphint spload">${svg('audio-lines',18)} Searching iTunes previews…</p>`;
  if(st.status==='rate_limit')return `<div class="sphint"><p>iTunes is rate-limiting requests right now. Wait a moment and type again.</p></div>`;
  if(st.status==='error')return `<div class="sphint"><p>Preview search is unavailable right now. Try again in a moment.</p></div>`;
  if(!st.results.length)return `<p class="sphint">No free previews for “${h(search.trim())}”.</p>`;
  return `<div class="songlist">${st.results.map((t,i)=>itRow(t,i)).join('')}</div>`;
}
function paintITResults(){const box=$('itresults');if(box)box.innerHTML=itResultsHTML()}
function setITSearch(key,status,list){
  itState={key,status,results:(list||[]).map(itTrack).filter(Boolean)};
  syncTracks();paintITResults();
}
function syncITSearch(){
  if(route()!=='search'){clearTimeout(itDebounce);return}
  const q=search.trim(),key=spKeyForCurrent();
  if(!key||spotifyTrackFromLink(q)||youtubeVideoFromLink(q)){clearTimeout(itDebounce);itReqToken++;itPendingKey='';return}
  if(itState.key===key&&['ok','error','rate_limit'].includes(itState.status))return;
  if(itPendingKey===key)return;
  clearTimeout(itDebounce);
  if(itCache.has(key)){setITSearch(key,'ok',itCache.get(key));return}
  itPendingKey=key;itState={key,status:'pending',results:[]};syncTracks();
  itDebounce=setTimeout(()=>runITSearch(q,key),420);
}
async function runITSearch(q,key){
  if(itPendingKey===key)itPendingKey='';
  const token=++itReqToken;
  try{
    const r=await fetch(itunesSearchUrl(q,15));
    if(!r.ok)throw spErr(r.status===403||r.status===429?'rate_limit':'error');
    const data=await r.json();
    const list=normalizeITunesSearch(data);
    if(token!==itReqToken)return;
    itCache.set(key,list);if(itCache.size>60)itCache.delete(itCache.keys().next().value);
    if(spKeyForCurrent()!==key||route()!=='search')return;
    setITSearch(key,'ok',list);
  }catch(err){
    if(token!==itReqToken||spKeyForCurrent()!==key||route()!=='search')return;
    setITSearch(key,err&&err.code==='rate_limit'?'rate_limit':'error',[]);
  }
}
// ---- Free full-length playback: local files (enhanced with iTunes metadata/artwork) ----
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
async function saveITTrack(t){
  if(!t||!t.it)return;
  const list=itSaved();
  if(!list.some(x=>x.id===t.id)){
    list.unshift({id:t.id,it:t.it,previewUrl:t.previewUrl,name:t.name,artist:t.artist,album:t.album,genre:t.genre||'Preview',art:-3,image:t.image||'',duration:t.duration||30,type:'Music'});
    state.previews=list;syncTracks();save();
  }
  library();paintMain();paintITResults();
}
// ---- YouTube full songs: official Data API v3 search + official IFrame Player playback ----
function ytTrack(r){
  if(!r||!r.videoId)return null;
  return {id:'yt'+r.videoId,yt:r.videoId,name:r.title||'YouTube track',artist:r.artist||'YouTube',album:r.album||'YouTube',genre:'YouTube',art:-3,image:r.image||('https://i.ytimg.com/vi/'+r.videoId+'/mqdefault.jpg'),duration:+r.duration||0,type:'Music'};
}
function ytRow(t,i){
  const active=state.id===t.id,saved=ytSaved().some(x=>x.id===t.id);
  return `<div class="song ytsong ${active?'active':''}" data-song="${t.id}">
    <button class="songtitle" data-do="ytrow:${t.id}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}${t.duration?' · '+fmt(t.duration):''} · full song</small></span></button>
    <span class="spbadge ytbadge">YouTube</span>
    ${btn('ytadd:'+t.id,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','spaddbtn '+(saved?'green':''),19)}
    ${btn('enqueue:'+t.id,'list-end','Add to queue','',19)}
    ${btn('context:'+t.id,'ellipsis','Options for '+t.name,'',19)}
  </div>`;
}
function ytResultsHTML(){
  const key=spKeyForCurrent();if(!key)return '';
  const trimmed=search.trim(),linkId=youtubeVideoFromLink(trimmed);
  if(linkId){
    const t=ytTrack({videoId:linkId,title:'YouTube video',artist:'YouTube'}),saved=ytSaved().some(x=>x.id===t.id);
    return `<div class="splinkcard">${art(t)}<div class="lines"><b>YouTube link</b><small>Play this video in full through YouTube's official player</small></div>${btn('ytlink:'+linkId,'play','Play full song','spimport',22)}${btn('ytlinksave:'+linkId,saved?'circle-check':'circle-plus',saved?'Saved in your library':'Add to your library','spimport '+(saved?'green':''),22)}</div>`;
  }
  const st=ytState.key===key?ytState:null;
  if(!st||st.status==='pending')return `<p class="sphint spload">${svg('audio-lines',18)} Searching YouTube…</p>`;
  if(st.status==='bad_key')return `<div class="sphint"><p>YouTube rejected the API key saved in Settings. Fix the key there, or remove it to use the free keyless search.</p>${option('ytsettings','settings','YouTube settings')}</div>`;
  if(st.status==='rate_limit')return `<div class="sphint"><p>YouTube's free daily search quota is used up for now. Paste a YouTube link to play a song, or try searching again tomorrow.</p></div>`;
  if(st.status==='error')return `<div class="sphint"><p>YouTube search is temporarily unavailable — the free public search mirrors did not respond. Paste a YouTube link to play a song, or try again in a moment.</p>${option('ytretry','refresh-cw','Try again')}${option('ytsettings','settings','YouTube settings')}</div>`;
  if(!st.results.length)return `<p class="sphint">No full songs found on YouTube for “${h(trimmed)}”.</p>`;
  return `<div class="songlist">${st.results.map((t,i)=>ytRow(t,i)).join('')}</div>`;
}
function paintYTResults(){const box=$('ytresults');if(box)box.innerHTML=ytResultsHTML()}
function setYTSearch(key,status,list){
  ytState={key,status,results:(list||[]).map(ytTrack).filter(Boolean)};
  syncTracks();paintYTResults();
}
const ytHasUserKey=()=>!!(state.ytApiKey||'').trim();
function syncYTSearch(){
  if(route()!=='search'){clearTimeout(ytDebounce);return}
  const q=search.trim(),key=spKeyForCurrent();
  if(!key||spotifyTrackFromLink(q)||youtubeVideoFromLink(q)){clearTimeout(ytDebounce);ytReqToken++;ytPendingKey='';return}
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
    if(spKeyForCurrent()!==key||route()!=='search')return;
    setYTSearch(key,'ok',list);
  }catch(err){
    if(token!==ytReqToken||spKeyForCurrent()!==key||route()!=='search')return;
    const code=err&&err.code;
    setYTSearch(key,code==='bad_key'?'bad_key':code==='rate_limit'?'rate_limit':'error',[]);
  }
}
async function ytOfficialSearch(q,key){
  let r;
  try{r=await fetch(youtubeSearchUrl(q,key,15))}catch{throw spErr('network','Could not reach YouTube')}
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
    const reason=String((data&&data.error&&data.error.errors&&data.error.errors[0]&&data.error.errors[0].reason)||'');
    if(/quota|rateLimit|dailyLimit/i.test(reason)||r.status===429)throw spErr('rate_limit');
    if(reason||r.status===400||r.status===403)throw spErr('bad_key');
    throw spErr('error');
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
    if(r&&r.status===429)firstErr=spErr('rate_limit');
    if(r&&r.status===503){ytServer=false;firstErr=firstErr||spErr('error')}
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
  catch{throw firstErr||spErr('unavailable','YouTube search is unavailable')}
}
async function saveYTTrack(t){
  if(!t||!t.yt)return;
  const list=ytSaved();
  if(!list.some(x=>x.id===t.id)){
    list.unshift({id:t.id,yt:t.yt,name:t.name,artist:t.artist,album:'YouTube',genre:'YouTube',art:-3,image:t.image||'',duration:t.duration||0,type:'Music'});
    state.youtube=list;ytExtra=ytExtra.filter(x=>x.id!==t.id);syncTracks();save();
  }
  library();paintMain();paintYTResults();
}
async function removeYTTrack(id){
  const wasSaved=ytSaved().some(x=>x.id===id);
  state.youtube=ytSaved().filter(x=>x.id!==id);
  await removeTrackEverywhere(id);
  syncTracks();save();render();
  message(wasSaved?'Removed from your YouTube library':'Removed');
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
  return {videoId,title:'YouTube video',artist:'YouTube',image:'',duration:0};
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
  message('Opening on YouTube…');
  const t=await resolveYTLink(videoId);
  if(!t){message('That YouTube link could not be opened');return}
  select(t.id,[],'ytlink',true);
}
async function saveYTLink(videoId){
  const t=await resolveYTLink(videoId);
  if(!t){message('That YouTube link could not be opened');return}
  await saveYTTrack(t);
  message('Added to your YouTube library');
}
function ytSettings(){
  const hasKey=ytHasUserKey();
  modal('YouTube · full songs',`<p>Full songs play for free through YouTube's official embedded player, with YouTube's own ads kept intact. <b>Searching needs no API key:</b> Music looks up matching videos through public YouTube front-ends (Piped/Invidious mirrors) and plays them in YouTube's own player. No streams are extracted, proxied or downloaded.</p>
    <div class="spactions">${hasKey?`<p class="spconnected">${svg('circle-check',18)} Official YouTube search is ready</p>${option('ytclear','x','Remove API key')}`:`<p class="spnote">Using free keyless search. Public mirrors are run by volunteers, so search can occasionally be slow or unavailable — pasting a YouTube link always works${ytServer?', and this server searches YouTube for you':''}.</p>`}${ytServer&&hasKey?'<p class="spnote">This server can also search YouTube for you. Playback still uses YouTube\'s official player.</p>':''}</div>
    <p><b>Optional:</b> add your own free YouTube Data API key for faster official search (about 100 searches per day on the free quota). It is stored only in this browser and is never required.</p>
    <div class="spsteps">
      <p><b>1.</b> Open <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud Console → YouTube Data API v3</a> and click <b>Enable</b>. No billing is needed.</p>
      <p><b>2.</b> Go to <b>Credentials → Create credentials → API key</b> and copy the key.</p>
      <p><b>3.</b> Recommended: restrict the key to HTTP referrers <code>${h(location.origin)}/*</code> and to the YouTube Data API v3.</p>
      <p><b>4.</b> Paste the key here and save.</p>
    </div>
    <form id="ytkeyform"><input id="ytkey" aria-label="YouTube API key" placeholder="Optional: YouTube Data API key" value="${h(state.ytApiKey||'')}" autocomplete="off" spellcheck="false"><button class="primary">Save</button></form>
    <div class="spactions"><p class="spnote">Pasted YouTube links work with or without a key. YouTube playback needs an internet connection; on phones, YouTube may pause when the screen locks unless you have YouTube Premium — a YouTube limitation.</p></div>`);
  $('ytkeyform').onsubmit=e=>{
    e.preventDefault();state.ytApiKey=$('ytkey').value.trim();save();
    ytState={key:'',status:'idle',results:[]};ytCache.clear();syncTracks();
    dialog.close();render();
    message(state.ytApiKey?'YouTube API key saved — using official search':'YouTube API key cleared — using free keyless search');
  };
  setTimeout(()=>{if(!hasKey)$('ytkey')?.focus({preventScroll:true})},0);
}
// ---- Spotify OAuth (PKCE), tokens and Web Playback SDK ----
const SP_SCOPES='streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state';
function spRedirectUri(){return location.origin+location.pathname}
function spRand(bytes){
  const a=new Uint8Array(bytes);crypto.getRandomValues(a);
  let s='';for(const b of a)s+=String.fromCharCode(b);
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function spChallenge(verifier){
  const data=new TextEncoder().encode(verifier),hash=await crypto.subtle.digest('SHA-256',data);
  let s='';for(const b of new Uint8Array(hash))s+=String.fromCharCode(b);
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function spLogin(){
  const clientId=(state.spClientId||'').trim();
  if(!clientId){message('Add your Spotify Client ID first');spSettings();return}
  if(!/^https?:$/.test(location.protocol)){message('Spotify sign-in needs the app served over http(s)');return}
  try{
    const verifier=spRand(64),stateVal=spRand(16),redirect=spRedirectUri();
    const challenge=await spChallenge(verifier);
    sessionStorage.setItem('music-sp-pkce',JSON.stringify({verifier,state:stateVal,redirect}));
    const params=new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirect,code_challenge_method:'S256',code_challenge:challenge,state:stateVal,scope:SP_SCOPES,show_dialog:'false'});
    location.href='https://accounts.spotify.com/authorize?'+params;
  }catch{message('Could not start Spotify sign-in')}
}
async function finishSpotifyLogin(){
  const params=new URLSearchParams(location.search);
  if(!params.has('code')&&!params.has('error'))return;
  const clean=()=>{try{history.replaceState(null,'',location.pathname+location.hash)}catch{}};
  let pending=null;try{pending=JSON.parse(sessionStorage.getItem('music-sp-pkce')||'null')}catch{}
  sessionStorage.removeItem('music-sp-pkce');
  if(params.has('error')){clean();message(params.get('error')==='access_denied'?'Spotify connection cancelled':'Spotify sign-in failed');return}
  if(!pending||params.get('state')!==pending.state){clean();message('Spotify sign-in could not be verified');return}
  try{
    const body=new URLSearchParams({grant_type:'authorization_code',code:params.get('code'),redirect_uri:pending.redirect,client_id:(state.spClientId||'').trim(),code_verifier:pending.verifier});
    const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.access_token)throw Error(d.error_description||d.error||'token exchange failed');
    state.spAuth={access:d.access_token,refresh:d.refresh_token||(state.spAuth&&state.spAuth.refresh)||'',expiresAt:Date.now()+(d.expires_in||3600)*1000,scope:d.scope||SP_SCOPES};
    save();clean();message('Spotify connected');spCache.clear();spSearchState={key:'',status:'idle',results:[]};
  }catch{clean();message('Spotify sign-in failed. Check the Client ID and Redirect URI.')}
}
async function spToken(force){
  const auth=state.spAuth;
  if(!auth||!auth.access)throw spErr('auth');
  if(!force&&auth.expiresAt&&Date.now()<auth.expiresAt-60000)return auth.access;
  if(!auth.refresh)throw spErr('auth');
  if(spRefreshing)return spRefreshing;
  spRefreshing=(async()=>{
    const body=new URLSearchParams({grant_type:'refresh_token',refresh_token:auth.refresh,client_id:(state.spClientId||'').trim()});
    let r,d={};
    try{r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});d=await r.json().catch(()=>({}))}
    catch{throw spErr('network','Could not reach Spotify')}
    if(!r.ok||!d.access_token){state.spAuth=null;save();throw spErr('auth',d.error_description||'Spotify session expired')}
    state.spAuth={...auth,access:d.access_token,refresh:d.refresh_token||auth.refresh,expiresAt:Date.now()+(d.expires_in||3600)*1000};
    save();return state.spAuth.access;
  })().finally(()=>{spRefreshing=null});
  return spRefreshing;
}
async function spApi(path,{method='GET',body,retry=true}={}){
  const call=async token=>fetch('https://api.spotify.com/v1'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  let token=await spToken(),r;
  try{r=await call(token)}catch{throw spErr('network','Could not reach Spotify')}
  if(r.status===401&&retry){token=await spToken(true);try{r=await call(token)}catch{throw spErr('network','Could not reach Spotify')}}
  if(r.status===204||r.status===202)return null;
  const data=await r.json().catch(()=>null);
  if(!r.ok){
    const msg=(data&&data.error&&data.error.message)||'';
    throw spErr(r.status===401?'auth':r.status===403?'forbidden':r.status===429?'rate_limit':r.status===404?'notfound':'error',msg);
  }
  return data;
}
let spSdkLoading=null,spPlayerPromise=null;
function spLoadSdk(){
  if(window.Spotify&&window.Spotify.Player)return Promise.resolve(window.Spotify);
  if(spSdkLoading)return spSdkLoading;
  spSdkLoading=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{spSdkLoading=null;reject(spErr('sdk_timeout','Spotify SDK did not load'))},15000);
    window.onSpotifyWebPlaybackSDKReady=()=>{clearTimeout(timer);resolve(window.Spotify)};
    const s=document.createElement('script');s.src='https://sdk.scdn.co/spotify-player.js';s.async=true;
    s.onerror=()=>{clearTimeout(timer);spSdkLoading=null;reject(spErr('sdk','Spotify SDK is unavailable'))};
    document.head.appendChild(s);
  });
  return spSdkLoading;
}
function spResetPlayer(){
  try{if(spPlayer&&spPlayer.disconnect)spPlayer.disconnect()}catch{}
  spPlayer=null;spPlayerPromise=null;spDeviceId='';spReady=false;spActivated=false;
}
async function spEnsurePlayer(){
  if(spPlayer&&spDeviceId&&spReady)return spPlayer;
  if(spPlayerPromise)return spPlayerPromise;
  await spToken(); // fail fast with an auth error before loading the SDK
  const Spotify=await spLoadSdk();
  if(spPlayer&&spDeviceId&&spReady)return spPlayer;
  const promise=new Promise((resolve,reject)=>{
    let settled=false;
    const done=(fn,v)=>{if(settled)return;settled=true;fn(v)};
    const player=new Spotify.Player({
      name:'Music Web Player',
      volume:Math.max(0,Math.min(1,state.volume)),
      getOAuthToken:cb=>{spToken().then(t=>cb(t)).catch(()=>cb(''))}
    });
    spPlayer=player;
    player.addListener('ready',({device_id})=>{spDeviceId=device_id;spReady=true;done(resolve,player)});
    player.addListener('not_ready',()=>{spReady=false});
    player.addListener('initialization_error',({message:text})=>{done(reject,spErr('init',text||'Spotify player could not start'))});
    player.addListener('authentication_error',({message:text})=>{spResetPlayer();done(reject,spErr('auth',text||'Spotify authentication failed'))});
    player.addListener('account_error',({message:text})=>{done(reject,spErr('premium',text||'Spotify Premium is required for in-app playback'))});
    player.addListener('playback_error',({message:text})=>{
      if(spActive)message('Spotify playback error'+(text?': '+text:''));
    });
    player.addListener('player_state_changed',st=>{if(st)onSPState(st)});
    player.connect().then(ok=>{if(!ok)done(reject,spErr('sdk','Spotify player could not connect'))});
  });
  spPlayerPromise=promise;
  try{return await promise}catch(err){spResetPlayer();throw err}
}
function onSPState(st){
  if(!spActive||spAdvancing)return;
  const wasPaused=spPaused,oldPos=spPos,oldDuration=spDuration;
  spPaused=!!st.paused;spPos=Math.max(0,(st.position||0)/1000);spAt=Date.now();
  spDuration=(st.duration||0)/1000||now().duration||0;
  if(!st.paused){
    spLoadedFor=state.id;
    const t=now();
    if(spDuration>0&&Math.abs((t.duration||0)-spDuration)>1.5){
      t.duration=Math.round(spDuration);const savedTrack=spSaved().find(x=>x.id===t.id);if(savedTrack){savedTrack.duration=t.duration;save()}
    }
    if(wasPaused)handlePlay();else playback();
  }else{
    const ended=!wasPaused&&oldDuration>3&&oldPos>=oldDuration-2&&spPos<1;
    if(ended){spAdvance();return}
    if(!wasPaused)handlePause();
  }
  tick();
}
function spAdvance(){
  if(spAdvancing)return;
  spAdvancing=true;next(true);
}
async function playSpotify(t){
  try{
    const player=await spEnsurePlayer();
    if(!spActive||now().id!==t.id)return;
    if(player.activateElement&&!spActivated){spActivated=true;try{await player.activateElement()}catch{}}
    if(!spDeviceId)throw spErr('sdk','Spotify device is not ready');
    const start=spLoadedFor===state.id?spPos:(state.position||0);
    const body={uris:[t.uri],position_ms:Math.max(0,Math.round(start*1000))};
    await spApi('/me/player/play?device_id='+encodeURIComponent(spDeviceId),{method:'PUT',body});
    spLoadedFor=state.id;spAdvancing=false;
  }catch(err){
    if(!spActive)return;
    const code=err&&err.code;
    if(code==='premium')message('Spotify Premium is required for in-app playback');
    else if(code==='auth')message('Connect Spotify to play this song. Open Settings → Spotify.');
    else if(code==='init'||code==='sdk'||code==='sdk_timeout')message('Spotify player could not start in this browser (DRM support is required).');
    else if(code==='network')message('Could not reach Spotify. Check your connection.');
    else message('Spotify playback unavailable right now'+(code==='forbidden'?' (Premium or device restriction)':''));
    spPaused=true;spAt=Date.now();playback();
  }
}
function spPause(){
  if(!spActive)return;
  spPos=spTime();spAt=Date.now();spPaused=true;spAdvancing=false;
  spApi('/me/player/pause',{method:'PUT'}).catch(()=>{try{spPlayer&&spPlayer.pause()}catch{}});
}
function spSeek(sec){
  if(!spActive)return;
  const dur=spDuration||now().duration||0;
  const to=Math.max(0,dur?Math.min(dur,sec):sec);
  spPos=to;spAt=Date.now();
  spApi('/me/player/seek?position_ms='+Math.round(to*1000),{method:'PUT'}).catch(()=>{});
  tick();
}
function applyVolume(){
  audio.volume=state.volume;
  if(spPlayer&&spReady){try{const p=spPlayer.setVolume(Math.max(0,Math.min(1,state.volume)));if(p&&p.catch)p.catch(()=>{})}catch{}}
  if(ytPlayer&&ytReady){try{ytPlayer.setVolume(Math.round(Math.max(0,Math.min(1,state.volume))*100))}catch{}}
}
async function saveSPTrack(t){
  if(!t||!t.sp)return;
  const list=spSaved();
  if(!list.some(x=>x.id===t.id)){
    list.unshift({id:t.id,sp:t.sp,uri:t.uri,name:t.name,artist:t.artist,album:t.album,genre:'Spotify',art:-3,image:t.image?t.image:'',duration:t.duration||0,type:'Music'});
    state.spotify=list;syncTracks();save();
  }
  library();paintMain();paintSPResults();
}
async function importSpotifyLink(trackId){
  if(!/^[A-Za-z0-9]{22}$/.test(trackId))return;
  const id='sp'+trackId;
  if(spSaved().some(x=>x.id===id)){message('Already in your Spotify library');return}
  message('Importing from Spotify…');
  let meta=null;
  // 1) Reuse metadata from recent searches.
  for(const list of spCache.values()){const hit=list.find(x=>x.spotifyId===trackId);if(hit){meta={...hit};break}}
  const current=spSearchState.results.find(x=>x.spotifyId===trackId);
  if(!meta&&current)meta={spotifyId:current.sp,title:current.name,artist:current.artist,album:current.album,image:current.image,duration:current.duration,uri:current.uri};
  // 2) Self-hosted server proxy (client credentials) can look up full track metadata.
  if(!meta&&spServer){
    try{
      const r=await fetch('/api/spotify/track?id='+encodeURIComponent(trackId));
      if(r.ok){const d=await r.json();if(d&&d.track)meta=d.track}
      else if(r.status===404){message('That Spotify track could not be found');return}
      else if(r.status===503)spServer=false;
    }catch{}
  }
  // 3) The signed-in user's token can look up full track metadata too.
  if(!meta&&state.spAuth&&state.spAuth.access){
    try{const d=await spApi('/tracks/'+encodeURIComponent(trackId));const n=normalizeSpotifyTrack(d);if(n)meta=n}
    catch(err){if(err&&err.code==='notfound'){message('That Spotify track could not be found');return}}
  }
  // 4) Public oEmbed gives at least the title and artwork (title only, so no artist).
  if(!meta){
    try{
      const r=await fetch('https://open.spotify.com/oembed?url='+encodeURIComponent('https://open.spotify.com/track/'+trackId));
      if(r.ok){const d=await r.json();const title=String(d.title||'').trim();meta={title:title||'Spotify track',artist:'Spotify',image:d.thumbnail_url||''}}
      else if(r.status===404||r.status===400){message('That Spotify track could not be found');return}
    }catch{}
  }
  const t=spTrack({
    spotifyId:trackId,
    title:(meta&&meta.title)||'Spotify track',
    artist:(meta&&meta.artist)||'Spotify',
    album:(meta&&meta.album)||undefined,
    image:(meta&&meta.image)||'',
    duration:(meta&&meta.duration)||0,
    uri:(meta&&meta.uri)||('spotify:track:'+trackId)
  });
  if(!t){message('That Spotify track could not be imported');return}
  await saveSPTrack(t);
  search='';go('spotify');message('Added to your Spotify library');
}
async function removeTrackEverywhere(id,fallback){
  if(state.id===id)select(fallback||'t17',[],'p0',false,false);
  for(const k of ['likes','queue','past','recent','hidden'])state[k]=exclude(state[k]||[],id);
  for(const p of state.custom)p.ids=exclude(p.ids,id);
  delete state.plays[id];delete state.marks[id];
}
async function removeSPTrack(id){
  const wasSaved=spSaved().some(x=>x.id===id);
  state.spotify=spSaved().filter(x=>x.id!==id);
  await removeTrackEverywhere(id);
  syncTracks();save();render();
  message(wasSaved?'Removed from your Spotify library':'Removed');
}
async function removeITTrack(id){
  const wasSaved=itSaved().some(x=>x.id===id);
  state.previews=itSaved().filter(x=>x.id!==id);
  await removeTrackEverywhere(id);
  syncTracks();save();render();
  message(wasSaved?'Removed from your previews':'Removed');
}
function spSettings(){
  const redirect=spRedirectUri(),auth=state.spAuth&&state.spAuth.access;
  modal('Spotify',`<p>Search and metadata come from the official Spotify Web API. In-app playback uses the Spotify Web Playback SDK and requires Spotify Premium. Your library and tokens stay on this device.</p>
    <div class="spsteps">
      <p><b>1.</b> Create a free app at developer.spotify.com/dashboard.</p>
      <p><b>2.</b> Add this Redirect URI to the app:</p>
      <div class="spuri"><code>${h(redirect)}</code>${btn('spcopyuri','share-2','Copy redirect URI','',18)}<span id="spcopyok" aria-live="polite"></span></div>
      <p><b>3.</b> Paste the app's Client ID here and save.</p>
    </div>
    <form id="spidform"><input id="spid" aria-label="Spotify Client ID" placeholder="Spotify Client ID" value="${h(state.spClientId||'')}" autocomplete="off" spellcheck="false"><button class="primary">Save</button></form>
    <div class="spactions">${state.spClientId?(auth?`<p class="spconnected">${svg('circle-check',18)} Connected to Spotify</p>${option('spdisconnect','x','Disconnect Spotify')}`:option('spconnect','play','Connect Spotify')):''}${spServer?'<p class="spnote">This server can search Spotify with its own credentials. In-app playback still needs your Spotify connection.</p>':''}</div>`);
  $('spidform').onsubmit=e=>{e.preventDefault();state.spClientId=$('spid').value.trim();save();spSettings();message(state.spClientId?'Spotify Client ID saved':'Spotify Client ID cleared')};
  setTimeout(()=>{if(!state.spClientId)$('spid')?.focus({preventScroll:true})},0);
}
function detail(o){
  let ids=clean(o.ids);
  const liked=o.id==='liked',history=o.id==='history',files=o.id==='files',spotify=o.id==='spotify',youtube=o.id==='youtube',previews=o.id==='previews',artist=o.kind==='Artist';
  const more=o.editable?btn('edit:'+o.id,'pencil','Edit playlist')+btn('addsongs:'+o.id,'list-plus','Add songs'):
    files?btn('import','upload','Import audio'):spotify?btn('spadd','plus','Add from Spotify'):youtube?btn('ytadd','plus','Add from YouTube'):previews?btn('itadd','plus','Find free previews')+btn('import','upload','Import full songs'):liked||history?'':artist?`<button class="outline" data-do="save:${o.id}">${state.saved.includes(o.id)?'Following':'Follow'}</button>`:btn('save:'+o.id,state.saved.includes(o.id)?'circle-check':'circle-plus','Save to Your Library',state.saved.includes(o.id)?'green':'',30);
  const count=ids.length;
  const by=o.artist||(o.editable||liked||files||history||spotify||youtube||previews?state.name:'Music');
  const also=artist?shelf('Discography',['a'+o.art],'album'):o.kind==='Album'?shelf('More like this',recs(track(ids[0])).slice(0,8),'similar'):o.editable&&count?shelf('Recommended',recs(track(ids[0])).filter(id=>!ids.includes(id)).slice(0,8),'additions'):'';
  const duration=ids.reduce((n,id)=>n+(track(id).duration||0),0);
  if(filter)ids=ids.filter(id=>(track(id).name+' '+track(id).artist).toLowerCase().includes(filter.toLowerCase()));
  if(sort!=='Custom order')ids.sort((a,b)=>sort==='Duration'?track(a).duration-track(b).duration:track(a)[sort==='Title'?'name':'artist'].localeCompare(track(b)[sort==='Title'?'name':'artist']));
  return `<div class="hero">${art(o)}<div><small>${o.kind}</small><h1>${h(o.name)}</h1>
  <div class="description">${h(o.description||'')}</div><b>${h(by)}</b> • ${o.id==='show'?count+' episodes':o.id==='book'?count+' chapters':qty(count)}${duration?' • '+clock(duration):''}</div></div>
  <div class="actions">${playBtn(o.id)}${btn('shuffle','shuffle','Shuffle',state.shuffle?'green':'',25)}${more}${btn('context:'+o.id,'ellipsis','More options','',25)}<label>${svg('search',18)}<input id="filter" placeholder="Filter" value="${h(filter)}" aria-label="Filter tracks"></label><button data-do="sort">${sort} ${svg('list',17)}</button></div>
  ${ids.length?'<div class="tablehead"><span>#　 Title</span><span>Album</span>'+svg('clock-3',16)+'</div>'+rows(ids):`<div class="empty"><h2>${filter?'No matches':liked?'Songs you like will appear here':spotify?'Search Spotify or paste a track link to add songs':youtube?'Search YouTube for full songs, or paste a YouTube link in the search box':previews?'Search for a song to save its free 30-second preview. For full songs, use YouTube or import your own audio files.':files?'Import your own MP3, M4A, WAV, FLAC or OGG files — full songs, free, on this device':history?'Your history starts with a play':'Add your first song'}</h2><button class="primary" data-do="${files?'import':o.editable?'addsongs:'+o.id:spotify?'spadd':youtube?'ytadd':previews?'itadd':'browse'}">${files?'Choose files':o.editable?'Add songs':spotify?'Add from Spotify':youtube?'Add from YouTube':previews?'Find free previews':'Find music'}</button></div>`}
  ${also}`;
}
function paintMain(){
  const r=route(),m=$('main'),o=collection(r),section=sections[r.slice(4)];
  m.className=r==='home'?'feed':o?'detail':'other';
  m.style.setProperty('--color',o?.art===-1?'#51379d':albums[o?.art]?.color||'#3b334e');
  if(r==='library'){library();return}
  m.innerHTML=(r!=='home'&&r!=='search'?btn('back','chevron-left','Back','mobileback',26):'')+
    (r==='home'?home():r==='search'?results():o?detail(o):section?shelf(section.name,section.ids,'expanded',true):home());
  if(r==='search'){syncYTSearch();syncSPSearch();syncITSearch()}
}
function controls(big=false){
  const playing=!isPaused(),skip=now().type!=='Music';
  return `<div class="controls">${btn('shuffle','shuffle','Shuffle',state.shuffle?'green dot':'',big?25:19)}
  ${btn(skip?'rewind':'prev',skip?'rewind':'skip-back',skip?'Back 15 seconds':'Previous','',big?31:21,true)}
  ${btn('toggle',playing?'pause':'play',playing?'Pause':'Play','playbutton',big?32:20,true)}
  ${btn(skip?'fast':'next',skip?'fast-forward':'skip-forward',skip?'Forward 15 seconds':'Next','',big?31:21,true)}
  ${btn('repeat',state.repeat===2?'repeat-1':'repeat','Repeat',state.repeat?'green dot':'',big?25:19)}</div>`;
}
function progress(){
  return `<div class="progress"><span class="elapsed">0:00</span><input class="seek" aria-label="Seek" type="range" min="0" max="1000" value="0"><span class="total">${fmt(now().duration)}</span></div>`;
}
function playback(){
  const t=now(),vol=state.volume,paused=isPaused();
  $('player').innerHTML=`<div class="current"><button class="info" data-do="expand">${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>${heart(t.id)}${btn('toggle',paused?'play':'pause',paused?'Play':'Pause','phoneplay',24,true)}</div>
  <div class="transport">${controls()}${progress()}</div>
  <div class="utilities">${btn('panel:now','square-play','Now Playing view',panel==='now'?'green':'',18)}
  ${btn('timer','timer','Sleep timer',deadline?'green':'',18)}${btn('panel:queue','list-music','Queue',panel==='queue'?'green':'',20)}
  ${btn('mute',vol===0?'volume-x':vol<.5?'volume-1':'volume-2','Mute or unmute','',19)}
  <input type="range" aria-label="Volume" class="volume" min="0" max="100" value="${vol*100}" style="--pct:${vol*100}%">
  ${btn('expand','maximize-2','Expand player','',18)}</div>`;
  $('player').style.setProperty('--tint',albums[t.art]?.color||'#484848');
  $('expanded').hidden=!full;
  if(full){
    $('expanded').style.setProperty('--tint',albums[t.art]?.color||'#444');
    $('expanded').innerHTML=`<div class="bigwrap"><div class="bighead">${btn('closefull','chevron-down','Close player','',28)}<b>${h(collection(state.source)?.name||'Now Playing')}</b>${btn('context:'+t.id,'ellipsis','Song options','',25)}</div>
    ${t.yt?'<div class="ytph" id="ytph"></div>':art(t)}<div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    ${progress()}${controls(true)}<div class="bigfoot">${btn('timer','timer','Sleep timer')}${t.sp?'':`<button data-do="speed">${state.speed}×</button>`}${btn('share:'+t.id,'share-2','Share') }${btn('panel:queue','list-music','Queue')}</div></div>`;
  }
  syncYTBox();side();tick();
}
function side(){
  const el=$('panel');el.hidden=!panel;
  if(!panel)return;
  const t=now();
  const source=t.sp?'Playing from Spotify':t.yt?'Playing from YouTube · full song':t.local?'On this device':t.it?'iTunes 30-second preview':t.file?'Original narrated short':'Original instrumental';
  el.innerHTML=`<div class="sidehead"><h3>${panel==='queue'?'Queue':'Now Playing'}</h3>${btn('closepanel','x','Close panel')}</div>`+
    (panel==='queue'?`<h4>Now playing</h4>${row(t.id,0,'current')}<div class="sidehead"><h4>Next up</h4><button data-do="clear">Clear queue</button></div>${state.queue.map((id,i)=>row(id,i,'queue')).join('')||'<p>Your queue is empty.</p>'}
    <h4>Recommended</h4>${recs(t).filter(id=>!state.queue.includes(id)).slice(0,5).map((id,i)=>row(id,i,'current')).join('').replaceAll('data-do="toggle"','data-do="suggest"')}`:
    `<button class="sideart" data-do="expand">${art(t)}</button><div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    <div class="box"><h3>${h(t.album)}</h3><p>${t.sp?'Spotify':t.yt?'YouTube':t.it?'Preview':h(t.genre)+(t.bpm?' • '+t.bpm+' BPM':'')}</p>
    ${source}${t.sp?option('spcopy:'+t.id,'link','Copy Spotify link'):t.yt?option('ytcopy:'+t.id,'link','Copy YouTube link'):!t.local&&!t.file?option('open:r'+t.art,'user-round','View artist'):''}</div>
    <div class="sidehead"><h4>Next in queue</h4><button data-do="panel:queue">Open queue</button></div>${state.queue[0]?row(state.queue[0],0,'queue'):''}`);
}
function tick(){
  const time=spActive?spTime():ytActive?ytTime():(audio.getAttribute('src')?audio.currentTime:state.position||0);
  const raw=spActive?(spDuration||now().duration||0):ytActive?(ytDuration||now().duration||0):(audio.duration||now().duration||0);
  const length=Number.isFinite(raw)&&raw>0?raw:1;
  document.querySelectorAll('.elapsed').forEach(e=>e.textContent=fmt(time));
  document.querySelectorAll('.total').forEach(e=>e.textContent=fmt(length));
  document.querySelectorAll('.seek').forEach(e=>{e.value=Math.round(1000*time/length);e.style.setProperty('--pct',time/length*100+'%')});
}
function render(){top();library();paintMain();playback()}
function go(id){
  if(full){full=false;playback()}
  if(mobile()){panel='';side()}
  if(route()===id){navigate();return}
  location.hash=id;
}
function navigate(){
  const r=route();filter='';sort='Custom order';if(r!=='search')search='';
  if(isSong(r)){select(r,[],null,false);full=true;history.replaceState(null,'','#home')}
  if(r==='home')sections={};
  render();$('main').scrollTop=0;
}
window.addEventListener('hashchange',navigate);
function persistPosition(){
  if(spActive){
    if(spLoadedFor===state.id)state.position=spTime();
    save();return;
  }
  if(ytActive){
    if(state.id===ytLoadedFor)state.position=ytTime();
    save();return;
  }
  if(!audio.getAttribute('src'))return;
  state.position=audio.currentTime||0;
  if(now().type!=='Music')state.marks[state.id]=audio.ended?0:state.position;
  save();
}
function pauseMedia(){if(spActive)spPause();else if(ytActive){ytPause();handlePause()}else audio.pause()}
// ---- YouTube IFrame Player engine (official API: https://developers.google.com/youtube/iframe_api_reference) ----
function ytTime(){
  if(!ytActive)return 0;
  if(ytPlayer&&ytReady){
    try{const c=ytPlayer.getCurrentTime();if(Number.isFinite(c))return Math.max(0,c)}catch{}
  }
  return ytPaused?ytPos:Math.min(ytDuration||now().duration||Infinity,ytPos+Math.max(0,Date.now()-ytAt)/1000);
}
function ytLoadApi(){
  if(window.YT&&window.YT.Player)return Promise.resolve(window.YT);
  if(ytApiPromise)return ytApiPromise;
  ytApiPromise=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ytApiPromise=null;reject(spErr('sdk_timeout','YouTube API did not load'))},15000);
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)};
    if(!document.querySelector('script[data-yt-api]')){
      const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.async=true;s.dataset.ytApi='1';
      s.onerror=()=>{clearTimeout(timer);ytApiPromise=null;reject(spErr('sdk','YouTube API is unavailable'))};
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
      const timer=setTimeout(()=>reject(spErr('sdk_timeout','YouTube player did not start')),15000);
      const player=new YT.Player('ytplayer',{
        width:'240',height:'135',
        playerVars:{autoplay:0,controls:0,disablekb:1,fs:0,iv_load_policy:3,modestbranding:1,playsinline:1,rel:0,origin:location.origin},
        events:{
          onReady:()=>{
            clearTimeout(timer);ytPlayer=player;ytReady=true;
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
    ytPaused=false;ytWantPlay=true;
    try{
      const d=ytPlayer.getDuration();
      if(d>0&&Math.abs((now().duration||0)-d)>1.5){
        ytDuration=d;const t=now();t.duration=Math.round(d);
        const saved=ytSaved().find(x=>x.id===t.id);if(saved){saved.duration=t.duration;save()}
      }
    }catch{}
    if(wasPaused)handlePlay();else playback();
  }else if(s===2){ // paused
    if(!ytPaused){ytPaused=true;handlePause()}
  }else if(s===0){ // ended
    ytPaused=true;ytWantPlay=false;
    ytAdvance();
  }
  tick();
}
function onYTError(e){
  if(!ytActive)return;
  const code=e&&e.data,nextOne=state.queue.length?' Trying another result…':'';
  if(code===101||code===150)message('This video cannot be embedded.'+nextOne);
  else if(code===100)message('This video is unavailable.'+nextOne);
  else message('YouTube playback error.'+nextOne);
  ytPaused=true;ytWantPlay=false;
  if(state.queue.length){ytAdvance();return}
  playback();
}
function ytAdvance(){
  if(ytAdvancing)return;
  ytAdvancing=true;next(true);
}
function ytPause(){
  if(!ytActive)return;
  ytPaused=true;ytWantPlay=false;ytPos=ytTime();ytAt=Date.now();
  try{ytPlayer&&ytReady&&ytPlayer.pauseVideo()}catch{}
}
function ytSeek(sec){
  if(!ytActive)return;
  const dur=ytDuration||now().duration||0;
  const to=Math.max(0,dur?Math.min(dur,sec):sec);
  ytPos=to;ytAt=Date.now();
  try{if(ytPlayer&&ytReady)ytPlayer.seekTo(to,true)}catch{}
  tick();
}
async function ytPlay(t){
  if(!ytActive||!t.yt)return;
  ytAdvancing=false;ytWantPlay=true;
  try{
    const player=await ytEnsurePlayer();
    if(!ytActive||now().id!==t.id||!ytWantPlay)return;
    if(ytLoadedFor!==t.id){
      const start=Math.max(0,state.position||state.marks[t.id]||0);
      ytLoadedFor=t.id;
      if(start>1)player.loadVideoById({videoId:t.yt,startSeconds:start});
      else player.loadVideoById(t.yt);
    }else player.playVideo();
  }catch(err){
    if(!ytActive)return;
    message('YouTube player could not start. Check your connection and try again.');
    ytPaused=true;ytWantPlay=false;playback();
  }
}
function syncYTBox(){
  const box=$('ytbox'),t=now(),show=ytActive&&!!t.yt;
  box.hidden=!show;
  box.classList.toggle('big',show&&full);
  if(!show)return;
  if(full){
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
  if(trackUrl){URL.revokeObjectURL(trackUrl);trackUrl=undefined}
  const t=now();
  const artwork=t.image?[{src:t.image,sizes:'300x300'}]:[{src:'icon512.png',sizes:'512x512',type:'image/png'}];
  const setMeta=()=>{if('mediaSession' in navigator&&'MediaMetadata' in window)navigator.mediaSession.metadata=new MediaMetadata({title:t.name,artist:t.artist,album:t.album,artwork})};
  ytAdvancing=false;
  if(t.sp){
    if(ytActive||ytPlayer){ytActive=false;ytLoadedFor='';try{ytPlayer&&ytReady&&ytPlayer.stopVideo()}catch{}}
    spActive=true;spLoadedFor='';spPaused=true;spPos=0;spAt=Date.now();spDuration=t.duration||0;spAdvancing=false;
    audio.pause();audio.removeAttribute('src');try{audio.load()}catch{}
    applyVolume();setMeta();syncYTBox();return;
  }
  if(spActive||spPlayer){spActive=false;spLoadedFor='';spAdvancing=false;try{spPlayer&&spReady&&spPlayer.pause().catch(()=>{})}catch{}}
  if(t.yt){
    // YouTube tracks never touch the <audio> element: they play inside the visible official iframe.
    audio.pause();audio.removeAttribute('src');try{audio.load()}catch{}
    if(ytLoadedFor!==t.id){ytPaused=true;ytPos=0;ytAt=Date.now();ytDuration=t.duration||0;ytWantPlay=false}
    ytActive=true;
    applyVolume();setMeta();syncYTBox();return;
  }
  ytActive=false;ytLoadedFor='';ytWantPlay=false;
  try{ytPlayer&&ytReady&&ytPlayer.stopVideo()}catch{}
  trackUrl=t.file||t.previewUrl?'':URL.createObjectURL(t.blob||compose(t));
  audio.src=t.file||t.previewUrl||trackUrl;
  audio.volume=state.volume;audio.playbackRate=state.speed;
  const start=state.position||state.marks[t.id]||0;
  if(start>0)audio.currentTime=start;
  setMeta();syncYTBox();
}
function resume(){
  const t=now();
  if(t.sp){
    spActive=true;
    if(spLoadedFor===t.id&&spReady&&!spPaused){/* already playing */}
    else if(spLoadedFor===t.id&&spReady&&spPaused&&spPos>0){
      spPaused=false;spAt=Date.now()-spPos*1000;
      try{if(spPlayer.activateElement&&!spActivated){spActivated=true;spPlayer.activateElement().catch(()=>{})}}catch{}
      try{const p=spPlayer.resume();if(p&&p.catch)p.catch(()=>playSpotify(t))}catch{playSpotify(t)}
    }else playSpotify(t);
    playback();
    return;
  }
  if(t.yt){
    ytActive=true;syncYTBox();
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
  persistPosition();
  if(keepPast&&state.id!==id)state.past=[state.id,...state.past].slice(0,80);
  state.id=id;state.queue=clean(queue);state.source=source;state.position=0;recorded=false;
  loadSong();save();if(autoplay)resume();playback();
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
    if(spActive){state.position=0;spSeek(0);resume()}
    else if(ytActive){ytSeek(0);ytPaused=false;ytAt=Date.now();ytPlay(now())}
    else{audio.currentTime=0;resume()}
    return;
  }
  if(state.queue.length){select(state.queue[0],state.queue.slice(1),state.source);return}
  if(state.repeat===1){
    const ids=collection(state.source||'')?.ids||[state.id];startList(ids,null,state.source);return;
  }
  if((state.auto||!natural)&&now().type==='Music'){
    const ids=recs(now());if(ids.length){startList(ids.slice(0,12),null,'radio');return}
  }
  if(spActive){spPause();spPos=0;state.position=0}
  else if(ytActive){ytPause();ytPos=0;ytAt=Date.now();state.position=0;try{ytPlayer&&ytReady&&ytPlayer.seekTo(0,true)}catch{}}
  else{audio.pause();audio.currentTime=0;persistPosition()}
  playback();
}
function previous(){
  if(mediaTime()>3||!state.past.length){seek(0);return}
  const [id,...rest]=state.past;state.past=rest;select(id,[state.id,...state.queue],state.source,true,false);
}
function seek(seconds){
  if(spActive){spSeek(seconds);return}
  if(ytActive){ytSeek(seconds);return}
  if(!audio.getAttribute('src'))loadSong();
  audio.currentTime=Math.max(0,Math.min(audio.duration||now().duration,seconds));tick();
}
function handlePlay(){
  state.recent=[state.id,...exclude(state.recent,state.id)].slice(0,50);
  if(!recorded){state.plays[state.id]=(state.plays[state.id]||0)+1;recorded=true}
  save();playback();library();paintMain();
}
function handlePause(){persistPosition();playback();paintMain()}
audio.onended=()=>{if(!spActive&&!ytActive)next(true)};
audio.onpause=()=>{if(!spActive&&!ytActive)handlePause()};
audio.onplay=()=>{if(!spActive&&!ytActive)handlePlay()};
audio.ontimeupdate=tick;
setInterval(()=>{if(!spActive&&!ytActive&&!audio.paused)persistPosition()},5000);
// Spotify/YouTube progress, duration sync and natural end detection (their players have no timeupdate event).
let spTicks=0;
setInterval(()=>{
  if(!spActive&&!ytActive)return;
  tick();
  if(spActive){
    if(spLoadedFor!==state.id||spPaused||spAdvancing)return;
    if(++spTicks%12===0)persistPosition();
    if(spDuration>0&&spTime()>=spDuration-0.4)spAdvance();
  }else if(ytActive){
    if(ytLoadedFor!==state.id||ytPaused||ytAdvancing)return;
    if(++spTicks%12===0)persistPosition();
  }
},400);
window.addEventListener('resize',()=>{if(ytActive)syncYTBox()});
$('expanded').addEventListener('scroll',()=>{if(ytActive&&full)syncYTBox()});
window.addEventListener('pagehide',persistPosition);
if('mediaSession' in navigator)for(const [key,fn] of Object.entries({play:resume,pause:()=>pauseMedia(),nexttrack:()=>next(),previoustrack:previous,seekto:d=>seek(d.seekTime)})){
  try{navigator.mediaSession.setActionHandler(key,fn)}catch{}
}
function modal(title,content){
  dialog.innerHTML=`<div class="sidehead"><h2>${h(title)}</h2>${btn('dismiss','x','Close')}</div>${content}`;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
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
  if(o.id==='spotify'&&!t){modal(o.name,option('spadd','plus','Add from Spotify')+option('browse','search','Search Spotify'));return}
  if(o.id==='youtube'&&!t){modal(o.name,option('ytadd','plus','Add from YouTube')+option('browse','search','Search music'));return}
  if(o.id==='previews'&&!t){modal(o.name,option('itadd','plus','Find free previews')+option('browse','search','Search music'));return}
  const pinned=state.pins.includes(id);
  const spSavedItem=!!t?.sp&&spSaved().some(x=>x.id===id);
  const ytSavedItem=!!t?.yt&&ytSaved().some(x=>x.id===id);
  const itSavedItem=!!t?.it&&itSaved().some(x=>x.id===id);
  const options=[
    ['play:'+id,'play','Play'],
    ...(t?[
      ['like:'+id,'heart',state.likes.includes(id)?'Remove from Liked Songs':'Add to Liked Songs'],
      ['choose:'+id,'list-plus','Add to playlist'],
      ['nextup:'+id,'list-music','Play next'],
      ['enqueue:'+id,'list-end','Add to queue'],
      ...(inList?.ids.includes(id)?[['remove:'+id,'circle-minus','Remove from playlist'],['first:'+id,'arrow-up','Move to top']]:[]),
      ...(t.yt?[
        ...(!ytSavedItem?[['ytadd:'+id,'circle-plus','Add to your YouTube library']]:[]),
        ['ytcopy:'+id,'link','Copy YouTube link'],
        ...(ytSavedItem?[['ytforget:'+id,'trash-2','Remove from your YouTube library']]:[]),
        ['radio:'+id,'radio','Go to song radio']
      ]:t.sp?[
        ...(!spSavedItem?[['spadd:'+id,'circle-plus','Add to your Spotify library']]:[]),
        ['spcopy:'+id,'link','Copy Spotify link'],
        ...(spSavedItem?[['spforget:'+id,'trash-2','Remove from your Spotify library']]:[])
      ]:t.it?[
        ['itcopy:'+id,'link','Copy iTunes preview link'],
        ...(itSavedItem?[['itforget:'+id,'trash-2','Remove from your previews']]:[])
      ]:[
        ...(!t.local&&!t.file?[['open:r'+t.art,'user-round','Go to artist'],['open:a'+t.art,'album','Go to album']]:[]),
        ...(t.type==='Music'?[['radio:'+id,'radio','Go to song radio']]:[]),
        ...(t.local?[['forget:'+id,'trash-2','Remove from this device']]:[])
      ]),
      ...(t.type==='Music'?[['hide:'+id,'circle-minus',state.hidden.includes(id)?'Allow in recommendations':'Not interested']]:[])
    ]:[
      ...(!o.editable&&!['liked','history','files','spotify','youtube','previews','radio'].includes(id)?[['save:'+id,'library-big',state.saved.includes(id)?'Remove from Your Library':'Save to Your Library']]:[]),
      ...(o.editable||state.saved.includes(id)||id==='liked'?[['pin:'+id,'pin',pinned?'Unpin from library':'Pin in library']]:[]),
      ...(o.editable?[['edit:'+id,'pencil','Edit details'],['addsongs:'+id,'list-plus','Add songs'],['delete:'+id,'trash-2','Delete playlist']]:[]),
      ['enqueue:'+id,'list-end','Add to queue']
    ]),
    ...(route()==='home'?[['omit:'+id,'circle-minus','Remove from Home shortcuts']]:[]),
    ...(!t?.local&&!t?.sp&&!t?.it&&!t?.yt&&!o.editable&&!['liked','files','history','radio','spotify','youtube','previews'].includes(id)?[['share:'+id,'share-2','Share']]:[])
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
  modal('Prompted playlist','<p>Describe the music you want. Music looks for artists, genres, moods and tempos in your library.</p><form id="promptform"><textarea maxlength="180" id="prompt" required aria-label="Describe your mix" placeholder="Chill electronic music for a night drive"></textarea><button class="primary">Make playlist</button></form>');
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
  modal('Settings',`<div class="userrow">${avatar()}<b>${h(state.name)}</b>${btn('name','pencil','Edit name')}</div>`+
    option('import','upload','Import audio files')+option('open:files','folder-open','Local Files')+
    option('open:history','history','Listening history')+
    option('auto',state.auto?'circle-check':'circle-plus','Autoplay similar songs · '+(state.auto?'On':'Off'))+
    option('speed','audio-lines','Playback speed · '+state.speed+'×')+option('timer','timer','Sleep timer')+
    option('equalizer','sliders-horizontal','Equalizer')+option('stats','history','Your listening stats')+
    option('ytsettings','play','YouTube full songs · '+(ytHasUserKey()?'Official API key':ytServer?'Server search':'Free search (no key)'))+
    option('spsettings','headphones','Spotify · '+(state.spAuth&&state.spAuth.access?'Connected':state.spClientId?'Not connected':'Set up'))+
    option('resetprefs','rotate-ccw','Restore hidden songs and tiles')+
    option('install','circle-arrow-down','Install Music')+option('keys','keyboard','Keyboard shortcuts')+
    '<p>Music stores your library and listening preferences on this device. Recommendations use likes, plays, artists and genres. The included tracks are original demos.</p>');
}
function choices(title,prefix,list){
  modal(title,list.map(v=>option(prefix+':'+v,'chevron-right',v)).join(''));
}
function addToPlaylist(pid,id){
  const list=state.custom.find(x=>x.id===pid);if(!list)return;
  if(!list.ids.includes(id))list.ids.push(id);
  save();library();paintMain();message('Added to '+list.name);
}
async function share(id){
  const shared=track(id);
  if(shared?.local||shared?.it){message(shared.local?'Local audio stays on this device':'Preview clips stay in this app');return}
  const url=shared?.sp?'https://open.spotify.com/track/'+shared.sp:shared?.yt?youtubeWatchUrl(shared.yt):(location.hostname.endsWith('github.io')?location.href.split('#')[0]:'https://shashank4066.github.io/Music/')+'#'+id;
  try{
    if(navigator.share)await navigator.share({title:item(id).name,url});
    else {await navigator.clipboard.writeText(url);message('Link copied')}
  }catch(err){if(err.name!=='AbortError')modal('Share link','<input readonly value="'+h(url)+'">')}
}
async function act(spec,el){
  const [a,id,arg]=spec.split(':');
  if(dialog.open&&a!=='spcopyuri')dialog.close();
  const t=now();
  switch(a){
    case 'dismiss':break;
    case 'home':category='All';go('home');break;
    case 'back':if(history.length>1)history.back();else go('home');break;
    case 'forward':history.forward();break;
    case 'browse':search='';go('search');break;
    case 'open':if(track(id))startList([id,...recs(track(id))],id,null);else go(id);break;
    case 'category':category=id;paintMain();break;
    case 'collapse':if(mobile())go('library');else $('workspace').classList.toggle('compact');break;
    case 'widen':$('workspace').classList.remove('compact');$('workspace').classList.toggle('widen');break;
    case 'libkind':libKind=libKind===id?'':id;library();break;
    case 'libsearch':libOpen=!libOpen;libQuery='';library();$(route()==='library'?'libquery2':'libquery')?.focus();break;
    case 'sortlib':choices('Sort Your Library','libsort',['Recents','Alphabetical','Creator']);break;
    case 'libsort':libSort=id;library();break;
    case 'sort':choices('Sort by','order',['Custom order','Title','Artist','Duration']);break;
    case 'order':sort=id;paintMain();break;
    case 'toggle':if(isPaused())resume();else pauseMedia();break;
    case 'play':
      if(!isPaused()&&(isSong(id)?state.id===id:state.source===id)){pauseMedia();break}
      if(isSong(id))startList([id,...recs(track(id))],id,null);
      else startList(route()===id&&activeList.length&&collection(id).ids.includes(activeList[0])?activeList:collection(id).ids,null,id);
      break;
    case 'row':if(id===state.id&&(spActive||ytActive||audio.getAttribute('src')))act('toggle');else startList(activeList,id,route());break;
    case 'ytrow':if(id===state.id){if(isPaused())resume();else pauseMedia()}else startList(ytState.results.map(x=>x.id),id,'ytsearch');break;
    case 'sprow':if(id===state.id){if(isPaused())resume();else pauseMedia()}else startList(spSearchState.results.map(x=>x.id),id,'spsearch');break;
    case 'itrow':if(id===state.id){if(isPaused())resume();else pauseMedia()}else startList(itState.results.map(x=>x.id),id,'itsearch');break;
    case 'next':next();break;
    case 'prev':previous();break;
    case 'fast':seek(mediaTime()+15);break;
    case 'rewind':seek(mediaTime()-15);break;
    case 'shuffle':
      state.shuffle=!state.shuffle;
      if(state.shuffle){state.unshuffled=[...state.queue];state.queue=shuffled(state.queue)}
      else if(state.unshuffled){const old=state.unshuffled;state.queue.sort((a,b)=>old.indexOf(a)-old.indexOf(b));delete state.unshuffled}
      message('Shuffle '+(state.shuffle?'on':'off'));playback();paintMain();break;
    case 'repeat':state.repeat=(state.repeat+1)%3;message(['Repeat off','Repeat all','Repeat one'][state.repeat]);playback();break;
    case 'mute':if(state.volume){state.lastVol=state.volume;state.volume=0}else state.volume=state.lastVol||.7;
      applyVolume();playback();break;
    case 'expand':full=true;playback();break;
    case 'closefull':full=false;playback();break;
    case 'panel':panel=panel===id&&!full?'':id;full=false;playback();break;
    case 'closepanel':panel='';playback();break;
    case 'like':state.likes=toggleIn(state.likes,id);message(state.likes.includes(id)?'Added to Liked Songs':'Removed from Liked Songs');render();break;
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
      side();break;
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
    case 'import':choices('Import on this device','pick',['Music','Podcasts','Audiobooks']);break;
    case 'pick':$('files').dataset.kind=id;$('files').click();break;
    case 'forget':modal('Remove local copy?',option('drop:'+id,'trash-2','Remove '+track(id).name)+option('dismiss','x','Cancel'));break;
    case 'drop':removeFile(id);break;
    case 'settings':settings();break;
    case 'name':modal('Edit profile','<form id="rename"><input required id="username" aria-label="Name" maxlength="32" value="'+h(state.name)+'"><button class="primary">Save</button></form>');
      $('rename').onsubmit=e=>{e.preventDefault();state.name=$('username').value.trim()||'Music Fan';dialog.close();save();render()};break;
    case 'auto':state.auto=!state.auto;settings();break;
    case 'speed':choices('Playback speed','rate',['0.75','1','1.25','1.5','1.75','2']);break;
    case 'rate':if(spActive){message('Playback speed is not available for Spotify tracks');break}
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
      const tr=track(id);if(tr&&tr.yt){await saveYTTrack(tr);message('Added to your YouTube library')}break;
    }
    case 'ytforget':await removeYTTrack(id);break;
    case 'ytcopy':{
      const tr=track(id),url=tr&&tr.yt?youtubeWatchUrl(tr.yt):'';
      if(url){try{await navigator.clipboard.writeText(url);message('YouTube link copied')}catch{modal('YouTube link','<input readonly value="'+h(url)+'">')}}
      break;
    }
    case 'ytsettings':ytSettings();break;
    case 'ytretry':ytState={key:'',status:'idle',results:[]};ytPendingKey='';ytReqToken++;if(route()==='search')paintMain();break;
    case 'ytclear':state.ytApiKey='';save();ytState={key:'',status:'idle',results:[]};ytCache.clear();syncTracks();ytSettings();if(route()==='search')paintMain();message('YouTube API key removed');break;
    case 'ytlink':await playYTLink(id);break;
    case 'ytlinksave':await saveYTLink(id);break;
    case 'spadd':{
      if(!id){
        if(!(state.spAuth&&state.spAuth.access)&&!spServer){spSettings();break}
        search='';go('search');setTimeout(()=>{(mobile()?$('qmobile'):$('query'))?.focus()},60);break;
      }
      const tr=track(id);if(tr&&tr.sp){await saveSPTrack(tr);message('Added to your Spotify library')}break;
    }
    case 'spforget':await removeSPTrack(id);break;
    case 'spcopy':{
      const tr=track(id),url=tr&&tr.sp?'https://open.spotify.com/track/'+tr.sp:'';
      if(url){try{await navigator.clipboard.writeText(url);message('Spotify link copied')}catch{modal('Spotify link','<input readonly value="'+h(url)+'">')}}
      break;
    }
    case 'spsettings':spSettings();break;
    case 'spconnect':await spLogin();break;
    case 'spdisconnect':
      spResetPlayer();state.spAuth=null;save();spCache.clear();spSearchState={key:'',status:'idle',results:[]};syncTracks();
      spSettings();message('Disconnected from Spotify');if(route()==='search')paintMain();break;
    case 'spcopyuri':{
      try{await navigator.clipboard.writeText(spRedirectUri());const ok=$('spcopyok');if(ok)ok.textContent='Copied'}catch{const ok=$('spcopyok');if(ok)ok.textContent='Select and copy manually'}
      break;
    }
    case 'spurl':await importSpotifyLink(id);break;
    case 'itadd':{
      if(!id){search='';go('search');setTimeout(()=>{(mobile()?$('qmobile'):$('query'))?.focus()},60);break}
      const tr=track(id);if(tr&&tr.it){await saveITTrack(tr);message('Added to your previews')}break;
    }
    case 'itforget':await removeITTrack(id);break;
    case 'itcopy':{
      const tr=track(id),url=tr&&tr.previewUrl||'';
      if(url){try{await navigator.clipboard.writeText(url);message('Preview link copied')}catch{modal('Preview link','<input readonly value="'+h(url)+'">')}}
      break;
    }
    case 'install':
      if(installPrompt){installPrompt.prompt();installPrompt=null}
      else modal('Install Music','<h3>iPhone and iPad</h3><p>Open Music in Safari. Tap Share, then Add to Home Screen.</p><h3>Android and Windows</h3><p>Open the hosted app in Chrome or Edge and choose Install Music or Add to Home screen from the browser menu.</p><p>Already using a standalone app? You’re ready to listen.</p>');break;
    case 'new':modal('What’s new',option('open:a15','disc-3','Live at Sunset · Signal Club')+option('open:show','podcast','Inside the Mix · 2 episodes')+option('open:book','book-open','The Last Ferry · 2 chapters'));break;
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
  }catch{message('Local imports need browser storage. Demo mode is available.')}
  syncTracks();
  state.queue=clean(state.queue);state.past=clean(state.past);
  if(!track(state.id)){state.id='t17';state.position=0}
  if(!saved.id)state.queue=collection('p0').ids.slice(1);
  navigate();
}
async function removeFile(id){
  await useStore('readwrite',s=>s.delete(id));
  if(state.id===id)select('t17',[],'p0',false,false);
  locals=locals.filter(t=>t.id!==id);tracks=tracks.filter(t=>t.id!==id);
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
  const type=e.target.dataset.kind,files=[...e.target.files];
  e.target.value='';if(!files.length)return;
  let added=0;const imported=[];
  for(const blob of files){
    const duration=await getDuration(blob);if(!duration)continue;
    let parts=blob.name.replace(/\.[^.]+$/,'').split(' - ').map(s=>s.trim()).filter(Boolean);
    if(parts.length>1&&/^\d{1,3}[.)]?$/.test(parts[0]))parts=parts.slice(1); // drop leading track numbers
    const name=parts.length>1?parts.slice(1).join(' - '):(parts[0]||'Local audio');
    const artist=parts.length>1?parts[0]:'Local artist';
    const t={id:'f'+uid(),local:true,name,artist,album:'Local Files',genre:type==='Music'?'Local':type,art:-2,blob,duration,type};
    try{await useStore('readwrite',s=>s.put(t));locals.unshift(t);tracks.push(t);imported.push(t);added++}catch{message('Storage full or unavailable');break}
  }
  if(added){go('files');render();message('Imported '+added+' of '+files.length+' files — full songs play from this device')}
  else message('Imported 0 of '+files.length+' files');
  // Enrich local files in the background with artwork and metadata from the iTunes Search API.
  // Audio always stays the imported file; one request at a time to respect iTunes rate limits.
  if(imported.length)(async()=>{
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
  const el=e.target.closest('[data-do]');if(el){e.preventDefault();act(el.dataset.do,el)}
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
  const el=$(id);el?.focus({preventScroll:true});el?.setSelectionRange(pos,pos);
}
document.addEventListener('input',e=>{
  const el=e.target,id=el.id,v=el.value,pos=el.selectionStart;
  if(el.classList.contains('volume')){state.volume=Math.max(0,Math.min(1,+v/100));applyVolume();el.style.setProperty('--pct',v+'%');save()}
  if(el.dataset.band!==undefined){state.equalizer[el.dataset.band]=+v;el.nextElementSibling.textContent=v+' dB';el.style.setProperty('--pct',((+v+12)/24*100)+'%');updateEQ();save()}
  if(el.classList.contains('seek'))seek(+v/1000*mediaDuration());
  if(id==='query'||id==='qmobile'){
    search=v;
    if(route()!=='search')history.pushState(null,'','#search');
    paintMain();$('main').scrollTop=0;if(id==='qmobile')refocus(id,pos);
  }
  if(id==='filter'){filter=v;paintMain();refocus(id,pos)}
  if(id.startsWith('libquery')){libQuery=v;library();refocus(id,pos)}
});
document.addEventListener('change',e=>{if(e.target.classList.contains('volume'))playback()});
document.addEventListener('keydown',e=>{
  if(dialog.open)return;
  if(e.key==='Escape'){if(full)act('closefull');else act('closepanel');return}
  if(e.key==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();(mobile()?$('qmobile'):$('query'))?.focus();return}
  if(e.target.matches('input,textarea')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.code==='Space'){e.preventDefault();act('toggle')}
  if(e.key==='m')act('mute');
  if(e.key==='ArrowRight')e.shiftKey?next():seek(mediaTime()+10);
  if(e.key==='ArrowLeft')e.shiftKey?previous():seek(mediaTime()-10);
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)&&location.hostname!=='music.invalid'){
  // When an updated worker takes over, reload once so the tab runs the new app files instead of
  // the previous version's cached ones. The first-ever install does not reload.
  const hadController=!!navigator.serviceWorker.controller;
  let swReloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(hadController&&!swReloaded){swReloaded=true;location.reload()}
  });
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>message('Offline cache unavailable'));
}
if(/^https?:$/.test(location.protocol)&&location.hostname!=='music.invalid'&&!location.hostname.endsWith('.github.io')&&location.hostname!=='github.io'){
  fetch('/api/spotify/status').then(r=>r.ok?r.json():null).then(d=>{
    if(!d||!d.configured)return;
    spServer=true;
    if(route()==='search'&&spSearchState.status==='need_auth'){spSearchState={key:'',status:'idle',results:[]};paintMain()}
  }).catch(()=>{});
  fetch('/api/youtube/status').then(r=>r.ok?r.json():null).then(d=>{
    if(!d||!d.configured)return;
    ytServer=true;
    if(route()==='search'&&!['ok','pending'].includes(ytState.status)){ytState={key:'',status:'idle',results:[]};ytPendingKey='';paintMain()}
  }).catch(()=>{});
}
async function boot(){
  await finishSpotifyLogin();
  await localLibrary();
}
boot();
})();

