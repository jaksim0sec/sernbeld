import {createResidentActivityCache,RESIDENT_ACTIVITY_KEY,RESIDENT_ACTIVITY_TTL,residentActivityStamp,captureResidentActivity,restoreResidentActivity,seedResidentActivity,distributedResidentDay,residentDestinationClear,pickResidentWanderPoint} from '../src/core/resident-activity.js';
import {readFileSync} from 'node:fs';
import {residentWalkSpeed,RESIDENT_WALK_SPEED} from '../src/core/npc-movement.js';
let checks=0;
const check=(v,label)=>{if(!v)throw Error(label);checks++};
const memory=new Map();let writes=0;
const store={getItem:k=>memory.get(k),setItem(k,v){writes++;memory.set(k,v)},removeItem:k=>memory.delete(k)};
const cache=createResidentActivityCache(()=>store),now=1700000000000;
const actor=()=>({x:0,y:0,z:0,yaw:0,wait:0,path:null,pi:0,hidden:false,entry:[8,'plaza','wander']});
const spot=[0,0],stamp=residentActivityStamp(actor().entry,spot);
const pointAt=(x,z,y=0)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<20&&Math.abs(z)<20?{x,y:0,z}:null;
const opts={stamp,spot,pointAt,queue(n,x,z){n.queued=[x,z]}};
const n=actor();n.x=3;n.path=[[2,0],[8,0]];n.pi=1;n.yaw=1;
const record=captureResidentActivity(n,stamp);
check(record.x===3&&record.target[0]===8&&!('path'in record),'compact progress');
check(cache.write('kael',1,{a:record},now),'write');
check(cache.read(now+RESIDENT_ACTIVITY_TTL)?.entries.a.x===3,'inclusive 30 minutes');
check(cache.read(now+RESIDENT_ACTIVITY_TTL+1)===null,'expired');
check(cache.read(now-1)===null,'future timestamp');
const restored=actor();
check(restoreResidentActivity(restored,cache.read(now).entries.a,opts),'restore');
check(restored.x===3&&restored.yaw===1&&restored.queued[0]===8&&restored.path===null,'resume position and replan target');
check(!restoreResidentActivity(actor(),record,{...opts,stamp:'changed'}),'changed schedule or place');
check(!restoreResidentActivity(actor(),{...record,x:99},opts),'invalid terrain');
check(!restoreResidentActivity(actor(),{...record,target:[99,0]},opts),'invalid destination');
check(!restoreResidentActivity(actor(),{...record,hidden:true},opts),'invalid hidden');
check(!restoreResidentActivity(actor(),{...record,wait:-1},opts),'invalid wait');
check(captureResidentActivity(n,stamp,[4,5]).target[1]===5,'pending target wins');
const idle=actor();idle.wait=8;
check(restoreResidentActivity(idle,captureResidentActivity(idle,stamp),opts)&&idle.wait===8&&!idle.queued,'idle wait');
const h={...actor(),entry:[0,'home'],hidden:true},hs=residentActivityStamp(h.entry,spot);
check(restoreResidentActivity(h,captureResidentActivity(h,hs),{...opts,stamp:hs}),'home remains hidden');
check(!restoreResidentActivity(actor(),{...record,target:null,x:0,y:9},opts),'invalid height');
check(cache.write('kael',1,{a:record},now+15000)&&writes===1,'unchanged checkpoint skipped');
check(cache.write('kael',1,{a:record},now+60000)&&writes===2,'heartbeat');
check(cache.write('kael',1,{a:{...record,x:4}},now+75000)&&writes===3,'dirty checkpoint');
check(cache.write('kael',1,{a:{...record,x:4}},now+76000,true)&&writes===4,'hide flush');
check(cache.write('kael',1,{a:{...record,x:4}},now+76001,true)&&writes===4,'duplicate hide flush');
memory.set(RESIDENT_ACTIVITY_KEY,'{');check(cache.read(now)===null,'corrupt data');
memory.set(RESIDENT_ACTIVITY_KEY,JSON.stringify({version:2,savedAt:now,regionId:'kael',day:1,entries:{}}));check(cache.read(now)===null,'future version');
check(!createResidentActivityCache(()=>{throw Error('quota')}).write('kael',1,{},now),'storage failure');
check(createResidentActivityCache(()=>{throw Error('disabled')}).read(now)===null,'disabled storage');
cache.clear();check(!memory.has(RESIDENT_ACTIVITY_KEY),'reset');
const values=[.3,.1,.2,.4,.7];const walker=actor();
check(seedResidentActivity(walker,{random:()=>values.shift(),pointAt,segment:()=>true}),'cold moving phase');
check(Math.hypot(walker.x,walker.z)>0&&walker.path?.length===1,'intermediate position');
const waiter=actor();check(!seedResidentActivity(waiter,{random:()=>.8,pointAt,segment:()=>true})&&waiter.wait>0&&!waiter.path,'cold idle phase');
const worker={...actor(),entry:[8,'stall','work']};
check(!seedResidentActivity(worker,{random:()=>0,pointAt,segment:()=>true})&&!worker.path,'work remains work');
const blocked=actor();check(!seedResidentActivity(blocked,{random:()=>.1,pointAt,segment:()=>false})&&blocked.wait>0&&!blocked.path,'blocked initial route');
check(walker.speed===RESIDENT_WALK_SPEED,'cold moving pose shares walk pace');
check(residentWalkSpeed(.72)===RESIDENT_WALK_SPEED*1.25,'small resident pace multiplier preserved');
const source=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const start=source.indexOf('var Townsfolk = class {'),end=source.indexOf('\n};',start);
check(start>=0&&end>start,'actual movement class located');
const Townsfolk=new Function('residentWalkSpeed','groundAt','turn','performance','CLOCK_RATE','SHADOW','residentLOD',source.slice(start,end+3)+';return Townsfolk;')(residentWalkSpeed,()=>0,(_a,b)=>b,{now:()=>0},60,12,()=>0);
function traverse({scale=1,blocked=false,talking=false}={}){
 const entry=[8,'plaza','stand'],n={def:{id:'a',scale,day:[entry]},entry,x:0,y:0,z:0,yaw:0,path:[[12,0]],pi:0,wait:0,talkT:talking?10:0,speed:0,rnd:()=>.5,ch:{group:{position:{set(){}},rotation:{}},setLOD(){},setShadow(){},animate(){}}};
 const f=Object.assign(Object.create(Townsfolk.prototype),{list:[n],queue:[],quality:{npcRange:105,npcDetail:1}});
 const dt=1/60,player={pos:{x:blocked?.5:1000,z:0}},cam={x:0,y:0,z:0};
 let elapsed=0;
 for(let i=0;i<600&&n.path;i++){f.update(dt,elapsed,8,player,cam);elapsed+=dt;if(i===59&&(blocked||talking))break;}
 return {n,elapsed};
}
const adult=traverse(),small=traverse({scale:.72}),blockedWalk=traverse({blocked:true}),heldWalk=traverse({talking:true});
check(!adult.n.path&&adult.elapsed>5&&adult.elapsed<5.5,'adult 12m route arrives in about 5.3s');
check(!small.n.path&&small.elapsed<adult.elapsed,'small resident arrives sooner');
check(adult.n.ch.speed>1.8&&adult.n.ch.speed<=RESIDENT_WALK_SPEED,'animation follows new displacement pace');
check(blockedWalk.n.x===0&&blockedWalk.n.speed===0&&blockedWalk.n.path,'player blocking preserved');
check(heldWalk.n.x===0&&heldWalk.n.speed===0&&heldWalk.n.path,'talk hold preserved');
// Test actual production definitions and actual registered place IDs.
const regionSource=readFileSync(new URL('../src/world/region.part.js',import.meta.url),'utf8');
const placeStart=regionSource.indexOf('  places: {'),placeEnd=regionSource.indexOf('\n  },',placeStart);
const places=Function('return ('+regionSource.slice(placeStart+'  places: '.length,placeEnd+4)+')')();
const jobStart=source.indexOf('var JOBS ='),jobEnd=source.indexOf('// Do not submit distant residents',jobStart);
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
const residents=Function('mulberry32','distributedResidentDay',source.slice(jobStart,jobEnd)+';return townsfolk();')(rng,distributedResidentDay);
check(residents.length===44&&new Set(residents.map(n=>n.id)).size===44,'all minor IDs preserved');
for(const n of residents){
 check(n.day.every(e=>e[1]==='home'||Object.hasOwn(places,e[1]))&&n.day.every((e,i)=>!i||e[0]>n.day[i-1][0]),'valid ordered schedule '+n.id);
}
const at=(n,h)=>n.day.filter(e=>e[0]<=h).at(-1);
const counts=(job,h)=>residents.filter(n=>n.dialogueRole===job).reduce((m,n)=>{const k=at(n,h)[1];m[k]=(m[k]??0)+1;return m},{});
const folk=counts('folk',11.5),dock=counts('docker',11.5);
check(Object.values(folk).reduce((a,b)=>a+b,0)===23&&Object.keys(folk).length===6&&Math.max(...Object.values(folk))<=4,'11:30 resident distribution');
check(dock.pier_a===6&&dock.pier_b===6,'dock workers split');
check(residents.filter(n=>n.dialogueRole==='guard').length===3&&residents.filter(n=>/^guard[3-6]$/.test(n.id)).every(n=>n.dialogueRole==='folk'),'guard ratio reduced, IDs retained');
check(new Set(residents.filter(n=>n.id.startsWith('folk')).map(n=>n.day[2][0])).size>1,'staggered departure');
check(residents.filter(n=>n.id.startsWith('vendor')).every(n=>n.day[1][0]===7&&n.day[1][1]===['stall_a','stall_b','stall_c'][Number(n.id.slice(6))%3]),'vendor hours and work locations unchanged');
check(stamp!==JSON.stringify([actor().entry,spot]),'old presentation stamp invalidated');
const occupied={...actor(),x:2,z:0},far={...actor(),x:19,z:19};
check(!residentDestinationClear(n,2,0,[n,occupied]),'occupied point rejected');
check(!residentDestinationClear(n,8,0,[n,far],[[far,8,0,true]]),'queued destination reserved');
check(!residentDestinationClear(n,0,0,[n,...[[-2,0],[2,0],[0,2]].map(([x,z])=>({...actor(),x,z}))]),'crowd limit');
check(residentDestinationClear(n,0,0,[n,far]),'clear point accepted');
check(pickResidentWanderPoint([0,0],{random:()=>0,pointAt,available:()=>false})===null,'bounded retry when saturated');
check(pickResidentWanderPoint([0,0],{random:()=>0,pointAt,available:()=>true})?.x===2,'valid candidate accepted');
console.log('PASS resident activity, walk pace and distributed destinations: '+checks+' checks');

