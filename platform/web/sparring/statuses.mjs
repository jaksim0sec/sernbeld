import {getManaNature} from '../../../src/core/mana-natures.js';
// Lasting nature effects, drawn exactly as long as the authority holds them,
// and the path a spread effect really took. No gauges, rings or aura lines.
export function createStatusView(T,scene){
 const shard=new T.OctahedronGeometry(1,0),bodies=new Map(),paths=[];
 const color=id=>new T.Color(getManaNature(id).color),Y=new T.Vector3(0,1,0),v=new T.Vector3(),q=new T.Quaternion();
 const solid=(id,opacity,add=false)=>new T.MeshBasicMaterial({color:color(id),transparent:true,opacity,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending});
 const noise=(i,k)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
 const kinds={
  // Crystal roots out of the ground around both feet.
  bind:{count:7,material:()=>solid('anchor',.92),place(m,i,t,left){
   const a=i*2.4+noise(i,1),r=.17+noise(i,2)*.13,h=(.24+noise(i,3)*.26)*Math.min(1,t/.1)*Math.min(1,left/.18);
   m.position.set(Math.cos(a)*r,h*.55,Math.sin(a)*r);m.scale.set(.06,Math.max(.001,h),.06);
   m.quaternion.setFromUnitVectors(Y,v.set(-Math.cos(a)*.35,1,-Math.sin(a)*.35).normalize());
  }},
  // Uneven flakes clinging to the body, dragging and pulsing.
  wear:{count:11,material:()=>solid('erosion',.8),place(m,i,t,left){
   const beat=.5+.5*Math.sin(t*5.2+i*1.9),a=i*2.1+Math.sin(t*.7+i)*.35,y=.35+noise(i,1)*1.05+Math.sin(t*1.3+i*3)*.05,r=.19+noise(i,2)*.09;
   m.position.set(Math.cos(a)*r,y,Math.sin(a)*r);
   m.scale.set(.02+noise(i,3)*.022,.035+noise(i,4)*.03,.014).multiplyScalar((.65+.45*beat)*Math.min(1,left/.5)*Math.min(1,t/.2));
   m.rotation.set(i*1.7+t*.4,i*.9,i*2.3-t*.3);
  }},
  // Small lights rising into the body while it recovers.
  flow:{count:9,material:()=>solid('circulation',.75,true),place(m,i,t,left){
   const u=(t*.55+noise(i,1))%1,a=i*2.4+u*1.8,r=.34*(1-u*.55);
   m.position.set(Math.cos(a)*r,.15+u*1.15,Math.sin(a)*r);
   m.scale.setScalar(.026*Math.sin(u*Math.PI)*Math.min(1,left/.5));m.scale.y*=1.8;m.rotation.set(0,t+i,0);
  }}
 };
 const drop=e=>{e.group.removeFromParent();e.material.dispose();};
 function body(seat,s,position){
  for(const kind of Object.keys(kinds)){
   const key=seat+kind,left=s.hp>0?s[kind]:0;let e=bodies.get(key);
   if(left<=0){if(e){drop(e);bodies.delete(key);}continue;}
   if(!e){
    const {count,material}=kinds[kind],group=new T.Group(),m=material();group.name='combat-status-'+kind;
    for(let i=0;i<count;i++)group.add(new T.Mesh(shard,m));
    scene.add(group);e={group,material:m,age:0,seat};bodies.set(key,e);
   }
   e.group.position.copy(position);e.left=left;e.kind=kind;
  }
 }
 // Conduction jumps along a broken path; a burst throws fragments at each body.
 function link(h){
  const a=new T.Vector3(h.ox,h.oy,h.oz),b=new T.Vector3(h.x,h.y,h.z),d=b.clone().sub(a),n=d.length();if(n<.05)return;
  const chain=h.link==='chain',group=new T.Group(),material=solid(h.nature??(chain?'conduction':'burst'),.95,chain),parts=[];
  if(chain){
   const side=new T.Vector3(d.z,0,-d.x).normalize(),points=[a];
   for(let k=1;k<5;k++)points.push(a.clone().addScaledVector(d,k/5).addScaledVector(side,(noise(h.serial,k)-.5)*.34).addScaledVector(Y,(noise(h.serial,k+9)-.5)*.3));
   points.push(b);
   for(let k=1;k<points.length;k++){
    const m=new T.Mesh(shard,material),e=points[k].clone().sub(points[k-1]);
    m.position.copy(points[k-1]).addScaledVector(e,.5);m.scale.set(.02,e.length()*.56,.02);m.quaternion.setFromUnitVectors(Y,e.normalize());group.add(m);
   }
  }else for(let k=0;k<4;k++){
   const m=new T.Mesh(shard,material),to=b.clone().add(v.set(noise(h.serial,k)-.5,(noise(h.serial,k+5)-.5)*.8,noise(h.serial,k+9)-.5).multiplyScalar(.5));
   m.scale.set(.035,.12,.035);m.quaternion.copy(q.setFromUnitVectors(Y,to.clone().sub(a).normalize()));group.add(m);parts.push({m,to,late:k*.02});
  }
  group.name='combat-spread-'+h.link;scene.add(group);paths.push({group,material,parts,from:a,age:0,life:chain?.24:.2,chain});
  if(paths.length>12)drop(paths.shift());
 }
 function update(dt){
  for(const e of bodies.values()){e.age+=dt;e.group.children.forEach((m,i)=>kinds[e.kind].place(m,i,e.age,e.left));}
  for(let i=paths.length-1;i>=0;i--){
   const e=paths[i];e.age+=dt;const u=e.age/e.life;
   if(u>=1){drop(e);paths.splice(i,1);continue;}
   e.material.opacity=e.chain?(1-u)*(.55+.4*Math.cos(u*24)**2):1-u*u;
   for(const p of e.parts)p.m.position.lerpVectors(e.from,p.to,Math.max(0,Math.min(1,(e.age-p.late)/(e.life*.7))));
  }
 }
 function forget(seat){for(const [key,e] of bodies)if(e.seat===seat){drop(e);bodies.delete(key);}}
 function clear(){for(const e of [...bodies.values(),...paths])drop(e);bodies.clear();paths.length=0;}
 return {body,link,update,forget,clear};
}
