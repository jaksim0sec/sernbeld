// Read-only, camera-facing health arcs for registered non-player combatants.
const NS='http://www.w3.org/2000/svg';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function centeredHealthSpan(current,maximum){
 if(!Number.isFinite(current)||!Number.isFinite(maximum)||maximum<=0)return null;
 const percent=clamp(current/maximum,0,1)*100;
 return {percent,offset:-(100-percent)/2};
}
function makeArc(root){
 const svg=document.createElementNS(NS,'svg');
 svg.setAttribute('viewBox','0 0 100 56');
 svg.setAttribute('aria-hidden','true');
 svg.classList.add('entity-health-arc');
 svg.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;';
 svg.style.display='none';
 const path=opacity=>{
  const p=document.createElementNS(NS,'path');
  for(const [k,v] of Object.entries({d:'M5 50 A45 45 0 0 1 95 50',pathLength:'100',fill:'none',stroke:'#fff','stroke-opacity':opacity,'stroke-width':'2.4','stroke-linecap':'round','vector-effect':'non-scaling-stroke'}))p.setAttribute(k,v);
  svg.append(p);return p;
 };
 const track=path('.12'),fill=path('.95');root.append(svg);
 return {svg,fill,track,label:null,mark:null,percent:null,width:null,pose:null,opacity:null,hidden:true};
}
// Optional rating of a combatant: {color, label, weight}. The arc takes its
// colour; the words stand above it once it is near enough to be read.
function rate(node,mark){
 if(node.mark!==mark){
  node.mark=mark;node.fill.setAttribute('stroke',mark?.color??'#fff');
  // Marked arcs lie on a dark edge, so that their colour holds over a meadow.
  const weight=mark?.weight??2.4;node.fill.setAttribute('stroke-width',String(weight));
  for(const [k,v] of mark?[['stroke','#12141c'],['stroke-opacity','.42'],['stroke-width',weight+1.8]]:[['stroke','#fff'],['stroke-opacity','.12'],['stroke-width',2.4]])node.track.setAttribute(k,String(v));
  node.label?.remove();node.label=null;node.size=null;
  if(mark?.label){
   const t=node.label=document.createElementNS(NS,'text');t.textContent=mark.label;
   for(const [k,v] of Object.entries({x:'50',y:'-3','text-anchor':'middle',fill:mark.color??'#fff',stroke:'rgba(18,20,28,.72)','stroke-width':'3','stroke-linejoin':'round','paint-order':'stroke','font-weight':'700','font-family':'inherit'}))t.setAttribute(k,v);
   node.svg.append(t);
  }
 }
 if(node.label&&node.size!==node.width){node.size=node.width;node.label.setAttribute('font-size',(1100/node.width).toFixed(1));node.label.style.display=node.width>=30?'':'none';}
}
function show(node,visible){
 if(node.hidden===!visible)return;
 node.hidden=!visible;node.svg.style.display=visible?'':'none';
}
function visibleGroup(group){
 if(!group?.parent)return false;
 for(let p=group;p;p=p.parent)if(!p.visible)return false;
 return true;
}
// `view` hands over a known page size; asking the page makes it lay itself out.
export function createEntityHealthArcs({root,registry,ray,view=null}){
 if(!root)throw Error('Missing entity health overlay root');
 const nodes=new Map();
 const hide=()=>{for(const node of nodes.values())show(node,false);};
 function update(camera,region,enabled,now){
  if(!enabled){hide();return;}
  const width=view?view.width:innerWidth,height=view?view.height:innerHeight,e=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
  const seen=new Set();let rayBudget=4;
  for(const entry of registry.list({region,capability:'combat'})){
   if(entry.kind==='player')continue;
   const {combat,stats}=entry.capabilities,actor=entry.ref;
   const id=entry.id;seen.add(id);
   let node=nodes.get(id);
   if(node&&node.actor!==actor){node.svg.remove();nodes.delete(id);node=null;}
   const conceal=()=>{if(node)show(node,false);};
   if(!stats||!combat.alive()||!visibleGroup(actor?.group)||!actor.B?.head){conceal();continue;}
   const span=centeredHealthSpan(stats.current('health'),stats.maximum('health'));
   if(!span||span.percent<=0){conceal();continue;}
   // Reject distant actors using cheap body coordinates before head projection.
   const body=combat.body(),c=camera.position;
   if(!Number.isFinite(body.height)||body.height<=0||Math.hypot(body.x-c.x,body.y-c.y,body.z-c.z)>25){conceal();continue;}
   // Read the animated head's world matrix after the scene render, not the nominal standing height.
   const m=actor.B.head.matrixWorld.elements,x=m[12],y=m[13]+body.height*.10,z=m[14];
   const vx=e[0]*x+e[4]*y+e[8]*z+e[12],vy=e[1]*x+e[5]*y+e[9]*z+e[13],vz=e[2]*x+e[6]*y+e[10]*z+e[14];
   const depth=-vz;
   if(!Number.isFinite(depth)||depth<camera.near||depth>=24){conceal();continue;}
   const cx=(p[0]*vx+p[8]*vz)/depth,cy=(p[5]*vy+p[9]*vz)/depth;
   if(!Number.isFinite(cx)||!Number.isFinite(cy)||Math.abs(cx)>1.1||Math.abs(cy)>1.1){conceal();continue;}
   if(!node){node=makeArc(root);node.actor=actor;node.nextRay=-Infinity;node.clear=!ray;nodes.set(id,node);}
   // Bound world-ray work; never reveal an untested new marker through walls.
   if(ray&&now>=node.nextRay&&rayBudget>0){
    rayBudget--;
    const dx=x-c.x,dy=y-c.y,dz=z-c.z,d=Math.hypot(dx,dy,dz);
    node.clear=d<.05||ray(c,{x:dx/d,y:dy/d,z:dz/d},d)>=d-.12;
    node.nextRay=now+180;
   }
   if(!node.clear){conceal();continue;}
   const diameter=Math.round(clamp(p[5]*height/(2*depth)*body.height*.39,22,100));
   if(diameter!==node.width){
    node.width=diameter;node.svg.style.width=diameter+'px';node.svg.style.height=diameter*.56+'px';
   }
   const pose='translate3d('+((cx*.5+.5)*width).toFixed(1)+'px,'+((.5-cy*.5)*height).toFixed(1)+'px,0) translate(-50%,-89.2857%)';
   rate(node,entry.mark??null);
   if(pose!==node.pose){node.pose=pose;node.svg.style.transform=pose;}
   const opacity=clamp((24-depth)/8,0,1).toFixed(2);
   if(opacity!==node.opacity){node.opacity=opacity;node.svg.style.opacity=opacity;}
   if(span.percent!==node.percent){
    node.percent=span.percent;
    node.fill.setAttribute('stroke-dasharray',span.percent+' 100');
    node.fill.setAttribute('stroke-dashoffset',String(span.offset));
   }
   show(node,true);
  }
  for(const [id,node] of nodes)if(!seen.has(id)){node.svg.remove();nodes.delete(id);}
 }
 return {update,hide,dispose(){for(const node of nodes.values())node.svg.remove();nodes.clear();}};
}
