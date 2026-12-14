#pragma once
// Candidate source procedural height evaluator; deliberately not registered in
// Scene until actual source comparison and performance evidence are available.
// Source: src/world/region.part.js Field/makePerlin/fbm and
// src/world/terrain-runtime.part.js heightBase/heightFn/heightFnRaw.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <istream>
#include <limits>
#include <string>
#include <vector>
namespace sb::outer_source {
inline double mix(double a,double b,double t){return a+(b-a)*t;}
inline double smooth(double a,double b,double x){const auto t=std::clamp((x-a)/(b-a),0.,1.);return t*t*(3-2*t);}
struct Noise {
 std::array<unsigned,512> perm{};
 explicit Noise(std::uint32_t seed){
  std::array<unsigned,256> a{};for(unsigned i=0;i<256;++i)a[i]=i;
  for(unsigned i=255;i>0;--i){seed+=1831565813u;auto t=(seed^(seed>>15))*(1u|seed);t=(t+((t^(t>>7))*(61u|t)))^t;const double r=double(t^(t>>14))/4294967296.;std::swap(a[i],a[unsigned(r*(i+1))]);}
  for(unsigned i=0;i<512;++i)perm[i]=a[i&255u];
 }
 double at(double x,double y)const{
  const auto X=static_cast<int>(std::floor(x)),Y=static_cast<int>(std::floor(y));
  const auto fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
  const double gx[]={1,-1,1,-1,1.41,-1.41,0,0},gy[]={1,1,-1,-1,0,0,1.41,-1.41};
  auto dot=[&](int ix,int iy,double dx,double dy){auto h=perm[perm[unsigned(ix)&255u]+(unsigned(iy)&255u)]&7u;return gx[h]*dx+gy[h]*dy;};
  return mix(mix(dot(X,Y,fx,fy),dot(X+1,Y,fx-1,fy),u),mix(dot(X,Y+1,fx,fy-1),dot(X+1,Y+1,fx-1,fy-1),u),v);
 }
 double fbm(double x,double y,int n)const{double s=0,a=1,f=1,t=0;for(int i=0;i<n;++i){s+=a*at(x*f,y*f);t+=a;a*=.5;f*=2.03;}return s/t;}
};
struct Segment{double ax,az,dx,dz,l2,a0,a1,b0,b1;};
struct Sample{double d,a,b;};
struct Field {
 bool present=false;double maxD=0;std::array<double,4> bbox{};
 std::vector<Segment> segs;std::vector<std::vector<std::array<double,2>>> polys;
 bool near(double x,double z,double pad=0)const{const auto m=maxD+pad;return present&&!segs.empty()&&x>bbox[0]-m&&x<bbox[2]+m&&z>bbox[1]-m&&z<bbox[3]+m;}
 Sample brute(double x,double z)const{
  double best=std::numeric_limits<double>::infinity(),bt=0;const Segment* bs=nullptr;
  for(const auto& s:segs){auto t=std::clamp(((x-s.ax)*s.dx+(z-s.az)*s.dz)/s.l2,0.,1.);const auto px=s.ax+s.dx*t-x,pz=s.az+s.dz*t-z,d2=px*px+pz*pz;if(d2<best){best=d2;bs=&s;bt=t;}}
  Sample v{std::min(maxD,std::sqrt(best)),0,0};if(bs){v.a=mix(bs->a0,bs->a1,bt);v.b=mix(bs->b0,bs->b1,bt);}
  if(!polys.empty()){bool inside=false;for(const auto& poly:polys){bool c=false;for(std::size_t k=0,m=poly.size()-1;k<poly.size();m=k++){const auto& p=poly[k];const auto& q=poly[m];if((p[1]>z)!=(q[1]>z)&&x<(q[0]-p[0])*(z-p[1])/(q[1]-p[1])+p[0])c=!c;}if(c){inside=true;break;}}if(!inside)v.d=-v.d;}
  return v;
 }
};
struct Tier{double h=0,cliff=0;Field f;};
struct Pad{double h=0;bool preserve=false;Field f;};
struct Island{double x,z,r,h;};
struct Source {
 double baseHeight=0;Field coast,beach,river,road,townRoad;std::vector<Tier> tiers;std::vector<Pad> pads;std::vector<Island> islands;std::vector<std::array<double,4>> edit;
 Noise n1{1337},n2{7331},n3{4242};
 double height(double x,double z)const{
  const auto sdc=coast.brute(x,z).d,e=sdc+9*n3.fbm(x*.021,z*.021,3)+24*n2.fbm(x*.0052,z*.0052,3),sea=-2.2-24*smooth(0,240,-e);
  double h=sea,editWeight=1;
  if(e>=-60){
   double land=baseHeight+6*n1.fbm(x*.0028,z*.0028,4)+2*n2.fbm(x*.012,z*.012,3);
   const auto jag=7*n3.fbm(x*.024+3,z*.024,3)+14*n1.fbm(x*.006,z*.006+9,2);
   for(const auto& t:tiers){if(!t.f.near(x,z,30))continue;const auto s=t.f.brute(x,z).d+jag;if(s<-110)continue;const auto top=t.h+5*n2.fbm(x*.0045+t.h,z*.0045,3),a=smooth(-100,6,s),k=.12*a*a+.88*smooth(-4,t.cliff,s);land=std::max(land,land+(top-land)*k);}
   for(const auto& p:pads){if(!p.f.near(x,z,20))continue;const auto s=p.f.brute(x,z).d;if(s<-30)continue;if(p.preserve)editWeight=std::min(editWeight,1-smooth(-20,0,s));land=mix(land,p.h,smooth(-14,4,s));}
   const double bk=beach.near(x,z)?1-smooth(50,110,beach.brute(x,z).d):0;
   const auto lp=bk>0?mix(land,std::max(1+std::max(e,0.)*.035,land*smooth(40,66,e)),bk):land;
   h=mix(sea,lp,smooth(mix(-4,-38,bk),mix(20,8,bk),e));
  }
  for(const auto& I:islands){const auto dx=x-I.x,dz=z-I.z,R=I.r*1.7;if(dx*dx+dz*dz>R*R)continue;const auto d=std::hypot(dx,dz)+I.r*.28*n2.fbm(x*.03+I.x,z*.03,3),m=1-d/I.r,a=smooth(-.6,0,m),k=.18*a*a+.82*smooth(-.02,.22,m),top=I.h*(1+.15*n1.fbm(x*.02,z*.02+I.z,2));h=std::max(h,mix(sea,top,k));}
  if(river.near(x,z)){const auto s=river.brute(x,z);const auto d=s.d,wy=s.a,w=s.b;if(d<110&&d<w*9){const auto inner=std::min(h,wy-2.4+2.9*smooth(0,w*1.35,d)),raise=h<wy+.5&&h>wy-6?wy+.5+2*smooth(w*1.3,w*5,d):h,outer=std::max(h,raise),hr=mix(inner,outer,smooth(w*.9,w*2.6,d));h=mix(h,hr,1-smooth(w*4,w*9,d));}}
  if(road.near(x,z)){const auto s=road.brute(x,z);if(s.d<70){const auto bank=std::min(road.maxD-s.b*.5,4+std::abs(h-s.a)*1.25);h=mix(h,s.a,1-smooth(s.b*.5,s.b*.5+bank,s.d));}}
  const auto outside=std::max(std::abs(x),std::abs(z))-1280;
  if(editWeight>0&&outside<25){
   const bool edgeX=std::abs(x)>=1280;const unsigned side=edgeX?(x<0?0:1):(z<0?2:3);const auto g=std::clamp(((edgeX?z:x)+1280)/2.5,0.,1024.);
   const auto i=std::min(1023u,unsigned(std::floor(g)));
   h+=mix(edit[i][side],edit[i+1][side],g-i)*(1-outside/25)*editWeight;
  }
  // Source town terraces and pit repairs are strictly inside the old grid;
  // exporter asserts town bounds. Strictly outer points have neither.
  if(townRoad.near(x,z)){const auto s=townRoad.brute(x,z);if(s.d<22&&s.b>0){const auto bank=std::min(19-s.b*.5,4+std::abs(h-s.a)*1.6);h=mix(h,s.a,1-smooth(s.b*.5,s.b*.5+bank,s.d));}}
  return h;
 }
};
inline bool finite(std::initializer_list<double> vs){return std::all_of(vs.begin(),vs.end(),[](double v){return std::isfinite(v)&&std::abs(v)<1e9;});}
inline bool read_field(std::istream& in,Field& f){
 unsigned present=0,n=0,p=0;if(!(in>>present)||present>1)return false;f.present=present!=0;if(!present)return true;
 if(!(in>>f.maxD>>f.bbox[0]>>f.bbox[1]>>f.bbox[2]>>f.bbox[3]>>n>>p)||!finite({f.maxD,f.bbox[0],f.bbox[1],f.bbox[2],f.bbox[3]})||f.maxD<=0||n>100000||p>512)return false;
 f.segs.resize(n);for(auto& s:f.segs)if(!(in>>s.ax>>s.az>>s.dx>>s.dz>>s.l2>>s.a0>>s.a1>>s.b0>>s.b1)||!finite({s.ax,s.az,s.dx,s.dz,s.l2,s.a0,s.a1,s.b0,s.b1})||s.l2<=0)return false;
 f.polys.resize(p);for(auto& poly:f.polys){if(!(in>>n)||n<3||n>100000)return false;poly.resize(n);for(auto& pt:poly)if(!(in>>pt[0]>>pt[1])||!finite({pt[0],pt[1]}))return false;}
 return true;
}
inline bool read(std::istream& in,Source& s){
 std::string tag;unsigned n;if(!(in>>tag>>s.baseHeight)||tag!="SBOUTERSOURCE1"||!finite({s.baseHeight})||!read_field(in,s.coast)||!s.coast.present||s.coast.segs.empty()||!(in>>n)||n>512)return false;
 s.tiers.resize(n);for(auto& t:s.tiers)if(!(in>>t.h>>t.cliff)||!finite({t.h,t.cliff})||t.cliff<=-4||!read_field(in,t.f))return false;
 if(!(in>>n)||n>512)return false;s.pads.resize(n);for(auto& p:s.pads)if(!(in>>p.h>>p.preserve)||!finite({p.h})||!read_field(in,p.f))return false;
 if(!read_field(in,s.beach)||!read_field(in,s.river)||!read_field(in,s.road)||!read_field(in,s.townRoad)||!(in>>n)||n>512)return false;
 s.islands.resize(n);for(auto& i:s.islands)if(!(in>>i.x>>i.z>>i.r>>i.h)||!finite({i.x,i.z,i.r,i.h})||i.r<=0)return false;
 if(!(in>>n)||n!=1025)return false;s.edit.resize(n);for(auto& q:s.edit)for(auto& v:q)if(!(in>>v)||!finite({v}))return false;
 in>>std::ws;return !in.bad(); // enclosing scene validates any suffix
}
}
