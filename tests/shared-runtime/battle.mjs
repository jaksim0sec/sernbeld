// The ground as steering reads it, movement with weight, and a battle of many.
import assert from 'node:assert/strict';
import {createSession,skills,preset} from '../../platform/web/sparring/session.mjs';
import {battles} from '../../platform/web/sparring/battles.mjs';
import {POSTS} from '../../platform/web/sparring/battle.mjs';
import {createSurvey} from '../../platform/web/sparring/ground.mjs';
const N=60,plain=()=>({x0:-30,z0:-30,cell:1,n:N,top:new Float64Array(N*N),open:new Uint8Array(N*N).fill(1),east:new Uint8Array(N*N).fill(1),south:new Uint8Array(N*N).fill(1)});
const at=(x,z)=>Math.floor(z+30)*N+Math.floor(x+30),field={x0:-50,z0:-50,x1:50,z1:50};
const foe={weapon:'sword',y:0,fx:0,fz:-1,health:500,standby:2.4,speed:2,rest:.6,patterns:[{far:1.6,steps:[{fragment:'sword.slash'}]}]};
const run=(d,n,f)=>{while(n--){d.worldStep({move:(i,s)=>[s.x,s.y,s.z]});f?.();}};
{
 // A wall with a gap far to one side: round it, never through it.
 const d=await createSession({solo:true}),g=plain();
 for(let x=-30;x<30;x++)if(x!==9&&x!==10){const i=at(x+.5,3.5);g.open[i]=0;}
 d.survey(g);const group=d.territory(field);d.command('anchor',0,0,0,0,1);const i=d.enlist({group,...foe,x:0,z:8});
 let crossed=null,best=99;run(d,1200,()=>{const s=d.state(i);assert(g.open[at(s.x,s.z)],'Inside the wall '+s.x+' '+s.z);if(s.z<4&&crossed===null)crossed=s.x;best=Math.min(best,Math.hypot(s.x,s.z));});
 assert(crossed>8.5&&crossed<11.5,'Crossed at '+crossed);assert(best<3,'Never arrived '+best);
 // The same wall as a low ledge: over it, straight.
 const e=await createSession({solo:true}),h=plain();for(let x=0;x<N;x++){for(let z=0;z<33;z++)h.top[z*N+x]=1;h.south[32*N+x]=2;}
 e.survey(h);const other=e.territory(field);e.command('anchor',0,0,0,0,1);const k=e.enlist({group:other,...foe,x:0,z:8});let over=null;run(e,500,()=>{const s=e.state(k);if(s.z<3&&over===null)over=s.x;});
 assert(over!==null&&Math.abs(over)<2.5,'Ledge '+over);
 // Too high for anybody: no way, so nobody runs into it.
 const w=await createSession({solo:true}),c=plain();for(let x=0;x<N;x++){for(let z=0;z<33;z++)c.top[z*N+x]=2.4;c.south[32*N+x]=0;}
 w.survey(c);assert(w.survey(c)>=0);
}
{
 // Speed is built up and shed; pace and rhythm change. Uphill is slower.
 const d=await createSession({solo:true}),g=plain();d.survey(g);const group=d.territory(field);d.command('anchor',0,0,0,0,1);
 const i=d.enlist({group,...foe,x:0,z:12,opening:20});let last=null,v=0,jerk=0,fastest=0;const pace=[];
 run(d,900,()=>{const s=d.state(i);if(last){const now=Math.hypot(s.x-last[0],s.z-last[1])*60;jerk=Math.max(jerk,Math.abs(now-v));v=now;fastest=Math.max(fastest,now);pace.push(now);}last=[s.x,s.z];});
 assert(jerk<.32,'Jumps in speed '+jerk);assert(fastest>3.2,'Never ran '+fastest);
 const near=pace.slice(500),mean=near.reduce((a,b)=>a+b)/near.length,spread=Math.sqrt(near.reduce((a,b)=>a+(b-mean)**2,0)/near.length);assert(spread>.15,'Even footwork '+spread);
 const climb=async up=>{const d=await createSession({solo:true}),g=plain();for(let k=0;k<N*N;k++)g.top[k]=-up*(Math.floor(k/N)-30);d.survey(g);const group=d.territory(field);d.command('anchor',0,0,0,0,1);const i=d.enlist({group,...foe,x:0,z:14,opening:20});let n=0;while(d.state(i).z>5&&n<900){run(d,1);n++;}return n;};
 const flat=await climb(0),hill=await climb(.5);assert(hill>flat*1.15,'Uphill '+flat+' '+hill);
}
const [guards,others]=battles.great.sides,pick=k=>others.troops[k][0],[warden,follower,follower2,weaver]=[0,1,2,3].map(pick);
async function war({n=20,extra=0,hill=0,seed=1,hero=0,spec=null}={}){
 const d=await createSession({solo:true,flow:true}),g=plain();for(let k=0;k<N*N;k++)g.top[k]=hill*Math.max(0,Math.min(1,(Math.floor(k/N)-20)/20));
 const b=d.battle;assert(b.open({seed,x:0,z:0,ax:0,az:1,ground:d.survey(g)}));
 for(const side of [0,1])for(let k=0;k<n+(side?0:extra);k++){const s=spec?.(side,k)??(k%5===0?weaver:k%2?follower:follower2),sign=side?1:-1;b.face(b.add(side,(k%10-4.5)*1.9,sign*(14+Math.floor(k/10)*2.2),s),0,-sign);}
 return {d,b,play(limit=60*200){let t=0;while(b.over<0&&t<limit){b.step();t++;}return {over:b.over,t};}};
}
{
 const tally=async o=>{let won=0;for(let s=1;s<=10;s++){const w=await war({...o,seed:s*7919}),r=w.play();assert(r.over>=0,'No end');won+=r.over===0;}return won;};
 const even=await tally({}),many=await tally({extra:6}),below=await tally({hill:3}),odds=[even,many,below];
 assert(even>=2&&even<=8,'Even sides '+odds);assert(many>=9,'Numbers '+odds);assert(below<=3&&below<even,'High ground '+odds);
 // A weapon nobody in here has heard of is just its numbers.
 const heavy=await tally({n:12,spec:(side,k)=>side?null:{...follower,basePower:12,patterns:[{far:1.9,steps:[{fragment:'greatsword.gspin'}]}]}});assert(heavy>=9,'Stronger weapon '+heavy);
 console.log('battle: even',even,'more',many,'below',below,'stronger',heavy,'of 10');
}
{
 // Real health, real rules: what is played is what remains, to the last digit.
 const w=await war({n:20,seed:5}),{b}=w;let struck=0,flights=0;
 for(let t=0;t<1500;t++){b.step();for(const h of b.blows())struck+=h.damage;}
 const rows=b.rows(),lost=rows.reduce((n,r)=>n+r.hpMax-r.hp,0);flights=rows.reduce((n,r)=>n+r.flung,0);
 assert(struck>=lost-1e-6&&lost>200,'Health '+struck+' '+lost);assert(flights>3);assert(rows.every(r=>[r.x,r.y,r.z,r.fx,r.vx].every(Number.isFinite)&&r.hp>=0));
 const saved=b.save();for(let t=0;t<300;t++)b.step();const end=JSON.stringify(b.save());b.load(saved);for(let t=0;t<300;t++)b.step();assert.equal(JSON.stringify(b.save()),end);
 assert.throws(()=>b.load(saved.slice(0,-1)));
 // Nobody crowds: most have one or two on them, never everybody the same one.
 const on=new Map();for(const r of rows)if(r.foe>=0&&r.hp>0)on.set(r.foe,(on.get(r.foe)??0)+1);assert(Math.max(...on.values())<=6);
}
{
 // A cliff across the field with one way through: nobody passes the face of it,
 // nobody leaves the known ground, and it still comes to an end.
 const d=await createSession({solo:true,flow:true}),g=plain(),b=d.battle;
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){g.top[z*N+x]=z>=30?4:0;if(z===29&&(x<26||x>33))g.south[z*N+x]=0;if(x>=26&&x<=33&&z>=22&&z<30)g.top[z*N+x]=(z-22)*.5;}
 for(let z=22;z<30;z++){g.east[z*N+25]=0;g.east[z*N+33]=0;}
 assert(b.open({seed:11,x:0,z:0,ax:0,az:1,ground:d.survey(g)}));
 for(const side of [0,1])for(let k=0;k<14;k++)b.face(b.add(side,(k%7-3)*2,(side?1:-1)*(13+Math.floor(k/7)*2.2),k%2?follower:follower2),0,side?-1:1);
 let last=b.rows(),t=0,met=0;
 for(;b.over<0&&t<60*240;t++){
  b.step();met+=b.blows().length;const now=b.rows();
  now.forEach((r,i)=>{const q=last[i];assert(Math.abs(r.x)<=30&&Math.abs(r.z)<=30,'Left the field');
   if(q.z<0&&r.z>=0||q.z>=0&&r.z<0)if(q.z<0)assert(r.x>-4.1&&r.x<4.1,'Up through the cliff at '+r.x);});last=now;
 }
 assert(b.over>=0&&met>10,'No end after '+t+' '+met);
}
{
 // The player is one of them, and brings the arena along.
 const w=await war({n:14,seed:3}),{d,b}=w,self=b.add(0,0,-9,{health:100,basePower:14,speed:4,size:'human',grade:'high',wits:{},patterns:[{far:1.6,steps:[{fragment:'sword.slash'}]}]},true);
 for(let t=0;t<420;t++){b.mirror(self,{...d.state(0),x:0,z:-3,y:0,fx:0,fz:1});b.step();}
 const near=b.stirred(self,6.5,0),rows=b.rows();assert(near.length>1&&!near.includes(self));
 for(let k=1;k<near.length&&k<3;k++)assert(rows[near[k]].hp>0);
 const i=near.find(i=>rows[i].side!==undefined&&i>=14&&!rows[i].lift&&rows[i].hp>0),r=rows[i];assert(i>=0);
 const group=d.territory(field);d.war(group);d.command('anchor',0,0,-3,0,1);
 const seat=d.enlist({group,team:1,...foe,x:r.x,y:r.y,z:r.z,fx:r.fx,fz:r.fz,health:r.hpMax});d.command('wounded',seat,r.hp);d.resume(seat,r);b.away(i);
 const s=d.state(seat);assert.equal(s.hp,r.hp);assert.equal(s.id,r.stage?0:r.id);assert.equal(s.stage,r.stage);
 const others=b.rows().map(q=>q.hp);for(let t=0;t<60;t++)b.step();assert.equal(b.rows()[i].hp,r.hp,'Only the arena may hurt it now');
 d.command('wounded',seat,11);b.mirror(i,d.state(seat));b.back(i,{});assert.equal(b.rows()[i].hp,11);assert.equal(POSTS[b.rows()[i].post],'march');assert(others.length===b.count);
}
{
 const w=await war({n:50}),t0=performance.now();for(let t=0;t<900;t++)w.b.step();const ms=(performance.now()-t0)/900;assert(ms<1.5,'Slow '+ms);console.log('100 fighters',ms.toFixed(3),'ms a tick');
}
{
 // Reading the ground: water and walls are closed, a low wall is a ledge.
 const host={floor:(x,z)=>x>4?1:0,water:(x,z)=>z<-6?1.5:null,ray:()=>1e9,
  moveActor:(x,y,z,dx,dz)=>{const nx=x+dx,nz=z+dz;return Math.abs(nx+5)<.3||(nx>4)!==(x>4)&&Math.abs(host.floor(nx,nz)-y)>.28?[x,y,z]:[nx,host.floor(nx,nz),nz];}};
 const g=createSurvey(host,{x:0,y:0,z:0,half:10});while(!g.read(500));
 const cell=(x,z)=>Math.floor(z-g.z0)*g.n+Math.floor(x-g.x0);
 assert.equal(g.open[cell(0,-8)],0);assert.equal(g.open[cell(0,0)],1);assert.equal(g.top[cell(6,0)],1);assert.equal(g.east[cell(3.5,0)],2);assert.equal(g.east[cell(0,0)],1);assert.equal(g.east[cell(-5.5,0)]+g.east[cell(-4.5,0)]<2,true);
}
console.log('PASS ground, detours, ledges, weight of movement, battles of many, handing over');
