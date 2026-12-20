#pragma once
#include "game/contracts/authority.hpp"
#include "game/items/source_starter_catalog.hpp"
#include <array>
#include <cstdint>
#include <istream>
#include <map>
#include <set>
#include <ostream>
#include <vector>
#include <string>
#include <utility>
#include <functional>
#include <optional>
namespace sb {
// Immutable original definitions: 1 mugwort, 2 mushroom, 3 dried mugwort.
struct GatherNode {Id id=0;unsigned item=0;std::array<int32_t,3> p{};unsigned min=0,max=0;uint64_t respawn=0;};
// One reusable execution contract. 0=purchase+craft, 1=harvest,
 // 2=first delivery, 3=local craft, 4=herb cargo pickup, 5=herb cargo drop.
 // Routes are immutable source geometry.
struct ProductionPlan {
 Id actor=0,peer=0,node=0;unsigned kind=0,input=0,output=0,price=0,capital=0,product_price=0;
 uint64_t work_ticks=0,travel_ticks=0;
 std::vector<std::array<int32_t,3>> route;
 std::vector<uint64_t> distance;
};
struct SchedulerPolicy {
 Id cook=0;
 std::string input_id,safe,blocked,market,pickup,assistant,partner,travel,purchase,purchase_policy,cooperate,produce,restock_policy,offer_policy,restock,list_goods,rest,craft,trade,supply_need,vendor_need,memorial,cook_action;
 unsigned open=0,close=0,extended=0,break_start=0,break_end=0;
 double duty=0,fatigue=0,supply=0,base=0,trade_weight=0,craft_weight=0,rest_weight=0;
 bool on_break(unsigned minute)const{return minute>=break_start&&minute<break_end;}
 bool working(unsigned minute,bool extended_day)const{
  return minute>=open&&minute<(extended_day?extended:close)&&!(extended_day&&on_break(minute));
 }
};
struct EconomyConfig {
 SchedulerPolicy policy;
 struct RecipeFact {unsigned output=0;std::string recipe,place;};
 std::vector<RecipeFact> recipes;
 const char* recipe(unsigned output)const;
 const char* place(unsigned output)const;
 Id vendor=0,worker=0,reward_owner=0;unsigned player_silver=0,vendor_silver=0,worker_silver=0;
 static constexpr unsigned max_items=255;
 Id smith=0;
 unsigned primary_input=1,primary_output=3,primary_ticks=0,batch=2;
 std::array<bool,max_items+1> traded{false,true,true};
 std::array<unsigned,max_items+1> value{};unsigned product_price=0;
 std::vector<ProductionPlan> plans;
 std::vector<Id> additional_reward_owners;
 bool reward_actor(Id id)const;
 unsigned item_count=3;
 std::vector<GatherNode> nodes;
 std::vector<std::array<int32_t,3>> route;
 std::vector<uint64_t> distance;uint64_t travel_ticks=0;
 bool enabled()const{return vendor!=0;}
 bool persistent()const{return enabled()||reward_owner!=0;}
 void register_primary();
 unsigned quote(Id actor,unsigned item,bool buy)const;
 bool producer(Id actor)const;
};
struct Lot {uint32_t id=0;Id owner=0;unsigned item=0,quality=0,quantity=0;};
// Unique durable weapon records share the lot ledger's owner and serial authority.
// Combat values retain the shared resource unit and millimetre reach;
// rate uses thousandths. No host-supplied weapon stats.
struct DurableWeapon {
 uint32_t id=0;Id owner=0;std::string definition;
 int32_t power=0,rate=0,reach=0;unsigned wear=0,slot=0,quality=50,level=1,grade=1;
};
bool valid_source_item_id(const std::string&);
unsigned preferred_weapon_slot(const std::string&);
bool wand_definition(const std::string&);
// Source trial-definition migration, preserving the instance's other state.
bool migrate_retired_training_weapon(DurableWeapon&);
bool source_training_baseline(const std::string&,DurableWeapon&);
// Source starter-smith import evidence; existing canonical stock/receipt rows
// remain the only live authority after the import.
struct SourceWeaponIdentity {uint32_t record=0;std::string source;};
struct SourceLotOffer {
 Id merchant=0;unsigned item=0;int buy=-1,sell=-1;unsigned minimum=0;
 bool shape_known=false,minimum_present=false;
 std::vector<uint32_t> stock_order;
};
struct SourceDurableOffer {
 Id merchant=0;std::string definition;int buy=-1,sell=-1;unsigned minimum=0;bool minimum_present=false;
 std::vector<uint32_t> stock_order;
};
struct SourceOfferSnapshot {
 int buy=-1,sell=-1;unsigned minimum=0;bool minimum_present=false;
 std::vector<std::string> stock;
 bool operator==(const SourceOfferSnapshot& s)const{
  return buy==s.buy&&sell==s.sell&&minimum==s.minimum&&minimum_present==s.minimum_present&&stock==s.stock;
 }
 bool operator!=(const SourceOfferSnapshot& s)const{return !(*this==s);}
};
struct SourceOfferCommand {
 std::string key,policy;Id actor=0;unsigned item=0;uint64_t tick=0;
 std::optional<SourceOfferSnapshot> expected;SourceOfferSnapshot offer;
 bool operator==(const SourceOfferCommand& q)const{
  return key==q.key&&policy==q.policy&&actor==q.actor&&item==q.item&&tick==q.tick&&expected==q.expected&&offer==q.offer;
 }
};
// OfferUpdate's successful result is exactly the new offer snapshot.
void write_source_offer_command(std::ostream&,const SourceOfferCommand&);
bool read_source_offer_command(std::istream&,SourceOfferCommand&);
struct SourceLotReceipt {
 std::string key,input,output;Id merchant=0;bool buy=false;unsigned quantity=0,price=0,total=0;
};
struct SourceReservationClock {
 uint64_t origin_minute=0,expiry_minute=0;unsigned phase=0;
 std::vector<std::string> expected;
};
struct SourceLotAllocation {uint32_t record=0;unsigned quantity=0;Id merchant=0;unsigned unit_price=0;};
struct SourceLotReservation {
 std::string key,policy;Id actor=0;SourceReservationClock clock;
 std::vector<SourceLotAllocation> allocations;
};
struct SourceOperationAllocation {
 std::string record,expected;unsigned quantity=0;Id merchant=0;unsigned unit_price=0;
 bool operator==(const SourceOperationAllocation& a)const{return record==a.record&&expected==a.expected&&quantity==a.quantity&&merchant==a.merchant&&unit_price==a.unit_price;}
};
struct SourceReservedCommand {
 std::string key,reservation,policy;Id actor=0,recipient=0;uint64_t tick=0;bool purchase=false;
 std::vector<SourceOperationAllocation> allocations;
 bool operator==(const SourceReservedCommand& q)const{return key==q.key&&reservation==q.reservation&&policy==q.policy&&actor==q.actor&&recipient==q.recipient&&tick==q.tick&&purchase==q.purchase&&allocations==q.allocations;}
};
struct SourceReservedResult {
 std::vector<std::pair<std::string,unsigned>> allocations;unsigned total=0;
};
struct SourceReservedReceipt {SourceReservedCommand command;SourceReservedResult result;};
struct SourceProduceCommand {
 std::string key,recipe,reservation,input,expected;Id actor=0;uint64_t tick=0,seed=0;
};
struct SourceProductionReceipt {
 std::string key,recipe,reservation,input,expected,output;Id actor=0;
 uint64_t tick=0,seed=0;unsigned item=0,quality=0;
};
using SourceProductionSummary=std::map<std::pair<Id,std::string>,uint64_t>;
struct SourceSmithOffer {std::string definition;unsigned price=0;uint32_t record=0;std::string receipt;};
struct Harvest {uint64_t ready=0,count=0;};
struct ProductionJob {unsigned plan=0;uint64_t start=0;unsigned stage=0;};
class Ledger {
 uint32_t serial_=1,revision_=0;
 std::map<Id,unsigned> wallets_;
 // Additional original resident wallets exist only in imported source mode.
 std::map<Id,unsigned> source_actor_seeds_;
 bool source_item_allowed(unsigned item)const{return item&& (item<=item_count_||(!source_actor_seeds_.empty()&&item>7&&source_starter_material_value(item)));}
 std::map<uint32_t,Lot> lots_;
 std::map<uint32_t,DurableWeapon> weapons_;
 // Present only when source IDs/order/serial cannot be represented by numeric IDs.
 std::vector<SourceWeaponIdentity> source_weapon_ids_;
 uint64_t source_weapon_serial_=0;
 bool source_lot_mode_=false;
 std::set<uint32_t> source_storage_,source_stock_;
 std::map<std::pair<Id,unsigned>,SourceLotOffer> source_lot_offers_;
 std::map<std::pair<Id,std::string>,SourceDurableOffer> source_durable_offers_;
 bool trade_source_weapon(Id,bool,uint32_t,unsigned,unsigned,uint32_t*);
 std::vector<SourceLotReceipt> source_lot_receipts_;
 std::vector<SourceOfferCommand> source_offer_receipts_;
 bool source_offer_key(const std::string&)const;
 bool validate_source_offer_receipts(const EconomyConfig&)const;
 void unexpose_source_stock(uint32_t);
 void expose_source_stock(uint32_t);
 uint64_t source_lot_pruned_=0;
 std::map<std::string,SourceLotReservation> source_lot_reservations_;
 std::vector<SourceReservedReceipt> source_reserved_receipts_;
 SourceProductionSummary source_production_summary_;
 std::vector<SourceProductionReceipt> source_production_receipts_;
 std::vector<std::string> source_receipt_order_;
 bool source_smith_ordered_=false;
 bool validate_source_receipt_order()const;
 void append_source_receipt_key(const std::string&,bool reserved,bool production=false,bool offer=false);
 bool compact_source_receipts();
 size_t live_smith_receipts()const;
 size_t pruned_smith_receipts()const;
 bool validate_source_production_history(const EconomyConfig&,std::map<Id,uint64_t>&)const;
 bool validate_source_reserved_receipts()const;
 bool valid_source_reserved_command(const SourceReservedCommand&)const;
 bool validate_source_lot_reservations()const;
 unsigned free_lot_quantity(uint32_t)const;
 bool valid_source_lot_receipt(const SourceLotReceipt&)const;
 bool validate_source_lot_receipts()const;
 bool trade_impl(const EconomyConfig&,Id,bool,uint32_t,unsigned,unsigned,uint32_t*);
 uint32_t allocate_source_record();
 bool merge_source_lot(uint32_t,uint32_t* result=nullptr);
 void erase_source_record(uint32_t);
 bool validate_source_lots(const EconomyConfig&)const;
 unsigned source_quarantine_flags_=0;
 std::vector<std::string> source_quarantine_;
 struct Reservation {Id actor;uint64_t expires;std::vector<uint32_t> ids;};
 std::map<std::string,Reservation> reservations_;
 std::map<std::string,SourceReservationClock> source_reservation_clocks_;
 std::set<uint32_t> locked_;
 Id smith_=0;
 std::array<uint32_t,4> stock_ids_{};
 std::array<std::string,4> receipts_{};
 std::map<Id,Harvest> harvests_;
 Id primary_=0;unsigned item_count_=3;
 std::map<Id,ProductionJob> jobs_;
 std::map<Id,uint64_t> produced_;
 // Successful player gathering, not NPC jobs or attempted commands.
 std::array<uint64_t,EconomyConfig::max_items+1> field_knowledge_{};
 bool add(Id,unsigned,unsigned,unsigned,uint32_t* result=nullptr);
 bool take(uint32_t,unsigned);
 bool transfer(uint32_t,Id,unsigned,unsigned,bool expose=false,uint32_t* result=nullptr);
 bool transfer_batch(Id from,Id to,unsigned item,unsigned capacity);
 const Lot* stock(Id,unsigned)const;
public:
 Ledger()=default;
 explicit Ledger(const EconomyConfig&);
 bool attach_region_rewards(const EconomyConfig& c){
  if(!c.enabled()||!c.reward_owner||item_count_+1!=c.item_count||
     !wallets_.emplace(c.reward_owner,0).second)return false;
  item_count_=c.item_count;return true;
 }
 uint32_t revision()const{return revision_;}
 unsigned balance(Id)const;
 bool has_wallet(Id id)const{return wallets_.count(id)!=0;}
 bool add_source_actor(Id,unsigned initial_capital);
 const auto& source_actor_seeds()const{return source_actor_seeds_;}
 const auto& wallets()const{return wallets_;}
 void write_source_actors(std::ostream&)const;
 bool import_source_lots(const EconomyConfig&,const std::vector<Lot>&,const std::map<Id,unsigned>&,
     std::vector<SourceWeaponIdentity>,uint64_t,const std::set<uint32_t>&,const std::set<uint32_t>&,const std::vector<SourceLotOffer>&,const std::vector<SourceLotReceipt>&,const std::vector<SourceReservedReceipt>&,const std::vector<std::string>&,uint64_t pruned=0,const std::vector<SourceOfferCommand>& offer_receipts={},const std::vector<SourceDurableOffer>& durable_offers={});
 bool read_source_lots(std::istream&);
 void write_source_lots(std::ostream&)const;
 bool read_source_lot_receipts(std::istream&);
 void write_source_lot_receipts(std::ostream&)const;
 const auto& source_lot_receipts()const{return source_lot_receipts_;}
 const auto& source_offer_receipts()const{return source_offer_receipts_;}
 std::optional<SourceOfferSnapshot> source_offer(Id,unsigned)const;
 using SourceOfferGuard=std::function<bool(const SourceOfferCommand&,const Ledger&)>;
 bool commit_source_offer(const EconomyConfig&,const SourceOfferCommand&,const SourceOfferGuard&);
 void write_source_offer_history(std::ostream&)const;
 bool read_source_offer_history(std::istream&);
 const auto& source_durable_offers()const{return source_durable_offers_;}
 void write_source_durable_market(std::ostream&)const;
 bool read_source_durable_market(std::istream&);
 bool import_source_lot_reservation(SourceLotReservation);
 bool read_source_lot_reservations(std::istream&);
 void write_source_lot_reservations(std::ostream&)const;
 const auto& source_lot_reservations()const{return source_lot_reservations_;}
 const auto& source_reserved_receipts()const{return source_reserved_receipts_;}
 const auto& source_production_summary()const{return source_production_summary_;}
 const auto& source_production_receipts()const{return source_production_receipts_;}
 const auto& source_receipt_order()const{return source_receipt_order_;}
 bool read_source_receipt_order(std::istream&,bool smith_ordered=false);
 void write_source_receipt_order(std::ostream&)const;
 uint64_t source_pruned_receipts()const{return source_lot_pruned_;}
 bool import_source_production_history(const EconomyConfig&,uint64_t,SourceProductionSummary,std::vector<SourceProductionReceipt>);
 using SourceProduceGuard=std::function<bool(const SourceProduceCommand&,const Ledger&)>;
 bool commit_source_produce(const EconomyConfig&,uint64_t now,const SourceProduceCommand&,const SourceProduceGuard&,SourceProductionReceipt&);
 bool read_source_production_history(std::istream&);
 void write_source_production_history(std::ostream&)const;
 // Trusted policy code is supplied by the caller, never by a save or host.
 using SourcePolicyGuard=std::function<bool(const SourceReservedCommand&,const Ledger&)>;
 bool commit_source_reserved(const EconomyConfig&,uint64_t now,const SourceReservedCommand&,const SourcePolicyGuard&,SourceReservedResult&);
 bool read_source_reserved_receipts(std::istream&);
 void write_source_reserved_receipts(std::ostream&)const;
 unsigned source_lot_reserved_quantity(uint32_t)const;
 bool trade_source_lot(const EconomyConfig&,Id merchant,bool buy,const std::string& input,unsigned quantity,unsigned price,const std::string& request,std::string& result);
 std::string source_record_id(uint32_t)const;
 uint32_t source_record(const std::string&)const;
 bool source_lot_storage(uint32_t id)const{return source_storage_.count(id)!=0;}
 bool source_lot_exposed(uint32_t id)const{return source_stock_.count(id)!=0;}
 unsigned quote(const EconomyConfig&,Id actor,unsigned item,bool buy)const;
 const auto& lots()const{return lots_;}
 const auto& weapons()const{return weapons_;}
 const DurableWeapon* weapon(uint32_t id)const;
 const DurableWeapon* equipped_weapon(Id owner,unsigned slot)const;
 // Trusted import/world creation. Player equip requests only select owned IDs.
 uint32_t register_weapon(DurableWeapon);
 // Trusted original item:N import, only into an untouched compatible ledger.
 bool import_player_weapons(const std::vector<DurableWeapon>&,uint32_t next_serial,unsigned source_balance);
 bool import_smith_weapons(const std::vector<DurableWeapon>&,uint32_t next_serial,unsigned source_balance,Id smith,unsigned smith_balance,const std::vector<SourceSmithOffer>&,bool defer_wallet=false);
 bool reserve_weapons(Id actor,const std::string& key,uint64_t expires,const std::vector<uint32_t>& records);
 bool release_weapons(const std::string& key);
 bool import_source_reservation(Id actor,const std::string& key,const std::vector<uint32_t>& ids,SourceReservationClock);
 bool read_source_reservation_clocks(std::istream&);
 const auto& source_reservation_clocks()const{return source_reservation_clocks_;}
 unsigned release_expired_weapons(uint64_t now,unsigned limit);
 bool equip_weapon(Id owner,uint32_t record,unsigned slot);
 bool equip_single_weapon(Id owner,const std::string& definition);
 bool unequip_weapon(Id owner,const std::string& definition);
 bool open_smith(Id smith);
 const auto& smith_records()const{return stock_ids_;}
 unsigned smith_price(uint32_t record)const;
 bool buy_smith(Id smith,uint32_t record,unsigned price,const std::string& request);
 bool read_smith(std::istream&,Id smith,bool archived=false);
 void write_weapons(std::ostream&)const;
 bool read_weapons(std::istream&,bool reserved=false);
 bool set_source_weapon_identities(std::vector<SourceWeaponIdentity>,uint64_t next);
 bool read_source_weapon_ids(std::istream&);
 // Archived source records are never active holdings, stock, or allocations.
 bool set_source_quarantine(unsigned flags,std::vector<std::string> entries);
 void write_source_quarantine(std::ostream&)const;
 unsigned source_quarantine_flags()const{return source_quarantine_flags_;}
 const auto& source_quarantine()const{return source_quarantine_;}
 std::string source_weapon_id(uint32_t record)const;
 uint32_t source_weapon_record(const std::string&)const;
 uint64_t source_weapon_serial()const{return source_weapon_serial_?source_weapon_serial_:serial_;}
 const auto& harvests()const{return harvests_;}
 uint64_t job()const{return job(primary_).start;}
 unsigned stage()const{return job(primary_).stage;}
 ProductionJob job(Id actor)const;
 const auto& jobs()const{return jobs_;}
 uint64_t produced(Id actor)const;
 uint64_t gather_count(unsigned item)const{return item<field_knowledge_.size()?field_knowledge_[item]:0;}
 unsigned quantity(Id actor,unsigned item)const;
 bool available(Id,uint64_t)const;
 bool gather(const GatherNode&,uint64_t,uint64_t,Id actor=player_id);
 // Trusted encounter lifecycle only. The same canonical quality lot is
 // transferred from the defeated actor's drop to the player's inventory.
 bool drop_encounter_reward(const EconomyConfig&,Id owner=0);
 bool collect_encounter_reward(const EconomyConfig&,Id owner=0);
 bool trade(const EconomyConfig&,Id,bool,uint32_t,unsigned,unsigned);
 bool start_job(const EconomyConfig&,uint64_t,unsigned plan=0);
 void acquire(const EconomyConfig&,bool,uint64_t tick=0,uint64_t seed=0,Id actor=0);
 void finish(const EconomyConfig&,Id actor=0);
 void write(std::ostream&)const;
 bool read(std::istream&,const EconomyConfig&,uint64_t);
};
}
