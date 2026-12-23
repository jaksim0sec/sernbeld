// A thrown body. The arena owns where it flies; this owns how it flies.
//
// The trunk turns as one piece, timed so that it comes down on its back. Every
// joint is an angle about the rig's own axis, within the rig's own limits, on a
// spring: it lags behind a blow, whips at the landing and comes to rest. Knees
// and elbows therefore only ever bend the way they can, and nothing pushes back
// and forth against the floor. Presentation only.
const G=18,H=1/120,DEG=Math.PI/180;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
// joint, axis, springiness (Hz), damping. Positive spine angles arch backwards,
// positive arm and thigh angles lift forwards, positive elbows and knees fold.
const JOINTS=[['waist',0,3.4,.75],['waist',1,3.4,.8],['ribcage',0,3.4,.75],['ribcage',1,3.4,.8],['neck',0,3,.6],['neck',1,3,.7],['head',0,2.6,.7],['head',1,3,.6],
 ...['left','right'].flatMap(s=>[['upper_arm_'+s,0,1.7,.5],['upper_arm_'+s,1,1.7,.5],['forearm_'+s,0,2,.55],['hand_'+s,0,2.4,.5],['hand_'+s,1,1.8,.8],['hand_'+s,2,1.8,.8],['thigh_'+s,0,2,.6],['thigh_'+s,1,2.2,.7],['shin_'+s,0,1.9,.55],['foot_'+s,0,2.6,.6]])];
const AT=Object.fromEntries(JOINTS.map(([b,k],i)=>[b+k,i])),N=JOINTS.length;
// Folded round the blow; stretched out in flight; ready to land; lying.
const spread=(spine,neck,arms,legs)=>{const o=new Float64Array(N),put=(k,v)=>{o[AT[k]]=v;};put('waist0',spine[0]);put('ribcage0',spine[1]);put('neck0',neck);put('head1',neck*.8);
 for(const [i,s] of ['left','right'].entries()){const a=arms[i],l=legs[i];put('upper_arm_'+s+'0',a[0]);put('upper_arm_'+s+'1',a[1]);put('forearm_'+s+'0',a[2]);put('hand_'+s+'0',a[3]??8);put('thigh_'+s+'0',l[0]);put('thigh_'+s+'1',l[1]);put('shin_'+s+'0',l[2]);put('foot_'+s+'0',l[3]??-12);}return o;};
const FOLD=spread([-14,-12],-14,[[52,26,30],[46,30,38]],[[38,8,30],[26,10,44]]),
 LONG=spread([9,8],8,[[66,58,24],[52,66,32]],[[22,10,34],[8,13,52]]),
 BRACE=spread([-6,-7],-18,[[22,56,34],[16,60,28]],[[34,10,44],[24,13,58]]),
 LIE=spread([-1,-2],-3,[[-14,46,6,0],[-13,55,12,0]],[[6,9,10],[17,14,34]]);
