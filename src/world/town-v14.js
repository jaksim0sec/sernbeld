// Original v14 authored layout and procedural asset kit, adapted to real-world terrain.
import {surfacePolicy} from '../core/world-placement.js';
import {AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene} from './architecture-assets.js';
import {createArchitectureKit} from './architecture-kit.js';
// Stable, fixed-size light residency. Never relocate a light while it is emitting.
export function createTownLightPool(count=4){
 const slots=Array.from({length:count},()=>({source:null,gain:0}));
 const desired=new Set();let lastPick=-Infinity;
 const distance=(a,b)=>Math.sqrt(a.distanceToSquared(b));
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 function reset(){for(const s of slots){s.source=null;s.gain=0;}desired.clear();lastPick=-Infinity;}
 function update(candidates,view,now,dt,nightGain){
  if(!view){reset();return slots;}
  if(now<lastPick||now-lastPick>=.2){
   lastPick=now;
   const retained=new Set(slots.map(s=>s.source).filter(Boolean));
   const ranked=[];
   for(const p of candidates){
    if(p.nightOnly&&nightGain<=0)continue;
    const d=distance(p.position,view),limit=Math.max(40,p.range+24);
    if(d>=limit+(retained.has(p)?4:0))continue;
    // Prioritize distance to the useful illumination volume, with a retention margin.
    ranked.push({p,score:d-Math.min(p.range,18)*.5-(retained.has(p)?3:0)});
   }
   ranked.sort((a,b)=>a.score-b.score);
   desired.clear();
   for(const {p} of ranked){
    if([...desired].every(q=>q.position.distanceToSquared(p.position)>2.25))desired.add(p);
    if(desired.size===count)break;
   }
  }
  const step=Math.min(.1,Math.max(0,dt))/.55;
  for(const s of slots){
   if(s.source&&!desired.has(s.source)){
    s.gain=Math.max(0,s.gain-step);
    if(s.gain===0)s.source=null;
   }
  }
  for(const p of desired){
   if(slots.some(s=>s.source===p))continue;
   const free=slots.find(s=>!s.source);if(!free)break;
   free.source=p;free.gain=0;
  }
  for(const s of slots)if(s.source&&desired.has(s.source)){
   const p=s.source,d=distance(p.position,view),limit=Math.max(40,p.range+24);
   const target=1-smooth(limit-12,limit,d);
   s.gain+=Math.max(-step,Math.min(step,target-s.gain));
  }
  return slots;
 }
 return {update,reset};
}
export const TOWN_V14_REVISION='town-v14';
export const TOWN_V14_ORIGIN=Object.freeze([-650,550]);
export const TOWN_V14_YAW=-Math.PI/4;
export const TOWN_V14_LAYOUT={"version":2,"units":"m","note":"Sernbeld start-town layout (restored from the first blockout). +z = south. rot: degrees, front faces (sin rot, cos rot).","square":{"x":6,"z":-4,"rx":15,"rz":12},"open":[{"id":"market","x":-71.54924318209508,"z":50.48199826738826,"r":8.5},{"id":"court","x":-37,"z":7,"r":5.5},{"id":"view","x":60,"z":-104,"r":6}],"fields":[{"x":-62,"z":128,"w":40,"d":24,"a":0.3},{"x":-12,"z":122,"w":32,"d":20,"a":-0.2},{"x":40,"z":122,"w":40,"d":24,"a":0.15},{"x":96,"z":130,"w":46,"d":28,"a":0.05},{"x":150,"z":62,"w":40,"d":28,"a":0.1},{"x":-205,"z":98,"w":44,"d":28,"a":0.35},{"x":-220,"z":192,"w":52,"d":30,"a":0.3},{"x":-150,"z":165,"w":36,"d":26,"a":-0.15},{"x":205,"z":120,"w":44,"d":30,"a":0.05}],"streets":{"main":{"w":7,"kind":"main","pts":[[-152,112],[-120,92],[-90,72],[-62,52],[-40,33],[-20,15],[-8,3]]},"east":{"w":5.5,"kind":"street","pts":[[18,-11],[32,-20],[47,-33],[60,-50],[68,-74],[74,-110]]},"lane":{"w":5,"kind":"street","pts":[[5,9],[8,26],[15,42],[28,58],[50,72]]},"alley1":{"w":3,"kind":"alley","pts":[[-46,38],[-52,20],[-46,2],[-32,-13],[-16,-26],[-6,-40]]},"alley2":{"w":3,"kind":"alley","pts":[[-6,-40],[10,-47],[27,-44],[42,-35]]},"alley3":{"w":2.8,"kind":"alley","pts":[[56,-44],[45,-57],[42,-75],[50,-92],[64,-99]]},"alley4":{"w":3,"kind":"alley","pts":[[-28,22],[-25,38],[-11,47],[3,43],[11,37]]},"alley5":{"w":3,"kind":"alley","pts":[[37,-24],[41,-5],[37,14],[24,31],[14,37]]},"gateRd":{"w":4.5,"kind":"dirt","pts":[[-152,112],[-185,130],[-235,148],[-320,166],[-430,172]]},"farmRd":{"w":4,"kind":"dirt","pts":[[50,72],[78,88],[115,98],[170,95],[250,78]]},"mtnRd":{"w":4,"kind":"dirt","pts":[[74,-110],[82,-150],[100,-200],[130,-255],[175,-305]]},"track":{"w":3,"kind":"dirt","pts":[[-120,92],[-112,130],[-96,172],[-80,215]]}},"types":{"guild":{"w":13,"d":13.5,"fl":2,"roof":"side","name":"모험가 길드","zone":"landmark"},"inn":{"w":14,"d":11,"fl":3,"roof":"side","name":"여관","zone":"commerce"},"restaurant":{"w":10,"d":9,"fl":2,"roof":"front","name":"식당","zone":"commerce"},"store":{"w":8.4,"d":7.5,"fl":2,"roof":"side","name":"잡화점","zone":"commerce"},"tailor":{"w":6.4,"d":8.9,"fl":3,"roof":"front","name":"재봉점(상가주택)","zone":"commerce"},"townhouse":{"w":6.4,"d":8.9,"fl":3,"roof":"front","name":"상가주택","zone":"commerce"},"shop":{"w":8,"d":7.5,"fl":2,"roof":"side","name":"상점","zone":"commerce"},"herbalist":{"w":7,"d":7.5,"fl":2,"roof":"front","name":"약초상","zone":"commerce"},"alchemy":{"w":7.5,"d":8,"fl":2,"roof":"front","name":"연금술 공방","zone":"craft"},"arcane":{"w":8,"d":8,"fl":2,"roof":"side","name":"마법 공방","zone":"craft"},"smithy":{"w":11,"d":8.5,"fl":2,"roof":"front","name":"대장간","zone":"craft"},"workshop":{"w":9,"d":8,"fl":1,"roof":"side","name":"목공 작업장","zone":"craft"},"guard":{"w":6,"d":6,"fl":1,"roof":"tower","name":"경비초소","zone":"civic"},"house_s":{"w":6,"d":7,"fl":2,"roof":"front","name":"주택(소)","zone":"res"},"house_m":{"w":7.5,"d":8.5,"fl":2,"roof":"side","name":"주택(중)","zone":"res"},"farm":{"w":10,"d":8,"fl":1,"roof":"side","name":"농가","zone":"rural"},"barn":{"w":8,"d":12,"fl":1,"roof":"front","name":"헛간","zone":"rural"},"stall":{"w":3,"d":2.4,"fl":0,"roof":"stall","name":"노점","zone":"market"}},"buildings":[{"id":"guild_01","type":"guild","x":6,"z":-24.9,"rot":0,"w":18,"d":13,"floors":1,"roof":"side","name":"모험가 길드"},{"id":"restaurant_01","type":"restaurant","x":18.01,"z":11.38,"rot":-142,"w":11,"d":10,"floors":2,"roof":"front","name":"식당"},{"id":"guard_01","type":"guard","x":-149.08,"z":101.53,"rot":31.8,"w":7,"d":7,"floors":1,"roof":"tower","name":"경비초소 (정문)"},{"id":"inn_01","type":"inn","x":-105.99,"z":94.63,"rot":-146.7,"w":15,"d":12,"floors":3,"roof":"side","name":"여관"},{"id":"smithy_01","type":"smithy","x":-82.88,"z":78.45,"rot":-145.4,"w":12,"d":11,"floors":1,"roof":"side","name":"대장간"},{"id":"herbalist_01","type":"herbalist","x":-58.72,"z":37.78,"rot":40.9,"w":8.5,"d":10,"floors":2,"roof":"front","name":"약초상"},{"id":"tailor_01","type":"tailor","x":-38.8,"z":43.77,"rot":-138.2,"w":9,"d":10,"floors":2,"roof":"front","name":"재봉점"},{"id":"store_01","type":"store","x":-22.09,"z":4.68,"rot":44.9,"w":10,"d":10,"floors":2,"roof":"side","name":"잡화점"},{"id":"arcane_01","type":"arcane","x":29.69,"z":-9.28,"rot":-147.9,"w":9,"d":9,"floors":2,"roof":"side","name":"마법 공방"},{"id":"alchemy_01","type":"alchemy","x":47.82,"z":-22.47,"rot":-137.4,"w":9,"d":10,"floors":2,"roof":"front","name":"연금술 공방"},{"id":"workshop_01","type":"workshop","x":0.02,"z":24.46,"rot":102.9,"w":9,"d":9,"floors":1,"roof":"side","name":"목공 작업장"},{"id":"guard_02","type":"guard","x":64.08,"z":-88.31,"rot":80.8,"w":7,"d":7,"floors":1,"roof":"tower","name":"경비초소 (산길)"},{"id":"townhouse_01","type":"townhouse","x":-14,"z":-10.98,"rot":70.8,"w":9.68,"d":10.01,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_02","type":"townhouse","x":-142.31,"z":94.68,"rot":31.8,"w":9.73,"d":11.33,"floors":2,"roof":"front","name":"상가주택"},{"id":"townhouse_03","type":"townhouse","x":-131.96,"z":89.7,"rot":32.2,"w":8.18,"d":9.12,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_04","type":"townhouse","x":-123.63,"z":84.19,"rot":32.9,"w":6.86,"d":9.36,"floors":3,"roof":"front","name":"상가주택"},{"id":"workshop_02","type":"workshop","x":-117.74,"z":78.4,"rot":33.3,"w":8.78,"d":11.05,"floors":2,"roof":"front","name":"목공 작업장"},{"id":"townhouse_05","type":"townhouse","x":-110.4,"z":73.67,"rot":33.7,"w":8.08,"d":11.56,"floors":2,"roof":"front","name":"상가주택"},{"id":"house_m_01","type":"house_m","x":-102.85,"z":70.33,"rot":34.1,"w":7.46,"d":9.46,"floors":2,"roof":"side","name":"주택(중)"},{"id":"house_m_02","type":"house_m","x":-93.96,"z":63.29,"rot":34.6,"w":8.44,"d":10.92,"floors":2,"roof":"front","name":"주택(중)"},{"id":"townhouse_06","type":"townhouse","x":-87.01,"z":58.07,"rot":34.7,"w":8.33,"d":10.49,"floors":2,"roof":"side","name":"상가주택"},{"id":"townhouse_07","type":"townhouse","x":-43.06,"z":23.5,"rot":41.4,"w":8.24,"d":9.39,"floors":3,"roof":"front","name":"상가주택"},{"id":"townhouse_08","type":"townhouse","x":-37.24,"z":18.56,"rot":41.7,"w":6.28,"d":9.25,"floors":2,"roof":"side","name":"상가주택"},{"id":"townhouse_09","type":"townhouse","x":-28.77,"z":12.31,"rot":42.7,"w":6.32,"d":7.45,"floors":2,"roof":"front","name":"상가주택"},{"id":"shop_01","type":"shop","x":-141.5,"z":116.09,"rot":-148.2,"w":9.54,"d":10.33,"floors":2,"roof":"front","name":"상점"},{"id":"townhouse_10","type":"townhouse","x":-130.85,"z":110.35,"rot":-148.2,"w":9.6,"d":11.65,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_11","type":"townhouse","x":-124.64,"z":105.6,"rot":-147.9,"w":5.35,"d":9.35,"floors":2,"roof":"side","name":"상가주택"},{"id":"house_m_03","type":"house_m","x":-95.39,"z":87.27,"rot":-146.1,"w":8.27,"d":11.05,"floors":2,"roof":"front","name":"주택(중)"},{"id":"townhouse_12","type":"townhouse","x":-73.06,"z":72.01,"rot":-145.2,"w":9.05,"d":10.16,"floors":2,"roof":"front","name":"상가주택"},{"id":"shop_02","type":"shop","x":-65.68,"z":67.21,"rot":-144.2,"w":7.54,"d":11.65,"floors":3,"roof":"front","name":"상점"},{"id":"townhouse_13","type":"townhouse","x":-59.02,"z":61.97,"rot":-142.7,"w":8.56,"d":11.47,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_14","type":"townhouse","x":-52.58,"z":56.84,"rot":-140.6,"w":6.52,"d":11.24,"floors":2,"roof":"side","name":"상가주택"},{"id":"shop_03","type":"shop","x":-47,"z":51.09,"rot":-139,"w":8.68,"d":10.06,"floors":3,"roof":"front","name":"상점"},{"id":"townhouse_15","type":"townhouse","x":-18.98,"z":27.31,"rot":-137.7,"w":7.44,"d":11.43,"floors":2,"roof":"front","name":"상가주택"},{"id":"townhouse_16","type":"townhouse","x":-13.46,"z":21.37,"rot":-136.4,"w":7.28,"d":10.35,"floors":2,"roof":"front","name":"상가주택"},{"id":"townhouse_17","type":"townhouse","x":21.2,"z":-21.58,"rot":31.7,"w":7.79,"d":8.33,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_18","type":"townhouse","x":28.64,"z":-27.78,"rot":37.3,"w":8.7,"d":9.41,"floors":3,"roof":"front","name":"상가주택"},{"id":"townhouse_19","type":"townhouse","x":44.87,"z":-42.67,"rot":48.8,"w":8.06,"d":9.17,"floors":2,"roof":"front","name":"상가주택"},{"id":"house_m_04","type":"house_m","x":55.48,"z":-58.86,"rot":68.6,"w":6.01,"d":9.17,"floors":1,"roof":"side","name":"주택(중)"},{"id":"townhouse_20","type":"townhouse","x":57.42,"z":-66.97,"rot":74.1,"w":7.34,"d":10.5,"floors":2,"roof":"front","name":"상가주택"},{"id":"house_m_05","type":"house_m","x":60.21,"z":-75.91,"rot":76.1,"w":6.97,"d":9.44,"floors":2,"roof":"front","name":"주택(중)"},{"id":"shop_04","type":"shop","x":54.76,"z":-29.97,"rot":-132.5,"w":8.56,"d":9.28,"floors":3,"roof":"front","name":"상점"},{"id":"townhouse_21","type":"townhouse","x":61.59,"z":-36.53,"rot":-127.4,"w":8.64,"d":10.53,"floors":3,"roof":"side","name":"상가주택"},{"id":"townhouse_22","type":"townhouse","x":66.71,"z":-44.89,"rot":-119.7,"w":8.48,"d":9.77,"floors":3,"roof":"front","name":"상가주택"},{"id":"townhouse_23","type":"townhouse","x":69.95,"z":-53.65,"rot":-110.6,"w":7,"d":8.55,"floors":2,"roof":"side","name":"상가주택"},{"id":"townhouse_24","type":"townhouse","x":72.78,"z":-62.16,"rot":-105.9,"w":8.86,"d":9.06,"floors":2,"roof":"side","name":"상가주택"},{"id":"house_s_01","type":"house_s","x":74.37,"z":-70.15,"rot":-104.1,"w":6.33,"d":8.13,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_06","type":"house_m","x":77.36,"z":-76.92,"rot":-101.5,"w":7.3,"d":9.88,"floors":1,"roof":"side","name":"주택(중)"},{"id":"house_m_07","type":"house_m","x":78.38,"z":-85.54,"rot":-99.2,"w":8.42,"d":8.91,"floors":1,"roof":"front","name":"주택(중)"},{"id":"house_m_08","type":"house_m","x":79.98,"z":-98.01,"rot":-98.2,"w":7.43,"d":8.83,"floors":2,"roof":"front","name":"주택(중)"},{"id":"workshop_03","type":"workshop","x":13.96,"z":23.49,"rot":-74.5,"w":8.55,"d":6.54,"floors":1,"roof":"front","name":"목공 작업장"},{"id":"townhouse_25","type":"townhouse","x":21.3,"z":38.58,"rot":-58.3,"w":5.92,"d":8.35,"floors":2,"roof":"front","name":"상가주택"},{"id":"house_m_09","type":"house_m","x":27.61,"z":47.04,"rot":-49.5,"w":7.11,"d":8.29,"floors":2,"roof":"side","name":"주택(중)"},{"id":"house_m_10","type":"house_m","x":36.97,"z":54.34,"rot":-34.6,"w":6.65,"d":10.71,"floors":1,"roof":"side","name":"주택(중)"},{"id":"workshop_04","type":"workshop","x":45.06,"z":60.71,"rot":-29.7,"w":6.55,"d":8.32,"floors":1,"roof":"side","name":"목공 작업장"},{"id":"workshop_05","type":"workshop","x":-1.58,"z":15.02,"rot":97.8,"w":6.15,"d":9.09,"floors":1,"roof":"front","name":"목공 작업장"},{"id":"workshop_06","type":"workshop","x":2.08,"z":34.18,"rot":110.4,"w":8,"d":10.65,"floors":1,"roof":"front","name":"목공 작업장"},{"id":"townhouse_26","type":"townhouse","x":9.46,"z":48.17,"rot":123,"w":7.91,"d":9.81,"floors":2,"roof":"side","name":"상가주택"},{"id":"workshop_07","type":"workshop","x":14.62,"z":55.85,"rot":128.8,"w":8.63,"d":10.94,"floors":1,"roof":"side","name":"목공 작업장"},{"id":"townhouse_27","type":"townhouse","x":25.18,"z":65.54,"rot":142.2,"w":8.11,"d":9.14,"floors":2,"roof":"front","name":"상가주택"},{"id":"workshop_08","type":"workshop","x":33.72,"z":72.02,"rot":149.2,"w":9.87,"d":10.25,"floors":1,"roof":"front","name":"목공 작업장"},{"id":"house_s_02","type":"house_s","x":-57.65,"z":23.56,"rot":99.8,"w":6.3,"d":8.11,"floors":1,"roof":"side","name":"주택(소)"},{"id":"house_s_03","type":"house_s","x":-55.64,"z":10.68,"rot":72,"w":5.76,"d":6.26,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_11","type":"house_m","x":-53.77,"z":2.69,"rot":63.1,"w":8.44,"d":8.67,"floors":2,"roof":"side","name":"주택(중)"},{"id":"townhouse_28","type":"townhouse","x":-47.97,"z":-4.89,"rot":51.7,"w":7.16,"d":6.82,"floors":1,"roof":"front","name":"상가주택"},{"id":"house_m_12","type":"house_m","x":-41.73,"z":-12.05,"rot":43.4,"w":7.07,"d":8.3,"floors":2,"roof":"side","name":"주택(중)"},{"id":"house_s_04","type":"house_s","x":-34.68,"z":-17.23,"rot":42.4,"w":8.18,"d":6.06,"floors":2,"roof":"side","name":"주택(소)"},{"id":"townhouse_29","type":"townhouse","x":-24.45,"z":-25.28,"rot":37.5,"w":8.46,"d":6.11,"floors":2,"roof":"side","name":"상가주택"},{"id":"house_s_05","type":"house_s","x":-16.78,"z":-33.1,"rot":54.4,"w":8,"d":5.93,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_s_06","type":"house_s","x":-45.62,"z":11.79,"rot":-110.9,"w":4.97,"d":4.85,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_13","type":"house_m","x":-33.09,"z":-3.89,"rot":-137,"w":7.96,"d":7.46,"floors":1,"roof":"front","name":"주택(중)"},{"id":"house_s_07","type":"house_s","x":-27.2,"z":-9.82,"rot":-139,"w":5.97,"d":7.22,"floors":1,"roof":"side","name":"주택(소)"},{"id":"house_m_14","type":"house_m","x":-11.04,"z":-22.63,"rot":-132,"w":6.77,"d":8.05,"floors":1,"roof":"front","name":"주택(중)"},{"id":"house_s_08","type":"house_s","x":-4.74,"z":-47.77,"rot":28.4,"w":5.61,"d":8.73,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_15","type":"house_m","x":1.43,"z":-51.02,"rot":24.5,"w":6.25,"d":8.32,"floors":2,"roof":"front","name":"주택(중)"},{"id":"house_m_16","type":"house_m","x":11.92,"z":-52.68,"rot":1.9,"w":8.08,"d":6.75,"floors":2,"roof":"side","name":"주택(중)"},{"id":"house_m_17","type":"house_m","x":25.06,"z":-50.37,"rot":-17.3,"w":8.39,"d":6.58,"floors":1,"roof":"front","name":"주택(중)"},{"id":"house_s_09","type":"house_s","x":36.8,"z":-45.71,"rot":-32.4,"w":6.31,"d":7.74,"floors":1,"roof":"front","name":"주택(소)"},{"id":"house_s_10","type":"house_s","x":1.47,"z":-37.64,"rot":-151.3,"w":6.85,"d":6.64,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_s_11","type":"house_s","x":16.46,"z":-41.68,"rot":170,"w":7.48,"d":5.77,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_s_12","type":"house_s","x":25.97,"z":-38.76,"rot":156.7,"w":6.93,"d":6.05,"floors":2,"roof":"side","name":"주택(소)"},{"id":"townhouse_30","type":"townhouse","x":39.97,"z":-56.59,"rot":112.1,"w":8.3,"d":6.15,"floors":2,"roof":"front","name":"상가주택"},{"id":"house_m_18","type":"house_m","x":36.04,"z":-69.51,"rot":92.7,"w":7.7,"d":7.84,"floors":2,"roof":"front","name":"주택(중)"},{"id":"house_m_19","type":"house_m","x":37.38,"z":-80.57,"rot":73.8,"w":8.23,"d":8.12,"floors":1,"roof":"side","name":"주택(중)"},{"id":"house_m_20","type":"house_m","x":43.4,"z":-93.32,"rot":53.2,"w":7.04,"d":8.4,"floors":2,"roof":"side","name":"주택(중)"},{"id":"townhouse_31","type":"townhouse","x":50.38,"z":-98.93,"rot":29.1,"w":5.58,"d":6.6,"floors":2,"roof":"side","name":"상가주택"},{"id":"house_s_13","type":"house_s","x":47.26,"z":-64.86,"rot":-77.5,"w":6.28,"d":5.55,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_s_14","type":"house_s","x":46.37,"z":-72.97,"rot":-93.4,"w":6.05,"d":4.96,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_s_15","type":"house_s","x":50.33,"z":-83.25,"rot":-117.5,"w":6.29,"d":6.7,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_s_16","type":"house_s","x":-11.61,"z":41.18,"rot":-19.3,"w":4.51,"d":6.74,"floors":1,"roof":"front","name":"주택(소)"},{"id":"house_s_17","type":"house_s","x":-29.1,"z":41.15,"rot":124.4,"w":7.33,"d":6.53,"floors":1,"roof":"front","name":"주택(소)"},{"id":"house_s_18","type":"house_s","x":-21.82,"z":47.66,"rot":146.4,"w":5.71,"d":6.24,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_21","type":"house_m","x":-10.14,"z":53.27,"rot":178.6,"w":7.97,"d":8.71,"floors":1,"roof":"side","name":"주택(중)"},{"id":"house_s_19","type":"house_s","x":45.87,"z":-11.32,"rot":-80.1,"w":6.45,"d":6.64,"floors":1,"roof":"front","name":"주택(소)"},{"id":"house_s_20","type":"house_s","x":46.99,"z":0.08,"rot":-95,"w":5.89,"d":8.59,"floors":2,"roof":"front","name":"주택(소)"},{"id":"house_m_22","type":"house_m","x":44.94,"z":7.98,"rot":-104.6,"w":7.03,"d":7.63,"floors":1,"roof":"front","name":"주택(중)"},{"id":"house_s_21","type":"house_s","x":41.01,"z":16.22,"rot":-115.8,"w":7.53,"d":5.7,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_m_23","type":"house_m","x":36.64,"z":25.11,"rot":-126.9,"w":7.49,"d":7.19,"floors":2,"roof":"front","name":"주택(중)"},{"id":"house_m_24","type":"house_m","x":30.14,"z":33.66,"rot":-134.9,"w":6.92,"d":8.56,"floors":1,"roof":"side","name":"주택(중)"},{"id":"house_s_22","type":"house_s","x":35.82,"z":-2.04,"rot":86.2,"w":5.5,"d":6.08,"floors":1,"roof":"side","name":"주택(소)"},{"id":"house_m_25","type":"house_m","x":33.94,"z":4.64,"rot":76.7,"w":7.11,"d":7.97,"floors":2,"roof":"side","name":"주택(중)"},{"id":"house_s_23","type":"house_s","x":30.58,"z":15.31,"rot":58.3,"w":7.79,"d":5.78,"floors":2,"roof":"side","name":"주택(소)"},{"id":"house_s_24","type":"house_s","x":24.29,"z":21.51,"rot":48.8,"w":5.61,"d":8.93,"floors":2,"roof":"front","name":"주택(소)"},{"id":"barn_01","type":"barn","x":-88.03,"z":144.94,"rot":22.9,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"farm_01","type":"farm","x":8,"z":148,"rot":-5.7,"w":10.37,"d":7.71,"floors":1,"roof":"side","name":"농가"},{"id":"barn_02","type":"barn","x":20.94,"z":149.3,"rot":-5.7,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"farm_02","type":"farm","x":70,"z":155,"rot":5.7,"w":9.14,"d":7.34,"floors":1,"roof":"side","name":"농가"},{"id":"barn_03","type":"barn","x":82.94,"z":153.7,"rot":5.7,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"farm_03","type":"farm","x":180,"z":40,"rot":34.4,"w":10.24,"d":7.63,"floors":1,"roof":"side","name":"농가"},{"id":"barn_04","type":"barn","x":190.73,"z":32.66,"rot":34.4,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"farm_04","type":"farm","x":-250,"z":135,"rot":17.2,"w":9.26,"d":8.03,"floors":1,"roof":"side","name":"농가"},{"id":"barn_05","type":"barn","x":-237.58,"z":131.16,"rot":17.2,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"farm_05","type":"farm","x":135,"z":115,"rot":11.5,"w":9.51,"d":7.36,"floors":1,"roof":"side","name":"농가"},{"id":"barn_06","type":"barn","x":147.74,"z":112.42,"rot":11.5,"w":8,"d":10,"floors":1,"roof":"front","name":"헛간"},{"id":"stall_01","type":"stall","x":14.81,"z":-1.15,"rot":-95.4,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_02","type":"stall","x":10.46,"z":2.71,"rot":-134.2,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_03","type":"stall","x":1.54,"z":2.71,"rot":134.9,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_04","type":"stall","x":-1.88,"z":0.25,"rot":117.8,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_05","type":"stall","x":-66.76,"z":48.46,"rot":-67.1,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_06","type":"stall","x":-67.57,"z":53.83,"rot":-130.1,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"},{"id":"stall_07","type":"stall","x":-72.73,"z":55.55,"rot":166.9,"w":3.2,"d":2.4,"floors":0,"roof":"stall","name":"노점"}]};
const co=Math.cos(TOWN_V14_YAW),si=Math.sin(TOWN_V14_YAW),[ox,oz]=TOWN_V14_ORIGIN;
export const townProject=(x,z)=>[ox+x*co+z*si,oz-x*si+z*co];
export const townLocal=(x,z)=>{const a=x-ox,b=z-oz;return [a*co-b*si,a*si+b*co]};
const L=TOWN_V14_LAYOUT,SQ=L.square,byId=new Map(L.buildings.map(b=>[b.id,b]));
const segDist=(p,a,b)=>{const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*z)};
const roads=Object.entries(L.streets).map(([id,s])=>({...s,id,worldId:'town-v14-'+id,worldPts:s.pts.map(p=>townProject(...p))}));
const roadDist=p=>Math.min(...roads.flatMap(s=>s.pts.slice(1).map((b,i)=>segDist(p,s.pts[i],b))));
function front(b,x,z){const r=b.rot*Math.PI/180;return [b.x+x*Math.cos(r)+z*Math.sin(r),b.z-x*Math.sin(r)+z*Math.cos(r)]}
function rect(p,b,m=0){const r=b.rot*Math.PI/180,x=p[0]-b.x,z=p[1]-b.z;return Math.abs(x*Math.cos(r)-z*Math.sin(r))<b.w/2+m&&Math.abs(x*Math.sin(r)+z*Math.cos(r))<b.d/2+m}
function anchorCandidates(id,side=0){const b=byId.get(id);if(!b)throw Error('Unknown town building: '+id);const out=[];for(let d=2.6;d<=10;d+=.5)for(const off of [0,-.8,.8,-1.6,1.6,-2.4,2.4]){const p=front(b,side+off,b.d/2+d);if(L.buildings.some(b=>rect(p,b,1))||Math.hypot(p[0]-SQ.x,p[1]-SQ.z)<3.8)continue;out.push({p,score:roadDist(p)+d*.55+Math.abs(off)*.25})}return out.sort((a,b)=>a.score-b.score).map(x=>x.p)}
function anchor(id,side=0){const b=byId.get(id);return anchorCandidates(id,side)[0]??front(b,side,b.d/2+4)}
export function townV14BuildingCandidates(id,side=0){return anchorCandidates(id,side).map(p=>townProject(...p))}
const localPlaces={
start:L.streets.main.pts[0],plaza:[SQ.x-6,SQ.z+4],clearing:[-18,3],rest:[-8,5],
market:anchor('store_01'),workshop:anchor('smithy_01'),northTrade:anchor('shop_04'),guild:anchor('guild_01',-1.8),guild_board:front(byId.get('guild_01'),3.6,byId.get('guild_01').d/2+4.1),
inn:anchor('inn_01',2.1),restaurant:anchor('restaurant_01'),herbalist:anchor('herbalist_01'),tailor:anchor('tailor_01'),carpenter:anchor('workshop_01'),arcane:anchor('arcane_01'),alchemy:anchor('alchemy_01'),guard_gate:anchor('guard_01'),guard_hill:anchor('guard_02'),farm:anchor('farm_01'),market_square:[L.open[0].x+2,L.open[0].z-2],upperPromenade:anchor('guard_02',2),
home:anchor('house_m_01'),home_smith:anchor('house_m_03'),home_guild:anchor('house_s_10'),home_inn:anchor('house_m_02'),home_herbalist:anchor('house_s_02'),home_tailor:anchor('house_s_17'),home_carpenter:anchor('house_m_09'),home_arcane:anchor('house_m_18'),home_alchemy:anchor('house_m_19'),home_farmer:anchor('farm_01',1),home_restaurant:anchor('house_m_14'),home_resident:anchor('house_s_06'),home_guard:anchor('house_m_08')};
export function townV14Excludes(x,z,margin=0){const p=townLocal(x,z);if(p[0]<-350-margin||p[0]>350+margin||p[1]<-350-margin||p[1]>350+margin)return false;
return L.buildings.some(b=>rect(p,b,margin+1))||[SQ,...L.open.map(o=>({...o,rx:o.r,rz:o.r}))].some(o=>((p[0]-o.x)/(o.rx+margin))**2+((p[1]-o.z)/(o.rz+margin))**2<=1)||L.fields.some(f=>rect(p,{...f,rot:-f.a*180/Math.PI},margin))||Object.values(localPlaces).some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<margin+1.5)||roads.some(s=>s.pts.slice(1).some((b,i)=>segDist(p,s.pts[i],b)<s.w/2+margin+1))}
export function townV14BuildingAnchor(id,side=0){if(!byId.has(id))throw Error('Unknown town building: '+id);return townProject(...anchor(id,side))}
export function createTownV14Layout(){const places=Object.fromEntries(Object.entries(localPlaces).map(([k,p])=>[k,townProject(...p)]));const corners=L.buildings.flatMap(b=>[-1,1].flatMap(i=>[-1,1].map(j=>townProject(...front(b,b.w/2*i,b.d/2*j)))));const bounds={x0:Math.floor(Math.min(...corners.map(p=>p[0])))-20,x1:Math.ceil(Math.max(...corners.map(p=>p[0])))+20,z0:Math.floor(Math.min(...corners.map(p=>p[1])))-20,z1:Math.ceil(Math.max(...corners.map(p=>p[1])))+20};const h=byId.get('herbalist_01'),g=front(h,-5,h.d/2+7);
return {revision:TOWN_V14_REVISION,vegetationDensityFields:[{center:townProject(SQ.x,SQ.z),innerRadius:22,outerRadius:145,patchSize:6,threshold:.65}],buildings:L.buildings.map(b=>({id:b.id,type:b.type,name:b.name,zone:L.types[b.type].zone})),streets:roads,places,spawn:places.start,lookAt:townProject(...L.streets.main.pts[1]),waypoint:townProject(SQ.x+7,SQ.z+2),bounds,gatherables:[...[-1.5,0,1.5].map((x,i)=>({id:'starter-mugwort-'+i,kind:'mugwort',position:townProject(g[0]+x,g[1]-2)})),...[-3,3].map((x,i)=>{const farm=byId.get('farm_01'),f=[...L.fields].sort((a,b)=>Math.hypot(a.x-farm.x,a.z-farm.z)-Math.hypot(b.x-farm.x,b.z-farm.z))[0];return {id:'starter-farm-mushroom-'+i,kind:'farm_mushroom',position:townProject(f.x+x*Math.cos(f.a),f.z-x*Math.sin(f.a))}})]}}
// Interaction coordinates are derived from the same transform and dimensions as
// the registered prop collider. Approaches are candidates, not validated routes.
export function townV14ContactAnchor(placement,{buildingId,slot,kind,side=1,seatFacing=0},ground){
 const {position:[x,y,z],rotation:[,yaw]}=placement.transform;
 const [w,h,d]=placement.shape.size;
 if(![x,y,z,yaw,w,h,d].every(Number.isFinite)||Math.min(w,h,d)<=0||![1,-1].includes(side))throw Error('Invalid town contact prop: '+placement.id);
 const co=Math.cos(yaw),si=Math.sin(yaw);
 const point=(lx,lz)=>{const px=x+co*lx+si*lz,pz=z-si*lx+co*lz;return [px,ground(px,pz),pz]};
 const approaches=[];
 for(const gap of [.65,.9,1.2,1.6])for(const lx of [0,-.4,.4,-.8,.8]){
  const p=point(lx,side*(d/2+gap));
  if(p.every(Number.isFinite))approaches.push({position:p,facing:yaw+Math.atan2(-lx,-side*(d/2+gap))});
 }
 const contact=[x,y+h/2,z];
 return {id:buildingId+':'+slot,buildingId,placementId:placement.id,kind,revision:TOWN_V14_REVISION,contact,approaches,capacity:1,clearance:.4,facing:kind==='seat'?yaw+seatFacing:yaw+(side===1?Math.PI:0)};
}
export async function createTownV14Visuals(THREE,ground,{GLTFLoader=null,anisotropy=4,yieldFrame=async()=>{},progress=()=>{}}={}){
const H=(x,z)=>ground(...townProject(x,z)),SQH=H(SQ.x,SQ.z);const root=new THREE.Group();root.name='starter-town-v14';root.position.set(ox,0,oz);root.rotation.y=TOWN_V14_YAW;
const collisions=[],windowAnchors=[],authoredLights=[],mixers=[];let activeId='',propIndex=0;
const authored=new Map();let pigment=null;
if(GLTFLoader){const results=await Promise.allSettled([loadArchitecturePigments(THREE,anisotropy),...Object.entries(AUTHORED_BUILDINGS).map(async ([id,d])=>[id,await loadAuthoredArchitecture(GLTFLoader,d.asset)])]);if(results[0].status==='fulfilled')pigment=results[0].value;else console.error('[Architecture pigment]',results[0].reason);for(const r of results.slice(1)){if(r.status==='fulfilled'&&r.value[1])authored.set(...r.value);else if(r.status==='rejected')console.error('[Architecture asset; legacy fallback]',r.reason)}}
function propId(kind){return activeId+'-prop-'+kind+'-'+propIndex++}
function propBox(m,x,y,z,w,h,d,kind,ry=0){if(w>0&&h>0&&d>0)return collisionBox(C(m,x,y,z,ry),0,0,0,w,h,d,propId(kind))}
function propCylinder(m,x,y,z,r,h,kind){collisionCylinder(m,x,y,z,r,h,propId(kind))}
function transform(m,x,y,z,extraYaw=0){const v=new THREE.Vector3(x,y,z).applyMatrix4(m),a=m.elements,[wx,wz]=townProject(v.x,v.z);return {position:[wx,v.y,wz],rotation:[0,Math.atan2(a[8],a[10])+TOWN_V14_YAW+extraYaw,0],scale:[1,1,1]}}
function spec(id,shape,t){const p={id:'v14-'+id,shape,transform:t,physics:'solid',material:'v14-collision',policy:surfacePolicy()};collisions.push(p);return p}
function collisionBox(m,x,y,z,w,h,d,id){return spec(id,{type:'box',size:[w,h,d]},transform(m,x,y,z))}
function contact(p,slot,kind,side=1,seatFacing=0){p.contactAnchor=townV14ContactAnchor(p,{buildingId:activeId,slot,kind,side,seatFacing},ground);return p}
function collisionCylinder(m,x,y,z,r,h,id){spec(id,{type:'cylinder',radius:r,height:h},transform(m,x,y,z))}
function collisionProfile(m,y,sections,width,id){spec(id,{type:'profile',sections,width},transform(m,0,y,0,Math.PI/2))}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let rng=mulberry32(12);const R=(a,b)=>a+(b-a)*rng(),pick=a=>a[Math.floor(rng()*a.length)],PI=Math.PI;
const sstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const _e=new THREE.Euler(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3();
function M(x=0,y=0,z=0,ry=0,rx=0,rz=0,sx=1,sy=1,sz=1){_e.set(rx,ry,rz,'YXZ');_q.setFromEuler(_e);return new THREE.Matrix4().compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz))}
const C=(m,...a)=>m.clone().multiply(M(...a)),I=new THREE.Matrix4();
const col=(h,j=0.03)=>new THREE.Color(h).multiplyScalar(1+R(-j,j));
function hexA(h,a){const n=parseInt(h.slice(1),16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}

/* ---------- soft painted textures ---------- */
function tex(S,draw){const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');draw(g,S);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,anisotropy);return t}
function soft(g,S,n,cols,r0,r1,a0,a1){for(let i=0;i<n;i++){const x=rng()*S,y=rng()*S,r=R(r0,r1),c=pick(cols),a=R(a0,a1);for(const ox of[-S,0,S])for(const oy of[-S,0,S]){const X=x+ox,Y=y+oy;if(X+r<0||X-r>S||Y+r<0||Y-r>S)continue;const gr=g.createRadialGradient(X,Y,0,X,Y,r);gr.addColorStop(0,hexA(c,a));gr.addColorStop(1,hexA(c,0));g.fillStyle=gr;g.fillRect(X-r,Y-r,2*r,2*r)}}}
function texWH(W,Hh,draw){const c=document.createElement('canvas');c.width=W;c.height=Hh;const g=c.getContext('2d');draw(g,W,Hh);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,anisotropy);return t}
function strokes(g,S,n,cols,l0,l1,w0,w1,a0,a1,ang=null){for(let i=0;i<n;i++){const x=rng()*S,y=rng()*S,l=R(l0,l1),a=ang===null?R(0,PI*2):ang+R(-0.3,0.3);g.strokeStyle=hexA(pick(cols),R(a0,a1));g.lineWidth=R(w0,w1);g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}}
const TX={
 plaster:tex(512,(g,S)=>{g.fillStyle='#fbf3e3';g.fillRect(0,0,S,S);soft(g,S,70,['#ffffff','#f3e2c2','#efe6d8','#e8dcc4','#f6ecd8'],50,160,0.22,0.5);
   strokes(g,S,520,['#fffaf0','#e6d4b2','#f0e2c8'],10,36,4,9,0.05,0.12);soft(g,S,10,['#d9c7a6'],20,60,0.12,0.22);
   for(let i=0;i<5;i++){let x=rng()*S,y=rng()*S;g.strokeStyle='rgba(150,125,95,.18)';g.lineWidth=1.2;g.beginPath();g.moveTo(x,y);for(let k=0;k<4;k++){x+=R(-10,10);y+=R(6,14);g.lineTo(x,y)}g.stroke()}}),
 stone:tex(512,(g,S)=>{g.fillStyle='#8e877c';g.fillRect(0,0,S,S);const rows=5;let y=0;for(let r=0;r<rows;r++){const h=S/rows;let x=r%2?-70:0;while(x<S){const w=R(100,180);const c=pick(['#e3ddd2','#d8d1c4','#cfc8bb','#e8e2d6','#d2cdc4','#dcd3c1']);
   for(const ox of[0,-S]){const X=x+ox+4,Y=y+4,Wd=w-8,Hh=h-8;if(X>S||X+Wd<0)continue;g.fillStyle=c;g.beginPath();g.roundRect(X,Y,Wd,Hh,14);g.fill();const gr=g.createLinearGradient(X,Y,X+Wd*0.3,Y+Hh);gr.addColorStop(0,'rgba(255,255,255,.35)');gr.addColorStop(0.5,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(70,60,50,.22)');g.fillStyle=gr;g.fill()}x+=w}y+=h}
   soft(g,S,24,['#8fae74','#f6f0e6','#9a907e'],20,70,0.08,0.18)}),
 wood:tex(256,(g,S)=>{g.fillStyle='#ece2d6';g.fillRect(0,0,S,S);soft(g,S,16,['#f8f2ea','#d8c8b6'],30,80,0.3,0.5);for(let i=0;i<26;i++){let y=rng()*S;g.strokeStyle=hexA(pick(['#9c8670','#b8a28a','#fffaf2']),R(0.25,0.5));g.lineWidth=R(1.2,3);g.beginPath();g.moveTo(0,y);for(let x=0;x<=S;x+=24){y+=R(-1.6,1.6);g.lineTo(x,y)}g.stroke()}
   for(let i=0;i<3;i++){const x=rng()*S,y=rng()*S;g.strokeStyle='rgba(110,85,60,.45)';g.lineWidth=2;g.beginPath();g.ellipse(x,y,R(8,14),R(3,5),0,0,PI*2);g.stroke()}}),
 planks:tex(256,(g,S)=>{const bw=S/4;for(let i=0;i<4;i++){const v=R(-14,14);g.fillStyle=`rgb(${236+v},${226+v},${212+v})`;g.fillRect(i*bw,0,bw,S);for(let k=0;k<5;k++){let x=i*bw+R(6,bw-6);g.strokeStyle='rgba(140,115,90,.28)';g.lineWidth=R(1,2);g.beginPath();g.moveTo(x,0);for(let y=0;y<=S;y+=24){x+=R(-0.8,0.8);g.lineTo(x,y)}g.stroke()}g.fillStyle='rgba(90,65,45,.5)';g.fillRect(i*bw,0,3,S)}}),
 tile:texWH(512,128,(g,W,Hh)=>{g.fillStyle='#6a4a3a';g.fillRect(0,0,W,Hh);const n=8,w=W/n;for(let i=0;i<n;i++){const v=R(-0.12,0.12),hu=R(-6,6);const base=[248,246,244].map(c=>Math.round(c*(1+v)));
   const gr=g.createLinearGradient(0,0,0,Hh);gr.addColorStop(0,`rgb(${base[0]+hu},${base[1]},${base[2]-hu})`);gr.addColorStop(0.7,`rgb(${base[0]-18+hu},${base[1]-20},${base[2]-22-hu})`);gr.addColorStop(1,`rgb(${base[0]-55},${base[1]-60},${base[2]-62})`);
   g.fillStyle=gr;g.beginPath();g.moveTo(i*w+3,0);g.lineTo(i*w+w-3,0);g.lineTo(i*w+w-3,Hh-18);g.quadraticCurveTo(i*w+w/2,Hh+6,i*w+3,Hh-18);g.closePath();g.fill();
   g.fillStyle='rgba(255,255,255,.22)';g.fillRect(i*w+6,4,w*0.25,Hh*0.5)}}),
 pave:tex(512,(g,S)=>{g.fillStyle='#b9a283';g.fillRect(0,0,S,S);let y=0;while(y<S){const h=Math.min(R(44,58),S-y);let x=R(0,40);const x0=x;while(x<x0+S){const l=R(52,86),v=R(-12,12),wm=rng()<0.2?10:0;
   for(const ox of[0,-S]){const X=x+ox+4,Y=y+4;g.fillStyle=`rgb(${232+v+wm},${220+v},${196+v-wm})`;g.beginPath();g.roundRect(X,Y,l-8,h-8,14);g.fill();const gr=g.createLinearGradient(0,Y,0,Y+h);gr.addColorStop(0,'rgba(255,250,240,.35)');gr.addColorStop(1,'rgba(110,90,65,.22)');g.fillStyle=gr;g.fill()}x+=l}y+=h}
   soft(g,S,26,['#9a8a6e','#f6efe0','#a8b890'],40,120,0.08,0.16)}),
 grass:tex(512,(g,S)=>{g.fillStyle='#8fc06c';g.fillRect(0,0,S,S);soft(g,S,70,['#a4cf7e','#7fb35e','#b6da8e','#86ba64'],50,160,0.3,0.55);strokes(g,S,900,['#b0d888','#6fa652'],5,12,2,3,0.15,0.35,-PI/2)}),
 glass:tex(128,(g,S)=>{const gr=g.createLinearGradient(0,0,0,S);gr.addColorStop(0,'#e8f4f6');gr.addColorStop(0.55,'#a8c8d4');gr.addColorStop(1,'#7c9fb2');g.fillStyle=gr;g.fillRect(0,0,S,S);g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.moveTo(20,0);g.lineTo(46,0);g.lineTo(-10,S);g.lineTo(-36,S);g.fill()}),
};
const kit=createArchitectureKit(THREE,authored.get('smithy_01'));
const kitUsage={};
const MT=Object.fromEntries(kit.materials);
function mk(k,o,uv=1){const m=new THREE.MeshStandardMaterial(Object.assign({roughness:0.9,metalness:0,vertexColors:true},o));m.userData.uv=uv;MT[k]=m;return m}
mk('plaster',{map:TX.plaster},3);mk('stone',{map:TX.stone},2.2);mk('wood',{map:TX.wood,roughness:0.85},1.2);mk('planks',{map:TX.planks},1.4);mk('tile',{map:TX.tile,roughness:0.75},1);
mk('paint',{roughness:0.8});mk('leaf',{roughness:0.95});mk('iron',{color:'#4f555c',metalness:0.5,roughness:0.5});mk('brass',{color:'#d8b45a',metalness:0.6,roughness:0.35});
mk('glass',{map:TX.glass,roughness:0.2,emissive:'#000000'},1);mk('cloth',{side:THREE.DoubleSide,roughness:0.95});mk('smoke',{roughness:1});mk('lamp',{color:'#fff1d6',emissive:'#000000'});

// Shared pigment palette: authored tint remains variation, not a second base color.
// Existing solid false windows are still opaque facade backing; real glTF glass retains Lite.
const retainedTextures=new Set(Object.values(TX)),pigmentNominal={};
if(pigment){
 const attach=(key,family,structure,nominal,brightness=1)=>{
  const m=MT[key],old=m.map,source=pigment[family];if(!source)return;
  m.map=structure&&old?pigmentWithStructure(THREE,old,source,anisotropy):source;
  retainedTextures.add(m.map);m.color.setRGB(brightness,brightness,brightness);m.needsUpdate=true;
  if(nominal)pigmentNominal[key]=new THREE.Color(nominal);
 };
 attach('plaster','plaster',false,'#f6ead0',1);
 attach('stone','stone',true,'#e3ddd2',.93);
 attach('wood','wood',false,'#7d5a3e',.68);
 attach('planks','wood',true,'#b08a62',.85);
 attach('tile','tile',true,'#d87048',.90);
 attach('iron','iron',false,'#4f555c',.70);MT.iron.roughness=.68;
 attach('brass','brass',false,null,.85);MT.brass.color.set('#d8b45a');
 attach('cloth','cloth',false,null,1);
 attach('glass','glass',false,null,1);
}
// Fountain is water, not a window. Preserve the original water appearance.
MT.water=new THREE.MeshStandardMaterial({map:TX.glass,roughness:.2,vertexColors:true});MT.water.userData.uv=1;
/* ---------- batching ---------- */
let BATCH={};let BASE=0,CUR=null;const _c=new THREE.Color();
// The same original normalized template is fitted to the existing prop/fixture envelope.
// Props keep their registered collision and contact surfaces; facade frames follow wall deformation.
function emitKit(m,id,x,y,z,w,h,d,ry=0,deform=false){
 const a=kit.assets.get(id);if(!a||!(w>0&&h>0&&d>0))return false;
 const matrix=C(m,x,y,z,ry,0,0,w,h,d);
 for(const part of a.parts){const g=part.geometry.clone();g.applyMatrix4(matrix);
  if(deform&&CUR){const p=g.attributes.position;for(let i=0;i<p.count;i++)deformXYZ(p,i)}
  (BATCH[part.key]||(BATCH[part.key]=[])).push(g);
 }
 kitUsage[id]=(kitUsage[id]??0)+1;return true;
}
function facadeLantern(m,x,y,z){
 const a=kit.assets.get('lantern');if(!a)return;
 // Housing faces +Z; size is the approved source size. Top mount lies against the wall.
 if(!emitKit(m,'lantern',x,y,z,...a.dimensions,0,true))return;
 const p=new THREE.Vector3(x,y+a.dimensions[1]*.34,z).applyMatrix4(m);
 const q=new THREE.Float32BufferAttribute([p.x,p.y,p.z],3);if(CUR)deformXYZ(q,0);
 const [wx,wz]=townProject(q.getX(0),q.getZ(0));
 authoredLights.push({position:new THREE.Vector3(wx,q.getY(0),wz),color:new THREE.Color().setRGB(1,.58,.22),intensity:5.5,range:3,nightOnly:true});
}
function deformXYZ(p,i){const c=CUR;let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const dx=x-c.x,dz=z-c.z;let lx=dx*c.co-dz*c.si,lz=dx*c.si+dz*c.co;const hy=y-c.base,t=Math.max(0,hy)/c.H,f=Math.pow(Math.min(t,1.6),1.5);
  lx+=c.ax*f+c.wv*Math.sin(lz*0.85+c.s)*t;lz+=c.az*f+c.wv*Math.sin(lx*0.7+c.s*1.3)*t;if(hy>c.top){const u=(c.rx?lx:lz)/c.half;y-=c.sag*Math.max(0,1-u*u)*Math.min(1,(hy-c.top)/c.Hr)}
  p.setXYZ(i,c.x+lx*c.co+lz*c.si,y,c.z-lx*c.si+lz*c.co)}
function add(m,key,geo,local,tint,uvScale){
  let g=geo.clone();if(!g.index){const n=g.attributes.position.count,ix=new Uint32Array(n);for(let i=0;i<n;i++)ix[i]=i;g.setIndex(new THREE.BufferAttribute(ix,1))}const keep=!!uvScale;
  for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal'&&!(keep&&k==='uv'))g.deleteAttribute(k);g.clearGroups();
  if(keep){const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*uvScale[0],u.getY(i)*uvScale[1])}
  g.applyMatrix4(local?m.clone().multiply(local):m);if(CUR){const pp=g.attributes.position;for(let i=0;i<pp.count;i++)deformXYZ(pp,i)}const p=g.attributes.position,n=g.attributes.normal,cnt=p.count,sc=MT[key].userData.uv;const cl=new Float32Array(cnt*3);
  if(key==='glass'||key==='lamp'){g.computeBoundingBox();const b=g.boundingBox;if(b.max.y-b.min.y>.3){const center=b.getCenter(new THREE.Vector3()),normal=new THREE.Vector3(0,0,-1).transformDirection(local?m.clone().multiply(local):m);center.addScaledVector(normal,.45);const [x,z]=townProject(center.x,center.z);windowAnchors.push(new THREE.Vector3(x,center.y,z));}}
  if(tint===undefined||typeof tint==='number'){const v=typeof tint==='number'?tint:1;_c.setRGB(v,v,v)}else {_c.set(tint);const c=pigmentNominal[key];if(c)_c.setRGB(Math.min(3,_c.r/Math.max(.06,c.r)),Math.min(3,_c.g/Math.max(.06,c.g)),Math.min(3,_c.b/Math.max(.06,c.b)));}
  let uv=keep?null:new Float32Array(cnt*2);
  for(let i=0;i<cnt;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(!keep){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));let u,v;if(ay>=ax&&ay>=az){u=x;v=z}else if(ax>=az){u=z;v=y}else{u=x;v=y}uv[i*2]=u/sc;uv[i*2+1]=v/sc}
    const ao=0.86+0.14*Math.min(1,Math.max(0,(y-BASE)/1.4));cl[i*3]=_c.r*ao;cl[i*3+1]=_c.g*ao;cl[i*3+2]=_c.b*ao*1.01}
  if(!keep)g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(cl,3));(BATCH[key]||(BATCH[key]=[])).push(g)}
const UNIT=new THREE.BoxGeometry(1,1,1),SPH=new THREE.SphereGeometry(1,14,10),ICO=new THREE.IcosahedronGeometry(1,1),CYL=new THREE.CylinderGeometry(1,1,1,12);
const bx=(m,k,x,y,z,w,h,d,tint,ry=0,rx=0,rz=0)=>add(m,k,UNIT,M(x,y,z,ry,rx,rz,w,h,d),tint);const WALLG=new THREE.BoxGeometry(1,1,1,4,6,4),STRIPG=new THREE.BoxGeometry(1,1,1,6,1,1);
const bxs=(m,k,x,y,z,w,h,d,tint,ry=0,rx=0,rz=0)=>add(m,k,WALLG,M(x,y,z,ry,rx,rz,w,h,d),tint);

/* ---------- palette ---------- */
const WALLS=['#f6ead0','#f4e6c8','#f8eed8','#f2e4cc','#f7ecd6'];
const ROOFS=['#e07448','#d8683e','#e3804f','#cf6a46','#da7044'];
const TIMBER=()=>col('#7d5a3e',0.05);
const SIGNC={store:'#5a9a6a',shop:'#c98a3a',tailor:'#8a6ab0',townhouse:'#c98a3a',herbalist:'#5a9a5a',alchemy:'#4a9aa0',inn:'#b05a3a',restaurant:'#c86a4a',smithy:'#6a6a70',guild:'#3f7fa8',arcane:'#6a5ab0'};

/* ---------- construction kit: frame members meet, openings are real, roofs are built ---------- */
const POSTG=new THREE.BoxGeometry(1,1,1,1,3,1),DECKG=new THREE.BoxGeometry(1,1,1,6,1,4),CYLR=new THREE.CylinderGeometry(1,1,1,10,14),HALFD=new THREE.CircleGeometry(1,16,0,PI),DISC=new THREE.CircleGeometry(1,18);
const strip=(m,k,x,y,z,w,h,d,tint,ry=0,rx=0,rz=0)=>add(m,k,STRIPG,M(x,y,z,ry,rx,rz,w,h,d),tint);
const post=(m,x,y0,y1,z,wd,dp,T)=>{if(y1-y0>0.01)add(m,'wood',POSTG,M(x,(y0+y1)/2,z,0,0,0,wd,y1-y0,dp),T)};
const GC={};const gcache=(k,f)=>GC[k]||(GC[k]=f());
// face frame: z=0 is the wall line, +z outward. timber z∈[-0.12,0.03]  plaster infill z∈[-0.19,-0.03]
const ICO0=new THREE.IcosahedronGeometry(1,0),SPHS=new THREE.SphereGeometry(1,7,5);
const TW=0.2,TZ=-0.045,TD=0.15,PZ=-0.11,PD=0.16;
const SHUT=['#6fa39a','#8fb07a','#6f93b8','#c07a58','#9a86b4','#d0a05a'],DOORC=['#5f9a8a','#8a6244','#6a7fa0','#9a6a52','#7a8a5a'];
const AWN=['#e6d6b0','#b8d4b0','#c8d8e8','#e8c0a8','#d8c8e0'],FLC=[['#f08aa4','#fbf3e6'],['#f3cf52','#fbf3e6'],['#e86a5a','#f3cf52'],['#b89ae8','#fbf3e6']];
const GOODS={herbalist:['#6aa64c','#9ac86a','#c8a0d8'],alchemy:['#6ac0c8','#b08ad8','#e8c45a'],tailor:['#c86a8a','#6a8ac8','#e8d8b0','#8a6ab0'],restaurant:['#e0a040','#d8584a','#f0d080'],def:['#e0a040','#c8b07a','#86b84e','#d8584a']};
function faceOf(m,w,d,side){return side==='f'?C(m,0,0,d/2):side==='b'?C(m,0,0,-d/2,PI):side==='r'?C(m,w/2,0,0,PI/2):C(m,-w/2,0,0,-PI/2)}
function panel(fm,o,xa,xb,ya,yb){if(xb-xa>0.02&&yb-ya>0.02)bx(fm,o.mat,(xa+xb)/2,(ya+yb)/2,PZ,xb-xa,yb-ya,PD,o.tint)}
function flowers(fm,x,y,z,w,fc){const n=Math.max(3,Math.round(w/0.15));for(let i=0;i<n;i++){const xx=x-w/2+0.08+i*(w-0.16)/(n-1)+R(-0.02,0.02);add(fm,'leaf',ICO0,M(xx,y+R(0.05,0.1),z+R(-0.04,0.04),0,0,0,0.11,0.09,0.1),col(pick(['#6aa64c','#7cb858','#5f9a48']),0.05));
  if(rng()<0.75)add(fm,'paint',SPHS,M(xx+R(-0.04,0.04),y+R(0.13,0.19),z+R(0,0.06),0,0,0,0.045,0.045,0.045),col(pick(fc)))}}

function winBay(fm,o,xa,xb,ya,yb){const up=o.up,ww=Math.min(o.ww,xb-xa-0.42),hh=Math.min(up?1.3:1.2,yb-ya-0.6);
  if(ww<0.42||hh<0.5)return panel(fm,o,xa,xb,ya,yb);
  const ox=(xa+xb)/2,oy=Math.min(ya+(up?0.55:0.68),yb-0.22-hh),l=ox-ww/2,r=ox+ww/2,T=o.T;
  panel(fm,o,xa,l,ya,yb);panel(fm,o,r,xb,ya,yb);panel(fm,o,l,r,ya,oy);panel(fm,o,l,r,oy+hh,yb);
  bx(fm,'glass',ox,oy+hh/2,-0.16,ww-0.06,hh-0.06,0.02,1);
  if(!emitKit(fm,'windowFrame',ox,oy-.06,-.015,ww+.24,hh+.14,.27,0,true)){
   for(const s of[-1,1])bx(fm,'wood',ox+s*ww/2,oy+hh/2,-0.09,0.1,hh,0.2,T);bx(fm,'wood',ox,oy+hh,-0.09,ww+0.1,0.1,0.2,T);
   bx(fm,'wood',ox,oy+hh/2,-0.14,0.045,hh-0.08,0.03,T);bx(fm,'wood',ox,oy+hh*0.62,-0.14,ww-0.08,0.045,0.03,T);
   bx(fm,'wood',ox,oy-0.01,-0.02,ww+0.3,0.08,0.3,T);bx(fm,'wood',ox,oy+hh+0.08,-0.02,ww+0.26,0.06,0.16,T);
  }
  if(o.shut&&l-xa>=ww/2+0.1)for(const s of[-1,1]){const sx=ox+s*(ww*0.75+0.08);bx(fm,'planks',sx,oy+hh/2,-0.005,ww/2,hh-0.02,0.05,o.shut);for(const k of[0.18,0.82])bx(fm,'planks',sx,oy+hh*k,0.03,ww/2-0.06,0.08,0.03,o.shut.clone().multiplyScalar(0.86))}
  if(up&&o.box&&rng()<0.55){bx(fm,'planks',ox,oy-0.17,0.12,ww+0.12,0.22,0.24,col('#a0704c'));flowers(fm,ox,oy-0.06,0.18,ww,o.flc)}}
function doorBay(fm,o,xa,xb,y0,yb){const dw=Math.min(o.dw,xb-xa-0.3),dh=Math.min(o.dh,yb-y0-0.12),ox=(xa+xb)/2,l=ox-dw/2,r=ox+dw/2,T=o.T;
  panel(fm,o,xa,l,y0,yb);panel(fm,o,r,xb,y0,yb);panel(fm,o,l,r,y0+dh,yb);
  for(const s of[-1,1])bx(fm,'wood',ox+s*dw/2,y0+dh/2,-0.08,0.14,dh,0.22,T);bx(fm,'wood',ox,y0+dh+0.08,-0.07,dw+0.42,0.18,0.24,T);
  bx(fm,'planks',ox,y0+dh/2,-0.15,dw-0.08,dh-0.02,0.06,o.door);for(const y of[0.32,dh-0.38])bx(fm,'iron',ox-0.06,y0+y,-0.115,dw-0.3,0.05,0.015);
  add(fm,'iron',SPH,M(ox+dw*0.3,y0+1.0,-0.1,0,0,0,0.045,0.045,0.04));bx(fm,'stone',ox,y0-0.06,0.1,dw+0.34,0.14,0.54,col('#e4ded4'));return ox}
function shopBay(fm,o,xa,xb,ya,yb,y0){const l=xa+0.14,r=xb-0.14,sw=r-l;if(sw<0.9)return winBay(fm,o,xa,xb,ya,yb);
  const T=o.T,ox=(xa+xb)/2,oy=ya+0.5,tp=Math.min(yb-0.4,y0+2.45),sh=tp-oy;
  panel(fm,o,xa,l,ya,yb);panel(fm,o,r,xb,ya,yb);panel(fm,o,l,r,tp,yb);bx(fm,'planks',ox,(ya+oy)/2,-0.1,sw,oy-ya,0.18,o.shopC);
  for(const s of[-1,1])bx(fm,'wood',ox+s*sw/2,oy+sh/2,-0.09,0.12,sh,0.2,T);bx(fm,'wood',ox,tp,-0.09,sw+0.12,0.12,0.2,T);
  bx(fm,'glass',ox,oy+sh/2,-0.16,sw-0.06,sh-0.06,0.02,1);const k=Math.max(2,Math.round(sw/0.55));
  for(let i=1;i<k;i++)bx(fm,'wood',l+i*sw/k,oy+sh/2,-0.14,0.05,sh-0.08,0.035,T);bx(fm,'wood',ox,oy+sh*0.74,-0.14,sw-0.08,0.05,0.035,T);
  bx(fm,'wood',ox,oy-0.02,0.02,sw+0.24,0.08,0.38,T);
  for(let i=0;i<Math.floor(sw/0.3);i++){if(rng()<0.25)continue;const x=l+0.15+i*0.3+R(-0.04,0.04),c=col(pick(o.goods));if(rng()<0.5)add(fm,'paint',SPHS,M(x,oy+0.1,0.08,0,0,0,0.09,0.07,0.09),c);else bx(fm,'paint',x,oy+0.09,0.07,0.16,0.14,0.14,c,R(-0.3,0.3))}
  if(o.awn)awning(fm,ox,tp+0.32,0.03,sw+0.5,o.awn)}
function barnBay(fm,o,xa,xb,y0,yb){const dw=Math.min(2.6,xb-xa-0.2),dh=Math.min(2.7,yb-y0-0.1),ox=(xa+xb)/2,l=ox-dw/2,r=ox+dw/2,T=o.T;
  panel(fm,o,xa,l,y0,yb);panel(fm,o,r,xb,y0,yb);panel(fm,o,l,r,y0+dh,yb);
  for(const s of[-1,1]){bx(fm,'wood',ox+s*dw/2,y0+dh/2,-0.08,0.16,dh,0.22,T);bx(fm,'planks',ox+s*dw/4,y0+dh/2,-0.13,dw/2-0.04,dh-0.02,0.07,o.door);
    for(const y of[0.4,dh/2,dh-0.4])bx(fm,'planks',ox+s*dw/4,y0+y,-0.08,dw/2-0.12,0.12,0.04,o.door.clone().multiplyScalar(0.85))}
  bx(fm,'wood',ox,y0+dh+0.1,-0.07,dw+0.5,0.2,0.24,T);return ox}
// one wall face of one storey: sill + top plate + posts on a bay grid, each bay filled
function face(fm,W,y0,h,kinds,o){const T=o.T,n=kinds.length,x0=-W/2+0.23,x1=W/2-0.23,bw=(x1-x0)/n,sh=o.sillH,ya=y0+sh,yb=y0+h-0.2;let dx=null;
  strip(fm,'wood',0,y0+h-0.1,TZ,x1-x0,0.2,TD,T);
  for(let i=0;i<n;i++){const k=kinds[i],ca=x0+i*bw,xa=ca+(i?TW/2:0),xb=ca+bw-(i<n-1?TW/2:0);
    if(i)post(fm,ca,y0,yb,TZ,TW,TD,T);
    if(k!=='door'&&k!=='barn')strip(fm,'wood',(xa+xb)/2,y0+sh/2,TZ,xb-xa,sh,TD,T);
    if(k==='wall')panel(fm,o,xa,xb,ya,yb);else if(k==='win')winBay(fm,o,xa,xb,ya,yb);else if(k==='shop')shopBay(fm,o,xa,xb,ya,yb,y0);
    else if(k==='door')dx=doorBay(fm,o,xa,xb,y0,yb);else if(k==='barn')dx=barnBay(fm,o,xa,xb,y0,yb)}
  return dx}
function storey(m,W,D,cz,y0,h,spec,o){const sm=C(m,0,0,cz);bx(sm,o.mat,0,y0+h/2,0,W-0.36,h-0.02,D-0.36,o.tint);
  for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]])post(sm,i*(W/2-0.1),y0,y0+h,j*(D/2-0.1),0.26,0.26,o.T);
  let dx=null;for(const s of['f','b','l','r']){const r=face(faceOf(sm,W,D,s),s==='f'||s==='b'?W:D,y0,h,spec[s],o);if(s==='f'&&r!==null)dx=r}return dx}
