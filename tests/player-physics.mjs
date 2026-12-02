import assert from 'node:assert/strict';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,TARGETING,approachDistance} from '../src/core/combat-control.js';
import {readFileSync} from 'node:fs';
import {createPlayerStats} from '../src/core/entity-stats.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const game=read('src/gameplay/gameplay.part.js'),render=read('src/render/world-render.part.js'),region=read('src/world/region.part.js');
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j);};
const T=new Function(read('src/vendor/three-gltf.part.js')+';return three_module_exports;')();
let terrain=()=>0,stairs=()=>null,water=()=>-100;
const env=new Function('Vector3','Vector2','sample','stairSurface','waterLevel','normalAt','World','HALF','GRID_N','CFG','clamp2','createPlayerStats','DODGE','dodgeSpeed','followYawRate','framingYawRate','yawToward','neutralMove',
 part(region,'var PLAYER =','var ring =')+part(render,'var CELL =','function occupiedAt')+part(game,'var _n =','var CameraRig =')+part(game,'function maktwoWorldRay','function shiftCameraWithinWorld')+'return {Player,PLAYER,addBox,addCyl,addRoof,playerFloor,playerContacts,playerTerrain,maktwoWorldRay,grid,all,roofGrid,roofSlabHit};'
)(T.Vector3,T.Vector2,(x,z)=>terrain(x,z),(x,z,m,e)=>stairs(x,z,m,e),(x,z)=>water(x,z),(x,z,v)=>v.set(0,1,0),{},0,0,{cell:2.5,seaLevel:0},(x,a,b)=>Math.max(a,Math.min(b,x)),createPlayerStats,DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,{x:0,y:0,mag:0});
const {Player,PLAYER,addBox,addCyl,addRoof,playerContacts,grid,all,roofGrid,roofSlabHit}=env;
const clear=()=>{grid.clear();roofGrid.clear();all.length=0;terrain=()=>0;stairs=()=>null;water=()=>-100;};
function player(x=0,z=0,y=null){const p=new Player();p.teleport(x,z,0,0,y);return p;}
function input(x=0,y=0,run=false){return {jump:false,move(){const n=Math.hypot(x,y);return {x:x/Math.max(1,n),y:y/Math.max(1,n),mag:Math.min(1,n)};},run:()=>run,consumeJump(){const v=this.jump;this.jump=false;return v;}};}
const tick=(p,i,n=1,dt=1/60,near=[])=>{for(let k=0;k<n;k++)p.advance(dt,i,near);};
const box=(x,z,h,w=1,d=1,bot=0,walk=true)=>addBox({cx:x,cz:z,cy:(h+bot)/2,hy:(h-bot)/2,hx:w/2,hz:d/2,walk});
clear();let p=player();tick(p,input(1,1),120);assert(Math.abs(p.pos.x+p.pos.z)<1e-7);assert(Math.hypot(p.vel.x,p.vel.z)<=PLAYER.walk+1e-7);
const slow=player(),fast=player();tick(slow,input(1,1),60,1/30);tick(fast,input(1,1),240,1/120);assert(slow.pos.distanceTo(fast.pos)<1e-6,'frame-rate-dependent movement');
clear();box(1,0,2,.3,10);p=player();const diagonal=input(1,1,true);
let lastZ=0;for(let k=0;k<120;k++){tick(p,diagonal);assert(p.pos.z<=lastZ+1e-7,'zigzag at wall');lastZ=p.pos.z;if(p.pos.z>=-5)assert(p.pos.x<.51,'wall side penetration');assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'wall penetration');assert(Math.hypot(p.vel.x,p.vel.z)<=PLAYER.run+1e-6,'collision injected speed');}
assert(p.pos.x>1&&p.pos.z<-5.35,'wall slide failed to clear the end');assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length);
clear();box(1.2,0,.35,1.2,3,0,false);p=player();let high=0;for(let k=0;k<70;k++){tick(p,input(1,0));high=Math.max(high,p.pos.y);}
assert(high>=.35-1e-6,'generic low obstacle not climbable');assert(p.pos.x>2.2,'stuck on low obstacle');
clear();box(1.2,0,.65,1.2,3);p=player();let climbed=false;for(let k=0;k<180;k++){tick(p,input(1,0));climbed||=p.pos.y>.6&&p.onGround;}assert(climbed,'automatic low mantle did not land');
clear();box(1.2,0,.35,1.2,3);box(.9,0,2.1,1.8,3,1.85,false);p=player(-.4);tick(p,input(1,0),70);assert(p.pos.y<.05,'step penetrated ceiling');
clear();p=player();let i=input(1,0,true);i.jump=true;let peak=0;for(let k=0;k<100;k++){tick(p,i);peak=Math.max(peak,p.pos.y);assert(Math.hypot(p.vel.x,p.vel.z)<=PLAYER.run+1e-6);}
assert(peak>.8&&peak<1.1&&p.onGround&&p.pos.y===0,'jump/landing');
clear();box(0,0,2.1,4,4,1.95);p=player(0,0,.0);p.onGround=true;i=input();i.jump=true;tick(p,i,20);assert(p.pos.y<=.23+1e-6,'head passed through ceiling');tick(p,i,60);assert(p.onGround);
clear();box(0,0,1,4,4);p=player(0,0,3);p.onGround=false;tick(p,input(),80);assert(p.onGround&&Math.abs(p.pos.y-1)<1e-6,'descending missed solid top');
clear();box(0,0,1,4,4);p=player(0,0,-.1);p.onGround=false;p.vel.y=5;tick(p,input(),1);assert(p.pos.y<.1,'airborne snapped to upper deck');
clear();stairs=(x,z,m,exact)=>x>=0&&x<3&&Math.abs(z)<1?(exact?Math.floor(x/.5)*.25:Math.floor(x/.5)*.25+.1):null;p=player(-.2);high=0;
for(let k=0;k<100;k++){tick(p,input(1,0));if(p.pos.x>=0&&p.pos.x<3){assert(Math.abs(p.pos.y-Math.floor(p.pos.x/.5)*.25)<1e-6,'feet not on rendered tread');high=Math.max(high,p.pos.y);}}
assert(high>=1.2&&p.pos.x>3);
clear();terrain=(x,z)=>x*.4;p=player();tick(p,input(1,0),60);assert(p.pos.x>1.8&&p.onGround&&Math.abs(p.pos.y-terrain(p.pos.x,0))<1e-6);
clear();terrain=(x,z)=>Math.min(3.1,Math.max(0,x*2));p=player(-.2);let latched=false;for(let k=0;k<360;k++){tick(p,input(1,0));latched||=p.traversal?.kind==='latch';}assert(latched&&p.pos.y>=3.1-.002,'automatic steep slope failed '+JSON.stringify(p.pos));
clear();terrain=()=>-3;water=()=>0;p=player(0,0,-3);tick(p,input(1,0),180);assert(p.swimming&&Math.abs(p.pos.y+1.32)<.08);
clear();terrain=()=>-3;water=()=>0;box(4,0,-.96,6,4,-3);p=player(0,0,-3);
tick(p,input(),180);assert(p.swimming,'deep water must enter swim');
tick(p,input(1,0),90);assert(p.pos.x>1.1&&!p.swimming&&p.onGround,'reachable shallow shelf exit failed '+JSON.stringify(p.pos));
clear();terrain=()=>-3;water=()=>0;box(2,0,-1.18,2,4,-3);box(5,0,-.9,4,4,-3);p=player(0,0,-3);
tick(p,input(),180);let reachedIntermediate=false;
for(let k=0;k<180;k++){tick(p,input(1,0));reachedIntermediate||=p.swimming&&p.pos.x>1.2&&p.pos.x<2.8&&p.pos.y>=-1.181;}
assert(reachedIntermediate,'intermediate submerged shelf must not block a bank approach');
assert(!p.swimming&&p.pos.x>3&&p.onGround,'two-stage submerged exit failed '+JSON.stringify(p.pos));
clear();terrain=()=>-3;water=()=>0;box(2,0,2,2,4,-3);p=player(0,0,-3);
tick(p,input(),180);tick(p,input(1,0),90);assert(p.swimming&&p.pos.x<.7,'swimming passed through tall wall');
clear();terrain=()=>-3;water=(x)=>x<2?0:-100;p=player(0,0,-3);
tick(p,input(),180);tick(p,input(1,0),120);assert(p.pos.x>2&&!p.swimming&&p.onGround,'dry boundary exit failed');
clear();terrain=()=>-3;water=()=>0;const swim30=player(0,0,-3),swim120=player(0,0,-3);
tick(swim30,input(1,0),90,1/30);tick(swim120,input(1,0),360,1/120);
assert(swim30.pos.distanceTo(swim120.pos)<1e-6,'swim frame rate dependence');
clear();p=player();const npc={type:'cyl',x:.8,z:0,r:.27,bot:0,top:1.72};tick(p,input(1,0),80,1/60,[npc]);assert(p.pos.x<.2&&Math.hypot(p.vel.x,p.vel.z)<=PLAYER.walk);
clear();p=player();tick(p,input(1,1),10);p.teleport(50,60,0);assert(p.renderPos.distanceTo(p.pos)===0,'teleport interpolation ghost');
console.log('PASS: fixed-step diagonal movement, wall slide, generic steps, head clearance, jumps, landings, exact treads, slopes, swimming, NPC contact and teleport interpolation');

