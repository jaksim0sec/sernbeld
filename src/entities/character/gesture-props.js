import {easternMoves} from './gesture-eastern.js';
import {REASSEMBLY_CHANNEL} from '../../core/skill-fragments.js';
// Sernbeld combat motion lab.html: direct source transplant, visual-only.
// Original ranges: 669–701, 887–1579, 1618–2597, 2601–2697, 2716–2821,
// 2991–3000, 3397–3416, 3600–3657. No production combat or collision authority.
import {createWeaponDissolve} from './weapon-dissolve.js';
import {mountWeapon} from './avatar-motion.js';
import {gesturePalmFrame} from './gesture-retarget.js';
import {resolveManaNature,tintMagicColor} from '../../core/mana-natures.js';

// A shader is forgotten with the last material that uses it, and building it
// again stops the picture. One retired material of each kind therefore stays.
const retired=new Map();
const programOf=m=>[m.type,m.side,m.transparent,m.blending,!!m.map,m.customProgramCacheKey?.()??'',m.vertexShader??'',m.fragmentShader??''].join('|');
function retire(m,persistent){
 if(!persistent){m.dispose();return;}
 // built: its shader exists. One that was never drawn holds nothing.
 const key=programOf(m),old=retired.get(key);if(old===m)return;
 if(old&&(old.userData.built||!m.userData.built)){m.dispose();return;}
 old?.dispose();retired.set(key,m);
}
// lights: a pool shared by several of these. A light more or less in the scene
// makes every lit surface build its shader anew.
export const createGestureLights=(THREE,parent,count=2)=>Array.from({length:count},()=>{const l=new THREE.PointLight(0xffffff,0,8,1.6);parent.add(l);return {l,t:1,life:1,peak:0,shared:true,owner:null};});
export function createGestureProps(THREE,actor,record,{getCamera,quality=2,mana=1,persistent=false,getOrigin,getGround,actualWeapon,presentationWeapon,lights=null}={}){
// Validate capabilities before allocating a scene or touching the actor.
const missing=["BoxGeometry","BufferAttribute","BufferGeometry","CanvasTexture","CatmullRomCurve3","CircleGeometry","Color","ConeGeometry","CylinderGeometry","DataTexture","Euler","ExtrudeGeometry","Float32BufferAttribute","Group","IcosahedronGeometry","InstancedBufferAttribute","InstancedBufferGeometry","InstancedMesh","LatheGeometry","Matrix4","Mesh","MeshBasicMaterial","MeshLambertMaterial","MeshToonMaterial","OctahedronGeometry","PlaneGeometry","PointLight","Quaternion","RingGeometry","ShaderMaterial","Shape","Skeleton","SphereGeometry","TorusGeometry","TubeGeometry","Vector2","Vector3","Vector4"].filter(k=>typeof THREE[k]!=='function');
if(missing.length)throw Error('Incomplete gesture visual Three.js namespace: '+missing.join(', '));
const worldEffects=persistent||record.category==='combat'||record.category==='reaction';
 const scene=new THREE.Group();scene.name=worldEffects?'gesture-world-effects':'gesture-preview-props';
 // World FX coordinates never inherit the character root. Ground-relative
 // source recipes use a captured floor offset, including delayed descendants.
 let fxGround=0,castGround=0,onCombatQuery=null;
 // The equipped weapon persists, but each authored stage owns its FX context.
 let castOwner=null,fxOwner=null,castAim=null,groundThreat=null,groundWindup=null,ritual=null,ritualFailed=false;
 const isNeutralEffect=()=>fxOwner?.neutral===true;
 // Powder, smoke and splinters are no magic: what runs inside solid() shows
 // whether or not mana was spent.
 let matter=false;const solid=fn=>(...args)=>{const was=matter;matter=true;try{return fn(...args);}finally{matter=was;}};
 const isCurrentEffect=()=>!fxOwner||fxOwner===castOwner;
 const hideNeutralMesh=f=>{if(f.owner?.neutral&&f.mesh&&!['gesture-released-arrow','gesture-neutral-bolt'].includes(f.mesh.name))f.mesh.visible=false;};
 const actorOrigin=new THREE.Vector3(),actorHeading=new THREE.Quaternion();
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), DEG=Math.PI/180, GRIP=.9, Y_AXIS=V(0,1,0);
const _v1=V(),_v2=V(),_v3=V(),_v4=V(),shared=[];
const DIR={swing:[],mod:{m:mana,s:1},fxOn:true,wpn:null,trail:null};
const camera={position:V(0,2,4),quaternion:new THREE.Quaternion()};
const CHAR={T:{pelvisPos:V()},rig:{id:{head:0},wp:[V()]}};
const matFinal={uniforms:{uFlash:{value:0},uFlashCol:{value:new THREE.Color()},uAber:{value:0},uBloom:{value:0}}};
const ANV=V(0,.03,.7),CH=V(0,0,-.23),RK=V(0,0,.96);
class Clip {constructor(def){Object.assign(this,def);}}
let shake=0;
function addShake(a){shake=Math.max(shake,a);}
function makeGradientMap(stops) {
  const d = new Uint8Array(stops.length * 4);
  stops.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v * 255); d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, stops.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
const TOON_GRAD = makeGradientMap([0.16, 0.42, 1.0, 1.0, 1.0]);
function toonMat(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: opts.grad || TOON_GRAD, emissive: new THREE.Color(opts.emissive || '#000000') });
  const u = { uRim: { value: new THREE.Color(opts.rim || '#bcd2ff') }, uRimK: { value: opts.rimK ?? 0.55 }, uGlow: { value: new THREE.Color(0, 0, 0) } };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK; uniform vec3 uGlow;')
      .replace('#include <opaque_fragment>', `
        { vec3 vd = normalize(vViewPosition); float fr = 1.0 - clamp(dot(normal, -vd), 0.0, 1.0);
          float rim = smoothstep(0.62, 0.78, fr) * uRimK;
          outgoingLight += uRim * rim * (0.6 + 0.4 * diffuseColor.r);
          outgoingLight += uGlow * (0.35 + 1.4 * pow(fr, 2.0)); }
        #include <opaque_fragment>`);
  };
  return m;
}
function outlineMat(color, width) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.BackSide });
  const u = { uOut: { value: width } }; m.userData.u = u;
  m.onBeforeCompile = sh => {
    sh.uniforms.uOut = u.uOut;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uOut;')
      .replace('#include <project_vertex>', 'transformed += normalize(objectNormal) * uOut;\n#include <project_vertex>\ngl_Position.z += 0.0035 * gl_Position.w;');
  };
  return m;
}
// ============ WEAPONS (weapon space: +Y blade, +Z edge, origin = right-hand grip) ============
const DISSOLVE_GLSL_V = `varying vec3 vWLoc;`;
function weaponMat(color, u, opts = {}) {
  const m = toonMat(color, { rim: opts.rim || '#e8f0ff', rimK: opts.rimK ?? 0.7, emissive: opts.emissive });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    base(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWLoc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWLoc = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWLoc; uniform float uDis, uLen, uSweep; uniform vec3 uDisCol;
      float wh(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      float wn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float dField = (vWLoc.y + 0.35) / (uLen + 0.5) * 0.75 + wn(vWLoc * 38.0) * 0.25;
      if (dField > uDis) discard;`)
      .replace('#include <opaque_fragment>', `
      float edge = 1.0 - smoothstep(0.0, 0.045, uDis - dField);
      outgoingLight += uDisCol * edge * 6.0 * step(uDis, 0.999);
      float sw = exp(-pow((vWLoc.y - uSweep) * 9.0, 2.0));
      outgoingLight += vec3(1.6, 1.5, 1.3) * sw;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wpn' + (opts.key || '');
  return m;
}
function glowMat(u, colorKey) {
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: false,
    vertexShader: `varying vec3 vWLoc; void main(){ vWLoc=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vWLoc; uniform float uDis, uLen, uWGlow, uTime; uniform vec3 uGlowCol;
      float wh(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ float dField=(vWLoc.y+0.35)/(uLen+0.5)*0.75+wh(floor(vWLoc*60.))*0.25; if(dField>uDis) discard;
        float pulse=0.85+0.15*sin(uTime*3.0+vWLoc.y*10.0);
        gl_FragColor=vec4(uGlowCol*(0.7+uWGlow*2.6)*pulse,1.); }`
  });
}

// diamond cross-section blade from stations [y, halfWidthEdge, halfWidthBack, halfThick, zOff]
function bladeGeo(st) {
  const P = [];
  const ring = s => [[s[4] || 0, s[0], s[1]], [s[3], s[0], 0], [s[4] || 0, s[0], -s[2]], [-s[3], s[0], 0]].map(p => [p[1] === undefined ? 0 : p[0], p[1], p[2] + (s[4] || 0)]);
  const R = st.map(s => [[0, s[0], s[1] + (s[4] || 0)], [s[3], s[0], s[4] || 0], [0, s[0], -s[2] + (s[4] || 0)], [-s[3], s[0], s[4] || 0]]);
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 4; k++) {
    const a = R[i][k], b = R[i][(k + 1) % 4], c = R[i + 1][(k + 1) % 4], d = R[i + 1][k];
    P.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
function lathe(profile, seg = 16) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg); return g; }
function extrudeShape(pts, depth, bevel = 0.003) {
  const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -depth / 2); return g;
}
function curvePts(fn, n) { const a = []; for (let i = 0; i <= n; i++) a.push(fn(i / n)); return a; }


// Shared arrow geometry/materials are adapter-owned, not projectile-owned.
const arrowAssets = new Map();
function makeArrowMesh(head, glow, len = 0.74) {
  let asset = arrowAssets.get(len);
  if (!asset) {
    const shaftG = new THREE.CylinderGeometry(0.0045, 0.0045, len - 0.06, 6); shaftG.rotateX(Math.PI / 2); shaftG.translate(0, 0, (len - 0.06) / 2);
    const hg = new THREE.ConeGeometry(0.012, 0.07, 4); hg.rotateX(Math.PI / 2); hg.translate(0, 0, len - 0.03);
    // Bake the three original rotated fins into one draw, retaining their
    // positions, winding and UVs (all share the same double-sided material).
    const plane=new THREE.PlaneGeometry(0.02,0.09), positions=[],uvs=[],indices=[];
    const pos=plane.attributes.position,uv=plane.attributes.uv;
    for(let i=0;i<3;i++){
      const angle=i/3*Math.PI*2,cos=Math.cos(angle),sin=Math.sin(angle),base=positions.length/3;
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j)+0.012,y=pos.getY(j)*Math.cos(Math.PI/2);
        positions.push(x*cos-y*sin,x*sin+y*cos,0.07+pos.getY(j)*Math.sin(Math.PI/2));
        uvs.push(uv.getX(j),uv.getY(j));
      }
      for(let j=0;j<plane.index.count;j++)indices.push(base+plane.index.getX(j));
    }
    plane.dispose();
    const finG=new THREE.BufferGeometry();
    finG.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    finG.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    finG.setIndex(indices);finG.computeVertexNormals();
    asset = {shaftG, hg, finG,
      wood:new THREE.MeshLambertMaterial({color:new THREE.Color('#d9c8a6')}),
      fl:new THREE.MeshBasicMaterial({color:new THREE.Color('#ffd36e'),side:THREE.DoubleSide})};
    for (const resource of Object.values(asset)) { resource.userData.keep=true; shared.push(resource); }
    arrowAssets.set(len,asset);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(asset.shaftG, asset.wood),new THREE.Mesh(asset.hg, head));
  g.add(new THREE.Mesh(asset.finG,asset.fl));
  return g;
}
class Weapon {
  constructor(kind) {
    this.kind = kind; this.group = new THREE.Group();
    this.u = { uDis: { value: 1.0 }, uLen: { value: 1 }, uSweep: { value: -9 }, uDisCol: { value: new THREE.Color(1, 1, 1) },
      uWGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 } };
    this['build_' + kind]();
    this.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  }
  add(geo, mat, outline = true) {
    const m = new THREE.Mesh(geo, mat); this.group.add(m);
    if (outline) { const o = new THREE.Mesh(geo, this.outMat); this.group.add(o); }
    return m;
  }
  common(len, steel, glowCol, disCol) {
    this.u.uLen.value = len; this.u.uGlowCol.value.set(glowCol); this.u.uDisCol.value.set(disCol);
    this.steel = weaponMat(steel, this.u, { key: this.kind + 's', rimK: 0.9 });
    this.dark = weaponMat('#2e2a3a', this.u, { key: this.kind + 'd', rimK: 0.4 });
    this.gold = weaponMat('#d9b36c', this.u, { key: this.kind + 'g', rim: '#fff2cc', rimK: 0.8 });
    this.glow = glowMat(this.u);
    this.outMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#1e2236'), side: THREE.BackSide });
    this.outMat.onBeforeCompile = sh => { sh.uniforms.uDis = this.u.uDis; sh.uniforms.uLen = this.u.uLen;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWLoc;').replace('#include <project_vertex>', 'vWLoc = position; transformed += normalize(normal) * 0.0022;\n#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWLoc; uniform float uDis,uLen;\nfloat wh(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif((vWLoc.y+0.35)/(uLen+0.5)*0.75+0.12>uDis) discard;'); };
    this.outMat.customProgramCacheKey = () => 'wout' + this.kind;
  }
  // ---- one-handed longsword: "Windward" ----
  build_sword() {
    this.common(0.95, '#dfe7f2', '#7ff5e0', '#9ff3e6');
    this.base = 0.12; this.tip = 0.96; this.color = '#8ff0e2';
    const st = []; const N = 14;
    for (let i = 0; i <= N; i++) { const t = i / N, y = 0.1 + t * 0.78; const w = 0.027 - t * 0.006 + Math.sin(t * Math.PI) * 0.002; st.push([y, w, w, 0.0055, 0]); }
    st.push([0.94, 0.009, 0.009, 0.004, 0]); st.push([0.965, 0.0005, 0.0005, 0.0005, 0]);
    this.add(bladeGeo(st), this.steel);
    // fuller inlay (glow), both faces
    const inl = new THREE.BoxGeometry(0.002, 0.6, 0.006); inl.translate(0.0052, 0.42, 0); this.add(inl, this.glow, false);
    const inl2 = inl.clone(); inl2.translate(-0.0104, 0, 0); this.add(inl2, this.glow, false);
    // swept guard (in edge plane), wings curve toward blade
    const wing = curvePts(t => [Math.sin(t * Math.PI * 0.5) * 0.105, 0.075 + Math.pow(t, 2.2) * 0.055], 10);
    const guardPts = [...wing.map(p => [p[1], p[0]]), ...wing.slice().reverse().map(p => [p[1] - 0.012 - (0.105 - p[0]) * 0.08, p[0] * 0.9])];
    const gs = new THREE.Shape(); // build symmetric guard in (z,y) plane
    const L = []; for (let i = 0; i <= 12; i++) { const t = i / 12; L.push([Math.sin(t * Math.PI * 0.5) * 0.1, 0.082 + Math.pow(t, 2.4) * 0.06]); }
    const R = L.map(p => [p[0], p[1] - 0.016 + Math.pow(p[0] / 0.1, 3) * 0.012]).reverse();
    const half = [...L, ...R];
    const pts = [...half.map(p => [p[0], p[1]]), ...half.slice().reverse().map(p => [-p[0], p[1]])];
    const gg = extrudeShape(pts.map(p => [p[0], p[1]]), 0.016, 0.003); gg.rotateY(Math.PI / 2); // shape x -> z(edge)
    this.add(gg, this.gold);
    const gem = new THREE.OctahedronGeometry(0.013, 0); gem.scale(0.7, 1.3, 0.7); gem.translate(0, 0.088, 0); this.add(gem, this.glow, false);
    const gem2 = gem.clone(); gem2.rotateY(Math.PI / 2); this.add(gem2, this.glow, false);
    this.add(lathe([[0.0, -0.08], [0.015, -0.078], [0.0145, -0.04], [0.0135, 0], [0.0145, 0.04], [0.015, 0.068], [0.0, 0.07]]), this.dark);
    this.add(lathe([[0, -0.118], [0.012, -0.112], [0.02, -0.098], [0.016, -0.085], [0.012, -0.078], [0, -0.076]], 10), this.gold);
    const pg = new THREE.OctahedronGeometry(0.008, 0); pg.translate(0, -0.122, 0); this.add(pg, this.glow, false);
  }
  // ---- greatsword: "Emberfall" ----
  build_greatsword() {
    this.common(1.5, '#a9b2c4', '#ff8a3d', '#ffb066');
    this.base = 0.2; this.tip = 1.5; this.color = '#ff9a4a';
    const st = []; const N = 18;
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = 0.14 + t * 1.22;
      let we = 0.06 - t * 0.012, wb = 0.05 - t * 0.012;
      if (t < 0.14) { we += 0.012 * (1 - t / 0.14); wb -= 0.012 * (t / 0.14) * (t < 0.07 ? 0 : 1); }
      st.push([y, we, wb, 0.009 - t * 0.002, 0]);
    }
    st.push([1.42, 0.026, 0.02, 0.006, 0]); st.push([1.5, 0.0008, 0.0008, 0.0008, 0.0]);
    this.add(bladeGeo(st), this.steel);
    // ember channel
    const ch = new THREE.BoxGeometry(0.002, 0.95, 0.012); ch.translate(0.0085, 0.72, -0.004); this.add(ch, this.glow, false);
    const ch2 = ch.clone(); ch2.translate(-0.017, 0, 0); this.add(ch2, this.glow, false);
    // heavy guard with horns
    const gpts = [[-0.15, 0.115], [-0.12, 0.15], [-0.05, 0.135], [0, 0.155], [0.05, 0.135], [0.12, 0.15], [0.15, 0.115], [0.08, 0.1], [0.0, 0.095], [-0.08, 0.1]];
    const gg = extrudeShape(gpts, 0.04, 0.005); gg.rotateY(Math.PI / 2); this.add(gg, this.gold);
    const core = new THREE.OctahedronGeometry(0.022, 0); core.scale(0.8, 1.2, 0.8); core.translate(0, 0.125, 0); this.add(core, this.glow, false);
    this.add(lathe([[0, -0.25], [0.019, -0.248], [0.018, -0.12], [0.0175, 0], [0.019, 0.09], [0, 0.095]]), this.dark);
    this.add(lathe([[0, -0.3], [0.02, -0.29], [0.03, -0.27], [0.022, -0.25], [0, -0.245]], 8), this.gold);
  }
  // ---- spear: "Skypiercer" ----
  build_spear() {
    this.common(1.32, '#e3e9f7', '#9cc0ff', '#b9d0ff');
    this.base = 0.98; this.tip = 1.34; this.color = '#9fc2ff';
    this.add(lathe([[0, -1.02], [0.016, -1.0], [0.015, 0.9], [0, 0.91]], 10), this.dark);
    [-0.98, -0.55, 0.18, 0.62, 0.9].forEach(y => this.add(lathe([[0.0, y - 0.018], [0.019, y - 0.014], [0.019, y + 0.014], [0, y + 0.018]], 10), this.gold));
    const st = []; const N = 12;
    for (let i = 0; i <= N; i++) { const t = i / N, y = 0.96 + t * 0.36; const w = Math.sin(Math.min(t * 1.25, 1) * Math.PI * 0.9 + 0.15) * 0.036 * (1 - t * 0.6) + 0.004; st.push([y, w, w, 0.006 * (1 - t * 0.7), 0]); }
    this.add(bladeGeo(st), this.steel);
    // crescent wings
    const L = []; for (let i = 0; i <= 10; i++) { const t = i / 10; L.push([0.02 + Math.sin(t * Math.PI * 0.6) * 0.07, 0.9 + t * 0.12 - Math.pow(t, 3) * 0.02]); }
    const R = L.map(p => [p[0] * 0.75, p[1] - 0.025 * (1 - (p[0] - 0.02) / 0.07)]).reverse();
    const half = [...L, ...R];
    const gg = extrudeShape([...half, ...half.slice().reverse().map(p => [-p[0], p[1]])], 0.01, 0.002); gg.rotateY(Math.PI / 2); this.add(gg, this.gold);
    const gem = new THREE.OctahedronGeometry(0.014, 0); gem.scale(0.7, 1.4, 0.7); gem.translate(0, 0.94, 0); this.add(gem, this.glow, false);
    const inl = new THREE.BoxGeometry(0.0016, 0.2, 0.004); inl.translate(0.006, 1.08, 0); this.add(inl, this.glow, false);
    const inl2 = inl.clone(); inl2.translate(-0.012, 0, 0); this.add(inl2, this.glow, false);
  }
  // ---- wand: "Starling" (long rod, gripped about a quarter up the shaft) ----
  build_wand() {
    this.common(1.35, '#e9e2d4', '#b9a8ff', '#cdbfff');
    this.base = 0.1; this.tip = 0.78; this.color = '#a9a0ff';
    const Y0 = -0.2;
    const wood = weaponMat('#5a3f35', this.u, { key: 'wandw', rim: '#ffd9b8', rimK: 0.5 });
    // long tapered shaft: butt at -0.3, swell under the head
    this.add(lathe([[0, -0.3], [0.011, -0.296], [0.0135, -0.24], [0.0125, 0.0], [0.011, 0.3], [0.0095, 0.62], [0.009, 0.78], [0.0125, 0.83], [0.008, 0.86], [0, 0.862]], 12), wood);
    // grip wrap + gold collars along the rod
    this.add(lathe([[0, -0.08], [0.0155, -0.078], [0.0155, 0.08], [0, 0.082]], 12), this.dark);
    for (const y of [-0.088, 0.088, 0.42, 0.83]) this.add(lathe([[0, y - 0.007], [0.0165, y - 0.006], [0.0178, y], [0.0165, y + 0.006], [0, y + 0.007]], 14), this.gold, false);
    this.add(lathe([[0, -0.33], [0.012, -0.322], [0.016, -0.31], [0.012, -0.298], [0, -0.296]], 10), this.gold);
    // glowing rune band
    const band = new THREE.CylinderGeometry(0.0105, 0.0105, 0.16, 12, 1, true); band.translate(0, 0.56, 0); this.add(band, this.glow, false);
    // claw prongs cradling the crystal
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2;
      const pts = curvePts(t => new THREE.Vector3(Math.cos(a) * (0.008 + Math.sin(t * Math.PI) * 0.034), 0.84 + t * 0.11, Math.sin(a) * (0.008 + Math.sin(t * Math.PI) * 0.034)), 10);
      this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0034, 5), this.gold, false); }
    // crystal + inner core + star
    const cr = new THREE.OctahedronGeometry(0.038, 0); cr.scale(0.8, 1.6, 0.8); cr.translate(0, 0.9, 0); this.add(cr, this.steel);
    const core = new THREE.OctahedronGeometry(0.025, 0); core.scale(0.8, 1.6, 0.8); core.translate(0, 0.9, 0); this.add(core, this.glow, false);
    const star = new THREE.OctahedronGeometry(0.009, 0); star.translate(0, 0.98, 0); this.add(star, this.glow, false);
    new Set(this.group.children.map(m => m.geometry)).forEach(g => g.translate(0, Y0, 0));
  }
  // ---- bow: "Dawnwhistle" (held in the LEFT hand; +Y up the limb, +Z = arrow direction) ----
  build_bow() {
    this.hand = 'left';
    this.common(1.3, '#f1e6cf', '#ffd36e', '#ffe7a8');
    this.base = 0.0; this.tip = 0.6; this.color = '#ffd36e';
    const wood = weaponMat('#e9dcc2', this.u, { key: 'bowl', rim: '#fff4d6', rimK: 0.9 });
    const limbZ = y => { const t = Math.abs(y) / 0.62; return -0.13 * t * t + 0.05 * Math.pow(t, 7); };  // reflex, recurved tips
    for (const sg of [1, -1]) {
      const pts = curvePts(t => new THREE.Vector3(0, sg * (0.06 + t * 0.56), limbZ(0.06 + t * 0.56)), 24);
      const crv = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(crv, 32, 0.012, 7);
      // taper the limb toward the tip
      const P = g.attributes.position, c = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = Math.min(Math.abs(y) / 0.62, 1), k = 1 - 0.55 * t;
        const cz = limbZ(Math.abs(y)); P.setX(i, P.getX(i) * (k + 0.25 * (1 - t))); P.setZ(i, cz + (P.getZ(i) - cz) * k); }
      g.computeVertexNormals(); this.add(g, wood);
      // gold inlay riding the limb's back + tip cap
      const ip = curvePts(t => new THREE.Vector3(0, sg * (0.1 + t * 0.4), limbZ(0.1 + t * 0.4) + 0.009), 14);
      this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ip), 16, 0.0032, 5), this.glow, false);
      const cap = new THREE.ConeGeometry(0.009, 0.04, 6); if (sg < 0) cap.rotateX(Math.PI); cap.translate(0, sg * 0.635, limbZ(0.62) + 0.01); this.add(cap, this.gold);
      const fin = new THREE.OctahedronGeometry(0.018, 0); fin.scale(0.4, 1.4, 1.0); fin.translate(0, sg * 0.2, limbZ(0.2) + 0.022); this.add(fin, this.gold);
    }
    // riser / grip
    this.add(lathe([[0, -0.085], [0.017, -0.08], [0.019, -0.04], [0.017, 0], [0.019, 0.04], [0.017, 0.08], [0, 0.085]], 12), this.dark);
    for (const y of [-0.09, 0.09]) this.add(lathe([[0, y - 0.008], [0.019, y - 0.006], [0.021, y], [0.019, y + 0.006], [0, y + 0.008]], 12), this.gold, false);
    const gem = new THREE.OctahedronGeometry(0.016, 0); gem.scale(0.6, 1.2, 0.6); gem.translate(0, 0, 0.025); this.add(gem, this.glow, false);
    // string: two segments re-aimed every frame
    this.str = { top: new THREE.Vector3(0, 0.62, limbZ(0.62)), bot: new THREE.Vector3(0, -0.62, limbZ(0.62)), rest: new THREE.Vector3(0, 0, limbZ(0.62)), mid: new THREE.Vector3(0, 0, limbZ(0.62)) };
    const sMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e0') });
    const sg = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 4, 1, true); sg.translate(0, 0.5, 0);
    this.strA = new THREE.Mesh(sg, sMat); this.strB = new THREE.Mesh(sg, sMat); this.group.add(this.strA, this.strB);
    // nocked arrow (shown while drawing)
    this.arrow = makeArrowMesh(this.steel, this.glow); this.arrow.visible = false; this.group.add(this.arrow);
    this.draw = 0; this.drawT = 0; this.nock = false; this.twang = 0; this.palmL = new THREE.Vector3();
    this.layString();
  }
  // aim string segments through mid
  layString() {
    const S = this.str, up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    for (const [m, a] of [[this.strA, S.top], [this.strB, S.bot]]) { d.copy(a).sub(S.mid); m.position.copy(S.mid); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(up, d.normalize()); }
    if (this.arrow) {
      this.arrow.visible = this.nock && this.group.visible;
      const dir = new THREE.Vector3(0, 0, 0.02).sub(S.mid).normalize();
      this.arrow.position.copy(S.mid); this.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    }
  }
  // palmWorld: right palm in world; called every frame by the director
  updateBow(palmWorld, dt) {
    const S = this.str;
    this.draw += (this.drawT - this.draw) * Math.min(dt * (this.drawT > this.draw ? 14 : 60), 1);
    this.twang = Math.max(this.twang - dt, 0);
    this.palmL.copy(palmWorld); this.group.worldToLocal(this.palmL);
    // never let the string go in front of the grip
    if (this.palmL.z > -0.06) this.palmL.z = -0.06;
    S.mid.copy(S.rest).lerp(this.palmL, this.draw);
    if (this.twang > 0) S.mid.z += Math.sin(this.twang * 90) * this.twang * 0.12;
    this.layString();
  }
  // world position of the nock and the aim direction of the nocked arrow
  arrowWorld(pos, dir) {
    this.group.updateWorldMatrix(true, false);
    pos.copy(this.str.mid).applyMatrix4(this.group.matrixWorld);
    const g = new THREE.Vector3(0, 0, 0.02).applyMatrix4(this.group.matrixWorld);
    dir.copy(g).sub(pos).normalize(); return pos;
  }
  setDissolve(v) { this.u.uDis.value = v; this.group.visible = v > 0.001; }
  tipWorld(out) { return out.set(0, this.tip, 0).applyMatrix4(this.group.matrixWorld); }
  baseWorld(out) { return out.set(0, this.base, 0).applyMatrix4(this.group.matrixWorld); }
  atWorld(y, out) { return out.set(0, y, 0).applyMatrix4(this.group.matrixWorld); }
}

// ============ VISUAL EFFECTS ============
const FX = { list: [], time: 0, spawnOffset: 0 };
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
// Scope tint to authored cast events and their own deferred descendants.
// Physical models and non-cast effects never pass through this scoped adapter.
let castPalette=null,fxPalette=null;
const HDR = (hex, k) => new THREE.Color(tintMagicColor(hex,fxPalette)).multiplyScalar(k);
const NOISE_GLSL = `
float fh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float fn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ float s=0.,a=0.5; for(int i=0;i<4;i++){ s+=a*fn2(p); p=p*2.07+vec2(1.7,9.2); a*=0.5; } return s; }`;