const nb=W=>Math.max(1,Math.round((W-0.46)/2.1));
function kinds(n,role){const a=Array(n).fill('wall'),ph=rng()<0.5?0:1;
  if(role==='shop'){const di=n<=2?n-1:Math.floor(n/2);for(let i=0;i<n;i++)a[i]=i===di?'door':'shop'}
  else if(role==='front'){const di=Math.min(n-1,Math.floor((n-1)/2+(n%2?0:ph)));for(let i=0;i<n;i++)a[i]=i===di?'door':'win'}
  else if(role==='barn')a[Math.floor(n/2)]='barn';
  else if(role==='up')a.fill('win');
  else for(let i=0;i<n;i++)if(i%2===ph)a[i]='win';
  return a}
// jetty: joist ends under the overhang + curved knee brackets on the posts below
function jetty(m,w,d,yT,J,n,T){const fm=faceOf(m,w,d,'f'),k=Math.max(3,Math.round((w-0.3)/0.48));
  for(let i=0;i<=k;i++)bx(fm,'wood',-w/2+0.15+i*(w-0.3)/k,yT-0.08,(J-0.05)/2,0.13,0.16,J+0.11,T);
  const x0=-w/2+0.23,x1=w/2-0.23,xs=[-w/2+0.1,w/2-0.1];for(let i=1;i<n;i++)xs.push(x0+i*(x1-x0)/n);
  const g=gcache('brk'+J.toFixed(2),()=>{const s=new THREE.Shape(),Jb=J-0.04;s.moveTo(0,0);s.lineTo(Jb,0);s.lineTo(Jb,-0.1);s.quadraticCurveTo(0.06,-0.14,0,-0.8);s.closePath();return new THREE.ExtrudeGeometry(s,{depth:0.14,bevelEnabled:false,curveSegments:8})});
  for(const x of xs)add(fm,'wood',g,M(x+0.07,yT-0.16,0,-PI/2),T)}

