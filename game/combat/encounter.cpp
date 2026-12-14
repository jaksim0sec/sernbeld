#include <limits>
#include "game/application/session.hpp"
#include "game/combat/numbers.hpp"
#include "game/combat/contact.hpp"
#include "game/character/camera.hpp"
#include "game/world/surfaces.hpp"
#include "game/world/world_collision.hpp"
#include <algorithm>
#include <cmath>
#include <istream>
#include <ostream>
namespace sb {
namespace {
Point3 point(const Entity& e,double height=0){return {e.x/1000.,e.y/1000.+height,e.z/1000.};}
double horizontal(const Entity& a,const Entity& b){return std::hypot(double(a.x)-b.x,double(a.z)-b.z);}
bool visible(const Scene& s,Point3 a,Point3 b){
    Point3 d{b[0]-a[0],b[1]-a[1],b[2]-a[2]};
    const double length=std::hypot(std::hypot(d[0],d[1]),d[2]);
    if(length<.025)return true;
    for(auto& v:d)v/=length;
    return camera_ray(s,a,d,length)>=length-.025;
}
bool in_melee(const Scene& s,const Entity& player,const Entity& enemy,int range,int height){
    return horizontal(player,enemy)<=range&&std::abs(player.y-enemy.y)<=1000&&
           visible(s,point(player,1.25),point(enemy,height/2000.));
}
CombatBody preview_body(const Entity& e,double height,double radius){return {e.id,point(e),height,radius};}
double live_yaw(const EncounterEnemyState& s){
    if(s.enemy_start&&s.has_pose_heading())return std::atan2(double(s.pose_heading_x),double(s.pose_heading_z));
    return s.gait?EncounterGait::value(s.gait->yaw):-EncounterGait::pi/2;
}
std::optional<EncounterRigidPose> live_pose(const Scene& scene,const EncounterEnemyState& s,const Entity& e,std::uint64_t elapsed){
    if(!scene.encounter.live_pose_model||!e.alive)return {};
    const auto& model=*scene.encounter.live_pose_model;
    if(!s.enemy_start)return encounter_stance_pose(model,s.gait.value_or(EncounterGait{}));
    if(!s.gait||!s.gait_entry)return {}; // historical active save: no invented admission
    const auto entry=encounter_stance_pose(model,*s.gait_entry);
    return encounter_action_pose(model,*s.gait,entry,unsigned(elapsed),point(e),live_yaw(s),
        [&scene](double x,double z){return terrain_at(scene,x,z).height;},true);
}
CombatRay scene_ray(const Scene& s){return [&s](CombatPoint origin,CombatPoint direction,double length){return camera_ray(s,origin,direction,length);};}
Id thrust_contact(const Scene& scene,const Entity& player,const Entity& enemy,int reach_mm,const std::vector<CombatBody>& bodies){
    // Original player eye-height minus .18; all registered living hostile bodies.
    const auto origin=point(player,1.32);
    const CombatPoint intent{(enemy.x-player.x)/1000.,0,(enemy.z-player.z)/1000.};
    const auto reach=reach_mm/1000.;
    const auto target=select_combat_target(bodies,origin,intent,reach+3.2,75,2,enemy.id);
    if(!target)return false;
    auto direction=CombatPoint{target->point[0]-origin[0],target->point[1]-origin[1],target->point[2]-origin[2]};
    const auto n=std::hypot(std::hypot(direction[0],direction[1]),direction[2]);if(n<1e-6)return false;
    const auto ray=scene_ray(scene);auto unit=direction;for(auto& v:unit)v/=n;
    if(ray(origin,unit,n)<n-.04-target->radius)return false;
    CombatPoint to=origin;for(unsigned i=0;i<3;++i)to[i]+=unit[i]*reach;
    const auto hits=segment_contacts(origin,to,.12,bodies,ray);
    return hits.empty()?0:hits.front().id;
}
bool slash_contact(const Scene& scene,const Entity& player,const Entity& enemy,const EncounterActorDefinition& def,const EncounterEnemyState& state,std::uint64_t elapsed,const Entity& previous_enemy,const EncounterEnemyState& previous_state){
    // Source authored fallback area policy, not the eventual sampled blade
    // sweep. Player hurtbox uses the canonical locomotion body dimensions.
    const std::vector<CombatBody> bodies{preview_body(player,1.72,.35)};
    const CombatPoint direction{(player.x-enemy.x)/1000.,0,(player.z-enemy.z)/1000.};
    const auto& samples=scene.encounter.pose_contact;
    if(!samples.empty()){
        if(!elapsed||elapsed>=samples.size())return false;
        const double low=std::max(0.,9.-double(elapsed-1)),high=std::min(1.,21.6-double(elapsed-1));
        const CombatPoint committed=state.has_pose_heading()?CombatPoint{double(state.pose_heading_x),0,double(state.pose_heading_z)}:direction;
        auto current=point(enemy),previous=point(previous_enemy);
        auto first=samples[elapsed-1],second=samples[elapsed];
        const auto live=live_pose(scene,state,enemy,elapsed),prior=live_pose(scene,previous_state,previous_enemy,elapsed-1);
        if(live&&prior){
            for(unsigned i=0;i<2;++i)for(unsigned j=0;j<3;++j){first[i*3+j]=std::lround(prior->attachment[i][j]*1e6);second[i*3+j]=std::lround(live->attachment[i][j]*1e6);}
        }else{
            current[1]+=encounter_pose_support(scene,current,committed,elapsed);
            previous[1]+=encounter_pose_support(scene,previous,committed,elapsed-1);
        }
        const auto hits=sampled_pose_contacts(first,second,current,committed,low,high,bodies,scene_ray(scene),previous);
        return !hits.empty()&&hits.front().id==player.id;
    }
    const auto hits=area_contacts(point(enemy,.85),def.range/1000.,1.1,bodies,scene_ray(scene),direction,.4);
    return !hits.empty()&&hits.front().id==player.id;
}
// Consume each authored root request once, even if blocked, as in source
// stepAction. The saved entity position and elapsed tick are sufficient
// to resume; never replay cumulative displacement after loading.
Entity apply_pose_root(const Scene& scene,const Entity& enemy,const Entity& player,const EncounterActorDefinition& def,const EncounterEnemyState& state,std::uint64_t elapsed){
    const auto& track=scene.encounter.pose_root;
    if(!elapsed||elapsed>=track.size()||!state.has_pose_heading())return enemy;
    const double hx=state.pose_heading_x,hz=state.pose_heading_z,n=std::hypot(hx,hz);
    const auto rotate=[&](const auto& row){return std::array<std::int32_t,2>{std::int32_t(std::lround((row[0]*hz+row[1]*hx)/(n*1000))),std::int32_t(std::lround((-row[0]*hx+row[1]*hz)/(n*1000)))};};
    const auto a=rotate(track[elapsed-1]),b=rotate(track[elapsed]);Entity next=enemy;
    next.x+=b[0]-a[0];next.z+=b[1]-a[1];
    if(next.x==enemy.x&&next.z==enemy.z)return enemy;
    const auto& d=scene.encounter;
    if(next.x<d.minx||next.x>d.maxx||next.z<d.minz||next.z>d.maxz)return enemy;
    const auto h=terrain_at(scene,next.x/1000.,next.z/1000.);
    if(!std::isfinite(h.height)||std::abs(h.height-enemy.y/1000.)>.28)return enemy;
    next.y=std::lround(h.height*1000);
    const double limit=def.radius+350+140;
    if(std::abs(player.y-next.y)<800&&horizontal(player,next)<std::min(limit,horizontal(player,enemy)))return enemy;
    const double x=enemy.x/1000.,z=enemy.z/1000.,y=enemy.y/1000.,dx=(next.x-enemy.x)/1000.,dz=(next.z-enemy.z)/1000.,radius=def.radius/1000.,height=def.height/1000.;
    const collision::MoveContext support{true,y,true};
    if(!collision::static_sweep(scene,x,z,y,dx,dz,radius,height).empty()||
       !collision::boundary_sweep(scene,x,z,y,dx,dz,radius,height,&support).empty()||
       !collision::contacts(scene,next.x/1000.,next.z/1000.,next.y/1000.,radius,height).empty())return enemy;
    return next;
}
bool valid_phase(std::uint64_t start,bool resolved,std::uint64_t tick,unsigned contact,unsigned duration){
    if(!start)return !resolved;
    if(start-1>tick)return false;
    const auto elapsed=tick-(start-1);
    return elapsed<duration&&resolved==(elapsed>=contact);
}
}
double encounter_pose_support(const Scene& scene,std::array<double,3> actor,std::array<double,3> heading,std::uint64_t elapsed){
    const auto& track=scene.encounter.pose_support;
    if(elapsed>=track.size()||!track[elapsed][6])return 0;
    const auto& sample=track[elapsed];
    const double n=std::hypot(heading[0],heading[2]);
    if(n<1e-9)return 0;
    const auto relative_floor=[&](unsigned j){
        const double x=sample[j]/1e6,z=sample[j+1]/1e6;
        const double world_x=actor[0]+(x*heading[2]+z*heading[0])/n,world_z=actor[2]+(-x*heading[0]+z*heading[2])/n;
        // The bounded encounter root uses the registered source terrain.
        // Query the same terrain at the actual, rotated ankle XZ.
        const auto h=terrain_at(scene,world_x,world_z).height;
        return std::isfinite(h)?h-actor[1]:0.;
    };
    return pose_support_delta(sample,relative_floor(0),relative_floor(3));
}
unsigned encounter_contact_end(const EncounterActorDefinition& d){
    // Current authored encounter is claude.combat.slash: Cut [.15,.36].
    // Unknown historical timing fixtures keep their original single tick.
    return d.contact==9&&d.duration==44?22u:d.contact;
}
bool encounter_contact_active(const EncounterActorDefinition& d,std::uint64_t elapsed){
    return elapsed>=d.contact&&elapsed<=encounter_contact_end(d);
}
bool EncounterEnemyState::valid(const EncounterActorDefinition& d,std::uint64_t tick)const{
    if(has_pose_heading()&&(!enemy_start||std::abs(std::hypot(double(pose_heading_x),double(pose_heading_z))-1000000.)>1.))return false;
    if(gait&&(!gait->age||!gait->valid(tick)))return false;
    if(gait_entry&&(!gait||!enemy_start||enemy_start-1>tick||!gait_entry->valid(tick)||gait_entry->age>=gait->age||
        gait->age-gait_entry->age-1!=tick-(enemy_start-1)))return false;
    bool phase=!enemy_resolved;
    if(enemy_start&&enemy_start-1<=tick){
        const auto elapsed=tick-(enemy_start-1);
        // Legacy saves already resolved at the opening tick and remain valid.
        // A new missed or evaded contact can remain unresolved until the
        // authored window closes, including a mid-window checkpoint.
        phase=elapsed<d.duration&&(!enemy_resolved||elapsed>=d.contact)&&
            (enemy_resolved||elapsed<encounter_contact_end(d));
    }else if(enemy_start)phase=false;
    return health>=0&&health<=d.health&&(!collected||!health)&&(health||!enemy_start)&&phase&&
        (enemy_ready<=tick||enemy_ready-tick<=std::max(d.opening,d.cooldown));
}
unsigned EncounterState::scheduled_mask(std::uint64_t tick)const{
    if(!player_start||tick<player_start-1)return 0;
    const auto elapsed=tick-(player_start-1);unsigned mask=0;
    for(unsigned i=0;i<plan.stages.size();++i)if(plan.stages[i].at<=elapsed)mask|=1u<<i;
    return mask;
}
unsigned EncounterState::unreleased_mana()const{
    unsigned remaining=0;
    for(unsigned i=0;i<plan.stages.size();++i)if(!(released_mask&(1u<<i)))remaining+=plan.stages[i].mana;
    return remaining;
}
bool EncounterState::authored()const{
    return std::any_of(plan.stages.begin(),plan.stages.end(),[](const auto& s){return s.fragment!=1;});
}
double EncounterState::visual_phase(std::uint64_t tick,const EncounterDefinition& d)const{
    if(!player_start)return -1;
    const auto elapsed=tick-(player_start-1);
    if(!config.count)return double(elapsed)/d.player_duration;
    // Each procedural source stage gets its own windup and recovery pose.
    // Adjacent repeated stages may overlap in recovery; next windup owns the
    // pose at that boundary. Gameplay release still comes only from plan.at.
    const SkillStage* active=nullptr;unsigned begin=0,finish=0;
    for(const auto& stage:plan.stages){
        const auto& catalog=encounter_skill_catalog(weapon.bound?weapon.catalog:d.equipment);
        const auto it=std::find_if(catalog.begin(),catalog.end(),[&](auto f){return f.id==stage.fragment;});
        if(it==catalog.end())continue;
        const unsigned wind=(it->start_ms*240+stage.speed*1000-1)/(stage.speed*1000);
        const unsigned recover=(it->recovery_ms*240+stage.speed*1000-1)/(stage.speed*1000);
        const auto b=stage.at>=wind?stage.at-wind:0;
        if(elapsed>=b){active=&stage;begin=b;finish=stage.at+recover;}
    }
    if(!active)return 0;
    constexpr double source_contact=18./33.;
    if(elapsed<active->at)return source_contact*double(elapsed-begin)/std::max(1u,active->at-begin);
    return std::min(1.,source_contact+(1-source_contact)*double(elapsed-active->at)/std::max(1u,finish-active->at));
}
void EncounterState::write(std::ostream& out,std::uint64_t tick)const{
    out<<(!config.count?"SBENCOUNTER1 ":plan.source_split?"SBENCOUNTER3 ":"SBENCOUNTER2 ")<<health<<" "<<player_start<<" "<<player_resolved<<" "<<paid_mana<<" "
       <<enemy_start<<" "<<enemy_resolved<<" "<<enemy_ready<<" "<<collected<<"\n";
    if(config.count){
        out<<config.count<<" "<<config.mana<<" "<<config.last_only<<"\n";
        for(unsigned i=0;i<config.count;++i){const auto& b=config.blocks[i];out<<b.fragment<<" "<<b.share<<" "<<b.repeat<<" "<<b.speed<<" "<<b.power<<" "<<b.slot<<" "<<b.nature<<"\n";}
    }
    if(player_start&&weapon.bound)
        out<<"SBCASTWEAPON1 "<<weapon.record<<" "<<weapon.power<<" "<<weapon.reach<<" "<<weapon.catalog<<"\n";
    // Older saves implicitly treated every elapsed stage as released.
    // Ordinary casts retain that byte representation; skipped releases
    // require an explicit mask so cancellation after restore stays exact.
    if(player_start&&released_mask!=scheduled_mask(tick))
        out<<"SBRELEASE1 "<<released_mask<<"\n";
}
bool EncounterState::read(std::istream& in,const EncounterDefinition& d,std::uint64_t tick,SkillActor actor){
    std::string tag;EncounterState next;
    if(!(in>>tag>>next.health>>next.player_start>>next.player_resolved>>next.paid_mana>>
         next.enemy_start>>next.enemy_resolved>>next.enemy_ready>>next.collected)||
       (tag!="SBENCOUNTER1"&&tag!="SBENCOUNTER2"&&tag!="SBENCOUNTER3")||
       !next.EncounterEnemyState::valid(d,tick)||(!next.player_start&&next.paid_mana))return false;
    const bool configured=tag!="SBENCOUNTER1";
    if(configured){
        auto& cfg=next.config;
        if(!next.player_start||!(in>>cfg.count>>cfg.mana>>cfg.last_only)||!cfg.count||cfg.count>3)return false;
        for(unsigned i=0;i<cfg.count;++i){auto& b=cfg.blocks[i];if(!(in>>b.fragment>>b.share>>b.repeat>>b.speed>>b.power>>b.slot>>b.nature))return false;}
    }
    next.weapon={false,0,d.player_power,d.player_range,d.equipment};
    if(next.player_start){
        in>>std::ws;auto pos=in.tellg();std::string mark;if(!(in>>mark))return false;
        if(mark=="SBCASTWEAPON1"){
            auto& w=next.weapon;w.bound=true;
            if(!(in>>w.record>>w.power>>w.reach>>w.catalog)||w.power<0||w.reach<0||w.catalog>training_wand_profile)return false;
        }else{in.clear();in.seekg(pos);if(!in)return false;}
    }
    if(configured){
        auto plan=compile_skill(next.config,actor,encounter_skill_catalog(next.weapon.catalog),
                                tag=="SBENCOUNTER2"?ManaSplit::legacy_save:ManaSplit::source);
        if(!plan||next.paid_mana!=int(next.config.mana)*resource_unit||
           !valid_phase(next.player_start,next.player_resolved,tick,plan->stages.front().at,plan->duration))return false;
        next.plan=std::move(*plan);
    }else{
        if((next.paid_mana!=0&&next.paid_mana!=4*resource_unit)||
           !valid_phase(next.player_start,next.player_resolved,tick,d.player_contact,d.player_duration))return false;
        if(next.player_start){
            auto plan=compile_skill(single_thrust(next.paid_mana/resource_unit),actor,encounter_skill_catalog());
            if(!plan)return false;next.plan=std::move(*plan);
        }
    }
    next.released_mask=next.scheduled_mask(tick);
    if(next.player_start){
        in>>std::ws;auto pos=in.tellg();std::string mark;if(!(in>>mark))return false;
        if(mark=="SBRELEASE1"){
            unsigned mask;if(!(in>>mask)||(mask&~next.released_mask)||mask==next.released_mask)return false;
            next.released_mask=mask;
        }else{in.clear();in.seekg(pos);if(!in)return false;}
    }
    *this=std::move(next);return true;
}
const Entity* Session::encounter_enemy(Id id)const{
    if(!scene_.encounter.definition(id))return nullptr;
    auto i=entities_.rows().find(id);return i==entities_.rows().end()?nullptr:&i->second;
}
std::optional<EncounterRigidPose> Session::encounter_live_pose()const{
    const auto* e=encounter_enemy();if(!e)return {};
    const auto& s=encounter_;return live_pose(scene_,s,*e,s.enemy_start?tick_-(s.enemy_start-1):0);
}
double Session::encounter_live_yaw()const{return live_yaw(encounter_);}
const EncounterEnemyState* Session::enemy_state(Id id)const{
    if(!scene_.encounter.definition(id))return nullptr;
    if(id==encounter_actor)return &encounter_;
    auto i=encounter_others_.find(id);return i==encounter_others_.end()?nullptr:&i->second;
}
EncounterEnemyState* Session::mutable_enemy_state(Id id){
    if(id==encounter_actor)return &encounter_;
    auto i=encounter_others_.find(id);return i==encounter_others_.end()?nullptr:&i->second;
}
Id Session::encounter_focus(unsigned op)const{
    if(op==1&&cast_target_)return cast_target_;
    const auto* p=find(player_id);if(!p)return 0;
    Id best=0;double distance=1e12;
    for(Id id=encounter_actor;id<scene_.encounter.roster_end();++id){
        auto e=encounter_enemy(id);auto s=enemy_state(id);
        if(!e||!s||(op==2?(s->health||s->collected):!e->alive))continue;
        auto n=horizontal(*p,*e);if(n<distance){distance=n;best=id;}
    }
    return best;
}
CastWeapon Session::combat_weapon()const{
    const auto& d=scene_.encounter;
    if(ledger_.weapons().empty())return {false,0,d.player_power,d.player_range,d.equipment};
    auto right=ledger_.equipped_weapon(player_id,1),left=ledger_.equipped_weapon(player_id,2);
    if(right&&right->wear==100)right=nullptr;if(left&&left->wear==100)left=nullptr;
    const auto* w=right?right:left;
    // Source Combat.weapon falls back to FISTS; only one usable hand
    // with the definition's preferred slot supplies authored context.
    if(!w)return {true,0,4*resource_unit,1400,0};
    const auto catalog=(!right||!left)&&wand_definition(w->definition)&&
        w->slot==preferred_weapon_slot(w->definition)?training_wand_profile:0u;
    return {true,w->id,w->power,w->reach,catalog};
}
bool Session::valid_cast_weapon()const{
    const auto& c=encounter_;const auto& w=c.weapon;
    if(!c.player_start)return !w.bound;
    if(w.bound!=!ledger_.weapons().empty())return false;
    if(!w.bound)return true;
    if(!w.record)return !w.catalog&&w.power==4*resource_unit&&w.reach==1400;
    const auto* record=ledger_.weapon(w.record);
    return record&&record->owner==player_id&&record->wear<100&&w.power==record->power&&w.reach==record->reach&&
        (!w.catalog||wand_definition(record->definition));
}
bool Session::can_cast(Id actor,std::uint64_t tick)const{
    return scene_.encounter.enabled()&&actor==player_id&&tick==tick_&&
       vitals_.alive()&&!dodge_.active()&&!reaction_.locked()&&!movement_.swimming&&!movement_.climb.source&&
       !movement_.mantle.source&&!movement_.sliding&&tick_!=UINT64_MAX;
}
bool Session::skill_context(Id actor,std::uint64_t tick,Id target)const{return scene_.encounter.definition(target)&&can_cast(actor,tick);}
bool Session::encounter_allowed(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana)const{
    if(!skill_context(actor,tick,target))return false;
    const auto& d=scene_.encounter;const auto* c=enemy_state(target);const auto* def=d.definition(target);
    const auto* enemy=encounter_enemy(target);const auto* p=find(player_id);
    if(!p||!enemy||!c||!def)return false;
    if(op==2)return movement_.ground&&!mana&&!c->health&&!c->collected&&in_melee(scene_,*p,*enemy,1800,def->height);
    return op==1&&(mana==0||mana==4)&&enemy->alive&&!encounter_.player_start&&
      vitals_.mana()>=std::int32_t(mana)*resource_unit&&movement_.stamina>=d.player_cost&&
      in_melee(scene_,*p,*enemy,combat_weapon().reach,def->height);
}
void Session::begin_aim_stage(AimInput input,unsigned stage){
    auto& a=aim_;const auto& d=scene_.encounter;const auto* p=find(player_id);if(!p)return;
    a.stage=stage;a.set_direction(input.x,input.y,input.z);a.begin_glide(0,0);a.clear_mark();
    const auto& skill=encounter_.plan.stages[stage];const bool targeted=skill.fragment==thunder_fragment;
    const bool melee=skill.fragment==1||skill.fragment==nova_fragment;
    a.nova_ground=skill.fragment==nova_fragment;a.nova_ground_ready=false;a.nova_ground_mm=0;
    const Id preferred=a.target;a.target=0;cast_target_=0;
    const auto origin=point(*p,skill.fragment==1?1.32:.9);const double reach=encounter_.weapon.reach/1000.;
    const double range=targeted?14.:reach+3.2;
    const double angle=targeted?38.:75.;
    std::vector<CombatBody> candidates;
    if(input.assist&&encounter_.weapon.power>0&&(skill.fragment!=1||reach>0))for(Id id=encounter_actor;id<d.roster_end();++id)if(const auto* e=encounter_enemy(id);e&&e->alive){
        const auto& def=*d.definition(id);const auto b=preview_body(*e,def.height/1000.,def.radius/1000.);
        CombatPoint delta{b.feet[0]-origin[0],b.feet[1]+b.height*.52-origin[1],b.feet[2]-origin[2]};
        const double length=std::hypot(std::hypot(delta[0],delta[1]),delta[2]);
        if(length>range+b.radius+3)continue;
        if(length>.05){auto u=delta;for(auto& v:u)v/=length;if(camera_ray(scene_,origin,u,length)<length-.04-b.radius)continue;}
        candidates.push_back(b);
    }
    const auto target=select_combat_target(candidates,origin,{double(input.x),0,double(input.z)},range,angle,2,preferred);
    if(target){
        const double dx=target->point[0]-origin[0],dy=target->point[1]-origin[1],dz=target->point[2]-origin[2],flat=std::hypot(dx,dz);
        a.target=cast_target_=target->id;a.set_direction(dx,dy,dz);
        // Source authored melee glide subtracts the forward root endpoint.
        const double distance=approach_distance(target->distance,reach)-(skill.fragment==nova_fragment?.04:0.);
        if(melee&&flat>1e-6&&distance>0)a.begin_glide(dx/flat*distance,dz/flat*distance);
    }
    if(targeted){
        // Source Thunder ground placement: acquired feet or forward fallback,
        // clipped by the world ray with the source .06 clearance.
        double dx=a.direction.x,dz=a.direction.z,n=std::hypot(dx,dz);
        if(n<1e-6){dx=0;dz=1;n=1;}
        const double reach=2.6+.3*authored_mana_scale(skill.mana);
        auto to=target?target->feet:CombatPoint{origin[0]+dx/n*reach,0,origin[2]+dz/n*reach};
        to[0]=std::clamp(to[0],d.minx/1000.,d.maxx/1000.);
        to[2]=std::clamp(to[2],d.minz/1000.,d.maxz/1000.);
        to[1]=terrain_at(scene_,to[0],to[2]).height+.8;
        auto from=point(*p,.9);CombatPoint ray{to[0]-from[0],to[1]-from[1],to[2]-from[2]};
        const double length=std::hypot(std::hypot(ray[0],ray[1]),ray[2]);
        if(length>1e-6){for(auto& v:ray)v/=length;const double clipped=std::clamp(camera_ray(scene_,from,ray,length)-.06,0.,length);
            to[0]=from[0]+ray[0]*clipped;to[2]=from[2]+ray[2]*clipped;}
        // Keep the committed placement snapshot, but do not expose it as an
        // active ground mark until the original authored warning event.
        a.ground_pending=true;a.mark_x=std::lround(to[0]*1000);a.mark_z=std::lround(to[2]*1000);
        a.mark_y=std::lround((terrain_at(scene_,to[0],to[2]).height+.825)*1000);
    }
}
bool Session::start_aimed_skill(Id actor,std::uint64_t tick,const SkillConfig& config,AimInput input){
    if(!can_cast(actor,tick)||encounter_.player_start||!input.valid())return false;
    auto plan=compile_skill(config,{unsigned(movement_.stamina/resource_unit),unsigned(vitals_.mana()/resource_unit),unsigned(vitals_.max_mana()/resource_unit),vitals_.profile().physical_control},encounter_skill_catalog(combat_weapon().catalog));
    if(!plan||!spend_skill(plan->mana*resource_unit,plan->stamina*resource_unit))return false;
    auto& c=encounter_;c.config=config;c.plan=std::move(*plan);c.player_start=tick_+1;c.player_resolved=false;c.paid_mana=config.mana*resource_unit;c.weapon=combat_weapon();c.released_mask=0;
    aim_={};aim_.active=true;begin_aim_stage(input,0);return true;
}
bool Session::update_aim(Id actor,std::uint64_t tick,AimInput input){
    if(actor!=player_id||tick!=tick_||!aim_.active||!encounter_.player_start||!input.valid()||
       aim_.stage+1>=encounter_.plan.stages.size())return false;
    aim_.pending=input;aim_.has_pending=true;return true;
}
void Session::advance_aim(Move m){
    auto& a=aim_;auto& c=encounter_;auto& p=movement_;
    const auto elapsed=tick_-(c.player_start-1);
    if(a.stage+1<c.plan.stages.size()&&elapsed>=c.plan.stages[a.stage+1].begin){
        const bool held=std::hypot(double(m.x),double(m.z))>300;
        if(a.has_pending){auto input=a.pending;a.pending={};a.has_pending=false;begin_aim_stage(input,a.stage+1);}
        else if(held)begin_aim_stage({m.x*1000,0,-m.z*1000,true},a.stage+1);
        else{auto input=a.direction;begin_aim_stage(input,a.stage+1);}
    }
    // The cast owns horizontal locomotion. A glide is a bounded displacement,
    // not an artificial sprint or enlarged contact shape.
    auto step=a.advance();const auto& stage=c.plan.stages[a.stage];
    const unsigned local=elapsed>=stage.begin?unsigned(elapsed-stage.begin):0;
    const double root=authored_root_distance(stage.fragment,local+1,stage.speed)-authored_root_distance(stage.fragment,local,stage.speed);
    const auto n=std::hypot(double(a.direction.x),double(a.direction.z));
    if(n>1e-6){step[0]+=root*a.direction.x/n;step[1]+=root*a.direction.z/n;}
    displace_combat(scene_,p,step[0],step[1]);
    // Source Player.walk locks horizontal intent, not the ordinary jump input.
    advance_locomotion(scene_,p,{m.actor,m.tick,0,0,false,m.jump},0);
    if(!p.ground||p.swimming||p.sliding||p.mantle.source||p.climb.source){a.begin_glide(0,0);}
}
bool Session::start_skill(Id actor,std::uint64_t tick,Id target,const SkillConfig& config){
    if(!skill_context(actor,tick,target)||encounter_.player_start)return false;
    const auto* enemy=encounter_enemy(target);const auto* p=find(player_id);const auto& d=scene_.encounter;
    if(!p||!enemy||!enemy->alive||!in_melee(scene_,*p,*enemy,combat_weapon().reach,d.definition(target)->height))return false;
    auto plan=compile_skill(config,{unsigned(movement_.stamina/resource_unit),unsigned(vitals_.mana()/resource_unit),unsigned(vitals_.max_mana()/resource_unit),vitals_.profile().physical_control},encounter_skill_catalog());
    if(!plan||!spend_skill(plan->mana*resource_unit,plan->stamina*resource_unit))return false;
    auto& c=encounter_;c.config=config;c.plan=std::move(*plan);c.player_start=tick_+1;c.player_resolved=false;c.paid_mana=config.mana*resource_unit;c.weapon=combat_weapon();c.released_mask=0;cast_target_=target;
    return true;
}
bool Session::encounter_command(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana,uint64_t wall_ms){
    if(!encounter_allowed(actor,tick,target,op,mana))return false;
    if(op==2){
        if(!with_source_acquisition(wall_ms,[&](Ledger& l){return l.collect_encounter_reward(scene_.economy,target);}))return false;
        mutable_enemy_state(target)->collected=true;return true;
    }
    if(!start_skill(actor,tick,target,single_thrust(mana)))return false;
    encounter_.config={};return true;
}
CycleActor Session::cycle_actor()const{
    return {vitals_.max_mana(),vitals_.profile().attributes[2],vitals_.profile().physical_control};
}
std::uint32_t Session::cycle_equipment_key()const{
    // Source worldEquipment: exactly one usable hand item, a supported weapon
    // model, held in its definition's preferred hand. Key = record identity.
    const DurableWeapon* held=nullptr;unsigned hands=0;
    for(const auto& [id,w]:ledger_.weapons())if(w.owner==player_id&&w.slot&&w.wear<100){++hands;held=&w;}
    if(hands!=1||!cycle_weapon_type(held->definition)||held->slot!=preferred_weapon_slot(held->definition))return 0;
    return held->id;
}
void Session::sync_cycle(){
    // Combat.cycleFor: reload only when not busy; an unbound key loads nothing.
    if(encounter_.player_start)return;
    const auto key=cycle_equipment_key();
    const std::uint32_t next=cycle_.bindings.count(key)?key:0;
    if(next!=cycle_.loaded){cycle_.loaded=next;cycle_.cursor=0;}
}
std::optional<LegacyCyclePreview> Session::preview_legacy_cycle(const SkillConfig& config)const{
    if(!scene_.encounter.enabled())return std::nullopt;
    // validateStoredSkill uses a free actor and the storable catalog, even
    // for unequipped fragments. Reuse compilation for exact weighted shares.
    constexpr unsigned free=std::numeric_limits<unsigned>::max();
    auto plan=compile_skill(config,{free,free,free,3},encounter_skill_catalog(training_wand_profile));
    if(!plan)return std::nullopt;
    LegacyCyclePreview preview;
    for(unsigned i=0;i<config.count;++i){
        const auto& b=config.blocks[i];
        unsigned total=0;
        for(const auto& stage:plan->stages)if(stage.action_index==i)total+=stage.mana;
        preview.draft.push_back({b.fragment,total,b.repeat,b.nature,
            config.last_only&&b.repeat>1&&total>0,b.speed!=4||b.power!=4});
        const auto& slot=preview.draft.back();
        if(!slot.uneven()&&!slot.last_only&&!slot.reset_modifiers)
            preview.ready.push_back({b.fragment,total/b.repeat,b.repeat,b.nature});
    }
    if(preview.ready.size()!=config.count||
       !valid_live_cycle(preview.ready,cycle_actor(),encounter_skill_catalog(combat_weapon().catalog)))
        preview.ready.clear();
    return preview;
}
// Workbench persistDraft generates a fresh ID for edits. An exact repeat
// reuses its entry without resetting an already advanced cursor.
bool Session::save_cycle_entry(Id actor,std::uint64_t tick,const std::u16string& id,const std::u16string& name,const std::vector<CycleSlot>& slots){
    if(actor!=player_id||tick!=tick_||!scene_.encounter.enabled()||encounter_.player_start)return false;
    const auto* w=ledger_.weapon(cycle_equipment_key());
    if(!w||!valid_live_cycle(slots,cycle_actor(),encounter_skill_catalog(combat_weapon().catalog)))return false;
    CycleEntry entry{id,name,cycle_weapon_type(w->definition),slots};
    if(!valid_cycle_entry(entry))return false;
    for(const auto& e:cycle_.entries)if(e.id==id)
        return e.name==name&&e.type==entry.type&&e.slots==slots;
    cycle_.entries.push_back(std::move(entry));
    if(save().size()>max_save_bytes){cycle_.entries.pop_back();return false;}
    return true;
}
bool Session::equip_cycle_entry(Id actor,std::uint64_t tick,const std::u16string& id){
    if(actor!=player_id||tick!=tick_||!scene_.encounter.enabled()||encounter_.player_start)return false;
    const auto key=cycle_equipment_key();
    const auto* w=ledger_.weapon(key);if(!w)return false;
    for(std::size_t i=0;i<cycle_.entries.size();++i){
        const auto& e=cycle_.entries[i];
        if(e.id!=id)continue;
        if(e.type!=cycle_weapon_type(w->definition)||
           !valid_live_cycle(e.slots,cycle_actor(),encounter_skill_catalog(combat_weapon().catalog)))return false;
        cycle_.bindings[key]={i+1,{}};
        cycle_.loaded=key;cycle_.cursor=0;return true;
    }
    return false;
}
bool Session::remove_cycle_entry(Id actor,std::uint64_t tick,const std::u16string& id){
    if(actor!=player_id||tick!=tick_||!scene_.encounter.enabled()||encounter_.player_start)return false;
    auto& entries=cycle_.entries;
    auto pos=std::find_if(entries.begin(),entries.end(),[&](const auto& e){return e.id==id;});
    if(pos==entries.end())return false;
    const auto index=std::size_t(pos-entries.begin())+1;
    for(auto it=cycle_.bindings.begin();it!=cycle_.bindings.end();){
        if(it->second.entry==index)it=cycle_.bindings.erase(it);
        else{if(it->second.entry>index)--it->second.entry;++it;}
    }
    entries.erase(pos);sync_cycle();return true;
}
bool Session::equip_skill_cycle(Id actor,std::uint64_t tick,const std::vector<CycleSlot>& slots){
    if(!scene_.encounter.enabled()||actor!=player_id||tick!=tick_||encounter_.player_start)return false;
    sync_cycle();
    const auto key=cycle_equipment_key();
    if(slots.empty()){
        // Combat.equipCycle(null): clear the loaded cycle; unbind the current key.
        if(key)cycle_.bindings.erase(key);
        cycle_.loaded=0;cycle_.cursor=0;return true;
    }
    const auto* w=ledger_.weapon(key);
    if(!w||!cycle_compatible(slots,cycle_weapon_type(w->definition))||
       !valid_live_cycle(slots,cycle_actor(),encounter_skill_catalog(combat_weapon().catalog)))return false;
    cycle_.bindings[key]={0,slots};cycle_.loaded=key;cycle_.cursor=0;return true;
}
bool Session::reset_skill_cycle(Id actor,std::uint64_t tick){
    if(!scene_.encounter.enabled()||actor!=player_id||tick!=tick_||encounter_.player_start)return false;
    sync_cycle();cycle_.cursor=0;return true;
}
bool Session::cast_skill_cycle(Id actor,std::uint64_t tick,AimInput input){
    if(!can_cast(actor,tick)||encounter_.player_start)return false;
    sync_cycle();
    if(!cycle_.equipped()||!valid_live_cycle(cycle_.slots(),cycle_actor(),encounter_skill_catalog(combat_weapon().catalog)))return false;
    const auto slot=cycle_.slots()[cycle_.cursor];
    if(vitals_.mana()<std::int64_t(slot.mana())*resource_unit)return false;
    if(!start_aimed_skill(actor,tick,cycle_slot_config(slot),input))return false;
    cycle_.casting=true;return true;
}
void Session::clear_cast(){
    cycle_.casting=false;
    auto& c=encounter_;c.player_start=0;c.player_resolved=false;c.paid_mana=0;c.config={};c.plan={};c.weapon={};c.released_mask=0;cast_target_=0;aim_={};
}
void Session::cancel_cast_after_release(){
    auto& c=encounter_;if(!c.player_start)return;
    // Incoming contacts are processed after this tick's player stage.
    // Refund only the stages that have not yet released.
    vitals_.restore_mana(c.unreleased_mana()*resource_unit);clear_cast();
}
void Session::receive_encounter_contact(const Entity& source,std::int32_t damage){
    if(dodge_.evading()||!vitals_.alive())return;
    const auto result=damage_result(damage,vitals_.health(),vitals_.max_health());
    if(!result||!result->damage)return;
    apply_player_loss(result->damage);
    // Ordinary/heavy contacts still reduce health but do not cancel a
    // protected cast. Blast/fatal reactions interrupt it.
    if(encounter_.player_start&&!CombatReaction::interrupts(result->reaction))return;
    if(!reaction_.accepts(result->reaction))return;
    const auto* p=find(player_id);if(!p)return;
    double dx=double(p->x)-source.x,dz=double(source.z)-p->z;
    const double n=std::hypot(dx,dz);
    if(n>1){dx=std::lround(dx/n*1000);dz=std::lround(dz/n*1000);}
    else{dx=0;dz=-1000;}
    reaction_.start(result->reaction,int(dx),int(dz));dodge_={};
    limit_horizontal_velocity(movement_,11.5);
    if(reaction_.launch()&&(movement_.mantle.source||movement_.climb.source)){
        movement_.mesh_action.reset();movement_.clear_lateral();movement_.mantle={};movement_.climb={};movement_.grab=0;movement_.climb_drain=0;movement_.ground=false;
    }
    cancel_cast_after_release();
}
void Session::encounter_tick(){
    const auto& d=scene_.encounter;auto& c=encounter_;
    if(!d.enabled())return;
    const auto* player=find(player_id);if(!player)return;
    if(c.player_start){
        const auto elapsed=tick_-(c.player_start-1);
        // Source Combat.update cancels an active runner on incompatible
        // movement before dispatching its next stage. A skipped attack is
        // not a paid release; the current reservation is still refundable.
        const auto current=combat_weapon();
        const bool changed=c.weapon.bound&&c.authored()&&
            (current.record!=c.weapon.record||current.catalog!=c.weapon.catalog);
        if(!vitals_.alive()||changed||movement_.swimming||movement_.sliding||
           movement_.mantle.source||movement_.climb.source){
            cancel_cast_after_release();
        }else{
            // Original gesture update fixes castGround on its first sample.
            if(aim_.active&&aim_.nova_ground&&!aim_.nova_ground_ready){
                aim_.nova_ground_mm=std::lround(terrain_at(scene_,player->x/1000.,player->z/1000.).height*1000);
                aim_.nova_ground_ready=true;
            }
            if(aim_.active&&aim_.ground_pending&&elapsed>=c.plan.stages[aim_.stage].cue)
                aim_.dispatch_ground_cue();
            const unsigned released_before=c.released_mask;
            for(unsigned stage=0;stage<c.plan.stages.size();++stage){
                const auto& s=c.plan.stages[stage];if(s.at!=elapsed)continue;
                c.player_resolved=true;
                auto aim=encounter_enemy(cast_target_);
                if(c.weapon.power>0&&(aim_.active||(aim&&aim->alive))&&!movement_.swimming&&!movement_.sliding&&
                   !movement_.mantle.source&&!movement_.climb.source){
                    std::vector<CombatBody> bodies;
                    for(Id id=encounter_actor;id<d.roster_end();++id)if(auto e=encounter_enemy(id);e&&e->alive){
                        const auto& def=*d.definition(id);bodies.push_back(preview_body(*e,def.height/1000.,def.radius/1000.));
                    }
                    std::vector<Id> hit_ids;
                    if(aim_.active&&s.fragment!=1){
                        const double m=authored_mana_scale(s.mana);CombatPoint origin{};double radius=0;
                        if(s.fragment==nova_fragment){
                            const auto& dir=aim_.direction;
                            const double ground=aim_.nova_ground_ready?aim_.nova_ground_mm/1000.:player->y/1000.;
                            origin=nova_contact_origin(point(*player),ground,{double(dir.x),double(dir.y),double(dir.z)});
                            radius=1.6+1.4*m;
                        }else if(s.fragment==thunder_fragment&&aim_.ground_mark){origin={aim_.mark_x/1000.,aim_.mark_y/1000.,aim_.mark_z/1000.};radius=1.2+m;}
                        if(radius>0){c.released_mask|=1u<<stage;for(const auto& h:area_contacts(origin,radius,1.1,bodies,scene_ray(scene_),{},-1,AreaContactMode::source_multiple))hit_ids.push_back(h.id);}
                    }else if(aim_.active&&c.weapon.reach>0){
                        c.released_mask|=1u<<stage; // valid segment: a miss still releases
                        const auto origin=point(*player,1.32);auto to=origin;
                        const auto& dir=aim_.direction;const double reach=c.weapon.reach/1000.;
                        to[0]+=dir.x/1000000.*reach;to[1]+=dir.y/1000000.*reach;to[2]+=dir.z/1000000.*reach;
                        const auto hits=segment_contacts(origin,to,.12,bodies,scene_ray(scene_));
                        if(!hits.empty())hit_ids.push_back(hits.front().id);
                    }else if(!aim_.active&&c.weapon.reach>0){
                        c.released_mask|=1u<<stage;
                        if(auto hit=thrust_contact(scene_,*player,*aim,c.weapon.reach,bodies))hit_ids.push_back(hit);
                    }
                    for(Id hit:hit_ids){
                        auto& state=*mutable_enemy_state(hit);
                        const auto power=attack_power(double(c.weapon.power)*s.power/4,s.mana*resource_unit,vitals_.intellect(),vitals_.momentum());
                        const auto result=power?damage_result(*power,state.health,d.definition(hit)->health):std::nullopt;
                        if(result){
                            if(result->remaining)state.health=result->remaining;
                            else if(ledger_.drop_encounter_reward(scene_.economy,hit)){
                                state.health=0;auto row=*encounter_enemy(hit);row.alive=false;mark(row);state.enemy_start=0;state.enemy_resolved=false;state.clear_pose_heading();
                            }
                        }
                    }
                }
            }
            // Source skill-cycle onRelease: advance once, at the first
            // committed release of this cast (not at dispatch or completion).
            if(cycle_.casting&&!released_before&&c.released_mask)
                cycle_.cursor=unsigned((cycle_.cursor+1)%cycle_.slots().size());
            if(elapsed>=c.cast_duration(d)){
                // Source createPaidRunner.onComplete refunds a slot that never
                // reached a committed release only when a release callback
                // exists (cycle cast). Ordinary custom casts keep their payment.
                if(cycle_.casting)vitals_.restore_mana(std::int32_t(c.unreleased_mana())*resource_unit);
                clear_cast();
            }
        }
    }
    for(Id id=encounter_actor;id<d.roster_end();++id){
        const auto& def=*d.definition(id);auto& s=*mutable_enemy_state(id);
        const auto* raw=encounter_enemy(id);if(!raw)continue;Entity enemy=*raw;
        if(!enemy.alive||!vitals_.alive()){s.enemy_start=0;s.enemy_resolved=false;s.clear_pose_heading();continue;}
        const bool track_gait=id==encounter_actor&&d.others.empty()&&!d.pose_root.empty();
        const auto animate=[&](double speed,double heading,bool turning,bool guard){
            if(!track_gait)return;
            if(!s.gait)s.gait.emplace();
            s.gait->advance(speed,heading,turning,guard);
        };
        if(s.enemy_start){
            // Source active actions decay the prior gait at zero steering
            // speed, independently of authored root displacement.
            const auto previous_state=s;
            animate(0,0,false,false);
            const auto elapsed=tick_-(s.enemy_start-1);
            const auto previous_enemy=enemy;
            enemy=apply_pose_root(scene_,enemy,*player,def,s,elapsed);
            if(enemy.x!=previous_enemy.x||enemy.y!=previous_enemy.y||enemy.z!=previous_enemy.z)mark(enemy);
            if(!s.enemy_resolved&&encounter_contact_active(def,elapsed)){
                // The original resolver does not consume a target during
                // evasion. A later sample of the same active clip may land.
                // Once accepted, do not apply this single-target action twice.
                if(!dodge_.evading()&&slash_contact(scene_,*player,enemy,def,s,elapsed,previous_enemy,previous_state)){
                    s.enemy_resolved=true;
                    receive_encounter_contact(enemy,def.power);
                }
                if(elapsed>=encounter_contact_end(def))s.enemy_resolved=true;
            }
            if(elapsed>=def.duration){s.enemy_start=0;s.enemy_resolved=false;s.clear_pose_heading();s.enemy_ready=tick_+std::min<std::uint64_t>(def.cooldown,UINT64_MAX-tick_);}
            continue;
        }
        if(player->x<d.minx||player->x>d.maxx||player->z<d.minz||player->z>d.maxz){animate(0,0,false,false);continue;}
        const auto dist=horizontal(*player,enemy);
        const double heading=dist>30?std::atan2(double(player->x)-enemy.x,double(player->z)-enemy.z):s.gait?EncounterGait::value(s.gait->yaw):-EncounterGait::pi/2;
        if(dist<=def.range){
            if(tick_>=s.enemy_ready&&in_melee(scene_,*player,enemy,def.range,def.height)){
                s.enemy_start=tick_+1;s.enemy_resolved=false;s.clear_pose_heading();
                // Original active.from captures the prior update before
                // this frame advances the actor animation. Preserve the
                // dynamic inputs; the fixed reference geometry is not yet
                // replaced by an evaluated skeletal pose.
                if(track_gait&&s.gait)s.gait_entry=s.gait;
                if(!d.pose_contact.empty()){
                    // The source freezes actor yaw while an action is active.
                    // The bounded encounter currently faces the target at admission.
                    s.pose_heading_x=dist>0?std::lround((player->x-enemy.x)*1000000./dist):0;
                    s.pose_heading_z=dist>0?std::lround((player->z-enemy.z)*1000000./dist):1000000;
                }
            }
            animate(0,heading,true,!s.enemy_start);
            if(d.live_pose_model&&s.enemy_start==tick_+1&&s.gait_entry&&s.gait){
                const double yaw=EncounterGait::value(s.gait->yaw);
                s.pose_heading_x=std::lround(std::sin(yaw)*1e6);s.pose_heading_z=std::lround(std::cos(yaw)*1e6);
            }
            continue;
        }
        const double travel=std::min(double(def.speed)/tick_hz,dist-def.range*.90);
        Entity next=enemy;
        next.x+=std::lround((player->x-enemy.x)*travel/dist);next.z+=std::lround((player->z-enemy.z)*travel/dist);
        if(next.x<d.minx||next.x>d.maxx||next.z<d.minz||next.z>d.maxz){animate(0,heading,true,false);continue;}
        const auto h=terrain_at(scene_,next.x/1000.,next.z/1000.);
        if(h.height<.12||std::hypot(h.gx,h.gz)>.28||std::abs(h.height-enemy.y/1000.)>.12){animate(0,heading,true,false);continue;}
        next.y=std::lround(h.height*1000);
        if(!visible(scene_,point(enemy,.55),point(next,.55))){animate(0,heading,true,false);continue;}
        bool blocked=false;
        for(Id peer=encounter_actor;peer<d.roster_end();++peer)if(peer!=id){
            const auto* other=encounter_enemy(peer);if(!other||!other->alive)continue;
            const auto limit=def.radius+d.definition(peer)->radius+140;
            if(horizontal(next,*other)<limit&&horizontal(next,*other)<horizontal(enemy,*other)&&std::abs(next.y-other->y)<std::max(def.height,d.definition(peer)->height)){blocked=true;break;}
        }
        const bool moved=!blocked&&(next.x!=enemy.x||next.z!=enemy.z||next.y!=enemy.y);
        if(moved)mark(next);
        animate(moved?travel*tick_hz/1000.:0,heading,true,false);
    }
}
}
