#include "game/world/world_collision.hpp"
#include "game/world/traversal_search.hpp"
#include <algorithm>
#include <cmath>
#include <limits>
namespace sb::collision {
namespace {
using P2=std::array<double,2>;
using Poly=std::vector<Point3>;
constexpr double inf=std::numeric_limits<double>::infinity();
const double walk_grade=std::tan(50*3.141592653589793/180);

// ---- legacy primitive narrow phase (world-render playerContact / legacy sweepPrimitive)
struct Prim {bool cyl=false,source_sign=false;double cx=0,cz=0,hx=0,hz=0,c=1,s=0,r=0,bot=0,top=0;};
struct Touch {double nx=0,nz=0,depth=0;};
P2 local(const Prim& o,double x,double z){const double dx=x-o.cx,dz=z-o.cz;return {dx*o.c-dz*o.s,dx*o.s+dz*o.c};}
std::optional<Touch> touch(const Prim& o,double x,double z,double radius){
    if(o.cyl){
        const double dx=x-o.cx,dz=z-o.cz,d=std::hypot(dx,dz),depth=o.r+radius-d;
        if(depth>skin)return Touch{d>1e-8?dx/d:1,d>1e-8?dz/d:0,depth};
        return {};
    }
    const auto l=local(o,x,z);const double qx=std::clamp(l[0],-o.hx,o.hx),qz=std::clamp(l[1],-o.hz,o.hz);
    double dx=l[0]-qx,dz=l[1]-qz,d=std::hypot(dx,dz),depth=radius-d;
    if(d>1e-8){if(depth<=skin)return {};dx/=d;dz/=d;}
    else{
        const double a=o.hx-std::abs(l[0]),b=o.hz-std::abs(l[1]);
        auto sign=[&](double v){return v>0||(o.source_sign&&v==0)?1.:v<0?-1.:1.;};
        if(a<b){dx=sign(l[0]);dz=0;depth=radius+a;}
        else{dx=0;dz=sign(l[1]);depth=radius+b;}
    }
    return Touch{dx*o.c+dz*o.s,-dx*o.s+dz*o.c,depth};
}
double closest_time(const Prim& o,double x,double z,double dx,double dz){
    if(o.cyl)return std::clamp(((o.cx-x)*dx+(o.cz-z)*dz)/(dx*dx+dz*dz),0.,1.);
    const auto l=local(o,x,z);const double a=l[0],b=l[1],u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c;
    std::vector<double> ts{0,1};
    const double axes[2][3]={{a,u,o.hx},{b,v,o.hz}};
    for(const auto& ax:axes)if(ax[1]!=0)for(double edge:{-ax[2],ax[2]}){const double t=(edge-ax[0])/ax[1];if(t>0&&t<1)ts.push_back(t);}
    std::sort(ts.begin(),ts.end());
    double best=inf,bestT=0;
    auto consider=[&](double t){const double q=a+u*t,r=b+v*t,ex=q-std::clamp(q,-o.hx,o.hx),ez=r-std::clamp(r,-o.hz,o.hz),s=ex*ex+ez*ez;if(s<best){best=s;bestT=t;}};
    for(size_t i=1;i<ts.size();++i){
        const double lo=ts[i-1],hi=ts[i],mid=(lo+hi)/2;double num=0,den=0;
        for(const auto& ax:axes){const double q=ax[0]+ax[1]*mid;if(q< -ax[2]||q>ax[2]){num+=ax[1]*(ax[0]-(q>0?1:q<0?-1:0)*ax[2]);den+=ax[1]*ax[1];}}
        consider(lo);consider(hi);if(den>0)consider(std::clamp(-num/den,lo,hi));
    }
    return bestT;
}
std::optional<Contact> sweep_prim(const Prim& o,double x,double z,double y,double dx,double dz,double radius,double height){
    if(o.top<=y+skin||o.bot>=y+height-skin||std::hypot(dx,dz)<1e-9)return {};
    if(touch(o,x,z,radius))return {};
    const double t=closest_time(o,x,z,dx,dz);
    auto c=touch(o,x+dx*t,z+dz*t,radius);if(!c)return {};
    double lo=0,hi=t;
    for(int i=0;i<20;++i){const double mid=(lo+hi)/2;if(auto p=touch(o,x+dx*mid,z+dz*mid,radius)){hi=mid;c=p;}else lo=mid;}
    Contact out;out.nx=c->nx;out.nz=c->nz;out.depth=c->depth;out.toi=hi;return out;
}
// Conservative XZ broad phase for immutable axis-aligned boxes. Keep a
// margin for floating-point reconstruction of center/half-extent; never
// use the collision skin as a broad-phase exclusion. Registration order
// and all narrow-phase decisions for surviving boxes remain unchanged.
bool box_may_touch(const Box& b,double minx,double minz,double maxx,double maxz){
    constexpr double margin=1e-7;
    return b.minx/1000.<=maxx+margin&&b.maxx/1000.>=minx-margin&&
           b.minz/1000.<=maxz+margin&&b.maxz/1000.>=minz-margin;
}
Prim box_prim(const Box& b){
    Prim o;o.cx=(b.minx+b.maxx)/2000.;o.cz=(b.minz+b.maxz)/2000.;o.hx=(b.maxx-b.minx)/2000.;o.hz=(b.maxz-b.minz)/2000.;o.bot=b.miny/1000.;o.top=b.maxy/1000.;return o;
}

Prim cylinder_prim(const Cylinder& c){Prim o;o.cyl=true;o.cx=c.x/1000.;o.cz=c.z/1000.;o.r=c.r/1000.;o.bot=c.y0/1000.;o.top=c.y1/1000.;return o;}

Prim highland_prim(const HighlandPrimitive& p){Prim o;o.cyl=p.cylinder;o.source_sign=true;o.cx=p.x;o.cz=p.z;o.hx=p.hx;o.hz=p.hz;o.c=p.c;o.s=p.s;o.r=p.hx;o.bot=p.bottom;o.top=p.top;return o;}

// ---- triangle-mesh geometry (world-collision-runtime.js)
bool intersects(const Bounds3& a,const Bounds3& b){for(int i=0;i<3;++i)if(!(a[i]<=b[i+3]&&a[i+3]>=b[i]))return false;return true;}
Poly verts(const MeshFace& f){return Poly(f.points.begin(),f.points.end());}
Poly clip_y(const Poly& p,double y,bool above){
    Poly out;
    for(size_t i=0;i<p.size();++i){
        const auto& a=p[i];const auto& b=p[(i+1)%p.size()];const double da=a[1]-y,db=b[1]-y;const bool ia=above?da>=0:da<=0,ib=above?db>=0:db<=0;
        if(ia)out.push_back(a);
        if(ia!=ib){const double t=da/(da-db);out.push_back({a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t});}
    }
    return out;
}
std::vector<P2> hull_xz(const Poly& poly){
    std::vector<P2> pts;for(auto& p:poly)pts.push_back({p[0],p[2]});
    std::sort(pts.begin(),pts.end(),[](const P2& a,const P2& b){return a[0]-b[0]!=0?a[0]<b[0]:a[1]<b[1];});
    std::vector<P2> u;for(size_t i=0;i<pts.size();++i)if(!i||std::hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])>1e-9)u.push_back(pts[i]);
    if(u.size()<3)return u;
    auto cross=[](const P2& a,const P2& b,const P2& c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);};
    auto chain=[&](const std::vector<P2>& ps){std::vector<P2> o;for(auto& p:ps){while(o.size()>=2&&cross(o[o.size()-2],o.back(),p)<=1e-12)o.pop_back();o.push_back(p);}return o;};
    auto lower=chain(u);std::vector<P2> r(u.rbegin(),u.rend());auto upper=chain(r);
    lower.pop_back();upper.pop_back();lower.insert(lower.end(),upper.begin(),upper.end());return lower;
}
std::optional<Contact> hull_contact(const std::vector<P2>& poly,double x,double z,double radius,const MeshFace& face){
    if(poly.empty())return {};
    double best=inf,qx=0,qz=0;P2 edge{0,0};bool inside=poly.size()>=3;
    const size_t n=poly.size()==2?1:poly.size();
    for(size_t i=0;i<n;++i){
        const auto& a=poly[i];const auto& b=poly[(i+1)%poly.size()];const double dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
        const double t=l?std::clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0.,1.):0,px=a[0]+dx*t,pz=a[1]+dz*t,d=std::hypot(x-px,z-pz);
        if(dx*(z-a[1])-dz*(x-a[0])< -1e-10)inside=false;
        if(d<best){best=d;qx=px;qz=pz;edge={dx,dz};}
    }
    const double depth=inside?radius+best:radius-best;
    if(depth<=.002)return {};
    Contact c;c.depth=depth;
    if(best>1e-9){const double sign=inside?-1:1;c.nx=(x-qx)*sign/best;c.nz=(z-qz)*sign/best;}
    else{const double a=face.normal[0],b=face.normal[2],l=std::hypot(a,b),e=std::hypot(edge[0],edge[1]);c.nx=l?a/l:e?edge[1]/e:1;c.nz=l?b/l:e?-edge[0]/e:0;}
    return c;
}
std::optional<double> plane_y(const MeshFace& f,double x,double z){
    const auto& n=f.normal;const auto& a=f.points[0];
    if(std::abs(n[1])<1e-9)return {};
    return a[1]-(n[0]*(x-a[0])+n[2]*(z-a[2]))/n[1];
}
std::optional<double> face_point_y(const MeshFace& f,double x,double z){
    auto y=plane_y(f,x,z);if(!y)return {};
    auto side=[&](const Point3& p,const Point3& q){return (q[0]-p[0])*(z-p[2])-(q[2]-p[2])*(x-p[0]);};
    const double s[3]={side(f.points[0],f.points[1]),side(f.points[1],f.points[2]),side(f.points[2],f.points[0])};
    const bool pos=s[0]>=-1e-9&&s[1]>=-1e-9&&s[2]>=-1e-9,neg=s[0]<=1e-9&&s[1]<=1e-9&&s[2]<=1e-9;
    return pos||neg?y:std::optional<double>{};
}
std::optional<P2> disk_point(const Poly& poly,double x,double z,double radius){
    auto hull=hull_xz(poly);if(hull.empty())return {};
    bool inside=hull.size()>=3;double best=inf;P2 point{0,0};
    for(size_t i=0;i<hull.size();++i){
        const auto& a=hull[i];const auto& b=hull[(i+1)%hull.size()];const double dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
        const double t=l?std::clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0.,1.):0,px=a[0]+dx*t,pz=a[1]+dz*t,d=std::hypot(x-px,z-pz);
        if(d<best){best=d;point={px,pz};}
        if(dx*(z-a[1])-dz*(x-a[0])< -1e-10)inside=false;
    }
    if(inside)return P2{x,z};
    if(best<=radius+1e-9)return point;
    return {};
}
// Faces of one source (original visitFaces on that source's tree), file order.
std::vector<std::int32_t> source_faces(const Scene& s,std::size_t k,const Bounds3& b){
    std::vector<std::int32_t> out;
    if(!intersects(s.mesh.sources[k].bounds,b))return out;
    for(auto i:s.mesh.query(b))if(s.mesh.face_source[i]==k)out.push_back(i);
    std::sort(out.begin(),out.end(),[&](auto a,auto c){return s.mesh.rank(a)<s.mesh.rank(c);});
    return out;
}
// Original eachMeshFace: source registration order, then faces.
template<class F> void each_face(const Scene& s,const Bounds3& b,bool support_only,F&& visit){
    auto ids=s.mesh.query(b);
    std::sort(ids.begin(),ids.end(),[&](auto a,auto c){const auto sa=s.mesh.face_source[a],sc=s.mesh.face_source[c];return sa!=sc?sa<sc:s.mesh.rank(a)<s.mesh.rank(c);});
    for(auto i:ids){const auto k=s.mesh.face_source[i];const auto& src=s.mesh.source_at(k);
        if(!intersects(src.bounds,b)||(support_only&&!src.support))continue;visit(i,k);}
}
std::optional<Contact> sweep_face(const MeshFace& face,double x,double z,double y,double dx,double dz,double radius,double height){
    const double lo=y+.002,hi=y+height-.002;
    if(face.bounds[4]<=lo||face.bounds[1]>=hi)return {};
    auto poly=hull_xz(clip_y(clip_y(verts(face),lo,true),hi,false));
    if(poly.empty())return {};
    if(auto prior=hull_contact(poly,x,z,radius,face)){
        auto end=hull_contact(poly,x+dx,z+dz,radius,face);
        if(prior->nx*dx+prior->nz*dz< -1e-9||(end&&end->depth>prior->depth+1e-5)){
            Contact c=end?*end:*prior;c.nx=prior->nx;c.nz=prior->nz;c.toi=0;return c;
        }
        return {};
    }
    std::optional<Contact> best;
    const size_t n=poly.size()==2?1:poly.size();
    for(size_t i=0;i<n;++i){
        const auto& a=poly[i];const auto& b=poly[(i+1)%poly.size()];const double ex=b[0]-a[0],ez=b[1]-a[1],l=std::hypot(ex,ez);
        Prim o;o.bot=lo-1;o.top=hi+1;
        if(l<1e-9){o.cyl=true;o.cx=a[0];o.cz=a[1];o.r=0;}
        else{o.cx=(a[0]+b[0])/2;o.cz=(a[1]+b[1])/2;o.hx=0;o.hz=l/2;o.c=ez/l;o.s=ex/l;}
        auto hit=sweep_prim(o,x,z,y,dx,dz,radius,height);
        if(hit&&(!best||hit->toi<best->toi))best=hit;
    }
    return best;
}
bool leaving_closed_side(const MeshSource& src,const MeshFace& face,double x,double z,double dx,double dz){
    const auto& n=face.normal;
    if(!src.closed||!src.support||std::abs(n[1])>1e-8||n[0]*dx+n[2]*dz<=1e-9)return false;
    const auto& a=face.points[0];
    return n[0]*(x-a[0])+n[2]*(z-a[2])<=.002;
}
bool walkable(const MeshFace& f){return f.normal[1]>1e-9&&std::hypot(f.normal[0],f.normal[2])/f.normal[1]<=walk_grade+1e-9;}
bool reachable_walk_face(const MeshFace& face,double x,double z,double y,double radius){
    if(!std::isfinite(y)||face.normal[1]<=1e-9)return false;
    const double grade=std::hypot(face.normal[0],face.normal[2])/face.normal[1];
    if(grade>walk_grade+1e-9)return false;
    auto p=disk_point(verts(face),x,z,radius);if(!p)return false;
    auto h=plane_y(face,(*p)[0],(*p)[1]);const double d=std::hypot((*p)[0]-x,(*p)[1]-z);
    return h&&y>=*h-grade*d-.004;
}
bool connected_walk_face(const Scene& s,std::size_t k,std::int32_t fi,double x,double z,double y,double radius){
    const auto& face=s.mesh.face(fi);
    if(!walkable(face)||!std::isfinite(y))return false;
    auto p=disk_point(verts(face),x,z,radius);if(!p)return false;
    const double dx=(*p)[0]-x,dz=(*p)[1]-z,d=std::hypot(dx,dz);const auto h=plane_y(face,(*p)[0],(*p)[1]);
    if(*h>y+walk_grade*d+.004)return false;
    const double span=walk_grade*d+.004,eps=1e-7;
    struct Interval {std::int32_t f;double lo,hi,base,delta,reach;};
    std::vector<Interval> iv;
    for(auto j:source_faces(s,k,{std::min(x,(*p)[0])-eps,y-span,std::min(z,(*p)[1])-eps,std::max(x,(*p)[0])+eps,y+span,std::max(z,(*p)[1])+eps})){
        const auto& f=s.mesh.face(j);if(!walkable(f))continue;
        double lo=0,hi=1;bool reject=false;
        for(int i=0;i<3;++i){
            const auto& a=f.points[i];const auto& b=f.points[(i+1)%3];const double ex=b[0]-a[0],ez=b[2]-a[2];
            const double c=ex*(z-a[2])-ez*(x-a[0]),v=ex*dz-ez*dx;
            if(std::abs(v)<1e-12){if(c>1e-9){reject=true;break;}}
            else if(v>0)hi=std::min(hi,(1e-9-c)/v);
            else lo=std::max(lo,(1e-9-c)/v);
            if(lo>hi){reject=true;break;}
        }
        if(reject)continue;
        const double base=*plane_y(f,x,z),delta=*plane_y(f,(*p)[0],(*p)[1])-base;
        iv.push_back({j,lo,hi,base,delta,inf});
    }
    double start=-inf;
    for(auto& a:iv)if(a.lo<=eps&&a.base<=y+.004)start=std::max(start,a.base);
    if(start<y-span)return false;
    for(auto& a:iv)if(a.lo<=eps&&std::abs(a.base-start)<=eps)a.reach=0;
    for(size_t k2=0;k2<iv.size();++k2){
        bool changed=false;
        for(auto& a:iv){
            if(a.reach==inf)continue;
            if(a.f==fi&&a.hi>=1-eps)return true;
            for(auto& b:iv){
                const double lo=std::max({a.reach,a.lo,b.lo}),hi=std::min({a.hi,b.hi,b.reach});
                if(lo>hi)continue;
                const double offset=a.base-b.base,slope=a.delta-b.delta;double t=lo;
                if(std::abs(offset+slope*t)>eps){
                    if(std::abs(slope)<1e-12)continue;
                    t=-offset/slope;if(t<lo-eps||t>hi+eps)continue;
                    t=std::clamp(t,lo,hi);
                }
                if(t<b.reach-eps){b.reach=t;changed=true;}
            }
        }
        if(!changed)break;
    }
    return false;
}
}

