// Shared authored world placement. Coordinates are metres; Euler rotation
// uses radians in XYZ order. Primitive adapters require yaw-only rotation;
// arbitrary rotations are supported by exact rendered triangle geometry.
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const pos=v=>Number.isFinite(v)&&v>0;
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(v);
export function surfacePolicy({support=true,climb=support?"face":"none",nav=support,camera=true}={}){
 return {id:"authored-solid",block:true,support,mantle:climb!=="none",climb,nav,camera,water:false,oneWay:false};
}
export function normalizeWorldPlacements(regionId,specs){
 if(!key(regionId)||!Array.isArray(specs))throw new TypeError("invalid placement batch");
 const seen=new Set();
 return specs.map(raw=>{
  if(!raw||!key(raw.id)||seen.has(raw.id)||!["solid","decorative","volume"].includes(raw.physics))throw new TypeError("invalid or duplicate placement");
  seen.add(raw.id);
  const {shape:s,transform:t,policy:p}=raw;
  if(!t||!vec(t.position,3)||!vec(t.rotation,3)||!vec(t.scale,3)||!t.scale.every(pos))throw new TypeError("invalid placement transform");
  if(!s||!["box","cylinder","profile","rock","meshBox","plane","water","lathe","arch"].includes(s.type))throw new TypeError("invalid placement shape");
  if(["box","meshBox"].includes(s.type)&&(!vec(s.size,3)||!s.size.every(pos)))throw new TypeError("invalid box dimensions");
  if(s.type==="cylinder"&&(!pos(s.radius)||!pos(s.height)||t.scale[0]!==t.scale[2]))throw new TypeError("invalid cylinder dimensions/scale");
  if(s.type==="profile"&&(!pos(s.width)||!Array.isArray(s.sections)||s.sections.length<2||s.sections.length>128||s.sections.some((q,i)=>!vec(q,2)||q[1]<0||i&&q[0]<=s.sections[i-1][0])))throw new TypeError("invalid profile sections");
  if(s.type==="lathe"&&(!Array.isArray(s.profile)||s.profile.length<3||s.profile.length>64||s.profile.some(q=>!vec(q,2)||q[0]<0||q[1]<0)||!Number.isInteger(s.segments)||s.segments<12||s.segments>64||!Number.isInteger(s.flutes)||s.flutes<0||s.flutes>16))throw new TypeError("invalid lathe profile");
  if(s.type==="arch"&&(!pos(s.inner)||!pos(s.outer)||s.outer<=s.inner||!pos(s.depth)||!Number.isFinite(s.start)||!pos(s.length)||s.length>Math.PI*2||!Number.isInteger(s.segments)||s.segments<8||s.segments>64))throw new TypeError("invalid arch dimensions");
  if(s.type==="rock"&&(!Number.isSafeInteger(s.seed)||s.seed<0))throw new TypeError("invalid rock seed");
  if(["plane","water"].includes(s.type)&&(!vec(s.size,2)||!s.size.every(pos)))throw new TypeError("invalid surface dimensions");
  if(["box","cylinder","plane","water"].includes(s.type)&&(t.rotation[0]!==0||t.rotation[2]!==0))throw new TypeError("primitive requires yaw-only rotation");
  if(raw.physics==="solid"){
   if(!p||p.id!=="authored-solid"||!["block","support","mantle","nav","camera","water","oneWay"].every(k=>typeof p[k]==="boolean")||!["none","face","mantleOnly"].includes(p.climb)||!p.block||p.water||p.oneWay||p.mantle!==(p.climb!=="none")||p.nav&&!p.support||p.mantle&&!p.support||["plane","water"].includes(s.type))throw new TypeError("unsupported solid placement policy");
  }else if(raw.physics==="volume"){
   if(s.type!=="water"||!pos(s.depth)||p!==undefined)throw new TypeError("water volume requires positive depth and no solid policy");
  }else if(p!==undefined||s.type==="water")throw new TypeError("decorative placement has no physics policy");
  return {id:raw.id,collisionId:regionId+":"+raw.id,regionId,physics:raw.physics,shape:JSON.parse(JSON.stringify(s)),transform:{position:[...t.position],rotation:[...t.rotation],scale:[...t.scale]},policy:p?{...p}:null,name:raw.name??raw.id,material:raw.material??"stone"};
 });
}
