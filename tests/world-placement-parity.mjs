import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlayerStats} from '../src/core/entity-stats.js';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward} from '../src/core/combat-control.js';
import {createRuntimeCollisionBridge} from '../src/core/world-collision-runtime.js';
import {createStarterRegion} from '../src/core/world-layout.js';
import {normalizeWorldPlacements,surfacePolicy} from '../src/core/world-placement.js';
import {PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment} from '../src/render/materials/painterly-standard.js';
import {runPlacementParity,comparePlacementParity} from './fixtures/world-placement-parity.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i,a);return s.slice(i,j)};
const game=read('src/gameplay/gameplay.part.js');
const motion=read('src/entities/character/motion-experiment.js');
const load=new Function('requestAnimationFrame','createPlayerStats','DODGE','dodgeSpeed','followYawRate','framingYawRate','yawToward','createRuntimeCollisionBridge','createStarterRegion','normalizeWorldPlacements','surfacePolicy','PAINTERLY_GLSL','PAINTERLY_WATER_GLSL','PAINTERLY_PROFILES','createPainterlyEnvironment',[
 read('src/vendor/three-gltf.part.js'),read('src/world/region.part.js'),read('src/world/terrain-patch.part.js'),
 read('src/world/terrain-runtime.part.js'),read('src/render/world-render.part.js').replace(/^import .*\n/,''),
 slice(game,'var _n =','var CameraRig ='),slice(game,'function maktwoWorldRay','function shiftCameraWithinWorld'),slice(game,'function mesh(geo,','function box(g,'),
 slice(game,'function rockGeometry(','function rockMaterial('),slice(game,'function renderedCollisionTriangles(','function explainSkillError('),
 slice(motion,'export function sampleLabGround(','// Detached driver experiment').replace('export ',''),
 `return async (lab)=>{
 const scene=new Scene();
 WorldCollision=createRuntimeCollisionBridge({query,inside,local,playerContact,roofInFoot,roofInOuter,roofSurfaceLocal,stairUV,stairMinV:STAIR_MIN_V,stairMaxV:STAIR_MAX_V,removePrimitive:eraseStaticRecord});
 const region=lab?{id:'motion-lab'}:createStarterRegion(SERNBELD);
 WorldCollision.setRegion(region.id);
 if(lab){const fixtures=createMotionLabFixtures(scene);installMotionLabGround(fixtures);}
 else{await generateWorld(region,()=>{});installGeneratedWorldGround(region);}
 return {placements:worldPlacementAccess(scene,region.id),playerTerrain,scene};
 };`
].join('\n'));
const build=()=>load(queueMicrotask,createPlayerStats,DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,createRuntimeCollisionBridge,createStarterRegion,normalizeWorldPlacements,surfacePolicy,PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment);
const world=await build()(false),lab=await build()(true);
assert.equal(world.playerTerrain(0,-37),12);
assert.equal(lab.playerTerrain(0,-37),0);
const result=comparePlacementParity(runPlacementParity(world,[0,12,-37]),runPlacementParity(lab,[0,0,-37]));
console.log('PASS identical authored placement parity (actual terrain, lab provider, renderer meshes, collision and Player): '+JSON.stringify(result));