std::optional<Contact> interior(const Scene& s,std::size_t k,double x,double z,double y,double radius,double height){
    const auto& src=s.mesh.source_at(k);if(!src.closed)return {};
    const double mid=y+height/2;const auto& b=src.bounds;
    if(x<=b[0]||x>=b[3]||z<=b[2]||z>=b[5]||mid<=b[1]||mid>=b[4])return {};
    struct H {double h;int sign;};std::vector<H> hits;
    for(auto i:source_faces(s,k,{x,mid,z,x,b[4],z})){
        const auto& f=s.mesh.face(i);auto h=face_point_y(f,x,z);
        if(h&&*h>=mid-1e-8)hits.push_back({*h,f.normal[1]>0?1:f.normal[1]<0?-1:0});
    }
    std::stable_sort(hits.begin(),hits.end(),[](const H& a,const H& c){return a.h<c.h;});
    int winding=0;
    for(size_t i=0;i<hits.size();){
        const double h=hits[i].h;if(std::abs(h-mid)<=1e-8)return {};
        bool positive=false,negative=false;
        do{positive|=hits[i].sign>0;negative|=hits[i].sign<0;++i;}while(i<hits.size()&&std::abs(hits[i].h-h)<=1e-8);
        winding+=int(positive)-int(negative);
    }
    if(!winding)return {};
    std::optional<Contact> best;bool on_boundary=false;
    for(auto i:source_faces(s,k,{b[0],mid,b[2],b[3],mid,b[5]})){
        auto poly=hull_xz(clip_y(clip_y(verts(s.mesh.face(i)),mid,true),mid,false));
        for(size_t e=0;e<poly.size();++e){
            const auto& a=poly[e];const auto& q=poly[(e+1)%poly.size()];const double dx=q[0]-a[0],dz=q[1]-a[1],l=dx*dx+dz*dz;
            const double t=l?std::clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0.,1.):0;
            const double vx=a[0]+dx*t-x,vz=a[1]+dz*t-z,dist=std::hypot(vx,vz);
            if(dist<=1e-8){on_boundary=true;continue;}
            if(!best||dist+radius<best->depth){Contact c;c.nx=vx/dist;c.nz=vz/dist;c.depth=dist+radius;c.collider={Kind::source,std::uint32_t(k)};c.instance=src.id;best=c;}
        }
    }
    if(on_boundary)return {};
    return best;
}

