#include "game/application/session.hpp"
#include "game/persistence/source_profile_import.hpp"
#include "game/persistence/source_weapon_import.hpp"
#include <sstream>
#include <locale>
#include <cstring>
#include <limits>
#include <iomanip>
namespace sb {
// Exact IEEE-754 payload encoded as canonical unsigned decimal integers.
// No locale-dependent decimal float parser and no loss on save/replay.
static_assert(sizeof(double)==sizeof(std::uint64_t)&&std::numeric_limits<double>::is_iec559);
static std::uint64_t motion_bits(double value){std::uint64_t bits;std::memcpy(&bits,&value,sizeof(bits));return bits;}
static double motion_value(std::uint64_t bits){double value;std::memcpy(&value,&bits,sizeof(value));return value;}
static std::string version1(const std::string& content,std::uint64_t seed,std::uint64_t secret,std::uint64_t tick,std::uint64_t revision,Id next,const std::vector<Entity>& rows,const std::map<std::pair<Id,std::uint32_t>,std::uint64_t>& counters) {
    std::ostringstream o;o.imbue(std::locale::classic());
    o<<"SBSAVE1 "<<content<<" "<<seed<<" "<<secret<<" "<<tick<<" "<<revision<<" "<<next<<"\n";
    o<<rows.size()<<"\n";
    for(const auto& e:rows)o<<e.id<<" "<<e.revision<<" "<<e.owner<<" "<<e.definition<<" "<<e.region<<" "<<e.x<<" "<<e.y<<" "<<e.z<<" "<<e.alive<<"\n";
    o<<counters.size()<<"\n";
    for(const auto& p:counters)o<<p.first.first<<" "<<p.first.second<<" "<<p.second<<"\n";
    return o.str();
}
std::string Session::save() const {
    auto prefix=version1(scene_.content,seed_,secret_,tick_,revision_,next_id_,changes(0),counters_);
    prefix.replace(0,7,scene_.outer_region?"SBSAVE8":scene_.full_region?"SBSAVE7":scene_.economy.persistent()?"SBSAVE6":"SBSAVE5");
    const auto& m=movement_;
    std::ostringstream o;o.imbue(std::locale::classic());
    o<<prefix;vitals_.write_profile(o);ledger_.write_source_actors(o);ledger_.write_weapons(o);ledger_.write_source_quarantine(o);ledger_.write_source_lots(o);ledger_.write_source_durable_market(o);ledger_.write_source_lot_receipts(o);ledger_.write_source_lot_reservations(o);ledger_.write_source_reserved_receipts(o);ledger_.write_source_production_history(o);ledger_.write_source_offer_history(o);ledger_.write_source_receipt_order(o);
    if(source_clock_)o<<"SBSOURCECLOCK1 "<<source_clock_->origin<<" "<<source_clock_->phase<<"\n";
    if(source_acquisition_tracking_||!source_acquired_.empty()){
        o<<(source_acquired_.empty()?"SBACQUIRED2 ":"SBACQUIRED1 ")<<source_acquired_.size()<<"\n";
        for(const auto& [definition,stamp]:source_acquired_)o<<definition<<" "<<stamp<<"\n";
    }
    write_source_scheduler(o);
    o<<m.x<<" "<<m.y<<" "<<m.z<<" "<<m.vx<<" "<<m.vy<<" "<<m.vz<<" "<<m.stamina<<" "<<m.wait<<" "<<m.ground<<" "<<m.exhausted<<" "<<m.swimming<<"\n";
    const auto& a=m.mantle;
    o<<m.sliding<<" "<<a.source<<" "<<a.elapsed<<" "<<a.x<<" "<<a.y<<" "<<a.z<<" "<<a.ax<<" "<<a.az<<" "<<a.tx<<" "<<a.ty<<" "<<a.tz<<"\n";
    const auto& c=m.climb;
    o<<m.grab<<" "<<m.climb_drain<<" "<<c.source<<" "<<c.face<<" "<<c.elapsed<<" "<<c.ticks<<" "<<c.lead<<" "<<c.boost<<" "<<c.x<<" "<<c.y<<" "<<c.z<<" "<<c.tx<<" "<<c.ty<<" "<<c.tz<<"\n";
    // Optional extension in SBSAVE5/6, before the existing subsystem tags.
    // Old canonical saves contain no extension and retain their exact bytes.
    if(m.continuous){o<<"SBMOTION1";for(double value:*m.continuous)o<<" "<<motion_bits(value);o<<"\n";}
    if(m.mesh_action||m.auto_retry||m.auto_suppressed){
        o<<"SBTRAVERSE1 "<<m.auto_retry<<" "<<m.auto_suppressed<<" "<<bool(m.mesh_action);
        if(m.mesh_action){
            const auto& a=*m.mesh_action;
            o<<" "<<a.kind<<" "<<a.feature<<" "<<a.moving<<" "<<a.steep_side<<" "<<a.lift_first<<" "<<a.boost;
            for(double x:{a.x,a.z,a.nx,a.nz,a.along,a.tilt,a.old_tilt,a.over,a.duration})o<<" "<<motion_bits(x);
            for(auto p:{a.from,a.to})for(double x:p)o<<" "<<motion_bits(x);
            for(const auto& set:{a.holds,a.previous})for(const auto& h:set){o<<" "<<h.feature;for(auto p:{h.point,h.normal})for(double x:p)o<<" "<<motion_bits(x);}
        }
        o<<"\n";
    }
    if(m.mesh_action){
        const auto& a=*m.mesh_action;
        if(a.approach||a.entry_via||!a.lower.empty()||a.pull){
            o<<"SBPLAN1 "<<bool(a.approach)<<" "<<bool(a.entry_via)<<" "<<a.pull<<" "<<a.lower.size();
            for(const auto* v:{&a.approach,&a.entry_via})if(*v)for(double x:**v)o<<" "<<motion_bits(x);
            for(const auto& f:a.lower){o<<" "<<f.feature;for(double x:{f.x,f.z,f.nx,f.nz})o<<" "<<motion_bits(x);}
            o<<"\n";
        }
    }
    if(m.lateral_dir)o<<"SBLATERAL1 "<<m.lateral_dir<<" "<<m.lateral_x<<" "<<m.lateral_z<<"\n";
    if(m.search.pending||m.search.failed_until){
        o<<"SBSEARCH1 "<<m.search.pending<<" "<<m.search.failed_until<<" "<<m.search.memo.size();
        for(double x:m.search.key)o<<" "<<motion_bits(x);
        o<<"\n";
    }
    dodge_.write(o);
    vitals_.write(o);
    if(scene_.encounter.enabled()){
        encounter_.write(o,tick_);
        if(encounter_.has_pose_heading())o<<"SBPOSEHEADING1 "<<encounter_.pose_heading_x<<" "<<encounter_.pose_heading_z<<"\n";
        if(encounter_.gait){
            o<<"SBPOSEGAIT1 ";encounter_.gait->write(o);o<<" "<<bool(encounter_.gait_entry);
            if(encounter_.gait_entry){o<<" ";encounter_.gait_entry->write(o);}o<<"\n";
        }
        if(!scene_.encounter.others.empty()){
            o<<"SBROSTER1 "<<cast_target_<<" "<<encounter_others_.size()<<"\n";
            for(const auto& [id,s]:encounter_others_)o<<id<<" "<<s.health<<" "<<s.enemy_start<<" "<<s.enemy_resolved<<" "<<s.enemy_ready<<" "<<s.collected<<"\n";
        }
        aim_.write(o);
        reaction_.write(o);
        cycle_.write(o);
    }
    if(scene_.economy.persistent())ledger_.write(o);
    return o.str();
}
bool Session::import_source_profile_json(const std::string& data){
    if(data.size()>max_save_bytes||tick_||encounter_.player_start||!dodge_.pristine()||reaction_.active())return false;
    source_profile::State s;
    if(!source_profile::decode(data,s))return false;
    // A dead encounter needs source reaction/lifecycle migration as well.
    if(scene_.encounter.enabled()&&!s.current[0])return false;
    auto m=movement_;PlayerVitals v;
    if(!v.set_profile(m,s.profile))return false;
    if(!s.profile.is_default()){
        std::ostringstream row;row.imbue(std::locale::classic());
        for(auto x:s.profile.attributes)row<<x<<" ";
        for(auto x:s.profile.overrides)row<<x<<" ";
        row<<s.profile.physical_control<<" "<<s.profile.magic_control<<" 0";
        std::istringstream in(row.str());in.imbue(std::locale::classic());
        if(!v.read_profile(in,m))return false;
    }
    m.stamina=s.current[2];m.wait=static_cast<std::int32_t>(s.wait[2]);m.exhausted=!m.stamina;
    if(s.current[0]!=v.max_health()||s.current[1]!=v.max_mana()||s.current[3]||s.wait[0]||s.wait[1]){
        std::ostringstream row;row.imbue(std::locale::classic());
        row<<s.current[0]<<" "<<s.current[1]<<" "<<s.current[3]<<" "<<s.wait[0]<<" "<<s.wait[1];
        std::istringstream in(row.str());in.imbue(std::locale::classic());
        if(!v.read(in))return false;
    }
    if(!valid_locomotion(m,false,scene_.horizontal_limit_mm()))return false;
    movement_=std::move(m);vitals_=v;return true;
}
bool Session::import_source_weapons_json(const std::string& data){
    if(data.size()>max_save_bytes||tick_||!scene_.economy.persistent()||encounter_.player_start||!dodge_.pristine()||reaction_.active())return false;
    Id smith=0;
    if(scene_.economy.enabled())for(const auto& target:scene_.targets)if(target.identity=="starter-smith-01"){
        if(smith)return false;
        smith=target.id;
    }
    std::map<std::string,Id> actors;
    if(scene_.economy.enabled())for(const auto& target:scene_.targets)
        if(target.kind==4)
            if(!actors.emplace("npc:"+target.identity,target.id).second)return false;
    source_weapons::State s;
    if(!source_weapons::decode(data,s,smith,actors))return false;
    source_profile::Value metadata;
    if(!source_profile::Parser(data).parse(metadata))return false;
    std::optional<SourceWorldClock> clock;
    std::map<std::string,uint64_t> acquired;
    constexpr double safe=9007199254740991.;
    if(const auto* c=metadata.get("clock")){
        const auto* day=c->get("day");const auto* hour=c->get("hour");
        if(!source_profile::num(day)||day->n<1||day->n>safe||std::floor(day->n)!=day->n||
           !source_profile::num(hour)||hour->n<0||hour->n>=24)return false;
        const auto d=static_cast<uint64_t>(day->n)-1;
        const auto minute=static_cast<unsigned>(std::floor(hour->n*60));
        if(d>(static_cast<uint64_t>(safe)-minute)/1440)return false;
        const auto phase=std::min(59u,static_cast<unsigned>(std::floor((hour->n*60-minute)*60+1e-8)));
        clock=SourceWorldClock{d*1440+minute,phase};
    }
    if(const auto* times=metadata.get("itemAcquiredAt")){
        if(!source_weapons::object(times)||times->fields.size()>4096)return false;
        for(const auto& [id,stamp]:times->fields){
            if(!valid_source_item_id(id)||!source_profile::num(&stamp)||stamp.n<0||stamp.n>safe||std::floor(stamp.n)!=stamp.n)return false;
            acquired.emplace(id,static_cast<uint64_t>(stamp.n));
        }
    }
    auto next=ledger_;
    for(const auto& [id,balance]:s.wallets){
        if(id==s.smith||next.has_wallet(id))continue;
        auto target=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id&&t.kind==4&&t.identity!="starter-smith-01";});
        if(target==scene_.targets.end()||!s.lot_mode||!next.add_source_actor(id,source_starter_seed_capital(target->identity)))return false;
    }
    const bool accepted=s.smith?next.import_smith_weapons(s.weapons,s.serial,s.balance,s.smith,s.smith_balance,s.offers,s.lot_mode):
        next.import_player_weapons(s.weapons,s.serial,(s.lot_receipts.empty()&&s.reserved_receipts.empty()&&!s.pruned)?s.balance:scene_.economy.player_silver);
    if(!accepted)return false;
    if(s.lot_mode){
        if(!next.import_source_lots(scene_.economy,s.lots,s.wallets,std::move(s.identities),s.source_serial,s.storage,s.stock,s.lot_offers,s.lot_receipts,s.reserved_receipts,s.receipt_order,s.pruned,s.offer_receipts,s.durable_offers))return false;
    }else if(s.source_serial&&!next.set_source_weapon_identities(std::move(s.identities),s.source_serial))return false;
    if((s.pruned||!s.production_summary.empty()||!s.production_receipts.empty())&&
       !next.import_source_production_history(scene_.economy,s.pruned,std::move(s.production_summary),std::move(s.production_receipts)))return false;
    for(auto& r:s.reservations)if(!next.import_source_reservation(r.actor,r.key,r.ids,std::move(r.clock)))return false;
    for(auto& r:s.lot_reservations)if(!next.import_source_lot_reservation(std::move(r)))return false;
    if((s.quarantine_flags||!s.quarantine.empty())&&!next.set_source_quarantine(s.quarantine_flags,std::move(s.quarantine)))return false;
    // Refuse an import that cannot be represented within the existing save cap.
    auto prior=std::move(ledger_);auto prior_clock=source_clock_;auto prior_acquired=std::move(source_acquired_);auto prior_scheduler=std::move(source_scheduler_);const auto prior_tracking=source_acquisition_tracking_;
    ledger_=std::move(next);source_clock_=clock;source_acquired_=std::move(acquired);source_acquisition_tracking_=true;
    if(!import_source_scheduler_json(data)||save().size()>max_save_bytes){
        ledger_=std::move(prior);source_clock_=prior_clock;source_acquired_=std::move(prior_acquired);source_scheduler_=std::move(prior_scheduler);source_acquisition_tracking_=prior_tracking;return false;
    }
    return true;
}
namespace {
constexpr uint64_t source_safe=9007199254740991ULL;
using source_profile::Value;
bool source_u64(const Value* v,uint64_t& out){
 if(!source_profile::num(v)||v->n<0||v->n>double(source_safe)||std::floor(v->n)!=v->n)return false;
 out=static_cast<uint64_t>(v->n);return true;
}
bool source_npc_job_id(const std::string& key,uint64_t& n){
 if(key.compare(0,7,"npcjob:")!=0||key.size()<=7||key[7]<'1'||key[7]>'9')return false;
 n=0;for(size_t i=7;i<key.size();++i){const char c=key[i];if(c<'0'||c>'9'||n>(source_safe-unsigned(c-'0'))/10)return false;n=n*10+unsigned(c-'0');}
 return n>0;
}
const char* source_local_recipe(unsigned item){
 switch(item){case 3:return "starter:craft:starter_dried_mugwort";case 4:return "starter:craft:starter_grip_wrap";case 5:return "starter:craft:starter_dried_wave_cap";case 6:return "starter:mushroom_stew";default:return nullptr;}
}
const char* source_local_place(unsigned item){
 switch(item){case 3:return "alchemy";case 4:return "work_workshop_07";case 5:return "work_stall_04";case 6:return "restaurant";default:return nullptr;}
}
}
bool Session::validate_source_scheduler(bool imported)const{
 if(!source_scheduler_)return true;
 if(!source_clock_||!scene_.economy.enabled()||!ledger_.jobs().empty())return false;
 const auto& w=*source_scheduler_;
 if(w.world_tick>source_game_minute()||w.next_serial<1||w.next_serial>source_safe||w.seed>source_safe||w.jobs.size()>256||
    (!w.region_present&&!w.signals.empty())||(imported&&w.world_tick!=source_game_minute()))return false;
 for(const auto& [k,v]:w.signals)if((k!="serneld_road_safe"&&k!="serneld_raid")||v>1)return false;
 std::set<std::string> keys;
 auto point_near=[](const auto& p,const auto& mm){return std::hypot(std::hypot(p[0]-mm[0]/1000.,p[1]-mm[1]/1000.),p[2]-mm[2]/1000.)<=.02;};
 for(const auto& [id,j]:w.jobs){
  const auto t=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& x){return x.id==id&&x.kind==4;});
  uint64_t serial;
  if(t==scene_.targets.end()||id!=j.actor||!ledger_.has_wallet(id)||!source_npc_job_id(j.key,serial)||serial>=w.next_serial||!keys.insert(j.key).second||
     j.kind>7||(!j.remaining&&j.due<w.world_tick)||j.due>source_safe||j.need_tick>w.world_tick||
     (j.remaining?(!j.kind||j.kind==2||j.due||j.paused_at>w.world_tick||j.paused_at<j.start||(j.kind!=5&&j.remaining>25)):j.paused_at!=0)||j.need_tick>w.world_tick||j.duty<0||j.duty>100||j.fatigue<0||j.fatigue>100||
     !std::isfinite(j.duty)||!std::isfinite(j.fatigue)||!std::isfinite(j.affinity)||j.affinity<0||j.affinity>20||
     (j.cooperation_tick&&*j.cooperation_tick>w.world_tick)||(!j.cooperation_tick&&j.affinity!=0))return false;
  for(double x:j.point)if(!std::isfinite(x)||std::abs(x)>scene_.horizontal_limit_mm()/1000.+1000)return false;
  for(const auto& [name,value]:j.extra_needs){
   if(!std::isfinite(value)||value<0||value>100)return false;
   if(name=="starter_kitchen_supply"){if(t->identity!="starter-cook-01")return false;}
   else if((name!="starter_mugwort_supply"&&name!="serneld_memorial")||id!=scene_.economy.vendor)return false;
  }
  if(j.last_key.empty()){
   if(!j.last_action.empty()||!j.last_reason.empty()||j.last_tick||j.last_ok||j.backoff)return false;
  }else{
   uint64_t old;
   if(!source_npc_job_id(j.last_key,old)||old>=serial||j.last_tick>w.world_tick||
      !valid_source_item_id(j.last_action)||(j.last_ok?(!j.last_reason.empty()||j.backoff):(j.last_reason!="unavailable"||j.backoff!=j.last_tick+5)))return false;
  }
  if(j.kind!=5&&(!j.route.empty()||j.route_length!=0))return false;
  if((j.kind==6)!=bool(j.offer_update))return false;
  if(j.kind!=7&&(j.peer_worker||!j.peer_job.empty()))return false;
  if(j.cooperation_peer){
   const auto& joint=scene_.source_joint;
   if(!j.cooperation_tick||!((id==joint.assistant&&j.cooperation_peer==joint.carpenter)||(id==joint.carpenter&&j.cooperation_peer==joint.assistant)))return false;
  }
  if(!j.kind){
   if(j.start||j.remaining||j.resumed||!j.action.empty()||!j.place.empty()||!j.recipe_or_policy.empty()||!j.input.empty()||!j.expected.empty()||j.merchant||j.price||j.produce_seed)return false;
   continue;
  }
  if(j.start>w.world_tick||(!j.remaining&&j.start>j.due)||!valid_source_item_id(j.action)||!valid_source_item_id(j.place))return false;
  if(j.kind==5){
   if(!valid_source_travel(j)||ledger_.source_lot_reservations().count(j.key))return false;
   continue;
  }
  const auto duration_ok=[&](uint64_t duration){
   return j.remaining?(j.remaining<=duration&&(j.resumed||j.paused_at-j.start+j.remaining==duration)):
     (j.resumed?j.due-j.start>=duration:j.due-j.start==duration);
  };
  if(j.kind==7){
   const auto& joint=scene_.source_joint;uint64_t peer_serial;
   if(!joint.assistant||id!=joint.assistant||j.peer_worker!=joint.carpenter||j.action!="starter_joint_carpentry"||j.place!="assist_carpenter"||
      !source_npc_job_id(j.peer_job,peer_serial)||peer_serial>=w.next_serial||j.peer_job==j.key||!duration_ok(8)||joint.route.empty()||
      !point_near(j.point,joint.route.back())||!j.recipe_or_policy.empty()||!j.input.empty()||!j.expected.empty()||j.merchant||j.price||j.produce_seed||
      ledger_.source_lot_reservations().count(j.key)||!w.jobs.count(j.peer_worker))return false;
   // A paused/completed/replaced peer can invalidate a running helper job.
   // Preserve that stale dependency and fail at actual completion.
   continue;
  }
  if(j.kind==6){
   const auto& q=*j.offer_update;
   const bool restock=id==scene_.economy.vendor&&j.action=="starter_restock_mugwort"&&j.place=="market"&&q.policy=="starter:restock_mugwort"&&q.item==1;
   const bool listing=id==scene_.economy.worker&&j.action=="starter_goods_list"&&j.place=="alchemy"&&q.policy=="starter:occupation_offer"&&q.item==3;
   if((!restock&&!listing)||q.actor!=id||q.key!=j.key||(!j.remaining&&q.tick!=j.due)||
      (j.remaining&&q.tick!=j.paused_at+j.remaining)||!duration_ok(restock?2:1)||
      !j.recipe_or_policy.empty()||!j.input.empty()||!j.expected.empty()||j.merchant||j.price||j.produce_seed||
      ledger_.source_lot_reservations().count(j.key))return false;
   // Validate the authored static location but allow stale offers and
   // inventory in a running checkpoint. The compare-and-set must fail
   // at completion, not erase the saved action during load.
   if(restock&&!point_near(j.point,std::array<int32_t,3>{t->x,t->y,t->z}))return false;
   if(listing){
    const auto& plans=scene_.economy.plans;
    auto p=std::find_if(plans.begin(),plans.end(),[&](const auto& p){return p.actor==id&&p.kind==0&&p.output==3;});
    if(p==plans.end()||p->route.empty()||!point_near(j.point,p->route.front())||q.offer.buy!=int(p->product_price)||q.offer.sell!=-1||q.offer.minimum||q.offer.stock.empty())return false;
   }
   if(!q.offer.minimum_present||(restock&&(!q.expected||q.expected->buy<=0||q.offer.buy!=q.expected->buy||q.offer.sell!=q.expected->sell||
      q.offer.minimum!=q.expected->minimum||q.offer.stock.size()<=q.expected->stock.size())))return false;
   continue;
  }
  if(j.kind==3||j.kind==4){
   const bool carpenter=scene_.source_joint.carpenter&&id==scene_.source_joint.carpenter;
   if((id!=scene_.economy.vendor&&!carpenter)||j.action!=(j.kind==3?(carpenter?"starter_work_craft":"starter_work_trade"):"starter_rest")||
      j.place!=(carpenter?"carpenter":"market")||!duration_ok(j.kind==3?25:20)||
      !j.recipe_or_policy.empty()||!j.input.empty()||!j.expected.empty()||j.merchant||j.price||j.produce_seed||
      !point_near(j.point,std::array<int32_t,3>{t->x,t->y,t->z}))return false;
   continue;
  }
  const auto plan=std::find_if(scene_.economy.plans.begin(),scene_.economy.plans.end(),[&](const auto& p){
   return p.actor==id&&(p.kind==0||p.kind==3)&&(!j.merchant||p.peer==j.merchant);
  });
  if(plan==scene_.economy.plans.end()||plan->route.empty()||!valid_source_item_id(j.input)||j.expected.empty()||j.expected.size()>4096||
     j.expected.front()!='{'||j.expected.back()!='}'||j.produce_seed>source_safe)return false;
  if(j.kind==1){
   const auto* recipe=source_local_recipe(plan->output);const auto* place=source_local_place(plan->output);
   if(!recipe||!place||j.recipe_or_policy!=recipe||j.place!=place||j.action!=(plan->output==6?"starter_kitchen_prepare":"starter_craft_produce")||
      !duration_ok(12)||j.merchant||j.price||!point_near(j.point,plan->route.front())||(j.remaining&&id!=scene_.economy.worker))return false;
  }else{
   // The original alchemist's exact authored pickup slot is represented
   // by the source-compiled native craft route. Other market variants
   // require their own authored anchor mapping before admission.
   if(id!=scene_.economy.worker||j.merchant!=scene_.economy.vendor||j.action!="starter_craft_supply"||
      j.place!="craft_market_1"||j.recipe_or_policy!="starter:occupation_purchase"||j.due-j.start!=1||
      j.price!=plan->price||j.produce_seed||!point_near(j.point,plan->route.back()))return false;
   const auto peer=w.jobs.find(j.merchant);if(peer==w.jobs.end()||peer->second.kind!=3)return false;
  }
  const auto lock=ledger_.source_lot_reservations().find(j.key);
  if(j.remaining){if(lock!=ledger_.source_lot_reservations().end())return false;continue;}
  if(lock==ledger_.source_lot_reservations().end()){if(imported)return false;continue;}
  const auto& l=lock->second;
  if(l.actor!=id||l.clock.origin_minute!=source_clock_->origin||l.clock.phase!=source_clock_->phase||l.clock.expiry_minute!=j.due||
     l.allocations.size()!=1||l.clock.expected.size()!=1||l.clock.expected[0]!=j.expected||l.allocations[0].quantity!=1||
     ledger_.source_record_id(l.allocations[0].record)!=j.input||l.allocations[0].merchant!=j.merchant||l.allocations[0].unit_price!=j.price||
     l.policy!=(j.kind==2?j.recipe_or_policy:std::string{}))return false;
 }
 return true;
}
bool Session::import_source_scheduler_json(const std::string& data){
 using namespace source_weapons;
 Value root;if(!source_profile::Parser(data).parse(root))return false;
 const auto* raw=root.get("livingWorld");
 if(!raw){source_scheduler_.reset();return true;}
 // This is the executable stationary-economic checkpoint subset, not a
 // permissive full source-world decoder. Never drop unsupported jobs,
 // social requests/events, routes, pauses or arbitrary NPC state here.
 if(!source_clock_||!scene_.economy.enabled()||!is(root.get("livingWorldRegionId"),"sernbeld-starter")||
    !only(raw,{"version","worldTick","nextSerial","seed","scheduler","events","requests","operationReceipts","regionSignals"}))return false;
 SourceScheduler w;unsigned version;
 if(!integer(raw->get("version"),version,1,1)||!source_u64(raw->get("worldTick"),w.world_tick)||
    !source_u64(raw->get("nextSerial"),w.next_serial)||!source_u64(raw->get("seed"),w.seed))return false;
 for(const char* k:{"events","requests","operationReceipts"})if(!array(raw->get(k))||!raw->get(k)->elements.empty())return false;
 const auto* signals=raw->get("regionSignals");
 if(!only(signals,{"sernbeld-starter"}))return false;
 if(const auto* region=signals->get("sernbeld-starter")){
  if(!only(region,{"serneld_road_safe","serneld_raid"}))return false;
  w.region_present=true;for(const auto& [key,v]:region->fields){unsigned n;if(!integer(&v,n,0,1))return false;w.signals.emplace(key,n);}
 }
 const auto* jobs=raw->get("scheduler");const auto* npcs=root.get("npcStates");
 if(!array(jobs)||!object(npcs)||jobs->elements.size()>256||jobs->elements.size()!=npcs->fields.size())return false;
 auto id_for=[&](const std::string& name)->Id{
  auto it=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.kind==4&&t.identity==name;});
  return it==scene_.targets.end()?0:it->id;
 };
 for(const auto& job:jobs->elements){
  SourceNpcJob j;auto name=job.get("npcId"),key=job.get("id"),status=job.get("status");
  if(!string(name)||!string(key)||!string(status)||!(j.actor=id_for(name->text)))return false;
  const bool paused=status->text=="paused";
  if(paused){
   if(!job.get("dueTick")||job.get("dueTick")->kind!=Value::null_value||!source_u64(job.get("remainingTicks"),j.remaining)||!j.remaining||
      !source_u64(job.get("pausedAt"),j.paused_at))return false;
  }else if(!source_u64(job.get("dueTick"),j.due))return false;
  j.key=key->text;const auto* npc=npcs->get(name->text.c_str());
  if(!only(npc,{"region","logicalPosition","needs","needUpdatedAt","currentAction","relationships","lastActionResult","actionBackoff","lineI","resources","activity","memory"})||
     !is(npc->get("region"),"sernbeld-starter")||!source_u64(npc->get("needUpdatedAt"),j.need_tick))return false;
  auto pos=npc->get("logicalPosition"),needs=npc->get("needs"),relations=npc->get("relationships");
  if(!only(pos,{"x","y","z"})||!only(needs,{"starter_duty","starter_fatigue","starter_mugwort_supply","serneld_memorial","starter_kitchen_supply"})||!object(relations))return false;
  if(npc->get("lineI")||npc->get("resources")||npc->get("activity")||npc->get("memory")||relations->get("player")){
   unsigned line,talks;auto resources=npc->get("resources"),memory=npc->get("memory"),player=relations->get("player");
   if(!integer(npc->get("lineI"),line,0,0)||!object(resources)||!resources->fields.empty()||
      !is(npc->get("activity"),"idle")||!object(memory)||!memory->fields.empty()||!only(player,{"talks"})||
      !integer(get(player,"talks"),talks,0,0))return false;
   j.default_dialogue=true;
  }
  for(const auto& [name,value]:needs->fields)if(name!="starter_duty"&&name!="starter_fatigue"){
   if(!num(&value))return false;j.extra_needs.emplace(name,value.n);
  }
  unsigned k=0;for(const char* axis:{"x","y","z"}){auto v=pos->get(axis);if(!num(v))return false;j.point[k++]=v->n;}
  auto duty=needs->get("starter_duty"),fatigue=needs->get("starter_fatigue");if(!num(duty)||!num(fatigue))return false;j.duty=duty->n;j.fatigue=fatigue->n;
  if(const auto* result=npc->get("lastActionResult")){
   auto old=result->get("id"),action=result->get("actionId"),ok=result->get("ok");
   if(!only(result,{"id","actionId","tick","ok","reason"})||!string(old)||!string(action)||!ok||ok->kind!=Value::boolean||
      !source_u64(result->get("tick"),j.last_tick))return false;
   j.last_key=old->text;j.last_action=action->text;j.last_ok=ok->truth;
   if(!j.last_ok){if(!is(result->get("reason"),"unavailable"))return false;j.last_reason="unavailable";}
   else if(result->get("reason"))return false;
  }
  if(const auto* backoff=npc->get("actionBackoff")){
   if(!object(backoff)||backoff->fields.size()>1)return false;
   if(!backoff->fields.empty()){
    const auto& [action,tick]=*backoff->fields.begin();
    if(action!=j.last_action||!source_u64(&tick,j.backoff))return false;
   }
  }
  // Preserve the currently mapped bilateral cooperation edge. Other
  // relationship state is deliberately outside this checkpoint subset.
  for(const auto& [peer,v]:relations->fields){
   if(peer=="player"&&j.default_dialogue)continue;
   const Id other=id_for(peer);
   const auto& joint=scene_.source_joint;
   const bool joint_edge=joint.assistant&&((j.actor==joint.assistant&&other==joint.carpenter)||(j.actor==joint.carpenter&&other==joint.assistant));
   if(j.cooperation_tick||(!joint_edge&&(j.actor==scene_.economy.vendor?other!=scene_.economy.worker:j.actor!=scene_.economy.worker||other!=scene_.economy.vendor))||
      !only(&v,{"affinity","affinityTicks"})||!num(v.get("affinity"))||!only(v.get("affinityTicks"),{"starter_cooperation"}))return false;
   uint64_t at;if(!source_u64(get(v.get("affinityTicks"),"starter_cooperation"),at))return false;j.affinity=v.get("affinity")->n;j.cooperation_tick=at;if(joint_edge)j.cooperation_peer=other;
  }
  if(status->text=="decision"){
   if(!only(&job,{"id","npcId","status","dueTick"})||npc->get("currentAction"))return false;
  }else{
   auto action=job.get("actionId"),plan=job.get("plan"),current=npc->get("currentAction");
   if((status->text!="running"&&!paused)||!only(&job,{"id","npcId","status","actionId","startTick","dueTick","plan","remainingTicks","pausedAt"})||
      (!paused&&(job.get("remainingTicks")||job.get("pausedAt")))||
      !string(action)||!source_u64(job.get("startTick"),j.start)||
      !only(current,{"id","actionId","kind","startTick","dueTick","interruptPolicy","paused"})||
      !is(current->get("id"),j.key.c_str())||!is(current->get("actionId"),action->text.c_str())||
      !is(current->get("kind"),(action->text=="starter_work_trade"||action->text=="starter_work_craft")?"starter_work":action->text.c_str())||
      !is(current->get("interruptPolicy"),"pauseable"))return false;
   uint64_t start,due;
   if(!source_u64(current->get("startTick"),start)||start!=j.start)return false;
   const auto* pause_flag=current->get("paused");
   if(paused){
    if(!pause_flag||pause_flag->kind!=Value::boolean||!pause_flag->truth||!current->get("dueTick")||current->get("dueTick")->kind!=Value::null_value)return false;
   }else{
    if(!source_u64(current->get("dueTick"),due)||due!=j.due||(pause_flag&&(pause_flag->kind!=Value::boolean||pause_flag->truth)))return false;
    j.resumed=pause_flag!=nullptr;
   }
   j.action=action->text;
   auto place=get(plan,"placeId");if(!string(place)||!is(get(plan,"activity"),j.action=="starter_travel"?"travel":j.action=="starter_rest"?"rest":"work"))return false;j.place=place->text;
   if(j.action=="starter_travel"){
    auto route=get(plan,"route"),points=get(route,"points"),speed=get(route,"metersPerTick"),length=get(route,"length");uint64_t duration;
    if(!only(plan,{"placeId","activity","route"})||!only(route,{"regionId","points","metersPerTick","length","duration"})||
       !is(route->get("regionId"),"sernbeld-starter")||!num(speed)||speed->n!=2.25||!num(length)||
       !source_u64(route->get("duration"),duration)||!array(points)||points->elements.size()<2||points->elements.size()>4097)return false;
    j.kind=5;j.route_length=length->n;
    if(j.route_length<=.02||j.route_length>double(source_safe)||duration!=static_cast<uint64_t>(std::max(1.,std::ceil(j.route_length/2.25))))return false;
    for(const auto& p:points->elements){
     if(!only(&p,{"x","y","z"}))return false;
     Point3 q{};unsigned i=0;for(const char* axis:{"x","y","z"}){auto v=p.get(axis);if(!num(v))return false;q[i++]=v->n;}j.route.push_back(q);
    }
   }else if(j.action=="starter_restock_mugwort"||j.action=="starter_goods_list"){
    auto command=get(plan,"command"),payload=get(command,"payload");
    SourceOfferCommand q;
    if(!only(plan,{"placeId","activity","command"})||!only(command,{"kind","payload"})||!is(get(command,"kind"),"offerUpdate")||
       get(payload,"tick")||!offer_command(payload,j.key,j.actor,"npc:"+name->text,paused?j.paused_at+j.remaining:j.due,q))return false;
    j.kind=6;j.offer_update=std::move(q);
   }else if(j.action=="starter_joint_carpentry"){
    auto effects=plan->get("needEffects"),peer=plan->get("peerWork"),peer_id=get(peer,"npcId"),peer_job=get(peer,"jobId");
    if(!only(plan,{"placeId","activity","peerWork","needEffects"})||!only(peer,{"npcId","jobId"})||
       !string(peer_id)||!string(peer_job)||!(j.peer_worker=id_for(peer_id->text))||
       !only(effects,{"starter_duty","starter_fatigue"})||!num(effects->get("starter_duty"))||effects->get("starter_duty")->n!=-20||
       !num(effects->get("starter_fatigue"))||effects->get("starter_fatigue")->n!=8)return false;
    j.kind=7;j.peer_job=peer_job->text;
   }else if(j.action=="starter_work_trade"||j.action=="starter_work_craft"){
    auto effects=plan->get("needEffects");
    if(!only(plan,{"placeId","activity","needEffects"})||!only(effects,{"starter_duty","starter_fatigue"})||
       !num(effects->get("starter_duty"))||effects->get("starter_duty")->n!=-28||
       !num(effects->get("starter_fatigue"))||effects->get("starter_fatigue")->n!=12)return false;
    j.kind=3;
   }else if(j.action=="starter_rest"){
    auto effects=plan->get("needEffects");
    if(!only(plan,{"placeId","activity","needEffects"})||!only(effects,{"starter_fatigue"})||
       !num(effects->get("starter_fatigue"))||effects->get("starter_fatigue")->n!=-30)return false;
    j.kind=4;
   }else{
    auto reserve=get(plan,"reserve"),cmd=get(plan,"command"),payload=get(cmd,"payload"),allocations=get(payload,"allocations");
    if(!only(plan,{"placeId","activity","reserve","command"})||!reserve||reserve->kind!=Value::boolean||!reserve->truth||
       !only(cmd,{"kind","payload"})||!array(allocations)||allocations->elements.size()!=1)return false;
    const auto& a=allocations->elements[0];auto input=a.get("recordId"),expected=a.get("expected");unsigned qty;
    if(!string(input)||!string(expected)||!integer(a.get("quantity"),qty,1,1)||!integer(a.get("unitPrice"),j.price,0,1000000))return false;
    j.input=input->text;j.expected=expected->text;
    if(is(cmd->get("kind"),"produce")){
     auto recipe=get(payload,"recipeId"),bindings=get(payload,"inputBindings");
     if(!only(payload,{"recipeId","allocations","inputBindings","seed"})||!string(recipe)||!source_u64(payload->get("seed"),j.produce_seed)||
        !only(&a,{"recordId","source","unitPrice","expected","quantity"})||!is(a.get("source"),"owned")||
        !array(bindings)||bindings->elements.size()!=1)return false;
     const auto& b=bindings->elements[0];unsigned index;
     if(!only(&b,{"inputIndex","recordId","quantity"})||!integer(b.get("inputIndex"),index,0,0)||!is(b.get("recordId"),j.input.c_str())||!integer(b.get("quantity"),qty,1,1))return false;
     j.kind=1;j.recipe_or_policy=recipe->text;
    }else if(is(cmd->get("kind"),"purchase")){
     auto policy=get(payload,"policyId"),merchant=a.get("merchantId");
     if(!only(payload,{"policyId","allocations"})||!string(policy)||!string(merchant)||merchant->text.compare(0,4,"npc:")!=0||
        !(j.merchant=id_for(merchant->text.substr(4)))||!only(&a,{"recordId","source","merchantId","unitPrice","expected","quantity"})||!is(a.get("source"),"market"))return false;
     j.kind=2;j.recipe_or_policy=policy->text;
    }else return false;
   }
  }
  if(!w.jobs.emplace(j.actor,std::move(j)).second)return false;
 }
 source_scheduler_=std::move(w);return validate_source_scheduler(true);
}
void Session::write_source_scheduler(std::ostream& out)const{
 if(!source_scheduler_)return;
 const auto& w=*source_scheduler_;
 const bool joint=std::any_of(w.jobs.begin(),w.jobs.end(),[](const auto& p){return p.second.peer_worker||p.second.cooperation_peer;});
 const bool roster=joint||std::any_of(w.jobs.begin(),w.jobs.end(),[](const auto& p){return p.second.default_dialogue||!p.second.extra_needs.empty();});
 const bool offer=roster||std::any_of(w.jobs.begin(),w.jobs.end(),[](const auto& p){return bool(p.second.offer_update);});
 const bool travel=offer||std::any_of(w.jobs.begin(),w.jobs.end(),[](const auto& p){return !p.second.route.empty();});
 const bool extended=travel||std::any_of(w.jobs.begin(),w.jobs.end(),[](const auto& p){return p.second.remaining||p.second.resumed;});
 out<<(joint?"SBSOURCEWORLD6 ":roster?"SBSOURCEWORLD5 ":offer?"SBSOURCEWORLD4 ":travel?"SBSOURCEWORLD3 ":extended?"SBSOURCEWORLD2 ":"SBSOURCEWORLD1 ")<<w.world_tick<<" "<<w.next_serial<<" "<<w.seed<<" "<<w.region_present<<" "<<w.signals.size()<<" "<<w.jobs.size()<<"\n";
 for(const auto& [key,n]:w.signals)out<<key<<" "<<n<<"\n";
 for(const auto& [id,j]:w.jobs){
  out<<id<<" "<<j.kind<<" "<<j.key<<" "<<j.start<<" "<<j.due<<" "<<j.need_tick<<" "<<j.produce_seed<<" "<<j.merchant<<" "<<j.price;
  for(double x:j.point)out<<" "<<motion_bits(x);
  out<<" "<<motion_bits(j.duty)<<" "<<motion_bits(j.fatigue)<<" "<<motion_bits(j.affinity)<<" "<<bool(j.cooperation_tick)<<" "<<j.cooperation_tick.value_or(0)
     <<" "<<std::quoted(j.action)<<" "<<std::quoted(j.place)<<" "<<std::quoted(j.recipe_or_policy)<<" "<<std::quoted(j.input)<<" "<<std::quoted(j.expected)
     <<" "<<std::quoted(j.last_key)<<" "<<std::quoted(j.last_action)<<" "<<std::quoted(j.last_reason)<<" "<<j.last_tick<<" "<<j.last_ok<<" "<<j.backoff;
  if(extended)out<<" "<<j.remaining<<" "<<j.paused_at<<" "<<j.resumed;
  if(travel){
   out<<" "<<motion_bits(j.route_length)<<" "<<j.route.size();
   for(const auto& p:j.route)for(double x:p)out<<" "<<motion_bits(x);
  }
  if(offer){
   out<<" "<<bool(j.offer_update);
   if(j.offer_update){out<<" ";write_source_offer_command(out,*j.offer_update);}
  }
  if(roster){
   out<<" "<<j.default_dialogue<<" "<<j.extra_needs.size();
   for(const auto& [name,value]:j.extra_needs)out<<" "<<name<<" "<<motion_bits(value);
  }
  if(joint)out<<" "<<j.peer_worker<<" "<<std::quoted(j.peer_job)<<" "<<j.cooperation_peer;
  out<<"\n";
 }
}
bool Session::read_source_scheduler(std::istream& in,unsigned format){
 const bool extended=format>=2,travel=format>=3,offer=format>=4,roster=format>=5,joint=format>=6;
 if(source_scheduler_)return false;
 SourceScheduler w;size_t n,m;unsigned region;
 if(!(in>>w.world_tick>>w.next_serial>>w.seed>>region>>n>>m)||region>1||n>2||m>256)return false;
 w.region_present=region!=0;
 for(size_t i=0;i<n;++i){std::string key;unsigned value;if(!(in>>key>>value)||!w.signals.emplace(key,value).second)return false;}
 for(size_t i=0;i<m;++i){
  SourceNpcJob j;unsigned cooperation,ok;uint64_t at,duty,fatigue,affinity;
  if(!(in>>j.actor>>j.kind>>j.key>>j.start>>j.due>>j.need_tick>>j.produce_seed>>j.merchant>>j.price))return false;
  for(auto& x:j.point){uint64_t bits;if(!(in>>bits))return false;x=motion_value(bits);}
  if(!(in>>duty>>fatigue>>affinity>>cooperation>>at>>std::quoted(j.action)>>std::quoted(j.place)>>std::quoted(j.recipe_or_policy)>>std::quoted(j.input)>>std::quoted(j.expected)
       >>std::quoted(j.last_key)>>std::quoted(j.last_action)>>std::quoted(j.last_reason)>>j.last_tick>>ok>>j.backoff)||cooperation>1||ok>1||(!cooperation&&at))return false;
  j.duty=motion_value(duty);j.fatigue=motion_value(fatigue);j.affinity=motion_value(affinity);if(cooperation)j.cooperation_tick=at;j.last_ok=ok!=0;
  if(extended){unsigned resumed;if(!(in>>j.remaining>>j.paused_at>>resumed)||resumed>1)return false;j.resumed=resumed!=0;}
  if(travel){
   uint64_t bits;size_t size;if(!(in>>bits>>size)||size>4097)return false;
   j.route_length=motion_value(bits);j.route.resize(size);
   for(auto& p:j.route)for(auto& x:p){if(!(in>>bits))return false;x=motion_value(bits);}
  }
  if(offer){
   unsigned present;if(!(in>>present)||present>1)return false;
   if(present){SourceOfferCommand q;if(!read_source_offer_command(in,q))return false;j.offer_update=std::move(q);}
  }
  if(roster){
   unsigned dialogue;size_t n;if(!(in>>dialogue>>n)||dialogue>1||n>3)return false;
   j.default_dialogue=dialogue!=0;
   for(size_t i=0;i<n;++i){std::string name;uint64_t bits;if(!(in>>name>>bits)||!j.extra_needs.emplace(name,motion_value(bits)).second)return false;}
  }
  if(joint&&!(in>>j.peer_worker>>std::quoted(j.peer_job)>>j.cooperation_peer))return false;
  const auto id=j.actor;if(!w.jobs.emplace(id,std::move(j)).second)return false;
 }
 source_scheduler_=std::move(w);return true;
}
bool Session::import_source_profile_and_weapons_json(const std::string& data){
    const auto old_vitals=vitals_;auto old_movement=movement_;
    if(!import_source_profile_json(data))return false;
    if(import_source_weapons_json(data))return true;
    vitals_=old_vitals;movement_=std::move(old_movement);return false;
}
bool Session::restore(const std::string& data,std::uint64_t max_tick,Revision max_revision) {
    if(data.size()>max_save_bytes)return false;
    std::istringstream in(data);in.imbue(std::locale::classic());
    std::string version,content;
    std::uint64_t seed,secret,tick,revision,next;
    if(!(in>>version>>content>>seed>>secret>>tick>>revision>>next)||tick>max_tick||revision>max_revision)return false;
    // Decode old region saves against their original ledger and entity
    // layout first. Only a canonical save may acquire the new actor.
    const bool upgrade=!scene_.region_without_encounter.empty()&&
        (content==scene_.region_without_encounter||content==scene_.previous_content);
    Scene layout=scene_;
    if(upgrade){
        if(next!=encounter_actor)return false; // do not overwrite a dynamic entity
        layout.content=scene_.region_without_encounter;
        layout.encounter={};layout.economy.reward_owner=0;layout.economy.item_count=6;
    }
    const bool economy_save=version=="SBSAVE6"||version=="SBSAVE7"||version=="SBSAVE8";
    if((version!="SBSAVE1"&&version!="SBSAVE2"&&version!="SBSAVE3"&&version!="SBSAVE4"&&version!="SBSAVE5"&&!economy_save)||(layout.economy.persistent()!=economy_save)||(layout.full_region!=(version=="SBSAVE7"||version=="SBSAVE8"))||(layout.outer_region!=(version=="SBSAVE8"))||(content!=layout.content&&(layout.previous_content.empty()||content!=layout.previous_content)&&(layout.live_pose_legacy.empty()||content!=layout.live_pose_legacy)&&(layout.live_pose_previous.empty()||content!=layout.live_pose_previous))||next<4||next>4097)return false;
    const auto xz=scene_.horizontal_limit_mm();
    Session candidate(std::move(layout),seed,secret);
    candidate.tick_=tick;candidate.revision_=revision;candidate.next_id_=next;
    std::size_t n=0;if(!(in>>n)||n>4096||n>revision)return false;
    Id previous=0;Revision maximum=0;
    for(std::size_t i=0;i<n;++i) {
        Entity e;
        if(!(in>>e.id>>e.revision>>e.owner>>e.definition>>e.region>>e.x>>e.y>>e.z>>e.alive)||
           e.id<=previous||e.id>=next||!e.revision||e.revision>revision||e.region!=1||
           e.x < -xz||e.x>xz||e.z < -xz||e.z>xz||
           e.y< -position_limit||e.y>position_limit||e.id==smithy_id||
           (e.id==player_id?(e.definition!=1||e.owner!=player_id||!e.alive):
            candidate.scene_.encounter.definition(e.id)?(e.definition!=5||e.owner!=0):(e.definition!=3||e.owner!=0)))return false;
        previous=e.id;if(e.revision>maximum)maximum=e.revision;candidate.entities_.put(e);
    }
    if(maximum!=revision)return false;
    for(Id i=4;i<next;++i)if(!candidate.entities_.rows().count(i))return false;
    if(!(in>>n)||n>4096*16)return false;
    for(std::size_t i=0;i<n;++i) {
        Id id;std::uint32_t domain;std::uint64_t count;
        if(!(in>>id>>domain>>count)||!candidate.entities_.rows().count(id)||domain<1||domain>16||!count||
           !candidate.counters_.emplace(std::make_pair(id,domain),count).second)return false;
    }
    // Canonical text encoding, no trailing data or noncanonical integer forms.
    auto p=candidate.find(player_id);
    if(!p)return false;
    auto& m=candidate.movement_;m.continuous.reset();
    if(version=="SBSAVE1"){
        // Prototype v1 did not persist momentum. Preserve its committed
        // position and restart from rest; never invent lost history.
        m.x=std::int64_t(p->x)*1000;m.y=std::int64_t(p->y)*1000;m.z=std::int64_t(p->z)*1000;
        if(version1(content,seed,secret,tick,revision,next,candidate.changes(0),candidate.counters_)!=data)return false;
    }else{
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;const auto pos=in.tellg();std::string tag;
            if(!(in>>tag))return false;
            if(tag=="SBPROFILE1"){
                if(!candidate.vitals_.read_profile(in,m))return false;
            }else{in.clear();in.seekg(pos);if(!in)return false;}
        }
        if(economy_save){
            in>>std::ws;auto pos=in.tellg();std::string tag;
            if(!(in>>tag))return false;
            if(tag=="SBSOURCEACTORS1"){
                size_t count;if(!candidate.scene_.economy.enabled()||!(in>>count)||!count||count>256)return false;
                for(size_t i=0;i<count;++i){
                    Id id;unsigned seed;
                    if(!(in>>id>>seed))return false;
                    auto t=std::find_if(candidate.scene_.targets.begin(),candidate.scene_.targets.end(),[&](const auto& t){return t.id==id&&t.kind==4&&t.identity!="starter-smith-01";});
                    if(t==candidate.scene_.targets.end()||seed!=source_starter_seed_capital(t->identity)||!candidate.ledger_.add_source_actor(id,seed))return false;
                }
                in>>std::ws;pos=in.tellg();if(!(in>>tag))return false;
            }
            if(tag=="SBSMITH1"||tag=="SBSMITH2"||tag=="SBSMITH3"){
                Id smith;if(!(in>>smith)||!candidate.scene_.economy.enabled())return false;
                bool found=false;
                for(const auto& t:candidate.scene_.targets)if(t.id==smith&&t.identity=="starter-smith-01")found=true;
                if(!found||!candidate.ledger_.read_smith(in,smith,tag=="SBSMITH3")||!(in>>tag)||
                   (tag!="SBWEAPONS1"&&tag!="SBWEAPONS2"))return false;
            }
            if(tag=="SBWEAPONS1"||tag=="SBWEAPONS2"){
                if(!candidate.ledger_.read_weapons(in,tag=="SBWEAPONS2"))return false;
                in>>std::ws;const auto after=in.tellg();
                if(!(in>>tag))return false;
                if(tag=="SBWEAPONIDS1"){
                    if(!candidate.ledger_.read_source_weapon_ids(in))return false;
                }else{in.clear();in.seekg(after);if(!in)return false;}
                in>>std::ws;const auto after_ids=in.tellg();
                if(!(in>>tag))return false;
                if(tag=="SBRESCLOCK1"){
                    if(!candidate.ledger_.read_source_reservation_clocks(in))return false;
                }else{in.clear();in.seekg(after_ids);if(!in)return false;}
            }
            else{in.clear();in.seekg(pos);if(!in)return false;}
            in>>std::ws;const auto quarantine_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBSOURCEQUAR1"){
                if(!source_weapons::read_quarantine(in,candidate.ledger_))return false;
            }else{in.clear();in.seekg(quarantine_pos);if(!in)return false;}
            in>>std::ws;const auto lot_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBSOURCELOTS1"){
                if(!candidate.ledger_.read_source_lots(in))return false;
            }else{in.clear();in.seekg(lot_pos);if(!in)return false;}
            in>>std::ws;const auto durable_market_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBDURABLEMARKET1"){
                if(!candidate.ledger_.read_source_durable_market(in))return false;
            }else{in.clear();in.seekg(durable_market_pos);if(!in)return false;}
            in>>std::ws;const auto receipt_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBLOTRECEIPTS1"){
                if(!candidate.ledger_.read_source_lot_receipts(in))return false;
            }else{in.clear();in.seekg(receipt_pos);if(!in)return false;}
            in>>std::ws;const auto lock_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBLOTLOCKS1"){
                if(!candidate.ledger_.read_source_lot_reservations(in))return false;
            }else{in.clear();in.seekg(lock_pos);if(!in)return false;}
            in>>std::ws;const auto reserved_receipt_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBRESRECEIPTS1"){
                if(!candidate.ledger_.read_source_reserved_receipts(in))return false;
            }else{in.clear();in.seekg(reserved_receipt_pos);if(!in)return false;}
            in>>std::ws;const auto production_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBPRODHIST1"){
                if(!candidate.ledger_.read_source_production_history(in))return false;
            }else{in.clear();in.seekg(production_pos);if(!in)return false;}
            in>>std::ws;const auto offer_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBOFFERHIST1"){
                if(!candidate.ledger_.read_source_offer_history(in))return false;
            }else{in.clear();in.seekg(offer_pos);if(!in)return false;}
            in>>std::ws;const auto receipt_order_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBRECEIPTORDER1"||tag=="SBRECEIPTORDER2"){
                if(!candidate.ledger_.read_source_receipt_order(in,tag=="SBRECEIPTORDER2"))return false;
            }else{in.clear();in.seekg(receipt_order_pos);if(!in)return false;}
            in>>std::ws;const auto clock_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBSOURCECLOCK1"){
                SourceWorldClock c;
                if(!(in>>c.origin>>c.phase)||c.origin>9007199254740991ULL||c.phase>=tick_hz||
                   tick/tick_hz+(tick%tick_hz+c.phase)/tick_hz>9007199254740991ULL-c.origin)return false;
                candidate.source_clock_=c;
            }else{in.clear();in.seekg(clock_pos);if(!in)return false;}
            in>>std::ws;const auto acquired_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBACQUIRED1"||tag=="SBACQUIRED2"){
                size_t n;if(!(in>>n)||n>4096||(tag=="SBACQUIRED1"?!n:n!=0))return false;
                candidate.source_acquisition_tracking_=true;
                for(size_t i=0;i<n;++i){
                    std::string id;uint64_t stamp;
                    if(!(in>>id>>stamp)||!valid_source_item_id(id)||stamp>9007199254740991ULL||
                       !candidate.source_acquired_.emplace(id,stamp).second)return false;
                }
            }else{in.clear();in.seekg(acquired_pos);if(!in)return false;}
            in>>std::ws;const auto scheduler_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBSOURCEWORLD1"||tag=="SBSOURCEWORLD2"||tag=="SBSOURCEWORLD3"||tag=="SBSOURCEWORLD4"||tag=="SBSOURCEWORLD5"||tag=="SBSOURCEWORLD6"){
                if(!candidate.read_source_scheduler(in,unsigned(tag.back()-'0')))return false;
            }else{in.clear();in.seekg(scheduler_pos);if(!in)return false;}
        }
        if(!(in>>m.x>>m.y>>m.z>>m.vx>>m.vy>>m.vz>>m.stamina>>m.wait>>m.ground>>m.exhausted)||
           !valid_locomotion(m,candidate.scene_.encounter.enabled(),xz)||m.position_mm()!=std::array<std::int32_t,3>{p->x,p->y,p->z})return false;
        if((version=="SBSAVE3"||version=="SBSAVE4"||(version=="SBSAVE5"||economy_save))&&!(in>>m.swimming))return false;
        auto& a=m.mantle;
        if((version=="SBSAVE4"||(version=="SBSAVE5"||economy_save))&&!(in>>m.sliding>>a.source>>a.elapsed>>a.x>>a.y>>a.z>>a.ax>>a.az>>a.tx>>a.ty>>a.tz))return false;
        auto& c=m.climb;
        if((version=="SBSAVE5"||economy_save)&&!(in>>m.grab>>m.climb_drain>>c.source>>c.face>>c.elapsed>>c.ticks>>c.lead>>c.boost>>c.x>>c.y>>c.z>>c.tx>>c.ty>>c.tz))return false;
        if(!valid_locomotion(m,candidate.scene_.encounter.enabled(),xz))return false;
        // Read the optional continuous state without consuming legacy tags.
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;
                if(!(in>>tag))return false;
                if(tag=="SBMOTION1"){
                    std::array<double,6> state{};
                    for(double& value:state){std::uint64_t bits;if(!(in>>bits))return false;value=motion_value(bits);}
                    m.continuous=state;
                    if(!valid_continuous(scene_,m))return false;
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBTRAVERSE1"){
                    bool action=false;if(!(in>>m.auto_retry>>m.auto_suppressed>>action)||m.auto_retry>8)return false;
                    if(action){
                        MeshTraversal a;
                        if(!(in>>a.kind>>a.feature>>a.moving>>a.steep_side>>a.lift_first>>a.boost))return false;
                        auto read=[&](double& x){std::uint64_t b;if(!(in>>b))return false;x=motion_value(b);return true;};
                        for(auto* x:{&a.x,&a.z,&a.nx,&a.nz,&a.along,&a.tilt,&a.old_tilt,&a.over,&a.duration})if(!read(*x))return false;
                        for(auto* p:{&a.from,&a.to})for(double& x:*p)if(!read(x))return false;
                        for(auto* set:{&a.holds,&a.previous})for(auto& h:*set){if(!(in>>h.feature))return false;for(auto* p:{&h.point,&h.normal})for(double& x:*p)if(!read(x))return false;}
                        m.mesh_action=a;
                    }
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBPLAN1"){
                    if(!m.mesh_action)return false;
                    auto& a=*m.mesh_action;bool approach=false,via=false;std::size_t n=0;
                    if(!(in>>approach>>via>>a.pull>>n)||n>candidate.scene_.boxes.size()+candidate.scene_.highland_primitives.size()||(!approach&&!via&&!a.pull&&!n))return false;
                    auto read=[&](double& x){std::uint64_t b;if(!(in>>b))return false;x=motion_value(b);return true;};
                    if(approach){Point3 p;for(double& x:p)if(!read(x))return false;a.approach=p;}
                    if(via){Point3 p;for(double& x:p)if(!read(x))return false;a.entry_via=p;}
                    for(std::size_t i=0;i<n;++i){LowerFace f;if(!(in>>f.feature))return false;for(auto* x:{&f.x,&f.z,&f.nx,&f.nz})if(!read(*x))return false;a.lower.push_back(f);}
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        // Independent look-ahead: SBPLAN1 is allowed to be the last row.
        // Do not require a later tag in a pristine non-combat session.
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBLATERAL1"){
                    if(!(in>>m.lateral_dir>>m.lateral_x>>m.lateral_z)||!m.lateral_dir)return false;
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        if(!valid_mesh_traversal(scene_,m)||(!m.mesh_action&&(!valid_mantle(scene_,m)||!valid_climb(scene_,m))))return false;
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBSEARCH1"){
                    unsigned cached=0;
                    if(!(in>>m.search.pending>>m.search.failed_until>>cached)||cached>traversal_search::memo_limit)return false;
                    m.search.key.resize(10);
                    for(double& x:m.search.key){std::uint64_t bits;if(!(in>>bits))return false;x=motion_value(bits);}
                    if(!restore_traversal_search(scene_,m,tick,cached))return false;
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        // Optional canonical extension before the economy ledger. Legacy
        // saves without a resource section retain their exact encoding.
        if(version=="SBSAVE5"||economy_save){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;
                if(!(in>>tag))return false;
                if(tag=="SBDODGE1"){
                    if(!candidate.scene_.encounter.enabled()||!candidate.dodge_.read(in))return false;
                    const auto after=in.tellg();if(!(in>>tag))return false;
                    if(tag!="SBVITAL1"){in.clear();in.seekg(after);tag.clear();}
                }
                if(tag=="SBVITAL1"){if(!candidate.vitals_.read(in))return false;}
                else if(!tag.empty()){in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        if(!valid_locomotion(m,candidate.dodge_.active(),xz)||(!candidate.vitals_.alive()&&!candidate.dodge_.pristine())||
           (candidate.dodge_.active()&&(!m.ground||m.swimming||m.sliding||m.mantle.source||m.climb.source)))return false;
        if(candidate.scene_.encounter.enabled()){
            const auto& d=candidate.scene_.encounter;
            if(next<d.roster_end()||!candidate.encounter_.read(in,d,tick,{unsigned(m.stamina_max/resource_unit),unsigned(candidate.vitals_.max_mana()/resource_unit),unsigned(candidate.vitals_.max_mana()/resource_unit),candidate.vitals_.profile().physical_control}))return false;
            if(!d.pose_contact.empty()){
                in>>std::ws;const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBPOSEHEADING1"){
                    auto& s=candidate.encounter_;
                    if(!(in>>s.pose_heading_x>>s.pose_heading_z)||!s.has_pose_heading()||!s.valid(d,tick))return false;
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
            if(!d.pose_root.empty()&&d.others.empty()){
                in>>std::ws;const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBPOSEGAIT1"){
                    auto& s=candidate.encounter_;s.gait.emplace();bool entry=false;
                    if(!s.gait->read(in,tick)||!(in>>entry))return false;
                    if(entry){s.gait_entry.emplace();if(!s.gait_entry->read(in,tick))return false;}
                    if(!s.valid(d,tick))return false;
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
            if(!candidate.valid_cast_weapon()||(candidate.dodge_.active()&&candidate.encounter_.player_start))return false;
            candidate.cast_target_=candidate.encounter_.player_start?encounter_actor:0;
            if(!d.others.empty()){
                std::string tag;unsigned count;if(!(in>>tag>>candidate.cast_target_>>count)||tag!="SBROSTER1"||count!=d.others.size()||
                    (candidate.cast_target_&&!d.definition(candidate.cast_target_))||(!candidate.encounter_.player_start&&candidate.cast_target_))return false;
                for(Id id=encounter_actor+1;id<d.roster_end();++id){
                    Id saved;auto& s=candidate.encounter_others_.at(id);
                    if(!(in>>saved>>s.health>>s.enemy_start>>s.enemy_resolved>>s.enemy_ready>>s.collected)||saved!=id)return false;
                }
            }
            for(Id id=encounter_actor;id<d.roster_end();++id){
                const auto* enemy=candidate.encounter_enemy(id);const auto* s=candidate.enemy_state(id);
                if(!enemy||!s||!s->valid(*d.definition(id),tick)||enemy->alive!=(s->health>0)||enemy->x<d.minx||enemy->x>d.maxx||enemy->z<d.minz||enemy->z>d.maxz)return false;
            }
        }
        if(candidate.scene_.encounter.enabled()){
            in>>std::ws;const auto pos=in.tellg();std::string tag;
            if(!(in>>tag))return false;
            if(tag=="SBAIM1"||tag=="SBAIM2"||tag=="SBAIM3"||tag=="SBAIM4"){
                auto& a=candidate.aim_;const auto& c=candidate.encounter_;const auto& d=candidate.scene_.encounter;
                if(!a.read(in,tag=="SBAIM2",tag=="SBAIM3",tag=="SBAIM4")||!c.player_start||!c.config.count||a.stage>=c.plan.stages.size()||
                   (a.target&&!d.definition(a.target))||(!d.others.empty()&&a.target!=candidate.cast_target_))return false;
                const auto& stage=c.plan.stages[a.stage];
                if((a.ground_mark||a.ground_pending)!=(stage.fragment==thunder_fragment)||
                   ((a.ground_mark||a.ground_pending)&&(a.mark_x<d.minx||a.mark_x>d.maxx||a.mark_z<d.minz||a.mark_z>d.maxz)))return false;
                const auto elapsed=tick-(c.player_start-1);
                // Old SBAIM2 pre-cue saves already committed their mark;
                // retain them byte-for-byte rather than re-targeting on load.
                if(a.ground_pending&&(!stage.cue||elapsed>=stage.cue))return false;
                if(a.nova_ground&&(stage.fragment!=nova_fragment||a.nova_ground_ready!=(elapsed>stage.begin)))return false;
                if(c.plan.stages[a.stage].begin>elapsed||(a.stage+1<c.plan.stages.size()&&c.plan.stages[a.stage+1].begin<elapsed))return false;
                candidate.cast_target_=a.target;
                const auto after=in.tellg();if(!(in>>tag))return false;
                if(tag!="SBREACTION1"){in.clear();in.seekg(after);tag.clear();}
            }
            if(candidate.encounter_.player_start&&!candidate.aim_.active){
                if(!candidate.cast_target_)return false;
                for(const auto& s:candidate.encounter_.plan.stages)if(s.fragment!=1)return false;
            }
            if(tag=="SBREACTION1"){
                auto& r=candidate.reaction_;
                if(!r.read(in)||r.fatal()==candidate.vitals_.alive()||
                   (r.locked()&&(candidate.encounter_.player_start||candidate.dodge_.active())))return false;
            }else if(!tag.empty()){in.clear();in.seekg(pos);if(!in)return false;}
        }
        if(candidate.scene_.encounter.enabled()){
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string tag;if(!(in>>tag))return false;
                if(tag=="SBCYCLE1"||tag=="SBCYCLE2"){
                    if(!candidate.cycle_.read(in,candidate.ledger_.weapons().size(),tag=="SBCYCLE2"))return false;
                    // Bindings name existing durable weapons of a supported
                    // model; stored slots must suit that weapon type.
                    for(const auto& [record,b]:candidate.cycle_.bindings){
                        const auto* w=candidate.ledger_.weapon(record);
                        if(!w||w->owner!=player_id)return false;
                        const auto type=cycle_weapon_type(w->definition);
                        if(b.entry?candidate.cycle_.entries[b.entry-1].type!=type:!cycle_compatible(b.direct,type))return false;
                    }
                }else{in.clear();in.seekg(pos);if(!in)return false;}
            }
            // A cycle cast is the aimed paid plan of the slot that started it.
            const auto& y=candidate.cycle_;const auto& c=candidate.encounter_;
            if(y.casting&&(!c.player_start||!candidate.aim_.active||y.loaded!=c.weapon.record||
               !same_skill_config(c.config,cycle_slot_config(y.slots()[y.casting_index(c.released_mask)]))))return false;
        }
        if(economy_save&&!candidate.ledger_.read(in,candidate.scene_.economy,tick))return false;
        if(!candidate.validate_source_scheduler(false))return false;
        if(candidate.scene_.encounter.enabled()){
            const auto& ledger=candidate.ledger_;unsigned collected=0;
            for(Id id=encounter_actor;id<candidate.scene_.encounter.roster_end();++id){
                const auto& s=*candidate.enemy_state(id);
                if(ledger.balance(id)!=0||ledger.quantity(id,encounter_bone_item)!=(s.health||s.collected?0u:2u))return false;
                if(s.collected)collected+=2;
            }
            if(ledger.quantity(player_id,encounter_bone_item)!=collected)return false;
            for(const auto& [id,lot]:ledger.lots()){
                if(lot.item==encounter_bone_item){
                    if(lot.quality!=50||(lot.owner!=player_id&&!candidate.scene_.economy.reward_actor(lot.owner)))return false;
                }else if(!candidate.scene_.economy.enabled()||candidate.scene_.economy.reward_actor(lot.owner))return false;
            }
        }
        auto canonical=candidate.save();
        if(version!="SBSAVE5"&&!economy_save){canonical.resize(canonical.rfind('\n',canonical.size()-2)+1);canonical.replace(0,7,version);}
        if(version!="SBSAVE5"&&!economy_save&&version!="SBSAVE4"){canonical.resize(canonical.rfind('\n',canonical.size()-2)+1);canonical.replace(0,7,version);}
        if(version=="SBSAVE2")canonical.erase(canonical.size()-3,2);
        // A single explicit v5 predecessor is accepted after full canonical
        // state and traversal validation. New saves use the new identity.
        if(content!=candidate.scene_.content)canonical.replace(8,candidate.scene_.content.size(),content);
        if(canonical!=data)return false;
    }
    if(candidate.scene_.bounded&&!candidate.scene_.outer_region){
        const auto& t=candidate.scene_.terrain;const auto x=candidate.movement_.x,z=candidate.movement_.z;
        if(x<std::int64_t(t.x+348)*1000||z<std::int64_t(t.z+348)*1000||x>(std::int64_t(t.x)+std::int64_t(t.nx-1)*t.cell-348)*1000||z>(std::int64_t(t.z)+std::int64_t(t.nz-1)*t.cell-348)*1000)return false;
    }
    // Validate the entire historical canonical record first. A sampled
    // predecessor's already active action keeps its historical presentation
    // until recovery; only a subsequent admission uses the live evaluator.
    if(candidate.scene_.encounter.live_pose_model&&candidate.encounter_.enemy_start&&
       (content==candidate.scene_.previous_content||content==candidate.scene_.live_pose_legacy))candidate.encounter_.gait_entry.reset();
    if(upgrade){
        if(!candidate.ledger_.attach_region_rewards(scene_.economy))return false;
        candidate.scene_.content=scene_.content;
        candidate.scene_.economy=scene_.economy;
        candidate.scene_.encounter=scene_.encounter;
        candidate.initialize_encounter();
    }
    // Enforce the caller's contract on the fully migrated candidate too.
    if(candidate.tick_>max_tick||candidate.revision_>max_revision)return false;
    *this=std::move(candidate);return true;
}
}