// Lying, the wrists turn over so that a held weapon rests flat on the ground.
const TURN=new Float64Array(N);for(const s of ['left','right']){TURN[AT['hand_'+s+'1']]=28;TURN[AT['hand_'+s+'2']]=s==='left'?50:-50;}
// The same poses with left and right exchanged.
const swap=JOINTS.map(([b,k])=>AT[(b.endsWith('_left')?b.slice(0,-4)+'right':b.endsWith('_right')?b.slice(0,-5)+'left':b)+k]);
// Contact points of the trunk: joint and the flesh around it.
const TRUNK=[['upper_arm_left',.082],['upper_arm_right',.082],['thigh_left',.105],['thigh_right',.105],['ribcage',.11],['head',.095]];
export function createTumble(T,actor,ground,{impact=()=>{},random=Math.random,mass=1}={}){
 const B=actor.B,group=actor.group,size=()=>group.scale.y,limits=new Map(actor.data.bones.map(b=>[b.id,b.axes]));
 const low=JOINTS.map(([b,k])=>limits.get(b)[k].min),high=JOINTS.map(([b,k])=>limits.get(b)[k].max);
 const angle=new Float64Array(N),speed=new Float64Array(N),goal=new Float64Array(N),prop=new Float64Array(N);
 const axes=JOINTS.map(([b,k])=>new T.Vector3(...limits.get(b)[k].d)),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ'),v=new T.Vector3(),w=new T.Vector3();
 let yaw=0,pitch=0,from=0,to=90,roll=0,spin=0,whirl=0,time=0,span=1,topple=false,flying=false,landed=0,owed=0,age=0,hop=0,rise=0,hops=0,rock=0,rockSpeed=0,root=[0,0,0],lift=0,fall=0,lazy=1,uneven=null,drift=0,mirror=false;
 const kick=(name,amount)=>{speed[AT[name]]+=amount;};
 // velocity: the arena's. heading: where the body looked when it was struck.
 function strike(velocity,{heading=yaw,height=lift}={}){
  const [vx,vy,vz]=velocity,flat=Math.hypot(vx,vz),again=age>0,flight=(vy+Math.sqrt(Math.max(0,vy*vy+2*G*Math.max(0,height))))/G;
  if(!again)yaw=heading;
  lift=height;from=pitch;time=0;landed=0;flying=true;hop=rise=hops=0;
  // A heavy body that hardly leaves the ground falls over like a tree.
  topple=!again&&(mass>=2||flight<.2);span=topple?.52+.16*Math.sqrt(size()):Math.max(.12,flight);
  to=pitch>200?450:90;if(!topple&&span>1.05&&pitch<120)to=450;
  const lean=random()<.5?-1:1,force=clamp(Math.hypot(flat,vy)/8,.2,1.3)/Math.sqrt(mass);
  // Leaves its line a little and finds it again by the time it lands.
  mirror=lean<0;spin=lean*(8+14*random())*force;whirl=lean*(10+16*random())*force;fall=0;
  // Flung limbs stay behind: arms and legs reach back to where the blow came from.
  kick('neck0',-240*force);kick('head1',-170*force);kick('waist0',-150*force);kick('ribcage0',-130*force);kick('ribcage1',lean*120*force);
  for(const [i,s] of ['left','right'].entries()){const k=force*(1+(i?1:-1)*lean*.22);
   kick('upper_arm_'+s+'0',330*k);kick('upper_arm_'+s+'1',210*k);kick('forearm_'+s+'0',-60*k);kick('thigh_'+s+'0',260*k);kick('shin_'+s+'0',130*k);kick('hand_'+s+'0',-160*k);}
  lazy=mix(.85,1.15,random());
 }
 function land(hit){
  landed=1e-6;flying=false;prop.fill(-180);pitch=to%360;from=to=pitch;const f=clamp(hit/6,.25,1.25)/Math.sqrt(mass);
  impact(hit,[root[0],root[1],root[2]]);
  rise=clamp(hit*.27,.3,2.05)/Math.sqrt(mass);hop=1e-4;hops=0;rockSpeed+=95*f;
  // The back stops, the rest does not.
  kick('neck0',190*f);kick('head1',120*f);kick('waist0',90*f);kick('ribcage0',70*f);
  for(const [i,s] of ['left','right'].entries()){const k=f*(i?1.15:.85);kick('thigh_'+s+'0',300*k);kick('shin_'+s+'0',-150*k);kick('upper_arm_'+s+'0',240*k);kick('upper_arm_'+s+'1',150*k);kick('forearm_'+s+'0',140*k);kick('foot_'+s+'0',150*k);}
 }
 function substep(airborne){
  age+=H;time+=H;
  if(flying){
   const u=clamp(time/span);
   pitch=mix(from,to,topple?Math.pow(u,1.9):u<.12?u*u/.24*1.06:Math.min(1,(u-.06)*1.0638));
   // Folded first, then long, then gathered for the ground.
   const open=smooth((time-.05)/.2),ready=smooth((u-.55)/.4);
   for(let i=0;i<N;i++){const j=mirror?swap[i]:i;goal[i]=mix(mix(FOLD[j],LONG[j],open),BRACE[j],ready);}
   if(topple){const k=smooth(u*1.4);for(let i=0;i<N;i++)goal[i]=mix(FOLD[i]*.5,BRACE[i],k)*(JOINTS[i][0].startsWith('thigh')||JOINTS[i][0].startsWith('shin')?mix(.35,1,ready):1);}
   roll=spin*Math.sin(Math.PI*u)*lazy;drift=whirl*Math.sin(Math.PI*u);
   if(u>=1&&(topple||!airborne)||!topple&&!airborne&&time>.05)land(topple?3.4*Math.sqrt(size()):Math.max(2.2,fall));
  }else{
   landed+=H;for(let i=0;i<N;i++)goal[i]=Math.max(LIE[mirror?swap[i]:i]+TURN[i],prop[i]);
   if(hop>0||rise>0){rise-=G*H;hop+=rise*H;if(hop<=0){hop=0;const back=-rise*.34;if(++hops<3&&back>.32){rise=back;hop=1e-5;impact(back*2.2,[root[0],root[1],root[2]]);for(const s of ['left','right']){kick('thigh_'+s+'0',70*back);kick('upper_arm_'+s+'0',50*back);}}else rise=0;}}
   rockSpeed+=(-rock*150-rockSpeed*17)*H;rock+=rockSpeed*H;roll*=1-9*H;drift*=1-9*H;
  }
  // Springs, stopped softly at the joints' own limits.
  const slack=flying?1:1+.9*smooth(landed/.5);
  for(let i=0;i<N;i++){
   const [, ,hz,zeta]=JOINTS[i],k=2*Math.PI*hz*slack/lazy;
   speed[i]=(speed[i]+k*k*(goal[i]-angle[i])*H)/(1+2*(flying?zeta:mix(zeta,1.05,smooth(landed/.12)))*k*H);angle[i]+=speed[i]*H;
   if(angle[i]<low[i]){angle[i]=low[i];if(speed[i]<0)speed[i]*=-.12;}else if(angle[i]>high[i]){angle[i]=high[i];if(speed[i]>0)speed[i]*=-.12;}
  }
 }
 // position: the arena's, on the ground; height above it, and its fall speed.
 function step(dt,position,height,velocity,airborne){
  root=[...position];if(airborne){lift=height;fall=Math.max(0,-velocity[1]);}else lift=0;
  owed=Math.min(.1,owed+dt);for(;owed>=H-1e-9;owed-=H)substep(airborne);
 }
 function bones(){
  for(const [i,[b,k]] of JOINTS.entries()){if(!k||JOINTS[i-1]?.[0]!==b)B[b].quaternion.identity();if(angle[i])B[b].quaternion.multiply(q.setFromAxisAngle(axes[i],angle[i]*DEG));}
 }
 // Poses the body for this frame; `ease` 1..0 leaves the pose it was struck in.
 function write(){
  const k=size(),floor=ground(root[0],root[2])??root[1];
  group.position.set(root[0],root[1],root[2]);group.rotation.y=yaw+drift*DEG;bones();
  // Lying, the trunk follows the slope from head to foot.
  const back=[-Math.sin(group.rotation.y),-Math.cos(group.rotation.y)],flat=clamp((pitch%360)/90)*(pitch%360>180?0:1),a=ground(root[0]+back[0]*.6*k,root[2]+back[1]*.6*k)??floor,b=ground(root[0]-back[0]*.6*k,root[2]-back[1]*.6*k)??floor;
  const slope=Math.abs(a-b)<.9*k?Math.atan2(a-b,1.2*k)/DEG*flat:0;uneven=uneven===null?slope:mix(uneven,slope,.25);
  B.pelvis.position.copy(actor.rest.pelvis);B.pelvis.quaternion.setFromEuler(e.set(-(pitch+rock+uneven)*DEG,0,roll*DEG));
  group.updateMatrixWorld(true);
  const unit=actor.units*k,stand=B.pelvis.getWorldPosition(v).y-root[1];
  // Hips sink as the body tips; the trunk then rests on what is under it.
  const tip=clamp((pitch%360)/90,0,1),above=flying?(topple?stand*Math.cos(tip*Math.PI/2)+.02*k:mix(stand,.30*k,smooth(tip))+lift):.14*k+hop;
  B.pelvis.position.y+=(above-stand)/unit;group.updateMatrixWorld(true);
  let need=-Infinity;for(const [bone,r] of TRUNK){B[bone].getWorldPosition(w);need=Math.max(need,(ground(w.x,w.z)??floor)+r*k+(flying?0:hop)-w.y);}
  if(!flying||need>0){B.pelvis.position.y+=need/unit;group.updateMatrixWorld(true);}
  // A limb under the floor lifts at its own joint. Lying on the back, forward is up.
  let moved=false;const over=(bone,r)=>{B[bone].getWorldPosition(w);return (ground(w.x,w.z)??floor)+r*k-w.y;},raise=(name,by,len)=>{const i=AT[name],add=clamp(by/(len*k),0,.9)/DEG;angle[i]=Math.min(high[i],angle[i]+add);if(speed[i]<0)speed[i]=0;
   // Once the body lies, the ground keeps holding what it has lifted.
   if(landed>.3)prop[i]=angle[i];moved=true;};
  if(!flying||pitch%360>45)for(let n=0;n<2;n++){moved=false;
   for(const s of ['left','right']){
    const elbow=over('forearm_'+s,.045);if(elbow>.004)raise('upper_arm_'+s+'0',elbow,.26);
    const wrist=over('hand_'+s,.04);if(wrist>.004)raise(elbow>.004?'upper_arm_'+s+'0':'forearm_'+s+'0',wrist,.24);
    const knee=over('shin_'+s,.06);if(knee>.004)raise('thigh_'+s+'0',knee,.42);
    const ankle=over('foot_'+s,.05);if(ankle>.004)raise('thigh_'+s+'0',ankle,.85);
   }
   if(!moved)break;bones();B.pelvis.updateMatrixWorld(true);}
 }
 return {strike,step,write,get landed(){return landed;},get pitch(){return pitch;},get flying(){return flying;},get yaw(){return yaw;},angles:()=>Object.fromEntries(JOINTS.map(([b,k],i)=>[b+k,angle[i]])),within:()=>JOINTS.every((_,i)=>angle[i]>=low[i]-1e-6&&angle[i]<=high[i]+1e-6)};
}
