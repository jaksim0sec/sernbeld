// Synthesized combat sounds. No sample files; every voice is short, softly
// limited and freed when it ends. scene(ctx,out) is separate from playback so
// the same recipes can be rendered and measured offline.
const vary=(x,r=.06)=>x*(1+(Math.random()*2-1)*r);
export function combatVoices(ctx,out){
 let noiseBuffer;
 function noise(){
  if(!noiseBuffer){
   noiseBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
   const d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
  const n=ctx.createBufferSource();n.buffer=noiseBuffer;n.loop=true;return n;
 }
 function envelope(at,peak,attack,length){
  const g=ctx.createGain();g.gain.setValueAtTime(.0001,at);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),at+attack);g.gain.exponentialRampToValueAtTime(.0001,at+length);
  return g;
 }
 // offset lets a noise voice start anywhere so repeats never sound identical.
 function run(source,nodes,at,length,offset){
  let last=source;for(const n of nodes)last=last.connect(n);
  last.connect(out);offset===undefined?source.start(at):source.start(at,offset);source.stop(at+length+.02);
  source.onended=()=>{source.disconnect();for(const n of nodes)n.disconnect();};
 }
 function tone(at,{from,to=from,length,peak,type='sine',attack=.002}){
  const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(from,at);
  if(to!==from)o.frequency.exponentialRampToValueAtTime(to,at+length*.8);
  run(o,[envelope(at,peak,attack,length)],at,length);
 }
 function burst(at,{kind='bandpass',from,to=from,q=.8,length,peak,attack=.002}){
  const f=ctx.createBiquadFilter();f.type=kind;f.Q.value=q;f.frequency.setValueAtTime(from,at);
  if(to!==from)f.frequency.exponentialRampToValueAtTime(to,at+length*.7);
  run(noise(),[f,envelope(at,peak,attack,length)],at,length,Math.random()*.9);
 }
 const knock=(at,base,k)=>{for(const [r,p,l] of [[1,.42,.2],[2.71,.3,.12],[4.6,.14,.07]])tone(at,{from:base*r,to:base*r*.94,length:l,peak:p*k,type:'triangle'});};
 const ring=(at,base,k)=>{for(const [r,p,l] of [[1,.17,.34],[1.51,.13,.27],[2.37,.08,.2]])tone(at,{from:base*r,length:l,peak:p*k});};
 return {
  swing(at,weapon,heavy=false){
   if(weapon==='bow'){tone(at,{from:vary(235),to:150,length:.18,peak:.26,type:'triangle'});burst(at,{from:2600,to:900,length:.14,peak:.5});return;}
   if(weapon==='wand'){tone(at,{from:vary(340),to:880,length:.24,peak:.17,attack:.03});burst(at,{from:900,to:3200,q:1.4,length:.26,peak:.5,attack:.04});return;}
   if(weapon==='hwando'){burst(at,{from:vary(900),to:3400,q:1.3,length:.2,peak:.95,attack:.05});tone(at+.03,{from:vary(2900,.03),to:2500,length:.22,peak:.05,attack:.03});return;}
   const large=weapon==='greatsword'||heavy;
   burst(at,{from:vary(large?330:620),to:large?1050:1900,q:1,length:large?.36:.24,peak:large?1.15:.85,attack:large?.08:.045});
  },
  // The crack, the weight under it and the air it leaves behind.
  shot(at,k=1){
   burst(at,{kind:'highpass',from:2600,length:.05,peak:2.2*k,attack:.001});burst(at,{from:vary(1500),to:260,q:.5,length:.26,peak:3*k,attack:.001});
   tone(at,{from:vary(190),to:46,length:.34,peak:.95*k,type:'triangle',attack:.001});tone(at,{from:vary(96),to:38,length:.5,peak:.6*k,attack:.002});
   burst(at+.05,{from:620,to:170,q:.4,length:.95,peak:.75*k,attack:.03});
  },
  match(at){burst(at,{from:5200,to:2600,q:.8,length:.12,peak:.5,attack:.01});tone(at,{from:vary(1250),length:.03,peak:.2,type:'square'});},
  unsheathe(at){for(const [f,p,l] of [[3300,.07,.5],[4720,.045,.42],[6400,.02,.3]])tone(at+.02,{from:vary(f,.02),to:f*1.03,length:l,peak:p,attack:.05});burst(at,{kind:'highpass',from:3000,to:6200,length:.17,peak:.5,attack:.05});},
  sheathe(at){burst(at,{from:2200,to:1300,q:1.2,length:.1,peak:.4,attack:.03});knock(at+.07,vary(980,.03),.55);tone(at+.07,{from:vary(3900,.02),length:.12,peak:.06,attack:.001});},
  ram(at){knock(at,vary(300),.4);burst(at,{from:900,to:420,length:.07,peak:.4});tone(at,{from:vary(1900),length:.08,peak:.035,type:'triangle'});},
  pour(at){burst(at,{from:4200,to:5400,q:1.6,length:.26,peak:.2,attack:.05});},
  breath(at){burst(at,{from:1100,to:700,q:.7,length:.34,peak:.32,attack:.09});},
  impact(at,{weapon,wood,magic,reaction}){
   const strong={hit:0,heavy:.5,blast:1,fatal:1}[reaction]??0,k=.8+.35*strong;
   if(magic){
    tone(at,{from:vary(720),to:190,length:.3,peak:.34*k});tone(at+.01,{from:vary(1440),to:620,length:.22,peak:.17*k,type:'triangle'});
    burst(at,{from:3600,to:700,length:.24,peak:.6*k});
   }else if(weapon==='bow'){knock(at,vary(390),.7*k);burst(at,{from:1900,to:700,length:.1,peak:.8*k});}
   else if(weapon==='none'){burst(at,{from:760,to:340,q:.6,length:.13,peak:1.3*k});}
   else{
    const large=weapon==='greatsword';
    if(wood)knock(at,vary(large?270:430),(large?1.05:.8)*k);
    else{ring(at,vary(large?1150:2050),k);burst(at,{kind:'highpass',from:3800,length:.1,peak:.42*k});}
    burst(at,{from:large?900:1700,to:large?380:700,length:large?.18:.12,peak:(large?1.2:.9)*k});
   }
   // Body weight under every contact. It stays above 200 Hz long enough to be
   // audible on a phone speaker before it sinks.
   tone(at,{from:vary(weapon==='greatsword'||magic?270:320),to:82,length:.15+.14*strong,peak:.26+.12*strong,type:'triangle'});
   if(strong===1)burst(at+.015,{from:480,to:210,q:.6,length:.4,peak:1});
  },
  fall(at,k=.7){tone(at,{from:240,to:70,length:.16+.1*k,peak:.14+.2*k,type:'triangle'});burst(at,{from:620,to:240,q:.6,length:.2+.12*k,peak:.4+.8*k});},
  // A blow thrown back: two edges ringing, or a bright knock for bare hands.
  // soft: caught by a guard, short and dull beside a true parry.
  parry(at,{weapon='sword',soft=false}={}){
   if(soft){knock(at,vary(weapon==='none'?430:760),.7);tone(at,{from:vary(1720,.05),length:.13,peak:.09,attack:.001});burst(at,{from:1500,to:600,length:.07,peak:.5});return;}
   if(weapon==='none')knock(at,vary(620),1);else for(const [f,p,l] of [[2350,.2,.62],[3120,.14,.5],[4410,.08,.36]])tone(at,{from:vary(f,.02),length:l,peak:p,attack:.001});
   burst(at,{kind:'highpass',from:4200,length:.09,peak:.7});tone(at,{from:360,to:120,length:.18,peak:.36,type:'triangle'});
  },
  // Full momentum: a breath drawn in, then a wide warm release.
  surge(at){
   burst(at,{from:260,to:1500,q:.7,length:.34,peak:.8,attack:.24});
   for(const [f,p] of [[196,.24],[294,.17],[392,.13],[588,.07]])tone(at+.22,{from:f,length:.55,peak:p,attack:.02,type:'triangle'});
   burst(at+.22,{from:900,to:240,q:.6,length:.5,peak:1.2});
  },
  toss(at){burst(at,{from:420,to:1500,q:.9,length:.24,peak:.6,attack:.03});},
  evade(at){
   burst(at,{from:700,to:3400,q:1.1,length:.3,peak:.95,attack:.05});
   tone(at+.03,{from:1175,length:.5,peak:.15,attack:.006});tone(at+.09,{from:1762,length:.46,peak:.1,attack:.006});
  }
 };
}
export function createCombatAudio(camera,{enabled=true}={}){
 let ctx,master,voices=0;
 function unlock(){
  if(!enabled)return;
  const Context=globalThis.AudioContext;if(!Context)return;
  try{
   if(!ctx){
    ctx=new Context();const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-14;limit.ratio.value=8;limit.attack.value=.002;limit.release.value=.12;
    master=ctx.createGain();master.gain.value=.55;master.connect(limit).connect(ctx.destination);
   }
   if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  }catch{ctx=null;}
 }
 // Distance and stereo position from the camera; one small bus per event.
 function play(name,point,...args){
  const delay=name==='fall'?args.shift():0;
  if(!enabled||ctx?.state!=='running'||voices>=10)return;
  const e=camera.matrixWorldInverse.elements,x=e[0]*point.x+e[4]*point.y+e[8]*point.z+e[12],y=e[1]*point.x+e[5]*point.y+e[9]*point.z+e[13],z=e[2]*point.x+e[6]*point.y+e[10]*point.z+e[14];
  const distance=Math.hypot(x,y,z);if(distance>(name==='shot'?90:32))return;
  const bus=ctx.createGain(),pan=ctx.createStereoPanner();
  bus.gain.value=1/(1+Math.max(0,distance-5)*(name==='shot'?.05:.16));pan.pan.value=Math.max(-.7,Math.min(.7,x/Math.max(3,distance)));
  bus.connect(pan).connect(master);voices++;
  combatVoices(ctx,bus)[name](ctx.currentTime+.002+delay,...args);
  setTimeout(()=>{voices--;bus.disconnect();pan.disconnect();},(delay+(name==='shot'?1.2:.8))*1000);
 }
 return {unlock,play,get enabled(){return enabled;},set enabled(v){enabled=!!v;if(v)unlock();else ctx?.suspend();}};
}
