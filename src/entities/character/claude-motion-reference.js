// Pure source-target sampler. These targets are NOT studio-v1 bone angles.
// This module does not own actor state, collision, skills, resources or effects.
const EASE = {
  s: u => u,
  io: u => u * u * (3 - 2 * u),
  o: u => 1 - (1 - u) * (1 - u),
  o3: u => 1 - Math.pow(1 - u, 3),
  o5: u => 1 - Math.pow(1 - u, 5),
  i: u => u * u,
  i3: u => u * u * u,
  h: u => 0, // hold (step)
};
const LAG = { hip: -0.035, yaw: -0.03, pel: -0.035, wst: -0.02, chest: -0.008, neck: 0.03, head: 0.05,
  rh: 0, lh: 0.01, rp: 0, lp: 0.01, lf: 0, rf: 0, g: 0, l2: 0, hs: 0, fs: 0, kp: 0 };

function buildTracks(keys) {
  const tracks = {};
  for (const k of keys) {
    for (const name in k) {
      if (name === 't' || name === 'e' || name === 'ev') continue;
      (tracks[name] = tracks[name] || []).push({ t: k.t, v: k[name], e: k.e || 's' });
    }
  }
  return tracks;
}
function evalTrack(tr, t, out) {
  const n = tr.length, len = tr[0].v.length;
  if (n === 1 || t <= tr[0].t) { for (let j = 0; j < len; j++) out[j] = tr[0].v[j]; return out; }
  if (t >= tr[n - 1].t) { for (let j = 0; j < len; j++) out[j] = tr[n - 1].v[j]; return out; }
  let i = 0; while (i < n - 2 && t > tr[i + 1].t) i++;
  const k0 = tr[Math.max(i - 1, 0)], k1 = tr[i], k2 = tr[i + 1], k3 = tr[Math.min(i + 2, n - 1)];
  const dt = k2.t - k1.t, ease = EASE[k2.e] || EASE.s;
  let u = (t - k1.t) / dt; u = ease(u);
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  // catmull-rom tangents (time-aware), flattened when the neighbour segment is a hold
  const dA = k1 === k0 ? 0 : (k2.t - k0.t), dB = k3 === k2 ? 0 : (k3.t - k1.t);
  for (let j = 0; j < len; j++) {
    const p1 = k1.v[j], p2 = k2.v[j];
    let m1 = dA ? (p2 - k0.v[j]) / dA * dt : 0;
    let m2 = dB ? (k3.v[j] - p1) / dB * dt : 0;
    if (k2.e === 'h') { out[j] = p1; continue; }
    // avoid overshoot where the key is a local extremum
    if ((p1 - k0.v[j]) * (p2 - p1) <= 0) m1 = 0;
    if ((p2 - p1) * (k3.v[j] - p2) <= 0) m2 = 0;
    out[j] = h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2;
  }
  return out;
}
export function createReferenceSampler(record,{restHipY,seatHeight=.53}={}){
 if(record.format!=="full-body-targets-v1")throw new TypeError("Expected full-body target clip");
 if(record.seatHipWeight&&(!Number.isFinite(restHipY)||!Number.isFinite(seatHeight)))throw new TypeError("Seat-dependent clip requires rig hip height and valid seat height");
 const keys=record.keys.map((k,i)=>{
  const key=Object.fromEntries(Object.entries(k).map(([n,v])=>[n,Array.isArray(v)?v.slice():v]));
  if(record.seatHipWeight)key.hip[1]+=record.seatHipWeight[i]*(seatHeight-.53-restHipY);
  return key;
 });
 const tracks=buildTracks(keys),duration=record.duration;
 return (time,lagScale=1)=>{
  if(!Number.isFinite(time)||!Number.isFinite(lagScale))throw new TypeError("Invalid sample time");
  const result={};
  for(const [name,track] of Object.entries(tracks)){
   let t=time-(LAG[name]||0)*lagScale;
   t=record.loop?((t%duration)+duration)%duration:Math.min(Math.max(t,0),duration);
   result[name]=evalTrack(track,t,new Array(track[0].v.length));
  }
  return result;
 };
}
// Orthogonal browsing dimensions, never job authorization or gameplay eligibility.
export function findReferenceMotions(records,{category,fieldTag,weaponType}={}){
 return records.filter(r=>(category===undefined||r.category===category)&&(fieldTag===undefined||r.fieldTags.includes(fieldTag))&&(weaponType===undefined||r.weaponTypes.includes(weaponType)));
}