const socialActors=[0,3].map((x,i)=>({def:{id:"p"+i},entry:[8,"plaza","wander"],x,y:0,z:0,yaw:0,talkT:0,hidden:false,path:null,wait:5}));
const socialFolk=Object.assign(Object.create(Townsfolk.prototype),{list:socialActors,activityPoint:(x,z)=>({x,y:0,z}),activitySegment:()=>true});
check(socialFolk.prepareConversation(["p0","p1"],"g",{x:30,y:0,z:30}),"formation planned");
check(Math.abs(Math.hypot(socialActors[0].social.target.x-socialActors[1].social.target.x,socialActors[0].social.target.z-socialActors[1].social.target.z)-1.52)<.001,"conversation spacing");
for(let i=0;i<120;i++)for(const actor of socialActors)if(!actor.social.arrived)socialFolk.socialStep(actor,1/60,{pos:{x:30,y:0,z:30}});
check(socialActors.every(n=>n.social.arrived)&&Math.hypot(socialActors[0].x-socialActors[1].x,socialActors[0].z-socialActors[1].z)<1.65,"walk into formation");
for(const actor of socialActors)actor.social=null;
socialFolk.activitySegment=()=>false;
check(!socialFolk.prepareConversation(["p0","p1"],"blocked",{x:30,y:0,z:30})&&socialActors.every(n=>!n.social),"reject obstruction");
console.log("PASS resident social approach: 4 checks");


