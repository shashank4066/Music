// Small local vocabulary for prompted mixes. No prompts leave the device.
function promptedMix(input,tracks,prefs){
  const q=input.toLowerCase(),keywords=q.match(/[a-z0-9]+/g)||[];
  const calm=/calm|mellow|quiet|chill|slow|relax|read|study|focus|sleep|rain|soft|morning/.test(q);
  const lively=/dance|party|workout|gym|running|run |upbeat|fast|energetic|energy/.test(q);
  const night=/night|drive|road|dark/.test(q);
  const bpm=Number(q.match(/(\d+)\s*bpm/)?.[1]);
  const count=Math.min(32,Math.max(1,Number(q.match(/\b(\d{1,2})\b(?!\s*bpm)(?:\s+[a-z-]+){0,5}\s+(?:tracks|songs)\b/)?.[1]||12)));
  const pool=recommend(tracks,prefs).map(id=>tracks.find(t=>t.id===id));
  function score(t){
    const tempo=t.bpm||95;
    let value=(q.includes(t.artist.toLowerCase())?40:0)+(q.includes(t.genre.toLowerCase())?25:0);
    if(calm)value+=(114-tempo)/3;
    if(lively)value+=(tempo-89)/3;
    if(night&&['Electronic','R&B','Hip-Hop'].includes(t.genre))value+=8;
    if(bpm)value-=Math.abs(bpm-tempo)/2;
    if(/new|discover|unheard/.test(q)&&!prefs.plays[t.id])value+=12;
    if(/favou?rite|liked/.test(q)&&prefs.likes.includes(t.id))value+=20;
    const words=(t.name+' '+t.artist+' '+t.album).toLowerCase().split(/\s+/);
    return value+keywords.filter(k=>k.length>=4&&words.includes(k)).length*4;
  }
  return pool.sort((a,b)=>score(b)-score(a)).slice(0,count).map(t=>t.id);
}
const albums=[
  ['Eli Vale','After Hours','Neon Heart','Low Light','Electronic',108,'#922433'],
  ['Ayla Rose','Bloom','Daylight','Mango Season','Indie',97,'#226a81'],
  ['Kairo','Elevate','On My Way','Gold Line','Hip-Hop',87,'#ab6d13'],
  ['Luna Rey','Sugar Rush','Bubblegum','In My Orbit','Pop',119,'#ac5876'],
  ['The Wild Echo','Stereo Dreams','Overdrive','Far Away','Rock',125,'#6c3196'],
  ['Mia June','Slow Sundays','By the Window','Coffee for Two','Lo-Fi',79,'#78552e'],
  ['Arin Rao','Raatein','Chaand','Khwaab','Indie',90,'#142e92'],
  ['Sol Bay','Orange Skies','Golden Hour','Keep Driving','Dance',115,'#b64c28'],
  ['Northbound','Midnight Drive','Nightfall','Last Exit','Electronic',110,'#184778'],
  ['Iris Lake','Underwater','Drift','In The Deep','Ambient',73,'#613c97'],
  ['Theo Lane','Letters','Slow Dance','Quiet Streets','Acoustic',82,'#565656'],
  ['Polar Light','Altitude','Higher Ground','Snowfall','Ambient',70,'#256065'],
  ['Flora West','Wildflower','Petals','My Garden','Pop',112,'#ac461b'],
  ['Nia Blue','Velvet','Closer','Replay','R&B',88,'#792051'],
  ['Field Notes','Pastures','A New Morning','April Rain','Acoustic',81,'#736836'],
  ['Signal Club','Live at Sunset','Into The Crowd','One More Night','Dance',126,'#a1320e']
].map(([artist,name,first,second,genre,bpm,color],art)=>({id:'a'+art,art,artist,name,first,second,genre,bpm,color}));
const catalog=albums.flatMap(a=>[a.first,a.second].map((name,j)=>{
  const seed=a.art*2+j+1,bpm=a.bpm+j*4,bars=40+4*(seed%4);
  return {id:'t'+seed,name,album:a.name,artist:a.artist,genre:a.genre,bpm,bars,seed,art:a.art,type:'Music',duration:bars*240/bpm};
}));
const spoken=[
 ['The Space Between Notes','Inside the Mix',5,35.4],
 ['How a Beat Swings','Inside the Mix',5,32.2],
 ['Chapter 1 • The Harbor','The Last Ferry',11,32.5],
 ['Chapter 2 • Brass Clocks','The Last Ferry',11,36]
].map(([name,album,art,duration],i)=>({name,album,art,duration,id:'s'+i,artist:i<2?'Studio Notes':'Music Stories',type:i<2?'Podcasts':'Audiobooks',genre:i<2?'Podcasts':'Audiobooks',file:'story'+i+'.mp3'}));
const mixes=[
 ['Night Drive',8,[17,1,7,15,28,3,18,2,20,4]],
 ['Indie Chill',1,[3,13,4,14,11,22,28,30,12,21]],
 ['Top Hits',3,[7,1,5,27,15,8,25,2,31,3,26]],
 ['Deep Focus',11,[23,19,11,29,24,20,30,12,22]],
 ['lofi beats',5,[11,12,6,27,22,29,19,13,5,28]],
 ['Rock Classics',4,[9,10,21,3,16,32,15,14]],
 ['Sunset Vibes',7,[15,4,28,16,25,13,30,21]],
 ['Dance Party',15,[31,32,16,8,7,2,26,15,1]],
 ['R&B Mix',13,[27,6,28,3,14,12,4,5]],
 ['Acoustic Morning',14,[29,21,30,13,22,11,23,12]],
 ['Rap Rotation',2,[5,28,6,27,2,1,11]],
 ['Pop Rising',12,[25,7,26,15,8,4,27,3,32]]
].map(([name,art,list],i)=>({id:'p'+i,name,art,kind:'Playlist',ids:list.map(n=>'t'+n)}));
const daily=[0,1,2,3,4,6,13,5].map((art,i)=>({name:'Daily Mix '+(i+1),art,id:'d'+i,kind:'Playlist',stripe:['#5df5d5','#ff9bb3','#ffdc51','#82ebff','#dda2ff','#fe9c57','#87f399','#84bdfb'][i]}));
const genres=[...new Set(catalog.map(t=>t.genre))];
const values=arr=>[...new Set(arr)];
const exclude=(arr,id)=>arr.filter(i=>i!==id);
const toggleIn=(arr,id)=>arr.includes(id)?exclude(arr,id):[id,...arr];
const shuffled=list=>{
  const a=[...list];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
};
// Visible and local signals only. A rotating, deterministic tie-break keeps the feed stable for the day.
function recommend(tracks,prefs,anchor,offset=0,period=1){
  const genre={},artist={};
  function signal(t,n){
    if(!t)return;
    genre[t.genre]=(genre[t.genre]||0)+n;
    artist[t.artist]=(artist[t.artist]||0)+n;
  }
  const byId=new Map(tracks.map(t=>[t.id,t]));
  for(const id of prefs.likes)signal(byId.get(id),3);
  for(const [id,count] of Object.entries(prefs.plays))signal(byId.get(id),Math.min(4,count*.8));
  for(const id of prefs.hidden)signal(byId.get(id),-3);
  const day=Math.floor(Date.now()/(86400000*period));
  function score(t){
    const affinity=anchor ? (anchor.artist===t.artist?13:0)+(anchor.genre===t.genre?10:0)+Math.max(0,4-Math.abs((anchor.bpm||90)-(t.bpm||90))/6) : 0;
    return affinity+Math.min(7,genre[t.genre]||0)+Math.min(6,artist[t.artist]||0)+(prefs.saved.includes('r'+t.art)?2:0)
      -(prefs.recent.slice(0,4).includes(t.id)?2:0)+Math.sin((day+7*offset+1)*(t.seed||t.name.length)) * 2;
  }
  return tracks.filter(t=>t.type==='Music'&&!prefs.hidden.includes(t.id)&&t.id!==anchor?.id)
    .map(t=>[t.id,score(t)]).sort((a,b)=>b[1]-a[1]).map(pair=>pair[0]);
}
