import {compileSkill,validateSkill} from './skill-engine.js';
import {skillActorFromStats} from './entity-stats.js';
import {validManaNature} from './mana-natures.js';
// Paid stage receipts are issued only after atomic resource payment.
const paidStages=new WeakMap();let paidCastSerial=0;
export function claimPaidStage(receipt,stats){const stage=receipt&&paidStages.get(receipt);if(!stage||stage.stats!==stats)return null;paidStages.delete(receipt);return stage;}
// Deterministic frame-time runner. Rendering and collision stay with the game runtime.
const validPlan = plan => {
  if (!plan || !Number.isFinite(plan.duration) || plan.duration <= 0 || !Array.isArray(plan.steps) || !plan.steps.length ||
      !plan.cost || !Number.isFinite(plan.cost.stamina) || !Number.isFinite(plan.cost.mana) ||
      plan.cost.stamina < 0 || plan.cost.mana < 0) return false;
  let last = -1,allocated=0;
  for (const step of plan.steps) {
    if (!step || typeof step.action !== 'string' || !step.action || !Number.isFinite(step.at) ||
        step.at < 0 || step.at <= last || step.at > plan.duration || !Number.isFinite(step.power) || step.power<=0 ||
        !Number.isFinite(step.mana) || step.mana < 0 || !validManaNature(step.nature)) return false;
    last = step.at;allocated+=step.mana;
  }
  return Number.isFinite(allocated)&&Math.abs(allocated-plan.cost.mana)<1e-9;
};

export function createSkillRunner({spend, onStep, onComplete=()=>{}}) {
  if (typeof spend !== 'function' || typeof onStep !== 'function' || typeof onComplete !== 'function') {
    throw new TypeError('Skill runner requires spend and onStep callbacks');
  }
  let cast = null;
  return {
    isActive() { return cast !== null; },
    start(plan) {
      if (!validPlan(plan)) throw new TypeError('Invalid compiled skill');
      if (cast) return {ok:false, reason:'busy'};
      const snap=JSON.parse(JSON.stringify(plan));
      if (spend({...snap.cost}) !== true) return {ok:false, reason:'insufficient energy'};
      cast={plan:snap,time:0,index:0,completedStage:-1};
      return {ok:true};
    },
    advance(dt, singleStep=false) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid frame delta');
      if (!cast) return 0;
      const running=cast;
      running.time+=dt;
      // An authored stage owns its clip clock, including hit stop.
      if(singleStep&&running.index<running.plan.steps.length)running.time=Math.min(running.time,running.plan.steps[running.index].at);
      let fired=0;
      while (cast===running && running.index < running.plan.steps.length &&
             running.plan.steps[running.index].at <= running.time + 1e-9) {
        const index=running.index++;
        fired++;
        onStep({...running.plan.steps[index]},index);
      }
      if (cast===running && running.time>=running.plan.duration) {
        cast=null;
        onComplete();
      }
      return fired;
    },
    completeStage(index,duration) {
      if(!cast||index!==cast.index-1||index<=cast.completedStage||!Number.isFinite(duration)||duration<=0)return false;
      const next=cast.plan.steps[cast.index]?.at??cast.plan.duration;
      const end=cast.plan.steps[index].at+duration;
      // Resume the scheduler on the next frame. Finish callbacks can run
      // inside the avatar update, where starting another stage mutates its pose.
      cast.time=Math.max(cast.time,Math.min(end,next));
      cast.completedStage=index;
      return true;
    },
    cancel() {
      if (!cast) return false;
      cast=null;
      return true;
    }
  };
}

export function createResourceSkillRunner({stats,mastery=()=>({}),context=()=>undefined,onStep,onComplete}){
 if(typeof onStep!=='function')throw new TypeError('Live action executor required');
 let castId=0,castConfig=null;
 const runner=createSkillRunner({spend:cost=>stats.spend(cost),onStep(step,index){
  const receipt=Object.freeze({}),speed=castConfig.actions?.[step.actionIndex]?.speed??castConfig.speed;
  paidStages.set(receipt,{stats,castId,stageId:index,action:step.action,mana:step.mana,power:step.power,speed,nature:step.nature});
  try{onStep({...step,speed},index,receipt);}finally{paidStages.delete(receipt);}
 },onComplete});
 return {isActive:runner.isActive,advance:runner.advance,completeStage:runner.completeStage,cancel:runner.cancel,
  start(config){if(runner.isActive())return {ok:false,reason:'busy'};const actor=skillActorFromStats(stats,mastery()),authority=context(),validation=validateSkill(config,actor,authority);if(!validation.ok)return {ok:false,reason:validation.errors.join(', ')};const snapshot=JSON.parse(JSON.stringify(config)),result=runner.start(compileSkill(snapshot,actor,authority));if(result.ok){castId=++paidCastSerial;castConfig=snapshot;}return result;}
 };
}

// Isolated authored-action fixture: same atomic resource authority and receipt
// as compiled custom skills, without adding reference IDs to production skill saves.
export function createResourceActionRunner({stats,onStep,onComplete}){
 let castId=0;
 const runner=createSkillRunner({spend:cost=>stats.spend(cost),onStep(step,index){
  const receipt=Object.freeze({});
  paidStages.set(receipt,{stats,castId,stageId:index,action:step.action,mana:step.mana,power:step.power,speed:step.speed,nature:step.nature});
  try{onStep(step,index,receipt);}finally{paidStages.delete(receipt);}
 },onComplete});
 return {isActive:runner.isActive,advance:runner.advance,completeStage:runner.completeStage,cancel:runner.cancel,start(plan){
  if(runner.isActive())return {ok:false,reason:'busy'};
  if(!plan?.steps?.every(s=>Number.isFinite(s.speed)&&s.speed>0))return {ok:false,reason:'invalid speed'};
  const result=runner.start(plan);if(result.ok)castId=++paidCastSerial;return result;
 }};
}