{
  clear();
  const sprint = input(1, 0, true), walk = input(1, 0), idle = input(0, 0, true);
  const runner = player(), fastFrames = player();
  const max = runner.stamina;
  assert.equal(PLAYER.run,7.5,'sprint is 1.5x previous speed');
  assert.equal(PLAYER.walk,2.6,'walk speed preserved');
  tick(runner, idle, 60);
  tick(runner, walk, 60);
  assert.equal(runner.stamina, max, 'idle or walking drained stamina');

  tick(runner, sprint, 120);
  tick(fastFrames, sprint, 240, 1/120);
  assert(Math.abs(runner.stamina - 75) < 1e-8 && runner.running);
  assert.equal(runner.stamina, fastFrames.stamina, 'stamina drain depends on frame rate');
  tick(runner, sprint, 360);
  assert.equal(runner.stamina, 0);
  assert(runner.exhausted && !runner.running);
  tick(runner, sprint, 108);
  assert(runner.exhausted && !runner.running);
  assert(Math.abs(Math.hypot(runner.vel.x, runner.vel.z) - PLAYER.walk) < 1e-7);
  tick(runner, sprint, 15);
  assert(runner.running && !runner.exhausted);
  const remaining = runner.stamina;
  tick(runner, walk, 30);
  assert.equal(runner.stamina, remaining, 'recovery started before its delay');
  tick(runner, walk, 300);
  assert.equal(runner.stamina, max, 'walking did not restore full stamina');

  clear();
  box(1, 0, 3, .3, 40);
  const blocked = player();
  tick(blocked, walk, 60);
  tick(blocked, sprint, 120);
  assert.equal(blocked.stamina, max, 'pushing straight into a wall drained stamina');

  clear();
  const jumper = player(0, 0, 3);
  tick(jumper, sprint, 12);
  assert(!jumper.onGround && jumper.stamina === max, 'airborne movement drained stamina');

  terrain = () => -3;
  water = () => 0;
  const swimmer = player(0, 0, -3);
  tick(swimmer, input(), 120);
  tick(swimmer, sprint, 120);
  assert(swimmer.swimming && swimmer.stamina === max && swimmer.vel.x > 3.5, 'swimming boost uses sprint stamina');
  swimmer.setMode('fly');
  tick(swimmer, {...sprint, vertical: () => 0}, 60);
  assert.equal(swimmer.stamina, max, 'flight boost drained stamina');
  console.log('PASS: sprint drain, fixed ticks, exhaustion, recovery, wall contact, airborne movement, swimming and flight');
}

{
  function traverseFixture({height=1.1,depth=1.5,yaw=0,climbable=true,ceiling=false}={}){
    clear();
    const nx=Math.sin(yaw),nz=Math.cos(yaw);
    const solid=addBox({cx:0,cz:0,cy:height/2,hy:height/2,hx:2,hz:depth/2,yaw,climbable});
    if(ceiling)addBox({cx:0,cz:0,cy:height+1.6,hy:.10,hx:2,hz:depth/2,yaw});
    const p=player(nx*(depth/2+.41),nz*(depth/2+.41));
    p.yaw=yaw;
    const move=input(0,1);move.jump=true;
    tick(p,move);
    return {p,move,solid,nx,nz};
  }
  for(const height of [.50,1.08,1.70]){
    const {p,move,solid,nx,nz}=traverseFixture({height,yaw:.43});
    assert.equal(p.traversal?.kind,'mantle');
    const hold=p.traversal.hands.map(h=>h.point.clone());
    assert(hold.every(h=>Math.abs(h.x*nx+h.z*nz-solid.hz)<1e-8&&Math.abs(h.y-height)<1e-8));
    for(let k=0;k<110&&p.traversal;k++){
      tick(p,move);
      assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'mantle penetrated a solid');
      assert(!playerContacts(p.renderPos.x,p.renderPos.z,p.renderPos.y).length,'mantle presentation penetrated a solid');
    }
    assert(p.onGround&&!p.traversal&&Math.abs(p.pos.y-height)<1e-8,'did not finish on top');
  }

  const tall=traverseFixture({height:3.4,yaw:.61});
  assert.equal(tall.p.traversal?.kind,'latch');
  let climbs=0,last=null;
  for(let k=0;k<450&&tall.p.traversal;k++){
    tick(tall.p,tall.move);
    assert(!playerContacts(tall.p.pos.x,tall.p.pos.z,tall.p.pos.y).length);
    const action=tall.p.traversal;
    if(action?.kind==='climb'&&last!==action){
      assert.equal(action.hands[1-action.moving],last.hands[1-action.moving],'support hand slides');
      assert.equal(action.feet[action.moving],last.feet[action.moving],'support foot slides');
      assert(action.hands.every(h=>Math.abs(h.point.x*tall.nx+h.point.z*tall.nz-tall.solid.hz)<1e-8));
      climbs++;
    }
    last=action;
  }
  assert(climbs>=5&&tall.p.onGround&&Math.abs(tall.p.pos.y-3.4)<1e-8);
  assert(tall.p.stamina<100);

  const dangling=traverseFixture({height:12});
  tick(dangling.p,input(),32);
  const hang=dangling.p.pos.clone();
  tick(dangling.p,input(),45);
  assert(dangling.p.pos.distanceTo(hang)<1e-8,'neutral input should hang');
  const boost=input();boost.jump=true;
  const stamina=dangling.p.stamina;
  tick(dangling.p,boost);
  assert(dangling.p.traversal?.boost&&dangling.p.traversal.to.y>=hang.y+.40,'neutral jump did not boost upward');
  tick(dangling.p,boost,30);
  assert(dangling.p.pos.y>=hang.y+.40&&dangling.p.stamina<stamina-8,'boost did not advance and spend stamina');
  const release=input(0,-1);tick(dangling.p,release);
  assert.equal(dangling.p.traversal,null);
  assert(dangling.p.vel.z>0);
  const exhausted=traverseFixture({height:12});
  exhausted.p.stamina=.5;
  tick(exhausted.p,exhausted.move,5);
  assert(exhausted.p.exhausted&&!exhausted.p.traversal,'exhaustion must release the wall');

  for(const options of [{depth:.26},{height:1.35,ceiling:true},{climbable:false}]){
    const blocked=traverseFixture(options);
    assert.equal(blocked.p.traversal,null,'invalid support or ceiling accepted');
    assert(blocked.p.vel.y>0,'ordinary jump was lost');
  }

  for(const grade of [1.32,2.2]){
    clear();terrain=x=>Math.min(3.1,Math.max(0,x*grade));p=player(-.04);
    const uphill=input(1,0);uphill.jump=true;tick(p,uphill);
    assert(p.traversal?.kind==='latch'&&p.traversal.tilt>0);
    let finished=false;
    for(let k=0;k<480&&p.traversal;k++){
      tick(p,uphill);
      assert(p.pos.y>=terrain(p.pos.x)-.002);
      if(p.traversal?.kind==='climb')assert(p.traversal.hands.every(h=>Math.abs(h.point.y-terrain(h.point.x))<1e-5));
      finished||=p.traversal?.kind==='crest';
    }
    assert(finished&&p.onGround&&Math.abs(p.pos.y-3.1)<1e-5,'steep heightfield did not reach its crest at grade '+grade);
  }
  console.log('PASS traversal: lip height, rotated wall anchors, planted supports, exhaustion/drop, headroom and steep terrain crest');
}

