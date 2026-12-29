// Run node tests/build-pages.cjs after editing the catalog or the listening guides.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=path.join(__dirname,'../docs'),base='https://lofimusic.in/';
const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
const write=(file,s)=>fs.writeFileSync(path.join(dir,file),s);
const {catalog,mixes}=vm.runInNewContext(read('catalog.js')+';({catalog,mixes})');
const pages=[
['hindi-songs','Hindi Songs & Bollywood Hits','p2','Listen to Hindi songs online for free, from Arijit Singh’s Kesariya and Tum Hi Ho to Bollywood classics like Lag Jaa Gale and Gulabi Aankhen.','Start with the modern love songs, jump to Kal Ho Naa Ho for the early 2000s, or go straight to Dilbar for a dance break.'],
['punjabi-songs','Punjabi Songs','p10','Play Punjabi songs online with Diljit Dosanjh, AP Dhillon, Shubh and more. Listen to Lover, Excuses and No Love for free.','For a drive, pair With You with Cheques. For a dance floor, start with Proper Patola and follow it with Dil Lutiya.'],
['arijit-singh-songs','Arijit Singh Songs',["ytBddP6PYo2gs","ytElZfdU54Cp8","yt1tsCjcq0G-U","ytdXKrpx6cZQg","ytQ1STE4r4Yww","ytUmqb9KENgmk"],'Listen to Arijit Singh songs online for free. Follow Kesariya and Apna Bana Le with O Maahi, Channa Mereya and Tum Hi Ho.','This six-song set moves from the warmth of a new romance to the ache of a goodbye. Play it in order for a late-night Bollywood session.'],
['party-songs','Party Songs for Dancing','p-mood-party','Build a free party playlist with Hindi, Punjabi and English dance songs. Mix Chammak Challo, Proper Patola and Uptown Funk.','Open the playlist and choose Build a party set to pick languages, crowd size, energy and favourite artists. Share the set link with friends.'],
['road-trip-songs','Road Trip Songs','p-mood-road-trip','Play a road trip playlist of Hindi, Punjabi and English songs, from Tum Se Hi to Wake Me Up and With You.','Queue the mix before you leave. The first stretch mixes pop and Bollywood, then gives everyone a chance to sing along to rock classics. Streaming needs a connection.'],
['lofi-songs','Lofi Songs & Chill Music','p1','Listen to lofi beats and mellow pop online for free. Explore Nujabes, Idealism, Joji and more in the Lofi & Chill playlist.','For a short beat session, start at Feather and follow it with Controlla and Snowfall. Stay for the softer vocals or switch to the study mix for fewer words.'],
['vibe/study','Lofi Study Music',["ytqYcoJpqCha4","ytLkhPi6J5Xg0","ytB1ElJGOfUuc","yt7maJOI3QMu0","yt0kYc55bXJFI","ytghIiUJviN6w","ytOlaTeXX3uH8"],'Study with gentle lofi beats and piano. Aruarian Dance and Snowfall ease into quieter instrumentals for reading or revision.','Start a reading block with the beat-led tracks. When the piano takes over, close your notes and write down what you remember.'],
['vibe/focus','Focus Music for Work',["ytW8VdVY8diqs","ytS0Q4gqBUs7c","ytsfyyHlRQ_c0","ytJuSsvM8B4Jc","ytc56t7upa8Bk","yt18GFDP5bLLs"],'Listen to instrumental focus music by Tycho, Bonobo, Kiasmos and Hans Zimmer. A steady electronic pulse builds into cinematic themes.','Try the first three tracks for repetitive tasks. Cornfield Chase marks the switch to bigger arrangements for the last push.'],
['vibe/sad','Sad Lofi & Heartbreak Songs',["ytB1ElJGOfUuc","ytqnFcVpItds4","ytjJPMnTXl63E","ytNgsWGfUlwJI","ytgJLVTKhTnog","ytQ1STE4r4Yww","ytUmqb9KENgmk"],'Play sad lofi and late-night heartbreak songs. Hear Idealism and Joji alongside Husn, Channa Mereya and Tum Hi Ho.','The mix starts with a quiet instrumental and brings voices in gradually. Jump to Husn if you want to start with the Hindi songs.'],
['vibe/nature','Music for a Quiet Walk',["ytS0Q4gqBUs7c","ytW8VdVY8diqs","ytInyT9Gyoz_o","yt0kYc55bXJFI","yt18GFDP5bLLs","yt7maJOI3QMu0"],'A nature-inspired instrumental playlist for a walk or a window seat. Listen to Kerala, Awake and On the Nature of Daylight.','Kerala and Awake set a walking pace. The strings and piano in the second half suit a slower stretch. These are music tracks without added rain or forest loops.'],
['vibe/chillhop','Chillhop & Mellow Beats',["ythQ5x8pHoIPA","ytqYcoJpqCha4","ytLkhPi6J5Xg0","ytjJPMnTXl63E","ytqnFcVpItds4","ytV0X-SWiDr1g"],'Play chillhop, lofi beats and laid-back vocals by Nujabes, Idealism, Powfu and more. Start with Feather and Aruarian Dance.','Hear two sides of Nujabes back to back. Feather puts the verses first, then Aruarian Dance leaves space for the guitar.'],
['vibe/ambient','Ambient Music & Soft Piano',["ytOlaTeXX3uH8","ytInyT9Gyoz_o","ytghIiUJviN6w","yt0kYc55bXJFI","ytB1ElJGOfUuc"],'Unwind with Brian Eno, Max Richter and Joep Beving. This quiet ambient playlist moves from sustained synths to solo piano and lofi.','Start with An Ending (Ascent) for a spacious sound. Let Solitude bring the room back into focus with a single piano.'],
['vibe/sleep','Soft Music for Sleep',["yt7maJOI3QMu0","ytghIiUJviN6w","yt0kYc55bXJFI","ytB1ElJGOfUuc","ytOlaTeXX3uH8"],'Wind down with Yiruma, Joep Beving and Brian Eno. Play a quiet bedtime sequence of piano, soft beats and ambient music.','Open the player and set the sleep timer. Turn off autoplay to finish with the long, quiet chords of An Ending (Ascent).'],
['vibe/coffee','Coffee Shop Music',["ytC6CeA6vRtW4","ytV0X-SWiDr1g","ythKgl5-lkT8U","ytuzS3WG6__G4","ytL9l8zCOwEII","ytIl7Nv270zNk"],'A coffee shop playlist of acoustic pop, soft R&B and indie songs. Play Coffee, Sunflower, Best Part and cold/mess.','Start with Coffee for a sparse acoustic opening. Best Part and Pink + White bring in a slower groove before the final indie tracks.'],
['vibe/relax','Relaxing Songs & Lofi Beats',["ytqYcoJpqCha4","ytC6CeA6vRtW4","ytPgagPdVM7bk","ytCb6wuzOurPc","ytIGCKGFWJlgw","ytQI8VrXkffcg"],'Relax with soft guitar, lofi and Hindi love songs. Listen to Dreams, Tum Se Hi and Jeena Jeena in a gentle evening mix.','Aruarian Dance opens with guitar before the vocals arrive. Skip to Tum Se Hi for a pair of Hindi favourites.'],
['vibe/vaporwave','Vaporwave Mood & Retro Synths',["ytB1ElJGOfUuc","ytOlaTeXX3uH8","ytW8VdVY8diqs","ytfHI8X4OXluQ","ytH5v3kku4y6Q","ytsfyyHlRQ_c0"],'Explore a vaporwave-inspired mix of hazy instrumentals and retro synth-pop, from Snowfall to Blinding Lights.','This selection borrows the hazy, nostalgic feel of vaporwave. The middle turns brighter with pop vocals before Looped brings the pulse back down.'],
['vibe/gaming','Gaming Music',["ytW8VdVY8diqs","ytsfyyHlRQ_c0","ytpsn_rs_a5O0","ytJRfuAukYTKg","ytcR2XilcGYOo","yt7wtfhZwyrcc","ytPsO6ZnUZI0g"],'Play gaming music that builds from electronic instrumentals to high-energy tracks by Alan Walker, Skrillex and Imagine Dragons.','Try Awake and Looped while exploring. Jump to Titanium and Bangarang for a faster round, then close with Believer and Stronger.'],
['vibe/melancholy','Melancholy Indie Songs',["yt95FyXUHv8hk","ytIl7Nv270zNk","ytsElE_BfQ67s","ytG6Kspj3OO0s","ytyKNxeF4KMsY","ythLQl3WQQoQ0"],'Listen to reflective indie songs and ballads, from Skinny Love and cold/mess to Yellow and Someone Like You.','The first half pairs spare vocals with slow guitar. Linger opens up the sound before the two familiar closing ballads.'],
['vibe/morning','Morning Songs',["ytV0X-SWiDr1g","ytL9l8zCOwEII","yt3K66ntQkJko","ytElZfdU54Cp8","ytdvgZkm1xWPE","ytIcrbM1l_BoI"],'Start the morning with Sunflower, Sofia, Lover and Apna Bana Le. A free playlist of indie pop, Punjabi and Hindi songs.','Ease in with two light indie tracks. By the time Viva la Vida and Wake Me Up arrive, the pace has picked up for the commute.'],
['vibe/synth','Synth & Electronic Music',["ytsfyyHlRQ_c0","ytW8VdVY8diqs","ytpsn_rs_a5O0","ytkOkQ4T5WO9E","ytfHI8X4OXluQ","ytTUVcZfQe-Kw"],'Hear pulsing electronic music and synth-pop, from Kiasmos and Tycho to Alan Walker, The Weeknd and Dua Lipa.','Listen for the shift from the repeating patterns of Looped to the big pop hooks of Blinding Lights and Levitating.'],
['vibe/jazzhop','Jazzhop & Soulful Beats',["ytqYcoJpqCha4","ythQ5x8pHoIPA","ythKgl5-lkT8U","ytuzS3WG6__G4","ytLDY_XyxBu8A"],'Start with the jazz-influenced beats of Nujabes and move into soulful R&B with Daniel Caesar, Frank Ocean and SZA.','Play the two opening tracks for a short jazzhop break, or leave the queue running for a vocal-led second half.']
];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const json=obj=>'<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org',...obj}).replaceAll('<','\\u003c')+'</script>';
const webTitle='Listen to Free Songs Online – Hindi, Punjabi & Lofi Music';
const description='Play Hindi, Bollywood and Punjabi songs online for free. Explore lofi study music, Arijit Singh favourites and party playlists on Lofi Music. No sign-up needed.';
const links=pages.map(([slug,name])=>'<a href="/'+slug+'">'+esc(name)+'</a>');
const nav='<nav aria-label="Explore music">'+links.join('')+'</nav>';
const meta=(slug,title,desc)=>`<title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${base+slug}">
  <meta property="og:url" content="${base+slug}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Lofi Music">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${base}icon512.png">
  <meta name="twitter:card" content="summary">
  <meta name="robots" content="index,follow,max-image-preview:large">`;
