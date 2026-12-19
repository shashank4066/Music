const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {permitted,files,externalAsset}=require('../docs/policy.js');
const spotify=require('../docs/spotify.js');
const itunes=require('../docs/itunes.js');
const youtube=require('../docs/youtube.js');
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
  const handlers={},cache=new Map(),added=[];
  const storage={async addAll(paths){for(const item of paths){
    const rel=typeof item==='string'?item:new URL(item.url).pathname.slice(scope.pathname.length)||'./';
    added.push(item);
    const b=fs.readFileSync(path.join(__dirname,'../docs',rel==='./'?'index.html':rel));
    cache.set(new URL(rel,scope).href,new Response(b));
  }},async match(r){return cache.get(r.url)?.clone()}};
  // Browsers resolve relative Request URLs against the worker script; mirror that for the test.
  class ScopedRequest extends Request{constructor(input,init){super(typeof input==='string'?new URL(input,new URL('sw.js',scope)).href:input,init)}}
  const context={
    self:{registration:{scope:scope.href},addEventListener:(name,handler)=>handlers[name]=handler,skipWaiting(){},clients:{claim(){}}},
    caches:{async open(){return storage},async keys(){return []}},URL,Response,Request:ScopedRequest,importScripts(){},fetch(){throw Error('unexpected network request')}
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
  // The install step must revalidate every file with the network (cache: 'reload') so a new
  // service-worker version can never be populated from stale HTTP-cached app files.
  assert.equal(added.length,files.length);
  assert.ok(added.every(r=>r instanceof Request&&r.cache==='reload'));
  assert.ok(source('app.js').includes("navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})"));
  assert.ok(source('app.js').includes("addEventListener('controllerchange'"));
  assert.equal((await read('https://ads.example.net/ad')).status,403);
  assert.equal((await read('https://api.spotify.com/v1/search')).status,503);
  assert.equal((await read('https://audio-ssl.itunes.apple.com/preview.m4a')).status,503);
  assert.equal((await read('https://www.youtube.com/iframe_api')).status,503);
  assert.equal((await read('https://www.googleapis.com/youtube/v3/search?q=test')).status,503);
  assert.equal((await read('api/spotify/status')).status,503);
  assert.equal((await read('api/spotify/search?q=test')).status,503);
  assert.equal((await read('api/youtube/status')).status,503);
  assert.equal((await read('api/youtube/search?q=test')).status,503);
  assert.equal((await read('api/spotify/../../secrets')).status,403);
  assert.equal((await read('api/youtube/../../secrets')).status,403);
  assert.equal((await read('api/other')).status,403);
  assert.equal((await read('story0.mp3',{Range:'bytes=12-20'})).status,206);
});
test('Spotify helpers normalize search results and parse track links',()=>{
  const list=spotify.normalizeSpotifySearch({tracks:{items:[{id:'4cOdK2wGLETKBW3PvgPWqT',name:'Never Gonna Give You Up',uri:'spotify:track:4cOdK2wGLETKBW3PvgPWqT',duration_ms:213573,artists:[{name:'Rick Astley'}],album:{name:'Whenever You Need Somebody',images:[{url:'https://i.scdn.co/image/small',width:64},{url:'https://i.scdn.co/image/big',width:640},{url:'https://i.scdn.co/image/mid',width:300}]}},{name:'Broken without id'},null]}});
  assert.equal(list.length,1);
  assert.deepEqual(list[0],{spotifyId:'4cOdK2wGLETKBW3PvgPWqT',title:'Never Gonna Give You Up',artist:'Rick Astley',album:'Whenever You Need Somebody',image:'https://i.scdn.co/image/mid',duration:213.6,uri:'spotify:track:4cOdK2wGLETKBW3PvgPWqT'});
  assert.deepEqual(spotify.normalizeSpotifySearch(null),[]);
  const id='4cOdK2wGLETKBW3PvgPWqT';
  assert.equal(spotify.spotifyTrackFromLink('spotify:track:'+id),id);
  assert.equal(spotify.spotifyTrackFromLink('https://open.spotify.com/track/'+id+'?si=abc'),id);
  assert.equal(spotify.spotifyTrackFromLink('open.spotify.com/intl-de/track/'+id),id);
  assert.equal(spotify.spotifyTrackFromLink('https://open.spotify.com/embed/track/'+id),null);
  assert.equal(spotify.spotifyTrackFromLink('https://open.spotify.com/album/'+id),null);
  assert.equal(spotify.spotifyTrackFromLink('https://evil.example/track/'+id),null);
  assert.equal(spotify.spotifyTrackFromLink('hello world'),null);
});
test('iTunes helpers normalize preview clips and search URLs',()=>{
  const list=itunes.normalizeITunesSearch({results:[{trackId:1,trackName:'Song',artistName:'Artist',collectionName:'Album',artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg',previewUrl:'https://audio-ssl.itunes.apple.com/preview.m4a',primaryGenreName:'Pop'},{trackName:'No preview'}]});
  assert.equal(list.length,1);
  assert.deepEqual(list[0],{trackId:'1',title:'Song',artist:'Artist',album:'Album',image:'https://is1-ssl.mzstatic.com/image/thumb/x/300x300bb.jpg',preview:'https://audio-ssl.itunes.apple.com/preview.m4a',duration:30,genre:'Pop'});
  const url=new URL(itunes.itunesSearchUrl('never gonna give you up',15));
  assert.equal(url.hostname,'itunes.apple.com');assert.equal(url.searchParams.get('term'),'never gonna give you up');assert.equal(url.searchParams.get('entity'),'song');
  // Metadata enhancement for imported local files: title match required, artist disambiguates.
  const mk=(trackName,artistName,collectionName)=>({trackId:Math.random(),trackName,artistName,collectionName,artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg',previewUrl:'https://audio-ssl.itunes.apple.com/p.m4a',primaryGenreName:'Rock'});
  const json={results:[mk('Never Gonna Give You Up','Rick Astley','Whenever You Need Somebody'),mk('Never Gonna Give You Up (Live)','Some Cover Band','Live Album')]};
  const hit=itunes.matchITunesMetadata(json,{title:'never gonna give you up',artist:'Rick Astley'});
  assert.equal(hit.artist,'Rick Astley');assert.equal(hit.album,'Whenever You Need Somebody');assert.equal(hit.image,'https://is1-ssl.mzstatic.com/image/thumb/x/300x300bb.jpg');
  assert.equal(itunes.matchITunesMetadata(json,{title:'Never Gonna Give You Up',artist:''}).artist,'Rick Astley');
  assert.equal(itunes.matchITunesMetadata(json,{title:'Never Gonna Give You Up',artist:'Totally Different Artist'}),null);
  assert.equal(itunes.matchITunesMetadata(json,{title:'Completely Different Song',artist:'Rick Astley'}),null);
  assert.equal(itunes.matchITunesMetadata({results:[]},{title:'x'}),null);
  assert.ok(source('app.js').includes('enhanceLocalTrack'));
});
test('Policy allows only official Spotify, iTunes and YouTube hosts plus keyless search mirrors',()=>{
  for(const ok of ['https://sdk.scdn.co/spotify-player.js','https://api.spotify.com/v1/search','https://accounts.spotify.com/api/token','https://i.scdn.co/image/x','https://open.spotify.com/oembed','https://audio-ssl.itunes.apple.com/a.m4a','https://itunes.apple.com/search','https://is1-ssl.mzstatic.com/image/x.jpg','https://www.youtube.com/iframe_api','https://www.youtube.com/embed/dQw4w9WgXcQ','https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ','https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg','https://www.googleapis.com/youtube/v3/search'])assert.equal(externalAsset(new URL(ok)),true,ok);
  // Keyless search mirrors are allowed for metadata only; every mirror listed in youtube.js must be permitted.
  for(const source of youtube.YOUTUBE_KEYLESS_SOURCES)assert.equal(externalAsset(new URL(youtube.keylessSearchUrl(source,'test'))),true,source.base);
  for(const no of ['http://api.spotify.com/v1/search','http://www.youtube.com/iframe_api','https://ads.example.net/ad','https://spotify.com.evil.example/x','https://invidious.example/latest_version?id=x','https://pipedapi.kavin.rocks.evil.example/search','https://youtube.com.evil.example/embed/x','https://yt-dlp.example/x']){
    assert.equal(externalAsset(new URL(no)),false,no);
    assert.equal(permitted(new URL(no),scope),false,no);
  }
});
test('Keyless YouTube search reads Piped and Invidious results and filters non-songs',async()=>{
  const piped={items:[
    {url:'/watch?v=dQw4w9WgXcQ',type:'stream',title:'Rick Astley - Never Gonna Give You Up (Official Video)',uploaderName:'Rick Astley',duration:213,isShort:false},
    {url:'/watch?v=bbbbbbbbbbb',type:'stream',title:'Short clip',uploaderName:'Shorts',duration:30},
    {url:'/watch?v=ccccccccccc',type:'stream',title:'Live radio',uploaderName:'Radio',duration:-1},
    {url:'/watch?v=ddddddddddd',type:'stream',title:'Long mix',uploaderName:'DJ',duration:3600},
    {url:'/watch?v=eeeeeeeeeee',type:'stream',title:'Blocked embed',uploaderName:'Label',duration:180,isShort:true},
    {url:'/playlist?list=PL1',type:'playlist',title:'Playlist',uploaderName:'X',duration:200},
    {url:'/watch?v=dQw4w9WgXcQ',type:'stream',title:'Duplicate',uploaderName:'Rick Astley',duration:213}
  ]};
  const pipedList=youtube.normalizeKeylessSearch({kind:'piped',base:'https://mirror.example'},piped);
  assert.equal(pipedList.length,1);
  assert.deepEqual(pipedList[0],{videoId:'dQw4w9WgXcQ',title:'Never Gonna Give You Up',artist:'Rick Astley',album:'Online',image:'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',duration:213});
  const inv=[{type:'video',videoId:'aaaaaaaaaaa',title:'Adele - Hello (Official Audio)',author:'Adele - Topic',lengthSeconds:295,liveNow:false,isUpcoming:false},{type:'video',videoId:'bbbbbbbbbbb',title:'Live',author:'X',lengthSeconds:0,liveNow:true},{type:'video',videoId:'ccccccccccc',title:'Clip',author:'X',lengthSeconds:20},{type:'channel',author:'Someone'}];
  const invList=youtube.normalizeKeylessSearch({kind:'invidious',base:'https://inv.example'},inv);
  assert.equal(invList.length,1);
  assert.deepEqual(invList[0],{videoId:'aaaaaaaaaaa',title:'Hello',artist:'Adele',album:'Online',image:'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg',duration:295});
  assert.throws(()=>youtube.normalizeKeylessSearch({kind:'piped',base:'https://x'},{unexpected:true}));
  assert.equal(new URL(youtube.keylessSearchUrl({kind:'piped',base:'https://p.example'},'rick astley')).pathname,'/search');
  assert.equal(new URL(youtube.keylessSearchUrl({kind:'invidious',base:'https://i.example'},'rick astley')).pathname,'/api/v1/search');
  // Races mirrors: a failing mirror is skipped and the first usable answer wins.
  const calls=[];
  const fetchImpl=async url=>{
    calls.push(String(url));
    if(String(url).includes('piped.private.coffee'))throw Error('down');
    return new Response(JSON.stringify(piped),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const raced=await youtube.keylessYouTubeSearch('rick astley',{fetch:fetchImpl,sources:[{kind:'piped',base:'https://api.piped.private.coffee'},{kind:'piped',base:'https://pipedapi.ducks.party'}],batch:2});
  assert.equal(raced.length,1);assert.equal(raced[0].videoId,'dQw4w9WgXcQ');
  // All mirrors failing produces an 'unavailable' error.
  await assert.rejects(()=>youtube.keylessYouTubeSearch('x',{fetch:async()=>new Response('no',{status:502}),sources:[{kind:'piped',base:'https://a.example'},{kind:'piped',base:'https://b.example'}],batch:1}),e=>e.code==='unavailable');
});
test('YouTube helpers parse durations, titles, links and keep full-length songs',()=>{
  assert.equal(youtube.parseYouTubeDuration('PT3M33S'),213);
  assert.equal(youtube.parseYouTubeDuration('PT1H2M3S'),3723);
  assert.equal(youtube.parseYouTubeDuration('P0D'),0);
  assert.equal(youtube.parseYouTubeDuration('nonsense'),0);
  const id='dQw4w9WgXcQ';
  for(const link of ['https://www.youtube.com/watch?v='+id,'https://youtu.be/'+id+'?t=10','https://music.youtube.com/watch?v='+id+'&list=RDabc','https://m.youtube.com/watch?v='+id,'https://www.youtube.com/shorts/'+id,'https://www.youtube.com/embed/'+id,'youtube.com/watch?v='+id]){
    assert.equal(youtube.youtubeVideoFromLink(link),id,link);
  }
  assert.equal(youtube.youtubeVideoFromLink('https://www.youtube.com/playlist?list=PL123'),null);
  assert.equal(youtube.youtubeVideoFromLink('https://notyoutube.com/watch?v='+id),null);
  assert.equal(youtube.youtubeVideoFromLink('never gonna give you up'),null);
  assert.equal(youtube.youtubeVideoFromLink(''),null);
  assert.equal(youtube.youtubeWatchUrl(id),'https://www.youtube.com/watch?v='+id);
  const url=new URL(youtube.youtubeSearchUrl('rick astley','k&1',15));
  assert.equal(url.origin+'/youtube/v3/search','https://www.googleapis.com/youtube/v3/search');
  const p=url.searchParams;
  assert.equal(p.get('key'),'k&1');assert.equal(p.get('q'),'rick astley');assert.equal(p.get('type'),'video');assert.equal(p.get('videoCategoryId'),'10');assert.equal(p.get('maxResults'),'15');
  const vurl=new URL(youtube.youtubeVideosUrl(['dQw4w9WgXcQ','aaaaaaaaaaa'],'key'));
  assert.equal(vurl.pathname,'/youtube/v3/videos');assert.equal(vurl.searchParams.get('id'),'dQw4w9WgXcQ,aaaaaaaaaaa');assert.equal(vurl.searchParams.get('key'),'key');
  const search={items:[
    {id:{videoId:'aaaaaaaaaaa'},snippet:{title:'Rick Astley - Never Gonna Give You Up (Official Music Video)',channelTitle:'Rick Astley',thumbnails:{medium:{url:'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg'}}}},
    {id:{videoId:'bbbbbbbbbbb'},snippet:{title:'Short clip',channelTitle:'Shorts Channel'}},
    {id:{videoId:'ccccccccccc'},snippet:{title:'Full album',channelTitle:'Album Channel'}},
    {id:{videoId:'ddddddddddd'},snippet:{title:'Live now',channelTitle:'Radio',liveBroadcastContent:'live'}},
    {id:{videoId:'eeeeeeeeeee'},snippet:{title:'Blocked embed',channelTitle:'Label'}},
    {id:{videoId:'fffffffffff'},snippet:{title:'Deleted video',channelTitle:'Nobody'}}
  ]};
  const videos={items:[
    {id:'aaaaaaaaaaa',snippet:{title:'Rick Astley - Never Gonna Give You Up (Official Music Video)',channelTitle:'Rick Astley'},contentDetails:{duration:'PT3M33S'},status:{embeddable:true}},
    {id:'bbbbbbbbbbb',contentDetails:{duration:'PT30S'},status:{embeddable:true}},
    {id:'ccccccccccc',contentDetails:{duration:'PT1H2M'},status:{embeddable:true}},
    {id:'ddddddddddd',contentDetails:{duration:'PT3M0S'},status:{embeddable:true}},
    {id:'eeeeeeeeeee',contentDetails:{duration:'PT3M0S'},status:{embeddable:false}}
  ]};
  const list=youtube.normalizeYouTubeSearch(search,videos);
  assert.equal(list.length,1);
  assert.deepEqual(list[0],{videoId:'aaaaaaaaaaa',title:'Never Gonna Give You Up',artist:'Rick Astley',album:'Online',image:'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg',duration:213});
  // Without the details lookup no duration filter is applied, but live streams are still skipped.
  const loose=youtube.normalizeYouTubeSearch(search);
  assert.equal(loose.length,5);
  assert.equal(youtube.normalizeYouTubeSearch(null,null).length,0);
  const topic=youtube.youTubeTitleParts({title:'Adele - Hello (Official Audio)',channelTitle:'Adele - Topic'});
  assert.equal(topic.artist,'Adele');assert.equal(topic.title,'Hello');
  const plain=youtube.youTubeTitleParts({title:'Shape of You [Official Video]',channelTitle:'Ed Sheeran'});
  assert.equal(plain.artist,'Ed Sheeran');assert.equal(plain.title,'Shape of You');
  assert.equal(youtube.normalizeYouTubeSearch({items:[{id:{videoId:'aaaaaaaaaaa'},snippet:{title:'No thumb',channelTitle:'X'}}]}).pop().image,'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg');
});
test('Spotify search proxy reports status, caches results and requires credentials',async t=>{
  const keys=['SPOTIFY_CLIENT_ID','SPOTIFY_CLIENT_SECRET'],old={};
  for(const k of keys){old[k]=process.env[k];delete process.env[k]}
  const realFetch=global.fetch;
  const instance=http.createServer(require('../server.cjs'));
  await new Promise(resolve=>instance.listen(0,'127.0.0.1',resolve));
  t.after(()=>{instance.close();global.fetch=realFetch;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}});
  const base='http://127.0.0.1:'+instance.address().port;
  const json=async r=>{assert.match(r.headers.get('content-type'),/application\/json/);return r.json()};
  assert.deepEqual(await json(await realFetch(base+'/api/spotify/status')),{configured:false});
  const unconfigured=await realFetch(base+'/api/spotify/search?q=test');
  assert.equal(unconfigured.status,503);await unconfigured.arrayBuffer();
  process.env.SPOTIFY_CLIENT_ID='cid';process.env.SPOTIFY_CLIENT_SECRET='secret';
  assert.deepEqual(await json(await realFetch(base+'/api/spotify/status')),{configured:true});
  let tokenCalls=0,searchCalls=0;
  const sample={tracks:{items:[{id:'4cOdK2wGLETKBW3PvgPWqT',name:'Never Gonna Give You Up',uri:'spotify:track:4cOdK2wGLETKBW3PvgPWqT',duration_ms:213573,artists:[{name:'Rick Astley'}],album:{name:'Whenever You Need Somebody',images:[{url:'https://i.scdn.co/image/x',width:640}]}}]}};
  global.fetch=async (url,opts={})=>{
    const u=String(url);
    if(u==='https://accounts.spotify.com/api/token'){
      tokenCalls++;assert.equal(opts.method,'POST');
      const body=new URLSearchParams(String(opts.body));assert.equal(body.get('grant_type'),'client_credentials');assert.equal(body.get('client_id'),'cid');assert.equal(body.get('client_secret'),'secret');
      return new Response(JSON.stringify({access_token:'tok',expires_in:3600}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(u.startsWith('https://api.spotify.com/v1/search')){
      searchCalls++;assert.equal(opts.headers.Authorization,'Bearer tok');
      const p=new URL(u).searchParams;assert.equal(p.get('type'),'track');assert.equal(p.get('limit'),'15');
      return new Response(JSON.stringify(sample),{status:200,headers:{'Content-Type':'application/json'}});
    }
    throw Error('unexpected '+u);
  };
  const first=await realFetch(base+'/api/spotify/search?q=Never%20Gonna');
  assert.equal(first.status,200);
  const body=await json(first);
  assert.equal(body.results.length,1);assert.equal(body.results[0].title,'Never Gonna Give You Up');assert.equal(body.results[0].spotifyId,'4cOdK2wGLETKBW3PvgPWqT');
  const second=await realFetch(base+'/api/spotify/search?q=never%20gonna');
  assert.equal(second.status,200);assert.deepEqual(await json(second),body);
  assert.equal(searchCalls,1);
  assert.ok(tokenCalls>=1);
  const bad=await realFetch(base+'/api/spotify/search?q='+encodeURIComponent('x'.repeat(161)));
  assert.equal(bad.status,400);await bad.arrayBuffer();
  // single-track lookup for pasted links (cached too)
  global.fetch=async (url,opts={})=>{
    const u=String(url);
    if(u==='https://api.spotify.com/v1/tracks/4cOdK2wGLETKBW3PvgPWqT'){
      assert.equal(opts.headers.Authorization,'Bearer tok');
      return new Response(JSON.stringify(sample.tracks.items[0]),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(u==='https://api.spotify.com/v1/tracks/0000000000000000000000')return new Response('{}',{status:404,headers:{'Content-Type':'application/json'}});
    throw Error('unexpected '+u);
  };
  const one=await realFetch(base+'/api/spotify/track?id=4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(one.status,200);
  const oneBody=await json(one);
  assert.equal(oneBody.track.title,'Never Gonna Give You Up');assert.equal(oneBody.track.artist,'Rick Astley');
  const missing=await realFetch(base+'/api/spotify/track?id=0000000000000000000000');
  assert.equal(missing.status,404);await missing.arrayBuffer();
  const badId=await realFetch(base+'/api/spotify/track?id=../../me');
  assert.equal(badId.status,400);await badId.arrayBuffer();
  const wrongMethod=await realFetch(base+'/api/spotify/search?q=x',{method:'POST'});
  assert.equal(wrongMethod.status,405);await wrongMethod.arrayBuffer();
  const index=await realFetch(base+'/index.html');
  assert.equal(index.headers.get('referrer-policy'),'strict-origin-when-cross-origin');await index.arrayBuffer();
});
test('YouTube search proxy works without a key, uses the official API when set and falls back when quota runs out',async t=>{
  const envKey='YOUTUBE_API_KEY',old=process.env[envKey],realFetch=global.fetch;
  delete process.env[envKey];
  const instance=http.createServer(require('../server.cjs'));
  await new Promise(resolve=>instance.listen(0,'127.0.0.1',resolve));
  t.after(()=>{instance.close();global.fetch=realFetch;if(old===undefined)delete process.env[envKey];else process.env[envKey]=old});
  const base='http://127.0.0.1:'+instance.address().port;
  const json=async r=>{assert.match(r.headers.get('content-type'),/application\/json/);return r.json()};
  const mirrorItem={url:'/watch?v=dQw4w9WgXcQ',type:'stream',title:'Rick Astley - Never Gonna Give You Up (Official Video)',uploaderName:'Rick Astley',duration:213,isShort:false};
  const expected={videoId:'dQw4w9WgXcQ',title:'Never Gonna Give You Up',artist:'Rick Astley',album:'Online',image:'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',duration:213};
  // No API key at all: the server still searches keylessly through the public mirrors.
  let mirrorCalls=0;
  global.fetch=async url=>{
    const u=new URL(String(url));
    if(u.origin==='https://api.piped.private.coffee'){
      mirrorCalls++;assert.equal(u.pathname,'/search');assert.equal(u.searchParams.get('filter'),'videos');
      return new Response(JSON.stringify({items:[mirrorItem]}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    // The other mirrors raced in the same batch fail, so the working one wins.
    return new Response('down',{status:503});
  };
  assert.deepEqual(await json(await realFetch(base+'/api/youtube/status')),{configured:true,keyless:true});
  const keyless=await realFetch(base+'/api/youtube/search?q=Keyless%20Test');
  assert.equal(keyless.status,200);
  const keylessBody=await json(keyless);
  assert.equal(keylessBody.results.length,1);assert.deepEqual(keylessBody.results[0],expected);
  const keylessAgain=await realFetch(base+'/api/youtube/search?q=keyless%20test');
  assert.equal(keylessAgain.status,200);assert.deepEqual(await json(keylessAgain),keylessBody);
  assert.equal(mirrorCalls,1);
  // With YOUTUBE_API_KEY set, the official Data API v3 is used (and cached).
  process.env[envKey]='yt-key';
  assert.deepEqual(await json(await realFetch(base+'/api/youtube/status')),{configured:true,keyless:false});
  let searches=0,lookups=0,fallbackMirrors=0;
  let officialMode='ok';
  global.fetch=async url=>{
    const u=new URL(String(url));
    if(u.origin==='https://www.googleapis.com'&&u.pathname==='/youtube/v3/search'){
      searches++;assert.equal(u.searchParams.get('key'),'yt-key');assert.equal(u.searchParams.get('type'),'video');assert.equal(u.searchParams.get('videoCategoryId'),'10');
      if(officialMode==='quota')return new Response(JSON.stringify({error:{errors:[{reason:'quotaExceeded'}]}}),{status:403,headers:{'Content-Type':'application/json'}});
      return new Response(JSON.stringify({items:[{id:{videoId:'dQw4w9WgXcQ'},snippet:{title:'Rick Astley - Never Gonna Give You Up (Official Video)',channelTitle:'Rick Astley',thumbnails:{medium:{url:'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg'}}}}]}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(u.origin==='https://www.googleapis.com'&&u.pathname==='/youtube/v3/videos'){
      lookups++;assert.equal(u.searchParams.get('id'),'dQw4w9WgXcQ');assert.equal(u.searchParams.get('key'),'yt-key');
      return new Response(JSON.stringify({items:[{id:'dQw4w9WgXcQ',contentDetails:{duration:'PT3M33S'},status:{embeddable:true}}]}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(u.origin==='https://api.piped.private.coffee'){
      fallbackMirrors++;
      return new Response(JSON.stringify({items:[mirrorItem]}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(u.origin==='https://pipedapi.ducks.party'||u.origin==='https://invidious.f5.si'||u.origin==='https://yt.chocolatemoo53.com')return new Response('down',{status:503});
    throw Error('unexpected '+url);
  };
  const first=await realFetch(base+'/api/youtube/search?q=Rick%20Astley');
  assert.equal(first.status,200);
  const body=await json(first);
  assert.equal(body.results.length,1);assert.deepEqual(body.results[0],expected);
  const second=await realFetch(base+'/api/youtube/search?q=rick%20astley');
  assert.equal(second.status,200);assert.deepEqual(await json(second),body);
  assert.equal(searches,1);assert.equal(lookups,1);assert.equal(fallbackMirrors,0);
  const bad=await realFetch(base+'/api/youtube/search?q='+encodeURIComponent('x'.repeat(161)));
  assert.equal(bad.status,400);await bad.arrayBuffer();
  const post=await realFetch(base+'/api/youtube/search?q=x',{method:'POST'});
  assert.equal(post.status,405);await post.arrayBuffer();
  // Quota errors fall back to keyless search instead of failing.
  officialMode='quota';
  const limited=await realFetch(base+'/api/youtube/search?q=quota%20fallback');
  assert.equal(limited.status,200);
  const fallbackBody=await json(limited);
  assert.equal(fallbackBody.results.length,1);assert.deepEqual(fallbackBody.results[0],expected);
  assert.ok(fallbackMirrors>=1);
  // Only when every option fails does the proxy report an error.
  officialMode='quota';
  global.fetch=async url=>{
    const u=new URL(String(url));
    if(u.origin==='https://www.googleapis.com')return new Response(JSON.stringify({error:{errors:[{reason:'quotaExceeded'}]}}),{status:403,headers:{'Content-Type':'application/json'}});
    return new Response('down',{status:503});
  };
  const failed=await realFetch(base+'/api/youtube/search?q=total%20outage');
  assert.equal(failed.status,429);assert.equal((await json(failed)).error,'rate_limited');
});
test('App shell wires the new modules, SDK and strict CSP',()=>{
  const html=source('index.html');
  assert.ok(html.includes('<script defer src="itunes.js"></script>'));
  assert.ok(html.includes('<script defer src="spotify.js"></script>'));
  assert.ok(html.includes('<script defer src="youtube.js"></script>'));
  assert.ok(html.includes('id="ytbox"')&&html.includes('id="ytplayer"'));
  assert.ok(html.includes('script-src \'self\' https://sdk.scdn.co https://www.youtube.com'));
  assert.ok(html.includes('frame-src https://sdk.scdn.co https://www.youtube.com https://www.youtube-nocookie.com'));
  assert.ok(html.includes('connect-src \'self\' https://api.spotify.com')&&html.includes('https://www.googleapis.com https://www.youtube.com'));
  assert.ok(html.includes('https://api.piped.private.coffee https://pipedapi.ducks.party'));
  assert.ok(html.includes('media-src \'self\' blob: https://*.scdn.co https://*.spotifycdn.com;'));
  assert.ok(html.includes('name="referrer" content="strict-origin-when-cross-origin"'));
  // 30-second preview clips are gone: no iTunes preview UI, state or audio URLs remain in the app.
  const app=source('app.js');
  for(const gone of ['30-second previews','itsearch','itresults','itSaved','itState','saveITTrack','previewUrl','Find free previews','iTunes 30-second'])assert.ok(!app.includes(gone),gone);
  assert.ok(!app.includes("o.id==='previews'")&&!app.includes("if(id==='previews')")&&!app.includes("collection('previews')"));
  // Old saved preview entries are cleaned up on load instead of lingering in the library.
  assert.ok(app.includes('delete state.previews')&&app.includes('obsoletePreview'));
  // iTunes is still used to enrich imported local files with metadata and artwork only.
  assert.ok(app.includes('enhanceLocalTrack')&&app.includes('matchITunesMetadata'));
  // Hot paths use an id map and debounced search painting instead of repeated linear scans.
  assert.ok(app.includes('trackMap=new Map')&&app.includes('searchPaintTimer'));
  // The online search section has no visible heading, and no user-facing copy mentions YouTube.
  assert.ok(!app.includes('YouTube · Full songs')&&!app.includes('ytbadge')&&!app.includes('<h2>YouTube'));
  assert.ok(!app.includes("'YouTube'")&&!app.includes('"YouTube"')&&!app.includes('`YouTube'));
  assert.ok(!/Searching YouTube|Playing from YouTube|Add from YouTube|YouTube library|YouTube link|YouTube API key|YouTube settings|YouTube playback|YouTube player/.test(app));
  assert.ok(!html.includes('YouTube'));
  assert.ok(app.includes('<section class="spsearch ytsearch" id="ytsearch" aria-label="Full songs"><div id="ytresults">'));
  // Playback still uses only the official YouTube embedded player; keyless mirrors supply search
  // results only. No stream URLs are ever extracted, proxied or played directly.
  const serverSource=fs.readFileSync(path.join(__dirname,'../server.cjs'),'utf8');
  const allSource=source('app.js')+source('youtube.js')+serverSource+source('sw.js');
  assert.ok(!/yt-dlp|youtubei\/|googlevideo|googlevideo\.com|\/latest_version|videoplayback/i.test(allSource));
  assert.ok(!/https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\/(?:watch|embed)/i.test(serverSource));
  assert.ok(source('app.js').includes('keylessYouTubeSearch(q)'));
  assert.ok(!source('app.js').includes("status==='need_key'"));
  // No API key is required up front: keyless search is the default path.
  assert.equal(youtube.YOUTUBE_KEYLESS_SOURCES.length>=4,true);
  assert.ok(youtube.YOUTUBE_KEYLESS_SOURCES.every(s=>s.kind==='piped'||s.kind==='invidious'));
});
test('shareBase falls back to lofimusic.in for local/native hosts and preserves public origins',()=>{
  const app=source('app.js');
  const match=app.match(/function shareBase\(\)\{[\s\S]*?\n\}/);
  assert.ok(match,'shareBase function found');
  const run=loc=>vm.runInNewContext(match[0]+'; shareBase()',{location:loc});
  assert.equal(run({protocol:'http:',hostname:'localhost',origin:'http://localhost:8080',pathname:'/'}),'https://lofimusic.in/');
  assert.equal(run({protocol:'http:',hostname:'127.0.0.1',origin:'http://127.0.0.1:8080',pathname:'/'}),'https://lofimusic.in/');
  assert.equal(run({protocol:'https:',hostname:'music.invalid',origin:'https://music.invalid',pathname:'/'}),'https://lofimusic.in/');
  assert.equal(run({protocol:'https:',hostname:'app.local',origin:'https://app.local',pathname:'/'}),'https://lofimusic.in/');
  assert.equal(run({protocol:'https:',hostname:'lofimusic.in',origin:'https://lofimusic.in',pathname:'/'}),'https://lofimusic.in/');
  assert.equal(run({protocol:'https:',hostname:'example.com',origin:'https://example.com',pathname:'/music/'}),'https://example.com/music/');
  const html=source('index.html');
  assert.ok(html.includes('<link rel="canonical" href="https://lofimusic.in/">'));
  assert.ok(html.includes('<meta property="og:url" content="https://lofimusic.in/">'));
  assert.ok(source('sw.js').includes("prefix+'1.5.3'"));
});
test('Search hides the empty-library banner while searching or when online results exist',()=>{
  const app=source('app.js');
  const match=app.match(/function searchEmptyHTML\(\)\{[\s\S]*?\n\}/);
  assert.ok(match,'searchEmptyHTML function found');
  const run=ctx=>vm.runInNewContext(match[0]+'; searchEmptyHTML()',{
    search:ctx.search,
    spKeyForCurrent:()=>ctx.search.trim().length>=2?ctx.search.trim().toLowerCase():'',
    spotifyTrackFromLink:spotify.spotifyTrackFromLink,
    youtubeVideoFromLink:youtube.youtubeVideoFromLink,
    ytState:ctx.ytState,
    spSearchState:ctx.spSearchState,
    h:s=>String(s)
  });
  const key='honey singh';
  // Pending online search hides the banner
  assert.equal(run({search:key,ytState:{key:'',status:'idle',results:[]},spSearchState:{key:'',status:'idle',results:[]}}),'');
  assert.equal(run({search:key,ytState:{key,status:'pending',results:[]},spSearchState:{key,status:'need_auth',results:[]}}),'');
  // Online full-song results hide the banner even when Spotify needs auth
  assert.equal(run({search:key,ytState:{key,status:'ok',results:[{id:'yt1'}]},spSearchState:{key,status:'need_auth',results:[]}}),'');
  // Spotify results hide the banner even when full-song search returned nothing
  assert.equal(run({search:key,ytState:{key,status:'ok',results:[]},spSearchState:{key,status:'ok',results:[{id:'sp1'}]}}),'');
  // Banner appears only when both online searches finish with no results
  assert.ok(run({search:key,ytState:{key,status:'ok',results:[]},spSearchState:{key,status:'need_auth',results:[]}}).includes('Nothing in your library'));
  // Single-character query (no online search) still shows the banner
  assert.ok(run({search:'z',ytState:{key:'',status:'idle',results:[]},spSearchState:{key:'',status:'idle',results:[]}}).includes('Nothing in your library'));
  // Links never show the banner
  assert.equal(run({search:'https://youtu.be/dQw4w9WgXcQ',ytState:{key:'',status:'idle',results:[]},spSearchState:{key:'',status:'idle',results:[]}}),'');
  assert.equal(run({search:'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',ytState:{key:'',status:'idle',results:[]},spSearchState:{key:'',status:'idle',results:[]}}),'');
  assert.ok(app.includes('paintYTResults(){const box=$(\'ytresults\');if(box)box.innerHTML=ytResultsHTML();paintSearchEmpty()}'));
  assert.ok(app.includes('paintSPResults(){const box=$(\'spresults\');if(box)box.innerHTML=spResultsHTML();paintSearchEmpty()}'));
  assert.ok(app.includes('const ids=[...catalog,...spoken,...locals,...spSaved(),...ytSaved()].filter('));
});

