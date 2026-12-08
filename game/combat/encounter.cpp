#include "game/application/session.hpp"
#include "game/combat/numbers.hpp"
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
bool valid_phase(std::uint64_t start,bool resolved,std::uint64_t tick,unsigned contact,unsigned duration){
    if(!start)return !resolved;
    if(start-1>tick)return false;
    const auto elapsed=tick-(start-1);
    return elapsed<duration&&resolved==(elapsed>=contact);
}
}
void EncounterState::write(std::ostream& out)const{
    out<<"SBENCOUNTER1 "<<health<<" "<<player_start<<" "<<player_resolved<<" "<<paid_mana<<" "
       <<enemy_start<<" "<<enemy_resolved<<" "<<enemy_ready<<" "<<collected<<"\n";
}
bool EncounterState::read(std::istream& in,const EncounterDefinition& d,std::uint64_t tick){
    std::string tag;EncounterState next;
    if(!(in>>tag>>next.health>>next.player_start>>next.player_resolved>>next.paid_mana>>
         next.enemy_start>>next.enemy_resolved>>next.enemy_ready>>next.collected)||tag!="SBENCOUNTER1"||
       next.health<0||next.health>d.health||(!next.health&&next.enemy_start)||
       (next.collected&&next.health)||(!next.player_start&&next.paid_mana)||
       (next.paid_mana!=0&&next.paid_mana!=4*resource_unit)||
       !valid_phase(next.player_start,next.player_resolved,tick,d.player_contact,d.player_duration)||
       !valid_phase(next.enemy_start,next.enemy_resolved,tick,d.contact,d.duration)||
       (next.enemy_ready>tick&&next.enemy_ready-tick>std::max(d.opening,d.cooldown)))return false;
    *this=next;return true;
}
const Entity* Session::encounter_enemy()const{
    if(!scene_.encounter.enabled())return nullptr;
    auto i=entities_.rows().find(encounter_actor);
    return i==entities_.rows().end()?nullptr:&i->second;
}
bool Session::encounter_allowed(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana)const{
    const auto& d=scene_.encounter;const auto& c=encounter_;
    if(!d.enabled()||actor!=player_id||tick!=tick_||target!=encounter_actor||
       !vitals_.alive()||!movement_.ground||movement_.swimming||movement_.climb.source||
       movement_.mantle.source||movement_.sliding||tick_==UINT64_MAX)return false;
    const auto* enemy=encounter_enemy();const auto* p=find(player_id);
    if(!p||!enemy)return false;
    if(op==2)return !mana&&!c.health&&!c.collected&&in_melee(scene_,*p,*enemy,1800,d.height);
    return op==1&&(mana==0||mana==4)&&enemy->alive&&!c.player_start&&
      vitals_.mana()>=std::int32_t(mana)*resource_unit&&movement_.stamina>=d.player_cost&&
      in_melee(scene_,*p,*enemy,d.player_range,d.height);
}
bool Session::encounter_command(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana){
    if(!encounter_allowed(actor,tick,target,op,mana))return false;
    auto& c=encounter_;
    if(op==2){
        if(!ledger_.collect_encounter_reward(scene_.economy))return false;
        c.collected=true;return true;
    }
    if(!spend_skill(mana*resource_unit,scene_.encounter.player_cost))return false;
    c.player_start=tick_+1;c.player_resolved=false;c.paid_mana=mana*resource_unit;
    return true;
}
void Session::encounter_tick(){
    const auto& d=scene_.encounter;auto& c=encounter_;
    if(!d.enabled())return;
    const auto* player=find(player_id);const auto* raw=encounter_enemy();
    if(!player||!raw)return;
    Entity enemy=*raw;
    if(c.player_start){
        const auto elapsed=tick_-(c.player_start-1);
        if(!c.player_resolved&&elapsed>=d.player_contact){
            c.player_resolved=true;
            if(vitals_.alive()&&enemy.alive&&movement_.ground&&!movement_.swimming&&
               !movement_.mantle.source&&!movement_.climb.source&&in_melee(scene_,*player,enemy,d.player_range,d.height)){
                const auto power=attack_power(d.player_power,c.paid_mana,10,vitals_.momentum());
                const auto result=power?damage_result(*power,c.health,d.health):std::nullopt;
                if(result){
                    if(result->remaining){c.health=result->remaining;}
                    else if(ledger_.drop_encounter_reward(scene_.economy)){
                        c.health=0;enemy.alive=false;mark(enemy);
                        c.enemy_start=0;c.enemy_resolved=false;
                    }
                }
            }
        }
        if(elapsed>=d.player_duration){c.player_start=0;c.player_resolved=false;c.paid_mana=0;}
    }
    if(!enemy.alive||!vitals_.alive()){c.enemy_start=0;c.enemy_resolved=false;return;}
    if(c.enemy_start){
        const auto elapsed=tick_-(c.enemy_start-1);
        if(!c.enemy_resolved&&elapsed>=d.contact){
            c.enemy_resolved=true;
            if(in_melee(scene_,*player,enemy,d.range,d.height))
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
