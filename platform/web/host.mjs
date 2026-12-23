export async function openAuthority(factory,scene,glb,{seed=[42,0],secret}={}) {
  if(!secret)secret=Array.from(globalThis.crypto.getRandomValues(new Uint32Array(2)));
  const wasm=await factory(),enc=new TextEncoder();
  const upload=bytes=>{
    const p=wasm._malloc(bytes.length||1);
    if(!p)throw Error('WASM allocation');
    wasm.HEAPU8.set(bytes,p);return p;
  };
  const arrays=[typeof scene==='string'?enc.encode(scene):new Uint8Array(scene),new Uint8Array(glb)],ptrs=[];
  try{
    for(const a of arrays)ptrs.push(upload(a));
    if(!wasm._sb_open(...ptrs.flatMap((p,i)=>[p,arrays[i].length]),...seed,...secret))throw Error('Invalid authority content: '+wasm.UTF8ToString(wasm._sb_open_error()));
  }finally{for(const p of ptrs)wasm._free(p);}
  let closed=false;
  const state=()=>{
    if(closed)throw Error('closed');
    const p=wasm._sb_state();if(!p)throw Error('authority unavailable');
    return Array.from(wasm.HEAPF64.subarray(p/8,p/8+13));
  };
  const commandTick=()=>{
    if(closed)throw Error('closed');
    const tick=wasm._sb_command_tick();if(tick<0)throw Error('authority unavailable');return tick;
  };
  const api={state,
    contacts(){if(closed)throw Error('closed');const p=wasm._sb_contacts();if(!p)throw Error('contacts unavailable');return Array.from(wasm.HEAPF64.subarray(p/8,p/8+34));},
    poseAction(){if(closed)throw Error('closed');const p=wasm._sb_pose_action();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+82)):null;},
    floor(x,z,maximum){if(closed)throw Error('closed');const y=wasm._sb_presentation_floor(x,z,maximum);return Number.isFinite(y)?y:null;},
    water(x,z){if(closed)throw Error('closed');const y=wasm._sb_presentation_water(x,z);return Number.isFinite(y)?y:null;},
    limb(values){if(values.length!==16)throw Error('invalid IK input');const p=upload(new Uint8Array(Float64Array.from(values).buffer));try{const q=wasm._sb_limb_ik(p);return q?Array.from(wasm.HEAPF64.subarray(q/8,q/8+9)):null;}finally{wasm._free(p);}},
    viewDirection(yaw,right,forward){if(closed)throw Error('closed');const p=wasm._sb_view_direction(yaw,right,forward);if(!p)throw Error('Invalid view input');return Array.from(wasm.HEAPF64.subarray(p/8,p/8+2));},
    camera(yaw,pitch,aspect,dt,reset=false){if(closed)throw Error('closed');const p=wasm._sb_camera(yaw,pitch,aspect,dt,+reset);if(!p)throw Error('camera unavailable');return Array.from(wasm.HEAPF64.subarray(p/8,p/8+8));},
    ray(o,d,length){return wasm._sb_scene_ray(o.x,o.y,o.z,d.x,d.y,d.z,length);},
    payStamina(cost){
      if(!wasm._sb_action_cost(commandTick(),Math.round(cost*120)))throw Error('Stamina payment rejected');
    },
    motionStep(dx,dz){
      const length=Math.hypot(dx,dz),k=length?1000/length:0;
      if(!wasm._sb_motion_step(commandTick(),Math.round(dx*k),Math.round(-dz*k),length*60))throw Error('Rejected root displacement');
      return state();
    },
    // Sweep one non-player body through the scene. Returns accepted [x,y,z].
    moveActor(x,y,z,dx,dz,radius,height){
      const p=wasm._sb_actor_move(x,y,z,dx,dz,radius,height);
      return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+3)):[x,y,z];
    },
    // Anybody else on the player's own movement solver: the ground decides
    // whether it walks, steps, falls, mantles, climbs, slides or swims.
    // `host` is this host seen from that body, for the shared surface poses.
    walker(x,y,z,{mantle=1.6,climb=0}={}){
      if(closed)throw Error('closed');
      const id=wasm._sb_walker_open(x,y,z,mantle,climb);if(id<0)return null;
      const read=p=>{if(!p)throw Error('Walker unavailable');return Array.from(wasm.HEAPF64.subarray(p/8,p/8+13));};
      let row=[x,y,z,0,0,0,0,0,1,100,0,0,0],open=true;
      const rows=(p,n)=>p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+n)):null;
      return {get row(){return row;},
        walk(dx,dz,speed,rise=0){return row=read(wasm._sb_walker_step(id,dx,dz,Math.max(0,speed),rise));},
        shove(dx,dz){return row=read(wasm._sb_walker_step(id,dx,dz,-1,0));},
        place(x,y,z){wasm._sb_walker_place(id,x,y,z);row=[x,y,z,0,0,0,0,0,1,100,0,0,0];},
        release(){wasm._sb_walker_release(id);},close(){if(open&&!closed)wasm._sb_walker_close(id);open=false;},
        host:{...api,contacts:()=>rows(wasm._sb_walker_contacts(id),34),poseAction:()=>row[12]?rows(wasm._sb_walker_pose(id),82):null}};
    },
    respawn(){return !!wasm._sb_respawn(commandTick());},
    frameCamera(boom,pivot,fov){return !!wasm._sb_camera_frame(boom,pivot,fov);},
    step(x,z,run=false,jump=false){
      const tick=commandTick();
      if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>1||Math.abs(z)>1||
         !wasm._sb_step(1,tick,Math.round(x*1000),Math.round(z*1000),(+run)|((+jump)<<1)))throw Error('Rejected move');
      return state();
    },
    interior(room,active=false){if(closed)throw Error('closed');return wasm._sb_interior(...room.position,room.yaw,...room.halfSize,+active);},
    chunk(bounds,active=false){if(closed)throw Error('closed');return !!wasm._sb_chunk(...bounds,+active);},
    targets(){if(closed)throw Error('closed');const p=wasm._sb_targets();if(!p)throw Error('targets unavailable');const i=p/8,n=wasm.HEAPF64[i];return Array.from({length:n},(_,k)=>{const j=i+1+9*k;return {id:wasm.HEAPF64[j],kind:wasm.HEAPF64[j+1],position:Array.from(wasm.HEAPF64.subarray(j+2,j+5)),vx:wasm.HEAPF64[j+5],vz:wasm.HEAPF64[j+6],mode:wasm.HEAPF64[j+7],visible:!!wasm.HEAPF64[j+8]};});},
    nearby(){if(closed)throw Error('closed');return wasm._sb_nearby();},
    interact(id){if(closed)throw Error('closed');const p=wasm._sb_interact(1,commandTick(),id);return p?wasm.UTF8ToString(p):null;},
    playerEquipment(){if(closed)throw Error('closed');const p=wasm._sb_player_equipment();if(!p)throw Error('Equipment state unavailable');return JSON.parse(wasm.UTF8ToString(p));},
    gatherState(){if(closed)throw Error('closed');const p=wasm._sb_gather_state();return p?JSON.parse(wasm.UTF8ToString(p)):null;},
    economy(){if(closed)throw Error('closed');const p=wasm._sb_economy();return p?JSON.parse(wasm.UTF8ToString(p)):null;},
    economyCommand(revision,op,target,lot=0,quantity=0,price=0){if(closed)throw Error('closed');if(![revision,op,target,lot,quantity,price].every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff))return false;return !!wasm._sb_economy_command(1,commandTick(),revision,op,target,lot,quantity,price);},
    encounter(){if(closed)throw Error('closed');const p=wasm._sb_encounter();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+15)):null;},
    encounterRoster(){if(closed)throw Error('closed');const p=wasm._sb_encounter_roster();if(!p)return [];const i=p/8,n=wasm.HEAPF64[i];return Array.from({length:n},(_,k)=>Array.from(wasm.HEAPF64.subarray(i+1+11*k,i+12+11*k)));},
    dodge(x,z){if(closed)throw Error('closed');if(![x,z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||!Math.hypot(x,z))return false;return !!wasm._sb_dodge(1,commandTick(),Math.round(x*1000),Math.round(z*1000));},
    aimState(){if(closed)throw Error('closed');const p=wasm._sb_aim_state();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+8)):null;},
    aimInput(direction,assist=true){if(closed)throw Error('closed');if(!Array.isArray(direction)||direction.length!==3||!direction.every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||!Math.hypot(...direction)||typeof assist!=='boolean')return false;return !!wasm._sb_aim_input(1,commandTick(),...direction.map(v=>Math.round(v*1e6)),+assist);},
    aimedSkillCommand({mana=0,lastOnly=false,blocks,direction,assist=true}={}){if(closed)throw Error('closed');if(!Array.isArray(blocks)||blocks.length<1||blocks.length>3||!Number.isInteger(mana)||mana<0||mana>Math.floor(2147483647/120)||typeof lastOnly!=='boolean'||!blocks.every(b=>Array.isArray(b)&&b.length===7&&b.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff))||!Array.isArray(direction)||direction.length!==3||!direction.every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||!Math.hypot(...direction)||typeof assist!=='boolean')return false;const p=upload(new Uint8Array(Uint32Array.from(blocks.flat()).buffer));try{return !!wasm._sb_aimed_skill_command(1,commandTick(),mana,+lastOnly,blocks.length,p,...direction.map(v=>Math.round(v*1e6)),+assist);}finally{wasm._free(p);}},
    reactionState(){if(closed)throw Error('closed');const p=wasm._sb_reaction_state();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+4)):null;},
    dodgeState(){if(closed)throw Error('closed');const p=wasm._sb_dodge_state();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+4)):null;},
    encounterLivePose(){if(closed)throw Error('closed');const p=wasm._sb_encounter_live_pose();if(!p)return null;const i=p/8,n=wasm.HEAPF64[i];if(!Number.isInteger(n)||n<1||n>128)throw Error('invalid live pose count');return Array.from(wasm.HEAPF64.subarray(i,i+2+n*16));},
    encounterPoseSupport(){if(closed)throw Error('closed');return wasm._sb_encounter_pose_support();},
    encounterPoseHeading(){if(closed)throw Error('closed');const p=wasm._sb_encounter_pose_heading();return p?Array.from(wasm.HEAPF64.subarray(p/8,p/8+2)):null;},
    encounterFocus(op=1){if(closed)throw Error('closed');return wasm._sb_encounter_focus(op);},
    encounterCommand(op,mana=0,target=wasm._sb_encounter_focus(op)){if(closed)throw Error('closed');if(![op,mana,target].every(v=>Number.isInteger(v)&&v>=0&&v<=0xffffffff))return false;return !!wasm._sb_encounter_command(1,commandTick(),target,op,mana);},
    skillCommand({mana=0,lastOnly=false,blocks,target=wasm._sb_encounter_focus(1)}={}){if(closed)throw Error('closed');if(!Array.isArray(blocks)||blocks.length<1||blocks.length>3||!Number.isInteger(mana)||mana<0||mana>Math.floor(2147483647/120)||!Number.isInteger(target)||target<0||target>0xffffffff||typeof lastOnly!=='boolean'||!blocks.every(b=>Array.isArray(b)&&b.length===7&&b.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff)))return false;const p=upload(new Uint8Array(Uint32Array.from(blocks.flat()).buffer));try{return !!wasm._sb_skill_command(1,commandTick(),target,mana,+lastOnly,blocks.length,p);}finally{wasm._free(p);}},
    save(){if(closed)throw Error('closed');return wasm.UTF8ToString(wasm._sb_save());},
    restore(data){
      if(closed)throw Error('closed');
      const b=enc.encode(data),p=upload(b);
      try{return !!wasm._sb_restore(p,b.length);}finally{wasm._free(p);}
    },
    close(){if(!closed){wasm._sb_close();closed=true;}}
  };
  return api;
}
