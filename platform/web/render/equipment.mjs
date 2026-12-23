export function equipmentModels({BufferAttribute,BufferGeometry,Matrix4,Vector3,Quaternion,Euler,CylinderGeometry,ConeGeometry,BoxGeometry,SphereGeometry}){
var COL = { steel: [0.8, 0.84, 0.88], dark: [0.36, 0.3, 0.26], wood: [0.5, 0.38, 0.26], brass: [0.72, 0.58, 0.34] };
function colored(geo, col) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(col, i * 3);
  geo.setAttribute("aCol", new BufferAttribute(c, 3));
  return geo;
}
function merge(parts) {
  const geos = parts.map(([g2, col2, m]) => colored(g2.applyMatrix4(m ?? new Matrix4()), col2));
  const n = geos.reduce((a, g2) => a + g2.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g2 of geos) {
    pos.set(g2.attributes.position.array, o);
    nor.set(g2.attributes.normal.array, o);
    col.set(g2.attributes.aCol.array, o);
    o += g2.attributes.position.array.length;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nor, 3));
  g.setAttribute("aCol", new BufferAttribute(col, 3));
  return g;
}
var T = (x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(...s));
function blade(len, w, th) {
  const g = new CylinderGeometry(w, w, len, 4, 1).applyMatrix4(T(0, len / 2, 0, 0, Math.PI / 4, 0, [1, 1, th / w]));
  const tip = new ConeGeometry(w, w * 2.6, 4).applyMatrix4(T(0, len + w * 1.3, 0, 0, Math.PI / 4, 0, [1, 1, th / w]));
  return [g, tip];
}
var MODELS = {
  dagger: () => {
    const [b, t] = blade(0.2, 0.022, 6e-3);
    return merge([[b, COL.steel], [t, COL.steel], [new BoxGeometry(0.09, 0.016, 0.022), COL.brass], [new CylinderGeometry(0.014, 0.016, 0.1, 6), COL.dark, T(0, -0.055, 0)], [new SphereGeometry(0.02, 6, 4), COL.brass, T(0, -0.11, 0)]]);
  },
  sword: () => {
    const [b, t] = blade(0.62, 0.026, 7e-3);
    return merge([[b, COL.steel], [t, COL.steel], [new BoxGeometry(0.16, 0.02, 0.03), COL.brass], [new CylinderGeometry(0.015, 0.017, 0.15, 6), COL.dark, T(0, -0.08, 0)], [new SphereGeometry(0.024, 6, 4), COL.brass, T(0, -0.16, 0)]]);
  },
  greatsword: () => {const [b,t]=blade(1.04,.055,.012);return merge([[b,COL.steel],[t,COL.steel],[new BoxGeometry(.24,.03,.05),COL.brass],[new CylinderGeometry(.022,.024,.28,8),COL.dark,T(0,-.14,0)],[new SphereGeometry(.03,8,6),COL.brass,T(0,-.29,0)]]);},
  wand: () => merge([[new CylinderGeometry(.025,.018,.85,8),COL.wood,T(0,.35,0)],[new SphereGeometry(.075,10,8),COL.brass,T(0,.82,0)],[new CylinderGeometry(.024,.024,.13,8),COL.dark,T(0,-.065,0)]]),
  bow: () => {const pts=[[0,-.62],[.13,-.42],[.20,-.20],[.22,0],[.20,.20],[.13,.42],[0,.62]],parts=[];for(let i=1;i<pts.length;i++){const [ax,ay]=pts[i-1],[bx,by]=pts[i];parts.push([new CylinderGeometry(.025,.025,Math.hypot(bx-ax,by-ay),6),COL.wood,T((ax+bx)/2-.22,(ay+by)/2,0,0,0,-Math.atan2(bx-ax,by-ay))]);}parts.push([new CylinderGeometry(.004,.004,1.24,5),COL.steel,T(-.22,0,0)]);return merge(parts);},
  hwando: () => {const [b,t]=blade(.72,.026,.007);return merge([[b,COL.steel,T(0,.11,0)],[t,COL.steel,T(0,.11,0)],[new CylinderGeometry(.04,.04,.008,10),COL.brass,T(0,.11,0)],[new CylinderGeometry(.015,.016,.25,8),COL.dark,T(0,-.01,0)]]);},
  jochong: () => {const lean=28*Math.PI/180;return merge([[new CylinderGeometry(.014,.016,1,8),COL.dark,T(-.03+.5*Math.sin(lean),.035+.5*Math.cos(lean),0,0,0,-lean)],[new CylinderGeometry(.02,.02,.2,8),COL.wood,T(-.03,-.05,0)]]);},
  axe: () => merge([
    [new CylinderGeometry(0.017, 0.02, 0.5, 6), COL.wood, T(0, 0.12, 0)],
    [new BoxGeometry(0.03, 0.09, 0.05), COL.dark, T(0, 0.33, 0.01)],
    [new CylinderGeometry(0.075, 0.075, 0.016, 12, 1, false, 0, Math.PI), COL.steel, T(0, 0.33, 0.04, Math.PI / 2, 0, 0, [1.1, 1, 1])]
  ])
};

return MODELS;
}
