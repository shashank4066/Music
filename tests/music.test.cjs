const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {permitted,files,externalAsset}=require('../docs/policy.js');
const itunes=require('../docs/itunes.js');
const youtube=require('../docs/youtube.js');
const scope=new URL('https://example.com/Music/');
const source=f=>fs.readFileSync(path.join(__dirname,'../docs',f),'utf8');
const data=vm.runInNewContext(source('catalog.js')+'\n({catalog,artists,albums,mixes,daily,recommend,promptedMix})');
const prefs=()=>({likes:[],plays:{},hidden:[],saved:[],recent:[]});

test('Prompted playlists match mood, tempo, length and artist',()=>{
  const find=q=>data.promptedMix(q,data.catalog,prefs()).map(id=>data.catalog.find(t=>t.id===id));
  assert.equal(find('5 fast songs').length,5);
  assert.equal(find('Play Arijit Singh')[0].artist,'Arijit Singh');
  assert.ok(find('chill study music')[0].bpm<find('gym workout')[0].bpm);
  assert.equal(find('116 bpm')[0].bpm,116);
});

test('Catalog is built from real songs with real artwork and resolved mixes, artists and albums',()=>{
  const ids=new Set(data.catalog.map(t=>t.id));
  assert.equal(ids.size,166);
  assert.equal(data.mixes.length,18);
  const artistIds=new Set(data.artists.map(a=>a.id));
  const albumIds=new Set(data.albums.map(a=>a.id));
  for(const t of data.catalog){
    assert.match(t.id,/^yt[A-Za-z0-9_-]{11}$/);
    assert.equal(t.id,'yt'+t.yt);
    assert.equal(t.image,'https://i.ytimg.com/vi/'+t.yt+'/mqdefault.jpg');
    assert.ok(t.name&&t.artist&&t.album&&t.genre);
    assert.equal(t.type,'Music');
    assert.ok(artistIds.has(t.artistId),t.name);
    assert.ok(albumIds.has(t.albumId),t.name);
    assert.equal(typeof t.duration,'number');
  }
  assert.equal(new Set(data.catalog.map(t=>(t.name+'|'+t.artist).toLowerCase())).size,166);
  for(const mix of data.mixes){
    assert.ok(mix.ids.length>0,mix.name);
    for(const id of mix.ids)assert.ok(ids.has(id),mix.name+' -> '+id);
  }
  for(const d of data.daily)assert.ok(ids.has(d.seed),d.name);
  for(const a of data.artists)assert.ok(data.catalog.some(t=>t.artistId===a.id),a.name);
  for(const a of data.albums)assert.ok(data.catalog.some(t=>t.albumId===a.id),a.name);
  assert.ok(data.catalog.some(t=>t.name==='Blinding Lights'&&t.artist==='The Weeknd'));
  assert.ok(!data.catalog.some(t=>t.artist==='Nia Blue'));
});

test('Recommendations react to feedback and exclude hidden items and the seed',()=>{
  const p=prefs(),seed=data.catalog[0];
  const ranked=data.recommend(data.catalog,p);
  const lowest=ranked[ranked.length-1];
  p.likes.push(lowest);p.plays[lowest]=8;
  assert.ok(data.recommend(data.catalog,p).indexOf(lowest)<ranked.length/2);
  p.hidden.push(lowest);
  const after=data.recommend(data.catalog,p,seed);
  assert.ok(!after.includes(lowest)&&!after.includes(seed.id));
  assert.ok(after.every(id=>id.startsWith('yt')));
  // Saved collection ids (artists, albums, mixes) are tolerated in saved preferences.
  p.saved.push(data.artists[0].id,data.mixes[0].id);
  assert.ok(data.recommend(data.catalog,p,seed).length>0);
});