{
  // Steep ground (>50 deg) is never standing ground: no free hop-climbing,
  // no walking glued down a cliff, and a body on it slides off.
  for(const grade of [1.3,2.5,4]){
    clear();terrain=x=>x>0?x*grade:0;
    for(const tired of [true,false]){
      const p=player(-.3),hop=input(1,0);let peak=0;
      for(let k=0;k<600;k++){
        if(tired){p.stamina=0;p.exhausted=true;}
        if(p.onGround)hop.jump=true;
        tick(p,hop);
        if(!p.traversal)peak=Math.max(peak,p.pos.y);
        else assert(!tired,'exhausted body grabbed a steep face');
      }
      if(tired)assert(peak<1.2,'jump-hopped up a steep slope at grade '+grade);
    }
  }
  for(const grade of [1.3,4]){
    clear();terrain=x=>x>0?-x*grade:0;const p=player(-.3);let air=0;
    for(let k=0;k<40;k++){tick(p,input(1,0));if(p.pos.x>.2&&!p.onGround)air++;}
    assert(air>0&&p.pos.y<-1,'walked glued down a cliff at grade '+grade);
  }
  clear();terrain=x=>x>0?-x*.9:0;let p=player(-.3);
  for(let k=0;k<60;k++){tick(p,input(1,0));assert(p.onGround,'walkable descent left the ground');}
  clear();terrain=x=>Math.max(0,(x+6)*2);p=player(-2,0,8);
  const still=input();still.jump=true;tick(p,still,90);
  assert(p.pos.x<-4.5&&p.pos.y<3&&p.vel.y<=0,'standing on a steep face did not slide');
  assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length);
  console.log('PASS steep ground: no hop climbing, cliff edges fall, steep faces slide, gentle descents stay grounded');
}

{
  // A house: solid walls without an explicit climbable flag, a pitched roof
  // that is ground over the walls and a 0.7 m eave overhang around them.
  const wallTop=5,w=6,d=5,rh=2.75,half=d/2+.7;
  const roofAt=z=>wallTop-.25+(rh+.25)*(1-Math.abs(z)/half);
  const house=()=>{
    clear();
    addBox({cx:0,cz:0,cy:wallTop/2,hy:wallTop/2,hx:w/2,hz:d/2,walk:false});
    addRoof({shape:'gable',gable:true,cx:0,cz:0,yaw:0,hx:w/2,hz:d/2,ox:w/2+.7,oz:half,base:wallTop-.25,rise:rh+.25,half,acrossX:false});
  };
  const clean=p=>!playerContacts(p.x,p.z,p.y).length&&!roofSlabHit(p.x,p.z,p.y);
  const climb=(p,move,frames=1500)=>{
    let pull=null;
    for(let k=0;k<frames&&p.traversal!==null||k===0;k++){
      tick(p,move);
      assert(clean(p.pos),'climb passed through the wall or the eave');
      assert(clean(p.renderPos),'climb presentation passed through the wall or the eave');
      if(p.traversal?.pull)pull??=p.traversal;
    }
    return pull;
  };
  house();
  let p=player(0,d/2+.41),move=input(0,1);move.jump=true;tick(p,move);
  assert.equal(p.traversal?.kind,'latch','building wall was not climbable');
  let pull=climb(p,move);
  assert(pull,'no pull-over at the eave');
  for(const h of pull.hands){
    assert(h.point.z>d/2+.6&&h.point.z<half,'palms are not at the eave edge');
    assert(Math.abs(h.point.y-roofAt(h.point.z))<1e-6,'palms are not on the eave surface');
  }
  assert(p.onGround&&Math.abs(p.pos.y-roofAt(p.pos.z))<1e-6,'did not stand on the roof after the pull-over');
  assert(p.stamina>0&&p.stamina<100,'house wall drained no stamina or all of it');
  for(let k=0;k<90;k++){tick(p,input(0,1));assert(p.onGround&&Math.abs(p.pos.y-roofAt(p.pos.z))<1e-6,'roof walk left the surface');}
  // Walking down onto the eave and off its visible edge.
  let fell=null;
  for(let k=0;k<200&&fell===null;k++){tick(p,input(0,-1));if(!p.onGround)fell=p.pos.z;}
  assert(fell>d/2+.55&&fell<half+.05,'left the roof away from the eave edge: '+fell);

  // Gable end: up the gable triangle and over the rake.
  house();
  p=player(w/2+.41,0);p.yaw=Math.PI/2;move=input(0,1);move.jump=true;tick(p,move);
  assert.equal(p.traversal?.kind,'latch');
  pull=climb(p,move);
  assert(pull&&p.onGround&&Math.abs(p.pos.y-roofAt(p.pos.z))<1e-6,'gable end did not finish on the roof');

  // Sideways along a face, stopping at its edge.
  clear();addBox({cx:0,cz:0,cy:4,hy:4,hx:2,hz:1,walk:false});
  p=player(0,1.41);move=input(0,1);move.jump=true;tick(p,move,120);tick(p,input(),40);
  const y0=p.pos.y,side=input(1,0);
  for(let k=0;k<400;k++){p.stamina=100;tick(p,side);assert(clean(p.pos));}
  assert(p.traversal&&Math.abs(p.pos.y-y0)<1e-6&&p.pos.x>1.4&&p.pos.x<2,'sideways climb did not hold height or stop at the edge');
  assert(p.traversal.hands.every(h=>Math.abs(h.point.z-1)<1e-8&&h.point.x<=2+1e-8),'sideways palms left the face');

  // Same wall, different collider subdivisions and heights.
  for(const dir of [-1,1])for(const diagonal of [false,true]){
    const run=(split,gap=0,blocked=false)=>{
      clear();
      if(!split)addBox({cx:0,cz:0,cy:6,hy:6,hx:5,hz:1,walk:false});
      else{
        addBox({cx:0,cz:0,cy:6,hy:6,hx:1,hz:1,walk:false});
        for(let n=0;n<10;n++){
          const h=12+n*.2;
          addBox({cx:dir*(1.2+n*.4+gap),cz:0,cy:h/2,hy:h/2,hx:.2,hz:1,walk:false,climbable:!blocked});
        }
      }
      const q=player(0,1.41),grab=input(0,1);grab.jump=true;
      tick(q,grab,120);tick(q,input(),40);
      const start=q.pos.clone();let prior=q.traversal;
      for(let k=0;k<240;k++){
        q.stamina=100;tick(q,input(dir,diagonal?1:0));assert(clean(q.pos),'split wall penetration');
        const a=q.traversal;
        if(a!==prior&&a?.kind==='climb'&&prior){
          assert(a.hands[1-a.moving]===prior.hands[1-a.moving],'seam moved planted hand');
          assert(a.feet[a.moving]===prior.feet[a.moving],'seam moved planted foot');
          assert(a.hands.every(h=>Math.abs(h.point.z-1)<1e-7),'seam hand off plane');
        }
        prior=a;
      }
      return {x:dir*(q.pos.x-start.x),y:q.pos.y-start.y};
    };
    const single=run(false),split=run(true);
    assert(split.x>1.5&&Math.abs(single.x-split.x)<.35,'split wall stopped at seam '+JSON.stringify({dir,diagonal,single,split}));
    assert(Math.abs(single.y-split.y)<.35,'split wall changed climb height');
    if(!diagonal){
      assert(run(true,.15).x<1.2,'crossed a real gap');
      assert(run(true,0,true).x<1.2,'crossed nonclimbable neighbor');
    }
  }

  // A diagonal stick command must produce a single rising lateral contact step.
  for(const dir of [-1,1]){
    clear();addBox({cx:0,cz:0,cy:5,hy:5,hx:5,hz:1,walk:false});
    p=player(0,1.41);move=input(0,1);move.jump=true;tick(p,move,120);tick(p,input(),40);
    const start=p.pos.clone(),diagonal=input(dir,1);
    let seen=false,prior=p.traversal;
    for(let k=0;k<120;k++){
      tick(p,diagonal);assert(clean(p.pos),'diagonal penetrated wall');
      const a=p.traversal;
      if(a!==prior&&a?.kind==='climb'&&prior){
        assert(a.hands[1-a.moving]===prior.hands[1-a.moving],'diagonal changed planted hand');
        assert(a.feet[a.moving]===prior.feet[a.moving],'diagonal changed planted foot');
        seen||=dir*(a.to.x-a.from.x)>.05&&a.to.y-a.from.y>.05;
      }
      prior=a;
    }
    assert(seen&&dir*(p.pos.x-start.x)>.5&&p.pos.y-start.y>.5,'diagonal did not move on both axes');
  }

  // Airborne press against a wall grabs it.
  clear();
  addBox({cx:0,cz:0,cy:5,hy:5,hx:3,hz:2.5,walk:false});
  const air=player(0,2.5+.45,1.2);air.vel.y=-2;air.onGround=false;
  const grab=input(0,1);grab.jump=true;tick(air,grab);
  assert.equal(air.traversal?.kind,'latch','airborne press against a wall did not grab');

  // Awning: free to walk under, grabbed from a jump and stood on.
  clear();
  addBox({cx:0,cz:-2,cy:4,hy:4,hx:4,hz:2,walk:false});
  addRoof({shape:'shed',cx:0,cz:1,yaw:0,ox:2.5,oz:1,z0:-1,z1:1,base:3.3,rise:-.7,thick:.08});
  p=player(0,3.5);tick(p,input(0,1),90);
  assert(p.onGround&&p.pos.y===0&&p.pos.z<.4,'walking under an awning was blocked');
  p=player(0,3);move=input(0,1);move.jump=true;tick(p,move);
  const reach=input(0,1);
  for(let k=0;k<36&&!p.traversal;k++)tick(p,reach);
  assert(p.traversal?.pull,'awning edge was not grabbed from the air with a single jump press');
  for(let k=0;k<200&&p.traversal;k++){tick(p,reach);assert(clean(p.pos));}
  assert(p.onGround&&Math.abs(p.pos.y-(3.3-.7*(p.pos.z-1+1)/2))<1e-6,'did not stand on the awning');

  // A balcony slab blocks the face below it; nothing passes through.
  clear();
  addBox({cx:0,cz:0,cy:4,hy:4,hx:3,hz:1,walk:false});
  addBox({cx:0,cz:1.7,cy:3.525,hy:.125,hx:1.5,hz:.7,walk:true});
  addBox({cx:0,cz:2.35,cy:4.1,hy:.45,hx:1.5,hz:.06,walk:false});
  p=player(0,1.41,0);move=input(0,1);move.jump=true;tick(p,move);
  for(let k=0;k<500;k++){p.stamina=100;tick(p,move);assert(clean(p.pos));}
  assert(p.traversal&&p.pos.y+PLAYER.body<=3.4+1e-6,'climbed through a balcony');
  console.log('PASS building climb: walls, eave and rake pull-over, roof/eave walking, sideways climb, airborne grab, awning ledge, balcony stop');
}

