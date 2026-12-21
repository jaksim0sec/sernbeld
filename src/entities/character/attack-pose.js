const clamp2=(x,a,b)=>Math.max(a,Math.min(b,x));
export function maktwoAttackSpec(model, dur = 0.7) {
  const ratio = model === "axe" ? [0.36, 0.34, 2.16, 1.24] : model === "sword" ? [0.31, 0.36, 2.16, 1.24] : [0.27, 0.25, 1.73, 1.08];
  const [wind, swing, back, follow] = ratio;
  const reference = wind + swing + (model === "axe" ? 0.36 : model === "sword" ? 0.33 : 0.32);
  const scale = dur / reference;
  return { windup: wind * scale, swing: swing * scale, recover: Math.max(0.08, dur - (wind + swing) * scale), back, follow };
}
export function maktwoAttackPose(a) {
  if (!a) return null;
  const spec = a.spec || maktwoAttackSpec(a.w?.model, a.dur);
  const ease3 = (v) => {
    const t = clamp2(v, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const time = a.t, charge = ease3(time / spec.windup);
  const travel = ease3((time - spec.windup) / spec.swing);
  const release = (a.contact?.time ?? spec.windup + spec.swing) + (a.contact?.time !== void 0 ? 0.065 : 0);
  const settle = 1 - ease3((time - release) / spec.recover);
  const arc = a.customVisual ? 0 : time < spec.windup ? 0.27 + (spec.back - 0.27) * charge : a.contact?.arc ?? spec.back - (spec.back + spec.follow) * travel;
  const pull = time < spec.windup ? charge : 1 - ease3(travel / 0.43);
  const extension = a.contact ? a.contact.extension : Math.sin(Math.PI * travel);
  const recoil = a.contact ? Math.sin(Math.PI * clamp2((time - a.contact.time) / 0.13, 0, 1)) : 0;
  return {
    side: a.hand === "right" ? 1 : -1,
    weight: charge * settle,
    arc: (a.customVisual ? 0 : 0.27 + (arc - 0.27) * settle) * (a.hand === "right" ? 1 : -1),
    pull: pull * settle,
    extension: extension * settle,
    recoil,
    travel,
    yaw: a.aimYaw || 0,
    pitch: a.aimPitch || 0
  };
}
