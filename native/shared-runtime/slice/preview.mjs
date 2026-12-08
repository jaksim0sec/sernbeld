import {openSlice} from './web-host.mjs';
const status=document.querySelector('#status');
try{
 const dir=new URL('./build/content/',import.meta.url);
 const checked=async url=>{const r=await fetch(url);if(!r.ok)throw Error(url+' '+r.status);return r;};
 const [v,s,j,g]=await Promise.all([checked(new URL('../../../src/vendor/three-gltf.part.js',import.meta.url)).then(r=>r.text()),checked(new URL('movement.js',dir)).then(r=>r.text()),checked(new URL('scene.json',dir)).then(r=>r.text()),checked(new URL('blacksmith.glb',dir)).then(r=>r.arrayBuffer())]);
 const {T,Loader}=new Function(v+';return {T:three_module_exports,Loader:GLTFLoader};')();
 const host=await openSlice(s,j,g),scene=new T.Scene();scene.background=new T.Color('#a6b6b1');
 const render=new T.WebGLRenderer({antialias:true});render.setPixelRatio(Math.min(1.5,devicePixelRatio));document.body.prepend(render.domElement);
 const camera=new T.PerspectiveCamera(52,1,.05,100);
 scene.add(new T.HemisphereLight(0xffffff,0x8b8474,2));const sun=new T.DirectionalLight(0xfff0d5,2);sun.position.set(6,10,5);scene.add(sun);
 const model=await new Promise((resolve,reject)=>new Loader().parse(g,'',resolve,reject));scene.add(model.scene);
 const ground=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0x82927a}));ground.rotation.x=-Math.PI/2;scene.add(ground);
 // Explicit body collision marker, not a replacement character asset.
 const marker=new T.Mesh(new T.CylinderGeometry(.35,.35,1.72,24,1,true),new T.MeshBasicMaterial({color:0xffdd88,wireframe:true}));scene.add(marker);
 const keys=new Set();let sprint=false,jump=false;
 addEventListener('keydown',e=>{keys.add(e.key.toLowerCase());if(e.code==='Space'&&!e.repeat)jump=true;});
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>{keys.clear();jump=false;});
 for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);};b.onpointerup=b.onpointercancel=()=>keys.delete(b.dataset.key);}
 document.querySelector('#run').onclick=()=>{sprint=!sprint;document.querySelector('#run').textContent=sprint?'Walk':'Run';};document.querySelector('#jump').onclick=()=>{jump=true;};
 let last=performance.now(),acc=0;
 function frame(now){
  try{acc=Math.min(.1,acc+(now-last)/1000);last=now;let p=host.state();
   while(acc>=1/60){p=host.step(+keys.has('d')-+keys.has('a'),+keys.has('w')-+keys.has('s'),sprint||keys.has('shift'),jump);jump=false;acc-=1/60;}
   marker.position.set(p[0],p[1]+.86,p[2]);camera.position.set(p[0]+5,p[1]+5,p[2]+8);camera.lookAt(p[0],p[1]+1,p[2]);
   if(render.domElement.clientWidth!==innerWidth||render.domElement.clientHeight!==innerHeight){render.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
   render.render(scene,camera);status.textContent='V10 original GLB · QuickJS/WASM · legacy box-proxy movement\n'+p.slice(0,3).map(n=>n.toFixed(2)).join(', ')+' | stamina '+p[8].toFixed(1)+' | WASM heap '+Math.round(host.heapBytes()/1048576)+' MiB';
   requestAnimationFrame(frame);
  }catch(e){status.textContent=String(e);host.close();}
 }
 requestAnimationFrame(frame);addEventListener('pagehide',()=>host.close(),{once:true});
}catch(e){status.textContent=String(e);console.error(e);}
