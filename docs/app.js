(()=>{
'use strict';
const $=id=>document.getElementById(id), audio=$('audio'), dialog=$('dialog');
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
  shuffle:false,repeat:0,auto:true,volume:.7,speed:1,marks:{},id:'t17',queue:[],past:[],source:'p0',position:0
},saved);
const save=()=>{try{localStorage.setItem('music-v1',JSON.stringify(state))}catch{}};
let toastTimer,installPrompt,timer,deadline=0,search='',category='All',libKind='',libQuery='',libSort='Recents',libOpen=false;
let panel='',full=false,sort='Custom order',filter='',activeList=[],trackUrl,recorded=false;
const mobile=()=>matchMedia('(max-width: 760px)').matches;
let db,locals=[],tracks=[...catalog,...spoken];
const track=id=>tracks.find(t=>t.id===id);
const now=()=>track(state.id)||catalog[0];
const isSong=id=>!!track(id);
const clean=ids=>ids.filter(isSong);
const route=()=>location.hash.slice(1)||'home';
const recs=(anchor,off=0)=>recommend(tracks,state,anchor,off);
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
  if(o.id==='files')return o.ids.length+' files';
  if(o.kind==='Artist')return 'Artist';
  if(o.kind==='Album')return 'Album • '+o.artist;
  if(o.kind==='Playlist')return 'Playlist • '+(o.editable?state.name:'Music');
  return o.artist||o.kind;
}
function art(o,extra=''){
  const n=o.art, mix=o.stripe, icon=n===-1?svg('heart',32,true):n<0?svg('music-2',32):'';
  const style=n>=0?`--x:${n%4*100/3}%;--y:${Math.floor(n/4)*100/3}%;`:'';
  return `<span class="art ${n===-1?'purple':n<0?'emptyart':''} ${o.kind==='Artist'?'round':''} ${mix?'mixart':''} ${extra}" style="${style}${mix?'--stripe:'+mix:''}">${icon}${mix?logo+'<b>'+h(o.name)+'</b>':''}</span>`;
}
function heart(id){
  const yes=state.likes.includes(id);
  return btn('like:'+id,yes?'circle-check':'circle-plus',yes?'Remove from Liked Songs':'Add to Liked Songs',yes?'green':'',20);
}
function playBtn(id,cls=''){
  const on=!audio.paused&&(track(id)?state.id===id:state.source===id);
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
    <button class="songtitle" data-do="${action}"><span class="num">${active&&!audio.paused?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>
    ${queue?btn('up:'+i,'arrow-up','Move up','',16)+btn('down:'+i,'arrow-down','Move down','',16)+btn('unqueue:'+i,'x','Remove from queue','',17):
      `<button class="albumname" data-do="open:${t.local?'files':t.file?t.type==='Podcasts'?'show':'book':'a'+t.art}">${h(t.album)}</button>${heart(id)}<span class="duration">${fmt(t.duration)}</span>${btn('context:'+id,'ellipsis','Options for '+t.name,'',19)}`}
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
  const ids=values([...state.pins,...state.custom.map(c=>c.id),...state.saved,'liked','files']);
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
  const pins=values([...state.custom.map(x=>x.id),...state.recent.filter(id=>track(id)?.type==='Music').slice(0,2),...base]).filter(id=>!state.omitted.includes(id)).slice(0,8);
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
function results(){
  const q=search.trim().toLowerCase();
  const field=`<div class="mobilequery"><h1>Search</h1><input aria-label="Search" id="qmobile" type="search" value="${h(search)}" placeholder="What do you want to play?"></div>`;
  if(!q)return field+`<h2>Browse all</h2><div class="genres">${genres.map((g,i)=>{
    const a=albums.find(a=>a.genre===g);
    return `<button data-do="open:g${i}" style="background:${a.color}">${h(g)}${art(a)}</button>`;
  }).join('')}</div>`+shelf('Explore playlists',mixes.map(x=>x.id),'explore',true);
  const group=values([...mixes,...daily,...state.custom,...albums,...albums.map(a=>collection('r'+a.art)),collection('show'),collection('book')].filter(o=>o.name.toLowerCase().includes(q)).map(o=>o.id));
  const ids=tracks.filter(t=>[t.name,t.artist,t.album,t.genre,t.type].join(' ').toLowerCase().includes(q)).map(t=>t.id);
  return field+(ids.length?'<h2>Songs and episodes</h2>'+rows(ids):'')+shelf('Artists, albums and playlists',group,'matches',true)+(!ids.length&&!group.length?'<div class="empty"><h2>No results for “'+h(search)+'”</h2>Try a song, artist, album or genre.</div>':'');
}
function detail(o){
  let ids=clean(o.ids);
  const liked=o.id==='liked',history=o.id==='history',files=o.id==='files',artist=o.kind==='Artist';
  const more=o.editable?btn('edit:'+o.id,'pencil','Edit playlist')+btn('addsongs:'+o.id,'list-plus','Add songs'):
    files?btn('import','upload','Import audio'):liked||history?'':artist?`<button class="outline" data-do="save:${o.id}">${state.saved.includes(o.id)?'Following':'Follow'}</button>`:btn('save:'+o.id,state.saved.includes(o.id)?'circle-check':'circle-plus','Save to Your Library',state.saved.includes(o.id)?'green':'',30);
  const count=ids.length;
  const by=o.artist||(o.editable||liked||files||history?state.name:'Music');
  const also=artist?shelf('Discography',['a'+o.art],'album'):o.kind==='Album'?shelf('More like this',recs(track(ids[0])).slice(0,8),'similar'):o.editable&&count?shelf('Recommended',recs(track(ids[0])).filter(id=>!ids.includes(id)).slice(0,8),'additions'):'';
  const duration=ids.reduce((n,id)=>n+(track(id).duration||0),0);
  if(filter)ids=ids.filter(id=>(track(id).name+' '+track(id).artist).toLowerCase().includes(filter.toLowerCase()));
  if(sort!=='Custom order')ids.sort((a,b)=>sort==='Duration'?track(a).duration-track(b).duration:track(a)[sort==='Title'?'name':'artist'].localeCompare(track(b)[sort==='Title'?'name':'artist']));
  return `<div class="hero">${art(o)}<div><small>${o.kind}</small><h1>${h(o.name)}</h1>
  <div class="description">${h(o.description||'')}</div><b>${h(by)}</b> • ${o.id==='show'?count+' episodes':o.id==='book'?count+' chapters':qty(count)}${duration?' • '+clock(duration):''}</div></div>
  <div class="actions">${playBtn(o.id)}${btn('shuffle','shuffle','Shuffle',state.shuffle?'green':'',25)}${more}${btn('context:'+o.id,'ellipsis','More options','',25)}<label>${svg('search',18)}<input id="filter" placeholder="Filter" value="${h(filter)}" aria-label="Filter tracks"></label><button data-do="sort">${sort} ${svg('list',17)}</button></div>
  ${ids.length?'<div class="tablehead"><span>#　 Title</span><span>Album</span>'+svg('clock-3',16)+'</div>'+rows(ids):`<div class="empty"><h2>${filter?'No matches':liked?'Songs you like will appear here':files?'Play music from your device':history?'Your history starts with a play':'Add your first song'}</h2><button class="primary" data-do="${files?'import':o.editable?'addsongs:'+o.id:'browse'}">${files?'Choose files':o.editable?'Add songs':'Find music'}</button></div>`}
  ${also}`;
}
function paintMain(){
  const r=route(),m=$('main'),o=collection(r),section=sections[r.slice(4)];
  m.className=r==='home'?'feed':o?'detail':'other';
  m.style.setProperty('--color',o?.art===-1?'#51379d':albums[o?.art]?.color||'#3b334e');
  if(r==='library'){library();return}
  m.innerHTML=(r!=='home'&&r!=='search'?btn('back','chevron-left','Back','mobileback',26):'')+
    (r==='home'?home():r==='search'?results():o?detail(o):section?shelf(section.name,section.ids,'expanded',true):home());
}
function controls(big=false){
  const playing=!audio.paused,skip=now().type!=='Music';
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
  const t=now(),vol=state.volume;
  $('player').innerHTML=`<div class="current"><button class="info" data-do="expand">${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>${heart(t.id)}${btn('toggle',audio.paused?'play':'pause',audio.paused?'Play':'Pause','phoneplay',24,true)}</div>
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
    ${art(t)}<div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    ${progress()}${controls(true)}<div class="bigfoot">${btn('timer','timer','Sleep timer')}<button data-do="speed">${state.speed}×</button>${btn('share:'+t.id,'share-2','Share') }${btn('panel:queue','list-music','Queue')}</div></div>`;
  }
  side();tick();
}
function side(){
  const el=$('panel');el.hidden=!panel;
  if(!panel)return;
  const t=now();
  el.innerHTML=`<div class="sidehead"><h3>${panel==='queue'?'Queue':'Now Playing'}</h3>${btn('closepanel','x','Close panel')}</div>`+
    (panel==='queue'?`<h4>Now playing</h4>${row(t.id,0,'current')}<div class="sidehead"><h4>Next up</h4><button data-do="clear">Clear queue</button></div>${state.queue.map((id,i)=>row(id,i,'queue')).join('')||'<p>Your queue is empty.</p>'}
    <h4>Recommended</h4>${recs(t).filter(id=>!state.queue.includes(id)).slice(0,5).map((id,i)=>row(id,i,'current')).join('').replaceAll('data-do="toggle"','data-do="suggest"')}`:
    `<button class="sideart" data-do="expand">${art(t)}</button><div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    <div class="box"><h3>${h(t.album)}</h3><p>${h(t.genre)}${t.bpm?' • '+t.bpm+' BPM':''}</p>
    ${t.local?'On this device':t.file?'Original narrated short':'Original instrumental'}${!t.local&&!t.file?option('open:r'+t.art,'user-round','View artist'):''}</div>
    <div class="sidehead"><h4>Next in queue</h4><button data-do="panel:queue">Open queue</button></div>${state.queue[0]?row(state.queue[0],0,'queue'):''}`);
}
function tick(){
  const time=audio.getAttribute('src')?audio.currentTime:state.position||0;
  const length=audio.duration||now().duration||1;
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
  if(!audio.getAttribute('src'))return;
  state.position=audio.currentTime||0;
  if(now().type!=='Music')state.marks[state.id]=audio.ended?0:state.position;
  save();
}
function loadSong(){
  if(trackUrl)URL.revokeObjectURL(trackUrl);
  const t=now();
  trackUrl=t.file?'':URL.createObjectURL(t.blob||compose(t));
  audio.src=t.file||trackUrl;
  audio.volume=state.volume;audio.playbackRate=state.speed;
  const start=state.position||state.marks[t.id]||0;
  if(start>0)audio.currentTime=start;
  if('mediaSession' in navigator&&'MediaMetadata' in window)navigator.mediaSession.metadata=new MediaMetadata({title:t.name,artist:t.artist,album:t.album,artwork:[{src:'icon512.png',sizes:'512x512',type:'image/png'}]});
}
function resume(){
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
  if(natural&&state.repeat===2){audio.currentTime=0;resume();return}
  if(state.queue.length){select(state.queue[0],state.queue.slice(1),state.source);return}
  if(state.repeat===1){
    const ids=collection(state.source||'')?.ids||[state.id];startList(ids,null,state.source);return;
  }
  if((state.auto||!natural)&&now().type==='Music'){
    const ids=recs(now());if(ids.length){startList(ids.slice(0,12),null,'radio');return}
  }
  audio.pause();audio.currentTime=0;persistPosition();playback();
}
function previous(){
  if(audio.currentTime>3||!state.past.length){seek(0);return}
  const [id,...rest]=state.past;state.past=rest;select(id,[state.id,...state.queue],state.source,true,false);
}
function seek(seconds){
  if(!audio.getAttribute('src'))loadSong();
  audio.currentTime=Math.max(0,Math.min(audio.duration||now().duration,seconds));tick();
}
audio.onended=()=>next(true);
audio.onpause=()=>{persistPosition();playback();paintMain()};
audio.onplay=()=>{
  state.recent=[state.id,...exclude(state.recent,state.id)].slice(0,50);
  if(!recorded){state.plays[state.id]=(state.plays[state.id]||0)+1;recorded=true}
  save();playback();library();paintMain();
};
audio.ontimeupdate=tick;
setInterval(()=>{if(!audio.paused)persistPosition()},5000);
window.addEventListener('pagehide',persistPosition);
if('mediaSession' in navigator)for(const [key,fn] of Object.entries({play:resume,pause:()=>audio.pause(),nexttrack:()=>next(),previoustrack:previous,seekto:d=>seek(d.seekTime)})){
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
  const pinned=state.pins.includes(id);
  const options=[
    ['play:'+id,'play','Play'],
    ...(t?[
      ['like:'+id,'heart',state.likes.includes(id)?'Remove from Liked Songs':'Add to Liked Songs'],
      ['choose:'+id,'list-plus','Add to playlist'],
      ['nextup:'+id,'list-music','Play next'],
      ['enqueue:'+id,'list-end','Add to queue'],
      ...(inList?.ids.includes(id)?[['remove:'+id,'circle-minus','Remove from playlist'],['first:'+id,'arrow-up','Move to top']]:[]),
      ...(!t.local&&!t.file?[['open:r'+t.art,'user-round','Go to artist'],['open:a'+t.art,'album','Go to album']]:[]),
      ...(t.type==='Music'?[['radio:'+id,'radio','Go to song radio'],['hide:'+id,'circle-minus',state.hidden.includes(id)?'Allow in recommendations':'Not interested']]:[]),
      ...(t.local?[['forget:'+id,'trash-2','Remove from this device']]:[])
    ]:[
      ...(!o.editable&&!['liked','history','files','radio'].includes(id)?[['save:'+id,'library-big',state.saved.includes(id)?'Remove from Your Library':'Save to Your Library']]:[]),
      ...(o.editable||state.saved.includes(id)||id==='liked'?[['pin:'+id,'pin',pinned?'Unpin from library':'Pin in library']]:[]),
      ...(o.editable?[['edit:'+id,'pencil','Edit details'],['addsongs:'+id,'list-plus','Add songs'],['delete:'+id,'trash-2','Delete playlist']]:[]),
      ['enqueue:'+id,'list-end','Add to queue']
    ]),
    ...(route()==='home'?[['omit:'+id,'circle-minus','Remove from Home shortcuts']]:[]),
    ...(!t?.local&&!o.editable&&!['liked','files','history','radio'].includes(id)?[['share:'+id,'share-2','Share']]:[])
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
  if(track(id)?.local){message('Local audio stays on this device');return}
  const url=(location.hostname.endsWith('github.io')?location.href.split('#')[0]:'https://shashank4066.github.io/Music/')+'#'+id;
  try{
    if(navigator.share)await navigator.share({title:item(id).name,url});
    else {await navigator.clipboard.writeText(url);message('Link copied')}
  }catch(err){if(err.name!=='AbortError')modal('Share link','<input readonly value="'+h(url)+'">')}
}
function act(spec,el){
  const [a,id,arg]=spec.split(':');
  if(dialog.open)dialog.close();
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
    case 'toggle':if(audio.paused)resume();else audio.pause();break;
    case 'play':
      if(!audio.paused&&(isSong(id)?state.id===id:state.source===id)){audio.pause();break}
      if(isSong(id))startList([id,...recs(track(id))],id,null);
      else startList(route()===id&&activeList.length&&collection(id).ids.includes(activeList[0])?activeList:collection(id).ids,null,id);
      break;
    case 'row':if(id===state.id&&audio.getAttribute('src'))act('toggle');else startList(activeList,id,route());break;
    case 'next':next();break;
    case 'prev':previous();break;
    case 'fast':seek(audio.currentTime+15);break;
    case 'rewind':seek(audio.currentTime-15);break;
    case 'shuffle':
      state.shuffle=!state.shuffle;
      if(state.shuffle){state.unshuffled=[...state.queue];state.queue=shuffled(state.queue)}
      else if(state.unshuffled){const old=state.unshuffled;state.queue.sort((a,b)=>old.indexOf(a)-old.indexOf(b));delete state.unshuffled}
      message('Shuffle '+(state.shuffle?'on':'off'));playback();paintMain();break;
    case 'repeat':state.repeat=(state.repeat+1)%3;message(['Repeat off','Repeat all','Repeat one'][state.repeat]);playback();break;
    case 'mute':if(state.volume){state.lastVol=state.volume;state.volume=0}else state.volume=state.lastVol||.7;
      audio.volume=state.volume;playback();break;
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
    case 'rate':state.speed=+id;audio.playbackRate=+id;playback();message('Speed · '+id+'×');break;
    case 'timer':modal('Sleep timer',[5,10,15,30,45,60].map(n=>option('sleep:'+n,'moon',n+' minutes')).join('')+(deadline?option('sleep:0','x','Cancel · '+Math.ceil((deadline-Date.now())/60000)+' min left'):''));break;
    case 'sleep':clearTimeout(timer);deadline=+id?Date.now()+id*60000:0;
      if(deadline)timer=setTimeout(()=>{audio.pause();deadline=0;playback()},+id*60000);
      playback();message(deadline?'Stopping in '+id+' minutes':'Sleep timer off');break;
    case 'share':share(id);break;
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
    tracks=[...catalog,...spoken,...locals];
  }catch{message('Local imports need browser storage. Demo mode is available.')}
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
  let added=0;
  for(const blob of files){
    const duration=await getDuration(blob);if(!duration)continue;
    const [first,...rest]=blob.name.replace(/\.[^.]+$/,'').split(' - ');
    const t={id:'f'+uid(),local:true,name:rest.length?rest.join(' - '):first,artist:rest.length?first:'Local artist',album:'Local Files',genre:type==='Music'?'Local':type,art:-2,blob,duration,type};
    try{await useStore('readwrite',s=>s.put(t));locals.unshift(t);tracks.push(t);added++}catch{message('Storage full or unavailable');break}
  }
  if(added){go('files');render()}
  message('Imported '+added+' of '+files.length+' files');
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
  if(el.classList.contains('volume')){audio.volume=state.volume=+v/100;el.style.setProperty('--pct',v+'%');save()}
  if(el.dataset.band!==undefined){state.equalizer[el.dataset.band]=+v;el.nextElementSibling.textContent=v+' dB';el.style.setProperty('--pct',((+v+12)/24*100)+'%');updateEQ();save()}
  if(el.classList.contains('seek'))seek(+v/1000*(audio.duration||now().duration));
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
  if(e.key==='ArrowRight')e.shiftKey?next():seek(audio.currentTime+10);
  if(e.key==='ArrowLeft')e.shiftKey?previous():seek(audio.currentTime-10);
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)&&location.hostname!=='music.invalid'){
  navigator.serviceWorker.register('./sw.js').catch(()=>message('Offline cache unavailable'));
}
localLibrary();
})();