/* ---------- roofs: deck on rafters, lapped tile courses, fascia, barge boards, ridge cap ---------- */
function roofSlope(rm,LL,z0,run,yu0,pitch,hex,o){const tp=Math.tan(pitch),cp=Math.cos(pitch),sp=Math.sin(pitch),Ls=run/cp,dk=0.08,yu=z=>yu0-(z-z0)*tp,T=o.T,zm=z0+run/2;
  add(rm,'planks',DECKG,M(0,yu(zm)+cp*dk/2,zm+sp*dk/2,0,pitch,0,LL,dk,Ls),col('#b08a62'));
  const tt=0.06,rl=0.44,sl=0.34,a=pitch-Math.atan(tt/rl),ca=Math.cos(a),sa=Math.sin(a),LE=Ls+0.07,nr=Math.ceil((LE-0.02)/sl),base=new THREE.Color(hex);
  for(let i=0;i<nr;i++){const e=LE-i*sl,h0=Math.max(0,e-rl),len=e-h0;if(len<0.06)continue;const zh=z0+h0*cp,yh=yu(zh)+dk/cp;
    add(rm,'tile',STRIPG,M(R(-0.03,0.03),yh+tt/2*ca-len/2*sa,zh+tt/2*sa+len/2*ca,0,a,0,LL+0.02,tt,len),base.clone().multiplyScalar((i%2?0.965:1)*(1+R(-0.025,0.025))),[LL/3.36,1])}
  const zE=z0+run,yE=yu(zE);strip(rm,'wood',0,(yE-0.2+yE+dk/cp+0.02)/2,zE+0.03,LL+0.02,dk/cp+0.22,0.06,T);
  if(o.tails!=null){const k=Math.max(2,Math.round(o.Lw/0.6)),za=o.tails,zb=zE-0.02,zc=(za+zb)/2;for(let i=0;i<=k;i++)bx(rm,'wood',-o.Lw/2+0.1+i*(o.Lw-0.2)/k,yu(zc)-cp*0.06,zc-sp*0.06,0.09,0.12,(zb-za)/cp,T,0,pitch)}
  if(o.barge)for(const sx of[-1,1])bx(rm,'wood',sx*(LL/2+0.03),yu(zm)+cp*0.01,zm+sp*0.01,0.06,0.28,Ls+0.1,T,0,pitch)}
