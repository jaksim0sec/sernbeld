import {sceneHeader} from './scene-header.mjs';
// Export one existing low-rank source actor at its authored group placement.
// The original source terrain is sampled at its canonical grid; no flat arena.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {serneldProfiles,serneldRanks,serneldGroupSites,placeSerneldGroup,serneldInspectionPoint,createSerneldItems,serneldCombatActions} from '../../src/core/serneld-content.js';
import {skillFragments,fragmentStaminaCost} from '../../src/core/skill-fragments.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
const mm=x=>Math.round(x*1000),ticks=x=>Math.ceil(x*60),units=x=>Math.round(x*120);
const hash=x=>createHash('sha256').update(x).digest('hex');
export function prepareEncounter(d,game,base){
 const sample=(x,z)=>{
  const y=d.sample(x,z);
  if(!Number.isFinite(y)||y<.12||Math.abs(x)>980||Math.abs(z)>980)return null;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const h=d.sample(x+dx,z+dz);if(!Number.isFinite(h)||h<.12||Math.abs(h-y)>.28)return null;
  }
  return y;
 };
 let placement,spawn,actor;
 // Current nature/outskirts sites only; reject disconnected terrain, never
 // relocate an actor to an invented site or revive retired Kael content.
 for(const id of ['southwest-outskirts','south-foothills','aether-outskirts','central-valley']){
  const site=serneldGroupSites.find(s=>s.id===id);assert(site);
  const group=placeSerneldGroup(site,sample);if(!group)continue;
  const low=group.roles.find(r=>r.rank==='low'&&r.roleTag==='SWORDSMAN');if(!low)continue;
  // Find a source inspection approach with a continuous terrain path to
  // the selected actor. No teleport into melee range.
  const approach=serneldInspectionPoint(group,sample);if(!approach)continue;
  const candidates=[approach];
  for(let i=0;i<16;i++){const a=i*Math.PI/8,x=low.x+8*Math.cos(a),z=low.z+8*Math.sin(a),y=sample(x,z);if(Number.isFinite(y))candidates.push({x,y,z});}
  const start=candidates.find(p=>{
   if(Math.hypot(p.x-low.x,p.z-low.z)>20)return false;
   const n=Math.ceil(Math.hypot(p.x-low.x,p.z-low.z)*2);
   for(let i=0;i<=n;i++)if(!Number.isFinite(sample(p.x+(low.x-p.x)*i/n,p.z+(low.z-p.z)*i/n)))return false;
   return true;
  });
  if(start){placement=group;spawn=start;actor=low;break;}
 }
 assert(placement&&spawn&&actor,'No original encounter with safe approach');
 const role=serneldProfiles[actor.roleTag],rank=serneldRanks[actor.rank],gear=createSerneldItems()[role.equipment];
 const slash=serneldCombatActions.sword.actions.find(a=>a.basic),fragment=skillFragments.get(slash.id),thrust=skillFragments.get('thrust');
 const motions=JSON.parse(readFileSync(new URL('../../assets/motions/claude-v1/combat.json',import.meta.url),'utf8'));
 const motion=motions.find(m=>m.id===fragment.motionId),contact=motion.referencePhases.find(p=>p[3]===1);
 const fists=game.match(/FISTS = \{[^}]*dmg: ([\d.]+), rate: [\d.]+, reach: ([\d.]+)/);
 assert(fists&&contact);
 const c=d.cell,size=41,origin=[actor.x,actor.z].map(v=>(Math.floor(v/c)-20)*c);
 const end=origin.map(v=>v+(size-1)*c);
 assert(origin.every(v=>v>=-1000)&&end.every(v=>v<=1000));
 const bounds={minx:Math.min(placement.bounds.x0,spawn.x-1),minz:Math.min(placement.bounds.z0,spawn.z-1),maxx:Math.max(placement.bounds.x1,spawn.x+1),maxz:Math.max(placement.bounds.z1,spawn.z+1)};
 const e={identity:actor.id,site:placement.id,position:[mm(actor.x),mm(actor.y),mm(actor.z)],bounds:[mm(bounds.minx),mm(bounds.minz),mm(bounds.maxx),mm(bounds.maxz)],
  health:units(Math.round(role.health*rank.healthFactor)),speed:mm(role.speed),range:mm(gear.reach*slash.range),power:units(gear.dmg*rank.powerFactor),height:mm(rank.height),
  opening:ticks(role.opening),contact:ticks(contact[0]),duration:ticks(motion.duration),cooldown:ticks(role.cooldown),
  playerPower:units(Number(fists[1])),playerRange:mm(Number(fists[2])),playerCost:units(fragmentStaminaCost(thrust,1,1,1)),
  playerContact:ticks(thrust.timing.start),playerDuration:ticks(thrust.timing.start+thrust.timing.recovery),
  motion:motion.id,enemyAsset:role.equipment,reward:{id:'serneld_bone',quantity:2,quality:50}};
 const heights=[],positions=[],indices=[];
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const px=origin[0]+x*c,pz=origin[1]+z*c,h=mm(d.sample(px,pz));
  assert(Number.isSafeInteger(h));heights.push(h);positions.push(px,h/1000,pz);
 }
 for(let z=0;z<size-1;z++)for(let x=0;x<size-1;x++){const a=z*size+x;indices.push(a,a+size,a+1,a+1,a+size,a+size+1);}
 const pos=Buffer.alloc(positions.length*4),idx=Buffer.alloc(indices.length*4);
 positions.forEach((v,i)=>pos.writeFloatLE(v,i*4));indices.forEach((v,i)=>idx.writeUInt32LE(v,i*4));
 const bin=Buffer.concat([pos,idx]);
 const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
  materials:[{pbrMetallicRoughness:{baseColorFactor:[.26,.37,.19,1],metallicFactor:0,roughnessFactor:1}}],
  buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:pos.length,target:34962},{buffer:0,byteOffset:pos.length,byteLength:idx.length,target:34963}],
  accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:positions.length/3,min:[origin[0],Math.min(...heights)/1000,origin[1]],max:[end[0],Math.max(...heights)/1000,end[1]]},{bufferView:1,componentType:5125,type:'SCALAR',count:indices.length}]};
 let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
 const head=Buffer.alloc(20),bh=Buffer.alloc(8);head.writeUInt32LE(0x46546c67);head.writeUInt32LE(2,4);head.writeUInt32LE(20+json.length+8+bin.length,8);head.writeUInt32LE(json.length,12);head.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
 const glb=Buffer.concat([head,json,bh,bin]),meta={source:'original SERNBELD terrain and source group placement',origin:origin.map(mm),cell:mm(c),size,spawn:[mm(spawn.x),mm(spawn.z)],heights,encounter:e,glbSha256:hash(glb)};
 const identity=hash(JSON.stringify(meta)),out=new URL('encounter/',base);mkdirSync(out,{recursive:true});
 writeFileSync(new URL('world.glb',out),glb);writeFileSync(new URL('scene.json',out),JSON.stringify({...meta,identity},null,2));
 const solo=[sceneHeader(identity,glb.length,0),[...meta.origin,meta.cell,size,size].join(' '),heights.join(' '),'1',[...meta.origin,...end.map(mm),0].join(' '),[...meta.spawn,0,1].join(' '),'0',
  ['SBENCOUNTER1',JSON.stringify(e.identity),...e.position,...e.bounds,e.health,e.speed,e.range,e.power,e.height,e.opening,e.contact,e.duration,e.cooldown,e.playerPower,e.playerRange,e.playerCost,e.playerContact,e.playerDuration].join(' ')];
 writeFileSync(new URL('scene.txt',out),solo.join('\n')+'\n');
 // Separate original group fixture preserves the solo content hash and saves.
 const peers=placement.roles.filter(r=>r.id!==actor.id&&r.rank===actor.rank&&r.roleTag===actor.roleTag);
 assert(peers.length>0,'Original group must supply at least one other compatible actor');
 const others=peers.map(r=>({...e,identity:r.id,position:[mm(r.x),mm(r.y),mm(r.z)],radius:mm(rank.radius)}));
 const groupMeta={...meta,others},groupIdentity=hash(JSON.stringify(groupMeta)),groupOut=new URL('encounter-group/',base);
 mkdirSync(groupOut,{recursive:true});writeFileSync(new URL('world.glb',groupOut),glb);
 writeFileSync(new URL('scene.json',groupOut),JSON.stringify({...groupMeta,identity:groupIdentity},null,2));
 const group=[...solo];group[0]=sceneHeader(groupIdentity,glb.length,0);
 group.push('SBROSTER1 '+others.length,...others.map(a=>[JSON.stringify(a.identity),...a.position,a.health,a.speed,a.range,a.power,a.height,a.radius,a.opening,a.contact,a.duration,a.cooldown].join(' ')));
 writeFileSync(new URL('scene.txt',groupOut),group.join('\n')+'\n');
 // An isolated equipped version of the same original group, with a distinct
 // content identity. This is not an inventory grant or a new item definition.
 const wand=createTrainingDefinitions().training_wand;
 const equipped={...groupMeta,equipment:{id:'training_wand',profile:1,power:units(wand.dmg),reach:mm(wand.reach),asset:wand.asset}};
 const wandIdentity=hash(JSON.stringify(equipped)),wandOut=new URL('encounter-wand/',base);
 mkdirSync(wandOut,{recursive:true});writeFileSync(new URL('world.glb',wandOut),glb);
 writeFileSync(new URL('scene.json',wandOut),JSON.stringify({...equipped,identity:wandIdentity},null,2));
 const equippedScene=[...group];equippedScene[0]=sceneHeader(wandIdentity,glb.length,0);
 equippedScene[7]=['SBENCOUNTER1',JSON.stringify(e.identity),...e.position,...e.bounds,e.health,e.speed,e.range,e.power,e.height,e.opening,e.contact,e.duration,e.cooldown,units(wand.dmg),mm(wand.reach),e.playerCost,e.playerContact,e.playerDuration].join(' ');
 equippedScene.push('SBEQUIP1 1');writeFileSync(new URL('scene.txt',wandOut),equippedScene.join('\n')+'\n');
 console.log('PASS original equipped wand fixture',wand.asset);
 console.log('PASS original group roster export',e.identity,...others.map(a=>a.identity));
 console.log('PASS original source encounter export',e.identity,placement.id,motion.id);
}
