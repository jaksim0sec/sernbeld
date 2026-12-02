// Provisional numeric profile, not approved production balance.
const nonnegative=(n,name)=>{if(!Number.isFinite(n)||n<0)throw new RangeError('Invalid '+name);return n;};
export function attackPower({basePower,mana=0,intellect=10,momentum=0}){
 const b=nonnegative(basePower,'basePower'),m=nonnegative(mana,'mana'),i=nonnegative(intellect,'intellect'),k=nonnegative(momentum,'momentum');
 if(k>100)throw new RangeError('Momentum exceeds profile maximum');
 const fm=m===0?1:Math.log2(2+m*((i+10)/20)/10);
 return nonnegative(b*fm*(1+k/400),'attackPower');
}
export function classifyReaction({damage,hpBefore,hpMax}){
 const d=nonnegative(damage,'damage'),hp=nonnegative(hpBefore,'hpBefore'),max=nonnegative(hpMax,'hpMax');
 if(max===0||hp>max)throw new RangeError('Invalid HP range');
 if(d===0||hp===0)return null;
 if(d>=hp)return 'fatal';
 // Average current and maximum HP: preserve full-HP thresholds and bound fatigue amplification.
 const ratio=(d/max)/(.5+.5*(hp/max));return ratio>=.35?'blast':ratio>=.15?'heavy':'hit';
}
export const identityDamage=({attackPower})=>({damage:attackPower,absorbed:0});
export function resolveDamage({attackPower:ap,target,modifiers={},damagePolicy=identityDamage}){
 nonnegative(ap,'attackPower');if(typeof damagePolicy!=='function')throw new TypeError('Invalid damage policy');
 let power=ap,critical=false;
 if(modifiers.critical===true){
  const luck=nonnegative(modifiers.luck,'luck'),roll=modifiers.rng?.();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Invalid critical roll');
  critical=roll<.25*(luck/(luck+40));if(critical)power=nonnegative(ap*1.5,'critical power');
 }
 const result=damagePolicy({attackPower:power,target,modifiers});
 return {damage:nonnegative(result?.damage,'damage'),absorbed:nonnegative(result?.absorbed??0,'absorbed'),critical};
}
export function damageResult({damage,hpBefore,hpMax}){
 const reaction=classifyReaction({damage,hpBefore,hpMax}),loss=Math.min(damage,hpBefore);
 return {damageBeforeHpClamp:damage,damage:loss,hpBefore,hpAfter:hpBefore-loss,hpMax,hp:hpBefore-loss,reaction,defeated:hpBefore>0&&hpBefore-loss===0};
}