// ---------------- particles (instanced quads) ----------------
class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0; this.additive = additive;
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.c = new Float32Array(cap * 4);
    this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.size = new Float32Array(cap); this.grow = new Float32Array(cap);
    this.type = new Float32Array(cap); this.drag = new Float32Array(cap); this.grav = new Float32Array(cap); this.str = new Float32Array(cap);
    this.rot = new Float32Array(cap); this.swirl = new Float32Array(cap);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iVel', this.aVel); g.setAttribute('iCol', this.aCol); g.setAttribute('iP', this.aP);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute vec3 iPos, iVel; attribute vec4 iCol, iP; varying vec2 vUv; varying vec4 vCol; varying float vType, vLife;
        void main(){ vec4 mv = modelViewMatrix*vec4(iPos,1.); float size=iP.x; vType=iP.z; vLife=iP.y; vCol=iCol; vUv=position.xy;
          vec2 q=position.xy;
          if (iP.z>0.5 && iP.z<1.5) { vec3 vv=(modelViewMatrix*vec4(iVel,0.)).xyz; vec2 d=vv.xy; float L=length(d);
            vec2 ax = L>1e-4 ? d/L : vec2(1.,0.); vec2 ay=vec2(-ax.y,ax.x); float len=size+L*iP.w;
            mv.xy += ax*q.x*len*0.5 + ay*q.y*size*0.5 - ax*len*0.25; }
          else { float r=iP.w; vec2 rq=vec2(q.x*cos(r)-q.y*sin(r), q.x*sin(r)+q.y*cos(r)); mv.xy += rq*size; }
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vCol; varying float vType, vLife; ${NOISE_GLSL}
        void main(){ float r=length(vUv); float a;
          if (vType<0.5) a=exp(-r*r*3.2)*(1.-smoothstep(0.8,1.,r));
          else if (vType<1.5) { a=(1.-smoothstep(0.,1.,abs(vUv.y)))*(1.-smoothstep(0.55,1.,abs(vUv.x))); a*=a; }
          else if (vType<2.5) { float cx=exp(-abs(vUv.x)*14.)*exp(-abs(vUv.y)*1.6)+exp(-abs(vUv.y)*14.)*exp(-abs(vUv.x)*1.6); a=cx*0.9+exp(-r*r*12.)*1.2; a*=1.-smoothstep(0.7,1.,r); }
          else { float n=fbm2(vUv*1.6+vCol.a*13.0); a=smoothstep(1.0,0.2,r+n*0.55-0.25)*0.75; }
          if (vType>2.5) { gl_FragColor=vec4(vCol.rgb*(0.75+0.25*a), a*vLife); }
          else gl_FragColor=vec4(vCol.rgb*a*vLife, 1.);
        }`
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 10 : 9;
    scene.add(this.mesh);
  }
  emit(o) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.p[i * 3] = o.p.x; this.p[i * 3 + 1] = o.p.y; this.p[i * 3 + 2] = o.p.z;
    const v = o.v || _v1.set(0, 0, 0); this.v[i * 3] = v.x; this.v[i * 3 + 1] = v.y; this.v[i * 3 + 2] = v.z;
    const c = o.c; this.c[i * 4] = c.r; this.c[i * 4 + 1] = c.g; this.c[i * 4 + 2] = c.b; this.c[i * 4 + 3] = Math.random();
    this.life[i] = 0; this.max[i] = o.life || 0.6; this.size[i] = o.size || 0.05; this.grow[i] = o.grow ?? 1;
    this.type[i] = o.type || 0; this.drag[i] = o.drag ?? 1.5; this.grav[i] = o.grav ?? 0; this.str[i] = o.stretch ?? 0.06;
    this.rot[i] = o.rot ?? rand(0, 6.28); this.swirl[i] = o.swirl || 0;
  }
  update(dt) {
    let j = 0;
    const P = this.aPos.array, V = this.aVel.array, C = this.aCol.array, Q = this.aP.array;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      if (this.life[i] >= this.max[i]) continue;
      const k = Math.exp(-this.drag[i] * dt);
      let vx = this.v[i * 3] * k, vy = this.v[i * 3 + 1] * k - this.grav[i] * dt, vz = this.v[i * 3 + 2] * k;
      if (this.swirl[i]) { const s = this.swirl[i], t = FX.time * 3 + i; vx += Math.sin(t) * s * dt; vz += Math.cos(t * 1.3) * s * dt; }
      let px = this.p[i * 3] + vx * dt, py = this.p[i * 3 + 1] + vy * dt, pz = this.p[i * 3 + 2] + vz * dt;
      if (py < 0.01 && vy < 0 && this.type[i] !== 3) { py = 0.01; vy *= -0.3; vx *= 0.6; vz *= 0.6; }
      if (j !== i) {
        this.p[j * 3] = px; this.p[j * 3 + 1] = py; this.p[j * 3 + 2] = pz; this.v[j * 3] = vx; this.v[j * 3 + 1] = vy; this.v[j * 3 + 2] = vz;
        for (let q = 0; q < 4; q++) this.c[j * 4 + q] = this.c[i * 4 + q];
        this.life[j] = this.life[i]; this.max[j] = this.max[i]; this.size[j] = this.size[i]; this.grow[j] = this.grow[i];
        this.type[j] = this.type[i]; this.drag[j] = this.drag[i]; this.grav[j] = this.grav[i]; this.str[j] = this.str[i]; this.rot[j] = this.rot[i]; this.swirl[j] = this.swirl[i];
      } else { this.p[j * 3] = px; this.p[j * 3 + 1] = py; this.p[j * 3 + 2] = pz; this.v[j * 3] = vx; this.v[j * 3 + 1] = vy; this.v[j * 3 + 2] = vz; }
      const u = this.life[j] / this.max[j];
      const fade = Math.min(u * 12, 1) * (1 - u) * (1 - u) * (this.type[j] === 3 ? 1 : 1.4);
      P[j * 3] = px; P[j * 3 + 1] = py; P[j * 3 + 2] = pz; V[j * 3] = vx; V[j * 3 + 1] = vy; V[j * 3 + 2] = vz;
      C[j * 4] = this.c[j * 4]; C[j * 4 + 1] = this.c[j * 4 + 1]; C[j * 4 + 2] = this.c[j * 4 + 2]; C[j * 4 + 3] = this.c[j * 4 + 3];
      Q[j * 4] = this.size[j] * (1 + (this.grow[j] - 1) * u); Q[j * 4 + 1] = Math.min(fade, 1); Q[j * 4 + 2] = this.type[j];
      Q[j * 4 + 3] = this.type[j] === 1 ? this.str[j] : this.rot[j] + u * (this.type[j] === 3 ? 0.8 : 0);
      j++;
    }
    this.n = j; const g = this.mesh.geometry; g.instanceCount = j;
    // Only upload the live prefix, never the entire capacity on empty frames.
    if (j) for (const a of [this.aPos,this.aVel,this.aCol,this.aP]) {
      if (a.clearUpdateRanges && a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(0,j*a.itemSize); }
      a.needsUpdate=true;
    }
  }
}
const PFX = new Particles(5000, true), SMOKE = new Particles(1200, false);

// ---------------- generic timed effect objects ----------------
function addFx(obj) {
  obj.ground=fxGround;obj.manaPalette=fxPalette;obj.owner=fxOwner;obj.fxQuality=FXQ.level;
  obj.t=-FX.spawnOffset-(obj.delay??0);
  FX.list.push(obj);
  if(obj.mesh){
    if(obj.t<0){obj.startVisible=obj.mesh.visible;obj.mesh.visible=false;}
    scene.add(obj.mesh);hideNeutralMesh(obj);
  }
  return obj;
}
function removeFx(f) {
  if(f.mesh){
    f.mesh.removeFromParent();
    f.mesh.traverse(o=>{
      if(o.geometry&&!o.geometry.userData.keep)o.geometry.dispose();
      if(o.material&&!o.material.userData.keep)retire(o.material,persistent);
    });
  }
  f.dispose?.();
}
function updateFx(dt) {
  FX.time += dt;
  for (let i = FX.list.length - 1; i >= 0; i--) {
    const f=FX.list[i],previous=f.t;f.t+=dt;
    if(f.t<0)continue;
    if(previous<0&&f.mesh)f.mesh.visible=f.startVisible;
    const priorGround=fxGround,priorPalette=fxPalette,priorOwner=fxOwner,priorQuery=onCombatQuery,priorQuality=FXQ.level; let alive;
     fxGround=f.ground;fxPalette=f.manaPalette??null;fxOwner=f.owner??null;
     onCombatQuery=fxOwner?.query??null;setFxLevel(f.fxQuality);
     try { alive=f.update(f.t,f.t-Math.max(0,previous)); hideNeutralMesh(f); }
     finally { fxGround=priorGround;fxPalette=priorPalette;fxOwner=priorOwner;onCombatQuery=priorQuery;setFxLevel(priorQuality); }
    if(!alive){removeFx(f);FX.list.splice(i,1);}
  }
  PFX.update(dt); SMOKE.update(dt);
  PFX.mat.uniforms.uTime.value = FX.time;
}

// ---------------- weapon trail ribbon ----------------
class Trail {
  constructor(weapon, opts) {
    this.w = weapon; this.o = Object.assign({ life: 0.2, core: '#ffffff', col: '#88ffee', k: 3.0, from: 0.0, sub: 5 }, opts);
    this.samples = []; this.active = false; this.max = 160;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 2 * 3); this.uv = new Float32Array(this.max * 2 * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < this.max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.u = { uCol: { value: HDR(this.o.col, this.o.k) }, uCore: { value: HDR(this.o.core, this.o.k * 1.4) }, uTime: { value: 0 }, uAlpha: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform vec3 uCol,uCore; uniform float uTime,uAlpha; ${NOISE_GLSL}
        void main(){ float age=vUv.x; float acr=vUv.y;
          float body=smoothstep(0.0,0.35,acr)*(1.-age);
          float edge=smoothstep(0.78,1.0,acr)*pow(1.-age,2.0);
          float n=fbm2(vec2(age*6.0-uTime*3.,acr*3.0));
          float streak=smoothstep(0.35,0.75,fn2(vec2(acr*28.0, age*2.0-uTime*1.5)));
          float a=body*(0.35+0.65*n)*(0.55+0.45*streak);
          vec3 c=uCol*a + uCore*edge*(0.7+0.3*n);
          c*=smoothstep(0.0,0.06,age+0.02);
          gl_FragColor=vec4(c*uAlpha,1.); }`
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; scene.add(this.mesh);
  }
  start(opts) { if (opts) { if (opts.col) this.u.uCol.value.copy(HDR(opts.col, opts.k || this.o.k)); if (opts.core) this.u.uCore.value.copy(HDR(opts.core, (opts.k || this.o.k) * 1.4)); if (opts.life) this.o.life = opts.life; if (opts.from != null) this.o.from = opts.from; }
    this.active = true; this.samples.length = 0; this.lastB = null; }
  stop() { this.active = false; }
  record(time) {
    if (!this.active) return;
    const b = this.w.atWorld(this.w.base + (this.w.tip - this.w.base) * this.o.from, new THREE.Vector3()), t = this.w.tipWorld(new THREE.Vector3());
    this.samples.push({ b, t, time });
  }
  update(time) {
    this.u.uTime.value = time;
    while (this.samples.length && time - this.samples[0].time > this.o.life) this.samples.shift();
    const S = this.samples, n = S.length;
    if (n < 2) { this.mesh.geometry.setDrawRange(0, 0); return; }
    // catmull-rom subdivision
    const pts = []; const sub = this.o.sub;
    const cr = (p0, p1, p2, p3, u, out) => { const u2 = u * u, u3 = u2 * u;
      return out.set(0, 0, 0).addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u).addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1).addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u).addScaledVector(p3, 0.5 * u3 - 0.5 * u2); };
    for (let i = 0; i < n - 1; i++) {
      const s0 = S[Math.max(i - 1, 0)], s1 = S[i], s2 = S[i + 1], s3 = S[Math.min(i + 2, n - 1)];
      for (let k = 0; k < sub; k++) { const u = k / sub;
        pts.push({ b: cr(s0.b, s1.b, s2.b, s3.b, u, new THREE.Vector3()), t: cr(s0.t, s1.t, s2.t, s3.t, u, new THREE.Vector3()), time: s1.time + (s2.time - s1.time) * u }); }
    }
    pts.push(S[n - 1]);
    const m = Math.min(pts.length, this.max), off = pts.length - m;
    for (let i = 0; i < m; i++) {
      const s = pts[off + i], age = Math.min((time - s.time) / this.o.life, 1);
      this.pos.set([s.b.x, s.b.y, s.b.z], i * 6); this.pos.set([s.t.x, s.t.y, s.t.z], i * 6 + 3);
      this.uv[i * 4] = age; this.uv[i * 4 + 1] = 0; this.uv[i * 4 + 2] = age; this.uv[i * 4 + 3] = 1;
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
    g.setDrawRange(0, (m - 1) * 6);
  }
}

// ---------------- crescent slash arc (sword-qi) built from recorded swing ----------------
function slashArc(points, opts) {
  // points: array of {b,t} world; builds tapered crescent extending beyond the blade
  const o = Object.assign({ col: '#88ffee', core: '#ffffff', k: 3.2, life: 0.42, ext: 0.35, width: 0.55, grow: 0.25, inner: 0.25 }, opts);
  const n = points.length; if (n < 3) return;
  const P = [], UV = [], I = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), taper = Math.pow(Math.sin(u * Math.PI), 0.65);
    const b = points[i].b, t = points[i].t, d = t.clone().sub(b); const L = d.length(); d.normalize();
    const outer = t.clone().addScaledVector(d, L * o.ext * taper);
    const inner = t.clone().addScaledVector(d, -L * o.width * taper + L * o.inner * (1 - taper));
    P.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z); UV.push(u, 0, u, 1);
    if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  // centre for growth
  const c = new THREE.Vector3(); points.forEach(p => c.add(p.b)); c.divideScalar(n);
  g.translate(-c.x, -c.y, -c.z);
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) }, uCore: { value: HDR(o.core, o.k * 1.5) }, uSeed: { value: rand(0, 50) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT,uSeed; uniform vec3 uCol,uCore; ${NOISE_GLSL}
      void main(){ float head=uT*1.6; float u=vUv.x, v=vUv.y;
        float reveal=smoothstep(head, head-0.25, u);
        float n=fbm2(vec2(u*7.0+uSeed, v*2.5-uT*2.0));
        float dis=smoothstep(uT*1.25-0.35, uT*1.25-0.05, n*0.8+v*0.35);
        float body=pow(v,1.6)*(0.4+0.6*n);
        float edge=smoothstep(0.86,0.99,v);
        float a=reveal*(1.-dis)*(1.-smoothstep(0.75,1.0,uT));
        vec3 c=(uCol*body + uCore*edge*1.2)*a;
        c+=uCol*smoothstep(0.9,1.,v)*a*smoothstep(0.1,0.0,abs(u-head+0.05))*2.0;
        gl_FragColor=vec4(c,1.); }`
  }));
  mesh.position.copy(c); mesh.renderOrder = 12;
  addFx({ mesh, update(t, dt) { const k = t / o.life; u.uT.value = k; mesh.scale.setScalar(1 + o.grow * (1 - Math.pow(1 - Math.min(k, 1), 3))); if (o.vel) mesh.position.addScaledVector(o.vel, dt); return k < 1; } });
}

// ---------------- rings / shockwaves ----------------
function ring(pos, opts) {
  const o = Object.assign({ r0: 0.2, r1: 3, life: 0.6, col: '#ffffff', k: 2.5, thick: 0.25, normal: Y_AXIS, ease: 3, noise: 1, soft: false, delay: 0 }, opts);
  const g = new THREE.PlaneGeometry(2, 2);
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) }, uThick: { value: o.thick }, uNoise: { value: o.noise }, uSeed: { value: rand(0, 40) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT,uThick,uNoise,uSeed; uniform vec3 uCol; ${NOISE_GLSL}
      void main(){ float r=length(vUv); float a=atan(vUv.y,vUv.x);
        float th=uThick*(1.-uT*0.6);
        float band=smoothstep(1.-th,1.-th*0.25,r)*(1.-smoothstep(0.97,1.0,r));
        float n=mix(1.,fbm2(vec2(a*4.+uSeed,r*3.-uT*2.)),uNoise);
        float edge=smoothstep(0.9,0.985,r)*(1.-smoothstep(0.985,1.0,r));
        float k=(band*n*0.9+edge*0.8)*pow(1.-uT,1.5);
        gl_FragColor=vec4(uCol*k,1.); }`
  }));
  mesh.position.copy(pos); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), o.normal.clone().normalize()); mesh.renderOrder = 8;
  mesh.visible = false;
  return addFx({ mesh, delay: o.delay, update(t) { mesh.visible = true; const k = Math.min(t / o.life, 1); u.uT.value = k; const r = o.r0 + (o.r1 - o.r0) * (1 - Math.pow(1 - k, o.ease)); mesh.scale.setScalar(r); return k < 1; } });
}

// ---------------- dynamic point lights (pooled) ----------------
const LIGHTS = lights ?? Array.from({length:persistent?1:4}, () => { const l = new THREE.PointLight(0xffffff, 0, 8, 1.6); scene.add(l); return { l, t: 1, life: 1, peak: 0 }; });
function flashLight(pos, col, peak, life, dist = 7) {
  if(isNeutralEffect()&&!matter)return {l:{position:pos.clone()}};
  // Brief local light remains at the source, while large flashes cannot
  // flatten other actors' silhouettes across the whole fight.
  if(fxOwner?.live){peak*=.5;life*=.55;dist*=.7;}
  const L = LIGHTS.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
  if(L.shared){L.owner=scene;scene.localToWorld(L.l.position.copy(pos));}else L.l.position.copy(pos);
  L.l.color.set(tintMagicColor(col,fxPalette)); L.l.distance = dist; L.t = 0; L.life = life; L.peak = peak;
  return L;
}
function updateLights(dt) { for (const L of LIGHTS) { if(L.shared&&L.owner!==scene)continue; L.t += dt; const k = Math.min(L.t / L.life, 1); L.l.intensity = L.peak * (k < 0.08 ? k / 0.08 : Math.pow(1 - (k - 0.08) / 0.92, 2)); } }

// ---------------- screen effects ----------------
const SCREEN = { flash: 0, flashCol: new THREE.Color(1, 1, 1), aber: 0, hitstop: 0, slow: 0, slowK: 1, tint: 0 };
function screenFlash(k, col = '#ffffff') { if(isNeutralEffect()||fxOwner?.live)return; SCREEN.flash = Math.max(SCREEN.flash, k); SCREEN.flashCol.set(tintMagicColor(col,fxPalette)); }
function hitStop(sec) { if(!isCurrentEffect()||fxOwner?.live)return; SCREEN.hitstop = Math.max(SCREEN.hitstop, sec); }
function updateScreen(dt) {
  SCREEN.flash *= Math.exp(-dt * 11); SCREEN.aber *= Math.exp(-dt * 6);
  matFinal.uniforms.uFlash.value = SCREEN.flash; matFinal.uniforms.uFlashCol.value.copy(SCREEN.flashCol); matFinal.uniforms.uAber.value = SCREEN.aber;
}

// ---------------- emit helpers ----------------
function burst(pos, n, o) {
  for (let i = 0; i < n; i++) {
    const d = o.dir ? o.dir.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(o.spread ?? 0.6)).normalize() : new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    if (o.flat) { d.y = Math.abs(d.y) * o.flat; d.normalize(); }
    const sp = rand(o.speed[0], o.speed[1]);
    const P = (o.alpha ? SMOKE : PFX);
    P.emit({ p: pos.clone().addScaledVector(d, o.r0 || 0), v: d.multiplyScalar(sp), c: Array.isArray(o.col) ? o.col[(Math.random() * o.col.length) | 0] : o.col,
      life: rand(o.life[0], o.life[1]), size: rand(o.size[0], o.size[1]), type: o.type || 0, drag: o.drag ?? 2, grav: o.grav || 0, stretch: o.stretch, grow: o.grow ?? 1, swirl: o.swirl });
  }
}
function dustRing(pos, n, radius, speed, col = '#8a8790', size = 0.25) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), d = new THREE.Vector3(Math.cos(a), rand(0.05, 0.3), Math.sin(a));
    SMOKE.emit({ p: pos.clone().addScaledVector(d, radius * rand(0.3, 1)).setY(fxGround + 0.08), v: d.multiplyScalar(speed * rand(0.5, 1.2)), c: new THREE.Color(col).multiplyScalar(rand(0.7, 1.1)),
      life: fxOwner?.live?rand(.24,.52):rand(.7,1.4), size: size * rand(0.6, 1.3), grow: fxOwner?.live?1.45:2.4, type: 3, drag: 2.6, grav: -0.3 });
  }
}

// ---------------- ground decals (cracks / frost / scorch) ----------------
function crackTexture(seed, kind) {
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); const C = N / 2;
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'frost') {
    const gr = g.createRadialGradient(C, C, 0, C, C, C); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
  }
  const branch = (x, y, a, len, w, depth) => {
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    let L = 0; while (L < len) { const st = 10 + r() * 22; a += (r() - 0.5) * 0.7; x += Math.cos(a) * st; y += Math.sin(a) * st; L += st; g.lineTo(x, y);
      if (depth < 3 && r() < 0.12) { g.stroke(); branch(x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.45, w * 0.6, depth + 1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } w *= 0.985; g.lineWidth = w; }
    g.stroke();
  };
  g.strokeStyle = '#fff';
  const cnt = kind === 'frost' ? 16 : 11;
  for (let i = 0; i < cnt; i++) branch(C, C, i / cnt * Math.PI * 2 + r() * 0.3, C * (0.55 + r() * 0.4), kind === 'frost' ? 5 : 12, 0);
  if (kind !== 'frost') { g.fillStyle = '#fff'; g.beginPath(); g.arc(C, C, 46, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); return t;
}
const CRACK_TEX = {}; function getCrackTex(kind) { return CRACK_TEX[kind] || (CRACK_TEX[kind] = crackTexture(kind === 'frost' ? 77 : 1234, kind)); }
function groundDecal(pos, size, opts) {
  const o = Object.assign({ kind: 'crack', hot: '#ff7a2e', cool: '#2b2228', life: 3.2, k: 4, yaw: rand(0, 6.28) }, opts);
  if(fxOwner?.live){o.life=Math.min(o.life,.85);o.k*=.55;}
  const u = { tMap: { value: getCrackTex(o.kind) }, uT: { value: 0 }, uHot: { value: HDR(o.hot, o.k) }, uCool: { value: new THREE.Color(o.cool) }, uKind: { value: o.kind === 'frost' ? 1 : 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uT, uKind; uniform vec3 uHot, uCool; varying vec2 vUv;
      void main(){ vec4 m=texture2D(tMap,vUv); float r=length(vUv-0.5)*2.0;
        float grow=smoothstep(uT*7.0, uT*7.0-0.25, r);
        float fade=1.0-smoothstep(0.7,1.0,uT);
        if(uKind<0.5){ float heat=pow(max(1.0-uT*1.6,0.),2.0); vec3 c=mix(uCool, uHot, heat*(0.5+0.5*m.r));
          float a=m.r*grow*fade; gl_FragColor=vec4(c + uHot*heat*m.r*0.6, a*0.95); }
        else { vec3 c=mix(vec3(0.75,0.92,1.0), vec3(1.6,2.2,2.6), m.r*0.5); float a=m.r*grow*fade*0.8; gl_FragColor=vec4(c, a); } }`
  }));
  mesh.rotation.set(-Math.PI / 2, 0, o.yaw); mesh.position.copy(pos);mesh.position.y+=.012;mesh.renderOrder = 2;
  addFx({ mesh, update(t) { u.uT.value = Math.min(t / o.life, 1); return t < o.life; } });
}

// ---------------- rock debris ----------------
const ROCK_GEO = (() => { const g = new THREE.IcosahedronGeometry(1, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * rand(0.7, 1.2), p.getY(i) * rand(0.6, 1.0), p.getZ(i) * rand(0.7, 1.2)); g.computeVertexNormals(); g.userData.keep = true; return g; })();
const ROCK_MAT = toonMat('#5a6072', { rim: '#ffb27a', rimK: 0.5 }); ROCK_MAT.userData.keep = true;
function rocks(pos, n, opts) {
  const o = Object.assign({ speed: [2, 5], up: [3, 6], size: [0.04, 0.12], life: 1.6, spread: 1 }, opts);
  if(fxOwner?.live)o.life=Math.min(o.life,.64);
  const im = new THREE.InstancedMesh(ROCK_GEO, ROCK_MAT, n); im.castShadow = !fxOwner?.live; im.frustumCulled = false;
  const st = []; for (let i = 0; i < n; i++) { const a = rand(0, 6.28); const sp = rand(...o.speed);
    st.push({ p: pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3)), v: new THREE.Vector3(Math.cos(a) * sp * o.spread, rand(...o.up), Math.sin(a) * sp * o.spread), s: rand(...o.size), r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), w: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) }); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  addFx({ mesh: im, update(t, dt) { const k = t / o.life;
    st.forEach((r, i) => { r.v.y -= 14 * dt; r.p.addScaledVector(r.v, dt); if (r.p.y < fxGround + r.s * 0.5) { r.p.y = fxGround + r.s * 0.5; r.v.y *= -0.35; r.v.x *= 0.6; r.v.z *= 0.6; r.w.multiplyScalar(0.6); }
      r.r.x += r.w.x * dt; r.r.y += r.w.y * dt; q.setFromEuler(r.r); sc.setScalar(r.s * (k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1)); im.setMatrixAt(i, m.compose(r.p, q, sc)); });
    im.instanceMatrix.needsUpdate = true; return k < 1; } });
}

// ---------------- magic circle ----------------
function sigilTexture(kind) {
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); const C = N / 2;
  let s = kind === 'outer' ? 4242 : 999; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
  const circ = (rr, w) => { g.lineWidth = w; g.beginPath(); g.arc(C, C, rr, 0, 7); g.stroke(); };
  if (kind === 'outer') {
    circ(500, 8); circ(478, 3); circ(400, 5); circ(388, 2);
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; g.save(); g.translate(C + Math.cos(a) * 439, C + Math.sin(a) * 439); g.rotate(a + Math.PI / 2); g.lineWidth = 4; g.beginPath();
      const sz = 15; for (let k = 0; k < 3; k++) { g.moveTo((r() - 0.5) * sz, (r() - 0.5) * sz * 1.6); g.lineTo((r() - 0.5) * sz, (r() - 0.5) * sz * 1.6); }
      if (r() < 0.4) { g.moveTo(-6, -12); g.arc(0, -12, 6, Math.PI, 0); } g.stroke(); g.restore(); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = 3; g.beginPath(); g.arc(C + Math.cos(a) * 489, C + Math.sin(a) * 489, 16, 0, 7); g.fillStyle = '#000'; g.fill(); g.stroke(); }
  } else {
    circ(330, 5); circ(110, 4); circ(90, 2);
    const star = (n, k, rr, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= n; i++) { const a = (i * k) / n * Math.PI * 2 - Math.PI / 2; const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
    star(7, 3, 330, 5); star(7, 2, 330, 2.5);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 - Math.PI / 2; g.lineWidth = 3; g.beginPath(); g.arc(C + Math.cos(a) * 205, C + Math.sin(a) * 205, 34, 0, 7); g.stroke();
      g.beginPath(); g.arc(C + Math.cos(a) * 205, C + Math.sin(a) * 205, 12, 0, 7); g.fill(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.lineWidth = 2.5; g.beginPath(); g.moveTo(C + Math.cos(a) * 120, C + Math.sin(a) * 120); g.lineTo(C + Math.cos(a) * 150, C + Math.sin(a) * 150); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
}
const SIGIL = {}; function sigilTex(k) { return SIGIL[k] || (SIGIL[k] = sigilTexture(k)); }
function magicCircle(pos, normal, opts) {
  const o = Object.assign({ size: 1.6, col: '#7fe3ff', k: 3, life: 1.6, spin: 1, hold: 0.9 }, opts);
  const grp = new THREE.Group(); grp.position.copy(pos); grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  const mk = (tex, sz, z) => { const u = { tMap: { value: tex }, uCol: { value: HDR(o.col, o.k) }, uDraw: { value: 0 }, uA: { value: 1 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tMap; uniform vec3 uCol; uniform float uDraw,uA; varying vec2 vUv;
        void main(){ vec2 d=vUv-0.5; float ang=(atan(d.y,d.x)+3.14159)/6.28318; float m=texture2D(tMap,vUv).r;
          float draw=smoothstep(uDraw, uDraw-0.04, ang); float rr=length(d)*2.0;
          vec3 c=uCol*m*draw*uA; c+=uCol*0.08*smoothstep(1.0,0.2,rr)*uA*uDraw;
          gl_FragColor=vec4(c,1.); }` }));
    m.position.z = z; m.renderOrder = 13; grp.add(m); return { m, u }; };
  const A = mk(sigilTex('outer'), o.size, 0), B = mk(sigilTex('inner'), o.size * 0.82, 0.01);
  return addFx({ mesh: grp, o, update(t) {
    const L = o.life, k = t / L;
    const draw = Math.min(t / 0.35, 1);
    A.u.uDraw.value = draw; B.u.uDraw.value = Math.min(Math.max((t - 0.08) / 0.35, 0), 1);
    const fade = t < o.hold ? 1 : Math.max(1 - (t - o.hold) / (L - o.hold), 0);
    A.u.uA.value = fade; B.u.uA.value = fade;
    const sc = 0.7 + 0.3 * (1 - Math.pow(1 - Math.min(t / 0.3, 1), 3)) + (t > o.hold ? (t - o.hold) * 0.4 : 0);
    grp.scale.setScalar(sc);
    A.m.rotation.z = t * 0.6 * o.spin; B.m.rotation.z = -t * 1.1 * o.spin;
    return t < L; } });
}

// ---------------- lightning ----------------
function boltPath(a, b, rough, depth) {
  let pts = [a.clone(), b.clone()];
  for (let d = 0; d < depth; d++) {
    const np = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], m = p.clone().add(q).multiplyScalar(0.5), L = p.distanceTo(q);
      m.add(new THREE.Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).multiplyScalar(L * rough)); np.push(m, q);
    }
    pts = np;
  }
  return pts;
}
function lightning(a, b, opts) {
  const o = Object.assign({ col: '#b88cff', k: 5, width: 0.09, life: 0.45, branches: 4, flick: 0.045, rough: 0.35 }, opts);
  const grp = new THREE.Group();
  const u = { uCol: { value: HDR(o.col, o.k) }, uA: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uCol; uniform float uA; void main(){ float d=abs(vUv.y-0.5)*2.; float core=smoothstep(0.35,0.0,d); float glow=exp(-d*d*4.0)*0.6;
      gl_FragColor=vec4((uCol*glow + vec3(1.8,1.8,2.2)*core*1.8)*uA*(1.0-vUv.x*0.25),1.); }` });
  let next = 0;
  const build = () => {
    grp.children.forEach(c => c.geometry.dispose()); grp.clear();
    const strands = [{ p: boltPath(a, b, o.rough, 6), w: o.width }];
    for (let i = 0; i < o.branches; i++) { const main = strands[0].p; const s = main[(rand(0.2, 0.8) * main.length) | 0];
      const e = s.clone().add(new THREE.Vector3(rand(-1.5, 1.5), -rand(0.6, 2.2), rand(-1.5, 1.5))); if (e.y < fxGround) e.y = fxGround + 0.02; strands.push({ p: boltPath(s, e, 0.4, 4), w: o.width * 0.45 }); }
    for (const st of strands) {
      const P = [], UV = [], I = [], pts = st.p, cp = camera.position;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
        const t = q.clone().sub(r).normalize(), view = cp.clone().sub(p).normalize(), side = t.clone().cross(view).normalize().multiplyScalar(st.w * (1 - i / pts.length * 0.5));
        P.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z); UV.push(i / pts.length, 0, i / pts.length, 1);
        if (i < pts.length - 1) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 14; grp.add(m);
    }
  };
  build();
  return addFx({ mesh: grp, update(t) { if (t > next) { build(); next = t + o.flick; } u.uA.value = (t < o.life * 0.6 ? 1 : 1 - (t - o.life * 0.6) / (o.life * 0.4)) * (0.75 + 0.25 * Math.random()); return t < o.life; },
    dispose() { mat.dispose(); } });
}

// ---------------- ice spike ----------------
const SPIKE_GEO = (() => { const g = new THREE.CylinderGeometry(0.0, 1, 1, 6, 1, false); g.translate(0, 0.5, 0);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0.99) { p.setX(i, 0.08); } } g.computeVertexNormals(); g.userData.keep = true; return g; })();
const ICE_MAT = (() => { const m = toonMat('#bfeaff', { rim: '#e9fbff', rimK: 1.0, emissive: '#1e5f86' }); m.transparent = true; m.opacity = 0.92; m.userData.keep = true; return m; })();
const ICE_CORE = new THREE.MeshBasicMaterial({ color: HDR('#8be7ff', 1.6), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }); ICE_CORE.userData.keep = true;
function iceSpike(pos, dir, h, w, delay, life) {
  const grp = new THREE.Group(); grp.position.copy(pos);
  const m = new THREE.Mesh(SPIKE_GEO, ICE_MAT); m.castShadow = true; grp.add(m);
  const c = new THREE.Mesh(SPIKE_GEO, ICE_CORE); c.scale.set(0.55, 0.92, 0.55); grp.add(c);
  grp.quaternion.setFromUnitVectors(Y_AXIS, dir); grp.rotateY(rand(0, 6.28)); grp.scale.set(w, 0.001, w); grp.visible = false;
  let shattered = false;
  return addFx({ mesh: grp, delay, update(t) {
    grp.visible = true;
    const g = Math.min(t / 0.11, 1), back = 1 + 2.4 * Math.pow(g - 1, 3) + 1.4 * Math.pow(g - 1, 2);
    let sy = h * back, sx = w;
    if (t > life) { const k = (t - life) / 0.12; sy *= 1 - k * 0.6; sx *= 1 - k; if (!shattered) { shattered = true;
      const tip = pos.clone().addScaledVector(dir, h * 0.6);
      burst(tip, 14, { col: [HDR('#bdf2ff', 2.4), HDR('#ffffff', 3)], speed: [1.5, 4], life: [0.3, 0.7], size: [0.02, 0.05], type: 1, grav: 7, drag: 1, stretch: 0.05 });
      burst(tip, 5, { col: HDR('#d9f6ff', 2.2), speed: [0.4, 1.4], life: [0.4, 0.9], size: [0.03, 0.07], type: 2, drag: 2 });
      SMOKE.emit({ p: pos.clone().setY(fxGround + 0.15), v: new THREE.Vector3(0, 0.3, 0), c: new THREE.Color('#cfefff'), life: 1.2, size: 0.4 * w / 0.12, grow: 2, type: 3, drag: 1 }); } }
    grp.scale.set(Math.max(sx, 0.0001), Math.max(sy, 0.0001), Math.max(sx, 0.0001));
    return t < life + 0.12; } });
}

// ---------------- afterimage ghosts ----------------
function helix(origin, dir, opts) {
  const o = Object.assign({ len: 3, radius: 0.35, turns: 2.2, strands: 3, col: '#9fc2ff', k: 3, life: 0.5, width: 0.05, speed: 1 }, opts);
  const grp = new THREE.Group(); grp.position.copy(origin); grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform vec3 uCol; void main(){ float head=uT*1.5; float a=smoothstep(head,head-0.15,vUv.x)*smoothstep(head-0.75,head-0.3,vUv.x);
      float e=1.0-abs(vUv.y-0.5)*2.0; gl_FragColor=vec4(uCol*a*pow(e,1.5)*(1.0-uT*0.6)*(1.-vUv.x*0.4),1.); }` });
  for (let s = 0; s < o.strands; s++) {
    const P = [], UV = [], I = [], N = 80, ph = s / o.strands * Math.PI * 2;
    for (let i = 0; i <= N; i++) { const t = i / N, a = ph + t * o.turns * Math.PI * 2, r = o.radius * (0.4 + t * 0.9);
      const c = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, t * o.len), nrm = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      const w = o.width * (0.4 + t);
      P.push(c.x - nrm.x * w, c.y - nrm.y * w, c.z, c.x + nrm.x * w, c.y + nrm.y * w, c.z); UV.push(t, 0, t, 1);
      if (i < N) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 12; grp.add(m);
  }
  return addFx({ mesh: grp, update(t) { const k = t / o.life; u.uT.value = k; grp.rotation.z = 0; grp.children.forEach((c, i) => c.rotation.z = t * 9 * o.speed); return k < 1; }, dispose() { mat.dispose(); } });
}

