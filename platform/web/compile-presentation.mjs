import {createHash} from "node:crypto";
// Resolve the shared art and shader sources at build time. The Web runtime
// imports only presentation functions, never the original game or its loop.
export function compilePresentation(read){
 const game=read('src/gameplay/gameplay.part.js'),region=read('src/world/region.part.js');
 const source=read('src/render/world-render.part.js'),town=read('src/world/town-v14.js');
function cut(s,a,b){
 const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Original rendering source boundary: '+a);return s.slice(i,j);
}
 const aliases='const {Vector3,Vector2,ShaderMaterial,UniformsUtils,UniformsLib,FrontSide,BackSide,DoubleSide,DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,Mesh,SphereGeometry,PlaneGeometry,CanvasTexture,Group,BufferGeometry,Float32BufferAttribute,SpriteMaterial,Sprite,Vector4,LinearMipmapNearestFilter,Matrix4,Quaternion,Euler,Color,Box3,Sphere,InstancedMesh,InstancedBufferGeometry,InstancedBufferAttribute,WebGLRenderTarget,Scene,OrthographicCamera,MeshDepthMaterial,RGBADepthPacking,Points,BufferAttribute,Frustum,IcosahedronGeometry,Matrix3,BoxGeometry,CylinderGeometry,LatheGeometry,Shape,ExtrudeGeometry}=T; const three_module_exports=T,CFG=meta.config,GRID_N=meta.gridN,CHUNK_CELLS=CFG.chunk/CFG.cell,World={rivers:meta.riverPaths??[],region:{id:meta.region}}; const IS_MOBILE=matchMedia("(pointer: coarse)").matches||Math.min(innerWidth,innerHeight)<600; const WorldCollision=null; const addCyl=()=>{}; const sample=(x,z)=>meta.greatTree?.y+.5;';
 const highlandCode=cut(game,'function mesh(geo','function box(g,')+'\n'+cut(game,'function labProfileGeometry(','function curvedLabGeometry(')+'\n'+cut(game,'function worldPlacementGeometry(','function placeWorldSurface(')+'\n'+cut(game,'function combineWorldPlacementVisuals(','function mountWorldPlacements(')+'\nfunction makeHighlandMaterials(){'+cut(game,'const stonework=(tint,course)','for(const batch of highland)')+'return materials;}';
 const environment=  aliases+'\n'+cut(region,'function mulberry32(','var N3 = makePerlin(4242);')+'\nvar N3=makePerlin(4242);\n'+
  cut(source,'var shared =','var SPLIT =')+'\n'+cut(source,'var SPLIT =','// The terrain cut needs a vertical boundary')+'\n'+cut(source,'var WATER_COMMON =','var CELL = 32;')+'\n'+
  cut(game,'var LEAF_CELL =','var RANGE2 = 90;')+'\n'+cut(game,'var CLOCK_RATE =','var NavGrid = class')+'\n'+highlandCode+'\nreturn {Forest,Rocks,Grass,makeLeafAtlas,buildGreatTree,shared,makeNoiseTexture,makeNatureNoiseTexture,makeStrokeTexture,makeTerrainMaterial,makeSky,makeOcean,makeRivers,GameClock,buildNodeGeometry,GRAPHICS,graphicsKey,createAdaptiveDpr,setNodeHeights:h=>{World.H=h;}'+',worldPlacementGeometry,combineWorldPlacementVisuals,makeHighlandMaterials'+'};';
 const equipment=cut(game,'var COL = { steel:','const worldAssetMaterials=');
 const materials=cut(town,'function mulberry32(a)','const kit=createArchitectureKit')+
  '\nconst kit={materials:new Map()};\n'+cut(town,'const MT=Object.fromEntries(kit.materials)','/* ---------- batching ---------- */');
 return `
export const townSourceDigest="${createHash("sha256").update(town).digest("hex")}";
export function environment(T,meta,PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment){
${environment}
}
export function equipmentModels({BufferAttribute,BufferGeometry,Matrix4,Vector3,Quaternion,Euler,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry}){
${equipment}
return MODELS;
}
export function townMaterials(THREE,anisotropy,pigment,pigmentWithStructure){
${materials}
return {MT,TX,retainedTextures};
}`;
}
