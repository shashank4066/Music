// Only Music's packaged assets can be requested. No remote ad or analytics origins.
const files=['index.html','style.css','app.js','catalog.js','icons.js','synth.js','art.webp','sans.woff2','manifest.webmanifest','icon192.png','icon180.png','icon512.png','story0.mp3','story1.mp3','story2.mp3','story3.mp3','NOTICE.txt','policy.js','sw.js'];
function permitted(url,scope){
  if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return false;
  const asset=url.pathname.slice(scope.pathname.length);
  if(!files.includes(asset||'index.html'))return false;
  return !Array.from(url.searchParams.keys()).some(k=>/^(ad|ads|adtag|adsystem|tracker|tracking|gclid|fbclid|utm_.*)$/i.test(k));
}
if(typeof module!=='undefined')module.exports={files,permitted};