{
  // Cylinders: explicit opt-out; a tapering tower in stacked segments with a
  // gallery ring, and a boulder that is pulled up onto, never climbed.
  clear();
  addCyl({x:0,z:0,r:1,y0:0,y1:6,climbable:false});
  let p=player(0,1.41),move=input(0,1);move.jump=true;tick(p,move);
  assert.equal(p.traversal,null,'non-opted cylinder proxy was climbed');
  clear();
  for(let k=0;k<5;k++)addCyl({x:0,z:0,r:3.3-.16*k,y0:k*4,y1:4+k*4,climbable:true});
  addCyl({x:0,z:0,r:3.5,y0:20,y1:20.5,climbable:true});
  addCyl({x:0,z:0,r:1.8,y0:20.5,y1:23,climbable:false});
  p=player(0,3.3+.41);move=input(0,1);move.jump=true;tick(p,move);
  assert.equal(p.traversal?.kind,'latch');
  const faces=new Set();let pull=null;
  for(let k=0;k<4000&&p.traversal;k++){
    p.stamina=100;tick(p,move);
    assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'tower climb penetrated a segment');
    const a=p.traversal;
    if(a?.kind==='climb'){
      faces.add(a.surface.box);
      for(const h of a.hands){const r=Math.hypot(h.point.x,h.point.z);assert([3.3,3.14,2.98,2.82,2.66].some(q=>Math.abs(q-r)<1e-6),'palm off the segment face');}
    }
    if(a?.pull)pull??=a;
  }
  assert(faces.size===5&&pull&&p.onGround&&Math.abs(p.pos.y-20.5)<1e-6,'tower did not hand off segments and pull onto the gallery');
  clear();
  addCyl({x:0,z:0,r:1.6,y0:-1,y1:1.1,climbable:true,mantleOnly:true,lipInset:.56});
  p=player(0,1.6+.41);move=input(0,1);move.jump=true;tick(p,move);
  assert.equal(p.traversal?.kind,'mantle');
  assert(p.traversal.hands.every(h=>Math.abs(Math.hypot(h.point.x,h.point.z)-1.04)<.01),'boulder palms not on its crown');
  tick(p,move,120);
  assert(p.onGround&&Math.abs(p.pos.y-1.1)<1e-6);
  clear();
  addCyl({x:0,z:0,r:3.2,y0:-1,y1:2.4,climbable:true,mantleOnly:true});
  p=player(0,3.2+.41);move=input(0,1);move.jump=true;tick(p,move);
  assert(p.traversal===null&&p.vel.y>0,'tall boulder was wall-climbed');
  console.log('PASS cylinders: opt-in, segment hand-off, gallery pull-over, boulder pull-up only');
}

