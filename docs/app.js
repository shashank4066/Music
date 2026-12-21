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
// ---- Profiles and local state ----
const ACCOUNT_KEY='music:accounts',SESSION_KEY='music:session',LEGACY_KEY='music-v1',GUEST_ID='guest';
const rawStored=key=>{try{return localStorage.getItem(key)}catch{return null}};
const readJSON=(key,fallback)=>{try{const raw=rawStored(key);return raw?JSON.parse(raw):fallback}catch{return fallback}};
const writeJSON=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const removeStored=key=>{try{localStorage.removeItem(key)}catch{}};
let accounts=readJSON(ACCOUNT_KEY,{});
if(!accounts||typeof accounts!=='object'||Array.isArray(accounts))accounts={};
let session=readJSON(SESSION_KEY,null);
if(!session||typeof session!=='object'||!['account','guest'].includes(session.type)||(session.type==='account'&&!session.id))session=null;
const normUser=u=>String(u||'').trim().toLowerCase();
const validUsername=u=>/^[a-zA-Z0-9._-]{3,24}$/.test(String(u||'').trim());
const profileKey=id=>id===GUEST_ID?LEGACY_KEY+':guest':LEGACY_KEY+':acct:'+id;
const currentAccount=()=>session&&session.type==='account'?accounts[session.id]||null:null;
const isGuest=()=>!!session&&session.type==='guest';
const bytesToHex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
const hexToBytes=hex=>Uint8Array.from(String(hex||'').match(/../g)||[],x=>parseInt(x,16));
function randomSalt(){
  const a=new Uint8Array(16);
  if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(a);
  else for(let i=0;i<a.length;i++)a[i]=Math.floor(Math.random()*256);
  return bytesToHex(a);
}
// Passwords are salted and stretched with PBKDF2-SHA256; older WebViews fall back to a salted
// iterated hash. Nothing is ever stored in plain text and no credential leaves the device.
async function derivePassword(password,{salt,algo,iterations=120000}){
  const enc=new TextEncoder();
  if(algo==='pbkdf2'&&window.crypto&&crypto.subtle){
    try{
      const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
      const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:hexToBytes(salt),iterations},key,256);
      return 'pbkdf2$'+iterations+'$'+bytesToHex(new Uint8Array(bits));
    }catch{}
  }
  let h1=0x811c9dc5,h2=0x9e3779b9;
  const data=enc.encode(salt+':'+String(password)),rounds=6000;
  for(let round=0;round<rounds;round++)for(let i=0;i<data.length;i++){
    h1=Math.imul(h1^data[i],16777619)>>>0;
    h2=Math.imul(h2^((data[i]+round)&255),2246822519)>>>0;
  }
  return 'fnv$'+h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0');
}
const sameHash=(a,b)=>{a=String(a);b=String(b);let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0};
const defaults={
  name:'Music Fan',likes:[],saved:['p0','p1','p2','p3','p4','p5','r0','r1','r2','a0','a1'],
  custom:[],recent:[],plays:{},hidden:[],omitted:[],searches:[],pins:['liked'],
  shuffle:false,repeat:0,auto:true,volume:.7,speed:1,marks:{},id:catalog[0].id,queue:[],past:[],source:'p0',position:0,
  youtube:[],ytApiKey:'',favorites:[],onboarded:false
};
let saved={},state={...defaults},stateKey='';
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
  const hadObsolete=Object.keys(raw).some(k=>!(k in defaults))||['pins','saved','likes','recent','omitted','hidden','queue','past'].some(k=>Array.isArray(next[k])&&next[k].some(obsoleteId))||(Array.isArray(next.custom)&&next.custom.some(p=>Array.isArray(p.ids)&&p.ids.some(obsoleteId)));
  for(const k of ['pins','saved','likes','recent','omitted','hidden','queue','past'])if(Array.isArray(next[k]))next[k]=next[k].filter(id=>!obsoleteId(id));
  if(Array.isArray(next.custom))for(const p of next.custom)if(Array.isArray(p.ids))p.ids=p.ids.filter(id=>!obsoleteId(id));
  if(typeof next.ytApiKey!=='string')next.ytApiKey='';
  next.favorites=[...new Set((Array.isArray(next.favorites)?next.favorites:[]).filter(id=>artists.some(a=>a.id===id)))];
  next.onboarded=!!next.onboarded;
  return {state:next,hadObsolete};
}
const save=()=>{if(stateKey)writeJSON(stateKey,state)};
function loadProfileState(key){
  const raw=rawStored(key),parsed=raw?readJSON(key,null):null,result=sanitizeState(parsed);
  saved=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
  state=result.state;stateKey=key;
  if(result.hadObsolete||raw===null)save();
}
function prepareProfile(key,seed){
  if(rawStored(key)!==null)return;
  const legacy=rawStored(LEGACY_KEY);
  if(legacy!==null){writeJSON(key,readJSON(LEGACY_KEY,{}));removeStored(LEGACY_KEY)}
  else writeJSON(key,seed||{});
}
function setSession(next){session=next;if(next)writeJSON(SESSION_KEY,next);else removeStored(SESSION_KEY)}
let toastTimer,installPrompt,timer,deadline=0,search='',libKind='',libQuery='',libSort='Recents',libOpen=false;
let panel='',full=false,sort='Custom order',filter='',activeList=[],trackUrl,recorded=false,showVideo=false;
let authMode='create',authBusy=false,tasteMode='',tastePick=new Set(),tasteFilter='';
const mobile=()=>matchMedia('(max-width: 760px)').matches;
let db,locals=[],tracks=[];
const ytErr=(code,text)=>{const e=Error(text||code);e.code=code;return e};
const ytSaved=()=>Array.isArray(state.youtube)?state.youtube:[];
let ytState={key:'',status:'idle',results:[]},ytCache=new Map(),ytDebounce=0,ytReqToken=0,ytPendingKey='',ytServer=false,ytExtra=[];
let ytPlayer=null,ytApiPromise=null,ytPlayerPromise=null,ytReady=false,ytActive=false,ytLoadedFor='',ytPaused=true,ytPos=0,ytAt=0,ytDuration=0,ytAdvancing=false,ytWantPlay=false;
// Background playback: mobile browsers stop the embedded player while the page is hidden.
// Remember the spot (ytResumePos), the last live position (ytLastPos) and whether playback was
// interrupted by backgrounding (ytBgPaused) so it can pick up again when the page is visible.
let ytBgPaused=false,ytResumePos=0,ytLastPos=0,ytBgNotice=false,mediaPosAt=0;
let trackMap=new Map();
function syncTracks(){
  // Keep the currently playing track resolvable even after its search results change.
  const active=tracks.find(t=>t.id===state.id&&t.yt);
  const next=[...ytSaved(),...ytExtra,...locals,...ytState.results,...catalog];
  if(active&&!next.some(t=>t.id===active.id))next.push(active);
  tracks=next;
  trackMap=new Map(next.map(t=>[t.id,t]));
}
syncTracks();
// O(1) lookups: rendering a large library or search list calls this many times per row.
const track=id=>trackMap.get(id);
const now=()=>track(state.id)||catalog[0];
const isSong=id=>!!track(id);
const clean=ids=>ids.filter(isSong);
const route=()=>location.hash.slice(1)||'home';
const recs=(anchor,off=0)=>recommend(tracks,state,anchor,off);
// Playback engine: catalog and online songs use the official YouTube IFrame Player embedded in
// the page, while local files play from the <audio> element.
function isPaused(){return ytActive?ytPaused:audio.paused}
function mediaTime(){return ytActive?ytTime():audio.currentTime}
function mediaDuration(){return ytActive?(ytDuration||now().duration||0):audio.duration}
function message(text){
  clearTimeout(toastTimer);$('toasts').textContent=text;$('toasts').classList.add('visible');
  toastTimer=setTimeout(()=>$('toasts').classList.remove('visible'),2600);
}
function collection(id){
  if(!id)return null;
  const custom=state.custom.find(x=>x.id===id);if(custom)return {...custom,image:track(custom.ids[0])?.image||'',kind:'Playlist',editable:true};
  const mix=mixes.find(x=>x.id===id);if(mix)return mix;
  const dailyMix=daily.find(x=>x.id===id);
  if(dailyMix){
    const seedTrack=track(dailyMix.seed)||catalog[0],picks=diverse(recs(seedTrack,dailyMix.offset||0),13,2);
    const ids=values([...(!state.hidden.includes(seedTrack.id)?[seedTrack.id]:[]),...picks]).slice(0,14);
    return {...dailyMix,image:track(ids[0])?.image||dailyMix.image||'',ids};
  }
  if(id==='liked'){const ids=clean(state.likes);return {id,name:'Liked Songs',image:track(ids[0])?.image||'',ids,kind:'Playlist'};}
  if(id==='youtube'){const ids=ytSaved().map(t=>t.id);return {id,name:'Saved songs',image:track(ids[0])?.image||'',ids,kind:'Playlist'};}
  if(id==='files'){const ids=locals.map(t=>t.id);return {id,name:'Local Files',image:track(ids[0])?.image||'',ids,kind:'Folder'};}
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
  if(o.kind==='Playlist')return 'Playlist • '+(o.editable?state.name:'Music');
  return o.artist||o.kind;
}
function art(o,extra=''){
  if(!o)return '';
  if(o.image)return `<span class="art photo ${o.kind==='Artist'?'round':''} ${extra}"><img src="${h(o.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`;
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
function row(id,i,mode=''){
  const t=track(id); if(!t)return '';
  const queue=mode==='queue',active=state.id===id;
  const action=queue?'jump:'+i:mode==='current'?'toggle':'row:'+id;
  return `<div class="song ${active?'active':''} ${mode}" data-song="${id}">
    <button class="songtitle" data-do="${action}"><span class="num">${active&&!isPaused()?svg('audio-lines',16):i+1}</span>${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>
    ${queue?btn('up:'+i,'arrow-up','Move up','',16)+btn('down:'+i,'arrow-down','Move down','',16)+btn('unqueue:'+i,'x','Remove from queue','',17):
      `<button class="albumname" data-do="open:${t.local?'files':t.albumId||'youtube'}">${h(t.album)}</button>${heart(id)}<span class="duration">${fmt(t.duration)}</span>${btn('context:'+id,'ellipsis','Options for '+t.name,'',19)}`}
  </div>`;
}
function rows(ids){
  activeList=clean(ids);
  return `<div class="songlist">${activeList.map((id,i)=>row(id,i)).join('')}</div>`;
}
// ---- Welcome, artist taste picker and local profiles ----
function welcomeMarkup(mode){
  const existing=Object.values(accounts);
  const artIds=['fHI8X4OXluQ','JGwWNGJdvx8','BddP6PYo2gs','TUVcZfQe-Kw','L9l8zCOwEII','3K66ntQkJko'];
  const art=artIds.map((id,i)=>{const t=catalog.find(x=>x.yt===id);return t?`<span class="orbit o${i+1}"><img src="${h(t.image)}" alt="" referrerpolicy="no-referrer"></span>`:''}).join('');
  const tabs=`<div class="auth-tabs" role="tablist"><button type="button" role="tab" aria-selected="${mode==='create'}" class="${mode==='create'?'chosen':''}" data-auth="tab:create">Create account</button><button type="button" role="tab" aria-selected="${mode==='login'}" class="${mode==='login'?'chosen':''}" data-auth="tab:login">Sign in</button></div>`;
  const quick=existing.length?`<div class="auth-accounts"><span>Saved on this device</span>${existing.slice(0,5).map(a=>`<button type="button" data-auth="fill:${h(a.username)}"><i>${h((a.displayName||a.username)[0].toUpperCase())}</i>${h(a.username)}</button>`).join('')}</div>`:'';
  return `<div class="auth-bg" aria-hidden="true"><span class="auth-glow g1"></span><span class="auth-glow g2"></span><div class="auth-art">${art}<span class="orbit eq"><i></i><i></i><i></i><i></i><i></i></span></div></div>
  <div class="auth-card">
    <div class="auth-brand">${logo}<span>Music</span></div>
    <span class="eyebrow">${mode==='create'?'Your music, your taste':'Welcome back'}</span>
    <h1>${mode==='create'?'Create your account':'Sign in to Music'}</h1>
    <p class="auth-lead">${mode==='create'?'Choose the artists you love and get Daily Mixes, picks and a home feed built around your taste.':'Pick up your likes, playlists and personal mixes right where you left off.'}</p>
    ${tabs}
    ${mode==='login'?quick:''}
    <form id="authform" class="auth-form" data-mode="${mode}" novalidate>
      ${mode==='create'?`<label><span>Display name</span><input id="authname" autocomplete="name" maxlength="32" placeholder="What should we call you?"></label>`:''}
      <label><span>Username</span><input id="authuser" autocomplete="username" maxlength="24" autocapitalize="none" spellcheck="false" placeholder="3–24 letters or numbers" required></label>
      <label><span>Password</span><span class="passwrap"><input id="authpass" type="password" autocomplete="${mode==='create'?'new-password':'current-password'}" maxlength="128" placeholder="${mode==='create'?'At least 6 characters':'Your password'}" required><button type="button" class="eye" data-auth="eye" aria-label="Show password" title="Show password">${svg('eye',20)}</button></span></label>
      ${mode==='create'?`<label><span>Confirm password</span><input id="authpass2" type="password" autocomplete="new-password" maxlength="128" placeholder="Repeat your password" required></label>`:''}
      <p class="auth-error" id="autherror" role="alert" aria-live="polite"></p>
      <button class="primary auth-submit" type="submit"><span>${mode==='create'?'Create account':'Sign in'}</span>${svg('arrow-right',19)}</button>
    </form>
    <div class="auth-or"><span>or</span></div>
    <button type="button" class="auth-guest" data-auth="guest">${svg('headphones',22)}<span><b>Continue as guest</b><small>No login needed. Likes, history and playlists are still saved on this device.</small></span></button>
    <p class="auth-note">${svg('shield',15)}<span>${mode==='login'?'Use the username and password you created on this device. Your data stays here.':'No email or phone needed. Your profile and listening data stay on this device.'}</span></p>
  </div>`;
}
function showAuthError(msg,id='autherror'){
  const el=$(id);if(!el)return;
  el.textContent=msg;el.classList.remove('pop','show');void el.offsetWidth;el.classList.add('pop','show');
}
function showWelcome(mode){
  authMode=mode||'create';authBusy=false;
  document.body.classList.add('auth-mode');document.body.classList.remove('taste-open');
  const taste=$('taste');if(taste){taste.hidden=true;taste.innerHTML=''}
  const box=$('auth');if(!box)return;
  box.hidden=false;box.innerHTML=welcomeMarkup(authMode);box.scrollTop=0;
  if(!mobile())setTimeout(()=>{if(!box.hidden)box.querySelector(authMode==='create'?'#authname':'#authuser')?.focus({preventScroll:true})},80);
}
async function makeAccount(username,password,displayName){
  const id=normUser(username);
  if(!validUsername(username))throw Error('Username needs 3–24 letters, numbers, dots, dashes or underscores.');
  if(accounts[id])throw Error('That username already exists on this device. Choose Sign in instead.');
  if(String(password).length<6)throw Error('Use at least 6 characters for your password.');
  const rec={username:String(username).trim(),displayName:String(displayName||'').trim()||String(username).trim(),salt:randomSalt(),algo:window.crypto&&crypto.subtle?'pbkdf2':'fnv',iterations:120000,createdAt:Date.now()};
  rec.hash=await derivePassword(password,rec);
  accounts[id]=rec;
  if(!writeJSON(ACCOUNT_KEY,accounts))throw Error('This device is blocking local storage, so the account cannot be saved.');
  return rec;
}
async function createAccount(username,password,displayName){
  const rec=await makeAccount(username,password,displayName),id=normUser(rec.username);
  setSession({type:'account',id});
  await activateProfile(id,{fresh:true,seed:{name:rec.displayName}});
}
async function signIn(username,password){
  const id=normUser(username),rec=accounts[id];
  if(!rec)throw Error('No account found with that username on this device.');
  const hash=await derivePassword(password,rec);
  if(!sameHash(hash,rec.hash))throw Error('Incorrect password. Try again.');
  setSession({type:'account',id});
  await activateProfile(id,{fresh:true});
}
async function continueAsGuest(){
  setSession({type:'guest'});
  await activateProfile(GUEST_ID,{fresh:true,seed:{name:'Guest'}});
}
async function handleAuthSubmit(form){
  if(authBusy)return;
  const mode=form.dataset.mode;
  const username=form.querySelector('#authuser')?.value.trim()||'';
  const password=form.querySelector('#authpass')?.value||'';
  const displayName=form.querySelector('#authname')?.value.trim()||'';
  const confirm=form.querySelector('#authpass2')?.value||'';
  if(!username){showAuthError('Enter a username.');return}
  if(!password){showAuthError('Enter your password.');return}
  if(mode==='create'){
    if(!validUsername(username)){showAuthError('Username needs 3–24 letters, numbers, dots, dashes or underscores.');return}
    if(password.length<6){showAuthError('Use at least 6 characters for your password.');return}
    if(password!==confirm){showAuthError('Those passwords do not match.');return}
    if(accounts[normUser(username)]){showAuthError('That username already exists on this device. Choose Sign in instead.');return}
  }
  authBusy=true;
  const btn=form.querySelector('.auth-submit'),html=btn?btn.innerHTML:'';
  if(btn){btn.disabled=true;btn.innerHTML='<span class="spinner" aria-hidden="true"></span><span>'+(mode==='create'?'Creating account…':'Signing in…')+'</span>'}
  try{
    if(mode==='create')await createAccount(username,password,displayName);
    else await signIn(username,password);
  }catch(err){
    authBusy=false;
    if(btn){btn.disabled=false;btn.innerHTML=html}
    showAuthError(err&&err.message||'Something went wrong. Try again.');
  }
}
async function handleAuthClick(e){
  const b=e.target.closest('[data-auth]');if(!b)return;
  const [a,arg]=b.dataset.auth.split(':');
  if(a==='tab'){
    const typed=$('authuser')?.value||'';authMode=arg;
    const box=$('auth');box.innerHTML=welcomeMarkup(arg);
    const user=$('authuser');if(user&&typed)user.value=typed;
    box.scrollTop=0;
    if(!mobile())setTimeout(()=>$(arg==='create'?'#authname':'#authpass')?.focus({preventScroll:true}),40);
  }else if(a==='eye'){
    const pass=$('authpass');if(!pass)return;
    const show=pass.type==='password';pass.type=show?'text':'password';
    b.innerHTML=svg(show?'eye-off':'eye',20);b.setAttribute('aria-label',show?'Hide password':'Show password');
  }else if(a==='fill'){
    const user=$('authuser');if(user)user.value=arg;
    $('authpass')?.focus();
  }else if(a==='guest'){
    if(authBusy)return;authBusy=true;b.disabled=true;b.classList.add('busy');
    const label=b.querySelector('b'),old=label?label.textContent:'';
    if(label)label.textContent='Setting things up…';
    try{await continueAsGuest()}
    catch(err){authBusy=false;b.disabled=false;b.classList.remove('busy');if(label)label.textContent=old;showAuthError(err&&err.message||'Could not start guest mode.')}
  }
}
function tasteArtists(){
  const counts=new Map();
  for(const t of catalog)if(t.artistId)counts.set(t.artistId,(counts.get(t.artistId)||0)+1);
  const score=a=>(tastePick.has(a.id)?100:0)+(counts.get(a.id)||0);
  return [...artists].sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name));
}
function tasteMarkup(){
  const list=tasteArtists(),need=Math.max(0,5-tastePick.size),ready=tastePick.size>=5;
  const names=[...tastePick].map(id=>artists.find(a=>a.id===id)?.name).filter(Boolean);
  const picks=names.slice(0,6).map(n=>`<span>${h(n)}</span>`).join('')+(names.length>6?`<span>+${names.length-6}</span>`:'');
  const cards=list.map((a,i)=>`<button type="button" class="artistpick ${tastePick.has(a.id)?'chosen':''}" data-taste="pick:${a.id}" data-name="${h(a.name.toLowerCase())}" aria-pressed="${tastePick.has(a.id)}" style="--i:${Math.min(i,18)}"><span class="pickart">${art({...a,kind:'Artist'})}${tastePick.has(a.id)?`<span class="pickcheck">${svg('check',16)}</span>`:`<span class="pickplus">${svg('plus',18)}</span>`}</span><b>${h(a.name)}</b></button>`).join('');
  return `<div class="taste-shell">
    <header class="taste-top"><div class="auth-brand">${logo}<span>Music</span></div>${tasteMode==='edit'?`<button type="button" class="icon taste-close" data-taste="close" aria-label="Close" title="Close">${svg('x',24)}</button>`:'<span class="taste-step">One quick step</span>'}</header>
    <section class="taste-intro">
      <span class="eyebrow">${tasteMode==='onboarding'?'Let’s personalise your music':'Your taste'}</span>
      <h1>${tasteMode==='onboarding'?'Choose 5 artists you love':'Edit your favorite artists'}</h1>
      <p>Pick at least five. We’ll tune your Daily Mixes, Picked for you, Discover Weekly and every recommendation around them. You can change this anytime in Settings.</p>
      <div class="taste-progress ${ready?'done':''}"><div class="taste-meta"><b class="picked">${tastePick.size} selected</b><span class="hintline">${ready?'Your sound is ready ✨':`Pick ${need} more to continue`}</span></div><span class="taste-bar"><i style="width:${Math.min(100,tastePick.size/5*100)}%"></i></span></div>
    </section>
    <label class="taste-search">${svg('search',20)}<input type="search" id="tastequery" placeholder="Search artists" autocomplete="off" aria-label="Search artists"></label>
    <div class="taste-grid">${cards}</div>
    <p class="taste-none" hidden>No artists match that search.</p>
    <footer class="taste-foot"><div class="taste-chips">${picks||'<span class="placeholder">Your picks will appear here</span>'}</div><button type="button" class="primary taste-continue ${ready?'ready':''}" data-taste="save" ${ready?'':'disabled'}>${tasteMode==='onboarding'?'Continue':'Save taste'} ${svg('arrow-right',19)}</button></footer>
  </div>`;
}
function paintTasteChrome(){
  const box=$('taste');if(!box)return;
  const n=tastePick.size,need=Math.max(0,5-n),ready=n>=5;
  const picked=box.querySelector('.picked');if(picked)picked.textContent=n+' selected';
  const hint=box.querySelector('.hintline');if(hint)hint.textContent=ready?'Your sound is ready ✨':`Pick ${need} more to continue`;
  const prog=box.querySelector('.taste-progress');if(prog)prog.classList.toggle('done',ready);
  const bar=box.querySelector('.taste-bar i');if(bar)bar.style.width=Math.min(100,n/5*100)+'%';
  const btn=box.querySelector('.taste-continue');if(btn){btn.disabled=!ready;btn.classList.toggle('ready',ready)}
  const chips=box.querySelector('.taste-chips');
  if(chips){
    const names=[...tastePick].map(id=>artists.find(a=>a.id===id)?.name).filter(Boolean);
    chips.innerHTML=(names.slice(0,6).map(x=>`<span>${h(x)}</span>`).join('')+(names.length>6?`<span>+${names.length-6}</span>`:''))||'<span class="placeholder">Your picks will appear here</span>';
  }
}
function openTaste(mode='edit'){
  if(dialog.open)dialog.close();
  tasteMode=mode;tastePick=new Set(state.favorites.filter(id=>artists.some(a=>a.id===id)));tasteFilter='';
  const box=$('taste');if(!box)return;
  box.hidden=false;box.innerHTML=tasteMarkup();box.scrollTop=0;
  document.body.classList.add('taste-open');document.body.classList.toggle('auth-mode',mode==='onboarding');
  if(mode==='onboarding'){const authBox=$('auth');if(authBox)authBox.hidden=true}
}
function handleTasteClick(e){
  const b=e.target.closest('[data-taste]');if(!b)return;
  const [a,arg]=b.dataset.taste.split(':');
  if(a==='pick'){
    if(!arg)return;
    const on=tastePick.has(arg);
    if(on)tastePick.delete(arg);else tastePick.add(arg);
    const card=b.closest('.artistpick')||b;
    card.classList.toggle('chosen',!on);card.setAttribute('aria-pressed',String(!on));
    const slot=card.querySelector('.pickart .pickcheck,.pickart .pickplus');
    if(slot)slot.outerHTML=`<span class="${!on?'pickcheck':'pickplus'}">${svg(!on?'check':'plus',!on?16:18)}</span>`;
    card.classList.remove('bump');void card.offsetWidth;card.classList.add('bump');
    paintTasteChrome();
  }else if(a==='close'){
    if(tasteMode==='onboarding')return;
    $('taste').hidden=true;document.body.classList.remove('taste-open');tasteMode='';
  }else if(a==='save'){
    if(tastePick.size<5)return;
    const onboarding=tasteMode==='onboarding';
    state.favorites=[...tastePick];state.onboarded=true;save();
    $('taste').hidden=true;document.body.classList.remove('taste-open','auth-mode');tasteMode='';
    if(onboarding){history.replaceState(null,'','#home');sections={};navigate();setTimeout(()=>message('Your mixes are ready ✨'),320)}
    else{render();message('Your favorite artists are updated')}
  }
}
function handleTasteInput(e){
  if(e.target.id!=='tastequery')return;
  tasteFilter=e.target.value;
  const q=tasteFilter.trim().toLowerCase(),box=$('taste');if(!box)return;
  let shown=0;
  box.querySelectorAll('.artistpick').forEach(el=>{const hit=!q||(el.dataset.name||'').includes(q);el.hidden=!hit;if(hit)shown++});
  const none=box.querySelector('.taste-none');if(none)none.hidden=shown>0;
}
function createAccountDialog(){
  modal('Create your account',`<p>Keep your likes, playlists and listening history in a private account on this device, protected by your password.</p>
    <form id="upgradeform" class="auth-inline">
      <input id="upname" aria-label="Display name" maxlength="32" placeholder="Display name (optional)" value="${isGuest()?'':h(state.name)}" autocomplete="name">
      <input id="upuser" aria-label="Username" maxlength="24" placeholder="Username (3–24 characters)" autocomplete="username" autocapitalize="none" spellcheck="false" required>
      <input id="uppass" aria-label="Password" type="password" maxlength="128" placeholder="Password (6+ characters)" autocomplete="new-password" required>
      <input id="uppass2" aria-label="Confirm password" type="password" maxlength="128" placeholder="Confirm password" autocomplete="new-password" required>
      <p class="auth-error" id="uperror" role="alert"></p>
      <div class="dialogactions"><button class="primary" type="submit">Create account</button><button class="outline" type="button" data-do="dismiss">Cancel</button></div>
    </form>`);
  if(!mobile())$('upname')?.focus();
  $('upgradeform').onsubmit=async e=>{
    e.preventDefault();
    const username=$('upuser').value.trim(),password=$('uppass').value,confirm=$('uppass2').value,name=$('upname').value.trim();
    if(!validUsername(username)){showAuthError('Username needs 3–24 letters, numbers, dots, dashes or underscores.','uperror');return}
    if(accounts[normUser(username)]){showAuthError('That username already exists on this device.','uperror');return}
    if(password.length<6){showAuthError('Use at least 6 characters for your password.','uperror');return}
    if(password!==confirm){showAuthError('Those passwords do not match.','uperror');return}
    const btn=e.submitter;if(btn)btn.disabled=true;
    try{
      const rec=await makeAccount(username,password,name),id=normUser(rec.username),newKey=profileKey(id);
      const wasGuest=isGuest();
      writeJSON(newKey,state);
      if(wasGuest)removeStored(profileKey(GUEST_ID));
      stateKey=newKey;state.name=rec.displayName;save();
      setSession({type:'account',id});
      dialog.close();render();message('Account created — your library is saved');
    }catch(ex){if(btn)btn.disabled=false;showAuthError(ex&&ex.message||'Could not create account.','uperror')}
  };
}
function signOut(){
  try{pauseMedia()}catch{}
  if(stateKey)save();
  try{audio.pause();audio.removeAttribute('src');audio.load()}catch{}
  try{if(ytPlayer&&ytReady)ytPlayer.stopVideo()}catch{}
  setSession(null);
  state={...defaults};saved={};stateKey='';
  clearTimeout(ytDebounce);ytReqToken++;panel='';full=false;showVideo=false;search='';filter='';sections={};activeList=[];ytExtra=[];
  ytState={key:'',status:'idle',results:[]};ytCache.clear();ytPendingKey='';ytActive=false;ytPaused=true;ytLoadedFor='';ytWantPlay=false;
  if(dialog.open)dialog.close();
  $('expanded').hidden=true;$('panel').hidden=true;
  trackMap=new Map();syncTracks();
  showWelcome(Object.keys(accounts).length?'login':'create');
}
async function activateProfile(profileId,opts={}){
  const key=profileKey(profileId);
  prepareProfile(key,opts.seed||{});
  loadProfileState(key);
  if(profileId===GUEST_ID){if(!state.name||state.name==='Music Fan')state.name='Guest'}
  else if(!state.name||state.name==='Music Fan'){const acc=accounts[profileId];state.name=acc?.displayName||acc?.username||'Music Fan'}
  // Reset transient playback and search UI for the newly selected profile.
  clearTimeout(ytDebounce);ytReqToken++;ytPendingKey='';ytState={key:'',status:'idle',results:[]};ytCache.clear();ytExtra=[];
  panel='';full=false;showVideo=false;filter='';sort='Custom order';search='';searchPaintTimer=0;libOpen=false;libKind='';libQuery='';
  ytActive=false;ytPaused=true;ytLoadedFor='';ytWantPlay=false;ytAdvancing=false;
  document.body.classList.add('auth-mode');document.body.classList.remove('taste-open');
  const authBox=$('auth');if(authBox)authBox.hidden=true;
  const tasteBox=$('taste');if(tasteBox)tasteBox.hidden=true;
  if(dialog.open)dialog.close();
  authBusy=false;
  if(opts.fresh)history.replaceState(null,'','#home');
  syncTracks();save();
  await localLibrary();
  save();
  if(!state.onboarded||state.favorites.length<5)openTaste('onboarding');
  else document.body.classList.remove('auth-mode');
}