// ---------------- energy cone / beam ----------------
function cone(origin, dir, opts) {
  const o = Object.assign({ len: 2.5, r: 0.5, col: '#9fc2ff', k: 2.5, life: 0.35, open: true }, opts);
  const g = new THREE.CylinderGeometry(o.r, 0.02, o.len, 32, 8, true); g.translate(0, -o.len / 2, 0); g.rotateX(-Math.PI / 2);
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) }, uSeed: { value: rand(0, 20) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform float uT,uSeed; uniform vec3 uCol; ${NOISE_GLSL}
      void main(){ float fr=abs(dot(normalize(vN),normalize(vV))); float n=fbm2(vec2(vUv.x*8.0+uSeed, vUv.y*3.0+uT*6.0));
        float streak=smoothstep(0.45,0.8,fn2(vec2(vUv.x*40.0, vUv.y*1.5-uT*5.0)));
        float a=(1.0-fr)*0.6+streak*0.6; a*=n*smoothstep(0.0,0.25,vUv.y)*smoothstep(1.0,0.6,vUv.y)*(1.0-uT);
        gl_FragColor=vec4(uCol*a,1.); }` }));
  mesh.position.copy(origin); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize()); mesh.renderOrder = 12;
  addFx({ mesh, update(t) { const k = t / o.life; u.uT.value = k; mesh.scale.set(0.6 + k * 0.8, 0.6 + k * 0.8, 0.7 + k * 0.5); return k < 1; } });
}
function pillar(pos, opts) {
  const o = Object.assign({ h: 6, r: 0.35, col: '#c59bff', k: 3, life: 0.5 }, opts);
  const g = new THREE.CylinderGeometry(o.r, o.r * 1.3, o.h, 32, 1, true); g.translate(0, o.h / 2, 0);
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN,vV; uniform float uT; uniform vec3 uCol; ${NOISE_GLSL}
      void main(){ float fr=abs(dot(normalize(vN),normalize(vV))); float n=fbm2(vec2(vUv.x*10.0, vUv.y*4.0-uT*8.0));
        float a=(pow(1.0-fr,1.5)*0.8+0.25)*(0.5+n)*(1.0-vUv.y)*pow(1.0-uT,2.0); gl_FragColor=vec4(uCol*a,1.); }` }));
  mesh.position.copy(pos); mesh.renderOrder = 12;
  addFx({ mesh, update(t) { const k = t / o.life; u.uT.value = k; mesh.scale.set(1 + k * 1.8, 1, 1 + k * 1.8); return k < 1; } });
}

