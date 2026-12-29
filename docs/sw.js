importScripts('policy.js');
const guidePaths=["about","hindi-songs","punjabi-songs","arijit-singh-songs","party-songs","road-trip-songs","lofi-songs","vibe/study","vibe/focus","vibe/sad","vibe/nature","vibe/chillhop","vibe/ambient","vibe/sleep","vibe/coffee","vibe/relax","vibe/vaporwave","vibe/gaming","vibe/melancholy","vibe/morning","vibe/synth","vibe/jazzhop"];
const scope=new URL(self.registration.scope);
const prefix='Music:'+scope.pathname+':';
const version=prefix+'2.7.0';
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  // Bypass the HTTP cache for every file so a new worker never stores stale copies of the app.
  await cache.addAll(files.filter(f=>f!=='sw.js').concat('./').map(f=>new Request(f,{cache:'reload'})));

})()));
self.addEventListener('message',event=>{
  if(event.data==='activate')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method==='GET'&&url.origin===scope.origin&&url.pathname.startsWith(scope.pathname)){
    const path=url.pathname.slice(scope.pathname.length);
    if(['robots.txt','sitemap.xml','listen.css'].includes(path)||guidePaths.includes(path.replace(/\.html$/,'')))return;
  }
  if(!/^https?:$/.test(url.protocol))return;
  // YouTube's official API, image and IFrame Player hosts, Apple's iTunes metadata hosts and
  // the public Piped/Invidious mirrors used for keyless search are passed straight to the
  // network. They are never cached and never rewritten.
  // Bypass the offline cache for live presence requests only.
  if(url.href==='https://lofimusic-listeners.immensedrake1.chatgpt.site/listeners'&&['GET','POST'].includes(req.method))return;
  if(externalAsset(url)){
    event.respondWith((async()=>{try{return await fetch(req)}catch{return new Response(null,{status:503})}})());
    return;
  }
  // Optional self-hosted YouTube search endpoints live beside the app (server.cjs) and are
  // passed to the network when present; on static hosts they simply 404.
  const relay=req.method==='GET'&&url.origin===scope.origin&&url.pathname.startsWith(scope.pathname+'api/')&&/^api\/youtube\/(?:status|search)$/.test(url.pathname.slice(scope.pathname.length));
  if(relay){
    event.respondWith((async()=>{try{return await fetch(req)}catch{return new Response(null,{status:503})}})());
    return;
  }
  if(req.method!=='GET'||!permitted(url,scope)){
    event.respondWith(new Response(null,{status:403}));return;
  }
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    const hit=await cache.match(req,{ignoreSearch:true});
    if(!hit)return fetch(req);
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');
    if(!range)return hit;
    const data=await hit.arrayBuffer(),start=+range[1],end=Math.min(range[2]?+range[2]:data.byteLength-1,data.byteLength-1);
    if(start>end)return new Response(null,{status:416});
    return new Response(data.slice(start,end+1),{status:206,headers:{
      'Content-Range':'bytes '+start+'-'+end+'/'+data.byteLength,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Type':hit.headers.get('Content-Type')
    }});
  })());
});