function top(){
  $('top').innerHTML=`<div class="brand"><button data-do="home">${logo}Music</button>${btn('back','chevron-left','Go back','',24)}${btn('forward','chevron-right','Go forward','',24)}</div>
    <div class="find">${btn('home','house','Home','homebtn',25,route()==='home')}<label class="searchbox">${svg('search',25)}<input id="query" value="${h(search)}" autocomplete="off" placeholder="What do you want to play?" aria-label="Search music">${btn('browse','panels-top-left','Browse','',23)}</label></div>
    <div class="profile"><button class="install" data-do="install">${svg('circle-arrow-down',17)}Install App</button>${btn('open:history','history','Listening history','',20)}${avatar()}</div>`;
  $('mobile').innerHTML=[['home','house','Home'],['browse','search','Search'],['open:library','library-big','Your Library'],['create','plus','Create']].map(([a,icon,name],i)=>{
    const active=['home','search','library'][i]===route();
    return `<button class="${active?'white':''}" data-do="${a}">${svg(icon,24,i===0&&active)}${name}</button>`;
  }).join('');
}
function avatar(){return `<button class="avatar" aria-label="Profile and settings" data-do="settings">${h(((state.name||'')||'Music')[0].toUpperCase())}</button>`}
function library(){
  const ids=values([...state.pins,...state.custom.map(c=>c.id),...state.saved,'liked','youtube','files']);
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
function favoriteArtists(){
  const fav=state.favorites.map(id=>artists.find(a=>a.id===id)).filter(Boolean);
  const rest=artists.filter(a=>!state.favorites.includes(a.id));
  return [...fav,...rest];
}
function home(){
  const base=['liked','p0','p1','p2','p3','p4','p5','p6','p7','p8','p9','p10','p11'];
  const pins=values([...state.custom.map(x=>x.id),...state.recent.filter(id=>track(id)?.type==='Music').slice(0,2),...(ytSaved().length?['youtube']:[]),...state.favorites.slice(0,2),...base]).filter(id=>!state.omitted.includes(id)&&item(id)).slice(0,8);
  const title=state.name&&!['Music Fan','Guest'].includes(state.name)?'Made For '+state.name.split(' ')[0]:'Made For You';
  const fav=state.favorites[0]&&artists.find(a=>a.id===state.favorites[0]);
  const favTrack=fav&&catalog.find(t=>t.artistId===fav.id&&!state.hidden.includes(t.id));
  const favShelf=fav&&favTrack?shelf('Because you like '+fav.name,diverse(recs(favTrack),10,2),'because'):'';
  return `<div class="quick">${pins.map(id=>tile(item(id))).join('')}</div>`+
   shelf(title,daily.map(x=>x.id),'daily')+
   shelf('Picked for you',uniquePicks(),'picks')+
   favShelf+
   (state.recent.length?shelf('Recently played',clean(state.recent).filter(id=>!state.omitted.includes(id)),'recents'):'')+
   shelf('Your favorite artists',favoriteArtists().slice(0,20).map(a=>a.id),'artists')+
   shelf('More of what you like',['discover','p8','p6','p9','p10','p1','p11','p4'],'more');
}
function uniquePicks(){
  const ids=recs(),seen=new Set(),picks=[];
  for(const id of ids){
    const t=track(id),key=t.local?id:(t.artistId||t.artist||t.id);
    if(!seen.has(key)){picks.push(id);seen.add(key)}
  }
  return picks.slice(0,12);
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
  modal('Online search & playback',`<p>Songs play through the official embedded player, with its ads kept intact. <b>Searching needs no API key:</b> Music looks up matching songs through public search mirrors and plays them in the official player. No streams are extracted, proxied or downloaded.</p>
    <div class="dialogactions">${hasKey?`<p class="connected">${svg('circle-check',18)} Official search is ready</p>${option('ytclear','x','Remove API key')}`:`<p class="note">Using free keyless search. Public mirrors are run by volunteers, so search can occasionally be slow or unavailable — pasting a video link always works${ytServer?', and this server searches for you':''}.</p>`}${ytServer&&hasKey?'<p class="note">This server can also search for you. Playback still uses the official embedded player.</p>':''}</div>
    <p><b>Optional:</b> add your own free search API key for faster official search (about 100 searches per day on the free quota). It is stored only in this browser and is never required.</p>
    <div class="steps">
      <p><b>1.</b> Open <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud Console → Data API v3</a> and click <b>Enable</b>. No billing is needed.</p>
      <p><b>2.</b> Go to <b>Credentials → Create credentials → API key</b> and copy the key.</p>
      <p><b>3.</b> Recommended: restrict the key to HTTP referrers <code>${h(location.origin)}/*</code> and to the Data API v3.</p>
      <p><b>4.</b> Paste the key here and save.</p>
    </div>
    <form id="ytkeyform"><input id="ytkey" aria-label="Search API key" placeholder="Optional: search API key" value="${h(state.ytApiKey||'')}" autocomplete="off" spellcheck="false"><button class="primary">Save</button></form>
    <div class="dialogactions"><p class="note">Pasted video links work with or without a key. Online playback needs an internet connection. Phone browsers pause online songs when the browser is in the background or the screen locks; Music resumes from the same spot when you come back.</p></div>`);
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
  const by=o.artist||(o.editable||liked||files||history||youtube?state.name:'Music');
  const artistAlbums=artist?albums.filter(a=>a.artistId===o.id).map(a=>a.id):[];
  const also=artist?shelf('Albums',artistAlbums,'album'):o.kind==='Album'?shelf('More like this',recs(track(ids[0])).slice(0,8),'similar'):o.editable&&count?shelf('Recommended',recs(track(ids[0])).filter(id=>!ids.includes(id)).slice(0,8),'additions'):'';
  const duration=ids.reduce((n,id)=>n+(track(id).duration||0),0);
  if(filter)ids=ids.filter(id=>(track(id).name+' '+track(id).artist).toLowerCase().includes(filter.toLowerCase()));
  if(sort!=='Custom order')ids.sort((a,b)=>sort==='Duration'?track(a).duration-track(b).duration:track(a)[sort==='Title'?'name':'artist'].localeCompare(track(b)[sort==='Title'?'name':'artist']));
  return `<div class="hero">${art(o)}<div><small>${o.kind}</small><h1>${h(o.name)}</h1>
  <div class="description">${h(o.description||'')}</div><b>${h(by)}</b> • ${qty(count)}${duration?' • '+clock(duration):''}</div></div>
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
  // Banner backdrop: the cover art of the open playlist/artist/album, or the top favorite artist on Home.
  const banner=o?heroImage(o):r==='home'?heroImage(artists.find(a=>state.favorites.includes(a.id))):'';
  m.style.setProperty('--hero-img',banner?'url("'+banner.replace(/"/g,'%22')+'")':'none');
  m.classList.toggle('has-banner',!!banner&&(r==='home'||!!o));
  m.style.setProperty('--color',o?.id==='liked'?'#51379d':'#3b334e');
  if(r==='library'){library();return}
  m.innerHTML=(r!=='home'&&r!=='search'?btn('back','chevron-left','Back','mobileback',26):'')+
    (r==='home'?home():r==='search'?results():o?detail(o):section?shelf(section.name,section.ids,'expanded',true):home());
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
function playback(){
  const t=now(),vol=state.volume,paused=isPaused(),videoBtn=t.yt?btn('video',showVideo?'video-off':'video',showVideo?'Hide video':'Show video',showVideo?'green':'',18):'';
  $('player').innerHTML=`<div class="current"><button class="info" data-do="expand">${art(t)}<span class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></span></button>${heart(t.id)}${btn('toggle',paused?'play':'pause',paused?'Play':'Pause','phoneplay',24,true)}</div>
  <div class="transport">${controls()}${progress()}</div>
  <div class="utilities">${btn('panel:now','square-play','Now Playing view',panel==='now'?'green':'',18)}
  ${btn('timer','timer','Sleep timer',deadline?'green':'',18)}${btn('panel:queue','list-music','Queue',panel==='queue'?'green':'',20)}
  ${btn('mute',vol===0?'volume-x':vol<.5?'volume-1':'volume-2','Mute or unmute','',19)}
  <input type="range" aria-label="Volume" class="volume" min="0" max="100" value="${vol*100}" style="--pct:${vol*100}%">
  ${videoBtn}${btn('expand','maximize-2','Expand player','',18)}</div>`;
  $('player').style.setProperty('--tint','#484848');
  $('expanded').hidden=!full;
  if(full){
    $('expanded').style.setProperty('--tint','#444');
    $('expanded').innerHTML=`<div class="bigwrap"><div class="bighead">${btn('closefull','chevron-down','Close player','',28)}<b>${h(collection(state.source)?.name||'Now Playing')}</b>${btn('context:'+t.id,'ellipsis','Song options','',25)}</div>
    ${t.yt&&showVideo?'<div class="ytph" id="ytph"></div>':art(t)}<div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    ${progress()}${controls(true)}<div class="bigfoot">${btn('timer','timer','Sleep timer')}${t.yt?videoBtn:`<button data-do="speed">${state.speed}×</button>`}${btn('share:'+t.id,'share-2','Share') }${btn('panel:queue','list-music','Queue')}</div></div>`;
  }
  syncYTBox();side();tick();
}
function side(){
  const el=$('panel');el.hidden=!panel;
  if(!panel)return;
  const t=now();
  const source=t.yt?'Playing online':t.local?'On this device':'Playing';
  el.innerHTML=`<div class="sidehead"><h3>${panel==='queue'?'Queue':'Now Playing'}</h3>${btn('closepanel','x','Close panel')}</div>`+
    (panel==='queue'?`<h4>Now playing</h4>${row(t.id,0,'current')}<div class="sidehead"><h4>Next up</h4><button data-do="clear">Clear queue</button></div>${state.queue.map((id,i)=>row(id,i,'queue')).join('')||'<p>Your queue is empty.</p>'}
    <h4>Recommended</h4>${recs(t).filter(id=>!state.queue.includes(id)).slice(0,5).map((id,i)=>row(id,i,'current')).join('').replaceAll('data-do="toggle"','data-do="suggest"')}`:
    `<button class="sideart" data-do="expand">${art(t)}</button><div class="bigtitle"><div class="lines"><b>${h(t.name)}</b><small>${h(t.artist)}</small></div>${heart(t.id)}</div>
    <div class="box"><h3>${h(t.album)}</h3><p>${t.yt?'Online':h(t.genre)}</p>
    ${source}${t.yt?option('ytcopy:'+t.id,'link','Copy link'):t.artistId?option('open:'+t.artistId,'user-round','View artist'):''}</div>
    <div class="sidehead"><h4>Next in queue</h4><button data-do="panel:queue">Open queue</button></div>${state.queue[0]?row(state.queue[0],0,'queue'):''}`);
}
function tick(){
  const time=ytActive?ytTime():(audio.getAttribute('src')?audio.currentTime:state.position||0);
  const raw=ytActive?(ytDuration||now().duration||0):(audio.duration||now().duration||0);
  const length=Number.isFinite(raw)&&raw>0?raw:1;
  document.querySelectorAll('.elapsed').forEach(e=>e.textContent=fmt(time));
  document.querySelectorAll('.total').forEach(e=>e.textContent=fmt(length));
  document.querySelectorAll('.seek').forEach(e=>{e.value=Math.round(1000*time/length);e.style.setProperty('--pct',time/length*100+'%')});
  syncMediaSession();
}
function render(){top();library();paintMain();playback()}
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
  if(!document.body.classList.contains('auth-mode')&&document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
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
    if(wasPaused)handlePlay();else playback();
  }else if(s===2){ // paused
    if(!ytPaused){
      ytPaused=true;
      // Hidden mobile pages have playback stopped by the embedded player. This is not a user
      // pause (ytWantPlay stays true), so remember where we were and resume when visible again.
      if(document.hidden&&ytWantPlay){
        ytBgPaused=true;
        const cur=ytTime(),pos=cur>0.25?cur:ytLastPos;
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
function onYTError(e){
  if(!ytActive)return;
  const code=e&&e.data,nextOne=state.queue.length?' Trying another result…':'';
  if(code===101||code===150)message('This video cannot be embedded.'+nextOne);
  else if(code===100)message('This video is unavailable.'+nextOne);
  else message('Playback error.'+nextOne);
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
      ytLoadedFor=t.id;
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
  if(trackUrl){URL.revokeObjectURL(trackUrl);trackUrl=undefined}
  const t=now();
  const artwork=t.image?[{src:t.image,sizes:'300x300'}]:[{src:'icon512.png',sizes:'512x512',type:'image/png'}];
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
  const t=now();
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
    if(ytActive){ytSeek(0);ytPaused=false;ytAt=Date.now();ytPlay(now())}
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
  if(ytActive){ytPause();ytPos=0;ytAt=Date.now();state.position=0;try{ytPlayer&&ytReady&&ytPlayer.seekTo(0,true)}catch{}}
  else{audio.pause();audio.currentTime=0;persistPosition()}
  playback();
}
function previous(){
  if(mediaTime()>3||!state.past.length){seek(0);return}
  const [id,...rest]=state.past;state.past=rest;select(id,[state.id,...state.queue],state.source,true,false);
}
function seek(seconds){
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
$('expanded').addEventListener('scroll',()=>{if(ytActive&&full)syncYTBox()});
window.addEventListener('pagehide',persistPosition);
// Online songs in the embedded player are stopped by the browser while a phone tab is in the
// background. Keep the intended play state and pick up from the saved second when the page is
// visible again, so returning to the browser continues the song automatically.
function onVisibilityChange(){
  if(document.hidden){
    if(ytActive&&ytLoadedFor===state.id&&!ytPaused){
      const cur=ytTime(),pos=cur>0.25?cur:ytLastPos;
      if(pos>0.25||!ytResumePos)ytResumePos=Math.max(0,pos);
    }
    return;
  }
  if(ytActive&&ytLoadedFor===state.id&&ytPaused&&ytWantPlay){
    setTimeout(()=>{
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
  const acc=currentAccount(),guest=isGuest(),label=guest?'Guest':acc?.displayName||acc?.username||state.name;
  modal('Settings',`<div class="userrow"><span class="avatar">${h((label[0]||'M').toUpperCase())}</span><span class="userinfo"><b>${h(label)}</b><small>${guest?'Guest profile · saved on this device':'@'+h(acc?.username||'')+' · local account'}</small></span>${btn('name','pencil','Edit name')}</div>`+
    option('taste','heart','Favorite artists · '+state.favorites.length+' selected')+
    (guest?option('createacct','user-plus','Create an account · keep your library'):'')+
    option('import','upload','Import audio files')+option('open:files','folder-open','Local Files')+
    option('open:history','history','Listening history')+
    option('auto',state.auto?'circle-check':'circle-plus','Autoplay similar songs · '+(state.auto?'On':'Off'))+
    option('speed','audio-lines','Playback speed · '+state.speed+'×')+option('timer','timer','Sleep timer')+
    option('equalizer','sliders-horizontal','Equalizer')+option('stats','history','Your listening stats')+
    option('ytsettings','play','Online search & playback · '+(ytHasUserKey()?'Official API key':ytServer?'Server search':'Free search (no key)'))+
    option('resetprefs','rotate-ccw','Restore hidden songs and tiles')+
    option('install','circle-arrow-down','Install Music')+option('keys','keyboard','Keyboard shortcuts')+
    option('signout','log-out','Sign out'+(!guest&&acc?' of @'+acc.username:''))+
    '<p>Music keeps your library, favorites and listening preferences on this device. Recommendations learn from your favorite artists, likes, plays and genres. Accounts are local to this device and passwords are stored as salted hashes.</p>');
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
    case 'home':go('home');break;
    case 'back':if(history.length>1)history.back();else go('home');break;
    case 'forward':history.forward();break;
    case 'browse':search='';go('search');break;
    case 'open':if(track(id))startList([id,...recs(track(id))],id,null);else go(id);break;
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
      if(isSong(id))startList([id,...recs(track(id))],id,null);
      else startList(route()===id&&activeList.length&&collection(id).ids.includes(activeList[0])?activeList:collection(id).ids,null,id);
      break;
    case 'row':if(id===state.id&&(ytActive||audio.getAttribute('src')))act('toggle');else startList(activeList,id,route());break;
    case 'ytrow':if(id===state.id){if(isPaused())resume();else pauseMedia()}else startList(ytState.results.map(x=>x.id),id,'ytsearch');break;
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
    case 'like':{
      state.likes=toggleIn(state.likes,id);
      message(state.likes.includes(id)?'Added to Liked Songs':'Removed from Liked Songs');
      render();
      const liked=document.querySelector('[data-do="like:'+id+'"]');
      if(liked){liked.classList.add('liked-pop');liked.classList.toggle('green',state.likes.includes(id))}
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
    case 'import':$('files').click();break;
    case 'forget':modal('Remove local copy?',option('drop:'+id,'trash-2','Remove '+track(id).name)+option('dismiss','x','Cancel'));break;
    case 'drop':removeFile(id);break;
    case 'settings':settings();break;
    case 'taste':openTaste('edit');break;
    case 'createacct':createAccountDialog();break;
    case 'signout':modal('Sign out?','<p>Your library stays saved on this device'+(isGuest()?'. You can come back anytime with Continue as guest.':'. Sign in again with your username and password.')+'</p>'+option('confirmsignout','log-out','Sign out now')+option('dismiss','x','Cancel'));break;
    case 'confirmsignout':signOut();break;
    case 'name':modal('Edit profile','<form id="rename"><input required id="username" aria-label="Name" maxlength="32" value="'+h(state.name)+'"><button class="primary">Save</button></form>');
      $('rename').onsubmit=e=>{e.preventDefault();state.name=$('username').value.trim()||'Music Fan';dialog.close();save();render()};break;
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
    case 'install':
      if(installPrompt){installPrompt.prompt();installPrompt=null}
      else modal('Install Music','<h3>iPhone and iPad</h3><p>Open Music in Safari. Tap Share, then Add to Home Screen.</p><h3>Android and Windows</h3><p>Open the hosted app in Chrome or Edge and choose Install Music or Add to Home screen from the browser menu.</p><p>Already using a standalone app? You’re ready to listen.</p>');break;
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
  if(!saved.id)state.queue=collection('p0').ids.slice(1);
  navigate();
}
async function removeFile(id){
  await useStore('readwrite',s=>s.delete(id));
  if(state.id===id)select(catalog[0].id,[],'p0',false,false);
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
  const files=[...e.target.files];
  e.target.value='';if(!files.length)return;
  let added=0;const imported=[];
  for(const blob of files){
    const duration=await getDuration(blob);if(!duration)continue;
    let parts=blob.name.replace(/\.[^.]+$/,'').split(' - ').map(s=>s.trim()).filter(Boolean);
    if(parts.length>1&&/^\d{1,3}[.)]?$/.test(parts[0]))parts=parts.slice(1); // drop leading track numbers
    const name=parts.length>1?parts.slice(1).join(' - '):(parts[0]||'Local audio');
    const artist=parts.length>1?parts[0]:'Local artist';
    const t={id:'f'+uid(),local:true,name,artist,album:'Local Files',genre:'Local',blob,duration,type:'Music'};
    try{await useStore('readwrite',s=>s.put(t));locals.unshift(t);syncTracks();imported.push(t);added++}catch{message('Storage full or unavailable');break}
  }
  if(added){go('files');render();message('Imported '+added+' of '+files.length+' files')}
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
  if(el.classList.contains('volume')){state.volume=Math.max(0,Math.min(1,+v/100));applyVolume();el.style.setProperty('--pct',v+'%');save()}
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
  fetch('/api/youtube/status').then(r=>r.ok?r.json():null).then(d=>{
    if(!d||!d.configured)return;
    ytServer=true;
    if(route()==='search'&&!['ok','pending'].includes(ytState.status)){ytState={key:'',status:'idle',results:[]};ytPendingKey='';paintMain()}
  }).catch(()=>{});
}
function rippleAt(e){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const b=e.target.closest('button,[data-do],[data-auth],[data-taste]');
  if(!b||b.disabled)return;
  const r=b.getBoundingClientRect(),size=Math.max(r.width,r.height)*1.6;if(!size)return;
  const s=document.createElement('span');s.className='ripple';s.style.width=s.style.height=size+'px';
  s.style.left=(e.clientX-r.left-size/2)+'px';s.style.top=(e.clientY-r.top-size/2)+'px';
  b.appendChild(s);s.addEventListener('animationend',()=>s.remove(),{once:true});
  if(navigator.vibrate&&e.pointerType==='touch'){try{navigator.vibrate(6)}catch{}}
}
document.addEventListener('pointerdown',rippleAt,{passive:true});
$('auth')?.addEventListener('click',handleAuthClick);
$('auth')?.addEventListener('submit',e=>{if(e.target.id==='authform'){e.preventDefault();handleAuthSubmit(e.target)}});
$('auth')?.addEventListener('input',()=>{const er=$('autherror');if(er&&er.textContent){er.textContent='';er.classList.remove('show','pop')}});
$('taste')?.addEventListener('click',handleTasteClick);
$('taste')?.addEventListener('input',handleTasteInput);
async function boot(){
  if(session&&session.type==='account'&&!accounts[session.id])setSession(null);
  if(!session){showWelcome(Object.keys(accounts).length?'login':'create');return}
  await activateProfile(session.type==='guest'?GUEST_ID:session.id,{fresh:false});
}
boot();
})();