clear();p=player(0,0,-.1);tick(p,input(),120);assert(p.onGround&&Math.abs(p.pos.y)<1e-6,'feet below terrain must recover instead of falling forever');
clear();box(0,0,2,2,2,0,false);p=player();assert(Math.abs(p.pos.y)<.01&&!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'spawn inside a nonwalkable building must find a nearby valid position, not its roof');
clear();box(.05,0,2,.016,2,0,false);assert(env.maktwoWorldRay({x:0,y:1,z:0},{x:1,y:0,z:0},1)<.06,'camera ray missed thin wall');
clear();box(2,0,1.07,2,2,1.03,false);assert(env.maktwoWorldRay({x:2,y:2,z:0},{x:0,y:-1,z:0},1.5)<.95,'camera ray missed thin deck');
clear();box(1,0,2,.3,10);const grazing=env.maktwoWorldRay({x:0,y:1,z:0},{x:0,y:0,z:-1},3);assert(grazing===3,'parallel clear ray falsely blocked');
clear();stairs=(x,z,m,e)=>x>=.01&&x<1?.3:null;p=player();for(let j=0;j<12;j++){tick(p,input(1,0));assert(p.renderPos.y>=env.playerTerrain(p.renderPos.x,p.renderPos.z)-.002,'presentation interpolates through a tread');}
clear();terrain=x=>x<0?0:.2;p=player(-.01);for(let j=0;j<12;j++){tick(p,input(1,0));assert(p.pos.y>=terrain(p.pos.x)-.002,'physics went beneath terrain');}
console.log('PASS terrain recovery, safe spawn, thin-wall/deck ray and presentation floor');

{
  // Real Kael geometry regression: visual stone planters, balconies and rails
  // must use the same registered solid shapes as the player's contact solver.
  const section=(start,end)=>{
    const a=game.indexOf(start),b=game.indexOf(end,a);
    assert(a>=0&&b>a,'Kael collision fixture section missing: '+start);
    return game.slice(a,b);
  };
  const added=[],palette=new Proxy({},{get:()=>0});
  const roofs=[];
  const build=new Function('addBox','terraceAt','C','PAT','icosa','WALL','addRoof',
    section('var box2 =','var off2 =')+
    section('function buildScenicWings(','function buildKaelGardens(')+
    section('function buildKaelGardens(','function buildStairs(')+
    'return {buildScenicWings,buildKaelGardens}');
  const {buildKaelGardens,buildScenicWings}=build(
    collider=>added.push(collider),()=>({y:24}),palette,palette,()=>{},2.6,roof=>roofs.push(roof));
  const drawn=()=>({boxes:[],box(...args){this.boxes.push(args);},arch(){},quad(){},cone(){}});
  const registered=(box,walk=false)=>added.some(c=>
    Math.abs(c.cx-box[0])<1e-6&&Math.abs(c.cy-(box[1]+box[4]/2))<1e-6&&
    Math.abs(c.cz-box[2])<1e-6&&Math.abs(c.hx-box[3]/2)<1e-6&&
    Math.abs(c.hy-box[4]/2)<1e-6&&Math.abs(c.hz-box[5]/2)<1e-6&&c.walk===walk);
  const gardens=drawn();buildKaelGardens(gardens,()=>.5);
  assert.equal(gardens.boxes.length,16,'Garden fixture changed');
  assert(gardens.boxes.every(b=>registered(b)),'A visible stone garden bed has no collision');
  const scenery=drawn();buildScenicWings(scenery,()=>.5);
  const decks=scenery.boxes.filter(b=>b[4]===.7&&b[5]===3.9);
  const rails=scenery.boxes.filter(b=>b[3]===.45&&b[4]===1.2&&b[5]===.45);
  const bases=scenery.boxes.filter(b=>b[4]===1.2&&b[3]>7&&b[5]>7);
  assert.equal(decks.length,4);assert.equal(rails.length,16);assert.equal(bases.length,3);
  assert(decks.every(b=>registered(b,true)),'A balcony deck lacks walkable support');
  assert(rails.every(b=>registered(b)),'A balcony rail can be walked through');
  assert(bases.every(b=>registered(b,true)),'A lookout base lacks solid support');
  assert.equal(roofs.filter(r=>r.shape==='cone').length,3,'A lookout cone cap is not standing surface');
  console.log('PASS: Kael planter, balcony, railing and lookout geometry has matching colliders');
}

{
  // All authored Kael flights, including perpendicular side alleys and landings.
  const tr=read('src/world/terrain-runtime.part.js');
  const {STAIRS,v0,v1}=new Function(part(tr,'var S =','var P =')+
    part(tr,'var WALL =','var S =')+
    part(tr,'var STAIR_V =','function stairSurface')+
    'return {STAIRS,v0:STAIR_MIN_V,v1:STAIR_MAX_V};')();
  const palette=new Proxy({},{get:()=>0});
  let faces=0,rails=0;
  const eq=(a,b)=>Math.abs(a-b)<1e-6;
  for(const s of STAIRS){
    clear();
    const [nx,nz]=s.n,L=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]);
    const ux=(s.b[0]-s.a[0])/L,uz=(s.b[1]-s.a[1])/L;
    const uv=p=>[(p[0]-s.a[0])*ux+(p[2]-s.a[1])*uz,(p[0]-s.a[0])*nx+(p[2]-s.a[1])*nz];
    const point=(u,v)=>[s.a[0]+ux*u+nx*v,s.a[1]+uz*u+nz*v];
    const quads=[],boxes=[];
    new Function('STAIRS','STAIR_MIN_V','STAIR_MAX_V','groundNoStair','C','PAT','addBox','G',
      part(game,'var box2 =','var off2 =')+
      part(game,'function buildStairs(','var ROOFS =')+'buildStairs(G);'
    )([s],v0,v1,()=>s.y0-8,palette,palette,addBox,{quad(...a){quads.push(a.slice(0,4));},box(...a){boxes.push(a);}});
    const fascia=quads.filter(q=>q.every(p=>eq(uv(p)[1],v1))&&!eq(q[0][1],q[1][1])&&eq(q[1][1],q[2][1]));
    assert.equal(fascia.length,Math.max(1,Math.ceil(Math.abs(s.y1-s.y0)/.3)));
    for(const q of fascia){
      const lo=q[0][1],hi=q[1][1],u=(uv(q[0])[0]+uv(q[3])[0])/2;
      const [x,z]=point(u,v1-.02);
      assert(all.some(o=>eq(o.cx,x)&&eq(o.cz,z)&&eq(o.bot,lo)&&eq(o.top,hi)&&eq(o.hx,Math.abs(uv(q[3])[0]-uv(q[0])[0])/2)&&eq(o.hz,.02)&&!o.walk),'Rendered stair side missing exact solid');
      faces++;
    }
    for(const [x,y,z,w,h,d,yaw] of boxes){
      assert(all.some(o=>eq(o.cx,x)&&eq(o.cz,z)&&eq(o.bot,y)&&eq(o.top,y+h)&&eq(o.hx,w/2)&&eq(o.hz,d/2)&&eq(o.yaw,yaw)&&!o.walk),'Rendered stair box differs from solid');
      if(eq(d,.45))rails++;
    }
    const q=fascia[Math.floor(fascia.length/2)],u=(uv(q[0])[0]+uv(q[3])[0])/2;
    const y=q[1][1]-.8,[x,z]=point(u,v1+1);
    terrain=()=>y;p=player(x,z,y);
    assert(env.maktwoWorldRay({x,y:y+.2,z},{x:-nx,y:0,z:-nz},2)<1.02,'Camera ray passed through stair side');
    for(let k=0;k<60;k++){
      tick(p,input(-nx,nz),1,k%3===0?1/30:1/60);
      assert(uv([p.pos.x,p.pos.y,p.pos.z])[1]>=v1+PLAYER.radius-.004,'Player crossed the visible stair side');
    }
  }
  assert(STAIRS.length>=13&&faces>500&&rails>100);
  console.log('PASS: '+STAIRS.length+' Kael flights/landings, '+faces+' fascia faces, '+rails+' parapets; side approach and camera ray');
}


