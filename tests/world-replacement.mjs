import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlayerStats} from '../src/core/entity-stats.js';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward} from '../src/core/combat-control.js';
import {createRuntimeCollisionBridge} from '../src/core/world-collision-runtime.js';
import {createStarterRegion,stageWorldLocation,stageStarterLivingState,createStarterLivingContent} from '../src/core/world-layout.js';
import {PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment} from '../src/render/materials/painterly-standard.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const slice=(source,start,end)=>{
  const i=source.indexOf(start),j=source.indexOf(end,i);
  assert(i>=0&&j>i,'Missing runtime section '+start);
  return source.slice(i,j);
};
const game=read('src/gameplay/gameplay.part.js');
// Same generated terrain, triangle support and Player code used by the actual
// boot path, including the live authored heightfield edits.
const load=new Function('requestAnimationFrame','createPlayerStats','DODGE','dodgeSpeed','followYawRate','framingYawRate','yawToward','createRuntimeCollisionBridge','createStarterRegion','stageWorldLocation','PAINTERLY_GLSL','PAINTERLY_WATER_GLSL','PAINTERLY_PROFILES','createPainterlyEnvironment',[
  read('src/vendor/three-gltf.part.js'),
  read('src/world/region.part.js'),
  read('src/world/terrain-patch.part.js'),
  read('src/world/terrain-runtime.part.js'),
  read('src/render/world-render.part.js').replace(/^import .*\n/,''),
  slice(game,'var TOWN =','function mat'),
  slice(game,'var C =','function createCutstoneBridge'),
  slice(game,'var _n =','var CameraRig ='),
  slice(game,'var NavGrid = class','var NAMED ='),
  slice(game,'function maktwoWorldRay','function shiftCameraWithinWorld'),
  `return async () => {
    const region=createStarterRegion(SERNBELD);
    WorldCollision=createRuntimeCollisionBridge({query,inside,local,playerContact,roofInFoot,roofInOuter,roofSurfaceLocal,stairUV,stairMinV:STAIR_MIN_V,stairMaxV:STAIR_MAX_V});
    WorldCollision.setRegion(region.id);
    await generateWorld(region,()=>{});
    WorldCollision.terrain({heights:World.H,gridN:GRID_N,cell:CFG.cell,half:CFG.half});
    const bounds={center:[0,0,0],half:[BOUND,1000,BOUND]};
    WorldCollision.water({collisionId:region.id+":sea",bounds,contains:(x,z)=>sample(x,z)<CFG.seaLevel,surfaceAt:()=>CFG.seaLevel,bottomAt:sample});
    const player=new Player();
    return {region,legacyRegion:SERNBELD,player,World,WorldCollision,playerTerrain,playerContacts,waterLevel,STAIRS,TERRACES,BUILDINGS,PIERS,stageWorldLocation};
  };`
].join('\n'));
const d=await load(queueMicrotask,createPlayerStats,DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,createRuntimeCollisionBridge,createStarterRegion,stageWorldLocation,PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment)();
assert.equal(d.region.id,'sernbeld-starter');
for(const field of ['coast','tiers','rivers','islets','farIslands','beaches','flowers'])assert.deepEqual(d.region[field],d.legacyRegion[field],field);
assert(d.World.roads.length>0&&d.World.rivers.length>0);
// Regression: actual grid vertices at former 70m-road-boundary trenches
// and repaired dry closed pits; both mesh and physics consume this grid.
const height=(x,z)=>d.World.H[Math.round((z+1280)/2.5)*1025+Math.round((x+1280)/2.5)];
for(const [x,z] of [[-127.5,-672.5],[-147.5,-837.5],[157.5,-717.5],[422.5,-532.5],[895,-260],[425,865],[-25,-330],[345,-890],[795,-305],[-890,470]]){
 const rim=Math.min(height(x-5,z),height(x+5,z),height(x,z-5),height(x,z+5));
 assert(rim-height(x,z)<4,'Deep terrain depression remains at '+[x,z]);
}