function gwin(gm,x,y,ww,hh,T){bx(gm,'glass',x,y+hh/2,-0.016,ww,hh,0.02,1);for(const s of[-1,1])bx(gm,'wood',x+s*(ww/2+0.04),y+hh/2,-0.04,0.09,hh+0.08,0.15,T);
  bx(gm,'wood',x,y+hh+0.04,-0.04,ww+0.17,0.09,0.15,T);bx(gm,'wood',x,y-0.03,0.0,ww+0.26,0.07,0.24,T);bx(gm,'wood',x,y+hh/2,-0.02,0.04,hh,0.02,T)}
function ringWin(gm,x,y,r,T){add(gm,'glass',DISC,M(x,y,-0.02,0,0,0,r,r,1),1);add(gm,'wood',gcache('ring'+r.toFixed(2),()=>new THREE.TorusGeometry(r+0.05,0.06,6,18)),M(x,y,-0.01),T);
  bx(gm,'wood',x,y,-0.015,0.04,2*r,0.02,T);bx(gm,'wood',x,y,-0.015,2*r,0.04,0.02,T)}
function gable(gm,D,Hr,pitch,o){const T=o.T,tp=Math.tan(pitch),cp=Math.cos(pitch);
  const g=gcache('gb'+D.toFixed(2)+'_'+Hr.toFixed(2),()=>{const sh=new THREE.Shape();sh.moveTo(-D/2,0);sh.lineTo(D/2,0);sh.lineTo(D/2,0.12);sh.lineTo(0,0.12+Hr);sh.lineTo(-D/2,0.12);sh.closePath();const e=new THREE.ExtrudeGeometry(sh,{depth:PD,bevelEnabled:false});e.translate(0,0,-0.19);return e});
  add(gm,o.mat,g,null,o.tint);const ap=0.12+Hr-0.2/cp;
  for(const s of[-1,1])bx(gm,'wood',s*D/4,0.12+Hr/2-0.1/cp,TZ-(s<0?0.012:0),D/2/cp+0.02,0.2,TD,T,0,0,-s*pitch);
  if(Hr<1.2)return post(gm,0,0,ap,TZ,0.2,TD,T);
  const yc=Math.min(Hr*0.45,2.0),hw=(ap-yc-0.09)/tp;strip(gm,'wood',0,yc,-0.05,2*hw,0.18,0.14,T);post(gm,0,0,yc-0.09,TZ,0.2,TD,T);
  const room=ap-(yc+0.09);if(room>0.9)ringWin(gm,0,yc+0.09+room*0.42,Math.min(0.32,room*0.26),T);else post(gm,0,yc+0.09,ap,TZ,0.2,TD,T);
  if(yc-0.09>1.05&&D>4.6)for(const s of[-1,1])gwin(gm,s*D*0.23,0.28,0.55,Math.min(0.8,yc-0.6),T)}
