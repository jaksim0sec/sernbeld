import {sourceThrustPoseFactory} from './encounter-player-pose.mjs';
export async function openEncounterPreview(T,scene,host,content,checked,region=false){
 const live=region||content.pathname.includes('/encounter-pose');
 const [bytes,game]=await Promise.all([checked(new URL(live?'enemy.bin':'../encounter/enemy.bin',content)).then(r=>r.arrayBuffer()),checked(new URL('./src/gameplay/gameplay.part.js',import.meta.url)).then(r=>r.text())]);
 const swing=sourceThrustPoseFactory(game),d=new DataView(bytes);let off=8;
 if(new TextDecoder().decode(bytes.slice(0,8))!=='SBENEMY1')throw Error('Invalid encounter model');
 const u=()=>{const n=d.getUint32(off,true);off+=4;return n;},floats=n=>{const a=new Float32Array(n);for(let i=0;i<n;i++,off+=4)a[i]=d.getFloat32(off,true);return a;};
 const count=u(),samples=u(),clips=u();if(count<1||count>128||samples!==(live?45:24)||clips!==3)throw Error('Invalid encounter model dimensions');
 const parts=[],views=new Map();let liveActionDraws=0,liveActionChanges=0;
 for(let i=0;i<count;i++){
  const n=u(),v=floats(n*6),m=floats(samples*clips*16),g=new T.BufferGeometry(),p=new Float32Array(n*3),c=new Float32Array(n*3);
  for(let j=0;j<n;j++){p.set(v.subarray(j*6,j*6+3),j*3);c.set(v.subarray(j*6+3,j*6+6),j*3);}
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));g.computeVertexNormals();
  parts.push({geometry:g,material:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}),m});
 }
 if(off!==bytes.byteLength)throw Error('Encounter asset trailing bytes');
 const ringGeometry=new T.RingGeometry(.25,.30,32);
 function actorView(id){
  if(views.has(id))return views.get(id);
  const group=new T.Group(),meshes=parts.map(({geometry,material})=>{const mesh=new T.Mesh(geometry,material);mesh.matrixAutoUpdate=false;group.add(mesh);return mesh;});scene.add(group);
  const ring=new T.Mesh(ringGeometry,new T.MeshBasicMaterial({color:0xe8d5a2,side:T.DoubleSide,transparent:true,opacity:.8}));ring.rotation.x=-Math.PI/2;scene.add(ring);
  const view={group,meshes,ring,last:null,walkPhase:0,activeTick:-1,lastDrawTick:-1,activeChanged:false};
  for(const mesh of meshes)mesh.onAfterRender=()=>{if(view.activeTick>=0&&view.lastDrawTick!==view.activeTick){view.lastDrawTick=view.activeTick;liveActionDraws++;if(view.activeChanged)liveActionChanges++;}};
  views.set(id,view);return view;
 }
 function diagnostics(){
 const hud=document.createElement('div');hud.id='combat-hud';Object.assign(hud.style,{position:'fixed',top:'115px',left:'12px',background:'#17221ddd',padding:'10px',whiteSpace:'pre-line'});document.body.append(hud);
 const buttons=[['Thrust',1,0],['Mana thrust',1,4],['Collect loot',2,0]].map(([name,op,mana])=>{const b=document.createElement('button');b.textContent=name;document.querySelector('#actions').append(b);b.onclick=()=>{hud.dataset.result=host.encounterCommand(op,mana)?'accepted':'rejected';};return b;});
 // Two differently configured source blocks are a preview preset, not a
 // new balance rule or a replacement for the original skill editor.
 const combo=document.createElement('button');combo.textContent='Composite thrust';document.querySelector('#actions').append(combo);
 combo.onclick=()=>{hud.dataset.result=host.skillCommand({mana:7,blocks:[[1,50,1,4,3,0,0],[1,50,1,3,5,1,0]]})?'accepted':'rejected';};
 const focus=document.createElement('button');focus.textContent='Focused thrust (40 MP)';focus.hidden=!content.pathname.includes('encounter-group');document.querySelector('#actions').append(focus);
 focus.onclick=()=>{hud.dataset.result=host.skillCommand({mana:40,blocks:[[1,100,1,4,5,0,0]]})?'accepted':'rejected';};
 return {hud,buttons,combo,focus};
 }
 const debug=region?null:diagnostics();
 return {count,swing,get liveActionDraws(){return liveActionDraws;},get liveActionChanges(){return liveActionChanges;},resetLiveEvidence(){liveActionDraws=0;liveActionChanges=0;for(const view of views.values()){view.lastDrawTick=-1;view.activeTick=-1;}},update(p,c,dt,roster,active,dodge,reaction,poseHeading=null,support=0,evaluated=null){
  for(const r of roster){
   if(region&&Math.hypot(r[3]-p[0],r[5]-p[2])>=65){
    const prior=views.get(r[0]);if(prior){prior.group.visible=prior.ring.visible=false;prior.last=null;}
    continue;
   }
   const view=actorView(r[0]),{group,meshes,ring}=view;
   const moved=view.last&&Math.hypot(r[3]-view.last[0],r[5]-view.last[1])>.0001;
   if(moved)view.walkPhase=(view.walkPhase+dt)%1;
   const clip=r[6]>=0?2:moved?1:0,t=clip===2?r[6]:clip===1?view.walkPhase:(p[3]/60)%1;
   const k=Math.min(samples-1,Math.max(0,Math.round(t*(samples-1))));
   group.visible=r[1]>0;group.position.set(r[3],r[4]+(r[6]>=0?support:0),r[5]);group.rotation.y=poseHeading&&r[6]>=0?Math.atan2(poseHeading[0],poseHeading[1]):Math.atan2(p[0]-r[3],p[2]-r[5]);
   if(evaluated&&r[0]===4){if(evaluated[0]!==meshes.length)throw Error('Live pose part mismatch');group.rotation.y=evaluated[1];group.position.y=r[4];}
   const activeLive=!!evaluated&&r[0]===4&&r[6]>=0&&group.visible;
   view.activeTick=activeLive?p[3]:-1;view.activeChanged=false;
   meshes.forEach((mesh,i)=>{
    if(evaluated&&r[0]===4){
     if(activeLive&&mesh.matrix.elements.some((v,j)=>Math.abs(v-evaluated[2+i*16+j])>1e-6))view.activeChanged=true;
     mesh.matrix.fromArray(evaluated,2+i*16);
    }else mesh.matrix.fromArray(parts[i].m,(clip*samples+k)*16);
    mesh.matrixWorldNeedsUpdate=true;
   });
   view.last=[r[3],r[5]];ring.visible=r[1]===0&&!r[7]||r[0]===active&&c[8]>=.50&&c[8]<=.67||r[6]>=.20&&r[6]<=.40;
   ring.position.set(r[3],r[4]+.035,r[5]);ring.material.color.set(r[1]===0?0xe8d5a2:0xf5bc74);
  }
  if(!debug)return;
  const {hud,buttons,combo,focus}=debug;
  buttons.forEach((b,i)=>b.disabled=!c[11+i]);combo.disabled=!c[11]||c[1]<7||p[9]<12;focus.disabled=!c[11]||c[1]<40||p[9]<10;
  hud.textContent='HP '+c[0].toFixed(1)+' / 100 · MP '+c[1].toFixed(1)+' / 100 · SP '+p[9].toFixed(1)+'\n유골 검병 '+roster.filter(r=>r[1]>0).length+' / '+roster.length+' · '+c[3].toFixed(1)+' / '+c[4]+'\n'+(reaction?.[0]>0?(['','Hit','Heavy reaction','Blast reaction','Defeated'][reaction[0]]+(reaction[3]?' · Recovering · ':' · ')):'')+(dodge?.[0]>0?(dodge[1]?'Evading · ':'Dodge recovery · '):'')+(c[0]===0?'Defeated':c[10]?'유골 조각 × '+c[10]:c[3]===0?'Loot available':c[8]>=0?'Casting':c[9]>=0?'Enemy action':'Approach');
  },dispose(){for(const {geometry,material} of parts){geometry.dispose();material.dispose();}for(const v of views.values()){v.group.removeFromParent();v.ring.material.dispose();v.ring.removeFromParent();}ringGeometry.dispose();views.clear();}
 };
}
