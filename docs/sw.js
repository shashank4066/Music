importScripts('policy.js');
const scope=new URL(self.registration.scope);
const prefix='Music:'+scope.pathname+':';
const version=prefix+'1.0.2';
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(files.filter(f=>f!=='sw.js').concat('./'));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(!/^https?:$/.test(url.protocol))return;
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