// NPC-004/T1: actual production methods with controlled geometry; not real-terrain proof.
let blockedTown=true;
const StrictTown=new Function('residentWalkSpeed','groundAt','heightfieldTriangle','waterLevel','occupiedAt','turn','performance','CLOCK_RATE','SHADOW','residentLOD',source.slice(start,end+3)+';return Townsfolk;')(
 residentWalkSpeed,()=>0,()=>0,()=>-10,(x,z)=>blockedTown&&x>=1&&x<=2&&Math.abs(z)<.5,(_a,b)=>b,{now:()=>0},60,12,()=>0);
const strictEntry=[8,'work','work'],strictHome=[0,'home','hide'];
function strictFixture(entry=strictEntry){
 const actor={def:{id:'strict-npc',day:[entry],homePlace:'home_one'},entry,home:[4,0],jitter:[0,0],x:0,y:0,z:0,yaw:0,path:null,pi:0,wait:0,talkT:0,speed:0,rnd:()=>.5,hidden:false,ch:null,modelFailed:true};
 const folk=Object.assign(Object.create(StrictTown.prototype),{strictTown:true,list:[actor],queue:[],places:{work:[4,0],home_one:[4,0]},unresolvedPlaces:new Set(),quality:{npcRange:1,npcDetail:1},nav:{idx:()=>0,ok:[1],path:(_x,_z,tx,tz)=>[[tx,tz]]}});
 let t=0;const tick=(dt=.1)=>folk.update(dt,t+=dt,8,{pos:{x:1000,z:1000}},{x:1000,z:1000});
 return {actor,folk,tick};
}
const sf=strictFixture();sf.folk.goTo(sf.actor,4,0);sf.tick();
check(sf.actor.x===0&&sf.actor.path===null&&sf.actor.routeFailure==='blocked_route','blocked route does not teleport');
check(sf.actor.routeRetry>0&&sf.folk.queue.length===0,'failed route delayed');
for(let i=0;i<20;i++)sf.tick();
check(sf.actor.x===0&&sf.folk.queue.length===0,'safe waiting position');
blockedTown=false;for(let i=0;i<110;i++)sf.tick();
check(Math.abs(sf.actor.x-4)<.021&&sf.actor.path===null&&!sf.actor.routeFailure&&!sf.actor.travelTarget,'reopening produces actual arrival');
const mid=strictFixture();mid.folk.goTo(mid.actor,4,0);mid.tick();blockedTown=true;
for(let i=0;i<20;i++)mid.tick();
check(mid.actor.x<1&&mid.actor.routeFailure==='blocked_segment'&&!mid.actor.path,'new obstruction stops actual movement');
const hf=strictFixture(strictHome);hf.folk.goTo(hf.actor,4,0);hf.tick();
check(!hf.actor.hidden&&hf.actor.x===0,'blocked home route cannot hide resident');
blockedTown=false;for(let i=0;i<110;i++)hf.tick();
check(hf.actor.hidden&&Math.abs(hf.actor.x-4)<.021,'hide only after physical arrival');
const uf=strictFixture();uf.folk.unresolvedPlaces.add('work');uf.folk.goTo(uf.actor,4,0);uf.tick();
check(uf.actor.routeFailure==='unresolved_destination'&&uf.actor.x===0&&!uf.actor.path,'unresolved destination rejected even if geometry open');
console.log('PASS NPC-004/T1 strict route negative controls: 8 checks');