// Grazing a rotated crate: using the far endpoint normal instead of
// the first blocked probe formerly stalled the player at its rounded corner.
for(const a of [3.04,4.64,6.24,1.44]){
  clear();
  addBox({cx:0,cz:0,cy:1,hy:1,hx:.5,hz:.5,yaw:.3,walk:false});
  const dx=Math.cos(a),dz=Math.sin(a),offset=-.7;
  const sx=-dx*2-dz*offset,sz=-dz*2+dx*offset;
  const walker=player(sx,sz),move=input(dx,-dz,true);
  for(let k=0;k<80;k++){
    tick(walker,move);
    assert(!playerContacts(walker.pos.x,walker.pos.z,walker.pos.y).length,'grazing penetrated crate');
    assert(Math.hypot(walker.vel.x,walker.vel.z)<=PLAYER.run+1e-6,'grazing injected speed');
  }
  const progress=(walker.pos.x-sx)*dx+(walker.pos.z-sz)*dz;
  assert(progress>5,'grazing snagged a rounded corner: '+a+' progress '+progress);
  console.log('PASS corner grazing angle '+a+' progress '+progress.toFixed(3)+'m');
}

{
 const Input=new Function(game.slice(game.indexOf('var LOOK_SENSITIVITY ='),game.indexOf('var _n ='))+';return Input;')();
 const Follow=new Function('followYawRate','framingYawRate','yawToward',game.slice(game.indexOf('var MovementCameraFollow ='),game.indexOf('var CameraRig ='))+';return MovementCameraFollow;')(followYawRate,framingYawRate,yawToward);
 // The real Input default: keys move relative to the camera exactly like the stick.
 const keyboard=(...codes)=>Object.assign(Object.create(Input.prototype),{keys:new Set(codes),stick:{x:0,y:0},keyboardSteering:false,jumpQueued:false,dodgeQueued:false});
 clear();
 const forward=player(),back=player(),left=player(),right=player();
 tick(forward,keyboard('KeyW'),60);tick(back,keyboard('KeyS'),60);tick(left,keyboard('KeyA'),60);tick(right,keyboard('KeyD'),60);
 assert(forward.pos.z<-2&&Math.abs(forward.pos.x)<1e-8&&forward.yaw===0);
 assert(back.pos.z>2&&Math.abs(back.pos.x)<1e-8&&back.yaw===0);
 assert(left.pos.x<-2&&Math.abs(left.pos.z)<1e-8&&left.yaw===0,'A must strafe, not turn');
 assert(right.pos.x>2&&Math.abs(right.pos.z)<1e-8&&right.yaw===0,'D must strafe, not turn');
 const stick=keyboard();stick.stick.x=1;const mobile=player();tick(mobile,stick,60);
 assert(mobile.pos.distanceTo(right.pos)<1e-8,'keys and stick must share one movement rule');
 const cancelled=player();tick(cancelled,keyboard('KeyW','KeyS','KeyA','KeyD'),60);
 assert.equal(cancelled.yaw,0);assert.equal(cancelled.pos.length(),0);
 // Water keeps the land rule.
 clear();terrain=()=>-3;water=()=>0;
 const swimmer=player(0,0,-3);tick(swimmer,keyboard(),120);assert(swimmer.swimming,'deep water must swim');
 const swimX=swimmer.pos.x;tick(swimmer,keyboard('KeyD'),60);
 assert(swimmer.swimming&&swimmer.pos.x>swimX+1&&Math.abs(swimmer.pos.z)<1e-6&&swimmer.yaw===0,'D must strafe in water too');
 clear();
 const step=(p,i,f,dt=1/60,manual=false)=>{f.prepare(p,i,manual,true);tick(p,i,1,dt);f.update(dt,p);};
 // Strafing: the orbit eases behind the travel direction without bending the held path.
 for(const fps of [30,60,120]){
  const strafer=player(),sf=new Follow(),strafe=keyboard('KeyD');let maxStep=0;
  for(let k=0;k<fps*4;k++){const old=strafer.yaw;step(strafer,strafe,sf,1/fps);maxStep=Math.max(maxStep,Math.abs(strafer.yaw-old));}
  assert(strafer.yaw< -1.2&&strafer.yaw> -Math.PI/2-.05,'orbit did not settle behind the strafe at '+fps+' fps: '+strafer.yaw);
  assert(maxStep<=1.2/fps+1e-9,'orbit snapped');
  assert(Math.abs(strafer.pos.z)<1e-6,'orbit bent the held movement');
 }
 const straight=player(),stf=new Follow();for(let k=0;k<120;k++)step(straight,keyboard('KeyW'),stf);
 assert.equal(straight.yaw,0,'straight running must not turn the orbit');
 // A sustained retreat recenters slowly; a short one keeps the view.
 const retreat=player(),rf=new Follow();for(let k=0;k<20;k++)step(retreat,keyboard('KeyS'),rf);
 assert(Math.abs(retreat.yaw)<.15,'short backstep spun the camera');
 for(let k=0;k<360;k++)step(retreat,keyboard('KeyS'),rf);
 assert(Math.abs(Math.atan2(Math.sin(retreat.yaw-Math.PI),Math.cos(retreat.yaw-Math.PI)))<.35,'sustained retreat did not recenter '+retreat.yaw+' '+JSON.stringify(retreat.pos)+' '+retreat.moveBasisYaw);
 // Manual look suspends assistance during the drag and briefly after it.
 const manual=player(),mf=new Follow(),strafe=keyboard('KeyD');
 for(let k=0;k<90;k++)step(manual,strafe,mf,1/60,true);
 assert.equal(manual.yaw,0,'manual look was overridden');
 for(let k=0;k<60;k++)step(manual,strafe,mf);
 assert.equal(manual.yaw,0,'assistance resumed immediately after a manual look');
 for(let k=0;k<120;k++)step(manual,strafe,mf);
 assert(manual.yaw<0,'assistance did not resume after the look hold');
 const off=player(),of=new Follow();for(let k=0;k<90;k++){of.prepare(off,strafe,false,false);tick(off,strafe);}
 assert(off.yaw===0&&off.moveBasisYaw===null,'disabled assistance changed the camera');
 // Dodge: one tap moves a fixed distance (backward without input), spends stamina, has an early evade window.
 // A fresh teleport discards earlier input, so settle one tick first.
 const fresh=()=>{const p=player();tick(p,keyboard(),1);return p;};
 const dodger=fresh(),tap=keyboard();tap.dodgeQueued=true;
 const before=dodger.stamina;tick(dodger,tap,1);
 assert(dodger.dodge&&dodger.evading(),'dodge did not start');
 assert(Math.abs(before-dodger.stamina-DODGE.stamina)<.5,'dodge stamina cost '+(before-dodger.stamina));
 tick(dodger,keyboard(),60);
 assert(!dodger.dodge&&!dodger.evading(),'dodge did not end');
 assert(Math.abs(dodger.pos.z-DODGE.distance)<.12&&Math.abs(dodger.pos.x)<1e-6,'backward dodge distance '+JSON.stringify(dodger.pos));
 const sideDodge=fresh(),sideTap=keyboard('KeyA');sideTap.dodgeQueued=true;tick(sideDodge,sideTap,1);tick(sideDodge,keyboard(),40);
 assert(sideDodge.pos.x< -DODGE.distance+.12&&Math.abs(sideDodge.pos.z)<1e-6,'dodge ignored the held direction');
 const tired=fresh();tired.stamina=2;const tiredTap=keyboard();tiredTap.dodgeQueued=true;tick(tired,tiredTap,1);
 assert(!tired.dodge&&tired.pos.length()===0,'dodge without stamina');
 const locked=fresh(),lockedTap=keyboard();lockedTap.dodgeQueued=true;locked.advance(1/60,lockedTap,[],true);
 assert(!locked.dodge,'dodge started during an action lock');
 const stale=fresh(),staleTap=keyboard();staleTap.dodgeQueued=performance.now()-50;stale.teleport(0,0,0,0);tick(stale,staleTap,5);assert(!stale.dodge&&stale.pos.length()===0,'a dodge pressed before a teleport ran after it');
 const after=fresh(),afterTap=keyboard();after.teleport(0,0,0,0);afterTap.dodgeQueued=performance.now()+1;tick(after,afterTap,1);assert(after.dodge,'a dodge pressed after a teleport was dropped');
 tick(locked,keyboard(),5);assert(locked.dodge,'buffered dodge did not run after the lock');
 clear();box(1,0,2,.3,4);const walled=fresh(),wallTap=keyboard('KeyD');wallTap.dodgeQueued=true;tick(walled,wallTap,1);tick(walled,keyboard(),40);
 assert(!playerContacts(walled.pos.x,walled.pos.z,walled.pos.y).length&&walled.pos.x<.86,'dodge passed through a wall');
 console.log('PASS: camera-relative keys on land and water, stick parity, cancellation, strafe follow 30/60/120fps, straight hold, retreat recenter, manual hold, disabled, dodge distance, direction, stamina, lock buffer and wall');
}