std::vector<Contact> contacts(const Scene& s,double x,double z,double y,double radius,double height,const double* from){
    std::vector<Contact> out;
    for(size_t i=0;i<s.boxes.size();++i){
        if(!box_may_touch(s.boxes[i],x-radius,z-radius,x+radius,z+radius))continue;
        auto o=box_prim(s.boxes[i]);if(o.top<=y+skin||o.bot>=y+height-skin)continue;
        if(auto c=touch(o,x,z,radius)){Contact h;h.nx=c->nx;h.nz=c->nz;h.depth=c->depth;h.collider={Kind::box,std::uint32_t(i)};out.push_back(h);}
    }
    for(auto i:highland_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        const auto o=highland_prim(s.highland_primitives[i]);if(o.top<=y+skin||o.bot>=y+height-skin)continue;
        if(auto c=touch(o,x,z,radius)){Contact h;h.nx=c->nx;h.nz=c->nz;h.depth=c->depth;h.collider={Kind::highland,i};h.instance=s.highland_primitives[i].source;out.push_back(h);}
    }
    for(auto i:cylinder_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        auto o=cylinder_prim(s.cylinders[i]);if(o.top<=y+skin||o.bot>=y+height-skin)continue;
        if(auto c=touch(o,x,z,radius)){Contact h;h.nx=c->nx;h.nz=c->nz;h.depth=c->depth;h.collider={Kind::cylinder,i};out.push_back(h);}
    }
    const Bounds3 body{x-radius,y+.002,z-radius,x+radius,y+height-.002,z+radius};
    std::vector<char> inner(s.mesh.sources.size(),0);
    for(auto k:s.mesh.source_candidates(body)){
        if(s.walking_mesh_sources.count(s.mesh.sources[k].id)||!intersects(s.mesh.sources[k].bounds,body))continue;
        if(auto c=interior(s,k,x,z,y,radius,height)){inner[k]=1;out.push_back(*c);}
    }
    each_face(s,body,false,[&](std::int32_t i,std::size_t k){
        if(inner[k]||s.walking_mesh_sources.count(s.mesh.sources[k].id))return;const auto& f=s.mesh.face(i);const auto& src=s.mesh.source_at(k);
        if(f.bounds[4]<=y+.002||f.bounds[1]>=y+height-.002)return;
        if(from&&leaving_closed_side(src,f,from[0],from[1],x-from[0],z-from[1]))return;
        if(src.support&&f.normal[1]>1e-9){const auto py=plane_y(f,x,z);if((py&&y>=*py-.004)||connected_walk_face(s,k,i,x,z,y,radius))return;}
        auto c=hull_contact(hull_xz(clip_y(clip_y(verts(f),y+.002,true),y+height-.002,false)),x,z,radius,f);
        if(c){c->collider=src.closed?Collider{Kind::source,std::uint32_t(k)}:Collider{Kind::face,std::uint32_t(i)};c->instance=src.id;out.push_back(*c);}
    });
    return out;
}

