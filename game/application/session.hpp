#pragma once
#include "engine/entity/registry.hpp"
#include "game/contracts/authority.hpp"
#include "game/world/locomotion.hpp"
#include "game/world/resident_schedule.hpp"
#include "game/progression/vitals.hpp"
#include "game/combat/evade.hpp"
#include "game/combat/reaction.hpp"
#include "game/combat/aim.hpp"
#include "game/combat/skill_cycle.hpp"
#include <string>
#include <map>
#include <utility>
namespace sb {
class Session {
    static constexpr std::size_t max_save_bytes=4*1024*1024;
    Scene scene_;
    void initialize_encounter();
    void place_at_spawn();
    std::uint64_t seed_,secret_,tick_=0,revision_=0,next_id_=4;
    // Registry owns identity/liveness/revision; player coordinates are its
    // millimetre projection, not a second movement authority.
    Registry entities_;
    Locomotion movement_; // root, velocity, contacts, current stamina
    Ledger ledger_; // item ownership, currency and committed transactions
    struct SourceWorldClock {uint64_t origin=0;unsigned phase=0;};
    std::optional<SourceWorldClock> source_clock_;
    std::map<std::string,uint64_t> source_acquired_;
    bool source_acquisition_tracking_=false;
    static std::map<std::string,uint64_t> source_player_quantities(const Ledger&);
    bool source_acquisition_delta(const Ledger&,uint64_t,std::map<std::string,uint64_t>&)const;
    template<class F> auto with_source_acquisition(uint64_t wall_ms,F&& f)->decltype(f(ledger_)){
        if(!source_acquisition_tracking_)return f(ledger_);
        Ledger draft=ledger_;
        const auto result=f(draft);
        if(!result)return result;
        auto stamps=source_acquired_;
        if(!source_acquisition_delta(draft,wall_ms,stamps))return {};
        ledger_=std::move(draft);source_acquired_=std::move(stamps);return result;
    }
    uint64_t resident_clock_tick()const;
    // Bounded source scheduler checkpoint: stationary authored economic jobs
    // and their next decision. Unported decision/travel/other jobs are not
    // silently converted to the legacy periodic production scheduler.
    struct SourceNpcJob {
        Id actor=0;std::string key,action,place,recipe_or_policy,input,expected;
        unsigned kind=0; // 0 decision, 1 produce, 2 purchase, 3 peer stationary work
        uint64_t start=0,due=0,need_tick=0,produce_seed=0;
        uint64_t remaining=0,paused_at=0;bool resumed=false;
        std::array<double,3> point{};
        std::vector<Point3> route;double route_length=0;
        std::optional<SourceOfferCommand> offer_update;
        double duty=0,fatigue=0,affinity=0;std::optional<uint64_t> cooperation_tick;
        bool default_dialogue=false;
        std::map<std::string,double> extra_needs;
        Id peer_worker=0,cooperation_peer=0;
        std::string peer_job;
        Id merchant=0;unsigned price=0;
        std::string last_key,last_action,last_reason;uint64_t last_tick=0,backoff=0;bool last_ok=false;
    };
    struct SourceScheduler {
        uint64_t world_tick=0,next_serial=1,seed=0;
        bool region_present=false;
        std::map<std::string,unsigned> signals;
        std::map<Id,SourceNpcJob> jobs;
    };
    std::optional<SourceScheduler> source_scheduler_;
    bool import_source_scheduler_json(const std::string&);
    bool validate_source_scheduler(bool imported)const;
    void write_source_scheduler(std::ostream&)const;
    bool read_source_scheduler(std::istream&,unsigned format=1);
    bool reserve_source_production(SourceNpcJob&,const std::string&,uint64_t,uint64_t);
    bool source_vendor_at_market(const SourceNpcJob&,uint64_t,bool work_only)const;
    std::vector<Point3> source_bench_route(const Point3&,bool reverse=true)const;
    bool source_market_destination(const SourceNpcJob&,uint64_t)const;
    bool reserve_source_purchase(SourceNpcJob&,const std::string&,uint64_t);
    static Point3 source_route_sample(const SourceNpcJob&,double,Point3* velocity=nullptr);
    bool valid_source_travel(const SourceNpcJob&)const;
    bool start_source_travel(SourceNpcJob&,const std::string&,uint64_t);
    bool source_carpenter_at_work(const SourceNpcJob&,uint64_t)const;
    bool source_joint_peer(const SourceNpcJob&,uint64_t,uint64_t,const std::string&,bool arrived)const;
    bool plan_source_joint(SourceNpcJob&,const std::string&,uint64_t,uint64_t remaining=0);
    void source_cooperate(SourceNpcJob&,SourceNpcJob&,uint64_t,bool explicit_peer);
    bool plan_source_offer(SourceNpcJob&,const std::string&,uint64_t,uint64_t remaining=0);
    bool source_offer_at_work(const SourceNpcJob&,const SourceOfferCommand&,uint64_t)const;
    void update_source_needs(SourceNpcJob&,uint64_t);
    void source_scheduler_tick();
    PlayerVitals vitals_; // health, mana, momentum and derived resource limits
    DodgeState dodge_;
    CombatReaction reaction_;
    AimCast aim_;
    SkillCycle cycle_;
    CycleActor cycle_actor()const;
    std::uint32_t cycle_equipment_key()const;
    void sync_cycle();
    CastWeapon combat_weapon()const;
    bool valid_cast_weapon()const;
    void begin_aim_stage(AimInput,unsigned);
    void advance_aim(Move);
    bool can_cast(Id,std::uint64_t)const;
    void clear_cast();
    void cancel_cast_after_release();
    void receive_encounter_contact(const Entity&,std::int32_t);
    void advance_player(Move);
    EncounterState encounter_;
    std::map<Id,EncounterEnemyState> encounter_others_;
    Id cast_target_=0;
    EncounterEnemyState* mutable_enemy_state(Id);
    void encounter_tick();
    void economy_tick();
    std::map<std::pair<Id,std::uint32_t>,std::uint64_t> counters_;
    void mark(Entity);
public:
    Session(Scene scene,std::uint64_t world_seed,std::uint64_t private_seed);
    std::uint64_t tick() const {return tick_;}
    // Original logical minute, separate from the monotonic simulation tick.
    uint64_t source_game_minute()const;
    unsigned source_game_phase()const;
    const auto& source_acquired_at()const{return source_acquired_;}
    const auto& source_scheduler()const{return source_scheduler_;}
    // Trusted scheduler controls; exact job identity and source logical time.
    bool pause_source_npc(Id,const std::string&);
    // True means the resume request was processed; resumed distinguishes a new running job from the source unavailable transition.
    bool resume_source_npc(Id,const std::string&,bool* resumed=nullptr);
    Revision revision() const {return revision_;}
    const Entity* find(Id id) const {return entities_.find(id);}
    std::vector<Entity> changes(Revision after) const {return entities_.changes(after);}
    const Scene& scene() const {return scene_;}
    const Locomotion& movement() const {return movement_;}
    const PlayerVitals& vitals() const {return vitals_;}
    const DodgeState& dodge()const{return dodge_;}
    const CombatReaction& reaction()const{return reaction_;}
    const AimCast& aim()const{return aim_;}
    bool start_aimed_skill(Id,std::uint64_t,const SkillConfig&,AimInput);
    bool update_aim(Id,std::uint64_t,AimInput);
    // Source skill cycle (createSkillCycle) bound per equipped weapon record
    // (SkillLibrary equipmentKey). Equip validates live for the current key and
    // resets the cursor; an empty slot list unbinds. Refused while a paid plan
    // is active. cast() starts the current slot through the aimed paid
    // executor with release-callback semantics. Each step reloads the cycle
    // when the equipment key's binding changes (Combat.cycleFor).
    const SkillCycle& skill_cycle()const{return cycle_;}
    std::optional<LegacyCyclePreview> preview_legacy_cycle(const SkillConfig&)const;
    bool save_cycle_entry(Id,std::uint64_t,const std::u16string& id,const std::u16string& name,const std::vector<CycleSlot>&);
    bool equip_cycle_entry(Id,std::uint64_t,const std::u16string& id);
    bool remove_cycle_entry(Id,std::uint64_t,const std::u16string& id);
    bool equip_skill_cycle(Id actor,std::uint64_t tick,const std::vector<CycleSlot>& slots);
    bool reset_skill_cycle(Id actor,std::uint64_t tick);
    bool cast_skill_cycle(Id actor,std::uint64_t tick,AimInput input);
    bool request_dodge(Id actor,std::uint64_t tick,int x,int z);
    const EncounterState& encounter()const{return encounter_;}
    const Entity* encounter_enemy(Id id=encounter_actor)const;
    const EncounterEnemyState* enemy_state(Id id)const;
    std::optional<EncounterRigidPose> encounter_live_pose()const;
    double encounter_live_yaw()const;
    Id cast_target()const{return cast_target_;}
    Id encounter_focus(unsigned op=1)const;
    // op 1: registered player skill (mana 0 or 4); op 2: collect source drop.
    bool encounter_command(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana=0,uint64_t wall_ms=0);
    bool encounter_allowed(Id actor,std::uint64_t tick,Id target,unsigned op,unsigned mana=0) const;
    bool start_skill(Id actor,std::uint64_t tick,Id target,const SkillConfig&);
    bool skill_context(Id actor,std::uint64_t tick,Id target)const;
    // Trusted progression/import boundary, not a host command. A paid plan
    // keeps its validation profile until completion or cancellation.
    bool set_player_profile(const PlayerProfile& p){return !encounter_.player_start&&vitals_.set_profile(movement_,p);}
    // Trusted executor only; no raw resource mutation in the public host ABI.
    bool spend_skill(std::int32_t mana,std::int32_t stamina){return vitals_.spend(movement_,mana,stamina);}
    std::int32_t apply_player_loss(std::int32_t amount){return vitals_.lose_health(amount);}
    void gain_player_momentum(std::int32_t amount){vitals_.add_momentum(amount);}
    Result step(Move,double forced_speed=-1);
    bool respawn();
    ResidentView target_view(const TownTarget& t) const;
    bool open_smith(Id actor,uint64_t tick,Id target);
    bool buy_smith(Id actor,uint64_t tick,Id target,uint32_t record,unsigned price,const std::string& request,uint64_t wall_ms=0);
    const Ledger& ledger()const{return ledger_;}
    // Durable items are created only by trusted world/import systems.
    uint32_t register_weapon(DurableWeapon w,uint64_t wall_ms=0){
        if(!scene_.economy.persistent()||encounter_.player_start)return 0;
        return with_source_acquisition(wall_ms,[&](Ledger& l){return l.register_weapon(std::move(w));});
    }
    // Trusted owned allocations only. Expiry is explicit, after the due tick.
    bool reserve_weapons(Id actor,const std::string& key,uint64_t expires,const std::vector<uint32_t>& records){
        return scene_.economy.persistent()&&ledger_.reserve_weapons(actor,key,expires,records);
    }
    bool release_weapons(const std::string& key){return ledger_.release_weapons(key);}
    // Trusted world policy entry point; not exposed through the host command ABI.
    bool commit_source_reserved(const SourceReservedCommand& q,const Ledger::SourcePolicyGuard& guard,SourceReservedResult& result,uint64_t wall_ms=0){
        if(!scene_.economy.enabled())return false;
        SourceReservedResult next;
        if(!with_source_acquisition(wall_ms,[&](Ledger& l){return l.commit_source_reserved(scene_.economy,tick_,q,guard,next);}))return false;
        result=std::move(next);return true;
    }
    bool commit_source_produce(const SourceProduceCommand& q,const Ledger::SourceProduceGuard& guard,SourceProductionReceipt& result){
        return scene_.economy.enabled()&&ledger_.commit_source_produce(scene_.economy,tick_,q,guard,result);
    }
    unsigned release_expired_weapons(unsigned limit=32){return ledger_.release_expired_weapons(tick_,limit);}
    bool equip_weapon(Id actor,uint64_t tick,uint32_t record,unsigned slot){return actor==player_id&&tick==tick_&&ledger_.equip_weapon(actor,record,slot);}
    bool equip_single_weapon(Id actor,uint64_t tick,const std::string& definition){return actor==player_id&&tick==tick_&&ledger_.equip_single_weapon(actor,definition);}
    bool unequip_weapon(Id actor,uint64_t tick,const std::string& definition){return actor==player_id&&tick==tick_&&ledger_.unequip_weapon(actor,definition);}
    CastWeapon current_weapon()const{return combat_weapon();}
    Id nearby_gather()const;
    bool economy_command(Id actor,uint64_t tick,uint32_t revision,unsigned op,Id target,uint32_t lot,unsigned quantity,unsigned price,uint64_t wall_ms=0);
    const TownTarget* nearby_target() const;
    const TownTarget* interact(Id actor,std::uint64_t tick,Id target) const;
    // Shared producer readiness and spatial admission for offers and transactions.
    bool trade_reachable(Id actor,uint64_t tick,Id target) const;
    // Trusted world systems only; not part of the untrusted host command ABI.
    Id spawn_fixture(std::int32_t x,std::int32_t z);
    bool erase_fixture(Id);
    std::uint64_t draw(Id,std::uint32_t domain);
    std::string save() const;
    // Atomic decode/validate/commit. A narrower caller can impose numeric
    // admission limits without copying the entire current Session first.
    bool restore(const std::string&,std::uint64_t max_tick=UINT64_MAX,Revision max_revision=UINT64_MAX);
    // Trusted fresh-session import of original JSON player profile only.
    // Does not import world, equipment or transactions; never a host command.
    bool import_source_profile_json(const std::string&);
    // Trusted source economy subset (durable records, supported town lots,
    // receipts and locks). Refuses unrepresentable source state.
    bool import_source_weapons_json(const std::string&);
    bool import_source_profile_and_weapons_json(const std::string&);
};
}