{
  // Actual lab dimensions, including split side faces and the lower terrain adapter.
  for(const side of [-1,1])for(const i of [7,8,9,10,11])for(const offset of [-.20,0,.20]){
    clear();
    for(let k=0;k<12;k++)box(0,(k+.5)*.55,(k+1)*.22,4,.55);
    box(0,8.6,2.64,4,4);
    stairs=(x,z)=>Math.abs(x)<=2&&z>=0&&z<=6.6?Math.min(12,Math.floor(z/.55)+1)*.22:null;
    const p=player(side*2.41,(i+.5)*.55+offset,0);p.yaw=side*Math.PI/2;
    const move=input(0,1);move.jump=true;let landed=false;
    for(let k=0;k<500;k++){
      p.stamina=100;tick(p,move);
      assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'split tread top-out penetration');
      if(p.onGround&&p.pos.y>1.5){landed=true;break;}
    }
    assert(landed,'split tread top-out failed '+JSON.stringify({side,i,offset,pos:p.pos}));
  }
  console.log('PASS: 30 split stair side top-outs');
}

{
 const createSampler=Function(part(render,'function createRiverWaterSampler','function ribbon(')+'return createRiverWaterSampler;')();
 const geometry=(p,idx)=>({getAttribute:()=>({array:new Float32Array(p)}),index:{array:idx}});
 const base=geometry([0,4,0,8,6,0,2,5,4,10,7,4],[0,1,2,1,3,2]);
 const high=geometry([3,9,1,4,9,1,3,9,2],[0,1,2]);
 const surface=createSampler([base,high]);
 assert.equal(surface(-.01,0),null);assert.equal(surface(0,0),4);
 assert.equal(surface(2,4),5);assert.equal(surface(10,4),7);
 assert.equal(surface(0,4),null);assert.equal(surface(9,0),null);
 assert.equal(surface(3.2,1.2),9);assert.equal(surface(3.2,1.2),9);
 assert(Math.abs(surface(5,2)-5.5)<1e-9);
 assert.equal(createSampler([])(0,0),null);
 const acrossCell=createSampler([geometry([23,2,23,26,5,23,23,2,26],[0,1,2])]);
 assert.equal(acrossCell(24,24),3);assert.equal(acrossCell(26,26),null);
 console.log('PASS: river triangle height, edges, overlap and spatial cells');
}

{
  for(let repeat=0;repeat<20;repeat++){
    clear();terrain=()=>-3;water=()=>0;
    const p=player(0,0,-3);tick(p,input(),180);
    assert(p.swimming,'precondition swimming');
    p.moveBasisYaw=Math.PI/2;p.keyboardSteering=true;p.stepRise=.2;
    p.setMode('fly');
    assert(!p.swimming&&!p.onGround&&!p.traversal&&!p.slide,'flight retained previous action state');
    assert(p.moveBasisYaw===null&&!p.keyboardSteering&&p.stepRise===0,'flight retained input or step state');
    const flyY=p.pos.y;p.setMode('fly');assert.equal(p.pos.y,flyY,'same-mode call displaced actor');
    tick(p,{...input(0,1),vertical:()=>0},10);
    p.setMode('walk');
    assert(!p.swimming&&p.onGround&&!p.traversal,'walk transition retained flight state');
    clear();p.moveBasisYaw=Math.PI/2;p.keyboardSteering=true;p.stepRise=.2;
    p.teleport(0,0,0);
    assert(p.moveBasisYaw===null&&!p.keyboardSteering&&p.stepRise===0,'teleport retained previous input state');
    tick(p,input(0,1),30);
    assert(p.pos.z<-.5&&Math.abs(p.pos.x)<1e-8,'post-teleport movement used old heading');
  }
  console.log('PASS: 20 swim-flight-walk-teleport reset cycles');
}

{
 for(let repeat=0;repeat<20;repeat++){
  clear();terrain=(x,z)=>z< -1.5?-3:0;water=(x,z)=>z< -1.5&&z> -7?0:-100;
  box(0,0,3.4,4,1.5);
  const p=player(0,3.5,0),move=input(0,1),run=input(0,1,true);
  const check=()=>{assert([p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z,p.renderPos.x,p.renderPos.y,p.renderPos.z].every(Number.isFinite),'nonfinite transition');assert(Number(p.onGround)+Number(p.swimming)+Number(!!p.traversal)+Number(!!p.slide)<=1,'overlapping action state');assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'transition penetration');};
  const until=(i,limit,done,label)=>{for(let k=0;k<limit;k++){tick(p,i);check();if(done())return;}throw Error(label+' '+JSON.stringify({pos:p.pos,action:p.traversal?.kind,ground:p.onGround,swimming:p.swimming}));};
  tick(p,input(),3);tick(p,move,10);until(run,60,()=>p.pos.z<1.3,'run approach');
  move.jump=true;until(move,60,()=>p.traversal?.kind==='latch','grab');
  let climbed=false;until(move,450,()=>{climbed||=p.traversal?.kind==='climb';return p.onGround&&p.pos.y>3.39;},'mantle');
  assert(climbed,'climb absent');
  until(move,220,()=>p.swimming,'fall/swim');
  until(move,300,()=>!p.swimming&&p.onGround&&p.pos.z< -7,'swim/dry exit');
  until(move,40,()=>p.vel.z< -2,'walk after exit');
 }
 console.log('PASS: 20 continuous walk-run-grab-climb-mantle-fall-swim-exit-walk chains');
}

{
 // Both first-person displacement producers must use the same scene ray
 // as the third-person boom; legacy primitives alone miss lab meshes.
 const source=part(game,'var CameraRig =','var KEY =')+
  part(game,'function shiftCameraWithinWorld','var ViewModel =');
 let legacyCalls=0,meshCalls=0;
 const legacy=(_o,_d,l)=>{legacyCalls++;return l;};
 const mesh=()=>{meshCalls++;return .075;};
 const pose=()=>({extension:1,pull:0,recoil:0,arc:0,weight:1});
 const {CameraRig,shiftCameraWithinWorld,maktwoAttackCamera}=new Function('maktwoWorldRay','maktwoAttackPose','PLAYER','clamp2',source+'return {CameraRig,shiftCameraWithinWorld,maktwoAttackCamera}')(legacy,pose,PLAYER,(x,a,b)=>Math.max(a,Math.min(b,x)));
 const cam={position:new T.Vector3(),rotation:new T.Euler(),fov:65,updateProjectionMatrix(){}};
 shiftCameraWithinWorld(cam,0,0,-.2,mesh);
 assert(cam.position.lengthSq()===0&&meshCalls===1&&legacyCalls===0,'mesh ray ignored by camera shift');
 const actor=player(),rig=new CameraRig(cam);
 rig.update(1/60,actor,mesh);
 assert(cam.position.distanceTo(new T.Vector3(actor.pos.x,actor.pos.y+PLAYER.height,actor.pos.z))<1e-9&&meshCalls===2,'base rig ignored scene ray');
 const before=cam.position.clone();maktwoAttackCamera(cam,{},1,mesh);
 assert(cam.position.distanceTo(before)<1e-9&&meshCalls===3,'attack camera ignored scene ray');
 shiftCameraWithinWorld(cam,0,0,-.2);
 assert(legacyCalls===1&&Math.abs(cam.position.z-before.z+.2)<1e-9,'default production ray changed');
 console.log('PASS: scene ray parity for base eye displacement and attack offset');
}

