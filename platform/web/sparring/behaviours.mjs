// Opponent behaviour is data; the authority only knows how to follow it.
//
// wits     how clever a body is
//   reaction  seconds before it understands a wind-up it sees
//   evade     chance (0-1) to dodge a technique it understood
//   threat    mana from which a technique is worth dodging (area ones always are)
//   courage   health share below which it runs, once per fight
//   regroup   seconds it backs away after an ally falls
//   kite      distance it wants to keep while waiting
//   poise     heaviest reaction it shrugs off (0 none, 1 light, 2 heavy, 3 launch)
//   rank      others hold their attacks while a higher rank acts
//   ordered   cycle the patterns in order instead of choosing by situation
//   guard     chance (0-1) to put its weapon in the way of a swing it sees; it
//             grows while it is being struck. Explosions go through, and
//             nobody guards its back
//   stance    how much its guard takes before it is torn open (1: a whole string)
//   riposte   chance to strike back right after a caught blow
//   nerve     light blows in a row before it breaks away with a dodge, 0 never
// patterns  what it can do; each is a string of attacks thrown in one turn
//   near/far  usable distance          health    [low, high] share, low excluded
//   weight    preference               rest      seconds before it may repeat
//   cost      share of the group's simultaneous attack budget
//   once      a single time per fight, as soon as its health window opens
//   steps     {fragment, mana, nature, tell, gap, turn}
//             tell slows the wind-up, gap is the pause before this step,
//             turn:false keeps the previous facing
// A boss is the same record with phases written as health windows.
export const wits=Object.freeze({
 // Fights on without reading the opponent.
 mindless:{},
 // Sees big techniques coming about half the time and minds its own life.
 soldier:{reaction:.26,evade:.45,threat:20,courage:.2,regroup:1.2,guard:.5,stance:1,riposte:.45,nerve:4},
 // Keeps away and leaves early.
 caster:{reaction:.22,evade:.6,threat:14,courage:.28,regroup:1.6,kite:3,nerve:2},
 // Trained and composed: never runs.
 veteran:{reaction:.18,evade:.7,threat:12,regroup:.8,guard:.78,stance:1.5,riposte:.5,nerve:3},
 boss:{reaction:.3,evade:0,poise:2,rank:2}
});
export const defaultWits=Object.freeze({reaction:.3,evade:0,threat:12,courage:0,regroup:0,kite:0,poise:0,rank:0,ordered:false,guard:0,stance:1,riposte:0,nerve:0});
const pattern=Object.freeze({near:0,far:1.6,health:[0,1],weight:1,rest:0,cost:1,once:false});
const step=Object.freeze({mana:0,tell:1,gap:.18,turn:true});
export function behaviour({wits:own='mindless',patterns}){
 const mind=typeof own==='string'?wits[own]:own;
 if(!mind||!Array.isArray(patterns)||!patterns.length)throw Error('Invalid behaviour');
 for(const key of Object.keys(mind))if(!Object.hasOwn(defaultWits,key))throw Error('Unknown trait '+key);
 return {wits:{...defaultWits,...mind},patterns:patterns.map(p=>{
  if(!Array.isArray(p.steps)||!p.steps.length)throw Error('A pattern needs steps');
  for(const key of Object.keys(p))if(key!=='steps'&&!Object.hasOwn(pattern,key))throw Error('Unknown pattern field '+key);
  return {...pattern,...p,steps:p.steps.map(s=>({...step,...s}))};
 })};
}
// One attack on its own, for bodies that only repeat what they know.
export const single=({fragment,mana=0,nature,range})=>({far:range,steps:[{fragment,mana,nature}]});
