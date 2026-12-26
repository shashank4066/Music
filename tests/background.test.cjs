'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=file=>fs.readFileSync(path.join(__dirname,'../docs',file),'utf8');

// Run the actual player and its event listeners. Replace browser I/O only.
// In particular, no network connection, listening account or media is needed.
function player({sessions=true}={}){
  const actions={},events={},positions=[],calls=[],elements=new Map(),storage=new Map();
  const fakeElement=()=>({
    style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},dataset:{},
    getAttribute(key){return this[key]||null},removeAttribute(key){delete this[key]},
    showModal(){this.open=true},close(){this.open=false},addEventListener(){},
    querySelector(){return null},replaceChildren(){},hidden:true
  });
  const get=id=>{if(!elements.has(id))elements.set(id,fakeElement());return elements.get(id)};
  const audio=Object.assign(get('audio'),{
    paused:true,currentTime:0,duration:90,ended:false,load(){},
    play(){calls.push('play');this.paused=false;this.ended=false;this.onplay();return Promise.resolve()},
    pause(){if(!this.paused){this.paused=true;this.onpause()}},
    finish(){this.paused=true;this.ended=true;this.onpause();this.onended()}
  });
  const document={hidden:false,querySelectorAll:()=>[],getElementById:get,
    addEventListener(k,fn){events[k]=fn}};
  const mediaSession={setPositionState(pos){positions.push(pos)},setActionHandler(k,fn){actions[k]=fn}};
  const navigator=sessions?{audioSession:{type:'auto'},mediaSession}:{};
  const context=vm.createContext({
    navigator,document,location:{hash:'',protocol:'file:'},matchMedia:()=>({matches:false,addEventListener(){}}),
    addEventListener(){},setInterval(){},setTimeout(){},clearTimeout(){},MediaMetadata:class {constructor(v){Object.assign(this,v)}},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    URL:class extends URL{ static createObjectURL(blob){return 'blob:'+blob.id} static revokeObjectURL(url){calls.push('release '+url)}}
  });
  context.window=context;
  for(const file of ['icons.js','catalog.js','youtube.js'])vm.runInContext(source(file),context);
  // Skip IndexedDB startup. Seed it with independent fake files instead.
  const script=source('app.js').replace(/\nboot\(\);\s*\}\)\(\);\s*$/, `
    window.api={state,act,select,now,matchingCopies,backgroundOptions,lofiLoop,continueURL,
      seed(files){locals=files;syncTracks()},
      playingVideo(player){
        ytPlayer=player;ytReady=true;ytActive=true;ytPaused=false;
        ytWantPlay=true;ytLoadedFor=state.id;
      },wantsPlayback:()=>ytWantPlay};
    })();`);
  vm.runInContext(script,context);
  const api=context.api;
  const songs=vm.runInContext('catalog.slice(0,4)',context);
  const files=songs.slice(0,2).map(({artist,name},i)=>({
    artist,name,local:true,id:'f'+i,blob:{id:i},duration:90,type:'Music',album:'Local Files'
  }));
  api.seed(files);
  const hide=hidden=>{document.hidden=hidden;events.visibilitychange()};
  return {api,audio,navigator,positions,mediaSession,actions,hide,files,songs,calls,get,
    saved:()=>JSON.parse(storage.get('music:library:v2'))};
}

test('screen-off file playback respects pause, seek, skip and stop and updates lock-screen metadata',()=>{
  const {api,audio,navigator,positions,actions,mediaSession,files,hide,saved,calls}=player();
  api.select('f0',['f1'],'files');
  assert.equal(navigator.audioSession.type,'playback');
  assert.equal(mediaSession.metadata.title,files[0].name);
  audio.currentTime=13;
  hide(true);
  assert.deepEqual(calls,['play']);
  assert.equal(saved().position,13);
  assert.equal(mediaSession.playbackState,'playing');
  actions.seekto({seekTime:32});assert.equal(positions.at(-1).position,32);
  actions.seekbackward({seekOffset:40});assert.equal(audio.currentTime,0);
  actions.seekforward({seekOffset:8});assert.equal(audio.currentTime,8);
  actions.pause();hide(false);
  assert.ok(audio.paused);assert.equal(mediaSession.playbackState,'paused');
  hide(true);actions.play();actions.nexttrack();
  assert.equal(api.now().id,'f1');assert.equal(mediaSession.metadata.title,files[1].name);
  assert.ok(calls.includes('release blob:0'));
  audio.currentTime=2;actions.previoustrack();assert.equal(api.now().id,'f0');
  audio.currentTime=10;actions.stop();
  assert.ok(audio.paused);assert.equal(saved().position,0);
});