function roof(m,L,D,y0,hex,pitch,o,opt={}){const ov=0.55,ovG=0.4,tp=Math.tan(pitch),cp=Math.cos(pitch),Hr=D/2*tp,LL=L+2*ovG,yu0=y0+0.12+Hr,T=o.T;
 collisionProfile(m,y0+.12-ov*tp-.08,[[-D/2-ov,.02],[0,Hr+ov*tp+.13],[D/2+ov,.02]],LL,activeId+'-roof');
  for(const s of[-1,1]){const rm=s>0?m:C(m,0,0,0,PI);roofSlope(rm,LL,0,D/2+ov,yu0,pitch,hex,{T,tails:D/2-0.12,Lw:L,barge:true});strip(rm,'wood',0,y0+0.07,D/2-0.045,L-0.1,0.14,0.15,T)}
  add(m,'tile',CYLR,M(0,yu0+0.08/cp+0.03,0,0,0,PI/2,0.17,LL+0.12,0.17),new THREE.Color(hex).multiplyScalar(0.82),[2,(LL+0.12)/0.45]);
  for(const sx of[-1,1])gable(C(m,sx*L/2,y0,0,sx*PI/2),D,Hr,pitch,o);
  if(opt.chim){const cx=R(-0.3,0.3)*L,cz=-D*0.2,yt=yu0+0.9;bx(m,'stone',cx,(y0-0.4+yt)/2,cz,0.62,yt-y0+0.4,0.62,col('#ddd6cc'));bx(m,'stone',cx,yt+0.06,cz,0.8,0.12,0.8,col('#cfc8bc'));
    add(m,'paint',new THREE.CylinderGeometry(0.11,0.13,0.32,10),M(cx+0.12,yt+0.28,cz),col('#c66a44'))}
  return Hr}
