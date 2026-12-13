#include "game/application/session.hpp"
#include "game/persistence/source_profile_import.hpp"
#include "game/persistence/source_weapon_import.hpp"
#include <sstream>
#include <locale>
#include <cstring>
#include <limits>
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
    o<<prefix;vitals_.write_profile(o);ledger_.write_weapons(o);ledger_.write_source_quarantine(o);ledger_.write_source_lots(o);ledger_.write_source_lot_receipts(o);ledger_.write_source_lot_reservations(o);ledger_.write_source_reserved_receipts(o);ledger_.write_source_production_history(o);ledger_.write_source_receipt_order(o);
    if(source_clock_)o<<"SBSOURCECLOCK1 "<<source_clock_->origin<<" "<<source_clock_->phase<<"\n";
    if(!source_acquired_.empty()){
        o<<"SBACQUIRED1 "<<source_acquired_.size()<<"\n";
        for(const auto& [definition,stamp]:source_acquired_)o<<definition<<" "<<stamp<<"\n";
    }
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
        if(target.kind==4&&ledger_.has_wallet(target.id))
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
    const bool accepted=s.smith?next.import_smith_weapons(s.weapons,s.serial,s.balance,s.smith,s.smith_balance,s.offers):
        next.import_player_weapons(s.weapons,s.serial,(s.lot_receipts.empty()&&s.reserved_receipts.empty())?s.balance:scene_.economy.player_silver);
    if(!accepted)return false;
    if(s.lot_mode){
        if(!next.import_source_lots(scene_.economy,s.lots,s.wallets,std::move(s.identities),s.source_serial,s.storage,s.stock,s.lot_offers,s.lot_receipts,s.reserved_receipts,s.receipt_order))return false;
    }else if(s.source_serial&&!next.set_source_weapon_identities(std::move(s.identities),s.source_serial))return false;
    if((s.pruned||!s.production_summary.empty()||!s.production_receipts.empty())&&
       !next.import_source_production_history(scene_.economy,s.pruned,std::move(s.production_summary),std::move(s.production_receipts)))return false;
    for(auto& r:s.reservations)if(!next.import_source_reservation(r.actor,r.key,r.ids,std::move(r.clock)))return false;
    for(auto& r:s.lot_reservations)if(!next.import_source_lot_reservation(std::move(r)))return false;
    if((s.quarantine_flags||!s.quarantine.empty())&&!next.set_source_quarantine(s.quarantine_flags,std::move(s.quarantine)))return false;
    // Refuse an import that cannot be represented within the existing save cap.
    auto prior=std::move(ledger_);auto prior_clock=source_clock_;auto prior_acquired=std::move(source_acquired_);
    ledger_=std::move(next);source_clock_=clock;source_acquired_=std::move(acquired);
    if(save().size()>max_save_bytes){
        ledger_=std::move(prior);source_clock_=prior_clock;source_acquired_=std::move(prior_acquired);return false;
    }
    return true;
}
bool Session::import_source_profile_and_weapons_json(const std::string& data){
    const auto old_vitals=vitals_;auto old_movement=movement_;
    if(!import_source_profile_json(data))return false;
    if(import_source_weapons_json(data))return true;
    vitals_=old_vitals;movement_=std::move(old_movement);return false;
}
bool Session::restore(const std::string& data) {
    if(data.size()>max_save_bytes)return false;
    std::istringstream in(data);in.imbue(std::locale::classic());
    std::string version,content;
    std::uint64_t seed,secret,tick,revision,next;
    if(!(in>>version>>content>>seed>>secret>>tick>>revision>>next))return false;
    const bool economy_save=version=="SBSAVE6"||version=="SBSAVE7"||version=="SBSAVE8";
    if((version!="SBSAVE1"&&version!="SBSAVE2"&&version!="SBSAVE3"&&version!="SBSAVE4"&&version!="SBSAVE5"&&!economy_save)||(scene_.economy.persistent()!=economy_save)||(scene_.full_region!=(version=="SBSAVE7"||version=="SBSAVE8"))||(scene_.outer_region!=(version=="SBSAVE8"))||(content!=scene_.content&&(scene_.previous_content.empty()||content!=scene_.previous_content))||next<4||next>4097)return false;
    const auto xz=scene_.horizontal_limit_mm();
    Session candidate(scene_,seed,secret);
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
            scene_.encounter.definition(e.id)?(e.definition!=5||e.owner!=0):(e.definition!=3||e.owner!=0)))return false;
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
            in>>std::ws;const auto pos=in.tellg();std::string tag;
            if(!(in>>tag))return false;
            if(tag=="SBSMITH1"||tag=="SBSMITH2"){
                Id smith;if(!(in>>smith)||!scene_.economy.enabled())return false;
                bool found=false;
                for(const auto& t:scene_.targets)if(t.id==smith&&t.identity=="starter-smith-01")found=true;
                if(!found||!candidate.ledger_.read_smith(in,smith)||!(in>>tag)||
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
            in>>std::ws;const auto receipt_order_pos=in.tellg();
            if(!(in>>tag))return false;
            if(tag=="SBRECEIPTORDER1"){
                if(!candidate.ledger_.read_source_receipt_order(in))return false;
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
            if(tag=="SBACQUIRED1"){
                size_t n;if(!(in>>n)||!n||n>4096)return false;
                for(size_t i=0;i<n;++i){
                    std::string id;uint64_t stamp;
                    if(!(in>>id>>stamp)||!valid_source_item_id(id)||stamp>9007199254740991ULL||
                       !candidate.source_acquired_.emplace(id,stamp).second)return false;
                }
            }else{in.clear();in.seekg(acquired_pos);if(!in)return false;}
        }
        if(!(in>>m.x>>m.y>>m.z>>m.vx>>m.vy>>m.vz>>m.stamina>>m.wait>>m.ground>>m.exhausted)||
           !valid_locomotion(m,scene_.encounter.enabled(),xz)||millimetres(m.x)!=p->x||millimetres(m.y)!=p->y||millimetres(m.z)!=p->z)return false;
        if((version=="SBSAVE3"||version=="SBSAVE4"||(version=="SBSAVE5"||economy_save))&&!(in>>m.swimming))return false;
        auto& a=m.mantle;
        if((version=="SBSAVE4"||(version=="SBSAVE5"||economy_save))&&!(in>>m.sliding>>a.source>>a.elapsed>>a.x>>a.y>>a.z>>a.ax>>a.az>>a.tx>>a.ty>>a.tz))return false;
        auto& c=m.climb;
        if((version=="SBSAVE5"||economy_save)&&!(in>>m.grab>>m.climb_drain>>c.source>>c.face>>c.elapsed>>c.ticks>>c.lead>>c.boost>>c.x>>c.y>>c.z>>c.tx>>c.ty>>c.tz))return false;
        if(!valid_locomotion(m,scene_.encounter.enabled(),xz))return false;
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
                    if(!(in>>approach>>via>>a.pull>>n)||n>scene_.boxes.size()+scene_.highland_primitives.size()||(!approach&&!via&&!a.pull&&!n))return false;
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
                    if(!scene_.encounter.enabled()||!candidate.dodge_.read(in))return false;
                    const auto after=in.tellg();if(!(in>>tag))return false;
                    if(tag!="SBVITAL1"){in.clear();in.seekg(after);tag.clear();}
                }
                if(tag=="SBVITAL1"){if(!candidate.vitals_.read(in))return false;}
                else if(!tag.empty()){in.clear();in.seekg(pos);if(!in)return false;}
            }
        }
        if(!valid_locomotion(m,candidate.dodge_.active(),xz)||(!candidate.vitals_.alive()&&!candidate.dodge_.pristine())||
           (candidate.dodge_.active()&&(!m.ground||m.swimming||m.sliding||m.mantle.source||m.climb.source)))return false;
        if(scene_.encounter.enabled()){
            const auto& d=scene_.encounter;
            if(next<d.roster_end()||!candidate.encounter_.read(in,d,tick,{unsigned(m.stamina_max/resource_unit),unsigned(candidate.vitals_.max_mana()/resource_unit),unsigned(candidate.vitals_.max_mana()/resource_unit),candidate.vitals_.profile().physical_control}))return false;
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
        if(scene_.encounter.enabled()){
            in>>std::ws;const auto pos=in.tellg();std::string tag;
            if(!(in>>tag))return false;
            if(tag=="SBAIM1"||tag=="SBAIM2"){
                auto& a=candidate.aim_;const auto& c=candidate.encounter_;const auto& d=scene_.encounter;
                if(!a.read(in,tag=="SBAIM2")||!c.player_start||!c.config.count||a.stage>=c.plan.stages.size()||
                   (a.target&&!d.definition(a.target))||(!d.others.empty()&&a.target!=candidate.cast_target_))return false;
                if(a.ground_mark!=(c.plan.stages[a.stage].fragment==thunder_fragment)||
                   (a.ground_mark&&(a.mark_x<d.minx||a.mark_x>d.maxx||a.mark_z<d.minz||a.mark_z>d.maxz)))return false;
                const auto elapsed=tick-(c.player_start-1);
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
        if(scene_.encounter.enabled()){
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
        if(economy_save&&!candidate.ledger_.read(in,scene_.economy,tick))return false;
        if(scene_.encounter.enabled()){
            const auto& ledger=candidate.ledger_;unsigned collected=0;
            for(Id id=encounter_actor;id<scene_.encounter.roster_end();++id){
                const auto& s=*candidate.enemy_state(id);
                if(ledger.quantity(id,encounter_bone_item)!=(s.health||s.collected?0u:2u))return false;
                if(s.collected)collected+=2;
            }
            if(ledger.quantity(player_id,encounter_bone_item)!=collected)return false;
            for(const auto& [id,lot]:ledger.lots())if(lot.item!=encounter_bone_item||lot.quality!=50)return false;
        }
        auto canonical=candidate.save();
        if(version!="SBSAVE5"&&!economy_save){canonical.resize(canonical.rfind('\n',canonical.size()-2)+1);canonical.replace(0,7,version);}
        if(version!="SBSAVE5"&&!economy_save&&version!="SBSAVE4"){canonical.resize(canonical.rfind('\n',canonical.size()-2)+1);canonical.replace(0,7,version);}
        if(version=="SBSAVE2")canonical.erase(canonical.size()-3,2);
        // A single explicit v5 predecessor is accepted after full canonical
        // state and traversal validation. New saves use the new identity.
        if(content!=scene_.content)canonical.replace(8,scene_.content.size(),content);
        if(canonical!=data)return false;
    }
    if(scene_.bounded&&!scene_.outer_region){
        const auto& t=scene_.terrain;const auto x=candidate.movement_.x,z=candidate.movement_.z;
        if(x<std::int64_t(t.x+348)*1000||z<std::int64_t(t.z+348)*1000||x>(std::int64_t(t.x)+std::int64_t(t.nx-1)*t.cell-348)*1000||z>(std::int64_t(t.z)+std::int64_t(t.nz-1)*t.cell-348)*1000)return false;
    }
    *this=std::move(candidate);return true;
}
}
