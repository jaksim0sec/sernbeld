// What each mana nature does once a technique lands: one representative action
// per nature. Spread effects divide the mana already paid between bodies, so a
// nature never multiplies output. None of them stuns or launches by itself.
// Lengths in metres and seconds; perCharge grows with the mana of one release.
export const EFFECTS=['none','gather','wave','chain','bind','flow','wear'];
export const natureEffects=Object.freeze({
 focus:{effect:'gather',amount:8,text:'맞히면 기세가 더 빨리 오른다'},
 burst:{effect:'wave',share:.35,radius:1.6,radiusPerCharge:.5,text:'맞은 자리에서 터져 주변 적에게 위력을 나눈다'},
 conduction:{effect:'chain',jumps:2,share:.45,radius:3.2,radiusPerCharge:.4,text:'가까운 적에게 차례로 옮겨 간다'},
 anchor:{effect:'bind',duration:.7,durationPerCharge:.35,text:'맞은 적의 발을 잠시 묶는다'},
 circulation:{effect:'flow',duration:2,durationPerCharge:1,text:'맞히면 잠시 체력이 돌아온다'},
 erosion:{effect:'wear',duration:3,durationPerCharge:1,amount:.2,text:'맞은 적의 공격이 한동안 약해진다'}
});