test('a mixed queue plays consecutive files while hidden and preserves the next online entry',()=>{
  const {api,audio,actions,hide,songs}=player();
  api.select('f0',['f1',songs[0].id],'liked');
  hide(true);audio.finish();
  assert.equal(api.now().id,'f1');assert.equal(audio.paused,false);
  audio.finish();actions.nexttrack();
  assert.equal(api.now().id,'f1');assert.equal(audio.paused,true);
  assert.deepEqual(Array.from(api.state.queue),[songs[0].id]);
  hide(false);assert.ok(audio.paused);
  api.select(songs[0].id,[],'liked',false);
  assert.equal(audio.getAttribute('src'),null);
});

test('files and repeat work with both media session APIs absent',async()=>{
  const {api,audio,hide}=player({sessions:false});
  api.select('f0',['f1'],'files');hide(true);
  await api.act('repeat');await api.act('repeat');
  assert.ok(audio.loop);
  await api.act('repeat');assert.ok(!audio.loop);
  audio.finish();audio.finish();
  assert.equal(api.now().id,'f1');assert.equal(audio.paused,true);
});

test('only unique, exact artist and title matches can substitute a user file',()=>{
  const {api,songs,files}=player();
  const match=api.matchingCopies(files);
  assert.equal(match({...songs[0],artist:'  THE   WEEKND '}),files[0]);
  assert.ok(!match({...songs[0],artist:'Other artist'}));
  assert.ok(!match({...songs[0],name:songs[0].name+' (live)'}));
  assert.ok(!match(files[0]));
  assert.ok(!api.matchingCopies(files.concat({...files[0],id:'dupe'}))(songs[0]));
  assert.ok(!api.matchingCopies([{...files[0],artist:'Local artist'}])({...songs[0],artist:'Local artist'}));
});

test('choosing a matching file stops the embed, keeps position and maps only known copies in the queue',async()=>{
  const {api,songs,calls,audio,get}=player();
  api.state.queue=[songs[1].id,songs[2].id];
  api.playingVideo({getCurrentTime:()=>25.4,stopVideo:()=>calls.push('stop embed')});
  await api.act('background');
  assert.match(get('dialog').innerHTML,/Play my copy here/);assert.deepEqual(calls,[]);
  await api.act('localcopy:'+songs[0].id);
  assert.deepEqual(calls,['stop embed','play']);
  assert.equal(audio.src,'blob:0');assert.equal(audio.currentTime,25.4);
  assert.deepEqual(Array.from(api.state.queue),['f1',songs[2].id]);
});

test('the external link uses the actual video at click time and cancels foreground auto-resume',()=>{
  const {api,calls,get,hide}=player();
  let pos=27.5;
  api.playingVideo({getCurrentTime:()=>pos,getVideoUrl:()=>'https://www.youtube.com/watch?v=abcdefghijk',pauseVideo:()=>calls.push('pause embed')});
  api.backgroundOptions();pos=43.9;
  const link=get('continueSong');link.onclick({});
  assert.equal(link.href,'https://www.youtube.com/watch?v=abcdefghijk&t=43s');
  assert.equal(api.wantsPlayback(),false);
  hide(true);hide(false);assert.deepEqual(calls,['pause embed']);
});

test('the first-party loop starts only by choice and leaves the queue intact',async()=>{
  const {api,calls,hide,audio,get,navigator,songs}=player();
  api.state.queue=['f0'];
  await api.act('background');assert.match(get('dialog').innerHTML,/Play Window Seat/);
  assert.deepEqual(calls,[]);
  await api.act('lofiloop');hide(true);
  assert.equal(audio.src,'window-seat.mp3');assert.ok(audio.loop);assert.ok(!audio.paused);
  assert.deepEqual(Array.from(api.state.queue),['f0']);
  assert.equal(api.state.repeat,0);
  hide(false);await api.act('repeat');assert.equal(audio.loop,false);
  audio.finish();assert.equal(api.now().id,'f0');
  api.select(songs[0].id,[],'radio',false);
  assert.equal(navigator.audioSession.type,'auto');
});

test('repeat all replays the selected device copies after the screen locks',async()=>{
  const {api,songs,audio,hide}=player();
  api.state.queue=[songs[1].id];api.state.repeat=1;
  await api.act('localcopy:'+songs[0].id);
  hide(true);audio.finish();assert.equal(api.now().id,'f1');
  audio.finish();assert.equal(api.now().id,'f0');
  assert.equal(audio.paused,false);assert.deepEqual(Array.from(api.state.queue),['f1']);
});

test('a file that ends before the video timestamp starts from zero, unsupported session settings are harmless',async()=>{
  const {api,songs,navigator,audio}=player();
  Object.defineProperty(navigator.audioSession,'type',{set(){throw Error('unsupported')}});
  api.playingVideo({getCurrentTime:()=>170,stopVideo(){}});
  await api.act('localcopy:'+songs[0].id);
  assert.equal(audio.currentTime,0);assert.equal(audio.paused,false);
});

test('the local library never falls through to an online recommendation after the last file',()=>{
  const {api,audio,files}=player();
  api.seed([files[0]]);
  api.select('f0',[],'files');audio.finish();
  assert.equal(api.now().id,'f0');assert.ok(audio.paused);
});