test('The backend serves all app files, honors range requests and denies ads',async t=>{
  const instance=http.createServer(require('../server.cjs'));
  await new Promise(resolve=>instance.listen(0,'127.0.0.1',resolve));
  t.after(()=>instance.close());
  const base='http://127.0.0.1:'+instance.address().port+'/';
  for(const f of files){
    const r=await fetch(base+f);assert.equal(r.status,200,f);await r.arrayBuffer();
  }
  for(const f of ['ads.mp3','index.html?utm_source=ads','?adtag=preroll','tracker.js','../server.cjs','api/spotify/status','api/spotify/search?q=x','story0.mp3','art.webp']){
    assert.equal((await fetch(base+f)).status,403,f);
  }
  const range=await fetch(base+'sans.woff2',{headers:{Range:'bytes=0-255'}});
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
  assert.equal((await read('https://api.spotify.com/v1/search')).status,403);
  assert.equal((await read('https://sdk.scdn.co/spotify-player.js')).status,403);
  assert.equal((await read('https://audio-ssl.itunes.apple.com/preview.m4a')).status,503);
  assert.equal((await read('https://www.youtube.com/iframe_api')).status,503);
  assert.equal((await read('https://www.googleapis.com/youtube/v3/search?q=test')).status,503);
  assert.equal((await read('api/spotify/status')).status,403);
  assert.equal((await read('api/spotify/search?q=test')).status,403);
  assert.equal((await read('api/youtube/status')).status,503);
  assert.equal((await read('api/youtube/search?q=test')).status,503);
  assert.equal((await read('api/youtube/../../secrets')).status,403);
  assert.equal((await read('api/other')).status,403);
  assert.equal((await read('sans.woff2',{Range:'bytes=12-20'})).status,206);
  assert.equal(source('sw.js').includes("prefix+'2.7.0'"),true);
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

test('Policy allows only iTunes and YouTube hosts plus keyless search mirrors',()=>{
  for(const ok of ['https://audio-ssl.itunes.apple.com/a.m4a','https://itunes.apple.com/search','https://is1-ssl.mzstatic.com/image/x.jpg','https://www.youtube.com/iframe_api','https://www.youtube.com/embed/dQw4w9WgXcQ','https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ','https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg','https://www.googleapis.com/youtube/v3/search'])assert.equal(externalAsset(new URL(ok)),true,ok);
  // Keyless search mirrors are allowed for metadata only; every mirror listed in youtube.js must be permitted.
  for(const source of youtube.YOUTUBE_KEYLESS_SOURCES)assert.equal(externalAsset(new URL(youtube.keylessSearchUrl(source,'test'))),true,source.base);
  for(const no of ['https://api.spotify.com/v1/search','https://accounts.spotify.com/api/token','https://sdk.scdn.co/spotify-player.js','https://i.scdn.co/image/x','https://open.spotify.com/track/x','https://*.spotifycdn.com/x','http://www.youtube.com/iframe_api','https://ads.example.net/ad','https://spotify.com.evil.example/x','https://invidious.example/latest_version?id=x','https://pipedapi.kavin.rocks.evil.example/search','https://youtube.com.evil.example/embed/x','https://yt-dlp.example/x']){
    assert.equal(externalAsset(new URL(no)),false,no);
    assert.equal(permitted(new URL(no),scope),false,no);
  }
  for(const removed of ['synth.js','spotify.js','art.webp','story0.mp3','story1.mp3','story2.mp3','story3.mp3'])assert.ok(!files.includes(removed),removed);
  for(const kept of ['index.html','style.css','app.js','catalog.js','icons.js','itunes.js','youtube.js','sans.woff2','NOTICE.txt','policy.js','sw.js'])assert.ok(files.includes(kept),kept);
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

test('App shell wires real modules, hidden-by-default video and a strict CSP',()=>{
  const html=source('index.html');
  assert.ok(html.includes('<script defer src="catalog.js"></script>'));
  assert.ok(html.includes('<script defer src="itunes.js"></script>'));
  assert.ok(html.includes('<script defer src="youtube.js"></script>'));
  assert.ok(!html.includes('spotify.js')&&!html.includes('synth.js'));
  assert.ok(html.includes('id="ytbox"')&&html.includes('id="ytplayer"'));
  assert.ok(html.includes("script-src 'self' https://www.youtube.com;"));
  assert.ok(html.includes("frame-src https://www.youtube.com https://www.youtube-nocookie.com;"));
  assert.ok(html.includes("connect-src 'self' https://itunes.apple.com https://www.googleapis.com https://www.youtube.com"));
  assert.ok(html.includes("media-src 'self' blob:;"));
  assert.ok(html.includes('img-src \'self\' data: blob: https://*.mzstatic.com https://i.ytimg.com;'));
  assert.ok(!/scdn\.co|spotifycdn|api\.spotify|accounts\.spotify|open\.spotify/i.test(html));
  assert.ok(html.includes('https://api.piped.private.coffee https://pipedapi.ducks.party'));
  assert.ok(html.includes('name="referrer" content="strict-origin-when-cross-origin"'));
  assert.ok(!/full song/i.test(html));
  // No Spotify or demo-synth leftovers anywhere in the shipped app files.
  for(const f of ['index.html','app.js','style.css','catalog.js','policy.js','sw.js','NOTICE.txt'])assert.ok(!/spotify/i.test(source(f)),f);
  assert.ok(!/spotify/i.test(fs.readFileSync(path.join(__dirname,'../server.cjs'),'utf8')));
  const app=source('app.js'),css=source('style.css');
  for(const gone of ['30-second previews','itsearch','itresults','itSaved','itState','saveITTrack','previewUrl','Find free previews','iTunes 30-second','importCard','full song','Full song','Connect Spotify','spoken','synth.js','synth(','compose(','Podcasts','Audiobooks','homechips'])assert.ok(!app.includes(gone),gone);
  assert.ok(!app.includes("o.id==='previews'")&&!app.includes("if(id==='previews')")&&!app.includes("collection('previews')"));
  // Old saved preview/Spotify entries are dropped on load instead of lingering in the library.
  assert.ok(app.includes('obsoleteId')&&app.includes("id===('s'+'potify')"));
  // iTunes is still used to enrich imported local files with metadata and artwork only.
  assert.ok(app.includes('enhanceLocalTrack')&&app.includes('matchITunesMetadata'));
  // Hot paths use an id map and debounced search painting instead of repeated linear scans.
  assert.ok(app.includes('trackMap=new Map')&&app.includes('searchPaintTimer'));
  assert.ok(app.includes("'Made for you'")&&app.includes("'Picked for you'")&&app.includes('Because you played ')&&app.includes('spotlight'));
  assert.ok(!css.includes('.homechips')&&!css.includes('.genres')&&!css.includes('importcard')&&!css.includes('mixart')&&!css.includes('art.webp'));
  // Search has no import banner and no "full song" labels; empty query explores playlists.
  assert.ok(!app.includes("'Explore genres'")&&!app.includes('Browse all'));
  assert.ok(app.includes('<section class="ytsection" id="ytsearch" aria-label="Songs"><div id="ytresults">'));
  assert.ok(css.includes('.ytsong'));
  // Video is hidden by default and can be toggled from the player while audio keeps playing.
  assert.ok(app.includes('showVideo=false'));
  assert.ok(app.includes("showVideo?'Hide video':'Show video'"));
  assert.ok(app.includes("box.classList.toggle('audio-only',show&&!showVideo)"));
  assert.ok(app.includes('id="ytph"'));
  assert.ok(css.includes('#ytbox.audio-only'));
  assert.ok(css.includes('#ytbox[hidden]{display:none}'));
  // The embedded player never receives pointer events, and a shield over it swallows hover chrome
  // (brand mark, title, watch-later and share links) while clicking the video toggles playback.
  assert.ok(html.includes('id="ytshield"')&&html.includes('class="ytshield"')&&html.includes('data-do="toggle"'));
  assert.ok(css.includes('#ytbox iframe{')&&css.includes('pointer-events:none')&&css.includes('.ytshield{position:absolute;inset:0;z-index:2'));
  assert.ok(app.includes("fr.setAttribute('tabindex','-1')")&&app.includes("fr.setAttribute('aria-hidden','true')"));
  // The player embed itself is configured without its own controls or keyboard handling.
  assert.ok(app.includes('controls:0')&&app.includes('disablekb:1')&&app.includes('iv_load_policy:3')&&app.includes('playsinline:1'));
  // The online search section has no visible heading, and no user-facing copy mentions YouTube.
  assert.ok(!app.includes('YouTube Â· Full songs')&&!app.includes('ytbadge')&&!app.includes('<h2>YouTube'));
  assert.ok(!app.includes("'YouTube'")&&!app.includes('"YouTube"')&&!app.includes('`YouTube'));
  assert.ok(!/Searching YouTube|Playing from YouTube|Add from YouTube|YouTube library|YouTube link|YouTube API key|YouTube settings|YouTube playback|YouTube player/.test(app));
  assert.ok(!html.includes('YouTube'));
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
  assert.ok(source('sw.js').includes("prefix+'2.7.0'"));
});

test('Mobile background interruptions resume online songs from the saved spot',()=>{
  const app=source('app.js');
  // Hidden phone tabs stop the official embedded player; the app remembers intent and position.
  assert.ok(app.includes('let ytBgPaused=false,ytResumePos=0,ytLastPos=0'));
  assert.ok(app.includes("if(ytBgPaused)return ytResumePos||0"));
  assert.ok(app.includes("if(document.hidden&&ytWantPlay){"));
  assert.ok(app.includes("if(resumeAt>0.5){try{player.seekTo(resumeAt,true)}catch{}}"));
  assert.ok(app.includes("document.addEventListener('visibilitychange',onVisibilityChange)"));
  assert.ok(app.includes("window.addEventListener('pageshow',onVisibilityChange)"));
  assert.ok(app.includes("window.addEventListener('focus',onVisibilityChange)"));
  assert.ok(app.includes("if(document.hidden||!ytActive||ytLoadedFor!==state.id||!ytPaused||!ytWantPlay)return;"));
  // A user pause clears the intent to play, so returning to the tab does not restart the song.
  assert.ok(app.includes("ytPaused=true;ytWantPlay=false;ytPos=ytTime();ytAt=Date.now();ytLastPos=ytPos;ytBgPaused=false;ytResumePos=0;"));
  // The saved live position survives the zero the player reports after a mobile background stop.
  const match=app.match(/function ytTime\(\)\{[\s\S]*?\n\}\nfunction ytResumePoint\(\)\{[\s\S]*?\n\}/);
  assert.ok(match,'ytTime and ytResumePoint found');
  const ctx={ytActive:true,ytBgPaused:true,ytResumePos:12.5,ytLastPos:12.3,ytPlayer:null,ytReady:false,ytPaused:true,ytPos:0,ytAt:0,ytDuration:0,document:{hidden:true},now:()=>({duration:200}),Date,Math,Number,Infinity};
  vm.runInNewContext(match[0],ctx);
  assert.equal(vm.runInNewContext('ytTime()',ctx),12.5);
  assert.equal(vm.runInNewContext('ytResumePoint()',ctx),12.5);
  // While hidden, a player that has reset to zero must not overwrite the saved position.
  Object.assign(ctx,{ytBgPaused:false,ytPlayer:{getCurrentTime:()=>0},ytReady:true});
  assert.equal(vm.runInNewContext('ytTime()',ctx),0);
  assert.equal(vm.runInNewContext('ytResumePoint()',ctx),12.5);
  // Once visible again, the player's own (restored) time is authoritative.
  ctx.document={hidden:false};ctx.ytPlayer={getCurrentTime:()=>30.25};
  assert.equal(vm.runInNewContext('ytResumePoint()',ctx),30.25);
  // Media controls mirror the embedded player and expose a scrub position.
  assert.ok(app.includes("navigator.mediaSession.playbackState=isPaused()?'paused':'playing'"));
  assert.ok(app.includes('navigator.mediaSession.setPositionState({duration:d,playbackRate:state.speed||1,position:Math.min(d,Math.max(0,p))})'));
  assert.ok(app.includes('seekbackward:d=>seek(mediaTime()-((d&&d.seekOffset)||10))'));
  assert.ok(app.includes('seekforward:d=>seek(mediaTime()+((d&&d.seekOffset)||10))'));
  assert.ok(app.includes('resumes from the same spot when you come back'));
});

test('Search hides the empty-library banner while searching or when online results exist',()=>{
  const app=source('app.js');
  const match=app.match(/function searchEmptyHTML\(\)\{[\s\S]*?\n\}/);
  assert.ok(match,'searchEmptyHTML function found');
  const run=ctx=>vm.runInNewContext(match[0]+'; searchEmptyHTML()',{
    search:ctx.search,
    searchKey:q=>{q=String(q??'').trim();return q.length>=2?q.toLowerCase():''},
    youtubeVideoFromLink:youtube.youtubeVideoFromLink,
    ytState:ctx.ytState,
    h:s=>String(s)
  });
  const key='honey singh';
  // Pending online search hides the banner
  assert.equal(run({search:key,ytState:{key:'',status:'idle',results:[]}}),'');
  assert.equal(run({search:key,ytState:{key,status:'pending',results:[]}}),'');
  // Online results hide the banner
  assert.equal(run({search:key,ytState:{key,status:'ok',results:[{id:'yt1'}]}}),'');
  // Banner appears only when the online search finished with no results
  assert.ok(run({search:key,ytState:{key,status:'ok',results:[]}}).includes('Nothing in your library'));
  // Single-character query (no online search) still shows the banner
  assert.ok(run({search:'z',ytState:{key:'',status:'idle',results:[]}}).includes('Nothing in your library'));
  // Links never show the banner
  assert.equal(run({search:'https://youtu.be/dQw4w9WgXcQ',ytState:{key:'',status:'idle',results:[]}}),'');
  assert.ok(app.includes("paintYTResults(){const box=$('ytresults');if(box)box.innerHTML=ytResultsHTML();paintSearchEmpty()}"));
  assert.ok(app.includes('const ids=[...catalog,...locals,...ytSaved()]'));
});

test('An active library migrates once, without profile fields, other libraries or private keys',()=>{
  const app=source('app.js'),id=data.catalog[2].id;
  const store=new Map([['music:session',JSON.stringify({type:'account',id:'one'})],
    ['music-v1:acct:one',JSON.stringify({likes:[id,'it123'],name:'Old',favorites:['r1'],ytApiKey:'private',custom:[{id:'mine',ids:[id]}]})],
    ['music-v1:guest',JSON.stringify({likes:['guest-song']})]]);
  const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const load=()=>vm.runInNewContext(app.slice(app.indexOf('const libraryKey='),app.indexOf('let toastTimer'))+';loadLibrary();state',{catalog:data.catalog,localStorage});
  const migrated=load();
  assert.deepEqual([...migrated.likes],[id]);
  assert.equal(migrated.custom[0].id,'mine');
  assert.equal(migrated.ytApiKey,'');
  assert.ok(!('name' in migrated)&&!('favorites' in migrated)&&!store.has('music:session'));
  assert.deepEqual([...load().likes],[id]);
  store.delete('music:library:v2');
  assert.deepEqual([...load().likes],['guest-song']);
  store.clear();
  assert.equal(load().likes.length,0);
});
test('Home opens directly with accessible settings and no profile or artist picker',()=>{
  const app=source('app.js'),html=source('index.html'),css=source('style.css');
  assert.doesNotMatch(html+app,/id="(auth|taste)"|showWelcome|createAccount|openTaste|Sign out|derivePassword|Your favorite artists/);
  assert.match(app,/btn\('settings','settings','Settings'/);
  assert.doesNotMatch(html,/\son[a-z]+=/i);
  assert.ok(css.includes('[hidden]{display:none!important}')&&css.includes('prefers-reduced-motion'));
});
test('Next picks exclude the queue, recent songs, duplicates, hidden songs and repeated artists',()=>{
  const app=source('app.js'),tracks=data.catalog;
  const state={...prefs(),queue:[tracks[1].id],recent:[tracks[2].id],past:[tracks[3].id],hidden:[tracks[4].id]};
  const recs=t=>data.recommend([...tracks,tracks[5]],state,t);
  assert.equal(new Set(recs(tracks[0])).size,recs(tracks[0]).length);
  const track=id=>tracks.find(t=>t.id===id);
  const ids=vm.runInNewContext(app.slice(app.indexOf('function diverse('),app.indexOf('const exploreMusic='))+';suggestions(seed)',{state,seed:tracks[0],track,recs});
  assert.equal(ids.length,6);
  assert.ok(!tracks.slice(0,5).some(t=>ids.includes(t.id)));
  assert.equal(new Set(ids.map(id=>track(id).artistId)).size,6);
});

test('Large artwork prefers a high-resolution image and falls back to the supplied thumbnail',()=>{
  const app=source('app.js');
  const src=app.slice(app.indexOf('const resolvedCovers='),app.indexOf("document.addEventListener('load',e=>",app.indexOf('const resolvedCovers=')));
  const ctx={itunesArtwork:itunes.itunesArtwork};
  vm.runInNewContext(src,ctx);
  const original=data.catalog[0].image;
  const sizes=ctx.coverSources(original);
  assert.deepEqual([...sizes].map(url=>url.split('/').pop()),['maxresdefault.jpg','sddefault.jpg','hqdefault.jpg','mqdefault.jpg']);
  const img={dataset:{original},src:sizes[0],getAttribute(){return this.src}};
  for(const url of sizes.slice(1)){ctx.tryNextCover(img);assert.equal(img.src,url)}
  assert.deepEqual([...ctx.coverSources('blob:local')],['blob:local']);
  assert.match(ctx.coverSources('https://is1-ssl.mzstatic.com/image/thumb/300x300bb.jpg')[0],/1200x1200bb\.jpg$/);
});

test('blocked embeds try two other versions before advancing, preserving track identity',async()=>{
  const app=source('app.js'),song=data.catalog.find(t=>t.name==='Hey Ya!');
  const played=[],next=[];
  const ctx={ytActive:true,ytWantPlay:true,ytAdvancing:false,ytLoadedFor:song.id,
    state:{id:song.id,queue:['next']},now:()=>song,message(){},ytPlayer:{loadVideoById:id=>played.push(id)},select:id=>next.push(id)};
  vm.runInNewContext(app.slice(app.indexOf('let recovery=null'),app.indexOf('function ytAdvance()')),ctx);
  for(const code of [101,150])await ctx.onYTError({data:code});
  assert.deepEqual(played,['jyyt0T-4dc4','M2l6Q3HdUXU']);
  assert.equal(ctx.state.id,song.id);assert.deepEqual(next,[]);
  await ctx.onYTError({data:100});assert.deepEqual(next,['next']);
  const query=new URL(youtube.youtubeSearchUrl('test','key')).searchParams;
  assert.equal(query.get('videoEmbeddable'),'true');assert.equal(query.get('videoSyndicated'),'true');
});
test('recovery rejects covers, duplicates and stale lookups',async()=>{
  const app=source('app.js'),song={name:'One',artist:'Band',yt:'aaaaaaaaaaa',id:'song'};
  let resolve;const pending=new Promise(done=>resolve=done);
  const ctx={ytActive:true,ytWantPlay:true,ytAdvancing:false,ytLoadedFor:song.id,
    state:{id:song.id,queue:[]},now:()=>song,message(){},setTimeout(){},ytSearchAPI:()=>pending};
  vm.runInNewContext(app.slice(app.indexOf('let recovery=null'),app.indexOf('function ytAdvance()')),ctx);
  const hit={title:'One',artist:'Band',videoId:'bbbbbbbbbbb'};
  assert.deepEqual([...ctx.matchingVideos(song,[hit,hit,{...hit,artist:'Cover',videoId:'ccccccccccc'},{...hit,videoId:song.yt}])],[hit.videoId]);
  const call=ctx.onYTError({data:101});ctx.state.id='new';resolve([hit]);await call;
});
test('installed players hide both install actions, normal tabs keep them',()=>{
  const app=source('app.js');
  for(const [hostname,pathname,standalone,expected] of [['music.invalid','/index.html',false,false],['127.0.0.1','/index.html',false,false],['lofimusic.in','/',true,false],['lofimusic.in','/',false,true]]){
    const ctx={location:{hostname,pathname},matchMedia:()=>({matches:standalone}),navigator:{}};
    vm.runInNewContext(app.slice(app.indexOf('const nativePlayer='),app.indexOf('function top()')),ctx);
    assert.equal(ctx.canInstall(),expected);
  }
  assert.match(app,/canInstall\(\)\?.*Install App/);assert.match(app,/canInstall\(\)\?option\('install'/);
});

test('queue boundaries disable impossible moves without disabling valid actions',()=>{
  const app=source('app.js');
  const ctx={state:{queue:['a','b','c']},btn:action=>'<button data-do="'+action+'"></button>'};
  vm.runInNewContext(app.slice(app.indexOf('function moveButton'),app.indexOf('function row(')),ctx);
  assert.match(ctx.moveButton('up',0),/ disabled /);
  assert.match(ctx.moveButton('down',2),/ disabled /);
  for(const dir of ['up','down'])assert.doesNotMatch(ctx.moveButton(dir,1),/ disabled /);
});

test('pause and resume keep existing cover, queue and slider nodes',()=>{
  const app=source('app.js'),button={title:'Play',classList:{contains:()=>false},closest:()=>null,setAttribute(k,v){this[k]=v}};
  let paused=false;
  const ctx={state:{id:'a'},isPaused:()=>paused,svg:icon=>icon,tick(){},
    document:{querySelectorAll:()=>[button]},$:id=>id==='player'?{dataset:{songId:'a'}}:{querySelector:()=>null}};
  vm.runInNewContext(app.slice(app.indexOf('function syncPlaying()'),app.indexOf('function handlePlay()')),ctx);
  ctx.syncPlaying();assert.equal(button['aria-label'],'Pause');assert.equal(button.innerHTML,'pause');
  paused=true;ctx.syncPlaying();assert.equal(button['aria-label'],'Play');assert.equal(button.innerHTML,'play');
});

test('Waiting updates stay silent and only a requested restart reloads playback',async()=>{
  const app=source('app.js'),events={},worker={postMessage:value=>events.sent=value};
  const reg={waiting:worker,addEventListener:(name,fn)=>events[name]=fn};
  const serviceWorker={controller:{},register:async()=>reg,addEventListener:reg.addEventListener};
  const ctx={navigator:{serviceWorker},location:{protocol:'https:',reload:()=>events.reloads++},
    nativePlayer:false,setInterval(){},persistPosition(){},save(){},webUpdate:null};
  events.reloads=0;
  vm.runInNewContext(app.slice(app.indexOf('let restartRequested='),app.indexOf('if(/^https?:$/.test(location.protocol)',app.indexOf('let restartRequested='))),ctx);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ctx.webUpdate,worker);
  events.controllerchange();
  assert.equal(events.reloads,0);
  reg.installing={...worker,state:'installed',addEventListener:reg.addEventListener};
  events.updatefound();events.statechange();
  assert.equal(ctx.webUpdate,reg.installing);
  ctx.applyUpdate();assert.equal(events.sent,'activate');
  events.controllerchange();events.controllerchange();
  assert.equal(events.reloads,1);
});

test('Mood queues omit hidden tracks and stay in the selected mix across shuffle and autoplay',()=>{
  const moods=data.mixes.filter(m=>m.id.startsWith('p-mood-'));
  assert.deepEqual(Array.from(moods,m=>m.name),['Party','Road Trip','Workout','Chill','Focus','Romance']);
  const win=JSON.parse(fs.readFileSync(path.join(__dirname,'../windows/catalog.json'),'utf8'));
  assert.deepEqual(win.mixes.filter(m=>m.id.startsWith('p-mood-')),JSON.parse(JSON.stringify(moods)));
  const app=source('app.js'),state={custom:[],past:[],recent:[],queue:[],repeat:0,auto:true};
  const track=id=>data.catalog.find(t=>t.id===id);
  const ctx={state,track,isSong:id=>!!track(id),clean:ids=>ids.filter(track),now:()=>track(state.id),
    select:(id,queue,source)=>Object.assign(state,{id,queue,source}),ytActive:false,
    audio:{pause(){ctx.stopped=true}},persistPosition(){},playback(){}};
  vm.runInNewContext(source('catalog.js')+'\n'+app.slice(app.indexOf('const guides='),app.indexOf('function item('))+
    app.slice(app.indexOf('function suggestions('),app.indexOf('function moodPicker('))+
    app.slice(app.indexOf('function startList('),app.indexOf('function previous(')),ctx);
  for(const m of moods){
    assert.equal(new Set(m.ids).size,m.ids.length);
    state.hidden=[m.ids[0]];
    const ids=ctx.collection(m.id).ids;
    assert.deepEqual([...ids],Array.from(m.ids).slice(1));
    for(const shuffle of [false,true]){
      state.shuffle=shuffle;ctx.startList(ids,null,m.id);
      assert.equal(new Set([state.id,...state.queue]).size,ids.length);
      for(let i=0;i<ids.length*2;i++){
        const last=state.id;ctx.next(true);
        assert.equal(state.source,m.id);assert.ok(ids.includes(state.id));assert.notEqual(last,state.id);
        assert.ok(ctx.suggestions(track(state.id)).every(id=>ids.includes(id)));
      }
      state.queue=[];state.auto=false;ctx.stopped=false;ctx.next(true);
      assert.ok(ctx.stopped);state.auto=true;
    }
  }
});

test('Only active playback sends a presence ID, and pauses remove it',async()=>{
  const app=source('app.js'),calls=[],listeners={};
  let poll,mode=2;
  const ctx={location:{origin:'https://lofimusic.in'},crypto,AbortController,setTimeout,clearTimeout,
    setInterval:fn=>poll=fn,window:{addEventListener:(name,fn)=>listeners[name]=fn},
    document:{hidden:false,querySelectorAll:()=>[],addEventListener(){}},
    ytReady:true,ytActive:true,ytPaused:false,ytPlayer:{getPlayerState:()=>mode},
    readJSON:()=>null,writeJSON(){},fetch:async(url,options)=>{calls.push(options);return Response.json({count:3})}};
  vm.runInNewContext(app.slice(app.indexOf('const presenceURL='),app.indexOf('async function boot()'))+'monitorListeners()',ctx);
  assert.equal(calls[0].method,'GET');assert.equal(calls[0].body,undefined);
  mode=3;await poll();assert.equal(calls.length,1);
  mode=1;await poll();assert.match(calls[1].body,/^[a-f0-9]{32}:[a-f0-9]{32}:1$/);
  assert.equal(calls[1].credentials,'omit');assert.equal(calls[1].referrerPolicy,'no-referrer');
  mode=2;await poll();assert.equal(calls[2].body,calls[1].body.slice(0,-1)+'0');
  await poll();assert.equal(calls.length,3);
  assert.match(ctx.listenerBadge(),/strong>3</);
  ctx.fetch=async()=>{throw Error('offline')};mode=1;await poll();
  assert.match(ctx.listenerBadge(),/hidden/);
});

test('Party set links reproduce filtered tracks, respect hidden IDs and follow the energy curve',()=>{
  const {partyTracks,partyById,partySet,partySettings,partyMatches}=vm.runInNewContext(source('catalog.js')+'\n({partyTracks,partyById,partySet,partySettings,partyMatches})');
  const levels=new Map(partyTracks.map(([id,,level])=>[id,level]));
  assert.equal(levels.size,partyTracks.length);
  assert.ok(partyTracks.every(([id])=>/^r\d+$/.test(partyById.get(id).artistId)));
  const base={lang:'hp',style:'',energy:'peak',crowd:'mid',artists:[],seed:5009};
  for(const lang of ['h','p','e','hp','hpe'])for(const style of ['','t','r','de'])for(const energy of ['peak','rise','late','flow']){
    const p={...base,lang,style,energy};
    const set=partySet(p),ids=set.ids;
    assert.deepEqual(partySet(partySettings(set.id)).ids,ids);
    assert.equal(ids.length,new Set(ids).size);
    assert.deepEqual(new Set(ids),new Set(partyMatches(p).map(row=>row[0])));
    const sequence=ids.map(id=>levels.get(id));
    if(energy==='peak')assert.ok(sequence.every(n=>n===3));
    if(energy==='rise')assert.ok(sequence.every((n,i)=>!i||n>=sequence[i-1]));
    if(energy==='late')assert.ok(sequence.every((n,i)=>n<3&&(!i||n<=sequence[i-1])));
    if(ids.length)assert.ok(!partySet(p,[ids[0]]).ids.includes(ids[0]));
  }
  const fav=partyById.get(partySet(base).ids.at(-1)).artistId;
  const preferred=partySet({...base,artists:[fav]});
  assert.equal(partyById.get(preferred.ids[0]).artistId,fav);
  assert.notDeepEqual(partySet({...base,crowd:'small'}).ids,partySet({...base,crowd:'big'}).ids);
  assert.equal(partySettings('p-mood-set-<script>'),null);
});

test('Offline navigation keeps the current hash and restricts recommendations to saved audio',()=>{
  const app=source('app.js'),ctx={navigator:{onLine:false},location:{hash:'#search'},
    state:{source:'files',queue:[],recent:[],past:[]},collection:()=>({ids:['one','two']})};
  vm.runInNewContext(app.slice(app.indexOf('const offline='),app.indexOf('\n',app.indexOf('const route=')))+
    app.slice(app.indexOf('function suggestions('),app.indexOf('function moodPicker('))+';this.current=route',ctx);
  assert.equal(ctx.current(),'files');
  assert.deepEqual([...ctx.suggestions({id:'one'})],['two']);
  ctx.navigator.onLine=true;
  assert.equal(ctx.current(),'search');
});

test('Sitemap entries are canonical, linked and point to matching playable playlists',()=>{
  const sitemap=source('sitemap.xml'),home=source('index.html'),app=source('app.js');
  assert.match(source('robots.txt'),/Sitemap: https:\/\/lofimusic.in\/sitemap.xml/);
  const urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.equal(new Set(urls).size,23);
  const ctx={state:{custom:[],hidden:[]}};
  vm.runInNewContext(source('catalog.js')+';const track=id=>catalog.find(t=>t.id===id),isSong=id=>!!track(id);'+app.slice(app.indexOf('const guides='),app.indexOf('function item(')),ctx);
  for(const url of urls){
    const slug=new URL(url).pathname.slice(1);
    const html=source(slug?slug+'.html':'index.html');
    assert.ok(html.includes('rel="canonical" href="'+url+'"'),url);
    if(slug)assert.ok(home.includes('href="/'+slug+'"'),url);
    const schema=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    if(!slug||slug==='about')continue;
    const id=html.match(/class="open" href="\/#([^"]+)"/)[1];
    const ids=[...html.matchAll(/<li><a href="\/#([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(ids,[...ctx.collection(id).ids],url);
    assert.equal(schema.find(s=>s['@type']==='MusicPlaylist').track.length,ids.length);
  }
});