function hip(tm,side,h,y,hex,T){const R0=side/Math.SQRT2;add(tm,'tile',gcache('hp'+side.toFixed(2)+h.toFixed(2),()=>new THREE.ConeGeometry(R0,h,4,6)),M(0,y+h/2,0,PI/4),col(hex),[4*side/3.36,Math.hypot(h,side/2)/0.4]);
  const len=Math.hypot(R0,h),tl=-Math.atan2(R0,h);for(let k=0;k<4;k++){const a=PI/4+k*PI/2;add(tm,'tile',CYLR,M(Math.sin(a)*R0/2,y+h/2+0.05,Math.cos(a)*R0/2,a,tl,0,0.09,len,0.09),new THREE.Color(hex).multiplyScalar(0.8),[1,len/0.45])}
  for(let k=0;k<4;k++)bx(C(tm,0,0,0,k*PI/2),'wood',0,y-0.06,side/2+0.03,side+0.12,0.2,0.06,T);add(tm,'brass',SPH,M(0,y+h+0.1,0,0,0,0,0.14,0.14,0.14))}

/* ---------- stone landmarks ---------- */
function archWin(fm,x,y,ww,hh,c,z0=0,frame='wood'){const r=ww/2,sc=col(c);bx(fm,'glass',x,y+(hh-r)/2,z0+0.01,ww,hh-r,0.02,1);add(fm,'glass',HALFD,M(x,y+hh-r,z0+0.021,0,0,0,r,r,1),1);
  for(const s of[-1,1])bx(fm,'stone',x+s*(r+0.09),y+(hh-r)/2,z0+0.07,0.18,hh-r,0.16,sc);add(fm,'stone',gcache('aw'+r.toFixed(2),()=>new THREE.TorusGeometry(r+0.09,0.09,6,14,PI)),M(x,y+hh-r,z0+0.07),sc);
  bx(fm,'stone',x,y-0.06,z0+0.08,ww+0.4,0.12,0.22,sc);bx(fm,frame,x,y+(hh-r)/2,z0+0.03,0.045,hh-r,0.02,frame==='wood'?col('#7d5a3e'):undefined);bx(fm,frame,x,y+(hh-r)*0.6,z0+0.03,ww,0.045,0.02,frame==='wood'?col('#7d5a3e'):undefined)}
function archDoor(fm,x,y,dw,dh,c,dc){const r=dw/2;bx(fm,'planks',x,y+(dh-r)/2,0.02,dw,dh-r,0.04,dc);add(fm,'planks',HALFD,M(x,y+dh-r,0.041,0,0,0,r,r,1),dc);
  for(const s of[-1,1])bx(fm,'stone',x+s*(r+0.12),y+(dh-r)/2,0.08,0.24,dh-r,0.18,col(c));add(fm,'stone',gcache('ad'+r.toFixed(2),()=>new THREE.TorusGeometry(r+0.12,0.12,6,16,PI)),M(x,y+dh-r,0.06),col(c));
  for(const yy of[0.4,dh-r-0.2])bx(fm,'iron',x,y+yy,0.05,dw-0.2,0.06,0.015)}
function stoneTower(tm,tw,y0,th,c,o={}){collisionBox(tm,0,(y0+th)/2,0,tw,th-y0,tw,activeId+'-tower');bxs(tm,'stone',0,(y0+th)/2,0,tw,th-y0,tw,col(c));const qc=new THREE.Color(c).multiplyScalar(1.04);
  for(let y=0,k=0;y<th-0.6;y+=0.46,k++)for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const a=k%2?0.62:0.36,bq=k%2?0.36:0.62;bx(tm,'stone',i*(tw/2-a/2+0.03),y+0.2,j*(tw/2-bq/2+0.03),a,0.4,bq,qc)}
  for(const y of o.bands||[])bx(tm,'stone',0,y,0,tw+0.18,0.18,tw+0.18,qc);
  for(let s=0;s<4;s++){const fm=C(tm,0,0,0,s*PI/2),k=Math.round(tw/0.55);for(let i=0;i<k;i++)bx(fm,'stone',-tw/2+(i+0.5)*tw/k,th-0.2,tw/2+0.1,0.22,0.3,0.2,qc)}
  bx(tm,'stone',0,th+0.12,0,tw+0.44,0.3,tw+0.44,qc);
  for(const s of o.faces||[])for(const[y,ww,hh]of o.wins||[])archWin(faceOf(tm,tw,tw,s),0,y,ww,hh,c,0,o.frame)}
function flag(tm,x,y,z,hex,h=2){bx(tm,'iron',x,y+h/2,z,0.05,h,0.05);const fl=new THREE.Shape();fl.moveTo(0,0);fl.lineTo(1.1,-0.2);fl.lineTo(0,-0.45);add(tm,'cloth',new THREE.ShapeGeometry(fl),M(x+0.03,y+h-0.05,z),col(hex))}

function sign(m,x,y,z,hex,ry=0){const sm=C(m,x,y,z,ry);bx(sm,'iron',0,0,0.42,0.05,0.05,0.85,undefined);bx(sm,'planks',0,-0.4,0.75,0.07,0.5,0.62,col('#a07850'));bx(sm,'paint',0.045,-0.4,0.75,0.02,0.32,0.4,col(hex));
  for(const s of[-1,1])bx(sm,'iron',0,-0.1,0.75+s*0.22,0.015,0.18,0.015,undefined)}
function awning(m,x,y,z,w,hex){const dep=1.2;const g=new THREE.PlaneGeometry(w,dep,8,2);g.rotateX(-PI/2);g.translate(0,0,dep/2);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,-p.getZ(i)*0.45);g.computeVertexNormals();
  add(m,'cloth',g,M(x,y,z),col(hex));bx(m,'cloth',x,y-dep*0.45-0.08,z+dep,w,0.16,0.02,col(hex).multiplyScalar(0.9))}
function gy(m,x,z){const v=new THREE.Vector3(x,0,z).applyMatrix4(m);return H(v.x,v.z)-v.y}
function barrel(m,x,z,s=1){const y0=gy(m,x,z);m=C(m,0,y0,0);propCylinder(m,x,0.425*s,z,0.31*s,0.85*s,'barrel');const tint=col('#a0754e');if(emitKit(m,'barrel',x,0,z,.62*s,.85*s,.62*s))return;add(m,'planks',new THREE.CylinderGeometry(0.3*s,0.3*s,0.85*s,12),M(x,0.42*s,z),tint);for(const y of[0.15,0.7])add(m,'iron',new THREE.CylinderGeometry(0.31*s,0.31*s,0.04,12),M(x,y*s,z))}
function crate(m,x,z,s=0.6,ry=0){m=C(m,0,gy(m,x,z),0);propBox(m,x,s/2,z,s+.02,s,s+.02,'crate',ry);const tint=col('#b08a5c'),rim=TIMBER();if(emitKit(m,'crate',x,0,z,s+.02,s,s+.02,ry))return;bx(m,'planks',x,s/2,z,s,s,s,tint,ry);bx(m,'wood',x,s/2,z,s+0.02,0.06,s+0.02,rim,ry)}
function plant(m,x,y,z,s=1,fl){if(y===0)y=gy(m,x,z);propCylinder(m,x,y+0.15*s,z,.2*s,.3*s,'planter');add(m,'paint',new THREE.CylinderGeometry(0.2*s,0.15*s,0.3*s,10),M(x,y+0.15*s,z),col('#c66a44'));for(let i=0;i<4;i++)add(m,'leaf',ICO,M(x+R(-0.12,0.12)*s,y+(0.4+R(0,0.15))*s,z+R(-0.12,0.12)*s,0,0,0,0.18*s,0.16*s,0.18*s),col(pick(['#6aa64c','#7cb858']),0.05));
  if(fl)for(let i=0;i<5;i++)add(m,'paint',SPH,M(x+R(-0.18,0.18)*s,y+(0.5+R(0,0.15))*s,z+R(-0.18,0.18)*s,0,0,0,0.05,0.05,0.05),col(fl))}

