// A thrown body. The arena owns where it flies; this owns how it flies: joints
// are point masses that keep their own momentum, so the struck part leads and
// the limbs trail, turn, hit the ground and come to rest. Presentation only.
const G=18,H=1/120;
export const P=Object.freeze({shoulderL:0,shoulderR:1,hipL:2,hipR:3,head:4,elbowL:5,elbowR:6,wristL:7,wristR:8,kneeL:9,kneeR:10,ankleL:11,ankleR:12});
const N=13,CORE=5;
//             shoulders hips  head elbows wrists knees ankles
const mass=    [5,5,       6,6,  4,  1.6,1.6, .9,.9, 3,3,  1.6,1.6];
const size=    [.12,.12,   .12,.12,.13,.055,.055,.05,.05,.075,.075,.06,.06];
const follow=  [1.06,1.06, .98,.98,.86,.62,.62,.3,.3,  .66,.66,.32,.32]; // share of the blow each part takes at once
const total=mass.reduce((a,b)=>a+b);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const n=len(a)||1;return [a[0]/n,a[1]/n,a[2]/n];},mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
// joints: N world points of the pose the blow met. ground(x,z) gives height.
export function createTumble(joints,ground,{impact=()=>{},random=Math.random}={}){
 const x=joints.map(p=>[...p]),v=x.map(()=>[0,0,0]),prev=x.map(()=>[0,0,0]);
 const d=(i,j)=>len(sub(x[i],x[j]));
 const rods=[[0,1],[2,3],[0,2],[1,3],[0,3],[1,2],[4,0],[4,1],[0,5],[1,6],[5,7],[6,8],[2,9],[3,10],[9,11],[10,12]].map(([i,j])=>[i,j,d(i,j),i<CORE&&j<CORE?1:1]);
 // The neck gives, within limits.
 const arm=Math.max(.4,(rods[8][2]+rods[10][2]+rods[9][2]+rods[11][2])/2),leg=(rods[12][2]+rods[14][2]+rods[13][2]+rods[15][2])/2,torso=len(sub(mid(x[0],x[1]),mid(x[2],x[3])));
 const limits=[[4,2,torso*1.08,9],[4,3,torso*1.08,9],[0,7,arm*.36,arm*.985],[1,8,arm*.36,arm*.985],[2,11,leg*.4,leg*.985],[3,12,leg*.4,leg*.985],[9,0,torso*.55,9],[10,1,torso*.55,9],[9,10,.17,9],[11,12,.15,9],[7,4,.2,9],[8,4,.2,9],[5,3,.2,9],[6,2,.2,9]];
 let owed=0,age=0,still=0,offset=null,tone=1,grounded=false,cool=0,asleep=false,landed=0;
 const centre=a=>{const c=[0,0,0];for(let i=0;i<N;i++)for(let k=0;k<3;k++)c[k]+=a[i][k]*mass[i]/total;return c;};
 function separate(i,j,low,high){
  const e=sub(x[j],x[i]),n=len(e)||1e-6,want=n<low?low:n>high?high:0;if(!want)return;
  const wi=1/mass[i],wj=1/mass[j],s=(n-want)/n/(wi+wj);
  for(let k=0;k<3;k++){x[i][k]+=e[k]*s*wi;x[j][k]-=e[k]*s*wj;}
 }
 // Body axes: right of the character is -x of the rig, so left points along +x.
 function axes(){
  const left=unit(sub(mid(x[0],x[2]),mid(x[1],x[3]))),up0=sub(mid(x[0],x[1]),mid(x[2],x[3])),front=unit(cross(left,up0)),up=cross(front,left);
  return {left,up,front};
 }
 const push=(i,a,s)=>{for(let k=0;k<3;k++)x[i][k]+=a[k]*s;};
 function anatomy(){
  const {left,front}=axes();
  for(const [hip,knee,ankle,side] of [[2,9,11,1],[3,10,12,-1]]){
   // Knees open forward only; thighs neither far behind nor across.
   const out=dot(sub(x[knee],mid(x[hip],x[ankle])),front);if(out<.035){push(knee,front,(.035-out)*.5);push(hip,front,(out-.035)*.12);push(ankle,front,(out-.035)*.3);}
   const t=sub(x[knee],x[hip]),n=len(t),behind=dot(t,front)+n*.4;if(behind<0)push(knee,front,-behind*.6);
   const side_=dot(t,left)*side;if(side_<-n*.12)push(knee,left,side*(-n*.12-side_)*.6);else if(side_>n*.7)push(knee,left,side*(n*.7-side_)*.6);
  }
  for(const [shoulder,elbow,wrist,side] of [[0,5,7,1],[1,6,8,-1]]){
   const out=dot(sub(x[elbow],mid(x[shoulder],x[wrist])),front);if(out>-.02)push(elbow,front,(-.02-out)*.4);
   const across=dot(sub(x[elbow],x[shoulder]),left)*side;if(across<-.06)push(elbow,left,side*(-.06-across)*.6);
  }
 }
 // What is left of the will: arms and legs are drawn a little towards the body.
 function hold(){
  if(tone<.02)return;const {left,up,front}=axes(),k=.035*tone;
  for(const [root,joint,end,side,a,b] of [[0,5,7,1,[.5,-.5,.35],[.35,.15,.85]],[1,6,8,-1,[.5,-.5,.35],[.35,.15,.85]],[2,9,11,1,[.16,-.72,.6],[.05,-.9,-.42]],[3,10,12,-1,[.22,-.85,.3],[.08,-.85,-.5]]]){
   const l1=d(root,joint),l2=d(joint,end),dir=q=>unit([0,1,2].map(i=>left[i]*q[0]*side+up[i]*q[1]+front[i]*q[2])),p=dir(a),q=dir(b);
   for(let i=0;i<3;i++){const j=x[root][i]+p[i]*l1;x[joint][i]+=(j-x[joint][i])*k;x[end][i]+=(j+q[i]*l2-x[end][i])*k;}
  }
 }
 // velocity: the arena's. turn: backward somersault, twist: about the spine (rad/s).
 function strike(velocity,{turn=0,twist=0}={}){
  asleep=false;still=0;landed=0;tone=.55;grounded=false;
  const c=centre(x),flat=Math.hypot(velocity[0],velocity[2]),away=flat>.05?[velocity[0]/flat,0,velocity[2]/flat]:[0,0,0],w=cross([0,1,0],away).map((q,k)=>q*turn+(k===1?twist:0));
  for(let i=0;i<N;i++){
   const spin=cross(w,sub(x[i],c)),jitter=i>=CORE?.5:0;
   for(let k=0;k<3;k++)v[i][k]=v[i][k]*.35+velocity[k]*follow[i]+spin[k]*(i<CORE?1:.75)+(random()-.5)*jitter;
  }
  offset=[c[0],c[1],c[2]];
 }
 function substep(root,velocity,airborne){
  for(let i=0;i<N;i++){v[i][1]-=G*H;const drag=i<CORE?.9995:.996;for(let k=0;k<3;k++){v[i][k]*=drag;prev[i][k]=x[i][k];x[i][k]+=v[i][k]*H;}}
  hold();
  const touching=[];
  for(let n=0;n<7;n++){
   for(const [i,j,l] of rods)separate(i,j,l,l);
   for(const [i,j,a,b] of limits)separate(i,j,a,b);
   if(n%2===0)anatomy();
   for(let i=0;i<N;i++){const y=ground(x[i][0],x[i][2])+size[i];if(x[i][1]<y){x[i][1]=y;touching[i]=true;}}
  }
  let hit=0,at=null;
  for(let i=0;i<N;i++){
   const fall=v[i][1];
   for(let k=0;k<3;k++)v[i][k]=(x[i][k]-prev[i][k])/H;
   if(!touching[i])continue;
   if(i<CORE&&fall<-2.4){v[i][1]=Math.max(v[i][1],-fall*.34);if(-fall>hit){hit=-fall;at=x[i];}}
   else v[i][1]=Math.min(v[i][1],.6);
   // Skin and cloth drag; the turn that follows is the roll.
   const grip=i<CORE?.93:.9;v[i][0]*=grip;v[i][2]*=grip;
   if(i<CORE)grounded=true;
  }
  cool-=H;if(hit&&cool<=0){cool=.18;landed||=1e-6;impact(hit,at);}
  // The whole keeps to the arena's flight; only the parts are free.
  const c=centre(x),m=centre(v),k=airborne&&!grounded?1:.35;
  offset[0]+=(root[0]-offset[0])*.03;offset[2]+=(root[2]-offset[2])*.03;
  const dx=(root[0]-c[0])*.22,dz=(root[2]-c[2])*.22,ux=(velocity[0]-m[0])*k,uz=(velocity[2]-m[2])*k,uy=airborne&&!grounded?(velocity[1]-m[1])*.5:0;
  for(let i=0;i<N;i++){x[i][0]+=dx;x[i][2]+=dz;v[i][0]+=ux;v[i][2]+=uz;v[i][1]+=uy;}
  if(landed)landed+=H;
  tone=grounded?Math.max(0,tone-H*2.5):tone;
 }
 function step(dt,root,velocity,airborne){
  age+=dt;if(asleep){for(const p of x){p[0]+=root[0]-asleep[0];p[2]+=root[2]-asleep[2];}asleep=[...root];return;}
  owed=Math.min(.1,owed+dt);
  for(;owed>=H-1e-9;owed-=H)substep(root,velocity,airborne);
  const quick=Math.max(...v.map(len));still=grounded&&landed>.35&&quick<.35?still+dt:0;if(still>.15)asleep=[...root];
 }
 return {points:x,velocities:v,step,strike,axes,centre:()=>centre(x),get landed(){return landed;},get resting(){return !!asleep;},rods};
}
// Fit the studio rig to the points. The rig's rest pose has no bone rotations,
// so an offset between two joints is also the bone's direction.
export function createRagRig(T,actor){
 const B=actor.B,Q=()=>new T.Quaternion(),V=()=>new T.Vector3(),names={shoulderL:'upper_arm_left',shoulderR:'upper_arm_right',hipL:'thigh_left',hipR:'thigh_right',elbowL:'forearm_left',elbowR:'forearm_right',wristL:'hand_left',wristR:'hand_right',kneeL:'shin_left',kneeR:'shin_right',ankleL:'foot_left',ankleR:'foot_right'};
 const crown=V(),m=new T.Matrix4(),world=new Map(),a=V(),b=V(),p=Q();
 const read=()=>{
  actor.group.updateWorldMatrix(true,true);
  return Object.keys(P).map(k=>{if(k==='head')return B.head.localToWorld(crown.set(0,.085,.012)).toArray();return B[names[k]].getWorldPosition(V()).toArray();});
 };
 const set=(bone,q)=>{const parent=world.get(bone.parent)??bone.parent.getWorldQuaternion(Q());world.set(bone,q);bone.quaternion.copy(p.copy(parent).invert().multiply(q));};
 function swing(bone,rest,from,to,weight=1){
  const base=world.get(bone.parent).clone(),q=Q().setFromUnitVectors(a.copy(rest).normalize().applyQuaternion(base),b.fromArray(to).sub(V().fromArray(from)).normalize());
  if(weight<1)q.slerp(Q(),1-weight);
  set(bone,q.multiply(base));
 }
 const bendAxis=new T.Vector3(1,0,0);
 // arch < 0 bends the spine backwards.
 function write(tumble,arch=0){
  world.clear();const x=tumble.points,{left,up,front}=tumble.axes();
  const q=Q().setFromRotationMatrix(m.makeBasis(V().fromArray(left),V().fromArray(up),V().fromArray(front)));
  const parent=B.pelvis.parent;parent.updateWorldMatrix(true,false);world.set(parent,parent.getWorldQuaternion(Q()));
  set(B.pelvis,q);
  const scale=parent.getWorldScale(V()).x,hips=V().copy(B.thigh_left.position).add(B.thigh_right.position).multiplyScalar(-.5*scale).applyQuaternion(q);
  B.pelvis.position.copy(parent.worldToLocal(hips.add(V().fromArray(mid(x[2],x[3])))));
  for(const [bone,k] of [[B.waist,.45],[B.ribcage,.55]])set(bone,world.get(bone.parent).clone().multiply(p.setFromAxisAngle(bendAxis,arch*k).clone()));
  const throat=mid(x[0],x[1]);
  swing(B.neck,V().copy(B.head.position).add(crown.set(0,.085,.012)),throat,x[4],.45);swing(B.head,crown.set(0,.085,.012),throat,x[4],.6);
  for(const [side,s,e,w,h,k,f] of [['left',0,5,7,2,9,11],['right',1,6,8,3,10,12]]){
   swing(B['upper_arm_'+side],B['forearm_'+side].position,x[s],x[e]);swing(B['forearm_'+side],B['hand_'+side].position,x[e],x[w]);
   swing(B['thigh_'+side],B['shin_'+side].position,x[h],x[k]);swing(B['shin_'+side],B['foot_'+side].position,x[k],x[f]);
   B['foot_'+side].quaternion.setFromAxisAngle(bendAxis,.42);
  }
  actor.group.updateMatrixWorld(true);
 }
 return {read,write};
}