std::vector<Contact> boundary_sweep(const Scene& s,double x,double z,double y,double dx,double dz,double radius,double height,const MoveContext* move){
    if(std::hypot(dx,dz)<1e-9)return {};
    std::vector<Contact> hits;
    const Bounds3 b{std::min(x,x+dx)-radius,y+.002,std::min(z,z+dz)-radius,std::max(x,x+dx)+radius,y+height-.002,std::max(z,z+dz)+radius};
    for(auto k:s.mesh.source_candidates(b)){
        const auto& src=s.mesh.source_at(k);if(s.walking_mesh_sources.count(src.id)||!intersects(src.bounds,b))continue;
        if(auto prior=interior(s,k,x,z,y,radius,height)){
            auto end=interior(s,k,x+dx,z+dz,y,radius,height),middle=interior(s,k,x+dx/2,z+dz/2,y,radius,height);
            // Only short decreasing-depth steps can recover an invalid interior position.
            if(std::hypot(dx,dz)<=radius&&
               (middle?middle->depth<prior->depth-1e-5:prior->nx*dx+prior->nz*dz>1e-9)&&
               (!end||(middle&&end->depth<middle->depth-1e-5)))continue;
            prior->toi=0;hits.push_back(*prior);continue;
        }
        for(auto i:source_faces(s,k,b)){
            const auto& face=s.mesh.face(i);
            if(leaving_closed_side(src,face,x,z,dx,dz))continue;
            // Coplanar walkable seams adjacent to the selected ground must not snag.
            if(src.support&&face.normal[1]>1e-9&&move){
                const auto f0=plane_y(face,x,z),f1=plane_y(face,x+dx,z+dz);
                const double slope=std::hypot(face.normal[0],face.normal[2])/face.normal[1];
                const bool above=f0&&y>=*f0-.004;
                const bool selected=move->finite_floor&&f1&&std::abs(*f1-move->floor)<=.004;
                if(above&&((selected&&move->grounded&&slope<=walk_grade+1e-9)||*f1<=*f0+1e-8))continue;
                const double reach=radius+std::hypot(dx,dz),floor=move->finite_floor?move->floor:-inf;
                if(move->grounded&&(reachable_walk_face(face,x,z,y,reach)||connected_walk_face(s,k,i,x,z,y,reach))&&
                   (reachable_walk_face(face,x+dx,z+dz,floor,reach)||connected_walk_face(s,k,i,x+dx,z+dz,floor,reach)))continue;
            }
            if(auto hit=sweep_face(face,x,z,y,dx,dz,radius,height)){
                hit->collider={Kind::face,std::uint32_t(i)};hit->instance=src.id;hits.push_back(*hit);
            }
        }
    }
    std::stable_sort(hits.begin(),hits.end(),[](const Contact& a,const Contact& c){return a.toi<c.toi;});
    std::vector<Contact> out;
    for(auto& h:hits){
        if(h.toi>hits[0].toi+1e-6)break;
        if(!std::any_of(out.begin(),out.end(),[&](const Contact& q){return q.instance==h.instance&&std::hypot(q.nx-h.nx,q.nz-h.nz)<1e-6;}))out.push_back(h);
    }
    return out;
}

