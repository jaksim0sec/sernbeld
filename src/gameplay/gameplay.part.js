import {createEntityHealthArcs} from './src/ui/entity-health-arcs.js';
import {createTownV14Visuals,townV14Excludes,TOWN_V14_LAYOUT,TOWN_V14_YAW,townProject} from './src/world/town-v14.js';
import {createSerneldItems,serneldArchive,serneldWeaponAssets,serneldGroupSites,serneldInspectionLabel} from './src/core/serneld-content.js';
import {isRetiredSerneldInterior,serneldFieldPlacements,createHighlandRuins} from './src/core/serneld-layout.js';
import {createSerneldRuntime} from './src/core/serneld-runtime.js';
import {loadStudioSource,loadStudioLod} from './src/entities/character/studio-source.js';
import {createTrainingDefinitions,createTrainingPresentation,quarantineWorldTestWeapons,migrateTrialWeaponSave} from './src/entities/character/training-weapons.js';
import {createWorldAssetMaterialAdapter} from './src/render/gltf-world-material.js';
import {createStudioGeometry} from './src/entities/character/studio-geometry.js';
import {createStudioModel} from './src/entities/character/studio-model.js';
import {resolveNpcAppearance} from './src/entities/character/appearance.js';
import {advanceTurn,combatTurn,locomotionTurn,nearestTurn,turnFrameTime} from './src/entities/character/presentation-turn.js';
import {loadCombatReactions,startCombatReaction,advanceCombatReaction,canReplaceCombatReaction,reactionLocked,interruptsPlayerCast,poseCombatReaction} from './src/entities/character/combat-reaction.js';
import {createCharacterRuntime,initialViewPitch,THIRD_PERSON_DEFAULT_PITCH} from './src/entities/character/studio-integration.js';
import {createPreviewScene} from './src/render/preview-scene.js';
import {mountWeapon as mountBagPreviewWeapon} from './src/entities/character/avatar-motion.js';
import {applyWeaponCarry as applyBagPreviewCarry,hasCarryPose as hasBagPreviewCarry} from './src/entities/character/weapon-carry.js';
import {motionManifest,readMotionState,measureRig,capturePose,createMotionTrace,sampleLabGround,replayMotion} from './src/entities/character/motion-experiment.js';
import {createGameEvents} from './src/core/game-events.js';
import {createCombatEncounter} from './src/core/combat-encounter.js';
import {TARGETING,DODGE,approachDistance,followYawRate,framingYawRate,dodgeSpeed,yawToward,blendView} from './src/core/combat-control.js';
import {createEntityRegistry} from './src/core/entity-registry.js';
import {createCombatResolver,createCombatHealth,applyCombatReaction} from './src/core/combat-resolver.js';
import {createEntityStats,createPlayerStats,checkpointPlayerStats,skillActorFromStats} from './src/core/entity-stats.js';
import {createResourceSkillRunner} from './src/core/skill-runner.js';
import {prepareThrustStage,createPlayerSkillAim,labActionPolicy,createLabActionPlan,createAuthoredContactHandler} from './src/core/combat-actions.js';
import {getManaNature,manaNatureProfiles,tintMagicColor} from './src/core/mana-natures.js';
import {skillImpactStyle,skillFragments,productionSkillFragment,basicFragmentForWeapon} from './src/core/skill-fragments.js';
import {rebalanceShare} from './src/ui/skill-orbit-model.js';
import {createItemRuntime, extendItemDefinitions, itemDefinitionGrade} from './src/core/shared-items.js';
import {createRegionLifecycle} from './src/core/region-lifecycle.js';
import {createNpcStateStore,selectNpcLine,npcLinePool,runNpcAction,createDialogueSession,createTopicSession} from './src/core/npc-dialogue.js';
import {validateSkill, validateStoredSkill, compileSkill, MAX_PHYSICAL_ACTIONS} from './src/core/skill-engine.js';
import {createSkillLibrary} from './src/core/skill-library.js';
import {createSkillCycle,cycleActorFromStats,previewLegacyCycle,validateCycle} from './src/core/skill-cycle.js';
import {createSkillWorkbench} from './src/ui/skill-workbench.js';
import {createOrientationPreference,mountOrientationSetting} from './src/ui/screen-orientation.js';
import {createLivingWorldRuntime} from './src/core/living-world-runtime.js';
import {createStarterRegion,stageWorldLocation,stageStarterLivingState,createStarterLivingContent,stageStarterGatherClock,starterGatherNow,isStarterFarmCrop,isStarterLogicalGather,STARTER_PRODUCTION_PLACES} from './src/core/world-layout.js';
import {normalizeWorldPlacements,surfacePolicy} from './src/core/world-placement.js';
import {createNavGridRouteAdapter,residentWalkSpeed,gameClockTick,createResidentSimulationSet} from './src/core/npc-movement.js';
import {createRuntimeCollisionBridge} from './src/core/world-collision-runtime.js';
import {createResidentActivityCache,residentActivityStamp,captureResidentActivity,restoreResidentActivity,seedResidentActivity,distributedResidentDay,residentDestinationClear,pickResidentWanderPoint} from './src/core/resident-activity.js';
// The renderer's existing geometry remains the authoritative solver; this
// bridge records the very same authored proxies with stable query policies.
WorldCollision=createRuntimeCollisionBridge({query,inside,local,playerContact,roofInFoot,roofInOuter,roofSurfaceLocal,stairUV,stairMinV:STAIR_MIN_V,stairMaxV:STAIR_MAX_V,removePrimitive:eraseStaticRecord});
const residentActivityCache=createResidentActivityCache();
var TINT = {
  stone: [0.82, 0.8, 0.75],
  roof: [0.8, 0.47, 0.36],
  wood: [0.62, 0.5, 0.4],
  accent: [0.55, 0.7, 0.92],
  canopy: [0.93, 0.7, 0.82],
  sail: [0.95, 0.93, 0.88]
};
var mats = {};
var TOWN = { houses: [] };
function mat(name) {
  if (mats[name]) return mats[name];
  return mats[name] = makeLitMaterial({
    uniforms: { uTint: { value: new Vector3(...TINT[name]) } },
    head: (
      /* glsl */
      `uniform vec3 uTint;`
    ),
    body: (
      /* glsl */
      `
      vec3 bw=vWorld*.42;
      float hatch=smoothstep(.42,.58,fract(bw.x+bw.y*.8+bw.z*.6));
      alb=uTint*mix(1.,.86,hatch);
      eN=0.;
    `
    )
  });
}
var UP = new Vector3(0, 1, 0);
var _q = new Quaternion();
var _m = new Matrix4();
var _p = new Vector3();
var _s = new Vector3();
var boxGeo = new BoxGeometry(1, 1, 1);
var prismGeo = (() => {
  const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5, -0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, 0.5];
  const tri = [0, 2, 1, 3, 5, 4, 0, 3, 4, 0, 4, 2, 1, 2, 4, 1, 4, 5, 0, 1, 5, 0, 5, 3];
  const pos = [];
  for (const i of tri) pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();
function mesh(geo, m, x, y, z, yaw = 0) {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  o.castShadow = o.receiveShadow = true;
  return o;
}
function box(g, tint, x, y0, z, sx, sy, sz, yaw = 0, walk = true, collide = true) {
  const o = mesh(boxGeo, mat(tint), x, y0 + sy / 2, z, yaw);
  o.scale.set(sx, sy, sz);
  g.add(o);
  if (collide) addBox({ cx: x, cy: y0 + sy / 2, cz: z, hx: sx / 2, hy: sy / 2, hz: sz / 2, yaw, walk, climbable: true });
  return o;
}
function cyl(g, tint, x, y0, z, r0, r1, h, collide = true, seg = 16) {
  const o = mesh(new CylinderGeometry(r1, r0, h, seg), mat(tint), x, y0 + h / 2, z);
  g.add(o);
  if (collide) addCyl({ x, z, r: Math.max(r0, r1), y0, y1: y0 + h });
  return o;
}
var off = (x, z, yaw, lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
var BUILDERS = {
  windmill(g, L) {
    const y = sample(L.x, L.z) - 0.5;
    cyl(g, "stone", L.x, y, L.z, 4.8, 3.4, 13);
    g.add(mesh(new ConeGeometry(4.2, 4.5, 16), mat("roof"), L.x, y + 15.2, L.z));
    const hub = new Group();
    hub.position.set(L.x, y + 11.5, L.z + 4.2);
    for (let k = 0; k < 4; k++) {
      const arm = new Group();
      arm.rotation.z = k * Math.PI / 2;
      const blade2 = new Mesh(boxGeo, mat("wood"));
      blade2.scale.set(1.6, 11, 0.25);
      blade2.position.y = 6;
      blade2.castShadow = true;
      arm.add(blade2);
      hub.add(arm);
    }
    g.add(hub);
    g.userData.spin = g.userData.spin || [];
    g.userData.spin.push(hub);
  },
  monastery(g, L) {
    const yaw = L.yaw || 0, y = sample(L.x, L.z) - 0.5;
    let [x, z] = off(L.x, L.z, yaw, 0, 0);
    box(g, "stone", x, y, z, 44, 16, 22, yaw);
    const r = mesh(prismGeo, mat("roof"), x, y + 16, z, yaw);
    r.scale.set(23, 8, 45);
    r.rotation.y = yaw + Math.PI / 2;
    g.add(r);
    [x, z] = off(L.x, L.z, yaw, 18, -15);
    box(g, "stone", x, y, z, 9, 30, 9, yaw);
    g.add(mesh(new ConeGeometry(6.4, 15, 4), mat("accent"), x, y + 37.5, z, yaw + Math.PI / 4));
    [x, z] = off(L.x, L.z, yaw, -4, 28);
    cyl(g, "stone", x, y, z, 3.4, 3.4, 1.3);
    for (const s of [-1, 1]) {
      [x, z] = off(L.x, L.z, yaw, s * 20, 30);
      box(g, "stone", x, y, z, 3, 6, 18, yaw);
    }
  },
  gazebo(g, L) {
    const y = sample(L.x, L.z);
    cyl(g, "stone", L.x, y - 0.6, L.z, 7.5, 7.5, 1.2, true, 24);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      cyl(g, "stone", L.x + Math.cos(a) * 6.2, y + 0.6, L.z + Math.sin(a) * 6.2, 0.4, 0.4, 5.2, true, 8);
    }
    g.add(mesh(new SphereGeometry(7.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat("accent"), L.x, y + 5.6, L.z));
  },
  shrine(g, L) {
    const y = sample(L.x, L.z);
    cyl(g, "stone", L.x, y - 0.8, L.z, 13, 13, 1.6, true, 28);
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      box(g, "stone", L.x + Math.cos(a) * 9.5, y + 0.8, L.z + Math.sin(a) * 9.5, 1.6, 10, 1.6);
    }
    const ring2 = mesh(new TorusGeometry(7, 0.55, 8, 40), mat("accent"), L.x, y + 10, L.z);
    g.add(ring2);
    const cr = mesh(new OctahedronGeometry(2.4), mat("accent"), L.x, y + 10, L.z);
    cr.scale.y = 1.6;
    cr.userData.dynamic = true;
    g.add(cr);
    g.userData.spin = g.userData.spin || [];
    g.userData.spin.push(cr);
  },
  bridge(g, L) {
    const [ax, az] = L.a, [bx, bz] = L.b, dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
    const cx = (ax + bx) / 2, cz = (az + bz) / 2, W = L.width;
    box(g, "stone", cx, L.y - 2, cz, len, 2, W, yaw);
    for (const s of [-1, 1]) {
      const [x, z] = off(cx, cz, yaw, 0, s * (W / 2 - 0.25));
      box(g, "stone", x, L.y, z, len, 1.1, 0.5, yaw, false);
    }
    for (let t = 0.12; t < 0.9; t += 0.19) {
      const x = ax + dx * t, z = az + dz * t, gy = sample(x, z);
      if (L.y - gy > 18) cyl(g, "stone", x, gy - 2, z, 3.2, 2.4, L.y - 2 - gy + 2, true, 10);
    }
    for (const [ex, ez] of [[ax, az], [bx, bz]]) for (const s of [-1, 1]) {
      const [x, z] = off(ex, ez, yaw, 0, s * (W / 2 + 2.6));
      box(g, "accent", x, sample(x, z) - 1, z, 4.2, 16, 4.2, yaw);
    }
  },
  pier(g, L) {
    const [bx, bz] = L.b, len0 = Math.hypot(bx - L.a[0], bz - L.a[1]);
    const ux = (bx - L.a[0]) / len0, uz = (bz - L.a[1]) / len0, ax = L.a[0] - ux * 10, az = L.a[1] - uz * 10;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
    box(g, "wood", (ax + bx) / 2, -4, (az + bz) / 2, len, 7, 5, yaw);
  },
  ship(g, L) {
    const yaw = L.yaw || 0;
    box(g, "wood", L.x, -2, L.z, 26, 6, 8, yaw);
    const [mx, mz] = off(L.x, L.z, yaw, 2, 0);
    cyl(g, "wood", mx, 4, mz, 0.35, 0.3, 18, true, 8);
    const sail = mesh(new PlaneGeometry(10, 11), mat("sail"), mx, 13, mz, yaw);
    sail.material.side = DoubleSide;
    g.add(sail);
  },
  arch(g, L) {
    const yaw = L.yaw || 0, y = sample(L.x, L.z) - 0.6;
    for (const s of [-1, 1]) {
      const [x, z] = off(L.x, L.z, yaw, s * 4.6, 0);
      box(g, "stone", x, y, z, 1.9, 9.5, 1.9, yaw);
    }
    box(g, "stone", L.x, y + 9.5, L.z, 11.4, 1.7, 2.1, yaw);
  },
  building(g, L) {
    const y = sample(L.x, L.z) - 0.5;
    box(g, L.tint === "accent" ? "stone" : L.tint, L.x, y, L.z, L.w, L.h, L.d, L.yaw, false);
    const r = mesh(prismGeo, mat("roof"), L.x, y + L.h, L.z, L.yaw);
    r.scale.set(L.w + 1.4, L.d * 0.55, L.d + 1.4);
    r.rotation.y = L.yaw + Math.PI / 2;
    g.add(r);
    const [dx, dz] = off(L.x, L.z, L.yaw, 0, L.d / 2 + 0.3);
    box(g, L.tint === "accent" ? "accent" : "wood", dx, y, dz, 3, 3.6, 0.6, L.yaw, false);
    const [sx, sz] = off(L.x, L.z, L.yaw, L.w * 0.3, L.d / 2 + 0.6);
    box(g, "accent", sx, y + 3.2, sz, 2.4, 1.2, 0.2, L.yaw, false, false);
  },
  board(g, L) {
    const y = sample(L.x, L.z) - 0.2;
    for (const s of [-1, 1]) {
      const [px2, pz2] = off(L.x, L.z, L.yaw, s * 1.4, 0);
      box(g, "wood", px2, y, pz2, 0.18, 2.6, 0.18, L.yaw, false);
    }
    box(g, "wood", L.x, y + 1, L.z, 3, 1.5, 0.12, L.yaw, false);
    box(g, "sail", L.x, y + 1.15, L.z, 2.6, 1.15, 0.16, L.yaw, false, false);
  },
  stall(g, L) {
    const y = sample(L.x, L.z) - 0.2;
    box(g, "wood", L.x, y, L.z, 4, 1.1, 2, L.yaw, false);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const [px2, pz2] = off(L.x, L.z, L.yaw, s * 1.9, t * 0.9);
      box(g, "wood", px2, y, pz2, 0.15, 2.6, 0.15, L.yaw, false, false);
    }
    const a = mesh(prismGeo, mat("roof"), L.x, y + 2.5, L.z, L.yaw);
    a.scale.set(2.6, 0.7, 4.4);
    a.rotation.y = L.yaw + Math.PI / 2;
    g.add(a);
  },
  town(g, L) {
    const R = World.region, padIdx = R.pads.findIndex((p) => p.id === L.pad), pf = World.F.pads[padIdx].f, pad = R.pads[padIdx];
    const rnd = mulberry32(L.seed || 1), xs = pad.poly.map((p) => p[0]), zs = pad.poly.map((p) => p[1]);
    const houses = [], gridYaw = 0.3;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 21) for (let z = Math.min(...zs); z < Math.max(...zs); z += 21) {
      const px2 = x + (rnd() - 0.5) * 8, pz2 = z + (rnd() - 0.5) * 8;
      if (pf.sample(px2, pz2) < 9) continue;
      const rf = World.F.road;
      rf.sample(px2, pz2);
      if (rf.d < rf.b * 0.5 + 7) continue;
      if (Math.hypot(px2 - L.plaza[0], pz2 - L.plaza[1]) < L.plazaR) continue;
      if (World.F.coast.sample(px2, pz2) < 26) continue;
      if (R.landmarks.some((b) => (b.kind === "building" || b.kind === "stall") && Math.hypot(px2 - b.x, pz2 - b.z) < (b.w ? Math.max(b.w, b.d) * 0.75 + 9 : 9))) continue;
      const gy = sample(px2, pz2);
      if (Math.abs(gy - pad.h) > 2.5) continue;
      if (rnd() < 0.18) continue;
      houses.push({ x: px2, z: pz2, y: gy - 0.4, w: 8 + rnd() * 6, d: 7 + rnd() * 5, h: 5 + rnd() * 5, yaw: gridYaw + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.12 });
    }
    const walls = new InstancedMesh(boxGeo, mat("stone"), houses.length), roofs = new InstancedMesh(prismGeo, mat("roof"), houses.length);
    houses.forEach((hs, i) => {
      _q.setFromAxisAngle(UP, hs.yaw);
      walls.setMatrixAt(i, _m.compose(_p.set(hs.x, hs.y + hs.h / 2, hs.z), _q, _s.set(hs.w, hs.h, hs.d)));
      roofs.setMatrixAt(i, _m.compose(_p.set(hs.x, hs.y + hs.h, hs.z), _q, _s.set(hs.w + 1, hs.w * 0.42, hs.d + 1)));
      addBox({ cx: hs.x, cy: hs.y + hs.h / 2, cz: hs.z, hx: hs.w / 2, hy: hs.h / 2, hz: hs.d / 2, yaw: hs.yaw, walk: false });
      addRoof({ shape: "gable", cx: hs.x, cz: hs.z, yaw: hs.yaw, hx: hs.w / 2, hz: hs.d / 2, ox: (hs.w + 1) / 2, oz: (hs.d + 1) / 2, base: hs.y + hs.h, rise: hs.w * 0.42, half: (hs.w + 1) / 2, acrossX: true, solid: true });
    });
    for (const im of [walls, roofs]) {
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
    }
    const py2 = sample(L.plaza[0], L.plaza[1]);
    cyl(g, "stone", L.plaza[0], py2 - 0.3, L.plaza[1], 4.5, 4.5, 1.1, true, 20);
    cyl(g, "accent", L.plaza[0], py2 + 0.8, L.plaza[1], 0.8, 0.6, 3.2, true, 10);
    TOWN.houses = houses.map((h) => ({ ...h, door: off(h.x, h.z, h.yaw, 0, h.d / 2 + 1.2) }));
  }
};
function mergeStatic(g) {
  const byMat = /* @__PURE__ */ new Map();
  g.updateMatrixWorld(true);
  for (const o of [...g.children]) {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dynamic) continue;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(geo);
    g.remove(o);
  }
  for (const [m, geos] of byMat) {
    const n = geos.reduce((a, q) => a + q.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const q of geos) {
      pos.set(q.attributes.position.array, o);
      nor.set(q.attributes.normal.array, o);
      o += q.attributes.position.array.length;
      q.dispose();
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("normal", new BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const merged = new Mesh(geo, m);
    merged.castShadow = merged.receiveShadow = true;
    merged.matrixAutoUpdate = false;
    g.add(merged);
  }
}
function buildBlockout(region) {
  const g = new Group();
  g.name = "blockout";
  for (const L of region.landmarks) BUILDERS[L.kind]?.(g, L);
  mergeStatic(g);
  g.userData.update = (t) => {
    for (const s of g.userData.spin || []) s.rotation[s.isGroup ? "z" : "y"] = t * (s.isGroup ? 0.6 : 0.5);
  };
  return g;
}
function buildWaypoints(region) {
  const g = new Group(), list = [];
  const gemMat = () => new ShaderMaterial({
    uniforms: { uOn: { value: 0 } },
    vertexShader: (
      /* glsl */
      `varying vec3 vN, vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`
    ),
    fragmentShader: (
      /* glsl */
      `uniform float uOn; varying vec3 vN, vW; void main(){ vec3 V=normalize(cameraPosition-vW); float f=pow(1.-abs(dot(normalize(vN),V)),2.);
      vec3 on=mix(vec3(.45,.86,1.),vec3(1.),f*.8), off=mix(vec3(.36,.44,.52),vec3(.72,.80,.86),f*.7); gl_FragColor=vec4(mix(off,on,uOn),1.); }`
    )
  });
  const beamMat = new MeshBasicMaterial({ color: 10479871, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending });
  const gemGeo = new OctahedronGeometry(0.75), beamGeo = new CylinderGeometry(0.07, 0.07, 9, 6, 1, true);
  for (const w of region.waypoints) {
    const y = groundAt(w.x, w.z, 1e4);
    const m = new Mesh(gemGeo, gemMat());
    m.position.set(w.x, y + 2.4, w.z);
    m.scale.y = 1.5;
    const b = new Mesh(beamGeo, beamMat);
    b.position.set(w.x, y + 4.5, w.z);
    b.visible = false;
    m.userData.dynamic = b.userData.dynamic = true;
    cyl(g, "stone", w.x, y - 0.4, w.z, 1.5, 1.8, 0.8, true, 8);
    g.add(m, b);
    list.push({ ...w, y, mesh: m, beam: b, on: false });
  }
  mergeStatic(g);
  g.userData.update = (t) => {
    for (const w of list) {
      w.mesh.rotation.y = t * (w.on ? 0.8 : 0.25);
      w.mesh.position.y = w.y + 2.4 + (w.on ? Math.sin(t * 1.6 + w.x) * 0.15 : 0);
    }
  };
  g.userData.setOn = (name, on) => {
    const w = list.find((v) => v.name === name);
    if (w) {
      w.on = on;
      w.mesh.material.uniforms.uOn.value = on ? 1 : 0;
      w.beam.visible = on;
    }
  };
  g.userData.list = list;
  return g;
}
var C = {
  stone: [0.77, 0.81, 0.81],
  stoneL: [0.91, 0.92, 0.89],
  stoneD: [0.62, 0.69, 0.71],
  cap: [0.96, 0.95, 0.9],
  plaster: [0.96, 0.95, 0.89],
  plaster2: [0.99, 0.97, 0.92],
  plaster3: [0.91, 0.91, 0.85],
  wood: [0.49, 0.38, 0.31],
  woodL: [0.67, 0.56, 0.44],
  deck: [0.7, 0.55, 0.39],
  roof: [0.67, 0.31, 0.25],
  roof2: [0.77, 0.4, 0.29],
  roof3: [0.51, 0.27, 0.25],
  slate: [0.34, 0.45, 0.57],
  dark: [0.17, 0.15, 0.17],
  glass: [0.26, 0.36, 0.46],
  frame: [0.97, 0.95, 0.9],
  green: [0.45, 0.7, 0.36],
  greenD: [0.32, 0.55, 0.3],
  lav: [0.74, 0.68, 0.96],
  pink: [0.96, 0.66, 0.78],
  blue: [0.24, 0.42, 0.74],
  white: [0.97, 0.96, 0.93],
  gold: [0.93, 0.78, 0.42],
  red: [0.8, 0.3, 0.26],
  water: [0.45, 0.78, 0.88],
  sail: [0.97, 0.95, 0.89],
  light: [1, 0.93, 0.66],
  awn: [[0.86, 0.32, 0.28], [0.27, 0.48, 0.8], [0.95, 0.78, 0.36], [0.45, 0.7, 0.4]]
};
var PAT = { plain: 0, stone: 1, roof: 2, timber: 3, plank: 4, cobble: 5 };
var Geo = class {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.t = [];
  }
  tri(a, b, c, col, pat) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const v of [a, b, c]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nx, ny, nz);
      this.c.push(col[0], col[1], col[2]);
      this.t.push(pat);
    }
  }
  quad(a, b, c, d, col, pat) {
    this.tri(a, b, c, col, pat);
    this.tri(a, c, d, col, pat);
  }
  // box: centre x,z, bottom y0, size sx (local x) sy sz (local z), yaw; faces: skip bottom unless asked
  box(x, y0, z, sx, sy, sz, yaw, col, pat = 0, opt = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
    const P2 = (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const v = [P2(-hx, y0, -hz), P2(hx, y0, -hz), P2(hx, y0, hz), P2(-hx, y0, hz), P2(-hx, y1, -hz), P2(hx, y1, -hz), P2(hx, y1, hz), P2(-hx, y1, hz)];
    const top = opt.topCol || col;
    if (opt.top !== false) this.quad(v[4], v[7], v[6], v[5], top, opt.topPat ?? pat);
    this.quad(v[3], v[2], v[6], v[7], col, pat);
    this.quad(v[1], v[0], v[4], v[5], col, pat);
    this.quad(v[2], v[1], v[5], v[6], col, pat);
    this.quad(v[0], v[3], v[7], v[4], col, pat);
    if (opt.bottom) this.quad(v[0], v[1], v[2], v[3], col, pat);
  }
  cyl(x, y0, z, r0, r1, h, seg, col, pat = 0, cap = true) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const b0 = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], b1 = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
      const t0 = [x + Math.cos(a0) * r1, y0 + h, z + Math.sin(a0) * r1], t1 = [x + Math.cos(a1) * r1, y0 + h, z + Math.sin(a1) * r1];
      this.quad(b0, t0, t1, b1, col, pat);
      if (cap && r1 > 0.01) this.tri([x, y0 + h, z], t1, t0, col, pat);
    }
  }
  cone(x, y0, z, r, h, seg, col, pat = 0, rot = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2 + rot, a1 = (i + 1) / seg * Math.PI * 2 + rot;
      this.tri([x + Math.cos(a0) * r, y0, z + Math.sin(a0) * r], [x, y0 + h, z], [x + Math.cos(a1) * r, y0, z + Math.sin(a1) * r], col, pat);
    }
  }
  // flat quad on a vertical face: centre (cx,cz) on the face, facing direction yaw, local u right
  panel(cx, y0, cz, yaw, w, h, col, out2 = 0.04, pat = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), fx = s * out2, fz = c * out2, rx = c * w / 2, rz = -s * w / 2;
    this.quad([cx - rx + fx, y0, cz - rz + fz], [cx + rx + fx, y0, cz + rz + fz], [cx + rx + fx, y0 + h, cz + rz + fz], [cx - rx + fx, y0 + h, cz - rz + fz], col, pat);
  }
  arch(cx, y0, cz, yaw, w, h, col, out2 = 0.05) {
    const r = w / 2, rh = h - r;
    this.panel(cx, y0, cz, yaw, w, rh, col, out2);
    const c = Math.cos(yaw), s = Math.sin(yaw), fx = s * out2, fz = c * out2, n = 8;
    const ctr = [cx + fx, y0 + rh, cz + fz];
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI;
      const p = (a) => [ctr[0] + Math.cos(a) * r * c, ctr[1] + Math.sin(a) * r, ctr[2] - Math.cos(a) * r * s];
      this.tri(ctr, p(a0), p(a1), col, 0);
    }
  }
  // gable roof: ridge along local x, overhang o, pitch height rh
  roof(x, y, z, w, d, rh, yaw, col, wallCol) {
    const c = Math.cos(yaw), s = Math.sin(yaw), o = 0.7, hx = w / 2 + o, hz = d / 2 + o;
    const P2 = (lx, yy, lz) => [x + lx * c + lz * s, yy, z - lx * s + lz * c];
    const y0 = y - 0.25;
    this.quad(P2(-hx, y0, hz), P2(hx, y0, hz), P2(hx, y + rh, 0), P2(-hx, y + rh, 0), col, PAT.roof);
    this.quad(P2(hx, y0, -hz), P2(-hx, y0, -hz), P2(-hx, y + rh, 0), P2(hx, y + rh, 0), col, PAT.roof);
    this.quad(P2(-hx, y0 - 0.25, hz), P2(-hx, y0, hz), P2(hx, y0, hz), P2(hx, y0 - 0.25, hz), C.wood, 0);
    this.quad(P2(hx, y0 - 0.25, -hz), P2(hx, y0, -hz), P2(-hx, y0, -hz), P2(-hx, y0 - 0.25, -hz), C.wood, 0);
    const gx = w / 2, gz = d / 2;
    this.tri(P2(gx, y, gz), P2(gx, y, -gz), P2(gx, y + rh * (gz / hz), 0), wallCol, PAT.timber);
    this.tri(P2(-gx, y, -gz), P2(-gx, y, gz), P2(-gx, y + rh * (gz / hz), 0), wallCol, PAT.timber);
    this.quad(P2(-hx, y0, hz), P2(-hx, y + rh, 0), P2(hx, y + rh, 0), P2(hx, y0, hz), C.woodL, 0);
    this.quad(P2(hx, y0, -hz), P2(hx, y + rh, 0), P2(-hx, y + rh, 0), P2(-hx, y0, -hz), C.woodL, 0);
  }
  // Preserve all triangles and attributes, but let camera/shadow frusta
  // reject spatial batches independently. Collision registration is unchanged.
  meshChunks(mat2, cell = 80) {
    const chunks = new Map();
    for (let i = 0; i < this.t.length; i += 3) {
      const p = i * 3;
      const x = (this.p[p] + this.p[p + 3] + this.p[p + 6]) / 3;
      const z = (this.p[p + 2] + this.p[p + 5] + this.p[p + 8]) / 3;
      const key = Math.floor(x / cell) + ":" + Math.floor(z / cell);
      let chunk = chunks.get(key);
      if (!chunk) chunks.set(key, chunk = new Geo());
      for (let k = 0; k < 9; k++) {
        chunk.p.push(this.p[p + k]); chunk.n.push(this.n[p + k]); chunk.c.push(this.c[p + k]);
      }
      for (let k = 0; k < 3; k++) chunk.t.push(this.t[i + k]);
    }
    return Array.from(chunks.values(), chunk => chunk.mesh(mat2));
  }
  mesh(mat2) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("aCol", new Float32BufferAttribute(this.c, 3));
    g.setAttribute("aPat", new Float32BufferAttribute(this.t, 1));
    g.computeBoundingSphere();
    const m = new Mesh(g, mat2);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
};
function townMaterial(side = FrontSide) {
  return makeLitMaterial({
    side,
    vhead: (
      /* glsl */
      `attribute vec3 aCol; attribute float aPat; varying vec3 vCol; varying float vPat;`
    ),
    vbody: (
      /* glsl */
      `vCol=aCol; vPat=aPat;`
    ),
    head: (
      /* glsl */
      `varying vec3 vCol; varying float vPat;
      float kh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float blockFace(vec2 uv,vec2 width){
        vec2 edge=min(uv,1.-uv);
        vec2 aa=min(vec2(.09),fwidth(uv))*0.6;
        vec2 face=smoothstep(width-aa,width+vec2(.023)+aa,edge);
        return face.x*face.y;
      }`
    ),
    body: (
      /* glsl */
      `
      if(!gl_FrontFacing) N=-N;
      vec3 c=vCol; vec3 w=vWorld; float pt=floor(vPat+.5);
      vec2 tangent=vec2(-N.z,N.x);
      tangent=length(tangent)>.02?normalize(tangent):vec2(1.,0.);
      vec2 plane=abs(N.y)>.96?w.xz:vec2(dot(w.xz,tangent),w.y);
      float detail=1.-smoothstep(22.,125.,distance(cameraPosition,w));
      float grain=texture2D(uNoise,plane*vec2(.27,.39)).a;
      float stain=texture2D(uNoise,plane*vec2(.035,.018)).g;
      float relief=0.;
      if(pt==1.){                                   // cut limestone and recessed mortar
        vec2 q=plane/vec2(2.78,1.28);
        q.x+=mod(floor(q.y),2.)*.5;
        vec2 f=fract(q)+(grain-.5)*.018, id=floor(q);
        float face=blockFace(f,vec2(.018,.028));
        float tint=kh(id), chips=smoothstep(.71,.94,grain);
        vec3 stone=c*(.9+.15*tint)*mix(vec3(.92,.95,1.),vec3(1.05,1.01,.93),tint);
        stone*=.91+.095*grain+.105*stain;
        stone-=vec3(.043,.053,.06)*chips*detail;
        c=mix(stone*vec3(.69,.70,.68),stone,mix(.84,face,.75+.25*detail));
        ao*=mix(.90,1.,face);
        relief=face*.041+(grain-.5)*.019;
      } else if(pt==2.){                            // overlapping terracotta tiles
        vec2 q=vec2(dot(w.xz,tangent)/.55,w.y/.31);
        q.x+=mod(floor(q.y),2.)*.5;
        vec2 f=fract(q);
        float face=blockFace(f,vec2(.032,.018));
        float roll=sin(f.x*3.141593);
        float tile=kh(floor(q));
        c*=mix(.88,1.13,tile)*(.94+.10*stain);
        c*=mix(1.,(.76+.23*roll)*(.85+.19*face)+.06*smoothstep(.1,.38,f.y),.37+.63*detail);
        relief=(roll*.034+f.y*.032)*face;
      } else if(pt==3.){                            // lime plaster and timber
        float fy=fract(w.y/3.1), fx=fract(plane.x/2.7);
        float hb=1.-smoothstep(.048,.072,fy);
        float vb=(1.-smoothstep(.046,.076,fx))*smoothstep(.07,.10,fy);
        float br=(1.-smoothstep(.019,.037,abs(fx-fy)))*step(.5,mod(floor(plane.x/2.7),2.));
        float beams=clamp(hb+vb+br,0.,1.);
        float plaster=.94+stain*.09+(grain-.5)*detail*.09;
        float wood=texture2D(uNoise,plane*vec2(.036,.61)).b;
        c=mix(c*plaster,vec3(.43,.30,.22)*(.83+.29*wood),beams*.92);
        relief=beams*.034+grain*.012;
      } else if(pt==4.){                            // deck boards with directional grain
        vec2 q=vec2(plane.x/.35,plane.y/3.4);
        q.y+=mod(floor(q.x),3.)*.33;
        float face=blockFace(fract(q),vec2(.025,.009));
        float wood=texture2D(uNoise,plane*vec2(.84,.042)).b;
        c*=mix(.70,1.,face)*(.89+.14*kh(floor(q)))*(.94+.13*wood);
        relief=face*.014+(wood-.5)*.012;
      } else if(pt==5.){                            // worn paving
        vec2 q=w.xz/vec2(.8,.6);
        q.x+=mod(floor(q.y),2.)*.5;
        float face=blockFace(fract(q)+(grain-.5)*.031,vec2(.028,.04));
        c*=mix(.71,1.,mix(.82,face,.44+.56*detail))*(.92+.13*kh(floor(q)))*(.95+.085*grain);
        relief=face*.034+(grain-.5)*.014;
      }
      N=reliefNormal(N,w,relief*detail);
      alb=c; eN=0.;
    `
    )
  });
}
var box2 = (G, x, y0, z, sx, sy, sz, yaw, col, pat, walk = false, collide = true, opt) => {
  G.box(x, y0, z, sx, sy, sz, yaw, col, pat, opt);
  if (collide) addBox({ cx: x, cy: y0 + sy / 2, cz: z, hx: sx / 2, hy: sy / 2, hz: sz / 2, yaw, walk });
};
// Player ground matching G.roof's top surface, limited to the solid walls
// below it (fw x fd, defaults to the roof's own w x d).
var roofSupport = (x, y, z, w, d, rh, yaw, fw = w, fd = d) => addRoof({ shape: "gable", gable: fw === w && fd === d, cx: x, cz: z, yaw, hx: fw / 2, hz: fd / 2, ox: w / 2 + 0.7, oz: d / 2 + 0.7, base: y - 0.25, rise: rh + 0.25, half: d / 2 + 0.7, acrossX: false });
// A cone cap (G.cone) over a solid footprint, as walkable roof surface.
// foot: { hx, hz, yaw } for a box below it or { foot: "circle", footR }.
var coneSupport = (x, y, z, r, h, seg, rot, foot) => addRoof({ shape: "cone", cx: x, cz: z, ...foot, yaw: foot.yaw ?? 0, outerR: r, seg, rot: rot + (foot.yaw ?? 0), base: y, rise: h, half: r, thick: 0.25 });
var off2 = (x, z, yaw, lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
var groundNoStair = (x, z) => terraceAt(x, z)?.y ?? sample(x, z);
function buildWalls(G) {
  const higher = (t, x, z) => TERRACES.some((o) => o !== t && o.y > t.y + 0.5 && inPoly(o.poly, x, z));
  const inStair = (x, z) => STAIRS.some((s) => {
    const [u, v, L] = stairUV(s, x, z);
    const clearance = 2.35;
    return u >= -clearance && u <= L + clearance && v >= STAIR_MIN_V - clearance && v <= STAIR_MAX_V + clearance;
  });
  for (const t of TERRACES) {
    const P2 = t.poly;
    let area2 = 0;
    for (let i = 0; i < P2.length; i++) {
      const a = P2[i], b = P2[(i + 1) % P2.length];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    const sgn = area2 > 0 ? -1 : 1;
    for (let i = 0; i < P2.length; i++) {
      const a = P2[i], b = P2[(i + 1) % P2.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      const ux = dx / L, uz = dz / L, nx = -uz * sgn, nz = ux * sgn, yaw = Math.atan2(nx, nz);
      const n = Math.max(1, Math.round(L / 4)), seg = L / n, ht = WALL * Math.max(Math.abs(nx), Math.abs(nz)) + 2.5 * Math.min(Math.abs(nx), Math.abs(nz)) + 0.05;
      let lastBase = null;
      for (let k = 0; k < n; k++) {
        const cu = (k + 0.5) * seg, cx = a[0] + ux * cu, cz = a[1] + uz * cu;
        const ox = cx + nx * (ht + 1.2), oz = cz + nz * (ht + 1.2);
        if (inStair(cx, cz) || inStair(ox, oz) || inStair(cx - nx * ht, cz - nz * ht)) continue;
        if (higher(t, ox, oz)) continue;
        const outs = [1.2, 3, 6].map((e) => groundNoStair(cx + nx * (ht + e), cz + nz * (ht + e)));
        const oLow = Math.min(...outs), oHigh = Math.max(sample(cx + nx * (ht + 2), cz + nz * (ht + 2)), sample(cx + nx * (ht + 4), cz + nz * (ht + 4)));
        const len = seg + 0.02;
        if (oLow < t.y - 1) {
          const base = oLow - 2, top = t.y + 0.06;
          box2(G, cx, base, cz, len, top - base, ht * 2, yaw, C.stone, PAT.stone, true, true, { topCol: C.cap, topPat: PAT.cobble });
          const [fx, fz] = [cx + nx * (ht + 0.15), cz + nz * (ht + 0.15)];
          G.box(fx, t.y - 0.7, fz, len, 0.55, 0.32, yaw, C.stoneL, 0);
          const sh = stairHeight(ox, oz), open = sh !== null && sh > t.y - 1.2 || t.y < 5 && oLow < 0.5;
          if (!open) {
            const [px2, pz2] = [cx + nx * (ht - 0.25), cz + nz * (ht - 0.25)];
            box2(G, px2, top, pz2, len, 1.05, 0.5, yaw, C.stoneL, PAT.stone, false, true, { topCol: C.cap });
          }
          const tall = t.y - oLow;
          if (tall > 7 && k % 3 === 1) {
            const [bx, bz] = [cx + nx * (ht + 0.45), cz + nz * (ht + 0.45)];
            box2(G, bx, base, bz, 1.6, t.y - 1.4 - base, 0.9, yaw, C.stoneD, PAT.stone);
          }
          const foot = terraceAt(cx + nx * (ht + 3), cz + nz * (ht + 3));
          if (foot && tall > 12 && k % 3 === 0 && !inStair(cx + nx * (ht + 3), cz + nz * (ht + 3))) {
            const [ax, az] = [cx + nx * ht, cz + nz * ht];
            G.arch(ax, foot.y, az, yaw, 3, 4.4, C.dark, 0.04);
            G.arch(ax, foot.y - 0.01, az, yaw, 3.6, 4.9, C.stoneL, 0.02);
          }
          lastBase = base;
        } else if (oHigh > t.y + 1.5 && !inStair(ox, oz)) {
          const top = oHigh + 0.4, base = t.y - 0.6;
          box2(G, cx, base, cz, len, top - base, ht * 2, yaw, C.stoneD, PAT.stone, true, true, { topCol: C.stone });
          G.box(cx - nx * (ht + 0.1), t.y + 3, cz - nz * (ht + 0.1), len, 0.4, 0.3, yaw, C.stoneL, 0);
        }
      }
    }
  }
}
function buildTerraceFrontages(G) {
  const rows = [
    { z: -412, y0: 3.2, y1: 24, sections: [[286, 345], [450, 490]] },
    { z: -452, y0: 24, y1: 50, sections: [[307, 341], [451, 491]] },
    { z: -484, y0: 50, y1: 78, sections: [[334, 343], [449, 487]] }
  ];
  const roofColors = [C.roof, C.roof2, C.slate, C.roof3];
  for (let ri = 0; ri < rows.length; ri++) {
    const R = rows[ri], wallFront = R.z + WALL + 0.15;
    for (const [a, b] of R.sections) {
      const bays = Math.max(1, Math.round((b - a) / 12.5));
      const span = (b - a) / bays;
      for (let i = 0; i < bays; i++) {
        const x = a + (i + 0.5) * span, variation = (i * 7 + ri * 3) % 5;
        const w = Math.min(11.2, span - 0.8), depth = 4.4 + variation % 2 * 0.7;
        const y = R.y0 + 0.3;
        const h = Math.min(R.y1 - R.y0 - 5.4, 10.4 + variation % 3 * 1.8);
        const z = wallFront + 1.25;
        const plaster = [C.plaster, C.plaster2, C.plaster3][variation % 3];
        box2(G, x, y, z, w, h, depth, 0, plaster, PAT.timber);
        G.roof(x, y + h, z, w, depth, 2.1 + variation * 0.23, 0, roofColors[variation % 4], plaster);
        roofSupport(x, y + h, z, w, depth, 2.1 + variation * 0.23, 0);
        const face = z + depth * 0.5 + 0.06;
        if ((variation + i) % 3 === 0) {
          G.arch(x, y + 0.2, face, 0, 3.1, 4.9, C.wood, 0.08);
          G.arch(x, y + 0.18, face, 0, 3.65, 5.3, C.stoneL, 0.045);
        } else {
          G.panel(x, y + 1.5, face, 0, 2, 2.9, C.frame, 0.06);
          G.panel(x, y + 1.7, face, 0, 1.52, 2.48, C.glass, 0.09);
        }
        for (const side of [-1, 1]) {
          const wx = x + side * w * 0.28;
          G.arch(wx, y + h - 4, face, 0, 1.52, 2.95, C.frame, 0.065);
          G.arch(wx, y + h - 3.78, face, 0, 1.18, 2.48, C.glass, 0.1);
        }
        G.box(x, y + h * 0.51, face + 0.5, w + 0.45, 0.34, 1.5, 0, C.cap, PAT.stone);
        for (const side of [-1, 1]) {
          const fx = x + side * (w * 0.5 - 0.65);
          G.box(fx, y, face - 0.3, 0.48, h, 0.48, 0, C.stoneL, PAT.stone);
        }
        if (variation % 2 === 0) {
          const bx = x + w * 0.25, by = y + h * 0.53, bz = face + 0.75;
          G.box(bx, by, bz, 2.7, 0.48, 1.05, 0, C.stoneL, PAT.stone);
          icosa(G, bx - 0.55, by + 0.9, bz, 0.72, C.green);
          icosa(G, bx + 0.38, by + 1.05, bz, 0.8, C.greenD);
          icosa(G, bx, by + 1.42, bz, 0.3, variation % 4 === 0 ? C.pink : C.lav);
        }
      }
    }
    for (const [a, b] of R.sections) {
      const cx = (a + b) / 2;
      G.box(cx, R.y1 - 1.2, wallFront + 0.2, b - a, 0.48, 1.8, 0, C.cap, PAT.stone);
      G.box(cx, R.y1 - 3.4, wallFront + 0.08, b - a, 0.28, 0.8, 0, C.stoneL, PAT.stone);
    }
  }
}
function buildScenicWings(G, rnd) {
  const lookout = [
    { x: 510, z: -514, h: 21, w: 6.5, roof: C.slate },
    { x: 532, z: -443, h: 22, w: 6.2, roof: C.roof3 },
    { x: 266, z: -448, h: 17, w: 5.6, roof: C.roof2 }
  ];
  for (const b of lookout) {
    const t = terraceAt(b.x, b.z);
    if (!t) continue;
    const y = t.y;
    box2(G, b.x, y - 0.55, b.z, b.w + 2, 1.2, b.w + 2, 0, C.stoneL, PAT.stone, true);
    box2(G, b.x, y, b.z, b.w, b.h, b.w, 0, C.stoneL, PAT.stone);
    G.cone(b.x, y + b.h, b.z, b.w * 0.75, 7.5, 8, b.roof, PAT.roof, Math.PI / 8);
    coneSupport(b.x, y + b.h, b.z, b.w * 0.75, 7.5, 8, Math.PI / 8, { hx: b.w / 2, hz: b.w / 2 });
    for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
      const fx = b.x + Math.sin(a) * (b.w / 2 + 0.055), fz = b.z + Math.cos(a) * (b.w / 2 + 0.055);
      G.arch(fx, y + b.h - 7, fz, a, 1.65, 3.2, C.frame, 0.025);
      G.arch(fx, y + b.h - 6.85, fz, a, 1.27, 2.78, C.glass, 0.09);
    }
  }
  const niches = [
    [291, -450, 24, 12],
    [485, -450, 24, 14],
    [306, -483, 50, 11],
    [485, -483, 50, 13],
    [344, -511, 78, 10],
    [490, -510, 78, 13]
  ];
  for (let i = 0; i < niches.length; i++) {
    const [x, z, y, w] = niches[i], face = z + WALL + 0.4;
    G.box(x, y - 7, face, w, 0.65, 2.1, 0, C.cap, PAT.stone);
    G.arch(x, y - 6.2, face + 0.15, 0, Math.min(4.1, w * 0.55), 5.6, C.stoneD, 0.08);
    G.arch(x, y - 6.35, face + 0.22, 0, Math.min(3.4, w * 0.44), 5.15, C.dark, 0.11);
    for (const sd of [-1, 1]) {
      G.box(x + sd * (w * 0.43), y - 7, face, 1.05, 6.2, 1.2, 0, C.stoneL, PAT.stone);
      icosa(G, x + sd * (w * 0.36), y + 1.7, face + 0.8, 1.15, i % 2 ? C.greenD : C.green);
    }
  }
  for (const [x, z, y, w] of [[301, -413, 24, 12], [476, -413, 24, 15], [308, -453, 50, 10], [467, -453, 50, 11]]) {
    box2(G, x, y - 0.65, z + 3.4, w, 0.7, 3.9, 0, C.stoneL, PAT.stone, true);
    for (let j = 0; j < 4; j++) {
      const fx = x - w * 0.38 + j * w * 0.25;
      box2(G, fx, y + 0.2, z + 5.15, 0.45, 1.2, 0.45, 0, C.stoneL, PAT.stone);
    }
    for (let j = 0; j < 3; j++) {
      const fx = x + (j - 1) * w * 0.28;
      icosa(G, fx, y + 1.6, z + 4.1, 1, j % 2 ? C.greenD : C.green);
      icosa(G, fx, y + 2.18, z + 4.1, 0.3, C.lav);
    }
  }
}
function buildKaelGardens(G, rnd) {
  const gardens = [
    [318, -451, 1.25],
    [338, -451, 0.8],
    [455, -451, 1.25],
    [486, -451, 1.05],
    [315, -483, 1.15],
    [332, -483, 0.95],
    [461, -483, 0.95],
    [485, -483, 1.2],
    [337, -506, 1.15],
    [361, -507, 0.95],
    [447, -505, 1],
    [474, -506, 1.05],
    [289, -412, 1],
    [314, -412, 0.85],
    [477, -412, 1],
    [492, -412, 0.8]
  ];
  for (const [x, z, s] of gardens) {
    const t = terraceAt(x, z);
    if (!t) continue;
    const y = t.y + 0.25;
    box2(G, x, y, z, 4.2 * s, 0.65, 2.9 * s, 0, C.stoneL, PAT.stone);
    for (let i = 0; i < 4; i++) {
      const ax = x + (rnd() - 0.5) * 3 * s, az = z + (rnd() - 0.5) * 1.8 * s;
      icosa(G, ax, y + 0.6 + i % 2 * 0.35, az, (0.65 + rnd() * 0.3) * s, i % 3 === 0 ? C.greenD : C.green);
    }
    for (let i = 0; i < 3; i++) {
      const ax = x + (rnd() - 0.5) * 3 * s, az = z + (rnd() - 0.5) * 1.6 * s;
      icosa(G, ax, y + 1.35, az, 0.22 * s, i % 2 ? C.lav : C.pink);
    }
  }
  for (const [z, low, high, xs] of [
    [-412, 3.2, 24, [284, 333, 453, 484]],
    [-452, 24, 50, [305, 334, 454, 482]],
    [-484, 50, 78, [333, 455, 482]]
  ]) {
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k], zz = z + WALL + 2.85;
      for (let j = 0; j < 5; j++) {
        const yy = low + 3 + j * 3.1, px2 = x + Math.sin(k * 2.7 + j * 0.9) * 1.1;
        if (yy > high - 1.7) break;
        icosa(G, px2, yy, zz, 0.95 + j % 2 * 0.22, j % 3 === 0 ? C.greenD : C.green);
      }
    }
  }
}
function buildStairs(G) {
  for (const s of STAIRS) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, [nx, nz] = s.n;
    const yaw = Math.atan2(nx, nz), rise = s.y1 - s.y0, floor = Math.min(s.y0, s.y1) - 30;
    const steps = Math.max(1, Math.ceil(Math.abs(rise) / 0.3)), du = L / steps, v0 = STAIR_MIN_V, v1 = STAIR_MAX_V;
    const P2 = (u, y, v) => [s.a[0] + ux * u + nx * v, y, s.a[1] + uz * u + nz * v];
    let prev = null;
    for (let k = 0; k < steps; k++) {
      const u0 = k * du, u1 = (k + 1) * du, top = k === 0 ? s.y0 + 0.06 : k === steps - 1 ? s.y1 + 0.06 : s.y0 + rise * (k + 0.5) / steps + 0.06;
      const q = P2(u0 + du / 2, 0, v1 + 3), base = groundNoStair(q[0], q[2]) - 1.5;
      const col = k % 2 ? C.stoneL : C.cap;
      G.quad(P2(u0, top, v0), P2(u0, top, v1), P2(u1, top, v1), P2(u1, top, v0), col, 0);
      if (prev !== null && Math.abs(top - prev) > 0.01) {
        const lo = Math.min(top, prev), hi = Math.max(top, prev), uu = u0;
        G.quad(P2(uu, lo, v0), P2(uu, hi, v0), P2(uu, hi, v1), P2(uu, lo, v1), C.stoneD, 0);
      }
      const underside = Math.max(base, top - 1.15);
      G.quad(P2(u0, underside, v1), P2(u0, top, v1), P2(u1, top, v1), P2(u1, underside, v1), C.stoneL, PAT.stone);
      // Match the rendered stone fascia, without extending into the lane.
      if (top > underside) {
        const thickness = 0.04, center = P2((u0 + u1) / 2, (top + underside) / 2, v1 - thickness / 2);
        addBox({ cx: center[0], cy: center[1], cz: center[2], hx: du / 2, hy: (top - underside) / 2, hz: thickness / 2, yaw, walk: false });
      }
      if (k % Math.max(5, Math.ceil(steps / 7)) === 0 && top - base > 3) {
        const supp = P2(u0 + du * 0.5, 0, v1 - 0.25);
        box2(G, supp[0], base, supp[2], 1.55, top - base - 0.2, 1.5, yaw, C.stoneL, PAT.stone);
      }
      if (k === 0) G.quad(P2(0, base, v0), P2(0, top, v0), P2(0, top, v1), P2(0, base, v1), C.stone, PAT.stone);
      if (k === steps - 1) G.quad(P2(L, base, v1), P2(L, top, v1), P2(L, top, v0), P2(L, base, v0), C.stone, PAT.stone);
      prev = top;
    }
    const vb = STAIR_MAX_V + 0.12, n = Math.max(1, Math.ceil(L / 3));
    for (let k = 0; k < n; k++) {
      const u0 = k * L / n, u1 = (k + 1) * L / n, um = (u0 + u1) / 2;
      const cx = s.a[0] + ux * um + nx * vb, cz = s.a[1] + uz * um + nz * vb;
      const y0 = Math.min(s.y0 + rise * u0 / L, s.y0 + rise * u1 / L);
      // Register the exact rendered parapet, including its segment overlap.
      box2(G, cx, y0 - 0.2, cz, L / n + 0.05, Math.abs(rise) / n + 1.1, 0.45, yaw, C.cap, PAT.stone, false, true, { topCol: C.cap });
    }
  }
}
var ROOFS = [C.roof, C.roof2, C.roof3];
var WALLS = [C.plaster, C.plaster2, C.plaster3];
function windows(G, x, y0, z, yaw, w, d, h, rnd, faces = [0, 1, 2, 3], skipDoor = true) {
  const rows = h > 13 ? [1.65, 4.8, 8, 11.2] : h > 10 ? [1.65, 4.8, 8] : h > 6.5 ? [1.6, 4.6] : [1.6];
  for (const f of faces) {
    const fy = yaw + f * Math.PI / 2, span = f % 2 ? d : w, depth = f % 2 ? w : d;
    const [fx, fz] = off2(x, z, fy, 0, depth / 2);
    const nWin = Math.max(1, Math.floor(span / 3.2));
    for (const ry of rows) {
      if (ry + 2.2 > h) continue;
      for (let i = 0; i < nWin; i++) {
        const lu = (i + 0.5) * span / nWin - span / 2;
        if (skipDoor && f === 0 && ry < 3 && Math.abs(lu) < 1.8) continue;
        const [wx, wz] = [fx + lu * Math.cos(fy), fz - lu * Math.sin(fy)];
        G.panel(wx, y0 + ry - 0.15, wz, fy, 1.5, 1.95, C.frame, 0.03);
        G.panel(wx, y0 + ry, wz, fy, 1.15, 1.6, C.glass, 0.06);
        if (rnd() < 0.35) {
          const [bx, bz] = [wx + Math.sin(fy) * 0.25, wz + Math.cos(fy) * 0.25];
          G.box(bx, y0 + ry - 0.4, bz, 1.4, 0.35, 0.4, fy, C.wood, 0);
          G.box(bx, y0 + ry - 0.05, bz, 1.3, 0.25, 0.35, fy, rnd() < 0.5 ? C.pink : C.lav, 0);
        }
      }
    }
  }
}
function door(G, x, y0, z, yaw, d, w = 1.7, h = 2.5) {
  const [dx, dz] = off2(x, z, yaw, 0, d / 2);
  G.arch(dx, y0, dz, yaw, w + 0.5, h + 0.35, C.stoneL, 0.03);
  G.arch(dx, y0, dz, yaw, w, h, C.wood, 0.06);
}
function house(G, B2, rnd, opt = {}) {
  const y = B2.y ?? terraceAt(B2.x, B2.z)?.y ?? sample(B2.x, B2.z), { x, z, yaw, w, d, h } = B2;
  const wall = opt.wall || WALLS[Math.floor(rnd() * 3)], roofC = opt.roof || ROOFS[Math.floor(rnd() * 3)];
  G.box(x, y - 0.6, z, w + 0.4, 1.5, d + 0.4, yaw, C.stone, PAT.stone);
  G.box(x, y + 0.9, z, w, h - 0.9, d, yaw, wall, opt.pat ?? PAT.timber, { top: false });
  addBox({ cx: x, cy: y + h / 2, cz: z, hx: w / 2, hy: h / 2, hz: d / 2, yaw, walk: false });
  const rh = Math.min(w, d) * (opt.pitch ?? 0.55);
  if (w >= d) {
    G.roof(x, y + h, z, w, d, rh, yaw, roofC, wall);
    roofSupport(x, y + h, z, w, d, rh, yaw);
  } else {
    G.roof(x, y + h, z, d, w, rh, yaw + Math.PI / 2, roofC, wall);
    roofSupport(x, y + h, z, d, w, rh, yaw + Math.PI / 2);
  }
  if (w >= 11.5 && d >= 8 && h >= 9 && !opt.noDormers) {
    const count = w >= 18 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const localX = count === 1 ? 0 : (k ? 0.27 : -0.27) * w;
      const [dx, dz] = off2(x, z, yaw, localX, d * 0.14);
      const dy = y + h + rh * 0.45;
      G.box(dx, dy, dz, 2.45, 2.25, 2.35, yaw, wall, PAT.timber);
      G.roof(dx, dy + 2.25, dz, 3.15, 2.85, 1.65, yaw, roofC, wall);
      addBox({ cx: dx, cy: dy + 1.125, cz: dz, hx: 1.225, hy: 1.125, hz: 1.175, yaw, walk: false });
      roofSupport(dx, dy + 2.25, dz, 3.15, 2.85, 1.65, yaw, 2.45, 2.35);
      const [fx, fz] = off2(dx, dz, yaw, 0, 1.19);
      G.panel(fx, dy + 0.7, fz, yaw, 1.35, 1.45, C.frame, 0.035);
      G.panel(fx, dy + 0.83, fz, yaw, 0.97, 1.12, C.glass, 0.06);
    }
  }
  if (!opt.noChimney && rnd() < 0.7) {
    const [cx, cz] = off2(x, z, yaw, w * 0.28 * (rnd() < 0.5 ? -1 : 1), -d * 0.15);
    G.box(cx, y + h, cz, 1, rh * 0.8 + 1.4, 1, yaw, C.stone, PAT.stone);
    addBox({ cx, cy: y + h + (rh * 0.8 + 1.4) / 2, cz, hx: 0.5, hy: (rh * 0.8 + 1.4) / 2, hz: 0.5, yaw, walk: false });
  }
  windows(G, x, y, z, yaw, w, d, h, rnd);
  door(G, x, y, z, yaw, d);
  if (B2.shop) {
    const [ax, az] = off2(x, z, yaw, 0, d / 2 + 1), col = C.awn[Math.floor(rnd() * 4)];
    const c = Math.cos(yaw), s = Math.sin(yaw), hw = w * 0.42;
    const P2 = (lx, yy, lz) => [ax + lx * c + lz * s, yy, az - lx * s + lz * c];
    G.quad(P2(-hw, y + 3.3, -1), P2(-hw, y + 2.6, 1), P2(hw, y + 2.6, 1), P2(hw, y + 3.3, -1), col, 0);
    G.quad(P2(hw, y + 3.3, -1), P2(hw, y + 2.6, 1), P2(-hw, y + 2.6, 1), P2(-hw, y + 3.3, -1), col, 0);
    // Cloth awning: carries feet from above, free to walk under.
    addRoof({ shape: "shed", cx: ax, cz: az, yaw, ox: hw, oz: 1, z0: -1, z1: 1, base: y + 3.3, rise: -0.7, thick: 0.08 });
  }
  if (B2.balcony) {
    const [bx, bz] = off2(x, z, yaw, 0, d / 2 + 0.7);
    G.box(bx, y + 3.4, bz, w * 0.6, 0.25, 1.4, yaw, C.woodL, PAT.plank);
    addBox({ cx: bx, cy: y + 3.525, cz: bz, hx: w * 0.3, hy: 0.125, hz: 0.7, yaw, walk: true });
    const [rx, rz] = off2(x, z, yaw, 0, d / 2 + 1.35);
    G.box(rx, y + 3.65, rz, w * 0.6, 0.9, 0.12, yaw, C.wood, PAT.plank);
    addBox({ cx: rx, cy: y + 4.1, cz: rz, hx: w * 0.3, hy: 0.45, hz: 0.06, yaw, walk: false });
  }
  return { x, z, yaw, door: off2(x, z, yaw, 0, d / 2 + 1.6) };
}
function banner(G, x, y, z, yaw, h = 4.5, col = C.blue) {
  const c = Math.cos(yaw), s = Math.sin(yaw), w = 1.4;
  for (const sd of [1, -1]) {
    const fy = sd > 0 ? yaw : yaw + Math.PI;
    G.panel(x + s * 0.02 * sd, y - h, z + c * 0.02 * sd, fy, w, h, col, 0);
    G.panel(x + s * 0.04 * sd, y - h * 0.55, z + c * 0.04 * sd, fy, 0.5, 0.7, C.white, 0);
  }
  G.box(x, y, z, w + 0.4, 0.15, 0.15, yaw, C.gold, 0);
}
function tree(G, x, y, z, s, rnd) {
  G.box(x, y - 0.3, z, 2.2, 0.8, 2.2, 0, C.stone, PAT.stone);
  G.cyl(x, y + 0.5, z, 0.22 * s, 0.16 * s, 2.6 * s, 6, C.wood);
  for (let k = 0; k < 3; k++) {
    const a = rnd() * 6.28, r = (0.6 + rnd() * 0.5) * s;
    icosa(G, x + Math.cos(a) * r * 0.6, y + (2.8 + k * 0.7) * s, z + Math.sin(a) * r * 0.6, (1.3 - k * 0.2) * s, k % 2 ? C.green : C.greenD);
  }
  addCyl({ x, z, r: 0.5 * s, y0: y, y1: y + 3 * s });
}
var ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => {
    const l = Math.hypot(...p);
    return p.map((q) => q / l);
  });
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return { v, f };
})();
function icosa(G, x, y, z, r, col) {
  for (const [a, b, c] of ICO.f) {
    const P2 = (i) => [x + ICO.v[i][0] * r, y + ICO.v[i][1] * r * 0.85, z + ICO.v[i][2] * r];
    G.tri(P2(a), P2(b), P2(c), col, 0);
  }
}
var SPECIAL = {
  guild(G, B2, rnd) {
    const r = house(G, B2, rnd, { wall: C.plaster2, roof: C.roof, noChimney: true });
    const y = terraceAt(B2.x, B2.z).y;
    const [tx, tz] = off2(B2.x, B2.z, B2.yaw, 0, B2.d / 2 - 2.5);
    G.box(tx, y, tz, 6, B2.h + 6, 5, B2.yaw, C.stoneL, PAT.stone);
    addBox({ cx: tx, cy: y + (B2.h + 6) / 2, cz: tz, hx: 3, hy: (B2.h + 6) / 2, hz: 2.5, yaw: B2.yaw, walk: false });
    G.cone(tx, y + B2.h + 6, tz, 4.4, 6.5, 4, C.slate, PAT.roof, Math.PI / 4 + B2.yaw);
    coneSupport(tx, y + B2.h + 6, tz, 4.4, 6.5, 4, Math.PI / 4 + B2.yaw, { hx: 3, hz: 2.5, yaw: B2.yaw });
    for (const sd of [-1, 1]) {
      const [bx, bz] = off2(B2.x, B2.z, B2.yaw, sd * 4.2, B2.d / 2 + 0.25);
      banner(G, bx, y + 8.8, bz, B2.yaw, 5.5);
    }
    const [sx, sz] = off2(B2.x, B2.z, B2.yaw, 0, B2.d / 2 + 0.2);
    G.panel(sx, y + 6.4, sz, B2.yaw, 4.6, 1.3, C.wood, 0.08);
    G.panel(sx, y + 6.55, sz, B2.yaw, 4.1, 1, C.gold, 0.1);
    return r;
  },
  inn(G, B2, rnd) {
    const r = house(G, B2, rnd, { wall: C.plaster, roof: C.roof2, balcony: true });
    const y = terraceAt(B2.x, B2.z).y;
    const [sx, sz] = off2(B2.x, B2.z, B2.yaw, B2.w * 0.32, B2.d / 2 + 1);
    G.box(sx, y + 3.4, sz, 0.15, 0.15, 1.8, B2.yaw, C.wood, 0);
    G.panel(sx, y + 2, sz + 0, B2.yaw + Math.PI / 2, 1.2, 1.2, C.woodL, 0);
    G.panel(sx, y + 2, sz, B2.yaw - Math.PI / 2, 1.2, 1.2, C.woodL, 0);
    const [bx, bz] = off2(B2.x, B2.z, B2.yaw, 0, B2.d / 2 + 0.7);
    G.box(bx, y + 3.6, bz, B2.w * 0.7, 0.25, 1.4, B2.yaw, C.woodL, PAT.plank);
    return r;
  },
  smithy(G, B2, rnd) {
    const r = house(G, B2, rnd, { wall: C.stoneL, pat: PAT.stone, roof: C.roof3, noChimney: true });
    const y = terraceAt(B2.x, B2.z).y, [cx, cz] = off2(B2.x, B2.z, B2.yaw, -B2.w * 0.3, -B2.d * 0.1);
    G.box(cx, y + B2.h, cz, 2, 5.5, 2, B2.yaw, C.stoneD, PAT.stone);
    const [ax, az] = off2(B2.x, B2.z, B2.yaw, B2.w * 0.25, B2.d / 2 + 2.2);
    box2(G, ax, y, az, 1.2, 0.8, 0.6, B2.yaw, C.dark, 0);
    G.box(ax, y + 0.8, az, 1.5, 0.25, 0.5, B2.yaw, C.dark, 0);
    return r;
  },
  office(G, B2, rnd) {
    const r = house(G, B2, rnd, { wall: C.stoneL, pat: PAT.stone, roof: C.slate });
    const y = terraceAt(B2.x, B2.z).y, [bx, bz] = off2(B2.x, B2.z, B2.yaw, -B2.w / 2 + 1.5, B2.d / 2 + 0.25);
    banner(G, bx, y + 7.5, bz, B2.yaw, 4.5);
    return r;
  },
  warehouse(G, B2, rnd) {
    const y = terraceAt(B2.x, B2.z).y;
    box2(G, B2.x, y - 0.5, B2.z, B2.w, B2.h + 0.5, B2.d, B2.yaw, C.stone, PAT.stone);
    G.roof(B2.x, y + B2.h, B2.z, B2.w, B2.d, B2.d * 0.4, B2.yaw, ROOFS[Math.floor(rnd() * 3)], C.stone);
    roofSupport(B2.x, y + B2.h, B2.z, B2.w, B2.d, B2.d * 0.4, B2.yaw);
    const [dx, dz] = off2(B2.x, B2.z, B2.yaw, 0, B2.d / 2);
    G.arch(dx, y, dz, B2.yaw, 5, 5.6, C.wood, 0.05);
    for (let k = 0; k < 3; k++) {
      const [cx, cz] = off2(B2.x, B2.z, B2.yaw, -B2.w / 2 + 1.5 + k * 1.4, B2.d / 2 + 1.5);
      box2(G, cx, y, cz, 1.2, 1.1, 1.2, B2.yaw + k, C.woodL, PAT.plank);
    }
    return null;
  },
  shipyard(G, B2, rnd) {
    const y = terraceAt(B2.x, B2.z).y, { x, z, w, d, h, yaw } = B2;
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
      const [px2, pz2] = off2(x, z, yaw, sx * (w / 2 - 0.5), -d / 2 + 2 + k * (d - 4) / 3);
      box2(G, px2, y, pz2, 0.7, h, 0.7, yaw, C.wood, PAT.plank);
    }
    G.roof(x, y + h, z, d, w, w * 0.32, yaw + Math.PI / 2, C.roof3, C.woodL);
    G.box(x, y, z + 2, 1, 1.4, d - 6, yaw, C.wood, PAT.plank);
    for (let k = 0; k < 9; k++) {
      const lz = -d / 2 + 5 + k * (d - 10) / 8, bw = 3 + Math.sin(k / 8 * Math.PI) * 4.5;
      for (const sx of [-1, 1]) {
        const [rx, rz] = off2(x, z + 2, yaw, sx * bw / 2, lz);
        G.box(rx, y + 1, rz, 0.35, 4.5 - Math.abs(4 - k) * 0.25, 0.35, yaw, C.woodL, 0);
      }
    }
    const [cx, cz] = off2(x, z, yaw, w / 2 + 3, d / 2 + 6);
    box2(G, cx, y, cz, 1, 14, 1, yaw, C.wood, PAT.plank);
    G.box(cx, y + 13, cz + 3, 0.6, 0.6, 9, yaw, C.wood, 0);
    for (let k = 0; k < 6; k++) {
      const [lx, lz] = off2(x, z, yaw, -w / 2 + 2 + k * 1.2, d / 2 + 1);
      box2(G, lx, y, lz, 1, 0.5 + k % 3 * 0.5, 4, yaw, C.woodL, PAT.plank);
    }
    return null;
  },
  monastery(G, B2, rnd) {
    const y = terraceAt(B2.x, B2.z).y, { x, z, w, d, h, yaw } = B2;
    box2(G, x, y - 0.6, z, w, h + 0.6, d, yaw, C.stoneL, PAT.stone);
    G.roof(x, y + h, z, w, d, d * 0.75, yaw, C.slate, C.stoneL);
    roofSupport(x, y + h, z, w, d, d * 0.75, yaw);
    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      const [wx, wz] = off2(x, z, yaw, k * w / 8, d / 2);
      G.arch(wx, y + 5, wz, yaw, 1.8, 6.5, C.glass, 0.05);
    }
    const [gx, gz] = off2(x, z, yaw, 0, d / 2);
    G.arch(gx, y, gz, yaw, 4.2, 6.5, C.wood, 0.06);
    G.arch(gx, y - 0.01, gz, yaw, 5.4, 7.6, C.cap, 0.03);
    for (const sd of [-1, 1]) {
      const [tx, tz] = off2(x, z, yaw, sd * (w / 2 - 4), d / 2 + 1);
      box2(G, tx, y - 0.6, tz, 8, h + 15, 8, yaw, C.stoneL, PAT.stone);
      G.box(tx, y + h + 14.4, tz, 9, 1, 9, yaw, C.cap, 0);
      addBox({ cx: tx, cy: y + h + 14.9, cz: tz, hx: 4.5, hy: 0.5, hz: 4.5, yaw, walk: true });
      G.cone(tx, y + h + 15.4, tz, 5.6, 17, 8, C.slate, PAT.roof, Math.PI / 8);
      coneSupport(tx, y + h + 15.4, tz, 5.6, 17, 8, Math.PI / 8, { hx: 4.5, hz: 4.5, yaw });
      for (let f = 0; f < 4; f++) {
        const fy = yaw + f * Math.PI / 2, [ax2, az2] = off2(tx, tz, fy, 0, 4);
        G.arch(ax2, y + h + 7, az2, fy, 1.8, 4.6, C.dark, 0.05);
      }
      banner(G, ...off2(tx, tz, yaw, 0, 4.1).flatMap((v, i) => i ? [v] : [v, y + h + 3]), yaw, 6);
    }
    const [ax, az] = off2(x, z, yaw, 0, -d / 2 - 2);
    G.cyl(ax, y - 0.6, az, 6, 6, h + 4, 12, C.stoneL, PAT.stone);
    G.cone(ax, y + h + 3.4, az, 7, 7, 12, C.slate, PAT.roof);
    // 12-sided shaft: the mean of corner and face radius keeps palms on it.
    addCyl({ x: ax, z: az, r: 6 * (1 + Math.cos(Math.PI / 12)) / 2, y0: y - 0.6, y1: y + h + 3.4, climbable: true });
    coneSupport(ax, y + h + 3.4, az, 7, 7, 12, 0, { foot: "circle", footR: 6 });
    return null;
  }
};
function stall(G, S2, y) {
  const { x, z, yaw } = S2, col = C.awn[S2.c % 4];
  box2(G, x, y, z, 4, 1, 2, yaw, C.woodL, PAT.plank);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [px2, pz2] = off2(x, z, yaw, sx * 1.9, sz * 0.9);
    G.box(px2, y, pz2, 0.14, 2.7, 0.14, yaw, C.wood, 0);
  }
  const c = Math.cos(yaw), s = Math.sin(yaw), P2 = (lx, yy, lz) => [x + lx * c + lz * s, yy, z - lx * s + lz * c];
  for (const [a, b, cc, dd] of [[P2(-2.3, 2.6, 1.4), P2(2.3, 2.6, 1.4), P2(2.3, 3.2, -1.2), P2(-2.3, 3.2, -1.2)]]) {
    G.quad(a, b, cc, dd, col, 0);
    G.quad(dd, cc, b, a, col, 0);
  }
  for (let k = 0; k < 3; k++) {
    const [gx, gz] = off2(x, z, yaw, -1.2 + k * 1.2, 0);
    G.box(gx, y + 1, gz, 0.9, 0.3, 0.7, yaw + k * 0.3, [C.red, C.gold, C.green][k], 0);
  }
}
function pier(G, Pr) {
  const [ax, az] = Pr.a, [bx, bz] = Pr.b, L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
  box2(G, cx, 2.6, cz, 5, 0.62, L, yaw, C.deck, PAT.plank, true, true, { topPat: PAT.plank });
  for (let t = 0; t <= L; t += 6) for (const sd of [-1, 1]) {
    const [px2, pz2] = off2(ax, az, yaw, sd * 2.3, t);
    G.cyl(px2, -8, pz2, 0.3, 0.3, 11.6, 6, C.wood);
    if (t % 12 === 0) {
      G.cyl(px2, 3.2, pz2, 0.28, 0.28, 0.7, 6, C.dark);
      addCyl({ x: px2, z: pz2, r: 0.3, y0: 3.2, y1: 3.9 });
    }
  }
}
function ship(G, S2) {
  const { x, z, yaw } = S2, y = -1.2;
  const c = Math.cos(yaw), s = Math.sin(yaw), P2 = (lx, yy, lz) => [x + lx * c + lz * s, yy, z - lx * s + lz * c];
  const rib = (t) => {
    const L = 13;
    const lz = -L + t * 2 * L, wdt = 4.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.6 + 0.2;
    return [lz, wdt];
  };
  const N = 12;
  for (let i = 0; i < N; i++) {
    const [z0, w0] = rib(i / N), [z1, w1] = rib((i + 1) / N);
    for (const sd of [-1, 1]) {
      const q = [P2(sd * w0, y + 4.6, z0), P2(sd * w1, y + 4.6, z1), P2(sd * w1 * 0.6, y, z1), P2(sd * w0 * 0.6, y, z0)];
      if (sd > 0) G.quad(q[0], q[1], q[2], q[3], C.wood, PAT.plank);
      else G.quad(q[1], q[0], q[3], q[2], C.wood, PAT.plank);
      const r = [P2(sd * w0, y + 4.6, z0), P2(sd * w1, y + 4.6, z1), P2(sd * w1, y + 5.2, z1), P2(sd * w0, y + 5.2, z0)];
      if (sd > 0) G.quad(r[1], r[0], r[3], r[2], C.red, 0);
      else G.quad(r[0], r[1], r[2], r[3], C.red, 0);
    }
    G.quad(P2(-w0, y + 4.3, z0), P2(-w1, y + 4.3, z1), P2(w1, y + 4.3, z1), P2(w0, y + 4.3, z0), C.deck, PAT.plank);
  }
  addBox({ cx: x, cy: y + 2.15, cz: z, hx: 4.2, hy: 2.15, hz: 13, yaw, walk: true });
  for (const [mz, mh] of [[3, 17], [-5, 13]]) {
    const [mx, mzz] = off2(x, z, yaw, 0, mz);
    G.cyl(mx, y + 4.3, mzz, 0.32, 0.24, mh, 8, C.wood);
    const sw = mh * 0.42;
    for (const sd of [1, -1]) G.panel(mx, y + 7, mzz, yaw + (sd > 0 ? 0 : Math.PI), sw * 1.4, mh * 0.6, C.sail, 0.25, 0);
    G.box(mx, y + 4.3 + mh, mzz, 0.1, 0.1, 0.1, yaw, C.red, 0);
  }
}
function lighthouse(G, L) {
  const y = terraceAt(L.x, L.z)?.y ?? 3.2;
  G.cyl(L.x, y - 0.4, L.z, 4.6, 4.4, 2.2, 14, C.stone, PAT.stone);
  G.cyl(L.x, y + 1.8, L.z, 3.4, 2.6, 20, 14, C.white, 0);
  for (const hy of [7, 14]) G.cyl(L.x, y + 1.8 + hy, L.z, 3.4 - hy * 0.04 + 0.06, 3.4 - (hy + 1.6) * 0.04 + 0.06, 1.6, 14, C.red, 0);
  G.cyl(L.x, y + 21.8, L.z, 3.6, 3.6, 0.5, 14, C.stoneD, 0);
  G.cyl(L.x, y + 22.3, L.z, 1.8, 1.8, 2.6, 10, C.light, 0);
  G.cone(L.x, y + 24.9, L.z, 2.6, 3.4, 10, C.red, PAT.roof);
  const [dx, dz] = off2(L.x, L.z, 0.6, 0, 3);
  G.arch(dx, y + 1.8, dz, 0.6, 1.4, 2.4, C.wood, 0.05);
  // Colliders follow the rendered 14/10-sided drums: plinth, tapering shaft
  // in stacked segments, gallery ring, then the glazed lantern and its cap.
  const facet = (n) => (1 + Math.cos(Math.PI / n)) / 2;
  addCyl({ x: L.x, z: L.z, r: 4.5 * facet(14), y0: y - 0.4, y1: y + 1.8, climbable: true });
  for (let k = 0; k < 5; k++) addCyl({ x: L.x, z: L.z, r: (3.4 - 0.8 * (k + 0.5) / 5) * facet(14), y0: y + 1.8 + k * 4, y1: y + 5.8 + k * 4, climbable: true });
  addCyl({ x: L.x, z: L.z, r: 3.6 * facet(14), y0: y + 21.8, y1: y + 22.3, climbable: true });
  addCyl({ x: L.x, z: L.z, r: 1.8 * facet(10), y0: y + 22.3, y1: y + 24.9, climbable:false });
  coneSupport(L.x, y + 24.9, L.z, 2.6, 3.4, 10, 0, { foot: "circle", footR: 1.8 });
}
function fountain(G, F) {
  const y = terraceAt(F.x, F.z).y;
  G.cyl(F.x, y - 0.2, F.z, 6, 6, 0.9, 24, C.stoneL, PAT.stone, false);
  G.cyl(F.x, y - 0.2, F.z, 5.4, 5.4, 0.9, 24, C.stoneL, PAT.stone, false);
  for (let i = 0; i < 24; i++) {
    const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2, R = (r, a) => [F.x + Math.cos(a) * r, y + 0.7, F.z + Math.sin(a) * r];
    G.quad(R(5.4, a0), R(5.4, a1), R(6, a1), R(6, a0), C.cap, 0);
  }
  G.cyl(F.x, y + 0.45, F.z, 5.4, 5.4, 0.01, 24, C.water, 0);
  G.cyl(F.x, y + 0.6, F.z, 1.2, 0.9, 2.4, 10, C.stoneL, 0);
  G.cyl(F.x, y + 2.9, F.z, 2.6, 2.2, 0.4, 14, C.stoneL, 0);
  G.cyl(F.x, y + 3.25, F.z, 2.1, 2.1, 0.04, 14, C.water, 0);
  G.cyl(F.x, y + 3.3, F.z, 0.5, 0.25, 2.2, 8, C.cap, 0);
  addCyl({ x: F.x, z: F.z, r: 6, y0: y - 0.2, y1: y + 0.7 });
  addCyl({ x: F.x, z: F.z, r: 1.2, y0: y, y1: y + 5 });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, bx = F.x + Math.cos(a) * 9, bz = F.z + Math.sin(a) * 9;
    box2(G, bx, y, bz, 2.6, 0.45, 0.6, Math.atan2(Math.cos(a), -Math.sin(a)), C.woodL, PAT.plank);
  }
}
function lamp(G, x, y, z) {
  G.cyl(x, y, z, 0.12, 0.09, 3.6, 6, C.dark);
  G.box(x, y + 3.5, z, 0.55, 0.6, 0.55, 0, C.light, 0, { topCol: C.dark });
  addCyl({ x, z, r: 0.2, y0: y, y1: y + 4 });
}
function registerCutstoneBridgeCollision(Lm) {
  const [ax, az] = Lm.a, [bx, bz] = Lm.b, dx = bx - ax, dz = bz - az;
  const length = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
  const cx = (ax + bx) * 0.5, cz = (az + bz) * 0.5, top = Lm.y + 0.1;
  addBox({ cx, cz, cy: top - 0.09, hx: length * 0.5, hy: 0.09, hz: 3.55, yaw, walk: true });
  for (const s of [-1, 1]) {
    const [x, z] = off2(cx, cz, yaw, 0, s * 4.44);
    addBox({ cx: x, cz: z, cy: top + 0.4, hx: length * 0.5, hy: 0.4, hz: 0.24, yaw, walk: false });
  }
  const segments = 14;
  for (let k = 0; k <= segments; k += 2) {
    const t = k / segments, x = ax + dx * t, z = az + dz * t;
    for (const side of [-1, 1]) {
      const [px2, pz2] = off2(x, z, yaw, 0, side * 4.42), ground = sample(px2, pz2);
      if (ground < Lm.y - 9) addCyl({ x: px2, z: pz2, r: 1.18, y0: ground - 0.6, y1: Lm.y - 6.15, walk: false });
    }
  }
}
// Walkable paving is constructed from the same 2 m graph used by residents.
// The shallow surface conforms to the existing heightfield/wooden piers, and
// stops at stairs or sharp ground changes instead of floating across cliffs.
function buildKaelRoads(G, region) {
  const nav = new NavGrid(BOUNDS.x0, BOUNDS.z0, BOUNDS.x1, BOUNDS.z1, 2);
  World.kaelNav = nav;
  World.kaelPaths = [];
  for (const road of region.kaelRoads || []) {
    const a = region.places[road.from], b = region.places[road.to];
    if (!a || !b) throw new Error("Unknown Kael road endpoint: " + road.id);
    const found = nav.path(a[0], a[1], b[0], b[1]);
    if (!found) {
      World.kaelPaths.push({ id: road.id, from: road.from, to: road.to, width: road.width, pts: [], pavedSegments: 0, reachable: false });
      continue;
    }
    // NPC navigation retains exact destinations, but paving must end on
    // passable cells: an anchor can sit inside a decorative prop or stall.
    const end = nav.nearestOpen(nav.idx(b[0], b[1]));
    const pts = found.slice(0, -1);
    if (end >= 0) pts.push(nav.center(end));
    const clean = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.15);
    let painted = 0;
    const ground = (x, z) => groundAt(x, z, 400);
    for (let j = 1; j < clean.length; j++) {
      const a0 = clean[j - 1], b0 = clean[j];
      const dx = b0[0] - a0[0], dz = b0[1] - a0[1], length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const nx = -dz / length, nz = dx / length, count = Math.ceil(length / 1.35);
      for (let k = 0; k < count; k++) {
        const t0 = k / count, t1 = (k + 1) / count;
        const ax = a0[0] + dx * t0, az = a0[1] + dz * t0;
        const bx = a0[0] + dx * t1, bz = a0[1] + dz * t1;
        const cx = (ax + bx) / 2, cz = (az + bz) / 2;
        // The authored stair treads already have a stone surface and collision.
        if (stairSurface(cx, cz, 0.5) !== null || stairSurface(ax, az, 0.5) !== null || stairSurface(bx, bz, 0.5) !== null) continue;
        for (const width of [road.width, road.width * 0.7, 1.1]) {
          const half = width / 2;
          const corners = [
            [ax - nx * half, az - nz * half],
            [ax + nx * half, az + nz * half],
            [bx + nx * half, bz + nz * half],
            [bx - nx * half, bz - nz * half]
          ];
          const heights = corners.map(([x, z]) => ground(x, z));
          const mid = ground(cx, cz);
          if (Math.max(...heights, mid) - Math.min(...heights, mid) > 0.46) continue;
          if (corners.some(([x, z], i) => occupiedAt(x, z, heights[i], 0.1))) continue;
          // Counterclockwise winding gives the paving an upward-facing normal.
          G.quad(
            [corners[0][0], heights[0] + 0.055, corners[0][1]],
            [corners[1][0], heights[1] + 0.055, corners[1][1]],
            [corners[2][0], heights[2] + 0.055, corners[2][1]],
            [corners[3][0], heights[3] + 0.055, corners[3][1]],
            C.stoneL, PAT.cobble
          );
          painted++;
          break;
        }
      }
    }
    World.kaelPaths.push({ id: road.id, from: road.from, to: road.to, width: road.width, pts: clean, pavedSegments: painted, reachable: true });
  }
}
// The monastery's eastern tower blocks the 78 m terrace. Preserve the
// building and existing flights: this slim stone promenade follows the high
// side of the stair cut to connect the monastery forecourt to its east lane.
// It is walkable at the top level; the lower staircase remains clear below.
function buildUpperPromenade(G) {
  box2(G, 410, 77.76, -485.15, 22, 0.32, 2.4, 0,
    C.stoneL, PAT.cobble, true, true,
    { topCol: C.cap, topPat: PAT.cobble });
}
function buildKael(region) {
  const G = new Geo(), rnd = mulberry32(42), homes = [];
  buildWalls(G);
  buildTerraceFrontages(G);
  buildStairs(G);
  buildUpperPromenade(G);
  buildScenicWings(G, rnd);
  for (const B2 of [...BUILDINGS, ...SKYLINE_BUILDINGS]) {
    const r = (SPECIAL[B2.type] || house)(G, B2, rnd, {});
    if (r && B2.home) homes.push(r);
  }
  buildKaelGardens(G, rnd);
  const market = terraceAt(300, -420).y, harbor = 3.2;
  for (const S2 of STALLS) stall(G, S2, terraceAt(S2.x, S2.z)?.y ?? market);
  for (const Pr of PIERS) pier(G, Pr);
  ship(G, SHIP);
  lighthouse(G, LIGHTHOUSE);
  fountain(G, FOUNTAIN);
  {
    const y = terraceAt(BOARD.x, BOARD.z).y;
    for (const sd of [-1, 1]) {
      const [px2, pz2] = off2(BOARD.x, BOARD.z, BOARD.yaw, sd * 1.5, 0);
      G.box(px2, y, pz2, 0.2, 2.8, 0.2, BOARD.yaw, C.wood, 0);
    }
    box2(G, BOARD.x, y + 1, BOARD.z, 3.2, 1.6, 0.14, BOARD.yaw, C.wood, PAT.plank);
    G.box(BOARD.x, y + 1.15, BOARD.z, 2.8, 1.25, 0.18, BOARD.yaw, C.sail, 0);
    G.roof(BOARD.x, y + 2.7, BOARD.z, 3.4, 0.9, 0.5, BOARD.yaw, C.roof, C.woodL);
  }
  {
    const y = terraceAt(VIEWPOINT.x, VIEWPOINT.z).y;
    G.cyl(VIEWPOINT.x, y, VIEWPOINT.z, 1.6, 1.6, 1.2, 8, C.stoneL, PAT.stone);
    G.cyl(VIEWPOINT.x, y + 1.2, VIEWPOINT.z, 0.5, 0.35, 3.2, 8, C.cap, 0);
    icosa(G, VIEWPOINT.x, y + 4.8, VIEWPOINT.z, 0.9, C.lav);
    addCyl({ x: VIEWPOINT.x, z: VIEWPOINT.z, r: 1.6 * (1 + Math.cos(Math.PI / 8)) / 2, y0: y, y1: y + 1.2, climbable: true });
    addCyl({ x: VIEWPOINT.x, z: VIEWPOINT.z, r: 0.5, y0: y + 1.2, y1: y + 5 });
    for (const sd of [-1, 1]) box2(G, VIEWPOINT.x + sd * 6, y, VIEWPOINT.z + 4, 2.6, 0.45, 0.6, 0, C.woodL, PAT.plank);
  }
  const plant = [[365, -434], [427, -432], [374, -438], [422, -438], [360, -418], [434, -418], [470, -446], [292, -414], [323, -477], [410, -470], [492, -475], [334, -488], [442, -490], [318, -380], [490, -400], [250, -400], [470, -414]];
  for (const [x, z] of plant) {
    const t = terraceAt(x, z);
    if (t) tree(G, x, t.y + 0.4, z, 1 + rnd() * 0.4, rnd);
  }
  for (const [x, z] of [[380, -440], [414, -440], [380, -418], [414, -418], [340, -390], [430, -390], [470, -385], [300, -386], [404, -472], [390, -472], [380, -492], [404, -492]]) {
    const t = terraceAt(x, z);
    if (t) lamp(G, x, t.y, z);
  }
  for (let x = 306; x < 494; x += 9) {
    if (x > 382 && x < 412) continue;
    G.box(x, 50, -456.8, 3.2, 0.45, 0.9, 0, C.stone, 0);
    G.box(x, 50.45, -456.8, 3, 0.3, 0.8, 0, rnd() < 0.5 ? C.lav : C.pink, 0);
  }
  for (const [x, z, y] of [[330, -409.2, 23.6], [452, -409.2, 23.6], [325, -449.2, 49.6], [470, -449.2, 49.6], [338, -481.2, 77.6], [470, -481.2, 77.6]]) banner(G, x, y, z, 0, 6);
  const lm = region.landmarks.find((l) => l.kind === "arcade");
  if (lm) registerCutstoneBridgeCollision(lm);
  buildKaelRoads(G, region);
  const g = new Group();
  g.name = "kael";
  g.add(...G.meshChunks(townMaterial(DoubleSide)));
  TOWN.houses = homes;
  return g;
}
function createCutstoneBridge(scene, Lm) {
  if (!Lm) return { update() {
  }, ready: () => false };
  const T2 = three_module_exports, [ax, az] = Lm.a, [bx, bz] = Lm.b, dx = bx - ax, dz = bz - az;
  const length = Math.hypot(dx, dz), N = 14, span = length / N, yaw = Math.atan2(-dz, dx);
  const pale = new T2.MeshStandardMaterial({ color: 14998992, roughness: 0.96 });
  const shadow = new T2.MeshStandardMaterial({ color: 12104873, roughness: 0.96 });
  const root = new T2.Group();
  root.name = "Kael_Cutstone_V7_Arcade";
  scene.add(root);
  const dgeo = new T2.BoxGeometry(span + 0.012, 0.16, 7.1);
  const rgeo = new T2.BoxGeometry(span + 0.012, 0.82, 0.48);
  const pgeo = new T2.BoxGeometry(0.65, 4.8, 0.75);
  const dmesh = new T2.InstancedMesh(dgeo, pale, N);
  const rmesh = new T2.InstancedMesh(rgeo, pale, N * 2);
  const pmesh = new T2.InstancedMesh(pgeo, shadow, N * 4);
  dmesh.name = "Cutstone_far_decks";
  rmesh.name = "Cutstone_far_rails";
  pmesh.name = "Cutstone_far_arches";
  for (const mesh2 of [dmesh, rmesh, pmesh]) {
    mesh2.instanceMatrix.setUsage(T2.DynamicDrawUsage);
    mesh2.frustumCulled = false;
    root.add(mesh2);
  }
  const q = new T2.Quaternion().setFromAxisAngle(new T2.Vector3(0, 1, 0), yaw);
  const mat2 = new T2.Matrix4(), temp = new T2.Vector3(), vscale = new T2.Vector3(), marks = [], detail = [];
  const coords = (i) => [ax + dx * (i + 0.5) / N, az + dz * (i + 0.5) / N];
  const place = (mesh2, j, x, y, z, visible) => {
    temp.set(x, y, z);
    vscale.setScalar(visible ? 1 : 1e-5);
    mat2.compose(temp, q, vscale);
    mesh2.setMatrixAt(j, mat2);
  };
  function fallback(i, visible) {
    const [x, z] = coords(i);
    place(dmesh, i, x, Lm.y + 0.02, z, visible);
    for (let a = 0; a < 2; a++) {
      const [wx, wz] = off2(x, z, yaw, 0, (a ? 1 : -1) * 4.44);
      place(rmesh, i * 2 + a, wx, Lm.y + 0.51, wz, visible);
    }
    let idx = i * 4;
    for (const sx of [-span * 0.43, span * 0.43]) for (const sz of [-4.25, 4.25]) {
      const [wx, wz] = off2(x, z, yaw, sx, sz);
      place(pmesh, idx++, wx, Lm.y - 2.42, wz, visible);
    }
  }
  for (let i = 0; i < N; i++) {
    fallback(i, true);
    const [x, z] = coords(i);
    marks.push({ x, z });
  }
  for (const mesh2 of [dmesh, rmesh, pmesh]) mesh2.instanceMatrix.needsUpdate = true;
  const pierGeo = new T2.CylinderGeometry(1.35, 1.85, 1, 8, 1);
  const pier2 = new T2.InstancedMesh(pierGeo, shadow, 2 * Math.ceil((N + 1) / 2));
  let pi = 0;
  for (let k = 0; k <= N; k += 2) {
    const x = ax + dx * k / N, z = az + dz * k / N, upper = Lm.y - 6.15;
    for (const side of [-1, 1]) {
      const [px2, pz2] = off2(x, z, yaw, 0, side * 4.42), ground = sample(px2, pz2);
      if (upper - ground < 3) continue;
      const h = upper - ground + 0.6;
      mat2.compose(new T2.Vector3(px2, ground - 0.6 + h * 0.5, pz2), new T2.Quaternion(), new T2.Vector3(1, h, 1));
      pier2.setMatrixAt(pi++, mat2);
    }
  }
  pier2.count = pi;
  pier2.instanceMatrix.needsUpdate = true;
  pier2.frustumCulled = false;
  pier2.name = "Cutstone_permanent_piers";
  root.add(pier2);
  let loading2 = false, loaded = false, lastCheck = -1e6;
  async function loadDetailed() {
    if (loading2 || loaded) return;
    loading2 = true;
    try {
      if (typeof DecompressionStream === "undefined") throw Error("compressed GLB unsupported");
      const response = await fetch(new URL("./assets/kael-cutstone-v7.glb.gz", import.meta.url));
      if (!response.ok) throw Error(`compressed GLB fetch failed: ${response.status}`);
      const ab = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(ab, "", resolve, reject));
      for (let i = 0; i < N; i++) {
        const [x, z] = coords(i), g = new T2.Group();
        g.name = "Cutstone_V7_span_" + i;
        g.position.set(x, Lm.y - 6.65, z);
        g.rotation.y = yaw;
        gltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          const mesh2 = obj.clone();
          mesh2.geometry.computeBoundingBox();
          const bb = mesh2.geometry.boundingBox;
          mesh2.scale.set(span / (bb.max.x - bb.min.x), 1, 7.1 / 2.9177);
          mesh2.castShadow = false;
          mesh2.receiveShadow = true;
          g.add(mesh2);
        });
        g.visible = false;
        root.add(g);
        detail.push(g);
      }
      loaded = true;
      lastCheck = -1e6;
    } catch (err) {
      console.warn("V7 model load failed, playable bridge remains:", err);
    }
  }
  return {
    ready: () => loaded,
    update(px2, pz2, now) {
      if (now - lastCheck < 400) return;
      lastCheck = now;
      if (!loading2 && marks.some((p) => Math.hypot(p.x - px2, p.z - pz2) < 340)) void loadDetailed();
      if (!loaded) return;
      let changed = false;
      for (let i = 0; i < N; i++) {
        const near = Math.hypot(marks[i].x - px2, marks[i].z - pz2) < 49;
        if (detail[i].visible !== near) {
          detail[i].visible = near;
          fallback(i, !near);
          changed = true;
        }
      }
      if (changed) for (const mesh2 of [dmesh, rmesh, pmesh]) mesh2.instanceMatrix.needsUpdate = true;
    }
  };
}
// Rate-limit complete shadow maps, while keeping moving casters live.
function createShadowRefreshSchedule(){
  let lastAt=-Infinity,lastX=0,lastZ=0,lastCut,dirty=true;
  return {
    invalidate(){dirty=true;},
    due(now,interval,cut,x,z,yaw,extent){
      const cx=x-Math.sin(yaw)*extent*.55,cz=z-Math.cos(yaw)*extent*.55;
      const limit=extent*.1;
      const moved=(cx-lastX)**2+(cz-lastZ)**2>=limit*limit;
      if(!dirty&&cut===lastCut&&!moved&&now>=lastAt&&now-lastAt<interval-1e-6)return false;
      dirty=false;lastAt=now;lastX=cx;lastZ=cz;lastCut=cut;
      return true;
    }
  };
}
var SunShadow = class {
  constructor(scene, sunDir) {
    this.dir = sunDir;
    const L = this.light = new DirectionalLight(16777215, 1);
    L.castShadow = true;
    L.shadow.mapSize.set(CFG.shadowSize, CFG.shadowSize);
    const E = CFG.shadowExtent, sc = L.shadow.camera;
    sc.left = -E;
    sc.right = E;
    sc.top = E;
    sc.bottom = -E;
    sc.near = 1;
    sc.far = 1050;
    L.shadow.bias = -22e-5;
    L.shadow.normalBias = IS_MOBILE ? 0.26 : 0.16;
    scene.add(L, L.target);
    this.right = new Vector3().crossVectors(new Vector3(0, 1, 0), sunDir).normalize();
    this.up = new Vector3().crossVectors(sunDir, this.right).normalize();
    this.c = new Vector3();
  }
  setResolution(size) {
    const shadow = this.light.shadow;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    // Three only allocates the target when it has no shadow map.
    shadow.map?.dispose();
    shadow.map = null;
  }
  update(x, z, yaw) {
    const E = CFG.shadowExtent, c = this.c;
    c.set(x - Math.sin(yaw) * E * 0.55, 0, z - Math.cos(yaw) * E * 0.55);
    c.y = sample(c.x, c.z);
    const texel = 2 * E / this.light.shadow.mapSize.x;
    const a = Math.round(c.dot(this.right) / texel) * texel, b = Math.round(c.dot(this.up) / texel) * texel, d = c.dot(this.dir);
    const t = this.light.target.position;
    t.copy(this.right).multiplyScalar(a).addScaledVector(this.up, b).addScaledVector(this.dir, d);
    this.light.position.copy(t).addScaledVector(this.dir, 700);
    this.light.target.updateMatrixWorld();
  }
};
var TREE_KINDS = { broad: 0, conifer: 1 };
var TREE_VARIANTS = 3;
var CLEAR = { great_tree: 60, windmill: 26, monastery: 70, gazebo: 22, shrine: 30, arch: 9, ship: 0, pier: 0 };
function exclusions(R) {
  const ex = [...(R.highlandRuinExclusions??[])];
  for (const L of R.landmarks) {
    if (L.kind === "bridge" || L.kind === "arcade") for (let t = 0; t <= 1; t += 0.05) ex.push([L.a[0] + (L.b[0] - L.a[0]) * t, L.a[1] + (L.b[1] - L.a[1]) * t, 14]);
    else if (CLEAR[L.kind]) ex.push([L.x, L.z, CLEAR[L.kind]]);
  }
  for (const w of R.waypoints) ex.push([w.x, w.z, 7]);
  return ex;
}
function edgeness(x, z, h) {
  let m = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    m = Math.max(m, Math.abs(sample(x + c * 16, z + s * 16) - h), Math.abs(sample(x + c * 34, z + s * 34) - h) * 0.8);
  }
  return sstep(7, 24, m);
}
// Thin only the northern/northeastern skeleton highlands. Filter after the
// original scatter so the seeded placement stream and rock scatter stay intact.
function highlandTreeRetention(R,t) {
  if(R.id!=="sernbeld-starter")return 1;
  let weight=0;
  for(const {t: tier,f} of World.F.tiers){
    if((tier.id==="north_heights"||tier.id==="ne_heights")&&f.near(t.x,t.z))
      weight=Math.max(weight,sstep(-55,0,f.sample(t.x,t.z))*sstep(55,78,t.y));
  }
  // The authored highland extends beyond the original tier polygons.
  weight=Math.max(weight,sstep(65,85,t.y)*sstep(-375,-260,t.x)*(1-sstep(-480,-350,t.z)));
  return 1-.88*weight;
}
function keepHighlandTree(R,t){
  let h=Math.imul(Math.round(t.x*100),0x9e3779b1)^Math.imul(Math.round(t.z*100),0x85ebca6b);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);h^=h>>>16;
  return (h>>>0)/4294967296<highlandTreeRetention(R,t);
}
function scatterVegetation(R) {
  const rnd = mulberry32(20261118), ex = exclusions(R), mk = [0, 0, 0, 0], n = new Vector3();
  const trees = [], rocks = [];
  const lim = CFG.half - 10, rv = World.F.river;
  const excluded = (x, z) => (!R.townV14 && x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1) || ex.some(([ex_, ez, r]) => (x - ex_) ** 2 + (z - ez) ** 2 < r * r);
  const nearRiver = (x, z, k) => rv.near(x, z) && rv.sample(x, z) < rv.b * k;
  const step = 7;
  for (let z = -lim; z < lim; z += step) for (let x = -lim; x < lim; x += step) {
    const px2 = x + (rnd() - 0.5) * step * 0.9, pz2 = z + (rnd() - 0.5) * step * 0.9, r1 = rnd(), r2 = rnd(), r3 = rnd();
    const h = sample(px2, pz2);
    if (h < 3) continue;
    normalAt(px2, pz2, n);
    if (n.y < 0.86) continue;
    maskAt(px2, pz2, mk);
    if (mk[0] > 0.08 || mk[1] > 0.15 || mk[3] > 0.15) continue;
    if (nearRiver(px2, pz2, 2.4) || excluded(px2, pz2)) continue;
    const clump = sstep(0.04, 0.32, fbm(N2, px2 * 36e-4, pz2 * 36e-4, 3));
    const edge = edgeness(px2, pz2, h);
    let dens = 0.015 + 0.38 * clump + 0.3 * edge;
    if (mk[2] > 0.3) dens *= 0.12;
    if (r1 > dens) continue;
    const coniferP = 0.18 + 0.55 * sstep(30, 100, h) + 0.25 * fbm(N1, px2 * 6e-3, pz2 * 6e-3, 2);
    const kind = r2 < coniferP ? TREE_KINDS.conifer : TREE_KINDS.broad;
    trees.push({
      x: px2,
      y: h - 0.15,
      z: pz2,
      kind,
      v: kind * TREE_VARIANTS + Math.floor(r3 * TREE_VARIANTS),
      s: kind === TREE_KINDS.conifer ? 0.8 + rnd() * 0.5 : 0.8 + rnd() * 0.45,
      rot: rnd() * Math.PI * 2,
      hue: rnd()
    });
  }
  const rstep = 8;
  for (let z = -lim; z < lim; z += rstep) for (let x = -lim; x < lim; x += rstep) {
    const px2 = x + (rnd() - 0.5) * rstep, pz2 = z + (rnd() - 0.5) * rstep, r1 = rnd();
    const h = sample(px2, pz2);
    if (h < -0.6) continue;
    normalAt(px2, pz2, n);
    maskAt(px2, pz2, mk);
    if (mk[0] > 0.3 || mk[3] > 0.3 || excluded(px2, pz2)) continue;
    let s = 0;
    if (mk[1] > 0.4 && h < 5) {
      if (r1 < 0.28) s = 0.18 + rnd() * 0.35;
    } else if (nearRiver(px2, pz2, 3) && !nearRiver(px2, pz2, 0.9)) {
      if (r1 < 0.3) s = 0.3 + rnd() * 0.7;
    } else if (n.y > 0.55 && n.y < 0.93 && edgeness(px2, pz2, h) > 0.4) {
      if (r1 < 0.32) s = 0.7 + rnd() * 1.8;
    } else if (n.y > 0.9 && r1 < 0.012) s = 0.5 + rnd() * 1;
    if (!s) continue;
    rocks.push({ x: px2, y: h - 0.22 * s, z: pz2, s, v: Math.floor(rnd() * 4), rot: rnd() * Math.PI * 2, tilt: (rnd() - 0.5) * 0.4 });
  }
  return { trees: trees.filter(t=>keepHighlandTree(R,t)&&(!R.townV14||!townV14Excludes(t.x,t.z,1.4))), rocks:R.townV14?rocks.filter(r=>!townV14Excludes(r.x,r.z,1.2)):rocks };
}
var GATHER = {
  flower_pink: { item: "wind_blossom", mesh: "flower", tint: [0.97, 0.63, 0.8], respawn: 600 },
  flower_lilac: { item: "mist_star", mesh: "flower", tint: [0.76, 0.63, 0.96], respawn: 900 },
  flower_yellow: { item: "sunpetal", mesh: "flower", tint: [0.99, 0.88, 0.48], respawn: 600 },
  herb: { item: "field_herb", mesh: "herb", tint: [0.5, 0.74, 0.36], respawn: 600 },
  mushroom: { item: "pine_cap", mesh: "mushroom", tint: [0.85, 0.52, 0.33], respawn: 900 },
  pebble: { item: "river_pebble", mesh: "pebble", tint: [0.8, 0.78, 0.71], respawn: 600 },
  crystal: { item: "clear_crystal", mesh: "crystal", tint: [0.62, 0.9, 1], respawn: 1800 },
  petal: { item: "aether_petal", mesh: "petal", tint: [1, 0.78, 0.88], respawn: 1200 },
  roadside_mugwort:{item:"roadside_mugwort",mesh:"herb",tint:[0.45,0.62,0.38],respawn:600},
  round_clover:{item:"round_clover",mesh:"herb",tint:[0.5,0.75,0.42],respawn:600},
  salt_star_herb:{item:"salt_star_herb",mesh:"flower",tint:[0.9,0.87,0.67],respawn:900},
  seashell:{item:"seashell",mesh:"pebble",tint:[0.87,0.81,0.73],respawn:600},
  wave_cap_mushroom:{item:"wave_cap_mushroom",mesh:"mushroom",tint:[0.69,0.53,0.4],respawn:900}
};
function noiseAt(tex, u, v, ch) {
  const S2 = tex.image.width, d = tex.image.data;
  const x = (u % 1 + 1) % 1 * S2, y = (v % 1 + 1) % 1 * S2;
  const i = Math.floor(x) % S2, j = Math.floor(y) % S2;
  return d[(j * S2 + i) * 4 + ch] / 255;
}
function edgeness2(x, z, h) {
  let m = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    m = Math.max(m, Math.abs(sample(x + Math.cos(a) * 14, z + Math.sin(a) * 14) - h));
  }
  return sstep(6, 20, m);
}
function scatterGatherables(R, trees, noiseTex) {
  const r = mulberry32(777), nodes = [], mk = [0, 0, 0, 0], n = new Vector3(), lim = CFG.half - 20, rv = World.F.river;
  const push = (type, x, z) => {
    const y = sample(x, z);
    nodes.push({ id: `${type}:${nodes.length}`, type, x, y, z, rot: r() * Math.PI * 2, s: 0.85 + r() * 0.3 });
  };
  const okGround = (x, z) => {
    const h = sample(x, z);
    if (h < 0.8) return false;
    maskAt(x, z, mk);
    if (mk[0] > 0.2 || mk[3] > 0.3) return false;
    if (rv.near(x, z) && rv.sample(x, z) < rv.b * 1.1) return false;
    return true;
  };
  for (let z = -lim; z < lim; z += 9) for (let x = -lim; x < lim; x += 9) {
    const px2 = x + (r() - 0.5) * 8, pz2 = z + (r() - 0.5) * 8, roll = r();
    if (!okGround(px2, pz2)) continue;
    const h = sample(px2, pz2);
    normalAt(px2, pz2, n);
    maskAt(px2, pz2, mk);
    if (mk[2] > 0.5 && n.y > 0.85) {
      if (roll < 0.1) {
        const hue = noiseAt(noiseTex, px2 * 0.021 + 0.5, pz2 * 0.021 + 0.5, 0);
        push(hue < 0.36 ? "flower_pink" : hue < 0.7 ? "flower_lilac" : "flower_yellow", px2, pz2);
      }
    } else if (mk[1] > 0.5 && h < 4.5) {
      if (roll < 0.1) push("pebble", px2, pz2);
    } else if (rv.near(px2, pz2) && rv.sample(px2, pz2) < rv.b * 2.6) {
      if (roll < 0.22) push("pebble", px2, pz2);
    } else if (n.y > 0.88 && roll < 0.035 && sstep(0.15, 0.45, fbm(N3, px2 * 4e-3, pz2 * 4e-3, 2) + 0.2) > 0.5) {
      push("herb", px2, pz2);
    } else if (n.y > 0.6 && n.y < 0.9 && roll < 0.05 && edgeness2(px2, pz2, h) > 0.6) {
      push("crystal", px2, pz2);
    }
  }
  for (const t of trees) {
    if (t.kind !== 1 || r() > 0.045) continue;
    const a = r() * Math.PI * 2, d = 1.6 + r() * 1.6, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    if (okGround(x, z)) push("mushroom", x, z);
  }
  const gt = R.landmarks.find((l) => l.kind === "great_tree");
  for (let k = 0; gt && k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + r() * 0.5, d = 9 + r() * 18, x = gt.x + Math.cos(a) * d, z = gt.z + Math.sin(a) * d;
    if (okGround(x, z)) push("petal", x, z);
  }
  const original=nodes.slice(), added=[];
  const types=[["roadside_mugwort","herb"],["round_clover","flower"],["salt_star_herb","pebble"],["seashell","pebble"],["wave_cap_mushroom","mushroom"]];
  for(let i=0;i<types.length;i++){
    const [type,source]=types[i];let accepted=0;
    const candidates=original.filter(v=>v.type.startsWith(source)&&(!["salt_star_herb","seashell"].includes(type)||v.y<4.5));
    const center=R.places?.[i===2||i===3?"quay":"plaza"];
    if(center)candidates.sort((a,b)=>Math.hypot(a.x-center.x,a.z-center.z)-Math.hypot(b.x-center.x,b.z-center.z));
    for(const v of candidates){
      if(accepted>=30)break;
      const a=(i+1)*1.7+v.rot,x=v.x+Math.cos(a)*2,z=v.z+Math.sin(a)*2;
      if(!okGround(x,z))continue;
      normalAt(x,z,n);const y=sample(x,z);
      if(n.y<0.8||Math.abs(y-v.y)>0.8||added.some(a=>Math.hypot(a.x-x,a.z-z)<1.5))continue;
      added.push({id:type+":"+v.id,type,x,y,z,rot:v.rot,s:v.s});accepted++;
    }
  }
  nodes.push(...added);
  for(const n of R.gatherables??[]){
    const y=sample(n.x,n.z);
    if(!okGround(n.x,n.z)||!GATHER[n.type]||nodes.some(q=>q.id===n.id))throw Error('Invalid authored gatherable '+n.id);
    nodes.push({...n,y,rot:r()*Math.PI*2,s:1});
  }
  return R.townV14?nodes.filter(n=>n.id.startsWith('starter-mugwort-')||!townV14Excludes(n.x,n.z,.3)):nodes;
}
function isAvailable(node, picked, now = Date.now()) {
  const t = picked[node.id];
  return !t || now - t > GATHER[node.type].respawn * 1e3;
}
var LEAF_CELL = { broad: [0, 0.5], needle: [0.5, 0.5], blossom: [0, 0], small: [0.5, 0] };
function leafShape(g, x, y, len, wid, ang, lum) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  const gr = g.createLinearGradient(0, -wid, 0, wid);
  gr.addColorStop(0, `rgb(${lum},${lum},${lum})`);
  gr.addColorStop(1, `rgb(${lum * 0.72 | 0},${lum * 0.72 | 0},${lum * 0.72 | 0})`);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -wid, len, 0);
  g.quadraticCurveTo(len * 0.45, wid, 0, 0);
  g.fill();
  g.restore();
}
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}
function makeLeafAtlas() {
  const S2 = 512, C2 = 256;
  const [cv, g] = canvas(S2, S2);
  const [pv, pg] = canvas(S2, S2);
  const r = mulberry32(5);
  const cell = (u0, v0) => [u0 * S2, (1 - v0 - 0.5) * S2];
  {
    const [ox, oy] = cell(...LEAF_CELL.broad);
    for (let k = 0; k < 95; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 96, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      leafShape(g, x, y, 20 + r() * 18, 7 + r() * 6, a + (r() - 0.5) * 1.4, 150 + r() * 105 | 0);
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.small);
    for (let k = 0; k < 170; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      leafShape(g, x, y, 13 + r() * 10, 5 + r() * 3, a + (r() - 0.5) * 1.6, 140 + r() * 115 | 0);
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.needle);
    g.lineCap = "round";
    for (let k = 0; k < 520; k++) {
      const t = r(), y = oy + C2 * (1 - t) - 4, half = (1 - t * 0.85) * 104, side = r() < 0.5 ? -1 : 1;
      const x0 = ox + C2 / 2 + (r() - 0.5) * 8, len = 16 + r() * half * 0.9;
      const lum = 120 + r() * 120 | 0;
      g.strokeStyle = `rgb(${lum},${lum},${lum})`;
      g.lineWidth = 2 + r() * 2.5;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + side * len, y - len * (0.25 + r() * 0.3));
      g.stroke();
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.blossom);
    for (let k = 0; k < 30; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 96;
      leafShape(g, ox + C2 / 2 + Math.cos(a) * d, oy + C2 / 2 + Math.sin(a) * d, 18 + r() * 10, 6 + r() * 4, a, 110 + r() * 60 | 0);
    }
    for (let k = 0; k < 120; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      const pr = 5 + r() * 5, lum = 200 + r() * 55 | 0, rot = r() * 6;
      for (const ctx of [g, pg]) {
        ctx.fillStyle = ctx === g ? `rgb(${lum},${lum},${lum})` : "#fff";
        for (let p = 0; p < 5; p++) {
          const pa = rot + p / 5 * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(pa) * pr * 0.7, y + Math.sin(pa) * pr * 0.7, pr * 0.62, pr * 0.42, pa, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      g.fillStyle = "rgb(255,235,170)";
      g.beginPath();
      g.arc(x, y, pr * 0.25, 0, Math.PI * 2);
      g.fill();
    }
  }
  return toTexture(g, pg, S2, S2, true);
}
function makeGrassAtlas() {
  const W = 512, H = 256, [cv, g] = canvas(W, H), [pv, pg] = canvas(W, H), r = mulberry32(17);
  for (let cellI = 0; cellI < 2; cellI++) {
    const ox = cellI * 256;
    for (let k = 0; k < 26; k++) {
      const x = ox + 20 + r() * 216, h = (0.45 + r() * 0.55) * (H - 12), bend = (r() - 0.5) * 70, w = 5 + r() * 6;
      const lum = 150 + r() * 105 | 0;
      const gr = g.createLinearGradient(0, H, 0, H - h);
      gr.addColorStop(0, `rgb(${lum * 0.55 | 0},${lum * 0.55 | 0},${lum * 0.55 | 0})`);
      gr.addColorStop(1, `rgb(${lum},${lum},${lum})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - w / 2, H);
      g.quadraticCurveTo(x - w / 2 + bend * 0.4, H - h * 0.55, x + bend, H - h);
      g.quadraticCurveTo(x + w / 2 + bend * 0.4, H - h * 0.55, x + w / 2, H);
      g.closePath();
      g.fill();
      if (cellI === 1 && k % 4 === 0) {
        const fx = x + bend, fy = H - h, pr = 7 + r() * 5;
        for (const ctx of [g, pg]) {
          ctx.fillStyle = ctx === g ? "rgb(255,255,255)" : "#fff";
          for (let p = 0; p < 5; p++) {
            const pa = p / 5 * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(fx + Math.cos(pa) * pr * 0.6, fy + Math.sin(pa) * pr * 0.6, pr * 0.55, pr * 0.38, pa, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        g.fillStyle = "rgb(255,230,150)";
        g.beginPath();
        g.arc(fx, fy, pr * 0.28, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  return toTexture(g, pg, W, H, false);
}
function toTexture(g, pg, W, H, mip) {
  const a = g.getImageData(0, 0, W, H).data, p = pg.getImageData(0, 0, W, H).data, out2 = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const si = ((H - 1 - y) * W + x) * 4, di = (y * W + x) * 4;
    out2[di] = a[si + 3] > 8 ? a[si] : 170;
    out2[di + 1] = p[si + 3];
    out2[di + 2] = 0;
    out2[di + 3] = a[si + 3];
  }
  const t = new DataTexture(out2, W, H, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = mip ? LinearMipmapLinearFilter : LinearMipmapNearestFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
var V3 = Vector3;
var UP2 = new V3(0, 1, 0);
var Mesher = class {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.a = [];
    this.i = [];
  }
  get count() {
    return this.p.length / 3;
  }
  v(p, n, u, v, a = [1, 0, 0]) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.a.push(a[0], a[1], a[2]);
    return this.count - 1;
  }
  tri(a, b, c) {
    this.i.push(a, b, c);
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aLeaf", new Float32BufferAttribute(this.a, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
};
function tube(m, P2, R, sides, flare = null) {
  let nrm = Math.abs(P2[1].clone().sub(P2[0]).normalize().y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
  const rings = [];
  let vAcc = 0;
  for (let i = 0; i < P2.length; i++) {
    const T2 = (i < P2.length - 1 ? P2[i + 1].clone().sub(P2[i]) : P2[i].clone().sub(P2[i - 1])).normalize();
    nrm.sub(T2.clone().multiplyScalar(nrm.dot(T2))).normalize();
    const bin = new V3().crossVectors(T2, nrm);
    if (i > 0) vAcc += P2[i].distanceTo(P2[i - 1]);
    const ring2 = [];
    for (let s = 0; s <= sides; s++) {
      const a = s / sides * Math.PI * 2, dir = nrm.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      const r = R[i] * (flare ? flare(i, a) : 1);
      ring2.push(m.v(P2[i].clone().addScaledVector(dir, r), dir, s / sides, vAcc / (R[0] * 6.283), [0.85, 0, P2[i].y]));
    }
    rings.push(ring2);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s], d = rings[i + 1][s + 1];
    m.tri(a, b, c);
    m.tri(b, d, c);
  }
}
function branchPath(r, start, dir, len, n, upBias) {
  const pts = [start.clone()], d = dir.clone().normalize(), p = start.clone();
  for (let i = 1; i < n; i++) {
    d.addScaledVector(UP2, upBias).add(new V3((r() - 0.5) * 0.25, (r() - 0.5) * 0.1, (r() - 0.5) * 0.25)).normalize();
    p.addScaledVector(d, len / (n - 1));
    pts.push(p.clone());
  }
  return pts;
}
function cardBasis(n, ang) {
  const t1 = (Math.abs(n.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0)).cross(n).normalize();
  const t2 = new V3().crossVectors(n, t1);
  const c = Math.cos(ang), s = Math.sin(ang);
  return [t1.clone().multiplyScalar(c).addScaledVector(t2, s), t2.clone().multiplyScalar(c).addScaledVector(t1, -s)];
}
function foliage(m, r, clusters, cell, cardsPer, sizeK) {
  const C2 = new V3(), mn = new V3(1e9, 1e9, 1e9), mx = new V3(-1e9, -1e9, -1e9);
  for (const c of clusters) {
    C2.add(c.c);
    mn.min(c.c.clone().subScalar(c.r));
    mx.max(c.c.clone().addScalar(c.r));
  }
  C2.divideScalar(clusters.length);
  const Rad = mx.clone().sub(mn).multiplyScalar(0.5).max(new V3(0.5, 0.5, 0.5));
  C2.copy(mn).add(mx).multiplyScalar(0.5);
  for (const cl of clusters) {
    const tone = r();
    for (let k = 0; k < cardsPer; k++) {
      const u = new V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
      const pos = cl.c.clone().addScaledVector(u, cl.r * (0.3 + 0.5 * r()));
      const outward = pos.clone().sub(C2).divide(Rad).normalize();
      const n = u.clone().multiplyScalar(0.6).addScaledVector(outward, 0.8).add(new V3(0, 0.25, 0)).normalize();
      const [t1, t2] = cardBasis(n, r() * Math.PI * 2), size = cl.r * sizeK * (0.85 + r() * 0.35);
      const ids = [];
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = pos.clone().addScaledVector(t1, cx * size / 2).addScaledVector(t2, cy * size / 2);
        const d = p.clone().sub(C2).divide(Rad), dl = Math.min(1.2, d.length());
        const N = d.clone().normalize().multiplyScalar(0.82).addScaledVector(n, 0.18).normalize();
        const ao = Math.min(1, 0.28 + 0.72 * dl) * (0.72 + 0.28 * Math.min(1, Math.max(0, d.y * 0.5 + 0.5)));
        ids.push(m.v(p, N, cell[0] + (cx + 1) * 0.25, cell[1] + (cy + 1) * 0.25, [ao, tone, p.y]));
      }
      m.tri(ids[0], ids[1], ids[2]);
      m.tri(ids[0], ids[2], ids[3]);
    }
  }
}
function generateBroadleaf(seed, P2) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = P2.H, r0 = P2.trunkR ?? H * 0.034;
  const top = new V3((r() - 0.5) * H * 0.08, H * P2.split, (r() - 0.5) * H * 0.08);
  const ctrl = new V3((r() - 0.5) * H * 0.12, H * P2.split * 0.5, (r() - 0.5) * H * 0.12);
  const trunk = [], tr = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5, a = new V3(0, -0.5, 0).lerp(ctrl, t), b = ctrl.clone().lerp(top, t);
    trunk.push(a.lerp(b, t));
    tr.push(r0 * (1 - t * 0.35));
  }
  tube(bark, trunk, tr, P2.sides ?? 7, (i, a) => i === 0 ? 1.5 + 0.22 * Math.sin(a * 5 + seed) : i === 1 ? 1.12 : 1);
  const clusters = [];
  for (let k = 0; k < P2.limbs; k++) {
    const a = k / P2.limbs * Math.PI * 2 + r() * 0.7;
    const dir = new V3(Math.cos(a) * P2.spread, 1, Math.sin(a) * P2.spread);
    const len = H * (0.36 + r() * 0.14);
    const pts = branchPath(r, top, dir, len, 5, P2.upBias ?? 0.22);
    tube(bark, pts, pts.map((_, i) => r0 * (0.62 - i * 0.11)), 5);
    clusters.push({ c: pts[4], r: P2.rc * (1 + r() * 0.3) }, { c: pts[2].clone().add(new V3(0, P2.rc * 0.4, 0)), r: P2.rc * 0.8 });
    for (let s = 0; s < P2.sub; s++) {
      const from = pts[2 + s], sa = a + (s ? 1 : -1) * (0.8 + r() * 0.5);
      const sp = branchPath(r, from, new V3(Math.cos(sa), 0.7, Math.sin(sa)), len * 0.5, 4, 0.25);
      tube(bark, sp, sp.map((_, i) => r0 * (0.3 - i * 0.07)), 4);
      clusters.push({ c: sp[3], r: P2.rc * (0.85 + r() * 0.25) });
    }
  }
  clusters.push({ c: top.clone().add(new V3(0, H * 0.3, 0)), r: P2.rc * 1.2 });
  foliage(leaf, r, clusters, LEAF_CELL[P2.cell], P2.cards, P2.sizeK ?? 1.3);
  return finish(bark, leaf);
}
function generateConifer(seed, P2) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = P2.H, lean = new V3((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4);
  const axis = (y) => new V3(lean.x * y / H, y, lean.z * y / H);
  const trunk = [0, 0.3, 0.6, 0.85, 1.02].map((t) => axis(-0.4 + t * (H + 0.4)));
  tube(bark, trunk, trunk.map((_, i) => H * 0.024 * (1 - i * 0.2)), 6, (i, a) => i === 0 ? 1.35 + 0.15 * Math.sin(a * 4) : 1);
  for (let L = 0; L < P2.levels; L++) {
    const t = L / (P2.levels - 1), y = H * (0.2 + 0.74 * t), R = P2.Rmax * Math.pow(1 - t, 0.85) + 0.45;
    const count = Math.max(3, P2.per - Math.floor(t * 2.5));
    for (let c = 0; c < count * 1.5; c++) {
      const inner = c >= count;
      const ang = L * 2.39996 + (inner ? (c - count + 0.5) * 2 : c) / count * Math.PI * 2 + r() * 0.35, dir = new V3(Math.cos(ang), 0, Math.sin(ang));
      const perp = new V3(-dir.z, 0, dir.x), beta = (c % 2 ? 0.55 : -0.55) + (r() - 0.5) * 0.3;
      const lat = perp.clone().multiplyScalar(Math.cos(beta)).addScaledVector(UP2, Math.sin(beta));
      const Rk = inner ? R * 0.6 : R;
      const droop = inner ? -0.25 : 0.3 + 0.25 * r(), base = axis(y + (inner ? R * 0.15 : 0)), w = Rk * 1.2, rows = [];
      for (const s of [0, 0.5, 1]) {
        const ctr = base.clone().addScaledVector(dir, Rk * s).addScaledVector(UP2, Rk * (0.18 * s - droop * s * s));
        const N = dir.clone().multiplyScalar(0.9 + 0.3 * s).addScaledVector(UP2, 0.65).normalize();
        const ao = (0.35 + 0.6 * s) * (0.72 + 0.28 * t);
        rows.push([-1, 1].map((side) => leaf.v(
          ctr.clone().addScaledVector(lat, side * w / 2),
          N,
          LEAF_CELL.needle[0] + (side + 1) * 0.25,
          LEAF_CELL.needle[1] + s * 0.5,
          [ao, r(), ctr.y]
        )));
      }
      for (let k = 0; k < 2; k++) {
        const [a, b] = rows[k], [c2, d] = rows[k + 1];
        leaf.tri(a, b, d);
        leaf.tri(a, d, c2);
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    const dir = new V3(Math.cos(k * Math.PI / 2), 0, Math.sin(k * Math.PI / 2)), base = axis(H * 0.88), hgt = H * 0.2;
    const ids = [];
    for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      ids.push(leaf.v(
        base.clone().addScaledVector(dir, sx * 0.55).addScaledVector(UP2, sy * hgt),
        new V3(dir.z, 0.6, -dir.x).normalize(),
        LEAF_CELL.needle[0] + (sx + 1) * 0.25,
        LEAF_CELL.needle[1] + sy * 0.5,
        [0.95, r(), H]
      ));
    }
    leaf.tri(ids[0], ids[1], ids[2]);
    leaf.tri(ids[0], ids[2], ids[3]);
  }
  return finish(bark, leaf);
}
function generateGreatTree(seed) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = 34, r0 = 2.9;
  const trunk = [], tr = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, tw = t * 2.4;
    trunk.push(new V3(Math.sin(tw) * 0.9 * t, -0.6 + t * H * 0.38, Math.cos(tw) * 0.6 * t - 0.6 * t));
    tr.push(r0 * (1 - t * 0.38));
  }
  tube(bark, trunk, tr, 12, (i, a) => i === 0 ? 1.7 + 0.35 * Math.max(0, Math.sin(a * 6)) : i === 1 ? 1.25 + 0.15 * Math.sin(a * 6) : 1);
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + r() * 0.4, d = new V3(Math.cos(a), 0, Math.sin(a));
    const pts = [0, 0.33, 0.66, 1].map((t) => d.clone().multiplyScalar(r0 * 0.7 + t * (5 + r() * 2)).add(new V3(0, 1.4 - t * 2.1 - t * t * 0.4, 0)));
    tube(bark, pts, [0.95, 0.7, 0.45, 0.22], 6);
  }
  const top = trunk[trunk.length - 1], clusters = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + r() * 0.5, len = H * (0.5 + r() * 0.12);
    const pts = branchPath(r, top, new V3(Math.cos(a) * 2, 0.85, Math.sin(a) * 2), len, 6, 0.08);
    tube(bark, pts, pts.map((_, i) => r0 * (0.55 - i * 0.085)), 7);
    for (const i of [2, 3, 4, 5]) clusters.push({ c: pts[i].clone().add(new V3(0, 2.2, 0)), r: 4.2 + r() * 1.4 });
    for (let s = 0; s < 2; s++) {
      const sa = a + (s ? 0.9 : -0.9), sp = branchPath(r, pts[3], new V3(Math.cos(sa), 0.5, Math.sin(sa)), len * 0.45, 4, 0.15);
      tube(bark, sp, sp.map((_, i) => r0 * (0.24 - i * 0.05)), 5);
      clusters.push({ c: sp[3].clone().add(new V3(0, 1.5, 0)), r: 3.8 + r() * 1.2 });
    }
  }
  for (let k = 0; k < 6; k++) clusters.push({ c: top.clone().add(new V3((r() - 0.5) * 12, 8 + r() * 4, (r() - 0.5) * 12)), r: 5 + r() * 1.5 });
  foliage(leaf, r, clusters, LEAF_CELL.blossom, 15, 1.35);
  return finish(bark, leaf);
}
function finish(bark, leaf) {
  const b = bark.geometry(), l = leaf.geometry();
  const box3 = l.boundingBox.clone().union(b.boundingBox);
  return { bark: b, leaves: l, height: box3.max.y, radius: Math.max(-box3.min.x, box3.max.x, -box3.min.z, box3.max.z) };
}
var VARIANTS = [
  { kind: "broad", seed: 11, P: { H: 8.5, split: 0.4, limbs: 3, spread: 1, sub: 1, rc: 2.5, cards: 11, cell: "broad", upBias: 0.3 }, leaf: [[0.26, 0.58, 0.16], [0.46, 0.78, 0.22]] },
  { kind: "broad", seed: 23, P: { H: 10, split: 0.36, limbs: 4, spread: 1.15, sub: 1, rc: 2.6, cards: 10, cell: "small", upBias: 0.3 }, leaf: [[0.32, 0.64, 0.18], [0.56, 0.84, 0.26]] },
  { kind: "broad", seed: 37, P: { H: 7, split: 0.42, limbs: 3, spread: 0.9, sub: 1, rc: 2.2, cards: 11, cell: "broad", upBias: 0.3 }, leaf: [[0.24, 0.54, 0.18], [0.4, 0.72, 0.22]] },
  { kind: "conifer", seed: 41, P: { H: 13, Rmax: 3.6, levels: 10, per: 7 }, leaf: [[0.1, 0.42, 0.3], [0.2, 0.56, 0.32]] },
  { kind: "conifer", seed: 53, P: { H: 16, Rmax: 4, levels: 11, per: 7 }, leaf: [[0.12, 0.45, 0.3], [0.22, 0.6, 0.33]] },
  { kind: "conifer", seed: 67, P: { H: 10.5, Rmax: 3.2, levels: 9, per: 6 }, leaf: [[0.14, 0.48, 0.28], [0.26, 0.62, 0.3]] }
];
function buildVariant(V4) {
  return V4.kind === "broad" ? generateBroadleaf(V4.seed, V4.P) : generateConifer(V4.seed, V4.P);
}
var Grid2D = class {
  constructor(items, cell) {
    this.cell = cell;
    this.map = /* @__PURE__ */ new Map();
    for (const it of items) {
      const k = this.key(Math.floor(it.x / cell), Math.floor(it.z / cell));
      let b = this.map.get(k);
      if (!b) this.map.set(k, b = []);
      b.push(it);
    }
  }
  key(i, j) {
    return i * 100003 + j;
  }
  query(x, z, r, cb) {
    const c = this.cell, r2 = r * r;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const b = this.map.get(this.key(i, j));
        if (!b) continue;
        for (const it of b) if ((it.x - x) ** 2 + (it.z - z) ** 2 < r2) cb(it);
      }
  }
};
var NEAR = IS_MOBILE ? 80 : 115;
var FADE = 16;
// Graphics settings never alter interaction reach, collision, or game time.
var GRAPHICS = Object.freeze({
  high: Object.freeze({dpr:CFG.dprMax, floor:IS_MOBILE ? .85 : 1, terrainSplit:.85, terrainCache:140, trees:1, grass:1, rocks:1, npcRange:105, npcDetail:1, shadowScale:1, shadowMs:IS_MOBILE ? 32 : 0}),
  medium: Object.freeze({dpr:IS_MOBILE ? 1.25 : 1.5, floor:.75, terrainSplit:.76, terrainCache:120, trees:.86, grass:.85, rocks:.88, npcRange:100, npcDetail:.86, shadowScale:.5, shadowMs:0}),
  low: Object.freeze({dpr:1, floor:.65, terrainSplit:.65, terrainCache:100, trees:.70, grass:.70, rocks:.75, npcRange:85, npcDetail:.70, shadowScale:.25, shadowMs:0})
});
function graphicsKey(value) {
  return Object.hasOwn(GRAPHICS, value) ? value : IS_MOBILE ? "medium" : "high";
}
function createAdaptiveDpr(){
  let average=1/60,elapsed=0;
  return {
    reset(){average=1/60;elapsed=0;},
    update(dt,current,floor,cap){
      average+=(dt-average)*.05;
      elapsed+=dt;
      if(elapsed<=2)return current;
      elapsed=0;
      if(average>1/40)return Math.max(Math.min(floor,cap),current-.125);
      if(average<1/56)return Math.min(cap,current+.125);
      return current;
    }
  };
}
var WIND_HEAD = (
  /* glsl */
  `
  attribute vec3 aLeaf; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint; uniform float uWindAmp, uFlutter;`
);
var WIND_BODY = (
  /* glsl */
  `
  vLeaf=aLeaf; vLUv=uv;
  #ifdef USE_INSTANCING_COLOR
    vITint=instanceColor;
  #else
    vITint=vec3(1.);
  #endif
  vec3 wb=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
  #ifdef USE_INSTANCING
    wb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  #endif
  float hk=clamp(aLeaf.z/14.,0.,1.6); hk*=hk;
  float sw=sin(uTime*1.1+wb.x*.07+wb.z*.05)*.6+sin(uTime*2.3+wb.x*.21)*.25;
  transformed.xz+=vec2(sw,sw*.6)*uWindAmp*hk;
  transformed+=objectNormal*sin(uTime*4.7+aLeaf.y*31.+wb.x*.3)*uFlutter*hk;
`
);
var FADE_GLSL = (
  /* glsl */
  `
  if(uBakeMode<.5 && ign(gl_FragCoord.xy)<smoothstep(uFade.x,uFade.y,distance(cameraPosition.xz,vWorld.xz))) discard;`
);
function makeBarkMaterial(tint, fade = [1e6, 1e6 + 1]) {
  return makeLitMaterial({
    nature: true,
    bakeable: true,
    uniforms: { uTint: { value: new Vector3(...tint) }, uFade: { value: new Vector2(...fade) }, uWindAmp: { value: 0.12 }, uFlutter: { value: 0 } },
    vhead: WIND_HEAD,
    vbody: WIND_BODY,
    head: (
      /* glsl */
      `uniform sampler2D uStroke; uniform vec3 uTint; uniform vec2 uFade; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint;`
    ),
    body: (
      /* glsl */
      `
      ${FADE_GLSL}
      float st=texture2D(uStroke,vec2(vObj.x+vObj.z,vObj.y*.22)*.7).r;
      float st2=texture2D(uStroke,vLUv*vec2(1.,3.)).g;
      alb=uTint*(.70+.45*st)*(.9+.2*st2); ao=.78; eN=(st-.5)*.2;
    `
    )
  });
}
function makeLeafMaterial(leafTex, tints, { fade = [1e6, 1e6 + 1], petal = null, wind = 0.16 } = {}) {
  return makeLitMaterial({
    nature: true,
    bakeable: true,
    side: DoubleSide,
    uniforms: {
      uLeafTex: { value: leafTex },
      uTint: { value: new Vector3(...tints[0]) },
      uTint2: { value: new Vector3(...tints[1]) },
      uPetal: { value: new Vector4(...petal ?? [0, 0, 0, 0]) },
      uFade: { value: new Vector2(...fade) },
      uWindAmp: { value: wind },
      uFlutter: { value: 0.05 }
    },
    vhead: WIND_HEAD,
    vbody: WIND_BODY,
    head: (
      /* glsl */
      `uniform sampler2D uLeafTex; uniform vec3 uTint, uTint2; uniform vec4 uPetal; uniform vec2 uFade; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint;`
    ),
    body: (
      /* glsl */
      `
      vec4 tx=texture2D(uLeafTex,vLUv); if(tx.a<.5) discard;
      ${FADE_GLSL}
      vec3 base=mix(uTint,uTint2,vLeaf.y)*vITint;
      base=mix(base,uPetal.rgb,tx.g*uPetal.a);
      alb=base*(.6+.55*tx.r);
      ao=vLeaf.x; eN=(tx.r-.5)*.35;
      vec3 V=normalize(cameraPosition-vWorld);
      extra=alb*vec3(.5,.42,.16)*pow(max(dot(-V,uSunDir),0.),3.)*.55*uWarm*(1.-ao*.5);
    `
    )
  });
}
function leafDepthMaterial(leafTex) {
  return new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: leafTex, alphaTest: 0.5 });
}
var COLS = 4;
var ROWS = 2;
var CW = 256;
var CH = 384;
var YOFF = -0.4;
function bakeImpostors(renderer, parts) {
  const W = COLS * CW, H = ROWS * CH;
  const make = () => {
    const rt = new WebGLRenderTarget(W, H);
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = LinearMipmapLinearFilter;
    rt.texture.magFilter = LinearFilter;
    return rt;
  };
  const alb = make(), nrm = make(), scene = new Scene(), cam = new OrthographicCamera();
  const prevColor = renderer.getClearColor(new Color()), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.autoClear;
  const cells = [];
  renderer.autoClear = false;
  for (const [rt, mode, clear] of [[alb, 1, 7313994], [nrm, 2, 8421631]]) {
    shared.uBakeMode.value = mode;
    rt.scissorTest = false;
    rt.viewport.set(0, 0, W, H);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(clear, 0);
    renderer.clear();
    parts.forEach((p, i) => {
      const cx = i % COLS, cy = Math.floor(i / COLS), fw = Math.max(2 * p.radius, (p.height - YOFF) / 1.5) * 1.06, fh = fw * 1.5;
      rt.viewport.set(cx * CW, cy * CH, CW, CH);
      rt.scissor.set(cx * CW, cy * CH, CW, CH);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      cam.left = -fw / 2;
      cam.right = fw / 2;
      cam.bottom = YOFF;
      cam.top = YOFF + fh;
      cam.near = 0.1;
      cam.far = 200;
      cam.position.set(0, 0, 80);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const a = new Mesh(p.bark, p.barkMat), b = new Mesh(p.leaves, p.leafMat);
      scene.add(a, b);
      renderer.render(scene, cam);
      scene.remove(a, b);
      cells[i] = new Vector4(cx / COLS, cy / ROWS, fw, fh);
    });
  }
  shared.uBakeMode.value = 0;
  renderer.setRenderTarget(null);
  renderer.setClearColor(prevColor, prevAlpha);
  renderer.autoClear = prevAuto;
  return { alb: alb.texture, nrm: nrm.texture, cells };
}
function impostorMaterial(bake) {
  const mat2 = new ShaderMaterial({
    uniforms: {
      uAlb: { value: bake.alb },
      uNrm: { value: bake.nrm },
      uCell: { value: bake.cells },
      uCellUV: { value: new Vector2(1 / COLS, 1 / ROWS) },
      uFade: { value: new Vector2(NEAR - FADE, NEAR) }
    },
    vertexShader: (
      /* glsl */
      `
      attribute vec4 iPos; attribute vec4 iData;
      uniform vec4 uCell[${VARIANTS.length}]; uniform vec2 uCellUV;
      varying vec2 vUv; varying vec3 vW, vRight, vToCam, vBase; varying float vHue, vD;
      void main(){
        vec4 c=uCell[int(iData.x+.5)];
        vec3 toCam=cameraPosition-iPos.xyz; toCam.y=0.; vD=length(toCam); toCam/=max(vD,1e-3);
        vec3 right=vec3(toCam.z,0.,-toCam.x);
        float s=iPos.w;
        vec3 wp=iPos.xyz+right*position.x*c.z*s+vec3(0.,(position.y*c.w+${YOFF.toFixed(2)})*s,0.);
        vUv=vec2(c.x+(position.x+.5)*uCellUV.x,c.y+position.y*uCellUV.y);
        vW=wp; vRight=right; vToCam=toCam; vBase=iPos.xyz; vHue=iData.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      ${GLSL_WORLD}
      ${GLSL_ATMOS}
      ${GLSL_NATURE_FIELD}
      ${GLSL_NATURE_LIGHT}
      ${GLSL_GRASS}
      ${GLSL_TOON}
      uniform sampler2D uAlb, uNrm, uBake; uniform vec2 uFade;
      varying vec2 vUv; varying vec3 vW, vRight, vToCam, vBase; varying float vHue, vD;
      void main(){
        vec4 a=texture2D(uAlb,vUv); if(a.a<.45) discard;
        if(ign(gl_FragCoord.xy)>smoothstep(uFade.x,uFade.y,vD)) discard;
        vec3 n=texture2D(uNrm,vUv).xyz*2.-1.;
        vec3 N=normalize(vRight*n.x+vec3(0.,1.,0.)*n.y+vToCam*n.z);
        vec3 alb=a.rgb*mix(vec3(.92,1.,.95),vec3(1.06,1.,.9),vHue);
        float sh=inWorld(vBase.xz)>.5?smoothstep(.12,.88,texture2D(uBake,bakeUV(vBase.xz)).r):1.;
        vec3 col=natureLight(alb,N,sh*natureCloud(vW.xz));
        col=natureAtmos(col,vW);
        gl_FragColor=vec4(clamp(col,0.,1.),1.);
      }`
    )
  });
  return bindShared(mat2);
}
var _m2 = new Matrix4();
var _q2 = new Quaternion();
var _p2 = new Vector3();
var _s2 = new Vector3();
var _c = new Color();
var UP3 = new Vector3(0, 1, 0);
// Render-only spatial batches: preserve selection order and physics IDs.
function vegetationQuadrant(x,z,cx,cz){return Number(x>=cx)+2*Number(z>=cz);}
function refreshVegetationBounds(mesh,pad=0){
  mesh.visible=mesh.count>0;
  if(mesh.visible){mesh.computeBoundingSphere();mesh.boundingSphere.radius+=pad;}
}
// A billboard turns about Y; its full swept volume is independent of the camera.
function impostorBounds(t,cell){
  const r=cell.z*t.s*.5;
  return [t.x-r,t.y+YOFF*t.s,t.z-r,t.x+r,t.y+(YOFF+cell.w)*t.s,t.z+r];
}
var Forest = class {
  constructor(scene, renderer, trees, leafTex) {
    this.trees = trees;
    this.grid = new Grid2D(trees, 64);
    const fade = [NEAR - FADE, NEAR];
    const barkTint = { broad: [0.46, 0.37, 0.31], conifer: [0.4, 0.32, 0.28] };
    this.parts = VARIANTS.map((V4) => {
      const g = buildVariant(V4);
      return { ...g, barkMat: makeBarkMaterial(barkTint[V4.kind], fade), leafMat: makeLeafMaterial(leafTex, V4.leaf, { fade, wind: V4.kind === "conifer" ? 0.1 : 0.16 }) };
    });
    this.bake = bakeImpostors(renderer, this.parts);
    const cap = IS_MOBILE ? 160 : 300, depth = leafDepthMaterial(leafTex);
    this.near = this.parts.map((p) => ({
      cap,slots:Array.from({length:4},()=>{
        const bark=new InstancedMesh(p.bark,p.barkMat,cap),leaves=new InstancedMesh(p.leaves,p.leafMat,cap);
        for(const m of [bark,leaves]){
          m.castShadow=m.receiveShadow=true;m.count=0;m.visible=false;
          scene.add(m);
        }
        leaves.customDepthMaterial=depth;
        leaves.setColorAt(0,_c.setRGB(1,1,1));
        return {bark,leaves};
      })
    }));
    const quad=new PlaneGeometry(1,1).translate(0,.5,0);
    this.impostorMat=impostorMaterial(this.bake);
    this.impostors=[];
    const chunks=new Map();
    for(const t of trees){
      const key=Math.floor(t.x/128)+":"+Math.floor(t.z/128);
      if(!chunks.has(key))chunks.set(key,[]);
      chunks.get(key).push(t);
    }
    for(const list of chunks.values()){
      const geo=new InstancedBufferGeometry().copy(quad);
      geo.instanceCount=list.length;
      const iPos=new Float32Array(list.length*4),iData=new Float32Array(list.length*4);
      const bounds=new Box3(),lo=new Vector3(),hi=new Vector3();
      list.forEach((t,i)=>{
        iPos.set([t.x,t.y,t.z,t.s],i*4);iData.set([t.v,t.hue,0,0],i*4);
        const b=impostorBounds(t,this.bake.cells[t.v]);
        bounds.expandByPoint(lo.set(b[0],b[1],b[2]));bounds.expandByPoint(hi.set(b[3],b[4],b[5]));
      });
      geo.setAttribute("iPos",new InstancedBufferAttribute(iPos,4));
      geo.setAttribute("iData",new InstancedBufferAttribute(iData,4));
      geo.boundingBox=bounds;geo.boundingSphere=bounds.getBoundingSphere(new Sphere());
      geo.boundingSphere.radius+=.1; // Float32 instance rounding.
      const mesh=new Mesh(geo,this.impostorMat);
      mesh.matrixAutoUpdate=false;
      scene.add(mesh);this.impostors.push(mesh);
    }
    quad.dispose();
    for (const [i,t] of trees.entries()) addCyl({ collisionId:(World.region?.id??"legacy-world")+":tree:"+i, x: t.x, z: t.z, r: (t.kind === 1 ? 0.26 : 0.34) * t.s + 0.1, y0: t.y - 1, y1: t.y + 5, climbable:false });
    this.last = [Infinity, Infinity];
    this.nearRange = NEAR;
  }
  setQuality(q) {
    this.nearRange = NEAR * q.trees;
    const fade = [this.nearRange - FADE, this.nearRange];
    for (const p of this.parts) {
      p.barkMat.uniforms.uFade.value.set(...fade);
      p.leafMat.uniforms.uFade.value.set(...fade);
    }
    this.impostorMat.uniforms.uFade.value.set(...fade);
    this.last = [Infinity, Infinity];
  }
  update(cam) {
    if (Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) < 10) return;
    this.last = [cam.x, cam.z];
    const totals=this.near.map(()=>0);
    for(const n of this.near)for(const slot of n.slots)slot.bark.count=slot.leaves.count=0;
    this.grid.query(cam.x,cam.z,this.nearRange+12,(t)=>{
      const n=this.near[t.v];
      if(totals[t.v]>=n.cap)return;
      totals[t.v]++;
      const slot=n.slots[vegetationQuadrant(t.x,t.z,cam.x,cam.z)],i=slot.bark.count++;
      slot.leaves.count++;
      _q2.setFromAxisAngle(UP3,t.rot);
      _m2.compose(_p2.set(t.x,t.y,t.z),_q2,_s2.set(t.s,t.s,t.s));
      slot.bark.setMatrixAt(i,_m2);slot.leaves.setMatrixAt(i,_m2);
      const k=.92+t.hue*.14;
      slot.leaves.setColorAt(i,_c.setRGB(k*(.97+t.hue*.05),k,k*(1.03-t.hue*.08)));
    });
    for(const n of this.near)for(const slot of n.slots){
      // Wind deforms the visible mesh after the CPU bounds are calculated.
      for(const m of [slot.bark,slot.leaves]){
        refreshVegetationBounds(m,2);
        if(m.visible)m.instanceMatrix.needsUpdate=true;
      }
      if(slot.leaves.visible&&slot.leaves.instanceColor)slot.leaves.instanceColor.needsUpdate=true;
    }
  }
  get nearCount(){
    return this.near.reduce((a,n)=>a+n.slots.reduce((b,slot)=>b+slot.bark.count,0),0);
  }
};
function buildGreatTree(L, leafTex) {
  const group = new Group(), g = generateGreatTree(2026), y = sample(L.x, L.z) - 0.5;
  const bark = new Mesh(g.bark, makeBarkMaterial([0.62, 0.52, 0.46]));
  bark.material.uniforms.uWindAmp.value = 0.03;
  const leaves = new Mesh(g.leaves, makeLeafMaterial(leafTex, [[1, 0.74, 0.82], [0.96, 0.6, 0.74]], { petal: [1, 0.86, 0.93, 0.55], wind: 0.05 }));
  leaves.customDepthMaterial = leafDepthMaterial(leafTex);
  for (const m of [bark, leaves]) {
    m.position.set(L.x, y, L.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  addCyl({ x: L.x, z: L.z, r: 4.3, y0: y - 1, y1: y + 14, climbable:false });
  const N = 320, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 34;
    pos.set([L.x + Math.cos(a) * r, y, L.z + Math.sin(a) * r], i * 3);
    seed.set([Math.random() * 32 + 2, Math.random() * 6.28, 0.5 + Math.random(), Math.random()], i * 4);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new BufferAttribute(seed, 4));
  const mat2 = bindShared(new ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: (
      /* glsl */
      `
      attribute vec4 aSeed; uniform float uTime, uScale; varying float vA; varying vec3 vW;
      void main(){
        float t=uTime*.55*aSeed.z+aSeed.w*30.;
        float h=mod(aSeed.x-t*1.4,34.);
        vec3 p=position+vec3(sin(t*.9+aSeed.y)*2.5,h,cos(t*.7+aSeed.y)*1.8);
        vW=p; vA=smoothstep(0.,2.,h)*smoothstep(34.,27.,h);
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_PointSize=uScale*.16/max(-mv.z,.1);
        gl_Position=projectionMatrix*mv;
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      ${GLSL_ATMOS}
      varying float vA; varying vec3 vW;
      void main(){
        vec2 q=gl_PointCoord*2.-1.; float d=dot(q*vec2(1.,1.7),q*vec2(1.,1.7)); if(d>1.) discard;
        vec3 c=applyAtmos(vec3(1.,.80,.90)*(1.-d*.2),vW);
        gl_FragColor=vec4(c,vA*.9);
      }`
    ),
    transparent: true,
    depthWrite: false
  }));
  const petals = new Points(geo, mat2);
  petals.frustumCulled = false;
  group.add(petals);
  group.userData.setViewport = (h, proj11) => {
    mat2.uniforms.uScale.value = h * proj11 * 0.5;
  };
  return group;
}

// Static world-space vegetation coverage fields. Radial falloff changes
// patch occupancy, not blade height/density inside surviving patches.
// Overlapping fields intersect; outside every field coverage is 1.
function worldDensityFieldUniforms(fields=[]){
 const zones=[],profiles=[];
 for(const f of fields){
  const [x,z]=f.center??[];
  const inner=f.innerRadius,outer=f.outerRadius,size=f.patchSize,threshold=f.threshold;
  if(![x,z,inner,outer,size,threshold].every(Number.isFinite)||inner<0||outer<=inner||size<=0||threshold<0||threshold>1)throw Error('Invalid world density field');
  zones.push(new Vector4(x,z,inner,outer));
  profiles.push(new Vector2(1/(8*size),threshold));
 }
 return {zones,profiles};
}
function worldDensityFieldGLSL(count){
 if(!count)return 'float worldDensityCoverage(vec2 p){return 1.;}';
 return `
 uniform vec4 uDensityZones[${count}];
 uniform vec2 uDensityProfiles[${count}];
 float worldDensityCoverage(vec2 p){
  float coverage=1.;
  for(int i=0;i<${count};i++){
   vec4 zone=uDensityZones[i];vec2 profile=uDensityProfiles[i];
   float d=length(p-zone.xy);
   if(d>=zone.w)continue;
   float influence=1.-smoothstep(zone.z,zone.w,d);
   float cutoff=mix(-.06,profile.y,influence);
   vec2 q=(p-zone.xy)*profile.x;
   float noise=.78*textureLod(uNatureNoise,q+vec2(.17,.43),0.).r
              +.22*textureLod(uNatureNoise,q*.371+vec2(.69,.11),0.).g;
   coverage=min(coverage,smoothstep(cutoff-.035,cutoff+.035,noise));
  }
  return coverage;
 }`;
}
function grassMaterial(tile,flower=false,fields=[]){
 const {zones,profiles}=worldDensityFieldUniforms(fields);
 const mat=new ShaderMaterial({
  lights:true,side:DoubleSide,
  uniforms:UniformsUtils.merge([UniformsLib.lights,{uTile:{value:tile},uGrassCenter:{value:new Vector2()},...(zones.length?{uDensityZones:{value:zones},uDensityProfiles:{value:profiles}}:{})}]),
  vertexShader:`
  #include <common>
  #include <shadowmap_pars_vertex>
  ${GLSL_WORLD}
  uniform float uTime,uTile;uniform vec2 uGrassCenter;uniform sampler2D uHeight,uMask;
  ${GLSL_NATURE_FIELD}
  ${worldDensityFieldGLSL(zones.length)}
  attribute vec4 aInst;
  varying vec3 vWP,vN;varying vec2 vXZ,vFlowerUV;varying float vT,vHL,vR,vU;
  void main(){
   vec2 c=uGrassCenter;
   vec2 xz=c+mod(aInst.xy-c+.5*uTile,uTile)-.5*uTile;
   float zoneCoverage=worldDensityCoverage(xz);
   if(zoneCoverage<=0.||aInst.w>zoneCoverage){gl_Position=vec4(2.,2.,2.,1.);return;}
   float hg=textureLod(uHeight,gridUV(xz),0.).r;
   float dist=length(vec3(xz.x,hg,xz.y)-cameraPosition);
   if(dist>=uNatureFade.y||inWorld(xz)<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
   vec4 m=textureLod(uMask,gridUV(xz),0.);
   float cover=(1.-clamp(max(max(m.r*1.5,m.g*1.4),m.a*1.1),0.,1.))*smoothstep(.5,1.4,hg);
   if(aInst.z>cover){gl_Position=vec4(2.,2.,2.,1.);return;}
   float hx0=textureLod(uHeight,gridUV(xz-vec2(W_CELL,0.)),0.).r,hx1=textureLod(uHeight,gridUV(xz+vec2(W_CELL,0.)),0.).r;
   float hz0=textureLod(uHeight,gridUV(xz-vec2(0.,W_CELL)),0.).r,hz1=textureLod(uHeight,gridUV(xz+vec2(0.,W_CELL)),0.).r;
   vec3 N=normalize(vec3(hx0-hx1,2.*W_CELL,hz0-hz1));
   float density=cover*smoothstep(.64,.76,N.y);
   density*=.6+.4*smoothstep(.25,.55,textureLod(uNatureNoise,xz/26.,0.).r);
   float fadeH=1.-smoothstep(uNatureFade.x*.3,uNatureFade.y,dist);
   float keep=step(aInst.z,density*(.35+.65*(1.-smoothstep(uNatureFade.x,uNatureFade.y,dist))));
   float gust=natureGust(xz),wave=natureWave(xz,gust);
   vec3 p=vec3(xz.x,hg,xz.y);
   float t=position.y;
   ${flower ? `
   float patchN=textureLod(uNatureNoise,xz*.021+.5,0.).g;
   keep=step(.62,density)*step(.58,patchN+aInst.z*.22)*step(.15,m.b)*(1.-smoothstep(uNatureFade.x*.7,uNatureFade.y*.95,dist));
   if(keep<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   p.y+=mix(.20,.48,aInst.w);
   p.xz+=NATURE_WD*(.04+.12*gust*(.5+.5*wave));
   float s=mix(.065,.11,aInst.z)*keep;
   vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
   vec3 cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
   vec3 up=normalize(mix(vec3(0.,1.,0.),cu,.5));
   p+=(right*position.x+up*position.y)*s;
   ` : `
   if(keep<.5||fadeH<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   float clump=textureLod(uNatureNoise,xz*.016,0.).r;
   float h=.62*mix(.55,1.35,clump)*mix(.75,1.2,aInst.w)*keep*smoothstep(0.,.3,density)*pow(fadeH,.75);
   float wind=(.25+.75*gust)*(.6+.4*wave);
   float ang=fract(aInst.w*13.7+aInst.z*7.1)*6.2831853;
   vec2 fd=vec2(cos(ang),sin(ang)),tc=normalize(cameraPosition.xz-xz+vec2(1e-3));
   fd=normalize(mix(fd,tc,.5)+vec2(1e-4));
   vec2 rt=vec2(-fd.y,fd.x);
   float w=.085*mix(.75,1.3,aInst.z)*pow(max(1.-t,0.),.7)*(.6+.4*fadeH);
   float flutter=sin(uTime*6.+aInst.w*50.+xz.x*.5)*.08;
   float bend=.25+.15*aInst.z+wind*.8+flutter;
   vec2 bd=normalize(NATURE_WD+fd*.35);
   float bt=bend*t*t;
   p.xz+=rt*position.x*w+bd*bt*h*.85;
   p.y+=t*h*(1.-.3*bt*bt);
   `}
   vWP=p;vXZ=xz;vN=N;vT=t;vR=aInst.w;vU=natureUnder(dist);vFlowerUV=position.xy;
   vHL=${flower?"fract(aInst.z*31.7+aInst.w*3.3)":"smoothstep(.5,.85,gust)*wave*wave"};
   vec4 worldPosition=vec4(xz.x,hg+.25,xz.y,1.);
   vec3 transformedNormal=(viewMatrix*vec4(N,0.)).xyz;
   #include <shadowmap_vertex>
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${GLSL_WORLD}
  ${GLSL_ATMOS}
  ${GLSL_NATURE_FIELD}
  ${GLSL_NATURE_LIGHT}
  uniform sampler2D uBake;
  varying vec3 vWP,vN;varying vec2 vXZ,vFlowerUV;varying float vT,vHL,vR,vU;
  void main(){
   float bs=smoothstep(.12,.88,texture2D(uBake,bakeUV(vXZ)).r);
   float sh=min(getShadowMask(),bs)*natureCloud(vXZ);
   ${flower ? `
   float r=length(vFlowerUV),a=atan(vFlowerUV.y,vFlowerUV.x);
   float pet=.58+.42*abs(cos(2.5*a));if(r>pet)discard;
   vec3 col=vHL<.58?vec3(.98,.97,.93):(vHL<.82?vec3(.72,.80,1.):vec3(1.,.86,.38));
   col=mix(col,vec3(1.,.78,.28),1.-smoothstep(.22,.32,r));
   col*=mix(.86,1.,smoothstep(0.,.6,r/pet));
   vec3 c=natureLight(col,vec3(0.,1.,0.),sh);
   ` : `
   float t=clamp(vT,0.,1.),hl=clamp(vHL,0.,2.),rr=clamp(vR,0.,1.),u=clamp(vU,0.,1.);
   vec3 base=natureGrass(vXZ);
   float far=smoothstep(uNatureFade.x*.5,uNatureFade.y,distance(vWP,cameraPosition));
   vec3 col=mix(base*u*.94,mix(base*1.15+vec3(.06,.05,-.01),base*1.07,far),smoothstep(0.,1.,t));
   col=mix(col,col*vec3(1.07,1.05,.9),rr*.3);
   col+=vec3(.13,.13,.05)*hl*t;
   vec3 N=normalize(vN+vec3(0.,.8,0.));
   vec3 c=natureLight(col,N,sh);
   vec3 V=normalize(vWP-cameraPosition);
   c+=natureSun()*vec3(.20,.24,.05)*pow(max(dot(V,uSunDir),0.),3.)*t*sh*uDay;
   c+=vec3(.85,.9,.45)*pow(1.-abs(V.y),4.)*.12*t*sh*uDay;
   `}
   gl_FragColor=vec4(clamp(natureAtmos(c,vWP),0.,1.),1.);
  }`
 });
 return bindShared(mat);
}
var NATURE_GRASS_PRESETS=Object.freeze([
 {tile:54,count:60000,fade:[14,22],flowers:2500},
 {tile:72,count:150000,fade:[20,31],flowers:5000},
 {tile:92,count:320000,fade:[28,41],flowers:9000}
]);
// A seed cell can cross the camera-relative torus seam. Return both wrapped
// intervals rather than culling the part that moved to the opposite edge.
function grassWrappedSpans(lo,hi,center,tile){
  lo-=.02;hi+=.02; // conservative Float32/mod rounding at boundaries
  const half=tile*.5,cut=center-half;
  const a=Math.floor((lo-cut)/tile),b=Math.floor((hi-cut)/tile);
  if(a===b)return [[lo-a*tile,hi-a*tile]];
  if(b===a+1)return [[lo-a*tile,cut+tile],[cut,hi-b*tile]];
  return [[cut,cut+tile]];
}
function grassSeedBuckets(tile,count,rand,divisions=4){
  const buckets=Array.from({length:divisions*divisions},()=>[]);
  // Exactly the original RNG stream, with the original Float32 seed values.
  for(let i=0;i<count;i++){
    const x=Math.fround((rand()-.5)*tile),z=Math.fround((rand()-.5)*tile),
      a=Math.fround(rand()),b=Math.fround(rand());
    const ix=Math.max(0,Math.min(divisions-1,Math.floor((x/tile+.5)*divisions)));
    const iz=Math.max(0,Math.min(divisions-1,Math.floor((z/tile+.5)*divisions)));
    buckets[iz*divisions+ix].push(x,z,a,b);
  }
  return buckets.filter(a=>a.length).map(a=>{
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(let i=0;i<a.length;i+=4){x0=Math.min(x0,a[i]);x1=Math.max(x1,a[i]);z0=Math.min(z0,a[i+1]);z1=Math.max(z1,a[i+1]);}
    return {data:new Float32Array(a),x0,x1,z0,z1};
  });
}
var Grass=class{
 constructor(scene,fields=[]){
  this.densityFields=fields;
  this.scene=scene;this.meshes=[];this.materials=[];this.preset=null;this.forward=new Vector3();
  this.frustum=new Frustum();this.viewProjection=new Matrix4();this.bounds=new Box3();
  this.setQuality(GRAPHICS[IS_MOBILE?"medium":"high"]);
 }
 setQuality(q){
  const index=IS_MOBILE?(q.grass>=1?1:0):(q.grass>=1?2:q.grass>=.85?1:0);
  const preset=NATURE_GRASS_PRESETS[index];if(this.preset===preset)return;
  for(const m of this.meshes){this.scene.remove(m);m.geometry.dispose();}
  for(const material of this.materials)material.dispose();
  this.meshes=[];this.materials=[];this.preset=preset;shared.uNatureFade.value.set(...preset.fade);
  for(const flower of [false,true]){
   const tile=flower?Math.min(preset.tile,60):preset.tile,count=flower?preset.flowers:preset.count;
   const P=[],I=[];
   if(flower){P.push(-1,-1,0,1,-1,0,1,1,0,-1,1,0);I.push(0,1,2,0,2,3);}
   else{
    for(const t of [0,.28,.55,.8])P.push(-1,t,0,1,t,0);P.push(0,1,0);
    for(let s=0;s<3;s++){const a=s*2;I.push(a,a+1,a+3,a,a+3,a+2);}I.push(6,7,8);
   }
   const material=grassMaterial(tile,flower,this.densityFields);this.materials.push(material);
   for(const bucket of grassSeedBuckets(tile,count,mulberry32(flower?77:11))){
    const geo=new InstancedBufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(P,3));geo.setIndex(I);
    geo.setAttribute("aInst",new InstancedBufferAttribute(bucket.data,4));geo.instanceCount=bucket.data.length/4;
    const m=new Mesh(geo,material);
    // Bounds depend on the toroidal wrap; cull explicitly using all wrapped
    // intervals and leave the original shader's exact per-blade masks intact.
    m.frustumCulled=false;m.receiveShadow=true;m.matrixAutoUpdate=false;
    m.userData.grassCell={x0:bucket.x0,x1:bucket.x1,z0:bucket.z0,z1:bucket.z1,tile};
    this.scene.add(m);this.meshes.push(m);
   }
  }
 }
 update(camera){
  camera.getWorldDirection(this.forward);
  this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const f=this.forward,len=Math.hypot(f.x,f.z)||1,tile=this.preset.tile,p=camera.position;
  const cx=p.x+f.x/len*tile*.15,cz=p.z+f.z/len*tile*.15,fade=this.preset.fade[1],pad=2;
  for(const material of this.materials)material.uniforms.uGrassCenter.value.set(cx,cz);
  for(const m of this.meshes){
    const cell=m.userData.grassCell;
    let visible=false;
    for(const [x0,x1] of grassWrappedSpans(cell.x0,cell.x1,cx,cell.tile)){
      for(const [z0,z1] of grassWrappedSpans(cell.z0,cell.z1,cz,cell.tile)){
        const dx=Math.max(0,x0-p.x,p.x-x1),dz=Math.max(0,z0-p.z,p.z-z1);
        if(dx*dx+dz*dz>fade*fade)continue;
        // Any root accepted by the shader lies within fade metres in 3D.
        // Add conservative room for wind, height and billboard orientation.
        this.bounds.min.set(x0-pad,p.y-fade-pad,z0-pad);
        this.bounds.max.set(x1+pad,p.y+fade+pad,z1+pad);
        if(this.frustum.intersectsBox(this.bounds)){visible=true;break;}
      }
      if(visible)break;
    }
    m.visible=visible;
  }
 }
};
var RANGE = IS_MOBILE ? 140 : 200;
function rockGeometry(seed) {
  const r = mulberry32(seed), g = new IcosahedronGeometry(1, 1), p = g.attributes.position, v = new Vector3();
  const planes = Array.from({ length: 4 }, () => [new Vector3(r() * 2 - 1, r() * 1.4 - 0.2, r() * 2 - 1).normalize(), 0.55 + r() * 0.3]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.22 * N1(v.x * 1.6 + seed, v.z * 1.6 + v.y) + 0.1 * N2(v.y * 3 + seed, v.x * 3));
    for (const [n, o] of planes) {
      const d = v.dot(n);
      if (d > o) v.addScaledVector(n, o - d);
    }
    if (v.y < -0.35) v.y = -0.35;
    v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function rockMaterial() {
  return makeLitMaterial({
    nature: true,
    head: (
      /* glsl */
      `uniform sampler2D uStroke;`
    ),
    body: (
      /* glsl */
      `
      float st=texture2D(uStroke,vObj.xz*.35+vObj.y*.21).r, nn=texture2D(uNoise,vObj.xy*.2+vObj.z*.13).b;
      alb=mix(vec3(.50,.50,.47),vec3(.75,.70,.59),smoothstep(.3,.7,st*.6+nn*.4));
      float moss=smoothstep(.45,.85,N.y)*smoothstep(.4,.7,nn+.2);
      alb=mix(alb,vec3(.42,.58,.32),moss*.75);
      ao=.68+.32*smoothstep(-.3,.5,vObj.y); eN=(st-.5)*.2;
      if(ign(gl_FragCoord.xy)<smoothstep(${(RANGE - 25).toFixed(1)},${RANGE.toFixed(1)},distance(cameraPosition.xz,vWorld.xz))) discard;
    `
    )
  });
}
var _m32 = new Matrix4();
var _q3 = new Quaternion();
var _e = new Euler();
var _p3 = new Vector3();
var _s3 = new Vector3();
// Identical instance transform for displayed rock and Player geometry.
function rockInstanceMatrix(r,out=_m32){
  _q3.setFromEuler(_e.set(r.tilt,r.rot,r.tilt*.6));
  return out.compose(_p3.set(r.x,r.y,r.z),_q3,_s3.set(r.s*1.15,r.s,r.s));
}
var Rocks = class {
  constructor(scene, rocks) {
    this.grid = new Grid2D(rocks, 64);
    const mat2 = rockMaterial(), cap = IS_MOBILE ? 500 : 900;
    this.meshes=[0,1,2,3].map(k=>{
      const geometry=rockGeometry(101+k*17);
      geometry.computeBoundingBox();
      const slots=Array.from({length:4},()=>{
        const m=new InstancedMesh(geometry,mat2,cap);
        m.castShadow=m.receiveShadow=true;m.count=0;m.visible=false;
        scene.add(m);return m;
      });
      return {m:slots[0],slots,cap};
    });
    // Register inexpensive bounds now; materialize exact geometry on query.
    for (const [i,r] of rocks.entries()) if(r.s>.8){
      const geometry=this.meshes[r.v].m.geometry;
      const exact=typeof WorldCollision?.triangleMesh==='function';
      if(exact){
        const matrix=rockInstanceMatrix(r,new Matrix4());
        // InstancedMesh stores Float32 matrices; use those exact values.
        for(let k=0;k<16;k++)matrix.elements[k]=Math.fround(matrix.elements[k]);
        const b=geometry.boundingBox.clone().applyMatrix4(matrix);
        r.physicsId=(World.region?.id??"legacy-world")+":rock:"+i;
        WorldCollision.triangleMesh({collisionId:r.physicsId,bounds:{min:b.min.toArray(),max:b.max.toArray()},triangles:()=>renderedCollisionTriangles(geometry,matrix),support:true,mantle:true,climb:true});
      }
      addCyl({x:r.x,z:r.z,r:r.s*.8,y0:r.y-1,y1:r.y+r.s*.55,climbable:true,mantleOnly:true,lipInset:r.s*.28,legacyOnly:exact});
    }
    this.last = [Infinity, Infinity];
    this.range = RANGE;
  }
  setQuality(q) {
    this.range = RANGE * q.rocks;
    this.last = [Infinity, Infinity];
  }
  update(cam) {
    if (Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) < 12) return;
    this.last = [cam.x, cam.z];
    const totals=this.meshes.map(()=>0);
    for(const o of this.meshes)for(const m of o.slots)m.count=0;
    this.grid.query(cam.x,cam.z,this.range,(r)=>{
      if(r.s<.6&&(r.x-cam.x)**2+(r.z-cam.z)**2>70*70)return;
      const o=this.meshes[r.v];
      if(totals[r.v]>=o.cap)return;
      totals[r.v]++;
      const m=o.slots[vegetationQuadrant(r.x,r.z,cam.x,cam.z)];
      m.setMatrixAt(m.count++,rockInstanceMatrix(r));
    });
    for(const o of this.meshes)for(const m of o.slots){
      refreshVegetationBounds(m,.1);
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
  }
};
var RANGE2 = 90;
var B = class {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.t = [];
  }
  tri(a, b, c, col, tint = 0, nrm = null) {
    const N = nrm || new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    for (const v of [a, b, c]) {
      this.p.push(v.x, v.y, v.z);
      this.n.push(N.x, N.y, N.z);
      this.c.push(...col);
      this.t.push(tint);
    }
  }
  quad(a, b, c, d, col, tint = 0, nrm = null) {
    this.tri(a, b, c, col, tint, nrm);
    this.tri(a, c, d, col, tint, nrm);
  }
  geo() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("aCol", new Float32BufferAttribute(this.c, 3));
    g.setAttribute("aTint", new Float32BufferAttribute(this.t, 1));
    g.computeBoundingSphere();
    return g;
  }
};
var V = (x, y, z) => new Vector3(x, y, z);
var STEM = [0.36, 0.58, 0.28];
var LEAF = [0.42, 0.66, 0.3];
function flowerGeo() {
  const b = new B(), r = mulberry32(3);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + r(), lean = 0.06 + r() * 0.08, h = 0.32 + r() * 0.16;
    const top = V(Math.cos(a) * lean, h, Math.sin(a) * lean), side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.012);
    b.quad(V(0, 0, 0).sub(side), V(0, 0, 0).add(side), top.clone().add(side), top.clone().sub(side), STEM, 0, V(Math.cos(a), 0.3, Math.sin(a)).normalize());
    for (let p = 0; p < 5; p++) {
      const pa = p / 5 * Math.PI * 2 + a, d = V(Math.cos(pa), 0, Math.sin(pa)), s = V(-d.z, 0, d.x);
      const base = top.clone().add(V(0, 5e-3, 0)), tip = top.clone().addScaledVector(d, 0.075).add(V(0, 0.025, 0));
      const mid = top.clone().addScaledVector(d, 0.045).add(V(0, 0.012, 0));
      b.tri(base, mid.clone().addScaledVector(s, 0.032), tip, [1, 1, 1], 1, V(d.x * 0.3, 1, d.z * 0.3).normalize());
      b.tri(base, tip, mid.clone().addScaledVector(s, -0.032), [1, 1, 1], 1, V(d.x * 0.3, 1, d.z * 0.3).normalize());
    }
    const c = top.clone().add(V(0, 0.018, 0)), cs = 0.016;
    b.quad(c.clone().add(V(-cs, 0, -cs)), c.clone().add(V(cs, 0, -cs)), c.clone().add(V(cs, 0, cs)), c.clone().add(V(-cs, 0, cs)), [1, 0.9, 0.6], 0, V(0, 1, 0));
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x);
    b.quad(V(0, 0.01, 0), d.clone().multiplyScalar(0.08).addScaledVector(s, 0.04).add(V(0, 0.05, 0)), d.clone().multiplyScalar(0.17).add(V(0, 0.03, 0)), d.clone().multiplyScalar(0.08).addScaledVector(s, -0.04).add(V(0, 0.05, 0)), LEAF, 0, V(0, 1, 0));
  }
  return b.geo();
}
function herbGeo() {
  const b = new B();
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + k % 2 * 0.3, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = k % 2 ? 0.26 : 0.32;
    const tip = d.clone().multiplyScalar(L).add(V(0, 0.16 + k % 3 * 0.04, 0));
    const m1 = d.clone().multiplyScalar(L * 0.45).add(V(0, 0.14, 0));
    const col = k % 2 ? [0.44, 0.7, 0.32] : [0.52, 0.78, 0.36];
    b.quad(V(0, 0.02, 0), m1.clone().addScaledVector(s, 0.06), tip, m1.clone().addScaledVector(s, -0.06), col, 1, V(d.x * 0.4, 1, d.z * 0.4).normalize());
  }
  return b.geo();
}
function lathe(b, prof, col, tint, x, z, sc, seg = 10) {
  for (let i = 0; i < prof.length - 1; i++) for (let s = 0; s < seg; s++) {
    const a0 = s / seg * Math.PI * 2, a1 = (s + 1) / seg * Math.PI * 2;
    const P2 = (pr, a) => V(x + Math.cos(a) * pr[0] * sc, pr[1] * sc, z + Math.sin(a) * pr[0] * sc);
    b.quad(P2(prof[i], a0), P2(prof[i], a1), P2(prof[i + 1], a1), P2(prof[i + 1], a0), col, tint);
  }
}
function mushroomGeo() {
  const b = new B();
  for (const [x, z, s] of [[0, 0, 1], [0.09, 0.05, 0.7], [-0.06, 0.08, 0.55]]) {
    lathe(b, [[0.022, 0], [0.026, 0.06], [0.02, 0.11]], [0.93, 0.88, 0.78], 0, x, z, s, 8);
    lathe(b, [[0.02, 0.1], [0.07, 0.105], [0.085, 0.12], [0.07, 0.155], [0.035, 0.175], [0, 0.18]], [1, 1, 1], 1, x, z, s, 12);
  }
  return b.geo();
}
function pebbleGeo() {
  const b = new B(), r = mulberry32(9);
  for (const [x, z, s] of [[0, 0, 0.09], [0.1, 0.06, 0.06], [-0.07, 0.07, 0.05]]) {
    const g = new IcosahedronGeometry(s, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const t = [0, 1, 2].map((k) => V(p.getX(i + k) + x, p.getY(i + k) * 0.6 + s * 0.35, p.getZ(i + k) + z));
      b.tri(t[0], t[1], t[2], [1, 1, 1], 1);
    }
    r();
  }
  return b.geo();
}
function crystalGeo() {
  const b = new B(), r = mulberry32(21);
  for (let k = 0; k < 5; k++) {
    const a = k * 1.3, lean = V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(), base = V(Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08);
    const h = 0.35 + r() * 0.4, w = 0.06 + r() * 0.04, up = lean.clone().multiplyScalar(h), tip = base.clone().add(lean.clone().multiplyScalar(h + w * 2.2));
    const t1 = new Vector3(1, 0, 0).cross(lean).normalize(), t2 = lean.clone().cross(t1);
    const ring2 = (i) => {
      const q = i / 6 * Math.PI * 2;
      return t1.clone().multiplyScalar(Math.cos(q) * w).addScaledVector(t2, Math.sin(q) * w);
    };
    for (let i = 0; i < 6; i++) {
      const a0 = ring2(i), a1 = ring2(i + 1);
      b.quad(base.clone().add(a0), base.clone().add(a1), base.clone().add(up).add(a1), base.clone().add(up).add(a0), [1, 1, 1], 1);
      b.tri(base.clone().add(up).add(a0), base.clone().add(up).add(a1), tip, [1.15, 1.15, 1.15], 1);
    }
  }
  return b.geo();
}
function petalGeo() {
  const b = new B();
  for (const [a, y] of [[0, 0.5], [2.2, 0.62]]) {
    const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x);
    const c = V(0, y, 0), tip = c.clone().addScaledVector(d, 0.09).add(V(0, 0.02, 0)), back = c.clone().addScaledVector(d, -0.05);
    b.quad(back, c.clone().addScaledVector(s, 0.05).add(V(0, 0.015, 0)), tip, c.clone().addScaledVector(s, -0.05).add(V(0, 0.015, 0)), [1, 1, 1], 1, V(0, 1, 0));
  }
  return b.geo();
}
var GEO = { flower: flowerGeo, herb: herbGeo, mushroom: mushroomGeo, pebble: pebbleGeo, crystal: crystalGeo, petal: petalGeo };
function propMaterial(tint, glow) {
  return makeLitMaterial({
    side: DoubleSide,
    uniforms: { uTint: { value: new Vector3(...tint) }, uGlow: { value: glow } },
    vhead: (
      /* glsl */
      `attribute vec3 aCol; attribute float aTint; varying vec3 vCol; varying float vTnt;`
    ),
    vbody: (
      /* glsl */
      `vCol=aCol; vTnt=aTint;`
    ),
    head: (
      /* glsl */
      `uniform vec3 uTint; uniform float uGlow; varying vec3 vCol; varying float vTnt;`
    ),
    body: (
      /* glsl */
      `
      alb=vCol*mix(vec3(1.),uTint,vTnt);
      vec3 V=normalize(cameraPosition-vWorld);
      float rim=pow(1.-abs(dot(N,V)),2.);
      extra=uTint*(uGlow*(.35+.25*sin(uTime*2.+vWorld.x))+rim*.12*vTnt);
      ao=.9;
    `
    )
  });
}
var _m4 = new Matrix4();
var _q4 = new Quaternion();
var _p4 = new Vector3();
var _s4 = new Vector3();
var UP4 = new Vector3(0, 1, 0);
var Gatherables = class {
  constructor(scene, nodes, save) {
    this.nodes = nodes;
    this.save = save;
    this.grid = new Grid2D(nodes, 48);
    this.meshes = {};
    for (const [type, def] of Object.entries(GATHER)) {
      const m = new InstancedMesh(GEO[def.mesh](), propMaterial(def.tint, def.mesh === "crystal" ? 0.5 : def.mesh === "petal" ? 0.35 : 0), 160);
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      this.meshes[type] = m;
    }
    const N = 200, geo = new BufferGeometry();
    this.spark = new Float32Array(N * 4);
    geo.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute("aSeed", new BufferAttribute(new Float32Array(N), 1));
    const mat2 = bindShared(new ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: (
        /* glsl */
        `attribute float aSeed; uniform float uTime, uScale; varying float vA; varying vec3 vW;
        void main(){ vec3 p=position+vec3(0.,.55+.08*sin(uTime*1.7+aSeed*9.),0.); vW=p;
          float tw=pow(.5+.5*sin(uTime*2.6+aSeed*31.),3.); vA=tw;
          vec4 mv=viewMatrix*vec4(p,1.); gl_PointSize=uScale*(.10+.10*tw)/max(-mv.z,.1); gl_Position=projectionMatrix*mv; }`
      ),
      fragmentShader: (
        /* glsl */
        `varying float vA; void main(){ vec2 q=abs(gl_PointCoord*2.-1.); float s=max(1.-(q.x*6.+q.y),0.)+max(1.-(q.y*6.+q.x),0.)+max(1.-length(q)*2.2,0.);
        gl_FragColor=vec4(vec3(1.,.97,.86),clamp(s,0.,1.)*vA); }`
      ),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    }));
    this.points = new Points(geo, mat2);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.near = [];
    this.last = [Infinity, Infinity];
    this.nextRespawn = Infinity;
    this.nextLogicalRespawn = Infinity;
    this.logicalNow = null;
  }
  nowFor(node,wall=Date.now()){return this.logicalNow&&isStarterLogicalGather(node.id)?this.logicalNow():wall;}
  setViewport(h, p11) {
    this.points.material.uniforms.uScale.value = h * p11 * 0.5;
  }
  refresh() {
    this.last = [Infinity, Infinity];
  }
  update(cam) {
    const now = Date.now(),logical=this.logicalNow?.()??0;
    if (Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) < 8 && now < this.nextRespawn && logical < this.nextLogicalRespawn) return;
    this.last = [cam.x, cam.z];
    this.nextRespawn = this.nextLogicalRespawn = Infinity;
    for (const m of Object.values(this.meshes)) m.count = 0;
    const picked = this.save.data.picked, near = this.near = [];
    const pos = this.points.geometry.attributes.position, seed = this.points.geometry.attributes.aSeed;
    this.grid.query(cam.x, cam.z, RANGE2, (n) => {
      const logicalNode=this.logicalNow&&isStarterLogicalGather(n.id);
      if (!isAvailable(n, picked, logicalNode?logical:now)) {
        const due=picked[n.id]+GATHER[n.type].respawn*1000+1;
        if(logicalNode)this.nextLogicalRespawn=Math.min(this.nextLogicalRespawn,due);else this.nextRespawn=Math.min(this.nextRespawn,due);
        return;
      }
      const m = this.meshes[n.type];
      if (m.count >= 160) return;
      _q4.setFromAxisAngle(UP4, n.rot);
      m.setMatrixAt(m.count++, _m4.compose(_p4.set(n.x, n.y - 0.02, n.z), _q4, _s4.setScalar(n.s * (n.type === "crystal" ? 1.4 : 1.6))));
      near.push(n);
    });
    let k = 0;
    for (const n of near) {
      if (k >= 200) break;
      if ((n.x - cam.x) ** 2 + (n.z - cam.z) ** 2 > 45 * 45) continue;
      pos.setXYZ(k, n.x, n.y, n.z);
      seed.setX(k, (n.x * 7.13 + n.z * 3.7) % 1);
      k++;
    }
    this.points.geometry.setDrawRange(0, k);
    pos.needsUpdate = seed.needsUpdate = true;
    for (const m of Object.values(this.meshes)) m.instanceMatrix.needsUpdate = true;
  }
  // nearest available node within reach of (x,z)
  pick(x, z, reach, now = Date.now()) {
    let best = null, bd = reach * reach;
    for (const n of this.near) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd && isAvailable(n, this.save.data.picked, this.nowFor(n,now))) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
};
var LOOK_SENSITIVITY = 23e-4;
var LOOK_FRAME_LIMIT = 180 * LOOK_SENSITIVITY;
var Input = class {
  constructor(canvas2, { stickEl, jumpEl, atkEl, sprintEl, onAnyInput } = {}) {
    this.attackQueued = false;
    this.keys = /* @__PURE__ */ new Set();
    this.stick = { x: 0, y: 0 };
    this.lookX = 0;
    this.lookY = 0;
    this.jumpQueued = false;
    this.toggles = [];
    this.touchActive = false;
    // Keys move relative to the camera, like the touch stick: A/D strafe.
    // The same rule holds on land and in water.
    this.keyboardSteering = false;
    this.dodgeQueued = false;
    this.sprintEl = sprintEl;
    this.sprintEnabled = false;
    this.sprintPointer = null;
    const touches = /* @__PURE__ */ new Map();
    this.isLooking=()=>[...touches.values()].some(t=>t.kind==="look"&&t.travel>2);
    this.hasLookPointer=()=>[...touches.values()].some(t=>t.kind==="look");
    addEventListener("keydown", (e) => {
      if (e.repeat || e.target?.closest?.("input, select, textarea, [contenteditable]") || (document.getElementById("speech")?.hidden === false && e.code !== "Escape")) return;
      this.keys.add(e.code);
      if (e.code === "Space") this.jumpQueued = true;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") this.dodgeQueued = performance.now();
      if (e.code === "KeyJ") this.attackQueued = true;
      this.toggles.push(e.code);
      onAnyInput?.();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    const releaseInput=()=>{
      this.keys.clear();touches.clear();this.lookX=this.lookY=0;
      this.attackQueued=this.jumpQueued=this.dodgeQueued=false;
      if(stickEl)stickEl.style.display="none";
      this.stick.x = this.stick.y = 0;
      this.setSprint(false);
    };
    this.releaseInput=releaseInput;
    addEventListener('blur',releaseInput);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInput();});
    canvas2.addEventListener("pointerdown", (e) => {
      canvas2.setPointerCapture(e.pointerId);
      const touch = e.pointerType === "touch";
      if (touch) this.touchActive = true;
      const moveSide = !this.lookOnly && touch && e.clientX < innerWidth * 0.5 && ![...touches.values()].some((t) => t.kind === "move");
      touches.set(e.pointerId, { kind: moveSide ? "move" : "look", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch, t0: performance.now(), travel: 0 });
      if (moveSide) this.keyboardSteering = false;
      if (moveSide && stickEl) {
        stickEl.style.display = "block";
        stickEl.style.left = e.clientX + "px";
        stickEl.style.top = e.clientY + "px";
        stickEl.firstElementChild.style.transform = "";
      }
      onAnyInput?.();
    });
    canvas2.addEventListener("pointermove", (e) => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      t.travel += Math.abs(e.clientX - t.x) + Math.abs(e.clientY - t.y);
      if (t.kind === "look") {
        const gain = t.touch ? clamp2(1750 / Math.max(240, innerWidth), 2.8, 5.6) : 1;
        this.lookX=clamp2(this.lookX+(e.clientX-t.x)*gain*LOOK_SENSITIVITY,-3*LOOK_FRAME_LIMIT,3*LOOK_FRAME_LIMIT);
        this.lookY=clamp2(this.lookY+(e.clientY-t.y)*gain*LOOK_SENSITIVITY,-3*LOOK_FRAME_LIMIT,3*LOOK_FRAME_LIMIT);
      } else {
        let dx = e.clientX - t.x0, dy = e.clientY - t.y0;
        const l = Math.hypot(dx, dy), R = 44, deadZone = 5;
        if (l > R) {
          dx *= R / l;
          dy *= R / l;
        }
        const gain=l>deadZone?clamp2((l-deadZone)/(R-deadZone),0,1)/Math.min(l,R):0;
        this.stick.x = dx * gain;
        this.stick.y = -dy * gain;
        if (stickEl) stickEl.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
      }
      t.x = e.clientX;
      t.y = e.clientY;
    });
    const end = (e) => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      if (t.kind === "move") {
        this.stick.x = this.stick.y = 0;
        if (stickEl) stickEl.style.display = "none";
      }
      if (!this.lookOnly && !t.touch && e.type === "pointerup" && t.travel < 6 && performance.now() - t.t0 < 350) this.attackQueued = true;
      touches.delete(e.pointerId);
    };
    canvas2.addEventListener("pointerup", end);
    canvas2.addEventListener("pointercancel", end);
    canvas2.addEventListener("lostpointercapture", end);
    jumpEl?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.jumpQueued = true;
    });
    atkEl?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.attackQueued = true;
    });
    sprintEl?.addEventListener("pointerdown", e => {
      if (this.lookOnly || sprintEl.hidden || e.button!==0 || this.sprintPointer!==null) return;
      e.preventDefault();
      sprintEl.setPointerCapture(e.pointerId);
      this.sprintPointer=e.pointerId;
      // Tap: dodge. Keep holding: run after the dodge.
      this.dodgeQueued=performance.now();
      this.setSprint(true);
      onAnyInput?.();
    });
    for(const event of ["pointerup","pointercancel","lostpointercapture"])
      sprintEl?.addEventListener(event,e=>{if(e.pointerId===this.sprintPointer)this.setSprint(false);});
  }
  // forward (y) / strafe (x), magnitude <= 1
  move() {
    const k = this.keys;
    let x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) + this.stick.x;
    let y = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) + this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y, mag: Math.min(1, l) };
  }
  // Keyboard turn and translation are independent axes; touch retains vector steering.
  groundMove() {
    if (!this.keyboardSteering) return this.move();
    const k=this.keys;
    const turn=Number(k.has("KeyD")||k.has("ArrowRight"))-Number(k.has("KeyA")||k.has("ArrowLeft"));
    const y=Number(k.has("KeyW")||k.has("ArrowUp"))-Number(k.has("KeyS")||k.has("ArrowDown"));
    return {x:0,y,mag:Math.abs(y),turn};
  }
  setSprint(enabled) {
    this.sprintEnabled = Boolean(enabled);
    if(!this.sprintEnabled)this.sprintPointer=null;
    this.sprintEl?.setAttribute("aria-pressed", String(this.sprintEnabled));
  }
  run() {
    return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.sprintEnabled;
  }
  vertical() {
    const k = this.keys;
    return (k.has("Space") || k.has("KeyE") ? 1 : 0) - (k.has("KeyC") || k.has("KeyQ") ? 1 : 0);
  }
  consumeLook() {
    const r={dx:clamp2(this.lookX,-LOOK_FRAME_LIMIT,LOOK_FRAME_LIMIT),dy:clamp2(this.lookY,-LOOK_FRAME_LIMIT,LOOK_FRAME_LIMIT)};
    this.lookX-=r.dx;this.lookY-=r.dy;
    return r;
  }
  consumeAttack() {
    const a = this.attackQueued;
    this.attackQueued = false;
    return a;
  }
  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
  // Returns the press time (or true), so a press older than a teleport can be ignored.
  consumeDodge() {
    const d = this.dodgeQueued;
    this.dodgeQueued = false;
    return d;
  }
  peekDodge(){return !!this.dodgeQueued;}
  consumeToggles() {
    const t = this.toggles;
    this.toggles = [];
    return t;
  }
};
var _n = new Vector3();
var COS_SLIDE = Math.cos(50 * Math.PI / 180);
var SWIM_IN = 1.3;
var SWIM_OUT = 1.05;
var FLOAT = 1.32;
var SWIM_PROFILE = {radius:PLAYER.radius,height:PLAYER.body};
// Shared region-aware volume query; legacy fallback for isolated physics fixtures.
function swimWaterAt(x,y,z){
  if(WorldCollision?.sampleWater)return WorldCollision.sampleWater([x,y,z],SWIM_PROFILE);
  const bottomY=playerTerrain(x,z),surfaceY=waterLevel(x,z,bottomY);
  return surfaceY>bottomY?{surfaceY,bottomY,depth:surfaceY-bottomY}:null;
}
function underwaterSurfaceAt(x,y,z){
  const water=swimWaterAt(x,y,z);
  return water&&y>=water.bottomY&&y<water.surfaceY?water.surfaceY:null;
}
function swimExitSupport(x,z,y,solids){
  const limit=y+PLAYER.step+CONTACT_SKIN;
  const floor=playerFloor(x,z,limit,PLAYER.radius,solids);
  if(!Number.isFinite(floor)||floor<y-CONTACT_SKIN||floor>limit||playerSteepGround(x,z,floor))return null;
  const water=swimWaterAt(x,floor,z);
  // Admit an intermediate shelf at equilibrium feet without ending swimming early.
  return !water||water.surfaceY-floor<=FLOAT?floor:null;
}
function createWaterView(scene,renderer){
  const normalFog=scene.fog,normalFilter=renderer.domElement.style.filter,waterFog=new Fog(0x397f88,.2,18);
  let submerged=false;
  return camera=>{
    const {x,y,z}=camera.position,surface=underwaterSurfaceAt(x,y,z);
    shared.uUnderwaterSurface.value=surface??-1e6;
    const inside=surface!==null;
    if(inside===submerged)return;
    submerged=inside;
    scene.fog=inside?waterFog:normalFog;
    renderer.domElement.style.filter=inside?[normalFilter,"saturate(.78) sepia(.12) brightness(.86)"].filter(v=>v&&v!=="none").join(" "):normalFilter;
  };
}
var BOUND = 1500;
var STAMINA = { max: 100, drain: 12.5, recovery: 25, delay: .8, restart: 30 };
// Traversal anchors and body paths share the collision world's metres and surfaces.
var TRAVERSE_GRADE = WALK_GRADE;
var TRAVERSE_WALL_GAP = PLAYER.radius + .018;
var TRAVERSE_ENTRY = { reach:.19, alignment:.65, airRise:.20, intentTime:.60 };
// One hand-over-hand cycle. Climbing has its own stamina cost: about 15 s
// (~10 m) from full, so a two-storey wall is reachable and a cliff is not free.
var CLIMB = { rise: .30, side: .30, duration: .46, drain: 6.5, boostRise:.45, boostDuration:.34, boostCost:8 };
// A sliding body on ground steeper than 50 degrees.
var SLIDE = { accel: .9, max: 8 };
// Overhang pull-over: how far beyond the climbing face the edge may stick
// out (hands reach it from a hang) and the highest edge an arm reaches.
var OVERHANG = { depth: 1.05, reach: 2.32 };
// Solid colliders that can be climbed. Boxes opt out; cylinders opt in
// because most of them are coarse proxies, not the rendered surface.
// Exact evidence is reusable only at the same pose and collision revision.
// An exhausted search must defer, never authorize an untested action.
var TRAVERSE_QUERY_LIMIT=384,TRAVERSE_MEMO_LIMIT=4096,TRAVERSE_RETRY=.12;
var traversalWork=null,TRAVERSE_DEFER={};
function traversalMemo(key,read){
  const work=traversalWork;if(!work)return read();
  const k=JSON.stringify(key,(_,v)=>typeof v==="number"&&!Number.isFinite(v)?String(v):v);
  if(work.memo.has(k)){work.stats.hits++;return work.memo.get(k);}
  if(work.budget.left<=0)throw TRAVERSE_DEFER;
  work.budget.left--;work.stats.queries++;
  const result=read();
  if(work.memo.size<TRAVERSE_MEMO_LIMIT)work.memo.set(k,result);
  return result;
}
function traversalAttempt(player,kind,dx,dz,old,build){
  if(!WorldCollision?.traversalEpoch)return build();
  const p=player.pos,epoch=WorldCollision.traversalEpoch();
  const key=JSON.stringify([kind,p.x,p.y,p.z,dx,dz,player.onGround,player.swimming,player.slide?.ux,player.slide?.uz,player.exhausted,epoch,
    player.nearby.map(o=>[o.collisionId,o.type,o.x,o.z,o.cx,o.cz,o.r,o.hx,o.hz,o.bot,o.top,o.sin,o.cos])]);
  const stats=player.traversalSearchStats??={queries:0,hits:0,deferred:0,failedSkips:0,maxTick:0};
  let work=player.traversalSearch;
  if(!work||work.bridge!==WorldCollision||work.key!==key||work.old!==old){
    work=player.traversalSearch={bridge:WorldCollision,key,old,memo:new Map(),stats};
  }
  if(work.failedUntil>player.simTime){stats.failedSkips++;return null;}
  if(work.failedUntil){work.memo.clear();work.failedUntil=0;}
  let budget=player.traversalBudget;
  if(!budget||budget.tick!==player.simTime)budget=player.traversalBudget={tick:player.simTime,left:TRAVERSE_QUERY_LIMIT};
  work.budget=budget;work.pending=false;
  const previous=traversalWork;traversalWork=work;
  try{
    const action=build();
    if(action)player.traversalSearch=null;
    else{work.failedUntil=player.simTime+TRAVERSE_RETRY;work.memo.clear();}
    return action;
  }catch(error){
    if(error!==TRAVERSE_DEFER)throw error;
    work.pending=true;stats.deferred++;return null;
  }finally{
    stats.maxTick=Math.max(stats.maxTick,TRAVERSE_QUERY_LIMIT-budget.left);
    traversalWork=previous;
  }
}
function traversalPrimitiveCandidates(x,z,range) {
  return traversalMemo(["primitive",x,z,range],()=>WorldCollision?.activePrimitives?.(x,z,range)??[...query(x,z,range)]);
}
function traversalSourceRef(id) {
  const source=id&&WorldCollision?.get(id);
  return source?.effectiveActive?{id,revision:source.revision}:null;
}
function traversalBindFace(surface) {
  const ref=traversalSourceRef(surface.box?.collisionId);
  return ref?{...surface,sourceRef:ref}:surface;
}
function traversalRefActive(ref) {
  if(!ref)return true;
  const source=WorldCollision?.get(ref.id);
  return !!source?.effectiveActive&&source.revision===ref.revision;
}
// Bind the independent registered landing and terrain limb contacts.
function traversalSupportRef(x,y,z,terrainOnly=false) {
  if(!WorldCollision?.support)return null;
  const hit=terrainOnly?
    ["lab-ground","terrain","roof-foot"].map(kind=>WorldCollision.surfaceAt(x,z,kind,y)).find(h=>h&&Math.abs(h.point[1]-y)<=CONTACT_SKIN):
    WorldCollision.support([x,y,z],{radius:0,height:PLAYER.body},{maxRise:0,maxDrop:CONTACT_SKIN});
  return hit&&Math.abs(hit.point[1]-y)<=CONTACT_SKIN?{id:hit.instanceId,revision:hit.revision}:null;
}
function traversalLandingValid(action) {
  const {x,y,z}=action.to;
  return traversalRefActive(action.landingRef)&&
    Math.abs(playerFloor(x,z,y+CONTACT_SKIN,0)-y)<=CONTACT_SKIN*2&&
    !playerSteepGround(x,z,y);
}
function traversalAnchorsActive(action) {
  // A crest/mantle initially still animates against the previous holds.
  const previous=action.previous;
  return traversalSurfaceActive(action.surface)&&
    (!previous||traversalSurfaceActive(previous.surface))&&
    !action.sourceRefs?.some(ref=>!traversalRefActive(ref))&&
    traversalRefActive(action.landingRef)&&
    ![...(action.hands??[]),...(action.feet??[]),action.oldHand,action.oldFoot,
      ...(previous?.hands??[]),...(previous?.feet??[])].some(hold=>hold&&!traversalRefActive(hold.sourceRef));
}
function traversalSurfaceActive(surface) {
  for(let s=surface;s;s=s.lower){
    if(!traversalRefActive(s.sourceRef))return false;
    if(s.meshId&&!traversalRefActive({id:s.meshId,revision:s.revision}))return false;
  }
  return true;
}
function traversalSolid(o) {
  if(o.type==="cyl")return o.climbable!==false&&o.r>=.3;
  return o.type==="box"&&o.climbable!==false;
}
function traversalEase(a,b,t) {
  const u=clamp2((t-a)/(b-a),0,1);
  return u*u*(3-2*u);
}
function traversalAcross(surface,lateral,along) {
  const {x,z,nx,nz}=surface;
  return {x:x+nz*lateral-nx*along,z:z-nx*lateral-nz*along};
}
// A point and outward normal on a solid face, lateral metres from the
// surface point. Cylinder faces follow the circle.
function traversalSolidPoint(surface,side) {
  const {box,nx,nz}=surface;
  if(box.type!=="cyl"){
    const p=traversalAcross(surface,side,0);
    return {x:p.x,z:p.z,nx,nz};
  }
  const a=side/box.r,c=Math.cos(a),s=Math.sin(a),mx=nx*c+nz*s,mz=nz*c-nx*s;
  return {x:box.x+mx*box.r,z:box.z+mz*box.r,nx:mx,nz:mz};
}
// Height to which the face rises at that point: the collider top, or a
// gable triangle/roof that continues the same wall plane above it.
function traversalFaceTop(box,p) {
  if(box.type==="cyl")return box.top;
  return Math.max(box.top,roofGableTop(p.x-p.nx*.03,p.z-p.nz*.03));
}
function traversalTerrainGrade(surface,along,lateral=0) {
  const near=traversalAcross(surface,lateral,along-.055),far=traversalAcross(surface,lateral,along+.055);
  if(stairSurface(near.x,near.z,0,true)!==null||stairSurface(far.x,far.z,0,true)!==null)return 0;
  return (playerTerrain(far.x,far.z)-playerTerrain(near.x,near.z))/.11;
}
function traversalFaceAt(surface,side,y,hint) {
  const signature=s=>s?[s.box?.collisionId,s.meshId,s.revision,s.x,s.z,s.nx,s.nz,signature(s.lower)]:null;
  return traversalMemo(["hold",signature(surface),side,y,hint],()=>traversalFaceAtUncached(surface,side,y,hint));
}
function traversalFaceAtUncached(surface,side,y,hint) {
  if(surface.box) {
    const {box}=surface,p=traversalSolidPoint(surface,side);
    if(y<box.bot||y>traversalFaceTop(box,p)||!inside(box,p.x-p.nx*.012,p.z-p.nz*.012,0)||
      playerTerrain(p.x+p.nx*.045,p.z+p.nz*.045)>y+.015)return null;
    return {point:new Vector3(p.x,y,p.z),normal:new Vector3(p.nx,0,p.nz),along:0,sourceRef:surface.sourceRef};
  }
  if(surface.meshId){
    const q=traversalAcross(surface,side,0);
    const hit=WorldCollision?.meshClimbFace?.(surface.meshId,surface.revision,q.x,q.z,y,-surface.nx,-surface.nz,hint-.65,hint+1.55);
    return hit?{...hit,point:new Vector3(...hit.point),normal:new Vector3(...hit.normal),sourceRef:{id:surface.meshId,revision:surface.revision}}:null;
  }
  // Intersect a horizontal ray with the same piecewise triangular terrain
  // used by the player. A stair tread or a gentler slope is not a handhold.
  const heightAt=along=>{
    const {x,z}=traversalAcross(surface,side,along);
    return playerTerrain(x,z);
  };
  let lo=hint-.48,low=heightAt(lo);
  for(let i=1;i<=24;i++) {
    let hi=hint-.48+i*.12;
    const high=heightAt(hi);
    if(low<=y && high>=y && high-low>.02) {
      for(let j=0;j<10;j++){
        const mid=(lo+hi)*.5;
        if(heightAt(mid)<y)lo=mid;
        else hi=mid;
      }
      const along=(lo+hi)*.5,grade=traversalTerrainGrade(surface,along,side);
      if(grade<TRAVERSE_GRADE-.04)return null;
      const p=traversalAcross(surface,side,along);
      const h=heightAt(along);
      return {point:new Vector3(p.x,h,p.z),normal:new Vector3(surface.nx*grade,1,surface.nz*grade).normalize(),along,grade,sourceRef:traversalSupportRef(p.x,h,p.z,true)};
    }
    lo=hi;low=high;
  }
  return null;
}
// A limb hold on this face, or on the segment below it after a hand-off.
function traversalHold(surface,side,y,along) {
  return traversalFaceAt(surface,side,y,along)??(surface.lower?traversalFaceAt(surface.lower,side,y,along):null);
}
// A latch acquires all four holds. A climb step only searches for its
// moving hand and opposite foot; the other two are existing anchors.
// A tilted body moves its shoulders uphill: use the shoulder projection
// rather than the feet as the horizontal reach origin on inclined faces.
function traversalInclinedHandReach(surface,root,hold,tilt,retained=false) {
  const dx=hold.point.x-root.x,dz=hold.point.z-root.z,dy=hold.point.y-root.y;
  const sin=Math.sin(tilt),cos=Math.cos(tilt);
  const outward=dx*surface.nx+dz*surface.nz;
  const bodyHeight=dy*cos-outward*sin;
  // The tilted shoulder projection extends the reach envelope on a steep
  // face, but not across a shallow upper facet of a curved mesh. A crest
  // can still be a valid nearby hold; never use tilt to reach beyond the
  // ordinary horizontal envelope there.
  if(hold.normal?.y>COS_SLIDE&&Math.hypot(dx,dz)>.85)return false;
  const shoulderAdvance=1.35*sin;
  return bodyHeight>=(retained?.80:1.10)&&
    Math.hypot(dx+surface.nx*shoulderAdvance,dz+surface.nz*shoulderAdvance)<=.85;
}
function traversalContacts(surface,y,along,tilt,lead,root=null,moving=null,resolve=null) {
  const hands=[],feet=[],scale=Math.cos(tilt);
  const inclined=Math.abs(tilt)>1e-6;
  const base=inclined&&!root?traversalAcross(surface,0,along):null;
  const handRoot=root??(base?{x:base.x+surface.nx*TRAVERSE_WALL_GAP,y,z:base.z+surface.nz*TRAVERSE_WALL_GAP}:null);
  const steepSide=surface.steepSide;
  for(const sign of [-1,1]) {
    const index=sign===-1?0:1,needHand=moving===null||moving===index,needFoot=moving===null||moving!==index;
    const reach=(1.46+(sign===lead?.12:-.10))*scale;
    let hand=null;
    // At a crest, use the last reachable part of the actual face. A wall
    // whose top is within reach is held at its top edge.
    const want=surface.box&&!resolve?Math.min(y+reach,traversalFaceTop(surface.box,traversalSolidPoint(surface,sign*.195))-.03):y+reach;
    for(const drop of needHand?[0,.14,.28,.42,.56,.70,.84,.98]:[]) {
      if(steepSide&&want-drop<y+.94)break;
      hand=resolve?resolve(sign*.195,want-drop):traversalHold(surface,sign*.195,want-drop,along);
      if(hand&&(inclined?traversalInclinedHandReach(surface,handRoot,hand,tilt):
        !root||Math.hypot(hand.point.x-root.x,hand.point.z-root.z)<=.85))break;
      hand=null;
    }
    // A face that starts a little above the ground (a building on its
    // plinth) is stood on at its bottom edge.
    const footY=y+(steepSide?(sign===lead?.46:.52):(sign===lead?.15:.36))*scale;
    let foot=null;
    for(const offset of !needFoot?[]:root?[0,.12,.24,-.12,.36]:[0]){
      const h=(surface.box&&!resolve?Math.max(footY,Math.min(surface.box.bot+.03,footY+.3)):footY)+offset;
      foot=resolve?resolve(sign*.110,h):traversalHold(surface,sign*.110,h,along);
      if(foot&&(!root||Math.hypot(foot.point.x-root.x,foot.point.z-root.z)<=.85))break;
      foot=null;
    }
    if(needHand&&!hand||needFoot&&!foot)return null;
    hands.push(hand);feet.push(foot);
  }
  return {hands,feet};
}
function traversalBody(action,t,out) {
  const {from,to,kind,approach}=action;
  if(kind==="crest"){
    out.copy(from).lerp(to,traversalEase(action.liftFirst?.53:.31,1,t));
    const over=action.over??to.y+.06;
    out.y=from.y+(over-from.y)*traversalEase(0,action.liftFirst?.51:.67,t)-(over-to.y)*traversalEase(action.liftFirst?.91:.75,1,t);
    return out;
  }
  if(kind==="mantle") {
    if(t<.25){
      // Drop clear of an overhang's underside first, then swing out.
      traversalEntryBody(action,approach,traversalEase(approach.y<from.y?.06:0,.25,t),out);
      out.y=from.y+(approach.y-from.y)*traversalEase(0,.10,t);
      return out;
    }
    const lift=traversalEase(.25,.63,t),cross=traversalEase(.63,.92,t),settle=traversalEase(.92,1,t);
    const over=action.over??to.y+.045;
    out.copy(approach).lerp(to,cross);
    out.y=approach.y+(over-approach.y)*lift+(to.y-over)*settle;
    return out;
  }
  if(kind==="latch"&&action.entryVia)return traversalEntryBody(action,to,t,out);
  return out.copy(from).lerp(to,kind==="climb"?traversalEase(.26,1,t):traversalEase(0,1,t));
}
function traversalClear(pos,nearby) {
  const read=()=>Math.abs(pos.x)<BOUND && Math.abs(pos.z)<BOUND &&
    pos.y>=playerTerrain(pos.x,pos.z)-CONTACT_SKIN && !playerContacts(pos.x,pos.z,pos.y,nearby).length &&
    !roofSlabHit(pos.x,pos.z,pos.y);
  return nearby.length?read():traversalMemo(["clear",pos.x,pos.y,pos.z],read);
}
function traversalPathClear(action) {
  const probe=new Vector3(),count=Math.max(16,Math.ceil(action.from.distanceTo(action.to)/.045));
  for(let i=1;i<=count;i++)if(!traversalClear(traversalBody(action,i/count,probe),[]))return false;
  if(action.kind==="mantle"||action.kind==="crest"){
    if(!traversalLandingValid(action))return false;
    const {x,y,z}=action.to;
    action.landingRef=traversalSupportRef(x,y,z);
  }
  return true;
}
// The real stance beyond a solid lip: its top, or a roof/terrain rising
// above it, sampled where the feet land after the pull-up.
function traversalStance(surface) {
  const {box}=surface,target=traversalAcross(surface,0,PLAYER.radius+.035);
  return traversalMemo(["stance",box.collisionId,box.top,target.x,target.z],()=>({x:target.x,z:target.z,y:Math.max(box.top,playerTerrain(target.x,target.z))}));
}
function traversalMantle(surface,from,previous=null,sharedLip=false) {
  const {box,nx,nz,x,z}=surface;
  if(box.stance===false)return null;
  const top=traversalFaceTop(box,traversalSolidPoint(surface,0));
  const {x:tx,z:tz,y:stand}=traversalStance(surface),rise=stand-from.y;
  if(rise>PLAYER.body+.002||rise<.20)return null;
  // The entire stance fits on a real top, with headroom beyond the lip. A
  // roof above the wall top is accepted when it is standing ground there.
  if(stand-top>1.2||playerSteepGround(tx,tz,stand))return null;
  if(!inside(box,tx,tz,-PLAYER.radius+.004)){
    // Adjacent solid treads can jointly provide a real stance; do not require one collider to contain the whole foot ring.
    for(let i=0;i<8;i++){const a=i*Math.PI/4,sx=tx+Math.cos(a)*PLAYER.radius*.8,sz=tz+Math.sin(a)*PLAYER.radius*.8;const valid=traversalMemo(["box-ring",sx,sz,stand],()=>{const h=playerFloor(sx,sz,stand+.24,0);return Number.isFinite(h)&&Math.abs(h-stand)<=.24&&!playerSteepGround(sx,sz,h);});if(!valid)return null;}
  }
  const hands=[];
  for(const sign of [-1,1]){
    if(sharedLip){
      const lip=traversalSharedBoxLip(surface,sign*.195,stand,from.y);
      if(!lip)return null;
      hands.push(lip);continue;
    }
    const face=traversalFaceAt(surface,sign*.195,traversalFaceTop(box,traversalSolidPoint(surface,sign*.195)),0);
    if(!face)return null;
    // Palms rest on the visible surface just inside the lip (roof tiles or
    // the wall top), never on the hidden wall top below a roof. A rounded
    // top (rock) is held where its crown actually is.
    const point=face.point.clone(),n=face.normal;
    if(box.lipInset)point.addScaledVector(n,-box.lipInset);
    point.y=Math.max(box.top,playerTerrain(point.x-n.x*.03,point.z-n.z*.03));
    hands.push({point,normal:new Vector3(0,1,0),lip:true});
  }
  const action={kind:"mantle",surface,from:from.clone(),to:new Vector3(tx,stand,tz),
    approach:new Vector3(x+nx*TRAVERSE_WALL_GAP,from.y,z+nz*TRAVERSE_WALL_GAP),
    hands,previous,entryVia:traversalEntryVia(surface,from),duration:1.02+rise*.17,tilt:0,elapsed:0};
  return traversalPathClear(action)?action:null;
}
// Structure directly above a head: solid colliders and roof/awning slabs
// whose underside lies in [lo, hi]. Returns the lowest underside and its top.
var _overSlabs=[];
function traversalOverhead(x,z,lo,hi,radius=0) {
  return traversalMemo(["overhead",x,z,lo,hi,radius],()=>traversalOverheadUncached(x,z,lo,hi,radius));
}
function traversalOverheadUncached(x,z,lo,hi,radius=0) {
  let best=null;
  for(const o of traversalPrimitiveCandidates(x,z,radius)){
    if(o.bot<lo||o.bot>hi)continue;
    if(radius===0?!inside(o,x,z,0):!playerContact(o,x,z,radius))continue;
    if(!best||o.bot<best.bottom)best={bottom:o.bot,top:o.top,sourceRef:traversalSourceRef(o.collisionId)};
  }
  const ring=radius===0?[[0,0]]:[[0,0],...ROOF_RING.map(([a,b])=>[a*radius,b*radius])];
  for(const [ox,oz] of ring)for(const s of roofSlabsAt(x+ox,z+oz,_overSlabs)){
    if(s.bottom<lo||s.bottom>hi)continue;
    if(!best||s.bottom<best.bottom)best={bottom:s.bottom,top:s.top,sourceRef:traversalSourceRef(s.record.collisionId?s.record.collisionId+":overhang":null)};
  }
  return best;
}
// Highest standing support at a point within [lo, hi]: ground, a roof or
// eave surface, or a solid top.
function traversalStandAt(x,z,lo,hi) {
  return traversalMemo(["stand",x,z,lo,hi],()=>traversalStandAtUncached(x,z,lo,hi));
}
function traversalStandAtUncached(x,z,lo,hi) {
  let h=-Infinity;
  for(const y of [playerTerrain(x,z),roofOverhangTop(x,z,hi)])if(y>=lo&&y<=hi&&y>h)h=y;
  for(const o of traversalPrimitiveCandidates(x,z,0))if(o.top>=lo&&o.top<=hi&&o.top>h&&inside(o,x,z,0))h=o.top;
  return h;
}
// Pull over an edge above: from the wall (or from open air for a ledge in
// front), hands on the edge, body out past it, up and over onto the first
// real stance behind the edge.
function traversalPull(from,wall,n,edge,top,previous,swingY=from.y) {
  const lat={x:n.z,z:-n.x},hands=[],sourceRefs=[];
  for(const sign of [-1,1]){
    const hx=wall.x+n.x*(edge-.02)+lat.x*sign*.195,hz=wall.z+n.z*(edge-.02)+lat.z*sign*.195;
    const hold=traversalOverhead(hx,hz,top-1.2,top+.05);
    if(!hold||Math.abs(hold.top-top)>.35)return null;
    hands.push({point:new Vector3(hx,hold.top,hz),normal:new Vector3(0,1,0),lip:true});
    if(hold.sourceRef)sourceRefs.push(hold.sourceRef);
  }
  if(Math.max(hands[0].point.y,hands[1].point.y)-swingY>OVERHANG.reach)return null;
  // Swing out under the edge, low enough to clear its lowest underside.
  const approach=new Vector3(wall.x+n.x*(edge+PLAYER.radius+.03),swingY,wall.z+n.z*(edge+PLAYER.radius+.03));
  for(let k=0;k<10;k++){
    const d=edge-(PLAYER.radius+.035)-k*.1,sx=wall.x+n.x*d,sz=wall.z+n.z*d;
    const stand=traversalStandAt(sx,sz,top-.5,top+1);
    if(!Number.isFinite(stand)||playerSteepGround(sx,sz,stand)||!traversalClear(new Vector3(sx,stand,sz),[]))continue;
    for(const lift of [.05,.4,.75]){
      const over=Math.max(stand,top)+lift,rise=over-from.y;
      const action={kind:"mantle",pull:true,surface:previous?.surface??{x:wall.x,z:wall.z,nx:n.x,nz:n.z},
        from:from.clone(),to:new Vector3(sx,stand,sz),approach,over,
        hands,previous,sourceRefs,duration:1.08+rise*.19,tilt:0,elapsed:0};
      if(traversalPathClear(action))return action;
    }
    return null;
  }
  return null;
}
// Climbing face blocked by an overhang above the head. Either finish the
// approach to just under it, or pull over its edge when that is in reach.
function traversalOverhang(surface,p,old) {
  if(!surface.box)return null;
  const head=p.y+PLAYER.body,under=traversalOverhead(p.x,p.z,head-.01,head+CLIMB.rise+.15,PLAYER.radius);
  if(!under)return null;
  if(under.bottom-head>.06)return {approach:under.bottom-head-.02};
  const wall=surface.box?traversalSolidPoint(surface,0):surface,n={x:wall.nx,z:wall.nz};
  // March outward along the face normal to the edge of that overhang,
  // tracking its lowest underside across the body's width.
  let edge=-1,top=under.top,low=under.bottom;
  for(let d=.05;d<=OVERHANG.depth+.051;d+=.05){
    const hit=traversalOverhead(wall.x+n.x*d,wall.z+n.z*d,under.bottom-.5,under.bottom+1.2);
    if(!hit)break;
    edge=d;top=hit.top;
    for(const side of [-PLAYER.radius,PLAYER.radius]){
      const q=traversalOverhead(wall.x+n.x*d+n.z*side,wall.z+n.z*d-n.x*side,under.bottom-.5,under.bottom+1.2);
      if(q)low=Math.min(low,q.bottom);
    }
    low=Math.min(low,hit.bottom);
  }
  if(edge<0||edge>OVERHANG.depth)return {blocked:true};
  // Refine the edge between the last covered and the first open sample.
  for(let lo=edge,hi=edge+.05,i=0;i<8;i++){
    const mid=(lo+hi)/2;
    if(traversalOverhead(wall.x+n.x*mid,wall.z+n.z*mid,under.bottom-.5,under.bottom+1.2)){lo=mid;edge=mid;}else hi=mid;
  }
  return {action:traversalPull(p,wall,n,edge,top,old,Math.min(p.y,low-PLAYER.body-.03))};
}
// A ledge in front with free space below it (an awning or eave edge):
// grabbed from the ground or the air while moving toward it.
function traversalLedgeAhead(player,dx,dz) {
  const p=player.pos;
  for(let d=PLAYER.radius+.04;d<=PLAYER.radius+.55;d+=.05){
    const hit=traversalOverhead(p.x+dx*d,p.z+dz*d,p.y+PLAYER.body*.5,p.y+OVERHANG.reach);
    if(!hit)continue;
    if(hit.top-p.y>OVERHANG.reach)return null;
    // The near edge faces the player: its outward normal points back.
    const edge={x:p.x+dx*(d-.025),z:p.z+dz*(d-.025)};
    const action=traversalPull(p,edge,{x:-dx,z:-dz},0,hit.top,null);
    if(!action)return null;
    action.approach.copy(p);
    return traversalPathClear(action)?action:null;
  }
  return null;
}
// Capsule corner response normals do not describe actual flat faces.
// Resolve incident box faces and reserve the required palm/stance width.
function traversalBoxFaces(box,p,dx,dz,margin,alternates=false,alignment=TRAVERSE_ENTRY.alignment) {
  const [lx,lz]=local(box,p.x,p.z),faces=[];
  for(const axis of [0,1]){
    const normal=axis===0?lx:lz,extent=axis===0?box.hx:box.hz;
    const tangent=axis===0?lz:lx,half=axis===0?box.hz:box.hx;
    if(Math.abs(normal)<extent-.002||half<margin)continue;
    const sign=Math.sign(normal)||1,side=clamp2(tangent,-half+margin,half-margin);
    const nx=sign*(axis===0?box.cos:box.sin),nz=sign*(axis===0?-box.sin:box.cos);
    if(-(dx*nx+dz*nz)<alignment)continue;
    // A narrow tread can share support with its lower neighbor, but only a
    // position near its lower edge may leave the body clear of the higher one.
    const offsets=alternates?[side,-half+margin,half-margin]:[side];
    for(const s of new Set(offsets)){
      const a=axis===0?sign*extent:s,b=axis===0?s:sign*extent;
      const x=box.cx+a*box.cos+b*box.sin,z=box.cz-a*box.sin+b*box.cos;
      const travel=Math.hypot(x+nx*TRAVERSE_WALL_GAP-p.x,z+nz*TRAVERSE_WALL_GAP-p.z);
      if(travel>PLAYER.radius+.195+TRAVERSE_ENTRY.reach)continue;
      faces.push({surface:{box,nx,nz,x,z},travel});
    }
  }
  return faces.sort((a,b)=>a.travel-b.travel).map(f=>f.surface);
}
// Move out to the safe face plane before sliding sideways around a corner.
function traversalEntryVia(surface,from) {
  if(surface.box?.type!=="box")return null;
  const {x,z,nx,nz}=surface,px=from.x-x,pz=from.z-z;
  const lift=TRAVERSE_WALL_GAP-(px*nx+pz*nz);
  if(lift<=.002||Math.abs(px*nz-pz*nx)<=.002)return null;
  return new Vector3(from.x+nx*lift,from.y,from.z+nz*lift);
}
function traversalEntryBody(action,target,t,out) {
  const {from,entryVia}=action;
  if(!entryVia)return out.copy(from).lerp(target,t);
  const a=from.distanceTo(entryVia),b=entryVia.distanceTo(target),split=a/(a+b);
  return t<split?out.copy(from).lerp(entryVia,traversalEase(0,split,t)):
    out.copy(entryVia).lerp(target,traversalEase(split,1,t));
}
// Keep the same cylinder collision/path validator for a curved mesh face.
function* traversalMeshPoses(surface,face,y,lead,moving=null){
  const along=face.along,baseTilt=Math.atan(1/face.grade);
  let profileTilt=baseTilt;
  // A curved face can recede above the feet even when the lowest facet is vertical.
  if(!surface.steepSide)for(const height of [1.26,1.10,.94]){
    const upper=traversalFaceAt(surface,0,y+height,along);
    if(!upper)continue;
    profileTilt=clamp2(Math.atan2(upper.along-along,height),-.38,.75);
    break;
  }
  for(const gap of [TRAVERSE_WALL_GAP,TRAVERSE_WALL_GAP+.08,TRAVERSE_WALL_GAP+.16,TRAVERSE_WALL_GAP+.24,TRAVERSE_WALL_GAP+.32]){
    const to=new Vector3(face.point.x+surface.nx*gap,y,face.point.z+surface.nz*gap);
    if(!traversalClear(to,[]))continue;
    let tilt=baseTilt;
    if(profileTilt!==baseTilt){
      // Limit the extra lean against the actual solids from hips to head.
      // Use the common probe budget so a failed shape search can resume.
      for(const mix of [1,.75,.50,.25]){
        const candidate=baseTilt+mix*(profileTilt-baseTilt);
        const safe=[.63,.91,1.19,1.48,1.63].every(h=>{
          const rise=h*Math.cos(candidate),lean=h*Math.sin(candidate);
          const x=to.x-surface.nx*lean,z=to.z-surface.nz*lean,bot=to.y+rise-.12;
          return traversalMemo(["lean-clear",x,z,bot],()=>!WorldCollision.meshContacts(x,z,bot,.15,.24).length);
        });
        if(safe){tilt=candidate;break;}
      }
    }
    const contacts=traversalContacts(surface,y,along,tilt,lead,to,moving);
    if(contacts)yield {to,along,tilt,contacts};
  }
}
function traversalStart(player,dx,dz,automatic=false) {
  const p=player.pos,entry=TRAVERSE_ENTRY,r=PLAYER.radius+entry.reach;
  const mag=Math.hypot(dx,dz);if(mag<1e-8)return null;dx/=mag;dz/=mag;
  const minRise=player.onGround&&!player.slide?PLAYER.step+.006:entry.airRise;
  const candidates=[];
  // All shape-backed candidates share direction, reach and minimum rise.
  // Candidate geometry is not an accepted action: every path must clear.
  // Intentional grabs can follow an oblique approach; automatic traversal
  // still requires a directed collision so grazing a wall keeps sliding.
  const alignment=automatic?entry.alignment:.40;
  const options={radius:PLAYER.radius,height:PLAYER.body,step:minRise,reach:entry.reach,alignment};
  const accepts=action=>{
    if(!action||!player.swimming||action.kind!=="mantle")return Boolean(action);
    const water=swimWaterAt(action.to.x,action.to.y,action.to.z);
    return !water||water.surfaceY-action.to.y<=SWIM_OUT;
  };
  const meshEntries=WorldCollision?.meshTraversalEntries?.(p.x,p.z,p.y,dx,dz,options,traversalMemo);
  const mantlePlan=plan=>{
    const {stand,nx,nz,over}=plan;
    const surface={x:p.x,z:p.z,nx,nz,meshId:plan.instanceId,revision:plan.revision};
    const action={kind:"mantle",surface,from:p.clone(),to:new Vector3(stand.x,stand.y,stand.z),
      approach:p.clone(),over,hands:plan.hands.map(h=>({point:new Vector3(h.x,h.y,h.z),normal:new Vector3(...h.normal),lip:true})),
      previous:null,duration:1.02+(stand.y-p.y)*.17,tilt:0,elapsed:0};
    return accepts(action)&&traversalPathClear(action)?action:null;
  };
  if(meshEntries){
    for(const hit of meshEntries)if(hit.mantles)candidates.push({distance:PLAYER.radius+hit.toi*entry.reach,build:()=>{
      for(const plan of hit.mantles()){const action=mantlePlan(plan);if(action)return action;}
      return null;
    }});
  }else for(const plan of WorldCollision?.meshMantlePlans?.(p.x,p.z,p.y,dx,dz,options)??[]){
    candidates.push({distance:PLAYER.radius+plan.toi*entry.reach,build:()=>mantlePlan(plan)});
  }
  for(const box of traversalPrimitiveCandidates(p.x,p.z,r)){
    if(!traversalSolid(box)||box.bot>p.y+.42||box.top-p.y<=minRise)continue;
    const contact=playerContact(box,p.x,p.z,r);
    if(!contact||(box.type!=="box"&&-(dx*contact.nx+dz*contact.nz)<alignment))continue;
    const distance=r-contact.depth;
    const surface={box,nx:contact.nx,nz:contact.nz,x:p.x-contact.nx*distance,z:p.z-contact.nz*distance};
    candidates.push({distance,build:()=>{
      const mantleFaces=box.type==="box"?traversalBoxFaces(box,p,dx,dz,PLAYER.radius+.035,false,alignment).concat(traversalBoxFaces(box,p,dx,dz,.20,true,alignment)):[surface];
      const seen=new Set();
      for(const candidate of mantleFaces){
        const key=[candidate.x,candidate.z,candidate.nx,candidate.nz].join(",");if(seen.has(key))continue;seen.add(key);
        const face=traversalBindFace(candidate);
        if(traversalStance(face).y-p.y<=PLAYER.body){
          const mantle=traversalMantle(face,p);if(accepts(mantle))return mantle;
        }
      }
      if(box.mantleOnly||automatic)return null;
      const latch=(candidate,shared)=> {
        const face=traversalBindFace(candidate);
        // A failed low mantle is not permission to hang without independent wall holds.
        if(traversalFaceTop(box,traversalSolidPoint(face,0))-p.y<=PLAYER.body+.002)return null;
        const to=new Vector3(face.x+face.nx*TRAVERSE_WALL_GAP,p.y,face.z+face.nz*TRAVERSE_WALL_GAP);
        const resolve=shared?(side,y)=>{
          const q=traversalAcross(face,side,0);
          return traversalHold(face,side,y,0)??traversalCoplanarAt(q.x,q.z,y,face.nx,face.nz);
        }:null;
        const contacts=traversalContacts(face,to.y,0,0,1,null,null,resolve);
        if(!contacts)return null;
        const action={kind:"latch",surface:face,from:p.clone(),to,entryVia:traversalEntryVia(face,p),along:0,tilt:0,...contacts,duration:.30,elapsed:0};
        return traversalPathClear(action)?action:null;
      };
      const latchFaces=box.type==="box"?traversalBoxFaces(box,p,dx,dz,.20,false,alignment):[surface];
      for(const face of latchFaces){
        const action=latch(face,false);if(action)return action;
      }
      if(box.type==="box")for(const face of traversalBoxFaces(box,p,dx,dz,0,false,alignment)){
        const action=latch(face,true);if(action)return action;
      }
      return null;
    }});
  }
  for(const hit of meshEntries?meshEntries.filter(e=>e.climb):WorldCollision?.meshClimbEntries?.(p.x,p.z,p.y,dx,dz,PLAYER.radius,PLAYER.body,entry.reach,alignment)??[]){
    candidates.push({distance:PLAYER.radius+hit.toi*entry.reach+.001,build:()=>{
      const [gx,gy,gz]=hit.normal??[-dx,1,-dz];
      const horizontal=Math.hypot(gx,gz),vertical=Math.abs(gy)<1e-8;
      const surface={x:p.x,z:p.z,nx:vertical?gx:-dx,nz:vertical?gz:-dz,meshId:hit.id,revision:hit.revision};
      let slopedTop=false;
      if(vertical){
        const q=traversalAcross(surface,0,r+CONTACT_SKIN);
        const top=WorldCollision.meshSupport(q.x,q.z,Infinity,-Infinity);
        if(top?.instanceId===hit.id){
          slopedTop=top.geometricNormal[1]<.9999;
          surface.steepSide=top.geometricNormal[1]<COS_SLIDE;
        }
      }
      const latch=faceSurface=>{
        for(const rise of [.12,.24,.36,.48,.60]){
          const face=traversalFaceAt(faceSurface,0,p.y+rise,0);
          if(!face||face.grade<TRAVERSE_GRADE-.04||automatic&&!slopedTop&&Math.abs(face.normal.y)<Math.cos(80*Math.PI/180)||face.along<0||face.along>r+.3)continue;
          for(const {to,along,tilt,contacts} of traversalMeshPoses(faceSurface,face,p.y+rise,1)){
            const action={kind:"latch",surface:faceSurface,from:p.clone(),to,along,tilt,...contacts,duration:.30,elapsed:0};
            if(traversalPathClear(action))return action;
          }
        }
        return null;
      };
      // From an oblique grab, try the actual facet's facing before the
      // approach ray. Irregular silhouettes may still need that second ray
      // to find a reachable patch; both must revalidate all four holds.
      const incidence=-(gx*dx+gz*dz)/horizontal;
      if(!automatic&&!vertical&&incidence>=alignment&&incidence<.98){
        const action=latch({...surface,nx:gx/horizontal,nz:gz/horizontal});
        if(action)return action;
      }
      return latch(surface);
    }});
  }
  // Stable ordering retains mesh precedence on equal-distance candidates.
  for(const candidate of candidates.sort((a,b)=>a.distance-b.distance)){
    const action=candidate.build();if(action)return action;
  }
  // Specialized terrain/overhead adapters must not mask one another.
  const surface={x:p.x,z:p.z,nx:-dx,nz:-dz},along=.16;
  const grade=traversalTerrainGrade(surface,along);
  if(grade>=TRAVERSE_GRADE&&(!automatic||grade<Math.tan(80*Math.PI/180))&&stairSurface(p.x,p.z,0,true)===null){
    const foot=traversalAcross(surface,0,along),y=playerTerrain(foot.x,foot.z);
    if(y-p.y>=.09&&y-p.y<=.65){
      const tilt=Math.atan(1/grade);
      const to=new Vector3(foot.x+surface.nx*TRAVERSE_WALL_GAP,y,foot.z+surface.nz*TRAVERSE_WALL_GAP);
      const contacts=traversalContacts(surface,to.y,along,tilt,1);
      if(contacts){
        const action={kind:"latch",surface,from:p.clone(),to,along,tilt,...contacts,duration:.30,elapsed:0};
        if(traversalPathClear(action))return action;
      }
    }
  }
  const ledge=automatic?null:traversalLedgeAhead(player,dx,dz);
  return accepts(ledge)?ledge:null;
}
// Continue up a stacked collider (tapered tower segments, a wall standing
// on a plinth) when the current face ends below the hands.
function traversalHandoff(surface,p) {
  const {box}=surface;
  let best=null;
  for(const o of traversalPrimitiveCandidates(p.x,p.z,PLAYER.radius+.6)){
    if(o===box||!traversalSolid(o)||o.bot<box.top-.06||o.bot>box.top+.12||o.top<=box.top+.3)continue;
    const c=playerContact(o,p.x,p.z,PLAYER.radius+.6);
    if(!c||c.nx*surface.nx+c.nz*surface.nz<.8)continue;
    const distance=PLAYER.radius+.6-c.depth;
    if(distance<PLAYER.radius-.02)continue;
    if(!best||distance<best.distance)best={distance,surface:{box:o,nx:c.nx,nz:c.nz,x:p.x-c.nx*distance,z:p.z-c.nz*distance,lower:surface}};
  }
  return best?traversalBindFace(best.surface):null;
}
function traversalStep(player,old,surface,to,along,tilt,moving,lead,knownContacts=null) {
  const contacts=knownContacts??traversalContacts(surface,to.y,along,tilt,lead,surface.meshId?to:null,moving);
  if(!contacts)return null;
  const hands=old.hands.slice(),feet=old.feet.slice();
  hands[moving]=contacts.hands[moving];feet[1-moving]=contacts.feet[1-moving];
  const action={kind:"climb",surface,from:player.pos.clone(),to,along,tilt,hands,feet,
    oldHand:old.hands[moving],oldFoot:old.feet[1-moving],oldTilt:old.tilt,moving,duration:CLIMB.duration,elapsed:0};
  // On wall/mesh stances, apply the existing horizontal hold envelope to
  // retained as well as acquired contacts. Sloped terrain uses a different
  // tilted body frame; this is not an anatomical IK reach guarantee.
  const retainedHand=hands[1-moving];
  const inclined=Math.abs(tilt)>1e-6;
  if(inclined&&!traversalInclinedHandReach(surface,to,retainedHand,tilt,true))return null;
  if(surface.meshId||surface.box){
    for(const hold of inclined?[feet[moving]]:[retainedHand,feet[moving]])if(Math.hypot(hold.point.x-to.x,hold.point.z-to.z)>.85)return null;
    if(surface.steepSide){
      const hold=hands[1-moving].point,across=(hold.x-to.x)*surface.nz-(hold.z-to.z)*surface.nx;
      if(hold.y<to.y+.91||Math.abs(across-(moving===0?.14:-.14))>.31)return null;
    }
  }
  return traversalPathClear(action)?action:null;
}
function traversalMeshCrest(p,old,side) {
  const {surface,along}=old;
  const support=(x,z,hi,lo)=>WorldCollision.meshSupport(x,z,hi,lo);
  const spread=PLAYER.radius*.8*TRAVERSE_GRADE+.005;
  // Leave the face only onto real walkable support on this same source.
  for(const d of [.28,.42,.56,.70,.84,.98,1.12]){
    const q=traversalAcross(surface,side,along+d),hit=traversalMemo(["crest-center",q.x,q.z,p.y],()=>support(q.x,q.z,p.y+1.53,p.y-.13));
    if(hit?.instanceId!==surface.meshId||hit.revision!==surface.revision||hit.point[1]<p.y-.13||playerSteepGround(q.x,q.z,hit.point[1]))continue;
    const y=hit.point[1];
    if(y-p.y>1.2&&hit.geometricNormal[1]<.9999)continue;
    const grade=h=>Math.hypot(h.geometricNormal[0],h.geometricNormal[2])/h.geometricNormal[1];
    let high=y,maxGrade=grade(hit),supported=true;
    for(let i=0;i<8;i++){
      const x=q.x+Math.cos(i*Math.PI/4)*PLAYER.radius*.8,z=q.z+Math.sin(i*Math.PI/4)*PLAYER.radius*.8;
      const h=traversalMemo(["crest-support",x,z,y],()=>support(x,z,y+spread,y-spread));
      if(h?.instanceId!==surface.meshId||Math.abs(h.point[1]-y)>spread||!(h.geometricNormal?.[1]>=COS_SLIDE)){supported=false;break;}
      high=Math.max(high,h.point[1]);maxGrade=Math.max(maxGrade,grade(h));
    }
    if(!supported)continue;
    if(hit.geometricNormal[1]>=.9999&&y-p.y>=.20&&y-p.y<=1.53){
      const hands=[];
      for(const hand of [-.195,.195]){
        const lateral=hand+side*.45;
        const q=traversalAcross(surface,lateral,along+.025);
        const lip=traversalMemo(["crest-lip",q.x,q.z,y],()=>support(q.x,q.z,y+.008,y-.32));
        if(lip?.instanceId!==surface.meshId)break;
        const hold=traversalFaceAt(surface,lateral,lip.point[1]-.003,along);
        if(!hold||Math.abs(hold.normal.y)>1e-8)break;
        if(Math.hypot(hold.point.x-p.x,hold.point.z-p.z)>.66)break;
        hands.push({...hold,point:new Vector3(hold.point.x,lip.point[1],hold.point.z),normal:new Vector3(...lip.geometricNormal),lip:true});
      }
      if(hands.length===2){
        const action={kind:"mantle",surface,from:p.clone(),to:new Vector3(q.x,y,q.z),approach:p.clone(),
          hands,previous:old,over:y+.045,tilt:0,duration:1.02+(y-p.y)*.17,elapsed:0};
        if(traversalPathClear(action))return action;
      }
    }
    for(const liftFirst of [false,true]){
      const action={kind:"crest",surface,from:p.clone(),to:new Vector3(q.x,y,q.z),previous:old,over:(liftFirst?high+PLAYER.radius*.2*maxGrade:y)+.06,tilt:0,duration:.72,liftFirst,elapsed:0};
      if(traversalPathClear(action))return action;
    }
  }
  return null;
}
// Resolve each palm against its own exposed coplanar box lip. Uneven
// adjacent tops may share the same walkable landing footprint.
function traversalSharedBoxLip(surface,side,stand,fromY) {
  const q=traversalAcross(surface,side,0),{nx,nz}=surface;
  for(const box of traversalPrimitiveCandidates(q.x,q.z,.003)){
    if(box.type!=="box"||!traversalSolid(box)||Math.abs(box.top-stand)>.24||box.top-fromY>1.53||box.top<fromY+.15)continue;
    const hit=traversalCoplanarAt(q.x,q.z,box.top-.003,nx,nz);
    if(hit?.surface.box!==box)continue;
    const p=hit.point.clone();p.y=box.top;
    const x=p.x-nx*.012,z=p.z-nz*.012;
    if(playerTerrain(x,z)>p.y+.015||traversalPrimitiveCandidates(x,z,0).some(o=>o!==box&&inside(o,x,z,0)&&o.bot<p.y+.015&&o.top>p.y+.015))continue;
    return {point:p,normal:new Vector3(0,1,0),lip:true,sourceRef:hit.sourceRef};
  }
  return null;
}
function traversalSharedBoxCrest(p,old) {
  const {surface}=old;
  if(surface.box?.type!=="box"||Math.abs(old.tilt)>.025)return null;
  // Search the same bounded lateral neighbourhood as a mesh crest.
  // Check continuous exposed face at every 25mm between the old and new centre.
  for(const side of [0,.09,-.09,.18,-.18,.27,-.27,.34,-.34]){
    const y=Math.min(p.y+.10,surface.box.top-.003);
    const count=Math.max(1,Math.ceil(Math.abs(side)/.025));let hit=null;
    for(let i=0;i<=count;i++){
      const q=traversalAcross(surface,side*i/count,0);
      hit=traversalCoplanarAt(q.x,q.z,y,surface.nx,surface.nz);
      if(!hit?.surface.box){hit=null;break;}
    }
    if(!hit)continue;
    const next=hit.surface;
    const action=traversalMantle(next,p,old,true);
    if(action&&action.to.y-p.y<=1.53&&traversalAnchorsActive(action))return action;
  }
  return null;
}
function traversalNext(player,old,boost=false) {
  let {surface}=old;
  const p=player.pos;
  const rises=boost?[CLIMB.boostRise,CLIMB.rise,.20,.12]:[CLIMB.rise,.20,.12];
  if(surface.meshId){
    const moving=old.moving===0?1:0,lead=moving===0?-1:1;
    const crest=traversalMeshCrest(p,old,0);
    if(crest)return crest;
    for(const rise of rises){
      const face=traversalFaceAt(surface,0,p.y+rise,old.along);
      if(face)for(const pose of traversalMeshPoses(surface,face,p.y+rise,lead,moving)){
        const action=traversalStep(player,old,surface,pose.to,pose.along,pose.tilt,moving,lead,pose.contacts);
        if(action)return action;
      }
      const shared=traversalCoplanarStep(player,old,0,0,rise);
      if(shared)return shared;
    }
    for(const side of [.18,-.18,.34,-.34]){
      const crest=traversalMeshCrest(p,old,side);
      if(crest)return crest;
    }
    // At the upper boundary of a sloping side, climb toward the higher
    // edge only if a same-mesh stance with real holds is still reachable.
    const edge=traversalAcross(surface,0,old.along+.16);
    const here=traversalMemo(["side-top",edge.x,edge.z],()=>WorldCollision.meshSupport(edge.x,edge.z,Infinity,-Infinity));
    if(here?.instanceId===surface.meshId&&here.point[1]-p.y<1.68){
      let higher=here.point[1],direction=0;
      for(const dir of [-1,1]){
        const q=traversalAcross(surface,dir*.32,old.along+.16);
        const top=traversalMemo(["side-top",q.x,q.z],()=>WorldCollision.meshSupport(q.x,q.z,Infinity,-Infinity));
        if(top?.instanceId===surface.meshId&&top.point[1]>higher+.035){higher=top.point[1];direction=dir;}
      }
      if(direction){
        const step=traversalSide(player,old,direction,.12);
        if(step)return step;
        return traversalSide(player,old,direction);
      }
    }
    return null;
  }
  if(surface.box && traversalStance(surface).y-p.y<=1.53){
    const mantle=traversalMantle(surface,p,old)??traversalSharedBoxCrest(p,old);
    if(mantle)return mantle;
  }
  const overhang=traversalOverhang(surface,p,old);
  if(overhang?.action)return overhang.action;
  if(overhang?.blocked)return null;
  const rise=overhang?.approach??rises[0];
  let y=p.y+Math.min(rises[0],rise);
  let along=old.along,tilt=old.tilt;
  let to=new Vector3(p.x,y,p.z);
  if(!surface.box){
    // Step off onto an actual walkable slope/crest within leg reach.
    for(const ahead of [.28,.42,.56,.70,.84,.98]){
      const at=along+ahead,q=traversalAcross(surface,0,at),top=playerFloor(q.x,q.z,p.y+.96,0);
      if(!Number.isFinite(top)||top<p.y-.13||top>p.y+.96||playerSteepGround(q.x,q.z,top))continue;
      const flatSolid=traversalPrimitiveCandidates(q.x,q.z,0).some(o=>inside(o,q.x,q.z,0)&&Math.abs(o.top-top)<=CONTACT_SKIN);
      if(!flatSolid&&[-.10,0,.10].some(offset=>Math.abs(traversalTerrainGrade(surface,at+offset))>TRAVERSE_GRADE-.06))continue;
      const exit={kind:"crest",surface,from:p.clone(),to:new Vector3(q.x,top,q.z),
        previous:old,tilt:0,duration:.56,elapsed:0};
      if(traversalPathClear(exit))return exit;
      if(flatSolid){exit.liftFirst=true;exit.duration=.72;if(traversalPathClear(exit))return exit;}
    }
    for(const rise of rises){
      const face=traversalFaceAt(surface,0,p.y+rise,along);
      if(!face)continue;
      const toward=face.point.clone().add(new Vector3(surface.nx*TRAVERSE_WALL_GAP,0,surface.nz*TRAVERSE_WALL_GAP));
      const moving=old.moving===0?1:0;
      const step=traversalStep(player,old,surface,toward,face.along,Math.atan(1/face.grade),moving,moving===0?-1:1);
      if(step)return step;
    }
    return null;
  }
  const moving=old.moving===0?1:0,sign=moving===0?-1:1;
  // On a solid, close in to the face (a narrower segment above) whenever
  // the body clears whatever is below; otherwise keep the current distance.
  const direct=traversalStep(player,old,surface,to,along,tilt,moving,sign);
  const next=direct?null:traversalHandoff(surface,p);
  const face=next??surface,q=traversalSolidPoint(face,0);
  const preferred=new Vector3(q.x+q.nx*TRAVERSE_WALL_GAP,y,q.z+q.nz*TRAVERSE_WALL_GAP);
  for(const target of preferred.equals(to)?[to]:[preferred,to]){
    if(!next&&target.equals(to)&&along===0&&tilt===0) {if(direct)return direct;continue;}
    const step=traversalStep(player,old,face,target,0,0,moving,sign);
    if(step)return step;
  }
  return traversalCoplanarStep(player,old,0,0,y-p.y)??(boost?traversalNext(player,old):null);
}
// Sideways along the face at the same height while retaining the planted pair.
function traversalSide(player,old,dir,rise=0) {
  for(const stride of old.surface.meshId?[CLIMB.side,.16,.09]:[CLIMB.side]){
    const step=traversalSideStep(player,old,dir,stride,rise);
    if(step)return step;
  }
  return null;
}
// A narrow geometric fallback across adjacent coplanar sources. Retain
// planted holds; each newly acquired hold has its own source reference.
function traversalCoplanarAt(x,z,y,nx,nz) {
  return traversalMemo(["coplanar",x,z,y,nx,nz],()=>{
    const eps=.003;
    for(const box of traversalPrimitiveCandidates(x,z,eps)){
      if(box.type!=="box"||!traversalSolid(box)||y<box.bot-1e-8||y>box.top+1e-8)continue;
      const [lx,lz]=local(box,x,z),u=nx*box.cos-nz*box.sin,v=nx*box.sin+nz*box.cos;
      if(!(Math.abs(u)>.9999&&Math.abs(v)<.015&&Math.abs(lx-Math.sign(u)*box.hx)<=eps&&Math.abs(lz)<=box.hz+1e-8||
           Math.abs(v)>.9999&&Math.abs(u)<.015&&Math.abs(lz-Math.sign(v)*box.hz)<=eps&&Math.abs(lx)<=box.hx+1e-8))continue;
      const axis=Math.abs(u)>Math.abs(v)?0:1;
      const a=axis===0?Math.sign(u)*box.hx:lx,b=axis===1?Math.sign(v)*box.hz:lz;
      const px=box.cx+a*box.cos+b*box.sin,pz=box.cz-a*box.sin+b*box.cos;
      const mx=axis===0?Math.sign(u)*box.cos:Math.sign(v)*box.sin,mz=axis===0?-Math.sign(u)*box.sin:Math.sign(v)*box.cos;
      if(playerTerrain(px+mx*.045,pz+mz*.045)>y+.015)continue;
      const surface=traversalBindFace({box,x:px,z:pz,nx:mx,nz:mz});
      return {surface,point:new Vector3(px,y,pz),normal:new Vector3(mx,0,mz),along:0,sourceRef:surface.sourceRef};
    }
    const hit=WorldCollision?.meshCoplanarClimbFace?.(x,z,y,nx,nz,eps);
    if(!hit)return null;
    const surface={meshId:hit.id,revision:hit.revision,x:hit.point[0],z:hit.point[2],nx:hit.normal[0],nz:hit.normal[2]};
    return {surface,point:new Vector3(...hit.point),normal:new Vector3(...hit.normal),along:0,sourceRef:{id:hit.id,revision:hit.revision}};
  });
}
function traversalCoplanarStep(player,old,dir,stride,rise) {
  const {surface}=old,p=player.pos;
  if(surface.box?.type==="cyl"||!surface.box&&!surface.meshId||Math.abs(old.tilt)>.025)return null;
  const origin=traversalAcross(surface,0,old.along??0),dx=surface.nz*stride*dir,dz=-surface.nx*stride*dir;
  // Sample continuity along the body transfer, not just the destination.
  // Sub-sample gaps are not an exact topology proof.
  const count=Math.max(1,Math.ceil(Math.hypot(stride,rise)/.025));
  const different=s=>s.box!==surface.box||s.meshId!==surface.meshId;
  let face=null,crossed=false;
  for(let i=0;i<=count;i++){
    const t=i/count;
    face=traversalCoplanarAt(origin.x+dx*t,origin.z+dz*t,p.y+rise*t+.40,surface.nx,surface.nz);
    if(!face)return null;
    crossed||=different(face.surface);
  }
  const next=face.surface,y=p.y+rise,moving=old.moving===0?1:0,lead=dir||(moving===0?-1:1);
  const to=new Vector3(next.x+next.nx*TRAVERSE_WALL_GAP,y,next.z+next.nz*TRAVERSE_WALL_GAP);
  const resolve=(side,h)=>{
    const hold=traversalCoplanarAt(next.x+next.nz*side,next.z-next.nx*side,h,next.nx,next.nz);
    if(hold)crossed||=different(hold.surface);
    return hold;
  };
  const contacts=traversalContacts(next,y,0,0,lead,to,moving,resolve);
  if(!contacts||!crossed)return null;
  const action=traversalStep(player,old,next,to,0,0,moving,lead,contacts);
  return action&&traversalAnchorsActive(action)?action:null;
}
function traversalSideStep(player,old,dir,stride,rise) {
  return traversalSameSourceSideStep(player,old,dir,stride,rise)??traversalCoplanarStep(player,old,dir,stride,rise);
}
function traversalSameSourceSideStep(player,old,dir,stride,rise) {
  const {surface}=old,p=player.pos,step=stride*dir;
  let next,to,along=old.along,tilt=old.tilt;
  if(surface.box){
    if(surface.box.type==="cyl"){
      const q=traversalSolidPoint(surface,step*surface.box.r/(surface.box.r+TRAVERSE_WALL_GAP));
      next={...surface,x:q.x,z:q.z,nx:q.nx,nz:q.nz};
    }else{
      next={...surface,x:surface.x+surface.nz*step,z:surface.z-surface.nx*step};
    }
    const q=traversalSolidPoint(next,0);
    to=new Vector3(q.x+q.nx*TRAVERSE_WALL_GAP,p.y+rise,q.z+q.nz*TRAVERSE_WALL_GAP);
  }else{
    next={...surface,x:surface.x+surface.nz*step,z:surface.z-surface.nx*step};
    const y=p.y+rise;
    let face=traversalFaceAt(next,0,y,along);
    const moving=old.moving===0?1:0;
    if(surface.meshId){
      if(!face)return null;
      const horizontal=Math.hypot(face.normal.x,face.normal.z);
      const agreement=(face.normal.x*surface.nx+face.normal.z*surface.nz)/horizontal;
      if(agreement<.60||Math.abs(face.along-along)>stride+.025)return null;
      const nx=face.normal.x/horizontal,nz=face.normal.z/horizontal;
      if(agreement<.999){
        next={...next,x:face.point.x,z:face.point.z,nx,nz};
        face={...face,along:0,grade:horizontal/Math.max(face.normal.y,1e-8)};
      }
      for(const pose of traversalMeshPoses(next,face,y,dir,moving)){
        const action=traversalStep(player,old,next,pose.to,pose.along,pose.tilt,moving,dir,pose.contacts);
        if(action)return action;
      }
      return null;
    }
    if(!face)return null;
    along=face.along;tilt=Math.atan(1/face.grade);
    to=face.point.clone().add(new Vector3(next.nx*TRAVERSE_WALL_GAP,0,next.nz*TRAVERSE_WALL_GAP));
  }
  return traversalStep(player,old,next,to,along,tilt,old.moving===0?1:0,dir>0?1:-1);
}
var Player = class {
  get stamina(){return this.stats.current('stamina');}
  set stamina(value){this.stats.setStamina(value);}
  get maxStamina(){return this.stats.maximum('stamina');}
  constructor(stats=createPlayerStats(undefined,{lab:true})) {
    this.pos = new Vector3();
    this.vel = new Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.teleportId = 0;
    this.mode = "walk";
    this.onGround = false;
    this.swimming = false;
    this.landImpact = 0;
    this.running = false;
    this.stats = stats;
    this.exhausted = this.stamina <= 1e-7;
    this.traversal = null;
    this.grabIntentUntil=0;
    this.autoTraverseRetry=0;this.autoTraverseSuppressed=false;
    this.renderTraversal = null;
    this.traverseProbe = new Vector3();
    this.slide = null;
    this.wish = new Vector2();
    this.previousPos = new Vector3();
    this.renderPos = new Vector3();
    this.accumulator = 0;
    this.simTime = 0;
    this.moveHeading = null;
    this.keyboardSteering = false;
    this.facingYaw = null;
    this.heading = 0; // Simulation yaw, independent of the third-person orbit.
    this.nearby = [];
    this.renderReady = false;
    this.stepRise = 0;
    this.climbBoostUntil = 0;
    this.climbSide = null;
  }
  teleport(x, z, yaw, pitch = 0, y = null) {
    const spawn=this.mode==="fly"&&y!=null?{x,y,z}:playerSafeSpawn(x,z,y);
    this.pos.set(spawn.x,spawn.y,spawn.z);
    this.vel.set(0, 0, 0);
    this.wish.set(0, 0);
    this.yaw = this.heading = yaw;
    this.facingYaw = null;
    this.pitch = pitch;
    this.onGround = y == null || (this.mode==="walk"&&Math.abs(this.pos.y-playerFloor(this.pos.x,this.pos.z,this.pos.y+CONTACT_SKIN))<=CONTACT_SKIN);
    this.swimming = false;
    this.running = false;
    this.landImpact = 0;
    this.moveHeading=null;this.moveBasisYaw=null;this.keyboardSteering=false;this.stepRise=0;this.dodge=null;this.dodgeRequest=0;this.intentDir=null;this.teleportAt=performance.now();
    this.traversalSearch=null;this.traversalBudget=null;this.traversal=this.renderTraversal=this.slide=null;this.grabIntentUntil=0;this.climbBoostUntil=0;this.climbSide=null;this.autoTraverseRetry=0;this.autoTraverseSuppressed=false;
    this.resetInterpolation();
    this.teleportId++;
  }
  resetInterpolation(){
    this.accumulator=0;this.previousPos.copy(this.pos);this.renderPos.copy(this.pos);this.visualY=this.pos.y;this.renderReady=true;
  }
  displaceCombat(dx,dz){return moveCombatPlayer(this,dx,dz);}
  faceToward(yaw){
    if(!Number.isFinite(yaw))return;
    this.heading=yaw;
    if(Number.isFinite(this.facingYaw))this.facingYaw=yaw;
  }
  // World-horizontal direction the player is pushing the stick/keys, or null.
  combatIntent(){return this.intentDir?{x:this.intentDir.x,z:this.intentDir.z}:null;}
  // Inside the early part of a dodge, incoming contacts pass through.
  evading(){return !!this.dodge&&this.dodge.t<DODGE.evade;}
  canDodge(){
    return this.mode==="walk"&&this.onGround&&!this.swimming&&!this.traversal&&!this.renderTraversal&&!this.slide&&
      !this.dodge&&(this.dodgeReadyAt??0)<=this.simTime&&this.stamina>=DODGE.stamina;
  }
  startDodge(){
    const intent=this.intentDir,ux=intent?intent.x:Math.sin(this.yaw),uz=intent?intent.z:Math.cos(this.yaw);
    this.stamina=Math.max(0,this.stamina-DODGE.stamina);
    this.dodge={ux,uz,t:0};this.dodgeRequest=0;
    this.moveHeading=Math.atan2(ux,uz);
  }
  // Fixed physics ticks; interpolate only the presentation, never collision.
  advance(dt,input,nearby=[],castLocked=false,dodgeBlocked=false){
    this.nearby=nearby;
    if(!this.renderReady)this.resetInterpolation();
    // A skill owns horizontal motion through recovery. Jump, gravity and
    // the skill's swept root motion still run while held input waits.
    if(castLocked&&this.mode==="walk"&&!this.traversal&&!this.swimming&&!this.slide){
      this.vel.x=this.vel.z=0;
      this.previousPos.x=this.pos.x;
      this.previousPos.z=this.pos.z;
    }
    const h=1/60;
    let rise=0;
    this.accumulator=Math.min(.1,this.accumulator+Math.max(0,dt));
    while(this.accumulator+1e-9>=h){
      this.previousPos.copy(this.pos);
      this.update(h,input,castLocked,dodgeBlocked);
      rise=Math.max(rise,this.stepRise);
      this.accumulator=Math.max(0,this.accumulator-h);
    }
    this.stepRise=rise;
    const a=Math.min(1,this.accumulator/h);
    if(this.traversal){
      const action=this.traversal;
      const t=clamp2((action.elapsed-h*(1-a))/action.duration,0,1);
      traversalBody(action,t,this.renderPos);
      this.renderTraversal={action,t};
      this.visualY=this.renderPos.y;
      return;
    }
    this.renderTraversal=null;
    this.renderPos.copy(this.previousPos).lerp(this.pos,a);
    if(this.mode==="walk"&&this.onGround&&!this.swimming){
      // Smooth the vertical presentation of ALL low steps, not just stairs.
      // Keep it bounded so landing and ledge departures cannot float.
      const target=this.renderPos.y,old=this.visualY??target;
      this.visualY=clamp2(target+(old-target)*Math.exp(-Math.max(0,dt)*23),target-.13,target+.13);
      this.renderPos.y=this.visualY;
    }else this.visualY=this.renderPos.y;
    // Interpolation cannot put the rendered actor under the newly reached
    // tread or terrain. Camera smoothing remains presentation-only.
    if(this.mode==="walk"){
      const ground=playerFloor(this.renderPos.x,this.renderPos.z,Math.max(this.previousPos.y,this.pos.y)+CONTACT_SKIN,0);
      this.renderPos.y=Math.max(this.renderPos.y,playerTerrain(this.renderPos.x,this.renderPos.z,Math.max(this.previousPos.y,this.pos.y)+CONTACT_SKIN,true),ground);
      this.visualY=this.renderPos.y;
    }
  }
  // look is applied once per frame; physics may run in several sub-steps
  look(input) {
    const { dx, dy } = input.consumeLook();
    this.yaw -= dx;
    this.pitch = clamp2(this.pitch - dy, -1.53, 1.53);
    this.manualLookThisFrame=Math.abs(dx)+Math.abs(dy)>1e-6;
    return this.manualLookThisFrame;
  }
  update(dt,input,castLocked=false,dodgeBlocked=false){
    if (this.mode === "fly") this.fly(dt, input);
    else this.walk(dt,input,castLocked,dodgeBlocked);
  }
  walk(dt,input,castLocked=false,dodgeBlocked=false){
    dt=clamp2(dt,0,.08);if(!dt)return;
    this.simTime+=dt;
    // A restored position or a changed terrain cell may start below the
    // surface. Terrain is solid; the downward-crossing test alone cannot
    // recover from an already invalid starting state.
    const terrainHere=playerTerrain(this.pos.x,this.pos.z,this.pos.y+CONTACT_SKIN,true);
    if(this.pos.y<terrainHere-CONTACT_SKIN){
      const safe=playerSafeSpawn(this.pos.x,this.pos.z,terrainHere);
      this.finishTraversal();
      this.pos.set(safe.x,safe.y,safe.z);this.vel.y=0;this.onGround=true;this.swimming=false;
      this.previousPos.copy(this.pos);
    }
    this.keyboardSteering=Boolean(input.keyboardSteering&&!this.traversal&&!this.swimming&&!this.slide);
    const locked=castLocked&&!this.traversal&&!this.swimming&&!this.slide;
    const mv=locked?neutralMove:this.keyboardSteering?input.groundMove():input.move();
    if(locked){
      if(this.keyboardSteering)this.skillAimTurn=(this.skillAimTurn??0)-input.groundMove().turn*2.4*dt;
      this.facingYaw??=input.independentHeading?this.heading:this.yaw;
    }else if(this.keyboardSteering){
      this.moveBasisYaw=null;
      // Third person owns actor heading independently of orbit; first person stays coupled.
      if(!input.independentHeading)this.facingYaw=this.yaw;
      this.facingYaw=(this.facingYaw??this.heading)-mv.turn*2.4*dt;
      if(!input.independentHeading)this.yaw=this.facingYaw;
    }else this.facingYaw=null;
    const movementYaw=this.keyboardSteering?this.facingYaw:this.traversal?this.yaw:(this.moveBasisYaw??this.yaw);
    const sy=Math.sin(movementYaw),cy=Math.cos(movementYaw);
    const dx=-sy*mv.y+cy*mv.x,dz=-cy*mv.y-sy*mv.x;
    {
      // Intent survives an action lock: the next attack or dodge reads it.
      const raw=locked?input.move():mv;
      if(raw.mag>.3){const ix=-sy*raw.y+cy*raw.x,iz=-cy*raw.y-sy*raw.x,il=Math.hypot(ix,iz)||1;this.intentDir={x:ix/il,z:iz/il};}
      else this.intentDir=null;
    }
    // A dodge pressed before a teleport or reset belongs to the old situation.
    const dodgePress=input.consumeDodge?.();
    if(dodgePress&&!(typeof dodgePress==="number"&&dodgePress<(this.teleportAt??-Infinity)))this.dodgeRequest=this.simTime+DODGE.buffer;
    if(this.dodge){
      this.dodge.t+=dt;
      if(this.dodge.t>=DODGE.duration||this.traversal||this.swimming){this.dodge=null;this.dodgeReadyAt=this.simTime+(this.devNoCooldown?0:DODGE.cooldown);}
    }
    if(!locked&&!dodgeBlocked&&(this.dodgeRequest??0)>this.simTime&&this.canDodge())this.startDodge();
    const jump=input.consumeJump();
    if(jump||mv.mag<=.24&&!this.traversal)this.traversalSearch=null;
    if(mv.mag<=.24){this.autoTraverseSuppressed=false;this.autoTraverseRetry=0;}
    if(this.traversal){
      this.grabIntentUntil=0;
      const {kind,surface}=this.traversal,climbing=kind==="latch"||kind==="climb";
      if(jump&&climbing)this.climbBoostUntil=this.simTime+CLIMB.duration+.32;
      const away=dx*surface.nx+dz*surface.nz,side=dx*surface.nz-dz*surface.nx;
      if(this.climbSide&&(mv.mag<.35||mv.x*this.climbSide.x+mv.y*this.climbSide.y<mv.mag*.87))this.climbSide=null;
      // Keep a held lateral command as the face curves out from the camera.
      if(climbing&&surface.meshId&&!this.climbSide&&Math.abs(side)>.35&&Math.abs(side)>Math.abs(away)&&Math.abs(away)<.20){
        this.climbSide={x:mv.x/mv.mag,y:mv.y/mv.mag,direction:Math.sign(side)};
      }
      const direction=this.climbSide?.direction??0;
      // Deliberate input away releases. A jump has priority through the next hold change.
      const boosting=this.traversal.boost&&this.traversal.elapsed<this.traversal.duration;
      const drop=climbing&&!direction&&!boosting&&this.climbBoostUntil<=this.simTime&&away>.65&&away>Math.abs(side);
      if(drop)this.autoTraverseSuppressed=true;
      this.advanceTraversal(dt,dx,dz,drop,direction);return;
    }
    this.climbBoostUntil=0;this.climbSide=null;
    // A jump press expresses a bounded grab intent, not a one-tick race.
    // Retry during the same jump/airborne approach. Tall vertical walls and
    // overhead ledges still require this explicit request.
    if((!jump&&this.onGround&&!this.slide)||mv.mag<=.24)this.grabIntentUntil=0;
    if(jump&&mv.mag>.24)this.grabIntentUntil=this.simTime+TRAVERSE_ENTRY.intentTime;
    if(this.grabIntentUntil>this.simTime&&mv.mag>.24){
      const action=traversalAttempt(this,"grab",dx/mv.mag,dz/mv.mag,null,()=>traversalStart(this,dx/mv.mag,dz/mv.mag));
      if(action&&(action.kind==="mantle"||!this.exhausted)){
        this.beginTraversal(action);
        return;
      }
    }
    const runRequested = input.run() && mv.mag > .1 && (!this.keyboardSteering || mv.y>0);
    this.running = runRequested && (this.swimming || !this.exhausted);
    const sp=(this.swimming?(this.running?3.6:2.6):this.running?PLAYER.run:PLAYER.walk)*(this.devMoveScale??1);
    const tx=dx*sp,tz=dz*sp;
    const blend=1-Math.exp(-dt*(this.swimming?4:this.onGround?12:2.5));
    if(this.slide&&!this.swimming){
      // Steep ground: input steers only across the fall line; the downhill
      // speed comes from gravity along the face, never from input.
      const {ux,uz,k}=this.slide,cx=-uz,cz=ux;
      let across=this.vel.x*cx+this.vel.z*cz,down=-(this.vel.x*ux+this.vel.z*uz);
      across+=(tx*cx+tz*cz-across)*blend;
      down=clamp2(down+PLAYER.gravity*SLIDE.accel*k/(1+k*k)*dt,0,SLIDE.max);
      this.vel.x=cx*across-ux*down;this.vel.z=cz*across-uz*down;
    }else if(this.dodge){
      const v=dodgeSpeed(this.dodge.t+dt/2);
      this.vel.x=this.dodge.ux*v;this.vel.z=this.dodge.uz*v;
    }else{
      this.vel.x+=(tx-this.vel.x)*blend;this.vel.z+=(tz-this.vel.z)*blend;
    }
    if(!this.dodge&&mv.mag<.02&&Math.hypot(this.vel.x,this.vel.z)<.025){this.vel.x=0;this.vel.z=0;}
    if(jump&&this.onGround&&!this.swimming){this.vel.y=PLAYER.jump;this.onGround=false;}
    const groundedSprint = this.running && this.onGround && !this.swimming;
    const oldX = this.pos.x, oldZ = this.pos.z, oldY = this.pos.y;
    this.stepRise=0;
    // Sweep a single vector, clipping it against every simultaneous contact.
    // No axis-wise movement or depenetration-derived velocity.
    const distance=Math.hypot(this.vel.x,this.vel.z)*dt;
    const count=Math.max(1,Math.ceil(distance/.09));
    this.solids=playerSweepColliders(this.pos.x,this.pos.z,PLAYER.radius+distance+.02);
    const ux=dx/(mv.mag||1),uz=dz/(mv.mag||1);
    let directedBlock=false;
    for(let i=0;i<count;i++)directedBlock=this.tryMove(this.vel.x*dt/count,this.vel.z*dt/count,ux,uz)||directedBlock;
    // Swim-to-land ledges reuse the existing validated mantle trajectory.
    if(this.swimming&&!this.autoTraverseSuppressed&&directedBlock&&mv.mag>.24&&this.simTime>=this.autoTraverseRetry){
      this.autoTraverseRetry=this.simTime+.12;
      const action=traversalAttempt(this,"swim-exit",ux,uz,null,()=>traversalStart(this,ux,uz,true));
      if(this.traversalSearch?.pending)this.autoTraverseRetry=this.simTime;
      if(action?.kind==="mantle"){this.beginTraversal(action);return;}
    }
    // Ordinary step/slope locomotion has priority over automatic traversal.
    if(!jump&&!this.swimming&&!this.dodge&&!this.autoTraverseSuppressed&&mv.mag>.24&&
       this.simTime>=this.autoTraverseRetry&&
       (directedBlock||this.slide&&ux*this.slide.ux+uz*this.slide.uz>=TRAVERSE_ENTRY.alignment)){
      this.autoTraverseRetry=this.simTime+.12;
      const airborne=!this.onGround&&!this.slide;
      const action=traversalAttempt(this,airborne?"air-contact":"auto",ux,uz,null,()=>traversalStart(this,ux,uz,!airborne));
      if(this.traversalSearch?.pending)this.autoTraverseRetry=this.simTime;
      if(action&&(action.kind==="mantle"||!this.exhausted)){
        this.beginTraversal(action);return;
      }
    }
    const x=this.pos.x,z=this.pos.z,feet=this.pos.y;
    const volume=swimWaterAt(x,feet,z),water=volume?.surfaceY??-Infinity;
    const bottom=volume?playerFloor(x,z,Math.max(feet+CONTACT_SKIN,Math.min(water-.01,feet+PLAYER.step)),PLAYER.radius,this.solids):-Infinity;
    const depth=volume?water-(Number.isFinite(bottom)?Math.max(volume.bottomY,bottom):volume.bottomY):0;
    if(!this.swimming&&depth>SWIM_IN&&feet<=water-FLOAT+(this.onGround?-.03:.05))this.swimming=true;
    if(this.swimming&&(!volume||depth<=SWIM_OUT)){
      this.swimming=false;
      const support=playerFloor(x,z,feet+CONTACT_SKIN,PLAYER.radius,this.solids);
      if(Number.isFinite(support)&&Math.abs(support-feet)<=CONTACT_SKIN&&!playerSteepGround(x,z,support)){
        this.onGround=true;this.vel.y=0;
      }
    }
    if(this.swimming){
      const target=water-FLOAT+Math.sin(this.simTime*2.1)*.025;
      this.vel.y+=((target-feet)*6-this.vel.y)*(1-Math.exp(-dt*8));
      if(jump)this.vel.y=2.2;
      const next=feet+this.vel.y*dt;
      if(next>feet)this.pos.y=playerCeiling(x,z,feet,next,this.solids);
      else{
        const support=playerFloor(x,z,feet+CONTACT_SKIN,PLAYER.radius,this.solids);
        const obstruction=WorldCollision?.meshDescent?.(x,z,feet,next,PLAYER.radius);
        this.pos.y=Math.max(next,support,obstruction?.limitY??-Infinity);
        if(this.pos.y>next||obstruction)this.vel.y=0;
      }
      if(this.pos.y<next-CONTACT_SKIN)this.vel.y=0;
      this.onGround=false;this.slide=null;
    }else{
      // Ground snapping is permitted only for a previously grounded actor.
      // In the air only actual downward crossing of a solid surface lands.
      const wasGround=this.onGround,wasSliding=this.slide;
      this.slide=null;
      if(!wasGround)this.vel.y=Math.max(-45,this.vel.y-PLAYER.gravity*dt);
      if(this.vel.y>0){
        const next=feet+this.vel.y*dt;
        this.pos.y=playerCeiling(x,z,feet,next,this.solids);
        if(this.pos.y<next-CONTACT_SKIN)this.vel.y=0;
        this.onGround=false;
      }else{
        const floor=playerFloor(x,z,feet+CONTACT_SKIN,PLAYER.radius,this.solids);
        // Ground steeper than 50 degrees neither holds the feet down a
        // cliff nor counts as a landing that can jump again.
        const steep=playerSteepGround(x,z,floor);
        const gap=feet-floor;
        const snap=wasGround&&!steep&&gap>=-CONTACT_SKIN&&gap<=PLAYER.step;
        const snapBlock=snap?WorldCollision?.meshDescent?.(x,z,feet,floor,PLAYER.radius):null;
        if(snap&&!(snapBlock&&snapBlock.limitY>floor+CONTACT_SKIN)){
          this.pos.y=floor;this.vel.y=0;this.onGround=true;
        }else{
          if(wasGround)this.vel.y=-PLAYER.gravity*dt;
          const next=feet+this.vel.y*dt;
          const obstruction=WorldCollision?.meshDescent?.(x,z,feet,next,PLAYER.radius);
          if(obstruction&&obstruction.limitY>floor+CONTACT_SKIN){
            // A blocking-only face arrests descent but does not grant a
            // walkable grounded state, jump permission, or slope support.
            this.pos.y=obstruction.limitY;this.vel.y=0;this.onGround=false;
          }else if(Number.isFinite(floor)&&next<=floor&&floor<=feet+CONTACT_SKIN){
            if(!wasGround&&!wasSliding&&this.vel.y<-4)this.landImpact=Math.min(1,-this.vel.y/16);
            this.pos.y=floor;
            if(steep){
              // Follow the face downhill; uphill velocity is removed.
              const up=this.vel.x*steep.ux+this.vel.z*steep.uz;
              if(up>0){this.vel.x-=up*steep.ux;this.vel.z-=up*steep.uz;}
              this.vel.y=Math.max(-45,(this.vel.x*steep.ux+this.vel.z*steep.uz)*steep.k);
              this.slide=steep;this.onGround=false;
            }else{this.vel.y=0;this.onGround=true;}
          }else{this.pos.y=next;this.onGround=false;}
        }
      }
    }
    this.solids=null;
    const sprinted = groundedSprint && !this.swimming &&
      Math.hypot(this.pos.x - oldX, this.pos.z - oldZ) > .1 * dt;
    this.updateStamina(dt, sprinted);
    if(this.onGround)this.stepRise=Math.max(0,this.pos.y-oldY);
    // Facing follows the actual continuous motion, not competing key axes.
    const speed=Math.hypot(this.vel.x,this.vel.z);
    if(speed>.12)this.moveHeading=Math.atan2(this.vel.x,this.vel.z);
    else if(mv.mag<.05)this.moveHeading=null;
    if(input.independentHeading===false)this.heading=this.yaw;
    else if(!locked&&this.keyboardSteering&&Number.isFinite(this.facingYaw))this.heading=this.facingYaw;
    else if(!locked&&speed>.12)this.heading=Math.atan2(-this.vel.x,-this.vel.z);
  }
  beginTraversal(action) {
    this.traversal=action;
    this.grabIntentUntil=0;
    this.vel.set(0,0,0);
    this.running=this.onGround=this.swimming=false;
    this.slide=null;
    this.stepRise=0;
    this.solids=null;
  }
  finishTraversal() {
    this.traversal=this.traversalSearch=this.climbSide=null;
    this.climbBoostUntil=0;
  }
  advanceTraversal(dt,dx,dz,drop,sideDirection=0) {
    const action=this.traversal,climbing=action.kind==="latch"||action.kind==="climb";
    const {surface}=action;
    if(!traversalAnchorsActive(action)){this.finishTraversal();this.vel.set(0,-.25,0);return;}
    if(climbing)this.updateStamina(dt,true,CLIMB.drain);
    if(drop||(climbing&&this.exhausted)){
      this.finishTraversal();
      this.vel.set(surface.nx*.9,-.25,surface.nz*.9);
      return;
    }
    action.elapsed=Math.min(action.duration,action.elapsed+dt);
    const progress=action.elapsed/action.duration;
    const probe=traversalBody(action,progress,this.traverseProbe);
    if(!traversalClear(probe,this.nearby)){
      this.finishTraversal();
      this.vel.set(0,-.25,0);
      return;
    }
    this.pos.copy(probe);
    if(progress<1)return;
    if(climbing){
      // Into the face climbs up; along it moves sideways.
      const up=-(dx*surface.nx+dz*surface.nz),side=dx*surface.nz-dz*surface.nx;
      if(this.climbBoostUntil>this.simTime&&this.stamina>CLIMB.boostCost+CLIMB.boostDuration*CLIMB.drain){
        const next=traversalAttempt(this,"boost",-surface.nx,-surface.nz,action,()=>traversalNext(this,action,true));
        if(next){
          this.climbBoostUntil=0;
          this.updateStamina(1,true,CLIMB.boostCost);
          if(next.kind==="climb"){next.duration=CLIMB.boostDuration;next.boost=true;}
          this.traversal=next;
          return;
        }
        if(this.traversalSearch?.pending)return;
        this.climbBoostUntil=0;
      }
      // Resolve a diagonal as one contact step, not alternating axis commands.
      // Quantize the angle for a stable search key while a touch stick jitters.
      // Gentle input away descends; a deliberate strong backward input
      // still releases the grip. Side-dominant input can descend diagonally.
      const vertical=Math.abs(up)>.20?up:0;
      const verticalStep=()=>vertical>0?traversalNext(this,action):
        traversalSideStep(this,action,0,0,-CLIMB.rise);
      if(!sideDirection&&vertical&&Math.abs(side)>.20){
        const angle=Math.round(Math.atan2(Math.abs(side),Math.abs(vertical))*12/Math.PI)*Math.PI/12;
        const dir=Math.sign(side),stride=CLIMB.side*Math.sin(angle),rise=Math.sign(vertical)*CLIMB.rise*Math.cos(angle);
        this.traversal=traversalAttempt(this,"diagonal",dir,Math.sign(vertical)*angle,action,()=>{
          for(const scale of [1,.65,.4]){
            const step=traversalSideStep(this,action,dir,stride*scale,rise*scale);
            if(step)return step;
          }
          // A blocked diagonal may still have a legal dominant-axis step.
          const lateral=()=>traversalSide(this,action,dir);
          return angle>Math.PI/4?lateral()??verticalStep():verticalStep()??lateral();
        })??action;
        return;
      }
      const direction=sideDirection||(Math.abs(side)>.35&&Math.abs(side)>up?Math.sign(side):0);
      if(direction)this.traversal=traversalAttempt(this,"side",direction,0,action,()=>traversalSide(this,action,direction))??action;
      else if(vertical)this.traversal=traversalAttempt(this,vertical>0?"up":"down",0,0,action,verticalStep)??action;
      else this.traversalSearch=null;
      return;
    }
    this.finishTraversal();
    if(!traversalLandingValid(action)){this.onGround=false;this.vel.set(0,-.25,0);return;}
    this.onGround=true;
    this.previousPos.copy(this.pos);
    this.visualY=this.pos.y;
    this.moveHeading=Math.atan2(-surface.nx,-surface.nz);
    this.heading=Math.atan2(surface.nx,surface.nz);
  }
  updateStamina(dt, sprinted, drain = STAMINA.drain) {
    if (sprinted) {
      this.stats.drainStamina(drain * dt);
      if (this.stamina <= 1e-7) {
        this.stamina = 0;
        this.exhausted = true;
        this.running = false;
      }
      return;
    }
    if (this.stamina === this.maxStamina) return;
    this.stats.tick(dt,{only:'stamina'});
    if (this.stamina >= STAMINA.restart) this.exhausted = false;
  }
  candidate(dx,dz){
    const p=this.pos,x=clamp2(p.x+dx,-BOUND,BOUND),z=clamp2(p.z+dz,-BOUND,BOUND);
    const exitFloor=this.swimming?swimExitSupport(x,z,p.y,this.solids):null;
    const maxRise=(this.onGround&&!this.swimming||exitFloor!==null)?PLAYER.step:0;
    const limit=p.y+maxRise+CONTACT_SKIN,terrain=playerTerrain(x,z,limit);
    let floor=playerFloor(x,z,limit,PLAYER.radius,this.solids);
    const sideHits=WorldCollision?.surfaceBoundarySweep?.(p.x,p.z,p.y,x-p.x,z-p.z,PLAYER.radius,PLAYER.body,{grounded:maxRise>0,floor})??[];
    if(sideHits.length)return {contacts:sideHits};
    if(terrain>limit){
      const len=Math.hypot(dx,dz),ex=.07;
      let nx=playerTerrain(x-ex,z)-playerTerrain(x+ex,z),nz=playerTerrain(x,z-ex)-playerTerrain(x,z+ex),n=Math.hypot(nx,nz);
      if(n<1e-6){nx=-dx;nz=-dz;n=len||1;}
      return {contacts:[{nx:nx/n,nz:nz/n,depth:terrain-limit}]};
    }
    let y=p.y;
    // Apply rise before the horizontal collision query. Check overhead at
    // the origin too; a low ceiling can veto an otherwise climbable step.
    if(maxRise>0&&floor>y+CONTACT_SKIN){
      const rise=floor-y;
      const meshGrade=WorldCollision?.meshSlope?.(x,z,floor,50*Math.PI/180);
      if(meshGrade&&dx*meshGrade.ux+dz*meshGrade.uz>1e-8)return {contacts:[{nx:-meshGrade.ux,nz:-meshGrade.uz,depth:rise}]};
      const atStair=stairSurface(x,z,0,true)!==null;
      const currentTerrain=playerTerrain(p.x,p.z,p.y+CONTACT_SKIN);
      if(!atStair&&Math.abs(floor-terrain)<CONTACT_SKIN&&Math.abs(p.y-currentTerrain)<.04){
        // Uphill admission and landing must agree on the actual geometric
        // grade. A shallow directional rise can hide a steep diagonal face.
        const roof=Math.max(roofHeight(x,z),roofOverhangTop(x,z,floor));
        const exact=Math.abs(floor-roof)<=CONTACT_SKIN?undefined:WorldCollision?.groundSlope?.(x,z,floor,50*Math.PI/180);
        if(exact&&dx*exact.ux+dz*exact.uz>1e-8)return {contacts:[{nx:-exact.ux,nz:-exact.uz,depth:rise}]};
        // Preserve discontinuity/legacy rejection across unresolved seams,
        // including a flat destination separated by an abrupt height change.
        if(rise>Math.hypot(dx,dz)*Math.tan(50*Math.PI/180)+1e-5){
          // A steep continuous slope is not an auto-step. The threshold is
          // independent of speed and dt; keep the contour/tangential component.
          const e=.035,gx=playerTerrain(x-e,z)-playerTerrain(x+e,z),gz=playerTerrain(x,z-e)-playerTerrain(x,z+e),n=Math.hypot(gx,gz);
          const len=Math.hypot(dx,dz)||1,nx=n>1e-6?gx/n:-dx/len,nz=n>1e-6?gz/n:-dz/len;
          return {contacts:[{nx,nz,depth:rise}]};
        }
      }
      if(playerCeiling(p.x,p.z,y,floor,this.solids)<floor-CONTACT_SKIN)return {contacts:[{nx:-dx/(Math.hypot(dx,dz)||1),nz:-dz/(Math.hypot(dx,dz)||1),depth:rise}]};
      y=floor;
    }
    const contacts=playerContacts(x,z,y,this.nearby,PLAYER.radius,this.solids,p);
    // Existing overlap may only decrease. This permits walking away from a
    // moving NPC or a bad save position without adding energy to the player.
    if(contacts.length){
      const prior=playerContacts(p.x,p.z,y,this.nearby,PLAYER.radius,this.solids);
      const unresolved=contacts.filter(c=>!prior.some(q=>c.collider===q.collider&&c.depth<q.depth-1e-5));
      if(unresolved.length)return {contacts:unresolved};
    }
    // Even when endpoint overlap is clear, a grazing corner may have been
    // crossed. Use the same continuous narrow phase for registered statics
    // and the active resident snapshots supplied to the endpoint solver.
    const swept=WorldCollision?.staticSweep?.(p.x,p.z,y,x-p.x,z-p.z,this.solids,PLAYER.radius,PLAYER.body,this.nearby)??[];
    if(swept.length)return {contacts:swept};
    return {x,z,y,contacts:[]};
  }
  blocked(x,z){return this.candidate(x-this.pos.x,z-this.pos.z).contacts.length>0;}
  tryMove(dx,dz,ux=0,uz=0){
    if(Math.hypot(dx,dz)<1e-8)return false;
    let mx=dx,mz=dz,directedBlock=false;
    for(let pass=0;pass<4;pass++){
      if(Math.hypot(mx,mz)<1e-7)break;
      const c=this.candidate(mx,mz);
      if(!c.contacts.length){
        this.pos.set(c.x,c.y,c.z);return directedBlock;
      }
      // Advance up to the first contact, then project the remainder onto
      // all contact planes. The projection cannot increase speed.
      let lo=0,hi=1;
      for(let j=0;j<7;j++){
        const mid=(lo+hi)*.5;
        if(this.candidate(mx*mid,mz*mid).contacts.length)hi=mid;else lo=mid;
      }
      // Resolve the earliest blocked probe, not the attempted endpoint.
      // On a rounded corner the endpoint normal can already point into a
      // different face and repeatedly remove the usable tangential velocity.
      const hit=this.candidate(mx*hi,mz*hi);
      directedBlock||=hit.contacts.some(q=>-(ux*q.nx+uz*q.nz)>=TRAVERSE_ENTRY.alignment);
      if(lo>1e-4){
        const ok=this.candidate(mx*lo,mz*lo);
        if(!ok.contacts.length)this.pos.set(ok.x,ok.y,ok.z);
      }
      mx*=1-lo;mz*=1-lo;
      const before=Math.hypot(mx,mz);
      for(let k=0;k<2;k++)for(const q of hit.contacts){
        const d=mx*q.nx+mz*q.nz;if(d<0){mx-=d*q.nx;mz-=d*q.nz;}
        const v=this.vel.x*q.nx+this.vel.z*q.nz;
        if(v<0){this.vel.x-=v*q.nx;this.vel.z-=v*q.nz;}
      }
      if(Math.hypot(mx,mz)>=before-1e-7)break;
    }
    return directedBlock;
  }
  fly(dt, input) {
    const mv = input.move(), u = input.vertical();
    const agl = Math.max(0, this.pos.y - sample(this.pos.x, this.pos.z));
    const speed = (9 + agl * 0.55) * (input.run() ? 3 : 1);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const tx = (-sy * cp * mv.y + cy * mv.x) * speed, ty = (sp * mv.y + u) * speed, tz = (-cy * cp * mv.y - sy * mv.x) * speed;
    const a = 1 - Math.exp(-dt * 5);
    this.vel.x += (tx - this.vel.x) * a;
    this.vel.y += (ty - this.vel.y) * a;
    this.vel.z += (tz - this.vel.z) * a;
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = clamp2(this.pos.x, -4e3, 4e3);
    this.pos.z = clamp2(this.pos.z, -4e3, 4e3);
    this.pos.y = clamp2(this.pos.y, Math.max(CFG.seaLevel + 1, sample(this.pos.x, this.pos.z) + 1.4), 1500);
    input.consumeJump();
  }
  setMode(m) {
    if(m===this.mode)return;
    this.mode = m;
    this.vel.set(0, 0, 0);
    this.landImpact = 0;
    this.running = false;
    this.swimming = false;
    this.wish.set(0,0);
    this.stepRise=0;
    if (m === "walk") {
      const floor=playerFloor(this.pos.x,this.pos.z,this.pos.y+PLAYER.step,0);
      const safe=playerSafeSpawn(this.pos.x,this.pos.z,Number.isFinite(floor)?floor:null);
      this.pos.set(safe.x,safe.y,safe.z);
      this.onGround = true;
      this.swimming = false;
    } else {this.pos.y += PLAYER.height;this.onGround=false;}
    this.traversalSearch=null;this.traversalBudget=null;this.traversal=this.renderTraversal=this.slide=null;this.grabIntentUntil=0;this.climbBoostUntil=0;this.climbSide=null;this.autoTraverseRetry=0;this.autoTraverseSuppressed=false;
    this.moveHeading=null;this.moveBasisYaw=null;this.facingYaw=null;this.keyboardSteering=false;this.resetInterpolation();this.teleportId++;this.dodge=null;this.dodgeRequest=0;this.intentDir=null;this.teleportAt=performance.now();
  }
};
// Third-person recentering is an input-segment operation. Freeze the movement
// basis while auto-turning so holding back/side does not steer in a circle.
// Assisted orbit for the third-person camera. Movement is always relative to
// the camera (stick and keys alike, on land and in water). While moving, the
// orbit eases behind the direction of travel; in combat it instead keeps the
// current target in view. Any manual look suspends both for a short while.
var MovementCameraFollow = class {
  constructor(){this.lookHold=0;this.swimPitch=false;this.reset();}
  reset(p){
    if(p)p.moveBasisYaw=null;
    this.teleportId=p?.teleportId??null;this.inputAngle=null;
  }
  prepare(p,input,manualLook,enabled){
    if(this.teleportId!==p.teleportId){this.reset(p);this.lookHold=0;}
    const looking=Boolean(manualLook||input.isLooking?.());
    if(looking){this.lookHold=CAMERA_ASSIST.lookHold;this.swimPitch=false;}
    if(!enabled||p.mode!=="walk"||p.traversal||p.slide){this.reset(p);return;}
    const mv=input.move();
    if(mv.mag<.18){this.reset(p);return;}
    const angle=Math.atan2(mv.x,mv.y);
    const difference=this.inputAngle===null?Infinity:Math.abs(Math.atan2(Math.sin(angle-this.inputAngle),Math.cos(angle-this.inputAngle)));
    // A held direction keeps one world basis while the orbit turns, so the
    // character does not curve; a new direction or a manual look re-bases it.
    if(difference>Math.PI/6||looking){this.inputAngle=angle;p.moveBasisYaw=p.yaw;}
    p.moveBasisYaw??=p.yaw;
  }
  update(dt,p,{target=null,locked=false,enabled=true}={}){
    const frame=Math.max(0,Math.min(dt,.05));
    this.lookHold=Math.max(0,this.lookHold-frame);
    if(!enabled||p.mode!=="walk"||p.traversal||p.slide||this.lookHold>0)return;
    const speed=Math.hypot(p.vel.x,p.vel.z);
    let rate=0;
    if(target){
      const dx=target.x-p.pos.x,dz=target.z-p.pos.z;
      if(!locked&&Math.hypot(dx,dz)>CAMERA_ASSIST.framingMin)rate=framingYawRate(p.yaw,yawToward(dx,dz));
    }else if(this.inputAngle!==null&&(p.onGround||p.swimming)&&!p.dodge){
      // A brief step back keeps the view; only a sustained retreat recenters.
      const moveYaw=yawToward(p.vel.x,p.vel.z),away=Math.cos(moveYaw-p.yaw)<-.2&&speed>.35;
      this.backTime=away?(this.backTime??0)+frame:0;
      rate=followYawRate(p.yaw,moveYaw,speed,{backRate:this.backTime>CAMERA_ASSIST.retreatDelay?1:0});
    }else this.backTime=0;
    if(rate)p.yaw+=rate*frame;
    // Water: a flatter view shows where the swimmer is heading. The previous
    // land framing returns after leaving the water.
    if(p.swimming&&speed>.35){this.swimPitch=true;p.pitch+=(CAMERA_ASSIST.swimPitch-p.pitch)*(1-Math.exp(-2.4*frame));}
    else if(!p.swimming&&this.swimPitch){
      p.pitch+=(CAMERA_ASSIST.landPitch-p.pitch)*(1-Math.exp(-3*frame));
      if(Math.abs(p.pitch-CAMERA_ASSIST.landPitch)<.01)this.swimPitch=false;
    }
  }
};
var CAMERA_ASSIST=Object.freeze({lookHold:1.4,retreatDelay:.7,framingMin:1.4,framingRange:13,engageRange:16,memory:6,swimPitch:-.20,landPitch:-.40});
// Combat framing starts when the player has fought recently (attacked, cast
// or was hit) with a hostile still around. Walking past a hostile or a
// practice dummy does not pull the camera.
function createCombatCameraTarget(){
  let quiet=Infinity,health=null,teleportId=null;
  return (resolver,player,combat,dt)=>{
    // A teleport or reset starts a new situation, not a continuing fight.
    if(player.teleportId!==teleportId){teleportId=player.teleportId;quiet=Infinity;health=null;}
    const hp=player.stats?.current?.('health');
    const hit=Number.isFinite(hp)&&Number.isFinite(health)&&hp<health-1e-6;health=hp;
    const acting=!!(combat?.castLocked||combat?.swing||combat?.reaction);
    quiet=acting||hit?0:quiet+Math.max(0,dt);
    if(quiet>CAMERA_ASSIST.memory||!resolver?.nearby||player.mode!=="walk")return {engaged:false,target:null};
    const near=resolver.nearby('player',player.pos,CAMERA_ASSIST.engageRange);
    if(!near.length)return {engaged:false,target:null};
    const preferred=resolver.preferred?.('player');
    const target=near.find(e=>e.id===preferred&&e.distance<=CAMERA_ASSIST.framingRange)??(near[0].distance<=CAMERA_ASSIST.framingRange?near[0]:null);
    return {engaged:true,target};
  };
}
// Follow a committed action's visible heading, including authored pelvis yaw.
// Keep the orbit independent of manual look and the next stage's aim.
var CombatCameraFollow = class {
  constructor(){this.reset();}
  reset(){this.teleportId=null;this.token=null;this.blocked=false;this.turning=false;this.target=null;this.poseToken=null;this.poseYaw=null;}
  update(dt,p,token,target,manual,enabled){
    if(this.teleportId!==p.teleportId){this.reset();this.teleportId=p.teleportId;}
    if(token==null){this.token=null;this.blocked=false;this.turning=false;this.target=null;return;}
    if(this.token!==token){this.token=token;this.blocked=false;this.turning=false;this.target=null;}
    if(!enabled||manual){this.blocked=true;this.turning=false;this.target=null;return;}
    if(this.blocked||!Number.isFinite(target))return;
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const reference=this.turning&&Number.isFinite(this.target)?this.target:p.yaw;
    this.target=reference+wrap(target-reference);
    const error=this.target-p.yaw;
    const gap=Math.abs(error),start=2*Math.PI/3,stop=20*Math.PI/180;
    if(!this.turning&&gap+1e-9>=start)this.turning=true;
    if(!this.turning)return;
    if(gap<=stop+.005){this.turning=false;this.target=null;return;}
    const frame=Math.max(0,Math.min(dt,.05));
    const step=Math.sign(error)*Math.min(gap-stop,(gap-stop)*(1-Math.exp(-4*frame)),2.8*frame);
    p.yaw+=step;
    p.combatOrbitYaw=(p.combatOrbitYaw??0)+step;
  }
};
var CameraRig = class {
  constructor(camera) {
    this.cam = camera;
    this.baseFov = this.fov = camera.fov;
    this.motion = 1;
    this.mode = null;
    this.lastTeleport = -1;
    this.dipV = 0;
  }
  setBaseFov(fov2) {
    this.baseFov = fov2;
  }
  // Third-person framing state: wider and higher in combat, flatter in water.
  updateView(dt,engaged,swimming,hold=false){
    // A committed action keeps its framing; the change happens between actions.
    if(hold&&this.view)return this.view;
    const k=x=>1-Math.exp(-Math.max(0,dt)*x);
    this.combatView=(this.combatView??0)+((engaged?1:0)-(this.combatView??0))*k(engaged?2.6:1.2);
    this.swimView=(this.swimView??0)+((swimming?1:0)-(this.swimView??0))*k(3);
    this.view=blendView(this.combatView,this.swimView);
    return this.view;
  }
  reset(p) {
    this.mode = p.mode;
    this.lastTeleport = p.teleportId;
    this.yaw = p.yaw;
    this.pitch = p.pitch;
    this.turnRate = 0;
    this.feetY = p.pos.y;
    this.speed = Math.hypot(p.vel.x, p.vel.z);
    this.phase = this.breath = this.gait = this.runBlend = 0;
    this.roll = this.lean = this.strafe = this.dip = this.dipV = 0;
    this.fov = this.baseFov;
  }
  update(dt,p,worldRay=maktwoWorldRay,third=false) {
    const cam = this.cam;
    const cut = this.mode !== p.mode || this.lastTeleport !== p.teleportId;
    if (cut) this.reset(p);
    const previousYaw = this.yaw;
    const deltaYaw = p.yaw - previousYaw;
    const lookDecay = Math.exp(-dt * (p.mode === "fly" ? 32 : 42));
    this.yaw = p.yaw - clamp2(deltaYaw * lookDecay, -0.032, 0.032);
    this.pitch = p.pitch - clamp2((p.pitch - this.pitch) * lookDecay, -0.025, 0.025);
    const turnTarget = clamp2((this.yaw - previousYaw) / Math.max(dt, 1e-3), -5, 5);
    this.turnRate += (turnTarget - this.turnRate) * (1 - Math.exp(-dt * 14));
    const sinYaw = Math.sin(this.yaw), cosYaw = Math.cos(this.yaw);
    const strafeTarget = clamp2((p.vel.x * cosYaw - p.vel.z * sinYaw) / PLAYER.run, -1, 1);
    this.strafe += (strafeTarget - this.strafe) * (1 - Math.exp(-dt * 12));
    const strafe = this.strafe;
    const turnBank = clamp2(-this.turnRate * 7e-3, -0.03, 0.03);
    const motion = this.motion;
    if (p.mode === "fly") {
      this.roll += (turnBank - strafe * 0.037 - this.roll) * (1 - Math.exp(-dt * 7));
      cam.position.copy(p.renderPos??p.pos);
      cam.rotation.set(this.pitch, this.yaw, this.roll * motion);
      this.setFov(dt, this.baseFov);
      return;
    }
    this.dipV=Math.max(-2.5,this.dipV-p.landImpact*2.1);
    p.landImpact=0;
    const spring=11,decay=Math.exp(-spring*dt),term=this.dipV+spring*this.dip;
    this.dip=(this.dip+term*dt)*decay;
    this.dipV=(this.dipV-spring*term*dt)*decay;
    const position=p.renderPos??p.pos;
    this.feetY=position.y;
    if(third){
      // Also the safe eye anchor if the third-person boom has no room.
      cam.position.set(position.x,position.y+PLAYER.height,position.z);
      shiftCameraWithinWorld(cam,-sinYaw*.06,this.thirdDip,-cosYaw*.06,worldRay);
      cam.rotation.set(this.pitch,this.yaw,0,'YXZ');
      this.setFov(dt,this.baseFov+(this.view?.fov??0));
      return;
    }
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const acceleration = clamp2((speed - this.speed) * 2.2, -1, 1);
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 10));
    this.lean += (acceleration * 0.023 - this.lean) * (1 - Math.exp(-dt * 9));
    this.runBlend += ((p.running && p.onGround ? 1 : 0) - this.runBlend) * (1 - Math.exp(-dt * 6));
    const grounded = p.onGround && !p.swimming;
    const gaitTarget = grounded ? clamp2((speed - 0.16) / 2.8, 0, 1) : 0;
    this.gait += (gaitTarget - this.gait) * (1 - Math.exp(-dt * (grounded ? 11 : 18)));
    if (grounded) {
      const strideLength = clamp2(0.9 + 0.55 * this.speed, 1.2, 3.8);
      this.phase = (this.phase + this.speed * dt * (2 * Math.PI / strideLength)) % (2 * Math.PI);
    }
    this.breath = (this.breath + dt * (p.swimming ? 3.1 : 1.85)) % (2 * Math.PI);
    const side = Math.sin(this.phase);
    const footfall = -0.84 * Math.cos(2 * this.phase) - 0.16 * Math.cos(4 * this.phase);
    const breath = Math.sin(this.breath) * (1 - this.gait);
    const bob = footfall * (0.024 + 0.022 * this.runBlend) * this.gait + breath * (p.swimming ? 0.013 : 4e-3);
    const sway = side * (0.018 + 0.013 * this.runBlend) * this.gait - strafe * 0.02;
    const nod = Math.sin(2 * this.phase + 0.6) * (8e-3 + 9e-3 * this.runBlend) * this.gait;
    const rollTarget = turnBank - strafe * 0.024 + side * (0.012 + 9e-3 * this.runBlend) * this.gait;
    this.roll += (rollTarget - this.roll) * (1 - Math.exp(-dt * 10));
    cam.position.set(position.x,position.y+PLAYER.height,position.z);
    const forward = 0.06 + this.lean * 0.48 * motion;
    shiftCameraWithinWorld(
      cam,
      cosYaw * sway * motion - sinYaw * forward,
      (bob + this.dip) * motion,
      -sinYaw * sway * motion - cosYaw * forward,
      worldRay
    );
    cam.rotation.set(
      clamp2(this.pitch + (nod - this.lean + this.dip * 0.28) * motion, -1.55, 1.55),
      this.yaw,
      this.roll * motion
    );
    this.setFov(dt, this.baseFov + this.runBlend * 2.4 * motion);
  }
  get thirdDip(){return clamp2(this.dip*this.motion*.55,-.065,.024);}
  setFov(dt, target) {
    this.fov += (target - this.fov) * (1 - Math.exp(-dt * 6));
    if (Math.abs(this.cam.fov - this.fov) > 0.015) {
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }
  }
};
var KEY = "sernbeld.save.v1";
// Fresh saves start with the smallest purse that still buys one common material at vendor retail (2 x value 1).
// Legacy saves keep their silver; money beyond this comes from selling gathered goods or, later, quest credit.
const START_SILVER = 2;
var fresh = () => ({
  v: 1,
  pos: null,
  yaw: 0,
  inv: {},
  uniqueItems: [],
  nextItemSerial: 1,
  customSkills: [],
  mastery: {physicalControl: 0, magicControl: 0},
  vitals: {stamina: 30},
  waypoints: [],
  picked: {},
  playtime: 0,
  met: {},
  clock: { day: 1, hour: 8 },
  money: START_SILVER,
  guild: { registered: false, merit: 0, done: 0 },
  requests: [],
  board: null,
  rival: { done: 2, day: 1 },
  settings: { motion: 1, graphics: graphicsKey(null) },
  intro: false
});
var Save = {
  data: fresh(),
  load() {
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        const d = JSON.parse(s);
        if (d.v === 1) this.data = { ...fresh(), ...d, settings: {...fresh().settings, ...d.settings} };
      }
    } catch {
    }
    return this.data;
  },
  write() {
    try {
      this.beforeWrite?.();
      localStorage.setItem(KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  },
  reset() {
    this.data = fresh();
    residentActivityCache.clear();
    try {
      localStorage.removeItem(KEY);
    } catch {
    }
  }
};
var Wallet = {
  get() { return Inventory.balance(); },
  add(n) { return Inventory.credit(n); },
  spend(n) { return Inventory.spend(n); }
};
var GameEvents = createGameEvents();
var WorldEntities = createEntityRegistry();
var Inventory = createItemRuntime(Save, () => ITEMS, GameEvents);
var SkillLibrary = createSkillLibrary(Save, GameEvents);
var WorldRegions = createRegionLifecycle({registry: WorldEntities, save: Save, events: GameEvents});
GameEvents.on('region.suspended',({region})=>{WorldCollision?.suspendRegion(region);worldPlacementRegionVisibility(region,false);});
GameEvents.on('region.activated',({region})=>{WorldCollision?.resumeRegion(region);worldPlacementRegionVisibility(region,true);});
GameEvents.on('region.unmounted',({region})=>{disposeWorldPlacements(region);WorldCollision?.removeRegion(region);});
var NpcState = createNpcStateStore(Save);
Save.beforeWrite = () => WorldRegions.checkpointActive();
var DISCOVER_R = 7;
var REACH = 2.6;
var Explore = class {
  constructor({ region, player, gatherables, waypoints, ui, teleport }) {
    Object.assign(this, { region, player, gatherables, waypoints, ui, teleport });
    for (const n of Save.data.waypoints) waypoints.userData.setOn(n, true);
    this.candidate = null;
    this.providers = [];
  }
  update() {
    if (!WorldRegions.isActive(this.region.id)) { this.candidate = null; this.ui.setPrompt(null); return; }
    const p = this.player.pos;
    for (const w of this.region.waypoints) {
      if (Save.data.waypoints.includes(w.name)) continue;
      if ((w.x - p.x) ** 2 + (w.z - p.z) ** 2 < DISCOVER_R ** 2 && Math.abs(p.y - this.waypoints.userData.list.find((v) => v.name === w.name).y) < 6) {
        Save.data.waypoints.push(w.name);
        this.waypoints.userData.setOn(w.name, true);
        this.ui.discover(w.name);
        Save.write();
      }
    }
    let c = null;
    if (this.player.mode === "walk" && !this.player.swimming) {
      const n = this.gatherables.pick(p.x, p.z, REACH);
      if (n) c = { dist: Math.hypot(n.x - p.x, n.z - p.z), kind: "item", itemId: GATHER[n.type].item, verb: "\uC90D\uAE30", label: this.itemName(n), act: () => this.gather(n) };
      else {
        const w = this.waypoints.userData.list.find((v) => v.on && (v.x - p.x) ** 2 + (v.z - p.z) ** 2 < 9);
        if (w) c = { dist: 3, kind: "waypoint", verb: "\uC774\uB3D9\uD558\uAE30", label: w.name, act: () => this.ui.onWaypoint?.(w.name) };
      }
      for (const prov of this.providers) {
        const o = prov(this.player);
        if (o && (!c || o.dist < c.dist + 0.6)) c = o;
      }
    }
    this.candidate = c;
    this.ui.setPrompt(c);
  }
  interact() {
    if (WorldRegions.isActive(this.region.id) && !this.ui.dialogueOpen?.()) this.candidate?.act();
  }
  itemName(n) {
    return this.ui.itemName(GATHER[n.type].item);
  }
  gather(n) {
    const now=this.gatherables.nowFor(n);
    if (!isAvailable(n, Save.data.picked,now)) return;
    const def = GATHER[n.type], item=ITEMS[def.item];
    const min=item.yieldMin??(n.type.startsWith("flower")?2:1),max=item.yieldMax??min;
    const amount=min+Math.floor(Math.random()*(max-min+1)),quality=Math.floor(Math.random()*101);
    const result=Inventory.gather(n.id,def.item,amount,quality,now,def.respawn*1000);
    if(!result.ok)return;
    const total=result.total;
    this.gatherables.refresh();
    this.ui.pickup(def.item, amount, total);
    GameEvents.emit('world.gathered', {nodeId: n.id, itemId: def.item, quantity: amount});
  }
  travelTo(name) {
    const w = this.waypoints.userData.list.find((v) => v.name === name);
    if (!w) return;
    this.teleport({ x: w.x + 3, z: w.z + 3, lookAt: [w.x, w.z] });
  }
};
var $ = (id) => document.getElementById(id);
var Hud = class {
  constructor() {
    this.el = { perf: $("perf"), fps: $("fps"), tris: $("tris"), calls: $("calls"), pos: $("pos"), hint: $("hint"), jump: $("jump"), stick: $("stick") };
    this.el.perf.addEventListener("click", () => this.el.perf.classList.toggle("min"));
    if (IS_MOBILE) this.el.jump.hidden = false;
    this.frames = 0;
    this.acc = 0;
  }
  progress(p, text) {
    $("loadBar").style.width = Math.round(p * 100) + "%";
    if (text) $("loadText").textContent = text;
  }
  ready(region) {
    $("loading").classList.add("done");
    $("toastTitle").textContent = region.name;
    $("toastSub").textContent = region.subtitle;
    const t = $("toast");
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 3800);
    this.el.hint.textContent = IS_MOBILE ? "\uC67C\uCABD\uC744 \uB04C\uC5B4 \uAC77\uAE30, \uC624\uB978\uCABD\uC744 \uB04C\uC5B4 \uB458\uB7EC\uBCF4\uAE30. \uBC18\uC9DD\uC774\uB294 \uAC83\uC740 \uC8FC\uC6B8 \uC218 \uC788\uC5B4\uC694" : "\uB4DC\uB798\uADF8\uB85C \uB458\uB7EC\uBCF4\uAE30 \xB7 \uD074\uB9AD \uACF5\uACA9 \xB7 WASD \uAC77\uAE30 \xB7 Shift \uD68C\uD53C\xB7\uB2EC\uB9AC\uAE30 \xB7 Space \uC810\uD504 \xB7 E \uC0C1\uD638\uC791\uC6A9 \xB7 I \uAC00\uBC29 \xB7 M \uC774\uB3D9";
    this.hintTimer = setTimeout(() => this.hideHint(), 8e3);
  }
  hideHint() {
    clearTimeout(this.hintTimer);
    this.el.hint.classList.add("gone");
  }
  error(msg) {
    const e = $("err");
    e.textContent = msg;
    e.style.display = "block";
  }
  tick(dt, info, p) {
    this.frames++;
    this.acc += dt;
    if (this.acc < 0.6) return;
    this.el.fps.textContent = Math.round(this.frames / this.acc) + " fps";
    this.el.tris.textContent = Math.round(info.triangles / 1e3) + "K \uC0BC\uAC01\uD615";
    this.el.calls.textContent = info.calls + " \uB4DC\uB85C\uC6B0\uCF5C";
    this.el.pos.textContent = `${Math.round(p.x)}, ${Math.round(p.z)} \xB7 ${Math.round(p.y)}m`;
    this.frames = 0;
    this.acc = 0;
  }
};
// Catalog rarity aliases resolve to the shared grade palette and labels.
var RARITY = Object.fromEntries(["low","common","uncommon","rare","epic","legendary","normal","high","heroic"].map(id=>{
  const grade=itemDefinitionGrade(id);
  return [id,{name:grade.label,color:grade.color,order:grade.rank,id:grade.id}];
}));
var ITEMS = {
  wind_blossom: { name: "\uBC14\uB78C\uAF43", value: 1, kind: "material", rarity: "common", icon: { shape: "flower", color: "#f5a6c9" }, desc: "\uC5D0\uD14C\uB974 \uB4E4\uD310 \uC5B4\uB514\uC11C\uB098 \uD53C\uB294 \uBD84\uD64D \uAF43. \uBC14\uB78C\uC774 \uC9C0\uB098\uAC00\uBA74 \uD5A5\uC774 \uC9D9\uC5B4\uC9C4\uB2E4." },
  mist_star: { name: "\uBCC4\uC548\uAC1C\uAF43", value: 2, kind: "material", rarity: "uncommon", icon: { shape: "flower", color: "#b9a4f4" }, desc: "\uBCF4\uB78F\uBE5B \uAF43\uC78E \uB05D\uC5D0 \uC774\uC2AC\uC774 \uB9FA\uD600 \uBCC4\uCC98\uB7FC \uBC18\uC9DD\uC778\uB2E4." },
  sunpetal: { name: "\uD587\uC0B4\uAF43", value: 1, kind: "material", rarity: "common", icon: { shape: "flower", color: "#ffe08a" }, desc: "\uD574\uAC00 \uB4DC\uB294 \uCABD\uC73C\uB85C\uB9CC \uACE0\uAC1C\uB97C \uB4DC\uB294 \uB178\uB780 \uAF43." },
  field_herb: { name: "\uB4E4\uD310 \uC57D\uCD08", value: 1, kind: "material", rarity: "common", icon: { shape: "leaf", color: "#8fd06a" }, desc: "\uC78E\uC744 \uBE44\uBE44\uBA74 \uC309\uC2F8\uB984\uD55C \uD5A5\uC774 \uB09C\uB2E4. \uC0C1\uCC98\uB97C \uB36E\uB294 \uB370 \uC4F4\uB2E4." },
  pine_cap: { name: "\uC194\uADF8\uB298 \uBC84\uC12F", value: 2, kind: "material", rarity: "uncommon", icon: { shape: "mushroom", color: "#d98c5c" }, desc: "\uCE68\uC5FD\uC218 \uADF8\uB298\uC5D0\uC11C\uB9CC \uC790\uB780\uB2E4. \uAC13\uC774 \uB2E8\uB2E8\uD560\uC218\uB85D \uB9DB\uC774 \uAE4A\uB2E4." },
  river_pebble: { name: "\uBB3C\uACB0 \uC870\uC57D\uB3CC", value: 1, kind: "material", rarity: "common", icon: { shape: "pebble", color: "#c2beb0" }, desc: "\uBB3C\uC0B4\uC5D0 \uB2F3\uC544 \uC190\uC5D0 \uAF2D \uB9DE\uB294 \uB3CC. \uC544\uC774\uB4E4\uC774 \uBB3C\uC218\uC81C\uBE44\uB97C \uB72C\uB2E4." },
  clear_crystal: { name: "\uB9D1\uC740 \uACB0\uC815", value: 6, kind: "material", rarity: "rare", icon: { shape: "crystal", color: "#9fe8ff" }, desc: "\uC808\uBCBD \uD2C8\uC5D0\uC11C \uC790\uB77C\uB294 \uACB0\uC815. \uC548\uCABD\uC5D0 \uC544\uC8FC \uC791\uC740 \uBC14\uB78C\uC774 \uAC07\uD600 \uC788\uB2E4." },
  aether_petal: { name: "\uC5D0\uD14C\uB974 \uAF43\uC78E", value: 15, kind: "material", rarity: "epic", icon: { shape: "petal", color: "#ffc4de" }, desc: "\uB300\uC218\uC5D0\uC11C \uB5A8\uC5B4\uC9C4 \uAF43\uC78E. \uBA70\uCE60\uC774 \uC9C0\uB098\uB3C4 \uC2DC\uB4E4\uC9C0 \uC54A\uB294\uB2E4." },
  wool: { name: "\uC591\uD138", value: 1, kind: "material", rarity: "common", icon: { shape: "wool", color: "#f3ecdc" }, desc: "\uC19C\uD138\uC591\uC5D0\uAC8C\uC11C \uC5BB\uC740 \uD138. \uBC14\uB2F7\uBC14\uB78C\uC5D0\uB3C4 \uC816\uC9C0 \uC54A\uB294\uB2E4." },
  mutton: { name: "\uC591\uACE0\uAE30", value: 1, kind: "material", rarity: "common", icon: { shape: "meat", color: "#d9826e" }, desc: "\uC5EC\uAD00\uC5D0\uC11C \uC5B8\uC81C\uB098 \uC0AC\uB4E4\uC778\uB2E4." },
  dog_hide: { name: "\uAC08\uAE30 \uAC00\uC8FD", value: 3, kind: "material", rarity: "uncommon", icon: { shape: "hide", color: "#b39470" }, desc: "\uAC08\uAE30\uB4E4\uAC1C\uC758 \uAC70\uCE5C \uAC00\uC8FD. \uB300\uC7A5\uAC04\uC5D0\uC11C \uC190\uC7A1\uC774\uB97C \uAC10\uB294 \uB370 \uC4F4\uB2E4." },
  dog_fang: { name: "\uB4E4\uAC1C \uC1A1\uACF3\uB2C8", value: 4, kind: "material", rarity: "rare", icon: { shape: "fang", color: "#f2ead8" }, desc: "\uBB34\uB9AC\uC758 \uC6B0\uB450\uBA38\uB9AC\uC77C\uC218\uB85D \uAE38\uB2E4. \uBD80\uC801\uC73C\uB85C \uC4F0\uB294 \uC0AC\uB78C\uB3C4 \uC788\uB2E4." },
  // weapons: dmg per hit, rate = swings per second, reach in metres
  baker_boy_cap: {name:'빵모자',kind:'clothing',preferredSlot:'hat',clothingId:'hat.baker-boy-cap',rarity:'common',value:1,icon:{svgPath:'M3 15Q1 8 7 6Q13 3 19 8L21 13Q24 15 20 17H5Q3 17 3 15M3 14H19M9 6L7 13M15 6L17 13'},desc:'부드러운 천으로 만든 빵모자.'},
  ...createTrainingDefinitions(),
  ...createSerneldItems(),
  apprentice_dagger: { name: "\uACAC\uC2B5 \uB2E8\uAC80", value: 8, price: 8, kind: "weapon", model: "dagger", rarity: "common", dmg: 9, rate: 2.4, reach: 1.7, icon: { shape: "dagger", color: "#cfd6dc" }, desc: "\uAC00\uBCCD\uACE0 \uBE60\uB974\uB2E4. \uC591\uC190\uC5D0 \uD558\uB098\uC529 \uC950\uBA74 \uC274 \uD2C8\uC774 \uC5C6\uB2E4." },
  woodcutter_axe: { name: "\uB098\uBB34\uAFBC \uC190\uB3C4\uB07C", value: 12, price: 12, kind: "weapon", model: "axe", rarity: "common", dmg: 18, rate: 1.1, reach: 1.9, icon: { shape: "axe", color: "#c9b08a" }, desc: "\uBB34\uAC81\uACE0 \uB290\uB9AC\uC9C0\uB9CC \uD55C \uBC88 \uB4E4\uC5B4\uAC00\uBA74 \uAE4A\uB2E4." }
};
extendItemDefinitions(ITEMS);
var FISTS = { name: "\uB9E8\uC190", dmg: 4, rate: 2.2, reach: 1.4, model: null };
var cache = /* @__PURE__ */ new Map();
var shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c.join(",")})`;
};
var DRAW = {
  flower(g, c) {
    g.strokeStyle = "#5f9a4c";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(32, 58);
    g.quadraticCurveTo(30, 44, 32, 34);
    g.stroke();
    g.fillStyle = "#76b25a";
    g.beginPath();
    g.ellipse(25, 47, 8, 3.5, -0.6, 0, 7);
    g.fill();
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2 - Math.PI / 2;
      g.fillStyle = p % 2 ? c : shade(c, 0.9);
      g.beginPath();
      g.ellipse(32 + Math.cos(a) * 9, 24 + Math.sin(a) * 9, 9, 6, a, 0, 7);
      g.fill();
    }
    g.fillStyle = "#ffe9a8";
    g.beginPath();
    g.arc(32, 24, 4.5, 0, 7);
    g.fill();
  },
  leaf(g, c) {
    for (const [a, s] of [[-0.7, 1], [0.6, 0.9], [-0.05, 1.15]]) {
      g.save();
      g.translate(32, 54);
      g.rotate(a);
      g.fillStyle = s > 1 ? c : shade(c, 0.85);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(14 * s, -22 * s, 0, -42 * s);
      g.quadraticCurveTo(-14 * s, -22 * s, 0, 0);
      g.fill();
      g.strokeStyle = shade(c, 0.65);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, -2);
      g.lineTo(0, -38 * s);
      g.stroke();
      g.restore();
    }
  },
  mushroom(g, c) {
    g.fillStyle = "#efe3cc";
    g.beginPath();
    g.moveTo(27, 56);
    g.quadraticCurveTo(26, 40, 29, 32);
    g.lineTo(37, 32);
    g.quadraticCurveTo(40, 42, 38, 56);
    g.closePath();
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(32, 30, 20, 13, 0, Math.PI, 0);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,245,220,.75)";
    for (const [x, y, r] of [[24, 24, 2.6], [36, 21, 2.2], [41, 27, 1.8]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  },
  pebble(g, c) {
    g.fillStyle = shade(c, 0.8);
    g.beginPath();
    g.ellipse(36, 42, 18, 11, 0.2, 0, 7);
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(27, 34, 15, 10, -0.3, 0, 7);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.55)";
    g.beginPath();
    g.ellipse(23, 30, 6, 3, -0.3, 0, 7);
    g.fill();
  },
  crystal(g, c) {
    for (const [x, h, w, a] of [[22, 30, 7, -0.25], [40, 26, 7, 0.3], [31, 40, 9, 0]]) {
      g.save();
      g.translate(x, 56);
      g.rotate(a);
      g.fillStyle = shade(c, 0.75);
      g.beginPath();
      g.moveTo(-w, 0);
      g.lineTo(-w, -h);
      g.lineTo(0, -h - w * 1.4);
      g.lineTo(0, 0);
      g.fill();
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -h - w * 1.4);
      g.lineTo(w, -h);
      g.lineTo(w, 0);
      g.fill();
      g.restore();
    }
  },
  petal(g, c) {
    g.save();
    g.translate(32, 34);
    g.rotate(-0.5);
    const gr = g.createLinearGradient(0, -22, 0, 22);
    gr.addColorStop(0, "#fff3f8");
    gr.addColorStop(1, c);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 22);
    g.bezierCurveTo(-22, 6, -12, -20, -3, -22);
    g.lineTo(0, -15);
    g.lineTo(3, -22);
    g.bezierCurveTo(12, -20, 22, 6, 0, 22);
    g.fill();
    g.restore();
    g.fillStyle = "rgba(255,255,255,.9)";
    g.beginPath();
    g.arc(46, 16, 2, 0, 7);
    g.fill();
    g.beginPath();
    g.arc(17, 48, 1.5, 0, 7);
    g.fill();
  }
};
Object.assign(DRAW, {
  wool(g, c) {
    g.fillStyle = c;
    for (const [x, y, r] of [[24, 36, 13], [38, 32, 14], [32, 24, 11], [44, 42, 10], [22, 46, 9]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.fillStyle = "rgba(0,0,0,.08)";
    g.beginPath();
    g.arc(40, 44, 9, 0, 7);
    g.fill();
  },
  meat(g, c) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(30, 34, 18, 13, -0.4, 0, 7);
    g.fill();
    g.fillStyle = "#f4e6d8";
    g.beginPath();
    g.ellipse(45, 46, 6, 4, -0.4, 0, 7);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.35)";
    g.beginPath();
    g.ellipse(26, 30, 7, 3, -0.4, 0, 7);
    g.fill();
  },
  hide(g, c) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(14, 18);
    g.quadraticCurveTo(32, 10, 50, 18);
    g.lineTo(54, 46);
    g.quadraticCurveTo(32, 56, 10, 46);
    g.closePath();
    g.fill();
    g.strokeStyle = shade(c, 0.7);
    g.lineWidth = 2;
    g.stroke();
  },
  fang(g, c) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(24, 12);
    g.quadraticCurveTo(44, 16, 42, 30);
    g.quadraticCurveTo(38, 46, 30, 56);
    g.quadraticCurveTo(28, 34, 22, 20);
    g.closePath();
    g.fill();
    g.strokeStyle = shade(c, 0.7);
    g.lineWidth = 1.5;
    g.stroke();
  },
  dagger(g, c) {
    g.save();
    g.translate(32, 32);
    g.rotate(-0.78);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, -26);
    g.lineTo(5, -4);
    g.lineTo(-5, -4);
    g.fill();
    g.fillStyle = "#8a6b4a";
    g.fillRect(-9, -4, 18, 4);
    g.fillStyle = "#5a4433";
    g.fillRect(-3, 0, 6, 16);
    g.restore();
  },
  sword(g, c) {
    g.save();
    g.translate(32, 32);
    g.rotate(-0.78);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, -30);
    g.lineTo(4, -24);
    g.lineTo(4, 4);
    g.lineTo(-4, 4);
    g.lineTo(-4, -24);
    g.fill();
    g.fillStyle = "#9a7a4e";
    g.fillRect(-11, 4, 22, 4);
    g.fillStyle = "#5a4433";
    g.fillRect(-3, 8, 6, 14);
    g.restore();
  },
  axe(g, c) {
    g.save();
    g.translate(32, 32);
    g.rotate(-0.6);
    g.fillStyle = "#6a5038";
    g.fillRect(-2.5, -24, 5, 50);
    g.fillStyle = "#c8ccd0";
    g.beginPath();
    g.moveTo(2, -22);
    g.quadraticCurveTo(22, -24, 20, -8);
    g.quadraticCurveTo(12, -10, 2, -8);
    g.fill();
    g.restore();
  }
});
// Transparent renders of the registered equipment and gatherable meshes.
const itemThumbnails = new Set([
  "aether_petal", "apprentice_dagger", "clear_crystal", "field_herb",
  "mist_star", "pine_cap", "river_pebble", "roadside_mugwort",
  "round_clover", "salt_star_herb", "seashell", "skeleton_archer_bow",
  "skeleton_king_open_grimoire", "skeleton_mage_staff", "skeleton_soldier_sword", "sunpetal",
  "training_bow", "training_greatsword", "training_sword", "training_wand",
  "wave_cap_mushroom", "wind_blossom", "woodcutter_axe",
]);
function iconURL(id) {
  if (itemThumbnails.has(id)) return `./assets/ui/items/${id}.webp`;
  if (cache.has(id)) return cache.get(id);
  const it = ITEMS[id];
  if(it.icon.svgPath){const url='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="'+it.icon.svgPath+'" fill="none" stroke="#d8dee4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');cache.set(id,url);return url;}
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d");
  (DRAW[it.icon.shape] || DRAW.pebble)(g, it.icon.color);
  const url = cv.toDataURL();
  cache.set(id, url);
  return url;
}
const STARTER_TOWN_REQUESTS=[{"id":"town-v14-herbs","title":"약초상 재료 납품","giver":"세라","item":"field_herb","qty":[3,5],"risk":1,"desc":"말릴 약초가 필요해요."},{"id":"town-v14-inn","title":"여관 식재료","giver":"마렌","item":"pine_cap","qty":[2,4],"risk":1,"desc":"저녁 식사에 쓸 버섯이 필요해요."},{"id":"town-v14-flowers","title":"광장 꽃다발","giver":"유나","item":"wind_blossom","qty":[4,6],"risk":1,"desc":"광장을 장식할 꽃을 모아 주세요."},{"id":"town-v14-dye","title":"재봉점 염료","giver":"이엘","item":"mist_star","qty":[3,5],"risk":1,"desc":"천을 물들일 꽃이 필요해요."},{"id":"town-v14-crystal","title":"공방 연구 재료","giver":"아렌","item":"clear_crystal","qty":[1,2],"risk":1,"desc":"연구에 사용할 결정을 구해 주세요."},{"id":"town-v14-petal","title":"연금술 재료 조사","giver":"노엘","item":"aether_petal","qty":[1,2],"risk":1,"desc":"꽃잎의 성질을 조사하려고 해요."}];
var REQUEST_TEMPLATES = [
  { id: "herb_monastery", title: "\uC218\uB3C4\uC6D0 \uC0C1\uCC98\uC57D \uC7AC\uB8CC", giver: "\uC5D0\uB2E4 \uC218\uB140", item: "field_herb", qty: [3, 5], risk: 1, desc: "\uB4E4\uD310 \uC57D\uCD08\uAC00 \uB5A8\uC5B4\uC84C\uC2B5\uB2C8\uB2E4. \uD759\uC740 \uD138\uC5B4\uC11C \uC8FC\uC138\uC694." },
  { id: "mush_inn", title: "\uC5EC\uAD00 \uC800\uB141 \uAD6D\uAC70\uB9AC", giver: "\uBBF8\uC5D8", item: "pine_cap", qty: [2, 4], risk: 1, desc: "\uCE68\uC5FD\uC218 \uADF8\uB298\uC5D0\uC11C \uB098\uB294 \uBC84\uC12F\uC774\uC694. \uB3C5\uBC84\uC12F \uC11E\uC774\uBA74 \uB3C8 \uBABB \uC918\uC694." },
  { id: "blossom_market", title: "\uC7A5\uB0A0 \uAF43\uB2E4\uBC1C", giver: "\uD56D\uAD6C \uC0C1\uD68C", item: "wind_blossom", qty: [6, 10], risk: 1, desc: "\uC5D0\uD14C\uB974 \uB4E4\uD310 \uBC14\uB78C\uAF43. \uC904\uAE30\uC9F8\uB85C." },
  { id: "dye_lilac", title: "\uBCF4\uB77C \uC5FC\uB8CC \uC6D0\uB8CC", giver: "\uD56D\uAD6C \uC0C1\uD68C", item: "mist_star", qty: [4, 6], risk: 1, desc: "\uBCC4\uC548\uAC1C\uAF43\uB9CC \uC4F0\uC785\uB2C8\uB2E4. \uC2DC\uB4E4\uAE30 \uC804\uC5D0." },
  { id: "sun_tea", title: "\uD587\uC0B4\uAF43 \uCC28", giver: "\uB178 \uB8E8\uD39C", item: "sunpetal", qty: [5, 8], risk: 1, desc: "\uD48D\uCC28 \uC9D1 \uD560\uBA48\uC774 \uCC3E\uB294 \uCC28 \uC7AC\uB8CC." },
  { id: "pebble_wall", title: "\uBD80\uB463\uAC00 \uBC30\uC218\uB85C \uC790\uAC08", giver: "\uBE0C\uB780", item: "river_pebble", qty: [5, 8], risk: 1, desc: "\uBB3C\uAE38\uC5D0 \uAE54 \uB9E4\uB048\uD55C \uB3CC. \uD574\uBCC0\uC774\uB098 \uAC15\uAC00." },
  { id: "crystal_survey", title: "\uC808\uBCBD \uACB0\uC815 \uD45C\uBCF8", giver: "\uCE74\uC2A4\uD154 \uBC15\uC0AC", item: "clear_crystal", qty: [1, 2], risk: 2, desc: "\uC808\uBCBD \uBC11\uC5D0\uC11C \uC790\uB77C\uB294 \uACB0\uC815. \uB099\uC11D \uC870\uC2EC. \uAE68\uC9C4 \uAC74 \uC548 \uBC1B\uC2B5\uB2C8\uB2E4." },
  { id: "aether_sample", title: "\uB300\uC218 \uAF43\uC78E \uD45C\uBCF8", giver: "\uCE74\uC2A4\uD154 \uBC15\uC0AC", item: "aether_petal", qty: [1, 1], risk: 3, desc: "\uC5D0\uD14C\uB974 \uB300\uC218 \uC544\uB798. \uD559\uD68C\uC5D0 \uC815\uC2DD \uD45C\uBCF8\uC774 \uD544\uC694\uD569\uB2C8\uB2E4. \uB4E4\uAC1C \uCD9C\uBAB0 \uC9C0\uC5ED." },
];
var OBSOLETE_ANIMAL_TEMPLATES = new Set(["hunt_dogs", "wool_bundle", "hide_smith"]);
function discardLegacyAnimalTasks(data) {
  const obsolete = q => !!q?.hunt || OBSOLETE_ANIMAL_TEMPLATES.has(q?.tpl) ||
    q?.item === "wool" || q?.item === "dog_hide";
  let changed = false;
  if (Array.isArray(data.requests)) {
    const kept = data.requests.filter(q => !obsolete(q));
    if (kept.length !== data.requests.length) { data.requests = kept; changed = true; }
  }
  if (Array.isArray(data.board?.list)) {
    const kept = data.board.list.filter(q => !obsolete(q));
    if (kept.length !== data.board.list.length) { data.board.list = kept; changed = true; }
  }
  if (data.regionEntities && typeof data.regionEntities === "object" && !Array.isArray(data.regionEntities)) {
    for (const region of Object.keys(data.regionEntities)) {
      const states = data.regionEntities[region];
      if (!states || typeof states !== "object" || Array.isArray(states)) continue;
      for (const id of Object.keys(states)) {
        if (id.startsWith("wildlife:")) { delete states[id]; changed = true; }
      }
      if (!Object.keys(states).length) delete data.regionEntities[region];
    }
    if (!Object.keys(data.regionEntities).length) delete data.regionEntities;
  }
  return changed;
}
var RISK = { 1: { name: "\uB0AE\uC74C", mult: 1 }, 2: { name: "\uBCF4\uD1B5", mult: 1.6 }, 3: { name: "\uB192\uC74C", mult: 2.4 } };
var el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
var $2 = (id) => document.getElementById(id);
function renderSilver(balance=Wallet.get()){
  const amount=balance.toLocaleString("ko-KR");
  for(const id of ["hudMoney","bagMoney","menuMoney"]){
    const pill=$2(id),label=pill?.querySelector(".currency-amount");
    if(!label)continue;
    if(label.textContent!==amount)label.textContent=amount;
    pill.setAttribute("aria-label","은화 "+amount);
    pill.title="은화 "+amount;
  }
}
// Shared camera-space projection and bounded perspective scale for world-facing UI.
function projectWorldOverlay(camera, x, y, z, width, height, minScale=.52, maxScale=1, referenceDepth=5){
  const e=camera.matrixWorldInverse.elements, p=camera.projectionMatrix.elements;
  const vx=e[0]*x+e[4]*y+e[8]*z+e[12], vy=e[1]*x+e[5]*y+e[9]*z+e[13], vz=e[2]*x+e[6]*y+e[10]*z+e[14];
  const depth=-vz;
  if(!Number.isFinite(depth)||depth<Math.max(.5,camera.near??0))return null;
  const cx=(p[0]*vx+p[8]*vz)/depth, cy=(p[5]*vy+p[9]*vz)/depth;
  if(!Number.isFinite(cx)||!Number.isFinite(cy)||Math.abs(cx)>1||Math.abs(cy)>1)return null;
  return {x:(cx*.5+.5)*width,y:(.5-cy*.5)*height,scale:Math.max(minScale,Math.min(maxScale,referenceDepth/Math.max(1,depth)))};
}
var GameUI = class {
  constructor() {
    this.staminaRing = $2("staminaRing");
    this.staminaArc = this.staminaRing.querySelector(".stamina-fill");
    this.staminaAnchor = new Vector3();
    this.prompt = $2("prompt");
    this.toasts = $2("toasts");
    this.banner = $2("banner");
    this.bag = $2("bag");
    this.travel = $2("travel");
    this.boardP = $2("board");
    this.prompt.addEventListener("click", () => this.onInteract?.());
    $2("bagBtn").addEventListener("click", () => this.toggleBag());
    $2("tpBtn").addEventListener("click", () => this.toggleTravel());
    this.travel.querySelector(".system-menu-shade").addEventListener("click",()=>this.close(this.travel));
    for (const p of [this.travel, this.boardP]) p.querySelector(".close").addEventListener("click", () => this.close(p));
    this.bag.querySelector(".close").addEventListener("click",()=>this.bagBack());
    this.bagSort="rarity";this.previewToken=0;this.detailToken=0;
    const sortButton=$2("bagSort"),sortOptions=$2("bagSortOptions");
    sortButton.addEventListener("click",()=>{sortOptions.hidden=!sortOptions.hidden;sortButton.setAttribute("aria-expanded",String(!sortOptions.hidden));});
    for(const button of sortOptions.querySelectorAll("[data-bag-sort]"))button.addEventListener("click",()=>{this.bagSort=button.dataset.bagSort;for(const other of sortOptions.children)other.setAttribute("aria-pressed",String(other===button));sortButton.querySelector("span").textContent=button.textContent;sortButton.setAttribute("aria-label","정렬: "+button.textContent);this.closeBagSort();this.bag.querySelector(".grid").scrollTop=0;this.renderBag();});
    this.bag.addEventListener("click",e=>{if(!e.target.closest(".bag-sort"))this.closeBagSort();});
    $2("bagCancelEquip").addEventListener("click",()=>this.bagBack());
    $2("bagConfirmEquip").addEventListener("click",()=>this.confirmBagEquip());
    this.selected = null;
    for (const button of document.querySelectorAll("[data-ui-panel]")) button.addEventListener("click", () => {
      const target = button.dataset.uiPanel;
      if (target === "bag" && this.bag.hidden) this.toggleBag();
      else if (target === "travel" && this.travel.hidden) this.toggleTravel();
    });
    for (const button of this.bag.querySelectorAll("[data-ui-filter]")) button.addEventListener("click", () => {
      this.bag.dataset.filter = button.dataset.uiFilter;
      for (const other of this.bag.querySelectorAll("[data-ui-filter]")) other.setAttribute("aria-pressed", String(other === button));
      this.selected = null;
      this.bag.dataset.page="list";this.bag.querySelector(".grid").scrollTop=0;
      this.renderBag();
    });
  }
  // --- prompt ---------------------------------------------------------------
  setPrompt(c) {
    if (!c) {
      this.prompt.hidden = true;
      this.promptKey = null;
      return;
    }
    const key2 = [c.kind,c.itemId,c.verb,c.label].join("|");
    if (key2 === this.promptKey) return;
    this.promptKey = key2;
    this.prompt.hidden = false;
    this.prompt.setAttribute("aria-label", c.verb + ": " + c.label);
    this.prompt.replaceChildren(this.interactionIcon(c.kind,c.itemId));
    const label = el("span","what"); label.textContent = c.label;
    this.prompt.append(label);
    if (!IS_MOBILE) {
      const key = el("kbd"); key.textContent = "E"; key.setAttribute("aria-hidden","true");
      this.prompt.append(key);
    }
  }
  updatePromptPlacement(player, camera, bodyVisible) {
    if(this.prompt.hidden)return;
    const width=innerWidth,height=innerHeight,side=Math.min(width,height);
    const pos=player.renderPos??player.pos;
    const anchor=bodyVisible?projectWorldOverlay(camera,pos.x,pos.y+PLAYER.height*.55,pos.z,width,height,.85,1):null;
    // Right of the avatar waist; first-person or clipped anchors use a stable fallback.
    // Coarse-pointer layout overrides this placement and scale to retain the touch target.
    const x=Math.max(width*.58,Math.min(width*.78,anchor?anchor.x+side*.20:width*.68));
    const y=Math.max(height*.46,Math.min(height*.70,anchor?anchor.y+side*.035:height*.62));
    this.prompt.style.setProperty("--prompt-x",x+"px");
    this.prompt.style.setProperty("--prompt-y",y+"px");
    this.prompt.style.setProperty("--prompt-scale",String(anchor?.scale??1));
  }
  interactionIcon(kind, itemId) {
    if (kind === "item" && itemId) {
      const img = el("img","interaction-icon"); img.alt = ""; img.src = iconURL(itemId);
      return img;
    }
    const ns = "http://www.w3.org/2000/svg", icon = document.createElementNS(ns,"svg");
    icon.setAttribute("class","interaction-icon"); icon.setAttribute("viewBox","0 0 24 24");
    icon.setAttribute("aria-hidden","true");
    const path = document.createElementNS(ns,"path");
    const paths = {
      npc:"M4 5h16v11H10l-6 4V5z M8 9h8 M8 12h5",
      waypoint:"M12 2l7 10-7 10-7-10z M12 8v8",
      board:"M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5",
      reply:"M5 5h14v10h-7l-5 4v-4H5z",
      action:"M8 5l7 7-7 7"
    };
    path.setAttribute("d", paths[kind] || paths.action);
    icon.append(path); return icon;
  }
  // --- toasts ---------------------------------------------------------------
  pickup(id, n, total) {
    const it = ITEMS[id], t = el("div", "toast-item");
    t.style.setProperty("--rar", RARITY[it.rarity].color);
    t.innerHTML = `<img alt="" src="${iconURL(id)}"><span><b>${it.name}</b> \xD7${n}</span><em>${total}</em>`;
    this.toasts.prepend(t);
    while (this.toasts.children.length > 4) this.toasts.lastChild.remove();
    setTimeout(() => t.classList.add("out"), 2200);
    setTimeout(() => t.remove(), 2900);
    if (!this.bag.hidden) this.renderBag();
  }
  discover(name) {
    this.banner.innerHTML = `<small>\uC6E8\uC774\uD3EC\uC778\uD2B8 \uD65C\uC131\uD654</small><b>${name}</b>`;
    this.banner.classList.remove("show");
    void this.banner.offsetWidth;
    this.banner.classList.add("show");
  }
  // --- panels ---------------------------------------------------------------
  close(p) {
    if(p===this.bag){this.disposeDetailPreview();this.previewToken++;this.selected=null;this.bag.dataset.page="list";this.closeBagSort();this.bag.querySelector(".bag-preview").hidden=true;this.bag.querySelector(".bag-preview-view").replaceChildren();}
    p.hidden = true;
  }
  closeBagSort(){ $2("bagSortOptions").hidden=true;$2("bagSort").setAttribute("aria-expanded","false"); }
  bagBack(){
    if(this.bag.dataset.page==="preview"){this.previewToken++;this.bag.dataset.page="detail";this.bag.querySelector(".bag-preview").hidden=true;this.bag.querySelector(".bag-preview-view").replaceChildren();this.renderBag();return;}
    if(this.bag.dataset.page==="detail"){this.selected=null;this.bag.dataset.page="list";this.renderBag();return;}
    this.close(this.bag);
  }
  toggleBag() {
    if(this.dialogueOpen())return;
    this.travel.hidden = true;
    this.boardP.hidden = true;
    if(!this.bag.hidden){this.close(this.bag);return;}
    this.selected=null;this.bag.dataset.page="list";this.bag.querySelector(".bag-preview").hidden=true;this.bag.hidden=false;this.renderBag();
  }
  toggleTravel() {
    if(this.dialogueOpen())return;
    this.close(this.bag);
    this.boardP.hidden = true;
    this.travel.hidden = !this.travel.hidden;
    if (!this.travel.hidden) {this.menuPage="home";this.renderTravel?.();}
  }
  disposeDetailPreview(){this.detailToken++;this.detailDisposer?.();this.detailDisposer=null;}
  renderBag() {
    this.disposeDetailPreview();
    renderSilver();
    const grid=this.bag.querySelector(".grid"),info=this.bag.querySelector(".info"),actions=this.bag.querySelector(".bag-detail .bag-actions");
    const filter=this.bag.dataset.filter||"all";
    const rarityOrder=(a,b)=>RARITY[ITEMS[b[0]].rarity].order-RARITY[ITEMS[a[0]].rarity].order;
    const items=Inventory.entries().filter(([id])=>ITEMS[id]&&(filter==="all"||ITEMS[id].kind===filter)).sort((a,b)=>(this.bagSort==="recent"?Inventory.acquiredAt(b[0])-Inventory.acquiredAt(a[0])||rarityOrder(a,b):rarityOrder(a,b)||Inventory.acquiredAt(b[0])-Inventory.acquiredAt(a[0]))||ITEMS[a[0]].name.localeCompare(ITEMS[b[0]].name,"ko"));
    if(this.selected&&!items.some(([id])=>id===this.selected)){this.selected=null;this.bag.dataset.page="list";this.previewToken++;this.bag.querySelector(".bag-preview").hidden=true;}
    const equipped=new Set(["right","left","hat"].map(side=>Inventory.equipped(side)?.definitionId));
    const scroll=grid.scrollTop;
    grid.replaceChildren(...items.map(([id,n])=>{
      const item=ITEMS[id],rarity=RARITY[item.rarity],b=el("button","slot"),image=el("img"),name=el("span","bag-item-name"),count=el("span","bag-item-count");
      b.type="button";b.style.setProperty("--rar",rarity.color);b.dataset.grade=rarity.id;b.setAttribute("aria-pressed",String(this.selected===id));b.setAttribute("aria-label",item.name+", "+rarity.name+", "+n+"개");
      image.src=iconURL(id);image.alt="";name.textContent=item.name;count.textContent=String(n);b.append(image,name,count);
      if(equipped.has(id)){const badge=el("span","bag-equipped");badge.textContent="장착";b.append(badge);}
      b.addEventListener("click",()=>{this.selected=id;this.bag.dataset.page="detail";this.renderBag();});return b;
    }));
    grid.scrollTop=scroll;this.bag.querySelector(".bag-empty").hidden=items.length!==0;
    const item=this.selected&&ITEMS[this.selected];this.bag.querySelector(".bag-detail-title").textContent=item?.name??"";
    info.replaceChildren();actions.replaceChildren();actions.hidden=true;
    if(!item){const p=el("p");p.textContent="아이템을 선택해 줘.";info.append(p);return;}
    const rarity=RARITY[item.rarity],preview=el("div","bag-item-preview"),name=el("h3"),grade=el("p","bag-rarity");
    name.textContent=item.name;grade.textContent=rarity.name;grade.style.setProperty("--rar",rarity.color);info.append(preview,name,grade);
    if(this.bag.dataset.page!=="preview"){
      const token=this.detailToken,id=this.selected,canvas=el("canvas"),status=el("span");
      canvas.width=canvas.height=384;canvas.tabIndex=0;canvas.hidden=true;
      canvas.setAttribute("aria-label",item.name+" 3D 모델 · 드래그 또는 방향키로 회전");
      status.textContent="3D 모델 불러오는 중…";preview.append(canvas,status);
      Promise.resolve().then(()=>this.onItemPreview?.(id,canvas)).then(dispose=>{
        if(token!==this.detailToken||!canvas.isConnected){dispose?.();return;}
        if(!dispose){status.textContent="등록된 3D 모델 없음";return;}
        this.detailDisposer=dispose;status.remove();canvas.hidden=false;
      }).catch(error=>{
        if(token!==this.detailToken||!canvas.isConnected)return;
        status.textContent="3D 모델을 불러오지 못했어.";console.warn("Bag item model",error);
      });
    }
    if(!["weapon","clothing"].includes(item.kind)||!this.onEquip)return;
    actions.hidden=false;
    const id=this.selected,side=item.preferredSlot??"right",other=side==="right"?"left":"right";
    const active=Inventory.equipped(side)?.definitionId===id&&(item.kind==="clothing"||!Inventory.equipped(other));
    const upgrade=el("button","bag-secondary");upgrade.type="button";upgrade.textContent="강화";upgrade.disabled=true;upgrade.title="준비 중";
    const equip=el("button","bag-primary");equip.type="button";equip.textContent=active?"장착 해제":"장착";
    equip.addEventListener("click",()=>{if(active){this.onUnequip?.(id);this.renderBag();}else this.openBagEquip(id);});if(item.kind==="weapon")actions.append(upgrade);actions.append(equip);
  }
  async openBagEquip(id){
    if(!this.onBagPreview||!Inventory.count(id))return;
    this.disposeDetailPreview();
    const token=++this.previewToken,view=this.bag.querySelector(".bag-preview-view"),confirm=$2("bagConfirmEquip");
    this.bag.dataset.page="preview";this.bag.querySelector(".bag-preview").hidden=false;confirm.disabled=true;
    view.textContent="장비 미리보기 불러오는 중…";
    try{
      const canvas=await this.onBagPreview(id);
      if(token!==this.previewToken||this.bag.hidden||this.bag.dataset.page!=="preview")return;
      view.replaceChildren(canvas);confirm.disabled=false;
    }catch(error){
      if(token!==this.previewToken||this.bag.hidden)return;
      view.textContent="미리보기를 불러오지 못했어. 돌아가서 다시 시도해 줘.";console.warn("Bag equipment preview",error);
    }
  }
  confirmBagEquip(){
    if(this.bag.dataset.page!=="preview"||$2("bagConfirmEquip").disabled||!this.selected)return;
    const result=this.onEquip?.(this.selected);
    if(result?.ok){this.bagBack();return;}
    const view=this.bag.querySelector(".bag-preview-view");
    view.textContent="장착하지 못했어. 장비의 보유 상태를 확인해 줘.";$2("bagConfirmEquip").disabled=true;
  }
  itemName(id) {
    return ITEMS[id].name;
  }
  // --- people -----------------------------------------------------------------
  dialogueOpen() { return !$2("speech").hidden; }
  closeSpeech() {
    this.speechFinishTyping?.();
    this.speechSession?.close();
    this.speechSession = null;
    this.activeSpeaker = null;
    $2("speech").hidden = true;
    if (this.prompt && !this.prompt.hidden) this.prompt.focus({preventScroll:true});
  }
  say(def, line, options = [], graphSession = null) {
    if(this.speechCapture&&this.speechCapture.id===def.id){this.speechCapture.text=line;return;}
    const sp=$2("speech"),box3=$2("speechOpts"),dismiss=$2("speechDismiss"),nextButton=$2("speechNext");
    this.speechFinishTyping?.();
    this.speechSession?.close();
    const session=graphSession??createDialogueSession(def,line,options);
    this.speechSession=session;
    this.activeSpeaker=session.speakerId;
    $2("speechName").textContent=def.name;
    $2("speechTitle").textContent=def.title??"";
    const render=()=>{
      this.speechFinishTyping?.();
      const speaker=session.currentSpeakerId===def.id?def:this.dialogueSpeaker?.(session.currentSpeakerId)??def;
      $2("speechName").textContent=speaker.name;
      $2("speechTitle").textContent=speaker.title??"";
      const line=$2("speechLine"),shown=$2("speechText"),rest=$2("speechRest");
      const text=session.text,chars=Array.from(text);
      $2("speechAnnouncement").textContent=text;
      line.scrollTop=0;
      let frame=0,finished=false;
      const finish=()=>{
        if(finished)return;
        finished=true;
        if(frame)cancelAnimationFrame(frame);
        shown.textContent=text;rest.textContent="";
        if(this.speechFinishTyping===finish)this.speechFinishTyping=null;
      };
      this.speechFinishTyping=finish;
      line.onclick=finish;
      if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||chars.length===0)finish();
      else {
        const started=performance.now(),duration=Math.min(3000,chars.length*25);
        shown.textContent="";rest.textContent=text;
        const step=now=>{
          if(this.speechSession!==session||sp.hidden||finished)return;
          const count=Math.min(chars.length,Math.floor((now-started)/duration*chars.length));
          if(count>=chars.length){finish();return;}
          shown.textContent=chars.slice(0,count).join("");
          rest.textContent=chars.slice(count).join("");
          frame=requestAnimationFrame(step);
        };
        frame=requestAnimationFrame(step);
      }
      nextButton.hidden=!session.canAdvance;
      const revision=session.revision;
      nextButton.onclick=()=>{
        if(this.speechSession!==session||sp.hidden||!session.advance(revision))return;
        if(session.status==='closed')this.closeSpeech();else render();
      };
      box3.replaceChildren(...session.choices.map((o,index)=>{
        const b=el("button","interaction-token");b.type="button";
        b.append(this.interactionIcon(o.kind??"reply",o.iconItemId??o.itemId));
        const label=el("span","what");label.textContent=o.label;b.append(label);
        b.addEventListener("click",()=>{
          if(this.speechSession!==session||sp.hidden||!session.select(index,revision,o.token))return;
          if(session.graph){if(session.status==='closed')this.closeSpeech();else render();return;}
          this.closeSpeech();
          options[index].act?.();
        });
        return b;
      }),dismiss);
      box3.scrollTop=0;
      (session.canAdvance?nextButton:box3.firstElementChild??dismiss).focus({preventScroll:true});
    };
    dismiss.onclick=()=>{if(this.speechSession===session)this.closeSpeech();};
    sp.hidden=false;
    sp.onkeydown=e=>{
      if(e.key!=="Tab")return;
      const buttons=[...sp.querySelectorAll("button:not([disabled]):not([hidden])")];
      if(!buttons.length)return;
      const i=buttons.indexOf(document.activeElement);
      if(i<0||(e.shiftKey?i===0:i===buttons.length-1)){
        e.preventDefault();buttons[e.shiftKey?buttons.length-1:0].focus({preventScroll:true});
      }
    };
    render();
  }
  openBoard(list, accept) {
    this.bag.hidden = true;
    this.travel.hidden = true;
    this.boardP.hidden = false;
    $2("boardMoney").textContent = `\uC740\uD654 ${Wallet.get()}`;
    const mine = new Set(this.activeIds?.() ?? []);
    this.boardP.querySelector(".body").replaceChildren(...list.map((q) => {
      const it = ITEMS[q.item], ico = q.item, d = el("article", "req"), rk = ["", "#9fd8a4", "#ffd27a", "#ff9a8a"][q.risk];
      d.innerHTML = `<h3>${q.title}<span class="risk" style="--rk:${rk}">\uC704\uD5D8 ${RISK[q.risk].name} ${"\u25C6".repeat(q.risk)}${"\u25C7".repeat(3 - q.risk)}</span></h3>
        <p>${q.giver} \u2014 ${q.desc}</p>
        <div class="row"><img alt="" src="${iconURL(ico)}">${it.name} \xD7${q.qty}<span class="pay">\uC740\uD654 ${q.reward}</span></div>`;
      const b = el("button", "", mine.has(q.id) ? "\uBC1B\uC740 \uC758\uB8B0" : "\uBC1B\uAE30");
      b.type = "button";
      b.disabled = mine.has(q.id) || mine.size >= 3;
      b.addEventListener("click", () => accept(q));
      d.querySelector(".row").append(b);
      return d;
    }), el("p", "muted", "\uC758\uB8B0\uB294 \uB3D9\uC2DC\uC5D0 \uC14B\uAE4C\uC9C0. \uBCF4\uC218\uB294 \uC138\uB77C\uC5D0\uAC8C \uBCF4\uACE0\uD558\uBA74 \uBC1B\uC2B5\uB2C8\uB2E4. \uD310\uC740 \uB9E4\uC77C \uC544\uCE68 \uBC14\uB01D\uB2C8\uB2E4."));
  }
  hurt(frac, hit) {
    const hp = $2("hp");
    if (!hp.children.length) for (let i = 0; i < 5; i++) hp.append(el("i"));
    [...hp.children].forEach((e, i) => e.style.setProperty("--f", `${Math.max(0, Math.min(1, frac * 5 - i)) * 100}%`));
    hp.classList.toggle("full", frac >= 0.999);
    if (hit > 0) {
      const v = $2("vig");
      v.style.transition = "none";
      v.style.opacity = String(Math.min(1, 0.35 + hit * 3));
      requestAnimationFrame(() => {
        v.style.transition = "opacity .7s";
        v.style.opacity = String(frac < 0.3 ? 0.35 : 0);
      });
    }
  }
  setGoal(text) {
    if (text !== this.goalText) {
      this.goalText = text;
      $2("goal").textContent = text;
    }
  }
  fade(mid, text) {
    const f = $2("fade");
    $2("fadeText").textContent = text ?? "";
    f.hidden = false;
    requestAnimationFrame(() => f.classList.add("on"));
    setTimeout(() => {
      mid();
      setTimeout(() => {
        f.classList.remove("on");
        setTimeout(() => {
          f.hidden = true;
        }, 900);
      }, 900);
    }, 1e3);
  }
  intro(lines, done) {
    const box3 = $2("intro"), p = $2("introLine");
    let i = 0;
    const show = () => {
      if (i >= lines.length) {
        box3.hidden = true;
        box3.onclick = null;
        done();
        return;
      }
      p.textContent = lines[i++];
      p.style.animation = "none";
      void p.offsetWidth;
      p.style.animation = "";
    };
    box3.hidden = false;
    box3.onclick = show;
    show();
  }
  setClock(text) {
    if (text !== this.clockText) {
      this.clockText = text;
      $2("clock").textContent = text;
      const mapTime = text.match(/\b\d{2}:\d{2}\b/)?.[0] ?? "";
      $2("miniMapTime").textContent = mapTime;
      const hour = Number.parseInt(mapTime.slice(0,2),10);
      const glyph = "./assets/ui-icons.svg#" + (hour<6||hour>=19?"ui-map-moon":"ui-map-sun");
      const icon = $2("miniMapDayIcon");
      if(icon.getAttribute("href")!==glyph)icon.setAttribute("href",glyph);
      $2("hudMapOpen").title = "전체 지도 열기 · " + text;
      $2("hudMapOpen").setAttribute("aria-label","전체 지도 열기 · " + text);
    }
  }
  setStamina(player, camera, bodyVisible, hudVisible) {
    const ring = this.staminaRing;
    const show = hudVisible && player.mode === "walk" && player.stamina < player.maxStamina;
    if (show !== ring.classList.contains("is-visible")) {
      ring.classList.toggle("is-visible", show);
      ring.setAttribute("aria-hidden", String(!show));
    }
    if (!show) return;

    const percent = player.stamina / player.maxStamina * 100;
    ring.setAttribute("aria-valuenow", String(Math.ceil(percent)));
    ring.classList.toggle("is-exhausted", player.exhausted);
    this.staminaArc.style.strokeDashoffset = String(100 - percent);

    const shortSide = Math.min(innerWidth, innerHeight);
    // Eye cameras have no visible waist anchor. Keep the ring clear of the center.
    let x = innerWidth / 2 + shortSide * .14, y = innerHeight / 2 + shortSide * .08;
    if (bodyVisible) {
      const anchor = this.staminaAnchor.copy(player.renderPos);
      anchor.y += PLAYER.height * .55;
      anchor.applyMatrix4(camera.matrixWorldInverse);
      if (anchor.z < -camera.near) {
        const pixelsPerMeter = camera.projectionMatrix.elements[5] * innerHeight / (-2 * anchor.z);
        anchor.applyMatrix4(camera.projectionMatrix);
        x = (anchor.x * .5 + .5) * innerWidth + pixelsPerMeter * PLAYER.radius + 12;
        y = (.5 - anchor.y * .5) * innerHeight;
      }
    }
    ring.style.transform = `translate3d(${clamp2(x, 18, innerWidth - 18)}px, ${clamp2(y, 18, innerHeight - 18)}px, 0) translate(-50%, -50%)`;
  }
  setLabels(list, camera) {
    const box3 = $2("labels"), seen = /* @__PURE__ */ new Set();
    this._labels ?? (this._labels = /* @__PURE__ */ new Map());
    for (const L of list) {
      const projected=projectWorldOverlay(camera,L.x,L.y,L.z,innerWidth,innerHeight);
      if(!projected)continue;
      let el2 = this._labels.get(L.id);
      if (!el2) {
        el2 = document.createElement("div");
        const name=el("span","resident-name"); name.textContent=L.name;
        const title=el("small"); title.textContent=L.title??"";
        const bubble=el("span","ambient-utterance"); bubble.hidden=true;
        const status=el("span","npc-dev-status"); status.hidden=true;
        el2.append(bubble,status,name,title); el2.bubble=bubble; el2.status=status;
        box3.append(el2);
        this._labels.set(L.id, el2);
      }
      if (el2.bubble.textContent !== (L.utterance??"")) el2.bubble.textContent=L.utterance??"";
      el2.bubble.hidden=!L.utterance;
      const statusText="";
      if(el2.status.textContent!==statusText)el2.status.textContent=statusText;
      el2.status.hidden=!statusText;
      el2.style.left = projected.x + "px";
      el2.style.top = projected.y + "px";
      el2.style.opacity = String(Math.max(0,Math.min(1, ((L.maxDistance??11) - L.d) / 3)));
      // Projected depth, not player distance, determines the screen-space label size.
      el2.style.setProperty("--resident-label-scale",String(projected.scale));
      seen.add(L.id);
    }
    for (const [id, el2] of this._labels) if (!seen.has(id)) {
      el2.remove();
      this._labels.delete(id);
    }
  }
  setTravel(render) {
    this.renderTravel = () => render(this.travel.querySelector(".body"));
  }
};
var CLOCK_RATE = 60;
var PHASES = [
  // hour, sun colour, shade, sky tint, warm, day
  [0, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [4.5, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [6, [1.08, 0.84, 0.7], [0.44, 0.52, 0.72], [0.82, 0.7, 0.72], 1, 0.7],
  [8, [1.1, 1.08, 1.02], [0.47, 0.67, 0.83], [0.99, 1.01, 1.03], 0.47, 1],
  [12, [1.11, 1.1, 1.05], [0.47, 0.68, 0.83], [0.99, 1.01, 1.03], 0.4, 1],
  [16, [1.1, 1.08, 1.02], [0.48, 0.66, 0.82], [0.99, 1, 1.02], 0.47, 1],
  [18.3, [1.15, 0.78, 0.55], [0.4, 0.4, 0.6], [0.92, 0.7, 0.62], 1, 0.75],
  [19.6, [0.7, 0.55, 0.62], [0.28, 0.3, 0.52], [0.45, 0.4, 0.58], 0.7, 0.3],
  [21, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [24, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0]
];
var lerp3 = (a, b, t, out2) => out2.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
var GameClock = class {
  constructor(day = 1, hour = 8) {
    this.day = day;
    this.hour = hour;
    this.paused = false;
  }
  update(dt) {
    if (this.paused) return;
    this.hour += dt / CLOCK_RATE;
    if (this.hour >= 24) {
      this.hour -= 24;
      this.day++;
    }
    this.apply();
  }
  apply() {
    let i = 0;
    while (PHASES[i + 1][0] <= this.hour) i++;
    const a = PHASES[i], b = PHASES[i + 1], t = (this.hour - a[0]) / (b[0] - a[0]);
    lerp3(a[1], b[1], t, shared.uSunCol.value);
    lerp3(a[2], b[2], t, shared.uShade.value);
    lerp3(a[3], b[3], t, shared.uSkyTint.value);
    shared.uWarm.value = a[4] + (b[4] - a[4]) * t;
    shared.uDay.value = a[5] + (b[5] - a[5]) * t;
  }
  get label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    const part = h < 5 ? "\uC0C8\uBCBD" : h < 11 ? "\uC544\uCE68" : h < 14 ? "\uB0AE" : h < 18 ? "\uC624\uD6C4" : h < 21 ? "\uC800\uB141" : "\uBC24";
    return `${this.day}\uC77C\uCC28 ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} \xB7 ${part}`;
  }
};
var NavGrid = class {
  constructor(x0, z0, x1, z1, cell = 2, outdoorGround = false) {
    Object.assign(this, { x0, z0, cell, outdoorGround });
    this.edgeCache=new Map();
    this.w = Math.ceil((x1 - x0) / cell);
    this.h = Math.ceil((z1 - z0) / cell);
    const N = this.w * this.h;
    this.g = new Float32Array(N);
    this.ok = new Uint8Array(N);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, o = j * this.w + i;
      const g = groundAt(x,z,outdoorGround?heightfieldTriangle(x,z)+.6:400);
      this.g[o] = g;
      this.ok[o] = waterLevel(x, z, g) - g < 0.3 && !occupiedAt(x, z, g, 0.5) ? 1 : 0;
    }
    // Do not delete an otherwise valid cell just because ONE neighbor is on
    // a different terrace. Height differences are checked per traversed edge.
    this.maxRise = 1.65; // 0.825 m/m per 2m cell, beneath PLAYER step limit
    this.pathCache = new Map();
    this.search = {gs:new Float32Array(N), from:new Int32Array(N), closed:new Uint8Array(N)};
  }
  invalidatePaths() {
    this.pathCache.clear();this.edgeCache.clear();
  }
  idx(x, z) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  center(o) {
    return [this.x0 + (o % this.w + 0.5) * this.cell, this.z0 + (Math.floor(o / this.w) + 0.5) * this.cell];
  }
  outdoorPoint(x,z,y=400) {
    if(!Number.isFinite(x)||!Number.isFinite(z)||this.idx(x,z)<0)return null;
    const h=heightfieldTriangle(x,z),g=groundAt(x,z,y===400?h+.6:y+.65);
    return Number.isFinite(g)&&Math.abs(g-h)<=.7&&waterLevel(x,z,g)-g<.3&&!occupiedAt(x,z,g,.4)?{x,y:g,z}:null;
  }
  outdoorSegment(a,b) {
    if(!a||!b)return false;
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.5));
    if(steps>4096)return false;
    let y=a.y;
    for(let i=1;i<=steps;i++){
      const t=i/steps,p=this.outdoorPoint(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,y);
      if(!p||Math.abs(p.y-y)>.65)return false;y=p.y;
    }
    return Math.abs(y-b.y)<=.8;
  }
  outdoorEdge(a,b) {
    const key=a+':'+b;
    if(this.edgeCache.has(key))return this.edgeCache.get(key);
    const ok=this.outdoorSegment(this.outdoorPoint(...this.center(a)),this.outdoorPoint(...this.center(b)));
    this.edgeCache.set(key,ok);
    if(this.edgeCache.size>32768)this.edgeCache.delete(this.edgeCache.keys().next().value);
    return ok;
  }
  outdoorEndpoint(p,reverse=false) {
    const o=this.idx(p.x,p.z);
    if(o<0)return -1;
    const i=o%this.w,j=Math.floor(o/this.w),candidates=[];
    for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){
      const ni=i+di,nj=j+dj;
      if(ni<0||nj<0||ni>=this.w||nj>=this.h)continue;
      const cell=nj*this.w+ni;
      if(!this.ok[cell])continue;
      const [x,z]=this.center(cell);
      candidates.push({cell,distance:Math.hypot(p.x-x,p.z-z)});
    }
    candidates.sort((a,b)=>a.distance-b.distance||a.cell-b.cell);
    for(const {cell} of candidates){
      const q=this.outdoorPoint(...this.center(cell));
      if(q&&(reverse?this.outdoorSegment(q,p):this.outdoorSegment(p,q)))return cell;
    }
    return -1;
  }
  nearestOpen(o) {
    if (o >= 0 && this.ok[o]) return o;
    const i0 = o % this.w, j0 = Math.floor(o / this.w);
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = i0 + di, j = j0 + dj;
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
      if (this.ok[j * this.w + i]) return j * this.w + i;
    }
    return -1;
  }
  los(a, b) {
    if(this.outdoorGround)return this.outdoorSegment(this.outdoorPoint(...this.center(a)),this.outdoorPoint(...this.center(b)));
    const [ax, az] = this.center(a), [bx, bz] = this.center(b), n = Math.ceil(Math.hypot(bx - ax, bz - az) / (this.cell * 0.5));
    let prev = a;
    for (let k = 1; k <= n; k++) {
      const o = this.idx(ax + (bx - ax) * k / n, az + (bz - az) * k / n);
      if (o < 0 || !this.ok[o] || Math.abs(this.g[o] - this.g[prev]) > this.maxRise) return false;
      prev = o;
    }
    return true;
  }
  path(x0, z0, x1, z1) {
    const origin=this.outdoorGround?this.outdoorPoint(x0,z0):null,destination=this.outdoorGround?this.outdoorPoint(x1,z1):null;
    if(this.outdoorGround&&(!origin||!destination))return null;
    if(this.outdoorGround&&this.outdoorSegment(origin,destination))return [[x1,z1]];
    const s=this.outdoorGround?this.outdoorEndpoint(origin):this.nearestOpen(this.idx(x0,z0));
    const t=this.outdoorGround?this.outdoorEndpoint(destination,true):this.nearestOpen(this.idx(x1,z1));
    if (s < 0 || t < 0) return null;
    // Cache only static grid cells, not exact endpoints or mutable NPC arrays.
    const key = s + ":" + t + ":" + this.maxRise;
    const cached = this.pathCache.get(key);
    if (cached) {
      this.pathCache.delete(key);
      this.pathCache.set(key, cached);
      return cached.map(o => this.center(o)).concat([[x1, z1]]);
    }
    const W = this.w, {gs, from, closed} = this.search;
    gs.fill(Infinity); from.fill(-1); closed.fill(0);
    const heap = [], push = (o, f) => {
      heap.push([f, o]);
      let i = heap.length - 1;
      while (i > 0) {
        const p = i - 1 >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (; ; ) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top[1];
    };
    const ti = t % W, tj = Math.floor(t / W), hcost = (o) => {
      const dx = Math.abs(o % W - ti), dz = Math.abs(Math.floor(o / W) - tj);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    gs[s] = 0;
    push(s, hcost(s));
    let found = false, iter = 0;
    while (heap.length && iter++ < 6e4) {
      const o = pop();
      if (closed[o]) continue;
      closed[o] = 1;
      if (o === t) {
        found = true;
        break;
      }
      const i = o % W, j = Math.floor(o / W);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= this.h) continue;
        const p = nj * W + ni;
        if (!this.ok[p] || closed[p] || Math.abs(this.g[p] - this.g[o]) > this.maxRise) continue;
        if (di && dj && (
          !this.ok[j * W + ni] || !this.ok[nj * W + i] ||
          Math.abs(this.g[j * W + ni] - this.g[o]) > this.maxRise ||
          Math.abs(this.g[nj * W + i] - this.g[o]) > this.maxRise
        )) continue;
        if(this.outdoorGround&&!this.outdoorEdge(o,p))continue;
        const c = gs[o] + (di && dj ? 1.414 : 1);
        if (c < gs[p]) {
          gs[p] = c;
          from[p] = o;
          push(p, c + hcost(p));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let o = t; o !== -1; o = from[o]) cells.push(o);
    cells.reverse();
    const out2 = [cells[0]];
    for (let k = 1; k < cells.length; k++) if (!this.los(out2[out2.length - 1], cells[k])) out2.push(cells[k - 1]);
    out2.push(cells[cells.length - 1]);
    this.pathCache.set(key, out2);
    if (this.pathCache.size > 128) this.pathCache.delete(this.pathCache.keys().next().value);
    return out2.map((o) => this.center(o)).concat([[x1, z1]]);
  }
};
var NAMED = [
  {
    id: "bran",
    name: "\uBE0C\uB780",
    title: "\uD56D\uB9CC \uAD00\uB9AC\uC778",
    day: [[0, "home"], [6, "harbor_office", "stand"], [12, "quay", "wander"], [14, "harbor_office", "stand"], [19, "inn", "stand"], [22, "home"]],
    lines: { first: ["\uC0C8\uB85C \uC628 \uC5BC\uAD74\uC774\uAD70.", "\uC785\uD56D\uC138\uB294 \uC870\uD569\uC5D0\uC11C \uC77C\uAC70\uB9AC \uBC1B\uC544\uC11C \uAC1A\uB3C4\uB85D."], day: ["\uBC30\uAC00 \uB2A6\uB294\uAD70. \uBC14\uB78C\uC774 \uBC14\uB00C\uC5C8\uC5B4.", "\uBD80\uB450\uC5D0\uC11C \uB6F0\uC9C0 \uB9C8."], night: ["\uC774 \uC2DC\uAC04\uC5D4 \uBD80\uB450 \uCABD\uC740 \uC704\uD5D8\uD574."] }
  },
  {
    id: "sera",
    role: "guild",
    name: "\uC138\uB77C",
    title: "\uC870\uD569 \uC811\uC218\uC6D0",
    day: [[0, "home"], [7, "guild_desk", "stand"], [12, "stall_b", "work"], [13, "guild_desk", "stand"], [19, "inn", "stand"], [21, "home"]],
    lines: { first: "\uACAC\uC2B5 \uB4F1\uB85D\uC774\uC694? \uC774\uB984 \uC801\uACE0, \uC758\uB8B0\uD310\uC740 \uC800\uCABD. \uCC98\uC74C\uC5D4 \uCC44\uC9D1\uBD80\uD130 \uD558\uC138\uC694.", day: ["\uC624\uB298 \uC758\uB8B0\uD310 \uC0C8\uB85C \uBD99\uC5C8\uC5B4\uC694.", "\uB2E4\uCE58\uBA74 \uC218\uB3C4\uC6D0 \uAC00\uC138\uC694. \uC870\uD569\uC740 \uCE58\uB8CC \uC548 \uD574\uC918\uC694."], night: ["\uC811\uC218\uB294 \uB0B4\uC77C \uC544\uCE68\uC5D0\uC694."] }
  },
  {
    id: "goram",
    role: "smith",
    name: "\uACE0\uB78C",
    title: "\uB300\uC7A5\uC7A5\uC774",
    day: [[0, "home"], [6, "smithy", "work"], [12, "inn_yard", "stand"], [13, "smithy", "work"], [20, "inn", "stand"], [23, "home"]],
    lines: { first: "\uBE48\uC190\uC774\uBA74 \uBCFC\uC77C \uC5C6\uB2E4. \uC1E0 \uAC00\uC838\uC640.", day: ["\uCE7C\uC740 \uD718\uB450\uB974\uB294 \uB188 \uC190 \uB530\uB77C \uB9DD\uAC00\uC9C0\uC9C0."], night: ["\u2026\uBD88 \uAEBC\uC84C\uB2E4. \uB0B4\uC77C \uC640."] }
  },
  {
    id: "miel",
    role: "inn",
    name: "\uBBF8\uC5D8",
    title: "\uC5EC\uAD00 \uC8FC\uC778",
    day: [[0, "inn", "stand"], [9, "stall_a", "work"], [11, "inn_yard", "work"], [24, "inn", "stand"]],
    lines: { first: "\uBC29\uC740 \uD558\uB8FB\uBC24 \uC740\uD654 \uC14B. \uC678\uC0C1\uC740 \uC548 \uB3FC\uC694. \uC815\uB9D0\uB85C\uC694.", day: ["\uB3D9\uAE30\uB4E4\uC740 \uBC8C\uC368 \uB098\uAC14\uC5B4\uC694. \uBD80\uC9C0\uB7F0\uD558\uC8E0."], night: ["\uB2A6\uC5C8\uB124\uC694. \uB530\uB73B\uD55C \uAD6D \uB0A8\uC558\uC5B4\uC694."] }
  },
  {
    id: "tino",
    role: "rival",
    name: "\uD2F0\uB178",
    title: "\uACAC\uC2B5 \uBAA8\uD5D8\uAC00",
    day: [[0, "home"], [6, "guild_board", "stand"], [8, "north_gate", "wander"], [17, "fountain_bench", "stand"], [19, "inn", "stand"], [23, "home"]],
    lines: { first: "\uB108\uB3C4 \uAC19\uC740 \uBC30\uB85C \uC654\uC9C0? \uB204\uAC00 \uBA3C\uC800 \uC815\uC2DD \uB418\uB098 \uBCF4\uC790.", day: ["\uB4E4\uAC1C \uC870\uC2EC\uD574. \uD574 \uC9C0\uBA74 \uB5BC\uB85C \uB2E4\uB140.", "\uB09C \uBC8C\uC368 \uC758\uB8B0 \uB450 \uAC1C \uD588\uB2E4."], night: ["\uB0B4\uC77C\uC740 \uBD81\uCABD \uACE0\uC6D0 \uAC00\uBCFC \uAC70\uC57C."] }
  },
  {
    id: "iva",
    name: "\uC774\uBC14",
    title: "\uACBD\uBE44\uB300\uC7A5",
    day: [[0, "plaza", "wander"], [6, "west_gate", "stand"], [10, "plaza", "wander"], [14, "quay", "wander"], [18, "north_gate", "stand"], [22, "plaza", "wander"]],
    lines: { first: "\uC678\uC9C0\uC778. \uBB38\uC81C \uC77C\uC73C\uD0A4\uBA74 \uB2E4\uC74C \uBC30\uB85C \uB3CC\uB824\uBCF4\uB0B8\uB2E4.", day: ["\uD604\uC0C1\uAE08 \uBD99\uC740 \uB188 \uBCF4\uBA74 \uC54C\uB824."], night: ["\uBC24\uC5D4 \uC131\uBB38 \uBC16\uC73C\uB85C \uD63C\uC790 \uB098\uAC00\uC9C0 \uB9C8."] }
  }
];
var JOBS = {
  vendor: { n: 3, day: (s) => [[0, "home"], [7, s, "work"], [18, "inn_yard", "wander"], [21, "home"]], lines: ["\uC2F1\uC2F1\uD574\uC694, \uBCF4\uACE0 \uAC00\uC694!", "\uC624\uB298 \uBC14\uB2E4\uAC00 \uC794\uC794\uD574\uC11C \uC0DD\uC120\uC774 \uB9CE\uC544\uC694."] },
  docker: { n: 4, day: () => [[0, "home"], [6, "pier_b", "work"], [12, "quay", "wander"], [13, "pier_a", "work"], [19, "inn", "wander"], [22, "home"]], lines: ["\uBE44\uCF1C, \uC9D0 \uB4E4\uC5B4\uAC04\uB2E4!", "\uD3ED\uD48D\uCCA0 \uC624\uAE30 \uC804\uC5D0 \uB2E4 \uC2E4\uC5B4\uC57C \uD574."] },
  folk: { n: 7, day: () => [[0, "home"], [8, "plaza", "wander"], [11, "stall_c", "wander"], [14, "fountain_bench", "wander"], [17, "quay", "wander"], [20, "home"]], lines: ["\uC870\uD569 \uC0AC\uB78C\uC774\uC5D0\uC694? \uB4E4\uAC1C \uC880 \uC5B4\uB5BB\uAC8C \uD574\uC918\uC694.", "\uB300\uC218 \uAF43\uC774 \uD544 \uB54C\uAC00 \uB410\uB294\uB370.", "\uC694\uC998 \uC720\uC801 \uCABD\uC5D0\uC11C \uC774\uC0C1\uD55C \uC18C\uB9AC\uAC00 \uB09C\uB300\uC694."] },
  kid: { n: 3, scale: 0.72, day: () => [[0, "home"], [9, "fountain_bench", "wander"], [13, "quay", "wander"], [16, "plaza", "wander"], [19, "home"]], lines: ["\uBAA8\uD5D8\uAC00\uB2E4! \uCE7C \uC788\uC5B4\uC694?", "\uBC14\uC704\uB0A0\uAC1C \uB465\uC9C0 \uBCF8 \uC801 \uC788\uC5B4\uC694?"] },
  guard: { n: 2, day: () => [[0, "north_gate", "stand"], [8, "plaza", "wander"], [16, "west_gate", "stand"]], lines: ["\uD1B5\uD589\uC99D \uC788\uB098?", "\uC218\uC0C1\uD55C \uAC74 \uBCF4\uACE0\uD574."] }
};
var NAMES = ["\uC624\uB80C", "\uD558\uB098", "\uD53C\uD2B8", "\uB8E8\uC0AC", "\uB378", "\uB9C8\uB974\uCF54", "\uBE44\uBE44", "\uC0AC\uC0E4", "\uD1A0\uB9C8", "\uC5D0\uB9B0", "\uB178\uC544", "\uCE74\uC774", "\uB80C", "\uC720\uB9AC", "\uB3C4\uB9B0", "\uD398\uC774", "\uC2E4\uB77C", "\uBCF4\uB974"];
function townsfolk() {
  const r = mulberry32(31), out2 = [];
  let k = 0, added = 0;
  // Additional Kael residents are appended, preserving all original IDs and spawn order.
  const extraCounts = { docker: 8, folk: 12, guard: 5 };
  const extraNames = ["라온","미라","다온","에단","리나","유안","세린","로엔","하린","아린","엘로","마린","루엔","나리","소라","이안","카린","레온","리아","아벨","하엘","테오","시온","노엘","엘린"];
  for (const extra of [false,true]) for (const [job, J] of Object.entries(JOBS)) for (let i = extra ? J.n : 0; i < J.n + (extra ? extraCounts[job] ?? 0 : 0); i++) {
    const stall2 = ["stall_a", "stall_b", "stall_c"][i % 3];
    // Reassign surplus guards without changing stable cast IDs.
    const civilian=job==="guard"&&i>=3,effectiveJob=civilian?"folk":job,effective=JOBS[effectiveJob];
    out2.push({
      id: `${job}${i}`,
      name: extra ? extraNames[added++] : NAMES[k++ % NAMES.length],
      appearanceTitle: civilian ? "\uACBD\uBE44\uBCD1" : undefined,
      title: { vendor: "\uC0C1\uC778", docker: "\uBD80\uB450 \uC77C\uAFBC", folk: "\uC8FC\uBBFC", kid: "\uC544\uC774", guard: "\uACBD\uBE44\uBCD1" }[effectiveJob],
      scale: J.scale ?? 0.94 + r() * 0.1,
      role: job === "vendor" ? "vendor" : void 0,
      dialogueRole:effectiveJob,
      day: distributedResidentDay(effectiveJob,civilian?i+16:i,effective.day(stall2)),
      lines: { day: effective.lines, night: ["\uC774\uC81C \uB4E4\uC5B4\uAC00 \uBD10\uC57C\uC9C0."] },
      minor: true
    });
  }
  return out2;
}
// Do not submit distant residents to the mobile GPU or its shadow pass.
var SHOW = 105;
var LOD0 = 14;
var LOD1 = 38;
var SHADOW = 12;
function residentLOD(distance, detail, current) {
  // Keep the current mesh within 1 m of its boundary.
  const near = LOD0 * detail + (current === 0 ? 1 : current == null ? 0 : -1);
  const far = LOD1 * detail + (current === 2 ? -1 : current == null ? 0 : 1);
  return distance < near ? 0 : distance < far ? 1 : 2;
}
var Townsfolk = class {
  constructor(scene, region, makeCharacter) {
    this.places = region.places;
    this.strictTown=!!region.townV14;
    this.unresolvedPlaces=region.townV14?.unresolvedPlaces??new Set();
    this.scene=scene;this.makeCharacter=makeCharacter;
    this.nextModelAt=0;
    const B2 = BOUNDS;
    this.nav = region.townV14?.nav || World.kaelNav || new NavGrid(B2.x0, B2.z0, B2.x1, B2.z1, 2);
    const r = mulberry32(5), houses = [...TOWN.houses].sort(() => r() - 0.5);
    this.list = (region===SERNBELD?[...NAMED,...townsfolk()]:(region.residents??[])).map((def, i) => {
      const appearance = resolveNpcAppearance(def.appearanceTitle?{...def,title:def.appearanceTitle}:def);
      def.gender = appearance.gender;
      def.character = appearance.character;
      // Resident data/schedules are cheap and stay live regardless of mesh residency.
      const ch = null;
      const home = region===SERNBELD?(houses[i % Math.max(1, houses.length)]?.door ?? this.places.plaza):(this.places[def.homePlace??'rest']??this.places.plaza);
      const a = r() * Math.PI * 2, randomRadius = 1.2 + r() * 2.2, rad=def.placeJitter??randomRadius;
      return {
        def,
        ch,
        home,
        jitter: [Math.cos(a) * rad, Math.sin(a) * rad],
        x: 0,
        y: 0,
        z: 0,
        yaw: r() * 6,
        path: null,
        pi: 0,
        entry: null,
        hidden: false,
        wait: 0,
        talkT: 0,
        lineI: 0,
        speed: 0,
        poseOffset: i * .61803398875 % 1,
        rnd: mulberry32(100 + i)
      };
    });
    this.queue = [];
    this.quality = GRAPHICS.high;
    this.facing = new Vector3();
  }
  ensureActor(n) {
    if(n.ch||n.modelFailed)return n.ch;
    try{
      const ch=this.makeCharacter(n.def.character,{scale:n.def.scale??1});
      ch.group.position.set(n.x,n.y,n.z);ch.group.rotation.y=n.yaw;ch.group.visible=false;
      this.scene.add(ch.group);n.ch=ch;return ch;
    }catch(error){
      n.modelFailed=true;console.error("Resident model failed: "+n.def.id,error);return null;
    }
  }
  entry(def, h) {
    const schedule=def.dayVariants?.find(v=>this.living?.regionSignal?.(v.signal)>=v.minimum)?.day??def.day;
    let e = schedule[0];
    for (const d of schedule) if (d[0] <= h) e = d;
    return e;
  }
  spot(n, e) {
    if (e[1] === "home") return n.home;
    const p = this.places[e[1]] ?? (this.strictTown?null:this.places.plaza);
    return p?[p[0] + n.jitter[0], p[1] + n.jitter[1]]:[NaN,NaN];
  }
  // place everyone where their schedule says, without walking (load / time skip)
  settle(hour) {
    this.simulation?.invalidate();
    this.living?.clearGroups();
    this.queue.length = 0;
    const placed=[];
    for(const n of this.list)n.social=null;
    for (const n of this.list) {
      if(this.living?.managed(n.def.id)){placed.push(n);continue;}
      n.entry = this.entry(n.def, hour);
      const [x, z] = this.spot(n, n.entry);
      const center=this.places[n.entry[1]]??this.places.plaza;
      const p=n.entry[2]==='wander'?this.pickWanderPoint(n,center,placed):null;
      const key=n.entry[1]==='home'?n.def.homePlace:n.entry[1];
      const target=this.strictTown&&!this.unresolvedPlaces.has(key)?this.activityPoint(x,z):null;
      const waiting=this.strictTown&&!target&&!p;
      const safe=waiting?((n.initialized&&this.activityPoint(n.x,n.z,n.y))||(!this.unresolvedPlaces.has(n.def.homePlace)&&this.activityPoint(...n.home))||this.activityPoint(...this.places.plaza)):null;
      if(waiting&&!safe)throw Error('No safe resident holding point: '+n.def.id);
      n.x = safe?.x??p?.x??x;
      n.z = safe?.z??p?.z??z;
      n.y = safe?.y??p?.y??target?.y??groundAt(x, z, 400);
      n.initialized=true;n.travelTarget=waiting?[x,z]:null;n.routeRetry=waiting?3+n.rnd()*5:0;n.routeFailure=waiting?'unresolved_destination':null;
      n.path = null;n.pi=0;n.speed=0;n.wait=2+n.rnd()*18;
      n.hidden = !waiting && n.entry[1] === "home";
      placed.push(n);
    }
  }
  pickWanderPoint(n,center,others=this.list) {
    return pickResidentWanderPoint(center,{random:n.rnd,pointAt:(x,z)=>this.activityPoint(x,z),available:(x,z)=>residentDestinationClear(n,x,z,others,this.queue)});
  }
  queueWander(n) {
    const center=this.places[n.entry[1]]??this.places.plaza;
    const p=this.pickWanderPoint(n,center);
    if(!p){n.wait=3+n.rnd()*5;return false;}
    this.goTo(n,p.x,p.z,true);
    n.wait=1e9;
    return true;
  }
  activityPoint(x,z,y=400) {
    if(this.strictTown&&this.nav.outdoorPoint)return this.nav.outdoorPoint(x,z,y);
    if(!Number.isFinite(x)||!Number.isFinite(z)||this.nav.idx(x,z)<0)return null;
    const i=this.nav.idx(x,z);
    if(this.strictTown&&!this.nav.ok[i])return null;
    const h=this.strictTown?heightfieldTriangle(x,z):null;
    const g=groundAt(x,z,y===400?(this.strictTown?h+.6:400):y+.65);
    if(this.strictTown&&Math.abs(g-h)>.7)return null;
    if(!Number.isFinite(g)||waterLevel(x,z,g)-g>=.3||occupiedAt(x,z,g,.4))return null;
    return {x,y:g,z};
  }
  activitySegment(a,b) {
    if(this.strictTown&&this.nav.outdoorSegment)return this.nav.outdoorSegment(a,b);
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.5));
    if(steps>4096)return false;
    let y=a.y;
    for(let i=1;i<=steps;i++){
      const t=i/steps,p=this.activityPoint(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,y);
      if(!p||Math.abs(p.y-y)>.65)return false;y=p.y;
    }
    return Math.abs(y-b.y)<=.8;
  }
  validActivityPath(n,path) {
    let a=this.activityPoint(n.x,n.z,n.y);
    if(!a||!Array.isArray(path)||!path.length||path.length>4096)return false;
    for(const [x,z] of path){const b=this.activityPoint(x,z,a.y);if(!b||!this.activitySegment(a,b))return false;a=b;}
    return true;
  }
  restoreActivity(cache,regionId,clock) {
    const records=cache?.regionId===regionId&&cache.day===clock.day?cache.entries:null;
    const pointAt=(...args)=>this.activityPoint(...args);
    for(const n of this.list){
      if(this.living?.managed(n.def.id))continue;
      const spot=this.spot(n,n.entry),stamp=residentActivityStamp(n.entry,spot);
      const r=records&&Object.hasOwn(records,n.def.id)?records[n.def.id]:null;
      const clear=(x,z)=>residentDestinationClear(n,x,z,this.list,this.queue);
      const targetClear=r?.target===null||(Array.isArray(r?.target)&&r.target.length===2&&clear(...r.target));
      if(r&&(n.entry[2]!=='wander'||clear(r.x,r.z)&&targetClear)&&restoreResidentActivity(n,r,{stamp,spot,pointAt,queue:(...args)=>this.goTo(...args,true)}))continue;
      const center=this.places[n.entry[1]]??this.places.plaza;
      seedResidentActivity(n,{pointAt,segment:(a,b)=>this.activitySegment(a,b),available:(x,z)=>Math.hypot(x-center[0],z-center[1])<=11&&clear(x,z)});
    }
  }
  checkpointActivity(regionId,clock,force=false) {
    const entries=Object.create(null),pending=new Map(this.queue.map(([n,x,z])=>[n,[x,z]]));
    for(const n of this.list){
      if(this.living?.managed(n.def.id)||n.social||n.routeFailure||!n.entry||n.entry!==this.entry(n.def,clock.hour))continue;
      const record=captureResidentActivity(n,residentActivityStamp(n.entry,this.spot(n,n.entry)),pending.get(n));
      if(record)entries[n.def.id]=record;
    }
    return residentActivityCache.write(regionId,clock.day,entries,Date.now(),force);
  }
  // A short, validated approach to a conversation circle. Managed actors keep
  // their scheduler-owned world positions.
  prepareConversation(ids,groupId,player) {
    const members=ids.map(id=>this.list.find(n=>n.def.id===id));
    if(members.some(n=>!n||n.hidden||n.social||n.path||n.talkT>0))return false;
    const center={x:members.reduce((v,n)=>v+n.x,0)/members.length,z:members.reduce((v,n)=>v+n.z,0)/members.length};
    const memberSet=new Set(members),radius=members.length===2?.76:members.length===3?.86:1;
    const sorted=[...members].sort((a,b)=>Math.atan2(a.z-center.z,a.x-center.x)-Math.atan2(b.z-center.z,b.x-center.x)||a.def.id.localeCompare(b.def.id));
    let targets=null;
    if(members.some(n=>this.living?.managed(n.def.id))){
      if(members.some((a,i)=>members.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.z-b.z)>2||Math.hypot(a.x-b.x,a.z-b.z)<.65)))return false;
      targets=sorted.map(n=>({x:n.x,y:n.y,z:n.z}));
    }else{
      const start=Math.atan2(sorted[0].z-center.z,sorted[0].x-center.x);
      for(const rotation of [0,.25,-.25,.5,-.5]){
        const trial=sorted.map((n,i)=>{
          const angle=start+rotation+i*Math.PI*2/sorted.length;
          return this.activityPoint(center.x+radius*Math.cos(angle),center.z+radius*Math.sin(angle),n.y);
        });
        if(trial.some((q,i)=>!q||Math.abs(q.y-sorted[i].y)>.55||!this.activitySegment(sorted[i],q)||
          Math.hypot(q.x-player.x,q.z-player.z)<.85||
          this.list.some(n=>!memberSet.has(n)&&!n.hidden&&Math.abs(n.y-q.y)<1.1&&Math.hypot(n.x-q.x,n.z-q.z)<.85)))continue;
        if(trial.some((a,i)=>trial.slice(i+1).some(b=>!this.activitySegment(a,b))))continue;
        targets=trial;break;
      }
    }
    if(!targets)return false;
    for(let i=0;i<sorted.length;i++){
      const n=sorted[i],target=targets[i];
      n.social={groupId,members,target,origin:{x:n.x,y:n.y,z:n.z},entry:n.entry,arrived:Math.hypot(n.x-target.x,n.z-target.z)<.06,returning:false};
    }
    return true;
  }
  socialStep(n,dt,player) {
    const social=n.social,target=social.target,dx=target.x-n.x,dz=target.z-n.z,d=Math.hypot(dx,dz);
    if(d<=.06){social.arrived=true;return 0;}
    const step=Math.min(d,1.25*dt),x=n.x+dx/d*step,z=n.z+dz/d*step;
    const blocked=p=>Math.abs((p.y??n.y)-n.y)<1.1&&Math.hypot(x-p.x,z-p.z)<.68&&Math.hypot(x-p.x,z-p.z)<Math.hypot(n.x-p.x,n.z-p.z);
    if(blocked(player.pos)||this.list.some(other=>other!==n&&!other.hidden&&blocked(other)))return 0;
    const q=this.activityPoint(x,z,n.y);
    if(!q||Math.abs(q.y-n.y)>.5){if(!social.returning)this.living?.leaveGroup(n.def.id);return 0;}
    n.x=x;n.y=q.y;n.z=z;n.yaw=turn(n.yaw,Math.atan2(dx,dz),dt*6);
    social.arrived=d-step<=.06;
    return dt>0?step/dt:0;
  }
  faceConversation(n,dt) {
    const peers=n.social.members.filter(m=>m!==n),speaker=this.groupSpeech?.get(n.def.id);
    const look=peers.find(m=>m.def.id===speaker)??{x:peers.reduce((v,m)=>v+m.x,0)/peers.length,z:peers.reduce((v,m)=>v+m.z,0)/peers.length};
    n.yaw=turn(n.yaw,Math.atan2(look.x-n.x,look.z-n.z),dt*5);
  }
  goTo(n, x, z, strict=false) {
    if(this.strictTown){strict=true;n.travelTarget=[x,z];n.routeRetry=0;}
    const pending = this.queue.findIndex(job => job[0] === n);
    if (pending >= 0) this.queue[pending] = [n, x, z, strict];
    else this.queue.push([n, x, z, strict]);
  }
  // Refresh only when routes change, the observer crosses its margin, or a warp occurs.
  // Unmanaged legacy residents keep their original frame-based movement.
  prepareSimulation(player,camPos,hour=this.hour??12) {
    if(!this.living?.presentationBounds)return this.list;
    if(!this.simulation)this.simulation=createResidentSimulationSet(this.list,{
      managed:n=>this.living.managed(n.def.id),
      boundsFor:n=>this.living.presentationBounds(n.def.id),
      protectedActor:n=>!!n.social||n.talkT>0||this.activeSpeaker?.()===n.def.id
    });
    const result=this.simulation.refresh({player:player.pos,camera:camPos,range:this.quality.npcRange,
      revision:this.living.presentationRevision(),teleportId:player.teleportId});
    this.simulationCamera=camPos;
    this.simulationActors=result.active;
    for(const n of result.exited){
      n.simSleeping=true;n.poseAge=null;
      if(n.ch){n.ch.group.visible=false;n.ch._residentGesture?.suspend();}
    }
    for(const n of result.entered){
      n.simSleeping=false;
      if(!this.living.managed(n.def.id))continue;
      const pos=this.living.presentationPosition(n.def.id),status=this.living.activity(n.def.id);
      if(!pos)continue;
      n.x=pos.x;n.y=pos.y;n.z=pos.z;n.managedActivity=status;
      n.speed=status?.travel&&status.phase==='running'?residentWalkSpeed(n.def.scale):0;
      const e=this.entry(n.def,hour);
      n.hidden=!status?.travel&&!!n.home&&Math.hypot(n.x-n.home[0],n.z-n.home[1])<.03&&(status?.placeId==='home'||status?.phase==='decision'&&e[1]==='home');
      if(n.ch){n.ch.group.position.set(n.x,n.y,n.z);n.ch.group.rotation.y=n.yaw;}
    }
    return result.active;
  }
  simulationStats(){return this.simulation?.stats()??{total:this.list.length,active:this.list.length,sleeping:0,rebuilds:0};}
  update(dt, t, hour, player, camPos, camera) {
    const actors=this.living?.presentationBounds?this.prepareSimulation(player,camPos,hour):this.list;
    const facing = camera ? this.facing.set(0, 0, -1).applyQuaternion(camera.quaternion) : null;
    let pendingModel=null,pendingDistance=Infinity;
    // Budget aggregate path work; preserve FIFO and guarantee one job progresses.
    const deadline = performance.now() + 2.5;
    for (let k = 0; k < 3 && this.queue.length && (k === 0 || performance.now() < deadline); k++) {
      const [n, x, z, strict] = this.queue.shift();
      if(this.living?.managed(n.def.id))continue;
      const wander=strict&&n.entry?.[2]==='wander';
      if(wander&&!residentDestinationClear(n,x,z,this.list,this.queue)){n.path=null;n.pi=0;n.wait=3+n.rnd()*5;continue;}
      const key=n.entry?.[1]==='home'?n.def.homePlace:n.entry?.[1];
      const unresolved=this.strictTown&&(this.unresolvedPlaces.has(key)||!this.activityPoint(x,z));
      const direct=!unresolved&&strict&&this.validActivityPath(n,[[x,z]]);
      const path=unresolved?null:direct?[[x,z]]:this.nav.path(n.x,n.z,x,z);
      if(strict&&!direct&&!this.validActivityPath(n,path)){
        if(this.strictTown){n.path=null;n.pi=0;n.speed=0;n.routeFailure=unresolved?'unresolved_destination':'blocked_route';n.routeRetry=3+n.rnd()*5;continue;}
        if(wander){n.path=null;n.pi=0;n.wait=3+n.rnd()*5;continue;}
        const [sx,sz]=this.spot(n,n.entry);
        n.x=sx;n.z=sz;n.y=groundAt(sx,sz,400);n.hidden=n.entry[1]==='home';
        n.path=null;n.pi=0;n.wait=2+n.rnd()*18;n.speed=0;continue;
      }
      n.path=path??[[x,z]];n.pi=0;n.routeFailure=null;
    }
    for (const n of actors) {
      const managed=this.living?.managed(n.def.id)===true;
      const e = this.entry(n.def, hour);
      if (!managed&&e !== n.entry) {
        this.living?.leaveGroup(n.def.id);
        n.social=null;
        n.entry = e;
        if(this.strictTown){n.path=null;n.pi=0;n.travelTarget=null;n.routeFailure=null;n.routeRetry=0;this.queue=this.queue.filter(job=>job[0]!==n);}
        const [x, z] = this.spot(n, e);
        if (n.hidden) {
          n.hidden = false;
          if(!this.strictTown){[n.x, n.z] = n.home;n.y = groundAt(n.x, n.z, 400);}
        }
        if(e[2]==='wander'){
          n.path=null;n.pi=0;
          this.queue=this.queue.filter(job=>job[0]!==n);
          this.queueWander(n);
        }else this.goTo(n, x, z);
      }
      let moving = false, movingSpeed = 0;
      const groupId=this.living?.groupFor(n.def.id),speakingToPlayer=n.talkT>0||this.activeSpeaker?.()===n.def.id;
      if(n.social&&!n.social.returning&&n.social.groupId!==groupId){
        if(!managed&&n.social.entry===n.entry&&n.entry?.[2]!=="wander"&&Math.hypot(n.x-n.social.origin.x,n.z-n.social.origin.z)>.08){
          n.social.target=n.social.origin;n.social.returning=true;n.social.arrived=false;
        }else{n.social=null;n.wait=Math.max(n.wait,3+n.rnd()*5);}
      }
      if (speakingToPlayer) {
        n.talkT = Math.max(0,n.talkT - dt);
        n.yaw = turn(n.yaw, Math.atan2(player.pos.x - n.x, player.pos.z - n.z), dt * 6);
      } else if(n.social&&!managed){
        if(!n.social.arrived){movingSpeed=this.socialStep(n,dt,player);moving=movingSpeed>0;}
        if(n.social?.returning){if(n.social.arrived)n.social=null;}
        else if(n.social?.arrived)this.faceConversation(n,dt);
      } else if(managed){
        const status=this.living.activity(n.def.id),pos=this.living.presentationPosition(n.def.id);
        n.managedActivity=status;
        if(pos){
          const dx=pos.x-n.x,dz=pos.z-n.z,dist=Math.hypot(dx,dz);
          moving=!!status?.travel&&dist>.001;
          if(moving){n.yaw=turn(n.yaw,Math.atan2(dx,dz),dt*5);movingSpeed=Math.min(residentWalkSpeed(n.def.scale),dist/Math.max(dt,.001));}
          n.x=pos.x;n.y=pos.y;n.z=pos.z;
          n.hidden=!status?.travel&&!!n.home&&Math.hypot(n.x-n.home[0],n.z-n.home[1])<.03&&(status?.placeId==='home'||status?.phase==='decision'&&e[1]==='home');
          n.path=null;n.travelTarget=null;n.routeFailure=null;
          n.entry=[e[0],status?.placeId??e[1],status?.travel?'travel':status?.kind==='work'?'work':'stand'];
        }
      } else if (n.path && n.pi < n.path.length) {
        const [tx, tz] = n.path[n.pi], dx = tx - n.x, dz = tz - n.z, d2 = Math.hypot(dx, dz);
        const pd = Math.hypot(player.pos.x - n.x, player.pos.z - n.z);
        const blockedByPlayer = pd < 1.1 && dx * (player.pos.x - n.x) + dz * (player.pos.z - n.z) > 0;
        if (d2 < (this.strictTown ? .02 : .3)) n.pi++;
        else if (!blockedByPlayer) {
          const sp = residentWalkSpeed(n.def.scale), step = Math.min(d2, sp * dt);
          movingSpeed = dt>0 ? step/dt : 0;
          const nx=n.x+dx/d2*step,nz=n.z+dz/d2*step;
          const next=this.strictTown?this.activityPoint(nx,nz,n.y):null;
          if(this.strictTown&&(!next||Math.abs(next.y-n.y)>.65||!this.activitySegment(n,next))){
            n.path=null;n.pi=0;n.routeFailure='blocked_segment';n.routeRetry=3+n.rnd()*5;movingSpeed=0;
          }else{
          n.x=nx;n.z=nz;
          moving = true;
          n.yaw = turn(n.yaw, Math.atan2(dx, dz), dt * 5);
          n.y += ((next?.y??groundAt(n.x, n.z, n.y + 0.6)) - n.y) * Math.min(1, dt * 12);
          }
        }
        if (n.path&&n.pi >= n.path.length) {
          n.path = null;n.travelTarget=null;n.routeFailure=null;
          if (n.entry[1] === "home") n.hidden = true;
          n.wait = 6 + n.rnd() * 14;
        }
      } else if(this.strictTown&&n.travelTarget&&n.routeFailure){
        if((n.routeRetry-=dt)<=0){if(n.entry[2]==="wander"){n.travelTarget=null;n.routeFailure=null;this.queueWander(n);}else this.goTo(n,...this.spot(n,n.entry),true);}
      } else if (n.entry[2] === "wander" && !this.living?.groupFor(n.def.id) && (n.wait -= dt) <= 0) {
        this.queueWander(n);
      }
      if(managed&&groupId&&n.social&&!speakingToPlayer&&!moving)this.faceConversation(n,dt);
      const candidateContact=managed&&this.workContacts?.[n.managedActivity?.placeId];
      const activityKind=n.managedActivity?.kind;
      const workContact=candidateContact&&(!candidateContact.actorId||candidateContact.actorId===n.def.id)&&!n.managedActivity.travel&&n.managedActivity.phase==='running'&&!speakingToPlayer&&!groupId&&
        (candidateContact.kind==='work'&&activityKind==='work'||candidateContact.kind==='seat'&&activityKind==='rest')?candidateContact:null;
      if(workContact&&Math.hypot(n.x-workContact.position[0],n.z-workContact.position[1])<.04)n.yaw=turn(n.yaw,workContact.facing,dt*5);
      n.speed += ((moving ? movingSpeed : 0) - n.speed) * Math.min(1, dt * 8);
      const dxCam = n.x - camPos.x, dzCam = n.z - camPos.z;
      const d = Math.hypot(dxCam, dzCam);
      // Keep a generous margin for peripheral vision, especially on portrait screens.
      // Only the active simulation set reaches this point; off-camera meshes are culled.
      const inFront = !facing || d < 4 || dxCam * facing.x + (n.y + .9 - camPos.y) * facing.y + dzCam * facing.z > -Math.max(1, d * .12);
      const vis = !n.hidden && d < this.quality.npcRange && inFront;
      if(!n.ch){
        if(!n.modelFailed&&!n.hidden&&(vis||d<8||d<this.quality.npcRange+12&&inFront)&&d<pendingDistance){pendingModel=n;pendingDistance=d;}
        continue;
      }
      const g=n.ch.group;
      g.visible = vis;
      if (!vis) {
        n.poseAge = null;
        n.ch._residentGesture?.suspend();
        continue;
      }
      g.position.set(n.x, n.y, n.z);
      g.rotation.y = n.yaw;
      const lod = residentLOD(d, this.quality.npcDetail, n.lod);
      if (lod !== n.lod) {
        n.ch.setLOD(lod);
        n.lod = lod;
      }
      const casts=d < (typeof IS_MOBILE!=='undefined'&&IS_MOBILE?7:SHADOW);
      if(n.castsShadow!==casts){n.ch.setShadow(casts);n.castsShadow=casts;}
      n.ch.speed = n.speed;
      const speaker=this.groupSpeech?.get(n.def.id);
      n.ch.residentSocial={mode:speakingToPlayer||speaker===n.def.id?"speaker":groupId&&n.social?.arrived?"listener":"idle",seed:n.poseOffset??0};
      n.ch.residentActivity=managed?n.managedActivity:null;
      n.ch.residentWorkContact=workContact&&Math.hypot(n.x-workContact.position[0],n.z-workContact.position[1])<.04&&Math.abs(Math.atan2(Math.sin(n.yaw-workContact.facing),Math.cos(n.yaw-workContact.facing)))<.12?workContact:null;
      const interval = n.talkT > 0 || d < 12 ? 0 : d < 28 ? 1/20 : 1/10;
      n.poseAge = (n.poseAge ?? interval * n.poseOffset) + dt;
      if (n.poseAge >= interval) {
        n.ch.animate(Math.min(.12, n.poseAge), t);
        n.poseAge = 0;
      }
    }
    // At most one resident model per frame/interval, closest visible first.
    // Never gate the loading overlay, chooser or resident simulation on all models.
    if(pendingModel&&t>=this.nextModelAt){
      this.ensureActor(pendingModel);this.nextModelAt=t+.08;
    }
  }
  // The same live condition gates candidate creation and execution.
  canReach(n,player) {
    if(!n||n.simSleeping||n.hidden||!n.ch||this.living?.canTalk(n.def.id)===false||player.mode!=="walk"||player.swimming||Math.abs(n.y-player.pos.y)>=1.8)return false;
    const dx=n.x-player.pos.x,dz=n.z-player.pos.z,d=Math.hypot(dx,dz);
    return d<2.6&&(dx*(-Math.sin(player.yaw))+dz*(-Math.cos(player.yaw)))/(d||1)>.2&&(!this.canTalk||this.canTalk(n,player));
  }
  // nearest person in front of the player within reach
  candidate(player) {
    let best=null,bd=2.6;
    for(const n of (this.living?.presentationBounds?this.prepareSimulation(player,this.simulationCamera??player.pos):this.list)) {
      if(!this.canReach(n,player))continue;
      const d=Math.hypot(n.x-player.pos.x,n.z-player.pos.z);
      if(d<bd){best=n;bd=d;}
    }
    return best&&{dist:bd,kind:"npc",verb:"\uB300\uD654",label:best.def.name,act:()=>this.talk(best,player)};
  }
  talk(n,player) {
    if(!this.canReach(n,player))return false;
    const met=Save.data.met??(Save.data.met={});
    const line=selectNpcLine(n.def,{met:!!met[n.def.id],cursor:n.lineI,hour:this.hour??12,custom:this.lineFor?.(n.def)})??{text:'안녕하세요.',first:false,nextCursor:n.lineI};
    if(this.living?.beginTalk(n.def.id)===false)return false;
    const groupLine=this.living?.participationLine?.(n.def.id);
    if(groupLine){n.talkT=5;if(n.ch)n.ch.talk=2.4;this.onSay?.(n.def,groupLine);return true;}
    if(line.first)met[n.def.id]=1;
    n.lineI=line.nextCursor;
    n.talkT=5;
    if(n.ch)n.ch.talk=2.4;
    n.path&&(n.wait=0);
    this.state?.recordTalk(n.def.id,{lineI:n.lineI,...this.now?.()});
    this.onSay?.(n.def,line.text);
    Save.write();
    return true;
  }
  // Dynamic residents participate in the same horizontal contact solver.
  // Their navigation must not teleport or inject velocity into the player.
  playerContacts(p) {
    const out=[];
    for(const n of (this.living?.presentationBounds?this.prepareSimulation(p,this.simulationCamera??p.pos):this.list)){
      // The physical resident exists independently of its render mesh/LOD.
      if(n.hidden||Math.abs(p.pos.y-n.y)>2||Math.hypot(p.pos.x-n.x,p.pos.z-n.z)>2)continue;
      const scale=n.def.scale??1;
      out.push({type:"cyl",x:n.x,z:n.z,r:Math.max(.12,.62*scale-PLAYER.radius),bot:n.y,top:n.y+1.72*scale,walk:false});
    }
    return out;
  }
  labels(camera, player, now = 0, allowAmbient = true, groupLines = []) {
    const out2 = [], nearby = [], groupBubbles=new Map(groupLines.map(l=>[l.speakerId,l]));
    for (const n of this.simulationActors??this.list) {
      if (n.hidden||!n.ch) continue;
      const dx=n.x-player.pos.x,dz=n.z-player.pos.z,d=Math.hypot(dx,dz);
      const groupLine=groupBubbles.get(n.def.id),maxDistance=groupLine?23:11;
      if (d > maxDistance) continue;
      const label={id:n.def.id,name:n.def.name,title:n.def.title,x:n.x,y:n.y+1.95*(n.def.scale??1),z:n.z,d,maxDistance};
      if(groupLine&&n.ch.group.visible)label.utterance=groupLine.text;
      out2.push(label);
      const forward = (-Math.sin(player.yaw)*dx-Math.cos(player.yaw)*dz)/(d||1);
      if (d <= 6 && Math.abs(n.y-player.pos.y)<1.8 && forward>.15 && n.ch.group.visible) nearby.push({n,label});
    }
    if (!allowAmbient||groupLines.length) { this.ambient=null; return out2; }
    const eligible = id => nearby.find(entry=>entry.n.def.id===id);
    if (this.ambient) {
      const speaker=eligible(this.ambient.speakerId);
      if(now>=this.ambient.expiresAt || !speaker) this.ambient=null;
      else if(now>=(this.ambient.nextSightCheck??0)) {
        if(this.canTalk&&!this.canTalk(speaker.n,player))this.ambient=null;
        else this.ambient.nextSightCheck=now+.25;
      }
    }
    if (!this.ambient && now >= (this.ambientNext??0) && nearby.length) {
      const visible=nearby.sort((a,b)=>a.label.d-b.label.d).find(({n})=>!this.canTalk||this.canTalk(n,player));
      if(!visible){this.ambientNext=now+.5;return out2;}
      const {n}=visible;
      const pool=npcLinePool(n.def,this.hour??12);
      if (pool.length) {
        const index=this.ambientIndex??0; this.ambientIndex=index+1;
        this.ambient={speakerId:n.def.id,text:pool[index%pool.length],expiresAt:now+4.5,nextSightCheck:now+.25};
      }
      this.ambientNext=now+14;
    }
    if (this.ambient) eligible(this.ambient.speakerId).label.utterance=this.ambient.text;
    return out2;
  }
};
var turn = (a, b, k) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * Math.min(1, k);
};
var MAX_ACTIVE = 3;
var Guild = {
  get state() {
    return Save.data.guild;
  },
  board(day) {
    const townRevision=World.region?.townV14?.revision??null;
    if (Save.data.board?.day === day&&(Save.data.board.townRevision??null)===townRevision) return Save.data.board.list;
    const r = mulberry32(day * 7919 + 13), pool = [...(townRevision?STARTER_TOWN_REQUESTS:REQUEST_TEMPLATES)].sort(() => r() - 0.5);
    const taken = new Set(Save.data.requests.map((q) => q.tpl));
    const list = pool.filter((t) => !taken.has(t.id)).slice(0, 5).map((t, k) => {
      const qty = t.qty[0] + Math.floor(r() * (t.qty[1] - t.qty[0] + 1));
      const base = 2 + ITEMS[t.item].value * qty * 1.5;
      const reward = Math.round(base * RISK[t.risk].mult);
      return { id: `${townRevision?"town-":""}d${day}_${k}`, tpl: t.id, title: t.title, giver: t.giver, item: t.item, qty, risk: t.risk, reward, desc: t.desc };
    });
    Save.data.board = { day, list, townRevision };
    return list;
  },
  accept(q) {
    if (Save.data.requests.length >= MAX_ACTIVE || Save.data.requests.some((a) => a.id === q.id)) return false;
    Save.data.requests.push(q);
    Save.write();
    return true;
  },
  progress(q) {
    return Inventory.count(q.item);
  },
  isAccepted(q) {
    return Save.data.requests.some((a) => a.id === q.id);
  },
  ready(q) {
    return this.progress(q) >= q.qty;
  },
  readyList() {
    return Save.data.requests.filter((q) => this.ready(q));
  },
  turnIn() {
    const done = this.readyList();
    let pay = 0;
    for (const q of done) {
      if (q.item && !Inventory.take(q.item, q.qty)) continue;
      pay += q.reward;
      this.state.merit += q.risk;
      this.state.done++;
      Save.data.requests = Save.data.requests.filter((a) => a.id !== q.id);
    }
    Wallet.add(pay);
    Save.write();
    return { count: done.length, pay };
  },
  // the other newcomer keeps working whether you do or not
  advanceRival(day) {
    const rv = Save.data.rival;
    while (rv.day < day) {
      rv.day++;
      rv.done += 1 + Math.floor(mulberry32(rv.day * 31)() * 3);
    }
  }
};
var INN_PRICE = 3;
var Society = class {
  constructor({ ui, clock, folk, region }) {
    Object.assign(this, { ui, clock, folk, region });
    this.boardPos = region.places.guild_board;
  }
  line(def) {
    const G = Guild.state, rv = Save.data.rival;
    if (def.role === "guild") {
      if (!G.registered) return Save.data.met[def.id] ? "\uB4F1\uB85D\uBD80\uD130 \uD558\uC138\uC694. \uC774\uB984\uB9CC \uC4F0\uBA74 \uB3FC\uC694." : null;
      if (Guild.readyList().length) return "\uB2E4 \uD574\uC654\uC5B4\uC694? \uBCF4\uC5EC\uC918\uC694.";
      if (G.merit >= 6) return "\uC694\uC998 \uC2E4\uC801 \uAD1C\uCC2E\uB124\uC694. \uC774\uB300\uB85C\uBA74 \uC2EC\uC0AC \uBC1B\uC744 \uC218 \uC788\uACA0\uC5B4\uC694.";
    }
    if (def.role === "rival" && Save.data.met[def.id]) {
      return G.done > rv.done ? `\u2026${G.done}\uAC1C? \uC0DD\uAC01\uBCF4\uB2E4 \uBE60\uB974\uB124. \uB450\uACE0 \uBD10.` : `\uB09C \uBC8C\uC368 \uC758\uB8B0 ${rv.done}\uAC1C\uC9F8\uB2E4. \uB10C ${G.done}\uAC1C?`;
    }
    return null;
  }
  choices(def) {
    const o=[];
    // Existing services remain available for unmanaged historical residents.
    // For the current town they depend on the actual scheduler job/location.
    const activity=this.folk?.living?.managed(def.id)?this.folk.living.activity(def.id):null;
    const open=places=>!this.folk?.living?.managed(def.id)||!!activity&&!activity.travel&&activity.kind==='work'&&['running','paused'].includes(activity.phase)&&places.includes(activity.placeId);
    if(def.role==="guild"&&open(['guild'])) {
      if(!Guild.state.registered)o.push({id:"guild.register",label:"\uACAC\uC2B5 \uB4F1\uB85D"});
      else {
        const n=Guild.readyList().length;
        if(n)o.push({id:"guild.report",label:`의뢰 보고 (${n})`});
        o.push({id:"guild.board",label:"\uC758\uB8B0\uD310 \uBCF4\uAE30"});
      }
    }
    // Every authored craft worker and the farm opens its own ledger offers at its real workplace (shared production table).
    const productionPlace=Object.hasOwn(STARTER_PRODUCTION_PLACES,def.id)?STARTER_PRODUCTION_PLACES[def.id]:undefined;
    if(productionPlace&&open([productionPlace])||def.role==="smith"&&open(['workshop'])||def.role==="vendor"&&open(['market','northTrade'])||def.id==='starter-cook-01'&&open(['restaurant'])||def.id==='starter-herbalist-01'&&open(['herbalist'])&&Inventory.count('roadside_mugwort','npc:starter-vendor-01')>=2){
      const merchant="npc:"+def.id;
      for(const offer of Inventory.merchantOffers(merchant)){
        const id=offer.definitionId,it=ITEMS[id];
        if(offer.customerBuyPrice!==null&&offer.stockRecordIds.length)
          o.push({id:"shop.buy",kind:"item",itemId:id,label:`${it.name} 구매 · 은화 ${offer.customerBuyPrice}`,quote:JSON.stringify([offer,Inventory.holdingsFor(merchant).filter(h=>offer.stockRecordIds.includes(h.record.id))])});
        if(Inventory.canSell(merchant,id))
          o.push({id:"shop.sell",kind:"item",itemId:id,label:`${it.name} 1개 판매 · 은화 ${offer.customerSellPrice}`,quote:JSON.stringify([offer,Inventory.holdingsFor(Inventory.player).filter(h=>h.record.definitionId===id)])});
      }
    }
    if(def.role==="inn"&&open(['inn']))o.push({id:"inn.sleep",label:`하룻밤 묵기 · 은화 ${INN_PRICE}`});
    const formatRequest=(choice,request=choice)=>{
      const name=ITEMS[request.definitionId]?.name??request.definitionId;
      const verb=request.id==="living.request.accept"?"수락":request.id==="living.request.abandon"?"포기":"제출";
      const target=choice.targetNpcId?this.folk.list.find(n=>n.def.id===choice.targetNpcId)?.def.name:null;
      return {...choice,kind:"item",iconItemId:request.definitionId,label:`${target?target+" · ":""}${verb}: ${choice.label}${verb==="포기"?"":` · ${name} ${request.quantity}개 / 품질 ${request.minimumQuality} 이상 / 은화 ${request.reward}`}`};
    };
    for(const request of this.folk?.living?.requestChoices(def.id)??[])o.push(formatRequest(request));
    for(const choice of this.folk?.living?.participationChoices?.(def.id)??[])o.push(choice.requestChoice?formatRequest(choice,choice.requestChoice):choice);
    return o;
  }
  options(def) {
    return this.choices(def).map(choice=>({...choice,act:()=>this.executeChoice(def,choice)}));
  }
  topicService(def,choice) {
    const capture={id:def.id,text:undefined},prior=this.ui.speechCapture;
    this.ui.speechCapture=capture;
    try{
      const result=this.executeChoice(def,choice);
      return {...result,text:capture.text,close:result.reason==='unreachable'||result.ok&&capture.text===undefined};
    }finally{this.ui.speechCapture=prior;}
  }
  topicEffect(def,handlerId,args) {
    const group=handlerId.startsWith('living.group.');
    if(['guild.board','inn.sleep'].includes(handlerId)||Object.keys(args).some(k=>!['npc','itemId'].includes(k))||!group&&args.npc!==undefined&&args.npc!==def.id)return {ok:false,reason:'stale'};
    const choices=this.choices(def).filter(c=>c.id===handlerId&&(args.itemId===undefined||c.itemId===args.itemId)&&(!group||args.npc===undefined||c.sourceNpcId===args.npc||c.targetNpcId===args.npc));
    if(choices.length!==1)return {ok:false,reason:'stale'};
    return this.topicService(def,choices[0]);
  }
  executeChoice(def,choice) {
    let response=null;
    const result=runNpcAction(choice,{
      reachable:()=>this.canInteract?.(def)??false,
      choices:()=>this.choices(def),
      execute:action=>{
        switch(action.id) {
          case "guild.register":return this.register(def);
          case "guild.report":return this.report(def);
          case "guild.board":return this.openBoard();
          case "shop.buy":return this.buy(def,action.itemId);
          case "shop.sell":return this.sell(def,action.itemId);
          case "inn.sleep":return this.sleep(def);
          case "living.request.accept":case "living.request.submit":case "living.request.abandon":response=this.folk?.living?.executeRequest(def.id,action);return response?.ok===true;
          case "living.group.reply":case "living.group.question":case "living.group.share":case "living.group.request":response=this.folk?.living?.executeParticipation(def.id,action);return response?.ok===true;
          default:return false;
        }
      }
    });
    if(choice.id.startsWith("living.request.")||choice.id.startsWith("living.group.")){
      const id=choice.requestChoice?.id??choice.id;
      const message=id==="living.request.accept"?"의뢰를 수락했습니다.":id==="living.request.abandon"?"의뢰를 포기했습니다.":"의뢰를 완료했습니다.";
      if(result.reason!=="unreachable")this.ui.say(def,result.ok?(response?.text??message):"지금은 그 행동을 할 수 없어요.",this.options(def));
      return result;
    }
    if(result.reason==="unavailable")this.ui.say(def,"지금은 그 행동을 할 수 없어요.",this.options(def));
    if(result.reason==="executed"||result.reason==="rejected"){
      this.state?.recordAction(def.id,{id:choice.id,ok:result.ok,day:this.clock.day,hour:this.clock.hour});
      Save.write();
    }
    return result;
  }
  register(def) {
    Guild.state.registered = true;
    Save.write();
    this.ui.say(def, "\uBC14\uB78C\uAE38 \uC870\uD569 \uACAC\uC2B5, \uB4F1\uB85D \uB05D. \uC758\uB8B0\uD310\uC740 \uBC14\uB85C \uC606\uC774\uC5D0\uC694. \uBCF4\uC218\uB294 \uC5EC\uAE30\uC11C \uBC1B\uC544\uC694.");
    return true;
  }
  report(def) {
    const r = Guild.turnIn();
    this.ui.say(def, r.count ? `${r.count}\uAC74 \uD655\uC778\uD588\uC5B4\uC694. \uC740\uD654 ${r.pay}\uB2E2.` : "\uC544\uC9C1 \uB35C \uBAA8\uC558\uB124\uC694.");
    return r.count>0;
  }
  buy(def, id) {
    const result=Inventory.buyDefinition("npc:"+def.id,id);
    if(!result.ok){this.ui.say(def,"재고나 은화가 부족해요.",this.options(def));return false;}
    this.ui.say(def,`${ITEMS[id].name} 구매 · 은화 ${result.total}`,this.options(def));
    return true;
  }
  sell(def,id) {
    const result=Inventory.sellDefinition("npc:"+def.id,id);
    if(!result.ok){this.ui.say(def,"지금은 거래할 수 없어요.",this.options(def));return false;}
    this.ui.say(def,`${ITEMS[id].name} 1개 판매 · 은화 ${result.total}`,this.options(def));
    return true;
  }
  sleep(def) {
    if (!Wallet.spend(INN_PRICE)) {
      this.ui.say(def, "\uC740\uD654 \uC14B\uC774\uC694. \uC678\uC0C1\uC740 \uC548 \uB3FC\uC694.");
      return false;
    }
    this.ui.fade(() => {
      const c = this.clock;
      if (c.hour >= 7) c.day++;
      c.hour = 7;
      c.apply();
      Guild.advanceRival(c.day);
      this.folk.settle(c.hour);
      this.onSlept?.();
      Save.data.clock = { day: c.day, hour: c.hour };
      Save.write();
    }, `${this.clock.day + (this.clock.hour >= 7 ? 1 : 0)}\uC77C\uCC28 \uC544\uCE68`);
    return true;
  }
  openBoard() {
    if(!this.boardPos)return false;
    const list = Guild.board(this.clock.day);
    this.ui.openBoard(list, (q) => {
      Guild.accept(q);
      this.openBoard();
    });
    return true;
  }
  boardCandidate(p) {
    if(!this.boardPos)return null;
    const d = Math.hypot(p.pos.x - this.boardPos[0], p.pos.z - this.boardPos[1]);
    if (d > 2.8 || !Guild.state.registered) return null;
    return { dist: d, kind: "board", verb: "\uBCF4\uAE30", label: "\uC758\uB8B0\uD310", act: () => this.openBoard() };
  }
  goal() {
    if(!this.boardPos)return Save.data.requests.length?'자유 탐험 · 기존 지역 의뢰 보존 중':'자유 탐험 · 주변을 둘러보자';
    const G = Guild.state;
    const ready = Guild.readyList();
    if (ready.length) return `의뢰 보고하기 (${ready.length}건)`;
    const q = Save.data.requests[0];
    if (q) return `${q.title} · ${ITEMS[q.item].name} ${Math.max(0, Math.min(Guild.progress(q), q.qty))}/${q.qty}`;
    if (G.registered && !Inventory.equipped("right") && !Inventory.equipped("left") && G.done >= 1) return "선택: 고람의 대장간에서 무기 마련하기";
    return "자유 탐험 · 채집·거래·대화·모험 중 원하는 활동을 해보자";
  }
};
var COL = { steel: [0.8, 0.84, 0.88], dark: [0.36, 0.3, 0.26], wood: [0.5, 0.38, 0.26], brass: [0.72, 0.58, 0.34] };
function colored(geo, col) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(col, i * 3);
  geo.setAttribute("aCol", new BufferAttribute(c, 3));
  return geo;
}
function merge(parts) {
  const geos = parts.map(([g2, col2, m]) => colored(g2.applyMatrix4(m ?? new Matrix4()), col2));
  const n = geos.reduce((a, g2) => a + g2.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g2 of geos) {
    pos.set(g2.attributes.position.array, o);
    nor.set(g2.attributes.normal.array, o);
    col.set(g2.attributes.aCol.array, o);
    o += g2.attributes.position.array.length;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nor, 3));
  g.setAttribute("aCol", new BufferAttribute(col, 3));
  return g;
}
var T = (x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(...s));
function blade(len, w, th) {
  const g = new CylinderGeometry(w, w, len, 4, 1).applyMatrix4(T(0, len / 2, 0, 0, Math.PI / 4, 0, [1, 1, th / w]));
  const tip = new ConeGeometry(w, w * 2.6, 4).applyMatrix4(T(0, len + w * 1.3, 0, 0, Math.PI / 4, 0, [1, 1, th / w]));
  return [g, tip];
}
var MODELS = {
  dagger: () => {
    const [b, t] = blade(0.2, 0.022, 6e-3);
    return merge([[b, COL.steel], [t, COL.steel], [new BoxGeometry(0.09, 0.016, 0.022), COL.brass], [new CylinderGeometry(0.014, 0.016, 0.1, 6), COL.dark, T(0, -0.055, 0)], [new SphereGeometry(0.02, 6, 4), COL.brass, T(0, -0.11, 0)]]);
  },
  sword: () => {
    const [b, t] = blade(0.62, 0.026, 7e-3);
    return merge([[b, COL.steel], [t, COL.steel], [new BoxGeometry(0.16, 0.02, 0.03), COL.brass], [new CylinderGeometry(0.015, 0.017, 0.15, 6), COL.dark, T(0, -0.08, 0)], [new SphereGeometry(0.024, 6, 4), COL.brass, T(0, -0.16, 0)]]);
  },
  greatsword: () => {const [b,t]=blade(1.04,.055,.012);return merge([[b,COL.steel],[t,COL.steel],[new BoxGeometry(.24,.03,.05),COL.brass],[new CylinderGeometry(.022,.024,.28,8),COL.dark,T(0,-.14,0)],[new SphereGeometry(.03,8,6),COL.brass,T(0,-.29,0)]]);},
  wand: () => merge([[new CylinderGeometry(.025,.018,.85,8),COL.wood,T(0,.35,0)],[new SphereGeometry(.075,10,8),COL.brass,T(0,.82,0)],[new CylinderGeometry(.024,.024,.13,8),COL.dark,T(0,-.065,0)]]),
  bow: () => {const pts=[[0,-.62],[.13,-.42],[.20,-.20],[.22,0],[.20,.20],[.13,.42],[0,.62]],parts=[];for(let i=1;i<pts.length;i++){const [ax,ay]=pts[i-1],[bx,by]=pts[i];parts.push([new CylinderGeometry(.025,.025,Math.hypot(bx-ax,by-ay),6),COL.wood,T((ax+bx)/2-.22,(ay+by)/2,0,0,0,-Math.atan2(bx-ax,by-ay))]);}parts.push([new CylinderGeometry(.004,.004,1.24,5),COL.steel,T(-.22,0,0)]);return merge(parts);},
  axe: () => merge([
    [new CylinderGeometry(0.017, 0.02, 0.5, 6), COL.wood, T(0, 0.12, 0)],
    [new BoxGeometry(0.03, 0.09, 0.05), COL.dark, T(0, 0.33, 0.01)],
    [new CylinderGeometry(0.075, 0.075, 0.016, 12, 1, false, 0, Math.PI), COL.steel, T(0, 0.33, 0.04, Math.PI / 2, 0, 0, [1.1, 1, 1])]
  ])
};
const worldAssetMaterials=createWorldAssetMaterialAdapter(three_module_exports,makeLitMaterial);
async function loadWorldLitGltf(url,profile="metal"){
  const gltf=await new GLTFLoader().loadAsync(url);
  worldAssetMaterials.adapt(gltf.scene,profile);
  return gltf;
}
const attachTrainingVisual=createTrainingPresentation(three_module_exports,loadWorldLitGltf);
const attachSerneldVisual=createTrainingPresentation(three_module_exports,loadWorldLitGltf,serneldWeaponAssets);
function equipmentPresentation(def){
  return serneldWeaponAssets[def.id]?attachSerneldVisual:attachTrainingVisual;
}
function makeEquipmentMesh(def,mat,handleOverride){
  const model=def?.model;
  if(!model||!MODELS[model])return null;
  const weapon=new Mesh(MODELS[model](),mat);
  weapon.userData.handleY=handleOverride??(({sword:-.08,dagger:-.055,greatsword:-.14,bow:0,wand:-.065})[model]??.06);
  return equipmentPresentation(def)(weapon,def);
}
function maktwoAttackSpec(model, dur = 0.7) {
  const ratio = model === "axe" ? [0.36, 0.34, 2.16, 1.24] : model === "sword" ? [0.31, 0.36, 2.16, 1.24] : [0.27, 0.25, 1.73, 1.08];
  const [wind, swing, back, follow] = ratio;
  const reference = wind + swing + (model === "axe" ? 0.36 : model === "sword" ? 0.33 : 0.32);
  const scale = dur / reference;
  return { windup: wind * scale, swing: swing * scale, recover: Math.max(0.08, dur - (wind + swing) * scale), back, follow };
}
function maktwoAttackPose(a) {
  if (!a) return null;
  const spec = a.spec || maktwoAttackSpec(a.w?.model, a.dur);
  const ease3 = (v) => {
    const t = clamp2(v, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const time = a.t, charge = ease3(time / spec.windup);
  const travel = ease3((time - spec.windup) / spec.swing);
  const release = (a.contact?.time ?? spec.windup + spec.swing) + (a.contact?.time !== void 0 ? 0.065 : 0);
  const settle = 1 - ease3((time - release) / spec.recover);
  const arc = a.customVisual ? 0 : time < spec.windup ? 0.27 + (spec.back - 0.27) * charge : a.contact?.arc ?? spec.back - (spec.back + spec.follow) * travel;
  const pull = time < spec.windup ? charge : 1 - ease3(travel / 0.43);
  const extension = a.contact ? a.contact.extension : Math.sin(Math.PI * travel);
  const recoil = a.contact ? Math.sin(Math.PI * clamp2((time - a.contact.time) / 0.13, 0, 1)) : 0;
  return {
    side: a.hand === "right" ? 1 : -1,
    weight: charge * settle,
    arc: (a.customVisual ? 0 : 0.27 + (arc - 0.27) * settle) * (a.hand === "right" ? 1 : -1),
    pull: pull * settle,
    extension: extension * settle,
    recoil,
    travel,
    yaw: a.aimYaw || 0,
    pitch: a.aimPitch || 0
  };
}
function maktwoWorldRay(origin, dir, limit) {
  if(!(limit>0))return 0;
  // Exact finite segment vs. rotated boxes/cylinders. Sampling the static
  // colliders at 10cm intervals missed thin walls and decks completely.
  let best=limit;
  const mx=origin.x+dir.x*limit*.5,mz=origin.z+dir.z*limit*.5;
  const range=Math.hypot(dir.x,dir.z)*limit*.5+.02;
  for(const o of WorldCollision?.activePrimitives?.(mx,mz,range,"camera")??query(mx,mz,range)){
    let lo=0,hi=best;
    function slab(p,d,min,max){
      if(Math.abs(d)<1e-9)return p>=min&&p<=max;
      let a=(min-p)/d,b=(max-p)/d;if(a>b)[a,b]=[b,a];
      lo=Math.max(lo,a);hi=Math.min(hi,b);return lo<=hi;
    }
    if(!slab(origin.y,dir.y,o.bot-.005,o.top+.005))continue;
    if(o.type==="cyl"){
      const x=origin.x-o.x,z=origin.z-o.z,r=o.r+.015;
      const a=dir.x*dir.x+dir.z*dir.z,b=2*(x*dir.x+z*dir.z),c=x*x+z*z-r*r;
      if(a<1e-12){if(c>0)continue;}
      else{
        const d=b*b-4*a*c;if(d<0)continue;
        const s=Math.sqrt(d);
        lo=Math.max(lo,(-b-s)/(2*a));hi=Math.min(hi,(-b+s)/(2*a));
      }
    }else{
      const [x,z]=local(o,origin.x,origin.z);
      const dx=dir.x*o.cos-dir.z*o.sin,dz=dir.x*o.sin+dir.z*o.cos;
      if(!slab(x,dx,-o.hx-.015,o.hx+.015)||!slab(z,dz,-o.hz-.015,o.hz+.015))continue;
    }
    if(lo<=hi&&hi>=0&&lo<=best)best=Math.max(0,lo);
  }
  best=WorldCollision?.meshRay?.(origin,dir,best)??best;
  // Heightfield/treads are still sampled at the original resolution. The
  // expensive static broad phase no longer executes for every sample.
  const terrainHit=d=>origin.y+dir.y*d<playerTerrain(origin.x+dir.x*d,origin.z+dir.z*d)+.055;
  if(terrainHit(0))return 0;
  const steps=Math.max(1,Math.ceil(best/.10));
  for(let j=1;j<=steps;j++){
    const d=best*j/steps;if(!terrainHit(d))continue;
    let a=best*(j-1)/steps,b=d;
    for(let k=0;k<5;k++){const m=(a+b)*.5;if(terrainHit(m))b=m;else a=m;}
    return b;
  }
  return best;
}
function shiftCameraWithinWorld(camera, x, y, z, worldRay=maktwoWorldRay) {
  const distance = Math.hypot(x, y, z);
  if (distance < 1e-3) return;
  const direction = { x: x / distance, y: y / distance, z: z / distance };
  const margin = 0.075;
  const room = worldRay(camera.position, direction, distance + margin);
  const fraction = clamp2((room - margin) / distance, 0, 1);
  camera.position.x += x * fraction;
  camera.position.y += y * fraction;
  camera.position.z += z * fraction;
}
function maktwoAttackCamera(camera, swing, motion, worldRay=maktwoWorldRay) {
  if (!swing || motion <= 0) return;
  const pose = maktwoAttackPose(swing);
  const cy = Math.cos(camera.rotation.y), sy = Math.sin(camera.rotation.y);
  const cp = Math.cos(camera.rotation.x), sp = Math.sin(camera.rotation.x);
  const forward = pose.extension * 0.21 - pose.pull * 0.11 - pose.recoil * 0.085;
  const right = pose.arc * pose.weight * 0.055;
  const up = -pose.weight * 0.036;
  shiftCameraWithinWorld(
    camera,
    (-sy * cp * forward + cy * right + sy * sp * up) * motion,
    (sp * forward + cp * up) * motion,
    (-cy * cp * forward - sy * right + cy * sp * up) * motion,
    worldRay
  );
  camera.rotation.y -= pose.arc * pose.weight * 0.23 * motion;
  camera.rotation.x = clamp2(camera.rotation.x + (pose.pull * 0.061 - pose.extension * 0.1 + pose.recoil * 0.032) * motion, -1.55, 1.55);
}
var ViewModel = class {
  constructor(camera) {
    this.root = new Group();
    this.camera = camera;
    camera.add(this.root);
    this.mat = makeLitMaterial({ vhead: (
      /* glsl */
      `attribute vec3 aCol; varying vec3 vCol;`
    ), vbody: (
      /* glsl */
      `vCol=aCol;`
    ), head: (
      /* glsl */
      `varying vec3 vCol;`
    ), body: (
      /* glsl */
      `alb=vCol; ao=1.;`
    ) });
    this.hands = {};
    for (const side of ["right", "left"]) {
      const g = new Group();
      this.root.add(g);
      this.hands[side] = { g, weapon: null, len: 0, visualKey: null };
    }
    this.trailN = 14;
    this.trail = [];
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(this.trailN * 2 * 3), 3));
    geo.setAttribute("aA", new BufferAttribute(new Float32Array(this.trailN * 2), 1));
    const idx = [];
    for (let i = 0; i < this.trailN - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.trailMesh = new Mesh(geo, new ShaderMaterial({
      vertexShader: "attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying float vA; void main(){ gl_FragColor=vec4(vec3(.85,.97,1.),vA*.55); }",
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide
    }));
    this.trailMesh.frustumCulled = false;
    this.trailMesh.visible = false;
    this.root.add(this.trailMesh);
    this.bob = 0;
  }
  setWeapon(side, def) {
    const h = this.hands[side];
    const visualKey=def?.model?JSON.stringify([def.id,def.model,def.asset]):null;
    if(h.visualKey===visualKey&&h.weapon?.userData.assetState!=='failed')return;
    h.visualKey=visualKey;
    if (h.weapon) {
      h.g.remove(h.weapon);
      h.weapon.geometry.dispose();
      h.weapon = null;
    }
    if (def?.model) {
      h.weapon = makeEquipmentMesh(def,this.mat);
      h.weapon.frustumCulled = false;
      h.weapon.position.set(0, 0.03, 0);
      h.g.add(h.weapon);
      h.len = def.model === "sword" ? 0.7 : def.model === "axe" ? 0.4 : 0.26;
    } else h.len = 0;
  }
  update(dt, swing, moving, visible) {
    this.root.visible = visible;
    this.bob += dt * (moving ? 7.5 : 1.6);
    const by = Math.sin(this.bob * 2) * (moving ? 9e-3 : 3e-3);
    const bx = Math.sin(this.bob) * (moving ? 8e-3 : 2e-3);
    for (const [side, h] of Object.entries(this.hands)) {
      const sign2 = side === "right" ? 1 : -1, active = Boolean(swing && swing.hand === side);
      const p = active ? maktwoAttackPose(swing) : null;
      const weight = p?.weight ?? 0, pull = p?.pull ?? 0, extension = p?.extension ?? 0, recoil = p?.recoil ?? 0;
      const arc = active ? p.arc : 0;
      const idleAngle = -sign2 * 0.38;
      const angle = active ? idleAngle + (arc - idleAngle) * weight : idleAngle;
      const portrait = clamp2((this.camera.aspect || 1) * 0.78, 0.5, 1);
      const yaw = -angle * portrait;
      h.g.position.set(
        sign2 * (0.5 - 0.34 * weight + 0.27 * pull) + bx,
        -0.43 + 0.14 * weight + 0.17 * pull + 0.07 * extension + by,
        -0.68 - 0.48 * weight - 0.18 * extension + 0.35 * pull + 0.09 * recoil
      );
      h.g.rotation.order = "YXZ";
      h.g.rotation.set(
        -1.03 + pull * 0.33 - extension * 0.1 + recoil * 0.03,
        yaw,
        sign2 * (0.07 + 0.1 * weight)
      );
      if (h.len > 0) {
        this.camera.updateMatrixWorld(true);
        const origin = this.camera.localToWorld(h.g.position.clone());
        const axis = new Vector3(0, 1, 0).applyEuler(h.g.rotation);
        const direction = axis.clone().transformDirection(this.camera.matrixWorld);
        const reach = h.len + 0.12;
        const room = maktwoWorldRay(origin, { x: direction.x, y: direction.y, z: direction.z }, reach);
        const retract = Math.max(0, reach - room);
        if (retract > 0) h.g.position.addScaledVector(axis, -retract);
      }
    }
    const geo = this.trailMesh.geometry, pos = geo.attributes.position, al = geo.attributes.aA;
    const hand = swing && this.hands[swing.hand];
    const pose = swing ? maktwoAttackPose(swing) : null;
    const striking = Boolean(hand && hand.len > 0 && pose?.travel > 0 && pose.travel < 1 && pose.weight > 0.45);
    if (striking) {
      hand.g.updateMatrix();
      const tip = new Vector3(0, hand.len, 0).applyMatrix4(hand.g.matrix);
      const mid = new Vector3(0, hand.len * 0.48, 0).applyMatrix4(hand.g.matrix);
      this.trail.unshift([tip, mid]);
      if (this.trail.length > this.trailN) this.trail.pop();
    } else if (this.trail.length) this.trail.splice(0, Math.min(3, this.trail.length));
    this.trailMesh.visible = this.trail.length > 1;
    for (let i = 0; i < this.trailN; i++) {
      const entry = this.trail[Math.min(i, this.trail.length - 1)];
      const alpha = i < this.trail.length ? 1 - i / this.trailN : 0;
      if (entry) {
        pos.setXYZ(i * 2, entry[0].x, entry[0].y, entry[0].z);
        pos.setXYZ(i * 2 + 1, entry[1].x, entry[1].y, entry[1].z);
      }
      al.setX(i * 2, alpha);
      al.setX(i * 2 + 1, alpha * 0.2);
    }
    pos.needsUpdate = al.needsUpdate = true;
  }
};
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
   const power=1+Math.min(.42,Math.log2(1+event.damage/12)*.12)+(event.reaction==='blast'?.12:0);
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
   group.scale.setScalar(power);const number=damageSprite(event,key==='physical'?0xffffff:p.color);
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
function createCombatLoot({scene,regionId,inventory,player,ui,ray,weaponMesh}){
 const reach=1.8,visuals=new Map(),root=new Group();
 root.name='combat-loot';scene.add(root);
 const crystal=new OctahedronGeometry(1),bone=new BoxGeometry(1,1,1),ring=new RingGeometry(.19,.205,24);
 const highlight=new MeshBasicMaterial({color:0xe8d3a3,transparent:true,opacity:.68,depthWrite:false,side:DoubleSide});
 const materials={
  crystal:new MeshStandardMaterial({color:0x9fe8ff,roughness:.32,flatShading:true}),
  bone:new MeshStandardMaterial({color:0xd5c7a8,roughness:.91,flatShading:true})
 };
 let refreshIn=0;
 function remove(id,mesh){mesh.removeFromParent();mesh.userData.weapon?.geometry.dispose();visuals.delete(id);}
 function sync(active){
  const drops=active?inventory.nearbyDrops(regionId,player.pos,22):[],ids=new Set(drops.map(d=>d.recordId));
  for(const [id,mesh] of visuals)if(!ids.has(id))remove(id,mesh);
  for(const drop of drops){
   if(visuals.has(drop.recordId))continue;
   const def=ITEMS[drop.definitionId],model=new Group(),marker=new Mesh(ring,highlight);
   model.name='loot:'+drop.definitionId;model.position.set(drop.point.x,drop.point.y+.035,drop.point.z);
   marker.rotation.x=-Math.PI/2;model.add(marker);
   const weapon=def.kind==='weapon'?weaponMesh?.(def):null;
   if(weapon){weapon.rotation.z=Math.PI*.49;weapon.position.y=.095;weapon.scale.multiplyScalar(.42);model.add(weapon);model.userData.weapon=weapon;}
   else for(let i=0;i<Math.min(3,drop.quantity+1);i++){
    const fragment=drop.definitionId==='serneld_bone';
    const item=new Mesh(fragment?bone:crystal,fragment?materials.bone:materials.crystal);
    item.scale.set(.041,fragment?.035:.11,.042);
    item.rotation.set(i*.36,.62*i,fragment?.7:.24*i);
    item.position.set((i-1)*.085,fragment?.044:.085,i%2*.075);
    model.add(item);
   }
   visuals.set(drop.recordId,model);root.add(model);
  }
 }
 const visible=(pos,drop)=>{
  const eye={x:pos.x,y:pos.y+.9,z:pos.z},dx=drop.point.x-eye.x,dy=drop.point.y+.16-eye.y,dz=drop.point.z-eye.z;
  const distance=Math.hypot(dx,dy,dz);
  return distance<.06||ray(eye,{x:dx/distance,y:dy/distance,z:dz/distance},distance)>=distance-.06;
 };
 function candidate(p){
  if(p.mode!=='walk'||p.swimming||p.stats.current('health')<=0)return null;
  const drop=inventory.nearbyDrops(regionId,p.pos,reach).find(d=>visible(p.pos,d));
  if(!drop)return null;
  const {recordId,definitionId,quantity,point}=drop;
  return {dist:Math.hypot(point.x-p.pos.x,point.y-p.pos.y,point.z-p.pos.z),kind:'item',itemId:definitionId,verb:'줍기',
   label:ITEMS[definitionId].name+(quantity>1?' ×'+quantity:''),act(){
    if(p.mode!=='walk'||p.swimming||p.stats.current('health')<=0||!visible(p.pos,drop))return;
    if(inventory.collectDrop({recordId,regionId,point:p.pos,reach}).ok){
     sync(true);ui.pickup(definitionId,quantity,inventory.count(definitionId));
    }
   }};
 }
 return {candidate,drop(receipt,items,point){
   const result=inventory.dropWorldReward({receipt,items,regionId,point});
   if(result.ok)sync(true);
   return result.ok||result.reason==='already_claimed';
 },update(dt,active=true){
   refreshIn-=dt;if(refreshIn>0&&active)return;
   refreshIn=.18;sync(active);
 },clear(){sync(false);}};
}
const neutralMove={x:0,y:0,mag:0};
const combatNeutralInput={move:()=>neutralMove,consumeJump:()=>false,run:()=>false};
function advanceCombatLocomotion(dt,player,combat,input,contacts){
 if(!reactionLocked(combat.reaction)||player.traversal||player.swimming){
  player.advance(dt,input,contacts,combat.castLocked,!!combat.swing);
  return;
 }
 input.consumeJump();input.consumeDodge();
 if(!combat.reaction.settled)player.advance(dt,combatNeutralInput,contacts,true);
}
function moveCombatPlayer(player,dx,dz){
 const d=Math.hypot(dx,dz),count=Math.max(1,Math.ceil(d/.09)),before=player.pos.clone();
 if(d<=1e-8)return before.set(0,0,0);
 for(let i=0;i<count;i++)player.tryMove(dx/count,dz/count,dx/d,dz/d);
 const applied=player.pos.clone().sub(before);
 player.previousPos.add(applied);player.renderPos.add(applied);
 if(Number.isFinite(player.visualY))player.visualY+=applied.y;
 return applied;
}
function updatePlayerPresentation(dt,t,player,combat,avatars,rig,worldRay=maktwoWorldRay,input=null,allowCombatFollow=false){
 avatars.prepareFrame(dt,combat);
 const authored=avatars.gestureLab?.castFrame, swing=combat.swing;
 const committed=authored?avatars.gestureLab.castYaw-Math.PI:swing?.aimYaw;
 const token=authored?'authored:'+authored.serial:swing??null;
 const follow=rig.combatFollow??=new CombatCameraFollow();
 const enabled=allowCombatFollow&&avatars.mode==='third'&&player.mode==='walk'&&!player.traversal&&!player.renderTraversal&&!player.swimming&&!player.slide&&!combat.downed&&!reactionLocked(combat.reaction);
 // The previous completed pose belongs to the same action only. On its first
 // frame use the committed heading, not stale locomotion or another skill.
 const visual=follow.teleportId===player.teleportId&&follow.poseToken===token?follow.poseYaw:null;
 const target=Number.isFinite(visual)?visual:committed;
 const manual=player.manualLookThisFrame||input?.hasLookPointer?.()||
  (input?.keyboardSteering&&Math.abs(input.groundMove().turn)>0);
 follow.update(dt,player,token,target,manual,enabled);
 player.manualLookThisFrame=false;
 rig.update(dt,player,worldRay,avatars.mode==='third');
 if(player.mode==='walk'&&avatars.mode==='first'&&!player.traversal){
  if(authored){
   // The authored controller owns the action clock; never stack legacy recoil.
   const phase=clamp2(authored.elapsed/.32,0,1);
   rig.cam.rotation.x=clamp2(rig.cam.rotation.x+.04*Math.sin(Math.PI*phase)*rig.motion,-1.55,1.55);
  }else maktwoAttackCamera(rig.cam,combat.swing,rig.motion,worldRay);
 }
 avatars.update(dt,t,combat,true);
 // Sample after animation/pose blending, before any camera visibility fallback.
 follow.poseToken=enabled?token:null;
 follow.poseYaw=enabled&&token!=null?avatars.renderedCombatViewYaw():null;
 avatars.applyThirdCamera(dt,rig);
 avatars.updateTrail(combat);
}
var Combat = class {
  constructor({player,rig,ui,view,onDown,lab=false,thrustProfile,mastery=()=>Save.data.mastery}) {
    var _a;
    Object.assign(this,{player,rig,ui,view,onDown,lab,thrustProfile,mastery});
    this.stats = player.stats;
    this.skillRunner=null;
    this.reaction=null;
    this.swing = null;
    this.next = "right";
    this.queued = false;
    this.inputEpoch=0;
    this.downed = this.hp<=0;
    this.pendingRespawn=this.downed;
    if(!lab)this.refresh();
  }
  get hp(){return this.stats.current('health');}
  get castLocked(){
    const lab=this.authoredRuntime?.gestureLab;
    return !!(this.skillRunner?.isActive()||lab?.paidActive||lab?.castActive||this.swing?.customVisual);
  }
  get inputBusy(){return this.castLocked||!!this.swing||!!this.authoredRuntime?.gestureLab?.active;}
  get max(){return this.stats.maximum('health');}
  get manaCasting(){return !!(this.skillRunner?.hasManaCost?.()||this.authoredRuntime?.gestureLab?.paidManaActive);}
  advanceMana(dt,wasActive=false){this.stats.tick(dt,{only:'mana',manaActive:wasActive||this.manaCasting});}
  startSkill(config,{onStage,onComplete,onCancel,onRelease,basic=false}={}){
    if(!this.canAct()||this.inputBusy){
      const reason=this.downed?'쓰러져서 시전할 수 없어':this.reaction?'피격 경직 중':this.player.swimming?'수영 중에는 시전할 수 없어':
        this.player.traversal||this.player.renderTraversal?'등반 중에는 시전할 수 없어':this.player.slide?'미끄러지는 중에는 시전할 수 없어':
        this.player.dodge?'회피 중에는 시전할 수 없어':this.player.mode!=='walk'?'이동 모드를 확인해 줘':'이전 동작이 끝나면 시전할 수 있어';
      return {ok:false,reason};
    }
    if(!this.resolver)return {ok:false,reason:'combat unavailable'};
    const hand=this.lab||this.weapon("right")!==FISTS||this.weapon("left")===FISTS?"right":"left",w=this.lab?FISTS:this.weapon(hand);
    const thrust=this.thrustProfile??{basePower:w.dmg,reach:w.reach,height:PLAYER.height-.18};
    const authored=(Array.isArray(config?.actions)?config.actions:[{action:config?.baseAction}]).some(a=>a?.action&&a.action!=='thrust');
    const context=()=>this.authoredRuntime?.authoredContext(),aim=createPlayerSkillAim(this.player);
    if(authored){
      if(basic){
        const id=basicFragmentForWeapon(context()?.weaponType);
        if(!id||id!==config.baseAction||!productionSkillFragment(id,context()))return {ok:false,reason:'기본 공격 준비 중'};
      }else{
        const validation=validateSkill(config,skillActorFromStats(this.stats,this.mastery()),context());
        if(!validation.ok)return {ok:false,reason:validation.errors.map(explainSkillError).join(' · ')};
      }
      if(!this.authoredRuntime?.prepareAuthored(aim))return {ok:false,reason:'장착한 무기를 사용할 준비가 아직 안 됐어'};
    }
    const execute=(step,index,receipt)=>{
      if(step.action!=='thrust'){if(this.swing?.customVisual)this.swing=null;if(!this.authoredRuntime.playAuthored(step,index,receipt))this.cancelSkill('행동을 시작할 수 없어 시전 중단');else onStage?.(step,index);return;}
      const p=this.player,{yaw,pitch,forward,assist,intent}=aim.take();
      const origin=()=>({x:p.pos.x,y:p.pos.y+thrust.height,z:p.pos.z});
      const contact=prepareThrustStage({resolver:this.resolver,sourceId:'player',receipt,basePower:thrust.basePower,origin:origin(),forward,reach:thrust.reach,assist,intent,onApproach:v=>this.queueApproach(v)});
      const direction=contact?.direction;
      if(direction)aim.commit(direction);
      const aimYaw=direction?Math.atan2(-direction.x,-direction.z):yaw;
      const aimPitch=direction?Math.atan2(direction.y,Math.hypot(direction.x,direction.z)):pitch;
      const dur=.36/step.speed,spec=maktwoAttackSpec(w.model,dur),strikeTime=spec.windup+spec.swing*.35;
      const turnTime=this.authoredRuntime?.combatTurnDuration?.(aimYaw+Math.PI,aimPitch)??0;
      const release=()=>{
        const result=contact?.release(origin())??null;
        onStage?.(step,index,result);
      };
      this.swing={customVisual:true,hand,w,t:turnTime>1e-6?0:strikeTime,dur,spec,contact:null,aimYaw,aimPitch};
      if(turnTime>1e-6)this.swing.thrust={remaining:turnTime,rate:strikeTime/turnTime,strikeTime,release};
      else release();
    };
    this.authoredCast=authored;this.authoredEquipmentKey=authored?context()?.equipmentKey:null;
    this.onSkillCancel=onCancel;
    this.skillRunner=createResourceSkillRunner({stats:this.stats,mastery:this.mastery,context,onStep:execute,onComplete,onRelease});
    const result=basic?this.skillRunner.startBasic(config.baseAction):this.skillRunner.start(config);if(result.ok&&this.player.stamina<=1e-7){this.player.exhausted=true;this.player.running=false;}return result;
  }
  cycleFor(library){
    if(!this.cycle||this.cycleLibrary!==library){
      this.cycleLibrary=library;
      this.cycle=createSkillCycle({stats:this.stats,mastery:this.mastery,context:()=>this.authoredRuntime?.authoredContext(),start:(config,options)=>this.startSkill(config,options),isBusy:()=>this.inputBusy});
      this.cycleEntry=null;
    }
    const entry=library.equippedCycle(),signature=entry?JSON.stringify([library.equipmentKey?.()??null,entry]):null;
    if(signature!==this.cycleEntry&&this.cycle.load(entry?.config??null).ok)this.cycleEntry=signature;
    return this.cycle;
  }
  equipCycle(library,id){
    const cycle=this.cycleFor(library),entry=id===null?null:library.get(id);
    if(id!==null&&(entry?.version!==3||library.canEquipCycle?.(id)===false))return {ok:false,reason:'invalid cycle'};
    const result=cycle.equip(entry?.config??null);
    if(!result.ok)return result;
    if(!library.equipCycle(id))return {ok:false,reason:'invalid cycle'};
    this.cycleEntry=entry?JSON.stringify([library.equipmentKey?.()??null,entry]):null;return result;
  }
  castCycle(library,options){return this.cycleFor(library).cast(options);}
  prepareBasicMotion(){
    const runtime=this.authoredRuntime;
    if(!runtime||this.lab||this.basicLoading)return;
    const R=this.weapon('right'),L=this.weapon('left');
    const type=R===FISTS?L.model:L===FISTS?R.model:null;
    if(!basicFragmentForWeapon(type)||runtime.authoredContext()?.motionRegistry)return;
    this.basicLoading=Promise.resolve(runtime.loadAuthored()).catch(error=>console.error('Basic attack motion',error)).finally(()=>{this.basicLoading=null;});
  }
  // Short glide that closes the gap to a chosen melee target during wind-up.
  // Uses the same swept player movement as combat reactions.
  queueApproach(v,authored=false){
    if(!v||![v.x,v.z].every(Number.isFinite))return;
    const distance=Math.hypot(v.x,v.z);
    if(distance<.05)return;
    this.approach={x:v.x,z:v.z,elapsed:0,duration:clamp2(.1+distance*.045,.12,.24),done:0,teleportId:this.player.teleportId,authored};
  }
  advanceApproach(dt,authored=false){
    const a=this.approach;if(!a||a.authored!==authored)return null;
    const p=this.player;
    if(a.teleportId!==p.teleportId||p.traversal||p.swimming||p.slide||p.dodge||this.downed||reactionLocked(this.reaction)){this.approach=null;return null;}
    a.elapsed=Math.min(a.duration,a.elapsed+Math.max(0,dt));
    const u=a.elapsed/a.duration,eased=1-(1-u)*(1-u)*(1-u),step=eased-a.done;a.done=eased;
    if(a.elapsed>=a.duration)this.approach=null;
    return step>0?{x:a.x*step,z:a.z*step}:null;
  }
  // Moving or dodging during the final recovery shortens it instead of being ignored.
  hurryRecovery(){
    const lab=this.authoredRuntime?.gestureLab;
    if(!this.recoveryCancelable)return false;
    return lab.hurryRecovery?.()===true;
  }
  get recoveryCancelable(){
    const lab=this.authoredRuntime?.gestureLab;
    return !!(lab?.castActive&&lab.recovering&&!(this.skillRunner?.nextAction?.()??lab.nextPaidAction));
  }
  cancelSkill(reason){
    const before=this.stats.current('mana');
    if(!this.skillRunner?.cancel())return;
    this.inputEpoch++;
    this.approach=null;
    if(this.swing?.thrust)this.swing=null;
    this.queued=false;
    this.onSkillCancel?.(reason,this.stats.current('mana')-before);
  }
  weapon(hand) {
    const item = Inventory.equipped(hand);
    return item && item.wear < 100 ? {...ITEMS[item.definitionId], ...item.stats} : FISTS;
  }
  refresh() {
    this.view.setWeapon("right", this.weapon("right"));
    this.view.setWeapon("left", this.weapon("left"));
    this.prepareBasicMotion();
  }
  equip(id) {
    const result=Inventory.equipSingleDefinition(id);if(result.ok)this.refresh();return result;
  }
  unequip(id) {
    if(Inventory.unequipDefinition(id).ok)this.refresh();
  }
  canAct() {
    return !this.downed && (!this.reaction||!reactionLocked(this.reaction)) && this.player.mode === "walk" && !this.player.dodge && !this.player.swimming && !this.player.traversal && !this.player.renderTraversal && !this.player.slide;
  }
  attack() {
    if(!this.canAct())return;
    if(this.swing&&!this.skillRunner?.isActive()||this.recoveryCancelable){
      this.queued={teleportId:this.player.teleportId,equipmentKey:this.authoredRuntime?.authoredContext()?.equipmentKey};
      this.hurryRecovery();
      return;
    }
    if(this.inputBusy)return {ok:false,reason:'이전 동작이 끝나면 공격할 수 있어'};
    const R = this.weapon("right"), L = this.weapon("left");
    const runtime=this.authoredRuntime,context=runtime?.authoredContext();
    const type=this.lab?context?.weaponType:R===FISTS?L.model:L===FISTS?R.model:null;
    const basicId=runtime?basicFragmentForWeapon(type):null;
    if(basicId){
      if(!context?.motionRegistry){this.prepareBasicMotion();return {ok:false,reason:'기본 공격 준비 중'};}
      return this.startSkill({discipline:'physical',baseAction:basicId,repeat:1,speed:1,power:1,manaInjection:0,energyDistribution:'even'},{basic:true});
    }
    let hand = this.next;
    if (R !== FISTS && L === FISTS) hand = "right";
    else if (L !== FISTS && R === FISTS) hand = "left";
    this.next = hand === "right" ? "left" : "right";
    const w = this.lab?{...FISTS,...(ITEMS[runtime?.gestureLab?.equippedWeapon?.definitionId]??{})}:this.weapon(hand), dur = 1.15 / w.rate;
    const p=this.player,cp=Math.cos(p.pitch),origin={x:p.pos.x,y:p.pos.y+PLAYER.height-.18,z:p.pos.z};
    const intent=p.combatIntent?.()??{x:-Math.sin(p.yaw),z:-Math.cos(p.yaw)};
    const target=this.resolver?.acquire?this.resolver.acquire('player',origin,{intent,range:w.reach+TARGETING.meleeMagnet,halfAngle:TARGETING.meleeHalfAngle}):
      this.resolver?.aim('player',origin,{x:-Math.sin(p.yaw)*cp,y:Math.sin(p.pitch),z:-Math.cos(p.yaw)*cp},{range:w.reach+.25,angle:17});
    const assisted=target?.point;
    if(assisted&&Number.isFinite(target.distance)){
      const glide=approachDistance(target.distance,w.reach),dx=assisted.x-origin.x,dz=assisted.z-origin.z,flat=Math.hypot(dx,dz);
      if(glide>0&&flat>1e-6)this.queueApproach({x:dx/flat*glide,z:dz/flat*glide,targetId:target.id});
    }
    const aimYaw=assisted?Math.atan2(origin.x-assisted.x,origin.z-assisted.z):p.yaw;
    const aimPitch=assisted?Math.atan2(assisted.y-origin.y,Math.hypot(assisted.x-origin.x,assisted.z-origin.z)):p.pitch;
    const spec=maktwoAttackSpec(w.model,dur);
    const turnTime=this.authoredRuntime?.combatTurnDuration?.(aimYaw+Math.PI,aimPitch)??0;
    const windupTime=Math.max(spec.windup,turnTime);
    this.swing = { cast:this.resolver?.begin({sourceId:'player',basePower:w.dmg}), hand, w, t: 0, dur, spec,
      contact: null, hit: false,aimYaw,aimPitch,windupRate:spec.windup/windupTime,windupTurn:turnTime };
    p.faceToward?.(this.swing.aimYaw);
  }
  strike(a, progress) {
    const p = this.player, spec = a.spec, side = a.hand === "right" ? 1 : -1;
    const arc = spec.back - (spec.back + spec.follow) * progress;
    const yaw = (a.aimYaw ?? p.yaw) - arc * side, pitch = a.aimPitch ?? p.pitch;
    const cp = Math.cos(pitch), dir = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const origin = { x: p.pos.x, y: p.pos.y + PLAYER.height - 0.18, z: p.pos.z };
    const reach = a.w.reach * (0.84 + 0.16 * Math.sin(progress * Math.PI));
    const solid = maktwoWorldRay(origin, dir, reach);
    const impact=this.resolver?.segment(a.cast,origin,{x:origin.x+dir.x*reach,y:origin.y+dir.y*reach,z:origin.z+dir.z*reach},.12);
    const contact=impact?Math.hypot(impact.point.x-origin.x,impact.point.y-origin.y,impact.point.z-origin.z):solid;
    if (!impact && solid >= reach - 1e-3) return false;
    a.contact = { time: a.t, arc, distance: contact, extension: clamp2((contact - a.w.reach * 0.75) / 0.62, 0, 0.85) };
    return true;
  }
  hurt(dmg, src) {
    if (this.downed || this.player.mode !== "walk" || !Number.isFinite(dmg) || dmg<=0) return false;
    const applied=-this.stats.applyHealth(-dmg);if(applied<=0)return false;
    const gesture=this.authoredRuntime?.gestureLab;
    const reassembling=gesture?.active==='serneld.combat.reassemble'&&!gesture.recovering;
    const protectedCast=this.hp>0&&this.castLocked&&!reassembling&&!interruptsPlayerCast(src);
    if(!protectedCast&&(!src?.origin||this.react(src))){
      this.rig.dipV-=.7;
    }
    this.ui.hurt(this.hp / this.max, applied / this.max);
    if (this.hp <= 0){if(this.reaction?.record)this.downed=true;else this.down();}
    return true;
  }
  react(hit,reason){
    if(!canReplaceCombatReaction(this.reaction,hit))return false;
    this.inputEpoch++;
    const p=this.player;
    const renderedYaw=this.authoredRuntime?.renderedYaw?.()??((p.heading??p.facingYaw??p.yaw)+Math.PI);
    this.reaction=startCombatReaction(hit,p.pos,renderedYaw,this.authoredRuntime?.authoredContext()?.weaponType);
    p.dodge=null;p.dodgeRequest=0;
    if(this.reaction?.launch&&p.traversal){p.finishTraversal();p.renderTraversal=null;p.onGround=false;}
    this.swing=null;this.queued=false;this.approach=null;
    this.cancelSkill(reason);
    this.authoredRuntime?.stopAuthored();
    return true;
  }
  down({charge=true}={}) {
    this.inputEpoch++;
    this.downed = true;this.pendingRespawn=false;
    this.swing = null;this.queued=false;this.skillRunner?.cancel();
    const lost = charge?Math.floor(Wallet.get() * 0.2):0;
    if(lost>0)Wallet.spend(lost);
    this.ui.fade(() => {
      this.stats.resetHealth();this.reaction=null;this.cycle?.reset();
      this.onDown?.(lost);
      this.downed = false;
      this.ui.hurt(1, 0);
    }, "\uC4F0\uB7EC\uC84C\uB2E4\u2026");
  }
  update(dt,{paused=false}={}) {
    if(paused){this.approach=null;this.queued=false;if(!this.swing?.customVisual)this.swing=null;}
    else{
      const approach=this.advanceApproach(dt);
      if(approach)this.player.displaceCombat(approach.x,approach.z);
    }
    if(this.reaction&&!paused){
      this.reaction=advanceCombatReaction(this.reaction,dt,(dx,dz)=>this.player.displaceCombat(dx,dz),{grounded:this.player.onGround||this.player.swimming});
      if(!this.lab&&this.reaction?.fatal&&this.reaction.settled){this.reaction=null;this.down();}
    }
    dt*=this.player.devCastScale??1;
    const s = this.swing;
    if(s?.customVisual){
      const thrust=s.thrust;
      if(thrust){
        if(!paused&&!this.player.traversal&&!this.player.swimming&&!this.player.slide&&!this.downed){
          const time=Math.min(turnFrameTime(dt),thrust.remaining);
          thrust.remaining-=time;
          s.t+=time*thrust.rate;
          if(thrust.remaining<=1e-9){
            s.t=thrust.strikeTime;
            s.thrust=null;
            thrust.release();
          }
        }
      }else{
        s.t+=dt;
        if(s.t>=s.dur||this.player.traversal||this.player.swimming||this.downed)this.swing=null;
      }
    }else if (s) {
      const old = s.t, spec = s.spec;
      const turning=Math.min(turnFrameTime(dt),s.windupTurn??0);
      s.windupTurn=(s.windupTurn??0)-turning;
      s.t += turning*(s.windupRate??1)+(s.windupTurn>0?0:dt-turning);
      const finish2 = (s.contact ? s.contact.time + 0.065 : spec.windup + spec.swing) + spec.recover;
      if (s.t >= finish2) {
        this.swing = null;
      } else if (!s.customVisual && !s.contact && s.t >= spec.windup && old < spec.windup + spec.swing) {
        const start = clamp2((old - spec.windup) / spec.swing, 0, 1);
        const end = clamp2((s.t - spec.windup) / spec.swing, 0, 1);
        const ease3 = (v) => {
          v = clamp2(v, 0, 1);
          return v * v * v * (v * (v * 6 - 15) + 10);
        };
        const steps = Math.max(1, Math.ceil((ease3(end) - ease3(start)) * (spec.back + spec.follow) / 0.085));
        for (let i = 1; i <= steps; i++) {
          const progress = ease3(start + (end - start) * i / steps);
          if (this.strike(s, progress)) break;
        }
      }
    }
    if(!this.lab&&this.pendingRespawn)this.down({charge:false});
    if(this.skillRunner?.isActive()){
      const context=this.authoredRuntime?.authoredContext();
      const movementAllowsCast=!paused&&!this.downed&&this.player.mode==='walk'&&!this.player.swimming&&!this.player.traversal&&!this.player.renderTraversal&&!this.player.slide;
      const reactionAllowsCast=!interruptsPlayerCast(this.reaction?.hit);
      const equipmentAllowsCast=!this.authoredCast||(context?.equipmentKey===this.authoredEquipmentKey&&context.equipmentKey!==null);
      if(movementAllowsCast&&reactionAllowsCast&&equipmentAllowsCast){
        if(!this.swing?.thrust&&(!this.authoredCast||!this.authoredRuntime?.authoredActive))
          this.skillRunner.advance(dt,this.authoredCast);
      }else{
        this.cancelSkill(paused?'메뉴를 열어 시전 중단':!equipmentAllowsCast?'무기 변경으로 시전 중단':'자세 변경으로 시전 중단');
        if(this.authoredCast)this.authoredRuntime?.stopAuthored();
      }
    }
    if(this.queued&&!this.inputBusy){
      const queued=this.queued;
      this.queued=false;
      if(queued.teleportId===this.player.teleportId&&queued.equipmentKey===this.authoredRuntime?.authoredContext()?.equipmentKey)this.attack();
    }
    const before=this.hp;
    if(!this.lab&&!this.downed)this.stats.tick(dt,{only:'health'});
    if(this.hp!==before)this.ui.hurt(this.hp/this.max,0);
  }
};
var hud = new Hud();
addEventListener("error", (e) => hud.error("\uC624\uB958: " + (e.message || e)));
var nextFrame2 = () => new Promise((r) => requestAnimationFrame(() => r()));
var Minimap = class {
  constructor(canvas2, region) {
    this.canvas = canvas2;
    this.ctx = canvas2.getContext("2d", { alpha: false });
    this.region = region;
    this.size = 128;
    this.tileSize = 160;
    this.ppm = this.size / 220;
    this.tile = document.createElement("canvas");
    this.tileScale = 2;
    this.tile.width = this.tile.height = this.tileSize * this.tileScale;
    this.terrainTile = document.createElement("canvas");
    this.terrainTile.width = this.terrainTile.height = this.tileSize;
    this.terrainCtx = this.terrainTile.getContext("2d", {alpha:false});
    this.heights = new Float32Array(this.tileSize*this.tileSize);
    this.tctx = this.tile.getContext("2d", { alpha: false });
    this.cx = Number.NaN;
    this.cz = Number.NaN;
    this.lastDraw = -Infinity;
    this.regionLabel=document.getElementById("miniMapRegion");
    this.townBuildings=region.townV14?TOWN_V14_LAYOUT.buildings.map(b=>{
      const [x,z]=townProject(b.x,b.z);
      return {...b,x,z,yaw:TOWN_V14_YAW+b.rot*Math.PI/180};
    }):[];
    const kinds={smithy_01:"smith",guild_01:"guild",inn_01:"inn",store_01:"store"};
    this.landmarks=this.townBuildings.filter(b=>kinds[b.id]).map(b=>({...b,kind:kinds[b.id]}));
  }
  point(x, z) {
    return [(x - this.cx) * this.ppm + this.tileSize / 2, (z - this.cz) * this.ppm + this.tileSize / 2];
  }
  rebuild(x, z) {
    this.cx = Math.round(x / 16) * 16;
    this.cz = Math.round(z / 16) * 16;
    const ctx = this.tctx, n = this.tileSize, im = this.terrainCtx.createImageData(n,n), data = im.data;
    const mask = World.mask, gn = GRID_N, cell = CFG.cell, half = HALF, heights = this.heights;
    const clampMap=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      heights[j*n+i]=sampleClamped(this.cx+(i-n/2)/this.ppm,this.cz+(j-n/2)/this.ppm);
    }
    const ramp=[[0,153,163,128],[3,122,144,105],[28,99,127,91],[76,124,137,111],[150,156,155,137]];
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const wx=this.cx+(i-n/2)/this.ppm,wz=this.cz+(j-n/2)/this.ppm,idx=j*n+i,h=heights[idx];
      const gi=clampMap(Math.round((wx+half)/cell),0,gn-1),gj=clampMap(Math.round((wz+half)/cell),0,gn-1),m=(gj*gn+gi)*4;
      // Read the terrain provider directly instead of invoking collision queries per texel.
      let surface=World.surfaceProvider?.waterLevel?.(wx,wz)??CFG.seaLevel;
      const river=World.F?.river;
      if(!World.surfaceProvider&&river?.near(wx,wz)&&river.sample(wx,wz)<river.b*1.2&&river.a-h<3.2)surface=Math.max(surface,river.a);
      const wet=h<surface-.15;
      let r,g,b;
      if(wet){
        const depth=clampMap((surface-h)/18,0,1);
        r=59-depth*19;g=109-depth*29;b=113-depth*17;
      }else{
        let k=0;while(k<ramp.length-2&&h>ramp[k+1][0])k++;
        const a=ramp[k],b2=ramp[k+1],t=clampMap((h-a[0])/(b2[0]-a[0]),0,1);
        r=a[1]+(b2[1]-a[1])*t;g=a[2]+(b2[2]-a[2])*t;b=a[3]+(b2[3]-a[3])*t;
        if(mask&&wx>=-half&&wx<=half&&wz>=-half&&wz<=half){
          if(mask[m+3]>140){r=r*.35+149*.65;g=g*.35+150*.65;b=b*.35+133*.65;}
          else if(mask[m+1]>145||mask[m]>145){r=r*.55+164*.45;g=g*.55+155*.45;b=b*.55+119*.45;}
        }
        const dx=heights[j*n+Math.min(n-1,i+1)]-heights[j*n+Math.max(0,i-1)];
        const dz=heights[Math.min(n-1,j+1)*n+i]-heights[Math.max(0,j-1)*n+i];
        const shade=clampMap((dx+dz)*2.1,-17,17);r+=shade;g+=shade;b+=shade;
      }
      const k=idx*4;data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=255;
    }
    this.terrainCtx.putImageData(im,0,0);
    ctx.save();
    ctx.setTransform(this.tileScale,0,0,this.tileScale,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(this.terrainTile,0,0,n,n);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const roads=this.region.townV14
      ? [...(World.roads||[]),...this.region.townV14.streets.map(s=>({pts:s.worldPts,width:s.w}))]
      : [...(World.roads||[]),...(World.kaelPaths||[])];
    for (const road of roads) {
      if (!road.pts || road.pts.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < road.pts.length; i++) {
        const p = this.point(road.pts[i][0], road.pts[i][1]);
        if (!i) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      const width = Math.max(1.25, (Number.isFinite(road.width)?road.width:3) * this.ppm * .82);
      ctx.strokeStyle = "rgba(91,91,65,.53)";
      ctx.lineWidth = width + 1.25;
      ctx.stroke();
      ctx.strokeStyle = "#d5c7a0";
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (const terrace of (this.region.townV14 ? [] : TERRACES)) {
      ctx.beginPath();
      terrace.poly.forEach((p, i) => {
        const q = this.point(p[0], p[1]);
        if (!i) ctx.moveTo(q[0], q[1]);
        else ctx.lineTo(q[0], q[1]);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(185,190,174,.25)";
      ctx.fill();
      ctx.strokeStyle = "rgba(232,237,221,.69)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (const building of (this.region.townV14 ? this.townBuildings : [...BUILDINGS, ...SKYLINE_BUILDINGS])) {
      const p = this.point(building.x, building.z);
      if (p[0] < -16 || p[0] > n + 16 || p[1] < -16 || p[1] > n + 16) continue;
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(-(building.yaw || 0));
      ctx.fillStyle = "#d4cbb5";
      ctx.fillRect(-building.w * this.ppm / 2, -building.d * this.ppm / 2, building.w * this.ppm, building.d * this.ppm);
      ctx.strokeStyle = "rgba(75,79,63,.78)";
      ctx.lineWidth = .7;
      ctx.strokeRect(-building.w * this.ppm / 2, -building.d * this.ppm / 2, building.w * this.ppm, building.d * this.ppm);
      ctx.restore();
    }
    for (const pier2 of (this.region.townV14 ? [] : PIERS)) {
      const a = this.point(pier2.a[0], pier2.a[1]), b = this.point(pier2.b[0], pier2.b[1]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = "#ad9876";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }
  drawLandmark(ctx,kind,x,y) {
    ctx.save();ctx.translate(x,y);ctx.fillStyle="rgba(32,47,43,.88)";
    ctx.beginPath();ctx.arc(0,0,6.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fcf7e7";ctx.lineWidth=1.25;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();
    if(kind==="smith"){
      ctx.moveTo(-3.7,-1.8);ctx.lineTo(0,-4);ctx.lineTo(3,-1.4);ctx.lineTo(1,0);ctx.lineTo(-2.5,-2.4);ctx.moveTo(.3,-.6);ctx.lineTo(-2.6,3.5);
    }else if(kind==="guild"){
      ctx.moveTo(-2.8,3.8);ctx.lineTo(-2.8,-3.8);ctx.lineTo(3,-3.8);ctx.lineTo(1.5,-1.5);ctx.lineTo(3,.6);ctx.lineTo(-2.8,.6);
    }else if(kind==="inn"){
      ctx.moveTo(-4,3);ctx.lineTo(-4,-3);ctx.moveTo(-4,1.4);ctx.lineTo(4,1.4);ctx.lineTo(4,3);ctx.moveTo(-4,-.8);ctx.lineTo(-1,-.8);ctx.lineTo(-1,1.4);ctx.moveTo(-1,-.8);ctx.lineTo(3.7,-.8);ctx.lineTo(4,1.4);
    }else{
      ctx.moveTo(-3,-1.7);ctx.lineTo(3,-1.7);ctx.lineTo(3.8,3.4);ctx.lineTo(-3.8,3.4);ctx.closePath();ctx.moveTo(-1.6,-1.7);ctx.quadraticCurveTo(-1.6,-5,0,-4);ctx.quadraticCurveTo(1.6,-5,1.6,-1.7);
    }
    ctx.stroke();ctx.restore();
  }
  update(player, now) {
    const pixelSize=Math.min(384,Math.max(this.size,Math.round((this.canvas.clientWidth||this.size)*Math.min(2,globalThis.devicePixelRatio||1))));
    const resized=this.canvas.width!==pixelSize||this.canvas.height!==pixelSize;
    if (!resized && now - this.lastDraw < 50) return;
    this.lastDraw = now;
    if(resized)this.canvas.width=this.canvas.height=pixelSize;
    const { x, z } = player.pos;
    if(!Number.isFinite(x)||!Number.isFinite(z))return;
    const bounds=this.region.townV14?.bounds;
    const inTown=!!bounds&&x>=bounds.x0&&x<=bounds.x1&&z>=bounds.z0&&z<=bounds.z1;
    const label=inTown?"시작 마을":this.region.name;
    if(this.regionLabel.textContent!==label)this.regionLabel.textContent=label;
    if (!Number.isFinite(this.cx) || Math.hypot(x - this.cx, z - this.cz) > 20) this.rebuild(x, z);
    const ctx = this.ctx, n = this.size;
    const scale=this.canvas.width/n;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.clearRect(0, 0, n, n);
    const sx = (this.tileSize - n) / 2 + (x - this.cx) * this.ppm;
    const sy = (this.tileSize - n) / 2 + (z - this.cz) * this.ppm;
    const tileScale=this.tileScale;
    ctx.drawImage(this.tile, sx*tileScale, sy*tileScale, n*tileScale, n*tileScale, 0, 0, n, n);
    const found = typeof Save !== "undefined" && Array.isArray(Save.data?.waypoints) ? Save.data.waypoints : [];
    const center=n/2,markerRadius=n*.42;
    const occupied=[[center,center,9]];
    let target=null;
    if(this.target&&Number.isFinite(this.target.x)&&Number.isFinite(this.target.z)){
      const dx=(this.target.x-x)*this.ppm,dz=(this.target.z-z)*this.ppm,len=Math.hypot(dx,dz);
      let r=markerRadius;
      // North label occupies only the top few pixels; no artificial text-exclusion band.
      const f=Math.min(1,r/Math.max(1,len));
      target={px:center+dx*f,py:center+dz*f,dx,dz,off:len>r};
      occupied.push([target.px,target.py,7]);
    }
    for (const w of this.region.waypoints || []) {
      if (!found.includes(w.name)) continue;
      const px2 = n / 2 + (w.x - x) * this.ppm, py2 = n / 2 + (w.z - z) * this.ppm;
      if(Math.hypot(px2-center,py2-center)>markerRadius ||occupied.some(([a,b,r])=>Math.hypot(px2-a,py2-b)<r+3.5))continue;
      occupied.push([px2,py2,3.5]);
      ctx.beginPath();
      ctx.arc(px2, py2, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = "#e3ece6";
      ctx.fill();
      ctx.strokeStyle = "#356b78";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const nearby=this.landmarks.map(b=>({b,px:center+(b.x-x)*this.ppm,py:center+(b.z-z)*this.ppm}))
      .filter(p=>Math.hypot(p.px-center,p.py-center)<=markerRadius-5)
      .sort((a,b)=>Math.hypot(a.px-center,a.py-center)-Math.hypot(b.px-center,b.py-center));
    for(const {b,px,py} of nearby){
      if(occupied.some(([a,c,r])=>Math.hypot(px-a,py-c)<r+7.5))continue;
      this.drawLandmark(ctx,b.kind,px,py);occupied.push([px,py,7]);
    }
    if(target){
      ctx.save();ctx.translate(target.px,target.py);ctx.fillStyle="#f6dc9a";ctx.strokeStyle="#584b31";ctx.lineWidth=1.4;
      ctx.beginPath();
      if(target.off){
        ctx.rotate(Math.atan2(target.dz,target.dx)+Math.PI/2);
        ctx.moveTo(0,-6);ctx.lineTo(4,3);ctx.lineTo(0,1);ctx.lineTo(-4,3);
      }else{
        ctx.moveTo(0,-4.8);ctx.lineTo(4,0);ctx.lineTo(0,4.8);ctx.lineTo(-4,0);
      }
      ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
    }
    ctx.save();
    ctx.translate(n / 2, n / 2);
    ctx.rotate(-player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.1, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.1, 6);
    ctx.closePath();
    ctx.fillStyle = "#f7ffff";
    ctx.strokeStyle = "rgba(28,52,49,.94)";
    ctx.lineJoin="round";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
};
var WorldMapPanel = class {
  constructor({ player, region, onTravel, onClose = () => {
  }, onTarget = () => {
  } }) {
    this.player = player;
    this.region = region;
    this.onTravel = onTravel;
    this.onClose = onClose;
    this.onTarget = onTarget;
    this.root = document.getElementById("worldMap");
    this.stage = document.getElementById("worldMapStage");
    this.canvas = document.getElementById("worldMapCanvas");
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.zoom = 1;
    this.cx = 0;
    this.cz = 0;
    this.selected = null;
    this.target = null;
    this.raster = null;
    this.pointers = /* @__PURE__ */ new Map();
    this.dragged = false;
    this.lastRender = 0;
    this.needsDraw = true;
    this.els = { position: document.getElementById("mapPosition"), count: document.getElementById("mapDiscovered"), list: document.getElementById("mapWaypoints"), name: document.getElementById("mapSelectedName"), desc: document.getElementById("mapSelectedDesc"), target: document.getElementById("mapTargetBtn"), travel: document.getElementById("mapTravelBtn"), scale: document.getElementById("mapScale") };
    document.getElementById("mapClose").addEventListener("click", () => this.close());
    document.getElementById("mapZoomIn").addEventListener("click", () => this.changeZoom(1.45));
    document.getElementById("mapZoomOut").addEventListener("click", () => this.changeZoom(1 / 1.45));
    document.getElementById("mapRecenter").addEventListener("click", () => this.recenter());
    this.els.target.addEventListener("click", () => {
      if (!this.selected) return;
      this.target = { ...this.selected };
      this.onTarget(this.target.name);
      this.updateDetails();
      this.draw();
    });
    this.els.travel.addEventListener("click", () => {
      const w = this.selected;
      if (w?.kind !== "waypoint" || !this.discovered().some((v) => v.name === w.name)) return;
      this.onTravel(w.name);
      this.close();
    });
    this.stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.changeZoom(e.deltaY < 0 ? 1.23 : 1 / 1.23);
    }, { passive: false });
    this.stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      this.stage.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) this.dragged = false;
      if (this.pointers.size === 2) {
        const a = [...this.pointers.values()];
        this.pinchDistance = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        this.dragged = true;
      }
    });
    this.stage.addEventListener("pointermove", (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        const a = [...this.pointers.values()], dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (this.pinchDistance > 0 && dist > 0) this.changeZoom(dist / this.pinchDistance);
        this.pinchDistance = dist;
        this.dragged = true;
      } else if (Math.abs(dx) + Math.abs(dy) > 0) {
        this.cx -= dx / this.scale();
        this.cz -= dy / this.scale();
        this.clampCenter();
        if (Math.abs(dx) + Math.abs(dy) > 2) this.dragged = true;
        this.draw();
      }
    });
    const end = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const canSelect = this.pointers.size === 1 && !this.dragged && e.type === "pointerup";
      this.pointers.delete(e.pointerId);
      this.pinchDistance = 0;
      if (canSelect) this.selectAt(e.clientX, e.clientY);
    };
    this.stage.addEventListener("pointerup", end);
    this.stage.addEventListener("pointercancel", end);
    addEventListener("resize", () => {
      if (this.isOpen()) this.draw();
    });
  }
  isOpen() {
    return !this.root.hidden;
  }
  discovered() {
    const found = Array.isArray(Save.data?.waypoints) ? Save.data.waypoints : [];
    return (this.region.waypoints || []).filter((w) => found.includes(w.name));
  }
  open() {
    document.querySelectorAll(".panel").forEach((p) => p.hidden = true);
    this.root.hidden = false;
    this.els.position.textContent = `X ${Math.round(this.player.pos.x)} \xB7 Z ${Math.round(this.player.pos.z)}`;
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1;
    this.refreshList();
    this.updateDetails();
    this.draw();
    document.getElementById("mapClose").focus({ preventScroll: true });
  }
  close() {
    if (!this.isOpen()) return;
    this.root.hidden = true;
    this.pointers.clear();
    this.onClose();
    document.getElementById("hudMapOpen").focus({ preventScroll: true });
  }
  scale() {
    const w = this.stage.clientWidth || 1, h = this.stage.clientHeight || 1;
    return Math.max(0.01, Math.min(w, h) * 0.88 / (HALF * 2) * this.zoom);
  }
  changeZoom(factor) {
    this.zoom = Math.max(1, Math.min(14, this.zoom * factor));
    this.clampCenter();
    this.draw();
  }
  recenter() {
    this.cx = this.player.pos.x;
    this.cz = this.player.pos.z;
    this.zoom = Math.max(1.65, this.zoom);
    this.clampCenter();
    this.draw();
  }
  clampCenter() {
    const b = HALF * 1.06;
    this.cx = Math.max(-b, Math.min(b, this.cx));
    this.cz = Math.max(-b, Math.min(b, this.cz));
  }
  screen(x, z) {
    const s = this.scale();
    return [(x - this.cx) * s + this.stage.clientWidth / 2, (z - this.cz) * s + this.stage.clientHeight / 2];
  }
  world(px2, py2) {
    const s = this.scale();
    return { x: this.cx + (px2 - this.stage.clientWidth / 2) / s, z: this.cz + (py2 - this.stage.clientHeight / 2) / s };
  }
  selectAt(clientX, clientY) {
    const rect = this.stage.getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
    const found = this.discovered();
    let hit = null, best = 24;
    for (const w of found) {
      const [sx, sy] = this.screen(w.x, w.z), d = Math.hypot(x - sx, y - sy);
      if (d < best) {
        best = d;
        hit = w;
      }
    }
    if (hit) this.selectWaypoint(hit);
    else {
      const p = this.world(x, y);
      if (Math.abs(p.x) > HALF || Math.abs(p.z) > HALF) return;
      this.selected = { kind: "pin", name: "\uC784\uC2DC \uD45C\uC2DD", x: Math.round(p.x), z: Math.round(p.z) };
      this.refreshList();
      this.updateDetails();
      this.draw();
    }
  }
  selectWaypoint(w) {
    this.selected = { name: w.name, x: w.x, z: w.z, kind: "waypoint" };
    this.cx = w.x;
    this.cz = w.z;
    this.zoom = Math.max(this.zoom, 1.8);
    this.clampCenter();
    this.refreshList();
    this.updateDetails();
    this.draw();
  }
  refreshList() {
    const found = this.discovered();
    this.els.count.textContent = `\uBC1C\uACAC ${found.length} / ${(this.region.waypoints || []).length}`;
    const nodes = found.map((w) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = w.name;
      b.setAttribute("aria-pressed", String(this.selected?.kind === "waypoint" && this.selected.name === w.name));
      const dist = document.createElement("small");
      dist.textContent = `${Math.round(Math.hypot(w.x - this.player.pos.x, w.z - this.player.pos.z))}m`;
      b.append(dist);
      b.addEventListener("click", () => this.selectWaypoint(w));
      return b;
    });
    if (!nodes.length) {
      const e = document.createElement("span");
      e.className = "world-map-empty";
      e.textContent = "\uBC1C\uACAC\uD55C \uC6E8\uC774\uD3EC\uC778\uD2B8\uAC00 \uC5C6\uC5B4";
      nodes.push(e);
    }
    this.els.list.replaceChildren(...nodes);
  }
  updateDetails() {
    const s = this.selected;
    this.els.name.textContent = s?.name || "\uC9C0\uB3C4\uB97C \uB20C\uB7EC \uC120\uD0DD";
    const dist = s ? Math.round(Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z)) : 0;
    this.els.desc.textContent = s ? `${s.kind === "pin" ? "\uC0AC\uC6A9\uC790 \uC9C0\uC815 \uC704\uCE58" : "\uBC1C\uACAC\uD55C \uC6E8\uC774\uD3EC\uC778\uD2B8"} \xB7 \uD604\uC7AC \uC704\uCE58\uC5D0\uC11C ${dist}m` : "\uBC1C\uACAC\uD55C \uC9C0\uC810\uC744 \uC120\uD0DD\uD558\uAC70\uB098 \uC9C0\uB3C4\uB97C \uB20C\uB7EC \uD45C\uC2DD\uC744 \uB0A8\uAE38 \uC218 \uC788\uC5B4";
    this.els.target.disabled = !s;
    this.els.target.textContent = s && this.target && s.x === this.target.x && s.z === this.target.z ? "\uD45C\uC2DC \uC911" : "\uBAA9\uC801\uC9C0 \uD45C\uC2DC";
    this.els.travel.disabled = !(s?.kind === "waypoint" && this.discovered().some((w) => w.name === s.name));
  }
  makeRaster() {
    if (this.raster) return;
    const c = document.createElement("canvas"), n = 384;
    c.width = c.height = n;
    const ctx = c.getContext("2d", { alpha: false }), image = ctx.createImageData(n, n), d = image.data;
    const mask = World.mask, gn = GRID_N, cell = CFG.cell;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -HALF + (i + 0.5) * HALF * 2 / n, z = -HALF + (j + 0.5) * HALF * 2 / n;
      const h = sampleClamped(x, z);
      const gi = Math.max(0, Math.min(gn - 1, Math.round((x + HALF) / cell))), gj = Math.max(0, Math.min(gn - 1, Math.round((z + HALF) / cell))), m = (gj * gn + gi) * 4;
      let r = 43, g = 76, b = 95;
      if (h >= 0) {
        if (h < 4) {
          r = 173;
          g = 166;
          b = 140;
        } else if (h < 26) {
          r = 88;
          g = 131;
          b = 110;
        } else if (h < 70) {
          r = 106;
          g = 145;
          b = 123;
        } else {
          r = 137;
          g = 157;
          b = 140;
        }
        const shade2 = Math.max(-14, Math.min(15, (h % 21 - 10) * 0.55));
        r += shade2;
        g += shade2;
        b += shade2;
        if (mask) {
          if (mask[m + 3] > 140) {
            r = 157;
            g = 162;
            b = 151;
          } else if (mask[m + 1] > 145) {
            r = 166;
            g = 165;
            b = 135;
          } else if (mask[m] > 145) {
            r = 169;
            g = 154;
            b = 126;
          }
        }
      }
      const o = (j * n + i) * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    this.raster = c;
  }
  draw() {
    if (!this.isOpen()) return;
    const w = Math.max(1, Math.round(this.stage.clientWidth)), h = Math.max(1, Math.round(this.stage.clientHeight));
    const dpr = Math.min(1.5, devicePixelRatio || 1), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#203c50";
    ctx.fillRect(0, 0, w, h);
    this.makeRaster();
    const [ix, iz] = this.screen(-HALF, -HALF), s = this.scale(), full = 2 * HALF * s;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.raster, ix, iz, full, full);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const road of [...(World.roads || []), ...(World.kaelPaths || [])]) {
      if (!road.pts || road.pts.length < 2) continue;
      ctx.beginPath();
      road.pts.forEach((p, i) => {
        const [x, y] = this.screen(p[0], p[1]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = "rgba(233,223,183,.75)";
      ctx.lineWidth = Math.max(0.85, Math.min(9, (road.width || 4) * s * 0.85));
      ctx.stroke();
    }
    for (const t of TERRACES) {
      ctx.beginPath();
      t.poly.forEach((p, i) => {
        const [x, y] = this.screen(p[0], p[1]);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(211,212,193,.30)";
      ctx.fill();
      ctx.strokeStyle = "rgba(234,233,217,.61)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (this.zoom >= 1.55) {
      for (const b of [...BUILDINGS, ...SKYLINE_BUILDINGS]) {
        const [x, y] = this.screen(b.x, b.z);
        if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-(b.yaw || 0));
        ctx.fillStyle = "#e4d9c5";
        ctx.fillRect(-(b.w || 5) * s / 2, -(b.d || 5) * s / 2, (b.w || 5) * s, (b.d || 5) * s);
        ctx.restore();
      }
    }
    for (const pier2 of PIERS) {
      const [x, y] = this.screen(pier2.a[0], pier2.a[1]), [ex, ey] = this.screen(pier2.b[0], pier2.b[1]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = "#baa987";
      ctx.lineWidth = Math.max(1.5, 4 * s);
      ctx.stroke();
    }
    if (this.target) {
      const [tx, ty] = this.screen(this.target.x, this.target.z), [px3, py3] = this.screen(this.player.pos.x, this.player.pos.z);
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(px3, py3);
      ctx.lineTo(tx, ty);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(175,244,230,.83)";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const mark of this.discovered()) {
      const [x, y] = this.screen(mark.x, mark.z);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      const selected = this.selected?.kind === "waypoint" && this.selected.name === mark.name;
      ctx.beginPath();
      ctx.arc(x, y, selected ? 7 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "#adebdc" : "#f7ffff";
      ctx.fill();
      ctx.strokeStyle = "#264f62";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = "600 11px " + getComputedStyle(document.documentElement).fontFamily;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(13,37,43,.88)";
      ctx.strokeText(mark.name, x, y - 15);
      ctx.fillStyle = "#f7ffff";
      ctx.fillText(mark.name, x, y - 15);
    }
    if (this.selected?.kind === "pin") {
      const [x, y] = this.screen(this.selected.x, this.selected.z);
      ctx.strokeStyle = "#dff9ed";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.moveTo(x - 12, y);
      ctx.lineTo(x + 12, y);
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x, y + 12);
      ctx.stroke();
    }
    const [px2, py2] = this.screen(this.player.pos.x, this.player.pos.z);
    ctx.save();
    ctx.translate(px2, py2);
    ctx.rotate(-this.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(7, 9);
    ctx.lineTo(0, 5);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fillStyle = "#c0fff8";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#193e4d";
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    const metres = Math.round(100 / this.scale());
    this.els.scale.textContent = `\uBD81\uCABD \u2191 \xB7 100px \u2248 ${metres}m`;
  }
  update(now) {
    if (!this.isOpen() || now - this.lastRender < 250) return;
    this.lastRender = now;
    this.els.position.textContent = `X ${Math.round(this.player.pos.x)} \xB7 Z ${Math.round(this.player.pos.z)}`;
    this.updateDetails();
    this.draw();
  }
};
function motionLabURL(enabled){
  const url=new URL(location.href);
  if(enabled)url.searchParams.set("motionLab","1");
  else url.searchParams.delete("motionLab");
  url.searchParams.delete("statLab");
  return url.href;
}
// Developer-only fixtures. Physical dimensions in metres; no normal-world
// assets, NPCs, inventory mutations or persistent region registrations.
// Extract collision triangles from the same indexed or non-indexed rendered
// geometry and its world transform. Ignore zero-area faces produced by
// procedural clipping; never use interpolated rendering normals.
function renderedCollisionTriangles(geometry,matrix){
  const p=geometry.attributes.position,index=geometry.index,e=matrix.elements;
  const point=i=>{const x=p.getX(i),y=p.getY(i),z=p.getZ(i);return [e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]];};
  const count=index?index.count:p.count,triangles=[];
  if(count%3)throw Error("collision geometry must contain triangles");
  for(let i=0;i<count;i+=3){
    const t=[0,1,2].map(k=>point(index?index.getX(i+k):i+k)),[a,b,c]=t,u=b.map((v,j)=>v-a[j]),v=c.map((q,j)=>q-a[j]);
    if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>=1e-9)triangles.push(t);
  }
  return triangles;
}
function labProfileGeometry(sections,width){
  // Slope and landing share their vertices and outward winding.
  const half=width/2,positions=[],indices=[];
  for(const [x,y] of sections)positions.push(x,y,-half,x,y,half,x,-.25,-half,x,-.25,half);
  for(let i=0;i<sections.length-1;i++){
    const a=i*4,b=a+4;
    indices.push(a,a+1,b,b,a+1,b+1, // top
      a,b,a+2,b,b+2,a+2,           // north
      a+1,a+3,b+1,b+1,a+3,b+3,   // south
      a+2,b+2,a+3,b+2,b+3,a+3); // bottom
  }
  const n=(sections.length-1)*4;
  indices.push(0,2,1,1,2,3,n,n+1,n+2,n+1,n+3,n+2);
  const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function curvedLabGeometry(){
  return labProfileGeometry([[0,0],[2,.5],[4,1.6],[6,4.6],[8,4.6]],6);
}
// Finite lab water volume, including the shallow entry ramp. The camera
// may be half submerged: each ray is clipped independently of eye height.
function labWaterPlanes(pool){
  const slope=-pool.bottom/pool.entry;
  return [[1,0,0,-pool.minX],[-1,0,0,pool.maxX],[0,0,1,-pool.minZ],[0,0,-1,pool.maxZ],
    [0,-1,0,pool.surface],[0,1,0,-pool.bottom],[-slope,1,0,slope*pool.maxX]];
}
function createLabWaterView(scene,renderer,pool,water){
  const size=new Vector2(),screen=new Scene(),screenCamera=new OrthographicCamera(-1,1,1,-1,0,1);
  let target=null;
  const uniforms={uScene:{value:null},uDepth:{value:null},uInvProjection:{value:new Matrix4()},
    uCameraWorld:{value:new Matrix4()},uPlanes:{value:labWaterPlanes(pool).map(p=>new Vector4(...p))},uWeight:{value:1}};
  const material=new ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D uScene,uDepth;
      uniform mat4 uInvProjection,uCameraWorld;
      uniform vec4 uPlanes[7];
      uniform float uWeight;
      varying vec2 vUv;
      float waterPath(vec3 origin,vec3 ray,float limit){
        float lo=0.,hi=limit;
        for(int i=0;i<7;i++){
          vec4 p=uPlanes[i];
          float a=dot(p.xyz,origin)+p.w,b=dot(p.xyz,ray);
          if(abs(b)<.00001){if(a<0.)return 0.;}
          else{
            float t=-a/b;
            if(b>0.)lo=max(lo,t);else hi=min(hi,t);
          }
          if(hi<=lo)return 0.;
        }
        return max(0.,hi-lo);
      }
      void main(){
        vec4 base=texture2D(uScene,vUv);
        float depth=texture2D(uDepth,vUv).r;
        vec4 v=uInvProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);
        vec3 viewPoint=v.xyz/max(v.w,.0000001);
        vec3 ray=normalize(mat3(uCameraWorld)*viewPoint);
        float wet=waterPath(uCameraWorld[3].xyz,ray,min(length(viewPoint),180.));
        if(wet>0.){
          vec3 trans=exp(-vec3(.48,.22,.15)*wet);
          vec3 scatter=vec3(.045,.23,.29);
          base.rgb=mix(base.rgb,base.rgb*trans+scatter*(1.-trans),uWeight);
        }
        gl_FragColor=base;
        #include <colorspace_fragment>
      }`
  });
  const quad=new Mesh(new PlaneGeometry(2,2),material);
  quad.frustumCulled=false;screen.add(quad);
  return camera=>{
    const p=camera.position;
    const dx=Math.max(pool.minX-p.x,0,p.x-pool.maxX),dz=Math.max(pool.minZ-p.z,0,p.z-pool.maxZ);
    const dy=Math.max(pool.bottom-p.y,0,p.y-pool.surface);
    const f=Math.max(0,Math.min(1,(18-Math.hypot(dx,dz,dy))/6)),weight=f*f*(3-2*f);
    water.material.opacity=.64-.42*weight;
    if(weight<=0){renderer.render(scene,camera);return renderer.info.render;}
    renderer.getDrawingBufferSize(size);
    if(!target){
      target=new WebGLRenderTarget(size.x,size.y,{depthBuffer:true,stencilBuffer:false});
      target.depthTexture=new DepthTexture(size.x,size.y,UnsignedIntType);
      uniforms.uScene.value=target.texture;uniforms.uDepth.value=target.depthTexture;
    }else if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y);
    camera.updateMatrixWorld();
    uniforms.uInvProjection.value.copy(camera.projectionMatrixInverse);
    uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    uniforms.uWeight.value=weight;
    const previous=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera);}finally{renderer.setRenderTarget(previous);}
    const stats={...renderer.info.render};
    renderer.render(screen,screenCamera);
    for(const k of ['calls','triangles','points','lines'])stats[k]+=renderer.info.render[k]||0;
    return stats;
  };
}
// Visible mesh and collision use the same authored transform. Parent roots
// must be world-aligned; silently mixing local and world transforms is invalid.
function worldPlacementGeometry(s){
 let geometry;
 if(s.type==="box"||s.type==="meshBox")geometry=new BoxGeometry(...s.size);
 else if(s.type==="cylinder")geometry=new CylinderGeometry(s.radius,s.radius,s.height,32);
 else if(s.type==="profile")geometry=labProfileGeometry(s.sections,s.width);
 else if(s.type==="lathe"){
  geometry=new LatheGeometry(s.profile.map(p=>new Vector2(...p)),s.segments);
  if(s.flutes){const p=geometry.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),a=Math.atan2(x,z),k=1-.035*(1+Math.cos(a*s.flutes));p.setXYZ(i,x*k,p.getY(i),z*k);}geometry.computeVertexNormals();}
 }
 else if(s.type==="arch"){
  const shape=new Shape();
  for(let i=0;i<=s.segments;i++){const a=s.start+s.length*i/s.segments,x=Math.cos(a)*s.outer,y=Math.sin(a)*s.outer;i?shape.lineTo(x,y):shape.moveTo(x,y);}
  for(let i=s.segments;i>=0;i--){const a=s.start+s.length*i/s.segments;shape.lineTo(Math.cos(a)*s.inner,Math.sin(a)*s.inner);}
  shape.closePath();geometry=new ExtrudeGeometry(shape,{depth:s.depth,bevelEnabled:false,steps:1});geometry.translate(0,0,-s.depth/2);
 }
 else if(s.type==="rock")geometry=rockGeometry(s.seed);
 else geometry=new PlaneGeometry(...s.size);
 return geometry;
}
function placeWorldSurface(parent,spec,material){
 const {shape:s,transform:t,policy:p,collisionId:id}=spec;
 parent.updateWorldMatrix(true,false);
 if(parent.matrixWorld.elements.some((v,i)=>Math.abs(v-(i%5===0?1:0))>1e-8))throw Error("placement parent must be world-aligned");
 const geometry=worldPlacementGeometry(s);
 const o=mesh(geometry,material,...t.position);
 o.name=spec.name;o.rotation.set(...t.rotation);o.scale.set(...t.scale);
 if(s.type==="plane"||s.type==="water"){o.rotation.set(-Math.PI/2,t.rotation[1],0,"YXZ");o.scale.set(t.scale[0],t.scale[2],t.scale[1]);o.castShadow=false;}
 parent.add(o);o.updateWorldMatrix(true,false);
 try{
  if(spec.physics==="solid"){
   const [x,y,z]=t.position,[sx,sy,sz]=t.scale,yaw=t.rotation[1];
   const legacy={collisionId:id,policy:p,walk:p.nav,climbable:p.climb!=="none",mantleOnly:p.climb==="mantleOnly"};
   if(s.type==="box")addBox({...legacy,cx:x,cy:y,cz:z,hx:s.size[0]*sx/2,hy:s.size[1]*sy/2,hz:s.size[2]*sz/2,yaw});
   else if(s.type==="cylinder")addCyl({...legacy,x,z,r:s.radius*sx,y0:y-s.height*sy/2,y1:y+s.height*sy/2});
   else WorldCollision?.triangleMesh({collisionId:id,triangles:renderedCollisionTriangles(geometry,o.matrixWorld),support:p.support,mantle:p.mantle,climb:p.climb==="face",nav:p.nav,camera:p.camera});
  }else if(spec.physics==="volume"){
   const [x,y,z]=t.position,[sx,sy,sz]=t.scale,yaw=t.rotation[1],hx=s.size[0]*sx/2,hz=s.size[1]*sz/2,depth=s.depth*sy,cs=Math.cos(yaw),sn=Math.sin(yaw);
   WorldCollision?.water({collisionId:id,contains:(px,pz)=>{const dx=px-x,dz=pz-z;return Math.abs(dx*cs-dz*sn)<hx&&Math.abs(dx*sn+dz*cs)<hz;},surfaceAt:()=>y,bottomAt:(px,pz)=>Math.max(y-depth,playerFloor(px,pz,y,0)),bounds:{center:[x,y-depth/2,z],half:[Math.abs(cs)*hx+Math.abs(sn)*hz,depth/2,Math.abs(sn)*hx+Math.abs(cs)*hz]},priority:2});
   o.renderOrder=2;o.receiveShadow=false;
  }
  return o;
 }catch(e){parent.remove(o);geometry.dispose();throw e;}
}
var worldPlacementBatches=new Map();
// Static architecture shares material and position/normal attributes. Bake
// only visuals after individual shapes register their exact contacts.
function combineWorldPlacementVisuals(root,objects,visuals){
 const groups=new Map();
 for(const o of objects){const list=groups.get(o.material)??[];list.push(o);groups.set(o.material,list);}
 for(const [material,list] of groups){
  let count=0;
  for(const o of list)count+=o.geometry.index?.count??o.geometry.attributes.position.count;
  const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
  const vertex=new Vector3(),normal=new Vector3(),normalMatrix=new Matrix3();let offset=0;
  for(const o of list){
   const {position:p,normal:n}=o.geometry.attributes,index=o.geometry.index;
   normalMatrix.getNormalMatrix(o.matrixWorld);
   for(let i=0;i<(index?.count??p.count);i++){
    const k=index?index.getX(i):i;
    vertex.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld).toArray(positions,offset);
    normal.fromBufferAttribute(n,k).applyNormalMatrix(normalMatrix).toArray(normals,offset);offset+=3;
   }
  }
  const geo=new BufferGeometry();geo.setAttribute("position",new Float32BufferAttribute(positions,3));geo.setAttribute("normal",new Float32BufferAttribute(normals,3));geo.computeBoundingBox();geo.computeBoundingSphere();
  const o=mesh(geo,material,0,0,0);o.name="highland-stonework";root.add(o);visuals.push(o);
 }
 for(const o of objects)root.remove(o);
}
function mountWorldPlacements(parent,regionId,raw,materials=null,combineVisuals=false){
 const specs=normalizeWorldPlacements(regionId,raw),owned=worldPlacementBatches.get(regionId)??new Set();
 const claimed=new Set([...owned].flatMap(b=>b.specs.map(s=>s.collisionId)));
 if(specs.some(s=>claimed.has(s.collisionId)||WorldCollision?.get(s.collisionId)))throw Error("duplicate mounted placement");
 if(WorldCollision&&WorldCollision.debugSnapshot().regionId!==regionId)throw Error("placement region is not current");
 const root=new Group();root.name=regionId+":placements";parent.add(root);
 const fallback=new Map(),objects=[],visuals=[];
 function getMaterial(s){
  if(materials?.[s.material])return materials[s.material];
  const k=s.material+":"+s.physics;
  if(!fallback.has(k)){const water=s.physics==="volume",town=/^town:([0-9a-f]{6})(:glow)?$/.exec(s.material),color=town?parseInt(town[1],16):water?0x318eaf:0x9d9b89;fallback.set(k,new MeshStandardMaterial({color,roughness:water?.28:(town?.91:1),transparent:water,opacity:water?.64:1,depthWrite:!water,side:DoubleSide,...(town?.[2]?{emissive:color,emissiveIntensity:.38}:{})}));}
  return fallback.get(k);
 }
 let disposed=false;
 const batch={root,specs,objects,dispose(){
  if(disposed)return false;disposed=true;
  for(let i=0;i<objects.length;i++){if(specs[i].physics!=="decorative")WorldCollision?.remove(specs[i].collisionId);objects[i].geometry.dispose();}
  for(const o of visuals)o.geometry.dispose();
  for(const m of fallback.values())m.dispose();
  parent.remove(root);owned.delete(batch);if(!owned.size)worldPlacementBatches.delete(regionId);return true;
 }};
 try{for(const s of specs)objects.push(placeWorldSurface(root,s,getMaterial(s)));if(combineVisuals)combineWorldPlacementVisuals(root,objects,visuals);}
 catch(e){batch.dispose();throw e;}
 owned.add(batch);worldPlacementBatches.set(regionId,owned);return batch;
}
function worldPlacementRegionVisibility(regionId,visible){for(const b of worldPlacementBatches.get(regionId)??[])b.root.visible=visible;}
function disposeWorldPlacements(regionId){for(const b of [...(worldPlacementBatches.get(regionId)??[])])b.dispose();}
function worldPlacementAccess(parent,regionId){
 return {mount:specs=>mountWorldPlacements(parent,regionId,specs),createProbePlayer:()=>new Player(),get:id=>WorldCollision?.get(regionId+":"+id),support:(root,profile,options)=>WorldCollision?.support(root,profile,options),water:(root,profile)=>WorldCollision?.sampleWater(root,profile),ray:maktwoWorldRay,navGround:groundAt,
  suspend:()=>{WorldCollision?.suspendRegion(regionId);worldPlacementRegionVisibility(regionId,false);},
  resume:()=>{WorldCollision?.resumeRegion(regionId);worldPlacementRegionVisibility(regionId,true);}};
}
// Heightfield and analytical ground providers are data, not Player modes.
function installWorldGround(regionId,{heightfield=null,provider=null,bounds=null,sampleGround=null,stairs=[],waters=[]}){
 if(!!heightfield===!!provider)throw Error("exactly one world ground source is required");
 World.surfaceProvider=provider;
 if(heightfield)WorldCollision?.terrain({collisionId:regionId+":terrain",...heightfield});
 else WorldCollision?.analyticalGround({collisionId:regionId+":ground",bounds,sample:sampleGround});
 for(const [i,flight] of stairs.entries())WorldCollision?.stair({...flight,collisionId:regionId+":stair:"+i});
 for(const water of waters)WorldCollision?.water(water);
}
function installGeneratedWorldGround(region){
 const waterBounds={center:[0,0,0],half:[BOUND,1000,BOUND]};
 installWorldGround(region.id,{heightfield:{heights:World.H,gridN:GRID_N,cell:CFG.cell,half:CFG.half},stairs:STAIRS,
  waters:[{collisionId:region.id+":sea",bounds:waterBounds,contains:(x,z)=>heightfieldTriangle(x,z)<CFG.seaLevel,surfaceAt:()=>CFG.seaLevel,bottomAt:heightfieldTriangle}]});
 return waterBounds;
}
function installMotionLabGround(fixtures){
 const pool=fixtures.pool;
 installWorldGround("motion-lab",{provider:fixtures,bounds:{min:[-10000,-4,-10000],max:[10000,7,10000]},sampleGround:(x,z)=>sampleLabGround(fixtures,x,z),
  waters:[{collisionId:"motion-lab:pool",contains:(x,z)=>x>pool.minX&&x<pool.maxX&&z>pool.minZ&&z<pool.maxZ,surfaceAt:()=>pool.surface,bottomAt:(x,z)=>fixtures.height(x,z),bounds:{center:[(pool.minX+pool.maxX)/2,(pool.bottom+pool.surface)/2,(pool.minZ+pool.maxZ)/2],half:[(pool.maxX-pool.minX)/2,(pool.surface-pool.bottom)/2,(pool.maxZ-pool.minZ)/2]}}]});
}
function createMotionLabFixtures(scene){
  const root=new Group();root.name="motion-lab-fixtures";scene.add(root);
  const floorMat=new MeshStandardMaterial({color:0x737b82,roughness:1});
  const slopeMat=new MeshStandardMaterial({color:0x9eaeb8,roughness:1,side:DoubleSide});
  const stepMat=new MeshStandardMaterial({color:0xb5bbc0,roughness:1});
  const ledgeMat=new MeshStandardMaterial({color:0xb1a18b,roughness:1});
  const poolMat=new MeshStandardMaterial({color:0x546b75,roughness:1,side:DoubleSide});
  const waterMat=new MeshStandardMaterial({color:0x318eaf,roughness:.28,transparent:true,opacity:.64,depthWrite:false,side:DoubleSide});
  const pool={minX:-56,maxX:-26,minZ:-13,maxZ:13,bottom:-3,surface:-.18,entry:6};
  const stairs={x:-12,z:12,width:4,run:.55,rise:.22,count:12};
  const ramps=[30,45,60].map((angle,i)=>({angle,x:-16+i*11,z:-16,width:7,height:6,run:6/Math.tan(angle*Math.PI/180)}));
  const wall={x:18,z:-23,width:8,depth:4,height:6,angle:90};
  const ledges=[["knee",.45],["waist",.85],["shoulder",1.38],["head",PLAYER.body]].map(([id,height],i)=>({id,height,x:2+i*6,z:13,width:4,depth:4}));
  const dummy={x:18,z:2};
  const plane=(name,mat,x,y,z,w,d)=>{
    const o=mesh(new PlaneGeometry(w,d),mat,x,y,z);o.name=name;o.rotation.x=-Math.PI/2;o.castShadow=false;root.add(o);return o;
  };
  const regionId="motion-lab";
  let fixtureSerial=0;
  const place=(name,mat,shape,position,rotation=[0,0,0],scale=[1,1,1],policy=surfacePolicy(),id=null)=>{
    const raw={id:id??name+":"+(++fixtureSerial),name,shape,physics:policy?"solid":"decorative",transform:{position,rotation,scale},...(policy?{policy}:{})};
    return mountWorldPlacements(root,regionId,[raw],{stone:mat}).objects[0];
  };
  const solid=(name,mat,x,z,w,d,h,y=0,climbable=true,collide=true)=>place(name,mat,{type:"box",size:[w,h,d]},[x,y+h/2,z],[0,0,0],[1,1,1],collide?surfacePolicy({climb:climbable?"face":"none"}):null);
  // A continuous rectangular floor with a genuine opening, not water placed
  // on a flat plane. The shallow east entry shares its exact height function.
  const extent=10000,midX=(pool.minX+pool.maxX)/2,midZ=(pool.minZ+pool.maxZ)/2;
  plane("motion-lab-floor-west",floorMat,(-extent+pool.minX)/2,0,0,pool.minX+extent,extent*2);
  plane("motion-lab-floor-east",floorMat,(extent+pool.maxX)/2,0,0,extent-pool.maxX,extent*2);
  plane("motion-lab-floor-north",floorMat,midX,0,(-extent+pool.minZ)/2,pool.maxX-pool.minX,pool.minZ+extent);
  plane("motion-lab-floor-south",floorMat,midX,0,(extent+pool.maxZ)/2,pool.maxX-pool.minX,extent-pool.maxZ);
  const flatEnd=pool.maxX-pool.entry;
  plane("motion-lab-pool-bottom",poolMat,(pool.minX+flatEnd)/2,pool.bottom,midZ,flatEnd-pool.minX,pool.maxZ-pool.minZ);
  const basinGeo=new BufferGeometry();
  basinGeo.setAttribute("position",new Float32BufferAttribute([
    flatEnd,pool.bottom,pool.minZ, flatEnd,pool.bottom,pool.maxZ, pool.maxX,0,pool.minZ,
    pool.maxX,0,pool.minZ, flatEnd,pool.bottom,pool.maxZ, pool.maxX,0,pool.maxZ
  ],3));basinGeo.computeVertexNormals();
  const basinRamp=mesh(basinGeo,poolMat,0,0,0);basinRamp.name="motion-lab-pool-entry";root.add(basinRamp);
  solid("pool-west-side",poolMat,pool.minX-.1,midZ,.2,pool.maxZ-pool.minZ,3,-3,false,false);
  for(const z of [pool.minZ-.1,pool.maxZ+.1])solid("pool-side",poolMat,midX,z,pool.maxX-pool.minX,.2,3,-3,false,false);
  // Reachable props on opposite sides of the deep pool make the two
  // existing swim exit paths reproducible without changing the harbor.
  const poolClimbs=[{x:pool.minX+5,z:pool.minZ+1.5,top:.12},{x:pool.minX+5,z:pool.maxZ-1.5,top:3.2}];
  for(const {x,z,top} of poolClimbs)solid("pool-climb-"+top,ledgeMat,x,z,4,2,top-pool.bottom,pool.bottom);
  const water=plane("motion-lab-water",waterMat,midX,pool.surface,midZ,pool.maxX-pool.minX,pool.maxZ-pool.minZ);
  water.renderOrder=2;water.receiveShadow=false;
  const inPool=(x,z)=>x>pool.minX&&x<pool.maxX&&z>pool.minZ&&z<pool.maxZ;
  const rampMeshes=[];
  for(const r of ramps){
    r.id="motion-lab:ramp-"+r.angle;
    const wedge=place("motion-lab-slope-"+r.angle,slopeMat,{type:"profile",sections:[[0,0],[r.run,r.height],[r.run+4,r.height]],width:r.width},[r.x,0,r.z],[0,Math.PI/2,0],[1,1,1],surfacePolicy(),"ramp-"+r.angle);
    rampMeshes.push(wedge);
  }
  solid("motion-lab-wall-90",slopeMat,wall.x,wall.z,wall.width,wall.depth,wall.height);
  for(let i=0;i<stairs.count;i++)solid("motion-lab-stair-"+i,stepMat,stairs.x,stairs.z+(i+.5)*stairs.run,stairs.width,stairs.run,(i+1)*stairs.rise);
  solid("motion-lab-stair-landing",stepMat,stairs.x,stairs.z+stairs.count*stairs.run+2,stairs.width,4,stairs.count*stairs.rise);
  for(const l of ledges)solid("motion-lab-ledge-"+l.id,ledgeMat,l.x,l.z,l.width,l.depth,l.height);
  // Real Kael boulder source, with the same nonuniform scale and rotation
  // convention as Rocks.update, but no approximate cylinder in this lab.
  const rock={x:26,y:.65,z:4,s:3.2,rot:.65,tilt:.13,v:0,id:"motion-lab:irregular-rock"};
  const rockObject=mesh(rockGeometry(101+rock.v*17),ledgeMat,rock.x,rock.y,rock.z);
  rockObject.rotation.set(rock.tilt,rock.rot,rock.tilt*.6);rockObject.scale.set(rock.s*1.15,rock.s,rock.s);
  rockObject.name="motion-lab-irregular-rock";root.add(rockObject);rockObject.updateWorldMatrix(true,false);
  const rockTriangles=renderedCollisionTriangles(rockObject.geometry,rockObject.matrixWorld);
  WorldCollision?.triangleMesh({collisionId:rock.id,triangles:rockTriangles,support:true,mantle:true,climb:true});
  rock.triangleCount=rockTriangles.length;
  rock.maxX=Math.max(...rockTriangles.flat().map(v=>v[0]));
  const curve={x:32,z:0,id:"motion-lab:continuous-curve"};
  const curveObject=place("motion-lab-continuous-curve",slopeMat,{type:"profile",sections:[[0,0],[2,.5],[4,1.6],[6,4.6],[8,4.6]],width:6},[curve.x,0,curve.z],[0,0,0],[1,1,1],surfacePolicy(),"continuous-curve");
  const curveTriangles=renderedCollisionTriangles(curveObject.geometry,curveObject.matrixWorld);
  curve.triangleCount=curveTriangles.length;
  rampMeshes.push(curveObject);
  // Low mesh-only solid for actual mantle validation. Its geometry is the
  // authority for approach, landing and hand contacts; no primitive proxy.
  const mantle={x:32,z:14,id:"motion-lab:mesh-mantle"};
  const mantleObject=place("motion-lab-mesh-mantle",ledgeMat,{type:"meshBox",size:[2.4,1,2.4]},[mantle.x,.5,mantle.z],[0,0,0],[1,1,1],surfacePolicy(),"mesh-mantle");
  const target=new Group();target.name="motion-lab-training-dummy";target.position.set(dummy.x,0,dummy.z);root.add(target);
  const wood=new MeshStandardMaterial({color:0x826248,roughness:1}),pad=new MeshStandardMaterial({color:0xc3a47c,roughness:1});
  const cylinder=(name,r,h,y,mat)=>{
    const m=mesh(new CylinderGeometry(r,r,h,20),mat,0,y,0);m.name=name;target.add(m);
  };
  cylinder("base",.55,.14,.07,wood);cylinder("post",.13,1.7,.85,wood);
  cylinder("target-pad",.35,.78,1.16,pad);cylinder("target-cap",.23,.26,1.68,pad);
  addCyl({x:dummy.x,z:dummy.z,r:.35,y0:0,y1:1.81,walk:false,climbable:false});
  const stairHeight=(x,z,margin=0,exact=false)=>{
    const u=z-stairs.z,L=stairs.run*stairs.count;
    if(Math.abs(x-stairs.x)>stairs.width/2+margin||u<-margin||u>L+margin)return null;
    const q=clamp2(u,0,L);
    return exact?Math.min(stairs.count,Math.floor(q/stairs.run)+1)*stairs.rise:clamp2(q/stairs.run,0,stairs.count)*stairs.rise;
  };
  const height=(x,z)=>{
    if(inPool(x,z))return pool.bottom*Math.min(1,(pool.maxX-x)/pool.entry);
    const step=stairHeight(x,z,0,true);if(step!==null)return step;
    return 0;
  };
  return {root,pool,poolClimbs,water,stairs,ramps,rampMeshes,wall,ledges,dummy,rock,curve,mantle,height,stairHeight,waterLevel:(x,z)=>inPool(x,z)?pool.surface:-1e6};
}
function explainSkillError(error){
  if(error.startsWith('insufficient mana allocation')){
    const action=skillFragments.get(error.split(' ').at(-1))?.name;
    return action? action+'에 마나를 더 배분해 줘':'행동별 마나 부족';
  }
  return ({
    'unsupported baseAction':'장착 무기에 맞는 행동을 골라 줘',
    'invalid action count':'행동을 추가해 줘',
    'busy':'이전 동작이 끝나면 시전할 수 있어',
    'insufficient energy':'현재 MP 또는 SP 부족',
    'insufficient mana':'현재 MP 부족',
    'insufficient stamina':'현재 SP 부족',
    'mana exceeds maxMana':'최대 MP 초과',
    'shares must total 100':'마나 배분 합계는 100%여야 해'
  })[error]??error;
}
// Session-local developer controls. Only bootMotionLab installs these adapters.
function createLabBoosts(stats){
  const flags={power:false,immune:false,mana:false,stamina:false,noCooldown:false,fastCast:false,speed:1};
  const spend=stats.spend,drain=stats.drainStamina,setStamina=stats.setStamina,applyHealth=stats.applyHealth;
  stats.spend=(cost={})=>{
    const {mana=0,stamina=0}=cost;
    if(!Number.isFinite(mana)||mana<0||!Number.isFinite(stamina)||stamina<0)return spend(cost);
    return spend({mana:flags.mana?0:mana,stamina:flags.stamina?0:stamina});
  };
  stats.drainStamina=amount=>flags.stamina&&Number.isFinite(amount)&&amount>=0?0:drain(amount);
  stats.setStamina=value=>setStamina(flags.stamina&&Number.isFinite(value)&&value>=0?stats.maximum('stamina'):value);
  stats.applyHealth=delta=>flags.immune&&Number.isFinite(delta)&&delta<0?0:applyHealth(delta);
  return {flags,fill(){
    const state=stats.exportState();
    if(flags.mana){state.current.mana=stats.maximum('mana');state.wait.mana=0;}
    if(flags.stamina){state.current.stamina=stats.maximum('stamina');state.wait.stamina=0;}
    if(flags.mana||flags.stamina)stats.restore(state);
  }};
}
async function bootMotionLab({renderer,scene,camera,canvas2}){
  const statLab=true; // One isolated lab; the old statLab URL is an alias.
  // The page is disposable. Normal-world collision registrations are never built.
  WorldCollision?.setRegion('motion-lab');
  const fixtures=createMotionLabFixtures(scene);
  installMotionLabGround(fixtures);
  const pool=fixtures.pool;
  Save.load();
  const labSave={data:JSON.parse(JSON.stringify(Save.data)),write:()=>true};
  delete labSave.data.regionEntities;delete labSave.data.stats;delete labSave.data.equippedSkillCycles;
  const labCycleKey='sernbeld.motionLab.cycles.v3';
  const labSkills=createSkillLibrary(labSave);
  try{
    const data=JSON.parse(localStorage.getItem(labCycleKey));
    if(data&&Array.isArray(data.entries)){
      // Once the independent lab snapshot exists, a deleted world-imported cycle
      // must not be merged back into it on reload.
      const nextSave={data:{customSkills:(labSave.data.customSkills??[]).filter(e=>e?.version!==3)}};
      const nextLibrary=createSkillLibrary(nextSave);
      for(const entry of data.entries)if(entry?.version===3)nextLibrary.put(entry);
      if(!nextLibrary.equipCycle(data.equipped??null))nextLibrary.equipCycle(null);
      labSave.data.customSkills=nextSave.data.customSkills;
      labSave.data.equippedSkillCycle=nextSave.data.equippedSkillCycle;
       if(data.bindings&&typeof data.bindings==='object'&&!Array.isArray(data.bindings))labSave.data.equippedSkillCycles=data.bindings;
    }
  }catch{}
  labSave.write=()=>{try{localStorage.setItem(labCycleKey,JSON.stringify({entries:labSkills.list().filter(e=>e.version===3),equipped:labSave.data.equippedSkillCycle??null,bindings:labSave.data.equippedSkillCycles??null}));}catch{}return true;};
  labSave.data.settings.view="third";
  const labQuality=graphicsKey(labSave.data.settings.graphics),graphics=GRAPHICS[labQuality];
  scene.background=new Color(0xa7acb1);
  scene.fog=new Fog(0xa7acb1,55,150);
  const renderWaterView=createLabWaterView(scene,renderer,pool,fixtures.water);
  const gridFloor=new GridHelper(20,20,0x92999e,0x92999e);
  gridFloor.position.y=.003;gridFloor.name="motion-lab-grid";scene.add(gridFloor);
  scene.add(new HemisphereLight(0xffffff,0x777777,2.0));
  const light=new DirectionalLight(0xffffff,2.0);
  light.castShadow=true;
  light.shadow.mapSize.setScalar(1024*graphics.shadowScale);
  Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:35});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias=-.00015;
  scene.add(light,light.target,camera);
  hud.progress(.95,"테스트 캐릭터를 준비하는 중");
  const characterTypes={Group,Bone,Skeleton,SkinnedMesh,Mesh,MeshBasicMaterial,MeshStandardMaterial,Texture,SRGBColorSpace,NoColorSpace,BufferGeometry,BufferAttribute,ShaderMaterial,Vector2,Vector3,Vector4,Quaternion,Matrix4,Euler,Color,DoubleSide};
  const [studioSource,studioLod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
  studioSource.lod=studioLod;
  const studioFactory=createStudioGeometry(studioSource);
  const makeCharacter=(profile,options)=>createStudioModel(characterTypes,studioFactory,profile,{...options,painterlyEnvironment:shared});
  const player=new Player(createPlayerStats(undefined,{lab:true})),rig=new CameraRig(camera),movementCamera=new MovementCameraFollow(),ui=new GameUI();
  const boosts=createLabBoosts(player.stats),boost=boosts.flags;
  const input=new Input(canvas2,{stickEl:hud.el.stick,jumpEl:hud.el.jump,atkEl:$("atk"),sprintEl:$("sprint"),onAnyInput:()=>hud.hideHint()});
  const view=new ViewModel(camera),combat=new Combat({player,rig,ui,view,lab:true,thrustProfile:{basePower:10,reach:2.1,height:.85},mastery:()=>({physicalControl:3})});
  const impacts=createCombatImpacts(scene,camera),windups=[];
  const labRay=maktwoWorldRay;
  const labLootSave={data:{},write:()=>true};
  const labLootInventory=createItemRuntime(labLootSave,()=>ITEMS);
  const loot=createCombatLoot({scene,regionId:'motion-lab',inventory:labLootInventory,player,ui,ray:labRay});
  // The gesture lab imports source-authored meshes and shaders, which need the full bundled Three.js namespace.
  const [motionRegistry,{createLabTrainingTarget},{createLabCombatant,labOpponents}]=await Promise.all([
    loadCombatReactions(),import('./src/core/lab-training-target.js'),import('./src/entities/character/lab-combatant.js')
  ]);
  const labEntities=createEntityRegistry();
  const labRegions=createRegionLifecycle({registry:labEntities,save:labSave,events:GameEvents});
  const entityHealthArcs=createEntityHealthArcs({root:$("labels"),registry:labEntities,ray:labRay});
  const trainingActor=makeCharacter(resolveNpcAppearance({id:'motion-lab:person',name:'연습용 인형',gender:'male'}).character);
  trainingActor.group.name='motion-lab-human-target';trainingActor.setLOD(labQuality==='high'?1:2);scene.add(trainingActor.group);
  const clearLab=(a,b)=>{
    const dir=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z),d=dir.length();
    return d<.001||labRay(a,dir.divideScalar(d),d)>=d-.025;
  };
  const arenaContains=({x,z},margin=0)=>x>=2-margin&&x<=22+margin&&z>=.5-margin&&z<=11.5+margin;
  const arenaLine=new LineLoop(new BufferGeometry().setFromPoints([[2,.018,.5],[22,.018,.5],[22,.018,11.5],[2,.018,11.5]].map(point=>new Vector3(...point))),
    new LineBasicMaterial({color:0xd5dcdf,transparent:true,opacity:.46}));
  arenaLine.visible=false;scene.add(arenaLine);
  const encounterFlow=createCombatEncounter({contains:arenaContains});
  const groundForCombatant=(x,z,y=0)=>playerFootSurface(x,z,y);
  const canMoveCombatant=(from,to,body)=>{
    const colliding=playerContacts(to.x,to.z,to.y,[],body.radius,null,from);
    if(colliding.length)return false;
    return !(WorldCollision?.staticSweep(from.x,from.z,from.y,to.x-from.x,to.z-from.z,null,body.radius,body.height)?.length);
  };
  let encounter=false,opponents=[],trainingReaction=null,opponentConfigKey='';
  const encounterSettings={count:2,difficulty:'normal',health:null};
  const encounterDifficulties={
    easy:{power:.65,speed:.85,cooldown:1.4,maxConcurrent:1,startGap:.45,pursuit:0,escapeSpeed:PLAYER.walk},
    normal:{power:1,speed:1,cooldown:1,maxConcurrent:2,startGap:.45,pursuit:3.35,escapeSpeed:5.4},
    hard:{power:1.4,speed:1.15,cooldown:.75,maxConcurrent:3,startGap:.36,pursuit:4.05,escapeSpeed:6.3}
  };
  let encounterPolicy=encounterDifficulties.normal;
  function configuredOpponents(){
    const difficulty=encounterDifficulties[encounterSettings.difficulty];
    return Array.from({length:encounterSettings.count},(_,i)=>{
      const base=labOpponents[i%labOpponents.length],row=Math.floor(i/2);
      return {...base,id:row?base.id+'-'+(row+1):base.id,name:row?base.name+' '+(row+1):base.name,
        x:base.x+row*2.5,z:base.z-row*1.25,
        health:encounterSettings.health??base.health,basePower:base.basePower*difficulty.power,
        speed:base.speed*difficulty.speed,pursuitSpeed:difficulty.pursuit?difficulty.pursuit*(i%labOpponents.length===0?1:.9):base.speed*difficulty.speed,
        escapeSpeed:difficulty.escapeSpeed,cooldown:base.cooldown*difficulty.cooldown,opening:base.opening*difficulty.cooldown};
    });
  }
  const trainingTarget=createLabTrainingTarget({ground:fixtures.height,clear:clearLab});
  let counterWind=0,counterCooldown=0,queuedCast=false;
  let statCounter=false,statLog=[],statResult=null;
  const trainingTurn={angle:trainingTarget.state.yaw,velocity:0};
  const syncTrainingTarget=(dt,t)=>{
    const s=trainingTarget.state;
    const goal=trainingReaction?.yaw??s.yaw;
    advanceTurn(trainingTurn,nearestTurn(trainingTurn.angle,goal),dt,trainingReaction?combatTurn:locomotionTurn);
    trainingActor.group.position.set(s.x,s.y,s.z);trainingActor.group.rotation.y=trainingTurn.angle;
    trainingActor.animate(dt,t);trainingActor.model.rotation.x=trainingReaction?0:s.lean;
    if(trainingReaction)poseCombatReaction(three_module_exports,trainingActor,trainingReaction,avatars.solveCombatFoot,{groundSurface:playerFootSurface});
    else applyCombatReaction(trainingActor,trainingTarget.hit,s.age);
    if(counterWind>0&&trainingTarget.combat.alive()){const w=Math.sin(Math.PI*(1-counterWind/.55));trainingActor.B.upper_arm_right?.rotateX(-.9*w);trainingActor.B.ribcage?.rotateY(-.22*w);trainingActor.group.updateWorldMatrix(true,true);}
  };
  const labHealth=createCombatHealth({stats:player.stats,onChange:(hp,before,hit)=>{ui.hurt(hp/labHealth.max,hit?(before-hp)/labHealth.max:0);combat.downed=hp<=0;if(hit){
    if(!combat.downed&&combat.castLocked&&!interruptsPlayerCast(hit))return;
    queuedCast=false;
    const reason=hit.reaction==='fatal'?'쓰러짐':'피격으로 시전 중단';
    const equippedCast=avatars.gestureLab?.paidActive,mp=player.stats.current('mana');
    if(!combat.react(hit,reason))return;
    if(equippedCast){
      const refunded=player.stats.current('mana')-mp;
      statResult=reason+(refunded>0?' · MP '+refunded+' 반환':'');
    }
    rig.dipV-=.5;
  }}});
  const playerCapability={team:'player',body:()=>({x:player.pos.x,y:player.pos.y,z:player.pos.z,radius:PLAYER.radius,height:PLAYER.body}),alive:()=>labHealth.alive()&&player.mode==='walk',evading:()=>player.evading(),health:labHealth.health,receive:labHealth.receive,damagePolicy:(_ctx,base)=>boost.immune?{damage:0,absorbed:base.damage+ (base.absorbed??0)}:base};
  labRegions.mount('motion-lab',[{id:'player',kind:'player',ref:player,capabilities:{combat:playerCapability,stats:player.stats},getState:()=>player.stats.exportState(),setState:state=>player.stats.restore(state)},{id:'motion-lab:person',kind:'training-target',ref:trainingActor,capabilities:{reaction:trainingTarget,combat:{...trainingTarget.combat,alive:()=>!encounter&&trainingTarget.combat.alive()},stats:trainingTarget.stats},getState:()=>trainingTarget.stats.exportState(),setState:state=>trainingTarget.stats.restore(state),setActive:flag=>{trainingActor.group.visible=flag;}}]);
  const resolver=createCombatResolver({registry:labEntities,worldRay:labRay,attackPowerScale:sourceId=>sourceId==='player'&&boost.power?1000:1,onBlock:event=>{
    impacts.block(event);const line=statLog.find(x=>x.castId===event.castId);if(line)line.outcome='방어됨';
  },onHit:event=>{impacts.hit(event);if(statLab){const line=statLog.find(x=>x.castId===event.castId);if(line){line.damage+=event.damage;line.targets=(line.targets??0)+1;line.reaction=event.reaction;line.outcome='적중';}}if(event.targetId==='motion-lab:person'&&canReplaceCombatReaction(trainingReaction,event)){trainingReaction=startCombatReaction(event,trainingTarget.state,trainingTurn.angle);counterWind=0;counterCooldown=.65;}}});
  const onLabContact=createAuthoredContactHandler({resolver,sourceId:'player',groundAt:playerFootSurface,onApproach:v=>combat.queueApproach(v,true),
    authority:fragment=>{const item=avatars.gestureLab?.equippedWeapon,def=ITEMS[item?.definitionId];return def&&fragment.weaponTypes.includes(def.model)?{key:item.id??item.definitionId,basePower:item.stats?.dmg??def.dmg,reach:item.stats?.reach??def.reach}:null;},
    onBegin:cast=>{if(statLab)statLog.push({castId:cast.castId,stage:cast.stageId+1,action:cast.skillId,mana:cast.mana,nature:cast.nature,ap:cast.attackPower,damage:0,reaction:null,outcome:'미적중'});}
  });
  function updateCounter(dt){
    counterCooldown=Math.max(0,counterCooldown-dt);if(!trainingTarget.combat.alive()||!playerCapability.alive()){counterWind=0;return;}
    const s=trainingTarget.state,p=player.pos,dx=p.x-s.x,dz=p.z-s.z,d=Math.hypot(dx,dz);
    if(counterWind>0){counterWind-=dt;if(counterWind<=0){counterWind=0;counterCooldown=1.35;const cast=resolver.begin({sourceId:'motion-lab:person',damage:10,skillId:'training.counter'});resolver.area(cast,{x:s.x,y:s.y+.85,z:s.z},1.55,{forward:{x:Math.sin(s.yaw),z:Math.cos(s.yaw)},minDot:.55});}return;}
    if(counterCooldown===0&&d<1.65&&Math.abs(p.y-s.y)<.8&&d>.05){s.yaw=Math.atan2(dx,dz);counterWind=.55;}
  }
  const avatars=createCharacterRuntime({T:three_module_exports,scene,camera,player,Save:labSave,onLabContact,initialQuality:labQuality==='high'?2:1,
    onExternalComplete:(index,duration)=>combat.skillRunner?.completeStage(index,duration),onExternalInterrupt:()=>combat.cancelSkill('자세 또는 무기 변경으로 시전 중단'),externalActive:()=>!!combat.skillRunner?.isActive(),nextExternalAction:()=>combat.skillRunner?.nextAction(),
    getEquipped:()=>null,makeCharacter,combatShoulder:()=>encounter?PLAYER.radius+CONTACT_SKIN:0,
    makeWeapon:id=>makeEquipmentMesh(ITEMS[id],view.mat),view,height:PLAYER.height,
    attackPose:maktwoAttackPose,worldRay:labRay,groundSurface:playerFootSurface,runSpeed:PLAYER.run});
  rig.motion=labSave.data.settings.motion;
  const motionTrace=createMotionTrace();let traceRig=null,traceActor=null;
  const motionExperiment={manifest:()=>motionManifest(),rig:()=>measureRig(avatars.actor),replay:options=>replayMotion(makeCharacter,avatars.profile,options),start:()=>{traceActor=avatars.actor;traceRig=measureRig(traceActor);motionTrace.start();},stop:()=>motionTrace.stop(),read:()=>motionTrace.read()};
  Object.assign(combat,{authoredRuntime:avatars,resolver});
  let castProgress=null;
  const skillCasting=()=>!!(combat.skillRunner?.isActive()||avatars.gestureLab?.paidActive);
  function startCustomSkill(config){
    if(avatars.gestureLab?.active)return {ok:false,reason:'이전 동작이 끝나면 시전할 수 있어'};
    const result=combat.startSkill(config,{
      onComplete:()=>{castProgress.state='finished';},
      onCancel:(reason,returned)=>{
        castProgress.state='interrupted';
        castProgress.message=reason+(returned>0?' · MP '+returned+' 반환':'');
      },
      onStage:(step,index,result)=>{
        castProgress.index=index;castProgress.action=step.action;
        if(!statLab||step.action!=='thrust')return;
        const hit=result?.impact?.hit;
        statLog.push({stage:index+1,action:step.action,mana:step.mana,ap:result?.cast.attackPower??null,damage:hit?.damage??0,reaction:hit?.reaction??null,outcome:hit?'적중':result?.impact?.blocked?'차단':'빗나감'});
      }
    });
    if(result.ok){
      const count=Array.isArray(config.actions)?config.actions.reduce((sum,action)=>sum+action.repeat,0):config.repeat;
      castProgress={state:'casting',count,index:-1,action:null};
      statLog=[];
    }
    return result;
  }
  function reset(combatPosition=false){
    queuedCast=false;combat.inputEpoch++;combat.cancelSkill('훈련 초기화');castProgress=null;onLabContact.reset();combat.swing=combat.approach=combat.reaction=trainingReaction=null;combat.queued=false;
    counterWind=counterCooldown=0;avatars.gestureLab?.stop();impacts.reset();
    labLootSave.data={};loot.clear();ui.setPrompt(null);
    combat.cycle?.reset();player.stats.reset();player.exhausted=false;labHealth.reset();trainingTarget.reset();trainingTurn.angle=trainingTarget.state.yaw;trainingTurn.velocity=0;syncTrainingTarget(0,0);
    for(const enemy of opponents)enemy.leave();
    encounterFlow.reset();
    encounter=combatPosition==='encounter';document.body.classList.toggle('lab-combat-active',encounter);trainingActor.group.visible=!encounter;arenaLine.visible=encounter;
    statLog=[];statResult=null;
    if(encounter){
      encounterPolicy=encounterDifficulties[encounterSettings.difficulty];
      const key=JSON.stringify(encounterSettings);
      if(key!==opponentConfigKey){
        for(const enemy of opponents){labEntities.remove(enemy.profile.id);enemy.actor.dispose();}
        opponents=[];opponentConfigKey=key;
      }
      if(!opponents.length)opponents=configuredOpponents().map(profile=>{
        const actor=makeCharacter(resolveNpcAppearance(profile).character);
        actor.group.name=profile.id;actor.setLOD(labQuality==='high'?1:2);scene.add(actor.group);
        const enemy=createLabCombatant({T:three_module_exports,profile,actor,registry:labEntities,motions:motionRegistry,resolver,
          solveFoot:avatars.solveCombatFoot,ground:groundForCombatant,canMove:canMoveCombatant,onWindup:(p,...cue)=>windups.push([p.clone(),...cue]),escape:{radius:PLAYER.radius,speed:profile.escapeSpeed},
          onAsh:impacts.ash,onDefeat:enemy=>loot.drop(enemy.profile.id,[['clear_crystal',1]],enemy.combat.body()),
          canSee:(a,b)=>clearLab({x:a.x,y:a.y+.8,z:a.z},{x:b.x,y:b.y+.8,z:b.z})});
        labEntities.register({id:profile.id,kind:'lab-opponent',region:'motion-lab',ref:actor,capabilities:{combat:enemy.combat,stats:enemy.stats}});
        return enemy;
      });
      for(const enemy of opponents)enemy.start();
      player.teleport(9,8,-Math.PI/2,initialViewPitch(avatars.mode==='third',player.mode));
    }else if(combatPosition===true)player.teleport(6,-2.7,0,initialViewPitch(avatars.mode==='third',player.mode));
    else player.teleport(0,0,0,initialViewPitch(avatars.mode==='third',player.mode,-.10));
    movementCamera.reset(player);
  }
  reset();
  $("hudMapOpen").style.display="none";
  $("hudRail").classList.remove("hud-rail--map");
  $("bagBtn").style.display="none";
  $("atk").hidden=!IS_MOBILE;
  $("sprint").hidden=!IS_MOBILE;
  $("clock").textContent="모션·전투 통합 테스트";
  document.querySelector(".hud-world-kicker").textContent="개발자 모드";
  $("goal").textContent="";
  const previewBar=document.createElement("div");previewBar.id="motionLabPreviews";previewBar.dataset.statLab="1";previewBar.setAttribute("role","group");previewBar.setAttribute("aria-label","모션·스킬·실전 수치 통합 테스트");
  previewBar.style.cssText="position:fixed;top:var(--lab-panel-top,3.4rem);left:var(--lab-panel-left,50%);transform:translateX(var(--lab-panel-shift,-50%));z-index:20;width:var(--lab-panel-width,min(33rem,94vw));max-height:min(64dvh,calc(100dvh - 5rem));overflow:auto;background:#181818f5;color:#fff;border-radius:.8rem;padding:.55rem;font-size:.75rem;box-sizing:border-box;pointer-events:auto";
  document.body.append(previewBar);
  const combatStatus=document.createElement('div');combatStatus.id='motionLabCombatStatus';combatStatus.style.cssText='font-size:.75rem;text-align:center;color:var(--seed-white,#fff);pointer-events:none';previewBar.append(combatStatus);
  let setPanelExpanded=()=>{};
  const fightButton=document.createElement('button');fightButton.type='button';fightButton.id='motionLabFight';fightButton.textContent='실전 전투 시작';
  fightButton.onclick=()=>{impacts.enableSound();reset('encounter');setPanelExpanded(false);};
  const skillRow=document.createElement('div');skillRow.className='motion-lab-quick-row';const customButton=document.createElement('button');customButton.type='button';customButton.id='motionLabCustomCast';customButton.textContent='제작 기술 시전';customButton.title='저장한 기술 또는 기본 테스트 기술을 실제 자원으로 시전';
  skillRow.append(customButton);const castBar=document.createElement('div');castBar.id='motionLabCastBar';castBar.append(skillRow);const fightRow=document.createElement('div');fightRow.className='motion-lab-fight-row';fightRow.append(fightButton,combatStatus);castBar.append(fightRow);previewBar.prepend(castBar);
  new ResizeObserver(()=>previewBar.style.setProperty('--lab-sticky-height',castBar.offsetHeight+'px')).observe(castBar);
  let attemptCast=()=>{};
  let labPreviousView=null;
  labSkills.bindEquipmentContext(()=>avatars.authoredContext());
  const labWorkbench=createSkillWorkbench({
    library:labSkills,actor:()=>cycleActorFromStats(player.stats,combat.mastery()),context:()=>avatars.authoredContext(),loadActions:()=>avatars.loadAuthored(),
    equipCycle:id=>combat.equipCycle(labSkills,id),castCycle:()=>combat.castCycle(labSkills),cycleState:()=>combat.cycleFor(labSkills).state(),
    isBusy:()=>combat.inputBusy,
    inputStamp:()=>combat.inputEpoch+':'+player.teleportId,
    canBuffer:()=>combat.recoveryCancelable,onBuffer:()=>combat.hurryRecovery(),
    canOpen:()=>ui.travel.hidden&&combat.canAct(),canCast:()=>ui.travel.hidden&&combat.canAct(),
    enter:()=>{labPreviousView={third:avatars.mode==='third',yaw:player.yaw,pitch:player.pitch};input.releaseInput();input.lookOnly=true;avatars.setThird(false,{persist:false});previewBar.hidden=true;},
    leave:()=>{avatars.setThird(labPreviousView.third,{persist:false});player.yaw=labPreviousView.yaw;player.pitch=labPreviousView.pitch;input.releaseInput();input.lookOnly=false;previewBar.hidden=!ui.travel.hidden;}
  });
  ui.onInteract=()=>{if(ui.travel.hidden&&!labWorkbench.isOpen())loot.candidate(player)?.act();};
  {
    const controls=document.createElement('div');controls.id='motionLabEncounterSettings';
    controls.style.cssText='display:flex;flex-wrap:wrap;gap:.4rem;align-items:center';
    const field=(title,el)=>{const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:.25rem';label.textContent=title;el.style.cssText='min-height:2.75rem;max-width:8rem;background:#303238;color:white;border:0;border-radius:.4rem;padding:.3rem;font:inherit';label.append(el);controls.append(label);return el;};
    const pick=(id,title,options)=>{const el=document.createElement('select');el.id=id;for(const [value,name] of options){const opt=document.createElement('option');opt.value=value;opt.textContent=name;el.append(opt);}return field(title,el);};
    const count=pick('motionLabEnemyCount','적 수',Array.from({length:6},(_,i)=>[i+1,(i+1)+'명']));count.value='2';
    const difficulty=pick('motionLabDifficulty','난이도',[['easy','쉬움'],['normal','보통'],['hard','어려움']]);difficulty.value='normal';
    const health=document.createElement('input');health.id='motionLabEnemyHealth';health.type='number';health.min='1';health.max='5000';health.step='1';health.placeholder='기본';health.style.width='5rem';field('적 체력',health);
    count.onchange=()=>{encounterSettings.count=+count.value;};
    difficulty.onchange=()=>{encounterSettings.difficulty=difficulty.value;};
    health.onchange=()=>{encounterSettings.health=health.value===''?null:Math.min(5000,Math.max(1,Math.round(Number(health.value)||1)));health.value=encounterSettings.health??'';};
    const note=document.createElement('div');note.textContent='전투 시작·재시작 시 적용 · 체력 공란은 적 종류별 기본값';note.style.cssText='width:100%;color:#bcbcbc';controls.append(note);
    const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;controls.append(b);return b;};
    button('인형 앞에서 연습',()=>{reset(true);setPanelExpanded(false);});
    const counter=button('반격 OFF',()=>{statCounter=!statCounter;counter.textContent=statCounter?'반격 ON':'반격 OFF';counterWind=counterCooldown=0;});
    previewBar.append(controls);
    const collapse=document.createElement('button');collapse.type='button';collapse.id='motionLabToggleSettings';collapse.textContent='접기';collapse.setAttribute('aria-expanded','true');
    skillRow.append(collapse);
    setPanelExpanded=expanded=>{collapse.setAttribute('aria-expanded',String(expanded));collapse.textContent=expanded?'접기':'장비·전투 설정';previewBar.classList.toggle('lab-collapsed',!expanded);previewBar.scrollTop=0;};
    collapse.onclick=()=>setPanelExpanded(collapse.getAttribute('aria-expanded')==='false');
    customButton.textContent='장착 기술 사용';customButton.title='장착한 기술 실행';
    attemptCast=customButton.onclick=()=>{
      const lab=avatars.gestureLab;
      if(skillCasting()||combat.swing||lab?.active){
        if(!combat.downed&&skillCasting()&&combat.recoveryCancelable){queuedCast=true;combat.hurryRecovery();}
        return;
      }
      if(!combat.canAct())return;
      const record=lab?.selectedRecord;
      if(!record){combat.attack();return;}
      const policy=labActionPolicy(record);
      const plan=policy?createLabActionPlan(record,{mana:10,repeat:1,speed:1,power:1,distribution:'even',nature:'focus'}):null;
      if(policy&&!plan)return;
      castProgress=null;statLog=[];
      lab.attack(policy?{mana:10,repeat:1,speed:1,power:1,distribution:'even',nature:'focus'}:{nature:'focus'});
    };
  }
  const boostPanel=document.createElement('details');boostPanel.id='motionLabBoosts';
  const boostSummary=document.createElement('summary');boostSummary.textContent='초월자 모드';boostSummary.style.cssText='padding:.55rem;cursor:pointer';boostPanel.append(boostSummary);
  const boostFields=document.createElement('div');boostFields.style.cssText='display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;padding:.25rem';boostPanel.append(boostFields);
  const boostKeys=['power','immune','mana','stamina','noCooldown','fastCast'];
  const boostInputs=new Map();
  const boostMaster=document.createElement('button');boostMaster.type='button';boostMaster.id='motionLabBoostMaster';boostFields.append(boostMaster);
  function clearBoostCast(){
    combat.cancelSkill('개발자 능력 변경');avatars.gestureLab?.stop();combat.swing=combat.approach=null;combat.queued=queuedCast=false;combat.inputEpoch++;
  }
  function syncBoost(){
    player.devMoveScale=boost.speed;player.devNoCooldown=boost.noCooldown;player.devCastScale=boost.fastCast?2:1;
    if(boost.noCooldown)player.dodgeReadyAt=player.simTime;
    boosts.fill();if(boost.stamina)player.exhausted=false;
    for(const [key,input] of boostInputs)input.checked=boost[key];
    boostSpeed.value=String(boost.speed);
    const active=boostKeys.some(key=>boost[key])||boost.speed!==1;
    boostMaster.textContent=active?'모두 OFF':'모두 ON';
    boostSummary.textContent=active?'초월자 모드 · 활성':'초월자 모드';
  }
  function setBoost(patch){
    if(!patch||typeof patch!=='object')return false;
    for(const [key,value] of Object.entries(patch)){
      if(key==='speed'? ![1,1.5,2,3].includes(value):!boostKeys.includes(key)||typeof value!=='boolean')return false;
    }
    if(Object.keys(patch).some(key=>patch[key]!==boost[key]))clearBoostCast();
    Object.assign(boost,patch);syncBoost();return true;
  }
  boostMaster.onclick=()=>{const enable=!(boostKeys.some(key=>boost[key])||boost.speed!==1);setBoost({...Object.fromEntries(boostKeys.map(key=>[key,enable])),speed:enable?2:1});};
  for(const [key,label] of [['power','공격력 ×1000'],['immune','무적·경직 면역'],['mana','무한 MP'],['stamina','무한 SP'],['noCooldown','회피 쿨타임 제거'],['fastCast','시전 속도 ×2']]){
    const wrap=document.createElement('label');wrap.style.cssText='display:flex;align-items:center;gap:.25rem;min-height:2rem';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.id='motionLabBoost-'+key;checkbox.onchange=()=>setBoost({[key]:checkbox.checked});boostInputs.set(key,checkbox);
    wrap.append(checkbox,document.createTextNode(label));boostFields.append(wrap);
  }
  const speedLabel=document.createElement('label');speedLabel.textContent='이동 속도 ';
  const boostSpeed=document.createElement('select');boostSpeed.id='motionLabBoost-speed';
  for(const n of [1,1.5,2,3]){const o=document.createElement('option');o.value=String(n);o.textContent='×'+n;boostSpeed.append(o);}
  boostSpeed.onchange=()=>setBoost({speed:Number(boostSpeed.value)});speedLabel.append(boostSpeed);boostFields.append(speedLabel);
  function restoreBoostHealth(){
    clearBoostCast();combat.reaction=null;combat.downed=false;combat.pendingRespawn=false;
    player.stats.reset();player.exhausted=false;player.dodge=null;player.dodgeRequest=0;player.dodgeReadyAt=player.simTime;labHealth.reset();syncBoost();
  }
  const recover=document.createElement('button');recover.type='button';recover.id='motionLabBoostRecover';recover.textContent='즉시 부활 · 완전 회복';recover.onclick=restoreBoostHealth;boostFields.append(recover);
  const boostNote=document.createElement('div');boostNote.textContent='이 테스트 공간 전용 · 저장되지 않음';boostNote.style.cssText='width:100%;color:#bcbcbc';boostFields.append(boostNote);
  previewBar.append(boostPanel);syncBoost();
  ui.renderTravel=()=>{
    $("systemMenuTitle").textContent="모션·전투 통합 테스트";
    $("systemMenuBack").hidden=true;$("menuMoney").hidden=true;
    const body=ui.travel.querySelector(".system-menu-body");body.replaceChildren();
    const add=(label,action)=>{
      const b=document.createElement("button");b.type="button";b.className="system-menu-link";
      const span=document.createElement("span");span.textContent=label;b.append(span);b.onclick=action;body.append(b);
    };
    add(encounter?'실전 전투 재시작':'실전 전투 시작',()=>{fightButton.click();ui.close(ui.travel);});
    add("원래 위치로 초기화",()=>{reset();ui.close(ui.travel);});
    add(avatars.mode==="third"?"1인칭으로 전환":"3인칭으로 전환",()=>{avatars.setThird(avatars.mode!=="third",{persist:false});ui.close(ui.travel);});
    add("실제 월드로 돌아가기",()=>location.replace(motionLabURL(false)));
    const note=document.createElement("p");note.className="system-menu-note";
    note.textContent="북쪽: 30°·45°·60° 경사와 90° 벽 / 서쪽: 수영 연못 / 남쪽: 계단과 높이별 턱 / 동쪽: 더미·불규칙 바위·연속 경사. 실전 전투 시작으로 녹슨 파수꾼과 잔뢰술사에게 도전할 수 있습니다. 상단에서 장비와 적 수·난이도·체력을 설정하고 전투를 시작합니다. 마법진에서 순환 기술을 저장·장착할 수 있습니다. J는 기본 공격, K는 순환 기술입니다.";body.append(note);
  };
  const measureResolution=createAdaptiveDpr();
  const maxDpr=()=>Math.min(devicePixelRatio||1,graphics.dpr,labQuality==='high'?1.25:1);
  let dprCap=maxDpr(),dprNow=dprCap;
  const resize=()=>{
    dprCap=maxDpr();dprNow=Math.min(dprNow,dprCap);
    renderer.setPixelRatio(dprNow);
    renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  };
  addEventListener("resize",resize);resize();
  hud.ready({name:"모션·전투 통합 테스트",subtitle:"개발자 모드 · 저장되지 않는 독립 공간"});
  hud.el.hint.textContent=IS_MOBILE?"왼쪽 드래그로 이동 · 오른쪽 드래그로 시점 · 달리기 버튼 탭은 회피, 누르고 있으면 달리기":"WASD 이동 · 드래그로 시점 · Shift 회피(누르고 있으면 달리기) · Space 점프 · J 기본 공격 · K 순환 기술 · Esc 메뉴";
  let last=performance.now(),shadowAt=-Infinity,cameraTarget={engaged:false,target:null};
  const combatCameraTarget=createCombatCameraTarget();
  const tick=now=>{
    const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;const t=now/1000;
    const dpr=measureResolution.update(dt,dprNow,graphics.floor,dprCap);
    if(dpr!==dprNow){dprNow=dpr;resize();}
    for(const code of input.consumeToggles()){if(code==="Escape"){if(labWorkbench.isOpen())labWorkbench.dismiss();else ui.toggleTravel();}else if(code==="KeyK"&&!labWorkbench.isOpen())labWorkbench.requestCast();else if(code==="KeyE")ui.onInteract();}
    if(!ui.travel.hidden||labWorkbench.isOpen()){
      labWorkbench.clearInput();queuedCast=false;movementCamera.reset(player);input.releaseInput();
    }else{
      input.independentHeading=avatars.mode==="third";
      player.viewPitchBias=input.independentHeading?-THIRD_PERSON_DEFAULT_PITCH:0;
      const manualLook=player.look(input);
      const attack=input.consumeAttack();
      const followUp=queuedCast&&!combat.castLocked&&!avatars.gestureLab?.active;
      if(followUp)queuedCast=false;
      if(attack){labWorkbench.clearInput();combat.attack();}
      if(followUp)attemptCast();
      labWorkbench.update();
      if(combat.recoveryCancelable&&(input.move().mag>.5||input.peekDodge()))combat.hurryRecovery();
      const castLocked=combat.castLocked;
      const autoCameraAllowed=input.independentHeading&&!castLocked;
      movementCamera.prepare(player,input,manualLook,autoCameraAllowed);
      const contacts=encounter?opponents.filter(enemy=>enemy.combat.alive()).map(enemy=>{const b=enemy.combat.body();return {type:'cyl',x:b.x,z:b.z,r:b.radius,bot:b.y,top:b.y+b.height,walk:false};}):[];
      advanceCombatLocomotion(dt,player,combat,input,contacts);
      cameraTarget=combatCameraTarget(combat.resolver,player,combat,dt);
      movementCamera.update(dt,player,{target:cameraTarget.target,locked:castLocked,enabled:input.independentHeading&&!combat.downed});
    }
    rig.updateView(dt,cameraTarget.engaged&&avatars.mode==="third",player.swimming,combat.castLocked||!!combat.swing?.customVisual||!!combat.approach);
    previewBar.hidden=!ui.travel.hidden||labWorkbench.isOpen();
    const editingSkill=labWorkbench.isOpen();
    if(encounter){
      if(ui.travel.hidden&&!editingSkill){
        const {x,y,z}=player.pos;
        const recovering=avatars.gestureLab?.recovering||!!(combat.swing&&combat.swing.t>=combat.swing.spec.windup+combat.swing.spec.swing);
        const {target,owners,starter}=encounterFlow.step(dt,playerCapability.alive()?{id:'player',x,y,z,recovering}:null,opponents,encounterPolicy);
        for(const enemy of opponents)enemy.update(dt,t,target,owners.has(enemy),enemy===starter);
      }
    }
    else{
      trainingTarget.update(dt);
      if(ui.travel.hidden&&statCounter&&!trainingReaction)updateCounter(dt);
    }
    const manaWasActive=combat.manaCasting;
    combat.update(dt,{paused:!ui.travel.hidden||labWorkbench.isOpen()});
    if(ui.travel.hidden){
      const practice=trainingTarget.state;
      trainingReaction=advanceCombatReaction(trainingReaction,dt,null,{grounded:practice.y<=fixtures.height(practice.x,practice.z)+.015});
      combat.advanceMana(dt,manaWasActive);
    }
    updatePlayerPresentation(dt,t,player,combat,avatars,rig,labRay,input,ui.travel.hidden&&!editingSkill);
    labWorkbench.refreshHud();
    for(const cue of windups)impacts.windup(...cue);
    windups.length=0;
    if(!encounter)syncTrainingTarget(dt,t);
    impacts.update(dt);
    loot.update(dt,encounter);
    ui.setPrompt(encounter&&ui.travel.hidden&&!editingSkill?loot.candidate(player):null);
    const status='HP '+Math.ceil(labHealth.health())+'/'+labHealth.max+' · MP '+Math.floor(player.stats.current('mana'))+' · SP '+Math.floor(player.stamina);
    const fightState=encounter?(combat.downed?'패배 · 재시작':opponents.every(e=>!e.combat.alive())?'승리':(encounterFlow.engaged?'':'전투 구역 밖 · ')+(opponents.length>2?opponents.filter(e=>e.combat.alive()).length+'/'+opponents.length+'명 생존':opponents.map(e=>e.profile.name+' '+Math.ceil(e.combat.health())+'/'+e.stats.maximum('health')).join(' · '))):'연습용 인형 '+Math.ceil(trainingTarget.combat.health())+'/'+trainingTarget.stats.maximum('health');
    const display=status+' · '+fightState;if(combatStatus.textContent!==display)combatStatus.textContent=display;
    const fightLabel=encounter?'실전 전투 재시작':'실전 전투 시작';if(fightButton.textContent!==fightLabel)fightButton.textContent=fightLabel;
    customButton.disabled=combat.downed||!combat.canAct();
    if(motionTrace.active){
      try{
        const actor=avatars.actor,root=player.pos;
        if(actor!==traceActor)throw Error('actor changed; restart trace');
        const hit=WorldCollision?.support([root.x,root.y,root.z],{radius:PLAYER.radius,height:PLAYER.body},{maxRise:PLAYER.step,maxDrop:.5});
        motionTrace.push(capturePose(actor,readMotionState(player,actor,hit),{time:t,groundSurface:playerFootSurface,ankleRest:traceRig.ankleRest}));
      }catch(e){motionTrace.stop(String(e));}
    }
    light.target.position.set(player.pos.x,0,player.pos.z);
    light.position.copy(light.target.position).add(new Vector3(5,10,6));
    if(now-shadowAt>=50){shadowAt=now;renderer.shadowMap.needsUpdate=true;}
    hud.tick(dt,renderWaterView(camera),player.pos);
    ui.setStamina(player,camera,avatars.mode==="third"&&avatars.bodyRoot.visible,ui.travel.hidden);
    ui.updatePromptPlacement(player,camera,avatars.mode==="third"&&avatars.bodyRoot.visible);
    entityHealthArcs.update(camera,'motion-lab',ui.travel.hidden&&!labWorkbench.isOpen()&&!avatars.isOpen,now);
  };
  await avatars.loadAuthored();
  renderer.setAnimationLoop(tick);
  window.__dev={motionLab:true,boosts:{get state(){return {...boost};},set:setBoost,recover:restoreBoostHealth},placements:worldPlacementAccess(scene,'motion-lab'),statLab,encounterFlow,get opponents(){return opponents;},get encounterSettings(){return {...encounterSettings};},statReport:()=>({result:statResult,progress:castProgress?{...castProgress}:null,stages:statLog.map(s=>({...s}))}),labEntities,trainingTarget,trainingActor,combatResolver:resolver,playerHealth:labHealth,skills:{start:startCustomSkill,actor:()=>skillActorFromStats(player.stats,{physicalControl:3}),library:labSkills,cycleActor:()=>cycleActorFromStats(player.stats,combat.mastery()),validateCycle:cfg=>validateCycle(cfg,cycleActorFromStats(player.stats,combat.mastery()),avatars.authoredContext()),previewLegacy:cfg=>previewLegacyCycle(cfg,cycleActorFromStats(player.stats,combat.mastery()),avatars.authoredContext()),equipCycle:id=>combat.equipCycle(labSkills,id),cycleState:()=>combat.cycleFor(labSkills).state(),castCycle:()=>combat.castCycle(labSkills),basic:()=>combat.attack()},motionExperiment,collision:{stats:()=>WorldCollision?.debugSnapshot(),probe:(x,z,y)=>{const legacy=playerFloor(x,z,y+PLAYER.step),hit=WorldCollision?.support([x,y,z],{radius:PLAYER.radius,height:PLAYER.body},{maxRise:PLAYER.step});return {legacy,hit,difference:hit?hit.point[1]-legacy:null};}},scene,camera,renderer,renderWaterView,player,input,rig,avatars,fixtures,combat,waterLevel,playerTerrain,playerFloor,playerFootSurface,playerContacts,collidersAt,ui,Save:labSave,reset,frame:(now=performance.now())=>tick(now)};
}
// Peripheral vision: sample the already display-encoded framebuffer, not a
// linear render target. This preserves the original painterly colors and MSAA.
// Inscribe the hole inside the existing .74 discard radius; preserve UVs.
function peripheralVisionRingData(){
  const count=64,position=[],uv=[],index=[];
  for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count,x=Math.cos(a),y=Math.sin(a);
    const outer=1/Math.max(Math.abs(x),Math.abs(y));
    for(const r of [.7399,outer]){
      const px=x*r,py=y*r;
      position.push(px,py,0);uv.push((px+1)*.5,(py+1)*.5);
    }
    const j=i*2,k=((i+1)%count)*2;
    index.push(j,j+1,k+1,j,k+1,k);
  }
  return {position,uv,index};
}
function buildPeripheralVisionGeometry(){
  const {position,uv,index}=peripheralVisionRingData(),g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(position,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  g.setIndex(index);return g;
}
function createPeripheralVision(renderer,enabled=true){
  if(!enabled)return ()=>{};
  const size=new Vector2(),screen=new Scene(),screenCamera=new OrthographicCamera(-1,1,1,-1,0,1);
  let capture=null;
  const uniforms={uFrame:{value:null},uStep:{value:new Vector2()}};
  const material=new ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D uFrame;
      uniform vec2 uStep;
      varying vec2 vUv;
      void main(){
        float edge=smoothstep(.74,1.28,length((vUv-.5)*2.));
        if(edge<=0.)discard;
        vec2 d=uStep*edge;
        vec4 center=texture2D(uFrame,vUv);
        vec3 soft=(texture2D(uFrame,vUv+vec2(d.x,d.y)).rgb
          +texture2D(uFrame,vUv+vec2(-d.x,d.y)).rgb
          +texture2D(uFrame,vUv+vec2(d.x,-d.y)).rgb
          +texture2D(uFrame,vUv-vec2(d.x,d.y)).rgb)*.25;
        gl_FragColor=vec4(mix(center.rgb,soft,.65*edge),center.a);
      }`
  });
  const quad=new Mesh(buildPeripheralVisionGeometry(),material);
  quad.frustumCulled=false;screen.add(quad);
  return ()=>{
    if(renderer.getRenderTarget()!==null||renderer.getContext().isContextLost())return;
    renderer.getDrawingBufferSize(size);
    if(size.x<2||size.y<2)return;
    if(!capture||capture.image.width!==size.x||capture.image.height!==size.y){
      capture?.dispose();
      capture=new FramebufferTexture(size.x,size.y);
      capture.minFilter=capture.magFilter=LinearFilter;
      uniforms.uFrame.value=capture;
    }
    // Radius is in CSS pixels, independent of adaptive render resolution.
    const radius=1.65*renderer.getPixelRatio();
    uniforms.uStep.value.set(radius/size.x,radius/size.y);
    renderer.copyFramebufferToTexture(capture);
    const clear=renderer.autoClear,reset=renderer.info.autoReset;
    renderer.autoClear=false;renderer.info.autoReset=false;
    try{renderer.render(screen,screenCamera);}
    finally{renderer.autoClear=clear;renderer.info.autoReset=reset;}
  };
}
async function boot() {
  const screenDirection = createOrientationPreference();
  void screenDirection.restore();
  const canvas2 = document.getElementById("view");
  const lab=new URLSearchParams(location.search).get("motionLab")==="1";
  // On mobile the lab's capped draw buffer already limits pixel work. Avoid
  // paying for multisampled color/depth on top of the shadow refresh.
  const renderer = new WebGLRenderer({ canvas: canvas2, antialias: !lab||!IS_MOBILE, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = NoToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(65, innerWidth / innerHeight, 0.2, 14e3);
  camera.rotation.order = "YXZ";
  if(lab){
    shared.uNoise.value=makeNoiseTexture();
    shared.uNatureNoise.value=makeNatureNoiseTexture();
    shared.uSunDir.value.set(-.45,.63,.63).normalize();
    await bootMotionLab({renderer,scene,camera,canvas2});return;
  }
  const renderPeripheralVision=createPeripheralVision(renderer,new URLSearchParams(location.search).get("peripheralBlur")!=="0");
  hud.progress(0.01, "\uC9C8\uAC10\uC744 \uADF8\uB9AC\uB294 \uC911");
  await nextFrame2();
  shared.uNoise.value = makeNoiseTexture();
  shared.uNatureNoise.value=makeNatureNoiseTexture();
  shared.uStroke.value = makeStrokeTexture();
  const anisotropy = Math.min(IS_MOBILE ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  shared.uNoise.value.anisotropy = anisotropy;
  shared.uNatureNoise.value.anisotropy=Math.min(4,anisotropy);
  shared.uStroke.value.anisotropy = anisotropy;
  const region = createStarterRegion(SERNBELD);
  const legacyFixture=region===SERNBELD;
  Save.load();
  const cachedResidentActivity=residentActivityCache.read();
  const migratedWeapons=migrateTrialWeaponSave(Save.data,ITEMS);
  Inventory.initialize();
  const quarantinedTestWeapons=quarantineWorldTestWeapons(Save.data,ITEMS);
  if(quarantinedTestWeapons) Inventory.initialize();
  const starterCap=Inventory.grantStarterItem("baker_boy_cap");
  if(!starterCap.ok)console.warn("Starter cap grant:",starterCap.reason);
  if(migratedWeapons||quarantinedTestWeapons) Save.write();
  if (discardLegacyAnimalTasks(Save.data)) Save.write();
  for(const side of ['right','left']){
    const item=Inventory.equipped(side),def=ITEMS[item?.definitionId];
    if(item?.wear<100&&def?.asset)equipmentPresentation(def).preload(def);
  }
  WorldCollision?.setRegion(region.id);
  await generateWorld(region, (p, t) => hud.progress(p, t));
  // Register the actual generated heightfield and fixed stair records once.
  // Sampled normals never replace the current sliding/traversal authority yet.
  const waterBounds=installGeneratedWorldGround(region);
  shared.uSunDir.value.copy(World.sun);
  shared.uHeight.value = World.heightTex;
  shared.uMask.value = World.maskTex;
  shared.uBake.value = World.bakeTex;
  hud.progress(0.96, "\uD48D\uACBD\uC744 \uC138\uC6B0\uB294 \uC911");
  await nextFrame2();
  scene.add(makeSky());
  const tmat = makeTerrainMaterial();
  const terrain = new TerrainLOD(scene, tmat);
  scene.add(makeFarRing(tmat));
  const updateWaterView=createWaterView(scene,renderer);
  const ocean = makeOcean();
  scene.add(ocean);
  const rivers = makeRivers();
  const riverSurfaceAt=rivers.userData.waterSurfaceAt;
  if(region.rivers.length)WorldCollision?.water({collisionId:region.id+":river",bounds:waterBounds,priority:1,
    contains:(x,z)=>{const surface=riverSurfaceAt(x,z);return surface!==null&&surface>CFG.seaLevel;},
    surfaceAt:riverSurfaceAt,bottomAt:heightfieldTriangle});
  scene.add(rivers);
  const blockout = buildBlockout(region);
  scene.add(blockout);
  let townVisual=null;
  if(region.townV14){
    townVisual=await createTownV14Visuals(three_module_exports,heightfieldTriangle,{GLTFLoader,anisotropy,yieldFrame:nextFrame2,progress:f=>hud.progress(.96+.012*f,'시작 마을 건축 중')});
    scene.add(townVisual.root);
    const collisionMaterial=new MeshStandardMaterial({visible:false});
    mountWorldPlacements(scene,region.id,townVisual.collisions,{'v14-collision':collisionMaterial},false);
    region.placements=townVisual.collisions;region.townV14.stats=townVisual.stats;
    GameEvents.on('region.suspended',({region:id})=>{if(id===region.id)townVisual.root.visible=false;});
    GameEvents.on('region.activated',({region:id})=>{if(id===region.id)townVisual.root.visible=true;});
    GameEvents.on('region.unmounted',({region:id})=>{if(id===region.id){townVisual.dispose();collisionMaterial.dispose();}});
  }else if(region.placements?.length)mountWorldPlacements(scene,region.id,region.placements,null,region.id==='sernbeld-starter');
  const stone=(color,options={})=>new MeshStandardMaterial({color,roughness:.88,...options});
  const ruinMaterials={trim:stone(0x777f70,{emissive:0x69706a,emissiveIntensity:.14}),floor:stone(0x6f7967)};

  if(!legacyFixture){
    const highland=createHighlandRuins(heightfieldTriangle,(x,z,y)=>waterLevel(x,z,y));
    region.highlandRuinExclusions=highland.map(b=>b.exclusion);
    const stonework=(tint,course)=>makeLitMaterial({
      uniforms:{uRuinTint:{value:new Vector3(...tint)},uRuinCourse:{value:course}},
      head:'uniform vec3 uRuinTint; uniform float uRuinCourse;',
      body:`
        vec3 rp=vWorld; vec3 rn=abs(normalize(vNrm));
        float horizontal=smoothstep(.6,.9,rn.y);
        float row=mix(rp.y,rp.z,horizontal)/uRuinCourse;
        float along=mix(abs(rn.x)>abs(rn.z)?rp.z:rp.x,rp.x,horizontal);
        float ruinCell=along/(uRuinCourse*1.9)+mod(floor(row),2.)*.5;
        float variation=fract(sin(dot(vec2(floor(row),floor(ruinCell)),vec2(12.9898,78.233)))*43758.5453);
        float jointY=min(fract(row),1.-fract(row));
        float jointX=min(fract(ruinCell),1.-fract(ruinCell));
        float joint=1.-smoothstep(.012,.033,min(jointY,jointX*1.9));
        alb=uRuinTint*(.91+.14*variation)*(1.-.18*joint);
        eN=0.;
      `
    });
    const materials={'ruin-stone':stonework([.83,.79,.70],1.05),'ruin-trim':stonework([.91,.86,.77],.65),'ruin-floor':stonework([.72,.72,.61],.8)};
    for(const batch of highland){const mounted=mountWorldPlacements(scene,region.id,batch.parts,materials,true);mounted.root.name="highland:"+batch.site.id;}
  }
  if(legacyFixture)scene.add(buildKael(region));
  const cutstoneBridge = legacyFixture?createCutstoneBridge(scene, region.landmarks.find((l) => l.kind === "arcade")):null;
  const waypoints = buildWaypoints(region);
  scene.add(waypoints);
  const sun = new SunShadow(scene, World.sun);
  hud.progress(0.97, "\uC232\uC744 \uAC00\uAFB8\uB294 \uC911");
  await nextFrame2();
  const veg = scatterVegetation(region);
  const leafTex = makeLeafAtlas();
  const forest = new Forest(scene, renderer, veg.trees, leafTex);
  const greatTreeSpec=region.landmarks.find(l=>l.kind==="great_tree");
  const greatTree=greatTreeSpec?buildGreatTree(greatTreeSpec,leafTex):null;
  if(greatTree)scene.add(greatTree);
  const rocks = new Rocks(scene, veg.rocks);
  const grass = new Grass(scene,region.vegetationDensityFields??[]);
  const nodes = scatterGatherables(region, veg.trees, shared.uNoise.value);
  const gatherables = new Gatherables(scene, nodes, Save);
  const input = new Input(canvas2, { stickEl: hud.el.stick, jumpEl: hud.el.jump, atkEl: document.getElementById("atk"), sprintEl: document.getElementById("sprint"), onAnyInput: () => hud.hideHint() });
  if (IS_MOBILE) {
    document.getElementById("atk").hidden = false;
    document.getElementById("sprint").hidden = false;
  }
  const player = new Player(createPlayerStats(Save.data));
  if(!legacyFixture){
    const staged=stageWorldLocation(Save.data,region,player,waterLevel,playerContacts);
    if(staged!==Save.data){Object.assign(Save.data,staged);Save.write();}
  }
  const miniMap = new Minimap(document.getElementById("miniMap"), region);
  $("hudRail").classList.toggle("hud-rail--perf", new URLSearchParams(location.search).get("perf")==="1");
  const rig = new CameraRig(camera);
  const movementCamera = new MovementCameraFollow();
  const ui = new GameUI();
  renderSilver();$2('hudMoney').hidden=false;
  GameEvents.on('wallet.changed',()=>renderSilver());
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  const teleport = (t) => {
    if (t.fly && player.mode !== "fly") player.setMode("fly");
    if (!t.fly && player.mode === "fly") player.setMode("walk");
    const portraitView = !!t.photo && IS_MOBILE && innerHeight > innerWidth;
    const px2 = portraitView ? t.lookAt[0] + (t.x - t.lookAt[0]) * 1.35 : t.x;
    const pz2 = portraitView ? t.lookAt[1] + (t.z - t.lookAt[1]) * 1.35 : t.z;
    const py2 = portraitView ? t.y + 45 : t.y;
    player.teleport(px2, pz2, yawTo(px2, pz2, t.lookAt[0], t.lookAt[1]), t.pitch ?? initialViewPitch(avatars.mode==='third',player.mode), t.fly ? py2 : t.y??null);
    gatherables.refresh();
  };
  const explore = new Explore({ region, player, gatherables, waypoints, ui, teleport });
  const fullMap = new WorldMapPanel({
    player,
    region,
    onTravel: (name) => explore.travelTo(name),
    onTarget: () => {
      miniMap.target = fullMap.target;
      miniMap.lastDraw = -Infinity;
    }
  });
  document.getElementById("hudMapOpen").addEventListener("click", () => {
    if(ui.dialogueOpen())return;
    if (fullMap.isOpen()) fullMap.close();
    else fullMap.open();
  });
  hud.progress(0.985, "\uB9C8\uC744 \uC0AC\uB78C\uB4E4\uC774 \uAE68\uC5B4\uB098\uB294 \uC911");
  await nextFrame2();
  const clock = new GameClock(Save.data.clock.day, Save.data.clock.hour);
  clock.apply();
  townVisual?.update(clock.hour<6||clock.hour>=19);
  const characterTypes={Group,Bone,Skeleton,SkinnedMesh,Mesh,MeshBasicMaterial,MeshStandardMaterial,BoxGeometry,CylinderGeometry,Texture,SRGBColorSpace,NoColorSpace,BufferGeometry,BufferAttribute,ShaderMaterial,Vector2,Vector3,Vector4,Quaternion,Matrix4,Euler,Color,DoubleSide};
  hud.progress(.988,"캐릭터를 준비하는 중");
  await nextFrame2();
  const [studioSource,studioLod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
  studioSource.lod=studioLod;
  const studioFactory=createStudioGeometry(studioSource);
  const makeCharacter=(profile,options)=>createStudioModel(characterTypes,studioFactory,profile,{...options,painterlyEnvironment:shared});
  if(region.townV14){
    const B=region.navigationBounds,nav=new NavGrid(B.x0,B.z0,B.x1,B.z1,2,true);
    region.townV14.nav=nav;
    region.townV14.unresolvedPlaces=new Set();
    const used=[];
    const safe=(x,z)=>{const p=nav.outdoorPoint(x,z);return !!p&&!playerContacts(x,z,p.y).length&&nav.outdoorEndpoint(p)>=0&&nav.outdoorEndpoint(p,true)>=0&&!occupiedAt(x,z,p.y,.5);};
    for(const [key,point] of Object.entries(region.places)){
      if(key==='start')continue;
      const candidates=region.townV14.approachCandidates?.[key];
      const available=p=>safe(...p)&&!used.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1.2);
      let best=candidates?candidates.find(available)??null:safe(...point)?point:null;
      if(!best&&!candidates)for(let d=.5;d<=8&&!best;d+=.5)for(let k=0;k<16;k++){const a=k*Math.PI/8,x=point[0]+Math.cos(a)*d,z=point[1]+Math.sin(a)*d;if(safe(x,z)){best=[x,z];break;}}
      if(best){region.places[key]=best;if(candidates)used.push(best);}else{region.townV14.unresolvedPlaces.add(key);console.warn('Town anchor unresolved:',key,point);}
    }
    // Local clearance alone does not prove connectivity to the resident's schedule.
    // Reconsider diagnosed frontages only, using their own authored candidates.
    for(const [key,links] of Object.entries(region.townV14.requiredApproachLinks??{})){
      const original=region.places[key], candidates=region.townV14.approachCandidates?.[key]??[];
      const resolved=links.every(k=>region.places[k]&&!region.townV14.unresolvedPlaces.has(k));
      const others=used.filter(p=>p!==original),tried=new Set();
      let selected=null,attempts=0;
      if(resolved)for(const p of [original,...candidates]){
        if(!p||!safe(...p)||others.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1.2))continue;
        const point=nav.outdoorPoint(...p),signature=nav.outdoorEndpoint(point)+':'+nav.outdoorEndpoint(point,true);
        if(tried.has(signature))continue;
        tried.add(signature);
        if(attempts>=12)break;
        attempts++;
        if(links.every(k=>nav.path(...p,...region.places[k])?.length&&nav.path(...region.places[k],...p)?.length)){selected=p;break;}
      }
      if(selected){
        region.places[key]=selected;
        region.townV14.unresolvedPlaces.delete(key);
        const i=used.indexOf(original);
        if(i>=0)used[i]=selected;else used.push(selected);
      }else{
        region.townV14.unresolvedPlaces.add(key);
        console.warn('Town anchor disconnected:',key,links,attempts);
      }
    }
  }
  if(region.townV14){
    const town=region.townV14,nav=town.nav,a=region.placements.find(p=>p.contactAnchor?.id==='smithy_01:anvil')?.contactAnchor;
    town.workContacts={};
    if(a){
      const origin=region.places.workshop,home=region.places.home_smith;
      const options=a.approaches.flatMap(c=>{
        const dx=c.position[0]-a.contact[0],dz=c.position[2]-a.contact[2],d=Math.hypot(dx,dz);
        return d>1e-6?[.73,.82,.92].map(r=>[a.contact[0]+dx/d*r,a.contact[2]+dz/d*r]):[];
      });
      const valid=options.find(p=>{
        const q=nav.outdoorPoint(...p);
        return q&&!playerContacts(q.x,q.z,q.y).length&&a.contact[1]-q.y>=.58&&a.contact[1]-q.y<=1.22&&
          !Object.entries(region.places).some(([k,v])=>k!=='workshop'&&k!=='start'&&Math.hypot(p[0]-v[0],p[1]-v[1])<1.2)&&
          nav.path(...origin,...p)?.length&&nav.path(...home,...p)?.length&&nav.path(...p,...home)?.length;
      });
      if(valid){
        region.places.workshop=valid;
        town.workContacts.workshop={id:a.id,kind:a.kind,slot:'anvil',actorId:'starter-smith-01',position:valid,contact:a.contact,facing:Math.atan2(a.contact[0]-valid[0],a.contact[2]-valid[1])};
      }
    }
  }
  if(region.townV14){
    // One authored, capacity-one stool assigned to the cook's existing rest
    // schedule. No other NPC may select this reserved place through its role.
    const town=region.townV14,nav=town.nav,key='rest_starter-cook-01',origin=region.places[key],home=region.places.home_restaurant,work=region.places.restaurant;
    let attempts=0;
    for(const p of region.placements){
      const a=p.contactAnchor;if(a?.kind!=='seat'||a.buildingId!=='restaurant_01'||a.capacity!==1)continue;
      const candidates=a.approaches.filter((_,i)=>i<5).flatMap(c=>{
        const dx=c.position[0]-a.contact[0],dz=c.position[2]-a.contact[2],d=Math.hypot(dx,dz);
        return d>1e-6?[.65,.75,.85].map(r=>[a.contact[0]+dx/d*r,a.contact[2]+dz/d*r]):[];
      });
      for(const pt of candidates){
        const q=nav.outdoorPoint(...pt);
        if(!q||playerContacts(q.x,q.z,q.y).length||a.contact[1]-q.y<.30||a.contact[1]-q.y>.66||
          Object.entries(region.places).some(([k,v])=>k!==key&&k!=='start'&&Math.hypot(pt[0]-v[0],pt[1]-v[1])<1.2))continue;
        if(attempts++>=12)break;
        if(!nav.path(...origin,...pt)?.length||!nav.path(...work,...pt)?.length||!nav.path(...pt,...home)?.length||!nav.path(...home,...pt)?.length)continue;
        region.places[key]=pt;town.unresolvedPlaces.delete(key);
        town.workContacts[key]={id:a.id,kind:'seat',slot:'seat',actorId:'starter-cook-01',position:pt,contact:a.contact,facing:Math.atan2(pt[0]-a.contact[0],pt[1]-a.contact[2]),reading:true};
        break;
      }
      if(town.workContacts[key]||attempts>=12)break;
    }
  }
  const folk = new Townsfolk(scene, region, makeCharacter);
  folk.workContacts=region.townV14?.workContacts??{};
  folk.settle(clock.hour);
  const society = new Society({ ui, clock, folk, region });
  if(legacyFixture)Guild.advanceRival(clock.day);
  folk.activeSpeaker = () => ui.activeSpeaker;
  ui.dialogueSpeaker=id=>folk.list.find(n=>n.def.id===id)?.def;
  folk.canTalk = (n,p) => {
    const from={x:p.pos.x,y:p.pos.y+1.35,z:p.pos.z};
    const dx=n.x-from.x,dy=n.y+1.35*(n.def.scale??1)-from.y,dz=n.z-from.z;
    const d=Math.hypot(dx,dy,dz);
    return d<.05 || maktwoWorldRay(from,{x:dx/d,y:dy/d,z:dz/d},d)>=d-.04;
  };
  folk.lineFor = (def) => society.line(def);
  folk.onSay = (def, line) => {
    if(!folk.living?.resolveTopics){ui.say(def,line,society.options(def));return;}
    const resident=folk.list.find(n=>n.def.id===def.id);
    const readContext=()=>{
      const state=Save.data.npcStates?.[def.id],memory=state?.memory?.dialogue??{},services=society.choices(def);
      return folk.living.topicContext(def.id,{activity:resident?.entry?.[2]??state?.activity??'idle',cursor:resident?.lineI??0,
        services,actionIds:[...new Set(services.map(s=>s.id))],choiceHistory:memory.choices??[],topicIds:memory.topics??[],
        lastTopicTicks:memory.lastTopicTicks??{},lastTemplateId:memory.lastTemplateId});
    };
    const session=createTopicSession(def,line,{initialSpeakerId:folk.living.participationTurn?.(def.id)?.npcId??def.id,readContext,resolve:(context,options)=>folk.living.resolveTopics(def.id,context,options),
      reachable:()=>society.canInteract(def),executeService:choice=>society.topicService(def,choice),executeEffect:(id,args)=>society.topicEffect(def,id,args),
      remember:record=>NpcState.recordTopic(def.id,record)});
    ui.say(def,line,[],session);
  };
  folk.state=NpcState; folk.now=()=>({day:clock.day,hour:clock.hour});
  society.state=NpcState;
  society.canInteract=def=>WorldRegions.isActive(region.id)&&folk.canReach(folk.list.find(n=>n.def.id===def.id),player);
  const observeNpc=n=>{if(folk.living?.managed(n.def.id))return;NpcState.observe(n.def.id,{region:region.id,activity:n.hidden?"home":ui.activeSpeaker===n.def.id?"talk":n.path?"travel":n.entry?.[2]??"idle",position:n});};
  ui.activeIds = () => Save.data.requests.map((q) => q.id);
  explore.providers.push((p) => folk.candidate(p), (p) => society.boardCandidate(p));
  scene.add(camera);
  const regionEntries = folk.list.map((n, i) => {
    n.stats=createEntityStats({profile:{delays:{health:null}}});
    return {id:'resident:'+region.id+':'+i,kind:'resident',ref:n,capabilities:{stats:n.stats},
    getState:()=>({lineI:n.lineI,stats:n.stats.exportState()}),
    setState:state=>{if(Number.isSafeInteger(state.lineI)&&state.lineI>=0)n.lineI=state.lineI;if(state.stats?.v===1)n.stats.restore(state.stats);},
    setActive:active=>{if(!active)observeNpc(n);if(n.ch)n.ch.group.visible=active&&!n.hidden&&!n.simSleeping;}};
  });
  regionEntries.push({id:'player',kind:'player',ref:player,capabilities:{stats:player.stats,combat:{team:'player',body:()=>({x:player.pos.x,y:player.pos.y,z:player.pos.z,radius:PLAYER.radius,height:PLAYER.body}),evading:()=>player.evading(),alive:()=>!combat.downed&&combat.hp>0&&player.mode==='walk',health:()=>combat.hp,receive:hit=>combat.hurt(hit.damage,hit)}}});
  if(legacyFixture)WorldRegions.mount(region.id, regionEntries);
  for(const n of folk.list)n.lineI=NpcState.ensure(n.def.id,region.id,n.lineI).lineI;
  const checkpointRegions=Save.beforeWrite;
  Save.beforeWrite=()=>{checkpointRegions();checkpointPlayerStats(Save.data,player.stats);Save.data.clock={day:clock.day,hour:clock.hour};if(WorldRegions.isActive(region.id))for(const n of folk.list)observeNpc(n);};
  const validateResidentSegment=(a,b)=>{
    if(region.townV14)return folk.activitySegment(a,b);
    const d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),steps=Math.max(1,Math.ceil(d/.35));
    if(steps>4096)return false;
    let prev=a.y;
    for(let i=0;i<=steps;i++){
      const t=i/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=groundAt(x,z,prev+.65),expected=a.y+(b.y-a.y)*t;
      if(!Number.isFinite(y)||Math.abs(y-expected)>.55||Math.abs(y-prev)>.6||waterLevel(x,z,y)-y>=.3||occupiedAt(x,z,y,.4))return false;
      prev=y;
    }
    return true;
  };
  const routeAdapter=createNavGridRouteAdapter({nav:folk.nav,ground:(x,z,y)=>region.townV14?folk.activityPoint(x,z,y)?.y:groundAt(x,z,y+.65),validateSegment:validateResidentSegment});
  const residentById=new Map(folk.list.map(n=>[n.def.id,n]));
  const nodeById=new Map(nodes.map(n=>[n.id,n]));
  const conversationPair=(a,b)=>{
      if(!validateResidentSegment(a,b))return false;
      const from={x:a.x,y:a.y+1.25,z:a.z},dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz);
      return d<.05||maktwoWorldRay(from,{x:dx/d,y:dy/d,z:dz/d},d)>=d-.04;
  };
  // Stage a new region-local scheduler without advancing retired Kael jobs.
  const beforeLiving=Save.data;
  const stagedLiving=legacyFixture?beforeLiving:stageStarterGatherClock(stageStarterLivingState(beforeLiving,gameClockTick(clock)),gameClockTick(clock),Date.now());
  const {livingWorldContent}=legacyFixture?await import('./src/core/living-world-content.js'):{livingWorldContent:createStarterLivingContent(region.id,{managedResidents:true,logistics:true})};
  const positionFor=({npcId,placeId})=>{
    const n=residentById.get(npcId),p=placeId==='home'?n?.home:region.places[placeId],key=placeId==='home'?n?.def.homePlace:placeId;
    if(!p||region.townV14?.unresolvedPlaces?.has(key))return null;
    const [x,z]=p,y=region.townV14?folk.activityPoint(x,z)?.y:groundAt(x,z,400);
    return Number.isFinite(y)?{x,y,z}:null;
  };
  Save.data=stagedLiving;
  const living=createLivingWorldRuntime({save:Save,getDefinitions:()=>ITEMS,regionId:region.id,clock,
    residents:folk.list.map(n=>({id:n.def.id,role:n.def.role,dialogueRole:n.def.dialogueRole,position:{x:n.x,y:n.y,z:n.z}})),
    places:[...new Set(['home',...Object.keys(region.places)])],content:livingWorldContent,
    positionFor,
    routeFor({npcId,from,placeId,metersPerTick}){
      const to=positionFor({npcId,placeId});
      if(!to)return {ok:false,reason:'unreachable'};
      return routeAdapter({regionId:region.id,from,to,metersPerTick});
    },
    validateRoute:route=>route.regionId===region.id&&route.points.every((p,i)=>i===0||validateResidentSegment(route.points[i-1],p)),
    conversationPair,
    prepareConversation:(ids,groupId)=>folk.prepareConversation(ids,groupId,player.pos),
    participationReach(group){
      if(group.regionId!==region.id||!WorldRegions.isActive(region.id))return false;
      const anchor=residentById.get(group.anchorId);
      if(!folk.canReach(anchor,player))return false;
      const members=group.npcIds.map(id=>residentById.get(id)),queued=new Set(folk.queue.map(q=>q[0].def.id));
      return members.every(n=>n&&!n.hidden&&!n.path&&n.speed<.12&&!queued.has(n.def.id))&&members.every((a,i)=>members.slice(i+1).every(b=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=4&&conversationPair(a,b)));
    },
    configureItems(items){
      items.registerGatherSource(region.id===SERNBELD.id?'kael:gather':region.id+':gather',(q,data)=>{
        const node=nodeById.get(q.payload.nodeId),npc=data.npcStates?.[q.actorId.slice(4)],p=npc?.logicalPosition;
        if(!node||npc?.region!==region.id||!p||Math.hypot(p.x-node.x,p.z-node.z)>REACH||Math.abs(p.y-node.y)>1.8||!validateResidentSegment(p,{x:node.x,y:node.y,z:node.z}))return null;
        if(isStarterLogicalGather(node.id)&&(!data.starterGatherClockV1||q.actorId!==(isStarterFarmCrop(node.id)?'npc:starter-farmer-01':'npc:starter-herbalist-01')||!Number.isSafeInteger(q.payload.tick)||![starterGatherNow(q.payload.tick),starterGatherNow(Math.max(0,q.payload.tick-1))].includes(q.payload.now)))return null;
        const def=GATHER[node.type],item=ITEMS[def.item],rng=mulberry32(q.payload.seed);
        const min=item.yieldMin??(node.type.startsWith('flower')?2:1),max=item.yieldMax??min;
        return {definitionId:def.item,quantity:min+Math.floor(rng()*(max-min+1)),quality:Math.floor(rng()*101),respawnMs:def.respawn*1000};
      });
    },
    onCommit(notices){if(notices.some(n=>n.detail?.action==='gather'))gatherables.refresh();for(const n of notices)GameEvents.emit(n.type,n.detail);}
  });
  if(living.ok){folk.living=living;if(stagedLiving!==beforeLiving)Save.write();if(!legacyFixture){for(let i=0;i<3;i++){const r=living.update();if(!r.ok||!r.pending)break;}}}else{
    if(stagedLiving!==beforeLiving)Save.data=beforeLiving;
    console.warn('Living world unavailable',living);
    // Starter merchants reuse the existing ledger; retired jobs remain dormant.
    const before=JSON.stringify(Save.data.itemEconomy);
    for(const n of folk.list)if(n.def.role==='smith'||n.def.role==='vendor')Inventory.seedMerchant('npc:'+n.def.id,n.def.role);
    if(JSON.stringify(Save.data.itemEconomy)!==before)Save.write();
  }
  if(!legacyFixture&&Save.data.starterGatherClockV1){gatherables.logicalNow=()=>starterGatherNow(living.ok?Math.min(gameClockTick(clock),Save.data.livingWorld.worldTick):gameClockTick(clock));gatherables.refresh();}
  folk.restoreActivity(cachedResidentActivity,region.id,clock);
  const view = new ViewModel(camera);
  let serneld,serneldLoad='loading';
  const combat = new Combat({player,rig,ui,view,onDown: (lost) => {
    const m=legacyFixture?region.places.monastery:null;
    teleport(m?{x:m[0],z:m[1],lookAt:[m[0],m[1]-12]}:region.spawn);
    clock.hour += 6;
    if (clock.hour >= 24) {
      clock.hour -= 24;
      clock.day++;
    }
    clock.apply();
    folk.settle(clock.hour);
    if(legacyFixture)ui.say({ name: "\uC5D0\uB2E4 \uC218\uB140", title: "\uC218\uB3C4\uC6D0 \uC57D\uCD08\uD559\uC790" }, lost ? `\uB4E4\uD310\uC5D0\uC11C \uC2E4\uB824 \uC654\uC5B4\uC694. \uCE58\uB8CC\uBE44\uB85C \uC740\uD654 ${lost}\uB2E2 \uBC1B\uC558\uC5B4\uC694. \uBB34\uB9AC\uD558\uC9C0 \uB9C8\uC138\uC694.` : "\uB4E4\uD310\uC5D0\uC11C \uC2E4\uB824 \uC654\uC5B4\uC694. \uBB34\uB9AC\uD558\uC9C0 \uB9C8\uC138\uC694.");
    else ui.say({name:'세른벨드',title:'복귀'},lost?`시작 지점으로 돌아왔습니다. 은화 ${lost}닢을 잃었습니다.`:'시작 지점으로 돌아왔습니다.');
    Save.write();
  } });
  const impacts=createCombatImpacts(scene,camera);
  const loot=createCombatLoot({scene,regionId:region.id,inventory:Inventory,player,ui,ray:maktwoWorldRay,weaponMesh:def=>makeEquipmentMesh(def,view.mat)});
  explore.providers.push(loot.candidate);
  const worldMotions=loadCombatReactions();
  combat.resolver=createCombatResolver({registry:WorldEntities,worldRay:maktwoWorldRay,
   onBlock:hit=>{impacts.block(hit);GameEvents.emit('combat.block',hit);},
   onHit:hit=>{impacts.hit(hit);serneld?.onHit(hit);GameEvents.emit('combat.hit',hit);},
   onReanimate:event=>{Save.write();GameEvents.emit('combat.reanimate',event);}});
  // Registered equipment establishes compatible grip and instance stats.
  const worldEquipment=()=>{
    const hands=['right','left'].flatMap(side=>{const item=Inventory.equipped(side);return item&&item.wear<100?[{side,item,type:ITEMS[item.definitionId]?.model}]:[];});
    if(hands.length!==1)return null;
    const e=hands[0],def=ITEMS[e.item.definitionId];
    if(!['sword','greatsword','bow','wand'].includes(e.type)||e.side!==(def.preferredSlot??'right'))return null;
    return {...e,name:def.name,key:e.item.id??e.item.instanceId??e.item.definitionId};
  };
  SkillLibrary.bindEquipmentContext(()=>{const e=worldEquipment();return e?{weaponType:e.type,equipmentKey:e.key}:null;});
  const onWorldContact=createAuthoredContactHandler({resolver:combat.resolver,sourceId:'player',groundAt:playerFootSurface,onApproach:v=>combat.queueApproach(v,true),
    authority:fragment=>{const e=worldEquipment();if(!e||!fragment.weaponTypes.includes(e.type))return null;const w=combat.weapon(e.side);return {key:e.key,basePower:w.dmg,reach:w.reach};}
  });
  const avatars=createCharacterRuntime({T:three_module_exports,scene,camera,player,Save,getEquipped:side=>Inventory.equipped(side),makeCharacter,view,height:PLAYER.height,
    worldEquipment,onLabContact:onWorldContact,onExternalComplete:(index,duration)=>combat.skillRunner?.completeStage(index,duration),onExternalInterrupt:()=>combat.cancelSkill('자세 또는 무기 변경으로 시전 중단'),externalActive:()=>!!combat.skillRunner?.isActive(),nextExternalAction:()=>combat.skillRunner?.nextAction(),
    makeWeapon:id=>makeEquipmentMesh(ITEMS[id],view.mat),
    attackPose:maktwoAttackPose,worldRay:maktwoWorldRay,groundSurface:playerFootSurface,runSpeed:PLAYER.run});
  combat.authoredRuntime=avatars;
  combat.prepareBasicMotion();
  const entityHealthArcs=createEntityHealthArcs({root:$("labels"),registry:WorldEntities,ray:maktwoWorldRay});
  const worldOpponents=[];
  const encounterBounds=region.encounter?.bounds;
  const worldEncounter=createCombatEncounter({contains:({x,z},margin=0)=>!!encounterBounds&&x>=encounterBounds.x0-margin&&x<=encounterBounds.x1+margin&&z>=encounterBounds.z0-margin&&z<=encounterBounds.z1+margin});
  if(region.encounter){
    const [motions,{createLabCombatant,labOpponents}]=await Promise.all([worldMotions,import('./src/entities/character/lab-combatant.js')]);
    const ground=(x,z,y)=>playerFootSurface(x,z,Number.isFinite(y)?y:groundAt(x,z,400));
    const canSee=(a,b)=>{const from={x:a.x,y:a.y+.8,z:a.z},dir=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z),d=dir.length();return d<.001||maktwoWorldRay(from,dir.divideScalar(d),d)>=d-.025;};
    for(const spec of region.encounter.opponents){
      const profile={...labOpponents[spec.archetype],...spec};
      const actor=makeCharacter(resolveNpcAppearance(profile).character);actor.group.name=profile.id;actor.setLOD(1);scene.add(actor.group);
      const enemy=createLabCombatant({T:three_module_exports,regionId:region.id,profile,actor,registry:WorldEntities,motions,resolver:combat.resolver,solveFoot:avatars.solveCombatFoot,ground,
        canMove:(from,to,body)=>!playerContacts(to.x,to.z,to.y,[],body.radius,null,from).length&&!(WorldCollision?.staticSweep(from.x,from.z,from.y,to.x-from.x,to.z-from.z,null,body.radius,body.height)?.length),
        canSee,onWindup:(p,...cue)=>impacts.windup(p,...cue),escape:{radius:PLAYER.radius,speed:PLAYER.walk},
        onAsh:impacts.ash,onDefeat:enemy=>loot.drop(enemy.profile.id+':'+clock.day,[['clear_crystal',1]],enemy.combat.body())});
      enemy.start();worldOpponents.push(enemy);
      // Encounters are provisional and reset on boot; player state remains persistent.
      regionEntries.push({id:profile.id,kind:'opponent',ref:actor,capabilities:{combat:enemy.combat,stats:enemy.stats},setActive:active=>active?enemy.start():enemy.leave()});
    }
  }else worldMotions.catch(error=>console.error('Combat reaction assets',error));
  if(!legacyFixture)WorldRegions.mount(region.id,regionEntries);
  async function loadSerneld(){
   const [motions,{createLabCombatant},{loadSkeletonRig,createSkeletonRig}]=await Promise.all([
    worldMotions,import('./src/entities/character/lab-combatant.js'),import('./src/entities/character/skeleton-rig.js')
   ]);
   const loadBone=url=>loadWorldLitGltf(url,"bone");
   const skeleton=await loadSkeletonRig(loadBone);
   const rankTemplates=Object.fromEntries(await Promise.all(['low','mid','high'].map(async rank=>{
    try{return [rank,await loadSkeletonRig(loadBone,rank)];}
    catch(error){console.warn('[Serneld rank fallback]',rank,error);return [rank,null];}
   })));
   mountWorldPlacements(scene,region.id,serneldFieldPlacements,ruinMaterials);
   const runtime=createSerneldRuntime({save:Save,regionId:region.id,resolver:combat.resolver,inventory:Inventory,
    item:id=>ITEMS[id],clock,player,ray:maktwoWorldRay,
    attach:entries=>WorldRegions.attach(region.id,entries),dropReward:loot.drop,
    sampleGround(x,z,radius){
     const y=groundAt(x,z,400);
     if(!Number.isFinite(y)||waterLevel(x,z,y)-y>=.12||occupiedAt(x,z,y,radius+.14))return null;
     for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const h=groundAt(x+dx,z+dz,400);
      if(!Number.isFinite(h)||Math.abs(h-y)>.28||waterLevel(x+dx,z+dz,h)-h>=.12)return null;
     }
     return y;
    },
    spawn(profile,scope,onDefeat){
     const template=rankTemplates[profile.rank];
     if(profile.rank&&!template)profile={...profile,height:1.36,radius:.25,contactHeight:.69};
     const actor=createSkeletonRig(three_module_exports,template??skeleton,{height:profile.height});
     actor.group.name=profile.id;actor.squad=profile.squad;actor.faction=profile.faction;actor.rank=profile.rank;
     const allegiance=new Mesh(new TorusGeometry(.105,.012,5,15),new MeshBasicMaterial({color:0x77efda}));
     allegiance.position.set(0,.03,.085);allegiance.visible=false;actor.B.ribcage.add(allegiance);
     actor.setAllegiance=team=>{allegiance.visible=team==='player';};
     scene.add(actor.group);
     const ground=(x,z,y)=>playerFootSurface(x,z,Number.isFinite(y)?y:groundAt(x,z,400));
     const canSee=(a,b)=>{
      const from={x:a.x,y:a.y+profile.contactHeight,z:a.z},dir=new Vector3(b.x-from.x,b.y+.65-from.y,b.z-from.z),d=dir.length();
      return d<.05||maktwoWorldRay(from,dir.divideScalar(d),d)>=d-.06;
     };
     return createLabCombatant({T:three_module_exports,profile,actor,regionId:scope,registry:WorldEntities,motions,resolver:combat.resolver,
      ground,canSee,tracksEquipment:true,solveFoot:avatars.solveCombatFoot,
      canMove:(from,to,body)=>!playerContacts(to.x,to.z,to.y,[],body.radius,null,from).length&&
       !(WorldCollision?.staticSweep(from.x,from.z,from.y,to.x-from.x,to.z-from.z,null,body.radius,body.height)?.length),
      makeEquipment:id=>makeEquipmentMesh(ITEMS[id],view.mat),resolveEquipment:id=>ITEMS[id],
      onAsh:impacts.ash,onDefeat,
      onWindup:(p,...cue)=>impacts.windup(p,...cue),escape:{radius:PLAYER.radius,speed:PLAYER.walk}});
    },
    read:book=>ui.say({id:'serneld-record',name:book.title,title:'기록'},book.text)
   });
   WorldRegions.attach(region.id,runtime.ready());
   runtime.syncPost();
   serneld=runtime;
   explore.providers.push(p=>serneld.candidate(p));
   serneldLoad='ready';
  }
  const worldActorContacts=()=>{
   const bodies=[...worldOpponents.filter(e=>e.combat.alive()).map(e=>e.combat.body()),...serneld?.contacts()??[]];
   return bodies.map(b=>({type:'cyl',x:b.x,z:b.z,r:b.radius,bot:b.y,top:b.y+b.height,walk:false}));
  };
  let previousView;
  const clearEditorInput = () => {
    input.setSprint(false);
    input.keys.clear();
    input.stick.x = input.stick.y = 0;
    input.consumeJump();
    input.consumeAttack();
  };
  const skillWorkbench = createSkillWorkbench({
    library: SkillLibrary,equipCycle:id=>combat.equipCycle(SkillLibrary,id),castCycle:()=>combat.castCycle(SkillLibrary),cycleState:()=>combat.cycleFor(SkillLibrary).state(),
    isBusy:()=>combat.inputBusy,
    inputStamp:()=>combat.inputEpoch+':'+player.teleportId,
    canBuffer:()=>combat.recoveryCancelable,onBuffer:()=>combat.hurryRecovery(),
    canCast:()=>!avatars.isOpen&&combat.canAct()&&ui.bag.hidden&&ui.travel.hidden&&ui.boardP.hidden&&$("intro").hidden&&$("speech").hidden&&!fullMap.isOpen(),
    context:()=>avatars.authoredContext(),loadActions:()=>avatars.loadAuthored(),actor:()=>cycleActorFromStats(player.stats,combat.mastery()),
    canOpen: () => !avatars.isOpen && !combat.downed && player.mode === "walk" &&
      ui.bag.hidden && ui.travel.hidden && ui.boardP.hidden && $("intro").hidden &&
      $("speech").hidden && !fullMap.isOpen(),
    enter: () => {
      previousView = {third: avatars.mode === "third", yaw: player.yaw, pitch: player.pitch};
      avatars.setThird(false, {persist:false});
      input.lookOnly = true;
      clearEditorInput();
      input.consumeLook();
    },
    leave: () => {
      avatars.setThird(previousView.third, {persist:false});
      player.yaw = previousView.yaw;
      player.pitch = previousView.pitch;
      input.lookOnly = false;
      clearEditorInput();
      input.consumeLook();
    }
  });
  society.onBought = (id, hand) => {
    if (hand) combat.equip(id, hand);
  };
  ui.onEquip = id => ITEMS[id]?.kind==="clothing"?Inventory.equipDefinition(id,ITEMS[id].preferredSlot):combat.equip(id);
  // On-demand, interactive geometry preview; share the world renderer and asset cache.
  ui.onItemPreview=async(id,canvas)=>{
    const def=ITEMS[id],gather=Object.values(GATHER).find(g=>g.item===id);
    if(!def||(!gather&&!["weapon","clothing"].includes(def.kind)))return null;
    let model=null,target=null,ownedMaterial=null,preview=null,previewActor=null,disposed=false;
    const dispose=()=>{
      if(disposed)return;disposed=true;
      target?.dispose();preview?.dispose();model?.removeFromParent();if(previewActor)previewActor.dispose();else model?.geometry?.dispose();ownedMaterial?.dispose();
      canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=canvas.onkeydown=null;
    };
    try{
      if(def.kind==="clothing"){
        previewActor=makeCharacter(avatars.profile);previewActor.setLOD(0);
        model=previewActor.clothing.equip(def.clothingId);await model.userData.ready;
        previewActor.group.updateMatrixWorld(true);model.removeFromParent();model.position.set(0,0,0);model.updateMatrixWorld(true);
      }else if(gather){
        ownedMaterial=propMaterial(gather.tint,gather.mesh==="crystal"?.5:gather.mesh==="petal"?.35:0);
        model=new Mesh(GEO[gather.mesh](),ownedMaterial);
      }else{
        model=makeEquipmentMesh(def,view.mat);
        if(!model)return null;
        if(model.userData.assetReady&&!(await model.userData.assetReady))throw Error("Equipment asset failed");
      }
      if(!canvas.isConnected){dispose();return null;}
      preview=createPreviewScene(three_module_exports,model,shared);const previewScene=preview.scene;
      const bounds=new Box3();
      model.traverseVisible(o=>{
        if(o.isMesh&&o.material?.visible!==false){
          o.geometry.computeBoundingBox();
          bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
        }
      });
      if(bounds.isEmpty())throw Error("Empty item geometry");
      const center=bounds.getCenter(new Vector3()),radius=Math.max(.01,bounds.getSize(new Vector3()).length()*.5),half=radius*1.12;
      const camera=new OrthographicCamera(-half,half,half,-half,.001,radius*10+1);
      const size=canvas.width,ctx=canvas.getContext("2d"),pixels=new Uint8Array(size*size*4),image=ctx.createImageData(size,size);
      target=new WebGLRenderTarget(size,size);
      let yaw=.65,pitch=.28,pointer=null,px=0,py=0;
      function draw(){
        if(disposed)return;
        camera.position.copy(center).add(new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(radius*3+.01));camera.lookAt(center);
        const oldTarget=renderer.getRenderTarget(),color=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha(),shadow=renderer.shadowMap.autoUpdate;
        try{
          renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(previewScene,camera);
          renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
          for(let y=0;y<size;y++)image.data.set(pixels.subarray((size-1-y)*size*4,(size-y)*size*4),y*size*4);
          ctx.putImageData(image,0,0);
        }finally{renderer.setRenderTarget(oldTarget);renderer.setClearColor(color,alpha);renderer.shadowMap.autoUpdate=shadow;}
      }
      canvas.onpointerdown=e=>{if(pointer!==null)return;pointer=e.pointerId;px=e.clientX;py=e.clientY;canvas.setPointerCapture(pointer);};
      canvas.onpointermove=e=>{if(e.pointerId!==pointer)return;yaw-=(e.clientX-px)*.012;pitch=clamp2(pitch+(e.clientY-py)*.012,-1.25,1.25);px=e.clientX;py=e.clientY;draw();};
      canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===pointer)pointer=null;};
      canvas.onkeydown=e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();yaw+=(e.key==="ArrowLeft"?.15:e.key==="ArrowRight"?-.15:0);pitch=clamp2(pitch+(e.key==="ArrowUp"?.15:e.key==="ArrowDown"?-.15:0),-1.25,1.25);draw();};
      draw();return dispose;
    }catch(error){dispose();throw error;}
  };
  // A separate actor and render target keep the live character and Save untouched.
  ui.onBagPreview=async id=>{
    const def=ITEMS[id],side=def.preferredSlot??"right";
    let actor=null,weapon=null,target=null,preview=null;
    try{
      actor=makeCharacter(avatars.profile);actor.setLOD(0);actor.setShadow(false);
      if(def.kind==="clothing"){
        const cap=actor.clothing.equip(def.clothingId);await cap.userData.ready;
      }else{
      weapon=makeEquipmentMesh(def,view.mat);if(!weapon)throw Error("Missing equipment model");
      if(weapon.userData.assetReady&&!(await weapon.userData.assetReady))throw Error("Equipment asset failed");
      mountBagPreviewWeapon(three_module_exports,actor,side,weapon);actor.B["hand_"+side].add(weapon);
      applyBagPreviewCarry(three_module_exports,actor,hasBagPreviewCarry(def.model)?def.model:"sword",{weight:1,activity:null,speed:0},{side});
      }
      preview=createPreviewScene(three_module_exports,actor.group,shared);const previewScene=preview.scene;
      const center=new Vector3(0,PLAYER.height*.53,0),half=PLAYER.height*.74,aspect=0.85;
      const previewCamera=new OrthographicCamera(-half*aspect,half*aspect,half,-half,.01,20);
      previewCamera.position.copy(center).add(new Vector3(1.3,.28,3.4));previewCamera.lookAt(center);
      const width=384,height=452,c=document.createElement("canvas");c.width=width;c.height=height;c.setAttribute("aria-label",def.name+"을 장착한 내 캐릭터");
      const oldTarget=renderer.getRenderTarget(),color=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha(),shadow=renderer.shadowMap.autoUpdate;
      try{
        target=new WebGLRenderTarget(width,height);renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(previewScene,previewCamera);
        const pixels=new Uint8Array(width*height*4);renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
        const ctx=c.getContext("2d"),image=ctx.createImageData(width,height);
        for(let y=0;y<height;y++)image.data.set(pixels.subarray((height-1-y)*width*4,(height-y)*width*4),y*width*4);
        ctx.putImageData(image,0,0);return c;
      }finally{renderer.setRenderTarget(oldTarget);renderer.setClearColor(color,alpha);renderer.shadowMap.autoUpdate=shadow;}
    }finally{target?.dispose();preview?.dispose();weapon?.removeFromParent();weapon?.geometry.dispose();actor?.dispose();}
  };
  ui.onUnequip = id => ITEMS[id]?.kind==="clothing"?Inventory.unequipDefinition(id):combat.unequip(id);
  ui.hurt(combat.hp / combat.max, 0);
  ui.onInteract = () => explore.interact();
  const toggleFly = () => player.setMode(player.mode === "fly" ? "walk" : "fly");
  ui.onWaypoint=name=>{fullMap.open();const w=fullMap.discovered().find(w=>w.name===name);if(w)fullMap.selectWaypoint(w);};
  const menuLabels={home:"메뉴",settings:"플레이 설정",controls:"조작법",info:"게임 정보",dev:"개발자 도구",data:"데이터 관리"};
  const menuPages=Object.keys(menuLabels);
  const menuPageKey="sernbeld.menu-page.v1";
  const menuIcon=id=>{const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");const u=document.createElementNS(s.namespaceURI,"use");u.setAttribute("href","./assets/ui-icons.svg#"+id);s.append(u);return s;};
  const menuButton=(label,icon,action,cls="system-menu-tile")=>{
    const b=document.createElement("button");b.type="button";b.className=cls;
    if(icon)b.append(menuIcon(icon));const span=document.createElement("span");span.textContent=label;b.append(span);b.onclick=action;return b;
  };
  const navigateMenu=page=>{ui.menuPage=menuPages.includes(page)?page:"home";ui.renderTravel();if(!ui.travel.hidden)(ui.menuPage==="home"?ui.travel.querySelector(".system-menu-exit"):$("systemMenuBack")).focus({preventScroll:true});};
  ui.menuBack=()=>{if(ui.menuPage!=="home")navigateMenu("home");else ui.close(ui.travel);};
  $("systemMenuBack").onclick=ui.menuBack;
  // Render the actual saved face once per changed appearance; no extra WebGL context or animation loop.
  let portraitKey="",portraitCanvas=null;
  function playerPortrait(){
    const profile=avatars.profile,key=JSON.stringify(profile);
    if(key===portraitKey&&portraitCanvas)return portraitCanvas;
    const c=document.createElement("canvas");c.width=c.height=128;c.setAttribute("aria-hidden","true");
    let target=null,actor=null,preview=null;
    const previous=renderer.getRenderTarget(),color=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha(),shadow=renderer.shadowMap.autoUpdate;
    try{
      actor=makeCharacter(profile,{clothing:false});actor.setShadow(false);
      preview=createPreviewScene(three_module_exports,actor.group,shared);const portraitScene=preview.scene;
      const center=actor.model.localToWorld(new Vector3(...actor.data.face.focus.map(v=>v/1428)));
      const half=.145*actor.units;
      const portraitCamera=new OrthographicCamera(-half,half,half,-half,.01,20);
      portraitCamera.position.copy(center).add(new Vector3(.05,.015,3));portraitCamera.lookAt(center);
      target=new WebGLRenderTarget(128,128);
      renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(portraitScene,portraitCamera);
      const pixels=new Uint8Array(128*128*4);renderer.readRenderTargetPixels(target,0,0,128,128,pixels);
      const context=c.getContext("2d"),image=context.createImageData(128,128);
      for(let y=0;y<128;y++)image.data.set(pixels.subarray((127-y)*512,(128-y)*512),y*512);
      context.putImageData(image,0,0);portraitCanvas=c;portraitKey=key;return c;
    }catch(error){console.warn("Menu portrait unavailable",error);return menuIcon("ui-person");}
    finally{renderer.setRenderTarget(previous);renderer.setClearColor(color,alpha);renderer.shadowMap.autoUpdate=shadow;target?.dispose();preview?.dispose();actor?.dispose();}
  }
  ui.setTravel(body=>{
    const page=menuPages.includes(ui.menuPage)?ui.menuPage:"home";
    ui.menuPage=page;
    try{sessionStorage.setItem(menuPageKey,page);}catch{}
    $("systemMenuTitle").textContent=menuLabels[page];$("systemMenuBack").hidden=page==="home";
    ui.travel.querySelector(".system-menu-exit").hidden=page!=="home";$("menuMoney").hidden=false;
    ui.travel.dataset.page=page;
    renderSilver();
    body.replaceChildren();body.scrollTop=0;
    const row=(name,value)=>{const d=el("div","system-menu-row");const a=el("span");a.textContent=name;const b=el("span","system-menu-value");b.textContent=value;d.append(a,b);return d;};
    const heading=label=>{const h=el("h3","system-menu-section");h.textContent=label;body.append(h);};
    const choice=(label,options,current,change)=>{
      const field=el("div","system-menu-field"),name=el("span");name.textContent=label;
      const group=el("div","system-menu-choices");group.setAttribute("role","group");group.setAttribute("aria-label",label);
      for(const [value,title] of options){const b=menuButton(title,null,()=>{change(value);for(const option of group.children)option.setAttribute("aria-pressed",String(option===b));},"system-menu-choice");b.setAttribute("aria-pressed",String(current===value));group.append(b);}
      field.append(name,group);body.append(field);
    };
    const openCharacter=()=>{ui.close(ui.travel);avatars.openChooser();};
    if(page==="home"){
      const profile=menuButton("",null,openCharacter,"system-menu-profile");profile.replaceChildren();
      const portrait=el("span","system-menu-portrait");portrait.append(playerPortrait());
      const text=el("span","system-menu-profile-copy"),name=el("strong"),sub=el("span");
      name.textContent="내 캐릭터";sub.textContent=region.name+" · "+(Guild.state.registered?"조합원":"여행자");text.append(name,sub);
      const action=el("span","system-menu-profile-action");action.textContent="외형 변경";text.append(action);
      profile.append(portrait,text,menuIcon("ui-next"));body.append(profile);
      const grid=el("div","system-menu-grid");
      for(const [label,icon,dest] of [["플레이 설정","ui-settings","settings"],["조작법","ui-controls","controls"],["게임 정보","ui-info","info"]]){
        grid.append(menuButton(label,icon,()=>navigateMenu(dest)));
      }
      body.append(grid);
      const secondary=el("div","system-menu-secondary");
      for(const [label,icon,dest] of [["개발자 도구","ui-dev","dev"],["데이터 관리","ui-save","data"]]){
        const b=menuButton(label,icon,()=>navigateMenu(dest),"system-menu-link");b.append(menuIcon("ui-next"));secondary.append(b);
      }
      body.append(secondary);return;
    }
    if(page==="settings"){
      choice("카메라 시점",[["first","1인칭"],["third","3인칭"]],avatars.mode,v=>avatars.setThird(v==="third"));
      choice("그래픽 품질",[["low","하"],["medium","중"],["high","상"]],graphicsKey(Save.data.settings.graphics),v=>applyGraphics(v));
      choice("화면 흔들림",[[1,"보통"],[.4,"약하게"],[0,"끄기"]],Save.data.settings.motion,v=>{Save.data.settings.motion=rig.motion=v;Save.write();});
      mountOrientationSetting(body,screenDirection);
      body.append(menuButton("개발자 모드","ui-dev",()=>navigateMenu("dev"),"system-menu-link"));
      return;
    }
    if(page==="controls"){
      heading("터치");
      for(const [a,b] of [["이동","왼쪽 드래그"],["시점","오른쪽 드래그"],["점프 · 공격","화면 버튼"],["등반 · 턱 오르기","벽 쪽으로 이동하며 점프"],["상호작용","표시된 행동 누르기"]])body.append(row(a,b));
      heading("키보드 · 마우스");
      for(const [a,b] of [["이동","W A S D"],["달리기","Shift"],["점프 · 등반","Space · 벽 쪽으로 이동하며 점프"],["시점","마우스 드래그"],["공격","클릭"],["상호작용","E"],["가방 · 지도","I · M"],["닫기","Esc"]])body.append(row(a,b));
      return;
    }
    if(page==="info"){
      const discovered=serneld?.state.books??Save.data.serneld?.books??[];
      if(discovered.some(id=>Object.hasOwn(serneldArchive,id))){
       heading('발견한 기록');
       for(const id of discovered){
        const book=serneldArchive[id];if(!book)continue;
        body.append(menuButton(book.title,'ui-info',()=>{ui.close(ui.travel);ui.say({id:'serneld-record:'+id,name:book.title,title:'기록'},book.text);},'system-menu-link'));
       }
      }
      heading("현재 세계");
      body.append(row("지역",region.name),row("발견한 웨이포인트",Save.data.waypoints.length+" / "+region.waypoints.length),row("조합 가입",Guild.state.registered?"가입":"미가입"));
      heading("세른벨드");body.append(row("게임","SERNBELD"),row("저장 방식","기기 내 저장"));return;
    }
    if(page==="dev"){
      const fly=menuButton(player.mode==="fly"?"걷기로 돌아가기":"자유 비행",null,()=>{toggleFly();ui.close(ui.travel);},"system-menu-link");
      heading("독립 테스트 공간");
      body.append(menuButton("모션 테스트 공간",null,()=>{if(player.mode==="walk")persist();location.assign(motionLabURL(true));},"system-menu-link"));
       // Training equipment is supplied inside the isolated motion lab only.
      body.append(fly,menuButton($("hudRail").classList.contains("hud-rail--perf")?"성능 정보 숨기기":"성능 정보 표시",null,()=>{
        $("hudRail").classList.toggle("hud-rail--perf");ui.close(ui.travel);
      },"system-menu-link"));heading("검수용 이동");
      for(const t of region.teleports)body.append(menuButton(t.name,null,()=>{teleport(t);ui.close(ui.travel);},"system-menu-link"));
      if(!legacyFixture){
        const status=el("p","system-menu-note");status.setAttribute("role","status");
        status.textContent="임시 워프 · 실제 분대 위치 주변의 안전한 지면으로 이동합니다.";
        body.append(status);
        for(const [zone,title] of [["ruins","유골족 검수 · 북부/동북 고원"],["nature","유골족 검수 · 자연권역"],["human-outskirts","유골족 검수 · 생활권 외곽"]]){
          heading(title);
          for(const site of serneldGroupSites.filter(s=>s.zone===zone)){
            body.append(menuButton(serneldInspectionLabel(site),null,()=>{
              if(!serneld){status.textContent=serneldLoad==="failed"?"유골족 로딩 실패 · 콘솔을 확인하세요.":"유골족 로딩 중 · 잠시 후 다시 선택하세요.";return;}
              try{
                const result=serneld.inspectionDestination(site.id);
                if(!result.ok){status.textContent=result.reason;return;}
                teleport(result.destination);ui.close(ui.travel);
              }catch(error){console.error("[Serneld inspection warp]",site.id,error);status.textContent="분대 이동 실패: "+site.id;}
            },"system-menu-link"));
          }
        }
      }
      return;
    }
    if(page==="data"){
      heading("저장 데이터");
      body.append(row("저장 위치","현재 브라우저"));
      const reset=menuButton("처음부터 다시",null,()=>{
        if(confirm("가방, 캐릭터와 발견한 웨이포인트 등 모든 게임 진행을 초기화할까?")){
          try{sessionStorage.removeItem("sernbeld.last-screen.v1");sessionStorage.removeItem(menuPageKey);}catch{}
          Save.reset();location.reload();
        }
      },"system-menu-link system-menu-danger");
      const note=el("p","system-menu-note");note.textContent="현재 기기에 저장된 게임 진행을 삭제해. 이 작업은 되돌릴 수 없어.";body.append(reset,note);
    }
  });
  rig.motion = Save.data.settings.motion;
  const sp = Save.data.pos, firstLaunch = !Save.data.intro;
  const retiredSanctuary=Save.data.serneld?.inSanctuary===true;
  const relocated=!firstLaunch&&retiredSanctuary&&isRetiredSerneldInterior(sp);
  if(firstLaunch)teleport({...region.arrival});
  else if(relocated)teleport({...region.spawn});
  else if (sp) {
    player.teleport(sp[0], sp[2], Save.data.yaw,initialViewPitch(avatars.mode==='third',player.mode),Number.isFinite(sp[1])?sp[1]:null);
    if(!legacyFixture&&playerContacts(player.pos.x,player.pos.z,player.pos.y).length)teleport({...region.spawn});
  }
  else teleport({ ...region.spawn });
  miniMap.update(player, performance.now());
  const persist = () => {
    Save.data.pos = [player.pos.x, player.pos.y, player.pos.z];
    Save.data.yaw = skillWorkbench.isOpen() ? previousView.yaw : player.yaw;
    Save.data.clock = { day: clock.day, hour: clock.hour };
    Save.write();
  };
  if(retiredSanctuary){
    Save.data.serneld.inSanctuary=false;
    if(relocated)persist();
    else Save.write();
  }
  const checkpointResidents=force=>{if(folk.list.length&&WorldRegions.isActive(region.id))folk.checkpointActivity(region.id,clock,force);};
  let hiddenCheckpoint=false;
  setInterval(() => {
    if (document.hidden)return;
    if (player.mode === "walk" && !player.swimming) persist();
    checkpointResidents(false);
  }, 15e3);
  addEventListener("visibilitychange", () => {
    hiddenCheckpoint=document.hidden;
    if(document.hidden){if(player.mode === "walk")persist();checkpointResidents(true);}
  });
  addEventListener('pagehide',()=>{if(!hiddenCheckpoint){if(player.mode==='walk')persist();checkpointResidents(true);}});
  // Adaptive resolution: drop pixel ratio in steps when frames run long, recover when fast.
  let quality = GRAPHICS[graphicsKey(Save.data.settings.graphics)];
  const measureResolution=createAdaptiveDpr();
  const shadowSchedule=createShadowRefreshSchedule();
  let dprCap = Math.min(devicePixelRatio || 1, quality.dpr), dprNow = dprCap;
  function applyGraphics(key, persist = true) {
    key = graphicsKey(key);
    quality = GRAPHICS[key];
    Save.data.settings.graphics = key;
    terrain.setQuality(quality);
    forest.setQuality(quality);
    grass.setQuality(quality);
    rocks.setQuality(quality);
    folk.quality = quality;
    sun.setResolution(CFG.shadowSize * quality.shadowScale);
    shadowSchedule.invalidate();
    dprNow = Math.min(devicePixelRatio || 1, quality.dpr);
    measureResolution.reset();
    resize();
    renderer.shadowMap.needsUpdate = true;
    if (persist) Save.write();
  }
  const resize = () => {
    dprCap = Math.min(devicePixelRatio || 1, quality.dpr);
    dprNow = Math.min(dprNow, dprCap);
    renderer.setPixelRatio(dprNow);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    rig.setBaseFov(65);
    camera.updateProjectionMatrix();
    const h = innerHeight * renderer.getPixelRatio(), p11 = camera.projectionMatrix.elements[5];
    greatTree?.userData.setViewport(h, p11);
    gatherables.setViewport(h, p11);
  };
  addEventListener("resize", resize);
  applyGraphics(Save.data.settings.graphics, false);
  terrain.update(player.pos.x, player.pos.z, player.pos.y);
  hud.ready(region);
  if (firstLaunch) ui.intro(legacyFixture?[
    "바닷바람을 따라 도착한 카엘 항구.",
    "이곳 사람들은 저마다 만들고, 거래하고, 자신의 길을 찾아 나선다.",
    "어떤 삶을 살지는 정해져 있지 않다. 먼저 주변을 둘러봐도 좋다."
  ]:["세른벨드에 오신 것을 환영합니다.","어떤 삶을 살지는 정해져 있지 않습니다. 먼저 주변을 둘러봐도 좋습니다."], () => {
    Save.data.intro = true;
    Save.write();
  });
  // Remember the most recently opened visible window, not a generic menu flag.
  const screenKey="sernbeld.last-screen.v1";
  const screens=[
    {name:"character",target:document.getElementById("character-chooser"),attribute:"open",isOpen:()=>avatars.isOpen,restore:()=>avatars.openChooser()},
    {name:"magic",target:document.getElementById("skillWorkbench"),attribute:"hidden",isOpen:()=>skillWorkbench.isOpen(),restore:()=>skillWorkbench.open()},
    {name:"map",target:document.getElementById("worldMap"),attribute:"hidden",isOpen:()=>fullMap.isOpen(),restore:()=>fullMap.open()},
    {name:"bag",target:ui.bag,attribute:"hidden",isOpen:()=>!ui.bag.hidden,restore:()=>{if(ui.bag.hidden)ui.toggleBag();}},
    {name:"travel",target:ui.travel,attribute:"hidden",isOpen:()=>!ui.travel.hidden,restore:()=>{let page="home";try{page=sessionStorage.getItem(menuPageKey)||"home";}catch{}if(ui.travel.hidden)ui.toggleTravel();navigateMenu(page);}},
    {name:"board",target:ui.boardP,attribute:"hidden",isOpen:()=>!ui.boardP.hidden,restore:()=>society.openBoard()}
  ];
  let lastScreen=null,openOrder=[];
  try{lastScreen=sessionStorage.getItem(screenKey);}catch{}
  const rememberScreen=()=>{
    const visible=screens.filter(screen=>screen.isOpen()).map(screen=>screen.name);
    openOrder=openOrder.filter(name=>visible.includes(name));
    for(const name of visible)if(!openOrder.includes(name))openOrder.push(name);
    const active=openOrder.at(-1);
    try{if(active)sessionStorage.setItem(screenKey,active);else sessionStorage.removeItem(screenKey);}catch{}
  };
  const onScreenMutations=records=>{
    for(const record of records){
      const screen=screens.find(s=>s.target===record.target&&s.attribute===record.attributeName);
      if(!screen||!screen.isOpen())continue;
      const wasOpen=screen.attribute==="open"?record.oldValue!==null:record.oldValue===null;
      if(!wasOpen){openOrder=openOrder.filter(name=>name!==screen.name);openOrder.push(screen.name);}
    }
    rememberScreen();
  };
  const screenObserver=new MutationObserver(onScreenMutations);
  for(const screen of screens)if(screen.target)screenObserver.observe(screen.target,{attributes:true,attributeOldValue:true,attributeFilter:[screen.attribute]});
  if(!Save.data.characterCreated)avatars.openChooser(true);
  else if(!firstLaunch)screens.find(screen=>screen.name===lastScreen)?.restore();
  addEventListener("pagehide",()=>onScreenMutations(screenObserver.takeRecords()));
  rememberScreen();
  let last = performance.now(), nextGoal = -Infinity;
  // Combat is always framed from behind the character. A first-person player
  // returns to first person a moment after the fight; the saved choice is untouched.
  let cameraTarget={engaged:false,target:null},combatThird=false,calmTime=0;
  const combatCameraTarget=createCombatCameraTarget();
  const combatViewMode=(engaged,dt)=>{
    if(engaged){calmTime=0;if(avatars.mode!=="third"&&player.mode==="walk"&&!player.traversal){avatars.setThird(true,{persist:false});combatThird=true;}return;}
    if(!combatThird)return;
    calmTime+=dt;
    if(Save.data.settings.view==="third"){combatThird=false;return;}
    if(calmTime>2.5&&!combat.castLocked&&!combat.swing&&!player.traversal){avatars.setThird(false,{persist:false});combatThird=false;}
  };
  GameEvents.on("inventory.changed", () => { nextGoal = -Infinity; });
  const tick = (now) => {
    const dt = Math.max(0,Math.min(0.1, (now - last) / 1e3));
    last = now;
    const t = now / 1e3;
    if (avatars.isOpen) {
      skillWorkbench.clearInput();
      movementCamera.reset(player);
      ui.setStamina(player, camera, false, false);
      entityHealthArcs.hide();
      input.setSprint(false);
      input.keys.clear(); input.stick.x = input.stick.y = 0;
      input.consumeLook(); input.consumeAttack(); input.consumeToggles(); input.jumpQueued = false;
      return;
    }
    const dpr=measureResolution.update(dt,dprNow,quality.floor,dprCap);
    if(dpr!==dprNow){dprNow=dpr;resize();}
    shared.uTime.value = t;
    for (const code of input.consumeToggles()) {
      if (ui.dialogueOpen()) { if(code==="Escape")ui.closeSpeech(); break; }
      if(!ui.travel.hidden){if(code==="Escape")ui.menuBack();break;}
      if (skillWorkbench.isOpen()) {
        if (code === "Escape") {
          skillWorkbench.dismiss();
          break;
        }
        continue;
      }
      if (fullMap.isOpen() && code !== "Escape" && code !== "KeyM") continue;
      if (code === "KeyK") skillWorkbench.requestCast();
      else if (code === "KeyF") toggleFly();
      else if (code === "KeyE" && player.mode === "walk") explore.interact();
      else if (code === "KeyM") {
        if (fullMap.isOpen()) fullMap.close();
        else fullMap.open();
      } else if (code === "Escape") {
        if (fullMap.isOpen()) fullMap.close();
        else {
          ui.close(ui.bag);
          ui.close(ui.travel);
          ui.close(ui.boardP);
        }
      } else if (!fullMap.isOpen() && code === "KeyI") ui.toggleBag();
    }
    if(ui.dialogueOpen()&&(!WorldRegions.isActive(region.id)||ui.speechSession?.graph&&!society.canInteract({id:ui.activeSpeaker})))ui.closeSpeech();
    clock.update(dt);
    townVisual?.update(clock.hour<6||clock.hour>=19,shared.uDay.value,camera.position,t,shared.uLamp.value);
    if(townVisual)sun.light.intensity=.15+.85*shared.uDay.value;
    if(living.ok)living.update(ui.activeSpeaker);
    folk.hour = clock.hour;
    if(WorldRegions.isActive(region.id))folk.prepareSimulation(player,camera.position,clock.hour);
    const combatSuspended=fullMap.isOpen()||!ui.travel.hidden||ui.dialogueOpen()||!ui.bag.hidden||!ui.boardP.hidden||skillWorkbench.isOpen()||!$("intro").hidden;
    if (fullMap.isOpen() || !ui.travel.hidden || ui.dialogueOpen()) {
      skillWorkbench.clearInput();
      movementCamera.reset(player);
      input.releaseInput();
    } else {
      const editingSkill = skillWorkbench.isOpen();
      if (editingSkill) clearEditorInput();
      input.independentHeading=avatars.mode==="third"&&!editingSkill;
      player.viewPitchBias=avatars.mode==="third"?-THIRD_PERSON_DEFAULT_PITCH:0;
      const manualLook=player.look(input);
      if(input.consumeAttack()&&!combatSuspended){skillWorkbench.clearInput();combat.attack();}
      skillWorkbench.update();
      if(!editingSkill&&combat.recoveryCancelable&&(input.move().mag>.5||input.peekDodge()))combat.hurryRecovery();
      const assistOpen=avatars.mode==="third"&&!editingSkill&&!combat.downed&&ui.bag.hidden&&ui.boardP.hidden&&$("intro").hidden;
      const autoCameraAllowed=assistOpen&&!combat.castLocked&&!combat.swing;
      movementCamera.prepare(player,input,manualLook,autoCameraAllowed);
      advanceCombatLocomotion(dt,player,combat,input,WorldRegions.isActive(region.id)?[...folk.playerContacts(player),...worldActorContacts()]:[]);
      cameraTarget=combatCameraTarget(combat.resolver,player,combat,dt);
      combatViewMode(cameraTarget.engaged,dt);
      movementCamera.update(dt,player,{target:cameraTarget.target,locked:combat.castLocked||!!combat.swing,enabled:assistOpen});
    }
    rig.updateView(dt,cameraTarget.engaged&&avatars.mode==="third",player.swimming,combat.castLocked||!!combat.swing?.customVisual||!!combat.approach);
    if(player.traversal){combat.swing=null;combat.queued=false;}
    if((worldOpponents.length||serneld)&&WorldRegions.isActive(region.id)&&!combatSuspended){
      const {x,y,z}=player.pos;
      const recovering=avatars.gestureLab?.recovering||!!(combat.swing&&combat.swing.t>=combat.swing.spec.windup+combat.swing.spec.swing);
      const {target,owners,starter}=worldEncounter.step(dt,!combat.downed&&combat.hp>0&&player.mode==='walk'?{id:'player',x,y,z,recovering}:null,worldOpponents);
      for(const enemy of worldOpponents)enemy.update(dt,t,target,owners.has(enemy),enemy===starter);
      serneld?.update(dt,t,!combat.downed&&combat.hp>0&&player.mode==='walk'?{id:'player',x,y,z,recovering}:null);
    }
    const manaWasActive=combat.manaCasting;
    combat.update(dt,{paused:combatSuspended});
    combat.advanceMana(dt,manaWasActive);
    view.root.visible=player.mode==='walk';
    updatePlayerPresentation(dt,t,player,combat,avatars,rig,maktwoWorldRay,input,!combatSuspended);
    skillWorkbench.refreshHud();
    impacts.update(dt);
    loot.update(dt,WorldRegions.isActive(region.id));
    cutstoneBridge?.update(player.pos.x,player.pos.z,now);
    miniMap.update(player,now);
    fullMap.update(now);
    if(WorldRegions.isActive(region.id))folk.update(dt,t,clock.hour,player,camera.position,camera);
    gatherables.update(player.pos);
    explore.update();
    terrain.update(camera.position.x, camera.position.z, camera.position.y);
    if (shadowSchedule.due(now,quality.shadowMs,player.teleportId,camera.position.x,camera.position.z,player.yaw,CFG.shadowExtent)) {
      sun.update(camera.position.x, camera.position.z, player.yaw);
      renderer.shadowMap.needsUpdate = true;
    }
    forest.update(camera.position);
    rocks.update(camera.position);
    grass.update(camera);
    // Ocean is world-anchored; no 64m position discontinuity on camera movement.
    rivers.userData.update(t);
    blockout.userData.update(t);
    waypoints.userData.update(t);
    updateWaterView(camera);
    renderer.render(scene, camera);
    renderPeripheralVision();
    hud.tick(dt, renderer.info.render, player.pos);
    ui.setClock(clock.label);
    if (now >= nextGoal) {
      ui.setGoal(society.goal());
      nextGoal = now + 150;
    }
    const ambientAllowed=!ui.dialogueOpen()&&ui.bag.hidden&&ui.travel.hidden&&ui.boardP.hidden&&!fullMap.isOpen()&&!skillWorkbench.isOpen()&&$("intro").hidden;
    if(!ambientAllowed && input.sprintEnabled) input.setSprint(false);
    ui.setStamina(player, camera, (avatars.mode === "third" || player.traversal) && avatars.bodyRoot.visible, ambientAllowed);
    const regionActive=WorldRegions.isActive(region.id);
    let groupLines=[];
    if(living.ok&&living.conversationsEnabled){
      const queued=new Set(folk.queue.map(q=>q[0].def.id));
      groupLines=living.updateConversations({active:regionActive,player:player.pos,now:t,suppressed:!ambientAllowed,
        npcs:regionActive&&ambientAllowed?(folk.simulationActors??folk.list).map(n=>({id:n.def.id,x:n.x,y:n.y,z:n.z,hidden:n.hidden,stationary:!n.path&&!queued.has(n.def.id)&&n.speed<.12&&n.talkT<=0&&(!n.social||n.social.arrived),approaching:!!n.social&&!n.social.returning,available:ui.activeSpeaker!==n.def.id&&!n.social?.returning})):[]});
    }
    folk.groupSpeech=new Map(groupLines.flatMap(line=>line.npcIds.map(id=>[id,line.speakerId])));
    ui.updatePromptPlacement(player,camera,(avatars.mode === "third" || player.traversal) && avatars.bodyRoot.visible);
    ui.setLabels(regionActive ? folk.labels(camera, player,t,ambientAllowed,groupLines) : [], camera);
    entityHealthArcs.update(camera,region.id,regionActive&&ambientAllowed,now);
  };
  renderer.setAnimationLoop(tick);
  window.__dev = { placements:worldPlacementAccess(scene,region.id),collision:{stats:()=>WorldCollision?.debugSnapshot(),probe:(x,z,y)=>{const legacy=playerFloor(x,z,y+PLAYER.step),hit=WorldCollision?.support([x,y,z],{radius:PLAYER.radius,height:PLAYER.body},{maxRise:PLAYER.step});return {legacy,hit,difference:hit?hit.point[1]-legacy:null};}}, playerTerrain, playerFloor, playerFootSurface, playerContacts, maktwoWorldRay, stairs:STAIRS, stairBounds:[STAIR_MIN_V,STAIR_MAX_V], graphics: {set: applyGraphics, get: () => graphicsKey(Save.data.settings.graphics), presets: GRAPHICS}, terrain, grass, rocks, gatherables, avatars,characterTypes,studioFactory, cutstoneBridge, fullMap, miniMap, collidersAt, groundAt, occupiedAt, renderer, scene, camera, player, input, rig, World, teleport, region, worldOpponents, get serneld(){return serneld;}, get serneldLoad(){return serneldLoad;}, entities: WorldEntities, regions: WorldRegions, events: GameEvents, npcState: NpcState, livingWorld: living.ok?{snapshot:living.snapshot,activity:living.activity,position:living.position}: {status:living}, inventory: Inventory, skills: {validate:(config,actor)=>validateSkill(config,actor,avatars.authoredContext()), compile:(config,actor)=>compileSkill(config,actor,avatars.authoredContext()),loadAuthored:()=>avatars.loadAuthored(), library:SkillLibrary, actor:()=>skillActorFromStats(player.stats,Save.data.mastery),start:(config)=>combat.startSkill(config),cycleActor:()=>cycleActorFromStats(player.stats,combat.mastery()),validateCycle:cfg=>validateCycle(cfg,cycleActorFromStats(player.stats,combat.mastery()),avatars.authoredContext()),previewLegacy:cfg=>previewLegacyCycle(cfg,cycleActorFromStats(player.stats,combat.mastery()),avatars.authoredContext()),equipCycle:id=>combat.equipCycle(SkillLibrary,id),cycleState:()=>combat.cycleFor(SkillLibrary).state(),castCycle:()=>combat.castCycle(SkillLibrary),basic:()=>combat.attack()},stats:()=>player.stats.snapshot(), forest, veg, nodes, explore, ui, Save, clock, folk, society, Guild, combat, frame: (now=performance.now()) => tick(now) };
  if(legacyFixture)serneldLoad='disabled';
  else loadSerneld().catch(error=>{
   serneldLoad='failed';
   console.error('[Serneld encounter]',error);
  });

}
boot().catch((e) => {
  console.error(e);
  hud.error("\uCD08\uAE30\uD654 \uC2E4\uD328: " + e.message);
});
