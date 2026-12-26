// Optional self-hosted Node backend: static assets behind a strict allowlist, plus a thin
// proxy for YouTube search (official Data API v3 when YOUTUBE_API_KEY is set, otherwise keyless
// through public front-end mirrors; playback always uses YouTube's own embedded player).
// YOUTUBE_API_KEY is optional: without it the server still answers keyless YouTube searches.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {permitted}=require('./docs/policy.js');
const yt=require('./docs/youtube.js');
const root=new URL('http://localhost/');
const mime={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const searchCache=new Map(),CACHE_TTL=10*60*1000;
function jsonResponse(res,status,body){
  const data=Buffer.from(JSON.stringify(body));
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':data.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(data);
}
// YouTube search always works: with YOUTUBE_API_KEY it uses the official Data API v3 (and falls
// back to keyless search when the key's quota is exhausted); without a key it searches keylessly
// through public Piped/Invidious mirrors. Playback always uses YouTube's official IFrame player.
function youtubeConfigured(){return true}
function youtubeKey(){return String(process.env.YOUTUBE_API_KEY||'').trim()}
function cacheYouTubeBody(key,body){
  if(searchCache.size>200)searchCache.delete(searchCache.keys().next().value);
  searchCache.set(key,{at:Date.now(),body});
  return {status:200,body};
}
async function youtubeOfficialSearch(q,apiKey){
  let r;
  try{r=await fetch(yt.youtubeSearchUrl(q,apiKey,15))}
  catch{return {status:502,body:{error:'youtube_unreachable'}}}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){
    const reason=String((d&&d.error&&d.error.errors&&d.error.errors[0]&&d.error.errors[0].reason)||'');
    const limited=r.status===429||/quota|rateLimit|dailyLimit/i.test(reason);
    return {status:limited?429:502,body:{error:limited?'rate_limited':'youtube_error',message:(d&&d.error&&d.error.message)||''}};
  }
  const items=Array.isArray(d.items)?d.items:[],ids=items.map(x=>x&&x.id&&x.id.videoId).filter(Boolean).slice(0,15);
  let videos;
  if(ids.length){
    try{
      const vr=await fetch(yt.youtubeVideosUrl(ids,apiKey));
      if(vr.ok){const vd=await vr.json();if(vd&&Array.isArray(vd.items)&&vd.items.length)videos=vd}
    }catch{}
  }
  return {status:200,body:{results:yt.normalizeYouTubeSearch(d,videos)}};
}
async function youtubeSearch(q){
  if(!q||q.length>160)return {status:400,body:{error:'bad_query'}};
  const key='yt:'+q.toLowerCase(),hit=searchCache.get(key);
  if(hit&&Date.now()-hit.at<CACHE_TTL)return {status:200,body:hit.body};
  let first=null;
  const apiKey=youtubeKey();
  if(apiKey){
    const official=await youtubeOfficialSearch(q,apiKey);
    if(official.status===200)return cacheYouTubeBody(key,official.body);
    first=official;
  }
  try{
    const results=await yt.keylessYouTubeSearch(q,{timeout:7000});
    return cacheYouTubeBody(key,{results});
  }catch{
    return first||{status:502,body:{error:'youtube_unreachable'}};
  }
}
function serve(req,res){
  let u;
  try{u=new URL(req.url,root)}catch{res.writeHead(400);res.end();return}
  if(u.pathname==='/api/youtube/status'){
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
    jsonResponse(res,200,{configured:true,keyless:!youtubeKey()});return;
  }
  if(u.pathname==='/api/youtube/search'){
    if(req.method!=='GET'){res.writeHead(405);res.end();return}
    const q=(u.searchParams.get('q')||'').trim();
    youtubeSearch(q).then(r=>jsonResponse(res,r.status,r.body),()=>jsonResponse(res,502,{error:'youtube_error'}));
    return;
  }
  if(!['GET','HEAD'].includes(req.method)||!permitted(u,root)){res.writeHead(403);res.end();return}
  const file=path.join(__dirname,'docs',u.pathname==='/'?'index.html':u.pathname.slice(1));
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404);res.end();return}
    const headers={'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    if(range){
      const start=+range[1],end=Math.min(range[2]?+range[2]:data.length-1,data.length-1);
      if(start>end){res.writeHead(416);res.end();return}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+data.length;
      data=data.subarray(start,end+1);
    }
    headers['Content-Length']=data.length;res.writeHead(range?206:200,headers);res.end(data);
  });
}
if(require.main===module)http.createServer(serve).listen(Number(process.env.PORT)||4173,process.env.HOST||'127.0.0.1',()=>console.log('Music server ready'));
module.exports=serve;