std::vector<Contact> static_sweep(const Scene& s,double x,double z,double y,double dx,double dz,double radius,double height){
    if(std::hypot(dx,dz)<1e-9)return {};
    std::vector<Contact> hits;
    const double minx=std::min(x,x+dx)-radius,minz=std::min(z,z+dz)-radius;
    const double maxx=std::max(x,x+dx)+radius,maxz=std::max(z,z+dz)+radius;
    for(size_t i=0;i<s.boxes.size();++i){
        if(!box_may_touch(s.boxes[i],minx,minz,maxx,maxz))continue;
        if(auto c=sweep_prim(box_prim(s.boxes[i]),x,z,y,dx,dz,radius,height)){
            c->collider={Kind::box,std::uint32_t(i)};hits.push_back(*c);
        }
    }
    for(auto i:highland_candidates(s,minx,minz,maxx,maxz))if(auto c=sweep_prim(highland_prim(s.highland_primitives[i]),x,z,y,dx,dz,radius,height)){
        c->collider={Kind::highland,i};c->instance=s.highland_primitives[i].source;hits.push_back(*c);
    }
    for(auto i:cylinder_candidates(s,minx,minz,maxx,maxz))if(auto c=sweep_prim(cylinder_prim(s.cylinders[i]),x,z,y,dx,dz,radius,height)){
        c->collider={Kind::cylinder,i};hits.push_back(*c);
    }
    if(hits.empty())return hits;
    std::stable_sort(hits.begin(),hits.end(),[](const Contact& a,const Contact& c){return a.toi<c.toi;});
    std::vector<Contact> out;for(auto& h:hits)if(h.toi<=hits[0].toi+1e-6)out.push_back(h);
    return out;
}