/* ---------- one builder for every slot ---------- */
const RECTS=[];let DOORX=0;
function buildAuthored(b,rad,gltf,d){
 // Preserve the plot/rotation, fit at original 1m scale. +Z is the public face.
 const center=C(M(b.x,0,b.z,rad),0,0,d.offsetZ),samples=[];
 for(const x of [-4.4,-2.2,0,2.2,4.4])for(const z of [-3.15,0,3.15]){const p=new THREE.Vector3(x,0,z).applyMatrix4(center);samples.push(H(p.x,p.z))}
 const front=new THREE.Vector3(0,0,3.85).applyMatrix4(center),frontH=H(front.x,front.z);
 const base=Math.max(frontH,...samples)+.015,m=C(center,0,base,0);BASE=base;CUR=null;
 const minimum=Math.min(frontH,...samples),skirt=base-minimum;
 if(skirt>.025){collisionBox(m,0,-skirt/2,0,8.8,skirt,6.3,b.id+'-foundation-underfill');bx(m,'stone',0,-skirt/2,0,8.8,skirt,6.3,col('#d8d1c4'))}
 prepareArchitectureScene(THREE,gltf,root,m,authoredLights,mixers);
 for(const [id,p,size,slot] of d.boxes){
  const c=collisionBox(m,...p,...size,b.id+'-asset-'+id);
  if(slot)c.contactAnchor=townV14ContactAnchor(c,{buildingId:b.id,slot,kind:'work'},()=>base+.316);
 }
 for(let i=0;i<d.roofs.length;i++){const r=d.roofs[i];spec(b.id+'-asset-roof-'+i,{type:'profile',sections:r.sections,width:r.width},transform(m,...r.at,r.yaw))}
 const drop=base+.15-frontH;
 if(drop>.20){const n=Math.min(10,Math.ceil(drop/.17));for(let i=0;i<n;i++){const h=drop*(n-i)/n,z=3.6+.16+i*.32,y=frontH-base+h/2;collisionBox(m,0,y,z,3.8,h,.32,b.id+'-asset-approach-'+i);bx(m,'stone',0,y,z,3.8,h,.32,col('#ded6c8'))}}
 if(skirt>.7)console.warn('[Architecture terrain/route review]',b.id,skirt);
}
function build(b){
  const t=b.type,rad=b.rot*PI/180;
  const cs=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const c=Math.cos(rad),s=Math.sin(rad);return[b.x+c*b.w/2*i+s*b.d/2*j,b.z-s*b.w/2*i+c*b.d/2*j]});
  if(authored.has(b.id)){RECTS.push({x:b.x,z:b.z,rad,w:b.w,d:b.d});return buildAuthored(b,rad,authored.get(b.id),AUTHORED_BUILDINGS[b.id]);}
  let gmin=1e9,gmax=-1e9;for(const p of cs){const h=H(p[0],p[1]);gmin=Math.min(gmin,h);gmax=Math.max(gmax,h)}
  const base=(t==='stall'?gmax+0.1:H(b.x+Math.sin(rad)*b.d/2,b.z+Math.cos(rad)*b.d/2)+0.25);BASE=base;const m=M(b.x,base,b.z,rad);RECTS.push({x:b.x,z:b.z,rad,w:b.w,d:b.d});
  if(t==='stall')return stall(m,b);
  const w=b.w,d=b.d,fl=Math.max(1,b.floors||1),rural=t==='farm'||t==='barn',big=t==='guild'||t==='arcane'||t==='guard';
  const plinth=rural?0.35:0.6,gh=t==='guild'?4.2:3.4,uh=2.8,top=gh+(fl-1)*uh,dep=base-gmin+0.4;
  const jet=(fl>1&&!rural&&!big&&t!=='workshop'&&rng()<0.75)?R(0.32,0.45):0,Dt=d+(fl>1?jet:0),czt=fl>1?jet/2:0;
  const front=b.roof==='front',span=front?w:Dt,pitch=rural?0.62:0.76,Hr0=span/2*Math.tan(pitch);
  collisionBox(m,0,(top-dep)/2,0,w+.1,top+dep,d+.1,b.id+'-body');if(jet&&fl>1)collisionBox(m,0,(gh+top)/2,czt,w,top-gh,Dt,b.id+'-upper');
  CUR={x:b.x,z:b.z,co:Math.cos(rad),si:Math.sin(rad),base,H:top+Hr0,top,Hr:Hr0,rx:!front,half:(front?Dt:w)/2+0.5,ax:R(-0.13,0.13)*(big?0.35:1),az:R(0.02,0.1)*(big?0.35:1),wv:R(0.012,0.03),sag:R(0.1,0.24)*(big?0.5:1),s:R(0,6)};
  const commercial=['store','shop','tailor','townhouse','herbalist','alchemy','inn','restaurant'].includes(t);
  const T=col('#7d5a3e',0.06),rc=pick(ROOFS);
  const o={T,mat:rural?'planks':'plaster',tint:rural?col('#c9a272'):col(pick(WALLS)),sillH:0.22,up:false,ww:R(0.85,1.0),dw:rural?1.6:1.1,dh:2.15,
    door:col(commercial?pick(DOORC):pick(['#8a6244','#7a5a40','#6a7fa0'])),shut:(rural||rng()<0.25)?null:col(pick(SHUT)),box:!rural,flc:pick(FLC),
    shopC:col(pick(SHUT)),goods:GOODS[t]||GOODS.def,awn:(commercial&&t!=='inn')?pick(AWN):null};
  bxs(m,'stone',0,(plinth-dep)/2,0,w+0.1,plinth+dep,d+0.1,col('#e8e3da'));
  const n=nb(w),nd=nb(d),fr=commercial?'shop':(t==='barn'||t==='smithy')?'barn':'front';
  DOORX=storey(m,w,d,0,plinth,gh-plinth,{f:kinds(n,fr),b:kinds(n,'side'),l:kinds(nd,'side'),r:kinds(nd,'side')},o)??0;
  for(let f=1;f<fl;f++){const ndu=nb(Dt);storey(m,w,Dt,czt,gh+(f-1)*uh,uh,{f:kinds(n,'up'),b:kinds(n,'side'),l:kinds(ndu,'side'),r:kinds(ndu,'side')},{...o,up:true,sillH:0.3,awn:null})}
  if(jet&&fl>1)jetty(m,w,d,gh,jet,n,T);
  const Hr=roof(front?C(m,0,0,czt,PI/2):C(m,0,0,czt),front?Dt:w,span,top,rc,pitch,o,{chim:!rural&&!big&&rng()<0.5});
  if(SIGNC[t]&&t!=='guild'&&t!=='smithy')sign(m,w/2-0.1,gh-0.55,d/2+0.03,SIGNC[t]);
  const fz=d/2;
  // A real reusable fixture on service frontages, not a new prop in the walking lane.
  if(['store','shop','tailor','herbalist','alchemy','inn','restaurant','workshop','guard'].includes(t)&&w>=4.5)facadeLantern(m,-w/2+.42,gh-.87,fz+.15);
  if(commercial&&t!=='inn'){const sx=DOORX+(DOORX>0?-1:1)*1.1;crate(m,sx,fz+0.75,0.5,0.2);crate(m,sx+(DOORX>0?-0.6:0.6),fz+0.7,0.42,-0.3);if(rng()<0.6)plant(m,DOORX+(DOORX>0?0.95:-0.95),0,fz+0.5,0.85,pick(['#f08aa4','#f3cf52','#fbf3e6']))}
  if(!commercial&&!rural&&rng()<0.55)plant(m,DOORX+(rng()<0.5?-1:1)*0.95,0,fz+0.45,0.8,rng()<0.6?pick(['#f08aa4','#f3cf52']):null);
  if(rng()<0.25&&!rural)barrel(m,-w/2+0.5,fz+0.5);
  extras(t,m,b,top,Hr,o,rc,dep,gh,plinth);
  {const fy=gy(m,DOORX,fz+0.6),drop=plinth-0.05-fy;if(drop>0.12&&t!=='guild'){const k=Math.min(4,Math.ceil(drop/0.17));for(let i=0;i<k;i++){const hgt=(i+1)*drop/k;collisionBox(m,DOORX,fy+hgt/2-.05,fz+.38+(k-1-i)*.3,1.5-i*.04,hgt+.1,.32,b.id+'-step-'+i);bx(m,'stone',DOORX,fy+hgt/2-0.05,fz+0.38+(k-1-i)*0.3,1.5-i*0.04,hgt+0.1,0.32,col('#e2dcd2'))}}}
  CUR=null;
}
function extras(t,m,b,top,Hr,o,rc,dep,gh,plinth){const w=b.w,d=b.d,T=o.T;
  if(t==='guild'){const tw=4.4,th=top+7,tm=C(m,0,0,d/2-1.6),c='#e6e0d6';stoneTower(tm,tw,-dep,th,c,{bands:[gh,gh+3.5],faces:['l','r'],wins:[[gh+0.9,0.8,1.5],[gh+4.3,0.8,1.5]]});
    const ff=faceOf(tm,tw,tw,'f');archDoor(ff,0,plinth,1.7,2.9,c,col('#5f8aa0'));archWin(ff,0,gh+1.2,1.0,1.9,c);archWin(ff,0,gh+4.4,0.8,1.4,c);
    hip(tm,tw+0.9,5.0,th+0.27,'#d86a40',T);flag(tm,0,th+5.3,0,'#3f7fa8',2.2);bx(ff,'cloth',-1.45,gh+0.9,0.06,0.7,2.4,0.02,col('#3f7fa8'));bx(ff,'cloth',1.45,gh+0.9,0.06,0.7,2.4,0.02,col('#3f7fa8'));
    for(const s of[-1,1])bx(ff,'iron',s*1.45,gh+2.15,0.1,0.85,0.04,0.04);
    for(const s of[-1,1]){const g0=gy(m,s*3.6,d/2+2.6);const nm=C(m,s*3.6,g0,d/2+2.6);propBox(nm,0,1.05,0,1.62,2.1,.14,'noticeboard');for(const sx of[-0.7,0.7])post(nm,sx,0,2.1,0,0.12,0.12,T);bx(nm,'planks',0,1.45,0,1.5,1.0,0.08,col('#9a7350'));
      for(const sx of[-1,1])bx(nm,'wood',0,1.45+sx*0.53,0,1.62,0.07,0.12,T);for(let i=0;i<5;i++)bx(nm,'paint',-0.5+(i%3)*0.4+R(-0.03,0.03),1.62-Math.floor(i/3)*0.42,0.05,0.28,0.32,0.01,col('#f5ecd6'),0,0,R(-0.1,0.1))}
    {const g0=gy(m,0,d/2+2.2),drop=plinth-g0,k=Math.min(5,Math.max(2,Math.ceil(drop/0.17)));for(let i=0;i<k;i++){const hh=(i+1)*drop/k;collisionBox(m,0,g0+hh/2-.05,d/2+.78+(k-1-i)*.34,3.2-i*.12,hh+.1,.36,activeId+'-guild-step-'+i);bx(m,'stone',0,g0+hh/2-0.05,d/2+0.78+(k-1-i)*0.34,3.2-i*0.12,hh+0.1,0.36,col('#e6e0d6'))}}}
  if(t==='arcane'){const r=1.9,tx=w/2-1.3,tz=-d/2+1.3,th=top+Hr+4.5,c='#ece6f2',tm=C(m,tx,0,tz),cc=col(c);
    propCylinder(tm,0,(th-dep)/2,0,r*1.04,th+dep,'arcane-tower');
    add(tm,'stone',gcache('rt',()=>new THREE.CylinderGeometry(r,r*1.04,1,22,8)),M(0,(th-dep)/2,0,0,0,0,1,th+dep,1),cc);
    for(const y of[top,top+Hr+1.2])add(tm,'stone',new THREE.CylinderGeometry(r+0.1,r+0.1,0.18,22),M(0,y,0),cc.clone().multiplyScalar(1.03));
    for(let k=0;k<4;k++)for(const[y,ww,hh,off]of[[1.4,0.6,1.1,0],[top+0.7,0.62,1.2,PI/4],[top+Hr+1.8,0.6,1.1,0]]){const a=k*PI/2+off;archWin(C(tm,Math.sin(a)*r,0,Math.cos(a)*r,a),0,y,ww,hh,c,0.03,'brass')}
    for(let i=0;i<18;i++){const a=i/18*PI*2;bx(C(tm,0,0,0,a),'stone',0,th-0.2,r+0.06,0.22,0.3,0.24,cc)}
    add(tm,'stone',new THREE.CylinderGeometry(r+0.32,r+0.3,0.36,22),M(0,th+0.12,0),cc.clone().multiplyScalar(1.03));
    const rh=(r+0.6)*1.9;add(tm,'tile',new THREE.ConeGeometry(r+0.6,rh,22,6),M(0,th+0.3+rh/2,0),col('#7a6cb0'),[2*PI*(r+0.6)/3.36,Math.hypot(rh,r+0.6)/0.4]);
    add(tm,'brass',SPH,M(0,th+0.3+rh+0.12,0,0,0,0,0.15,0.15,0.15));flag(tm,0,th+0.3+rh+0.2,0,'#d8705a',1.6)}
  if(t==='guard'){const tw=2.9,th=top+5,tm=C(m,-w/2+1.45,0,-d/2+1.45),c='#e2ddd4';stoneTower(tm,tw,-dep,th,c,{bands:[top],faces:['f','l','r','b'],wins:[[top+1.6,0.5,1.0]]});
    hip(tm,tw+0.8,2.8,th+0.27,'#cf6a40',T);flag(tm,0,th+3.0,0,'#3f7fa8',1.6)}
  if(t==='smithy'){const fm=faceOf(m,w,d,'r');const am=C(fm,-d*0.15,0,0);propBox(am,0,plinth+.9,.25,2.8,1.8,1.1,'forge');add(am,'stone',new THREE.CylinderGeometry(1.3,1.4,1.8,14,1,false,0,PI),M(0,plinth+0.9,0,PI/2),col('#cfc8bc'));add(am,'stone',new THREE.CylinderGeometry(0.75,0.75,1.0,12,1,false,0,PI),M(0,plinth+0.55,0.4,PI/2),col('#3a302a'));
    bx(am,'stone',0,(top+Hr+2.2-dep)/2,-0.5,0.95,top+Hr+2.2+dep,0.95,col('#d4cdc2'));bx(am,'stone',0,top+Hr+2.25,-0.5,1.15,0.14,1.15,col('#cfc8bc'));for(let i=0;i<6;i++){const k=i/5;add(am,'smoke',SPH,M(0.3+k*1.6,top+Hr+2.7+k*3.2,-0.5-k*0.6,0,0,0,0.4+k*0.7,0.32+k*0.55,0.4+k*0.7),col(i%2?'#f2f2f4':'#e2e4ea'))}
    const ff=faceOf(m,w,d,'f');bx(ff,'planks',w*0.28,gh+0.35,0.12,1.8,0.5,0.06,col('#9a7350'));bx(ff,'iron',w*0.28-0.05,gh+0.35,0.16,0.07,0.32,0.03);bx(ff,'iron',w*0.28+0.08,gh+0.47,0.16,0.28,0.11,0.04);
    barrel(m,w/2-0.6,d/2+0.6);{const g0=gy(m,-w*0.25,d/2+1.0);contact(propBox(m,-w*.25,g0+.36,d/2+1,.7,.72,.45,'anvil'),'anvil','work');add(m,'iron',UNIT,M(-w*0.25,g0+0.57,d/2+1.0,0,0,0,0.7,0.3,0.26));bx(m,'wood',-w*0.25,g0+0.21,d/2+1.0,0.45,0.42,0.45,T)}}
  if(t==='workshop'){const fm=faceOf(m,w,d,'f'),dp=1.6,pit=0.36,yH=gh-0.1,yu=z=>yH-z*Math.tan(pit),pz=dp-0.25;
    strip(fm,'wood',0,yH-0.24,0.1,w-0.5,0.2,0.18,T);const xs=w>7?[-w/2+0.35,0,w/2-0.35]:[-w/2+0.35,w/2-0.35];
    const yb=z=>yu(z)-0.13/Math.cos(pit),kb=gcache('kb',()=>{const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(0.7,0);s.lineTo(0.7,-0.1);s.quadraticCurveTo(0.12,-0.12,0,-0.7);s.closePath();return new THREE.ExtrudeGeometry(s,{depth:0.12,bevelEnabled:false,curveSegments:6})});
    for(const x of xs){const g0=gy(fm,x,pz);propBox(fm,x,(g0+yb(pz)-.2)/2,pz,.2,yb(pz)-.2-g0,.2,'porch-post');post(fm,x,g0-0.1,yb(pz)-0.2,pz,0.2,0.2,T);bx(fm,'stone',x,g0+0.05,pz,0.34,0.14,0.34,col('#ddd6cc'));
      if(x<-0.1)add(fm,'wood',kb,M(x,yb(pz)-0.2,pz-0.06),T);else if(x>0.1)add(fm,'wood',kb,M(x,yb(pz)-0.2,pz+0.06,PI),T)}
    strip(fm,'wood',0,yb(pz)-0.1,pz,w-0.2,0.2,0.2,T);roofSlope(fm,w+0.2,0,dp+0.35,yH,pit,rc,{T,tails:0.12,Lw:w,barge:true});
    {const g0=gy(fm,-w*0.2,1.0);propBox(fm,-w*.2,g0+.28,1,2.4,.56,.22,'lumber');for(let i=0;i<5;i++)bx(fm,'planks',-w*0.2,g0+0.06+i*0.11,1.0,2.4,0.1,0.22,col('#c49a6c'),R(-0.05,0.05))}
    {const x=w*0.2,g1=gy(fm,x,1.1);contact(propBox(fm,x,g1+.43,1.1,1.6,.86,.7,'workbench'),'workbench','work');const tint=col('#b8905e');if(!emitKit(fm,'workbench',x,g1,1.1,1.6,.86,.7)){bx(fm,'planks',x,g1+0.82,1.1,1.6,0.08,0.7,tint);for(const a of[-1,1])for(const c of[-1,1])post(fm,x+a*0.7,g1,g1+0.78,1.1+c*0.28,0.08,0.08,T)}}}
  if(t==='restaurant'||t==='inn'){for(let i=0;i<(t==='inn'?2:3);i++){const x=-w/2+1.6+i*2.4,g0=gy(m,x,d/2+2.0);propCylinder(m,x,g0+.39,d/2+2,.5,.78,'table');add(m,'wood',new THREE.CylinderGeometry(0.5,0.5,0.06,14),M(x,g0+0.75,d/2+2.0),col('#a07850'));add(m,'wood',CYL,M(x,g0+0.37,d/2+2.0,0,0,0,0.06,0.74,0.06),T);
    for(const s of[-1,1]){contact(propBox(m,x+s*.75,g0+.24,d/2+2,.38,.48,.38,'stool'),'seat-'+i+'-'+(s<0?'left':'right'),'seat',1,-s*Math.PI/2);bx(m,'wood',x+s*0.75,g0+0.45,d/2+2.0,0.38,0.06,0.38,col('#a07850'));for(const a of[-1,1])for(const b2 of[-1,1])bx(m,'wood',x+s*0.75+a*0.15,g0+0.22,d/2+2.0+b2*0.15,0.04,0.44,0.04,T)}}if(t==='inn')barrel(m,w/2-0.5,d/2+0.6)}
  if(t==='barn'){for(let i=0;i<3;i++){const z=-d/2+1.5+i*1.4,g0=gy(m,w/2+1.2,z);propBox(m,w/2+1.2,g0+.6,z,1.1,1.2,1.2,'hay');add(m,'paint',new THREE.CylinderGeometry(0.6,0.6,1.1,14),M(w/2+1.2,g0+0.6,z,0,0,PI/2),col('#e2c46a'))}}
  if(t==='house_s'||t==='house_m'){if(rng()<0.35){const fm=faceOf(m,w,d,'l');const g0=gy(fm,0,0.3);propBox(fm,0,g0+.46,.3,1.62,.92,.5,'firewood');for(let r=0;r<4;r++)for(let i=0;i<6;i++)add(fm,'wood',CYL,M(-0.7+i*0.28,g0+0.12+r*0.22,0.3,0,PI/2,0,0.11,0.5,0.11),col(pick(['#a07850','#b08a60','#8f6a48'])))}}
}

