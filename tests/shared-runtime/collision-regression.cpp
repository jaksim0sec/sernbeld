#include "game/world/world_collision.hpp"
#include "game/world/locomotion.hpp"
#include <iostream>
#include <chrono>
#include <cmath>
#include <stdexcept>
using namespace sb;
using namespace sb::collision;
void check(bool ok,const char* label){if(!ok)throw std::runtime_error(label);std::cout<<"PASS "<<label<<'\n';}
void tri(Scene& s,unsigned id,bool support,Point3 a,Point3 b,Point3 c){MeshFace f;f.source=id;f.support=support;f.points={a,b,c};s.mesh.faces.push_back(f);}
void cube(Scene& s,unsigned id,double x,double y,double z,double size){
 Point3 p[8]={{x,y,z},{x+size,y,z},{x+size,y,z+size},{x,y,z+size},{x,y+size,z},{x+size,y+size,z},{x+size,y+size,z+size},{x,y+size,z+size}};
 unsigned faces[6][4]={{0,1,2,3},{4,7,6,5},{0,4,5,1},{1,5,6,2},{2,6,7,3},{3,7,4,0}};
 for(auto& f:faces){tri(s,id,true,p[f[0]],p[f[1]],p[f[2]]);tri(s,id,true,p[f[0]],p[f[2]],p[f[3]]);}
}
int main(){
 Scene s;s.boxes.push_back({0,0,-1000,100,2500,1000,false});check(s.mesh.build(),"empty mesh build");
 check(contacts(s,-1,0,0,.35,1.72).empty()&&contacts(s,1,0,0,.35,1.72).empty(),"thin wall clear endpoints");
 auto hit=static_sweep(s,-1,0,0,2,0,.35,1.72);check(hit.size()==1&&hit[0].toi>0&&hit[0].toi<1&&hit[0].nx<-.99,"continuous thin-wall sweep");
 Locomotion m;m.x=-1000000;m.z=0;for(unsigned i=0;i<120;i++)advance_locomotion(s,m,Move{1,i,1000,0,false,false});check(m.x<-347000&&m.x>-400000,"120-tick wall approach no penetration");std::cout<<"wall x="<<m.x/1e6<<'\n';
 auto x0=m.x;for(unsigned i=120;i<140;i++)advance_locomotion(s,m,Move{1,i,500,-500,false,false});check(m.x<=x0+3000&&std::abs(m.z)>100000,"wall slide maintains tangential movement");
 Scene b;cube(b,1,0,0,0,2);check(b.mesh.build()&&b.mesh.sources.size()==1&&b.mesh.sources[0].closed,"closed mesh topology");auto inner=interior(b,0,.6,1,0,.35,1.72);check(inner&&inner->depth>.9&&inner->nx<-.99,"closed-volume interior recovery direction");
 auto out=boundary_sweep(b,.6,1,0,-.2,0,.35,1.72,nullptr);check(out.empty(),"closed-volume outward recovery allowed");
 auto in=boundary_sweep(b,.6,1,0,.2,0,.35,1.72,nullptr);check(!in.empty()&&in[0].toi==0,"closed-volume deeper movement blocked");
 Scene c;tri(c,1,false,{-2,1,-2},{2,1,2},{2,1,-2});tri(c,1,false,{-2,1,-2},{-2,1,2},{2,1,2});check(c.mesh.build(),"block-only mesh build");auto d=mesh_descent(c,0,0,2,0,.35);check(d&&std::abs(*d-1)<.003,"block-only descent limit");check(!c.mesh.support(0,0,2),"block-only face not a walking support");
 auto ceil=ceiling(c,0,0,-1,1,.35,1.72);check(ceil<0,"mesh ceiling clamp");
 for(int n:{0,100,1000,2000}){Scene sc;sc.boxes.push_back({0,0,-1000,100,2500,1000,false});for(int i=0;i<n;i++){int x=100000+(i%100)*3000,z=100000+(i/100)*3000;sc.boxes.push_back({x,0,z,x+1000,2000,z+1000,false});cube(sc,1+i,x/1000.,0,z/1000.,1);}if(!sc.mesh.build())throw std::runtime_error("benchmark build");Locomotion q;q.x=-1000000;q.z=0;auto st=std::chrono::steady_clock::now();for(int t=0;t<6000;t++){if(t%120==0){q=Locomotion{};q.x=-1000000;q.z=0;}advance_locomotion(sc,q,Move{1,(unsigned)t,1000,0,false,false});}auto us=std::chrono::duration<double,std::micro>(std::chrono::steady_clock::now()-st).count()/6000;std::cout<<"BENCH boxes="<<sc.boxes.size()<<" sources="<<sc.mesh.sources.size()<<" triangles="<<sc.mesh.faces.size()<<" mean_us_per_tick="<<us<<'\n';}
}