std::optional<double> mesh_descent(const Scene& s,double x,double z,double y,double target,double radius){
    if(target>=y)return {};
    const double from=y+.002,to=target;std::optional<double> best;
    each_face(s,{x-radius,to,z-radius,x+radius,from,z+radius},false,[&](std::int32_t i,std::size_t k){
        const auto& f=s.mesh.face(i);
        if(s.mesh.sources[k].support||std::abs(f.normal[1])<1e-9)return;
        auto poly=clip_y(verts(f),from,false);
        double lo=std::max(best?*best:to,f.bounds[1]),hi=std::min(from,f.bounds[4]);
        if(hi<lo||!disk_point(clip_y(poly,lo,true),x,z,radius))return;
        for(int j=0;j<24;++j){const double mid=(lo+hi)/2;if(disk_point(clip_y(poly,mid,true),x,z,radius))lo=mid;else hi=mid;}
        if(!disk_point(clip_y(poly,lo,true),x,z,radius))return;
        const double limit=std::min(y,lo);
        if(!best||limit>*best)best=limit;
    });
    return best;
}

double ceiling(const Scene& s,double x,double z,double y,double target,double radius,double height){
    double top=target;
    // Box sampleCeiling: limit shrinks to each successive blocking underside.
    double limit=target;std::optional<double> box;
    for(const auto& b:s.boxes){
        if(!box_may_touch(b,x-radius,z-radius,x+radius,z+radius))continue;
        auto o=box_prim(b);
        if(o.bot<y+height-skin||o.bot>limit+height||!touch(o,x,z,radius))continue;
        box=o.bot;limit=o.bot-height-skin;
    }
    for(auto i:highland_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        auto o=highland_prim(s.highland_primitives[i]);if(o.bot<y+height-skin||o.bot>limit+height||!touch(o,x,z,radius))continue;
        box=o.bot;limit=o.bot-height-skin;
    }
    for(auto i:cylinder_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        auto o=cylinder_prim(s.cylinders[i]);
        if(o.bot<y+height-skin||o.bot>limit+height||!touch(o,x,z,radius))continue;
        box=o.bot;limit=o.bot-height-skin;
    }
    // Mesh ceiling: lowest blocking face limit.
    const double from=y+height-.002,to=target+height;std::optional<double> mesh;
    each_face(s,{x-radius,from,z-radius,x+radius,to,z+radius},false,[&](std::int32_t i,std::size_t k){
        const auto& f=s.mesh.face(i);
        if(s.walking_mesh_sources.count(s.mesh.sources[k].id)||(s.mesh.sources[k].support?f.normal[1]>=-1e-9:std::abs(f.normal[1])<1e-9))return;
        auto poly=clip_y(verts(f),from,true);
        double lo=std::max(from,f.bounds[1]),hi=std::min(mesh?*mesh:to,f.bounds[4]);
        if(hi<lo||!disk_point(clip_y(poly,hi,false),x,z,radius))return;
        for(int j=0;j<24;++j){const double mid=(lo+hi)/2;if(disk_point(clip_y(poly,mid,false),x,z,radius))hi=mid;else lo=mid;}
        if(!disk_point(clip_y(poly,hi,false),x,z,radius))return;
        if(!mesh||hi<*mesh)mesh=hi;
    });
    // staticCeiling returns the mesh hit only when lower than the box underside.
    std::optional<double> hit=box;if(mesh&&(!box||*mesh<*box))hit=mesh;
    if(hit)top=std::min(top,*hit-height-skin);
    return top;
}

