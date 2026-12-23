import {createTownV14Layout,TOWN_V14_LAYOUT,TOWN_V14_YAW,townProject} from '../src/world/town-v14.js';
export function sourceMap(canvas,meta,heights,mask,host,player,onClose){
 const GRID_N=meta.nx,CFG={cell:meta.cell/1000,seaLevel:0},HALF=-meta.origin[0]/1000;
 const World={mask};
 function sampleClamped(x,z){
  const u=Math.max(0,Math.min(GRID_N-1,(x+HALF)/CFG.cell));
  const v=Math.max(0,Math.min(GRID_N-1,(z+HALF)/CFG.cell));
  const i=Math.min(GRID_N-2,Math.floor(u)),j=Math.min(GRID_N-2,Math.floor(v));
  const a=u-i,b=v-j,k=j*GRID_N+i,h=heights;
  return (a+b<=1?h[k]+a*(h[k+1]-h[k])+b*(h[k+GRID_N]-h[k]):
   h[k+GRID_N+1]+(1-a)*(h[k+GRID_N]-h[k+GRID_N+1])+(1-b)*(h[k+1]-h[k+GRID_N+1]))/1000;
 }
 var Minimap = class {
  constructor(canvas2, region) {
    this.canvas = canvas2;
    this.ctx = canvas2.getContext("2d", { alpha: false });
    this.region = region;
    this.size = 128;
    this.tileSize = 160;
    this.ppm = this.size / 220;
    this.tile = document.createElement("canvas");
    this.tileScale = 2;
    this.tile.width = this.tile.height = this.tileSize * this.tileScale;
    this.terrainTile = document.createElement("canvas");
    this.terrainTile.width = this.terrainTile.height = this.tileSize;
    this.terrainCtx = this.terrainTile.getContext("2d", {alpha:false});
    this.heights = new Float32Array(this.tileSize*this.tileSize);
    this.tctx = this.tile.getContext("2d", { alpha: false });
    this.cx = Number.NaN;
    this.cz = Number.NaN;
    this.lastDraw = -Infinity;
    this.regionLabel=document.getElementById("miniMapRegion");
    this.townBuildings=region.townV14?TOWN_V14_LAYOUT.buildings.map(b=>{
      const [x,z]=townProject(b.x,b.z);
      return {...b,x,z,yaw:TOWN_V14_YAW+b.rot*Math.PI/180};
    }):[];
    const kinds={smithy_01:"smith",guild_01:"guild",inn_01:"inn",store_01:"store"};
    this.landmarks=this.townBuildings.filter(b=>kinds[b.id]).map(b=>({...b,kind:kinds[b.id]}));
  }
  point(x, z) {
    return [(x - this.cx) * this.ppm + this.tileSize / 2, (z - this.cz) * this.ppm + this.tileSize / 2];
  }
  rebuild(x, z) {
    this.cx = Math.round(x / 16) * 16;
    this.cz = Math.round(z / 16) * 16;
    const ctx = this.tctx, n = this.tileSize, im = this.terrainCtx.createImageData(n,n), data = im.data;
    const mask = World.mask, gn = GRID_N, cell = CFG.cell, half = HALF, heights = this.heights;
    const clampMap=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      heights[j*n+i]=sampleClamped(this.cx+(i-n/2)/this.ppm,this.cz+(j-n/2)/this.ppm);
    }
    const ramp=[[0,153,163,128],[3,122,144,105],[28,99,127,91],[76,124,137,111],[150,156,155,137]];
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const wx=this.cx+(i-n/2)/this.ppm,wz=this.cz+(j-n/2)/this.ppm,idx=j*n+i,h=heights[idx];
      const gi=clampMap(Math.round((wx+half)/cell),0,gn-1),gj=clampMap(Math.round((wz+half)/cell),0,gn-1),m=(gj*gn+gi)*4;
      // Read the terrain provider directly instead of invoking collision queries per texel.
      const surface=host.water(wx,wz)??CFG.seaLevel;
      const wet=h<surface-.15;
      let r,g,b;
      if(wet){
        const depth=clampMap((surface-h)/18,0,1);
        r=59-depth*19;g=109-depth*29;b=113-depth*17;
      }else{
        let k=0;while(k<ramp.length-2&&h>ramp[k+1][0])k++;
        const a=ramp[k],b2=ramp[k+1],t=clampMap((h-a[0])/(b2[0]-a[0]),0,1);
        r=a[1]+(b2[1]-a[1])*t;g=a[2]+(b2[2]-a[2])*t;b=a[3]+(b2[3]-a[3])*t;
        if(mask&&wx>=-half&&wx<=half&&wz>=-half&&wz<=half){
          if(mask[m+3]>140){r=r*.35+149*.65;g=g*.35+150*.65;b=b*.35+133*.65;}
          else if(mask[m+1]>145||mask[m]>145){r=r*.55+164*.45;g=g*.55+155*.45;b=b*.55+119*.45;}
        }
        const dx=heights[j*n+Math.min(n-1,i+1)]-heights[j*n+Math.max(0,i-1)];
        const dz=heights[Math.min(n-1,j+1)*n+i]-heights[Math.max(0,j-1)*n+i];
        const shade=clampMap((dx+dz)*2.1,-17,17);r+=shade;g+=shade;b+=shade;
      }
      const k=idx*4;data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=255;
    }
    this.terrainCtx.putImageData(im,0,0);
    ctx.save();
    ctx.setTransform(this.tileScale,0,0,this.tileScale,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(this.terrainTile,0,0,n,n);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const roads=this.region.townV14
      ? [...(World.roads||[]),...this.region.townV14.streets.map(s=>({pts:s.worldPts,width:s.w}))]
      : [...(World.roads||[]),...(World.kaelPaths||[])];
    for (const road of roads) {
      if (!road.pts || road.pts.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < road.pts.length; i++) {
        const p = this.point(road.pts[i][0], road.pts[i][1]);
        if (!i) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      const width = Math.max(1.25, (Number.isFinite(road.width)?road.width:3) * this.ppm * .82);
      ctx.strokeStyle = "rgba(91,91,65,.53)";
      ctx.lineWidth = width + 1.25;
      ctx.stroke();
      ctx.strokeStyle = "#d5c7a0";
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (const terrace of (this.region.townV14 ? [] : TERRACES)) {
      ctx.beginPath();
      terrace.poly.forEach((p, i) => {
        const q = this.point(p[0], p[1]);
        if (!i) ctx.moveTo(q[0], q[1]);
        else ctx.lineTo(q[0], q[1]);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(185,190,174,.25)";
      ctx.fill();
      ctx.strokeStyle = "rgba(232,237,221,.69)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (const building of (this.region.townV14 ? this.townBuildings : [...BUILDINGS, ...SKYLINE_BUILDINGS])) {
      const p = this.point(building.x, building.z);
      if (p[0] < -16 || p[0] > n + 16 || p[1] < -16 || p[1] > n + 16) continue;
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(-(building.yaw || 0));
      ctx.fillStyle = "#d4cbb5";
      ctx.fillRect(-building.w * this.ppm / 2, -building.d * this.ppm / 2, building.w * this.ppm, building.d * this.ppm);
      ctx.strokeStyle = "rgba(75,79,63,.78)";
      ctx.lineWidth = .7;
      ctx.strokeRect(-building.w * this.ppm / 2, -building.d * this.ppm / 2, building.w * this.ppm, building.d * this.ppm);
      ctx.restore();
    }
    for (const pier2 of (this.region.townV14 ? [] : PIERS)) {
      const a = this.point(pier2.a[0], pier2.a[1]), b = this.point(pier2.b[0], pier2.b[1]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = "#ad9876";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }
  drawLandmark(ctx,kind,x,y) {
    ctx.save();ctx.translate(x,y);ctx.fillStyle="rgba(32,47,43,.88)";
    ctx.beginPath();ctx.arc(0,0,6.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fcf7e7";ctx.lineWidth=1.25;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();
    if(kind==="smith"){
      ctx.moveTo(-3.7,-1.8);ctx.lineTo(0,-4);ctx.lineTo(3,-1.4);ctx.lineTo(1,0);ctx.lineTo(-2.5,-2.4);ctx.moveTo(.3,-.6);ctx.lineTo(-2.6,3.5);
    }else if(kind==="guild"){
      ctx.moveTo(-2.8,3.8);ctx.lineTo(-2.8,-3.8);ctx.lineTo(3,-3.8);ctx.lineTo(1.5,-1.5);ctx.lineTo(3,.6);ctx.lineTo(-2.8,.6);
    }else if(kind==="inn"){
      ctx.moveTo(-4,3);ctx.lineTo(-4,-3);ctx.moveTo(-4,1.4);ctx.lineTo(4,1.4);ctx.lineTo(4,3);ctx.moveTo(-4,-.8);ctx.lineTo(-1,-.8);ctx.lineTo(-1,1.4);ctx.moveTo(-1,-.8);ctx.lineTo(3.7,-.8);ctx.lineTo(4,1.4);
    }else{
      ctx.moveTo(-3,-1.7);ctx.lineTo(3,-1.7);ctx.lineTo(3.8,3.4);ctx.lineTo(-3.8,3.4);ctx.closePath();ctx.moveTo(-1.6,-1.7);ctx.quadraticCurveTo(-1.6,-5,0,-4);ctx.quadraticCurveTo(1.6,-5,1.6,-1.7);
    }
    ctx.stroke();ctx.restore();
  }
  update(player, now) {
    if (now - this.lastDraw < 66) return;
    if (!(now - this.measured < 1000)) {this.measured = now;this.shownWidth = this.canvas.clientWidth;}
    const pixelSize=Math.min(384,Math.max(this.size,Math.round((this.shownWidth||this.size)*Math.min(2,globalThis.devicePixelRatio||1))));
    const resized=this.canvas.width!==pixelSize||this.canvas.height!==pixelSize;
    this.lastDraw = now;
    if(resized)this.canvas.width=this.canvas.height=pixelSize;
    const { x, z } = player.pos;
    if(!Number.isFinite(x)||!Number.isFinite(z))return;
    const bounds=this.region.townV14?.bounds;
    const inTown=!!bounds&&x>=bounds.x0&&x<=bounds.x1&&z>=bounds.z0&&z<=bounds.z1;
    const label=inTown?"시작 마을":this.region.name;
    if(this.regionLabel.textContent!==label)this.regionLabel.textContent=label;
    if (!Number.isFinite(this.cx) || Math.hypot(x - this.cx, z - this.cz) > 20) this.rebuild(x, z);
    const ctx = this.ctx, n = this.size;
    const scale=this.canvas.width/n;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.clearRect(0, 0, n, n);
    const sx = (this.tileSize - n) / 2 + (x - this.cx) * this.ppm;
    const sy = (this.tileSize - n) / 2 + (z - this.cz) * this.ppm;
    const tileScale=this.tileScale;
    ctx.drawImage(this.tile, sx*tileScale, sy*tileScale, n*tileScale, n*tileScale, 0, 0, n, n);
    const center=n/2,markerRadius=n*.42;
    const occupied=[[center,center,9]];
    let target=null;
    if(this.target&&Number.isFinite(this.target.x)&&Number.isFinite(this.target.z)){
      const dx=(this.target.x-x)*this.ppm,dz=(this.target.z-z)*this.ppm,len=Math.hypot(dx,dz);
      let r=markerRadius;
      // North label occupies only the top few pixels; no artificial text-exclusion band.
      const f=Math.min(1,r/Math.max(1,len));
      target={px:center+dx*f,py:center+dz*f,dx,dz,off:len>r};
      occupied.push([target.px,target.py,7]);
    }
    for (const w of this.region.waypoints || []) {
      if (!w.discovered) continue;
      const px2 = n / 2 + (w.x - x) * this.ppm, py2 = n / 2 + (w.z - z) * this.ppm;
      if(Math.hypot(px2-center,py2-center)>markerRadius ||occupied.some(([a,b,r])=>Math.hypot(px2-a,py2-b)<r+3.5))continue;
      occupied.push([px2,py2,3.5]);
      ctx.beginPath();
      ctx.arc(px2, py2, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = "#e3ece6";
      ctx.fill();
      ctx.strokeStyle = "#356b78";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const nearby=this.landmarks.map(b=>({b,px:center+(b.x-x)*this.ppm,py:center+(b.z-z)*this.ppm}))
      .filter(p=>Math.hypot(p.px-center,p.py-center)<=markerRadius-5)
      .sort((a,b)=>Math.hypot(a.px-center,a.py-center)-Math.hypot(b.px-center,b.py-center));
    for(const {b,px,py} of nearby){
      if(occupied.some(([a,c,r])=>Math.hypot(px-a,py-c)<r+7.5))continue;
      this.drawLandmark(ctx,b.kind,px,py);occupied.push([px,py,7]);
    }
    if(target){
      ctx.save();ctx.translate(target.px,target.py);ctx.fillStyle="#f6dc9a";ctx.strokeStyle="#584b31";ctx.lineWidth=1.4;
      ctx.beginPath();
      if(target.off){
        ctx.rotate(Math.atan2(target.dz,target.dx)+Math.PI/2);
        ctx.moveTo(0,-6);ctx.lineTo(4,3);ctx.lineTo(0,1);ctx.lineTo(-4,3);
      }else{
        ctx.moveTo(0,-4.8);ctx.lineTo(4,0);ctx.lineTo(0,4.8);ctx.lineTo(-4,0);
      }
      ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
    }
    ctx.save();
    ctx.translate(n / 2, n / 2);
    ctx.rotate(-player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.1, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.1, 6);
    ctx.closePath();
    ctx.fillStyle = "#f7ffff";
    ctx.strokeStyle = "rgba(28,52,49,.94)";
    ctx.lineJoin="round";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
};

 const region={name:meta.name??'세른벨드',waypoints:meta.waypoints??[],townV14:createTownV14Layout()};
 const map=new Minimap(canvas,region);
 if(!player)return {map,fullMap:null};
 // Use the same terrain and town geometry as the minimap. Other source overlays
 // and authoritative waypoint discovery/travel are not connected yet.
 World.kaelPaths=region.townV14.streets.map(s=>({pts:s.worldPts,width:s.w}));
 const BUILDINGS=map.townBuildings,TERRACES=[],SKYLINE_BUILDINGS=[],PIERS=[];
 var WorldMapPanel = class {
  constructor({ player, region, onTravel, onClose = () => {
  }, onTarget = () => {
  } }) {
    this.player = player;
    this.region = region;
    this.onTravel = onTravel;
    this.onClose = onClose;
    this.onTarget = onTarget;
    this.root = document.getElementById("worldMap");
    this.stage = document.getElementById("worldMapStage");
    this.canvas = document.getElementById("worldMapCanvas");
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.zoom = 1;
    this.cx = 0;
    this.cz = 0;
    this.selected = null;
    this.target = null;
    this.raster = null;
    this.pointers = /* @__PURE__ */ new Map();
    this.dragged = false;
    this.lastRender = 0;
    this.needsDraw = true;
    this.els = { position: document.getElementById("mapPosition"), count: document.getElementById("mapDiscovered"), list: document.getElementById("mapWaypoints"), name: document.getElementById("mapSelectedName"), desc: document.getElementById("mapSelectedDesc"), target: document.getElementById("mapTargetBtn"), travel: document.getElementById("mapTravelBtn"), scale: document.getElementById("mapScale") };
    document.getElementById("mapClose").addEventListener("click", () => this.close());
    document.getElementById("mapZoomIn").addEventListener("click", () => this.changeZoom(1.45));
    document.getElementById("mapZoomOut").addEventListener("click", () => this.changeZoom(1 / 1.45));
    document.getElementById("mapRecenter").addEventListener("click", () => this.recenter());
    this.els.target.addEventListener("click", () => {
      if (!this.selected) return;
      this.target = { ...this.selected };
      this.onTarget(this.target.name);
      this.updateDetails();
      this.draw();
    });
    this.els.travel.addEventListener("click", () => {
      const w = this.selected;
      if (w?.kind !== "waypoint" || !this.discovered().some((v) => v.name === w.name)) return;
      this.onTravel(w.name);
      this.close();
    });
    this.stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.changeZoom(e.deltaY < 0 ? 1.23 : 1 / 1.23);
    }, { passive: false });
    this.stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      this.stage.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) this.dragged = false;
      if (this.pointers.size === 2) {
        const a = [...this.pointers.values()];
        this.pinchDistance = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        this.dragged = true;
      }
    });
    this.stage.addEventListener("pointermove", (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        const a = [...this.pointers.values()], dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (this.pinchDistance > 0 && dist > 0) this.changeZoom(dist / this.pinchDistance);
        this.pinchDistance = dist;
        this.dragged = true;
      } else if (Math.abs(dx) + Math.abs(dy) > 0) {
        this.cx -= dx / this.scale();
        this.cz -= dy / this.scale();
        this.clampCenter();
        if (Math.abs(dx) + Math.abs(dy) > 2) this.dragged = true;
        this.draw();
      }
    });
    const end = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const canSelect = this.pointers.size === 1 && !this.dragged && e.type === "pointerup";
      this.pointers.delete(e.pointerId);
      this.pinchDistance = 0;
      if (canSelect) this.selectAt(e.clientX, e.clientY);
    };
    this.stage.addEventListener("pointerup", end);
    this.stage.addEventListener("pointercancel", end);
    addEventListener("resize", () => {
      if (this.isOpen()) this.draw();
    });
  }
  isOpen() {
    return !this.root.hidden;
  }
  discovered() {
    return (this.region.waypoints??[]).filter(point=>point.discovered);
  }
  open() {
    document.querySelectorAll(".panel").forEach((p) => p.hidden = true);
    this.root.hidden = false;
    this.els.position.textContent = `X ${Math.round(this.player.pos.x)} \xB7 Z ${Math.round(this.player.pos.z)}`;
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1;
    this.refreshList();
    this.updateDetails();
    this.draw();
    document.getElementById("mapClose").focus({ preventScroll: true });
  }
  close() {
    if (!this.isOpen()) return;
    this.root.hidden = true;
    this.pointers.clear();
    this.onClose();
    document.getElementById("hudMapOpen").focus({ preventScroll: true });
  }
  scale() {
    const w = this.stage.clientWidth || 1, h = this.stage.clientHeight || 1;
    return Math.max(0.01, Math.min(w, h) * 0.88 / (HALF * 2) * this.zoom);
  }
  changeZoom(factor) {
    this.zoom = Math.max(1, Math.min(14, this.zoom * factor));
    this.clampCenter();
    this.draw();
  }
  recenter() {
    this.cx = this.player.pos.x;
    this.cz = this.player.pos.z;
    this.zoom = Math.max(1.65, this.zoom);
    this.clampCenter();
    this.draw();
  }
  clampCenter() {
    const b = HALF * 1.06;
    this.cx = Math.max(-b, Math.min(b, this.cx));
    this.cz = Math.max(-b, Math.min(b, this.cz));
  }
  screen(x, z) {
    const s = this.scale();
    return [(x - this.cx) * s + this.stage.clientWidth / 2, (z - this.cz) * s + this.stage.clientHeight / 2];
  }
  world(px2, py2) {
    const s = this.scale();
    return { x: this.cx + (px2 - this.stage.clientWidth / 2) / s, z: this.cz + (py2 - this.stage.clientHeight / 2) / s };
  }
  selectAt(clientX, clientY) {
    const rect = this.stage.getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
    const found = this.discovered();
    let hit = null, best = 24;
    for (const w of found) {
      const [sx, sy] = this.screen(w.x, w.z), d = Math.hypot(x - sx, y - sy);
      if (d < best) {
        best = d;
        hit = w;
      }
    }
    if (hit) this.selectWaypoint(hit);
    else {
      const p = this.world(x, y);
      if (Math.abs(p.x) > HALF || Math.abs(p.z) > HALF) return;
      this.selected = { kind: "pin", name: "\uC784\uC2DC \uD45C\uC2DD", x: Math.round(p.x), z: Math.round(p.z) };
      this.refreshList();
      this.updateDetails();
      this.draw();
    }
  }
  selectWaypoint(w) {
    this.selected = { name: w.name, x: w.x, z: w.z, kind: "waypoint" };
    this.cx = w.x;
    this.cz = w.z;
    this.zoom = Math.max(this.zoom, 1.8);
    this.clampCenter();
    this.refreshList();
    this.updateDetails();
    this.draw();
  }
  refreshList() {
    this.els.count.textContent='발견 기능 미연결';
    this.els.list.textContent='웨이포인트 발견 기능은 아직 이식되지 않았어.';
  }
  updateDetails() {
    const s = this.selected;
    this.els.name.textContent = s?.name || "\uC9C0\uB3C4\uB97C \uB20C\uB7EC \uC120\uD0DD";
    const dist = s ? Math.round(Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z)) : 0;
    this.els.desc.textContent = s ? `${s.kind === "pin" ? "\uC0AC\uC6A9\uC790 \uC9C0\uC815 \uC704\uCE58" : "\uBC1C\uACAC\uD55C \uC6E8\uC774\uD3EC\uC778\uD2B8"} \xB7 \uD604\uC7AC \uC704\uCE58\uC5D0\uC11C ${dist}m` : "\uBC1C\uACAC\uD55C \uC9C0\uC810\uC744 \uC120\uD0DD\uD558\uAC70\uB098 \uC9C0\uB3C4\uB97C \uB20C\uB7EC \uD45C\uC2DD\uC744 \uB0A8\uAE38 \uC218 \uC788\uC5B4";
    this.els.target.disabled = !s;
    this.els.target.textContent = s && this.target && s.x === this.target.x && s.z === this.target.z ? "\uD45C\uC2DC \uC911" : "\uBAA9\uC801\uC9C0 \uD45C\uC2DC";
    this.els.travel.disabled = !(s?.kind === "waypoint" && this.discovered().some((w) => w.name === s.name));
  }
  makeRaster() {
    if (this.raster) return;
    const c = document.createElement("canvas"), n = 384;
    c.width = c.height = n;
    const ctx = c.getContext("2d", { alpha: false }), image = ctx.createImageData(n, n), d = image.data;
    const mask = World.mask, gn = GRID_N, cell = CFG.cell;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -HALF + (i + 0.5) * HALF * 2 / n, z = -HALF + (j + 0.5) * HALF * 2 / n;
      const h = sampleClamped(x, z);
      const gi = Math.max(0, Math.min(gn - 1, Math.round((x + HALF) / cell))), gj = Math.max(0, Math.min(gn - 1, Math.round((z + HALF) / cell))), m = (gj * gn + gi) * 4;
      let r = 43, g = 76, b = 95;
      if (h >= 0) {
        if (h < 4) {
          r = 173;
          g = 166;
          b = 140;
        } else if (h < 26) {
          r = 88;
          g = 131;
          b = 110;
        } else if (h < 70) {
          r = 106;
          g = 145;
          b = 123;
        } else {
          r = 137;
          g = 157;
          b = 140;
        }
        const shade2 = Math.max(-14, Math.min(15, (h % 21 - 10) * 0.55));
        r += shade2;
        g += shade2;
        b += shade2;
        if (mask) {
          if (mask[m + 3] > 140) {
            r = 157;
            g = 162;
            b = 151;
          } else if (mask[m + 1] > 145) {
            r = 166;
            g = 165;
            b = 135;
          } else if (mask[m] > 145) {
            r = 169;
            g = 154;
            b = 126;
          }
        }
      }
      const o = (j * n + i) * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    this.raster = c;
  }
  draw() {
    if (!this.isOpen()) return;
    const w = Math.max(1, Math.round(this.stage.clientWidth)), h = Math.max(1, Math.round(this.stage.clientHeight));
    const dpr = Math.min(1.5, devicePixelRatio || 1), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#203c50";
    ctx.fillRect(0, 0, w, h);
    this.makeRaster();
    const [ix, iz] = this.screen(-HALF, -HALF), s = this.scale(), full = 2 * HALF * s;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.raster, ix, iz, full, full);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const road of [...(World.roads || []), ...(World.kaelPaths || [])]) {
      if (!road.pts || road.pts.length < 2) continue;
      ctx.beginPath();
      road.pts.forEach((p, i) => {
        const [x, y] = this.screen(p[0], p[1]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = "rgba(233,223,183,.75)";
      ctx.lineWidth = Math.max(0.85, Math.min(9, (road.width || 4) * s * 0.85));
      ctx.stroke();
    }
    for (const t of TERRACES) {
      ctx.beginPath();
      t.poly.forEach((p, i) => {
        const [x, y] = this.screen(p[0], p[1]);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(211,212,193,.30)";
      ctx.fill();
      ctx.strokeStyle = "rgba(234,233,217,.61)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (this.zoom >= 1.55) {
      for (const b of [...BUILDINGS, ...SKYLINE_BUILDINGS]) {
        const [x, y] = this.screen(b.x, b.z);
        if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-(b.yaw || 0));
        ctx.fillStyle = "#e4d9c5";
        ctx.fillRect(-(b.w || 5) * s / 2, -(b.d || 5) * s / 2, (b.w || 5) * s, (b.d || 5) * s);
        ctx.restore();
      }
    }
    for (const pier2 of PIERS) {
      const [x, y] = this.screen(pier2.a[0], pier2.a[1]), [ex, ey] = this.screen(pier2.b[0], pier2.b[1]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = "#baa987";
      ctx.lineWidth = Math.max(1.5, 4 * s);
      ctx.stroke();
    }
    if (this.target) {
      const [tx, ty] = this.screen(this.target.x, this.target.z), [px3, py3] = this.screen(this.player.pos.x, this.player.pos.z);
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(px3, py3);
      ctx.lineTo(tx, ty);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(175,244,230,.83)";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const mark of this.discovered()) {
      const [x, y] = this.screen(mark.x, mark.z);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      const selected = this.selected?.kind === "waypoint" && this.selected.name === mark.name;
      ctx.beginPath();
      ctx.arc(x, y, selected ? 7 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "#adebdc" : "#f7ffff";
      ctx.fill();
      ctx.strokeStyle = "#264f62";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = "600 11px " + getComputedStyle(document.documentElement).fontFamily;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(13,37,43,.88)";
      ctx.strokeText(mark.name, x, y - 15);
      ctx.fillStyle = "#f7ffff";
      ctx.fillText(mark.name, x, y - 15);
    }
    if (this.selected?.kind === "pin") {
      const [x, y] = this.screen(this.selected.x, this.selected.z);
      ctx.strokeStyle = "#dff9ed";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.moveTo(x - 12, y);
      ctx.lineTo(x + 12, y);
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x, y + 12);
      ctx.stroke();
    }
    const [px2, py2] = this.screen(this.player.pos.x, this.player.pos.z);
    ctx.save();
    ctx.translate(px2, py2);
    ctx.rotate(-this.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(7, 9);
    ctx.lineTo(0, 5);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fillStyle = "#c0fff8";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#193e4d";
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    const metres = Math.round(100 / this.scale());
    this.els.scale.textContent = `\uBD81\uCABD \u2191 \xB7 100px \u2248 ${metres}m`;
  }
  update(now) {
    if (!this.isOpen() || now - this.lastRender < 250) return;
    this.lastRender = now;
    this.els.position.textContent = `X ${Math.round(this.player.pos.x)} \xB7 Z ${Math.round(this.player.pos.z)}`;
    this.updateDetails();
    this.draw();
  }
};

 const fullMap=new WorldMapPanel({player,region,onClose,onTravel:()=>{}});
 fullMap.els.travel.hidden=true;
 fullMap.root.querySelector('.world-map-aside-footer').textContent='실제 지역 지형과 마을 도로를 표시해. 웨이포인트 발견과 빠른 이동은 아직 연결되지 않았어.';
 return {map,fullMap};
}
