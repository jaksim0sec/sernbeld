// What the hwando and the jochong leave in the air. Loaded into gesture-props
// with its own helpers; key poses live in assets/motions/claude-v1/eastern.json.
// A powder flash and its smoke are physical: they show with or without mana.
export function easternMoves(kit){
 const {THREE,V,HDR,rand,PFX,SMOKE,burst,ring,flashLight,addFx,slashArc,smoothPts,swing,groundDecal,rocks,dustRing,cone,shared,query,neutral,solid}=kit;
 const INK='#dbe6ff',EDGE='#ffffff',BLOOD='#ff6a55',FIRE='#ffb35c',HOT='#fff1cf',moves={};
 const keep=o=>{o.userData.keep=true;shared.push(o);return o;};
 const BAR=keep(new THREE.BoxGeometry(1,1,1)),FLASK=keep(new THREE.SphereGeometry(.055,10,7));
 const FLASK_MAT=keep(new THREE.MeshLambertMaterial({color:0x6e4728})),LEAD=keep(new THREE.MeshBasicMaterial({color:0xffe2ae}));
 const grey=k=>new THREE.Color(.86,.84,.8).multiplyScalar(k);

 // ---- hwando ----
 const run=(c,from=.35)=>{c.trail(true,{col:INK,core:EDGE,life:.13+.04*c.m,from,k:2.6+.4*c.m});c.glow(.3+.3*c.m);};
 const cut=(c,a,b,o={})=>{c.trail(false);c.arc(a,b,{col:INK,core:EDGE,life:.3+.1*c.m,ext:.16+.12*c.m,width:.36+.14*c.m,k:2+.3*c.m,...o});};
 const bite=(c,k=1)=>{c.shake(.007*k);c.stop(.04*k);flashLight(c.tip(),INK,5*k,.22);burst(c.tip(),Math.round(7*k*Math.max(.6,c.m)),{col:[HDR(INK,3),HDR(EDGE,3)],speed:[1.4,4],life:[.1,.26],size:[.008,.018],type:1,stretch:.06});};
 // A wind of the cut flying on, once there is mana enough in it.
 const gale=(c,a,b,k=1)=>{if(c.m<1.2)return;const p=swing().filter(s=>s.time>=a&&s.time<=b);if(p.length>2)slashArc(smoothPts(p),{col:INK,core:EDGE,life:.5+.12*c.m,ext:.22,width:.42,k:1.5+.3*c.m,vel:c.dir(0,0,1).multiplyScalar((5+2.4*c.m)*k),grow:.4+.3*c.m});};
 // One straight cut hanging in the air: a hair of light that opens and closes.
 function line(a,b,{delay=0,life=.5,width=.03,col=INK}={}){
  const d=b.clone().sub(a),L=d.length(),m=new THREE.Mesh(BAR,new THREE.MeshBasicMaterial({color:HDR(col,2.8),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.quaternion.setFromUnitVectors(V(0,0,1),d.clone().normalize());m.renderOrder=13;
  addFx({mesh:m,delay,update(t){const k=Math.min(1,Math.max(0,t)/life),grow=Math.min(1,k*7),w=width*(1-k)**1.6;m.position.copy(a).addScaledVector(d,.5*grow);m.scale.set(w*.35,w,Math.max(.01,L*grow));m.material.opacity=1-k*k;return k<1;}});
 }
 moves.hdraw={events:[
  {t:.12,fn:c=>{run(c,.2);burst(c.wat(.12),4,{col:[HDR(HOT,2.4)],speed:[.6,2],life:[.08,.2],size:[.006,.012],type:1,stretch:.04});}},
  {t:.225,fn:c=>bite(c)},{t:.32,fn:c=>{cut(c,.15,.32);gale(c,.17,.32);}}]};
 moves.hfold={events:[
  {t:.17,fn:c=>run(c)},{t:.27,fn:c=>bite(c,1.1)},{t:.35,fn:c=>{cut(c,.18,.35,{width:.42+.14*c.m});gale(c,.2,.35);dustRing(c.at(0,0,.5),4,.15,.9,'#8d8a84',.13);}}]};
 moves.hturn={events:[
  {t:.22,fn:c=>{run(c,.3);dustRing(c.at(0,0,.1),6,.15,1.3,'#8d8a84',.15);}},{t:.3,fn:c=>bite(c)},{t:.3,fn:c=>c.ghost(INK,.26,1.1)},{t:.44,fn:c=>c.ghost(INK,.26,1.1)},
  {t:.67,fn:c=>{cut(c,.24,.67,{ext:.22+.12*c.m,life:.4+.1*c.m});if(c.m>=1.2)ring(c.at(0,.95,.36),{r0:.7,r1:2.1+.4*c.m,life:.4,col:INK,k:2.2,thick:.12});dustRing(c.at(0,0,.36),7,.3,1.7,'#8d8a84',.17);}}]};
 moves.hrooster={events:[
  {t:.3,fn:c=>{c.sweep(.2,.3);c.glow(.5+.4*c.m);}},{t:.36,fn:c=>burst(c.tip(),5,{col:[HDR(EDGE,3)],speed:[.2,.8],life:[.15,.3],size:[.012,.02],type:0})},
  {t:.48,fn:c=>run(c,.3)},
  {t:.6,fn:c=>{const p=c.at(0,.03,1.45),m=c.m;c.shake(.016);c.stop(.075);flashLight(c.tip(),INK,9+5*m,.3);burst(p,Math.round(12+8*m),{col:[HDR(INK,3),HDR(EDGE,3)],speed:[1.5,5],life:[.14,.36],size:[.01,.02],type:1,dir:V(0,1,0),spread:.8,grav:5,stretch:.05});dustRing(p,Math.round(8+5*m),.25,2,'#8d8a84',.22);rocks(p,3+Math.round(3*m),{speed:[.8,2],up:[1.4,3],size:[.02,.05],life:.8});groundDecal(p,.9+.5*m,{hot:INK,k:1.6,life:1.6});}},
  {t:.67,fn:c=>{cut(c,.5,.66,{width:.44+.14*c.m,ext:.18+.12*c.m});gale(c,.52,.66,1.1);}}]};
 moves.hpass={events:[
  {t:.18,fn:c=>{dustRing(c.at(0,0,-.3),8,.2,2,'#8d8a84',.2);c.glow(.6);}},{t:.24,fn:c=>c.ghost(INK,.3,1.2)},{t:.31,fn:c=>c.ghost(INK,.3,1.3)},{t:.38,fn:c=>c.ghost(INK,.3,1.4)},
  {t:.22,until:.44,fn:c=>{const p=c.at(rand(-.35,.35),rand(.15,1),.4);PFX.emit({p,v:c.dir(0,0,-1).multiplyScalar(rand(3,6)),c:HDR(INK,1.8),life:.2,size:.01,type:1,stretch:.12,drag:3});}},
  {t:.3,fn:c=>run(c,.2)},{t:.38,fn:c=>bite(c,1.3)},
  {t:.48,fn:c=>{cut(c,.32,.48,{ext:.22+.14*c.m,life:.4+.1*c.m});gale(c,.34,.48);const y=.92,a=c.at(-1.5-.3*c.m,y+.35,1.9),b=c.at(1.3+.3*c.m,y-.12,2.1);line(b,a,{width:.05,life:.45});dustRing(c.at(0,0,1.8),9,.25,1.9,'#8d8a84',.2);}}]};
 moves.hflash={events:[
  {t:.3,fn:c=>c.warnGround({center:c.at(0,.03,1.7),radius:1.9+.35*c.m},INK,.3,.72)},
  {t:.34,until:.66,fn:c=>{if(rand()<.7){const a=rand(0,6.28),r=rand(.6,1.3),p=c.at(Math.cos(a)*r,rand(.1,1.3),Math.sin(a)*r),q=c.wat(.1);PFX.emit({p,v:q.sub(p).multiplyScalar(2.6),c:HDR(INK,2),life:.32,size:.011,type:1,drag:.4,stretch:.05});}}},
  {t:.6,fn:c=>burst(c.wat(.12),5,{col:[HDR(HOT,3)],speed:[.4,1.6],life:[.08,.18],size:[.007,.013],type:1,stretch:.04})},
  {t:.67,fn:c=>run(c,.1)},
  {t:.72,fn:c=>{const m=c.m,at=c.at(0,1,1.7);c.strikeGround({center:c.at(0,.03,1.7),radius:1.9+.35*m});c.shake(.018);c.stop(.09);flashLight(at,EDGE,12+5*m,.3);
   for(let i=0;i<7+Math.round(2*m);i++){const yaw=rand(0,Math.PI),tilt=rand(-.7,.7),R=1.4+.35*m,d=V(Math.cos(yaw)*Math.cos(tilt),Math.sin(tilt),Math.sin(yaw)*Math.cos(tilt)).multiplyScalar(R),o=at.clone().add(V(rand(-.5,.5),rand(-.35,.45),rand(-.5,.5)));line(o.clone().sub(d),o.clone().add(d),{delay:i*.035,life:1.12-i*.03,width:.034,col:i%4===3?BLOOD:INK});}}},
  {t:.8,fn:c=>cut(c,.68,.8,{ext:.25+.12*c.m,width:.42,life:.45,k:2.2})},
  // Home: the lines go out together.
  {t:1.73,fn:c=>{const at=c.at(0,1,1.7);flashLight(c.wat(.12),EDGE,6,.2);ring(at,{r0:.2,r1:2+.4*c.m,life:.4,col:INK,k:2.4,thick:.1});burst(at,Math.round(16+10*c.m),{col:[HDR(INK,3),HDR(EDGE,3),HDR(BLOOD,2.4)],speed:[2,6],life:[.2,.5],size:[.01,.022],type:1,stretch:.07});burst(c.wat(.12),6,{col:[HDR(EDGE,3)],speed:[.5,2],life:[.08,.2],size:[.006,.012],type:1,stretch:.04});}}]};

 // ---- jochong ----
 // The muzzle and the way the barrel looks, the pan beside the breech.
 const aim=c=>{const p=c.tip(V()),d=p.clone().sub(c.wat(.4,V())).normalize();return {p,d,pan:c.wat(.1,V())};};
 const puff=(p,v,size,life,k=1,grow=3.2)=>SMOKE.emit({p:p.clone(),v,c:grey(k),life,size,grow,type:3,drag:2.1,grav:-.03});
 function flash(c){const {pan}=aim(c),up=V(0,1,0);burst(pan,9,{col:[HDR(FIRE,3),HDR(HOT,3)],speed:[.5,2.2],life:[.08,.24],size:[.01,.02],type:1,dir:up,spread:.6,grav:3,stretch:.05});burst(pan,2,{col:[HDR(HOT,2.4)],speed:[.05,.2],life:[.07,.1],size:[.09,.13],type:0});for(let i=0;i<3;i++)puff(pan,V(rand(-.2,.2),rand(.5,1),rand(-.2,.2)),rand(.08,.13),rand(.6,1.1),1);}
 function roar(c,k=1){
  const {p}=aim(c),d=c.dir(0,.04,1);
  burst(p,3,{col:[HDR(HOT,3.2),HDR(FIRE,3)],speed:[.4,1.8],life:[.05,.09],size:[.17*k,.31*k],type:0,dir:d,spread:.15});
  burst(p,Math.round(16*k),{col:[HDR(FIRE,3.2),HDR(HOT,3.2),HDR('#ff7a35',2.8)],speed:[3,11],life:[.06,.22],size:[.012,.026],type:1,dir:d,spread:.24,stretch:.05});
  for(let i=0;i<Math.round(15*k);i++){const s=i/(15*k);puff(p.clone().addScaledVector(d,.1+s*.7),d.clone().multiplyScalar(rand(.8,3.4)*(1.1-s*.4)).add(V(rand(-.35,.35),rand(-.25,.2),rand(-.35,.35))),rand(.15,.3)*k,rand(1.2,2.5),rand(.9,1.1));}
  flashLight(p,FIRE,16*k,.2,9);c.shake(.012*k,d.clone().multiplyScalar(-.03));c.stop(.02);
 }
 function shoot(c,{speed=62,life=.4,s=1,col=HOT}={}){
  const {p,d}=aim(c),f=c.dir(0,0,1),way=c.aimDir(p,f.multiplyScalar(Math.sqrt(Math.max(.1,1-Math.min(.05,d.y)**2))),speed,0),g=new THREE.Group();g.name='gesture-released-arrow';g.position.copy(p);
  const ball=new THREE.Mesh(BAR,LEAD);ball.scale.set(.02*s,.02*s,.06*s);g.add(ball);
  const tail=new THREE.Mesh(BAR,new THREE.MeshBasicMaterial({color:HDR(col,neutral()?1.1:2.4),transparent:true,opacity:neutral()?.45:.9,blending:THREE.AdditiveBlending,depthWrite:false}));g.add(tail);
  g.quaternion.setFromUnitVectors(V(0,0,1),way);const ask=query();ask?.({kind:'release'});
  addFx({mesh:g,update(t,dt){
   const from=g.position.clone();g.position.addScaledVector(way,speed*dt);
   const hit=ask?.({kind:'segment',from,to:g.position.clone(),radius:.06});
   if(hit){solid(()=>{const q=hit.point.isVector3?hit.point:V(hit.point.x,hit.point.y,hit.point.z);burst(q,7,{col:[HDR(FIRE,2.4),HDR(HOT,2.4)],speed:[1,4],life:[.08,.22],size:[.008,.016],type:1,stretch:.05});puff(q,V(0,.4,0),.07,.6,.8);})();return false;}
   const L=Math.min(2.2*s,g.position.distanceTo(p));tail.scale.set(.012*s,.012*s,Math.max(.01,L));tail.position.z=-L/2;return t<life;}});
 }
 const fire=(at,k,o)=>[{t:at-.07,core:true,fn:flash},{t:at,core:true,fn:c=>{roar(c,k*(1+.12*c.m));shoot(c,{...o,s:1+.35*c.m});if(c.m>0){const {p,d}=aim(c);ring(p.clone().addScaledVector(d,.25),{r0:.05,r1:.35+.2*c.m,life:.24,col:FIRE,k:2.4,thick:.25,normal:d});}}},{t:at+.1,until:at+.5,core:true,fn:c=>{if(rand()<.35)puff(aim(c).p,V(rand(-.06,.06),rand(.25,.5),rand(-.06,.06)),.045,rand(.5,1),.95,2.6);}}];
 moves.jfire={events:fire(.44,1,{})};
 moves.jkneel={events:[{t:.4,until:.84,fn:c=>{const {p}=aim(c),a=rand(0,6.28);PFX.emit({p:p.clone().add(V(Math.cos(a)*.3,Math.sin(a)*.3,0)),v:V(-Math.cos(a)*.9,-Math.sin(a)*.9,0),c:HDR(FIRE,2),life:.3,size:.01,type:1,stretch:.05});}},
  ...fire(.88,1.25,{life:.5}),{t:.88,fn:c=>{const {p}=aim(c),d=c.dir(0,0,1);cone(p,d,{len:2.2+1.2*c.m,r:.14+.07*c.m,col:FIRE,k:2.4,life:.3});for(let i=1;i<4;i++)ring(p.clone().addScaledVector(d,i*(.7+.2*c.m)),{r0:.04,r1:.3+.1*c.m,life:.26+.05*i,col:HOT,k:2,thick:.18,normal:d,delay:.02*i});}}]};
 moves.jscatter={events:[{t:.29,core:true,fn:flash},{t:.36,core:true,fn:c=>{roar(c,1.45);const {p}=aim(c),d=c.dir(0,0,1);burst(p,18,{col:[HDR(HOT,3),HDR(FIRE,3)],speed:[16,30],life:[.09,.16],size:[.009,.015],type:1,dir:d,spread:.3,stretch:.05,drag:.6});dustRing(c.at(0,0,.1),8,.25,2,'#8d8a84',.2);}},
  {t:.36,fn:c=>cone(aim(c).p,c.dir(0,0,1),{len:2.6+.5*c.m,r:.6+.12*c.m,col:FIRE,k:.9,life:.2})}]};
 moves.jbash={events:[{t:.24,fn:c=>{burst(c.wat(-.1),6,{col:[HDR(HOT,2.4)],speed:[1,3],life:[.08,.2],size:[.008,.016],type:1,stretch:.04});}},{t:.24,core:true,fn:c=>dustRing(c.at(0,0,.4),3,.12,.9,'#8d8a84',.12)}]};
 moves.jheave={events:[{t:.3,core:true,fn:c=>dustRing(c.at(0,0,.4),5,.15,1.3,'#8d8a84',.15)},{t:.33,fn:c=>burst(c.wat(-.1),8,{col:[HDR(HOT,2.6)],speed:[1,4],life:[.1,.24],size:[.01,.018],type:1,dir:V(0,1,0),spread:.5,stretch:.05})}]};
 {let spot=null;const place=c=>{spot=c.groundTarget(c.at(0,.03,4.2+.4*c.m));return {center:spot,radius:1.5+.45*c.m};};
 moves.jpowder={events:[
  {t:.33,core:true,fn:c=>{const {center}=place(c),from=c.palm('left',V()),to=center.clone().add(V(0,.5,0)),g=new THREE.Group();g.name='gesture-released-arrow';g.add(new THREE.Mesh(FLASK,FLASK_MAT));
   addFx({mesh:g,update(t){const k=Math.min(1,t/.58);g.position.copy(from).lerp(to,k);g.position.y+=4*k*(1-k)*1.3;g.rotation.set(t*13,t*5,0);if(rand()<.5)PFX.emit({p:g.position.clone(),v:V(0,.4,0),c:HDR(FIRE,2),life:.2,size:.012,type:1,stretch:.04});return k<1;}});}},
  {t:.42,fn:c=>c.warnGround(place(c),FIRE,.42,.92)},
  ...fire(.86,1.1,{}),
  {t:.92,core:true,fn:c=>{const {center,radius}=place(c),m=c.m,p=center.clone().add(V(0,.5,0)),up=V(0,1,0);c.strikeGround({center,radius});
   c.shake(.03);c.stop(.08);c.flash(.35,FIRE);flashLight(p,FIRE,26,.45,12);
   burst(p,5,{col:[HDR(HOT,3),HDR(FIRE,3)],speed:[.4,1.6],life:[.09,.17],size:[.5,.95],type:0});
   burst(p,34,{col:[HDR(FIRE,3.2),HDR(HOT,3.2),HDR('#ff6a2c',2.8)],speed:[4,11],life:[.2,.55],size:[.016,.034],type:1,dir:up,spread:1.1,grav:7,stretch:.05});
   for(let i=0;i<20;i++){const a=rand(0,6.28),r=rand(.2,1);SMOKE.emit({p:p.clone().add(V(Math.cos(a)*r*.6,rand(-.2,.5),Math.sin(a)*r*.6)),v:V(Math.cos(a)*r*2,rand(.7,2.2),Math.sin(a)*r*2),c:grey(rand(.35,.75)),life:rand(1,2.1),size:rand(.22,.42),grow:2.6,type:3,drag:2,grav:-.35});}
   rocks(center,8,{speed:[1.6,4.4],up:[2.6,5.4],size:[.03,.09]});dustRing(center,14,.5,3.4,'#8d8378',.32);groundDecal(center,radius*1.5,{hot:'#ff7a2e',cool:'#231c1a',life:2.6});
   if(m>0)ring(center.clone().add(V(0,.05,0)),{r0:.2,r1:radius*1.25,life:.45,col:FIRE,k:2.6,thick:.22});}}]};}
 for(const m of Object.values(moves))for(const e of m.events)if(e.core)e.fn=solid(e.fn);
 return moves;
}