MeshSlope mesh_slope(const Scene& s,double x,double z,double floor){
    MeshSlope out;if(!std::isfinite(floor))return out;
    // meshSupport(x,z,floor,floor-.002): highest supporting face, ties to the steeper.
    const MeshFace* best=nullptr;double by=0;
    each_face(s,{x,floor-.002-.002,z,x,floor+.002,z},true,[&](std::int32_t i,std::size_t){
        const auto& f=s.mesh.face(i);if(f.normal[1]<=1e-9)return;
        auto y=face_point_y(f,x,z);if(!y||*y>floor+.002||*y<floor-.002-.002)return;
        if(!best||*y>by+1e-8||(std::abs(*y-by)<=1e-8&&f.normal[1]<best->normal[1])){best=&f;by=*y;}
    });
    if(!best||std::abs(by-floor)>.002)return out;
    out.present=true;
    const auto& n=best->normal;const double angle=std::acos(std::clamp(n[1],-1.,1.));
    const double walk=50*3.141592653589793/180;
    if(!(angle>walk+1e-10)){out.walk=true;return out;}
    const double h=std::hypot(n[0],n[2]);
    if(h>1e-9)out.slope={-n[0]/h,-n[2]/h,h/n[1]};else out.walk=true;
    return out;
}

std::vector<MeshEntry> mesh_traversal_entries(const Scene& s,double x,double z,double y,double dx,double dz,double radius,double height,double reach,double alignment){
    const double len=std::hypot(dx,dz);if(len<1e-8)return {};
    dx/=len;dz/=len;
    const Bounds3 b{std::min(x,x+dx*reach)-radius,y+.002,std::min(z,z+dz*reach)-radius,
                    std::max(x,x+dx*reach)+radius,y+height-.002,std::max(z,z+dz*reach)+radius};
    std::vector<MeshEntry> out;
    // The original meshTraversalHits does not use the ordinary grounded
    // boundary filter: test the actual face and directed entry alignment.
    for(auto k:s.mesh.source_candidates(b)){
        const auto& source=s.mesh.source_at(k);if(!source.support||!source.traverse||!intersects(source.bounds,b))continue;
        auto best=traversal_search::memo({traversal_search::entry,double(source.id),x,z,y,dx,dz,radius,height,reach,alignment},[&](){
        std::optional<MeshEntry> best;
        for(auto i:source_faces(s,k,b)){
            const auto& f=s.mesh.face(i);auto c=sweep_face(f,x,z,y,dx*reach,dz*reach,radius,height);
            if(c&&-(dx*c->nx+dz*c->nz)>=alignment&&(!best||c->toi<best->toi))
                best=MeshEntry{source.id,std::size_t(i),c->toi,c->nx,c->nz,f.normal};
        }
        return best;});
        if(best)out.push_back(*best);
    }
    std::stable_sort(out.begin(),out.end(),[](const auto& a,const auto& b){return a.toi<b.toi;});
    return out;
}
std::optional<ClimbFace> mesh_climb_face(const Scene& s,std::uint32_t source,double x,double z,double y,double dx,double dz,double lo,double hi){
    auto it=std::find_if(s.mesh.sources.begin(),s.mesh.sources.end(),[&](const auto& a){return a.id==source;});
    if(it==s.mesh.sources.end()||!it->support||!it->traverse)return {};
    const auto k=std::size_t(it-s.mesh.sources.begin());
    const double ax=x+dx*lo,az=z+dz*lo,bx=x+dx*hi,bz=z+dz*hi;
    const Bounds3 b{std::min(ax,bx)-1e-7,y-1e-7,std::min(az,bz)-1e-7,std::max(ax,bx)+1e-7,y+1e-7,std::max(az,bz)+1e-7};
    std::optional<ClimbFace> best;
    for(auto i:source_faces(s,k,b)){
        const auto& f=s.mesh.face(i);const auto& n=f.normal;const auto& a=f.points[0];
        const double den=n[0]*dx+n[2]*dz;
        if(n[1]<-.65||den>=-.08)continue;
        const double t=(n[0]*(a[0]-x)+n[1]*(a[1]-y)+n[2]*(a[2]-z))/den;
        if(t<lo-1e-8||t>hi+1e-8||(best&&t>=best->along))continue;
        const Point3 p{x+dx*t,y,z+dz*t};
        bool inside=true;
        for(int j=0;j<3;++j){
            const auto& a=f.points[j];const auto& b=f.points[(j+1)%3];
            const Point3 u{b[0]-a[0],b[1]-a[1],b[2]-a[2]},v{p[0]-a[0],p[1]-a[1],p[2]-a[2]};
            const Point3 c{u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]};
            if(c[0]*n[0]+c[1]*n[1]+c[2]*n[2]<-1e-7){inside=false;break;}
        }
        if(inside)best=ClimbFace{p,n,t,-den/std::max(n[1],1e-8),std::size_t(i)};
    }
    return best;
}
bool visit_mesh_mantle_plans(const Scene& s,const MeshEntry& entry,double x,double z,double y,double dx,double dz,double radius,double height,double step,double reach,const std::function<bool(const MantlePlan&)>& visitor,std::size_t* samples){
    auto it=std::find_if(s.mesh.sources.begin(),s.mesh.sources.end(),[&](const auto& a){return a.id==entry.source;});
    const double len=std::hypot(dx,dz);if(len<1e-8||it==s.mesh.sources.end()||!it->support||!it->traverse)return false;
    dx/=len;dz/=len;
    const auto k=std::size_t(it-s.mesh.sources.begin());
    double top=-inf;for(auto i:it->faces)top=std::max(top,s.mesh.face(i).bounds[4]);
    const double over=std::min(top+.045,y+height+.045);
    auto sample=[&](double px,double pz)->std::optional<MantlePoint>{
        return traversal_search::memo({traversal_search::stance_sample,double(entry.source),y,step,over,px,pz},[&](){
        if(samples)++*samples;
        std::optional<MantlePoint> best;
        for(auto i:source_faces(s,k,{px,y+step,pz,px,over,pz})){
            const auto& f=s.mesh.face(i);if(f.normal[1]<=1e-9)continue;
            auto h=face_point_y(f,px,pz);if(!h||*h<=y+step||*h>over)continue;
            if(!best||*h>best->point[1]+1e-8||(std::abs(*h-best->point[1])<=1e-8&&f.normal[1]<best->normal[1]))
                best=MantlePoint{{px,*h,pz},f.normal,std::size_t(i)};
        }
        return best;});
    };
    const double walk_cos=std::cos(50*3.141592653589793/180)-1e-8;
    auto walkable=[&](const std::optional<MantlePoint>& p){return p&&p->normal[1]>=walk_cos;};
    unsigned offered=0;
    std::vector<double> shifts{0};
    for(double shift=.16;shift<=radius+.195+reach+1e-8;shift+=.16){shifts.push_back(shift);shifts.push_back(-shift);}
    // Preserve centre ray, bounded lateral alternatives, and offer order.
    // These are candidates only: the Player still owns path/landing checks.
    for(double shift:shifts){
        double last=-inf;
        for(double d=radius+reach+.1;d<=2.4;d+=.08){
            if(d-last<.16-1e-8)continue;
            const double tx=x+dx*d-dz*shift,tz=z+dz*d+dx*shift;
            auto stand=sample(tx,tz);if(!walkable(stand)||stand->point[1]-y>height)continue;
            bool valid=true;
            for(int i=0;i<8;++i){
                const double a=i*3.141592653589793/4;
                auto p=sample(tx+std::cos(a)*radius*.8,tz+std::sin(a)*radius*.8);
                if(!walkable(p)||std::abs(p->point[1]-stand->point[1])>.24){valid=false;break;}
            }
            if(!valid)continue;
            std::optional<std::array<MantlePoint,2>> hands;
            for(double offset:{radius+.12,radius,.2,.1}){
                std::array<MantlePoint,2> pair{};
                bool ok=true;
                for(int i=0;i<2;++i){
                    const double sign=i==0?-1.:1.;
                    auto p=sample(tx-dx*offset+entry.nz*sign*.195,tz-dz*offset-entry.nx*sign*.195);
                    if(!p||p->normal[1]<=.35||p->point[1]-y>height){ok=false;break;}
                    pair[i]=*p;
                }
                if(ok){hands=pair;break;}
            }
            if(!hands)continue;
            if(visitor(MantlePlan{entry.source,entry.toi,entry.nx,entry.nz,stand->point[1]+.045,*stand,*hands}))return true;
            last=d;if(++offered>=3)break;
        }
        if(offered)break;
    }
    return false;
}
std::vector<MantlePlan> mesh_mantle_plans(const Scene& s,const MeshEntry& entry,double x,double z,double y,double dx,double dz,double radius,double height,double step,double reach){
    std::vector<MantlePlan> out;
    visit_mesh_mantle_plans(s,entry,x,z,y,dx,dz,radius,height,step,reach,[&](const auto& plan){out.push_back(plan);return false;});
    return out;
}
std::optional<MantlePoint> mesh_traversal_support(const Scene& s,double x,double z,double maximum,double minimum){
    std::optional<MantlePoint> best;
    each_face(s,{x,minimum-.002,z,x,maximum+.002,z},true,[&](std::int32_t i,std::size_t){
        const auto& f=s.mesh.face(i);if(f.normal[1]<=1e-9)return;
        auto y=face_point_y(f,x,z);if(!y||*y>maximum+.002||*y<minimum-.002)return;
        if(!best||*y>best->point[1]+1e-8||(std::abs(*y-best->point[1])<=1e-8&&f.normal[1]<best->normal[1]))
            best=MantlePoint{{x,*y,z},f.normal,std::size_t(i)};
    });
    return best;
}
}
