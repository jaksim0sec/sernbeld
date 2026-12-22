#include "game/application/session.hpp"
#include "game/world/surfaces.hpp"
#include "game/character/camera.hpp"
#include <cmath>
#include <algorithm>
#include <limits>
#include <stdexcept>
#include <tuple>
#include <sstream>
#include <locale>
namespace sb {
namespace {
bool in_range(std::int32_t v,std::int32_t limit) {return v>=-limit&&v<=limit;}
}
Session::Session(Scene scene,std::uint64_t seed,std::uint64_t secret)
    :scene_(std::move(scene)),seed_(seed),secret_(secret) {
    scene_.economy.register_primary();ledger_=Ledger(scene_.economy);
    if(!scene_.live_pose_fixture_weapon.empty()){
        // The isolated original training item is a real owned durable record,
        // not a visual-only item or a production inventory grant.
        DurableWeapon w;w.owner=player_id;
        if(!scene_.encounter.live_pose_model||
           !source_training_baseline(scene_.live_pose_fixture_weapon,w))throw std::logic_error("Invalid live pose equipment fixture");
        const auto record=ledger_.register_weapon(w);
        if(!record||!ledger_.equip_weapon(player_id,record,preferred_weapon_slot(w.definition)))throw std::logic_error("Live pose fixture equipment registration failed");
    }
    place_at_spawn();
    const auto [px,py,pz]=movement_.position_mm();
    entities_.put({player_id,0,player_id,1,1,px,py,pz,true});
    if(scene_.diagnostic){
        const auto x=static_cast<int>(random_at(seed_,3,1,0)%2001)-1000;
        entities_.put({3,0,0,3,1,x,0,8000,true});
    }
    for(const auto& t:scene_.targets)entities_.put({t.id,0,0,t.kind,1,t.x,t.y,t.z,true});
    initialize_encounter();
}
void Session::place_at_spawn(){
    movement_.x=std::int64_t(scene_.spawn_x)*1000;movement_.z=std::int64_t(scene_.spawn_z)*1000;
    const double spawn_y=terrain_at(scene_,scene_.spawn_x/1000.,scene_.spawn_z/1000.).height;
    movement_.y=std::llround(spawn_y*micro);
    if(spawn_y!=movement_.y/double(micro))movement_.continuous=std::array<double,6>{scene_.spawn_x/1000.,spawn_y,scene_.spawn_z/1000.,0,0,0};
}
// Defeat outside the frozen encounter: return to the world spawn, rested.
bool Session::respawn(){
    if(scene_.encounter.enabled())return false;
    const auto maximum=movement_.stamina_max;
    movement_=Locomotion{};movement_.stamina=movement_.stamina_max=maximum;place_at_spawn();
    Entity p=*find(player_id);const auto [x,y,z]=movement_.position_mm();
    if(p.x!=x||p.y!=y||p.z!=z){p.x=x;p.y=y;p.z=z;mark(p);}
    return true;
}
void Session::initialize_encounter(){
    if(scene_.encounter.enabled()){
        const auto& e=scene_.encounter;next_id_=e.roster_end();
        for(Id id=encounter_actor;id<e.roster_end();++id){
            const auto& def=*e.definition(id);entities_.put({id,0,0,5,1,def.x,def.y,def.z,true});
            if(id!=encounter_actor)encounter_others_.emplace(id,EncounterEnemyState{});
            auto& state=*mutable_enemy_state(id);state.health=def.health;state.enemy_ready=def.opening;
        }
    }
}
void Session::mark(Entity row) {row.revision=++revision_;entities_.put(row);}
bool Session::request_dodge(Id actor,std::uint64_t tick,int x,int z){
    if(!scene_.encounter.enabled()||actor!=player_id||tick!=tick_||!vitals_.alive()||!DodgeState::direction(x,z))return false;
    dodge_.queue(x,z);return true;
}
void Session::advance_player(Move m){
    if(!scene_.encounter.enabled()){advance_locomotion(scene_,movement_,m);return;}
    auto& d=dodge_;auto& p=movement_;
    if(!vitals_.alive()&&!reaction_.active()){dodge_={};return;}
    if(reaction_.active()){
        const auto next=reaction_.next_age(p.ground||p.swimming);
        if(reaction_.locked()){
            if(d.buffer&&!--d.buffer)d.clear_queue();
            const auto speed=reaction_.displacement(next)*60.;
            if(vitals_.alive()||next!=reaction_.age)advance_locomotion(scene_,p,{m.actor,m.tick,reaction_.x,reaction_.z,false,false},speed);
            reaction_.advance(next);return;
        }
        reaction_.advance(next);
    }
    if(d.cooldown)--d.cooldown;
    const bool ground=p.ground&&!p.swimming&&!p.sliding&&!p.mantle.source&&!p.climb.source;
    if(d.active()&&!ground)d.stop();
    if(d.buffer&&!d.active()&&!d.cooldown&&ground&&!encounter_.player_start&&p.stamina>=14*resource_unit){
        int x=d.queued_x,z=d.queued_z;
        if(std::hypot(double(m.x),double(m.z))>300){x=m.x;z=m.z;}
        if(spend_skill(0,14*resource_unit))d.start(x,z);
    }
    if(d.buffer&&!--d.buffer)d.clear_queue();
    if(d.active()){
        advance_locomotion(scene_,p,{m.actor,m.tick,d.x,d.z,false,false},d.speed());
        if(!--d.remaining||!p.ground||p.swimming||p.sliding||p.mantle.source||p.climb.source){
            d.stop();
            // Do not carry an out-of-contract high dodge velocity into
            // ordinary travel after a terrain-driven cancellation.
            limit_horizontal_velocity(p,11.5);
        }
    }else if(aim_.active&&encounter_.player_start){
        advance_aim(m);
    }else advance_locomotion(scene_,p,m);
}
Result Session::step(Move m,double forced_speed) {
    if(!std::isfinite(forced_speed)||forced_speed>80||(forced_speed!=-1&&(forced_speed<0||scene_.encounter.enabled())))return Result::invalid_input;
    if(m.actor!=player_id||!find(m.actor))return Result::invalid_actor;
    if(m.tick!=tick_)return Result::stale_tick;
    if(m.x < -axis_scale||m.x>axis_scale||m.z < -axis_scale||m.z>axis_scale)return Result::invalid_input;
    if(tick_==UINT64_MAX||revision_>UINT64_MAX-(1+scene_.encounter.roster_end()-encounter_actor)||
       (source_clock_&&source_game_minute()==9007199254740991ULL&&source_game_phase()==tick_hz-1))return Result::limit;
    Entity p=*find(m.actor);
    if(forced_speed>=0)advance_locomotion(scene_,movement_,m,forced_speed);
    else advance_player(m);
    const auto [px,py,pz]=movement_.position_mm();p.x=px;p.y=py;p.z=pz;
    // Match the source frame's manaWasActive: the finishing/canceling tick
    // still holds the delay. A zero-mana cast does not hold it.
    ++tick_;vitals_.tick(encounter_.player_start!=0&&encounter_.paid_mana>0);if(scene_.economy.enabled())economy_tick();
    if(!scene_.mesh.rocks.empty()&&tick_%60==0)scene_.mesh.prune_rocks(p.x/1000.,p.z/1000.);
    const auto old=find(m.actor);
    if(p.x!=old->x||p.y!=old->y||p.z!=old->z)mark(p);
    if(scene_.encounter.enabled()){encounter_tick();sync_cycle();}
    return Result::accepted;
}
uint64_t Session::source_game_minute()const{
 const auto origin=source_clock_?source_clock_->origin:480;
 const auto phase=source_clock_?source_clock_->phase:0;
 return origin+tick_/tick_hz+(tick_%tick_hz+phase)/tick_hz;
}
unsigned Session::source_game_phase()const{
 return static_cast<unsigned>((tick_%tick_hz+(source_clock_?source_clock_->phase:0))%tick_hz);
}
uint64_t Session::resident_clock_tick()const{
 if(!source_clock_)return tick_;
 constexpr uint64_t day=1440*tick_hz;
 return (source_game_minute()%1440*tick_hz+source_game_phase()+day-480*tick_hz)%day;
}
ResidentView Session::target_view(const TownTarget& t)const{
 if(source_scheduler_){
  const auto it=source_scheduler_->jobs.find(t.id);
  if(it!=source_scheduler_->jobs.end()){
   const auto& j=it->second;
   if(j.kind==5&&!j.remaining){
    Point3 velocity{};const auto p=source_route_sample(j,double(source_scheduler_->world_tick-j.start),&velocity);
    return {p[0],p[1],p[2],velocity[0],velocity[2],3,true};
   }
   return {j.point[0],j.point[1],j.point[2],0,0,j.kind&&!j.remaining&&j.kind!=4?2u:1u,true};
  }
 }
 const auto& c=scene_.economy;const auto j=ledger_.job(t.id);
 if(!j.start)return resident_at(scene_,t,resident_clock_tick());
 const auto& p=c.plans[j.plan];const auto elapsed=tick_-j.start;
 if(elapsed>=2*p.travel_ticks)return resident_at(scene_,t,resident_clock_tick());
 const auto progress=std::min(p.distance.back(),elapsed*2250/tick_hz);
 const uint64_t d=j.stage?p.distance.back()-std::min(p.distance.back(),(elapsed-p.travel_ticks)*2250/tick_hz):progress;
 size_t k=std::upper_bound(p.distance.begin(),p.distance.end(),d)-p.distance.begin();
 if(k>=p.route.size())k=p.route.size()-1;
 const auto& a=p.route[k-1];const auto& b=p.route[k];const double len=double(p.distance[k]-p.distance[k-1]),u=double(d-p.distance[k-1])/len;
 const double x=(a[0]+(b[0]-a[0])*u)/1000.,z=(a[2]+(b[2]-a[2])*u)/1000.,sign=j.stage?-1.:1.;
 return {x,terrain_at(scene_,x,z).height,z,(b[0]-a[0])*2.25*sign/len,(b[2]-a[2])*2.25*sign/len,3,true};
}
namespace {
double source_distance(const Point3& a,const Point3& b){return std::hypot(std::hypot(a[0]-b[0],a[1]-b[1]),a[2]-b[2]);}
double source_route_length(const std::vector<Point3>& route){
 double length=0;for(size_t i=1;i<route.size();++i)length+=source_distance(route[i-1],route[i]);return length;
}
}
namespace {
std::vector<Point3> source_corridor(const std::vector<std::array<int32_t,3>>& route,bool reverse,const Point3& from){
 std::vector<Point3> full;
 for(size_t i=0;i<route.size();++i){const auto& p=route[reverse?route.size()-1-i:i];full.push_back({p[0]/1000.,p[1]/1000.,p[2]/1000.});}
 // Use only a source-compiled corridor and its suffix after a paused
 // route. Never accept a straight-line shortcut across terrain.
 for(size_t i=0;i+1<full.size();++i){
  const auto& a=full[i];const auto& b=full[i+1];const auto len=source_distance(a,b);
  if(len<=1e-6)continue;
  double t=0;for(unsigned k=0;k<3;++k)t+=(from[k]-a[k])*(b[k]-a[k])/(len*len);
  if(t< -1e-8||t>1+1e-8)continue;
  Point3 projected{};for(unsigned k=0;k<3;++k)projected[k]=a[k]+(b[k]-a[k])*std::clamp(t,0.,1.);
  if(source_distance(projected,from)>=1e-6)continue;
  std::vector<Point3> out{from};
  for(size_t n=i+1;n<full.size();++n)if(source_distance(out.back(),full[n])>1e-6)out.push_back(full[n]);
  return out;
 }
 return {};
}
}
std::vector<Point3> Session::source_bench_route(const Point3& from,bool reverse)const{
 const auto& c=scene_.economy;
 auto p=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& v){return v.actor==c.worker&&v.kind==0&&v.input==c.primary_input&&v.output==c.primary_output;});
 return p==c.plans.end()?std::vector<Point3>{}:source_corridor(p->route,reverse,from);
}
Point3 Session::source_route_sample(const SourceNpcJob& j,double elapsed,Point3* velocity){
 if(j.route.empty())return j.point;
 double s=std::max(0.,elapsed)*2.25;
 for(size_t i=1;i<j.route.size();++i){
  const auto& a=j.route[i-1];const auto& b=j.route[i];const auto len=source_distance(a,b);
  if(len<=0)continue;
  if(s<len){
   Point3 p{};for(unsigned k=0;k<3;++k){p[k]=a[k]+(b[k]-a[k])*s/len;if(velocity)(*velocity)[k]=(b[k]-a[k])*2.25/len;}
   return p;
  }
  s-=len;
 }
 return j.route.back();
}
bool Session::valid_source_travel(const SourceNpcJob& j)const{
 const auto& joint=scene_.source_joint;
 const bool bench=j.actor==scene_.economy.worker&&(j.place==scene_.economy.place(scene_.economy.primary_output)||j.place==scene_.economy.policy.pickup);
 const bool assist=joint.assistant&&j.actor==joint.assistant&&j.place==scene_.economy.policy.assistant;
 if(j.kind!=5||(!bench&&!assist)||j.action!=scene_.economy.policy.travel||
    j.route.size()<2||j.route.size()>4097||!std::isfinite(j.route_length)||j.route_length<=.02)return false;
 for(const auto& p:j.route)for(double x:p)if(!std::isfinite(x))return false;
 const auto expected=bench?source_bench_route(j.route.front(),j.place==scene_.economy.place(scene_.economy.primary_output)):source_corridor(joint.route,false,j.route.front());
 if(expected.size()!=j.route.size())return false;
 for(size_t i=0;i<expected.size();++i)if(source_distance(expected[i],j.route[i])>=1e-6)return false;
 const auto length=source_route_length(j.route);
 if(std::abs(length-j.route_length)>=1e-6)return false;
 const uint64_t duration=static_cast<uint64_t>(std::max(1.,std::ceil(j.route_length/2.25)));
 if(j.remaining){
  if(j.paused_at<j.start||j.paused_at-j.start>=duration||j.remaining!=duration-(j.paused_at-j.start)||
     source_distance(source_route_sample(j,double(j.paused_at-j.start)),j.point)>=1e-6)return false;
 }else if(j.due<j.start||j.due-j.start!=duration||source_distance(j.route.front(),j.point)>=1e-6)return false;
 return !j.merchant&&!j.price&&!j.produce_seed&&j.recipe_or_policy.empty()&&j.input.empty()&&j.expected.empty();
}
bool Session::source_market_destination(const SourceNpcJob& j,uint64_t at)const{
 const auto& c=scene_.economy;
 if(!source_scheduler_||j.actor!=c.worker||ledger_.quantity(j.actor,scene_.economy.primary_input)||ledger_.quantity(j.actor,scene_.economy.primary_output))return false;
 const auto offer=ledger_.source_offer(c.vendor,scene_.economy.primary_input);
 if(!offer||offer->stock.empty()||offer->buy<0||ledger_.balance(j.actor)<unsigned(offer->buy))return false;
 const auto& signals=source_scheduler_->signals;
 const auto flag=[&](const std::string& n){auto it=signals.find(n);return it!=signals.end()&&it->second;};
 const auto minute=at%1440;const bool safe=flag(scene_.economy.policy.safe);
 if(flag(scene_.economy.policy.blocked)||!scene_.economy.policy.working(minute,safe))return false;
 auto worker=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==j.actor;});
 if(worker==scene_.targets.end()||resident_at(scene_,*worker,resident_clock_tick()).mode!=2)return false;
 // Do not claim an occupied pickup slot; other occupation routes are
 // still outside this mapped corridor.
 for(const auto& [id,other]:source_scheduler_->jobs)if(id!=j.actor&&id!=c.vendor&&other.place==scene_.economy.policy.pickup)return false;
 return true;
}
bool Session::reserve_source_purchase(SourceNpcJob& j,const std::string& key,uint64_t at){
 const auto& c=scene_.economy;
 if(!source_clock_||!source_market_destination(j,at)||at>=9007199254740991ULL)return false;
 const auto plan=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& v){return v.actor==j.actor&&v.kind==0&&v.input==c.primary_input&&v.output==c.primary_output&&v.peer==c.vendor;});
 if(plan==c.plans.end()||plan->route.empty())return false;
 const auto& endpoint=plan->route.back();
 if(source_distance(j.point,Point3{endpoint[0]/1000.,endpoint[1]/1000.,endpoint[2]/1000.})>.02)return false;
 const auto peer=source_scheduler_->jobs.find(c.vendor);
 if(peer==source_scheduler_->jobs.end()||peer->second.kind!=3||peer->second.remaining||peer->second.due<=at||
    peer->second.place!=scene_.economy.policy.market||!source_vendor_at_market(peer->second,at,true))return false;
 const auto& point=peer->second.point;
 const auto distance=source_distance(j.point,point);if(distance<1||distance>4)return false;
 Point3 from{j.point[0],j.point[1]+1.4,j.point[2]},dir{};
 for(unsigned k=0;k<3;++k)dir[k]=(point[k]-j.point[k])/distance;
 if(camera_ray(scene_,from,dir,distance)<distance-.05)return false;
 const auto offer=ledger_.source_offer(c.vendor,scene_.economy.primary_input);
 if(!offer||offer->buy!=int(plan->price))return false;
 const Lot* selected=nullptr;std::string input;
 for(const auto& [id,l]:ledger_.lots()){
  if(l.owner!=c.vendor||l.item!=scene_.economy.primary_input||l.quality<offer->minimum||!ledger_.source_lot_exposed(id)||ledger_.source_lot_reserved_quantity(id)>=l.quantity)continue;
  const auto name=ledger_.source_record_id(id);
  if(!name.empty()&&(!selected||name<input)){selected=&l;input=name;}
 }
 if(!selected)return false;
 const auto target=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==c.vendor;});
 if(target==scene_.targets.end())return false;
 const std::string owner="npc:"+target->identity;
 std::ostringstream e;e.imbue(std::locale::classic());
 e<<"{\"holding\":{\"itemRecordId\":\""<<input<<"\",\"location\":{\"holderId\":\""<<owner<<"\",\"kind\":\""
  <<(ledger_.source_lot_storage(selected->id)?"storage":"inventory")<<"\"},\"ownerId\":\""<<owner
  <<"\"},\"record\":{\"definitionId\":\""<<scene_.economy.policy.input_id<<"\",\"id\":\""<<input<<"\",\"quality\":"<<selected->quality
  <<",\"quantity\":"<<selected->quantity<<",\"recordType\":\"lot\"}}";
 SourceLotReservation lock;lock.key=key;lock.actor=j.actor;lock.policy=scene_.economy.policy.purchase_policy;
 lock.clock.origin_minute=source_clock_->origin;lock.clock.phase=source_clock_->phase;lock.clock.expiry_minute=at+1;lock.clock.expected={e.str()};
 lock.allocations.push_back({selected->id,1,c.vendor,plan->price});
 if(!ledger_.import_source_lot_reservation(std::move(lock)))return false;
 j.kind=2;j.key=key;j.action=scene_.economy.policy.purchase;j.place=scene_.economy.policy.pickup;j.recipe_or_policy=scene_.economy.policy.purchase_policy;
 j.start=at;j.due=at+1;j.input=input;j.expected=e.str();j.merchant=c.vendor;j.price=plan->price;j.produce_seed=0;
 return true;
}
bool Session::start_source_travel(SourceNpcJob& j,const std::string& key,uint64_t at){
 const auto& joint=scene_.source_joint;
 const bool assist=joint.assistant&&j.actor==joint.assistant;
 if(!assist&&j.actor!=scene_.economy.worker)return false;
 const bool outbound=!assist&&source_market_destination(j,at);
 if(!assist&&!outbound&&!ledger_.quantity(j.actor,scene_.economy.primary_input)&&!ledger_.quantity(j.actor,scene_.economy.primary_output))return false;
 const auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==j.actor;});
 if(t==scene_.targets.end()||(!assist&&resident_at(scene_,*t,resident_clock_tick()).mode!=2))return false;
 if(assist&&(j.duty<40||j.fatigue>=65||(j.cooperation_tick&&at-*j.cooperation_tick<60)||!source_joint_peer(j,at,8,"",false)))return false;
 auto route=assist?source_corridor(joint.route,false,j.point):source_bench_route(j.point,!outbound);
 const auto length=source_route_length(route);
 if(route.size()<2||length<=.02)return false;
 const auto duration=static_cast<uint64_t>(std::max(1.,std::ceil(length/2.25)));
 if(at>9007199254740991ULL-duration||(assist&&!source_joint_peer(j,at,duration+9,"",false)))return false;
 j.kind=5;j.key=key;j.action=scene_.economy.policy.travel;j.place=assist?scene_.economy.policy.assistant:outbound?scene_.economy.policy.pickup:scene_.economy.place(scene_.economy.primary_output);j.start=at;j.due=at+duration;
 j.route=std::move(route);j.route_length=length;j.recipe_or_policy.clear();j.input.clear();j.expected.clear();j.produce_seed=0;j.merchant=0;j.price=0;
 return true;
}
bool Session::source_carpenter_at_work(const SourceNpcJob& j,uint64_t at)const{
 const auto& joint=scene_.source_joint;const auto minute=at%1440;
 if(!joint.carpenter||j.actor!=joint.carpenter||minute<joint.carpenter_start||minute>=joint.carpenter_end)return false;
 const auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==j.actor;});
 return t!=scene_.targets.end()&&source_distance(j.point,Point3{t->x/1000.,t->y/1000.,t->z/1000.})<=.02;
}
bool Session::source_joint_peer(const SourceNpcJob& j,uint64_t at,uint64_t min_remaining,const std::string& expected,bool arrived)const{
 const auto& joint=scene_.source_joint;const auto minute=at%1440;
 if(!source_scheduler_||!joint.assistant||j.actor!=joint.assistant||joint.route.empty()||minute<joint.assistant_start||minute>=joint.assistant_end||
    at>9007199254740991ULL-min_remaining)return false;
 const auto it=source_scheduler_->jobs.find(joint.carpenter);if(it==source_scheduler_->jobs.end())return false;
 const auto& peer=it->second;
 if(peer.kind!=3||peer.remaining||peer.place!=scene_.economy.policy.partner||peer.due<=at+min_remaining||(!expected.empty()&&peer.key!=expected)||
    !source_carpenter_at_work(peer,at))return false;
 if(!arrived)return true;
 const auto q=joint.route.back();if(source_distance(j.point,Point3{q[0]/1000.,q[1]/1000.,q[2]/1000.})>.02)return false;
 const double distance=source_distance(j.point,peer.point);if(distance<1||distance>4)return false;
 Point3 from{j.point[0],j.point[1]+1.4,j.point[2]},dir{};
 for(unsigned k=0;k<3;++k)dir[k]=(peer.point[k]-j.point[k])/distance;
 return camera_ray(scene_,from,dir,distance)>=distance-.05;
}
bool Session::plan_source_joint(SourceNpcJob& j,const std::string& key,uint64_t at,uint64_t remaining){
 const auto& joint=scene_.source_joint;
 if(j.duty<40||j.fatigue>=65||(j.cooperation_tick&&at-*j.cooperation_tick<60)||
    (j.backoff>at&&j.last_action==scene_.economy.policy.cooperate)||!source_joint_peer(j,at,8,"",true))return false;
 const auto delay=remaining?remaining:8;
 if(at>9007199254740991ULL-delay)return false;
 j.kind=7;j.key=key;j.action=scene_.economy.policy.cooperate;j.place=scene_.economy.policy.assistant;
 if(!remaining)j.start=at;
 j.due=at+delay;j.peer_worker=joint.carpenter;j.peer_job=source_scheduler_->jobs.at(joint.carpenter).key;
 return true;
}
void Session::source_cooperate(SourceNpcJob& a,SourceNpcJob& b,uint64_t at,bool explicit_peer){
 auto apply=[&](SourceNpcJob& self,Id peer){
  if(explicit_peer)self.cooperation_peer=peer;
  if(!self.cooperation_tick||at-*self.cooperation_tick>=60){
   self.affinity=std::clamp(self.affinity+1.,0.,20.);self.cooperation_tick=at;
  }
 };
 apply(a,b.actor);apply(b,a.actor);
}
bool Session::source_vendor_at_market(const SourceNpcJob& j,uint64_t at,bool work_only)const{
 if(!source_scheduler_||j.actor!=scene_.economy.vendor)return false;
 const auto& signals=source_scheduler_->signals;
 auto active=[&](const std::string& k){auto i=signals.find(k);return i!=signals.end()&&i->second;};
 if(active(scene_.economy.policy.blocked))return false;
 const auto minute=at%1440;const bool safe=active(scene_.economy.policy.safe);
 if(safe&&scene_.economy.policy.on_break(minute))return false;
 if(work_only&&(!scene_.economy.policy.working(minute,safe)))return false;
 const auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==j.actor;});
 return t!=scene_.targets.end()&&std::hypot(std::hypot(j.point[0]-t->x/1000.,j.point[1]-t->y/1000.),j.point[2]-t->z/1000.)<=.02;
}
bool Session::reserve_source_production(SourceNpcJob& j,const std::string& key,uint64_t at,uint64_t due){
 // The authored alchemist's owned-input recipe is the first fully mapped
 // decision. Choose free source IDs lexically, as planSupply does.
 if(!source_clock_||j.actor!=scene_.economy.worker||ledger_.quantity(j.actor,scene_.economy.primary_output)||due<=at)return false;
 const auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==j.actor;});
 if(t==scene_.targets.end()||resident_at(scene_,*t,resident_clock_tick()).mode!=2)return false;
 const auto& c=scene_.economy;
 auto p=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& v){return v.actor==j.actor&&v.kind==0&&v.input==c.primary_input&&v.output==c.primary_output;});
 if(p==c.plans.end()||p->route.empty())return false;
 const auto& point=p->route.front();
 if(std::hypot(std::hypot(j.point[0]-point[0]/1000.,j.point[1]-point[1]/1000.),j.point[2]-point[2]/1000.)>.02)return false;
 const Lot* selected=nullptr;std::string input;
 for(const auto& [id,l]:ledger_.lots()){
  if(l.owner!=j.actor||l.item!=scene_.economy.primary_input||ledger_.source_lot_reserved_quantity(id)>=l.quantity)continue;
  const auto name=ledger_.source_record_id(id);
  if(!name.empty()&&(!selected||name<input)){selected=&l;input=name;}
 }
 if(!selected)return false;
 const std::string owner="npc:"+t->identity;
 // Original canonical({record,holding}) sorts object keys recursively.
 std::ostringstream e;e.imbue(std::locale::classic());
 e<<"{\"holding\":{\"itemRecordId\":\""<<input<<"\",\"location\":{\"holderId\":\""<<owner<<"\",\"kind\":\""
  <<(ledger_.source_lot_storage(selected->id)?"storage":"inventory")<<"\"},\"ownerId\":\""<<owner
  <<"\"},\"record\":{\"definitionId\":\""<<scene_.economy.policy.input_id<<"\",\"id\":\""<<input<<"\",\"quality\":"<<selected->quality
  <<",\"quantity\":"<<selected->quantity<<",\"recordType\":\"lot\"}}";
 const auto* place=c.place(p->output);
 const auto* recipe=c.recipe(p->output);
 if(!place||!recipe)return false;
 SourceLotReservation lock;lock.key=key;lock.actor=j.actor;lock.clock.origin_minute=source_clock_->origin;
 lock.clock.phase=source_clock_->phase;lock.clock.expiry_minute=due;lock.clock.expected={e.str()};
 lock.allocations.push_back({selected->id,1,0,0});
 if(!ledger_.import_source_lot_reservation(std::move(lock)))return false;
 j.kind=1;j.key=key;j.action=scene_.economy.policy.produce;j.place=place;j.recipe_or_policy=recipe;
 j.input=input;j.expected=e.str();j.produce_seed=at;j.merchant=0;j.price=0;j.due=due;
 return true;
}
bool Session::pause_source_npc(Id actor,const std::string& key){
 if(!source_scheduler_||source_scheduler_->world_tick!=source_game_minute())return false;
 auto& w=*source_scheduler_;auto i=w.jobs.find(actor);if(i==w.jobs.end())return false;
 auto& j=i->second;const auto at=w.world_tick;
 if(j.key!=key||j.remaining||j.due<=at||(j.kind!=1&&j.kind!=3&&j.kind!=4&&j.kind!=5&&j.kind!=6&&j.kind!=7))return false;
 if(j.kind==5&&!valid_source_travel(j))return false;
 if(j.kind==1&&(actor!=scene_.economy.worker||!ledger_.release_weapons(key)))return false;
 update_source_needs(j,at);
 if(j.kind==5)j.point=source_route_sample(j,double(at-j.start));
 j.remaining=j.due-at;j.paused_at=at;j.due=0;
 return true;
}
bool Session::source_offer_at_work(const SourceNpcJob& j,const SourceOfferCommand& q,uint64_t at)const{
 if(!source_scheduler_||q.actor!=j.actor)return false;
 if(q.policy==scene_.economy.policy.restock_policy)
  return j.actor==scene_.economy.vendor&&j.place==scene_.economy.policy.market&&source_vendor_at_market(j,at,true);
 if(q.policy!=scene_.economy.policy.offer_policy||j.actor!=scene_.economy.worker||q.item!=scene_.economy.primary_output||j.place!=scene_.economy.place(scene_.economy.primary_output))return false;
 const auto& c=scene_.economy;
 auto p=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& v){return v.actor==j.actor&&v.kind==0&&v.output==q.item;});
 auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& v){return v.id==j.actor;});
 if(p==c.plans.end()||p->route.empty()||t==scene_.targets.end())return false;
 const auto flag=[&](const std::string& name){auto i=source_scheduler_->signals.find(name);return i!=source_scheduler_->signals.end()&&i->second;};
 if(flag(scene_.economy.policy.blocked))return false;
 const auto& point=p->route.front();
 return resident_at(scene_,*t,resident_clock_tick()).mode==2&&
  std::hypot(std::hypot(j.point[0]-point[0]/1000.,j.point[1]-point[1]/1000.),j.point[2]-point[2]/1000.)<=.02;
}
bool Session::plan_source_offer(SourceNpcJob& j,const std::string& key,uint64_t at,uint64_t remaining){
 const auto& c=scene_.economy;SourceOfferCommand q;
 q.key=key;q.actor=j.actor;q.tick=at;
 std::string action,place;uint64_t duration=0;
 if(j.actor==c.vendor){
  q.policy=scene_.economy.policy.restock_policy;q.item=scene_.economy.primary_input;q.expected=ledger_.source_offer(j.actor,scene_.economy.primary_input);
  if(!q.expected||q.expected->buy<=0)return false;
  q.offer=*q.expected;q.offer.minimum_present=true;
  std::vector<std::string> extra;
  for(const auto& [id,l]:ledger_.lots())if(l.owner==j.actor&&l.item==scene_.economy.primary_input&&l.quality>=q.offer.minimum&&!ledger_.source_lot_exposed(id))
   extra.push_back(ledger_.source_record_id(id));
  if(extra.empty())return false;
  std::sort(extra.begin(),extra.end());q.offer.stock.insert(q.offer.stock.end(),extra.begin(),extra.end());
  action=scene_.economy.policy.restock;place=scene_.economy.policy.market;duration=2;
 }else if(j.actor==c.worker){
  q.policy=scene_.economy.policy.offer_policy;q.item=scene_.economy.primary_output;q.expected=ledger_.source_offer(j.actor,scene_.economy.primary_output);
  const auto price=c.quote(j.actor,scene_.economy.primary_output,true);if(!price)return false;
  q.offer.buy=int(price);q.offer.minimum_present=true;
  for(const auto& [id,l]:ledger_.lots())if(l.owner==j.actor&&l.item==scene_.economy.primary_output)q.offer.stock.push_back(ledger_.source_record_id(id));
  std::sort(q.offer.stock.begin(),q.offer.stock.end());
  if(q.offer.stock.empty())return false;
  if(q.expected){auto old=q.expected->stock;std::sort(old.begin(),old.end());if(old==q.offer.stock)return false;}
  action=scene_.economy.policy.list_goods;place=scene_.economy.place(scene_.economy.primary_output);duration=1;
 }else return false;
 if(j.backoff>at&&j.last_action==action)return false;
 auto candidate=j;candidate.place=place;
 if(!source_offer_at_work(candidate,q,at))return false;
 // Use the same compare-and-set and policy checks at admission on a
 // disposable ledger, without creating an authoritative receipt yet.
 Ledger draft=ledger_;
 if(!draft.commit_source_offer(c,q,[&](const auto& cmd,const auto&){return source_offer_at_work(candidate,cmd,at);}))return false;
 const auto delay=remaining?remaining:duration;
 if(at>9007199254740991ULL-delay)return false;
 candidate.kind=6;candidate.key=key;candidate.action=action;candidate.start=remaining?j.start:at;candidate.due=at+delay;
 q.tick=candidate.due;candidate.offer_update=std::move(q);j=std::move(candidate);
 return true;
}
bool Session::resume_source_npc(Id actor,const std::string& key,bool* resumed){
 if(resumed)*resumed=false;
 if(!source_scheduler_||source_scheduler_->world_tick!=source_game_minute())return false;
 auto& w=*source_scheduler_;auto i=w.jobs.find(actor);if(i==w.jobs.end())return false;
 auto& j=i->second;const auto at=w.world_tick;
 if(j.key!=key||!j.remaining||at>9007199254740991ULL-std::max<uint64_t>(5,j.remaining)||w.next_serial>=9007199254740991ULL)return false;
 auto next=j;update_source_needs(next,at);
 const auto due=at+j.remaining;
 const bool backed_off=j.backoff>at&&j.last_action==j.action;
 bool eligible=false;
 if(!backed_off){
  if(j.kind==1)eligible=reserve_source_production(next,key,at,due);
  else if(j.kind==5)eligible=start_source_travel(next,key,at);
  else if(j.kind==6)eligible=plan_source_offer(next,key,at,j.remaining);
  else if(j.kind==7)eligible=plan_source_joint(next,key,at,j.remaining);
  else if(j.kind==3||j.kind==4)eligible=j.actor==scene_.source_joint.carpenter?source_carpenter_at_work(j,at):source_vendor_at_market(j,at,j.kind==3);
 }
 if(!eligible){
  // Source resume removes the paused action, records its failure, backs
  // off that action and allocates a fresh decision on the next minute.
  next.last_key=j.key;next.last_action=j.action;next.last_tick=at;next.last_ok=false;
  next.last_reason="unavailable";next.backoff=at+5;
  next.kind=0;next.key="npcjob:"+std::to_string(w.next_serial++);next.start=0;next.due=at+1;
  next.remaining=0;next.paused_at=0;next.resumed=false;next.route.clear();next.route_length=0;next.offer_update.reset();next.peer_worker=0;next.peer_job.clear();
  next.action.clear();next.place.clear();next.recipe_or_policy.clear();next.input.clear();next.expected.clear();
  next.produce_seed=0;next.merchant=0;next.price=0;j=std::move(next);
  return true;
 }
 if(j.kind!=5)next.due=due;next.remaining=0;next.paused_at=0;next.resumed=true;j=std::move(next);
 if(resumed)*resumed=true;
 return true;
}
void Session::update_source_needs(SourceNpcJob& j,uint64_t at){
 const auto elapsed=at-j.need_tick;
 j.duty=std::clamp(j.duty+scene_.economy.policy.duty*elapsed,0.,100.);j.fatigue=std::clamp(j.fatigue+scene_.economy.policy.fatigue*elapsed,0.,100.);
 auto kitchen=j.extra_needs.find(scene_.economy.policy.supply_need);
 if(kitchen!=j.extra_needs.end())kitchen->second=std::clamp(kitchen->second+scene_.economy.policy.supply*elapsed,0.,100.);
 j.need_tick=at;
}
void Session::source_scheduler_tick(){
 if(!source_scheduler_)return;
 auto& w=*source_scheduler_;const auto now=source_game_minute();
 const auto& c=scene_.economy;
 // Each job can act once per minute. Idle actors retry independently so an
 // unavailable workplace cannot hold the clock or block other residents.
 const auto& rules=c.policy;
 for(size_t count=0;count<=w.jobs.size();++count){
  auto next=w.jobs.end();
  for(auto it=w.jobs.begin();it!=w.jobs.end();++it)
   if(!it->second.remaining&&(next==w.jobs.end()||std::tie(it->second.due,it->second.key)<std::tie(next->second.due,next->second.key)))next=it;
  if(next==w.jobs.end()||next->second.due>now){w.world_tick=now;return;}
  auto& j=next->second;w.world_tick=j.due;
  if(w.next_serial>=9007199254740991ULL||j.due>=9007199254740991ULL-25)return;
  if(!j.kind){
   auto candidate=j;update_source_needs(candidate,j.due);
   const auto key="npcjob:"+std::to_string(w.next_serial);
   if((j.actor==c.worker||j.actor==scene_.source_joint.assistant)&&!(j.backoff>j.due&&j.last_action==scene_.economy.policy.travel)&&start_source_travel(candidate,key,j.due)){
    ++w.next_serial;j=std::move(candidate);continue;
   }
   if(plan_source_joint(candidate,key,j.due)){
    ++w.next_serial;j=std::move(candidate);continue;
   }
   auto choose_shift=[&](bool available,const std::string& action,const std::string& place,double weight){
    const bool can_work=available&&!(j.backoff>j.due&&j.last_action==action);
    const bool can_rest=!(j.backoff>j.due&&j.last_action==rules.rest);
    if(!can_work&&!can_rest)return false;
    const bool rest=can_rest&&(!can_work||rules.rest_weight*candidate.fatigue>=rules.base+weight*candidate.duty);
    candidate.kind=rest?4:3;candidate.key=key;candidate.start=j.due;candidate.due=j.due+(rest?20:25);
    candidate.action=rest?rules.rest:action;candidate.place=place;
    ++w.next_serial;j=std::move(candidate);return true;
   };
   if(source_carpenter_at_work(candidate,j.due)&&choose_shift(true,rules.craft,rules.partner,rules.craft_weight))continue;
   if(plan_source_offer(candidate,key,j.due)){
    ++w.next_serial;j=std::move(candidate);continue;
   }
   if(j.actor==c.worker&&!(j.backoff>j.due&&j.last_action==scene_.economy.policy.produce)&&
      reserve_source_production(candidate,key,j.due,j.due+12)){
    candidate.start=j.due;++w.next_serial;j=std::move(candidate);continue;
   }
   if(j.actor==c.worker&&!(j.backoff>j.due&&j.last_action==scene_.economy.policy.purchase)&&reserve_source_purchase(candidate,key,j.due)){
    ++w.next_serial;j=std::move(candidate);continue;
   }
   if(source_vendor_at_market(j,j.due,false)&&
      choose_shift(source_vendor_at_market(j,j.due,true),rules.trade,rules.market,rules.trade_weight))continue;
   update_source_needs(j,j.due);
   ++j.due;
   continue;
  }
  const auto target=[&](Id id){return std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id;});};
  const auto point_near=[](const auto& p,const auto& mm){return std::hypot(std::hypot(p[0]-mm[0]/1000.,p[1]-mm[1]/1000.),p[2]-mm[2]/1000.)<=.02;};
  const auto work=[&](Id id){
   const auto t=target(id);if(t==scene_.targets.end())return false;
   return resident_at(scene_,*t,resident_clock_tick()).mode==2;
  };
  const auto plan=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& p){
   return p.actor==j.actor&&(p.kind==0||p.kind==3)&&(!j.merchant||p.peer==j.merchant);
  });
  bool ok=false;
  if(j.kind==7){
   ok=j.peer_worker==scene_.source_joint.carpenter&&source_joint_peer(j,j.due,0,j.peer_job,true);
   if(ok){
    auto& peer=w.jobs.at(j.peer_worker);
    update_source_needs(peer,j.due);peer.duty=std::clamp(peer.duty-12.,0.,100.);
    source_cooperate(j,peer,j.due,true);
   }
  }else if(j.kind==6&&j.offer_update){
   const auto& q=*j.offer_update;
   ok=ledger_.commit_source_offer(c,q,[&](const auto& cmd,const auto&){return source_offer_at_work(j,cmd,j.due);});
  }else if(j.kind==5){
   ok=valid_source_travel(j);
   if(ok)j.point=j.route.back();
  }else if(j.kind==3||j.kind==4){
   // Source canComplete checks arrival at the saved work/rest place,
   // not a fresh utility choice or a shift change.
   const auto t=target(j.actor);
   ok=t!=scene_.targets.end()&&point_near(j.point,std::array<int32_t,3>{t->x,t->y,t->z});
  }else if(plan!=c.plans.end()&&!plan->route.empty()){
   if(j.kind==1){
    SourceProduceCommand q;q.key=j.key;q.reservation=j.key;q.recipe=j.recipe_or_policy;q.actor=j.actor;
    q.tick=j.due;q.seed=j.produce_seed;q.input=j.input;q.expected=j.expected;
    SourceProductionReceipt receipt;
    ok=ledger_.commit_source_produce(c,tick_,q,[&](const auto&,const auto&){
      return work(j.actor)&&point_near(j.point,plan->route.front());
    },receipt);
   }else{
    SourceReservedCommand q;q.key=j.key;q.reservation=j.key;q.policy=j.recipe_or_policy;q.actor=j.actor;
    q.recipient=j.actor;q.tick=j.due;q.purchase=true;q.allocations.push_back({j.input,j.expected,1,j.merchant,j.price});
    SourceReservedResult receipt;
    auto peer=w.jobs.find(j.merchant);
    const auto guard=[&](const auto&,const Ledger& l){
     // Only the compiled ordinary market anchor is currently mapped;
     // source alternate road-safe north-market / raid variants are not.
     const auto flag=[&](const std::string& k){const auto it=w.signals.find(k);return it!=w.signals.end()&&it->second;};
     if(flag(scene_.economy.policy.blocked)||(flag(scene_.economy.policy.safe)&&scene_.economy.policy.on_break(j.due%1440))||
        peer==w.jobs.end()||peer->second.kind!=3||peer->second.place!=scene_.economy.policy.market||
        peer->second.remaining||peer->second.due<j.due||!work(j.actor)||!work(j.merchant)||
        !point_near(j.point,plan->route.back())||l.quantity(j.actor,plan->input)||l.quantity(j.actor,plan->output))return false;
     const auto t=target(j.merchant);if(t==scene_.targets.end())return false;
     if(!point_near(peer->second.point,std::array<int32_t,3>{t->x,t->y,t->z}))return false;
     const auto& p=peer->second.point;
     const double distance=std::hypot(std::hypot(p[0]-j.point[0],p[1]-j.point[1]),p[2]-j.point[2]);
     if(distance<1||distance>4)return false;
     const auto id=l.source_record(j.input);const auto lot=l.lots().find(id);
     if(lot==l.lots().end()||lot->second.item!=plan->input)return false;
     // The compiled source route guarantees arrival; the current authority
     // still rechecks handoff visibility rather than trusting a saved quote.
     Point3 from{j.point[0],j.point[1]+1.4,j.point[2]},dir{p[0]-j.point[0],p[1]-j.point[1],p[2]-j.point[2]};
     for(auto& x:dir)x/=distance;
     return camera_ray(scene_,from,dir,distance)>=distance-.05;
    };
    ok=ledger_.commit_source_reserved(c,tick_,q,guard,receipt);
    if(ok){
     source_cooperate(j,peer->second,j.due,false);
    }
   }
  }
  if(!ok&&(j.kind==1||j.kind==2)&&!ledger_.release_weapons(j.key))return;
  update_source_needs(j,j.due);
  if(ok&&j.kind==3){j.duty=std::clamp(j.duty-28.,0.,100.);j.fatigue=std::clamp(j.fatigue+12.,0.,100.);}
  if(ok&&j.kind==4)j.fatigue=std::clamp(j.fatigue-30.,0.,100.);
  if(ok&&j.kind==7){j.duty=std::clamp(j.duty-20.,0.,100.);j.fatigue=std::clamp(j.fatigue+8.,0.,100.);}
  j.last_key=j.key;j.last_action=j.action;j.last_tick=j.due;j.last_ok=ok;j.last_reason=ok?"":"unavailable";
  j.backoff=ok?0:j.due+5;
  j.key="npcjob:"+std::to_string(w.next_serial++);++j.due;j.start=0;j.kind=0;
  j.remaining=0;j.paused_at=0;j.resumed=false;j.route.clear();j.route_length=0;j.offer_update.reset();j.peer_worker=0;j.peer_job.clear();j.action.clear();j.place.clear();j.recipe_or_policy.clear();j.input.clear();j.expected.clear();j.produce_seed=0;j.merchant=0;j.price=0;
 }
}
void Session::economy_tick(){
 // A source scheduler checkpoint owns its economic time slice. Starting
 // unrelated legacy jobs would create transactions absent from the source
 // queue and make a canonical checkpoint non-resumable.
 if(source_scheduler_){source_scheduler_tick();return;}
 const auto& c=scene_.economy;
 const auto target=[&](Id id)->const TownTarget&{return *std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id;});};
 const auto near=[](const ResidentView& v,const auto& point,double radius){return v.mode==2&&std::hypot(v.x-point[0]/1000.,v.z-point[2]/1000.)<=radius;};
 // Copy only the compact active job index: the ledger atomically replaces
 // itself on a transaction. No iterator survives a commit.
 const auto jobs=ledger_.jobs();
 for(const auto& [actor,j]:jobs){
  const auto& p=c.plans[j.plan];const auto elapsed=tick_-j.start;
  if(!j.stage&&elapsed>=p.travel_ticks){
   bool present=!p.peer||near(target_view(target(p.peer)),p.route.back(),4.);
   ledger_.acquire(c,present,tick_,secret_,actor);
  }
  if(elapsed>=2*p.travel_ticks+p.work_ticks)ledger_.finish(c,actor);
 }
 if(source_game_phase())return;
 constexpr uint64_t day=1440*60;const auto now=(resident_clock_tick()%day+480*60)%day;
 for(unsigned i=0;i<c.plans.size();++i){
  const auto& p=c.plans[i];if(ledger_.job(p.actor).start)continue;
  if(!near(resident_at(scene_,target(p.actor),resident_clock_tick()),p.route.front(),.01))continue;
  if(p.peer&&!near(target_view(target(p.peer)),p.route.back(),4.))continue;
  bool fits=true;for(const auto& schedule:scene_.schedules)if(schedule.id==p.actor||schedule.id==p.peer){
   auto next=day;for(const auto& event:schedule.events)if(event.minute*60>now){next=event.minute*60;break;}
   if(next-now<2*p.travel_ticks+p.work_ticks)fits=false;
  }
  if(fits)ledger_.start_job(c,tick_,i);
 }
}
Id Session::nearby_gather()const{
 if(!scene_.economy.enabled()||movement_.swimming||movement_.mantle.source||movement_.climb.source||!movement_.ground)return 0;
 Id best=0;double nearest=2.600001;
 for(const auto& n:scene_.economy.nodes)if(ledger_.available(n.id,tick_)){
  const auto dx=n.p[0]/1000.-movement_.x/double(micro),dz=n.p[2]/1000.-movement_.z/double(micro),dy=n.p[1]/1000.-movement_.y/double(micro);
  const auto d=std::hypot(dx,dz);if(d>=nearest||std::abs(dy)>1.)continue;
  Point3 a{movement_.x/double(micro),movement_.y/double(micro)+1.43,movement_.z/double(micro)},dir{dx,dy-.9,dz};
  const auto len=std::hypot(std::hypot(dir[0],dir[2]),dir[1]);
  if(len>.01){for(auto& q:dir)q/=len;if(camera_ray(scene_,a,dir,len)<len-.05)continue;}
  nearest=d;best=n.id;
 }return best;
}
bool Session::open_smith(Id actor,uint64_t tick,Id target){
 const auto* t=interact(actor,tick,target);
 return scene_.economy.enabled()&&t&&t->id==scene_.economy.smith&&ledger_.open_smith(target);
}
std::map<std::string,uint64_t> Session::source_player_quantities(const Ledger& l){
 std::map<std::string,uint64_t> out;
 for(const auto& [id,lot]:l.lots())if(lot.owner==player_id&&lot.item>0&&lot.item<source_starter_size)out[source_starter_names[lot.item]]+=lot.quantity;
 for(const auto& [id,w]:l.weapons())if(w.owner==player_id)++out[w.definition];
 return out;
}
bool Session::source_acquisition_delta(const Ledger& after,uint64_t wall_ms,std::map<std::string,uint64_t>& stamps)const{
 auto before=source_player_quantities(ledger_);const auto next=source_player_quantities(after);
 std::vector<std::string> gained;
 for(const auto& [definition,n]:next)if(n>before[definition])gained.push_back(definition);
 if(gained.empty())return true;
 constexpr uint64_t safe=9007199254740991ULL;
 uint64_t high=0;for(const auto& [definition,n]:stamps)high=std::max(high,n);
 if(high>=safe||wall_ms>safe)return false;
 const auto stamp=std::max(wall_ms,high+1);
 for(const auto& definition:gained){
  if(!stamps.count(definition)&&stamps.size()>=4096)return false;
  stamps[definition]=stamp;
 }
 return true;
}
bool Session::buy_smith(Id actor,uint64_t tick,Id target,uint32_t record,unsigned price,const std::string& request,uint64_t wall_ms){
 const auto* t=interact(actor,tick,target);
 return scene_.economy.enabled()&&t&&t->id==scene_.economy.smith&&with_source_acquisition(wall_ms,[&](Ledger& l){return l.buy_smith(target,record,price,request);});
}
bool Session::economy_command(Id actor,uint64_t tick,uint32_t revision,unsigned op,Id target,uint32_t lot,unsigned quantity,unsigned price,uint64_t wall_ms){
 const auto& c=scene_.economy;
 if(!c.enabled()||actor!=player_id||tick!=tick_||revision!=ledger_.revision())return false;
 if(op==1){
  if(lot||quantity||price||target!=nearby_gather()||!target)return false;
  for(const auto& n:c.nodes)if(n.id==target)return with_source_acquisition(wall_ms,[&](Ledger& l){return l.gather(n,tick_,secret_);});
  return false;
 }
 // Original smith stock and bag actions share the town revision guard.
 if(op>=4&&op<=7){
  if((!scene_.outer_region&&!scene_.encounter.enabled())||!vitals_.alive()||encounter_.player_start||quantity)return false;
  if(op==4)return !lot&&!price&&open_smith(actor,tick,target);
  if(op==5)return price&&buy_smith(actor,tick,target,lot,price,
       "smith."+std::to_string(target)+"."+std::to_string(lot),wall_ms);
  const auto* w=ledger_.weapon(lot);
  if(target||price||!w||w->owner!=actor)return false;
  if(op==6)return !w->slot&&equip_weapon(actor,tick,lot,preferred_weapon_slot(w->definition));
  return w->slot&&unequip_weapon(actor,tick,w->definition);
 }
 if(op!=2&&op!=3)return false;
 if(!trade_reachable(actor,tick,target))return false;
 return with_source_acquisition(wall_ms,[&](Ledger& l){return l.trade(c,target,op==2,lot,quantity,price);});
}
bool Session::trade_reachable(Id actor,uint64_t tick,Id target)const{
 const auto* recipient=interact(actor,tick,target);if(!recipient)return false;
 return !scene_.economy.producer(target)||(target_view(*recipient).mode==2&&!ledger_.job(target).start);
}
const TownTarget* Session::interact(Id actor,std::uint64_t tick,Id id)const {
    if(actor!=player_id||tick!=tick_||!find(actor)||!find(id)||movement_.swimming||movement_.climb.source||movement_.mantle.source)return nullptr;
    auto it=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id;});
    if(it==scene_.targets.end())return nullptr;
    const Point3 a{movement_.x/double(micro),movement_.y/double(micro)+1.43,movement_.z/double(micro)};
    const auto v=target_view(*it);if(!v.visible)return nullptr;
    const Point3 q{v.x,v.y+1.43,v.z};
    Point3 d{q[0]-a[0],q[1]-a[1],q[2]-a[2]};
    const double distance=std::hypot(std::hypot(d[0],d[2]),d[1]);
    if(distance>3.0||std::abs(d[1])>1.0)return nullptr;
    if(distance>.05){for(auto& n:d)n/=distance;if(camera_ray(scene_,a,d,distance)<distance-.05)return nullptr;}
    return &*it;
}
const TownTarget* Session::nearby_target()const{
    const TownTarget* best=nullptr;double nearest=1e9;
    for(const auto& t:scene_.targets){
        const auto v=target_view(t);if(!v.visible)continue;
        const auto d=std::hypot(movement_.x/double(micro)-v.x,movement_.z/double(micro)-v.z);
        if(d<nearest&&interact(player_id,tick_,t.id)){best=&t;nearest=d;}
    }return best;
}
Id Session::spawn_fixture(std::int32_t x,std::int32_t z) {
    if(!in_range(x,scene_.horizontal_limit_mm())||!in_range(z,scene_.horizontal_limit_mm())||next_id_==UINT64_MAX||revision_==UINT64_MAX||entities_.rows().size()>=4096)return 0;
    auto id=next_id_++;mark({id,0,0,3,1,x,0,z,true});return id;
}
bool Session::erase_fixture(Id id) {
    auto p=find(id);if(!p||p->definition!=3||revision_==UINT64_MAX)return false;
    auto row=*p;row.alive=false;mark(row);return true;
}
std::uint64_t Session::draw(Id id,std::uint32_t domain) {
    if(!find(id)||domain<1||domain>16)throw std::invalid_argument("invalid authority stream");
    auto& count=counters_[{id,domain}];
    if(count==UINT64_MAX)throw std::overflow_error("rng exhausted");
    return random_at(secret_,id,domain,count++);
}
}