// ---------------- ground slash line ----------------
function groundSlash(from, dir, len, opts) {
  const o = Object.assign({ col: '#8ff0e2', k: 3, width: 0.22, life: 1.4 }, opts);
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.rotateX(-Math.PI / 2); g.scale(o.width, 1, len); g.rotateX(0);
  const u = { uT: { value: 0 }, uCol: { value: HDR(o.col, o.k) }, uSeed: { value: rand(0, 30) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT,uSeed; uniform vec3 uCol; ${NOISE_GLSL}
      void main(){ float along=1.0-vUv.y; float across=abs(vUv.x-0.5)*2.0; float reach=smoothstep(uT*5.0, uT*5.0-0.2, along);
        float n=fbm2(vec2(along*14.0+uSeed, vUv.x*3.0)); float w=0.25+0.75*(1.0-along)*n;
        float core=smoothstep(w,w*0.2,across); float a=core*reach*pow(1.0-uT,1.6);
        gl_FragColor=vec4((uCol+vec3(0.6)*smoothstep(0.3,0.0,across))*a,1.); }` }));
  mesh.position.copy(from).setY(fxGround + 0.015); mesh.lookAt(from.clone().add(new THREE.Vector3(dir.x, 0, dir.z)).setY(fxGround + 0.015)); mesh.renderOrder = 3;
  addFx({ mesh, update(t) { u.uT.value = Math.min(t / o.life, 1); return t < o.life; } });
}
// per-frame emission helper along the weapon
function tipEmit(ctx, n, o) { const W = ctx.W(); if (!W) return; const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { W.atWorld(rand(W.base + (W.tip - W.base) * (o.from ?? 0.5), W.tip), p);
    (o.alpha ? SMOKE : PFX).emit({ p: p.clone(), v: new THREE.Vector3(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).multiplyScalar(o.speed || 0.6), c: Array.isArray(o.col) ? o.col[(Math.random() * o.col.length) | 0] : o.col,
      life: rand(...(o.life || [0.3, 0.6])), size: rand(...(o.size || [0.015, 0.03])), type: o.type || 0, drag: o.drag ?? 2, grav: o.grav || 0, swirl: o.swirl || 0, stretch: o.stretch, grow: o.grow ?? 1 }); } }

// ---------------- projectiles ----------------
const ORB_GEO = new THREE.SphereGeometry(1, 20, 14); ORB_GEO.userData.keep = true;
function orbMat(col, k, op) { return new THREE.MeshBasicMaterial({ color: HDR(col, k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }); }
// glowing orb that flies along vel; calls onHit(pos) when it dies
function orb(pos, vel, o) {
  o = Object.assign({ r: 0.12, col: '#7fd4ff', core: '#ffffff', life: 0.9, trail: 3, wobble: 0, onHit: null, grow: 0.12 }, o);
  const plain=isNeutralEffect();
  const grp = new THREE.Group(); grp.name=plain?'gesture-neutral-bolt':'gesture-released-orb';grp.position.copy(pos);
  const core = new THREE.Mesh(ORB_GEO, plain?new THREE.MeshBasicMaterial({color:0xe6e3d9}):orbMat(o.core, 2.6, 1)); core.scale.setScalar(o.r * (plain ? .85 : .55)); grp.add(core);
  let halo=null;if(!plain){halo = new THREE.Mesh(ORB_GEO, orbMat(o.col, 2.2, 0.45)); halo.scale.setScalar(o.r); grp.add(halo);
  const halo2 = new THREE.Mesh(ORB_GEO, orbMat(o.col, 1.4, 0.16)); halo2.scale.setScalar(o.r * 1.9); grp.add(halo2);}
  grp.renderOrder = 11;
  const L = flashLight(pos, o.col, 3 + o.r * 20, o.life + 0.1, 4);
  const query=onCombatQuery;query?.({kind:'release'});
  const v = vel.clone(), side = new THREE.Vector3(-v.z, 0, v.x).normalize(), ph = rand(0, 6);
  return addFx({ mesh: grp, update(t, dt) {
    const k = Math.min(t / 0.1, 1);
    const from=grp.position.clone();grp.position.addScaledVector(v, dt);
    if (o.wobble) grp.position.addScaledVector(side, Math.cos(t * 14 + ph) * o.wobble * dt);
    const impact=query?.({kind:'segment',from,to:grp.position.clone(),radius:o.r*.5});if(impact){grp.position.copy(impact.point);o.onHit?.(grp.position.clone());return false;}
    const pulse = 1 + Math.sin(t * 40) * 0.08;
    grp.scale.setScalar(k * pulse);
    if(halo)halo.rotation.y = t * 8; if(!L.shared)L.l.position.copy(grp.position);else if(L.owner===scene)scene.localToWorld(L.l.position.copy(grp.position));
    for (let i = 0; i < o.trail; i++) PFX.emit({ p: grp.position.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(o.r * 0.6)),
      v: v.clone().multiplyScalar(-rand(0.05, 0.2)).add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3))), c: HDR(Math.random() < 0.3 ? o.core : o.col, 2.4),
      life: rand(0.15, 0.35), size: rand(0.6, 1.1) * o.r * 0.28, type: 1, drag: 2, stretch: 0.03 });
    const alive = t < o.life && grp.position.y > fxGround + 0.02;
    if (!alive && o.onHit) o.onHit(grp.position.clone());
    return alive; } });
}
// the arcane burst used by mage impacts
function arcaneBlast(p, m, col, core = '#ffffff') {
  ring(p.clone().setY(Math.max(p.y, fxGround + 0.04)), { r0: 0.05, r1: 0.6 + 0.6 * m, life: 0.35, col: core, k: 3, thick: 0.3, normal: new THREE.Vector3(0, 1, 0) });
  ring(p.clone(), { r0: 0.05, r1: 0.4 + 0.4 * m, life: 0.3, col, k: 3, thick: 0.35, normal: camera.position.clone().sub(p).normalize() });
  burst(p, Math.round(16 + 18 * m), { col: [HDR(col, 3), HDR(core, 3)], speed: [1.5, 3 + 2.5 * m], life: [0.15, 0.45], size: [0.012, 0.03], type: 1, drag: 2, stretch: 0.05 });
  burst(p, Math.round(3 + 4 * m), { col: HDR(col, 1.6), speed: [0.3, 1], life: [0.3, 0.6], size: [0.06, 0.14] , type: 0, drag: 3 });
  flashLight(p.clone().setY(Math.max(p.y, fxGround + 0.4)), col, 6 + 8 * m, 0.4, 6);
}

// ======================= EFFECT LEVEL: full / low / off =======================
// low = dimmer additive meshes, ~half the particles, gentler flash/shake/bloom/glow. off = events skipped (DIR.fxOn).
const FXQ = { level: 1, q: 0.42, glow: 0.4, bloom: 0.5 };
function setFxLevel(l) {
  FXQ.level = l;
  FXQ.q = l === 2 ? 1 : 0.42; FXQ.glow = l === 2 ? 1 : 0.4; FXQ.bloom = l === 2 ? 1 : 0.5;
  if (typeof DIR !== 'undefined') DIR.fxOn = l > 0;
}
(function () {
  const _c = new THREE.Color();
  const pe = Particles.prototype.emit;
  Particles.prototype.emit = function (o) {
    if(isNeutralEffect()&&!matter)return;
    if (FXQ.q < 1 && !matter) { if (Math.random() > FXQ.q * 1.25) return; if (o.c && o.c.isColor) { o = Object.assign({}, o, { c: _c.copy(o.c).multiplyScalar(0.62) }); } }
    return pe.call(this, o);
  };
  const af = addFx;
  addFx = function (obj) {
    if (FXQ.q < 1 && obj.mesh) obj.mesh.traverse(m => { const mt = m.material; if (!mt || mt.userData.keep || mt.userData._q) return;
      if (mt.uniforms) { for (const k of ['uCol', 'uHot', 'uCore']) if (mt.uniforms[k] && mt.uniforms[k].value.isColor) mt.uniforms[k].value.multiplyScalar(0.55); mt.userData._q = 1; }
      else if (mt.blending === THREE.AdditiveBlending && mt.color) { mt.color.multiplyScalar(0.55); mt.userData._q = 1; } });
    return af(obj);
  };
  const ts = Trail.prototype.start;
  Trail.prototype.start = function (opts) { ts.call(this, opts); if (FXQ.q < 1) { this.u.uCol.value.multiplyScalar(0.6); this.u.uCore.value.multiplyScalar(0.6); } };
  const sa = slashArc; slashArc = (pts, o) => sa(pts, FXQ.q < 1 ? Object.assign({}, o, { width: (o && o.width != null ? o.width : 0.55) * 0.65, ext: (o && o.ext != null ? o.ext : 0.35) * 0.55 }) : o);
  const pl = pillar; pillar = (pos, o) => pl(pos, FXQ.q < 1 ? Object.assign({}, o, { h: (o && o.h != null ? o.h : 6) * 0.65, r: (o && o.r != null ? o.r : 0.35) * 0.75 }) : o);
  const fl = flashLight; flashLight = (pos, col, peak, life, dist) => fl(pos, col, peak * FXQ.q, life, dist);
  const sf = screenFlash; screenFlash = (k, col) => sf(k * (FXQ.q < 1 ? 0.3 : 1), col);
  const sh = addShake; addShake = (a, kick) => sh(a * (FXQ.q < 1 ? 0.6 : 1), kick);
  const us = updateScreen; updateScreen = function (dt) { us(dt); const u = matFinal.uniforms; u.uAber.value *= FXQ.q < 1 ? 0.3 : 1; u.uBloom.value = 0.85 * FXQ.bloom; };
})();

// ======================= ANIME FX KIT: painterly discs, tapered ribbons, star glints, cel puffs, shield dome =======================
// Genshin / Mabinogi direction: clean curves, ornament rings, few but deliberate shapes, no realistic smoke.
const ANI = {};
(function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const eOut = u => 1 - Math.pow(1 - u, 3), eBack = u => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
  const clamp01 = x => Math.min(Math.max(x, 0), 1);
  const PLANE = new THREE.PlaneGeometry(2, 2); PLANE.userData.keep = true;
  const VS_UV = `varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

  // ---------- polar disc: 0 = petal shockwave, 1 = ornament ring, 2 = leaf wreath ----------
  const DISC_FS = `varying vec2 vUv; uniform float uMode,uP,uDraw,uRot,uFade,uN,uW; uniform vec3 uCol,uCol2;
    float lineAt(float r,float c,float w){ return 1.-smoothstep(0.,w,abs(r-c)); }
    void main(){ float r=length(vUv); if(r>1.) discard; float a=atan(vUv.y,vUv.x)+uRot; float an=fract(a/6.28318+0.5);
      float k=0.; vec3 col=uCol;
      if(uMode<0.5){ // petals: scalloped wavefront, bright leading lip, faint inner wash
        float R=0.8+0.2*pow(abs(cos(a*uN*0.5)),1.6); float rr=r/R;
        float lip=smoothstep(uP-uW,uP-uW*0.25,rr)*(1.-smoothstep(uP-0.015,uP,rr));
        float wash=(1.-smoothstep(0.,uP,rr))*0.18;
        float vein=pow(abs(cos(a*uN*0.5)),24.)*smoothstep(uP*0.2,uP*0.9,rr)*(1.-smoothstep(uP*0.9,uP,rr))*0.6;
        k=lip+wash+vein; col=mix(uCol2,uCol,smoothstep(uP-uW*0.6,uP-0.01,rr));
      } else if(uMode<1.5){ // ornament: double rim, dotted band, diamond notches, inner star lines
        float d=step(an,uDraw);
        float rings=lineAt(r,0.94,0.012)+lineAt(r,0.80,0.008)+lineAt(r,0.56,0.007)*0.7;
        float dots=lineAt(r,0.87,0.022)*step(0.55,fract(a*7.639))*0.9;
        float sec=fract(a*uN/6.28318)-0.5; float dia=1.-smoothstep(0.,0.06,abs(sec)*2.2+abs(r-0.94)*6.);
        float spokes=(1.-smoothstep(0.,0.01,abs(sin(a*uN*0.5))*r))*step(0.58,r)*step(r,0.78)*0.5;
        k=(rings+dots+dia*1.4+spokes)*d; col=mix(uCol2,uCol,clamp(dia+rings*0.5,0.,1.));
      } else { // leaf wreath
        float d=step(an,uDraw);
        float sec=fract(a*uN/6.28318); float su=sec*2.-1.; float tilt=(r-0.84)/0.08;
        float leaf=1.-smoothstep(0.75,1.,abs(tilt+su*0.6)/(1.-su*su+0.001));
        float rings=lineAt(r,0.95,0.01)+lineAt(r,0.72,0.008);
        k=(leaf*0.9+rings)*d; col=mix(uCol2,uCol,leaf);
      }
      gl_FragColor=vec4(col*k*uFade,1.); }`;
  ANI.disc = function (pos, o) {
    o = Object.assign({ mode: 0, normal: Y_AXIS, r0: 0.1, r1: 2, life: 0.8, col: '#ffffff', col2: '#ffb36a', k: 2.6, k2: 2.2, n: 8, w: 0.22, spin: 0, draw: 0, hold: 0, follow: null, billboard: false }, o);
    const u = { uMode: { value: o.mode }, uP: { value: 0 }, uDraw: { value: o.draw ? 0 : 1 }, uRot: { value: rand(0, 6.28) }, uFade: { value: 1 }, uN: { value: o.n }, uW: { value: o.w },
      uCol: { value: HDR(o.col, o.k) }, uCol2: { value: HDR(o.col2, o.k2) } };
    const m = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: VS_UV, fragmentShader: DISC_FS }));
    m.position.copy(pos); m.quaternion.setFromUnitVectors(V(0, 0, 1), o.normal.clone().normalize()); m.renderOrder = 9;
    return addFx({ mesh: m, update(t) {
      if (o.follow) o.follow(m.position);
      if (o.billboard) m.quaternion.copy(camera.quaternion);
      const L = o.life, s = clamp01(t / L);
      if (o.mode === 0) { u.uP.value = eOut(s) * 0.98 + 0.02; m.scale.setScalar(o.r1); u.uFade.value = Math.pow(1 - s, 1.2); }
      else { const g = o.draw ? clamp01(t / o.draw) : 1; u.uDraw.value = eOut(g); m.scale.setScalar(o.r0 + (o.r1 - o.r0) * eOut(clamp01(t / Math.max(o.draw, 0.25))));
        u.uFade.value = t < L - 0.35 ? 1 : clamp01((L - t) / 0.35); u.uRot.value += o.spin * 0.016; }
      return t < L; } });
  };

  // ---------- tapered ribbon along a curve: draws head-first, tail chases, soft edges + white core ----------
  const RIB_FS = `varying vec2 vUv2; uniform float uHead,uTail,uFade; uniform vec3 uCol,uCore;
    void main(){ float x=vUv2.x; if(x>uHead||x<uTail) discard; float l=(x-uTail)/max(uHead-uTail,1e-3);
      float w=sin(3.14159*pow(l,0.7)); float y=abs(vUv2.y*2.-1.)/max(w,1e-3); if(y>1.) discard;
      float body=1.-y*y; float core=1.-smoothstep(0.,0.35,y);
      vec3 c=mix(uCol,uCore,core*smoothstep(0.4,1.,l)); gl_FragColor=vec4(c*(body*0.8+core*0.6)*uFade,1.); }`;
  ANI.ribbon = function (fn, o) {
    o = Object.assign({ n: 48, width: 0.08, col: '#ffd98a', core: '#ffffff', k: 2.6, draw: 0.35, chase: 0.25, life: 0.9, side: null, follow: null }, o);
    const pts = [], pos = [], uv = [], idx = [];
    for (let i = 0; i <= o.n; i++) pts.push(fn(i / o.n));
    for (let i = 0; i <= o.n; i++) {
      const p = pts[i], tg = pts[Math.min(i + 1, o.n)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      let sd = o.side ? o.side(i / o.n, p, tg) : V().crossVectors(tg, Y_AXIS); if (sd.lengthSq() < 1e-4) sd = V(1, 0, 0); sd.normalize().multiplyScalar(o.width);
      pos.push(p.x - sd.x, p.y - sd.y, p.z - sd.z, p.x + sd.x, p.y + sd.y, p.z + sd.z); uv.push(i / o.n, 0, i / o.n, 1);
      if (i < o.n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const u = { uHead: { value: 0 }, uTail: { value: 0 }, uFade: { value: 1 }, uCol: { value: HDR(o.col, o.k) }, uCore: { value: HDR(o.core, o.k * 1.1) } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: RIB_FS }));
    m.renderOrder = 10;
    return addFx({ mesh: m, update(t) {
      if (o.follow) o.follow(m.position);
      u.uHead.value = eOut(clamp01(t / o.draw)) * 1.001; u.uTail.value = eOut(clamp01((t - o.chase) / (o.life - o.chase)));
      u.uFade.value = t > o.life - 0.15 ? clamp01((o.life - t) / 0.15) : 1; return t < o.life; } });
  };

  // ---------- star glint (4-point) / leaf sprite, camera-facing ----------
  const STAR_FS = `varying vec2 vUv; uniform vec3 uCol; uniform float uA,uLeaf;
    void main(){ vec2 p=vUv; float k;
      if(uLeaf<0.5){ float rx=exp(-abs(p.y)*26.)*(1.-abs(p.x)); float ry=exp(-abs(p.x)*26.)*(1.-abs(p.y)); float c=exp(-dot(p,p)*22.); k=max(rx,ry)*0.9+c; }
      else { float w=1.-p.y*p.y; float e=abs(p.x)/(0.42*w+1e-3); k=(1.-smoothstep(0.75,1.,e))*step(abs(p.y),1.)*(0.55+0.45*(1.-smoothstep(0.,0.08,abs(p.x)))); }
      gl_FragColor=vec4(uCol*k*uA,1.); }`;
  ANI.star = function (pos, o) {
    o = Object.assign({ size: 0.12, col: '#fff3c4', k: 3, life: 0.7, vel: null, drag: 2.5, grav: 0, spin: 0, leaf: false, delay: 0, sway: 0 }, o);
    const u = { uCol: { value: HDR(o.col, o.k) }, uA: { value: 0 }, uLeaf: { value: o.leaf ? 1 : 0 } };
    const m = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS_UV, fragmentShader: STAR_FS }));
    m.position.copy(pos); m.renderOrder = 11; m.visible = false; const v = o.vel ? o.vel.clone() : V(), rot = rand(0, 6.28), ph = rand(0, 6.28);
    return addFx({ mesh: m, delay: o.delay, update(t, dt) {
      m.visible = true; const s = t / o.life;
      v.multiplyScalar(Math.exp(-o.drag * dt)); v.y -= o.grav * dt; m.position.addScaledVector(v, dt);
      if (o.sway) m.position.x += Math.sin(t * 3 + ph) * o.sway * dt;
      const pop = s < 0.18 ? eBack(s / 0.18) : 1 - Math.pow((s - 0.18) / 0.82, 2);
      m.scale.setScalar(o.size * Math.max(pop, 0) * (o.leaf ? 1 : 0.85 + 0.15 * Math.sin(t * 22 + ph)));
      m.quaternion.copy(camera.quaternion); m.rotateZ(rot + o.spin * t); u.uA.value = 1;
      return s < 1; } });
  };

  // ---------- cel puff / cel orb: unlit two-tone sphere with a painted rim; shrinks away instead of fading ----------
  const CEL_FS = `varying vec3 vN,vV; uniform vec3 uLit,uShade,uRim; uniform float uBand;
    void main(){ vec3 n=normalize(vN); float d=dot(n,normalize(vec3(0.35,0.8,0.45)));
      vec3 c=mix(uShade,uLit,smoothstep(uBand-0.04,uBand+0.04,d));
      float rim=pow(1.-max(dot(n,normalize(vV)),0.),3.); c=mix(c,uRim,smoothstep(0.45,0.62,rim)*0.85);
      gl_FragColor=vec4(c,1.); }`;
  const SPH = new THREE.IcosahedronGeometry(1, 3); SPH.userData.keep = true;
  ANI.cel = function (pos, o) {
    o = Object.assign({ r: 0.3, lit: '#fff4dc', shade: '#ffc995', rim: '#ffffff', band: 0.1, life: 0.9, grow: 0.14, vel: null, drag: 2, delay: 0, additive: false, k: 1 }, o);
    const u = { uLit: { value: HDR(o.lit, o.k) }, uShade: { value: HDR(o.shade, o.k) }, uRim: { value: HDR(o.rim, o.k * 1.2) }, uBand: { value: o.band } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: o.additive, depthWrite: !o.additive, blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `varying vec3 vN,vV; void main(){ vec4 w=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-w.xyz; gl_Position=projectionMatrix*w; }`, fragmentShader: CEL_FS });
    mat.userData.keep = true;
    const m = new THREE.Mesh(SPH, mat); m.position.copy(pos); m.visible = false; m.renderOrder = 7; const v = o.vel ? o.vel.clone() : V();
    return addFx({ mesh: m, delay: o.delay, update(t, dt) {
      m.visible = true; v.multiplyScalar(Math.exp(-o.drag * dt)); m.position.addScaledVector(v, dt);
      const s = t < o.grow ? eBack(t / o.grow) : 1 - eOut(clamp01((t - o.grow) / (o.life - o.grow)));
      m.scale.setScalar(o.r * Math.max(s, 0.0001)); return t < o.life; } });
  };

  // ---------- shield dome: fresnel shell, faint hex lattice, rising shimmer, hit ripples, bottom-up form / top-down dissolve ----------
  const DOME_FS = `varying vec3 vN,vV,vP; uniform vec3 uCol,uCol2; uniform float uForm,uOut,uTime; uniform vec4 uHit[3];
    float hexd(vec2 p){ p=abs(p); return max(dot(p,vec2(0.866,0.5)),p.y); }
    void main(){ vec3 n=normalize(vN); float f=pow(clamp(1.-abs(dot(n,normalize(vV))),0.,1.),2.4);
      float h=vP.y; // -1..1 over the dome
      float formEdge=uForm*2.2-1.1; if(h>formEdge) discard; float outEdge=1.1-uOut*2.2; if(h>outEdge) discard;
      vec2 sp=vec2(atan(vP.z,vP.x)*3.2,h*5.5); vec2 g=vec2(sp.x+mod(floor(sp.y),2.)*0.5,sp.y); vec2 c=fract(g)-0.5; float hx=1.-smoothstep(0.42,0.47,hexd(c));
      float lattice=(1.-hx)*0.16*(0.3+0.7*f);
      float band=pow(0.5+0.5*sin(h*9.-uTime*2.6),12.)*0.35;
      float rip=0.; for(int i=0;i<3;i++){ float age=uHit[i].w; if(age<0.||age>1.) continue; float d=acos(clamp(dot(normalize(vP),uHit[i].xyz),-1.,1.)); rip+=exp(-pow((d-age*2.4)*7.,2.))*(1.-age)*1.6; }
      float edge=(1.-smoothstep(0.,0.07,formEdge-h))+(1.-smoothstep(0.,0.07,outEdge-h));
      float k=f*0.85+lattice+band*f+rip+edge*1.3+0.02;
      vec3 col=mix(uCol2,uCol,clamp(f+edge+rip,0.,1.));
      // Preserve the reference lattice and ripples against a bright outdoor scene.
      float alpha=clamp(0.09+k*0.62,0.,0.82);
      vec3 tint=mix(col*0.38,min(col,vec3(1.0)),clamp(k*0.8,0.,1.));
      gl_FragColor=vec4(tint,alpha); }`;
  ANI.dome = function (o) {
    o = Object.assign({ r: 1.25, col: '#fff1c2', col2: '#ffbf5c', k: 1.6, k2: 1.2, life: 3.6, form: 0.38, follow: null }, o);
    const hits = [new THREE.Vector4(0, 0, 1, -1), new THREE.Vector4(0, 0, 1, -1), new THREE.Vector4(0, 0, 1, -1)];
    const u = { uCol: { value: HDR(o.col, o.k) }, uCol2: { value: HDR(o.col2, o.k2) }, uForm: { value: 0 }, uOut: { value: 0 }, uTime: { value: 0 }, uHit: { value: hits } };
    const g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending,
      vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 w=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-w.xyz; gl_Position=projectionMatrix*w; }`, fragmentShader: DOME_FS }));
    m.renderOrder = 6;
    const grp = new THREE.Group(); grp.name='gesture-aegis-dome'; grp.add(m);
    // equator ornament: thin gold band + four diamonds that slowly orbit
    const bandM = new THREE.MeshBasicMaterial({ color: HDR(o.col2, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.008, 6, 96), bandM); band.rotation.x = Math.PI / 2; band.position.y = 0.06; grp.add(band);
    const gems = new THREE.Group(); for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), bandM); d.scale.set(0.6, 1.4, 0.6); const a = i * Math.PI / 2; d.position.set(Math.cos(a), 0.06, Math.sin(a)); gems.add(d); } grp.add(gems);
    const api = { mesh: grp, hits: 0, hit(dirWorld) { const h = hits[api.hits++ % 3]; const l = dirWorld.clone().normalize(); h.set(l.x, l.y, l.z, 0); },
      update(t, dt) {
        if (o.follow) o.follow(grp.position);
        u.uTime.value = t; const f = clamp01(t / o.form); u.uForm.value = eOut(f);
        { const k = o.r * (f < 1 ? 0.92 + 0.08 * eBack(f) : 1 + 0.008 * Math.sin(t * 3)); grp.scale.set(k, k * 1.5, k); }
        u.uOut.value = t > o.life - 0.45 ? eOut(clamp01((t - (o.life - 0.45)) / 0.45)) : 0;
        bandM.opacity = (1 - u.uOut.value) * f; gems.rotation.y += dt * 0.6; band.visible = gems.visible = f > 0.6;
        for (const h of hits) if (h.w >= 0) { h.w += dt / 0.7; if (h.w > 1) h.w = -1; }
        return t < o.life; } };
    return addFx(api);
  };
})();

// ============ MOVE AUTHORING ============
// body frame: x = character's left, y = up (from pelvis pivot), z = forward. Feet in anim frame (ground plane).
const D = (yaw, pitch) => [Math.sin(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.cos(yaw * DEG) * Math.cos(pitch * DEG)];
const H = (p, a, b) => [p[0], p[1], p[2], a[0], a[1], a[2], b[0], b[1], b[2]];
const F = (x, z, yaw = 0, lift = 0, pitch = 0, roll = 0) => [x, lift, z, yaw, pitch, roll];
const clone = o => JSON.parse(JSON.stringify(o));
// move a pose by root offset (dx,dz,dyaw) in the anim frame
function place(pose, dx, dz, dyaw) {
  const p = clone(pose), c = Math.cos(dyaw * DEG), s = Math.sin(dyaw * DEG);
  const tr = (x, z) => [x * c + z * s + dx, -x * s + z * c + dz];
  if (p.hip) { const [x, z] = tr(p.hip[0], p.hip[2]); p.hip[0] = x; p.hip[2] = z; }
  if (p.yaw) p.yaw[0] += dyaw;
  for (const f of ['lf', 'rf']) if (p[f]) { const [x, z] = tr(p[f][0], p[f][2]); p[f][0] = x; p[f][2] = z; p[f][3] += dyaw; }
  return p;
}
const K = (t, e, pose, extra) => Object.assign({ t, e }, clone(pose), extra || {});

// ---------------- idle stances ----------------
const IDLE = {};
IDLE.sword = {
  hip: [0, -0.07, -0.02], yaw: [-22], pel: [5, 2, 0], wst: [4, -3, 0], chest: [4, -6, 0], neck: [-2, 6, 0], head: [-3, 14, 0],
  lf: F(0.12, 0.13, 6), rf: F(-0.17, -0.19, -38), kp: [6, 14],
  rh: H([-0.26, 0.0, 0.18], D(-28, -30), D(-28, 60)), lh: H([0.24, 0.0, 0.12], D(24, -68), D(-66, 0)),
  rp: [-0.6, -0.3, -0.8], lp: [0.5, -0.3, -0.8], g: [0.32, GRIP], hs: [0.15, 0.2], l2: [0], fs: [0],
};
IDLE.greatsword = {
  hip: [0, -0.09, -0.03], yaw: [-30], pel: [6, 4, 0], wst: [6, -2, 0], chest: [6, -6, 0], neck: [-4, 4, 0], head: [-4, 26, 0],
  lf: F(0.16, 0.16, 10), rf: F(-0.2, -0.22, -45), kp: [8, 16],
  rh: H([-0.1, 0.05, 0.27], D(-10, -42), D(-10, 48)), lh: H([0.0, -0.05, 0.2], D(0, 0), D(0, 1)),
  rp: [-0.7, -0.5, -0.4], lp: [0.8, -0.5, -0.3], g: [GRIP, GRIP], hs: [0, 0.2], l2: [1], fs: [0],
};
IDLE.spear = {
  hip: [0, -0.1, 0], yaw: [-48], pel: [6, 4, 0], wst: [4, 0, 0], chest: [4, -4, 0], neck: [-2, 6, 0], head: [-2, 40, 0],
  lf: F(0.06, 0.24, 14), rf: F(-0.12, -0.24, -60), kp: [10, 18],
  rh: H([-0.2, -0.02, 0.0], D(48, 12), D(48, -78)), lh: H([0.2, 0.1, 0.26], D(0, 0), D(0, 1)),
  rp: [-0.6, -0.4, -0.6], lp: [0.4, -0.8, -0.2], g: [GRIP, GRIP], hs: [0, 0], l2: [1], fs: [0],
};
IDLE.none = {
  hip: [0, -0.04, 0], yaw: [-8], pel: [3, 0, -1], wst: [2, 0, 0], chest: [2, -4, 0], neck: [-2, 2, 0], head: [-2, 8, 0],
  lf: F(0.12, 0.08, 10), rf: F(-0.12, -0.06, -18), kp: [8, 10],
  rh: H([-0.27, 0.04, 0.12], D(-15, -55), D(60, -10)), lh: H([0.25, 0.08, 0.16], D(15, -50), D(-60, -10)),
  rp: [-0.6, -0.3, -0.8], lp: [0.6, -0.3, -0.8], g: [0.18, 0.18], hs: [0.5, 0.5], l2: [0], fs: [0],
};
// breathing / sway loop around an idle pose
function idleClip(w) {
  const P = IDLE[w], A = clone(P), B = clone(P);
  B.hip[1] -= 0.008; B.hip[0] += 0.006; B.chest[0] += 2.2; B.wst[0] += 0.8; B.neck[0] -= 1.2; B.head[1] -= 2; B.head[0] += 1;
  B.rh[1] -= 0.006; B.rh[3] += 0.03; B.lh[1] += 0.01; B.lh[2] -= 0.01; B.pel[2] += 0.8;
  const C = clone(P); C.hip[1] -= 0.003; C.hip[0] -= 0.004; C.chest[0] += 0.8; C.head[1] += 2; C.rh[3] -= 0.02;
  return new Clip({ id: 'idle_' + w, weapon: w, loop: true, dur: 4.2, mode: MODES[w], keys: [K(0, 'io', A), K(1.5, 'io', B), K(2.6, 'io', C), K(4.2, 'io', A)] });
}
const MODES = { sword: ['palm', 'grip'], greatsword: ['grip', 'grip'], spear: ['grip', 'grip'], none: ['palm', 'palm'] };
const L2OFF = { sword: -0.1, greatsword: -0.155, spear: 0.46, none: 0 };

const MOVES = {};

// ---------- block helpers ----------
const SHIFT = (k, dt, dz, dyaw = 0) => Object.assign(place(k, 0, dz, dyaw), { t: +(k.t + dt).toFixed(4), e: k.e });
function block(id, def) { MOVES[id] = def; }
// Gale source keys (longsword), sliced into blocks in 07a_sword.js
const GALE = (function () {
  const I = IDLE.sword;
  const pose = (o) => Object.assign(clone(I), o);
  const keys = [
    K(0, 'io', I),
    // 1 — wind-up: blade cocked over the right shoulder, hips coil
    K(0.15, 'io', pose({ hip: [0, -0.1, -0.05], yaw: [-38], pel: [6, -6, 0], wst: [2, -8, 2], chest: [-6, -22, 5], neck: [0, 10, 0], head: [-2, 34, 0],
      rh: H([-0.2, 0.5, -0.06], D(-165, 28), D(30, -30)), lh: H([0.2, 0.28, 0.3], D(-30, 15), D(-110, 0)), lf: F(0.12, 0.16, 6, 0.05, 10), rp: [-0.9, 0.2, -0.3] })),
    // strike 1 — diagonal forehand, front foot plants
    K(0.235, 's', pose({ hip: [0.02, -0.12, 0.08], yaw: [-16], pel: [8, 6, 0], wst: [8, 8, 0], chest: [10, 16, -4], neck: [0, -4, 0], head: [-2, -2, 0],
      rh: H([-0.04, 0.24, 0.44], D(-8, 22), D(70, -50)), lh: H([0.2, 0.2, 0.12], D(-60, 10), D(-150, 0)), lf: F(0.13, 0.36, 10), rf: F(-0.17, -0.14, -34), rp: [-0.8, -0.4, -0.4] })),
    K(0.32, 'o3', pose({ hip: [0.03, -0.14, 0.1], yaw: [-4], pel: [10, 14, 0], wst: [8, 10, -2], chest: [14, 22, -6], neck: [-2, -8, 0], head: [0, -22, 4],
      rh: H([0.22, -0.04, 0.28], D(128, -34), D(100, -62)), lh: H([0.26, 0.26, 0.0], D(-90, -10), D(180, -20)), lf: F(0.13, 0.36, 10), rf: F(-0.17, -0.12, -32), rp: [-0.3, -0.6, -0.7] })),
    K(0.44, 'io', pose({ hip: [0.03, -0.13, 0.1], yaw: [-2], pel: [9, 12, 0], wst: [7, 9, -2], chest: [12, 20, -4], neck: [-2, -8, 0], head: [0, -20, 3],
      rh: H([0.19, 0.0, 0.3], D(122, -28), D(100, -62)), lh: H([0.26, 0.27, 0.02], D(-90, -10), D(180, -20)), lf: F(0.13, 0.36, 10), rf: F(-0.17, -0.12, -32), rp: [-0.3, -0.6, -0.7] })),
    // 2 — coil left, blade drawn back across the body
    K(0.52, 'io', pose({ hip: [0.03, -0.12, 0.12], yaw: [6], pel: [8, 14, 0], wst: [6, 12, 0], chest: [6, 30, -4], neck: [0, -10, 0], head: [-2, -26, 0],
      rh: H([0.26, 0.24, 0.16], D(150, 6), D(-95, 10)), lh: H([0.12, 0.3, 0.3], D(20, 30), D(-90, 0)), lf: F(0.13, 0.36, 10), rf: F(-0.17, -0.06, -30, 0.06), rp: [-0.2, -0.9, -0.3] })),
    // strike 2 — horizontal backhand, right foot steps through
    K(0.6, 's', pose({ hip: [0.0, -0.13, 0.3], yaw: [-22], pel: [8, -6, 0], wst: [6, -8, 0], chest: [6, -12, 2], neck: [0, 4, 0], head: [-2, 10, 0],
      rh: H([-0.04, 0.32, 0.5], D(-4, 6), D(-100, 4)), lh: H([0.22, 0.24, 0.16], D(-40, 0), D(-130, 0)), lf: F(0.12, 0.34, 8), rf: F(-0.13, 0.32, -18), rp: [-0.6, -0.5, -0.5] })),
    K(0.68, 'o3', pose({ hip: [-0.02, -0.14, 0.34], yaw: [-44], pel: [8, -14, 2], wst: [6, -10, 2], chest: [4, -26, 6], neck: [0, 12, 0], head: [-2, 36, 0],
      rh: H([-0.42, 0.3, 0.08], D(-128, 8), D(-175, 0)), lh: H([0.2, 0.24, 0.24], D(-30, 10), D(-120, 0)), lf: F(0.12, 0.33, 8), rf: F(-0.13, 0.34, -20), rp: [-0.4, 0.3, -0.9] })),
    K(0.8, 'io', pose({ hip: [-0.02, -0.13, 0.34], yaw: [-42], pel: [7, -12, 2], wst: [5, -9, 2], chest: [3, -24, 5], neck: [0, 12, 0], head: [-2, 34, 0],
      rh: H([-0.4, 0.28, 0.1], D(-124, 4), D(-175, 0)), lh: H([0.2, 0.24, 0.24], D(-30, 10), D(-120, 0)), lf: F(0.12, 0.33, 8), rf: F(-0.13, 0.34, -20), rp: [-0.4, 0.3, -0.9] })),
    // 3 — deep crouch, blade trails low behind
    K(0.94, 'io', pose({ hip: [0, -0.24, 0.32], yaw: [-24], pel: [18, 0, 0], wst: [12, 0, 0], chest: [10, -6, 0], neck: [-6, 4, 0], head: [-10, 16, 0],
      rh: H([-0.3, -0.1, -0.06], D(-172, -32), D(8, -58)), lh: H([0.22, 0.12, 0.34], D(-20, 0), D(-110, 20)), lf: F(0.16, 0.48, 6), rf: F(-0.16, 0.12, -30), rp: [-0.7, 0.2, -0.6] })),
    // launch — rising cut in front
    K(1.06, 's', pose({ hip: [0, 0.12, 0.58], yaw: [-14], pel: [-4, 0, 0], wst: [-6, 0, 0], chest: [-12, -2, 0], neck: [-4, 0, 0], head: [-12, 8, 0],
      rh: H([-0.08, 0.38, 0.46], D(-6, 62), D(174, 28)), lh: H([0.2, 0.34, 0.3], D(-20, 40), D(-120, 0)), lf: F(0.12, 0.62, 0, 0.18, 30), rf: F(-0.12, 0.36, -12, 0.3, 45),
      fs: [0.5], rp: [-0.8, -0.3, -0.3], l2: [0] })),
    // apex — two-handed, arched, blade cocked behind the head
    K(1.2, 'o', pose({ hip: [0, 0.3, 0.76], yaw: [-10], pel: [-10, 0, 0], wst: [-8, 0, 0], chest: [-16, 0, 0], neck: [-6, 0, 0], head: [-10, 6, 0],
      rh: H([-0.06, 0.66, 0.02], D(178, 46), D(-2, 44)), lh: H([0.06, 0.6, 0.06], D(180, 30), D(0, 60)), lf: F(0.12, 0.7, 0, 0.4, 20), rf: F(-0.12, 0.6, -10, 0.5, 35),
      fs: [0.85], rp: [-0.9, 0.3, 0.1], lp: [0.9, 0.3, 0.1], l2: [1] })),
    // smash — impact on landing
    K(1.32, 'i3', pose({ hip: [0, -0.31, 0.96], yaw: [-14], pel: [24, 0, 0], wst: [18, 0, 0], chest: [14, 2, 0], neck: [-12, 0, 0], head: [-10, 8, 0],
      rh: H([0.0, 0.04, 0.56], D(-4, -36), D(176, -54)), lh: H([0.06, 0.0, 0.5], D(0, -30), D(0, 1)), lf: F(0.17, 1.17, 6), rf: F(-0.17, 0.68, -26),
      fs: [0], rp: [-0.8, -0.3, -0.2], lp: [0.8, -0.3, -0.2], l2: [1], kp: [10, 20] })),
    K(1.5, 'o', pose({ hip: [0, -0.335, 0.95], yaw: [-14], pel: [25, 0, 0], wst: [19, 0, 0], chest: [16, 2, 0], neck: [-12, 0, 0], head: [-10, 8, 0],
      rh: H([0.0, 0.0, 0.57], D(-4, -38), D(176, -52)), lh: H([0.06, 0.0, 0.5], D(0, -30), D(0, 1)), lf: F(0.17, 1.17, 6), rf: F(-0.17, 0.68, -26),
      fs: [0], rp: [-0.8, -0.3, -0.2], lp: [0.8, -0.3, -0.2], l2: [1], kp: [10, 20] })),
    K(1.95, 'io', pose({ hip: [0, -0.27, 0.93], yaw: [-16], pel: [16, 0, 0], wst: [12, 0, 0], chest: [8, 0, 0], neck: [-6, 2, 0], head: [-4, 10, 0],
      rh: H([-0.04, 0.04, 0.54], D(-8, -30), D(172, -60)), lh: H([0.06, 0.04, 0.48], D(0, -30), D(0, 1)), lf: F(0.17, 1.17, 6), rf: F(-0.17, 0.68, -26),
      rp: [-0.8, -0.3, -0.2], lp: [0.8, -0.3, -0.2], l2: [1], kp: [10, 20] })),
    // recover — flick the blade out and resettle
    K(2.3, 'io', pose({ hip: [0, -0.12, 0.92], yaw: [-24], pel: [6, 2, 0], wst: [4, -2, 0], chest: [4, -8, 0], neck: [-2, 6, 0], head: [-3, 18, 0],
      rh: H([-0.36, 0.1, 0.2], D(-70, -10), D(-70, 80)), lh: H([0.14, 0.2, 0.28], D(-35, 30), D(-120, -15)), lf: F(0.14, 1.08, 6), rf: F(-0.17, 0.74, -36), l2: [0], kp: [6, 14] })),
    K(2.85, 'io', place(I, 0, 0.94, 0)),
  ];
  return keys;
})();

// ======================= SWORD BLOCKS =======================
(function () {
  const I = IDLE.sword, MINT = '#8ff0e2', WHITE = '#ffffff', G = GALE;
  const pose = (o) => Object.assign(clone(I), o);
  const sparks = (c, n, extra) => tipEmit(c, n, Object.assign({ col: [HDR(MINT, 2.4), HDR(WHITE, 2.5)], speed: 1.2, life: [0.2, 0.45], size: [0.012, 0.025], type: 1, stretch: 0.05 }, extra));
  // flying wind crescent from a swing, for mana-heavy cuts
  function windBlade(c, t0, t1, m) {
    const pts = DIR.swing.filter(s => s.time >= t0 && s.time <= t1); if (pts.length < 3) return;
    const fwd = c.dir(0, 0, 1);
    slashArc(smoothPts(pts), { col: MINT, life: 0.55 + 0.15 * m, ext: 0.3, width: 0.6 + 0.25 * m, k: 2.6 + m * 0.5, vel: fwd.clone().multiplyScalar(5 + m * 2.5), grow: 0.5 + 0.3 * m });
  }
  function hitCommon(c, light) { const m = c.m; c.shake(0.006); c.stop(0.035); flashLight(c.tip(), MINT, light * (0.6 + 0.5 * m), 0.25); burst(c.tip(), Math.round(8 * m), { col: [HDR(MINT, 3), HDR(WHITE, 3)], speed: [1, 3 + m], life: [0.1, 0.3], size: [0.01, 0.022], type: 1, stretch: 0.05 }); }

  // ---- 1. Cut (forehand diagonal) ----
  block('slash', {
    name: 'Cut', tag: 'forehand diagonal', cls: 'sword', color: MINT, weapon: 'sword',
    keys: [G[0], G[1], G[2], G[3], G[4], K(0.72, 'io', place(I, 0, 0.12, 0))],
    dur: 0.72, hold: 0.15, hit: 0.2, rec: 0.36, chainAt: 0.46, end: [0, 0.12, 0],
    phases: [[0, 0.15, 'Wind'], [0.15, 0.36, 'Cut', 1], [0.36, 0.72, 'Recover']],
    events: [
      { t: 0.12, fn: c => { c.trail(true, { col: MINT, core: WHITE, life: 0.14 + 0.04 * c.m, from: 0.15, k: 2.6 + 0.4 * c.m }); c.glow(0.4 + 0.3 * c.m); } },
      { t: 0.17, until: 0.32, fn: c => sparks(c, Math.max(1, Math.round(2 * c.m))) },
      { t: 0.235, fn: c => hitCommon(c, 6) },
      { t: 0.335, fn: c => { c.trail(false); c.arc(0.15, 0.33, { col: MINT, life: 0.3 + 0.1 * c.m, ext: 0.25 + 0.15 * c.m, width: 0.55 + 0.3 * c.m }); if (c.m >= 1.4) windBlade(c, 0.17, 0.33, c.m); } },
    ],
  });

  // ---- 2. Backhand (stepping horizontal) ----
  const bs = (i, t) => SHIFT(G[i], t - G[i].t, -0.12);
  block('backhand', {
    name: 'Backhand', tag: 'stepping horizontal', cls: 'sword', color: MINT, weapon: 'sword',
    keys: [G[0], bs(5, 0.14), bs(6, 0.22), bs(7, 0.3), bs(8, 0.42), K(0.72, 'io', place(I, 0, 0.22, 0))],
    dur: 0.72, hold: 0.14, hit: 0.18, rec: 0.32, chainAt: 0.44, end: [0, 0.22, 0],
    phases: [[0, 0.14, 'Coil'], [0.14, 0.32, 'Cut', 1], [0.32, 0.72, 'Recover']],
    events: [
      { t: 0.12, fn: c => { c.trail(true, { col: MINT, core: WHITE, life: 0.14 + 0.04 * c.m, from: 0.15, k: 2.6 + 0.4 * c.m }); c.glow(0.4 + 0.3 * c.m); } },
      { t: 0.15, until: 0.29, fn: c => sparks(c, Math.max(1, Math.round(2 * c.m))) },
      { t: 0.22, fn: c => hitCommon(c, 6) },
      { t: 0.31, fn: c => { c.trail(false); c.arc(0.12, 0.3, { col: MINT, life: 0.3 + 0.1 * c.m, ext: 0.3 + 0.15 * c.m, width: 0.55 + 0.3 * c.m }); if (c.m >= 1.4) windBlade(c, 0.14, 0.3, c.m); } },
    ],
  });

  // ---- 3. Leaping cleave ----
  const cs = (i, t) => SHIFT(G[i], t - G[i].t, -0.32);
  block('cleave', {
    name: 'Leaping Cleave', tag: 'jump · ground split', cls: 'sword', color: MINT, weapon: 'sword',
    keys: [G[0], cs(9, 0.24), cs(10, 0.36), cs(11, 0.5), cs(12, 0.62), cs(13, 0.8), cs(14, 1.25), cs(15, 1.6), K(2.1, 'io', place(I, 0, 0.62, 0))],
    dur: 2.1, hold: 0.24, hit: 0.58, rec: 0.85, chainAt: 1.3, end: [0, 0.62, 0],
    phases: [[0, 0.24, 'Crouch'], [0.24, 0.5, 'Leap'], [0.5, 0.8, 'Cleave', 1], [0.8, 2.1, 'Recover']],
    events: [
      { t: 0.24, fn: c => { c.trail(true, { col: MINT, core: WHITE, life: 0.22, from: 0.1, k: 3 + 0.4 * c.m }); c.glow(0.8 + 0.4 * c.m); c.charGlow(MINT, 0.2 + 0.12 * c.m, 0.9); } },
      { t: 0.26, fn: c => dustRing(c.at(0, 0, 0.1), Math.round(6 + 4 * c.m), 0.3, 1.4, '#7f8a96', 0.2) },
      { t: 0.28, until: 0.62, fn: c => sparks(c, Math.max(1, Math.round(1.5 * c.m)), { speed: 0.9, life: [0.25, 0.55], size: [0.012, 0.028], stretch: 0.06 }) },
      { t: 0.62, fn: c => {
        const m = c.m, p = c.tip().setY(fxGround + 0.02), fwd = c.dir(0, 0, 1);
        c.trail(false); c.arc(0.3, 0.62, { col: MINT, life: 0.5, ext: 0.4 + 0.15 * m, width: 0.7 + 0.25 * m, k: 3.2 + 0.4 * m });
        c.stop(0.07); c.shake(0.03, fwd.clone().multiplyScalar(-0.04)); c.flash(0.2, '#bffff4'); SCREEN.aber = 0.006 * m;
        flashLight(p.clone().setY(fxGround + 0.6), MINT, 12 + 8 * m, 0.5, 9); c.rune(0.3 + 0.2 * m, MINT);
        ring(p, { r0: 0.1, r1: 1.3 + 0.9 * m, life: 0.5, col: MINT, k: 3, thick: 0.18 });
        if (m > 0.8) ring(p.clone().setY(fxGround + 0.03), { r0: 0.2, r1: 2 + 1.6 * m, life: 0.8, col: '#d9fff8', k: 1.4, thick: 0.08, delay: 0.04 });
        groundSlash(p.clone().addScaledVector(fwd, -0.2), fwd, 1.5 + 2.2 * m, { col: MINT, life: 1.3, width: 0.18 + 0.08 * m });
        dustRing(p, Math.round(12 + 10 * m), 0.5, 2 + m, '#8b96a2', 0.3);
        burst(p.clone().setY(fxGround + 0.1), Math.round(20 * m), { col: [HDR(MINT, 3), HDR(WHITE, 3)], speed: [2, 4 + 2 * m], life: [0.2, 0.6], size: [0.015, 0.035], type: 1, dir: new THREE.Vector3(0, 1, 0), spread: 1.2, grav: 6, drag: 1.5, stretch: 0.05 });
        if (m >= 1.4) { const pts = []; for (let i = 0; i <= 20; i++) { const a = (i / 20 - 0.5) * 2.4; const b = p.clone().addScaledVector(fwd, 0.4).setY(fxGround + 0.05); const t = b.clone().add(new THREE.Vector3(0, Math.cos(a) * 1.3, 0)).add(new THREE.Vector3(-fwd.z, 0, fwd.x).multiplyScalar(Math.sin(a) * 1.0)); b.lerp(t, 0.35); pts.push({ b, t }); }
          slashArc(pts, { col: MINT, life: 0.7, ext: 0.1, width: 0.25 + 0.06 * m, inner: 0.1, k: 3.2, vel: fwd.clone().multiplyScalar(6 + 2 * m), grow: 0.4 + 0.15 * m }); }
      } },
      { t: 0.63, until: 1.0, fn: c => { if (Math.random() < 0.5) tipEmit(c, 1, { col: HDR(MINT, 1.8), speed: 0.4, life: [0.6, 1.0], size: [0.015, 0.03], type: 0, grav: -0.4, swirl: 1.5 }); } },
    ],
  });

  // ---- 4. Dash thrust ----
  block('dash', {
    name: 'Dash Thrust', tag: 'lunge · afterimages', cls: 'sword', color: MINT, weapon: 'sword',
    keys: [
      K(0, 'io', I),
      K(0.2, 'io', pose({ hip: [0, -0.22, -0.14], yaw: [-42], pel: [14, -6, 0], wst: [8, -6, 0], chest: [6, -14, 0], neck: [-2, 10, 0], head: [-8, 34, 0],
        rh: H([-0.3, 0.02, -0.16], D(42, 4), D(42, 88)), lh: H([0.18, 0.24, 0.32], D(40, 4), D(-50, 0)), lf: F(0.14, 0.2, 18), rf: F(-0.2, -0.34, -52), kp: [12, 20],
        rp: [-0.9, -0.2, -0.4], lp: [0.6, -0.5, -0.4], hs: [0.3, 0.2] })),
      K(0.3, 's', pose({ hip: [0, -0.16, 0.6], yaw: [-32], pel: [10, -4, 0], wst: [6, -2, 0], chest: [4, -8, 0], neck: [-2, 6, 0], head: [-6, 28, 0],
        rh: H([-0.2, 0.18, 0.36], D(32, 2), D(32, 88)), lh: H([0.26, 0.2, 0.12], D(100, -10), D(10, 0)), lf: F(0.14, 0.95, 14, 0.16, 15), rf: F(-0.18, 0.05, -44, 0.08, 25), kp: [12, 20] })),
      K(0.38, 'o3', pose({ hip: [0, -0.24, 1.22], yaw: [-26], pel: [14, -2, 0], wst: [8, 0, 0], chest: [6, -4, 0], neck: [-4, 4, 0], head: [-8, 22, 0],
        rh: H([-0.04, 0.26, 0.64], D(26, 0), D(26, 90)), lh: H([0.3, 0.12, -0.18], D(150, -20), D(60, 0)), lf: F(0.14, 1.55, 12), rf: F(-0.17, 0.72, -42), kp: [12, 20],
        rp: [-0.6, -0.6, -0.4], lp: [0.6, -0.4, -0.6] })),
      K(0.58, 'o', pose({ hip: [0, -0.25, 1.23], yaw: [-26], pel: [14, -2, 0], wst: [8, 0, 0], chest: [6, -4, 0], neck: [-4, 4, 0], head: [-8, 22, 0],
        rh: H([-0.05, 0.25, 0.62], D(26, -1), D(26, 89)), lh: H([0.3, 0.12, -0.17], D(150, -20), D(60, 0)), lf: F(0.14, 1.55, 12), rf: F(-0.17, 0.72, -42), kp: [12, 20],
        rp: [-0.6, -0.6, -0.4], lp: [0.6, -0.4, -0.6] })),
      K(0.9, 'io', place(pose({ hip: [0, -0.12, 0], rh: H([-0.3, 0.06, 0.16], D(-40, -20), D(-40, 70)) }), 0, 1.2, 0)),
      K(1.2, 'io', place(I, 0, 1.24, 0)),
    ],
    dur: 1.2, hold: 0.2, hit: 0.3, rec: 0.6, chainAt: 0.72, end: [0, 1.24, 0],
    phases: [[0, 0.2, 'Draw'], [0.2, 0.3, 'Dash'], [0.3, 0.6, 'Thrust', 1], [0.6, 1.2, 'Recover']],
    events: [
      { t: 0.2, fn: c => { c.trail(true, { col: MINT, core: WHITE, life: 0.12, from: 0.6, k: 3 }); c.glow(0.6 + 0.4 * c.m); dustRing(c.at(0, 0, -0.2), Math.round(6 + 4 * c.m), 0.2, 1.6, '#7f8a96', 0.22); } },
      { t: 0.22, fn: c => c.ghost(MINT, 0.32, 1.4) }, { t: 0.27, fn: c => c.ghost(MINT, 0.32, 1.5) }, { t: 0.32, fn: c => c.ghost(MINT, 0.3, 1.6) },
      { t: 0.22, until: 0.38, fn: c => { const p = c.at(rand(-0.3, 0.3), rand(0.2, 1.5), 0); PFX.emit({ p, v: c.dir(0, 0, -1).multiplyScalar(rand(3, 6)), c: HDR(MINT, 2), life: 0.2, size: 0.012, type: 1, stretch: 0.1, drag: 3 }); } },
      { t: 0.38, fn: c => {
        const m = c.m, fwd = c.dir(0, 0, 1), tip = c.tip();
        c.trail(false); c.shake(0.012, fwd.clone().multiplyScalar(0.03)); c.stop(0.05); flashLight(tip, MINT, 8 + 6 * m, 0.3);
        cone(tip.clone().addScaledVector(fwd, -0.3), fwd, { len: 1.4 + 1.3 * m, r: 0.25 + 0.15 * m, col: MINT, k: 2.6, life: 0.32 });
        helix(tip.clone().addScaledVector(fwd, -0.4), fwd, { len: 1.2 + 1.4 * m, radius: 0.16 + 0.06 * m, turns: 1.8, strands: 3, col: MINT, k: 3, life: 0.4, width: 0.03 });
        ring(tip.clone().addScaledVector(fwd, 0.2), { r0: 0.05, r1: 0.4 + 0.3 * m, life: 0.3, col: WHITE, k: 3, thick: 0.25, normal: fwd });
        burst(tip, Math.round(14 * m), { col: [HDR(MINT, 3), HDR(WHITE, 3)], speed: [2, 6], life: [0.12, 0.3], size: [0.01, 0.022], type: 1, dir: fwd, spread: 0.35, stretch: 0.06 });
        dustRing(c.at(0, 0, 1.4), Math.round(8 + 6 * m), 0.3, 1.8, '#7f8a96', 0.24);
        if (m >= 1.6) { const far = tip.clone().addScaledVector(fwd, 1.5 + m); addFx({ delay: 0.12, update(t) { if (t <= 0) return true; ring(far, { r0: 0.1, r1: 0.8 + 0.3 * m, life: 0.4, col: MINT, k: 3, thick: 0.2, normal: fwd }); burst(far, 20, { col: [HDR(MINT, 3), HDR(WHITE, 3)], speed: [1, 4], life: [0.2, 0.5], size: [0.012, 0.03], type: 1, stretch: 0.05 }); return false; } }); }
      } },
    ],
  });
})();

// ======================= GREATSWORD BLOCKS =======================
(function () {
  const I = IDLE.greatsword, EMB = '#ff9a4a', GOLD = '#ffd27a', HOT = '#fff1c9';
  const pose = (o) => Object.assign(clone(I), o);
  const out = (o) => pose(Object.assign({ rh: H([0.3, 0.16, 0.32], D(72, -4), D(162, 0)), l2: [1], g: [GRIP, GRIP] }, o));
  // airborne spin keys: feet ride the pelvis (fs 1), foot yaw relative to body
  const air = (t, yaw, y, z) => K(t, 's', out({ hip: [0, y, z], yaw: [yaw], pel: [-2, 0, 0], wst: [0, 4, 0], chest: [2, 10, -6], neck: [0, -6, 0], head: [-4, -10, 0],
    lf: F(0.13, z + 0.04, 8, 0.22, 10), rf: F(-0.13, z - 0.1, -8, 0.32, 25), fs: [1], kp: [10, 14], rp: [-0.6, -0.5, -0.4] }));
  const keys = [
    K(0, 'io', I),
    // coil: blade dragged low behind the right hip, body wound right
    K(0.32, 'io', pose({ hip: [0, -0.16, -0.06], yaw: [-64], pel: [9, -8, 0], wst: [5, -10, 0], chest: [4, -20, 4], neck: [0, 14, 0], head: [-6, 50, 0],
      rh: H([-0.34, -0.02, -0.14], D(-158, -10), D(-68, 0)), lf: F(0.2, 0.2, 12), rf: F(-0.22, -0.28, -58), kp: [10, 18], rp: [-0.7, -0.2, -0.6] })),
    // sweep through the front
    K(0.5, 's', pose({ hip: [0, -0.17, 0.08], yaw: [-22], pel: [9, 4, 0], wst: [6, 6, 0], chest: [6, 14, -2], neck: [0, -2, 0], head: [-4, 18, 0],
      rh: H([-0.04, 0.12, 0.54], D(-4, -2), D(86, 0)), lf: F(0.2, 0.36, 12), rf: F(-0.22, -0.24, -54), kp: [10, 18], rp: [-0.7, -0.5, -0.4] })),
    K(0.62, 'o3', out({ hip: [0, -0.16, 0.12], yaw: [8], pel: [8, 10, 0], wst: [6, 10, 0], chest: [6, 22, -6], neck: [0, -8, 0], head: [-4, -12, 0],
      lf: F(0.2, 0.36, 14), rf: F(-0.2, -0.16, -40), kp: [10, 18] })),
    // take off into the spin
    K(0.72, 'io', out({ hip: [0, -0.06, 0.16], yaw: [40], pel: [2, 4, 0], wst: [2, 6, 0], chest: [2, 14, -6], neck: [0, -6, 0], head: [-4, -10, 0],
      lf: F(0.13, 0.2, 8, 0.05, 10), rf: F(-0.13, 0.06, -8, 0.12, 20), fs: [0.7], kp: [10, 14] })),
    air(0.82, 130, 0.08, 0.2), air(0.92, 220, 0.12, 0.24), air(1.02, 310, 0.08, 0.28),
    // land facing forward again, blade still out to the left
    K(1.12, 'o', place(out({ hip: [0, -0.2, 0.32], yaw: [20], pel: [12, 6, 0], wst: [8, 6, 0], chest: [6, 16, -4], neck: [-2, -6, 0], head: [-6, -10, 0],
      lf: F(0.2, 0.42, 30), rf: F(-0.2, 0.12, -20), fs: [0], kp: [10, 18] }), 0, 0, 360)),
    // heave overhead, rising on the toes
    K(1.34, 'io', place(pose({ hip: [0, 0.02, 0.36], yaw: [-12], pel: [-8, 0, 0], wst: [-8, 0, 0], chest: [-14, 0, 0], neck: [-6, 0, 0], head: [-10, 8, 0],
      rh: H([-0.06, 0.64, 0.04], D(178, 44), D(-2, 46)), lf: F(0.17, 0.46, 6, 0.04, 14), rf: F(-0.17, 0.1, -26, 0.06, 22), kp: [8, 14], rp: [-0.9, 0.3, 0.1], lp: [0.9, 0.3, 0.1] }), 0, 0, 360)),
    // SMASH
    K(1.46, 'i3', place(pose({ hip: [0, -0.34, 0.58], yaw: [-12], pel: [24, 0, 0], wst: [18, 0, 0], chest: [14, 2, 0], neck: [-12, 0, 0], head: [-10, 8, 0],
      rh: H([0.0, 0.06, 0.58], D(-4, -24), D(176, -66)), lf: F(0.18, 0.86, 6), rf: F(-0.18, 0.24, -28), kp: [10, 20], rp: [-0.8, -0.3, -0.2], lp: [0.8, -0.3, -0.2] }), 0, 0, 360)),
    K(1.66, 'o', place(pose({ hip: [0, -0.36, 0.57], yaw: [-12], pel: [25, 0, 0], wst: [19, 0, 0], chest: [16, 2, 0], neck: [-12, 0, 0], head: [-10, 8, 0],
      rh: H([0.0, 0.03, 0.59], D(-4, -26), D(176, -64)), lf: F(0.18, 0.86, 6), rf: F(-0.18, 0.24, -28), kp: [10, 20], rp: [-0.8, -0.3, -0.2], lp: [0.8, -0.3, -0.2] }), 0, 0, 360)),
    K(2.1, 'io', place(pose({ hip: [0, -0.28, 0.55], yaw: [-14], pel: [16, 0, 0], wst: [12, 0, 0], chest: [8, 0, 0], neck: [-6, 2, 0], head: [-4, 10, 0],
      rh: H([-0.02, 0.06, 0.56], D(-6, -24), D(174, -66)), lf: F(0.18, 0.86, 6), rf: F(-0.18, 0.26, -28), kp: [10, 20] }), 0, 0, 360)),
    // haul the blade back up to guard
    K(2.5, 'io', place(pose({ hip: [0, -0.12, 0.5], yaw: [-26], rh: H([-0.12, 0.08, 0.3], D(-10, -30), D(-10, 60)), lf: F(0.17, 0.72, 10), rf: F(-0.2, 0.32, -42) }), 0, 0, 360)),
    K(3.0, 'io', place(I, 0, 0.52, 360)),
  ];

  const C = keys, sl = (i, t) => SHIFT(C[i], t - C[i].t, -0.3, -360);
  const emb = (c, n, x) => tipEmit(c, n, Object.assign({ col: [HDR(EMB, 2.6), HDR(GOLD, 2.8)], speed: 1.0, life: [0.25, 0.55], size: [0.014, 0.03], type: 1, grav: -0.6, stretch: 0.05, from: 0.3 }, x));
  const heavyHit = (c) => { c.shake(0.012); c.stop(0.05); flashLight(c.tip(), EMB, 6 + 5 * c.m, 0.3); burst(c.tip(), Math.round(10 * c.m), { col: [HDR(EMB, 3), HDR(GOLD, 3)], speed: [1, 4], life: [0.15, 0.4], size: [0.012, 0.026], type: 1, stretch: 0.05 }); };
  function fireWave(c, t0, t1) { const m = c.m; if (m < 1.4) return; const pts = DIR.swing.filter(s => s.time >= t0 && s.time <= t1); if (pts.length < 3) return;
    slashArc(smoothPts(pts), { col: EMB, core: HOT, life: 0.6, ext: 0.3, width: 0.8 + 0.25 * m, k: 3 + 0.5 * m, vel: c.dir(0, 0, 1).multiplyScalar(3 + 2 * m), grow: 0.7 + 0.3 * m }); }

  // ---- Sweep ----
  block('gsweep', {
    name: 'Ember Sweep', tag: 'wide horizontal', cls: 'greatsword', color: EMB, weapon: 'greatsword',
    keys: [C[0], C[1], C[2], C[3], Object.assign(SHIFT(C[3], 0.24, 0), { e: 'io' }), K(1.25, 'io', place(I, 0, 0.14, 0))],
    dur: 1.25, hold: 0.32, hit: 0.42, rec: 0.64, chainAt: 0.74, end: [0, 0.14, 0],
    phases: [[0, 0.32, 'Coil'], [0.32, 0.64, 'Sweep', 1], [0.64, 1.25, 'Recover']],
    events: [
      { t: 0.3, fn: c => { c.trail(true, { col: EMB, core: HOT, life: 0.16 + 0.04 * c.m, from: 0.12, k: 2.8 + 0.4 * c.m }); c.glow(0.6 + 0.4 * c.m); } },
      { t: 0.34, until: 0.62, fn: c => emb(c, Math.max(1, Math.round(2 * c.m))) },
      { t: 0.5, fn: c => heavyHit(c) },
      { t: 0.66, fn: c => { c.trail(false); c.arc(0.3, 0.64, { col: EMB, core: HOT, life: 0.4 + 0.1 * c.m, ext: 0.35 + 0.15 * c.m, width: 0.7 + 0.25 * c.m, k: 3 + 0.3 * c.m }); fireWave(c, 0.36, 0.64); } },
    ],
  });

  // ---- Whirlwind (sweep into leaping spin) ----
  block('gspin', {
    name: 'Whirlwind', tag: 'sweep + leaping spin', cls: 'greatsword', color: EMB, weapon: 'greatsword',
    keys: [C[0], C[1], C[2], C[3], C[4], C[5], C[6], C[7], C[8], K(1.6, 'io', place(I, 0, 0.34, 360))],
    dur: 1.6, hold: 0.32, hit: 0.42, rec: 1.12, chainAt: 1.2, end: [0, 0.34, 360],
    phases: [[0, 0.32, 'Coil'], [0.32, 0.62, 'Sweep', 1], [0.62, 1.12, 'Spin', 1], [1.12, 1.6, 'Land']],
    events: [
      { t: 0.3, fn: c => { c.trail(true, { col: EMB, core: HOT, life: 0.18, from: 0.12, k: 3 + 0.3 * c.m }); c.glow(0.8 + 0.4 * c.m); } },
      { t: 0.5, fn: c => heavyHit(c) },
      { t: 0.36, until: 1.1, fn: c => emb(c, Math.max(1, Math.round(2 * c.m))) },
      { t: 0.66, fn: c => c.arc(0.3, 0.64, { col: EMB, core: HOT, life: 0.45, ext: 0.45, width: 0.8 + 0.2 * c.m, k: 3.2 }) },
      { t: 0.74, fn: c => { c.glow(1.3); ring(c.at(0, 0.03, 0.2), { r0: 0.4, r1: 1.4 + 0.6 * c.m, life: 0.6, col: EMB, k: 2.4, thick: 0.12 }); dustRing(c.at(0, 0, 0.2), Math.round(8 + 6 * c.m), 0.4, 1.8, '#8a7a72', 0.22); flashLight(c.at(0, 0.8, 0.2), EMB, 5 + 3 * c.m, 0.4); } },
      { t: 0.9, fn: c => { if (c.m >= 1.4) helix(c.at(0, 0.1, 0.24), new THREE.Vector3(0, 1, 0), { len: 1.6 + 0.4 * c.m, radius: 0.9 + 0.2 * c.m, turns: 1.2, strands: 3, col: EMB, k: 2.6, life: 0.5, width: 0.05, speed: 0.6 }); } },
      { t: 1.12, fn: c => { c.trail(false); c.arc(0.72, 1.1, { col: EMB, core: HOT, life: 0.55, ext: 0.45 + 0.15 * c.m, width: 0.8 + 0.3 * c.m, k: 3.4 }); c.shake(0.012); dustRing(c.at(0, 0, 0.32), Math.round(10 + 6 * c.m), 0.5, 2.2, '#8a7a72', 0.26);
        if (c.m >= 1.4) ring(c.at(0, 0.04, 0.32), { r0: 0.4, r1: 2.4 + 0.8 * c.m, life: 0.7, col: EMB, k: 2.6, thick: 0.16 }); } },
    ],
  });

  // ---- Meteor Smash ----
  const slamCharge=.2,slamContact=.46;
  block('gslam', {
    name: 'Meteor Smash', tag: 'overhead · fire fissure', cls: 'greatsword', color: EMB, weapon: 'greatsword',
    keys: [C[0], sl(9, 0.34), sl(10, 0.46), sl(11, 0.66), sl(12, 1.1), sl(13, 1.5), K(2.0, 'io', place(I, 0, 0.22, 0))],
    dur: 2.0, hold: 0.34, hit: 0.44, rec: 0.7, chainAt: 1.2, end: [0, 0.22, 0],
    phases: [[0, 0.34, 'Heave'], [0.34, 0.66, 'Smash', 1], [0.66, 2.0, 'Recover']],
    events: [
      { t: slamCharge, fn: c => { c.areaRadius=1.4+.9*c.m;c.allowGroundEscape(c.areaRadius,slamCharge,slamContact);c.trail(true, { col: EMB, core: HOT, life: 0.22, from: 0.1, k: 3.4 + 0.4 * c.m }); c.glow(1 + 0.5 * c.m); c.charGlow(EMB, 0.2 + 0.15 * c.m, 0.8); c.sweep(0, 0.22); } },
      { t: 0.26, until: 0.46, fn: c => emb(c, Math.max(1, Math.round(3 * c.m)), { speed: 1.4, life: [0.2, 0.45], size: [0.016, 0.034], grav: -1, stretch: 0.06, from: 0.2 }) },
      { t: slamContact, fn: c => {
        const m = c.m, fwd = c.dir(0, 0, 1), side = c.dir(1, 0, 0), p = c.tip().setY(fxGround + 0.02);
        if(!isNeutralEffect())onCombatQuery?.({kind:'area',origin:p.clone().add(V(0,.8,0)),radius:c.areaRadius});
        c.trail(false); c.arc(0.3, 0.46, { col: EMB, core: HOT, life: 0.5, ext: 0.4, width: 0.8 + 0.25 * m, k: 3.6 + 0.3 * m });
        c.stop(0.08); c.shake(0.035, fwd.clone().multiplyScalar(-0.05)); c.flash(0.22, '#ffd9a8'); SCREEN.aber = 0.006 * m;
        flashLight(p.clone().setY(fxGround + 0.7), EMB, 14 + 10 * m, 0.9, 10); c.rune(0.3 + 0.25 * m, EMB);
        groundDecal(p, 2.2 + 1.6 * m, { kind: 'crack', hot: EMB, life: 2.4 + 0.6 * m, k: 4 + m, yaw: Math.atan2(fwd.x, fwd.z) });
        ring(p.clone().setY(fxGround + 0.04), { r0: 0.1, r1: c.areaRadius, life: 0.5, col: GOLD, k: 3.2, thick: 0.2 });
        if (m > 0.8) ring(p.clone().setY(fxGround + 0.05), { r0: 0.3, r1: 2.2 + 1.4 * m, life: 0.9, col: EMB, k: 1.6, thick: 0.08, delay: 0.05 });
        pillar(p, { h: 1.2 + 1.2 * m, r: 0.3 + 0.08 * m, col: EMB, k: 3.4, life: 0.6 });
        rocks(p, Math.round(8 + 8 * m), { speed: [1.5, 2 + 1.5 * m], up: [3, 4 + 2 * m], size: [0.04, 0.13], life: 1.8 });
        dustRing(p, Math.round(14 + 10 * m), 0.6, 2.2 + m, '#7d6e68', 0.34);
        burst(p.clone().setY(fxGround + 0.1), Math.round(30 * m), { col: [HDR(EMB, 3.2), HDR(GOLD, 3.2), HDR(HOT, 3)], speed: [2, 4 + 2 * m], life: [0.3, 0.9], size: [0.015, 0.04], type: 1, dir: new THREE.Vector3(0, 1, 0), spread: 1.0, grav: 5, drag: 1.2, stretch: 0.05 });
        const N = Math.round(Math.max(0, (m - 0.6) * 3));
        for (let i = 1; i <= N; i++) { const q = p.clone().addScaledVector(fwd, i * 0.62).addScaledVector(side, rand(-0.15, 0.15));
          addFx({ delay: i * 0.06, update(t) { pillar(q, { h: 1.6 - i * 0.12, r: 0.2, col: EMB, k: 3, life: 0.5 }); burst(q.clone().setY(fxGround + 0.05), 12, { col: [HDR(EMB, 3), HDR(GOLD, 3)], speed: [1.5, 4], life: [0.3, 0.7], size: [0.015, 0.035], type: 1, dir: new THREE.Vector3(0, 1, 0), spread: 0.6, grav: 3, stretch: 0.05 }); dustRing(q, 5, 0.2, 1.2, '#6e625e', 0.22); return false; } }); }
        if (N) groundSlash(p.clone().addScaledVector(fwd, -0.1), fwd, N * 0.65 + 0.4, { col: EMB, life: 1.6, width: 0.26, k: 3.2 });
      } },
      { t: 0.47, until: 1.3, fn: c => { if (Math.random() < 0.6) burst(c.tip().setY(fxGround + 0.05), 1, { col: [HDR(EMB, 2), HDR(GOLD, 2)], speed: [0.2, 0.8], life: [0.8, 1.4], size: [0.012, 0.026], type: 0, dir: new THREE.Vector3(0, 1, 0), spread: 0.8, grav: -0.8, swirl: 1.2 }); } },
      { t: 0.5, until: 1.0, fn: c => { if (Math.random() < 0.4 * c.m) burst(c.tip().setY(fxGround + 0.15), 1, { col: new THREE.Color('#3a3432'), speed: [0.2, 0.6], life: [1.0, 1.6], size: [0.18, 0.3], type: 3, alpha: true, dir: new THREE.Vector3(0, 1, 0), spread: 0.4, grav: -0.5, grow: 2, drag: 1.5 }); } },
      { t: 1.2, fn: c => c.trail(true, { col: EMB, core: HOT, life: 0.12, from: 0.4, k: 2 }) },
      { t: 1.5, fn: c => c.trail(false) },
    ],
  });
})();

// ======================= MAGE BLOCKS (open hands) =======================
// mirror a pose left<->right
function mirrorPose(p) {
  const q = clone(p), mx = v => [-v[0], v[1], v[2]];
  const mh = h => [-h[0], h[1], h[2], -h[3], h[4], h[5], -h[6], h[7], h[8]];
  if (q.hip) q.hip[0] = -q.hip[0]; if (q.yaw) q.yaw[0] = -q.yaw[0];
  for (const k of ['pel', 'wst', 'chest', 'neck', 'head']) if (q[k]) { q[k][1] = -q[k][1]; q[k][2] = -q[k][2]; }
  const mf = f => [-f[0], f[1], f[2], -f[3], f[4], -f[5]];
  [q.lf, q.rf] = [mf(p.rf), mf(p.lf)]; [q.lh, q.rh] = [mh(p.rh), mh(p.lh)];
  if (p.rp) [q.lp, q.rp] = [mx(p.rp), mx(p.lp)];
  if (p.kp) q.kp = [p.kp[1], p.kp[0]]; if (p.g) q.g = [p.g[1], p.g[0]]; if (p.hs) q.hs = [p.hs[1], p.hs[0]];
  return q;
}
(function () {
  const I = IDLE.none, ARC = '#7fd4ff', VIO = '#b88cff', NOVA = '#c59bff', WHITE = '#ffffff';
  const pose = (o) => Object.assign(clone(I), o);
  const UP = new THREE.Vector3(0, 1, 0);
  const gather = (c, p, col, n, r = 0.35) => { for (let i = 0; i < n; i++) { const d = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rr = rand(r * 0.5, r);
    PFX.emit({ p: p.clone().addScaledVector(d, rr), v: d.multiplyScalar(-rr / 0.16), c: HDR(Math.random() < 0.3 ? WHITE : col, 2.6), life: 0.16, size: rand(0.008, 0.018), type: 1, drag: 0, stretch: 0.03 }); } };

  // ---- Arcane Bolt (right / left) ----
  const boltKeys = (mir) => {
    const M = mir ? mirrorPose : (x => x);
    return [
      K(0, 'io', I),
      K(0.22, 'io', M(pose({ hip: [0, -0.08, -0.05], yaw: [-34], pel: [4, -4, 0], wst: [2, -6, 0], chest: [-2, -16, 2], neck: [0, 8, 0], head: [-2, 30, 0],
        rh: H([-0.26, 0.16, -0.06], D(34, 70), D(34, -18)), lh: H([0.14, 0.3, 0.34], D(34, 16), D(-56, 0)), lf: F(0.12, 0.16, 10), rf: F(-0.16, -0.22, -40), kp: [8, 14],
        rp: [-0.6, -0.6, -0.5], lp: [0.6, -0.5, -0.4], hs: [0, 0], g: [0.25, 0.4] }))),
      K(0.32, 's', M(pose({ hip: [0, -0.1, 0.12], yaw: [-6], pel: [6, 4, 0], wst: [4, 4, 0], chest: [6, 10, -2], neck: [-2, -4, 0], head: [-4, 4, 0],
        rh: H([-0.08, 0.3, 0.5], D(6, 78), D(6, -12)), lh: H([0.28, -0.03, 0.04], D(36, -72), D(-54, 0)), lf: F(0.12, 0.36, 6), rf: F(-0.15, -0.1, -28), kp: [8, 14],
        rp: [-0.7, -0.6, 0], lp: [0.5, -0.3, -0.9], hs: [0, 0], g: [0.25, 0.1] }))),
      K(0.44, 'o3', M(pose({ hip: [0, -0.1, 0.13], yaw: [-4], pel: [6, 4, 0], wst: [4, 4, 0], chest: [4, 8, -2], neck: [-2, -4, 0], head: [-4, 4, 0],
        rh: H([-0.08, 0.3, 0.46], D(6, 74), D(6, -16)), lh: H([0.28, -0.03, 0.04], D(36, -72), D(-54, 0)), lf: F(0.12, 0.36, 6), rf: F(-0.15, -0.1, -28), kp: [8, 14],
        rp: [-0.7, -0.6, 0], lp: [0.5, -0.3, -0.9], hs: [0, 0], g: [0.25, 0.15] }))),
      K(0.98, 'io', place(I, 0, 0.14, 0)),
    ];
  };
  const boltBlock = (id, mir) => block(id, {
    name: mir ? 'Arcane Bolt (L)' : 'Arcane Bolt', tag: mir ? 'left-hand shot' : 'palm shot', cls: 'mage', color: ARC, weapon: 'wand',
    keys: boltKeys(mir), dur: 0.98, hold: 0.22, hit: 0.3, rec: 0.46, chainAt: 0.42, end: [0, 0.14, 0],
    phases: [[0, 0.22, 'Draw'], [0.22, 0.44, 'Cast', 1], [0.44, 0.98, 'Recover']],
    events: [
      { t: 0.02, until: 0.3, fn: c => gather(c, (mir ? c.palm('left') : c.tip()), ARC, Math.max(1, Math.round(2 * c.m)), 0.25 + 0.1 * c.m) },
      { t: 0.31, fn: c => {
        const m = c.m, hand = mir ? c.palm('left') : c.tip(),speed=8+3/(m>0?m:1),fwd=c.aimDir(hand,c.dir(0,0,1),speed),p=hand.clone().addScaledVector(fwd,.12);
        c.shake(0.004); c.stop(0.015);
        ring(p, { r0: 0.04, r1: 0.25 + 0.2 * m, life: 0.22, col: WHITE, k: 3, thick: 0.3, normal: fwd });
        burst(p, Math.round(6 + 8 * m), { col: [HDR(ARC, 3), HDR(WHITE, 3)], speed: [1, 3 + m], life: [0.08, 0.2], size: [0.01, 0.02], type: 1, dir: fwd, spread: 0.7, stretch: 0.04 });
        orb(p, fwd.clone().multiplyScalar(speed), { r: 0.05 + 0.06 * m, col: ARC, life: 0.55 + 0.1 * m, trail: 2 + Math.round(m * 2), wobble: !onCombatQuery && m < 0.8 ? 1.2 : 0,
          onHit: q => { arcaneBlast(q, m, ARC); if (m >= 1.6) magicCircle(q.clone().setY(fxGround + 0.03), UP, { size: 1 + 0.4 * m, col: ARC, life: 0.9, hold: 0.4 }); } });
      } },
    ],
  });
  boltBlock('bolt', false); boltBlock('boltL', true);

  // ---- Thunder Call ----
  const thunderCue=.04,thunderStrike=.42;
  block('thunder', {
    name: 'Thunder Call', tag: 'sky circle · lightning', cls: 'mage', color: VIO, weapon: 'wand',
    keys: [
      K(0, 'io', I),
      K(0.3, 'io', pose({ hip: [0, -0.04, -0.02], yaw: [-20], pel: [-2, -2, 0], wst: [-4, -4, 0], chest: [-8, -8, 0], neck: [-4, 4, 0], head: [-8, 18, 0],
        rh: H([-0.12, 0.66, 0.06], D(20, 82), D(20, -8)), lh: H([0.2, 0.26, 0.4], D(20, -12), D(-70, -10)), lf: F(0.12, 0.18, 8), rf: F(-0.15, -0.2, -30), kp: [8, 12],
        rp: [-0.8, 0.2, -0.3], lp: [0.6, -0.6, -0.3], hs: [0, 0], g: [0.15, 0.3] })),
      K(0.42, 's', pose({ hip: [0, -0.16, 0.1], yaw: [-12], pel: [10, 0, 0], wst: [8, 0, 0], chest: [10, 4, 0], neck: [-4, 0, 0], head: [-6, 10, 0],
        rh: H([-0.06, 0.14, 0.5], D(12, -30), D(192, -60)), lh: H([0.28, -0.03, 0.04], D(36, -72), D(-54, 0)), lf: F(0.12, 0.34, 8), rf: F(-0.15, -0.12, -30), kp: [8, 12],
        rp: [-0.7, -0.4, -0.3], lp: [0.5, -0.3, -0.9], hs: [0, 0], g: [0.2, 0.15] })),
      K(0.58, 'o', pose({ hip: [0, -0.18, 0.11], yaw: [-12], pel: [11, 0, 0], wst: [9, 0, 0], chest: [11, 4, 0], neck: [-4, 0, 0], head: [-6, 10, 0],
        rh: H([-0.06, 0.1, 0.5], D(12, -34), D(192, -56)), lh: H([0.28, -0.03, 0.04], D(36, -72), D(-54, 0)), lf: F(0.12, 0.34, 8), rf: F(-0.15, -0.12, -30), kp: [8, 12],
        rp: [-0.7, -0.4, -0.3], lp: [0.5, -0.3, -0.9], hs: [0, 0], g: [0.2, 0.15] })),
      K(1.3, 'io', place(I, 0, 0.12, 0)),
    ],
    dur: 1.3, hold: 0.3, hit: 0.42, rec: 0.62, chainAt: 0.8, end: [0, 0.12, 0],
    phases: [[0, 0.3, 'Call'], [0.3, 0.6, 'Strike', 1], [0.6, 1.3, 'Recover']],
    events: [
      { t: thunderCue, fn: c => { const m=c.m,tgt=c.groundTarget(c.at(0,.03,2.6+.3*m));
        c.tgt=tgt;c.area={center:tgt,radius:1.2+m};
        if(!c.warnGround(c.area,VIO,thunderCue,thunderStrike))magicCircle(tgt,UP,{size:1+.6*m,col:VIO,life:.48,hold:.24,spin:1.4}); } },
      { t: 0.06, until: thunderStrike, fn: c => { gather(c, c.tip(), VIO, Math.max(1, Math.round(2 * c.m)), 0.3); if (Math.random() < 0.15 * c.m) { const h = c.tip(); lightning(h, h.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(0.1, 0.5), rand(-0.4, 0.4))), { col: VIO, width: 0.02, life: 0.12, branches: 0, rough: 0.4 }); } } },
      { t: thunderStrike, fn: c => {
        const m=c.m,{center:tgt,radius}=c.area,n=1+Math.floor(m);
        c.strikeGround(c.area);
        for (let i = 0; i < n; i++) { const off = i ? new THREE.Vector3(rand(-0.5, 0.5) * m * 0.6, 0, rand(-0.5, 0.5) * m * 0.6) : new THREE.Vector3();
          addFx({ delay: i * 0.07, update() { lightning(tgt.clone().add(off).add(V(0,4.2,0)), tgt.clone().add(off), { col: VIO, width: 0.06 + 0.03 * m, life: 0.35 + 0.1 * m, branches: 2 + Math.round(m * 2) }); return false; } }); }
        c.shake(0.02 + 0.01 * m); c.stop(0.05); c.flash(0.25, '#e8dcff'); SCREEN.aber = 0.006 * m;
        flashLight(tgt.clone().add(V(0,1.2,0)), VIO, 16 + 10 * m, 0.6, 10); c.rune(0.25 + 0.2 * m, VIO);
        groundDecal(tgt, 1.6 + 1.2 * m, { kind: 'crack', hot: VIO, cool: '#231c2e', life: 1.05, k: 2.2 });
        ring(tgt.clone().add(V(0,.05,0)), { r0: 0.1, r1: radius, life: 0.26, col: VIO, k: 3, thick: 0.2 });
        pillar(tgt, { h: 4.2, r: 0.18 + 0.1 * m, col: VIO, k: 3, life: 0.4 });
        burst(tgt.clone().add(V(0,.1,0)), Math.round(20 + 20 * m), { col: [HDR(VIO, 3), HDR(WHITE, 3)], speed: [2, 4 + 3 * m], life: [0.15, 0.5], size: [0.012, 0.03], type: 1, dir: UP, spread: 1.4, grav: 6, drag: 1, stretch: 0.06 });
        dustRing(tgt, Math.round(10 + 8 * m), 0.4, 2 + m, '#6f6a80', 0.28);
      } },
      { t: 0.5, until: 1.0, fn: c => { if (Math.random() < 0.12 * c.m && c.tgt) { const a = c.tgt.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0.05, rand(-0.6, 0.6))); lightning(a, a.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(0.1, 0.4), rand(-0.4, 0.4))), { col: VIO, width: 0.02, life: 0.1, branches: 0 }); } } },
    ],
  });

  // ---- Arcane Nova ----
  block('nova', {
    name: 'Arcane Nova', tag: 'ground circle · blast', cls: 'mage', color: NOVA, weapon: 'wand',
    keys: [
      K(0, 'io', I),
      K(0.28, 'io', pose({ hip: [0, -0.1, 0], yaw: [-6], pel: [2, 0, 0], wst: [2, 0, 0], chest: [4, 0, 0], neck: [-2, 0, 0], head: [-8, 6, 0],
        rh: H([-0.08, 0.24, 0.24], D(0, 30), D(90, 0)), lh: H([0.08, 0.24, 0.24], D(0, 30), D(-90, 0)), lf: F(0.14, 0.1, 10), rf: F(-0.14, -0.08, -16), kp: [10, 10],
        rp: [-0.8, -0.5, -0.2], lp: [0.8, -0.5, -0.2], hs: [0, 0], g: [0.4, 0.4] })),
      K(0.4, 's', pose({ hip: [0, -0.34, 0.06], yaw: [-4], pel: [18, 0, 0], wst: [12, 0, 0], chest: [14, 0, 0], neck: [-10, 0, 0], head: [-12, 0, 0],
        rh: H([-0.22, -0.08, 0.36], D(-20, -50), D(160, -40)), lh: H([0.22, -0.08, 0.36], D(20, -50), D(-160, -40)), lf: F(0.21, 0.2, 16), rf: F(-0.21, -0.1, -20), kp: [16, 16],
        rp: [-0.9, 0, -0.2], lp: [0.9, 0, -0.2], hs: [0, 0], g: [0.1, 0.1] })),
      K(0.62, 'o', pose({ hip: [0, -0.36, 0.06], yaw: [-4], pel: [19, 0, 0], wst: [13, 0, 0], chest: [15, 0, 0], neck: [-10, 0, 0], head: [-12, 0, 0],
        rh: H([-0.23, -0.1, 0.36], D(-22, -52), D(158, -38)), lh: H([0.23, -0.1, 0.36], D(22, -52), D(-158, -38)), lf: F(0.21, 0.2, 16), rf: F(-0.21, -0.1, -20), kp: [16, 16],
        rp: [-0.9, 0, -0.2], lp: [0.9, 0, -0.2], hs: [0, 0], g: [0.1, 0.1] })),
      K(1.05, 'io', pose({ hip: [0, -0.16, 0.04], yaw: [-6], pel: [6, 0, 0], wst: [4, 0, 0], chest: [4, 0, 0], head: [-4, 6, 0], lf: F(0.18, 0.16, 12), rf: F(-0.17, -0.1, -18) })),
      K(1.45, 'io', place(I, 0, 0.04, 0)),
    ],
    dur: 1.45, hold: 0.28, hit: 0.4, rec: 0.66, chainAt: 0.9, end: [0, 0.04, 0],
    phases: [[0, 0.28, 'Gather'], [0.28, 0.62, 'Release', 1], [0.62, 1.45, 'Recover']],
    events: [
      { t: 0.02, until: 0.4, fn: c => { const a = c.tip(), b = c.palm('left'), mid = a.add(b).multiplyScalar(0.5); gather(c, mid, NOVA, Math.max(1, Math.round(3 * c.m)), 0.4); } },
      { t: 0.41, fn: c => {
        const m = c.m, f = c.at(0, 0.03, 0.1);
        onCombatQuery?.({kind:'area',origin:f.clone().add(V(0,.8,0)),radius:1.6+1.4*m});
        magicCircle(f, UP, { size: 1.6 + 1.1 * m, col: NOVA, life: 1.4, hold: 0.6, spin: 2 });
        ring(f, { r0: 0.2, r1: 1.6 + 1.4 * m, life: 0.55, col: WHITE, k: 2.6, thick: 0.18 });
        ring(f.clone().setY(fxGround + 0.06), { r0: 0.4, r1: 2.6 + 1.8 * m, life: 0.9, col: NOVA, k: 1.8, thick: 0.08, delay: 0.05 });
        pillar(f, { h: 2.2 + 1.6 * m, r: 0.5 + 0.25 * m, col: NOVA, k: 2.6, life: 0.55 });
        helix(f, UP, { len: 1.6 + 1.2 * m, radius: 0.5 + 0.2 * m, turns: 1.6, strands: 3, col: NOVA, k: 3, life: 0.6, width: 0.04, speed: 0.8 });
        burst(f.clone().setY(fxGround + 0.2), Math.round(24 + 26 * m), { col: [HDR(NOVA, 3), HDR(WHITE, 3)], speed: [2, 3 + 3 * m], life: [0.2, 0.6], size: [0.012, 0.03], type: 1, dir: UP, spread: 1.6, flat: 0.4, drag: 1.5, stretch: 0.05 });
        dustRing(f, Math.round(14 + 10 * m), 0.4, 2.4 + m, '#6f6a80', 0.3);
        c.shake(0.02 + 0.008 * m); c.stop(0.05); c.flash(0.2, '#efe2ff'); flashLight(f.clone().setY(fxGround + 0.6), NOVA, 14 + 8 * m, 0.6, 9); c.rune(0.4 + 0.25 * m, NOVA); c.charGlow(NOVA, 0.4, 0.6);
      } },
      { t: 0.45, until: 1.1, fn: c => { if (Math.random() < 0.5) { const a = rand(0, 6.28), r = rand(0.3, 1.2 + 0.4 * c.m), p = c.at(Math.cos(a) * r, 0.05, Math.sin(a) * r);
        PFX.emit({ p, v: new THREE.Vector3(0, rand(0.6, 1.8), 0), c: HDR(NOVA, 2), life: rand(0.5, 0.9), size: rand(0.01, 0.02), type: 1, drag: 0.4, stretch: 0.06 }); } } },
    ],
  });
})();

// ======================= MAGE WAND RETARGET =======================
// mage blocks were authored as open-palm casts; the right hand now grips a wand.
// map each authored right-hand palm pose to a wand grip (a = wand axis, b = thumb side, kept "up").
(function () {
  const up = (a) => { const v = new THREE.Vector3(a[0], a[1], a[2]).normalize(); let u = new THREE.Vector3(0, 1, 0).addScaledVector(v, -v.y);
    if (u.lengthSq() < 1e-4) u.set(0, 0, -1).addScaledVector(v, v.z); u.normalize(); return [u.x, u.y, u.z]; };
  const key = h => h.slice(0, 6).map(v => v.toFixed(3)).join(',');
  // upright-staff casting (Mabinogi / Genshin feel): rod stays near vertical, crystal leans toward the target
  const S = (p, yaw, pitch, rp) => ({ h: [p[0], p[1], p[2], ...D(yaw, pitch), ...D(yaw, pitch - 90)], rp });
  const MAP = new Map([
    [H([-0.27, 0.04, 0.12], D(-15, -55), D(60, -10)), S([-0.24, 0.02, 0.16], -6, 82, [-0.4, -0.8, -0.4])],      // idle: rod upright at the side
    [H([-0.26, 0.16, -0.06], D(34, 70), D(34, -18)), S([-0.24, 0.22, 0.1], 8, 80, [-0.6, -0.7, -0.3])],        // bolt: lift the rod
    [H([-0.08, 0.3, 0.5], D(6, 78), D(6, -12)), S([-0.16, 0.3, 0.4], 6, 58, [-0.8, -0.5, -0.2])],               // bolt: crystal tips toward target
    [H([-0.08, 0.3, 0.46], D(6, 74), D(6, -16)), S([-0.16, 0.28, 0.38], 6, 62, [-0.8, -0.5, -0.2])],
    [H([-0.12, 0.66, 0.06], D(20, 82), D(20, -8)), S([-0.14, 0.56, 0.14], 6, 88, [-0.9, 0.0, -0.3])],         // thunder: rod held high
    [H([-0.06, 0.14, 0.5], D(12, -30), D(192, -60)), S([-0.14, 0.26, 0.42], 8, 40, [-0.8, -0.5, -0.2])],      // thunder: swing crystal down at the strike
    [H([-0.06, 0.1, 0.5], D(12, -34), D(192, -56)), S([-0.14, 0.24, 0.42], 8, 38, [-0.8, -0.5, -0.2])],
    [H([-0.08, 0.24, 0.24], D(0, 30), D(90, 0)), S([-0.1, 0.24, 0.3], 0, 86, [-0.7, -0.7, -0.2])],           // nova: rod upright before the chest
    [H([-0.22, -0.08, 0.36], D(-20, -50), D(160, -40)), S([-0.14, 0.06, 0.36], 0, 84, [-0.6, -0.8, -0.3])],  // nova: plant the rod
    [H([-0.23, -0.1, 0.36], D(-22, -52), D(158, -38)), S([-0.14, 0.04, 0.36], 0, 84, [-0.6, -0.8, -0.3])],
  ].map(([a, b]) => [key(a), b]));
  const CARRY = S([-0.26, 0.08, 0.1], -6, 84, [-0.5, -0.8, -0.3]); // off-hand casts: rod held upright at the side
  const fix = (k) => { if (!k.rh) return; const m = MAP.get(key(k.rh)) || CARRY; k.rh = m.h.slice(); k.rp = m.rp.slice(); if (k.g) k.g = [k.g[0], GRIP]; else k.g = [0.18, GRIP]; };
  IDLE.wand = clone(IDLE.none); fix(IDLE.wand);
  IDLE.wand.lh = H([0.27, -0.02, 0.08], D(30, -72), D(-60, 0)); IDLE.wand.lp = [0.5, -0.3, -0.85]; IDLE.wand.hs = [0, 0]; IDLE.wand.g = [0.3, GRIP];
  for (const id in MOVES) if (MOVES[id].weapon === 'wand') for (const k of MOVES[id].keys) if (k.lh && k.lh[0] === 0.25 && k.lh[1] === 0.08) { k.lh = IDLE.wand.lh.slice(); k.lp = IDLE.wand.lp.slice(); if (k.hs) k.hs = [0, k.hs[1]]; }
  MODES.wand = ['palm', 'grip']; L2OFF.wand = 0;
  for (const id in MOVES) if (MOVES[id].weapon === 'wand') MOVES[id].keys.forEach(fix);
})();

// ======================= ARCHER (bow in the left hand) =======================
(function () {
  const GOLD = '#ffd36e', LEAF = '#9ff0b4', WHITE = '#ffffff', SKY = '#bfe6ff';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // both hands from a grip point and a draw-anchor point (body frame); cant tilts the bow top toward the archer's head
  function aim(grip, anchor, cant = 10) {
    const f = V(grip[0] - anchor[0], grip[1] - anchor[1], grip[2] - anchor[2]).normalize();
    const a = V(0, 1, 0).addScaledVector(f, -f.y).normalize();
    const side = V().crossVectors(f, a).normalize(); a.applyAxisAngle(f, -cant * DEG);
    const pn = a.clone().multiplyScalar(-0.75).addScaledVector(side, 0.65).normalize();
    return { lh: [...grip, a.x, a.y, a.z, f.x, f.y, f.z], rh: [...anchor, f.x, f.y, f.z, pn.x, pn.y, pn.z] };
  }
  IDLE.bow = {
    hip: [0, -0.05, 0], yaw: [-16], pel: [3, 0, -1], wst: [2, 0, 0], chest: [2, -2, 0], neck: [-2, 4, 0], head: [-2, 12, 0],
    lf: F(0.12, 0.1, 4), rf: F(-0.13, -0.08, -28), kp: [8, 12],
    lh: [0.25, 0.02, 0.12, ...D(12, 82), ...D(12, -8)], rh: H([-0.27, -0.02, 0.08], D(-30, -72), D(60, 0)),
    lp: [0.6, -0.7, -0.3], rp: [-0.5, -0.3, -0.85], g: [GRIP, 0.3], hs: [0, 0], l2: [0], fs: [0],
  };
  MODES.bow = ['grip', 'palm']; L2OFF.bow = 0;
  const I = IDLE.bow, pose = (o) => Object.assign(clone(I), o);
  // side-on shooting stance (target = body +x when yaw is -80)
  const stance = (o, a) => pose(Object.assign({ hip: [0, -0.07, 0], yaw: [-80], pel: [4, 2, 0], wst: [2, 4, 0], chest: [-2, 8, 0], neck: [0, 8, 0], head: [-3, 64, 0],
    lf: F(0.05, 0.22, -52), rf: F(-0.07, -0.18, -88), kp: [10, 16], lp: [0.2, -0.9, -0.4], rp: [-0.9, 0.3, -0.2], g: [GRIP, 0.62] }, a, o));
  const FULL = aim([0.5, 0.34, 0.08], [-0.07, 0.42, 0.05]);
  const NOCK = aim([0.38, 0.2, 0.22], [0.16, 0.26, 0.17], 4);
  const LOOSE = { rh: H([-0.22, 0.46, -0.06], D(-100, 12), D(-10, 0)), g: [GRIP, 0.08], rp: [-0.9, 0.4, -0.3] };

  // ---- arrow projectile ----
  const STREAK = new THREE.CylinderGeometry(0.0, 1, 1, 6, 1, true); STREAK.rotateX(-Math.PI / 2); STREAK.translate(0, 0, -0.5); STREAK.userData.keep = true; shared.push(STREAK);
  const HEADMAT = new THREE.MeshLambertMaterial({ color: new THREE.Color('#e9eef5'), emissive: new THREE.Color('#ffd36e'), emissiveIntensity: 0.5 });
  HEADMAT.userData.keep = true; shared.push(HEADMAT);
  function fireArrow(pos, dir, o) {
    o = Object.assign({ speed: 26, col: GOLD, s: 1, life: 0.6, grav: 0, glow: 2.6, trail: 1.2, ground: true, onHit: null, spark: 0.6 }, o);
    const g = new THREE.Group(); g.name='gesture-released-arrow';g.position.copy(pos);
    const plain=isNeutralEffect();const ar = makeArrowMesh(HEADMAT, null); ar.scale.setScalar(plain?1:o.s); g.add(ar);
    const sm = new THREE.MeshBasicMaterial({ color: HDR(o.col, o.glow), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const st = new THREE.Mesh(STREAK, sm); st.scale.set(0.012 * o.s, 0.012 * o.s, 0.001); st.renderOrder = 11;st.visible=!plain; g.add(st); let dist = 0;
    const v = dir.clone().normalize().multiplyScalar(o.speed), q = V(0, 0, 1);
    let stuck = -1;const query=o.combatQuery===false?null:o.combatQuery??onCombatQuery;query?.({kind:'release'});
    addFx({ mesh: g, update(t, dt) {
      if (stuck >= 0) { stuck += dt; sm.opacity = Math.max(0.9 - stuck * 4, 0); return stuck < 0.9; }
      const from=g.position.clone();v.y -= o.grav * dt; g.position.addScaledVector(v, dt);
      const impact=query?.({kind:'segment',from,to:g.position.clone(),radius:.06});if(impact){g.position.copy(impact.point);o.onHit?.(g.position.clone());return false;} dist += v.length() * dt; st.scale.z = Math.max(Math.min(o.trail * o.s, dist * 0.8), 0.001); g.quaternion.setFromUnitVectors(q, v.clone().normalize());
      if (!plain&&Math.random() < o.spark) PFX.emit({ p: g.position.clone(), v: v.clone().multiplyScalar(-0.04).add(V(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3))), c: HDR(Math.random() < 0.3 ? WHITE : o.col, 2.4), life: rand(0.15, 0.35), size: rand(0.008, 0.016) * o.s, type: 1, drag: 2, stretch: 0.03 });
      const floor=o.floorY??fxGround;
      if (o.ground && g.position.y < floor + 0.03 && v.y < 0) {
        const p = g.position.clone().setY(floor + 0.02); stuck = 0; g.position.y = floor + 0.03 + 0.25 * o.s * Math.max(-v.clone().normalize().y, 0) * 0.2;
        ring(p.clone().setY(floor + 0.03), { r0: 0.04, r1: 0.45 * o.s, life: 0.35, col: o.col, k: 2.4, thick: 0.25 });
        burst(p.clone().setY(floor + 0.05), Math.round(8 * o.s), { col: [HDR(o.col, 2.6), HDR(WHITE, 2.6)], speed: [1, 3], life: [0.15, 0.35], size: [0.01, 0.02], type: 1, dir: V(0, 1, 0), spread: 0.9, grav: 4, stretch: 0.04 });
        dustRing(p, 3, 0.1, 0.8, '#8a8790', 0.12);
        if (o.onHit) o.onHit(p); return true;
      }
      if (t > o.life) { sm.opacity *= 0.7; ar.visible = false; return sm.opacity > 0.02; }
      return true; } });
  }
  // release: snap the string, spawn the arrow along the body's forward with the pitch the bow actually has
  function loose(c, o = {}) {
    const W = c.W(); if (!W || W.kind !== 'bow') return null;
    const p = V(), d = V(); W.arrowWorld(p, d);
    const fwd = c.dir(0, 0, 1), pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
    const dir = fwd.multiplyScalar(Math.cos(pitch)).add(V(0, Math.sin(pitch), 0)).normalize();
    W.nock = false; W.drawT = 0; W.draw = 0; W.twang = 0.22;
    const g = scene.worldToLocal(V(0, 0, 0.05).applyMatrix4(W.group.matrixWorld));
    const heading=o.aim===false?dir:c.aimDir(g,dir,o.speed??25,o.grav??0);
    fireArrow(g, heading, o);
    return { p: g, dir:heading };
  }
  const nock = (c, d) => { const W = c.W(); if (W && W.kind === 'bow') { W.nock = true; W.drawT = d; } };
  const pull = (c, d) => { const W = c.W(); if (W && W.kind === 'bow') W.drawT = d; };
  const muzzle = (c, r, col, m) => { ring(r.p.clone().addScaledVector(r.dir, 0.35), { r0: 0.04, r1: 0.18 + 0.1 * m, life: 0.2, col, k: 1.8, thick: 0.3, normal: r.dir });
    burst(r.p, Math.round(6 + 8 * m), { col: [HDR(col, 3), HDR(WHITE, 3)], speed: [1.5, 4], life: [0.1, 0.25], size: [0.01, 0.02], type: 1, dir: r.dir, spread: 0.5, stretch: 0.05 }); };

  // ---------------- Quick Shot ----------------
  block('shot', {
    name: 'Quick Shot', tag: 'nock · draw · loose', cls: 'bow', color: GOLD, weapon: 'bow',
    keys: [
      K(0, 'io', I),
      K(0.12, 'io', stance({ yaw: [-64], head: [-3, 50, 0] }, NOCK)),
      K(0.24, 'o', stance({}, FULL)),
      K(0.3, 's', stance({ chest: [-3, 6, 0] }, Object.assign({ lh: FULL.lh }, LOOSE))),
      K(0.44, 'o', stance({ chest: [-2, 6, 0], hip: [0, -0.06, -0.02] }, Object.assign({ lh: aim([0.48, 0.32, 0.1], [0, 0.4, 0.05]).lh }, LOOSE))),
      K(0.8, 'io', I),
    ],
    dur: 0.8, hold: 0.24, hit: 0.27, rec: 0.44, chainAt: 0.4, end: [0, 0, 0],
    phases: [[0, 0.12, 'Nock'], [0.12, 0.24, 'Draw'], [0.24, 0.44, 'Loose', 1], [0.44, 0.8, 'Recover']],
    events: [
      { t: 0.0, fn: c => { nock(c, 0.35); c.glow(0.4 + 0.3 * c.m); } },
      { t: 0.13, fn: c => pull(c, 1) },
      { t: 0.27, fn: c => { const m = c.m, r = loose(c, { s: 0.85 + 0.35 * m, glow: 2 + m, trail: 0.8 + 0.8 * m, speed: 24 + 6 * m, life: 0.55 });
        if (!r) return; muzzle(c, r, GOLD, m); c.shake(0.004 + 0.004 * m); flashLight(r.p.clone().addScaledVector(r.dir, 0.8), GOLD, 1.5 + 1.5 * m, 0.18);
        if (m >= 1.6) helix(r.p, r.dir, { len: 1.6 + m, radius: 0.1, turns: 2, strands: 2, col: GOLD, k: 2.6, life: 0.35, width: 0.02 }); } },
    ],
  });

  // ---------------- Piercing Shot (charged) ----------------
  const RAISE = aim([0.34, 0.66, 0.16], [0.02, 0.56, 0.1], 6);
  const BIG = aim([0.52, 0.3, 0.08], [-0.1, 0.4, 0.04], 14);
  block('pierce', {
    name: 'Piercing Shot', tag: 'raise · full draw · beam arrow', cls: 'bow', color: SKY, weapon: 'bow',
    keys: [
      K(0, 'io', I),
      K(0.22, 'io', stance({ hip: [0, -0.02, -0.04], yaw: [-70], pel: [-4, 2, 0], wst: [-6, 4, 0], chest: [-12, 6, 0], head: [-10, 56, 0] }, RAISE)),
      K(0.42, 'io', stance({ hip: [0, -0.16, -0.02], pel: [8, 2, 0], wst: [4, 4, 0], chest: [0, 8, 0], kp: [14, 20], lf: F(0.06, 0.3, -48), rf: F(-0.08, -0.24, -88) }, BIG)),
      K(0.47, 's', stance({ hip: [0, -0.15, -0.16], pel: [2, 2, 0], chest: [-6, 6, 0], lf: F(0.06, 0.16, -48), rf: F(-0.08, -0.36, -88) }, Object.assign({ lh: BIG.lh }, LOOSE))),
      K(0.62, 'o', stance({ hip: [0, -0.13, -0.3], pel: [0, 2, 0], chest: [-8, 6, 0], lf: F(0.06, -0.02, -48), rf: F(-0.08, -0.5, -88) }, Object.assign({ lh: aim([0.48, 0.36, 0.1], [0, 0.42, 0.05]).lh }, LOOSE))),
      K(1.2, 'io', place(I, 0, -0.32, 0)),
    ],
    dur: 1.2, hold: 0.42, hit: 0.45, rec: 0.62, chainAt: 0.8, end: [0, -0.32, 0],
    phases: [[0, 0.22, 'Raise'], [0.22, 0.42, 'Draw'], [0.42, 0.62, 'Pierce', 1], [0.62, 1.2, 'Recover']],
    events: [
      { t: 0.0, fn: c => { nock(c, 0.5); } },
      { t: 0.2, fn: c => { pull(c, 1); c.glow(1 + 0.4 * c.m); } },
      { t: 0.22, until: 0.44, fn: c => { const W = c.W(); if (!W || !W.nock) return; const p = V(), d = V(); W.arrowWorld(p, d); const tip = p.clone().addScaledVector(d, 0.7);
        for (let i = 0; i < 2; i++) { const r = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.2, 0.4)); PFX.emit({ p: tip.clone().add(r), v: r.multiplyScalar(-1 / 0.16), c: HDR(Math.random() < 0.3 ? WHITE : SKY, 2.6), life: 0.16, size: rand(0.008, 0.016), type: 1, drag: 0, stretch: 0.03 }); } } },
      { t: 0.45, fn: c => { const m = c.m, r = loose(c, { s: 1.3 + 0.5 * m, col: SKY, glow: 3 + m, trail: 2.4 + 1.2 * m, speed: 40, life: 0.5, spark: 1 });
        if (!r) return; muzzle(c, r, SKY, 1 + m);
        cone(r.p.clone().addScaledVector(r.dir, -0.1), r.dir, { len: 2.4 + 1.6 * m, r: 0.22 + 0.1 * m, col: SKY, k: 2.6, life: 0.36 });
        helix(r.p, r.dir, { len: 3 + 2.4 * m, radius: 0.14 + 0.05 * m, turns: 3, strands: 3, col: SKY, k: 3, life: 0.45, width: 0.026 });
        for (let i = 0; i < 3; i++) ring(r.p.clone().addScaledVector(r.dir, 0.8 + i * (1 + 0.5 * m)), { r0: 0.05, r1: 0.35 + 0.2 * m, life: 0.35, col: i ? SKY : WHITE, k: 2.6, thick: 0.18, normal: r.dir, delay: i * 0.04 });
        c.shake(0.012 + 0.008 * m, r.dir.clone().multiplyScalar(-0.03)); c.stop(0.04 + 0.02 * m); flashLight(r.p.clone().addScaledVector(r.dir, 1.2), SKY, 4 + 3 * m, 0.3); c.flash(0.12, SKY);
        dustRing(c.at(0, 0, -0.2), Math.round(6 + 4 * m), 0.2, 1.4, '#8a8790', 0.2); } },
    ],
  });

  // ---------------- Backstep Shot ----------------
  const AIR = aim([0.48, 0.3, 0.08], [-0.06, 0.42, 0.05], 18);
  block('backstep', {
    name: 'Backstep Shot', tag: 'hop back · loose midair', cls: 'bow', color: LEAF, weapon: 'bow',
    keys: [
      K(0, 'io', I),
      K(0.12, 'io', stance({ hip: [0, -0.18, 0.02], yaw: [-60], pel: [12, 0, 0], wst: [6, 2, 0], chest: [4, 4, 0], head: [-6, 48, 0], kp: [14, 20] }, NOCK)),
      K(0.28, 'o', stance({ hip: [0, 0.2, -0.5], yaw: [-78], pel: [-8, 2, 0], wst: [-6, 4, 0], chest: [-8, 8, 0], head: [-6, 62, 0],
        lf: F(0.08, 0.1, 10, 0.18, 10), rf: F(-0.08, -0.12, -6, 0.3, 30), fs: [1], kp: [12, 16] }, AIR)),
      K(0.36, 's', stance({ hip: [0, 0.24, -0.68], yaw: [-80], pel: [-10, 2, 0], wst: [-6, 4, 0], chest: [-10, 6, 0], head: [-6, 62, 0],
        lf: F(0.08, 0.12, 10, 0.2, 10), rf: F(-0.08, -0.1, -6, 0.34, 30), fs: [1], kp: [12, 16] }, Object.assign({ lh: AIR.lh }, LOOSE))),
      K(0.56, 'i', stance({ hip: [0, -0.2, -0.92], yaw: [-72], pel: [12, 2, 0], wst: [6, 4, 0], chest: [4, 6, 0], head: [-6, 54, 0],
        lf: F(0.06, -0.72, -46), rf: F(-0.08, -1.08, -86), fs: [0], kp: [14, 22] }, Object.assign({ lh: aim([0.44, 0.24, 0.12], [0.05, 0.36, 0.06]).lh }, LOOSE))),
      K(1.0, 'io', place(I, 0, -0.92, 0)),
    ],
    dur: 1.0, hold: 0.12, hit: 0.34, rec: 0.56, chainAt: 0.66, end: [0, -0.92, 0],
    phases: [[0, 0.12, 'Crouch'], [0.12, 0.34, 'Hop'], [0.34, 0.56, 'Loose', 1], [0.56, 1.0, 'Land']],
    events: [
      { t: 0.0, fn: c => nock(c, 0.4) },
      { t: 0.14, fn: c => { pull(c, 1); dustRing(c.at(0, 0, 0), Math.round(5 + 3 * c.m), 0.2, 1.4, '#8a8790', 0.2); c.ghost(LEAF, 0.3, 1.2); } },
      { t: 0.24, fn: c => c.ghost(LEAF, 0.3, 1.3) },
      { t: 0.35, fn: c => { const m = c.m, r = loose(c, { s: 0.9 + 0.35 * m, col: LEAF, glow: 2.2 + m, trail: 1 + m, speed: 28, life: 0.55 });
        if (!r) return; muzzle(c, r, LEAF, m); c.shake(0.006 + 0.004 * m); flashLight(r.p.clone().addScaledVector(r.dir, 0.8), LEAF, 2 + 2 * m, 0.2);
        if (m >= 1.2) { const s = c.dir(1, 0, 0); for (const k of [-1, 1]) fireArrow(r.p, r.dir.clone().addScaledVector(s, 0.12 * k).normalize(), { s: 0.7 + 0.2 * m, col: LEAF, glow: 2, trail: 0.9, speed: 26, life: 0.5 }); } } },
      { t: 0.56, fn: c => { dustRing(c.at(0, 0, -0.9), Math.round(8 + 4 * c.m), 0.3, 1.8, '#8a8790', 0.24); c.shake(0.006); } },
    ],
  });

  // ---------------- Arrow Rain ----------------
  const UPA = aim([0.4, 0.62, 0.1], [0.02, 0.32, 0.04], 6);
  block('rain', {
    name: 'Starfall Volley', tag: 'leap · loose skyward · rain', cls: 'bow', color: GOLD, weapon: 'bow',
    keys: [
      K(0, 'io', I),
      K(0.16, 'io', stance({ hip: [0, -0.22, 0], yaw: [-66], pel: [14, 0, 0], wst: [6, 2, 0], chest: [4, 4, 0], head: [-6, 50, 0], kp: [14, 22] }, NOCK)),
      K(0.34, 'o', stance({ hip: [0, 0.42, 0.1], yaw: [-76], pel: [-10, 2, 0], wst: [-10, 4, 0], chest: [-18, 6, 0], neck: [-8, 6, 0], head: [-16, 58, 0],
        lf: F(0.08, 0.16, 6, 0.24, 20), rf: F(-0.08, 0.0, -8, 0.36, 40), fs: [1], kp: [12, 18] }, UPA)),
      K(0.4, 's', stance({ hip: [0, 0.46, 0.1], yaw: [-76], pel: [-12, 2, 0], wst: [-10, 4, 0], chest: [-20, 6, 0], neck: [-8, 6, 0], head: [-16, 58, 0],
        lf: F(0.08, 0.16, 6, 0.26, 20), rf: F(-0.08, 0.0, -8, 0.38, 40), fs: [1], kp: [12, 18] }, Object.assign({ lh: UPA.lh }, LOOSE, { rh: H([-0.2, 0.3, -0.08], D(-110, -20), D(-20, 0)) }))),
      K(0.66, 'i', stance({ hip: [0, -0.24, 0.12], yaw: [-70], pel: [14, 2, 0], wst: [6, 4, 0], chest: [4, 6, 0], head: [-6, 56, 0],
        lf: F(0.06, 0.34, -50), rf: F(-0.08, -0.06, -88), fs: [0], kp: [14, 22] }, Object.assign({ lh: aim([0.42, 0.18, 0.14], [0.05, 0.3, 0.06]).lh }, LOOSE))),
      K(1.4, 'io', place(I, 0, 0.12, 0)),
    ],
    dur: 1.4, hold: 0.34, hit: 0.38, rec: 0.66, chainAt: 1.0, end: [0, 0.12, 0],
    phases: [[0, 0.16, 'Crouch'], [0.16, 0.38, 'Leap'], [0.38, 0.66, 'Volley', 1], [0.66, 1.4, 'Rain']],
    events: [
      { t: 0.0, fn: c => nock(c, 0.4) },
      { t: 0.18, fn: c => { pull(c, 1); dustRing(c.at(0, 0, 0), Math.round(8 + 4 * c.m), 0.3, 1.8, '#8a8790', 0.24); c.glow(1); } },
      { t: 0.39, fn: c => {
        const m = c.m, r = loose(c, { s: 1.1 + 0.3 * m, glow: 3, trail: 1.8, speed: 30, life: 0.3, ground: false,aim:false,combatQuery:false });
        if (!r) return; muzzle(c, r, GOLD, 1 + m); c.shake(0.008); flashLight(r.p.clone().addScaledVector(r.dir, 0.8), GOLD, 3, 0.25);
        const ctr=c.groundTarget(c.at(0,0,3.6+.4*m)),R=1+.4*m,n=Math.round((10+12*m)*FXQ.q);
        const sky=c.dir(-.25,1,-.55),combatQuery=onCombatQuery;
        const impactDelay=.78,fallSpeed=22;
        combatQuery?.({kind:'release'});
        addFx({delay:.25,update(){
          magicCircle(ctr,Y_AXIS,{size:2*R,col:GOLD,k:2.2,life:impactDelay-.25,hold:.25,spin:.6});
          return false;
        }});
        // The descending arrows arrive with the shared area contact. Embedded
        // arrows can remain as impact feedback after the danger has passed.
        for(let i=0;i<n;i++){
          const a=rand(0,6.28),rr=R*Math.sqrt(Math.random()),hit=ctr.clone().add(V(Math.cos(a)*rr,0,Math.sin(a)*rr));
          const distance=7-rr,fallTime=distance/fallSpeed;
          const from=hit.clone().addScaledVector(sky,distance),dir=hit.clone().sub(from).normalize();
          addFx({delay:impactDelay-fallTime,update(){
            fireArrow(from,dir,{s:.9+.2*m,glow:2.6,trail:1.4,speed:fallSpeed,life:fallTime,floorY:ctr.y,spark:.4,combatQuery:false});
            return false;
          }});
        }
        addFx({delay:impactDelay,update(){
          combatQuery?.({kind:'area',origin:ctr.clone().add(V(0,.8,0)),radius:R});
          ring(ctr.clone().add(V(0,.04,0)),{r0:.2,r1:R,life:.6,col:GOLD,k:2.4,thick:.12});
          flashLight(ctr.clone().add(V(0,.8,0)),GOLD,10+6*m,.5,8);addShake(.01+.006*m);
          if(m>=1.6)pillar(ctr,{h:3,r:R*.5,col:GOLD,k:2.4,life:.5});
          return false;
        }});
      } },
      { t: 0.66, fn: c => { dustRing(c.at(0, 0, 0.12), Math.round(8 + 4 * c.m), 0.3, 2, '#8a8790', 0.26); c.shake(0.008); } },
    ],
  });
})();

const REACT = {};
(function () {
  const W8 = '#ffffff', SPARK = '#ffe2b8', BLAST = '#ff9a4a', STAR = '#ffe27a';
  const hand = (p, dx, dy, dz) => { if (!p) return p; const q = p.slice(); q[0] += dx; q[1] += dy; q[2] += dz; return q; };
  function R(I, o, hd) { const p = Object.assign(clone(I), o); if (hd) { p.rh = hand(p.rh, ...hd); if (!(p.l2 && p.l2[0] > 0.5)) p.lh = hand(p.lh, hd[0] * -1 * 0 + hd[0], hd[1], hd[2]); } return p; }
  // direction table: which way the upper body is knocked (pitch, twist, side-bend) and which foot gives
  const DIRS = {
    front: { p: -1, y: 0, r: 0, dz: -1, dx: 0 }, back: { p: 1, y: 0, r: 0, dz: 1, dx: 0 },
    left: { p: -0.3, y: -1, r: -1, dz: 0, dx: -1 }, right: { p: -0.3, y: 1, r: 1, dz: 0, dx: 1 },
  };
  function build(w, type, dn) {
    const I = IDLE[w], d = DIRS[dn], y0 = I.yaw[0];
    const add = (base, k) => base.map((v, i) => v + (k[i] || 0));
    const tilt = (s) => ({ pel: add(I.pel, [3 * s * d.p, 4 * s * d.y, 0]), wst: add(I.wst, [6 * s * d.p, 6 * s * d.y, 4 * s * d.r]), chest: add(I.chest, [10 * s * d.p, 10 * s * d.y, 6 * s * d.r]),
      neck: add(I.neck, [6 * s * d.p, 6 * s * d.y, 3 * s * d.r]), head: add(I.head, [12 * s * d.p, 10 * s * d.y, 8 * s * d.r]) });
    const hip = (x, y, z) => [I.hip[0] + x, I.hip[1] + y, I.hip[2] + z];
    const lf = (dx, dz, lift = 0) => F(I.lf[0] + dx, I.lf[2] + dz, I.lf[3], lift), rf = (dx, dz, lift = 0) => F(I.rf[0] + dx, I.rf[2] + dz, I.rf[3], lift);
    const sh = (dx, dz) => [0.06 * d.dx * dx, 0, 0.06 * d.dz * dz];
    let keys, dur, end = [0, 0, 0], events = [], name, phases;
    if (type === 'hit') {
      dur = 0.62; name = 'Flinch';
      keys = [K(0, 'io', I),
        K(0.07, 'o3', R(I, Object.assign({ hip: hip(0.03 * d.dx, -0.03, 0.05 * d.dz) }, tilt(1)), [0.02 * d.dx, 0.03, 0.04 * d.dz])),
        K(0.24, 'io', R(I, Object.assign({ hip: hip(0.02 * d.dx, -0.04, 0.03 * d.dz) }, tilt(0.45)), [0.01 * d.dx, 0.0, 0.02 * d.dz])),
        K(0.62, 'io', I)];
      phases = [[0, 0.07, 'Hit', 1], [0.07, 0.62, 'Recover']];
      events = [{ t: 0.0, core: true, fn: c => { c.stop(0.05); c.shake(0.012); c.charGlow(W8, 0.7, 0.14); c.flash(0.05, W8); } },
        { t: 0.0, fn: c => { const p = c.at(0, 1.25, 0.12).add(c.dir(-d.dx * 0.16, 0, -d.dz * 0.12)); burst(p, 14, { col: [HDR(SPARK, 3), HDR(W8, 3)], speed: [2, 5], life: [0.08, 0.2], size: [0.01, 0.02], type: 1, dir: c.dir(d.dx, 0.3, d.dz), spread: 0.8, stretch: 0.05 }); ring(p, { r0: 0.04, r1: 0.3, life: 0.16, col: SPARK, k: 2.4, thick: 0.3, normal: c.dir(d.dx, 0, d.dz) }); } }];
    } else if (type === 'heavy') {
      dur = 1.25; name = 'Stagger'; end = [0.32 * d.dx, 0.32 * d.dz, 0];
      const back = (k) => [0.32 * d.dx * k, 0.32 * d.dz * k];
      keys = [K(0, 'io', I),
        K(0.08, 'o3', R(I, Object.assign({ hip: hip(0.08 * d.dx, -0.05, 0.12 * d.dz) }, tilt(1.8)), [0.05 * d.dx, 0.06, 0.06 * d.dz])),
        K(0.3, 'io', R(I, Object.assign({ hip: hip(back(0.8)[0], -0.08, back(0.8)[1]), lf: lf(back(0.6)[0], back(0.6)[1], 0.04), rf: rf(back(1.1)[0], back(1.1)[1], 0.07) }, tilt(1.3)), [0.04 * d.dx, 0.04, 0.04 * d.dz])),
        K(0.5, 'io', R(I, Object.assign({ hip: hip(back(1)[0], -0.13, back(1)[1]), lf: lf(back(1)[0], back(1)[1]), rf: rf(back(1.1)[0], back(1.1)[1]) }, tilt(-0.5)), [0, -0.04, 0])),
        K(0.8, 'io', R(I, Object.assign({ hip: hip(back(1)[0], -0.06, back(1)[1]), lf: lf(back(1)[0], back(1)[1]), rf: rf(back(1)[0], back(1)[1]) }, tilt(-0.15)))),
        K(1.25, 'io', place(I, back(1)[0], back(1)[1], 0))];
      phases = [[0, 0.08, 'Hit', 1], [0.08, 0.5, 'Stagger'], [0.5, 1.25, 'Recover']];
      events = [{ t: 0.0, core: true, fn: c => { c.stop(0.09); c.shake(0.03, c.dir(-d.dx, 0, -d.dz).multiplyScalar(0.03)); c.charGlow(W8, 0.9, 0.2); c.flash(0.1, W8); } },
        { t: 0.0, fn: c => { const p = c.at(0, 1.2, 0.1).add(c.dir(-d.dx * 0.18, 0, -d.dz * 0.15)); burst(p, 30, { col: [HDR(SPARK, 3.2), HDR(W8, 3)], speed: [3, 7], life: [0.1, 0.3], size: [0.012, 0.026], type: 1, dir: c.dir(d.dx, 0.3, d.dz), spread: 0.9, stretch: 0.06 });
          ring(p, { r0: 0.05, r1: 0.55, life: 0.22, col: SPARK, k: 2.6, thick: 0.25, normal: c.dir(d.dx, 0, d.dz) }); } },
        { t: 0.3, fn: c => dustRing(c.at(0, 0, 0), 6, 0.2, 1.0, '#8a8790', 0.18) }, { t: 0.5, fn: c => dustRing(c.at(0, 0, 0), 5, 0.2, 0.9, '#8a8790', 0.16) }];
    } else if (type === 'stun') {
      dur = 3.4; name = 'Stunned';
      const droop = { hip: hip(0, -0.1, -0.03), pel: add(I.pel, [4, 0, 0]), wst: add(I.wst, [6, 0, 0]), chest: add(I.chest, [12, 0, 0]), neck: add(I.neck, [8, 0, 0]), head: add(I.head, [14, 0, 0]), kp: [12, 14] };
      const wob = (s, k) => R(I, Object.assign({}, droop, { hip: hip(0.035 * s, -0.11, -0.03), chest: add(I.chest, [12, 0, 5 * s]), head: add(I.head, [12 + 4 * k, 8 * k, 11 * s]), neck: add(I.neck, [8, 0, 4 * s]) }), [0.02 * s, -0.12, -0.02]);
      keys = [K(0, 'io', I),
        K(0.08, 'o3', R(I, Object.assign({ hip: hip(0, -0.04, -0.08) }, tilt(1.6)), [0, 0.05, 0.03])),
        K(0.45, 'io', R(I, droop, [0, -0.12, -0.02])),
        K(0.85, 'io', wob(1, 1)), K(1.3, 'io', wob(-1, -1)), K(1.75, 'io', wob(1, 0.5)), K(2.2, 'io', wob(-1, -0.6)),
        K(2.55, 'io', R(I, Object.assign({}, droop, { head: add(I.head, [6, -16, 0]) }), [0, -0.08, 0])),
        K(2.7, 'io', R(I, Object.assign({}, droop, { head: add(I.head, [4, 16, 0]) }), [0, -0.06, 0])),
        K(2.85, 'io', R(I, Object.assign({}, droop, { head: add(I.head, [2, -8, 0]) }), [0, -0.04, 0])),
        K(3.4, 'io', I)];
      phases = [[0, 0.08, 'Hit', 1], [0.08, 2.5, 'Dazed'], [2.5, 3.4, 'Shake off']];
      events = [{ t: 0.0, core: true, fn: c => { c.stop(0.08); c.shake(0.02); c.charGlow(W8, 0.8, 0.2); c.flash(0.08, '#fff6d0'); } },
        { t: 0.0, fn: c => burst(c.at(0, 1.5, 0.05), 16, { col: [HDR(STAR, 3), HDR(W8, 3)], speed: [1.5, 4], life: [0.1, 0.3], size: [0.012, 0.024], type: 1, dir: new THREE.Vector3(0, 1, 0), spread: 1.2, stretch: 0.04 }) },
        { t: 0.3, until: 2.55, fn: (c, k, dt) => { const rig = CHAR.rig, hid = rig.id[Object.keys(rig.id).find(n => /head|skull/.test(n)) || 'neck'], hp = rig.wp[hid];
          const tt = performance.now() / 1000;
          for (let i = 0; i < 3; i++) { const a = tt * 4.2 + i * 2.094; PFX.emit({ p: new THREE.Vector3(hp.x + Math.cos(a) * 0.2, hp.y + 0.2 + Math.sin(a * 2) * 0.02, hp.z + Math.sin(a) * 0.2), v: new THREE.Vector3(), c: HDR(STAR, 2.2), life: 0.09, size: 0.026, type: 0 }); } } }];
    } else { // blast: launched backward, land on the back, sit up, get up
      dur = 3.3; name = 'Blown away'; end = [0, -1.6, 0];
      const hz = (z) => I.hip[2] + z;  // fs=1 feet are measured from the hip, so they ride along with it
      const air = (z) => ({ fs: [1], lf: F(0.11, hz(z) + 0.1, 6, 0.12, 20), rf: F(-0.11, hz(z) - 0.05, -6, 0.18, 30), kp: [12, 16] });
      const flat = (z) => ({ fs: [1], lf: F(0.1, hz(z), 4, 0.0, 0), rf: F(-0.12, hz(z) + 0.02, -8, 0.0, 0), kp: [6, 8], hs: [1, 1] });
      const H0 = { hs: [1, 1] };
      keys = [K(0, 'io', I),
        K(0.07, 'o3', R(I, Object.assign({ hip: hip(0, 0.0, -0.18) }, tilt(2), H0), [0, 0.08, 0])),
        K(0.36, 'o', R(I, Object.assign({ hip: hip(0, 0.42, -0.9), pel: [-48, I.pel[1], 0], wst: add(I.wst, [-10, 0, 0]), chest: add(I.chest, [-12, 0, 0]), neck: add(I.neck, [-8, 0, 0]), head: add(I.head, [-6, 0, 0]) }, air(-0.9), H0))),
        K(0.62, 'i', R(I, Object.assign({ hip: hip(0, -0.76, -1.55), pel: [-86, I.pel[1], 0], wst: add(I.wst, [-4, 0, 0]), chest: add(I.chest, [-4, 0, 0]), neck: add(I.neck, [8, 0, 0]), head: add(I.head, [10, 0, 0]) }, flat(-1.55)))),
        K(0.74, 'o', R(I, Object.assign({ hip: hip(0, -0.7, -1.62), pel: [-80, I.pel[1], 0], neck: add(I.neck, [14, 0, 0]), head: add(I.head, [14, 0, 0]) }, flat(-1.62), { lf: F(0.1, hz(-1.62), 4, 0.06, -10), rf: F(-0.12, hz(-1.62), -8, 0.1, -14) }))),
        K(0.9, 'io', R(I, Object.assign({ hip: hip(0, -0.77, -1.65), pel: [-88, I.pel[1], 0], neck: add(I.neck, [4, 0, 0]), head: add(I.head, [2, 0, 0]) }, flat(-1.65)))),
        K(1.5, 'io', R(I, Object.assign({ hip: hip(0, -0.77, -1.65), pel: [-88, I.pel[1], 0], neck: add(I.neck, [10, 0, 0]), head: add(I.head, [10, 0, 0]) }, flat(-1.65)))),
        // sit up, knees drawn in
        K(1.95, 'io', R(I, Object.assign({ hip: hip(0, -0.74, -1.62), pel: [-24, I.pel[1], 0], wst: add(I.wst, [14, 0, 0]), chest: add(I.chest, [18, 0, 0]), neck: add(I.neck, [4, 0, 0]), head: add(I.head, [4, 0, 0]),
          fs: [0], lf: F(0.14, -1.05, 10, 0.0, -30), rf: F(-0.16, -1.15, -14, 0.0, -20), kp: [40, 30] }, H0))),
        // onto the feet, crouched
        K(2.45, 'io', R(I, Object.assign({ hip: hip(0, -0.42, -1.52), pel: [26, I.pel[1], 0], wst: add(I.wst, [14, 0, 0]), chest: add(I.chest, [10, 0, 0]), neck: add(I.neck, [-6, 0, 0]), head: add(I.head, [-12, 0, 0]),
          fs: [0], lf: F(0.14, -1.38, 10), rf: F(-0.16, -1.66, -20), kp: [16, 22] }), [0, -0.12, 0.05])),
        K(3.3, 'io', place(I, 0, -1.6, 0))];
      phases = [[0, 0.07, 'Blast', 1], [0.07, 0.62, 'Airborne'], [0.62, 1.5, 'Down'], [1.5, 3.3, 'Get up']];
      events = [{ t: 0.0, core: true, fn: c => { c.stop(0.06); c.shake(0.07, c.dir(0, 0, -1).multiplyScalar(0.06)); c.charGlow(BLAST, 1, 0.3); c.flash(0.3, '#ffd9a8'); SCREEN.aber = 0.012; } },
        { t: 0.0, fn: c => { const p = c.at(0, 0.05, 0.9);
          flashLight(p.clone().setY(fxGround + 0.8), BLAST, 26, 0.7, 9); ring(p.clone().setY(fxGround + 0.05), { r0: 0.2, r1: 3.6, life: 0.6, col: BLAST, k: 2.6, thick: 0.14 });
          pillar(p, { h: 2.6, r: 0.6, col: BLAST, k: 3, life: 0.5 }); rocks(p, 18, { speed: [2, 5], up: [3, 6], size: [0.04, 0.1], life: 1.6 });
          burst(p.clone().setY(fxGround + 0.4), 60, { col: [HDR(BLAST, 3.2), HDR('#ffd27a', 3), HDR(W8, 3)], speed: [2, 9], life: [0.2, 0.7], size: [0.015, 0.04], type: 1, dir: new THREE.Vector3(0, 1, 0), spread: 1.4, grav: 4, drag: 1.2, stretch: 0.05 });
          dustRing(p, 26, 0.5, 3.2, '#7d6e68', 0.34);
          groundDecal(p, 2.4, { kind: 'scorch', hot: BLAST, life: 3, k: 3 }); } },
        { t: 0.05, until: 0.6, fn: c => { if (Math.random() < 0.6) burst(c.at(0, 1.0, 0), 1, { col: new THREE.Color('#3a3432'), speed: [0.1, 0.4], life: [0.6, 1.0], size: [0.12, 0.2], type: 3, alpha: true, dir: new THREE.Vector3(0, 1, 0), spread: 0.5, grav: -0.3, grow: 2, drag: 1.5 }); } },
        { t: 0.62, core: true, fn: c => { c.shake(0.03); } },
        { t: 0.62, fn: c => { dustRing(c.at(0, 0, -1.55), 16, 0.3, 1.8, '#8a8790', 0.28); } },
        { t: 2.45, fn: c => dustRing(c.at(0, 0, -1.5), 6, 0.2, 1.0, '#8a8790', 0.16) }];
    }
    return new Clip({ id: `react_${type}_${dn}_${w}`, name, tag: 'reaction', color: type === 'blast' ? BLAST : type === 'stun' ? STAR : '#e8e8f0', weapon: w, loop: false, dur, mode: MODES[w], keys, events, end, phases });
  }
  REACT.get = (w, type, dn) => { const k = `${w}_${type}_${dn}`; return REACT[k] || (REACT[k] = build(w, type, dn)); };
})();
// ======================= SPELLS: anime-style explosion, shield, healing (long staff) =======================
(function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const I = IDLE.wand, S = (p, yaw, pitch) => [p[0], p[1], p[2], ...D(yaw, pitch), ...D(yaw, pitch - 90)];
  const pose = o => Object.assign(clone(I), o);
  const GOLD = '#ffd27a', CREAM = '#fff4dc', PEACH = '#ffb36a', AMBER = '#ffbf5c', MINTG = '#8ff0c0', LEAF = '#6fe3a8';
  const follow = (y) => p => p.set(CHAR.T.pelvisPos.x, actorOrigin.y+y, CHAR.T.pelvisPos.z);

  // ---------------- Bloom Burst (explosion) ----------------
  function bloom(c, p, m) {
    const s = 0.8 + 0.3 * m, g = p.clone().setY(fxGround + 0.03), up = V(0, 1, 0);
    c.stop(0.04); c.shake(0.014 + 0.006 * m); flashLight(p.clone().setY(fxGround + 0.8), '#ffc98a', 8 + 4 * m, 0.4, 8);
    ANI.cel(p.clone().setY(fxGround + 0.55), { r: 0.42 * s, lit: '#fffbe8', shade: '#ffd9a0', rim: '#ffffff', life: 0.36, grow: 0.07, additive: true, k: 0.75 });
    ANI.disc(p.clone().setY(fxGround + 0.8), { mode: 0, billboard: true, r1: 1.5 * s, life: 0.45, n: 6, col: '#ffffff', col2: GOLD, w: 0.34, k: 1.7 });
    ANI.disc(g, { mode: 0, r1: 2.3 * s, life: 0.7, n: 8, col: '#fffdf0', col2: PEACH, w: 0.28, k: 2.2 });
    ANI.disc(g.clone().setY(fxGround + 0.035), { mode: 1, draw: 0.28, r0: 1.1 * s, r1: 1.8 * s, life: 1.3, n: 8, col: '#fff1c2', col2: PEACH, spin: 0.5, k: 1.8 });
    const n = 6, a0 = rand(0, 6.28);
    for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2 + rand(-0.15, 0.15), dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x), curl = rand(0.15, 0.3) * (i % 2 ? 1 : -1);
      ANI.ribbon(u => p.clone().addScaledVector(dir, 0.25 + u * 1.5 * s).addScaledVector(up, 0.25 + Math.sin(u * Math.PI) * 0.85 * s + u * 0.15).addScaledVector(side, Math.sin(u * Math.PI) * curl),
        { width: 0.055 * s, col: GOLD, core: '#fffaf0', k: 2.2, draw: 0.22, chase: 0.16, life: 0.55, side: (u, q, tg) => V().crossVectors(tg, dir) }); }
    for (let i = 0; i < 5; i++) { const a = a0 + i / 5 * 6.28 + 0.3, dir = V(Math.cos(a), 0, Math.sin(a));
      ANI.cel(p.clone().addScaledVector(dir, 0.35 * s).setY(fxGround + 0.22), { r: rand(0.22, 0.3) * s, lit: '#fff1dc', shade: '#f6b991', rim: '#fffaf0', life: rand(0.8, 1.0), grow: 0.16, vel: dir.clone().multiplyScalar(1.3 * s).add(V(0, 0.5, 0)), drag: 2.6, delay: 0.03 * i }); }
    for (let i = 0; i < 9; i++) { const d = V(rand(-1, 1), rand(0.3, 1.2), rand(-1, 1)).normalize();
      ANI.star(p.clone().setY(fxGround + 0.5), { size: rand(0.1, 0.17) * s, col: i % 3 ? '#fff3c4' : '#ffffff', vel: d.multiplyScalar(rand(3, 5) * s), drag: 3.2, life: rand(0.6, 0.95), spin: rand(-2, 2) }); }
  }
  block('bloomcast', {
    name: 'Bloom Burst', tag: 'flower-shaped explosion', cls: 'spell', color: GOLD, weapon: 'wand',
    keys: [K(0, 'io', I),
      K(0.28, 'io', pose({ hip: [0, -0.02, 0], chest: [-6, -6, 0], neck: [-2, 0, 0], head: [-6, 4, 0], rh: S([-0.14, 0.56, 0.12], 8, 86), rp: [-0.9, 0.0, -0.3] })),
      K(0.42, 'o3', pose({ hip: [0, -0.06, 0.06], chest: [8, 4, 0], head: [-2, 0, 0], rh: S([-0.14, 0.3, 0.42], 6, 40), rp: [-0.8, -0.5, -0.2], lf: F(I.lf[0], I.lf[2] + 0.14, I.lf[3]) })),
      K(0.62, 'o', pose({ hip: [0, -0.06, 0.06], chest: [6, 4, 0], head: [-2, 0, 0], rh: S([-0.13, 0.26, 0.42], 6, 36), rp: [-0.8, -0.5, -0.2], lf: F(I.lf[0], I.lf[2] + 0.14, I.lf[3]) })),
      K(1.3, 'io', I)],
    dur: 1.3, hold: 0.28, hit: 0.42, rec: 0.62, chainAt: 0.8, end: [0, 0, 0],
    phases: [[0, 0.28, 'Raise'], [0.28, 0.42, 'Cast', 1], [0.42, 0.66, 'Flight'], [0.66, 1.3, 'Bloom', 1]],
    events: [
      { t: 0.02, fn: c => { c.glow(0.8); for (let i = 0; i < 5; i++) { const off = V(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(0.5); const tip = c.tip();
        ANI.star(tip.clone().add(off), { size: 0.07, col: '#fff3c4', vel: off.clone().multiplyScalar(-1 / 0.22), drag: 0, life: 0.24, delay: i * 0.03 }); } } },
      { t: 0.42, fn: c => {
        const m = c.m, a = c.tip(), b = c.groundTarget(c.at(0, 0, 3.0 + 0.4 * m)), ctl = a.clone().lerp(b, 0.5).setY(Math.max(a.y, fxGround + 1.4) + 0.5);
        const path = u => { const q = 1 - u; return a.clone().multiplyScalar(q * q).addScaledVector(ctl, 2 * q * u).addScaledVector(b.clone().add(V(0,.45,0)), u * u); };
        ANI.ribbon(path, { width: 0.045, col: GOLD, core: '#ffffff', k: 2.4, draw: 0.22, chase: 0.12, life: 0.36, side: (u, q, tg) => V().crossVectors(tg, camera.position.clone().sub(q).normalize()) });
        const st = ANI.star(a, { size: 0.16, col: '#ffffff', life: 0.24 }); const s0 = performance.now();
        addFx({ update(t) { st.mesh.position.copy(path(Math.min(t / 0.22, 1))); return t < 0.22; } });
        const combatQuery=onCombatQuery,center=b.clone().add(V(0,.8,0));
        combatQuery?.({kind:'release'});
        addFx({ delay: 0.22, update(t) { if (t > 0) { combatQuery?.({kind:'area',origin:center,radius:2.3*(.8+.3*m)});bloom(c, b, m); return false; } return true; } });
      } },
    ],
  });

  // ---------------- Aegis (shield) ----------------
  block('aegis', {
    name: 'Aegis', tag: 'ornate shield dome', cls: 'spell', color: AMBER, weapon: 'wand',
    keys: [K(0, 'io', I),
      K(0.3, 'o3', pose({ hip: [0, -0.08, 0.02], pel: [6, 0, 0], chest: [6, 0, 0], head: [-4, 0, 0], rh: S([-0.12, 0.08, 0.3], 0, 86), rp: [-0.6, -0.8, -0.3],
        lh: H([0.22, 0.2, 0.28], D(20, 30), D(10, -55)), lp: [0.6, -0.7, -0.2], g: [0.15, GRIP] })),
      K(0.7, 'io', pose({ hip: [0, -0.07, 0.02], pel: [5, 0, 0], chest: [4, 0, 0], head: [-3, 0, 0], rh: S([-0.12, 0.08, 0.3], 0, 86), rp: [-0.6, -0.8, -0.3],
        lh: H([0.22, 0.18, 0.27], D(20, 28), D(10, -55)), lp: [0.6, -0.7, -0.2], g: [0.15, GRIP] })),
      K(1.4, 'io', I)],
    dur: 1.4, hold: 0.3, hit: 0.3, rec: 0.7, chainAt: 0.8, end: [0, 0, 0],
    phases: [[0, 0.3, 'Plant'], [0.3, 0.7, 'Ward', 1], [0.7, 1.4, 'Recover']],
    events: [{ t: 0.3, fn: c => {
      const m = c.m, life = 3.0 + 0.6 * m, R = 1.25 * (0.92 + 0.1 * m), ctr = c.at(0, 0, 0).setY(fxGround + 0.02);
      c.shake(0.008); flashLight(ctr.clone().setY(fxGround + 1), AMBER, 5, 0.4);
      ANI.disc(ctr, { mode: 1, draw: 0.3, r0: R * 1.02, r1: R * 1.08, life, n: 8, col: '#fff1c2', col2: AMBER, spin: 0.25, k: 1.8, follow: follow(0.03) });
      for (const sgn of [1, -1]) { const a0 = rand(0, 6.28);
        ANI.ribbon(u => { const th = (1 - u) * 1.5 + 0.12, a = a0 + sgn * u * 2.4; return ctr.clone().add(V(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)).multiplyScalar(R)); },
          { width: 0.05, col: GOLD, core: '#ffffff', k: 2.2, draw: 0.34, chase: 0.24, life: 0.62 }); }
      const dome = ANI.dome({ r: R, life, follow: follow(0) });
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; ANI.star(ctr.clone().add(V(Math.cos(a) * R, 0.1, Math.sin(a) * R)), { size: 0.09, col: '#fff3c4', vel: V(0, 1.2, 0), drag: 2, life: 0.6, delay: 0.05 + i * 0.03 }); }
      for (const [t, yaw] of [[1.1, rand(-30, 30)], [1.8, rand(-60, 60)], [2.4, rand(-40, 40)]]) addFx({ delay: t, update(tt) { if (tt <= 0) return true;
        const d = c.dir(Math.sin(yaw * DEG), rand(0.15, 0.6), Math.cos(yaw * DEG)).normalize(), hp = dome.mesh.position.clone().addScaledVector(d, R);
        dome.hit(d); for (let i = 0; i < 4; i++) ANI.star(hp, { size: 0.1, col: '#ffffff', vel: d.clone().multiplyScalar(rand(1, 2)).add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1))), drag: 3, life: 0.4 });
        addShake(0.004); return false; } });
      addFx({ delay: life - 0.45, update(t) { if (t <= 0) return true; for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), th = rand(0.2, 1.4);
        ANI.star(dome.mesh.position.clone().add(V(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)).multiplyScalar(R)), { size: 0.08, col: '#fff3c4', vel: V(0, 0.6, 0), drag: 1.5, life: 0.5, delay: (1.4 - th) * 0.25 }); } return false; } });
    } }],
  });

  // ---------------- Mend (healing) ----------------
  block('mend', {
    name: 'Mend', tag: 'leaf wreath · rising light', cls: 'spell', color: MINTG, weapon: 'wand',
    keys: [K(0, 'io', I),
      K(0.32, 'io', pose({ hip: [0, 0.0, 0], chest: [-6, 0, 0], neck: [-3, 0, 0], head: [-8, 0, 0], rh: S([-0.12, 0.6, 0.1], 4, 88), rp: [-0.9, 0.0, -0.3],
        lh: H([0.18, 0.1, 0.26], D(30, 0), D(0, 90)), lp: [0.5, -0.8, -0.2], g: [0.12, GRIP] })),
      K(0.95, 'io', pose({ hip: [0, 0.0, 0], chest: [-5, 0, 0], neck: [-3, 0, 0], head: [-6, 0, 0], rh: S([-0.12, 0.6, 0.1], 4, 88), rp: [-0.9, 0.0, -0.3],
        lh: H([0.18, 0.12, 0.26], D(30, 0), D(0, 90)), lp: [0.5, -0.8, -0.2], g: [0.12, GRIP] })),
      K(1.5, 'io', I)],
    dur: 1.5, hold: 0.32, hit: 0.34, rec: 0.95, chainAt: 1.0, end: [0, 0, 0],
    phases: [[0, 0.32, 'Raise'], [0.32, 0.95, 'Mend', 1], [0.95, 1.5, 'Recover']],
    events: [
      { t: 0.32, fn: c => {
        const m = c.m, life = 2.4 + 0.4 * m, ctr = c.at(0, 0, 0).setY(fxGround + 0.03);
        c.charGlow(MINTG, 0.55, 0.5);
        ANI.disc(ctr, { mode: 2, draw: 0.36, r0: 0.95, r1: 1.05, life, n: 12, col: '#bff7d6', col2: LEAF, spin: 0.3, k: 1.5, k2: 1.5, follow: follow(0.03) });
        ANI.disc(ctr.clone().setY(fxGround + 0.035), { mode: 1, draw: 0.5, r0: 0.55, r1: 0.6, life: life - 0.3, n: 6, col: '#e9fff2', col2: LEAF, spin: -0.5, k: 1.2, k2: 1.0, follow: follow(0.035) });
        for (let i = 0; i < 3; i++) { const a0 = i / 3 * 6.28;
          addFx({ delay: i * 0.18, update(t) { if (t <= 0) return true; const base = CHAR.T.pelvisPos.clone().setY(actorOrigin.y);
            ANI.ribbon(u => base.clone().add(V(Math.cos(a0 + u * 7.5) * (0.5 - 0.12 * u), 0.05 + u * 2.0, Math.sin(a0 + u * 7.5) * (0.5 - 0.12 * u))),
              { width: 0.045, col: '#a8ffd0', core: '#ffffff', k: 2.0, draw: 0.6, chase: 0.45, life: 1.15, side: (u, q, tg) => q.clone().sub(base).setY(0).normalize() }); return false; } }); }
        for (let i = 0; i < 9 + Math.round(3 * m); i++) { const a = rand(0, 6.28), r = rand(0.45, 0.95);
          ANI.star(ctr.clone().add(V(Math.cos(a) * r, 0.1, Math.sin(a) * r)), { leaf: true, size: rand(0.08, 0.12), col: '#9ff5c4', k: 2.2, vel: V(0, rand(0.7, 1.1), 0), drag: 0.5, sway: 0.6, spin: rand(-1.5, 1.5), life: rand(1.4, 2.0), delay: rand(0.1, 0.9) }); }
        for (let i = 0; i < 5; i++) ANI.star(c.at(rand(-0.35, 0.35), rand(1.0, 1.6), rand(-0.3, 0.3)), { size: rand(0.07, 0.11), col: '#eafff4', vel: V(0, 0.4, 0), drag: 1, life: 0.8, delay: 0.3 + i * 0.15 });
      } },
      { t: 0.95, fn: c => c.charGlow(MINTG, 0.4, 0.5) },
    ],
  });
})();
// Weapons and moves of the eastern arms; see gesture-eastern.js.
Weapon.prototype.build_hwando = function () {
  this.common(.88, '#dfe7f2', '#cfdcff', '#dfe8ff'); this.base = .14; this.tip = .88; this.color = '#dbe6ff';
  const st = []; for (let i = 0; i <= 14; i++) { const t = i / 14; st.push([.118 + t * .72, .018 * (1 - t * .3), .012 * (1 - t * .3), .004, -.036 * t * t]); } st.push([.878, .0006, .0006, .0006, -.036]);
  this.add(bladeGeo(st), this.steel); this.add(lathe([[0, -.146], [.018, -.14], [.0135, -.12], [.0135, .1], [.041, .108], [.041, .115], [0, .117]], 14), this.dark);
};
Weapon.prototype.build_jochong = function () {
  this.common(1.05, '#8a92a0', '#ffb35c', '#ffd9a0'); this.base = .1; this.tip = 1.05; this.color = '#ffb35c';
  this.add(lathe([[0, .03], [.015, .032], [.013, 1.04], [0, 1.05]], 8), this.steel); this.add(lathe([[0, -.18], [.02, -.17], [.02, .5], [0, .52]], 8), this.dark);
};
for (const [id, def] of Object.entries(easternMoves({ THREE, V, HDR, rand, PFX, SMOKE, burst, ring, flashLight, addFx, slashArc, smoothPts, swing: () => DIR.swing, groundDecal, rocks, dustRing, cone, shared, query: () => onCombatQuery, neutral: isNeutralEffect, solid }))) block(id, def);
function smoothPts(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    for (let k = 0; k < 4; k++) { const u = k / 4, u2 = u * u, u3 = u2 * u;
      const f = (a, b, c, d) => new THREE.Vector3().addScaledVector(a, -0.5 * u3 + u2 - 0.5 * u).addScaledVector(b, 1.5 * u3 - 2.5 * u2 + 1).addScaledVector(c, -1.5 * u3 + 2 * u2 + 0.5 * u).addScaledVector(d, 0.5 * u3 - 0.5 * u2);
      out.push({ b: f(p0.b, p1.b, p2.b, p3.b), t: f(p0.t, p1.t, p2.t, p3.t) }); }
  }
  out.push(pts[pts.length - 1]); return out;
}
  const wood = (c) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c), transparent: true });
  function crateMesh(w, h, d, col, edge) {
    const g = new THREE.Group(), m = wood(col), e = wood(edge);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
    const bar = (sx, sy, sz, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), e); b.position.set(x, y, z); g.add(b); };
    const t = 0.035;
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) bar(w + 0.01, t, t, 0, sy * (h / 2 - t / 2), sz * (d / 2 - t / 2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(t, h + 0.01, t, sx * (w / 2 - t / 2), 0, sz * (d / 2 - t / 2));
    for (const sz of [-1, 1]) { const x = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(w, h) * 0.86, t * 0.8, t * 0.6), e); x.rotation.z = Math.atan2(h, w); x.position.z = sz * (d / 2 + 0.005); g.add(x); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function parcelMesh() {
    const g = new THREE.Group(), m = wood('#d9c49a'), tw = wood('#7a5a3a');
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.17), m));
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.226, 0.136, 0.012), tw), b = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.136, 0.176), tw); g.add(a, b);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), tw); k.position.y = 0.07; g.add(k);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(c) }, o));
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; };
  let props;
  function buildProps() {
    const P = {};
    // anvil on a stump; top at ~0.78
    const iron = lam('#4a4e58'), dark = lam('#2c2f36'), stump = lam('#6b4b33');
    const a = new THREE.Group();
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.46, 14), stump); st.position.y = 0.23; st.castShadow = st.receiveShadow = true; a.add(st);
    a.add(box(0.2, 0.12, 0.16, dark, 0, 0.52, 0), box(0.12, 0.08, 0.1, iron, 0, 0.62, 0), box(0.44, 0.1, 0.16, iron, 0.0, 0.71, 0));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 10), iron); horn.rotation.z = Math.PI / 2; horn.position.set(-0.32, 0.72, 0); horn.castShadow = true; a.add(horn);
    a.position.copy(ANV); a.rotation.y = 0; P.anvil = a;
    // glowing bar held by the left hand (grip mount: +Y along the bar)
    const bar = new THREE.Group(); const hot = new THREE.MeshBasicMaterial({ color: HDR('#ff8a3a', 1.8) });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), dark); rod.position.y = 0.16; bar.add(rod);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.014), hot); tip.position.y = 0.4; bar.add(tip); P.bar = bar; P.hot = hot;
    // hammer (right grip: +Y along the handle, +Z = striking face)
    const hm = new THREE.Group(); const wood = lam('#8a6040');
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.34, 8), wood); hd.position.y = 0.1; hm.add(hd);
    const head = box(0.05, 0.05, 0.13, iron, 0, 0.27, 0.0); hm.add(head); const face = box(0.055, 0.055, 0.02, dark, 0, 0.27, 0.065); hm.add(face); P.hammer = hm; P.face = face;
    // chair (faces +z)
    const ch = new THREE.Group(); const cw = lam('#9a6b45'), cd = lam('#7a5234');
    ch.add(box(0.46, 0.05, 0.44, cw, 0, 0.45, 0));
    for (const [x, z] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) ch.add(box(0.04, 0.45, 0.04, cd, x, 0.225, z));
    ch.add(box(0.04, 0.5, 0.04, cd, -0.2, 0.72, -0.2), box(0.04, 0.5, 0.04, cd, 0.2, 0.72, -0.2), box(0.44, 0.07, 0.03, cw, 0, 0.92, -0.2), box(0.44, 0.05, 0.03, cw, 0, 0.74, -0.2));
    ch.position.copy(CH); P.chair = ch;
    // book: two halves hinged on the spine, plus a turning page
    const bk = new THREE.Group(); const cov = lam('#6b2f3a'), pg = lam('#f3ead6');
    const half = (sgn) => { const g = new THREE.Group(); g.add(box(0.12, 0.17, 0.008, cov, sgn * 0.062, 0, -0.004), box(0.112, 0.16, 0.012, pg, sgn * 0.058, 0, 0.006)); g.rotation.y = -sgn * 0.22; return g; };
    bk.add(half(1), half(-1));
    const page = new THREE.Group(); const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.158), new THREE.MeshLambertMaterial({ color: new THREE.Color('#fbf4e4'), side: THREE.DoubleSide }));
    pm.position.x = -0.056; page.add(pm); page.position.z = 0.013; page.visible = false; bk.add(page); P.book = bk; P.page = page;
    // pickaxe (right grip: +Y up the handle, +Z = the spike)
    const pk = new THREE.Group(), steel = lam('#7b8290');
    const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.76, 8), lam('#8a6040')); hdl.position.y = -0.02; pk.add(hdl);
    const pkh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.18, 6), steel); pkh.rotation.x = Math.PI / 2; pkh.position.set(0, 0.34, 0.09); pk.add(pkh);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 6), steel); spike.rotation.x = Math.PI / 2; spike.position.set(0, 0.34, 0.2); pk.add(spike);
    const butt = box(0.04, 0.04, 0.08, steel, 0, 0.34, -0.04); pk.add(butt); pk.traverse(o => o.isMesh && (o.castShadow = true)); P.pick = pk; P.spike = spike;
    // ore rock
    const rk = new THREE.Group(), stoneM = lam('#7c7a80', { flatShading: true }), oreM = new THREE.MeshLambertMaterial({ color: new THREE.Color('#9fd8ff'), emissive: new THREE.Color('#2a6aa0'), emissiveIntensity: 0.6, flatShading: true });
    for (const [x, y, z, r] of [[0, 0.3, 0, 0.36], [0.24, 0.18, -0.08, 0.24], [-0.22, 0.16, 0.06, 0.22]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), stoneM); m.position.set(x, y, z); m.rotation.set(rand(0, 3), rand(0, 3), 0); m.scale.y = 0.85; rk.add(m); }
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), oreM); c.scale.set(0.6, 1.4, 0.6); const a2 = rand(0, 6.28); c.position.set(Math.cos(a2) * 0.25, rand(0.3, 0.5), Math.sin(a2) * 0.25 - 0.08); c.rotation.set(rand(-0.6, 0.6), rand(0, 3), rand(-0.6, 0.6)); rk.add(c); }
    rk.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); rk.position.copy(RK); P.rock = rk; P.oreM = oreM;
    // collectable + its stand
    const gem = new THREE.Group(); const gm = new THREE.MeshLambertMaterial({ color: new THREE.Color('#ffd98a'), emissive: new THREE.Color('#a86a1a'), emissiveIntensity: 0.7, flatShading: true });
    const g1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), gm); g1.scale.set(0.8, 1.3, 0.8); g1.position.y = 0.06; gem.add(g1); gem.traverse(o => o.isMesh && (o.castShadow = true)); P.item = gem;
    P.stands = { crate: box(0.4, 0.42, 0.4, lam('#9a6b45'), 0, 0.21, 0), table: (() => { const t = new THREE.Group(); t.add(box(0.5, 0.05, 0.42, lam('#9a6b45'), 0, 0.8, 0)); for (const [x, z] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) t.add(box(0.04, 0.78, 0.04, lam('#7a5234'), x, 0.39, z)); return t; })() };
    // food
    const bento = new THREE.Group(); bento.add(box(0.17, 0.045, 0.12, lam('#6b3a2a'), 0, 0, 0), box(0.155, 0.02, 0.105, lam('#f6f1e6'), 0, 0.02, 0));
    for (const [c, x, z] of [['#e8a33a', -0.04, -0.02], ['#7fbf5a', 0.04, 0.025], ['#e86a5a', 0.045, -0.025]]) bento.add(box(0.035, 0.018, 0.035, lam(c), x, 0.032, z));
    const sticks = new THREE.Group(); for (const dx of [-0.006, 0.006]) { const st2 = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.21, 5), lam('#c9a77a')); st2.rotation.x = Math.PI / 2; st2.position.set(dx, 0, 0.05); sticks.add(st2); }
    const bread = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), lam('#d79a55')); bread.scale.set(1.4, 0.85, 1.0);
    const mug = new THREE.Group(); const mm = lam('#c7b8a6'); const mc = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 14), mm); mug.add(mc);
    const mh = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 12, Math.PI), mm); mh.rotation.z = -Math.PI / 2; mh.position.x = -0.042; mug.add(mh);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), lam('#8a5a2a')); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.045; mug.add(tea);
    P.food = { bento, sticks, bread, mug }; for (const k in P.food) P.food[k].traverse(o => o.isMesh && (o.castShadow = true));
    return P;
  }

 // Studio-v1 adapter. FX use a stable world frame; held life props retain their local frame.
 const attached=[], owned=[], disposed=new Set(), glowMaterials=new Map();
 let neutralFx=false;
 // A neutral stage suppresses only its own spawned magic; older world FX keep ticking.
 const fxLevel=()=>{setFxLevel(quality);if(worldEffects)scene.visible=quality>0||neutralFx;};
 const clamp=x=>Math.max(0,Math.min(1,x)), smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
 const idOf=r=>r.id.split('.').at(-1);
 const family=r=>r.category==='carry'&&['walkBox','pick','put','turnBox'].includes(idOf(r))?'crate':r.category==='life'&&['sit','seatIdle','stand','read','doze'].includes(idOf(r))?'seat':r.category==='life'&&['hammer','toHammer','fromHammer'].includes(idOf(r))?'hammer':r.category==='life'&&['mine','toMine','fromMine'].includes(idOf(r))?'mine':r.id;
 const propFamily=family(record);
 let settling=false;
 let id=idOf(record),prev=-1,tail=0,held=null,fixture=null,parcel=null,life=null,food=null,setDown=null,grabFrom=null,placed=V(0,.76,.5),events=[],fired=new Set(),ctx=null;
 const local=p=>scene.worldToLocal(p),dirLocal=p=>p.transformDirection(new THREE.Matrix4().copy(scene.matrixWorld).invert());
 const palm=(s)=>local(gesturePalmFrame(THREE,actor,s).position);
 const palmFrame=s=>{const f=gesturePalmFrame(THREE,actor,s);return {p:local(f.position),n:dirLocal(f.normal),f:dirLocal(f.forward)};};
 function updateCamera(c=getCamera?.()??(typeof window!=='undefined'?window.__dev?.camera:null)){
  if(!c)return;camera.position.copy(local(c.getWorldPosition(V())));
  camera.quaternion.copy(scene.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(c.getWorldQuaternion(new THREE.Quaternion())));
 }
 PFX.mesh.onBeforeRender=(r,s,c)=>updateCamera(c);
 function disposeOne(o){if(!o||disposed.has(o))return;disposed.add(o);if(o.isMaterial)retire(o,persistent);else o.dispose?.();}
 function disposeGroup(g){if(!g)return;g.removeFromParent();g.traverse(o=>{if(o.isMesh){disposeOne(o.geometry);for(const m of [].concat(o.material??[]))disposeOne(m);if(o.isSkinnedMesh&&o.userData.previewSkeleton)disposeOne(o.skeleton);}});}
 function hold(g,side){g.userData.handleY=0;mountWeapon(THREE,actor,side,g);actor.B['hand_'+side].add(g);attached.push(g);return g;}
 let equippedPresentation=null,equippedDissolve=null;
 function originalWeapon(type){
  if(!type||type==='none')return;
  const W=new Weapon(type);W.group.name='gesture-source-weapon';W.group.userData.sourceWeapon=type;hold(W.group,type==='bow'?'left':'right');W.setDissolve(1);
  if(presentationWeapon){equippedPresentation=presentationWeapon();if(!equippedPresentation)throw Error('Registered equipment presentation unavailable: '+type);for(const child of W.group.children)if(child!==W.arrow&&child!==W.strA&&child!==W.strB)child.visible=false;equippedPresentation.position.y=-(equippedPresentation.userData.handleY??0);W.group.add(equippedPresentation);equippedDissolve=createWeaponDissolve(THREE,equippedPresentation);}
   const at=W.atWorld.bind(W),tip=W.tipWorld.bind(W),base=W.baseWorld.bind(W);
  // World casts keep the owned mesh visible. The source weapon is an invisible
  // FX anchor; sample the real blade geometry for trails instead of substituting it.
  const actualPoint=(y,out,fallback)=>{const mesh=actualWeapon?.()??equippedPresentation,box=mesh?.geometry?.boundingBox;if(!mesh||!box)return local(fallback(y,out));mesh.updateWorldMatrix(true,false);const f=Math.max(0,Math.min(1,(y-W.base)/Math.max(.001,W.tip-W.base)));const handle=out.set(0,mesh.userData.handleY??box.min.y,0),end=mesh.userData.weaponTipLocal??V(0,box.max.y,0);return local(mesh.localToWorld(handle.lerp(end,f)));};
  W.atWorld=(y,out)=>actualPoint(y,out,at);W.tipWorld=out=>actualPoint(W.tip,out,(_y,o)=>tip(o));W.baseWorld=out=>actualPoint(W.base,out,(_y,o)=>base(o));
  const arrow=W.arrowWorld.bind(W);W.arrowWorld=(p,d)=>{arrow(p,d);local(p);dirLocal(d);return p;};
  DIR.wpn=W;DIR.trail=new Trail(W);DIR.trail.mesh.geometry.setDrawRange(0,0);
 }
 // Same rim shader as source Ghosts; clone and rebind the actual studio skeleton,
 // including visible clothing meshes, rather than instantiating the source body.
 const ghostPool=[];
 function makeGhostSlot(){
  const model=actor.model,map=new Map(),a=[],b=[];
  model.traverse(o=>a.push(o));
  // Cloning writes userData out as text and reads it back. Clothes keep their
  // whole fitting there, tens of megabytes: leave it out of a picture.
  const notes=a.map(o=>o.userData);let copy;
  try{for(const o of a)o.userData={};copy=model.clone(true);}finally{a.forEach((o,i)=>{o.userData=notes[i];});}
  copy.traverse(o=>b.push(o));a.forEach((o,i)=>map.set(o,b[i]));
  const u={uCol:{value:HDR('#ffffff',1)},uA:{value:1}},drawable=new Set();
  const mat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  mat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGN; varying vec3 vGV;').replace('#include <project_vertex>','#include <project_vertex>\n#ifdef USE_SKINNING\nvGN = normalize(normalMatrix * objectNormal);\n#else\nvGN = normalize(normalMatrix * normal);\n#endif\nvGV = -mvPosition.xyz;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGN; varying vec3 vGV; uniform vec3 uCol; uniform float uA;').replace('#include <opaque_fragment>','float fr = 1.0 - abs(dot(normalize(vGN), normalize(vGV))); outgoingLight = uCol * (0.12 + pow(fr, 2.2) * 1.6) * uA;\n#include <opaque_fragment>');
  };mat.customProgramCacheKey=()=> 'source-gesture-ghost';
  // Clothing meshes often share the same source skeleton. One independent
  // skeleton per source skeleton and snapshot is sufficient, including its GPU bone texture.
  const skeletons=[],rebound=new Map();
  for(let i=0;i<a.length;i++){const o=a[i],p=b[i];if(!o.isMesh)continue;
   p.material=mat;p.castShadow=false;p.receiveShadow=false;p.renderOrder=7;p.frustumCulled=false;
   if(o.isSkinnedMesh){const bones=o.skeleton.bones.map(x=>map.get(x));if(bones.some(x=>!x)){p.visible=false;continue;}
    let sk=rebound.get(o.skeleton);
    if(!sk){sk=new THREE.Skeleton(bones,o.skeleton.boneInverses.map(x=>x.clone()));rebound.set(o.skeleton,sk);skeletons.push(sk);}
    p.bind(sk,o.bindMatrix);}
   // Cloth is bent by its own shader and would stand there unbent; the body
   // under it has the same outline.
   else if(o.geometry.attributes.aJoint||o.name==='studio-face'){p.visible=false;continue;}
   drawable.add(p);
  }
  copy.name='gesture-afterimage';
  return {model,copy,a,b,u,mat,skeletons,drawable,sourceSkeletons:a.map(o=>o.skeleton),busy:false};
 }
 function destroyGhostSlot(slot){
  slot.copy.removeFromParent();retire(slot.mat,persistent);slot.skeletons.forEach(x=>x.dispose());
 }
 function validGhostSlots(){
  const model=actor.model,nodes=[];model.traverse(o=>nodes.push(o));
  // Invalidate idle snapshots if outfit, geometry or skeleton identity changes.
  const matches=slot=>slot.model===model&&slot.a.length===nodes.length&&slot.a.every((o,i)=>o===nodes[i]&&(!o.isMesh||o.geometry===slot.b[i].geometry)&&o.skeleton===slot.sourceSkeletons[i]);
  for(let i=ghostPool.length-1;i>=0;i--)if(!ghostPool[i].busy&&!matches(ghostPool[i])){destroyGhostSlot(ghostPool[i]);ghostPool.splice(i,1);}
  return ghostPool.filter(matches);
 }
 function prepareGhostSlot(time){
  // Actual-world gear is lazy. Spread the original snapshot allocation over
  // existing windup frames rather than introducing an equipment-load hitch.
  if(!persistent||!actualWeapon||neutralFx||quality<=0)return;
  const count=id==='dash'?3:id==='backstep'?2:0;
  const first=id==='dash'?.22:.14;
  if(!count||time>=first||ghostPool.filter(s=>!s.busy).length>=count)return;
  try{if(validGhostSlots().filter(s=>!s.busy).length<count)ghostPool.push(makeGhostSlot());}catch{/* The existing on-demand path remains authoritative. */}
 }
 function ghost(col,lifeTime=.45,k=1.6){
  if(isNeutralEffect())return;
  const model=actor.model;
  let slot=validGhostSlots().find(x=>!x.busy);
  if(!slot){slot=makeGhostSlot();ghostPool.push(slot);}
  const {copy,a,b,u}=slot;slot.busy=true;
  // Several lie over one another at first; together they must not turn white.
  u.uCol.value.copy(HDR(col,k)).multiplyScalar(fxOwner?.live?.16:1);u.uA.value=1;
  for(let i=0;i<a.length;i++){
   const src=a[i],dst=b[i];
   dst.position.copy(src.position);dst.quaternion.copy(src.quaternion);dst.scale.copy(src.scale);
   dst.matrix.copy(src.matrix);dst.matrixAutoUpdate=src.matrixAutoUpdate;
   dst.visible=src.visible&&(!src.isMesh||slot.drawable.has(dst));
   if(src.morphTargetInfluences&&dst.morphTargetInfluences)
    for(let j=0;j<src.morphTargetInfluences.length;j++)dst.morphTargetInfluences[j]=src.morphTargetInfluences[j];
  }
  // Snapshot references live geometry; never dispose actor-owned geometry.
  model.updateWorldMatrix(true,false);scene.updateWorldMatrix(true,false);
  new THREE.Matrix4().copy(scene.matrixWorld).invert().multiply(model.matrixWorld).decompose(copy.position,copy.quaternion,copy.scale);
  copy.updateMatrix();scene.add(copy);copy.updateMatrixWorld(true);
  addFx({update(t){u.uA.value=Math.max(1-t/lifeTime,0)**1.5;return t<lifeTime;},
    dispose(){copy.removeFromParent();slot.busy=false;}});
 }
 function setGlow(col,k,dur){
  if(isNeutralEffect()||!isCurrentEffect())return;
  const m=actor.mesh?.material;
  if(!m)return;
  // Standard studio skin may expose emissive or its own tint uniform.
  const u=m.userData?.u?.uGlow?.value;
  if(u?.isColor){const initial=glowMaterials.get(u)??u.clone();if(!glowMaterials.has(u))glowMaterials.set(u,initial);
   addFx({update(t){if(!isCurrentEffect())return false;u.copy(initial).add(HDR(col,k*Math.max(1-t/dur,0)**2));return t<dur;}});}
  else flashLight(CHAR.T.pelvisPos.clone().add(V(0,.45,0)),col,2*k,dur,2);
 }
 function makeCtx(){const stageMana=DIR.mod.m,aim=castAim;return {
  aimDir(from,fallback,speed,gravity=0){
   if(!aim?.forward)return fallback;
   const target=aim.point?local(V(aim.point.x,aim.point.y,aim.point.z)):null;
   if(!target)return V(aim.forward.x,aim.forward.y,aim.forward.z).normalize();
   const direction=target.sub(from),flight=direction.length()/speed;
   direction.y+=.5*gravity*flight*flight;
   return direction.normalize();
  },
  allowGroundEscape(radius,cueAt,contactAt){
   const escape=fxOwner?.hostile;
   if(!escape)return false;
   // Preserve the authored reaction beat and leave the movement time
   // needed to clear the footprint. Only the prep clock is affected.
   const lead=contactAt-cueAt;
   groundWindup={from:cueAt,until:contactAt,rate:lead/(lead+(radius+escape.radius)/escape.speed)};
   return true;
  },
  warnGround({center,radius},color,cueAt,contactAt){
   if(!this.allowGroundEscape(radius,cueAt,contactAt))return false;
   if(!groundThreat){
    const geom=new THREE.RingGeometry(.961,1,56);
    geom.rotateX(-Math.PI/2);
    const material=new THREE.MeshBasicMaterial({transparent:true,opacity:.83,depthWrite:false,side:THREE.DoubleSide});
    groundThreat=new THREE.Mesh(geom,material);
    groundThreat.name='combat-ground-windup';
    groundThreat.renderOrder=14;
    scene.add(groundThreat);
   }
   groundThreat.material.color.set(tintMagicColor(color,fxPalette));
   groundThreat.position.copy(center);
   groundThreat.scale.set(radius,1,radius);
   groundThreat.visible=true;
   return true;
  },
  strikeGround({center,radius}){
   if(groundThreat)groundThreat.visible=false;
   return onCombatQuery?.({kind:'area',origin:center.clone().add(V(0,.8,0)),radius});
  },
  groundTarget(fallback){
   if(!aim?.place)return fallback;
   const point=aim.feet?V(aim.feet.x,aim.feet.y+(fallback.y-castGround),aim.feet.z):fallback;
   const placed=aim.place(point);
   return V(placed.x,placed.y,placed.z);
  },
  W:()=>DIR.wpn,
   at:(x,y,z)=>{const p=V(x,y,z);if(worldEffects){p.applyQuaternion(actorHeading).add(actorOrigin);p.y=castGround+y;}return p;},
   dir:(x,y,z)=>{const d=V(x,y,z);if(worldEffects)d.applyQuaternion(actorHeading);return d.normalize();},
  palm:(s,out=V())=>out.copy(palm(s)),tip:(out=V())=>DIR.wpn?DIR.wpn.tipWorld(out):out,
  wat:(y,out=V())=>DIR.wpn?DIR.wpn.atWorld(y,out):out,
  trail(on,o){if(DIR.trail&&isCurrentEffect())on?(isNeutralEffect()?DIR.trail.stop():DIR.trail.start(o)):DIR.trail.stop();},
  arc(a,b,o){const pts=DIR.swing.filter(s=>s.time>=a-1e-4&&s.time<=b+1e-4);if(pts.length>2)slashArc(smoothPts(pts),o);},
  ghost,glow(v){if(DIR.wpn&&!isNeutralEffect()&&isCurrentEffect())DIR.wpn.u.uWGlow.value=v*(FXQ.q<1?.6:1);},
  sweep(t0,dur){const W=DIR.wpn;if(W&&!isNeutralEffect()&&isCurrentEffect())addFx({update(t){if(!isCurrentEffect())return false;const k=t/dur;W.u.uSweep.value=k>=1?-9:-.2+k*(W.tip+.4);return k<1;}});},
  get m(){return stageMana;},flash:(k,col)=>screenFlash(k*Math.min(.5+.5*stageMana,1.8),col),shake:(a,k)=>addShake(a,k),
  stop:s=>hitStop(s*Math.min(.35+.65*stageMana,2.4)),
  charGlow:setGlow,
  rune(k,col){ring(this.at(0,.025,0),{r0:.35,r1:1.15,life:.45,col:col??'#fff',k:2*k,thick:.3});},
 };}
 function endRitual(interrupted){
  if(castAim?.ritual)onCombatQuery?.({kind:'ritual-end'});
  if(!ritual)return;
  const {marker,tether,center,bound}=ritual;
  disposeGroup(marker);
  tether.removeFromParent();
  disposeOne(tether.geometry);disposeOne(tether.material);
  if(interrupted&&!bound){
   ring(center,{r0:.70,r1:.04,life:.30,col:'#db9ba8',k:1.25,thick:.2});
  }
  ritual=null;
 }
 function ritualMarker(center){
  const marker=new THREE.Group();
  marker.name='serneld-reassembly-sigil';marker.position.copy(center);
  const material=new THREE.MeshBasicMaterial({color:'#99e6df',transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide});
  const track=new THREE.RingGeometry(.66,.68,48);track.rotateX(-Math.PI/2);
  marker.add(new THREE.Mesh(track,material));
  const arc=new THREE.RingGeometry(.57,.62,48,1,0,Math.PI*2);arc.rotateX(-Math.PI/2);
  const fill=new THREE.Mesh(arc,material.clone());fill.position.y=.009;
  marker.add(fill);
  const rune=new THREE.PlaneGeometry(.08,.08);rune.rotateX(-Math.PI/2);
  for(let i=0;i<8;i++){
   const angle=i*Math.PI/4,tick=new THREE.Mesh(rune,material);
   tick.position.set(Math.sin(angle)*.75,.015,Math.cos(angle)*.75);
   tick.rotation.y=angle+Math.PI/4;
   marker.add(tick);
  }
  const threadGeometry=new THREE.BufferGeometry();
  threadGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(19*3),3));
  const tether=new THREE.Line(threadGeometry,new THREE.LineBasicMaterial({color:'#c5fff1',transparent:true,opacity:.7,depthWrite:false}));
  tether.name='serneld-reassembly-tether';tether.frustumCulled=false;
  scene.add(marker,tether);
  return {center,marker,tether,fill,lastPulse:-1,bound:false};
 }
 function channelRitual(c,u){
  const elapsed=u*REASSEMBLY_CHANNEL;
  const candidate=castAim?.ritual?onCombatQuery?.({kind:'ritual-progress',elapsed}):null;
  if(castAim?.ritual&&!candidate){ritualFailed=true;endRitual(true);return;}
  if(ritualFailed)return;
  if(!ritual)ritual=ritualMarker(candidate?local(V(candidate.feet.x,candidate.feet.y+.05,candidate.feet.z)):c.groundTarget(c.at(0,.05,2.6)));
  const {center,marker,tether,fill}=ritual,tip=c.tip();
  const points=tether.geometry.attributes.position;
  for(let i=0;i<points.count;i++){
   const f=i/(points.count-1),bow=Math.sin(Math.PI*f);
   points.setXYZ(i,tip.x+(center.x-tip.x)*f+.13*bow*Math.sin(f*8-elapsed*5),
    tip.y+(center.y+.35+u*.42-tip.y)*f+.43*bow,
    tip.z+(center.z-tip.z)*f+.08*bow*Math.cos(f*8-elapsed*5));
  }
  points.needsUpdate=true;
  tether.material.opacity=.45+.39*u;
  fill.geometry.setDrawRange(0,6*Math.min(48,Math.floor(u*48)));
  marker.rotation.y=-.32*elapsed;
  c.glow(.3+.9*u);
  const pulse=Math.floor(elapsed/.32);
  if(pulse!==ritual.lastPulse){
   ritual.lastPulse=pulse;
   const angle=pulse*2.39,from=center.clone().add(V(.68*Math.sin(angle),.075,.68*Math.cos(angle)));
   ANI.star(from,{size:.095,col:pulse%2?'#f9ebbd':'#a8f2e0',life:.60,vel:V(-Math.sin(angle)*.76,.8+u*.65,-Math.cos(angle)*.76),drag:.2});
  }
 }
 function setupEvents(){
  const dedicated=record.id==='serneld.combat.reassemble';
  const def=record.category==='combat'?MOVES[id]:record.category==='reaction'?REACT.get(record.weaponTypes[0],record.reaction,record.direction):null;
  if(record.category==='combat'&&!def&&!dedicated)throw Error('Missing source effects '+record.id);
  const ritualEvents=dedicated?[
   {t:0,until:REASSEMBLY_CHANNEL,core:true,fn:channelRitual},
   {t:REASSEMBLY_CHANNEL,core:true,fn:()=>{
    if(!ritual)return;
    const at=ritual.center.clone();
    if(castAim?.ritual&&!onCombatQuery?.({kind:'area',origin:scene.localToWorld(at.clone()),radius:.8})){
     ritualFailed=true;endRitual(true);return;
    }
    ritual.bound=true;endRitual(false);
    ring(at,{r0:.2,r1:1.15,life:.65,col:'#b8ffeb',k:1.8,thick:.14});
    ANI.disc(at,{mode:0,r1:.92,life:.50,n:8,col:'#fff1b8',col2:'#99efd8',w:.10,k:1.4});
    flashLight(at.clone().add(V(0,.65,0)),'#b8ffeb',2.8,.45,2.6);
   }}
  ]:null;
  events=(ritualEvents??def?.events??[]).slice().sort((a,b)=>a.t-b.t);prev=-1;fired.clear();DIR.swing.length=0;ctx=makeCtx();
 }
 let overlay=null;
 try{
 fxLevel();
 originalWeapon(record.weaponTypes[0]);
 if(propFamily==='crate'){held=crateMesh(.5,.42,.42,'#b88a55','#7d5a36');fixture=crateMesh(.72,.55,.62,'#8a6a48','#5e452e');scene.add(held,fixture);fixture.position.set(0,.275,.5);fixture.visible=id==='pick'||id==='put';held.position.copy(placed);}
 else if(record.category==='carry'&&id==='walkParcel'){parcel=parcelMesh();scene.add(parcel);}
 if(['seat','hammer','mine'].includes(propFamily)||record.category==='food'){
  life=buildProps();
  owned.push(life.anvil,life.bar,life.hammer,life.chair,life.book,life.pick,life.rock,life.item,...Object.values(life.stands),...Object.values(life.food));
  if(propFamily==='seat'){scene.add(life.chair,life.book);life.book.visible=id==='read'||id==='doze';}
  if(propFamily==='hammer'){scene.add(life.anvil);hold(life.hammer,'right');hold(life.bar,'left');}
  if(propFamily==='mine'){scene.add(life.rock);hold(life.pick,'right');}
  if(record.category==='food'){food=life.food[id==='drink'?'mug':id];if(food)scene.add(food);if(id==='bento')scene.add(life.food.sticks);}
 }
 setupEvents();
 if(worldEffects){if(!actor.group.parent)throw Error('Gesture actor is not in a world scene');actor.group.parent.add(scene);}
  else actor.group.add(scene);
  // Allocate the original three dash / two backstep snapshots at equip time.
  // A failed warm-up must not prevent equipment from being used.
  if(persistent&&actor.model&&quality>0&&!actualWeapon?.()){
   const count=DIR.wpn?.kind==='sword'||DIR.wpn?.kind==='hwando'?3:DIR.wpn?.kind==='bow'?2:0;
   for(let i=0;i<count;i++){try{ghostPool.push(makeGhostSlot());}catch{break;}}
  }
 if(typeof document!=='undefined'&&(persistent||record.category==='combat'||record.category==='reaction')){
  // A blended layer over the whole page costs a phone dearly, even empty: only
  // while something flashes.
  overlay=document.createElement('div');overlay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:8;opacity:0;mix-blend-mode:screen';
 }
 }catch(error){dispose();throw error;}
 function flashFrame(dt){updateScreen(dt);if(overlay&&!overlay.isConnected&&SCREEN.flash>.005&&(quality>0||neutralFx))document.body.append(overlay);else if(overlay?.isConnected&&SCREEN.flash<=.005)overlay.remove();if(overlay?.isConnected){overlay.style.background='#'+SCREEN.flashCol.getHexString();overlay.style.opacity=String(quality>0||neutralFx?Math.min(.75,SCREEN.flash):0);}shake*=Math.exp(-dt*12);}
 function frameFx(dt){updateFx(dt);updateLights(dt);flashFrame(dt);if(DIR.wpn)DIR.wpn.u.uTime.value=FX.time;if(DIR.trail)DIR.trail.update(FX.time);if(neutralFx&&DIR.wpn)DIR.wpn.u.uWGlow.value=0;}
 function begin(next,options={}){
  if(!persistent||next.category!=='combat'||next.weaponTypes[0]!==DIR.wpn?.kind)return false;
  endRitual(true);ritualFailed=false;
  onCombatQuery=options.onCombatQuery??null;castAim=options.aim??null;record=next;id=idOf(next);quality=options.quality??quality;neutralFx=options.neutral===true;DIR.mod.m=options.mana??mana;
  castOwner=Object.freeze({neutral:neutralFx,query:onCombatQuery,live:!!castAim,hostile:options.hostile??null});
  castPalette=options.nature===undefined||neutralFx?null:resolveManaNature({natureId:options.nature,mana:DIR.mod.m,motionId:next.id}).visualStyle;
  fxLevel();
  SCREEN.hitstop=0;groundWindup=null;settling=false;DIR.wpn.setDissolve(1);setupEvents();syncEffectAnchors();castGround=actorOrigin.y;return true;
 }
 function change(next){
  if(family(next)!==propFamily||next.category==='combat'||next.category==='reaction')return false;
  record=next;id=idOf(record);prev=-1;fired.clear();
  if(held){if(id==='pick'){grabFrom=held.position.clone();setDown=null;}if(id==='put')setDown=null;fixture.visible=id==='pick'||id==='put';}
  if(life&&propFamily==='seat')life.book.visible=id==='read'||id==='doze';
  return true;
 }
 function syncEffectAnchors(){
  // Anchor queries update their own world matrices; do not traverse every live FX here.
  scene.updateWorldMatrix(true,false);updateCamera();
   if(worldEffects){
    actorOrigin.copy(local(getOrigin?.()?.clone()??actor.group.getWorldPosition(V())));
    actorHeading.copy(scene.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(actor.group.getWorldQuaternion(new THREE.Quaternion())));
   }
  CHAR.T.pelvisPos.copy(local(actor.B.pelvis.getWorldPosition(V())));CHAR.rig.wp[0].copy(local(actor.B.head.getWorldPosition(V())));
 }
 function update(time,dt=0){
  prepareGhostSlot(time);
  syncEffectAnchors();
  if(prev<0)castGround=(castAim?getGround?.(actorOrigin):undefined)??actorOrigin.y;
  fxGround=castGround;
  if(DIR.wpn){
   const W=DIR.wpn;W.group.updateWorldMatrix(true,false);if(W.kind==='bow')W.updateBow(gesturePalmFrame(THREE,actor,'right').position,dt);
   DIR.swing.push({b:W.baseWorld(V()),t:W.tipWorld(V()),time});if(DIR.swing.length>400)DIR.swing.shift();
  }
  if(time<prev){prev=-1;fired.clear();}
  const priorPalette=fxPalette,priorOwner=fxOwner;fxPalette=castPalette;fxOwner=castOwner;
  try{for(const ev of events){if(!DIR.fxOn&&!ev.core&&!onCombatQuery)continue;if(ev.until!=null){if(time>=ev.t&&prev<=ev.until)ev.fn(ctx,Math.min((time-ev.t)/(ev.until-ev.t),1),dt);}
   else if(!fired.has(ev)&&ev.t<=time&&ev.t>=prev-1e-6){
    fired.add(ev);
    const start=Math.max(0,prev);
    FX.spawnOffset=time>start?dt*clamp((ev.t-start)/(time-start)):0;
    ev.fn(ctx);FX.spawnOffset=0;
   }}}finally{FX.spawnOffset=0;fxPalette=priorPalette;fxOwner=priorOwner;}
  if(DIR.trail)DIR.trail.record(FX.time);
  const l=held||parcel||life?palmFrame('left'):null,r=l?palmFrame('right'):null,mid=l?l.p.clone().lerp(r.p,.5):null;
  if(held){
   if(id==='pick')held.position.copy(grabFrom??placed).lerp(mid,smooth((time-.8)/.15));
   else if(id==='put'){if(time<.95)held.position.copy(mid);else{if(!setDown){setDown=mid.clone();fixture.position.x=setDown.x;fixture.position.z=setDown.z;const h=Math.max(.08,setDown.y-.21);fixture.scale.y=h/.55;fixture.position.y=h*.5;}held.position.copy(setDown);}}
   else held.position.copy(mid);
   if((id!=='pick'||time>.8)&&!(id==='put'&&time>=.95)){const axis=l.p.clone().sub(r.p);if(axis.x*axis.x+axis.z*axis.z>1e-5)held.rotation.y=Math.atan2(-axis.z,axis.x);}
  }
  if(parcel)parcel.position.copy(r.p).add(V(0,.075,0));
  if(life&&propFamily==='seat'&&life.book.visible){
   const tilt=id==='doze'?1.3:.95,n=V(0,Math.sin(tilt),-Math.cos(tilt)),right=V(1,0,0),up=V().crossVectors(n,right).normalize();
   life.book.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right.negate(),up.negate(),n));life.book.position.copy(mid).addScaledVector(n,.02);
   const u=(time%record.duration-3.25)/.4;life.page.visible=id==='read'&&u>0&&u<1;if(life.page.visible)life.page.rotation.y=Math.PI*smooth(u);
  }
  if(food){
   const t=time%record.duration;
   if(id==='bento'){food.position.copy(l.p).addScaledVector(l.n,.03);const mouth=CHAR.rig.wp[0].clone().add(V(0,-.06,.09));const k=clamp((r.p.y-food.position.y-.08)/Math.max(mouth.y-food.position.y-.08,.05)),d=food.position.clone().lerp(mouth,k).sub(r.p).normalize();life.food.sticks.position.copy(r.p).addScaledVector(d,-.01);life.food.sticks.quaternion.setFromUnitVectors(V(0,0,1),d);}
   else if(id==='bread'){food.position.copy(r.p).addScaledVector(r.n,.045).addScaledVector(r.f,.03);const k=1-((Math.floor(time/record.duration)+(t>.85?1:0))%5)*.16;food.scale.set(1.4*k,.85,Math.max(k,.4));}
   else{food.position.copy(r.p).addScaledVector(r.n,.05);const k=t<.65?0:t<1?(t-.65)/.35:t<1.5?1:t<1.85?1-(t-1.5)/.35:0;food.quaternion.setFromAxisAngle(V(1,0,0),-60*DEG*smooth(k)).multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS,Math.PI/2));}
  }
  // Original source contact times and effect recipes (life fxTick).
  if(DIR.fxOn&&life&&(id==='hammer'||id==='mine')){
   const times=id==='hammer'?[.74,1.99,3.24,4.47]:[.84,2.44,4.04,5.64];
   for(const [i,h] of times.entries()){
    const event=Math.floor(time/record.duration)*record.duration+h;
    if(prev<event&&time>=event){
     if(id==='hammer'){const p=local(life.face.getWorldPosition(V())),light=i===3?.5:1;burst(p,Math.round(10*light),{col:[HDR('#ffb04a',3),HDR('#fff1c2',3)],speed:[1.5,3.5],life:[.12,.35],size:[.006,.012],type:1,dir:V(0,1,0),spread:1.3,grav:6,stretch:.03});ANI.star(p,{size:.09*light,col:'#fff1c2',life:.16});ring(p.clone().setY(p.y-.02),{r0:.02,r1:.18,life:.14,col:'#ffc070',k:1.6,thick:.4});life.hot.color.copy(HDR('#ffb36a',2.4));}
     else{const p=local(life.spike.getWorldPosition(V()));rocks(p,5,{speed:[.8,2.2],up:[1.5,3],size:[.012,.03],life:.9});burst(p,6,{col:[HDR('#fff1c2',2.4)],speed:[1,2.5],life:[.08,.2],size:[.005,.01],type:1,dir:V(0,1,0),spread:1.2,grav:6,stretch:.02});dustRing(p.clone().setY(.05),3,.08,.5,'#8a8790',.12);}
    }
   }
   if(id==='hammer')life.hot.color.lerp(HDR('#ff7a2a',1.6),Math.min(dt*3,1));
  }
  if(groundThreat?.visible&&groundWindup){
   // The line stays at the resolver radius. Brighten only while it is a
   // warning; the strike replaces it with the authored impact.
   const progress=clamp((time-groundWindup.from)/(groundWindup.until-groundWindup.from));
   groundThreat.material.opacity=.62+.36*progress;
  }
  prev=time;frameFx(dt);
 }
 function advance(dt){if(SCREEN.hitstop>0){SCREEN.hitstop=Math.max(0,SCREEN.hitstop-dt);return 0;}return groundWindup&&prev<groundWindup.until?dt*groundWindup.rate:dt;}
 function finish(){
  endRitual(true);
  if(groundThreat)groundThreat.visible=false;
  groundWindup=null;
  DIR.trail?.stop();castPalette=null;castOwner=null;castAim=null;onCombatQuery=null;tail=0;SCREEN.hitstop=0;
  if(persistent){for(const [u,value] of glowMaterials)u.copy(value);glowMaterials.clear();}
  if(!persistent){for(const g of attached)g.visible=false;return;}
  settling=true;const W=DIR.wpn;if(W){W.setDissolve(1);equippedDissolve?.set(1);W.u.uWGlow.value=0;W.u.uSweep.value=-9;
   if(W.kind==='bow'){W.nock=false;W.drawT=0;W.draw=0;W.twang=0;W.str.mid.copy(W.str.rest);W.layString();}}
 }
 function idle(dt){
  if(!persistent)return;
  if(settling){syncEffectAnchors();frameFx(dt);settling=hasEffects();}
 }
 function hasEffects(){return !!(FX.list.length||PFX.n||SMOKE.n||DIR.trail?.samples.length||SCREEN.flash>.005||LIGHTS.some(L=>L.t<L.life&&(!L.shared||L.owner===scene)));}
 function clearEffects(){
  for(const fx of FX.list)removeFx(fx);
  FX.list.length=0;
  for(const particles of [PFX,SMOKE]){particles.n=0;particles.mesh.geometry.instanceCount=0;}
  for(const light of LIGHTS){if(light.shared&&light.owner!==scene)continue;light.t=light.life;light.l.intensity=0;light.owner=null;}
  if(DIR.trail){DIR.trail.stop();DIR.trail.samples.length=0;DIR.trail.mesh.geometry.setDrawRange(0,0);}
  SCREEN.hitstop=SCREEN.flash=0;
  if(overlay)overlay.style.opacity='0';
  if(groundThreat)groundThreat.visible=false;
  settling=false;
 }
 function setCarryVisibility(value,event){
  const W=DIR.wpn;if(!W)return;
  W.setDissolve(value);equippedDissolve?.set(value);
  if(!event||quality===0)return;
  syncEffectAnchors();const reveal=event==='reveal',count=reveal?6:5;
  const col=({sword:'#9ff0d8',greatsword:'#ffb36a',bow:'#ffd36e',wand:'#b9a8ff'})[W.kind]??'#fff3c4';
  const base=W.baseWorld(V()),tip=W.tipWorld(V());
  for(let i=0;i<count;i++){
   const u=(reveal?count-1-i:i)/Math.max(1,count-1);
   ANI.star(base.clone().lerp(tip,u),{size:reveal?.1:.08,col:i%2?'#ffffff':col,life:reveal?.4:.42,delay:i*(reveal?.035:.04),vel:V(0,reveal?0:.5,0),drag:0});
  }
  ring(base,{r0:(reveal?.18:.16)*.6,r1:(reveal?.18:.16)*1.2,life:reveal?.34:.3,col,k:2.2,thick:.12});settling=true;
 }
 function setVisible(value){if(DIR.wpn)DIR.wpn.group.visible=!!value;if(!worldEffects)scene.visible=!!value;if(overlay){overlay.style.display=value?'':'none';if(!value)overlay.style.opacity='0';}}
 function tickTail(dt){tail+=dt;frameFx(dt);return tail<5&&hasEffects();}
 function dispose(){
  endRitual(false);
  clearEffects();
  for(const slot of ghostPool)destroyGhostSlot(slot);ghostPool.length=0;
  for(const [u,value] of glowMaterials)u.copy(value);
  overlay?.remove();if(equippedPresentation){equippedPresentation.removeFromParent();equippedPresentation.geometry.dispose();equippedPresentation=null;}for(const g of attached)disposeGroup(g);for(const g of owned)disposeGroup(g);disposeGroup(scene);
  for(const x of [TOON_GRAD,ROCK_GEO,ROCK_MAT,SPIKE_GEO,ICE_MAT,ICE_CORE,ORB_GEO,...shared,...Object.values(CRACK_TEX)])disposeOne(x);
 }
 return {get effects(){return scene;},update,advance,change,begin,finish,idle,setVisible,setCarryVisibility,tickTail,hasEffects,clearEffects,dispose,actor,get weapon(){return DIR.wpn?.group??null;},get ritualFailed(){return ritualFailed;},get impactTime(){return MOVES[id]?.hit;},stats:()=>({sourceEvents:events.length,fired:fired.size,effects:FX.list.length,particles:PFX.n+SMOKE.n,weapon:DIR.wpn?.kind??null})};
}
