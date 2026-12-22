#include "game/character/camera.hpp"
#include "game/world/surfaces.hpp"
#include <algorithm>
#include <cmath>
namespace sb {
namespace {
constexpr double pi=3.14159265358979323846;
Point3 add(Point3 a,Point3 b,double s=1){for(int i=0;i<3;++i)a[i]+=s*b[i];return a;}
double dot(Point3 a,Point3 b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
Point3 cross(Point3 a,Point3 b){return {a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};}
double raybox(Point3 o,Point3 d,Bounds3 b,double max){
 double lo=0,hi=max;
 for(int k=0;k<3;++k){
    if(std::abs(d[k])<1e-12){if(o[k]<b[k]||o[k]>b[k+3])return max;continue;}
    double a=(b[k]-o[k])/d[k],c=(b[k+3]-o[k])/d[k];if(a>c)std::swap(a,c);lo=std::max(lo,a);hi=std::min(hi,c);if(lo>hi)return max;
 }return lo;
}
// Exact finite vertical cylinder intersection. Only newly registered source
// trunks participate; old scene camera rays and movement remain unchanged.
double raycylinder_shape(Point3 o,Point3 d,double cx,double cz,double r,double y0,double y1,double max){
 const double x=o[0]-cx,z=o[2]-cz;
 double lo=0,hi=max;
 const double a=d[0]*d[0]+d[2]*d[2],b=x*d[0]+z*d[2],k=x*x+z*z-r*r;
 if(a<1e-24){if(k>0)return max;}else{
    const double disc=b*b-a*k;if(disc<0)return max;
    const double q=std::sqrt(disc);lo=std::max(lo,(-b-q)/a);hi=std::min(hi,(-b+q)/a);
 }
 if(std::abs(d[1])<1e-12){if(o[1]<y0||o[1]>y1)return max;}
 else{double a=(y0-o[1])/d[1],b=(y1-o[1])/d[1];if(a>b)std::swap(a,b);lo=std::max(lo,a);hi=std::min(hi,b);}
 return lo<=hi?lo:max;
}
double raycylinder(Point3 o,Point3 d,const Cylinder& c,double max){return raycylinder_shape(o,d,c.x/1000.,c.z/1000.,c.r/1000.,c.y0/1000.,c.y1/1000.,max);}
double rayhighland(Point3 o,Point3 d,const HighlandPrimitive& p,double max){
 if(p.cylinder)return raycylinder_shape(o,d,p.x,p.z,p.hx,p.bottom,p.top,max);
 const double x=o[0]-p.x,z=o[2]-p.z;
 return raybox({x*p.c-z*p.s,o[1],x*p.s+z*p.c},{d[0]*p.c-d[2]*p.s,d[1],d[0]*p.s+d[2]*p.c},{-p.hx,p.bottom,-p.hz,p.hx,p.top,p.hz},max);
}
double raytri(Point3 o,Point3 d,const MeshFace& f,double max){
 auto e1=add(f.points[1],f.points[0],-1),e2=add(f.points[2],f.points[0],-1),h=cross(d,e2);
 auto a=dot(e1,h);if(std::abs(a)<1e-10)return max;
 auto s=add(o,f.points[0],-1);auto u=dot(s,h)/a;if(u< -1e-9||u>1+1e-9)return max;
 auto q=cross(s,e1);auto v=dot(d,q)/a;if(v< -1e-9||u+v>1+1e-9)return max;
 auto t=dot(e2,q)/a;return t>=0&&t<max?t:max;
}
}
double camera_ray(const Scene& s,Point3 o,Point3 d,double length){
 auto end=add(o,d,length);Bounds3 bounds{};
 for(int i=0;i<3;++i){bounds[i]=std::min(o[i],end[i]);bounds[i+3]=std::max(o[i],end[i]);}
 double room=length;
 for(const auto& b:s.boxes)room=std::min(room,raybox(o,d,{b.minx/1000.,b.miny/1000.,b.minz/1000.,b.maxx/1000.,b.maxy/1000.,b.maxz/1000.},room));
 for(auto i:highland_candidates(s,bounds[0],bounds[2],bounds[3],bounds[5]))room=std::min(room,rayhighland(o,d,s.highland_primitives[i],room));
 for(auto i:cylinder_candidates(s,bounds[0],bounds[2],bounds[3],bounds[5]))room=std::min(room,raycylinder(o,d,s.cylinders[i],room));
 for(auto i:s.mesh.query(bounds))room=std::min(room,raytri(o,d,s.mesh.face(i),room));
 // Surface ray samples are bounded and bisected; box and mesh ray hits above
 // are exact. Water is not a camera blocker. Use short steps for the
 // heightfield/analytic patch surface; full terrain triangle ray is pending.
 auto clear=[&](double t){auto p=add(o,d,t);return p[1]>=terrain_height(s,p[0],p[2])+.002;};
 if(!clear(0))return 0;
 const auto n=std::max(1,int(std::ceil(room/.05)));double last=0;
 for(int i=1;i<=n;++i){const auto t=room*i/n;if(!clear(t)){double lo=last,hi=t;for(int j=0;j<12;++j){auto mid=(lo+hi)*.5;if(clear(mid))lo=mid;else hi=mid;}return hi;}last=t;}
 return room;
}
std::array<double,2> view_direction(double yaw,double right,double forward){
 const double n=std::max(1.,std::hypot(right,forward));
 right/=n;forward/=n;
 const double sy=std::sin(yaw),cy=std::cos(yaw);
 return {std::clamp(cy*right-sy*forward,-1.,1.),std::clamp(-sy*right-cy*forward,-1.,1.)};
}
CameraView third_person_camera(const Scene& s,const Locomotion& m,CameraView prev,double yaw,double pitch,double aspect,double dt,bool reset,CameraFrame frame){
 CameraView v;v.initialized=true;reset|=!prev.initialized;
 const Point3 feet=m.position_metres();
 const double y=feet[1],rate=m.ground&&!m.swimming?8.:14.;
 dt=std::clamp(dt,0.,.1);pitch=std::clamp(pitch,-1.53,1.53);aspect=std::clamp(aspect,.5,4.);
 v.aim_y=reset?y:std::clamp(y+(prev.aim_y-y)*std::exp(-dt*rate),y-.42,y+.42);
 constexpr double near=.05,margin=.075,height=1.76;const double desired=frame.boom,pivotHeight=frame.pivot;
 const double sy=std::sin(yaw),cy=std::cos(yaw),sp=std::sin(pitch),cp=std::cos(pitch);
 const Point3 direction{sy*cp,-sp,cy*cp},right{cy,0,-sy},up{sy*sp,cp,cy*sp},pivot{feet[0],y+pivotHeight,feet[2]};
 const Point3 target{feet[0],v.aim_y+pivotHeight,feet[2]};
 const double h=std::tan(frame.fov*pi/360)*near+.025,w=h*aspect;
 auto point=[&](double len,double x=0,double z=0){return add(add(add(target,direction,len),right,x),up,z);};
 auto ray=[&](Point3 end){auto d=add(end,pivot,-1);auto l=std::sqrt(dot(d,d));if(l<1e-6)return true;for(auto& x:d)x/=l;return camera_ray(s,pivot,d,l+margin)>=l+margin-.001;};
 auto outside=[&](Point3 p){return p[1]<y-.18||p[1]>y+height+.22||std::hypot(p[0]-feet[0],p[2]-feet[2])>=.50;};
 auto clearWorld=[&](double l){if(!ray(point(l)))return false;for(auto x:{-w,w})for(auto z:{-h,h})if(!ray(point(l-near,x,z)))return false;return true;};
 auto clearBody=[&](double l){if(!outside(point(l))||!outside(point(l-near)))return false;for(auto x:{-w,w})for(auto z:{-h,h})if(!outside(point(l-near,x,z)))return false;return true;};
 auto fallback=[&](){v.fallback=true;v.boom=0;v.eye={feet[0],y+1.5,feet[2]};v.target=add(v.eye,direction,-1);return v;};
 double minimum=.85;while(minimum<desired&&!clearBody(minimum))minimum+=.15;
 if(minimum>desired||!clearBody(minimum))return fallback();
 double room=desired;
 if(!clearWorld(desired)){
   if(!clearWorld(minimum))return fallback();
   double lo=minimum,hi=desired;for(int i=0;i<6;++i){auto mid=(lo+hi)*.5;if(clearWorld(mid))lo=mid;else hi=mid;}room=lo;
 }
 if(!reset&&prev.boom==0&&room<minimum+.15)return fallback();
 bool hold=!reset&&room<desired&&prev.boom>=minimum&&prev.boom<=room&&room-prev.boom<.045;
 v.boom=hold?prev.boom:reset?room:std::min(room,room+(std::max(minimum,prev.boom)-room)*std::exp(-dt*8));
 if(v.boom!=room&&(!clearBody(v.boom)||!clearWorld(v.boom)))v.boom=room;
 if(!clearBody(v.boom))return fallback();
 v.eye=point(v.boom);v.target=target;return v;
}
}
