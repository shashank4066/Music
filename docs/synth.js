// Render complete original instrumental demos locally. No audio or sample API is needed.
function compose(track) {
  const rate=22050, beat=60/track.bpm, step=beat/4, seed=track.seed;
  const n=Math.floor(track.duration*rate), wave=new Float32Array(n);
  let state=seed*389+27;
  function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  const table=Float32Array.from({length:8192},(_,i)=>Math.sin(i*Math.PI/4096));
  const sin=phase=>table[(phase*8192|0)&8191];
  const hz=key=>440*Math.pow(2,(key-69)/12);
  const root=45+[0,2,5,3,7,8,4][seed%7];
  const patterns=[[0,5,3,6],[0,3,5,4],[5,6,0,2],[0,2,6,3],[0,4,3,5],[3,0,5,6]];
  const scale=[0,2,3,5,7,8,10];
  const midi=d=>root+scale[d%7]+12*Math.floor(d/7);
  const chords=patterns[(seed*7+1)%6];
  const soft=['Ambient','Acoustic','Lo-Fi'].includes(track.genre);
  const club=['Dance','Electronic','Pop'].includes(track.genre);
  function tone(time,key,length,amp,kind){
    const start=Math.floor(time*rate), freq=hz(key)/rate, end=Math.min(n-start,Math.floor(length*rate));
    const attack=1/(rate*(kind===0?.12:.009));
    for(let j=0;j<end;j++){
      const p=j*freq, u=j/end, a=Math.min(1,j*attack)*(1-u);
      const out=kind===0 ? (sin(p)+sin(p*1.003)*.55+sin(p*1.997)*.22)*a :
        kind===1 ? (sin(p)+.24*sin(2*p)+.09*sin(3*p))*a :
        (sin(p+.064*(1-u)*sin(p*(seed%3+1)))+.27*sin(2.005*p)+.11*sin(3.01*p))*a*(1-u)*(1-u);
      wave[start+j]+=amp*out;
    }
  }
  function drum(time,type,amp){
    const start=Math.floor(time*rate), end=Math.min(n-start,Math.floor(rate*[.32,.16,.065][type]));
    let last=0;
    for(let j=0;j<end;j++){
      const t=j/rate, z=random()*2-1, v=1-j/end;
      wave[start+j]+=amp*v*v*(type===0?sin(49*t+2*(1-Math.exp(-t*45))):type===1?z*.65+sin(184*t)*.35:(z-last)*v);
      last=z;
    }
  }
  const motif=Array.from({length:8},()=>Math.floor(random()*6));
  for(let bar=0;bar<track.bars;bar++){
    const at=bar*beat*4, degree=chords[bar%4], section=Math.floor(bar/4);
    for(const d of [0,2,4,6]) tone(at+random()*.038,midi(degree+d),5.1*beat,.068,0);
    if(section%4!==3 || bar%4>1) {
      tone(at,midi(degree)-12,2.54*beat,.22,1);
      tone(at+beat*(club?2.5:2),midi(degree)-12+(bar%4===3?7:0),1.6*beat,.17,1);
    }
    for(let j=0;j<8;j++){
      const t=at+j*2*step+((j%2&&!club)?.026:0);
      const d=motif[(j+bar%2*3)%8]+(section%3===2?2:0);
      if(j===0 || ((j+seed)%3!==0 && random()>(soft?.56:.26)))
        tone(t,midi(degree+d)+12,beat*(soft?2.8:1.52),.115+random()*.048,2);
      if((bar>1 || club)&&section%4!==3){
        if(j===0 || j===4 || (club&&j%2===0) || (j===7&&bar%2===1))drum(t,0,soft?.19:.42);
        if(j===2 || j===6)drum(t,1,soft?.054:.145);
        if(j%2||!soft)drum(t,2,random()*.042+.016);
      }
    }
  }
  const buf=new ArrayBuffer(44+2*n), v=new DataView(buf);
  function word(i,s){for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))}
  word(0,'RIFF');v.setUint32(4,36+n*2,true);word(8,'WAVEfmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  word(36,'data');v.setUint32(40,n*2,true);
  const delay=Math.floor(beat*.75*rate);
  for(let i=0;i<n;i++){
    if(i>delay)wave[i]+=wave[i-delay]*.19;
    const x=wave[i]*1.72*Math.min(1,(n-i)/(rate*2),i/200);
    v.setInt16(44+2*i,Math.round(32000*x/(1+Math.abs(x)*.63)),true);
  }
  return new Blob([buf],{type:'audio/wav'});
}
