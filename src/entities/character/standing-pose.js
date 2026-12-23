// How somebody stands when nothing else is going on. The authored life and
// social motions already in the library replace the zero-speed walk, which left
// everyone upright like a mannequin. Presentation only: no movement, no schedule.
import {loadResidentGestureRegistry} from './gesture-registry.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
// Folded arms were authored for a slimmer chest: with these bodies the hands
// would pass the elbows, so they rest on the opposite arm instead.
const FOLD={lh:[.05,0,.02],rh:[-.05,0,.02]};
function folded(ch){
 const out={...ch,g:[.7,.7]};for(const [key,by] of Object.entries(FOLD)){out[key]=ch[key].slice();by.forEach((v,i)=>{out[key][i]+=v;});}
 return out;
}
const smooth=x=>x*x*(3-2*x),TALK=['claude.social.talk1','claude.social.talk2'];
// What a person tends to do while waiting, the first one most of the time.
export const HABITS=Object.freeze([
 ['claude.life.idle','claude.social.clasp'],['claude.social.idle','claude.social.crossed'],
 ['claude.social.clasp','claude.life.idle'],['claude.social.idle','claude.life.idle'],['claude.social.crossed','claude.social.idle']
]);
let library=null;
export function createStandingPose(T,actor,solveFoot,{seed=0,habit=null}={}){
 const own=habit??HABITS[seed%HABITS.length],samplers=new Map();
 let weight=0,clock=(seed%97)*.37,clip=null,since=0,hold=0,turn=0,from=null,age=1,talking=false,asked=null;
 loadResidentGestureRegistry().then(value=>{library=value;}).catch(error=>console.warn('Standing motions unavailable',error));
 // In uniform one stands with the hands clasped; neither thick sleeves
 // nor long arms fold without the hands going through the elbows.
 // Men carry two pouches on the belt, just where clasped arms would lie.
 const variant=id=>/clasp|crossed/.test(id)&&actor.profile.body==='male'&&actor.clothing?.getEquipped('top')?.startsWith('uniform.')?'claude.social.idle':id==='claude.social.crossed'&&(actor.data?.shape?.reach>1.15||actor.clothing?.getEquipped('top')?.startsWith('uniform.'))?'claude.social.clasp':id==='claude.social.crossed'&&actor.profile.body==='male'?'claude.social.crossedM':id;
 function choose(speaking){
  if(asked)return asked;
  if(speaking)return TALK[turn++%2];
  const id=own[turn++%3===1?1:0];hold=14+(seed*7+turn*5)%13;return variant(id);
 }
 return {
  get weight(){return weight;},get clip(){return weight>0?clip:null;},
  // Keep to one motion of the library, or null to go back to habit.
  play(id){asked=id;hold=0;since=Infinity;},
  // Called after the walk cycle has posed the body and before the feet meet the ground.
  update(dt,still,speaking=false){
   if(!library)return;
   weight=Math.max(0,Math.min(1,weight+(still?dt/.38:-dt/.16)));
   if(!weight){clip=null;from=null;return;}
   if(clip&&!asked&&variant(clip)!==clip)since=Infinity; // changed clothes meanwhile
   clock+=dt;since+=dt;
   const record=clip&&library.get(clip),over=!clip||speaking!==talking||(record.loop?since>hold:since>record.duration+.15);
   if(over){
    const next=choose(speaking);talking=speaking;
    if(next!==clip){from=clip?this.last:null;age=0;}
    clip=next;since=0;
   }
   actor.group.updateMatrixWorld(true);
   const live=captureGesturePose(actor),r=library.get(clip);
   let sample=samplers.get(clip);if(!sample)samplers.set(clip,sample=library.sample(clip));
   const targets=sample(r.loop?clock%r.duration:Math.min(r.duration,since));
   applyGestureTargets(T,actor,clip.includes('.crossed')?folded(targets):targets,r,solveFoot);
   if(from){age=Math.min(1,age+dt/.5);blendGesturePose(actor,from,1-smooth(age));if(age>=1)from=null;}
   this.last=captureGesturePose(actor);
   if(weight<1)blendGesturePose(actor,live,1-smooth(weight));
   actor.group.updateMatrixWorld(true);
  }
 };
}
