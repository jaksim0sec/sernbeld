import {sourceThrustPoseFactory} from './encounter-player-pose.mjs';
export async function openEncounterPreview(T,scene,host,content,checked){
 const [bytes,game]=await Promise.all([checked(new URL('enemy.bin',content)).then(r=>r.arrayBuffer()),checked(new URL('./src/gameplay/gameplay.part.js',import.meta.url)).then(r=>r.text())]);
 const swing=sourceThrustPoseFactory(game),d=new DataView(bytes);let off=8;
 if(new TextDecoder().decode(bytes.slice(0,8))!=='SBENEMY1')throw Error('Invalid encounter model');
 const u=()=>{const n=d.getUint32(off,true);off+=4;return n;},floats=n=>{const a=new Float32Array(n);for(let i=0;i<n;i++,off+=4)a[i]=d.getFloat32(off,true);return a;};
 const count=u(),samples=u(),clips=u();if(count<1||count>128||samples!==24||clips!==3)throw Error('Invalid encounter model dimensions');
 const group=new T.Group(),parts=[];
 for(let i=0;i<count;i++){
  const n=u(),v=floats(n*6),m=floats(samples*clips*16),g=new T.BufferGeometry(),p=new Float32Array(n*3),c=new Float32Array(n*3);
  for(let j=0;j<n;j++){p.set(v.subarray(j*6,j*6+3),j*3);c.set(v.subarray(j*6+3,j*6+6),j*3);}
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));mesh.matrixAutoUpdate=false;group.add(mesh);parts.push({mesh,m});
 }
 if(off!==bytes.byteLength)throw Error('Encounter asset trailing bytes');scene.add(group);
 const ring=new T.Mesh(new T.RingGeometry(.25,.30,32),new T.MeshBasicMaterial({color:0xe8d5a2,side:T.DoubleSide,transparent:true,opacity:.8}));ring.rotation.x=-Math.PI/2;scene.add(ring);
 const hud=document.createElement('div');hud.id='combat-hud';Object.assign(hud.style,{position:'fixed',top:'115px',left:'12px',background:'#17221ddd',padding:'10px',whiteSpace:'pre-line'});document.body.append(hud);
 const buttons=[['Thrust',1,0],['Mana thrust',1,4],['Collect loot',2,0]].map(([name,op,mana])=>{const b=document.createElement('button');b.textContent=name;document.querySelector('#actions').append(b);b.onclick=()=>{hud.dataset.result=host.encounterCommand(op,mana)?'accepted':'rejected';};return b;});
 // Two differently configured source blocks are a preview preset, not a
 // new balance rule or a replacement for the original skill editor.
 const combo=document.createElement('button');combo.textContent='Composite thrust';document.querySelector('#actions').append(combo);
 combo.onclick=()=>{hud.dataset.result=host.skillCommand({mana:7,blocks:[[1,50,1,4,3,0,0],[1,50,1,3,5,1,0]]})?'accepted':'rejected';};
 let last=null,walkPhase=0;
 return {count,swing,update(p,c,dt){
  const moved=last&&Math.hypot(c[5]-last[0],c[7]-last[1])>.0001;
  if(moved)walkPhase=(walkPhase+dt)%1;
  const clip=c[9]>=0?2:moved?1:0,t=clip===2?c[9]:clip===1?walkPhase:(p[3]/60)%1;
  const k=Math.min(samples-1,Math.max(0,Math.round(t*(samples-1))));
  group.visible=c[3]>0;group.position.set(c[5],c[6],c[7]);group.rotation.y=Math.atan2(p[0]-c[5],p[2]-c[7]);
  for(const {mesh,m} of parts){mesh.matrix.fromArray(m,(clip*samples+k)*16);mesh.matrixWorldNeedsUpdate=true;}
  last=[c[5],c[7]];
  ring.visible=c[3]===0&&c[10]===0||c[8]>=.50&&c[8]<=.67||c[9]>=.20&&c[9]<=.40;
  ring.position.set(c[5],c[6]+.035,c[7]);ring.material.color.set(c[3]===0?0xe8d5a2:0xf5bc74);
  buttons.forEach((b,i)=>b.disabled=!c[11+i]);combo.disabled=!c[11]||c[1]<7||p[9]<12;
  hud.textContent='HP '+c[0].toFixed(1)+' / 100 · MP '+c[1].toFixed(1)+' / 100 · SP '+p[9].toFixed(1)+'\n유골 검병 '+c[3].toFixed(1)+' / '+c[4]+'\n'+(c[0]===0?'Defeated':c[10]?'유골 조각 × '+c[10]:c[3]===0?'Loot available':c[8]>=0?'Casting':c[9]>=0?'Enemy action':'Approach');
  },dispose(){for(const {mesh} of parts){mesh.geometry.dispose();mesh.material.dispose();}group.removeFromParent();ring.geometry.dispose();ring.material.dispose();ring.removeFromParent();}
 };
}
