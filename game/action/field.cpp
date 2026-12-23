#include "game/action/field.hpp"
#include <algorithm>
#include <limits>
#include <queue>
namespace sb::action {
namespace {constexpr int dx[]={1,-1,0,0},dz[]={0,0,1,-1};constexpr double far=std::numeric_limits<double>::infinity();}
bool Field::covers(Vec p)const{return nx>1&&nz>1&&p.x>=x0&&p.z>=z0&&p.x<x0+nx*cell&&p.z<z0+nz*cell;}
int Field::cellAt(Vec p)const{return covers(p)?int((p.z-z0)/cell)*nx+int((p.x-x0)/cell):-1;}
Vec Field::centre(int i)const{return {x0+(i%nx+.5)*cell,z0+(i/nx+.5)*cell};}
Pass Field::link(int i,int side)const{
 const int x=i%nx+dx[side],z=i/nx+dz[side];if(x<0||z<0||x>=nx||z>=nz)return Pass::shut;
 const int j=z*nx+x;if(!open[i]||!open[j])return Pass::shut;
 return Pass(side==0?east[i]:side==1?east[j]:side==2?south[i]:south[j]);
}
double Field::height(Vec p)const{
 const int home=cellAt(p);if(home<0)return 0;
 const double u=std::clamp((p.x-x0)/cell-.5,0.,nx-1.001),v=std::clamp((p.z-z0)/cell-.5,0.,nz-1.001);
 const int x=int(u),z=int(v);double sum=0,all=0;
 for(int k=0;k<4;++k){
  const int i=(z+k/2)*nx+x+k%2;const double w=(k%2?u-x:1-u+x)*(k/2?v-z:1-v+z);
  // Across a ledge there is no slope; each side keeps its own height.
  if(!open[i]||std::abs(top[i]-top[home])>.75*cell)continue;
  sum+=top[i]*w;all+=w;
 }
 return all>1e-6?sum/all:top[home];
}
double Field::grade(Vec at,Vec along)const{
 const Vec d=along.unit();if(d.length()<=0||!covers(at)||!covers(at+d*.9))return 0;
 const double rise=(height(at+d*.9)-height(at))/.9;return std::abs(rise)>1.4?0:rise;
}
bool Field::clear(Vec a,Vec b)const{
 int from=cellAt(a);if(from<0||cellAt(b)<0||!open[from])return false;
 const Vec v=b-a;const int n=std::max(1,int(std::ceil(v.length()/(cell*.35))));
 for(int k=1;k<=n;++k){
  const int to=cellAt(a+v*(double(k)/n));if(to==from)continue;
  const int x=to%nx-from%nx,z=to/nx-from/nx;
  if(x&&z){
   // Past a corner: one of the two ways round it has to be walkable.
   const int sx=x>0?0:1,sz=z>0?2:3;
   const bool one=link(from,sx)==Pass::walk&&link(from+x,sz)==Pass::walk,two=link(from,sz)==Pass::walk&&link(from+z*nx,sx)==Pass::walk;
   if(!one&&!two)return false;
  }else if(link(from,x>0?0:x<0?1:z>0?2:3)!=Pass::walk)return false;
  from=to;
 }
 return true;
}
Vec Field::inside(Vec p)const{const double m=cell*.05;return {std::clamp(p.x,x0+m,x0+nx*cell-m),std::clamp(p.z,z0+m,z0+nz*cell-m)};}
bool Field::passes(Vec a,Vec b,double mantle)const{
 const int from=cellAt(a),to=cellAt(b);if(from==to)return true;if(to<0)return false;
 // Out of a closed cell anywhere that is not closed as well.
 if(from<0||!open[from])return from<0||open[to];
 if(!open[to])return false;
 auto step=[&](int i,int side){const Pass l=link(i,side);const int j=i+dx[side]+dz[side]*nx;return l==Pass::walk||(l==Pass::ledge&&top[j]-top[i]<=mantle);};
 const int x=to%nx-from%nx,z=to/nx-from/nx;if(std::abs(x)>1||std::abs(z)>1)return clear(a,b);
 const int sx=x>0?0:1,sz=z>0?2:3;
 if(!z)return step(from,sx);if(!x)return step(from,sz);
 return (step(from,sx)&&step(from+x,sz))||(step(from,sz)&&step(from+z*nx,sx));
}
bool Field::route(Vec a,Vec b,double mantle,Vec& next)const{
 next=b;if(clear(a,b))return true;
 int start=cellAt(a),goal=cellAt(b);if(start<0||goal<0)return false;
 // Somebody standing in a closed cell is reached at the nearest open one.
 auto nearest=[&](int i){
  if(open[i])return i;
  int best=-1,least=99;
  for(int z=-3;z<=3;++z)for(int x=-3;x<=3;++x){const int cx=i%nx+x,cz=i/nx+z;if(cx<0||cz<0||cx>=nx||cz>=nz||!open[cz*nx+cx])continue;if(x*x+z*z<least){least=x*x+z*z;best=cz*nx+cx;}}
  return best;
 };
 start=nearest(start);goal=nearest(goal);if(start<0||goal<0)return false;
 if(start==goal)return true;
 std::vector<double> cost(nx*nz,far);std::vector<int> back(nx*nz,-1);
 using Item=std::pair<double,int>;std::priority_queue<Item,std::vector<Item>,std::greater<Item>> open_;
 // Searched from the goal, so every body heading there reads its next step.
 auto guess=[&](int i){return std::hypot(double(i%nx-start%nx),double(i/nx-start/nx));};
 cost[goal]=0;open_.push({guess(goal),goal});
 while(!open_.empty()){
  const auto [f,i]=open_.top();open_.pop();
  if(i==start)break;
  if(f>cost[i]+guess(i)+1e-9)continue;
  for(int side=0;side<8;++side){
   int j;double step;
   if(side<4){
    const Pass l=link(i,side);if(l==Pass::shut)continue;
    j=i+dx[side]+dz[side]*nx;const double rise=top[i]-top[j]; // travelled from j to i
    if(l==Pass::ledge&&(rise>mantle||rise<-3))continue;
    step=l==Pass::ledge?(rise>0?4+2*rise:2):1+std::max(0.,rise/cell)*1.4;
   }else{
    const int sx=side&1,sz=2+((side>>1)&1);
    if(link(i,sx)!=Pass::walk||link(i,sz)!=Pass::walk)continue;
    const int m=i+dx[sx],k=i+dz[sz]*nx;j=m+dz[sz]*nx;
    if(link(m,sz)!=Pass::walk||link(k,sx)!=Pass::walk)continue;
    step=1.41421356+std::max(0.,(top[i]-top[j])/cell);
   }
   const double c=cost[i]+step;if(c>=cost[j]-1e-9)continue;
   cost[j]=c;back[j]=i;open_.push({c+guess(j),j});
  }
 }
 if(back[start]<0)return false;
 // As far along as the straight line reaches, never past a ledge.
 int at=start,seen=start;
 while(back[at]>=0){
  const int to=back[at];const int x=to%nx-at%nx,z=to/nx-at/nx;
  if(!(x&&z)&&link(at,x>0?0:x<0?1:z>0?2:3)==Pass::ledge){if(seen==at||(centre(at)-a).length()<cell*.9){const Vec d=centre(to)-centre(at);next=centre(to)+d*.4;return true;}break;}
  if(at!=start&&!clear(a,centre(to)))break;
  seen=to;at=to;
 }
 next=seen==goal?b:centre(seen);
 return true;
}
}