{
  // Swimming must hand over directly when there is a reachable wall or lip.
  // Keep automatic bank exit and intentional tall-wall entry distinct.
  for(const height of [0,3.2])for(const angle of [0,.60,1.02]){
    clear();
    terrain=()=>-3;
    water=()=>0;
    box(2,0,height,2,16,-3);
    const p=player(0,0,-2);
    tick(p,input(),120);
    assert(p.swimming);
    const move=input(Math.cos(angle),Math.sin(angle));
    tick(p,move,50);
    if(height>0 || !p.traversal)move.jump=true;
    const stages=new Set(p.traversal?[p.traversal.kind]:[]);
    let fellBack=false;
    for(let frame=0;frame<780;frame++){
      tick(p,stages.has('latch')&&angle===1.02?input(1,0):move);
      if(p.traversal)stages.add(p.traversal.kind);
      assert(Number(p.onGround)+Number(p.swimming)+Number(Boolean(p.traversal))<=1);
      assert(!playerContacts(p.pos.x,p.pos.z,p.pos.y).length,'waterline capsule penetrated the wall');
      if(height>0&&p.pos.y>-.25&&!fellBack&&angle===.60){
        const away=input(-1,0);
        tick(p,away);
        assert(!p.traversal&&!p.renderTraversal&&!p.climbSide&&!p.climbBoostUntil);
        tick(p,input(),100);
        assert(p.swimming,'releasing into deep water did not return to swimming');
        fellBack=true;
        tick(p,move,30);
        move.jump=true;
      }
      if(p.onGround&&Math.abs(p.pos.y-height)<1e-6)break;
    }
    assert(p.onGround&&!p.swimming&&!p.traversal&&Math.abs(p.pos.y-height)<1e-6,
      'swim traversal failed '+JSON.stringify({height,angle,stages:[...stages],pos:p.pos}));
    if(height>0)assert(stages.has('latch')&&stages.has('climb'));
    assert(stages.has('mantle'));
  }
  clear();
  box(0,-1,5,4,2);
  const down=player(0,.4,2),grab=input(0,1);
  grab.jump=true;
  tick(down,grab);
  assert.equal(down.traversal?.kind,'latch');
  const descending=input(0,-.5);
  tick(down,descending,90);
  assert(down.traversal&&down.pos.y<1.4&&Math.abs(down.pos.x)<1e-6,'controlled descent blocked');
  const before=down.pos.clone();
  tick(down,input(.65,-.45),45);
  assert(down.traversal&&down.pos.y<before.y&&down.pos.x>before.x,'diagonal descent blocked');
  tick(down,input(0,-1));
  assert(!down.traversal&&!down.renderTraversal,'full backward input must release');
  // Explicit entry can acquire independent holds across a contiguous seam.
  function segmented(gap){
    clear();
    for(let j=-10;j<10;j++)box((j+.5)*(.16+gap),-1,4,.16,2);
    const p=player(0,.4);
    const move=input(0,1);
    move.jump=true;tick(p,move,8);
    return p;
  }
  const seam=segmented(0);
  assert.equal(seam.traversal?.kind,'latch','continuous segmented wall rejected');
  assert(Math.abs(seam.traversal.to.x)<.001,'seam latch displaced the root along the wall');
  tick(seam,input(0,1),100);
  assert(seam.traversal?.kind==='climb'&&seam.pos.y>.65,'climb lost its holds at a column seam');
  tick(seam,input(.8,.45),90);
  assert(seam.traversal&&seam.pos.x>.30,'climbing diagonally snagged on a column seam');
  assert(!segmented(.055).traversal,'latch accepted a face with missing holds');
  console.log('PASS: waterline grab, climb, drop/reswim, mantle and continuous wall seam entry');
}

{
  const source=part(game,'function traversalInclinedHandReach','function traversalBody');
  const select=new Function('traversalHold','COS_SLIDE',source+';return traversalContacts;');
  const canReach=new Function('COS_SLIDE',source+';return traversalInclinedHandReach;')(Math.cos(50*Math.PI/180));
  // Representative far, shallow upper facet from the measured boulder failure.
  // Tilt projection is valid on steep slopes, not as extra horizontal reach on a crest.
  const root={x:29.90616813172017,y:.66,z:4.005533271603911};
  const shallow={point:{x:28.79,y:1.8,z:4.24},normal:{x:.4006520144886585,y:.8822675782734163,z:.2471474936424422}};
  const surface={nx:1,nz:0};
  assert(!canReach(surface,root,shallow,.45804121711400636),'distant shallow crest accepted as an inclined handhold');
  assert(!canReach(surface,root,shallow,.45804121711400636,true),'retained shallow crest exceeds reach envelope');
  assert(canReach(surface,root,{...shallow,point:{x:29.16,y:1.8,z:4.24}},.45804121711400636),'near shallow crest rejected');
  
  for(const angle of [51,55,60,65,70,75,80,85,90])for(const yaw of [0,.7,1.57,2.8])for(const gap of [.368,.448,.528]){
    const tilt=(90-angle)*Math.PI/180,nx=Math.sin(yaw),nz=Math.cos(yaw);
    const surface={nx,nz,meshId:'incline'};
    const root={x:nx*gap,y:0,z:nz*gap};
    const hold=(surface,side,y)=>({point:{x:nz*side-nx*y*Math.tan(tilt),y,z:-nx*side-nz*y*Math.tan(tilt)},normal:{x:nx*Math.cos(tilt),y:Math.sin(tilt),z:nz*Math.cos(tilt)}});
    const contacts=select(hold,Math.cos(50*Math.PI/180))(surface,0,0,tilt,1,root);
    assert(contacts,'inclined stance rejected '+angle);
    for(const [i,h] of contacts.hands.entries()){
      const want=(i===0?1.36:1.58)*Math.cos(tilt);
      assert(Math.abs(h.point.y-want)<1e-8,'nominal reachable hold lowered '+angle);
    }
    if(tilt>1e-6){
      const lowOnly=(surface,side,y)=>y<.55?hold(surface,side,y):null;
      assert(!select(lowOnly,Math.cos(50*Math.PI/180))(surface,0,0,tilt,1,root),'waist-level fallback accepted '+angle);
    }
  }
  console.log('PASS inclined hand selection: 108 planar stances, low-only rejection');
}
{
  // One authoritative actor heading: motion, attack commitment, first-person coupling.
  clear();
  const wrapped=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const third=(x=0,y=0)=>Object.assign(input(x,y),{independentHeading:true});
  const actor=player();
  tick(actor,third(1,0),30);
  assert(Math.abs(wrapped(actor.heading+Math.PI/2))<1e-6,'heading did not follow motion');
  tick(actor,third(),60);
  assert(Math.abs(wrapped(actor.heading+Math.PI/2))<1e-6,'idle heading drifted');
  actor.faceToward(1.2);tick(actor,third(),60);
  assert.equal(actor.heading,1.2,'committed attack heading swung back');
  actor.facingYaw=0;actor.faceToward(.7);
  assert(actor.facingYaw===.7&&actor.heading===.7,'keyboard steering did not resume from committed heading');
  tick(actor,Object.assign(input(),{independentHeading:false}),1);
  assert.equal(actor.heading,actor.yaw,'first-person heading not coupled to view');
  actor.teleport(0,0,2.5);
  assert.equal(actor.heading,2.5,'teleport did not reset heading');
  console.log('PASS authoritative heading: motion, attack commit, keyboard resume, first-person coupling, teleport');
}