function stall(m,b){const T=TIMBER();contact(collisionBox(m,0,.45,.45,2.6,.9,.7,b.id+'-counter'),'counter','work',-1);for(const[i,j]of[[-1,-1],[1,-1],[-1,1],[1,1]]){propBox(m,i*1.3,1.15,j*.8,.09,2.3,.09,'stall-post');bx(m,'wood',i*1.3,1.15,j*0.8,0.09,2.3,0.09,T);}bx(m,'planks',0,0.45,0.45,2.6,0.9,0.7,col('#b08a5c'));
  const c=pick(['#d9584a','#e0a040','#5aa0a0','#8ab060','#c07ab0']);const g=new THREE.PlaneGeometry(3.0,2.0,6,2);g.rotateX(-PI/2);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,-p.getZ(i)*0.22);g.computeVertexNormals();add(m,'cloth',g,M(0,2.4,0),col(c));
  const gc=pick([['#d8503c','#86b84e','#f0c442'],['#c98a4a','#d9a060','#b8763c'],['#7d6aa8','#4f8a8a','#e6dcc8']]);for(let i=0;i<10;i++)add(m,'paint',SPH,M(-1.0+(i%5)*0.5,0.98,0.3+Math.floor(i/5)*0.3,0,0,0,0.13,0.09,0.13),col(pick(gc)))}


function mergeBatch(list){let nv=0,ni=0;for(const g of list){nv+=g.attributes.position.count;ni+=g.index?.count??g.attributes.position.count}const pos=new Float32Array(nv*3),norm=new Float32Array(nv*3),uv=new Float32Array(nv*2),color=new Float32Array(nv*3),idx=new (nv>65535?Uint32Array:Uint16Array)(ni);let v=0,k=0;for(const g of list){const n=g.attributes.position.count;pos.set(g.attributes.position.array,v*3);norm.set(g.attributes.normal.array,v*3);uv.set(g.attributes.uv.array,v*2);color.set(g.attributes.color.array,v*3);if(g.index)for(const i of g.index.array)idx[k++]=v+i;else for(let i=0;i<n;i++)idx[k++]=v+i;v+=n;g.dispose()}const g=new THREE.BufferGeometry();for(const [key,a,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',color,3]])g.setAttribute(key,new THREE.BufferAttribute(a,size));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();return g}
function flush(){for(const [key,list] of Object.entries(BATCH)){const ms=new THREE.Mesh(mergeBatch(list),MT[key]);ms.castShadow=!MT[key].transparent&&!['glass','water','smoke','cloth'].includes(key);ms.receiveShadow=!MT[key].transparent;root.add(ms)}BATCH={}}
const chunks=new Map();for(const b of L.buildings){const key=Math.floor(b.x/72)+','+Math.floor(b.z/72);if(!chunks.has(key))chunks.set(key,[]);chunks.get(key).push(b)}
let done=0;for(const bs of chunks.values()){for(const b of bs){activeId=b.id;propIndex=0;rng=mulberry32(([...b.id].reduce((a,c)=>a*31+c.charCodeAt(0),7))>>>0);build(b);done++}flush();progress(done/L.buildings.length);await yieldFrame()}
rng=mulberry32(99);
const paveM=new THREE.MeshStandardMaterial({map:TX.pave,roughness:0.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const dirtM=new THREE.MeshStandardMaterial({color:'#c9b088',roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const STREETS=[];
for(const[k,s]of Object.entries(L.streets)){const cv=new THREE.CatmullRomCurve3(s.pts.map(p=>new THREE.Vector3(p[0],0,p[1])),false,'centripetal');const n=Math.max(8,Math.round(cv.getLength()));const P=cv.getSpacedPoints(n).map(v=>[v.x,v.z]);STREETS.push({...s,id:k,P});
  const v=[],uv=[],ix=[];let acc=0;for(let i=0;i<P.length;i++){const a=P[Math.max(0,i-1)],b2=P[Math.min(P.length-1,i+1)];let tx=b2[0]-a[0],tz=b2[1]-a[1];const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;if(i)acc+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
    for(const sd of[-1,1]){const x=P[i][0]+tz*s.w/2*sd,z=P[i][1]-tx*s.w/2*sd;v.push(x,H(x,z)+0.06,z);uv.push((sd+1)/2*s.w/2.4,acc/2.4)}if(i)ix.push(2*i-2,2*i,2*i-1,2*i-1,2*i,2*i+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  const ms=new THREE.Mesh(g,s.kind==='dirt'?dirtM:paveM);ms.receiveShadow=true;root.add(ms)}
function disc(x,z,rx,rz,flat){const g=new THREE.CircleGeometry(1,48);g.rotateX(-PI/2);const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++){const X=x+p.getX(i)*rx,Z=z+p.getZ(i)*rz;p.setXYZ(i,X,(flat??H(X,Z))+0.08,Z);u.setXY(i,X/2.4,Z/2.4)}g.computeVertexNormals();const ms=new THREE.Mesh(g,paveM);ms.receiveShadow=true;root.add(ms)}
disc(SQ.x,SQ.z,SQ.rx+0.5,SQ.rz+0.5);for(const o of L.open)disc(o.x,o.z,o.r,o.r);
{BASE=SQH;const fm=M(SQ.x,SQH,SQ.z);collisionCylinder(fm,0,.37,0,3.1,.75,'fountain');collisionCylinder(fm,0,1.1,0,.5,2.2,'fountain-column');collisionCylinder(fm,0,2.2,0,1.1,.4,'fountain-basin');add(fm,'stone',new THREE.CylinderGeometry(2.9,3.1,0.75,28),M(0,0.37,0),col('#e8e2d8'));add(fm,'water',new THREE.CylinderGeometry(2.6,2.6,0.05,28),M(0,0.7,0),col('#a8d4e0'));
  add(fm,'stone',new THREE.CylinderGeometry(0.35,0.5,2.2,14),M(0,1.1,0),col('#efe9df'));add(fm,'stone',new THREE.CylinderGeometry(1.1,0.5,0.4,18),M(0,2.2,0),col('#efe9df'))}
for(const f of L.fields){const g=new THREE.PlaneGeometry(f.w,f.d,Math.ceil(f.w/2),Math.ceil(f.d/2));g.rotateX(-PI/2);const p=g.attributes.position,cl=new Float32Array(p.count*3);
  const cc=pick([['#e0c86a','#cdb45a'],['#a6c86a','#92b45c'],['#c8a46a','#b08c58']]);const ca=new THREE.Color(cc[0]),cb=new THREE.Color(cc[1]);const c=Math.cos(f.a),s=Math.sin(f.a);
  for(let i=0;i<p.count;i++){const lx=p.getX(i),lz=p.getZ(i);const x=f.x+lx*c+lz*s,z=f.z-lx*s+lz*c;p.setXYZ(i,x,H(x,z)+0.12,z);const k=(Math.floor((lx+f.w/2)/2)%2)?ca:cb;cl.set([k.r,k.g,k.b],i*3)}
  g.setAttribute('color',new THREE.BufferAttribute(cl,3));g.computeVertexNormals();const ms=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1}));ms.receiveShadow=true;root.add(ms)}

flush();
const stats={buildings:L.buildings.length,streets:roads.length,fields:L.fields.length,meshes:root.children.length,colliders:collisions.length,architectureKit:{...kitUsage}};
// A fixed non-shadow-casting light pool keeps the light count stable on mobile.
const ambient=new THREE.HemisphereLight(0xdceaff,0xc2aa91,.85);root.add(ambient);
const lights=Array.from({length:4},()=>{const l=new THREE.PointLight(0xffb563,0,10,2);root.add(l);return l});
const local=new THREE.Vector3(),lightPool=createTownLightPool(lights.length);let lastTick=null,nightGain=null;
const windowLights=windowAnchors.map(position=>({position,color:new THREE.Color(0xffb563),intensity:22,range:10,nightOnly:true}));
const lightSources=[...authoredLights,...windowLights];
MT.glass.emissive.set('#e3a45d');MT.lamp.emissive.set('#ffb55b');
return {root,collisions,stats,update(night,day=night?0:1,view=null,now=0,lampUniforms=null){
 ambient.intensity=.18+.67*day;
 const dt=lastTick!==null&&now>=lastTick?Math.min(.1,now-lastTick):0;lastTick=now;
 if(root.visible)for(const mixer of mixers)mixer.update(dt);
 const nightTarget=night?1:0;
 if(nightGain===null)nightGain=nightTarget;
 else nightGain+=Math.max(-dt/.8,Math.min(dt/.8,nightTarget-nightGain));
 MT.glass.emissiveIntensity=nightGain;MT.lamp.emissiveIntensity=nightGain;
 if(!root.visible||!view){
  lightPool.reset();
  for(let i=0;i<lights.length;i++){lights[i].intensity=0;lampUniforms?.[i]?.set(0,-1e4,0,0)}
  return;
 }
 const slots=lightPool.update(lightSources,view,now,dt,nightGain);
 root.updateWorldMatrix(true,false);
 for(let i=0;i<lights.length;i++){
  const {source:p,gain}=slots[i],l=lights[i];
  if(p){
   const strength=gain*(p.nightOnly?nightGain:1);
   l.position.copy(root.worldToLocal(local.copy(p.position)));l.color.copy(p.color);l.distance=p.range;l.intensity=p.intensity*strength;
   lampUniforms?.[i]?.set(p.position.x,p.position.y,p.position.z,Math.min(1.2,p.intensity/18)*strength);
  }else{l.intensity=0;lampUniforms?.[i]?.set(0,-1e4,0,0)}
 }
 },dispose(){for(const mixer of mixers)mixer.stopAllAction();kit.dispose({materials:false});const materials=new Set(Object.values(MT)),textures=new Set([...retainedTextures,...Object.values(pigment??{})]);root.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v)}});materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());root.removeFromParent()}}
}
