#include "game/application/session.hpp"
#include "game/combat/numbers.hpp"
#include "game/combat/contact.hpp"
#include "game/character/camera.hpp"
#include "game/world/surfaces.hpp"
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
CombatRay scene_ray(const Scene& s){return [&s](CombatPoint origin,CombatPoint direction,double length){return camera_ray(s,origin,direction,length);};}
bool thrust_contact(const Scene& scene,const Entity& player,const Entity& enemy,const EncounterDefinition& def){
    // Original player eye-height minus .18 and original low-rank capsule.
    // The preview currently has only this one registered hostile. The query
    // and target ranking are generic; actor enumeration remains a later step.
    const auto origin=point(player,1.32);
    const std::vector<CombatBody> bodies{preview_body(enemy,def.height/1000.,.23)};
    const CombatPoint intent{(enemy.x-player.x)/1000.,0,(enemy.z-player.z)/1000.};
    const auto reach=def.player_range/1000.;
    const auto target=select_combat_target(bodies,origin,intent,reach+3.2,75);
    if(!target)return false;
    auto direction=CombatPoint{target->point[0]-origin[0],target->point[1]-origin[1],target->point[2]-origin[2]};
    const auto n=std::hypot(std::hypot(direction[0],direction[1]),direction[2]);if(n<1e-6)return false;
    const auto ray=scene_ray(scene);auto unit=direction;for(auto& v:unit)v/=n;
    if(ray(origin,unit,n)<n-.04-target->radius)return false;
    CombatPoint to=origin;for(unsigned i=0;i<3;++i)to[i]+=unit[i]*reach;
    const auto hits=segment_contacts(origin,to,.12,bodies,ray);
    return !hits.empty()&&hits.front().id==enemy.id;
}
bool slash_contact(const Scene& scene,const Entity& player,const Entity& enemy,const EncounterDefinition& def){
    // Source authored fallback area policy, not the eventual sampled blade
    // sweep. Player hurtbox uses the canonical locomotion body dimensions.
    const std::vector<CombatBody> bodies{preview_body(player,1.72,.35)};
    const CombatPoint direction{(player.x-enemy.x)/1000.,0,(player.z-enemy.z)/1000.};
    const auto hits=area_contacts(point(enemy,.85),def.range/1000.,1.1,bodies,scene_ray(scene),direction,.4);
    return !hits.empty()&&hits.front().id==player.id;
}
bool valid_phase(std::uint64_t start,bool resolved,std::uint64_t tick,unsigned contact,unsigned duration){
    if(!start)return !resolved;
    if(start-1>tick)return false;
    const auto elapsed=tick-(start-1);
    return elapsed<duration&&resolved==(elapsed>=contact);
}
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
        const auto& catalog=encounter_skill_catalog();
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
void EncounterState::write(std::ostream& out)const{
    out<<(config.count?"SBENCOUNTER2 ":"SBENCOUNTER1 ")<<health<<" "<<player_start<<" "<<player_resolved<<" "<<paid_mana<<" "
       <<enemy_start<<" "<<enemy_resolved<<" "<<enemy_ready<<" "<<collected<<"\n";
    if(config.count){
        out<<config.count<<" "<<config.mana<<" "<<config.last_only<<"\n";
        for(unsigned i=0;i<config.count;++i){const auto& b=config.blocks[i];out<<b.fragment<<" "<<b.share<<" "<<b.repeat<<" "<<b.speed<<" "<<b.power<<" "<<b.slot<<" "<<b.nature<<"\n";}
    }
}
bool EncounterState::read(std::istream& in,const EncounterDefinition& d,std::uint64_t tick){
    std::string tag;EncounterState next;
    if(!(in>>tag>>next.health>>next.player_start>>next.player_resolved>>next.paid_mana>>
         next.enemy_start>>next.enemy_resolved>>next.enemy_ready>>next.collected)||
       (tag!="SBENCOUNTER1"&&tag!="SBENCOUNTER2")||
       next.health<0||next.health>d.health||(!next.health&&next.enemy_start)||
       (next.collected&&next.health)||(!next.player_start&&next.paid_mana)||
       !valid_phase(next.enemy_start,next.enemy_resolved,tick,d.contact,d.duration)||
       (next.enemy_ready>tick&&next.enemy_ready-tick>std::max(d.opening,d.cooldown)))return false;
    if(tag=="SBENCOUNTER2"){
        auto& c=next.config;
        if(!next.player_start||!(in>>c.count>>c.mana>>c.last_only)||!c.count||c.count>3)return false;
        for(unsigned i=0;i<c.count;++i){auto& b=c.blocks[i];if(!(in>>b.fragment>>b.share>>b.repeat>>b.speed>>b.power>>b.slot>>b.nature))return false;}
        // Current player profile has source-default physical control zero.
        auto plan=compile_skill(c,{100,100,100,0},encounter_skill_catalog());
        if(!plan||next.paid_mana!=int(c.mana)*resource_unit||
           !valid_phase(next.player_start,next.player_resolved,tick,plan->stages.front().at,plan->duration))return false;
        next.plan=std::move(*plan);
    }else{
        if((next.paid_mana!=0&&next.paid_mana!=4*resource_unit)||
           !valid_phase(next.player_start,next.player_resolved,tick,d.player_contact,d.player_duration))return false;
        if(next.player_start){
            auto plan=compile_skill(single_thrust(next.paid_mana/resource_unit),{100,100,100,0},encounter_skill_catalog());
            if(!plan)return false;next.plan=std::move(*plan);
        }
    }
    *this=std::move(next);return true;
}
const Entity* Session::encounter_enemy()const{
    if(!scene_.encounter.enabled())return nullptr;
    auto i=entities_.rows().find(encounter_actor);
    return i==entities_.rows().end()?nullptr:&i->second;
}
bool Session::skill_context(Id actor,std::uint64_t tick,Id target)const{
    return scene_.encounter.enabled()&&actor==player_id&&tick==tick_&&target==encounter_actor&&
       vitals_.alive()&&movement_.ground&&!movement_.swimming&&!movement_.climb.source&&
       !movement_.mantle.source&&!movement_.sliding&&tick_!=UINT64_MAX;
}
bool Session::encounter_allowed(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana)const{
    if(!skill_context(actor,tick,target))return false;
    const auto& d=scene_.encounter;const auto& c=encounter_;
    const auto* enemy=encounter_enemy();const auto* p=find(player_id);
    if(!p||!enemy)return false;
    if(op==2)return !mana&&!c.health&&!c.collected&&in_melee(scene_,*p,*enemy,1800,d.height);
    return op==1&&(mana==0||mana==4)&&enemy->alive&&!c.player_start&&
      vitals_.mana()>=std::int32_t(mana)*resource_unit&&movement_.stamina>=d.player_cost&&
      in_melee(scene_,*p,*enemy,d.player_range,d.height);
}
bool Session::start_skill(Id actor,std::uint64_t tick,Id target,const SkillConfig& config){
    if(!skill_context(actor,tick,target)||encounter_.player_start)return false;
    const auto* enemy=encounter_enemy();const auto* p=find(player_id);
    if(!p||!enemy||!enemy->alive||!in_melee(scene_,*p,*enemy,scene_.encounter.player_range,scene_.encounter.height))return false;
    auto plan=compile_skill(config,{unsigned(movement_.stamina/resource_unit),unsigned(vitals_.mana()/resource_unit),100,0},encounter_skill_catalog());
    if(!plan||!spend_skill(plan->mana*resource_unit,plan->stamina*resource_unit))return false;
    auto& c=encounter_;c.config=config;c.plan=std::move(*plan);c.player_start=tick_+1;c.player_resolved=false;c.paid_mana=config.mana*resource_unit;
    return true;
}
bool Session::encounter_command(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana){
    if(!encounter_allowed(actor,tick,target,op,mana))return false;
    auto& c=encounter_;
    if(op==2){
        if(!ledger_.collect_encounter_reward(scene_.economy))return false;
        c.collected=true;return true;
    }
    if(!start_skill(actor,tick,target,single_thrust(mana)))return false;
    // Keep the existing single-thrust save representation byte compatible.
    c.config={};return true;
}
void Session::encounter_tick(){
    const auto& d=scene_.encounter;auto& c=encounter_;
    if(!d.enabled())return;
    const auto* player=find(player_id);const auto* raw=encounter_enemy();
    if(!player||!raw)return;
    Entity enemy=*raw;
    if(c.player_start){
        const auto elapsed=tick_-(c.player_start-1);
        if(!vitals_.alive()){
            unsigned remaining=0;for(const auto& s:c.plan.stages)if(s.at>=elapsed)remaining+=s.mana;
            vitals_.restore_mana(remaining*resource_unit);
            c.player_start=0;c.player_resolved=false;c.paid_mana=0;c.config={};c.plan={};
        }else{
            // One immutable paid stage per fixed tick; misses consume released
            // mana, and restoring elapsed time cannot issue a stage twice.
            for(const auto& s:c.plan.stages)if(s.at==elapsed){
                c.player_resolved=true;
                if(enemy.alive&&movement_.ground&&!movement_.swimming&&!movement_.sliding&&
                   !movement_.mantle.source&&!movement_.climb.source&&thrust_contact(scene_,*player,enemy,d)){
                    const auto power=attack_power(d.player_power*s.power/4,s.mana*resource_unit,10,vitals_.momentum());
                    const auto result=power?damage_result(*power,c.health,d.health):std::nullopt;
                    if(result){
                        if(result->remaining)c.health=result->remaining;
                        else if(ledger_.drop_encounter_reward(scene_.economy)){
                            c.health=0;enemy.alive=false;mark(enemy);c.enemy_start=0;c.enemy_resolved=false;
                        }
                    }
                }
            }
            if(elapsed>=c.cast_duration(d)){c.player_start=0;c.player_resolved=false;c.paid_mana=0;c.config={};c.plan={};}
        }
    }
    if(!enemy.alive||!vitals_.alive()){c.enemy_start=0;c.enemy_resolved=false;return;}
    if(c.enemy_start){
        const auto elapsed=tick_-(c.enemy_start-1);
        if(!c.enemy_resolved&&elapsed>=d.contact){
            c.enemy_resolved=true;
            if(slash_contact(scene_,*player,enemy,d))
                apply_player_loss(d.power);
        }
        if(elapsed>=d.duration){
            c.enemy_start=0;c.enemy_resolved=false;
            c.enemy_ready=tick_+std::min<std::uint64_t>(d.cooldown,UINT64_MAX-tick_);
        }
        return;
    }
    // Bounded, single-agent source encounter; use existing world terrain and
    // collision queries, not a renderer or a second authoritative movement engine.
    if(player->x<d.minx||player->x>d.maxx||player->z<d.minz||player->z>d.maxz)return;
    const auto dist=horizontal(*player,enemy);
    if(dist<=d.range){
        if(tick_>=c.enemy_ready&&in_melee(scene_,*player,enemy,d.range,d.height)){
            c.enemy_start=tick_+1;c.enemy_resolved=false;
        }
        return;
    }
    const double travel=std::min(double(d.speed)/tick_hz,dist-d.range*.90);
    Entity next=enemy;
    next.x+=std::lround((player->x-enemy.x)*travel/dist);
    next.z+=std::lround((player->z-enemy.z)*travel/dist);
    if(next.x<d.minx||next.x>d.maxx||next.z<d.minz||next.z>d.maxz)return;
    const auto h=terrain_at(scene_,next.x/1000.,next.z/1000.);
    if(h.height<.12||std::hypot(h.gx,h.gz)>.28||std::abs(h.height-enemy.y/1000.)>.12)return;
    next.y=std::lround(h.height*1000);
    if(!visible(scene_,point(enemy,.55),point(next,.55)))return;
    if(next.x!=enemy.x||next.z!=enemy.z||next.y!=enemy.y)mark(next);
}
}
