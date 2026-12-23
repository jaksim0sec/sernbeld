// Forked from the original gameplay script; guarded by render-source-drift.
import {getManaNature,tintMagicColor} from '../src/core/mana-natures.js';
import {skillImpactStyle} from '../src/core/skill-fragments.js';
let three_module_exports;
const clamp2=(v,a,b)=>Math.max(a,Math.min(b,v));
export function openCombatImpacts(T,scene,camera){
 three_module_exports=T;
 return createCombatImpacts(scene,camera);
}
// Confirmed impact feedback stays fixed in world space.
function createCombatImpacts(scene,camera){
 const T=three_module_exports, effects=[];
 const profiles={
  physical:{life:.23},focus:{life:.36},burst:{life:.48},
  conduction:{life:.42},anchor:{life:.48},circulation:{life:.50},erosion:{life:.52}
 };
 const shard=new T.OctahedronGeometry(1,0), ring=new T.RingGeometry(.84,1,48), hex=new T.RingGeometry(.91,1,6), orb=new T.SphereGeometry(1,12,8);
 const Z=new T.Vector3(0,0,1),Y=new T.Vector3(0,1,0);
 let audio;
 function enableSound(){
  const Context=globalThis.AudioContext;
  if(!Context)return;
  try{audio??=new Context();}catch{return;}
  if(audio.state==='suspended')audio.resume().catch(()=>{});
 }
 function windup(position,duration,melee,range){
  if(audio?.state!=='running'||typeof audio.createStereoPanner!=='function'||duration<=0)return;
  const offset=new T.Vector3().subVectors(position,camera.position);
  const distance=offset.length();
  if(distance>range+3)return;
  const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  const pan=audio.createStereoPanner(),tone=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  const now=audio.currentTime,span=duration;
  pan.pan.value=distance>1e-6?clamp2(offset.dot(right)/distance,-1,1):0;
  tone.type=melee?'triangle':'sine';
  tone.frequency.setValueAtTime(melee?330:490,now);
  tone.frequency.exponentialRampToValueAtTime(melee?155:740,now+span);
  filter.type='lowpass';filter.frequency.value=melee?680:1150;
  gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(.05/(1+distance/Math.max(1,range)),now+span*.22);
  gain.gain.exponentialRampToValueAtTime(.001,now+span);
  tone.connect(filter).connect(gain).connect(pan).connect(audio.destination);
  tone.onended=()=>{tone.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
  tone.start(now);tone.stop(now+span);
 }
 function dispose(e){e.group.removeFromParent();e.number?.removeFromParent();e.number?.material.map.dispose();e.number?.material.dispose();for(const m of e.materials)m.dispose();for(const geo of e.dynamic)geo.dispose();}
 function damageSprite(event, color){
   const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
   const ctx=canvas.getContext('2d');if(!ctx)return null;
   const amount=Number.isInteger(event.damage)?String(event.damage):String(Math.round(event.damage*10)/10);
   ctx.font=(event.critical?'900':'800')+' 76px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   ctx.strokeStyle='rgba(20,15,24,.86)';ctx.lineWidth=9;ctx.strokeText(amount,128,64);ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.fillText(amount,128,64);
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}));sprite.scale.set(.78,.39,1);sprite.renderOrder=8;
   sprite.position.set(event.point.x,event.point.y+.32,event.point.z);scene.add(sprite);return sprite;
 }
 function hit(event){
   if(!(event.damage>0))return;
   // Impact silhouette is authored per action; the selected nature changes tint only.
   const key=event.mana>0?skillImpactStyle(event.skillId):'physical';
   const natureKey=event.mana>0?(getManaNature(event.nature)?.id??'focus'):'physical';
   const color=natureKey==='physical'?0xffe6bc:parseInt(getManaNature(natureKey).color.slice(1),16);
   const p={...profiles[key],color};
   // A blow looks as great as what it took from this body, on a body this size.
   const share=Number.isFinite(event.share)?Math.sqrt(clamp2(event.share,0,1)):null;
   const power=(share===null?1+Math.min(.42,Math.log2(1+event.damage/12)*.12):Math.min(1.75,.74+1.25*share)*(event.scale??1))+(event.reaction==='blast'?.12:0);
   const group=new T.Group();group.name='confirmed-combat-impact';group.userData.nature=natureKey;group.userData.impactShape=key;group.position.set(event.point.x,event.point.y,event.point.z);
   const n=new T.Vector3(event.point.x-event.origin.x,event.point.y-event.origin.y,event.point.z-event.origin.z);
   if(n.lengthSq()<1e-6)n.set(0,0,1);group.quaternion.setFromUnitVectors(Z,n.normalize());scene.add(group);
   const materials=[],dynamic=[],parts=[];
   const mat=(color,opacity,add=true)=>{const m=new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,blending:add?T.AdditiveBlending:T.NormalBlending});materials.push(m);return m;};
   const colored=mat(p.color,.86),core=mat(0xfff8ec,.95),soft=mat(p.color,.28),solid=mat(p.color,.85,false);
   const add=(geo,m,pos,scale,velocity,grow=0,spin=0)=>{const mesh=new T.Mesh(geo,m);mesh.position.copy(pos);mesh.scale.copy(scale);group.add(mesh);parts.push({mesh,pos:pos.clone(),scale:scale.clone(),velocity,grow,spin});return mesh;};
   const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
   const flash=add(orb,core,v(),v(.105,.105,.07),v(),-0.55);
   const count=key==='physical'?7:key==='burst'?12:9;
   for(let i=0;i<count;i++){
     const a=i*2*Math.PI/count+(event.castId||0)*.71,dx=Math.cos(a),dy=Math.sin(a),z=(i%3-1)*.16;
     let vel=v(dx*.82,dy*.82,z),size=v(.028,.15,.028),start=v(dx*.045,dy*.045,z*.1),spin=0;
     if(key==='focus'){vel=v(dx*.30,dy*.30,1.25+(.14*(i%3)));size=v(.022,.22,.022);}
     if(key==='burst'){vel.multiplyScalar(1.55);size=v(.055,.14,.045);}
     if(key==='conduction'){vel.multiplyScalar(.75);size=v(.025,.11,.025);}
     if(key==='anchor'){vel.multiplyScalar(.33);size=v(.045,.095,.045);}
     if(key==='circulation'){vel=v(dx*.42,dy*.42+.32,.18);size=v(.055,.105,.022);spin=2.8;}
     if(key==='erosion'){vel.multiplyScalar(.43);size=v(.045,.08,.032);start.multiplyScalar(3);spin=2;}
     const m=add(shard,i%3===0?core:solid,start,size,vel,-.5,spin);
     m.quaternion.setFromUnitVectors(Y,vel.clone().normalize());
   }
   if(key==='burst'||key==='anchor'||key==='circulation'){
     const geo=key==='anchor'?hex:ring;const first=add(geo,colored,v(),v(.14,.14,.14),v(),key==='burst'?4.8:2.0,key==='anchor'?1.3:.5);
     if(key==='burst'||key==='anchor')add(geo,soft,v(0,0,.035),v(.10,.10,.10),v(),key==='burst'?6:2.6,-.7);
     if(key==='circulation'){first.scale.y*=.74;parts[parts.length-1].scale.y*=.74;}
   }
   if(key==='focus'){
     add(shard,colored,v(0,0,.10),v(.055,.055,.32),v(0,0,.42),.8);
     add(ring,soft,v(),v(.10,.10,.10),v(),3);
   }
   if(key==='conduction'){
     for(let i=0;i<5;i++){const angle=i*Math.PI*2/5+.4,pts=[v()];for(let k=1;k<=4;k++){const d=k*.13,a=angle+(k%2?.35:-.20);pts.push(v(Math.cos(a)*d,Math.sin(a)*d,(k%2)*.055));}
       const geo=new T.BufferGeometry().setFromPoints(pts);dynamic.push(geo);const material=new T.LineBasicMaterial({color:i%2?p.color:tintMagicColor('#ffe9ff',{primary:getManaNature(natureKey).color,sourcePrimary:'#b88cff'}),transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending});materials.push(material);const line=new T.Line(geo,material);group.add(line);parts.push({mesh:line,pos:v(),scale:v(1,1,1),velocity:v(),grow:.5,spin:0});}
   }
   if(key==='erosion'){for(let i=0;i<3;i++){const a=i*2.1;add(orb,soft,v(Math.cos(a)*.12,Math.sin(a)*.12,.03),v(.11,.11,.055),v(Math.cos(a)*.1,Math.sin(a)*.1,0),1.1);}}
   group.scale.setScalar(power);const number=event.quiet?null:damageSprite(event,key==='physical'?0xffffff:p.color);
   if(number&&share!==null)number.scale.multiplyScalar(.82+.62*share);
   const effect={group,number,materials,dynamic,parts,age:0,life:p.life,key,flash,pointY:event.point.y};effects.push(effect);
   if(effects.length>24)dispose(effects.shift());
 }
 function block(event){
   const group=new T.Group();group.name='blocked-combat-impact';group.position.copy(event.point);
   const normal=new T.Vector3().subVectors(event.point,event.origin).normalize();
   if(normal.lengthSq()>0)group.quaternion.setFromUnitVectors(Z,normal);
   const material=new T.MeshBasicMaterial({color:0xc9e4ff,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false});
   const mesh=new T.Mesh(hex,material);mesh.scale.setScalar(.19);group.add(mesh);scene.add(group);
   effects.push({group,number:null,materials:[material],dynamic:[],parts:[{mesh,pos:mesh.position.clone(),scale:mesh.scale.clone(),velocity:new T.Vector3(),grow:1}],age:0,life:.26,key:'block',flash:mesh});
   if(effects.length>24)dispose(effects.shift());
 }
 function ash(actor){
   actor.group.updateWorldMatrix(true,true);
   const point=new T.Vector3(),samples=[],rigid=actor.supportPoints?.(),count=72;
   for(let i=0;i<count;i++){
     if(rigid?.length){const [mesh,p]=rigid[Math.floor(i*rigid.length/count)];point.copy(p).applyMatrix4(mesh.matrixWorld);}
     else{
       const mesh=actor.mesh;if(!mesh)break;
       mesh.getVertexPosition(Math.floor(i*mesh.geometry.attributes.position.count/count),point).applyMatrix4(mesh.matrixWorld);
     }
     samples.push(point.clone());
   }
   const geometry=new T.BufferGeometry().setFromPoints(samples);
   const material=new T.PointsMaterial({color:0xa99a8b,size:.045,transparent:true,depthWrite:false,opacity:.85});
   const dust=new T.Points(geometry,material);dust.frustumCulled=false;
   const group=new T.Group();group.name='combat-defeat-ash';group.add(dust);scene.add(group);
   const speeds=samples.map((_,i)=>new T.Vector3(.16+Math.sin(i*4.9)*.25,.16+(i%9)*.056,Math.cos(i*2.4)*.3));
   effects.push({group,materials:[material],dynamic:[geometry],parts:[],age:0,life:1.35,advance(age){
     const attr=geometry.attributes.position;
     for(let i=0;i<samples.length;i++){
       point.copy(samples[i]).addScaledVector(speeds[i],age);
       attr.setXYZ(i,point.x,point.y,point.z);
     }
     attr.needsUpdate=true;
   }});
 }
 return {hit,block,ash,enableSound,windup,update(dt){for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.age+=dt;const u=Math.min(1,e.age/e.life),fade=(1-u)**1.4;
   if(e.age>=(e.number?Math.max(e.life,.78):e.life)){dispose(e);effects.splice(i,1);continue;}
   e.group.visible=u<1;e.advance?.(e.age);
   for(const part of e.parts){part.mesh.position.copy(part.pos).addScaledVector(part.velocity,e.age);part.mesh.scale.copy(part.scale).multiplyScalar(Math.max(.05,1+part.grow*u));if(part.spin)part.mesh.rotateZ(part.spin*dt);}
   for(const m of e.materials){m.userData.initialOpacity??=m.opacity;m.opacity=m.userData.initialOpacity*fade*(e.key==='conduction'?.62+.38*Math.cos(u*21)**2:1);}
   if(e.flash)e.flash.visible=e.key==='block'||u<.34;
   if(e.number){const t=Math.min(1,e.age/.78);e.number.position.y=e.pointY+.32+.47*(1-(1-t)**2);e.number.material.opacity=Math.min(1,(1-t)*3);const scale=.78*(1+.13*Math.exp(-t*9));e.number.scale.set(scale,scale*.5,1);}
 }},reset(){for(const e of effects)dispose(e);effects.length=0;}};
}