assert.deepEqual(d.region.landmarks.map(l=>l.kind),['great_tree']);
assert(!d.region.pads.some(p=>['kael_town','monastery','bridge_n','bridge_ne'].includes(p.id)));
assert(!d.World.kaelNav&&!d.World.kaelPaths);
assert.equal(d.STAIRS.length+d.TERRACES.length+d.BUILDINGS.length+d.PIERS.length,0);
assert(d.WorldCollision.hasSurfaceKind('terrain'));
assert.equal(d.WorldCollision.debugSnapshot().counts.terrain,1);
const legacy={v:1,pos:[455,78,-480],yaw:1,waypoints:['카엘 항구','북쪽 고원'],picked:{'herb:1':12},money:17,inv:{wind_blossom:3},guild:{registered:true,done:4},requests:[{id:'old'}],regionEntities:{sernbeld:{'resident:sernbeld:0':{lineI:2}}}};
const migrated=stageWorldLocation(legacy,d.region,d.player,d.waterLevel,d.playerContacts);
assert.equal(migrated.worldLayoutId,d.region.layoutId);
assert(Math.abs(migrated.pos[0]-d.region.spawn.x)<.001&&Math.abs(migrated.pos[2]-d.region.spawn.z)<.001&&migrated.pos[1]>0);
assert.deepEqual(migrated.retiredKaelLocation.pos,legacy.pos);
assert.deepEqual(migrated.waypoints,['북쪽 고원']);
assert.deepEqual(stageWorldLocation({...migrated,waypoints:['시작 지점']},d.region,d.player,d.waterLevel,d.playerContacts).waypoints,['시작 지점','북쪽 고원']);
assert.deepEqual(migrated.requests,legacy.requests);
assert.deepEqual(migrated.regionEntities,legacy.regionEntities);
assert.equal(migrated.money,17);
assert.deepEqual(migrated.inv,legacy.inv);
assert.deepEqual(legacy.pos,[455,78,-480]);
assert.equal(stageWorldLocation(migrated,d.region,d.player,d.waterLevel,d.playerContacts),migrated);
const fresh=stageWorldLocation({v:1,pos:null,waypoints:[],picked:{}},d.region,d.player,d.waterLevel,d.playerContacts);
assert.deepEqual(fresh.pos,migrated.pos);
const start=d.player.pos.clone();
const input={move:()=>({x:1,y:0,mag:1}),run:()=>false,consumeJump:()=>false};
for(let i=0;i<120;i++){
  d.player.advance(1/60,input);
  assert(Number.isFinite(d.player.pos.y));
  assert(d.player.pos.y>=d.playerTerrain(d.player.pos.x,d.player.pos.z)-.004);
  assert.equal(d.playerContacts(d.player.pos.x,d.player.pos.z,d.player.pos.y).length,0);
}
assert(d.player.onGround&&d.player.pos.distanceTo(start)>3);
const blocked={v:1,pos:[1,2,3]};
assert.throws(()=>stageWorldLocation(blocked,d.region,d.player,()=>100,d.playerContacts),/not safe/);
assert.deepEqual(blocked.pos,[1,2,3]);
console.log('PASS starter world generated from production source, real collision registration, fresh/legacy spawn, save preservation and walking');

const retired={version:1,worldTick:10,nextSerial:42,seed:5,scheduler:[],events:[],requests:[{id:'request:41',npcId:'vendor0'}],operationReceipts:[],regionSignals:{}};
const original={...legacy,livingWorld:retired};
const active=stageStarterLivingState(original,20);
assert.deepEqual(active.retiredKaelLivingWorld,retired);
assert.equal(active.livingWorld.nextSerial,42);
assert.deepEqual(active.livingWorld.requests,[]);
assert.equal(active.money,original.money);
assert.equal(stageStarterLivingState(active,21),active);
assert.deepEqual(original.livingWorld,retired);
assert.equal(d.region.townV14.revision,'town-v14');assert.equal(d.region.townV14.streets.length,12);
assert.equal(d.region.residents.length,35);
assert.equal(d.region.townV14.buildings.length,121);
assert.equal(new Set(d.region.residents.map(n=>n.id)).size,35);
assert.equal(new Set(d.region.residents.map(n=>n.name)).size,35);
assert(d.region.townV14.buildings.every(b=>b.purpose&&b.workerIds.every(id=>d.region.residents.some(n=>n.id===id))&&b.residentIds.every(id=>d.region.residents.some(n=>n.id===id))));
assert(d.region.townV14.buildings.filter(b=>['shop','workshop','stall','farm','guard','barn'].includes(b.type)).every(b=>b.workerIds.length>0));
assert(d.region.residents.every(n=>n.day.every(e=>d.region.places[e[1]])));
assert(d.region.townV14.buildings.every(b=>['private','exterior-only'].includes(b.entryPolicy)));
assert(d.region.residents.every(n=>Array.isArray(d.region.townV14.approachCandidates[n.homePlace])));
assert.equal(createStarterLivingContent(d.region.id).definitions.profiles[0].id,d.region.residents[0].id);
console.log('PASS starter authored layout and retired scheduler preservation');
