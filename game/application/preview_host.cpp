#include "game/application/preview_host.h"
#include "game/application/session.hpp"
#include "game/character/camera.hpp"
#include "game/character/limb_ik.hpp"
#include "game/world/surfaces.hpp"
#include "game/world/world_collision.hpp"
#include "game/world/walker.hpp"
#include <cmath>
#include <memory>
#include <sstream>
#include <iomanip>
#include <streambuf>
#include <chrono>
#include <vector>
namespace {
std::unique_ptr<sb::Session> session;
std::string save_buffer,interaction_buffer,open_error,economy_buffer;
double target_state[1+512*9]{};
double state[SB_PLAYER_STATE_COUNT]{},camera_state[8]{},contacts_state[34]{},ik_state[9]{},pose_action_state[82]{};
sb::CameraView camera;
sb::CameraFrame camera_frame;
double actor_state[4]{},walker_state[SB_PLAYER_STATE_COUNT]{};
struct Lent {bool used=false;sb::Walker walker;};
std::vector<Lent> lent;
sb::Walker* lend(int id){return session&&id>=0&&id<int(lent.size())&&lent[std::size_t(id)].used?&lent[std::size_t(id)].walker:nullptr;}
class MemoryInput:public std::streambuf {
public:
    MemoryInput(const void* bytes,size_t length) {
        auto* start=const_cast<char*>(static_cast<const char*>(bytes));
        setg(start,start,start+length);
    }
protected:
    // Scene extensions use bounded lookahead. Match file-stream semantics
    // for the actual Web/JNI memory-backed scene reader without copying.
    pos_type seekoff(off_type offset,std::ios_base::seekdir way,std::ios_base::openmode mode) override {
        if(!(mode&std::ios_base::in)||(mode&std::ios_base::out))return pos_type(off_type(-1));
        const off_type length=egptr()-eback();
        off_type origin=0;
        if(way==std::ios_base::cur)origin=gptr()-eback();
        else if(way==std::ios_base::end)origin=length;
        else if(way!=std::ios_base::beg)return pos_type(off_type(-1));
        if(offset<-origin||offset>length-origin)return pos_type(off_type(-1));
        const auto next=origin+offset;
        setg(eback(),eback()+next,egptr());
        return pos_type(next);
    }
    pos_type seekpos(pos_type pos,std::ios_base::openmode mode) override {
        return seekoff(off_type(pos),std::ios_base::beg,mode);
    }
};
// Wall time is metadata input, never the authoritative simulation tick.
uint64_t acquisition_wall_ms(){
 const auto n=std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
 return n>0?static_cast<uint64_t>(n):0;
}
uint64_t join(uint32_t lo,uint32_t hi) {return uint64_t(lo)|(uint64_t(hi)<<32);}
}
extern "C" int sb_open(const char* scene,size_t scene_len,const void* glb,size_t glb_len,
                        uint32_t seed_lo,uint32_t seed_hi,uint32_t secret_lo,uint32_t secret_hi) {
    open_error.clear();
    if(!scene||!glb||!scene_len||scene_len>16u*1024*1024||glb_len>32u*1024*1024){open_error="scene/GLB input size limit";return 0;}
    MemoryInput sbuf(scene,scene_len),gbuf(glb,glb_len);
    std::istream si(&sbuf),gi(&gbuf);sb::Scene definition;
    if(!sb::read_scene(si,definition,&open_error))return 0;
    if(glb_len!=definition.asset_bytes||!sb::validate_glb(gi,definition.asset_bytes)){open_error="GLB length/container rejected";return 0;}
    session=std::make_unique<sb::Session>(std::move(definition),join(seed_lo,seed_hi),join(secret_lo,secret_hi));
    camera={};camera_frame={};save_buffer.clear();lent.clear();return 1;
}
extern "C" const char* sb_open_error(){return open_error.c_str();}
extern "C" int sb_step(uint32_t actor,uint32_t tick,int32_t x,int32_t z,uint32_t flags) {
    if(!session||flags>3||tick==UINT32_MAX)return 0;
    return session->step({actor,tick,x,z,(flags&1)!=0,(flags&2)!=0})==sb::Result::accepted;
}
extern "C" double sb_scene_ray(double x,double y,double z,double dx,double dy,double dz,double length){
    if(!session||!std::isfinite(x+y+z+dx+dy+dz+length)||length<=0)return 0;
    return sb::camera_ray(session->scene(),{x,y,z},{dx,dy,dz},length);
}
extern "C" int sb_action_cost(uint32_t tick,int32_t stamina){
    if(!session||session->tick()!=tick||session->scene().encounter.enabled()||stamina<0||stamina>sb::resource_max)return 0;
    return session->spend_skill(0,stamina);
}
extern "C" int sb_motion_step(uint32_t tick,int32_t x,int32_t z,double speed){
    return session&&speed>=0&&session->step({sb::player_id,tick,x,z,false,false},speed)==sb::Result::accepted;
}
// Swept placement of one non-player body: floor step, closed geometry and
// deep water, with a single axis slide. Reads the scene only; no tick.
extern "C" const double* sb_actor_move(double x,double y,double z,double dx,double dz,double radius,double height){
    if(!session||!std::isfinite(x+y+z+dx+dz)||!(radius>0&&radius<2)||!(height>0&&height<4)||std::hypot(dx,dz)>4)return nullptr;
    const auto& scene=session->scene();
    auto attempt=[&](double mx,double mz){
        const double tx=x+mx,tz=z+mz,floor=sb::presentation_floor(scene,tx,tz,y+.48);
        if(!std::isfinite(floor)||std::abs(floor-y)>.28)return false;
        if(const auto water=sb::water_at(scene,tx,tz);water&&water->surface-floor>.6)return false;
        const double from[]={x,z,y};
        if(!sb::collision::contacts(scene,tx,tz,floor,radius,height,from).empty()||
           !sb::collision::static_sweep(scene,x,z,y,mx,mz,radius,height).empty())return false;
        actor_state[0]=tx;actor_state[1]=floor;actor_state[2]=tz;return true;
    };
    actor_state[0]=x;actor_state[1]=y;actor_state[2]=z;
    actor_state[3]=attempt(dx,dz)||(dx!=0&&dz!=0&&(attempt(dx,0)||attempt(0,dz)))?1:0;
    return actor_state;
}
extern "C" int sb_respawn(uint32_t tick){
    if(!session||session->tick()!=tick||!session->respawn())return 0;
    camera={};return 1;
}
extern "C" int sb_camera_frame(double boom,double pivot,double fov){
    if(!(boom>=1&&boom<=8)||!(pivot>=.5&&pivot<=3)||!(fov>=30&&fov<=90))return 0;
    camera_frame={boom,pivot,fov};return 1;
}
extern "C" double sb_command_tick(){
    if(!session||!session->find(sb::player_id)||session->tick()>UINT32_MAX)return -1;
    return double(session->tick());
}
extern "C" const double* sb_state() {
    if(!session||!session->find(sb::player_id))return nullptr;
    // Render reads the precise movement root, never the rounded registry projection.
    state[3]=double(session->tick());state[4]=double(session->revision());
    const auto& m=session->movement();
    const auto root=m.position_metres(),velocity=m.velocity_metres();
    state[0]=root[0];state[1]=root[1];state[2]=root[2];
    state[5]=velocity[0];state[6]=velocity[1];state[7]=velocity[2];state[8]=m.ground?1:0;state[9]=m.stamina/120.;state[10]=m.swimming?1:0;state[11]=m.sliding?1:0;state[12]=m.climb.source?2:m.mantle.source?1:0;
    return state;
}
namespace {
void write_state(double* out,const sb::Locomotion& m){
    const auto root=m.position_metres(),velocity=m.velocity_metres();
    out[0]=root[0];out[1]=root[1];out[2]=root[2];out[3]=double(session->tick());out[4]=0;
    out[5]=velocity[0];out[6]=velocity[1];out[7]=velocity[2];out[8]=m.ground?1:0;out[9]=m.stamina/120.;out[10]=m.swimming?1:0;out[11]=m.sliding?1:0;out[12]=m.climb.source?2:m.mantle.source?1:0;
}
const double* contacts_of(const sb::Locomotion& m){
    auto f=sb::traversal_frame(session->scene(),m);
    contacts_state[0]=f.mode;contacts_state[1]=f.phase;contacts_state[2]=f.nx;contacts_state[3]=f.nz;
    for(int i=0;i<4;++i){for(int k=0;k<3;++k){contacts_state[4+i*7+k]=f.contacts[i].point[k];contacts_state[7+i*7+k]=f.contacts[i].normal[k];}contacts_state[10+i*7]=f.contacts[i].weight;}
    contacts_state[32]=f.from_y;contacts_state[33]=f.to_y;
    return contacts_state;
}
const double* pose_of(const sb::Locomotion& m){
    if(!m.mesh_action)return nullptr;
    const auto& a=*m.mesh_action;auto* v=pose_action_state;
    v[0]=a.kind;v[1]=sb::traversal_frame(session->scene(),m).phase;
    v[2]=a.nx;v[3]=a.nz;v[4]=a.tilt;v[5]=a.old_tilt;v[6]=a.moving;v[7]=a.pull;
    v[8]=a.feature!=sb::terrain_traversal_feature&&!sb::box_traversal_feature(a.feature);
    for(int i=0;i<3;++i){v[9+i]=a.from[i];v[12+i]=a.to[i];}
    for(int i=0;i<4;++i)for(int previous=0;previous<2;++previous){
        const auto& h=previous?a.previous[i]:a.holds[i];auto* q=v+15+previous*28+i*7;
        for(int k=0;k<3;++k){q[k]=h.point[k];q[3+k]=h.normal[k];}q[6]=h.feature;
    }
    v[71]=a.feature;v[72]=a.duration;v[73]=a.lift_first;v[74]=a.over;
    for(int i=0;i<3;++i){v[75+i]=a.approach?(*a.approach)[i]:a.from[i];v[78+i]=a.entry_via?(*a.entry_via)[i]:0;}
    v[81]=bool(a.entry_via);return v;
}
}
extern "C" const double* sb_contacts(){return session?contacts_of(session->movement()):nullptr;}
// Raw committed action, not a reconstructed pose from current body position.
// Keep sb_contacts (34 doubles) ABI compatible with the existing Android host.
extern "C" const double* sb_pose_action(){return session?pose_of(session->movement()):nullptr;}
// Anybody else on the same ground, by the same solver (world/walker.hpp).
extern "C" int sb_walker_open(double x,double y,double z,double mantle,double climb){
    if(!session||!std::isfinite(x+y+z+mantle+climb)||mantle<0||climb<0)return -1;
    std::size_t i=0;while(i<lent.size()&&lent[i].used)++i;
    if(i==128)return -1;
    if(i==lent.size())lent.emplace_back();
    lent[i]={true,{}};lent[i].walker.build={mantle,climb};sb::place(lent[i].walker,x,y,z);return int(i);
}
extern "C" void sb_walker_close(int id){if(lend(id))lent[std::size_t(id)]={};}
extern "C" void sb_walker_place(int id,double x,double y,double z){if(auto* w=lend(id);w&&std::isfinite(x+y+z))sb::place(*w,x,y,z);}
extern "C" void sb_walker_release(int id){if(auto* w=lend(id))sb::release(*w);}
// Same row as sb_state. speed<0 displaces the body by x/z instead of walking.
extern "C" const double* sb_walker_step(int id,double x,double z,double speed,double rise){
    auto* w=lend(id);if(!w||!std::isfinite(x+z+speed+rise)||std::hypot(x,z)>4)return nullptr;
    if(speed<0)sb::shove(session->scene(),*w,x,z,session->tick());
    else sb::walk(session->scene(),*w,{x,z,speed,rise},session->tick());
    write_state(walker_state,w->body);return walker_state;
}
extern "C" const double* sb_walker_contacts(int id){auto* w=lend(id);return w?contacts_of(w->body):nullptr;}
extern "C" const double* sb_walker_pose(int id){auto* w=lend(id);return w?pose_of(w->body):nullptr;}
extern "C" double sb_presentation_floor(double x,double z,double maximum){
    if(!session||!std::isfinite(x)||!std::isfinite(z)||!std::isfinite(maximum))return -INFINITY;
    return sb::presentation_floor(session->scene(),x,z,maximum);
}
extern "C" double sb_presentation_water(double x,double z){
    if(!session||!std::isfinite(x)||!std::isfinite(z))return -INFINITY;
    const auto w=sb::water_at(session->scene(),x,z);return w?w->surface:-INFINITY;
}
extern "C" const double* sb_limb_ik(const double* p){
    if(!p)return nullptr;
    auto v=[&](int i){return sb::Vec3{p[i],p[i+1],p[i+2]};};
    auto r=sb::solve_limb(v(0),v(3),v(6),v(9),v(12),p[15]);if(!r.valid)return nullptr;
    for(int i=0;i<4;++i){ik_state[i]=r.upper[i];ik_state[i+4]=r.lower[i];}ik_state[8]=r.error;return ik_state;
}
extern "C" const double* sb_view_direction(double yaw,double right,double forward){
    if(!std::isfinite(yaw)||!std::isfinite(right)||!std::isfinite(forward)||std::abs(right)>2||std::abs(forward)>2)return nullptr;
    static std::array<double,2> out;
    out=sb::view_direction(yaw,right,forward);return out.data();
}
extern "C" const double* sb_camera(double yaw,double pitch,double aspect,double dt,int reset){
    if(!session||!std::isfinite(yaw)||!std::isfinite(pitch)||!std::isfinite(aspect)||!std::isfinite(dt))return nullptr;
    camera=sb::third_person_camera(session->scene(),session->movement(),camera,yaw,pitch,aspect,dt,reset!=0,camera_frame);
    for(int i=0;i<3;++i){camera_state[i]=camera.eye[i];camera_state[i+3]=camera.target[i];}
    camera_state[6]=camera.boom;camera_state[7]=camera.fallback?1:0;return camera_state;
}
// Read-only presentation query. Local room volume is source-derived; no
// gameplay, collision or persistence changes on render residency.
extern "C" int sb_interior(double x,double y,double z,double yaw,double hx,double hy,double hz,int active){
    if(!session)return 0;
    for(double v:{x,y,z,yaw,hx,hy,hz})if(!std::isfinite(v))return 0;
    if(hx<=0||hy<=0||hz<=0||hx>50||hy>50||hz>50)return 0;
    const auto c=std::cos(yaw),s=std::sin(yaw);
    auto local=[&](double a,double b,double d){const auto dx=a-x,dz=d-z;return sb::Point3{dx*c-dz*s,b-y,dx*s+dz*c};};
    const auto& p=session->movement();
    auto v=local(p.x/1000000.,p.y/1000000.+.85,p.z/1000000.);
    if(std::abs(v[0])<hx&&std::abs(v[1])<hy&&std::abs(v[2])<hz)return 2;
    auto distance=[&](sb::Point3 q){return std::hypot(std::hypot(std::max(0.,std::abs(q[0])-hx),std::max(0.,std::abs(q[1])-hy)),std::max(0.,std::abs(q[2])-hz));};
    const auto eye=local(camera.eye[0],camera.eye[1],camera.eye[2]);
    return std::min(distance(v),distance(eye))<=(active?55.:45.)?1:0;
}
// Render-only region residency. Keep collision and schedule state independent.
extern "C" int sb_chunk(double x0,double z0,double x1,double z1,int active){
    if(!session||!std::isfinite(x0)||!std::isfinite(z0)||!std::isfinite(x1)||!std::isfinite(z1)||x0>x1||z0>z1)return 0;
    auto distance=[&](double x,double z){return std::hypot(std::max(0.,std::max(x0-x,x-x1)),std::max(0.,std::max(z0-z,z-z1)));};
    const auto& p=session->movement();
    const auto d=distance(p.x/1000000.,p.z/1000000.);
    const auto e=distance(camera.eye[0],camera.eye[2]);
    return std::min(d,e)<=(active?145.:110.);
}
extern "C" const double* sb_targets(){
    if(!session)return nullptr;
    const auto& rows=session->scene().targets;
    target_state[0]=double(rows.size());size_t i=1;
    for(const auto& t:rows){const auto v=session->target_view(t);target_state[i++]=t.id;target_state[i++]=t.kind;target_state[i++]=v.x;target_state[i++]=v.y;target_state[i++]=v.z;target_state[i++]=v.vx;target_state[i++]=v.vz;target_state[i++]=v.mode;target_state[i++]=v.visible?1:0;}
    return target_state;
}
extern "C" uint32_t sb_nearby(){
    if(!session)return 0;const auto* t=session->nearby_target();return t?t->id:0;
}
extern "C" const char* sb_interact(uint32_t actor,uint32_t tick,uint32_t id){
    if(!session)return nullptr;const auto* t=session->interact(actor,tick,id);if(!t)return nullptr;
    interaction_buffer=t->name+" — "+t->title+"\n"+t->line;return interaction_buffer.c_str();
}
namespace {
// Both economy read models serialize the same authoritative node projection.
void write_gather_nodes(std::ostream& o,const sb::Session& s){
 const auto& l=s.ledger();bool comma=false;
 o<<"[";
 for(const auto& n:s.scene().economy.nodes){
  if(comma)o<<",";comma=true;
  o<<"["<<n.id<<","<<n.item<<","<<n.p[0]<<","<<n.p[1]<<","<<n.p[2]<<","<<l.available(n.id,s.tick())<<"]";
 }
 o<<"]";
}
}
extern "C" const char* sb_gather_state(){
 if(!session||!session->scene().economy.enabled())return nullptr;
 static std::string result;std::ostringstream o;
 o<<"{\"revision\":"<<session->ledger().revision()<<",\"gather\":"<<session->nearby_gather()<<",\"nodes\":";
 write_gather_nodes(o,*session);o<<"}";result=o.str();return result.c_str();
}
extern "C" const char* sb_economy(){
 if(!session||!session->scene().economy.enabled())return nullptr;
 const auto& c=session->scene().economy;const auto& l=session->ledger();
 const bool vendor=session->trade_reachable(sb::player_id,session->tick(),c.vendor),workerOpen=session->trade_reachable(sb::player_id,session->tick(),c.worker);
 std::ostringstream o;o<<"{\"vendorReach\":"<<(vendor?1:0)<<",\"workerReach\":"<<workerOpen<<",\"revision\":"<<l.revision()<<",\"silver\":"<<l.balance(sb::player_id)<<",\"gather\":"<<session->nearby_gather()<<",\"vendor\":"<<c.vendor<<",\"worker\":"<<c.worker<<",\"job\":"<<(l.job()?1:0)<<",\"nodes\":";
 write_gather_nodes(o,*session);
 o<<",\"offers\":[";bool comma=false;
 for(const auto& t:session->scene().targets){
  if(t.id!=c.vendor&&!c.producer(t.id))continue;
  const bool reach=t.id==c.vendor?vendor:t.id==c.worker?workerOpen:session->trade_reachable(sb::player_id,session->tick(),t.id);
  for(unsigned item=1;item<=c.item_count;++item){auto buy=l.quote(c,t.id,item,true),sell=l.quote(c,t.id,item,false);if(!buy&&!sell)continue;
   if(comma)o<<",";comma=true;o<<"["<<t.id<<","<<item<<","<<buy<<","<<sell<<","<<reach<<"]";}
 }
 o<<"],\"knowledge\":[";comma=false;
 for(unsigned item=1;item<=c.item_count;++item){
  if(!l.gather_count(item))continue;
  for(const auto& n:c.nodes)if(n.item==item){
   if(comma)o<<",";comma=true;
   o<<"["<<item<<","<<l.gather_count(item)<<","<<n.min<<","<<n.max<<","<<n.respawn<<"]";break;
  }
 }
 o<<"],\"jobs\":[";comma=false;
 for(const auto& [actor,j]:l.jobs()){if(comma)o<<",";comma=true;o<<"["<<actor<<","<<j.plan<<","<<j.stage<<"]";}
 o<<"],\"lots\":[";comma=false;
 for(const auto& [id,r]:l.lots()){
  if(comma)o<<",";comma=true;
  unsigned price=r.owner==sb::player_id?l.quote(c,c.vendor,r.item,false):l.quote(c,r.owner,r.item,true);
  o<<"["<<id<<","<<r.owner<<","<<r.item<<","<<r.quality<<","<<r.quantity<<","<<price<<"]";
 }
 if(session->scene().outer_region||session->scene().encounter.enabled()){
  sb::Id smith=0;
  for(const auto& t:session->scene().targets)
   if(t.id==c.smith&&session->interact(sb::player_id,session->tick(),t.id)){smith=t.id;break;}
  o<<"],\"smith\":"<<smith<<",\"equipment\":[";comma=false;
  for(const auto& [id,w]:l.weapons()){
   const auto price=l.smith_price(id);
   if(w.owner!=sb::player_id&&(!smith||w.owner!=smith||!price))continue;
   if(comma)o<<",";comma=true;
   o<<"["<<id<<","<<std::quoted(w.definition)<<","<<w.slot<<","<<price<<"]";
  }
 }
 o<<"]}";economy_buffer=o.str();return economy_buffer.c_str();
}
extern "C" const char* sb_player_equipment(){
 if(!session)return nullptr;
 static std::string result;std::ostringstream out;out<<"[";bool comma=false;
 const auto& ledger=session->ledger();
 for(unsigned slot=1;slot<=2;++slot){
  const auto* w=ledger.equipped_weapon(sb::player_id,slot);
  if(!w||w->wear>=100)continue;
  if(comma)out<<",";comma=true;
  out<<"["<<slot<<","<<w->id<<","<<std::quoted(w->definition)<<",false]";
 }
 // Only the pre-existing immutable wand lab profile has compatibility gear.
 // In particular an unarmed live-pose scene must not acquire a display-only item.
 if(ledger.weapons().empty()&&session->scene().encounter.enabled()&&
    session->scene().encounter.equipment==sb::training_wand_profile)
  out<<"[1,0,\"training_wand\",true]";
 out<<"]";result=out.str();return result.c_str();
}
extern "C" int sb_economy_command(uint32_t actor,uint32_t tick,uint32_t revision,uint32_t op,uint32_t target,uint32_t lot,uint32_t quantity,uint32_t price){
 return session&&session->economy_command(actor,tick,revision,op,target,lot,quantity,price,acquisition_wall_ms());
}
extern "C" uint32_t sb_encounter_focus(uint32_t op){
 if(!session||!session->scene().encounter.enabled()||(op!=1&&op!=2))return 0;
 if(session->scene().encounter.others.empty())return sb::encounter_actor;
 return uint32_t(session->encounter_focus(op));
}
extern "C" const double* sb_encounter_roster(){
 if(!session||!session->scene().encounter.enabled())return nullptr;
 static double out[1+16*11];const auto& d=session->scene().encounter;const auto t=session->tick();
 out[0]=0;
 for(sb::Id id=sb::encounter_actor;id<d.roster_end();++id){
  const auto* e=session->encounter_enemy(id);const auto* s=session->enemy_state(id);const auto* def=d.definition(id);if(!e||!s||!def)continue;
  auto* row=out+1+11*int(out[0]++);row[0]=double(id);row[1]=s->health/120.;row[2]=def->health/120.;
  row[3]=e->x/1000.;row[4]=e->y/1000.;row[5]=e->z/1000.;row[6]=s->enemy_start?double(t-(s->enemy_start-1))/def->duration:-1.;
  row[7]=s->collected;for(unsigned i=0;i<3;++i)row[8+i]=session->encounter_allowed(sb::player_id,t,id,i==2?2:1,i==1?4:0);
 }
 return out;
}
extern "C" const double* sb_encounter_live_pose(){
    if(!session)return nullptr;const auto pose=session->encounter_live_pose();if(!pose)return nullptr;
    const auto& parts=session->scene().encounter.live_pose_parts;
    static double out[2+128*16];out[0]=parts.size();out[1]=session->encounter_live_yaw();
    for(unsigned i=0;i<parts.size();++i){const auto m=sb::encounter_part_matrix(*pose,parts[i]);for(unsigned j=0;j<16;++j)out[2+i*16+j]=m[j];}
    return out;
}
extern "C" double sb_encounter_pose_support(){
 if(!session||session->scene().encounter.pose_support.empty())return 0;
 if(session->encounter_live_pose())return 0; // evaluated pelvis includes terrain response
 const auto& s=session->encounter();const auto* e=session->encounter_enemy();
 if(!e||!s.enemy_start||!s.has_pose_heading())return 0;
 return sb::encounter_pose_support(session->scene(),{e->x/1000.,e->y/1000.,e->z/1000.},
    {double(s.pose_heading_x),0,double(s.pose_heading_z)},session->tick()-(s.enemy_start-1));
}
extern "C" const double* sb_encounter_pose_heading(){
 if(!session||session->scene().encounter.pose_contact.empty())return nullptr;
 const auto& s=session->encounter();
 if(!s.enemy_start||!s.has_pose_heading())return nullptr;
 static double out[2];out[0]=s.pose_heading_x/1000000.;out[1]=s.pose_heading_z/1000000.;return out;
}
extern "C" const double* sb_encounter(){
 if(!session||!session->scene().encounter.enabled())return nullptr;
 static double out[15];const auto& d=session->scene().encounter;const auto& c=session->encounter();
 const auto target=sb_encounter_focus(1),drop=sb_encounter_focus(2);
 const auto id=target?target:drop?drop:uint32_t(sb::encounter_actor);
 const auto* e=session->encounter_enemy(id);const auto* s=session->enemy_state(id);const auto* def=d.definition(id);
 if(!e||!s||!def)return nullptr;
 const auto t=session->tick();
 out[0]=session->vitals().health()/120.;out[1]=session->vitals().mana()/120.;out[2]=session->vitals().momentum()/120.;
 out[3]=s->health/120.;out[4]=def->health/120.;out[5]=e->x/1000.;out[6]=e->y/1000.;out[7]=e->z/1000.;
 out[8]=c.visual_phase(t,d);out[9]=s->enemy_start?double(t-(s->enemy_start-1))/def->duration:-1.;
 out[10]=session->ledger().quantity(sb::player_id,session->scene().economy.item_count);
 out[11]=session->encounter_allowed(sb::player_id,t,target,1,0);
 out[12]=session->encounter_allowed(sb::player_id,t,target,1,4);
 out[13]=session->encounter_allowed(sb::player_id,t,drop,2,0);out[14]=c.paid_mana/120.;
 return out;
}
extern "C" int sb_dodge(uint32_t actor,uint32_t tick,int32_t x,int32_t z){return session&&session->request_dodge(actor,tick,x,z);}
extern "C" const double* sb_dodge_state(){
 if(!session)return nullptr;static double out[4];const auto& d=session->dodge();
 out[0]=d.remaining;out[1]=d.evading();out[2]=d.cooldown;out[3]=d.buffer;return out;
}
extern "C" const double* sb_reaction_state(){
 if(!session)return nullptr;static double out[4];const auto& r=session->reaction();
 out[0]=unsigned(r.kind);out[1]=r.age_seconds();out[2]=r.duration()/60.;out[3]=r.locked();return out;
}
extern "C" int sb_encounter_command(uint32_t actor,uint32_t tick,uint32_t target,uint32_t op,uint32_t mana){
 return session&&session->encounter_command(actor,tick,target,op,mana,acquisition_wall_ms());
}
extern "C" int sb_skill_command(uint32_t actor,uint32_t tick,uint32_t target,uint32_t mana,uint32_t last_only,uint32_t count,const uint32_t* blocks){
 if(!session||!blocks||!count||count>3||last_only>1)return 0;
 sb::SkillConfig config;config.count=count;config.mana=mana;config.last_only=last_only;
 for(unsigned i=0;i<count;++i){const auto* b=blocks+i*7;config.blocks[i]={b[0],b[1],b[2],b[3],b[4],b[5],b[6]};}
 return session->start_skill(actor,tick,target,config);
}
extern "C" int sb_aimed_skill_command(uint32_t actor,uint32_t tick,uint32_t mana,uint32_t last_only,uint32_t count,const uint32_t* blocks,int32_t x,int32_t y,int32_t z,uint32_t assist){
 if(!session||!blocks||!count||count>3||last_only>1||assist>1)return 0;
 sb::SkillConfig config;config.count=count;config.mana=mana;config.last_only=last_only;
 for(unsigned i=0;i<count;++i){const auto* b=blocks+i*7;config.blocks[i]={b[0],b[1],b[2],b[3],b[4],b[5],b[6]};}
 return session->start_aimed_skill(actor,tick,config,{x,y,z,assist!=0});
}
extern "C" int sb_aim_input(uint32_t actor,uint32_t tick,int32_t x,int32_t y,int32_t z,uint32_t assist){return session&&assist<=1&&session->update_aim(actor,tick,{x,y,z,assist!=0});}
extern "C" const double* sb_aim_state(){
 if(!session)return nullptr;static double out[8];const auto& a=session->aim();
 out[0]=a.active;out[1]=double(a.target);out[2]=a.direction.x/1000000.;out[3]=a.direction.y/1000000.;out[4]=a.direction.z/1000000.;out[5]=a.stage;out[6]=a.gliding();out[7]=a.active?session->encounter().plan.stages[a.stage].fragment:0;return out;
}
extern "C" const char* sb_save() {
    if(!session)return nullptr;
    save_buffer=session->save();return save_buffer.c_str();
}
extern "C" int sb_restore(const char* data,size_t length) {
    if(!session||!data||length>4u*1024*1024)return 0;
    // Session::restore already validates a separate candidate before commit.
    // Keep the same 32-bit local ABI limits inside that atomic boundary.
    if(!session->restore(std::string(data,length),UINT32_MAX-1,UINT32_MAX))return 0;
    camera={};camera_frame={};save_buffer.clear();return 1;
}
extern "C" void sb_close(){session.reset();camera={};save_buffer.clear();}
