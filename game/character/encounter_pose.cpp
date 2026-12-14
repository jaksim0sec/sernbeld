#include "game/character/encounter_pose.hpp"
#include <algorithm>
#include <cmath>
#include <string>
namespace sb {
namespace {
constexpr double pi=EncounterGait::pi,deg=pi/180.;
constexpr Quat identity{0,0,0,1};
constexpr int pelvis=0,waist=1,chest=2,neck=3,head=4;
constexpr int arm(int s){return 5+8*s;}
constexpr int fore(int s){return arm(s)+1;}
constexpr int hand(int s){return arm(s)+2;}
constexpr int hip(int s){return arm(s)+3;}
constexpr int knee(int s){return arm(s)+4;}
constexpr int foot(int s){return arm(s)+5;}
constexpr int fingers(int s){return arm(s)+6;}
constexpr int thumb(int s){return arm(s)+7;}
double clamp(double x){return std::clamp(x,0.,1.);}
double smooth(double x){x=clamp(x);return x*x*(3-2*x);}
Vec3 add(Vec3 a,Vec3 b,double k=1){for(int i=0;i<3;++i)a[i]+=k*b[i];return a;}
Vec3 mul(Vec3 a,double k){for(auto& x:a)x*=k;return a;}
double dot(Vec3 a,Vec3 b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
Vec3 cross(Vec3 a,Vec3 b){return {a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};}
double len(Vec3 a){return std::sqrt(dot(a,a));}
Vec3 unit(Vec3 a){const auto n=len(a);return n>0?mul(a,1/n):Vec3{};}
Vec3 mix(Vec3 a,Vec3 b,double t){return add(a,add(b,a,-1),t);}
Quat inv(Quat q){return {-q[0],-q[1],-q[2],q[3]};}
Quat product(Quat a,Quat b){
    return {a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
        a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
        a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
        a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]};
}
Quat normalized(Quat q){double n=0;for(auto v:q)n+=v*v;if(n<=0)return identity;for(auto& v:q)v/=std::sqrt(n);return q;}
Vec3 rotate(Quat q,Vec3 p){const Vec3 v{q[0],q[1],q[2]};auto t=mul(cross(v,p),2);return add(add(p,t,q[3]),cross(v,t));}
Quat axis(Vec3 a,double t){const double s=std::sin(t*.5);return {a[0]*s,a[1]*s,a[2]*s,std::cos(t*.5)};}
Quat euler(double x,double y=0,double z=0){return product(product(axis({0,1,0},y*deg),axis({1,0,0},x*deg)),axis({0,0,1},z*deg));}
Quat euler(const std::array<double,9>& v){return euler(v[0],v[1],v[2]);}
Quat blend(Quat a,Quat b,double t){
    if(t<=0)return a;if(t>=1)return b;
    double d=0;for(int i=0;i<4;++i)d+=a[i]*b[i];if(d<0){for(auto& v:b)v=-v;d=-d;}
    if(d>=1)return a;
    const double sin2=1-d*d;
    if(sin2<=2.220446049250313e-16){for(int i=0;i<4;++i)a[i]=(1-t)*a[i]+t*b[i];return normalized(a);}
    const double sin=std::sqrt(sin2),ang=std::atan2(sin,d),p=std::sin((1-t)*ang)/sin,q=std::sin(t*ang)/sin;
    for(int i=0;i<4;++i)a[i]=a[i]*p+b[i]*q;return a;
}
Quat from_unit(Vec3 a,Vec3 b){
    const double r=dot(a,b)+1;
    if(r<1e-8)return std::abs(a[0])>std::abs(a[2])?normalized({-a[1],a[0],0,0}):normalized({0,-a[2],a[1],0});
    auto c=cross(a,b);return normalized({c[0],c[1],c[2],r});
}
Quat basis(Vec3 x,Vec3 y,Vec3 z){
    const double a=x[0],b=y[1],c=z[2],trace=a+b+c;
    if(trace>0){const double s=.5/std::sqrt(trace+1);return {(y[2]-z[1])*s,(z[0]-x[2])*s,(x[1]-y[0])*s,.25/s};}
    if(a>b&&a>c){const double s=2*std::sqrt(1+a-b-c);return {.25*s,(y[0]+x[1])/s,(z[0]+x[2])/s,(y[2]-z[1])/s};}
    if(b>c){const double s=2*std::sqrt(1+b-a-c);return {(y[0]+x[1])/s,.25*s,(z[1]+y[2])/s,(z[0]-x[2])/s};}
    const double s=2*std::sqrt(1+c-a-b);return {(z[0]+x[2])/s,(z[1]+y[2])/s,.25*s,(x[1]-y[0])/s};
}
Quat frame(Vec3 x,Vec3 y){
    if(dot(x,x)<1e-8)x={0,0,1};x=unit(x);y=add(y,x,-dot(y,x));
    if(dot(y,y)<1e-8){y=std::abs(x[1])<.85?Vec3{0,1,0}:Vec3{1,0,0};y=add(y,x,-dot(y,x));}
    y=unit(y);return basis(x,y,cross(x,y));
}
Quat align(Vec3 dl,Vec3 nl,Vec3 dw,Vec3 nw){
    const auto make=[](Vec3 x,Vec3 y){x=unit(x);y=add(y,x,-dot(y,x));if(dot(y,y)<1e-10)y=add({0,1,0},x,-x[1]);y=unit(y);return basis(x,y,cross(x,y));};
    return product(make(dw,nw),inv(make(dl,nl)));
}
Vec3 v3(const std::array<double,9>& a,unsigned i=0){return {a[i],a[i+1],a[i+2]};}
void update(const EncounterPoseModel& m,EncounterRigidPose& p){
    for(unsigned i=0;i<encounter_joints;++i){const auto& j=m.joints[i];const auto t=i==0?p.pelvis:j.rest;
        if(j.parent<0)p.frames[i]={t,p.rotations[i]};
        else{const auto& f=p.frames[j.parent];p.frames[i]={add(f.position,rotate(f.rotation,t)),product(f.rotation,p.rotations[i])};}
    }
    const auto& h=p.frames[hand(1)];for(unsigned i=0;i<2;++i)p.attachment[i]=add(h.position,rotate(h.rotation,m.attachment[i]));
}
Quat parent_q(const EncounterPoseModel& m,const EncounterRigidPose& p,int i){const auto parent=m.joints[i].parent;return parent<0?identity:p.frames[parent].rotation;}
void set_world(const EncounterPoseModel& m,EncounterRigidPose& p,int i,Quat q){p.rotations[i]=product(inv(parent_q(m,p,i)),q);update(m,p);}
void blend_pose(const EncounterPoseModel& m,EncounterRigidPose& p,const EncounterRigidPose& from,double w){
    p.pelvis=mix(p.pelvis,from.pelvis,w);for(unsigned i=0;i<encounter_joints;++i)p.rotations[i]=blend(p.rotations[i],from.rotations[i],w);update(m,p);
}
void grip(const EncounterPoseModel& m,EncounterRigidPose& p,int side,double amount){
    for(int j=0;j<2;++j){const auto& keys=m.grips[side*2+j];const double time=1.25*amount;unsigned i=0;
        while(i+2<keys.size()&&time>keys[i+1].t)++i;
        p.rotations[j?thumb(side):fingers(side)]=blend(keys[i].q,keys[i+1].q,clamp((time-keys[i].t)/(keys[i+1].t-keys[i].t)));
    }
}
void support(const EncounterPoseModel& m,EncounterRigidPose& p,Vec3 root,double yaw,const EncounterFloor& floor){
    double low=1e100;const Quat world=axis({0,1,0},yaw);
    for(int side=0;side<2;++side){const auto& f=p.frames[foot(side)];
        auto at=add(root,rotate(world,f.position));const double h=floor?floor(at[0],at[2]):root[1];
        for(auto v:m.soles[side])low=std::min(low,root[1]+add(f.position,rotate(f.rotation,v))[1]-(std::isfinite(h)?h:root[1]));
    }
    p.pelvis[1]+=std::clamp(-low,-.075,.11);update(m,p);
}
EncounterRigidPose gait_pose(const EncounterPoseModel& m,const EncounterGait& g){
    EncounterRigidPose p;p.pelvis=m.joints[0].rest;for(unsigned i=0;i<encounter_joints;++i)p.rotations[i]=m.joints[i].rotation;
    const double t=g.age/60.,moving=EncounterGait::value(g.moving),phase=EncounterGait::value(g.phase);
    const double beat=std::sin(phase),step=std::cos(phase),look=EncounterGait::value(g.look),rib=EncounterGait::value(g.rib_look);
    p.rotations[waist]=euler(3*moving,-5*beat*moving,(2+.6*std::sin(t*2))*step*moving);
    p.rotations[chest]=euler(-.9*std::sin(t*2.3),rib*9+2*beat*moving);
    p.rotations[head]=euler(-2+1.6*std::sin(t*2.6),look*25+3*std::sin(t*1.15),-3*step*moving);
    for(int s=0;s<2;++s){const double sign=s==0?1:-1,swing=beat*sign,lift=std::max(0.,step*sign),k=33*lift*moving,h=-24*swing*moving-3*moving;
        p.rotations[hip(s)]=euler(h,0,sign*moving);p.rotations[knee(s)]=euler(k);p.rotations[foot(s)]=euler(-(k+h)*.8);
        p.rotations[arm(s)]=euler(-15*swing*moving,0,sign*3);p.rotations[fore(s)]=euler(-8-12*moving);grip(m,p,s,.32);
    }
    update(m,p);support(m,p,{0,0,0},0,{});return p;
}
void solve_foot(const EncounterPoseModel& m,EncounterRigidPose& p,int s,Vec3 target,Quat q,Vec3 pole){
    const auto i=hip(s),j=knee(s),k=foot(s);const auto root=p.frames[i].position;
    auto delta=add(target,root,-1);if(dot(delta,delta)<1e-8)return;
    const double l1=len(m.joints[j].rest),l2=len(m.joints[k].rest),maximum=l1+l2-.001;
    const double minimum=std::max(std::abs(l1-l2)+.005,std::sqrt(std::max(0.,l1*l1+l2*l2+2*l1*l2*std::cos(135*deg))));
    const double d=std::clamp(len(delta),std::min(minimum,maximum),maximum);auto dir=unit(delta);
    pole=add(pole,dir,-dot(pole,dir));if(dot(pole,pole)<1e-7)pole=add({0,0,1},dir,-dir[2]);if(dot(pole,pole)<1e-7)return;pole=unit(pole);
    const double along=(d*d+l1*l1-l2*l2)/(2*d);const auto next=add(add(root,dir,along),pole,std::sqrt(std::max(0.,l1*l1-along*along)));
    const auto goal=add(root,dir,d);
    set_world(m,p,i,product(from_unit(unit(add(p.frames[j].position,root,-1)),unit(add(next,root,-1))),p.frames[i].rotation));
    set_world(m,p,j,product(from_unit(unit(add(p.frames[k].position,p.frames[j].position,-1)),unit(add(goal,p.frames[j].position,-1))),p.frames[j].rotation));
    set_world(m,p,k,q);
}
// Optional live-scene refinement, deliberately separate from original
// supportFeet parity: keep each authored flat-ground sole clearance while
// adapting the ankle target to its own sampled terrain height.
void support_individual_feet(const EncounterPoseModel& m,EncounterRigidPose& p,Vec3 root,double yaw,const EncounterFloor& floor){
    if(!floor){support(m,p,root,yaw,floor);return;}
    auto flat=p;support(m,flat,root,yaw,{});
    support(m,p,root,yaw,floor);
    const auto world=axis({0,1,0},yaw);
    for(int s=0;s<2;++s){
        auto target=flat.frames[foot(s)].position;
        const auto at=add(root,rotate(world,target));
        const double h=floor(at[0],at[2]);
        if(!std::isfinite(h))continue;
        target[1]+=h-root[1];
        const auto current=p.frames[foot(s)].position;
        if(std::abs(target[1]-current[1])<1e-7)continue;
        const auto pole=add(p.frames[knee(s)].position,p.frames[hip(s)].position,-1);
        solve_foot(m,p,s,target,flat.frames[foot(s)].rotation,pole);
    }
}
void solve_arm(const EncounterPoseModel& m,EncounterRigidPose& p,int s,Vec3 target,Quat q,Vec3 pole){
    const int i=arm(s),j=fore(s),k=hand(s);const auto shoulder=p.frames[i].position;
    const auto upper=unit(m.joints[j].rest),lower=unit(m.joints[k].rest);const double l1=len(m.joints[j].rest),l2=len(m.joints[k].rest);
    const auto delta=add(target,shoulder,-1);const double max=l1+l2-.001,min=std::sqrt(std::max(0.,l1*l1+l2*l2+2*l1*l2*std::cos(128*deg)));
    const double d=std::clamp(len(delta),std::min(min,max),max);
    const auto dir=dot(delta,delta)>1e-12?unit(delta):rotate(parent_q(m,p,i),upper);
    pole=add(pole,dir,-dot(pole,dir));if(dot(pole,pole)<1e-8){pole=std::abs(dir[1])<.8?Vec3{0,1,0}:Vec3{1,0,0};pole=add(pole,dir,-dot(pole,dir));}pole=unit(pole);
    const double along=(d*d+l1*l1-l2*l2)/(2*d);
    const auto elbow=add(add(shoulder,dir,along),pole,std::sqrt(std::max(0.,l1*l1-along*along))),wrist=add(shoulder,dir,d),bend=unit(cross(pole,dir));
    auto uq=align(upper,{-1,0,0},add(elbow,shoulder,-1),bend),lq=align(lower,{-1,0,0},add(wrist,elbow,-1),bend);
    const auto local=product(inv(lq),q);const auto v=mul(lower,local[0]*lower[0]+local[1]*lower[1]+local[2]*lower[2]);
    const double norm=dot(v,v)+local[3]*local[3];auto twist=norm<1e-12?identity:normalized({v[0],v[1],v[2],local[3]});
    lq=product(lq,blend(identity,twist,.5));
    p.rotations[i]=product(inv(parent_q(m,p,i)),uq);p.rotations[j]=product(inv(uq),lq);p.rotations[k]=product(inv(lq),q);update(m,p);
}
void apply(const EncounterPoseModel& m,EncounterRigidPose& p,const EncounterTargets& ch,double locomotion){
    const auto gait=p;const auto yaw=euler(0,ch[ecYaw][0]),pel=product(yaw,euler(ch[ecPel]));
    p.pelvis=add(m.joints[0].rest,v3(ch[ecHip]),m.body_scale);p.rotations[pelvis]=pel;
    for(const auto& pair:std::array<std::array<int,2>,4>{{{waist,ecWaist},{chest,ecChest},{neck,ecNeck},{head,ecHead}}})p.rotations[pair[0]]=euler(ch[pair[1]]);
    update(m,p);
    const auto hipw=p.frames[pelvis].position,chestw=p.frames[chest].position;const auto chestq=p.frames[chest].rotation;
    const Vec3 hiplocal{ch[ecHip][0]*m.body_scale,m.rest_hip+ch[ecHip][1]*m.body_scale,ch[ecHip][2]*m.body_scale};
    const double fs=clamp(ch[ecFs][0]);
    if(locomotion<1)for(int s=0;s<2;++s){const auto& f=ch[s?ecRf:ecLf];Vec3 local{f[0]*m.body_scale,m.ankles[s]+f[1]*m.body_scale,f[2]*m.body_scale};auto fq=euler(f[4],f[3],f[5]);
        if(fs>0){local=mix(local,add(hiplocal,rotate(pel,add(local,hiplocal,-1))),fs);fq=blend(fq,product(pel,fq),fs);}
        const double a=ch[ecKp][s]*(s?-1:1)*deg;solve_foot(m,p,s,local,fq,unit(rotate(fq,{std::sin(a),.25,std::cos(a)})));
    }
    Quat carry=identity;Vec3 carrychest{};
    if(locomotion>0){blend_pose(m,p,gait,locomotion);carrychest=p.frames[chest].position;carry=product(p.frames[chest].rotation,inv(chestq));}
    struct Target {Vec3 wrist,pole;Quat q;};std::array<Target,2> targets;
    const Vec3 source_shoulder{0,(430.9066-114.5298)*1.68/1430.,(9.685-21.5222)*1.68/1430.};
    const double armk=m.arm_length/((190.3+174.5)*1.68/1430.);
    for(int s=0;s<2;++s){const auto& h=ch[s?ecRh:ecLh];const auto& hd=m.hands[s];
        auto local=add(m.shoulder,add(v3(h),source_shoulder,-1),armk);
        auto pt=add(hipw,rotate(yaw,local)),a=rotate(yaw,v3(h,3)),b=rotate(yaw,v3(h,6));
        const double hs=clamp(ch[ecHs][s]);if(hs>0){pt=mix(pt,add(chestw,rotate(chestq,add(local,m.chest_rest,-1))),hs);const auto rel=product(chestq,inv(yaw));a=mix(a,rotate(rel,a),hs);b=mix(b,rotate(rel,b),hs);}
        auto pole=unit(rotate(yaw,v3(ch[s?ecRp:ecLp])));
        if(locomotion>0){pt=add(carrychest,rotate(carry,add(pt,chestw,-1)));a=rotate(carry,a);b=rotate(carry,b);pole=rotate(carry,pole);}
        auto q=product(frame(unit(a),unit(b)),inv(frame(s?hd.g:hd.h,s?hd.e:hd.pn)));
        targets[s]={add(pt,rotate(q,s?hd.grip:hd.palm),-1),pole,q};
    }
    auto solve=[&](int s){const auto& t=targets[s];solve_arm(m,p,s,t.wrist,t.q,t.pole);grip(m,p,s,clamp(ch[ecGrip][s]));update(m,p);};
    solve(1);const auto secondary=clamp(ch[ecL2][0]);if(secondary>0){
        const auto& right=p.frames[hand(1)];const auto a=rotate(right.rotation,m.hands[1].g),b=rotate(right.rotation,m.hands[1].e);
        const auto primary=add(right.position,rotate(right.rotation,m.hands[1].grip));const auto q=product(frame(a,b),inv(frame(m.hands[0].g,m.hands[0].e)));
        const auto wrist=add(add(primary,a,-.1),rotate(q,m.hands[0].grip),-1);targets[0].wrist=mix(targets[0].wrist,wrist,secondary);targets[0].q=blend(targets[0].q,q,secondary);
    }
    solve(0);
    if(locomotion>0&&secondary==0)for(int i:{arm(0),fore(0),hand(0),fingers(0),thumb(0)})p.rotations[i]=blend(p.rotations[i],gait.rotations[i],locomotion);
    update(m,p);
}
constexpr std::array<double,ecCount> lag{-.035,-.03,-.035,-.02,-.008,.03,.05,0,0,0,0,.01,0,.01,0,0,0,0};
constexpr std::array<unsigned,ecCount> widths{3,1,3,3,3,3,3,6,6,2,9,9,3,3,2,2,1,1};
constexpr std::array<int,encounter_joints> parents{-1,0,1,2,3,2,5,6,0,8,9,7,7,2,13,14,0,16,17,15,15};
double ease(unsigned e,double u){switch(e){case 1:return smooth(u);case 2:return 1-(1-u)*(1-u);case 3:return 1-std::pow(1-u,3);case 4:return 1-std::pow(1-u,5);case 5:return u*u;case 6:return u*u*u;case 7:return 0;default:return u;}}
bool scalar(std::istream& in,double& v,double bound=1e4){return bool(in>>v)&&std::isfinite(v)&&std::abs(v)<=bound;}
template<size_t N>bool array(std::istream& in,std::array<double,N>& a,double bound=1e4){for(auto& v:a)if(!scalar(in,v,bound))return false;return true;}
bool quaternion(std::istream& in,Quat& q){if(!array(in,q,1.00001))return false;double n=0;for(auto v:q)n+=v*v;return std::abs(n-1)<1e-5;}
bool read_clip(std::istream& in,EncounterTargetClip& c){
    if(!scalar(in,c.duration,10)||c.duration<=0||!(in>>c.loop))return false;
    for(unsigned i=0;i<ecCount;++i){auto& t=c.tracks[i];unsigned count;if(!(in>>t.width>>count)||t.width!=widths[i]||!count||count>128)return false;
        for(unsigned j=0;j<count;++j){EncounterTargetKey k;if(!scalar(in,k.t,10)||k.t<0||k.t>c.duration||(!t.keys.empty()&&k.t<=t.keys.back().t)||!(in>>k.ease)||k.ease>7)return false;
            for(unsigned v=0;v<t.width;++v)if(!scalar(in,k.values[v]))return false;t.keys.push_back(k);}
    }return true;
}
}
std::array<double,16> encounter_part_matrix(const EncounterRigidPose& pose,const EncounterRigidPart& part){
    const auto& f=pose.frames[part.joint];std::array<double,16> out{};
    for(unsigned i=0;i<4;++i){
        const unsigned j=i*4;auto v=rotate(f.rotation,{part.local[j],part.local[j+1],part.local[j+2]});
        v=add(v,f.position,part.local[j+3]);for(unsigned k=0;k<3;++k)out[j+k]=v[k];out[j+3]=part.local[j+3];
    }
    return out;
}
bool read_encounter_pose_model(std::istream& in,EncounterPoseModel& out){
    EncounterPoseModel m;std::string tag;unsigned n;if(!(in>>tag>>n)||tag!="SBPOSEMODEL1"||n!=encounter_joints)return false;
    for(unsigned i=0;i<n;++i){auto& b=m.joints[i];if(!(in>>b.parent)||b.parent!=parents[i]||!array(in,b.rest,2)||!quaternion(in,b.rotation))return false;if(i&&len(b.rest)<1e-5)return false;}
    if(!scalar(in,m.body_scale,2)||m.body_scale<=0||!scalar(in,m.rest_hip,2)||!scalar(in,m.arm_length,2)||m.arm_length<=0||
       !array(in,m.shoulder,2)||!array(in,m.chest_rest,2)||!array(in,m.ankles,2))return false;
    for(auto& h:m.hands)for(auto* v:{&h.h,&h.pn,&h.g,&h.e,&h.grip,&h.palm})if(!array(in,*v,2))return false;
    for(auto& g:m.grips){unsigned n;if(!(in>>n)||n<2||n>32)return false;for(unsigned i=0;i<n;++i){EncounterGripKey k;if(!scalar(in,k.t,10)||k.t<0||(!g.empty()&&k.t<=g.back().t)||!quaternion(in,k.q))return false;g.push_back(k);}}
    for(auto& side:m.soles){unsigned n;if(!(in>>n)||!n||n>100000)return false;side.resize(n);for(auto& p:side)if(!array(in,p,2))return false;}
    for(auto& p:m.attachment)if(!array(in,p,2))return false;
    if(!read_clip(in,m.stance)||!read_clip(in,m.action)||!m.stance.loop||m.action.loop)return false;
    in>>std::ws;if(!in.eof())return false;out=std::move(m);return true;
}
EncounterTargets sample_encounter_targets(const EncounterTargetClip& clip,double time,double lag_scale){
    EncounterTargets result{};
    for(unsigned i=0;i<ecCount;++i){const auto& track=clip.tracks[i];const auto& keys=track.keys;auto& out=result[i];
        double t=time-lag[i]*lag_scale;if(clip.loop)t=std::fmod(std::fmod(t,clip.duration)+clip.duration,clip.duration);else t=std::clamp(t,0.,clip.duration);
        if(keys.size()==1||t<=keys.front().t){out=keys.front().values;continue;}if(t>=keys.back().t){out=keys.back().values;continue;}
        unsigned j=0;while(j+2<keys.size()&&t>keys[j+1].t)++j;
        const auto& k0=keys[j?j-1:0];const auto& k1=keys[j];const auto& k2=keys[j+1];const auto& k3=keys[std::min(j+2,unsigned(keys.size()-1))];
        const double dt=k2.t-k1.t,u=ease(k2.ease,(t-k1.t)/dt),u2=u*u,u3=u2*u,dA=k2.t-k0.t,dB=k3.t-k1.t;
        for(unsigned k=0;k<track.width;++k){const double p0=k0.values[k],p1=k1.values[k],p2=k2.values[k],p3=k3.values[k];
            double m1=j?(p2-p0)/dA*dt:0,m2=j+2<keys.size()?(p3-p1)/dB*dt:0;
            if(k2.ease==7){out[k]=p1;continue;}if((p1-p0)*(p2-p1)<=0)m1=0;if((p2-p1)*(p3-p2)<=0)m2=0;
            out[k]=(2*u3-3*u2+1)*p1+(u3-2*u2+u)*m1+(-2*u3+3*u2)*p2+(u3-u2)*m2;
        }
    }return result;
}
EncounterRigidPose encounter_stance_pose(const EncounterPoseModel& m,const EncounterGait& g){
    auto p=gait_pose(m,g);apply(m,p,sample_encounter_targets(m.stance,g.age/60.),g.guard?.93:1);return p;
}
double encounter_requested_travel(const EncounterPoseModel& m,unsigned elapsed){
    const auto start=sample_encounter_targets(m.action,0,0)[ecHip][2];double travel=0;
    for(unsigned i=1;i<=elapsed;++i){auto row=sample_encounter_targets(m.action,std::min(m.action.duration,i/60.));travel=std::max(travel,std::min(.12,row[ecHip][2]-start));}return travel;
}
EncounterRigidPose encounter_action_pose(const EncounterPoseModel& m,const EncounterGait& g,const EncounterRigidPose& entry,unsigned elapsed,Vec3 root,double heading,const EncounterFloor& floor,bool adapt_feet){
    if(!elapsed)return entry;
    const double time=std::min(m.action.duration,elapsed/60.),travel=encounter_requested_travel(m,elapsed);
    const auto gait=gait_pose(m,g);auto p=gait;auto ch=sample_encounter_targets(m.action,time);
    for(int i:{ecHip,ecLf,ecRf})ch[i][2]-=travel;
    const double lead=std::sin(pi*std::min(1.,time/.15));ch[ecHead][1]=ch[ecHead][1]*.66-7*lead;ch[ecChest][2]+=5*lead;
    for(int s=0;s<2;++s)ch[ecKp][s]=std::max(8.,ch[ecKp][s]);ch[ecHs][1]=std::min(.36,ch[ecHs][1]);
    apply(m,p,ch,0);blend_pose(m,p,entry,1-smooth(time/.12));
    const auto remaining=m.action.duration-time;if(remaining<=.22){const auto latest=p;p=gait;apply(m,p,sample_encounter_targets(m.stance,g.age/60.),1);blend_pose(m,p,latest,smooth(remaining/.22));}
    if(adapt_feet)support_individual_feet(m,p,root,heading,floor);else support(m,p,root,heading,floor);return p;
}
}
