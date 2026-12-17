const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {permitted,files}=require('../docs/policy.js');
const scope=new URL('https://example.com/Music/');
const source=f=>fs.readFileSync(path.join(__dirname,'../docs',f),'utf8');
const data=vm.runInNewContext(source('catalog.js')+'\n'+source('synth.js')+'\n({catalog,spoken,mixes,daily,compose,recommend,promptedMix})',{Blob,Math,Float32Array,ArrayBuffer,DataView});
test('Prompted playlists match mood, tempo, length and artist',()=>{
  const find=q=>data.promptedMix(q,data.catalog,prefs()).map(id=>data.catalog.find(t=>t.id===id));
  assert.equal(find('5 fast songs').length,5);
  assert.equal(find('Play Nia Blue')[0].artist,'Nia Blue');
  assert.ok(find('chill study music')[0].bpm<find('gym workout')[0].bpm);
  assert.equal(find('119 bpm')[0].bpm,119);
});
const prefs=()=>({likes:[],plays:{},hidden:[],saved:[],recent:[]});

test('Every mix entry resolves and every album has two tracks',()=>{
  const ids=new Set(data.catalog.map(t=>t.id));
  assert.equal(ids.size,32);
  for(const mix of data.mixes)for(const id of mix.ids)assert.ok(ids.has(id));
  for(let art=0;art<16;art++)assert.equal(data.catalog.filter(t=>t.art===art).length,2);
  for(const t of data.spoken)assert.ok(files.includes(t.file));
});
test('Recommendations react to feedback and exclude hidden items and the seed',()=>{
  const p=prefs(),seed=data.catalog[0];
  const ranked=data.recommend(data.catalog,p);
  const lowest=ranked[ranked.length-1];
  p.likes.push(lowest);p.plays[lowest]=8;
  assert.ok(data.recommend(data.catalog,p).indexOf(lowest)<ranked.length/2);
  p.hidden.push(lowest);
  const after=data.recommend([...data.catalog,...data.spoken],p,seed);
  assert.ok(!after.includes(lowest)&&!after.includes(seed.id));
  assert.ok(after.every(id=>id.startsWith('t')));
});
test('Synth creates a playable non-silent PCM stream of the declared length',async()=>{
  const t=data.catalog[16],bytes=Buffer.from(await data.compose(t).arrayBuffer());
  assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WAVE');
  assert.equal(bytes.readUInt32LE(40),bytes.length-44);
  assert.ok(Math.abs((bytes.length-44)/44100-t.duration)<.001);
  assert.ok(bytes.subarray(1000,44000).some(v=>v!==0));
});
test('The backend serves all app files, honors range requests and denies ads',async t=>{
  const instance=http.createServer(require('../server.cjs'));
  await new Promise(resolve=>instance.listen(0,'127.0.0.1',resolve));
  t.after(()=>instance.close());
  const base='http://127.0.0.1:'+instance.address().port+'/';
  for(const f of files){
    const r=await fetch(base+f);assert.equal(r.status,200,f);await r.arrayBuffer();
  }
  for(const f of ['ads.mp3','index.html?utm_source=ads','?adtag=preroll','tracker.js','../server.cjs']){
    assert.equal((await fetch(base+f)).status,403);
  }
  const range=await fetch(base+'story0.mp3',{headers:{Range:'bytes=0-255'}});
  assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,256);
  assert.equal(permitted(new URL('https://other.example/Music/app.js'),scope),false);
});
test('A cold service worker caches the complete app and serves it without a network',async()=>{
  const handlers={},cache=new Map();
  const storage={async addAll(paths){for(const name of paths){
    const b=fs.readFileSync(path.join(__dirname,'../docs',name==='./'?'index.html':name));
    cache.set(new URL(name,scope).href,new Response(b));
  }},async match(r){return cache.get(r.url)?.clone()}};
  const context={
    self:{registration:{scope:scope.href},addEventListener:(name,handler)=>handlers[name]=handler,skipWaiting(){},clients:{claim(){}}},
    caches:{async open(){return storage},async keys(){return []}},URL,Response,importScripts(){},fetch(){throw Error('unexpected network request')}
  };
  vm.runInNewContext(source('policy.js')+'\n'+source('sw.js'),context);
  let pending;
  const event={waitUntil:p=>pending=p,respondWith:p=>pending=p};
  handlers.install(event);await pending;handlers.activate(event);await pending;
  async function read(url,headers={}){
    handlers.fetch({...event,request:new Request(new URL(url,scope),{headers})});
    return await pending;
  }
  for(const file of files.filter(f=>f!=='sw.js').concat('./'))assert.equal((await read(file)).status,200);
  assert.equal((await read('https://ads.example.net/ad')).status,403);
  assert.equal((await read('story0.mp3',{Range:'bytes=12-20'})).status,206);
});

