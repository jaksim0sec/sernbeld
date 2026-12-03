import {migrateKaelLocation} from './world-location-migration.js';

// Temporary real-world layout. No Kael region ID, settlement, NPC schedule,
// road graph, terrain delta or landmark is authoritative here.
// T2 will unify placement/physics; T3 will populate the actual world.
export const STARTER_LAYOUT_ID = 'starter-v1';
export function createStarterRegion() {
  const spawn={x:0,z:0,lookAt:[0,-20]};
  return {
    id:'sernbeld-starter', layoutId:STARTER_LAYOUT_ID,
    name:'세른벨드', subtitle:'새로운 시작',
    sun:[-.4,.56,.56], baseHeight:12,
    coast:[[-380,-280],[-160,-400],[140,-380],[340,-260],[410,20],[280,280],[20,370],[-280,290],[-410,40]],
    tiers:[{id:'north_ridge',h:32,cliff:38,poly:[[-220,-340],[180,-340],[160,-180],[-170,-160]]}],
    pads:[{id:'starter_clearing',h:12,surface:'natural',poly:[[-45,-45],[45,-45],[45,45],[-45,45]]}],
    beaches:[[[-280,290],[20,370],[280,280]]],
    rivers:[],roads:[],flowers:[[[65,15],[130,15],[145,85],[65,90]]],
    islets:[],farIslands:[],landmarks:[],
    // The clearing excludes trees/rocks and bounds the temporary navigation grid.
    navigationBounds:{x0:-50,z0:-50,x1:50,z1:50},
    terraces:[],stairs:[],buildings:[],skylineBuildings:[],piers:[],
    placements:[],residents:[],places:{start:[0,0],clearing:[18,12],rest:[-18,12]},
    waypoints:[{name:'시작 지점',x:0,z:-15}],
    spawn,arrival:{...spawn,lookAt:[...spawn.lookAt]},
    teleports:[{name:'시작 지점',...spawn,lookAt:[...spawn.lookAt]}]
  };
}

// Stage the migration only after the actual collision geometry is installed.
// Neither the old save nor its progress is mutated on failure. The caller
// commits this returned value to the existing save object after validation.
export function stageWorldLocation(data,region,player,waterLevel,contacts) {
  const migrated=migrateKaelLocation(data,region.layoutId);
  if(migrated===data)return data;
  const {x,z,lookAt}=region.spawn;
  const yaw=Math.atan2(-(lookAt[0]-x),-(lookAt[1]-z));
  player.teleport(x,z,yaw,0);
  const p=player.pos;
  const surface=waterLevel(p.x,p.z,p.y);
  if(![p.x,p.y,p.z,surface].every(Number.isFinite)||
     Math.abs(p.x-x)>.001||Math.abs(p.z-z)>.001||
     !player.onGround||surface>=p.y||contacts(p.x,p.z,p.y).length)
    throw new Error('Replacement world spawn is not safe; legacy save was not migrated');
  return {...migrated,pos:[p.x,p.y,p.z],yaw};
}
