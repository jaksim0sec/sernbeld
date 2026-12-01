// The whole group shares an engagement boundary and its attack opportunities.
// Movement, readiness and cast execution stay with the individual combatants.
export function createCombatEncounter({contains,releaseMargin=2.5,exitDelay=.8,recovery=.45,approachLimit=2.4}){
 let engaged=false,outside=0,owner=null,lease=0,wait=0,next=0;
 function release(){
  if(owner)wait=recovery;
  owner=null;lease=0;
 }
 return {
  reset(){engaged=false;outside=wait=lease=next=0;owner=null;},
  step(dt,target,agents){
   if(!target){engaged=false;outside=0;}
   else if(!engaged){engaged=contains(target);outside=0;}
   else if(contains(target,releaseMargin))outside=0;
   else if((outside+=dt)>=exitDelay)engaged=false;

   if(!engaged){release();return {target:null,owner:null};}
   if(owner){
    if(!owner.casting)lease-=dt;
    if(!owner.combat.alive()||(!owner.casting&&(owner.turnSpent||lease<=0)))release();
   }
   wait=Math.max(0,wait-dt);
   if(!owner&&wait===0){
    for(let i=0;i<agents.length;i++){
     const index=(next+i)%agents.length,candidate=agents[index];
     if(!candidate.attackReady(target))continue;
     owner=candidate;owner.beginTurn();lease=approachLimit;next=(index+1)%agents.length;
     break;
    }
   }
   return {target,owner};
  },
  get engaged(){return engaged;}
 };
}