const registry={};
for(const [slug,name,spec,desc,note] of [...pages,['about','About Lofi Music',null,'Lofi Music is a free online music player for Hindi, Punjabi, English and lofi songs. Explore playlists, build a party set or import your own audio.','Online tracks play through the embedded YouTube player and need internet. To listen offline, choose Offline music and import audio you own. Your library stays on this device. Clearing browser data removes saved copies.']]){
 const ids=Array.isArray(spec)?spec:spec?mixes.find(m=>m.id===spec).ids:[];
 const tracks=ids.map(id=>catalog.find(t=>t.id===id));
 const key=Array.isArray(spec)?'p-mood-guide-'+slug.split('/').pop():spec;
 if(Array.isArray(spec))registry[key]={id:key,name,kind:'Playlist',description:desc,ids};
 const title=spec?name+' – Listen Free Online | Lofi Music':name;
 const playlist=spec?json({'@type':'MusicPlaylist',name,url:base+slug,description:desc,numTracks:tracks.length,track:tracks.map(t=>({'@type':'MusicRecording',name:t.name,byArtist:{'@type':'MusicGroup',name:t.artist}}))}):'';
 const crumbs=json({'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Lofi Music',item:base},{'@type':'ListItem',position:2,name,item:base+slug}]});
 const rows=tracks.map(t=>`<li><a href="/#${t.id}"><img loading="lazy" width="80" height="45" alt="" src="${t.image}"><span><b>${esc(t.name)}</b><small>${esc(t.artist)}</small></span><time>${Math.floor(t.duration/60)}:${String(t.duration%60).padStart(2,'0')}</time></a></li>`).join('\n');
 write(slug+'.html',`<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  ${meta(slug,title,desc)}
  <link rel="icon" href="/icon192.png"><link rel="stylesheet" href="/listen.css">
  ${crumbs}${playlist}
</head><body><main>
<header><a href="/"><img src="/icon192.png" width="35" height="35" alt="">Lofi Music</a><a href="/#search">Search songs</a></header>
<section><small>${spec?tracks.length+' SONGS  ·  '+Math.round(tracks.reduce((n,t)=>n+t.duration,0)/60)+' MIN':'LOFIMUSIC.IN'}</small>
<h1>${esc(name)}</h1><p>${esc(desc)}</p>
<a class="open" href="/${spec?'#'+key:''}">${spec?'Open playlist':'Open Lofi Music'}</a></section>
<p>${esc(note)}</p>
${spec?'<ol>'+rows+'</ol>':'<h2>Listening together</h2><p>The online count uses temporary random IDs to estimate active listening sessions. Song titles are not sent to the counter. You can find Android and Windows downloads under Install App in the web player.</p>'}
<h2>Explore more music</h2>${nav.replace(links[pages.findIndex(p=>p[0]===slug)]||'','')}
</main></body></html>\n`);
}
write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+['','about',...pages.map(p=>p[0])].map(s=>'  <url><loc>'+base+s+'</loc></url>').join('\n')+'\n</urlset>\n');
write('robots.txt','User-agent: *\nAllow: /\nSitemap: '+base+'sitemap.xml\n');
const intro='<section class="exploreMusic"><h2>Listen to free songs online</h2><p>'+esc(description)+'</p>'+nav+'<a href="/about">About Lofi Music</a></section>';
let html=read('index.html').replace(/  <meta name="description"[^>]*>\n/,'').replace(/  <title>[\s\S]*?  <link rel="icon"/,'  '+meta('',webTitle,description)+'\n  '+json({'@type':'WebSite',name:'Lofi Music',url:base,description})+'\n  <meta name="apple-mobile-web-app-title" content="Lofi Music">\n  <link rel="icon"').replace(/<main id="main">[\s\S]*?<\/main>/,'<main id="main"><h1>Lofi Music</h1>'+intro+'</main>');
write('index.html',html);
let app=read('app.js').replace(/\/\/ Generated listening guides[\s\S]*?function collection\(id\)\{/, 'function collection(id){');
app=app.replace('function collection(id){','// Generated listening guides — see tests/build-pages.cjs\nconst guides='+JSON.stringify(registry)+';\nfunction collection(id){');
if(!app.includes('const guide=guides[id]'))app=app.replace("  if(id.startsWith('p-mood-set-')){",`  const guide=guides[id];
  if(guide?.ids){
    const ids=guide.ids.filter(key=>isSong(key)&&!state.hidden.includes(key));
    return {...guide,ids,image:track(ids[0])?.image||''};
  }
  if(id.startsWith('p-mood-set-')){`);
if(!app.includes('const exploreMusic='))app=app.replace('function home(ranked=recs()){',`const exploreMusic=document.querySelector('.exploreMusic')?.outerHTML||'';
function home(ranked=recs()){`).replace("daily.map(x=>x.id),'daily');","daily.map(x=>x.id),'daily')+(!nativePlayer&&!offline()?exploreMusic:'');");
write('app.js',app);
const routes=['about',...pages.map(p=>p[0])];
let sw=read('sw.js').replace(/const guidePaths=.*\n/,'').replace("const scope=new URL", "const guidePaths="+JSON.stringify(routes)+";\nconst scope=new URL");
if(!sw.includes('guidePaths.includes'))sw=sw.replace("  if(!/^https?:",`  if(req.method==='GET'&&url.origin===scope.origin&&url.pathname.startsWith(scope.pathname)){
    const path=url.pathname.slice(scope.pathname.length);
    if(['robots.txt','sitemap.xml','listen.css'].includes(path)||guidePaths.includes(path.replace(/\\.html$/,'')))return;
  }
  if(!/^https?:`);
write('sw.js',sw.replace('2.6.0','2.7.0'));
