// Optional self-hosted Node backend, with a restrictive asset allowlist and ad request filter.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {permitted}=require('./docs/policy.js');
const root=new URL('http://localhost/');
const mime={'.html':'text/html; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
function serve(req,res){
  let u;
  try{u=new URL(req.url,root)}catch{res.writeHead(400);res.end();return}
  if(!['GET','HEAD'].includes(req.method)||!permitted(u,root)){res.writeHead(403);res.end();return}
  const file=path.join(__dirname,'docs',u.pathname==='/'?'index.html':u.pathname.slice(1));
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404);res.end();return}
    const headers={'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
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

