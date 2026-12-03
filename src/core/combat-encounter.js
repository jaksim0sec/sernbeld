// The group shares an engagement boundary and a bounded number of threat slots.
// Reservation permits approach; only the staggered starter may commit a cast.
export function createCombatEncounter({contains,releaseMargin=2.5,exitDelay=.8,approachLimit=2.4}){
 let engaged=false,outside=0,wait=0,next=0;
 const slots=new Map();
 const disengage=()=>{slots.clear();wait=0;};
 return {
  reset(){engaged=false;outside=next=0;disengage();},
  step(dt,target,agents,{maxConcurrent=2,startGap=.45,targetFor=(_agent,t)=>t}={}){
   if(!target){engaged=false;outside=0;}
   else if(!engaged){engaged=contains(target);outside=0;}
   else if(contains(target,releaseMargin))outside=0;
   else if((outside+=dt)>=exitDelay)engaged=false;
   if(!engaged){disengage();return {target:null,owners:new Set(),starter:null};}
   const targets=new Map(agents.map(a=>[a,targetFor(a,target)]));
   wait=Math.max(0,wait-dt);
   const present=new Set(agents);
   for(const [agent,lease] of slots){
    if(!present.has(agent)||!agent.combat.alive()||!targets.get(agent)||(!agent.casting&&(agent.turnSpent||lease<=dt))){
     slots.delete(agent);
     if(maxConcurrent===1)wait=Math.max(wait,startGap);
    }else if(!agent.casting)slots.set(agent,lease-dt);
   }
   // A release may finish after leaving the arena; count it on re-entry too.
   for(const agent of agents)if(agent.combat.alive()&&agent.casting&&!slots.has(agent))slots.set(agent,approachLimit);
   for(let i=0;i<agents.length&&slots.size<maxConcurrent;i++){
    const index=(next+i)%agents.length,candidate=agents[index];
    if(slots.has(candidate)||!targets.get(candidate)||!candidate.attackReady(targets.get(candidate)))continue;
    candidate.beginTurn();slots.set(candidate,approachLimit);
    next=(index+1)%agents.length;
    break;
   }
   let starter=null;
   if(wait===0){
    for(const agent of slots.keys()){
     if(agent.casting||agent.turnSpent||!agent.canStartAttack(targets.get(agent)))continue;
     starter=agent;wait=startGap;break;
    }
   }
   return {target,targets,owners:new Set(slots.keys()),starter};
  },
  get engaged(){return engaged;}
 };
}
