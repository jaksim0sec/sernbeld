#include "game/items/ledger.hpp"
#include <algorithm>
#include <set>
#include <tuple>
#include <iomanip>
namespace sb {
namespace {constexpr unsigned cap=1000000;constexpr uint32_t max_lots=4096;constexpr unsigned herb_batch=2;}
unsigned preferred_weapon_slot(const std::string& id){
 if(id=="training_bow"||id=="skeleton_archer_bow")return 2;
 if(id=="training_sword"||id=="training_greatsword"||id=="training_wand"||
    id=="skeleton_soldier_sword"||id=="skeleton_mage_staff"||id=="skeleton_king_open_grimoire"||
    id=="apprentice_dagger"||id=="woodcutter_axe")return 1;
 return 0;
}
bool wand_definition(const std::string& id){
 return id=="training_wand"||id=="skeleton_mage_staff"||id=="skeleton_king_open_grimoire";
}
namespace {
bool valid_weapon(const DurableWeapon& w){
 return preferred_weapon_slot(w.definition)&&w.power>=0&&w.rate>=0&&w.reach>=0&&
        w.wear<=100&&w.slot<=2&&w.quality<=100&&w.level>0&&w.grade<6;
}
}
const DurableWeapon* Ledger::weapon(uint32_t id)const{
 auto i=weapons_.find(id);return i==weapons_.end()?nullptr:&i->second;
}
const DurableWeapon* Ledger::equipped_weapon(Id owner,unsigned slot)const{
 if(!slot||slot>2)return nullptr;
 for(const auto& [id,w]:weapons_)if(w.owner==owner&&w.slot==slot)return &w;
 return nullptr;
}
uint32_t Ledger::register_weapon(DurableWeapon w){
 if(w.id||w.slot||!valid_weapon(w)||!wallets_.count(w.owner)||weapons_.size()>=max_lots||
    serial_==UINT32_MAX||revision_>=UINT32_MAX-100)return 0;
 const auto id=allocate_source_record();if(!id)return 0;
 w.id=id;weapons_.emplace(id,std::move(w));++revision_;return id;
}
// shared-items.js validId, bounded for canonical authority saves.
bool valid_source_item_id(const std::string& key){
 if(key.empty()||key.size()>128||key.front()<'a'||key.front()>'z')return false;
 bool separator=false;
 for(char c:key){
  if((c>='a'&&c<='z')||(c>='0'&&c<='9')||c=='_')separator=false;
  else if(!separator&&(c=='.'||c==':'||c=='/'||c=='-'))separator=true;
  else return false;
 }
 return !separator;
}
namespace {bool operation_id(const std::string& key){return valid_source_item_id(key);}}
bool Ledger::reserve_weapons(Id actor,const std::string& key,uint64_t expires,const std::vector<uint32_t>& ids){
 // Unique, immutable records only. Owner and inventory availability are
 // the only varying allocation fields. Revisit on transfer or wear edits.
 if(!operation_id(key)||source_lot_reservations_.count(key)||expires>9007199254740991ULL||ids.empty()||ids.size()>weapons_.size())return false;
 auto prior=reservations_.find(key);
 if(prior!=reservations_.end()){
  const auto& r=prior->second;
  return r.actor==actor&&r.expires==expires&&r.ids==ids;
 }
 if(revision_>=UINT32_MAX-100)return false;
 std::set<uint32_t> batch;
 for(auto id:ids){
  const auto* w=weapon(id);
  if(!w||w->owner!=actor||w->slot||locked_.count(id)||source_lot_reserved_quantity(id)||!batch.insert(id).second)return false;
 }
 reservations_.emplace(key,Reservation{actor,expires,ids});
 locked_.insert(batch.begin(),batch.end());++revision_;return true;
}
bool Ledger::release_weapons(const std::string& key){
 if(!operation_id(key))return false;
 auto lot=source_lot_reservations_.find(key);
 if(lot!=source_lot_reservations_.end()){
  if(revision_>=UINT32_MAX-100)return false;
  source_lot_reservations_.erase(lot);++revision_;return true;
 }
 auto it=reservations_.find(key);
 if(it==reservations_.end())return true;
 if(revision_>=UINT32_MAX-100)return false;
 for(auto id:it->second.ids)locked_.erase(id);
 source_reservation_clocks_.erase(key);reservations_.erase(it);++revision_;return true;
}
namespace {
bool source_reservation_deadline(const SourceReservationClock& c,uint64_t& out){
 constexpr uint64_t safe=9007199254740991ULL;
 if(c.origin_minute>safe||c.expiry_minute>safe||c.phase>=tick_hz)return false;
 if(c.expiry_minute<c.origin_minute){out=0;return true;}
 const auto delta=c.expiry_minute-c.origin_minute;
 if(delta>(safe-(tick_hz-1-c.phase))/tick_hz)return false;
 out=delta*tick_hz+(tick_hz-1-c.phase);return true;
}
bool valid_source_expectations(const SourceReservationClock& c,size_t count){
 if(c.expected.size()!=count)return false;
 for(const auto& s:c.expected){
  if(s.empty()||s.size()>4096||s.front()!='{'||s.back()!='}')return false;
  for(unsigned char ch:s)if(ch<32)return false;
 }
 return true;
}
}
bool Ledger::import_source_reservation(Id actor,const std::string& key,const std::vector<uint32_t>& ids,SourceReservationClock clock){
 uint64_t deadline;
 if(reservations_.count(key)||!source_reservation_deadline(clock,deadline)||
    !valid_source_expectations(clock,ids.size())||!reserve_weapons(actor,key,deadline,ids))return false;
 source_reservation_clocks_.emplace(key,std::move(clock));return true;
}
bool Ledger::read_source_reservation_clocks(std::istream& in){
 size_t n;
 if(!(in>>n)||!n||n>reservations_.size()||!source_reservation_clocks_.empty())return false;
 std::map<std::string,SourceReservationClock> clocks;
 for(size_t i=0;i<n;++i){
  std::string key;SourceReservationClock clock;uint64_t deadline;size_t count;
  if(!(in>>key>>clock.origin_minute>>clock.expiry_minute>>clock.phase>>count))return false;
  auto r=reservations_.find(key);
  if(r==reservations_.end()||count!=r->second.ids.size()||clocks.count(key)||
     !source_reservation_deadline(clock,deadline)||deadline!=r->second.expires)return false;
  clock.expected.resize(count);
  for(auto& s:clock.expected)if(!(in>>std::quoted(s)))return false;
  if(!valid_source_expectations(clock,count))return false;
  clocks.emplace(std::move(key),std::move(clock));
 }
 source_reservation_clocks_=std::move(clocks);return true;
}
unsigned Ledger::source_lot_reserved_quantity(uint32_t id)const{
 unsigned total=0;
 for(const auto& [key,r]:source_lot_reservations_)for(const auto& a:r.allocations)
  if(a.record==id)total+=a.quantity;
 return total;
}
unsigned Ledger::free_lot_quantity(uint32_t id)const{
 const auto i=lots_.find(id);if(i==lots_.end())return 0;
 const auto reserved=source_lot_reserved_quantity(id);
 return reserved<=i->second.quantity?i->second.quantity-reserved:0;
}
bool Ledger::validate_source_lot_reservations()const{
 if(!source_lot_mode_)return source_lot_reservations_.empty();
 if(source_lot_reservations_.size()>max_lots)return false;
 std::map<uint32_t,uint64_t> totals;
 for(const auto& [key,r]:source_lot_reservations_){
  uint64_t deadline;
  const bool market=!r.policy.empty();
  if(key!=r.key||!operation_id(key)||reservations_.count(key)||!wallets_.count(r.actor)||
     (market&&!operation_id(r.policy))||!source_reservation_deadline(r.clock,deadline)||
     r.allocations.empty()||r.allocations.size()>lots_.size()+weapons_.size()||!valid_source_expectations(r.clock,r.allocations.size()))return false;
  std::set<uint32_t> seen;
  for(const auto& a:r.allocations){
   auto l=lots_.find(a.record);
   if(!a.quantity||!seen.insert(a.record).second)return false;
   if(l==lots_.end()){
    const auto* w=weapon(a.record);
    if(!w||w->slot||locked_.count(a.record)||a.quantity!=1||++totals[a.record]>1)return false;
    if(market){
     if(a.merchant==r.actor||w->owner!=a.merchant||!source_stock_.count(a.record)||
        !source_durable_offers_.count({a.merchant,w->definition}))return false;
    }else if(w->owner!=r.actor||a.merchant||a.unit_price)return false;
    continue;
   }
   if(market){
    // A restored market lock may be stale. Preserve its original quote
    // and policy; neither authorizes a purchase until that policy runs.
    if(a.merchant==r.actor||a.merchant!=l->second.owner||!source_stock_.count(a.record)||
       !source_lot_offers_.count({a.merchant,l->second.item}))return false;
   }else if(a.merchant||a.unit_price||l->second.owner!=r.actor)return false;
   auto& total=totals[a.record];total+=a.quantity;
   if(total>l->second.quantity)return false;
  }
 }
 return true;
}
bool Ledger::import_source_lot_reservation(SourceLotReservation r){
 if(!source_lot_mode_||source_lot_reservations_.count(r.key)||revision_>=UINT32_MAX-100)return false;
 const auto key=r.key;
 source_lot_reservations_.emplace(key,std::move(r));
 if(!validate_source_lot_reservations()){source_lot_reservations_.erase(key);return false;}
 ++revision_;return true;
}
bool Ledger::valid_source_reserved_command(const SourceReservedCommand& q)const{
 if(!operation_id(q.key)||!operation_id(q.reservation)||!operation_id(q.policy)||!wallets_.count(q.actor)||
    q.tick>9007199254740991ULL||q.allocations.empty()||q.allocations.size()>max_lots||
    (q.purchase?q.recipient!=q.actor:(!wallets_.count(q.recipient)||q.actor==q.recipient)))return false;
 std::set<std::string> seen;
 for(const auto& a:q.allocations){
  if(!operation_id(a.record)||!seen.insert(a.record).second||!a.quantity||a.quantity>cap||a.expected.empty()||
     a.expected.size()>4096||a.expected.front()!='{'||a.expected.back()!='}'||
     (q.purchase?(!wallets_.count(a.merchant)||a.merchant==q.actor):(a.merchant||a.unit_price)))return false;
  for(unsigned char ch:a.expected)if(ch<32)return false;
 }
 return true;
}
bool Ledger::validate_source_reserved_receipts()const{
 if(!source_lot_mode_)return source_reserved_receipts_.empty();
 // All supported receipt categories share the original retention bound.
 if(source_reserved_receipts_.size()+source_lot_receipts_.size()+source_production_receipts_.size()+source_offer_receipts_.size()+live_smith_receipts()>200)return false;
 std::set<std::string> keys;
 for(const auto& r:source_reserved_receipts_){
  const auto& q=r.command;
  if(!valid_source_reserved_command(q)||!keys.insert(q.key).second||std::find(receipts_.begin(),receipts_.end(),q.key)!=receipts_.end()||
     std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& t){return t.key==q.key;})||
     r.result.allocations.size()!=q.allocations.size())return false;
  uint64_t total=0;
  for(size_t i=0;i<q.allocations.size();++i){
   const auto& a=q.allocations[i];const auto& b=r.result.allocations[i];
   if(!operation_id(b.first)||a.quantity!=b.second)return false;
   total+=uint64_t(a.quantity)*a.unit_price;if(total>cap)return false;
  }
  if(total!=r.result.total)return false;
 }
 return true;
}
namespace {
const EconomyConfig::RecipeFact* find_recipe(const EconomyConfig& c,unsigned output){
 // legacy scenes without SBRECIPE1
 static const EconomyConfig::RecipeFact legacy[]={
  {3,"starter:craft:starter_dried_mugwort","alchemy"},
  {4,"starter:craft:starter_grip_wrap","work_workshop_07"},
  {5,"starter:craft:starter_dried_wave_cap","work_stall_04"},
  {6,"starter:mushroom_stew","restaurant"}
 };
 if(c.recipes.empty()){
  for(const auto& row:legacy)if(row.output==output)return &row;
 }else{
  for(const auto& row:c.recipes)if(row.output==output)return &row;
 }
 return nullptr;
}
}
const char* EconomyConfig::recipe(unsigned output)const{
 const auto* row=find_recipe(*this,output);
 return row?row->recipe.c_str():nullptr;
}
const char* EconomyConfig::place(unsigned output)const{
 const auto* row=find_recipe(*this,output);
 return row?row->place.c_str():nullptr;
}
bool Ledger::validate_source_production_history(const EconomyConfig& c,std::map<Id,uint64_t>& counts)const{
 if(!source_lot_mode_)return source_production_summary_.empty()&&source_production_receipts_.empty()&&!pruned_smith_receipts();
 constexpr uint64_t safe=9007199254740991ULL;
 auto recipe_plan=[&](Id actor,const std::string& recipe,unsigned output){
  return std::any_of(c.plans.begin(),c.plans.end(),[&](const auto& p){
   const auto* name=c.recipe(p.output);
   return (p.kind==0||p.kind==3)&&p.actor==actor&&name&&recipe==name&&(!output||output==p.output);
  });
 };
 uint64_t compact=0;
 for(const auto& [key,n]:source_production_summary_){
  if(!n||n>safe-compact||!recipe_plan(key.first,key.second,0))return false;
  compact+=n;counts[key.first]+=n;
 }
 if(pruned_smith_receipts()>source_lot_pruned_||compact>source_lot_pruned_-pruned_smith_receipts()||source_production_receipts_.size()>200)return false;
 std::set<std::string> keys;
 for(const auto& t:source_production_receipts_){
  if(!operation_id(t.key)||!keys.insert(t.key).second||!recipe_plan(t.actor,t.recipe,t.item)||
     (!t.reservation.empty()&&!operation_id(t.reservation))||!operation_id(t.input)||!operation_id(t.output)||
     t.tick>safe||t.seed>safe||t.quality>100||t.expected.empty()||t.expected.size()>4096||
     t.expected.front()!='{'||t.expected.back()!='}'||std::find(receipts_.begin(),receipts_.end(),t.key)!=receipts_.end()||
     std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& r){return r.key==t.key;})||
     std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==t.key;}))return false;
  for(unsigned char ch:t.expected)if(ch<32)return false;
  if(counts[t.actor]>=safe)return false;++counts[t.actor];
 }
 return true;
}
bool Ledger::commit_source_produce(const EconomyConfig& c,uint64_t now,const SourceProduceCommand& q,const SourceProduceGuard& guard,SourceProductionReceipt& result){
 if(!source_lot_mode_||!operation_id(q.key)||source_offer_key(q.key)||!operation_id(q.recipe)||!operation_id(q.reservation)||
    !operation_id(q.input)||!wallets_.count(q.actor)||q.actor==player_id||q.tick>9007199254740991ULL||q.seed>9007199254740991ULL)return false;
 for(const auto& r:source_production_receipts_)if(r.key==q.key){
  if(r.actor!=q.actor||r.recipe!=q.recipe||r.reservation!=q.reservation||r.tick!=q.tick||
     r.seed!=q.seed||r.input!=q.input||r.expected!=q.expected)return false;
  result=r;return true;
 }
 if(!guard||revision_>=UINT32_MAX-100||std::find(receipts_.begin(),receipts_.end(),q.key)!=receipts_.end()||
    std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& r){return r.key==q.key;})||
    std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==q.key;}))return false;
 const auto plan=std::find_if(c.plans.begin(),c.plans.end(),[&](const auto& p){
  const auto* recipe=c.recipe(p.output);
  return p.actor==q.actor&&(p.kind==0||p.kind==3)&&recipe&&q.recipe==recipe;
 });
 if(plan==c.plans.end()||quantity(q.actor,plan->output))return false;
 const auto it=source_lot_reservations_.find(q.reservation);if(it==source_lot_reservations_.end())return false;
 const auto& lock=it->second;uint64_t deadline;
 if(lock.actor!=q.actor||!lock.policy.empty()||lock.allocations.size()!=1||lock.clock.expected.size()!=1||
    !source_reservation_deadline(lock.clock,deadline)||lock.clock.expiry_minute<lock.clock.origin_minute||now>deadline||
    q.tick!=lock.clock.origin_minute+(now+lock.clock.phase)/tick_hz)return false;
 const auto& a=lock.allocations.front();const auto l=lots_.find(a.record);
 if(l==lots_.end()||l->second.owner!=q.actor||l->second.item!=plan->input||a.quantity!=1||a.merchant||a.unit_price||
    q.input!=source_record_id(a.record)||q.expected!=lock.clock.expected.front()||
    source_lot_reserved_quantity(a.record)>l->second.quantity||produced(q.actor)>=9007199254740991ULL)return false;
 try{if(!guard(q,*this))return false;}catch(...){return false;}
 Ledger draft=*this;draft.source_lot_reservations_.erase(q.reservation);
 const auto quality=l->second.quality;uint32_t survivor=0;
 if(!draft.take(a.record,1)||!draft.add(q.actor,plan->output,quality,1,&survivor))return false;
 SourceProductionReceipt receipt;
 receipt.key=q.key;receipt.recipe=q.recipe;receipt.reservation=q.reservation;receipt.actor=q.actor;
 receipt.tick=q.tick;receipt.seed=q.seed;receipt.input=q.input;receipt.expected=q.expected;
 receipt.output=draft.source_record_id(survivor);receipt.item=plan->output;receipt.quality=quality;
 if(receipt.output.empty())return false;
 ++draft.produced_[q.actor];++draft.revision_;
 draft.append_source_receipt_key(q.key,false,true);draft.source_production_receipts_.push_back(receipt);
 std::map<Id,uint64_t> counts;
 if(!draft.compact_source_receipts()||!draft.validate_source_lots(c)||!draft.validate_source_lot_reservations()||
    !draft.validate_source_production_history(c,counts)||!draft.validate_source_reserved_receipts()||!draft.validate_source_receipt_order())return false;
 result=std::move(receipt);*this=std::move(draft);return true;
}
bool Ledger::import_source_production_history(const EconomyConfig& c,uint64_t pruned,SourceProductionSummary summary,std::vector<SourceProductionReceipt> receipts){
 if(!source_lot_mode_||source_lot_pruned_||!source_production_summary_.empty()||!source_production_receipts_.empty()||!produced_.empty()||
    pruned>9007199254740991ULL-200)return false;
 Ledger draft=*this;draft.source_lot_pruned_=pruned;draft.source_production_summary_=std::move(summary);draft.source_production_receipts_=std::move(receipts);
 std::map<Id,uint64_t> counts;
 if(!draft.validate_source_production_history(c,counts)||!draft.validate_source_reserved_receipts())return false;
 draft.produced_=std::move(counts);++draft.revision_;*this=std::move(draft);return true;
}
size_t Ledger::live_smith_receipts()const{
 return std::count_if(receipts_.begin(),receipts_.end(),[](const auto& key){return !key.empty()&&key!="~";});
}
size_t Ledger::pruned_smith_receipts()const{
 return std::count(receipts_.begin(),receipts_.end(),"~");
}
namespace {
bool valid_offer_snapshot(const SourceOfferSnapshot& s){
 if(s.buy< -1||s.sell< -1||s.buy>int(cap)||s.sell>int(cap)||s.minimum>100||
    (!s.minimum_present&&s.minimum)||s.stock.size()>max_lots)return false;
 std::set<std::string> ids;
 for(const auto& id:s.stock)if(!operation_id(id)||!ids.insert(id).second)return false;
 return true;
}
void write_offer_snapshot(std::ostream& out,const SourceOfferSnapshot& s){
 out<<s.buy<<" "<<s.sell<<" "<<s.minimum<<" "<<s.minimum_present<<" "<<s.stock.size();
 for(const auto& id:s.stock)out<<" "<<id;
}
bool read_offer_snapshot(std::istream& in,SourceOfferSnapshot& s){
 size_t n;unsigned present;
 if(!(in>>s.buy>>s.sell>>s.minimum>>present>>n)||present>1||n>max_lots)return false;
 s.minimum_present=present!=0;s.stock.resize(n);
 for(auto& id:s.stock)if(!(in>>id))return false;
 return valid_offer_snapshot(s);
}
bool valid_offer_command(const EconomyConfig& c,const SourceOfferCommand& q){
 if(!operation_id(q.key)||q.tick>9007199254740991ULL||!q.actor||q.actor==player_id||
    !valid_offer_snapshot(q.offer)||!q.offer.minimum_present||(q.expected&&!valid_offer_snapshot(*q.expected)))return false;
 if(q.policy=="starter:restock_mugwort"){
  if(q.actor!=c.vendor||q.item!=1||!q.expected||q.expected->buy<=0||q.offer.buy!=q.expected->buy||
     q.offer.sell!=q.expected->sell||q.offer.minimum!=q.expected->minimum||q.offer.stock.size()<=q.expected->stock.size())return false;
  return std::all_of(q.expected->stock.begin(),q.expected->stock.end(),[&](const auto& id){return std::find(q.offer.stock.begin(),q.offer.stock.end(),id)!=q.offer.stock.end();});
 }
 if(q.policy!="starter:occupation_offer"||q.offer.sell!=-1||q.offer.minimum||q.offer.stock.empty())return false;
 return std::any_of(c.plans.begin(),c.plans.end(),[&](const auto& p){
  return (p.kind==0||p.kind==3)&&p.actor==q.actor&&p.output==q.item&&p.product_price&&int(p.product_price)==q.offer.buy;
 });
}
}
void write_source_offer_command(std::ostream& out,const SourceOfferCommand& q){
 out<<q.key<<" "<<q.policy<<" "<<q.actor<<" "<<q.item<<" "<<q.tick<<" "<<bool(q.expected)<<" ";
 if(q.expected){write_offer_snapshot(out,*q.expected);out<<" ";}
 write_offer_snapshot(out,q.offer);
}
bool read_source_offer_command(std::istream& in,SourceOfferCommand& q){
 unsigned prior;
 if(!(in>>q.key>>q.policy>>q.actor>>q.item>>q.tick>>prior)||prior>1||!operation_id(q.key)||!operation_id(q.policy))return false;
 if(prior){SourceOfferSnapshot s;if(!read_offer_snapshot(in,s))return false;q.expected=std::move(s);}else q.expected.reset();
 return read_offer_snapshot(in,q.offer);
}
bool Ledger::source_offer_key(const std::string& key)const{
 return std::any_of(source_offer_receipts_.begin(),source_offer_receipts_.end(),[&](const auto& q){return q.key==key;});
}
std::optional<SourceOfferSnapshot> Ledger::source_offer(Id actor,unsigned item)const{
 auto i=source_lot_offers_.find({actor,item});if(i==source_lot_offers_.end())return {};
 const auto& o=i->second;SourceOfferSnapshot result;
 result.buy=o.buy;result.sell=o.sell;result.minimum=o.minimum;result.minimum_present=o.shape_known?o.minimum_present:o.minimum!=0;
 if(o.shape_known){for(auto id:o.stock_order)result.stock.push_back(source_record_id(id));}
 else for(const auto& row:source_weapon_ids_){
  auto l=lots_.find(row.record);if(l!=lots_.end()&&l->second.owner==actor&&l->second.item==item&&source_stock_.count(row.record))result.stock.push_back(row.source);
 }
 return result;
}
bool Ledger::validate_source_offer_receipts(const EconomyConfig& c)const{
 if(!source_lot_mode_)return source_offer_receipts_.empty();
 std::set<std::string> keys;
 for(const auto& q:source_offer_receipts_){
  if(!wallets_.count(q.actor)||!valid_offer_command(c,q)||!keys.insert(q.key).second||
     std::find(receipts_.begin(),receipts_.end(),q.key)!=receipts_.end()||
     std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& r){return r.key==q.key;})||
     std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==q.key;})||
     std::any_of(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& r){return r.key==q.key;}))return false;
 }
 return true;
}
bool Ledger::commit_source_offer(const EconomyConfig& c,const SourceOfferCommand& q,const SourceOfferGuard& guard){
 if(!source_lot_mode_||!valid_offer_command(c,q))return false;
 for(const auto& old:source_offer_receipts_)if(old.key==q.key)return old==q;
 if(!guard||revision_>=UINT32_MAX-100||!wallets_.count(q.actor)||source_offer(q.actor,q.item)!=q.expected||
    std::find(receipts_.begin(),receipts_.end(),q.key)!=receipts_.end()||
    std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& r){return r.key==q.key;})||
    std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==q.key;})||
    std::any_of(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& r){return r.key==q.key;}))return false;
 std::vector<uint32_t> ids;std::set<uint32_t> keep;
 for(const auto& name:q.offer.stock){
  const auto id=source_record(name);auto l=lots_.find(id);
  if(l==lots_.end()||l->second.owner!=q.actor||l->second.item!=q.item)return false;
  ids.push_back(id);keep.insert(id);
 }
 // Source locks prevent removal or changing price/minimum of exposed stock.
 if(q.expected)for(const auto& name:q.expected->stock){
  const auto id=source_record(name);
  for(const auto& [key,lock]:source_lot_reservations_)for(const auto& allocation:lock.allocations)
   if(allocation.record==id&&allocation.merchant&&(!keep.count(id)||q.offer.buy!=q.expected->buy||q.offer.minimum!=q.expected->minimum))return false;
 }
 try{if(!guard(q,*this))return false;}catch(...){return false;}
 Ledger draft=*this;
 if(q.expected)for(const auto& name:q.expected->stock)draft.unexpose_source_stock(draft.source_record(name));
 SourceLotOffer o;o.merchant=q.actor;o.item=q.item;o.buy=q.offer.buy;o.sell=q.offer.sell;o.minimum=q.offer.minimum;
 o.shape_known=true;o.minimum_present=q.offer.minimum_present;o.stock_order=ids;
 draft.source_lot_offers_[{q.actor,q.item}]=std::move(o);
 for(auto id:ids)draft.source_stock_.insert(id);
 draft.append_source_receipt_key(q.key,false,false,true);draft.source_offer_receipts_.push_back(q);++draft.revision_;
 if(!draft.compact_source_receipts()||!draft.validate_source_lots(c)||!draft.validate_source_offer_receipts(c)||
    !draft.validate_source_lot_reservations()||!draft.validate_source_reserved_receipts()||!draft.validate_source_receipt_order())return false;
 *this=std::move(draft);return true;
}
void Ledger::write_source_offer_history(std::ostream& out)const{
 const auto shapes=std::count_if(source_lot_offers_.begin(),source_lot_offers_.end(),[](const auto& row){return row.second.shape_known;});
 if(!shapes&&source_offer_receipts_.empty())return;
 out<<"SBOFFERHIST1 "<<shapes<<" "<<source_offer_receipts_.size()<<"\n";
 for(const auto& [key,o]:source_lot_offers_)if(o.shape_known){
  out<<o.merchant<<" "<<o.item<<" "<<o.minimum_present<<" "<<o.stock_order.size();
  for(auto id:o.stock_order)out<<" "<<id;out<<"\n";
 }
 for(const auto& q:source_offer_receipts_){write_source_offer_command(out,q);out<<"\n";}
}
bool Ledger::read_source_offer_history(std::istream& in){
 size_t shapes,n;if(!source_lot_mode_||!(in>>shapes>>n)||(!shapes&&!n)||shapes>source_lot_offers_.size()||n>200)return false;
 for(size_t i=0;i<shapes;++i){
  Id actor;unsigned item,present;size_t m;
  if(!(in>>actor>>item>>present>>m)||present>1||m>max_lots)return false;
  auto o=source_lot_offers_.find({actor,item});if(o==source_lot_offers_.end()||o->second.shape_known)return false;
  o->second.shape_known=true;o->second.minimum_present=present!=0;o->second.stock_order.resize(m);
  for(auto& id:o->second.stock_order)if(!(in>>id)||!id)return false;
 }
 source_offer_receipts_.resize(n);
 for(auto& q:source_offer_receipts_)if(!read_source_offer_command(in,q))return false;
 return true;
}
bool Ledger::validate_source_receipt_order()const{
 if(source_receipt_order_.empty())return !source_smith_ordered_&&(source_offer_receipts_.empty()||(source_lot_receipts_.empty()&&source_reserved_receipts_.empty()&&source_production_receipts_.empty()&&!live_smith_receipts()));
 if(!source_lot_mode_||(source_smith_ordered_&&!smith_))return false;
 std::set<std::string> expected;
 if(source_smith_ordered_)for(const auto& key:receipts_)if(!key.empty()&&key!="~"&&!expected.insert(key).second)return false;
 for(const auto& r:source_lot_receipts_)if(!expected.insert(r.key).second)return false;
 for(const auto& r:source_reserved_receipts_)if(!expected.insert(r.command.key).second)return false;
 for(const auto& r:source_production_receipts_)if(!expected.insert(r.key).second)return false;
 for(const auto& r:source_offer_receipts_)if(!expected.insert(r.key).second)return false;
 if(source_receipt_order_.size()!=expected.size())return false;
 for(const auto& key:source_receipt_order_)if(!expected.erase(key))return false;
 // A category's local order is also significant for canonical replay.
 auto subsequence=[&](const auto& rows,auto key){
  size_t index=0;
  for(const auto& id:source_receipt_order_)if(index<rows.size()&&id==key(rows[index]))++index;
  return index==rows.size();
 };
 return subsequence(source_lot_receipts_,[](const auto& r){return r.key;})&&
        subsequence(source_reserved_receipts_,[](const auto& r){return r.command.key;})&&
        subsequence(source_production_receipts_,[](const auto& r){return r.key;})&&subsequence(source_offer_receipts_,[](const auto& r){return r.key;});
}
void Ledger::append_source_receipt_key(const std::string& key,bool reserved,bool production,bool offer){
 if(source_receipt_order_.empty()){
  const bool other=offer?(!source_lot_receipts_.empty()||!source_reserved_receipts_.empty()||!source_production_receipts_.empty()):
       !source_offer_receipts_.empty()||(production?(!source_lot_receipts_.empty()||!source_reserved_receipts_.empty()):
       (reserved?!source_lot_receipts_.empty():!source_reserved_receipts_.empty())||!source_production_receipts_.empty());
  if(!other)return;
  for(const auto& r:source_lot_receipts_)source_receipt_order_.push_back(r.key);
  for(const auto& r:source_reserved_receipts_)source_receipt_order_.push_back(r.command.key);
  for(const auto& r:source_production_receipts_)source_receipt_order_.push_back(r.key);
  for(const auto& r:source_offer_receipts_)source_receipt_order_.push_back(r.key);
 }
 source_receipt_order_.push_back(key);
}
bool Ledger::compact_source_receipts(){
 const size_t count=source_lot_receipts_.size()+source_reserved_receipts_.size()+source_production_receipts_.size()+source_offer_receipts_.size();
 const size_t smith_count=live_smith_receipts();
 if(count+smith_count<=200)return true;
 // A pruned purchase retains only sold-stock proof, not its request key.
 // It no longer participates in idempotency or the live receipt count.
 if(smith_count&&!source_smith_ordered_)return false;
 const size_t drop=count+smith_count-120;
 if(source_lot_pruned_>9007199254740991ULL-drop)return false;
 std::vector<std::string> order=source_receipt_order_;
 if(order.empty()){
  if(!source_lot_receipts_.empty())for(const auto& r:source_lot_receipts_)order.push_back(r.key);
  if(!source_reserved_receipts_.empty())for(const auto& r:source_reserved_receipts_)order.push_back(r.command.key);
  if(!source_production_receipts_.empty())for(const auto& r:source_production_receipts_)order.push_back(r.key);
  for(const auto& r:source_offer_receipts_)order.push_back(r.key);
 }
 if(order.size()!=count+smith_count)return false;
 for(size_t i=0;i<drop;++i){
  const auto& key=order[i];
  const auto smith=std::find(receipts_.begin(),receipts_.end(),key);
  if(smith!=receipts_.end()){*smith="~";continue;}
  const auto lot=std::find_if(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& t){return t.key==key;});
  if(lot!=source_lot_receipts_.end()){source_lot_receipts_.erase(lot);continue;}
  const auto operation=std::find_if(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& t){return t.command.key==key;});
  if(operation!=source_reserved_receipts_.end()){source_reserved_receipts_.erase(operation);continue;}
  const auto offer=std::find_if(source_offer_receipts_.begin(),source_offer_receipts_.end(),[&](const auto& t){return t.key==key;});
  if(offer!=source_offer_receipts_.end()){source_offer_receipts_.erase(offer);continue;}
  const auto production=std::find_if(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& t){return t.key==key;});
  if(production==source_production_receipts_.end())return false;
  auto& n=source_production_summary_[{production->actor,production->recipe}];
  if(n>=9007199254740991ULL)return false;
  ++n;source_production_receipts_.erase(production);
 }
 source_lot_pruned_+=drop;
 source_smith_ordered_=live_smith_receipts()!=0;
 if(!source_smith_ordered_&&unsigned(!source_lot_receipts_.empty())+unsigned(!source_reserved_receipts_.empty())+unsigned(!source_production_receipts_.empty())+unsigned(!source_offer_receipts_.empty())<2)
  source_receipt_order_.clear();
 else source_receipt_order_.assign(order.begin()+drop,order.end());
 return true;
}
void Ledger::write_source_receipt_order(std::ostream& out)const{
 if(source_receipt_order_.empty())return;
 out<<(source_smith_ordered_?"SBRECEIPTORDER2 ":"SBRECEIPTORDER1 ")<<source_receipt_order_.size()<<"\n";
 for(const auto& key:source_receipt_order_)out<<key<<"\n";
}
bool Ledger::read_source_receipt_order(std::istream& in,bool smith_ordered){
 size_t n;
 if(!source_lot_mode_||!source_receipt_order_.empty()||!(in>>n)||!n||n>200)return false;
 source_smith_ordered_=smith_ordered;source_receipt_order_.resize(n);
 for(auto& key:source_receipt_order_)if(!(in>>key)||!operation_id(key))return false;
 return validate_source_receipt_order();
}
void Ledger::write_source_production_history(std::ostream& out)const{
 if(source_production_summary_.empty()&&source_production_receipts_.empty())return;
 out<<"SBPRODHIST1 "<<source_production_summary_.size()<<" "<<source_production_receipts_.size()<<"\n";
 for(const auto& [key,n]:source_production_summary_)out<<key.first<<" "<<key.second<<" "<<n<<"\n";
 for(const auto& t:source_production_receipts_)
  out<<t.key<<" "<<t.actor<<" "<<t.recipe<<" "<<(t.reservation.empty()?"-":t.reservation)<<" "<<t.tick<<" "<<t.seed<<" "<<t.input<<" "<<std::quoted(t.expected)<<" "<<t.output<<" "<<t.item<<" "<<t.quality<<"\n";
}
bool Ledger::read_source_production_history(std::istream& in){
 size_t n,m;
 if(!source_lot_mode_||!source_production_summary_.empty()||!source_production_receipts_.empty()||!(in>>n>>m)||
    (!n&&!m)||n>max_lots||m>200)return false;
 for(size_t i=0;i<n;++i){
  Id actor;std::string recipe;uint64_t count;
  if(!(in>>actor>>recipe>>count)||!source_production_summary_.emplace(std::make_pair(actor,recipe),count).second)return false;
 }
 source_production_receipts_.resize(m);
 for(auto& t:source_production_receipts_){
  if(!(in>>t.key>>t.actor>>t.recipe>>t.reservation>>t.tick>>t.seed>>t.input>>std::quoted(t.expected)>>t.output>>t.item>>t.quality))return false;
  if(t.reservation=="-")t.reservation.clear();
 }
 return true;
}
bool Ledger::commit_source_reserved(const EconomyConfig& c,uint64_t now,const SourceReservedCommand& q,const SourcePolicyGuard& guard,SourceReservedResult& result){
 if(!source_lot_mode_||!valid_source_reserved_command(q)||source_offer_key(q.key))return false;
 for(const auto& r:source_reserved_receipts_)if(r.command.key==q.key){
  if(!(r.command==q))return false;
  result=r.result;return true;
 }
 if(!guard||revision_>=UINT32_MAX-100||std::find(receipts_.begin(),receipts_.end(),q.key)!=receipts_.end()||
    std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& t){return t.key==q.key;})||
    std::any_of(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& t){return t.key==q.key;}))return false;
 auto it=source_lot_reservations_.find(q.reservation);if(it==source_lot_reservations_.end())return false;
 const auto& lock=it->second;uint64_t deadline;
 if(lock.actor!=q.actor||q.purchase!=!lock.policy.empty()||(q.purchase&&q.policy!=lock.policy)||
    !source_reservation_deadline(lock.clock,deadline)||lock.clock.expiry_minute<lock.clock.origin_minute||now>deadline||
    q.tick!=lock.clock.origin_minute+(now+lock.clock.phase)/tick_hz||q.allocations.size()!=lock.allocations.size())return false;
 uint64_t total=0;std::map<Id,uint64_t> sellers;
 for(size_t i=0;i<q.allocations.size();++i){
  const auto& a=q.allocations[i];const auto& b=lock.allocations[i];
  if(a.record!=source_record_id(b.record)||a.quantity!=b.quantity||a.merchant!=b.merchant||a.unit_price!=b.unit_price||a.expected!=lock.clock.expected[i])return false;
  const auto l=lots_.find(b.record);
  if(l==lots_.end()){
   const auto* w=weapon(b.record);
   if(!w||w->owner!=(q.purchase?a.merchant:q.actor)||w->slot||a.quantity!=1||locked_.count(b.record)||
      source_lot_reserved_quantity(b.record)!=1)return false;
   const auto smith_record=std::find(stock_ids_.begin(),stock_ids_.end(),b.record);
   if(smith_record!=stock_ids_.end()&&receipts_[smith_record-stock_ids_.begin()].empty())return false;
   if(q.purchase){
    const auto offer=source_durable_offers_.find({a.merchant,w->definition});
    if(offer==source_durable_offers_.end()||!source_stock_.count(b.record)||offer->second.buy!=int(a.unit_price)||w->quality<offer->second.minimum)return false;
    total+=a.unit_price;sellers[a.merchant]+=a.unit_price;
    if(total>cap||sellers[a.merchant]>cap-balance(a.merchant))return false;
   }
  }else{
   if(l->second.owner!=(q.purchase?a.merchant:q.actor)||a.quantity>l->second.quantity||
      a.quantity>free_lot_quantity(b.record)+b.quantity)return false;
   if(q.purchase){
    const auto offer=source_lot_offers_.find({a.merchant,l->second.item});
    if(!source_stock_.count(b.record)||offer==source_lot_offers_.end()||
       offer->second.buy<0||unsigned(offer->second.buy)!=a.unit_price||
       l->second.quality<offer->second.minimum||quote(c,a.merchant,l->second.item,true)!=a.unit_price)return false;
    const uint64_t cost=uint64_t(a.quantity)*a.unit_price;total+=cost;sellers[a.merchant]+=cost;
    if(total>cap||sellers[a.merchant]>cap-balance(a.merchant))return false;
   }
  }
 }
 if(total>balance(q.actor))return false;
 try{if(!guard(q,*this))return false;}catch(...){return false;}
 Ledger draft=*this;draft.source_lot_reservations_.erase(q.reservation);
 SourceReservedResult moved;moved.total=static_cast<unsigned>(total);
 for(const auto& b:lock.allocations){
  uint32_t survivor=b.record;
  if(draft.lots_.count(b.record)){
   if(!draft.transfer(b.record,q.recipient,b.quantity,0,false,&survivor))return false;
  }else{
   auto& w=draft.weapons_.at(b.record);draft.unexpose_source_stock(b.record);w.owner=q.recipient;w.slot=0;draft.source_storage_.erase(b.record);
  }
  const auto output=draft.source_record_id(survivor);if(output.empty())return false;
  moved.allocations.emplace_back(output,b.quantity);
 }
 draft.wallets_.at(q.actor)-=moved.total;
 for(const auto& [seller,cost]:sellers)draft.wallets_.at(seller)+=static_cast<unsigned>(cost);
 draft.append_source_receipt_key(q.key,true);draft.source_reserved_receipts_.push_back({q,moved});++draft.revision_;
 if(!draft.compact_source_receipts()||!draft.validate_source_lots(c)||!draft.validate_source_lot_reservations()||!draft.validate_source_reserved_receipts()||!draft.validate_source_receipt_order())return false;
 result=std::move(moved);*this=std::move(draft);return true;
}
void Ledger::write_source_reserved_receipts(std::ostream& out)const{
 if(source_reserved_receipts_.empty())return;
 out<<"SBRESRECEIPTS1 "<<source_reserved_receipts_.size()<<"\n";
 for(const auto& r:source_reserved_receipts_){
  const auto& q=r.command;
  out<<q.key<<" "<<q.reservation<<" "<<q.policy<<" "<<q.actor<<" "<<q.recipient<<" "<<q.tick<<" "<<q.purchase<<" "<<q.allocations.size()<<" "<<r.result.total<<"\n";
  for(size_t i=0;i<q.allocations.size();++i){
   const auto& a=q.allocations[i];const auto& b=r.result.allocations[i];
   out<<a.record<<" "<<a.quantity<<" "<<a.merchant<<" "<<a.unit_price<<" "<<std::quoted(a.expected)<<" "<<b.first<<" "<<b.second<<"\n";
  }
 }
}
bool Ledger::read_source_reserved_receipts(std::istream& in){
 size_t n,total=0;
 if(!source_lot_mode_||!source_reserved_receipts_.empty()||!(in>>n)||!n||n>200)return false;
 for(size_t i=0;i<n;++i){
  SourceReservedReceipt r;auto& q=r.command;size_t count;unsigned purchase;
  if(!(in>>q.key>>q.reservation>>q.policy>>q.actor>>q.recipient>>q.tick>>purchase>>count>>r.result.total)||
     purchase>1||!count||count>max_lots||total+count>4*max_lots)return false;
  total+=count;q.purchase=purchase!=0;q.allocations.resize(count);r.result.allocations.resize(count);
  for(size_t j=0;j<count;++j){
   auto& a=q.allocations[j];auto& b=r.result.allocations[j];
   if(!(in>>a.record>>a.quantity>>a.merchant>>a.unit_price>>std::quoted(a.expected)>>b.first>>b.second))return false;
  }
  source_reserved_receipts_.push_back(std::move(r));
 }
 return true;
}
void Ledger::write_source_lot_reservations(std::ostream& out)const{
 if(source_lot_reservations_.empty())return;
 out<<"SBLOTLOCKS1 "<<source_lot_reservations_.size()<<"\n";
 for(const auto& [key,r]:source_lot_reservations_){
  out<<key<<" "<<r.actor<<" "<<(r.policy.empty()?"-":r.policy)<<" "<<r.clock.origin_minute<<" "<<r.clock.expiry_minute<<" "<<r.clock.phase<<" "<<r.allocations.size()<<"\n";
  for(size_t i=0;i<r.allocations.size();++i){
   const auto& a=r.allocations[i];
   out<<a.record<<" "<<a.quantity<<" "<<a.merchant<<" "<<a.unit_price<<" "<<std::quoted(r.clock.expected[i])<<"\n";
  }
 }
}
bool Ledger::read_source_lot_reservations(std::istream& in){
 size_t n;
 if(!source_lot_mode_||!source_lot_reservations_.empty()||!(in>>n)||!n||n>max_lots)return false;
 size_t allocations=0;
 for(size_t i=0;i<n;++i){
  SourceLotReservation r;size_t count;
  if(!(in>>r.key>>r.actor>>r.policy>>r.clock.origin_minute>>r.clock.expiry_minute>>r.clock.phase>>count)||
     !operation_id(r.key)||!count||count>max_lots||allocations+count>4*max_lots)return false;
  allocations+=count;if(r.policy=="-")r.policy.clear();
  r.allocations.resize(count);r.clock.expected.resize(count);
  for(size_t j=0;j<count;++j){
   auto& a=r.allocations[j];
   if(!(in>>a.record>>a.quantity>>a.merchant>>a.unit_price>>std::quoted(r.clock.expected[j])))return false;
  }
  const auto key=r.key;
  if(!source_lot_reservations_.emplace(key,std::move(r)).second)return false;
 }
 // Live lots are read later from the existing ledger rows.
 return true;
}
unsigned Ledger::release_expired_weapons(uint64_t now,unsigned limit){
 // Source reservations already expired on import must remain locked until
 // the explicit release operation, including at native tick zero.
 std::vector<std::tuple<unsigned,uint64_t,std::string>> due;
 for(const auto& [key,r]:reservations_){
  const auto c=source_reservation_clocks_.find(key);
  if(c!=source_reservation_clocks_.end()&&c->second.expiry_minute<c->second.origin_minute)
   due.emplace_back(0,c->second.expiry_minute,key);
  else if(r.expires<now)due.emplace_back(1,r.expires,key);
 }
 for(const auto& [key,r]:source_lot_reservations_){
  uint64_t deadline;
  if(!source_reservation_deadline(r.clock,deadline))continue;
  if(r.clock.expiry_minute<r.clock.origin_minute)due.emplace_back(0,r.clock.expiry_minute,key);
  else if(deadline<now)due.emplace_back(1,deadline,key);
 }
 std::sort(due.begin(),due.end());
 unsigned count=0;
 for(const auto& entry:due){
  if(count==limit||!release_weapons(std::get<2>(entry)))break;
  ++count;
 }
 return count;
}
bool Ledger::equip_weapon(Id owner,uint32_t record,unsigned slot){
 auto i=weapons_.find(record);
 if(i==weapons_.end()||i->second.owner!=owner||i->second.wear==100||locked_.count(record)||source_lot_reserved_quantity(record)||!slot||slot>2||
    revision_>=UINT32_MAX-100)return false;
 for(auto& [id,w]:weapons_)if(w.owner==owner&&w.slot==slot)w.slot=0;
 i->second.slot=slot;source_storage_.erase(record);++revision_;return true;
}
bool Ledger::equip_single_weapon(Id owner,const std::string& definition){
 const auto slot=preferred_weapon_slot(definition);
 if(!slot||revision_>=UINT32_MAX-100)return false;
 DurableWeapon* selected=nullptr;
 auto consider=[&](DurableWeapon& w){
  if(w.owner==owner&&w.definition==definition&&w.wear<100&&!locked_.count(w.id)&&!source_lot_reserved_quantity(w.id))
   if(!selected||(!selected->slot&&w.slot))selected=&w;
 };
 if(source_weapon_serial_){for(const auto& row:source_weapon_ids_){auto it=weapons_.find(row.record);if(it!=weapons_.end())consider(it->second);}}
 else for(auto& entry:weapons_)consider(entry.second);
 if(!selected)return false;
 for(auto& [id,w]:weapons_)if(w.owner==owner)w.slot=0;
 selected->slot=slot;source_storage_.erase(selected->id);++revision_;return true;
}
bool Ledger::unequip_weapon(Id owner,const std::string& definition){
 if(!wallets_.count(owner)||!preferred_weapon_slot(definition)||revision_>=UINT32_MAX-100)return false;
 for(auto& [id,w]:weapons_)if(w.owner==owner&&w.definition==definition)w.slot=0;
 ++revision_;return true;
}
namespace {
// createTrainingDefinitions + seedMerchant. The pinned item oracle checks
// price, grade, quality and instance stats for each one-off offer.
struct TrainingOffer {const char* definition;unsigned price;int power,rate,reach;};
constexpr TrainingOffer offers[]={
 {"training_sword",3,720,1600,2100},{"training_greatsword",5,1200,1000,2200},
 {"training_bow",4,600,1400,2100},{"training_wand",4,600,1400,1700}
};
constexpr unsigned smith_capital=100;
bool pristine_smith_instance(const DurableWeapon& w,const TrainingOffer& offer){
 return w.power==offer.power&&w.rate==offer.rate&&w.reach==offer.reach&&w.quality==50&&
        w.grade==0&&w.level==1&&w.wear==0;
}
bool valid_smith_instance(const DurableWeapon& w,const TrainingOffer& offer,Id smith,bool sold,bool transferable=false){
 // Receipt identity, definition, ownership and price remain invariant.
 // Only unsold stock must still equal the original authored instance.
 return valid_weapon(w)&&w.definition==offer.definition&&(sold?(transferable?w.owner!=smith:w.owner==player_id):w.owner==smith)&&
        (sold||(!w.slot&&pristine_smith_instance(w,offer)));
}
}
bool source_training_baseline(const std::string& definition,DurableWeapon& w){
 for(const auto& o:offers)if(definition==o.definition){
  w.definition=o.definition;w.power=o.power;w.rate=o.rate;w.reach=o.reach;w.grade=0;return true;
 }
 return false;
}
bool migrate_retired_training_weapon(DurableWeapon& w){
 constexpr const char* retired[]={"apprentice_sword","trial_greatsword","trial_bow","trial_wand"};
 for(unsigned i=0;i<4;++i)if(w.definition==retired[i]){
  const auto& o=offers[i];w.definition=o.definition;w.power=o.power;w.rate=o.rate;w.reach=o.reach;w.grade=0;return true;
 }
 return false;
}
bool Ledger::import_player_weapons(const std::vector<DurableWeapon>& records,uint32_t next_serial,unsigned source_balance){
 // A source wallet must already agree with this world's conserved supply.
 // General money/merchant/receipt migration is not this component's job.
 if(serial_!=1||revision_||smith_||source_quarantine_flags_||!source_quarantine_.empty()||!weapons_.empty()||!lots_.empty()||!reservations_.empty()||
    !jobs_.empty()||!wallets_.count(player_id)||balance(player_id)!=source_balance||
    !next_serial||next_serial==UINT32_MAX||records.size()>max_lots)return false;
 std::map<uint32_t,DurableWeapon> draft;std::set<unsigned> slots;uint32_t previous=0;
 for(const auto& w:records){
  if(!wallets_.count(w.owner)||(w.owner!=player_id&&w.slot)||w.id<=previous||w.id>=next_serial||!valid_weapon(w)||
     (w.slot&&!slots.insert(w.slot).second))return false;
  previous=w.id;draft.emplace(w.id,w);
 }
 weapons_=std::move(draft);serial_=next_serial;revision_=static_cast<uint32_t>(records.size());return true;
}
bool Ledger::import_smith_weapons(const std::vector<DurableWeapon>& records,uint32_t next_serial,unsigned source_balance,Id smith,unsigned smith_balance,const std::vector<SourceSmithOffer>& source_offers,bool defer_wallet){
 if(serial_!=1||revision_||smith_||source_quarantine_flags_||!source_quarantine_.empty()||!weapons_.empty()||!lots_.empty()||!reservations_.empty()||
    !jobs_.empty()||!wallets_.count(player_id)||!smith||wallets_.count(smith)||
    !next_serial||next_serial==UINT32_MAX||records.size()>max_lots||source_offers.size()!=4)return false;
 std::map<uint32_t,DurableWeapon> draft;std::set<std::pair<Id,unsigned>> occupied;uint32_t previous=0;
 for(const auto& w:records){
  if((w.owner!=smith&&!wallets_.count(w.owner))||(w.owner!=player_id&&w.slot)||w.id<=previous||w.id>=next_serial||!valid_weapon(w)||
     (w.slot&&!occupied.emplace(w.owner,w.slot).second))return false;
  previous=w.id;draft.emplace(w.id,w);
 }
 std::array<uint32_t,4> stock{};std::array<std::string,4> receipts{};
 std::set<uint32_t> used_records;std::set<std::string> used_requests;unsigned spent=0,sold=0;
 for(unsigned i=0;i<stock.size();++i){
  const auto& expected=offers[i];
  const auto it=std::find_if(source_offers.begin(),source_offers.end(),[&](const auto& o){return o.definition==expected.definition;});
  if(it==source_offers.end()||it->price!=expected.price||!used_records.insert(it->record).second)return false;
  auto record=draft.find(it->record);if(record==draft.end())return false;
  const auto& w=record->second;const bool bought=!it->receipt.empty();
  if(!valid_smith_instance(w,expected,smith,bought,defer_wallet))return false;
  if(bought){if(it->receipt=="~"){if(!defer_wallet)return false;}else if(!operation_id(it->receipt)||!used_requests.insert(it->receipt).second)return false;spent+=it->price;++sold;}
  stock[i]=it->record;receipts[i]=it->receipt;
 }
 for(const auto& entry:draft)if(entry.second.owner==smith&&!used_records.count(entry.first))return false;
 if(smith_balance!=smith_capital+spent||(!defer_wallet&&(balance(player_id)<spent||source_balance!=balance(player_id)-spent)))return false;
 Ledger next=*this;
 // In a mixed source history the earlier lot sale may fund this purchase.
 // Install ownership/stock proof now, and replay all money legs together.
 if(!defer_wallet)next.wallets_[player_id]=source_balance;
 next.wallets_.emplace(smith,defer_wallet?smith_capital:smith_balance);
 next.smith_=smith;next.stock_ids_=stock;next.receipts_=std::move(receipts);next.weapons_=std::move(draft);
 next.serial_=next_serial;next.revision_=static_cast<uint32_t>(records.size())+sold;
 *this=std::move(next);return true;
}
bool Ledger::open_smith(Id smith){
 if(smith_)return smith_==smith;
 if(!smith||wallets_.count(smith)||!wallets_.count(player_id))return false;
 Ledger next=*this;
 next.smith_=smith;next.wallets_[smith]=smith_capital;
 for(unsigned i=0;i<next.stock_ids_.size();++i){
  const auto& o=offers[i];
  DurableWeapon w{0,smith,o.definition,o.power,o.rate,o.reach,0,0,50,1,0};
  next.stock_ids_[i]=next.register_weapon(w);
  if(!next.stock_ids_[i])return false;
 }
 *this=std::move(next);return true;
}
unsigned Ledger::smith_price(uint32_t record)const{
 for(unsigned i=0;i<stock_ids_.size();++i)
  if(record&&stock_ids_[i]==record&&receipts_[i].empty())return offers[i].price;
 return 0;
}
bool Ledger::buy_smith(Id smith,uint32_t record,unsigned price,const std::string& request){
 if(!smith_||smith!=smith_||!operation_id(request)||source_offer_key(request)||std::any_of(source_lot_receipts_.begin(),source_lot_receipts_.end(),[&](const auto& r){return r.key==request;})||std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==request;})||std::any_of(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& r){return r.key==request;}))return false;
 for(unsigned i=0;i<receipts_.size();++i)
  if(receipts_[i]==request)return stock_ids_[i]==record&&offers[i].price==price;
 if(!price||smith_price(record)!=price||balance(player_id)<price||revision_>=UINT32_MAX-100)return false;
 const auto& w=weapons_.at(record);
 if(w.owner!=smith||w.slot||locked_.count(record)||source_lot_reserved_quantity(record))return false;
 const auto index=std::find(stock_ids_.begin(),stock_ids_.end(),record)-stock_ids_.begin();
 Ledger draft=*this;
 if(source_lot_mode_){
  if(!draft.source_smith_ordered_){
   const auto smith_count=live_smith_receipts();
   // An old source-lot save may omit the historical smith chronology.
   // Preserve it on read, but never invent an ordering for multiple
   // pre-extension purchases mixed with other receipt categories.
   if(smith_count>1||(smith_count&&(!source_lot_receipts_.empty()||!source_reserved_receipts_.empty()||!source_production_receipts_.empty()||!source_offer_receipts_.empty())))return false;
   if(smith_count==1)for(const auto& key:receipts_)if(!key.empty()&&key!="~")draft.source_receipt_order_.push_back(key);
   if(draft.source_receipt_order_.empty()){
    for(const auto& row:source_lot_receipts_)draft.source_receipt_order_.push_back(row.key);
    for(const auto& row:source_reserved_receipts_)draft.source_receipt_order_.push_back(row.command.key);
    for(const auto& row:source_production_receipts_)draft.source_receipt_order_.push_back(row.key);
    for(const auto& row:source_offer_receipts_)draft.source_receipt_order_.push_back(row.key);
   }
   draft.source_smith_ordered_=true;
  }
  draft.source_receipt_order_.push_back(request);
 }
 draft.receipts_[index]=request;draft.weapons_.at(record).owner=player_id;draft.source_storage_.erase(record);
 draft.wallets_.at(player_id)-=price;draft.wallets_.at(smith)+=price;++draft.revision_;
 if(!draft.compact_source_receipts()||!draft.validate_source_reserved_receipts()||!draft.validate_source_receipt_order())return false;
 *this=std::move(draft);return true;
}
bool Ledger::read_smith(std::istream& in,Id smith,bool archived){
 if(!smith||wallets_.count(smith))return false;
 std::set<std::string> keys;
 for(unsigned i=0;i<stock_ids_.size();++i){
  auto& key=receipts_[i];
  if(!(in>>stock_ids_[i]>>key)||!stock_ids_[i])return false;
  if(key=="-")key.clear();
  else if(key=="~"){if(!archived)return false;}
  else if(!operation_id(key)||!keys.insert(key).second)return false;
 }
 smith_=smith;wallets_[smith]=smith_capital;return true;
}
std::string Ledger::source_record_id(uint32_t record)const{
 if(!weapon(record)&&!lots_.count(record))return {};
 if(source_weapon_serial_)for(const auto& row:source_weapon_ids_)if(row.record==record)return row.source;
 return "item:"+std::to_string(record);
}
uint32_t Ledger::source_record(const std::string& source)const{
 if(source_weapon_serial_)for(const auto& row:source_weapon_ids_)if(row.source==source)return row.record;
 if(!source_weapon_serial_)for(const auto& entry:weapons_)if(source=="item:"+std::to_string(entry.first))return entry.first;
 if(!source_lot_mode_)for(const auto& entry:lots_)if(source=="item:"+std::to_string(entry.first))return entry.first;
 return 0;
}
std::string Ledger::source_weapon_id(uint32_t record)const{return weapon(record)?source_record_id(record):std::string{};}
uint32_t Ledger::source_weapon_record(const std::string& source)const{
 const auto id=source_record(source);return weapon(id)?id:0;
}
uint32_t Ledger::allocate_source_record(){
 if(serial_==UINT32_MAX)return 0;
 std::string source;
 if(source_weapon_serial_){
  auto next=source_weapon_serial_;
  do{if(next>=9007199254740991ULL)return 0;source="item:"+std::to_string(next++);}
  while(source_record(source));
  source_weapon_serial_=next;
 }
 const auto id=serial_++;
 if(source_weapon_serial_)source_weapon_ids_.push_back({id,std::move(source)});
 return id;
}
void Ledger::unexpose_source_stock(uint32_t id){
 source_stock_.erase(id);
 for(auto& [key,o]:source_lot_offers_)if(o.shape_known)
  o.stock_order.erase(std::remove(o.stock_order.begin(),o.stock_order.end(),id),o.stock_order.end());
 for(auto& [key,o]:source_durable_offers_)o.stock_order.erase(std::remove(o.stock_order.begin(),o.stock_order.end(),id),o.stock_order.end());
}
void Ledger::expose_source_stock(uint32_t id){
 if(!source_stock_.insert(id).second)return;
 if(const auto* w=weapon(id)){
  auto o=source_durable_offers_.find({w->owner,w->definition});if(o!=source_durable_offers_.end())o->second.stock_order.push_back(id);
  return;
 }
 const auto& l=lots_.at(id);auto i=source_lot_offers_.find({l.owner,l.item});
 if(i!=source_lot_offers_.end()&&i->second.shape_known)i->second.stock_order.push_back(id);
}
void Ledger::erase_source_record(uint32_t id){
 source_storage_.erase(id);unexpose_source_stock(id);
 source_weapon_ids_.erase(std::remove_if(source_weapon_ids_.begin(),source_weapon_ids_.end(),[&](const auto& row){return row.record==id;}),source_weapon_ids_.end());
}
bool Ledger::merge_source_lot(uint32_t id,uint32_t* result){
 auto it=lots_.find(id);if(it==lots_.end())return false;
 auto& l=it->second;
 if(source_lot_reserved_quantity(id)){if(result)*result=id;return true;}
 for(const auto& row:source_weapon_ids_){
  if(row.record==id||source_lot_reserved_quantity(row.record))continue;
  auto target=lots_.find(row.record);if(target==lots_.end())continue;
  auto& t=target->second;
  if(t.owner!=l.owner||t.item!=l.item||t.quality!=l.quality||
     source_storage_.count(id)!=source_storage_.count(t.id)||source_stock_.count(id)!=source_stock_.count(t.id)||
     t.quantity>cap-l.quantity)continue;
  if(result)*result=t.id;
  t.quantity+=l.quantity;lots_.erase(it);erase_source_record(id);return true;
 }
 if(result)*result=id;
 return true;
}
bool Ledger::validate_source_lots(const EconomyConfig& c)const{
 if(!source_lot_mode_||!c.enabled()||!source_weapon_serial_||source_weapon_serial_>9007199254740991ULL||
    source_weapon_ids_.size()!=weapons_.size()+lots_.size()||source_weapon_ids_.size()>2*max_lots)return false;
 std::set<uint32_t> ids;std::set<std::string> names;
 for(const auto& row:source_weapon_ids_)
  if((!weapon(row.record)&&!lots_.count(row.record))||!valid_source_item_id(row.source)||!ids.insert(row.record).second||!names.insert(row.source).second)return false;
 for(auto id:source_storage_)if(!lots_.count(id)&&(!weapon(id)||weapon(id)->slot))return false;
 // Original seedMerchant(vendor) offers every common material, including
 // the three authored processed materials. The historical native town
 // command table only quoted items 1/2; keep it unchanged outside imports.
 // Authored mapped definitions 1..5 are common materials; 6 is food.
 auto source_quote=[&](Id merchant,unsigned item,bool buy){
  if(merchant==c.vendor&&item>=1&&item<=5&&item<=c.item_count)
   return c.value[item]*(buy?2u:1u);
  if(merchant==c.vendor&&!source_actor_seeds_.empty()&&item>7)return source_starter_material_value(item)*(buy?2u:1u);
  return c.quote(merchant,item,buy);
 };
 for(const auto& [key,o]:source_lot_offers_){
  if(key!=std::make_pair(o.merchant,o.item)||!wallets_.count(o.merchant)||o.merchant==player_id||!source_item_allowed(o.item)||
     o.minimum>100||(o.buy!=-1&&(o.buy<=0||unsigned(o.buy)!=source_quote(o.merchant,o.item,true)))||
     (o.sell!=-1&&(o.sell<=0||unsigned(o.sell)!=source_quote(o.merchant,o.item,false))))return false;
 }
 std::set<uint32_t> durable_stock;
 for(const auto& [key,o]:source_durable_offers_){
  if(key!=std::make_pair(o.merchant,o.definition)||o.merchant==player_id||o.merchant==smith_||!wallets_.count(o.merchant)||
     !preferred_weapon_slot(o.definition)||o.buy< -1||o.sell< -1||o.buy==0||o.sell==0||o.buy>int(cap)||o.sell>int(cap)||
     o.minimum>100||(!o.minimum_present&&o.minimum)||o.stock_order.size()>max_lots)return false;
  for(auto id:o.stock_order){
   const auto* w=weapon(id);
   if(!w||w->owner!=o.merchant||w->slot||w->definition!=o.definition||!source_stock_.count(id)||!durable_stock.insert(id).second)return false;
  }
 }
 for(auto id:source_stock_){
  if(weapon(id)){if(!durable_stock.count(id))return false;continue;}
  auto l=lots_.find(id);if(l==lots_.end()||!source_lot_offers_.count({l->second.owner,l->second.item}))return false;
 }
 for(const auto& [key,o]:source_lot_offers_)if(o.shape_known){
  std::set<uint32_t> expected;
  for(auto id:source_stock_){auto l=lots_.find(id);if(l!=lots_.end()&&l->second.owner==o.merchant&&l->second.item==o.item)expected.insert(id);}
  if((!o.minimum_present&&o.minimum)||o.stock_order.size()!=expected.size())return false;
  for(auto id:o.stock_order)if(!expected.erase(id))return false;
 }
 return true;
}
bool Ledger::import_source_lots(const EconomyConfig& c,const std::vector<Lot>& records,const std::map<Id,unsigned>& wallets,
 std::vector<SourceWeaponIdentity> ids,uint64_t next,const std::set<uint32_t>& storage,const std::set<uint32_t>& stock,const std::vector<SourceLotOffer>& offers,const std::vector<SourceLotReceipt>& receipts,const std::vector<SourceReservedReceipt>& operations,const std::vector<std::string>& order,uint64_t pruned,const std::vector<SourceOfferCommand>& offer_receipts,const std::vector<SourceDurableOffer>& durable_offers){
 if(source_lot_mode_||source_weapon_serial_||!lots_.empty()||records.size()>max_lots)return false;
 Ledger draft=*this;
 for(const auto& l:records)
  if(!l.id||l.id>=serial_||!draft.has_wallet(l.owner)||!draft.source_item_allowed(l.item)||l.quality>100||!l.quantity||l.quantity>cap||
     draft.weapon(l.id)||!draft.lots_.emplace(l.id,l).second)return false;
 draft.source_lot_mode_=true;draft.source_weapon_serial_=next;draft.source_weapon_ids_=std::move(ids);
 draft.source_storage_=storage;draft.source_stock_=stock;
 for(const auto& o:offers)if(!draft.source_lot_offers_.emplace(std::make_pair(o.merchant,o.item),o).second)return false;
 for(const auto& o:durable_offers)if(!draft.source_durable_offers_.emplace(std::make_pair(o.merchant,o.definition),o).second)return false;
 draft.source_lot_receipts_=receipts;draft.source_reserved_receipts_=operations;draft.source_receipt_order_=order;draft.source_offer_receipts_=offer_receipts;
 draft.source_smith_ordered_=draft.live_smith_receipts()!=0;
 if(draft.pruned_smith_receipts()>pruned)return false;
 if(draft.source_smith_ordered_&&order.empty())return false;
 if(!draft.validate_source_lots(c)||!draft.validate_source_lot_receipts()||!draft.validate_source_reserved_receipts()||!draft.validate_source_offer_receipts(c))return false;
 // Holdings already reflect history. Replay the money legs, in original
 // receipt order, without executing item or production operations again.
 bool reverse=false;
 auto delta=[&](Id from,Id to,unsigned amount){
  if(reverse)std::swap(from,to);
  if(!wallets.count(from)||!wallets.count(to)||draft.balance(from)<amount||draft.balance(to)>cap-amount)return false;
  draft.wallets_.at(from)-=amount;draft.wallets_.at(to)+=amount;return true;
 };
 auto apply_trade=[&](const SourceLotReceipt& r){
  return delta(r.buy?player_id:r.merchant,r.buy?r.merchant:player_id,r.total);
 };
 auto apply_operation=[&](const SourceReservedReceipt& r){
  if(!r.command.purchase)return true;
  for(const auto& a:r.command.allocations){
   bool quoted=false;
   if(const auto* w=draft.weapon(draft.source_record(a.record))){
    const auto o=draft.source_durable_offers_.find({a.merchant,w->definition});
    quoted=a.quantity==1&&o!=draft.source_durable_offers_.end()&&o->second.buy==int(a.unit_price);
   }else quoted=std::any_of(draft.source_lot_offers_.begin(),draft.source_lot_offers_.end(),[&](const auto& entry){
    const auto& o=entry.second;return o.merchant==a.merchant&&o.buy>=0&&unsigned(o.buy)==a.unit_price;
   });
   if(!quoted||!delta(r.command.actor,a.merchant,static_cast<unsigned>(uint64_t(a.quantity)*a.unit_price)))return false;
  }
  return true;
 };
 auto apply_key=[&](const std::string& key){
  const auto smith_receipt=std::find(draft.receipts_.begin(),draft.receipts_.end(),key);
  if(smith_receipt!=draft.receipts_.end()){
   const auto slot=smith_receipt-draft.receipts_.begin();
   return draft.smith_&&delta(player_id,draft.smith_,sb::offers[slot].price);
  }
  const auto t=std::find_if(receipts.begin(),receipts.end(),[&](const auto& x){return x.key==key;});
  if(t!=receipts.end())return apply_trade(*t);
  const auto o=std::find_if(operations.begin(),operations.end(),[&](const auto& x){return x.command.key==key;});
  return o==operations.end()||apply_operation(*o); // production has no silver leg
 };
 // Pruned monetary legs cannot be reconstructed. The source current
 // balances are authoritative, subject to conservation, and reversing
 // all retained receipts must produce a solvent opening checkpoint.
 if(pruned){
  uint64_t before=0,after=0;
  for(const auto& [id,value]:draft.wallets_)before+=value;
  for(const auto& [id,value]:wallets){
   if(!draft.has_wallet(id)||value>cap)return false;draft.wallets_.at(id)=value;
  }
  for(const auto& [id,value]:draft.wallets_)after+=value;
  if(before!=after)return false;
  reverse=true;
  if(order.empty()){
   for(auto i=operations.rbegin();i!=operations.rend();++i)if(!apply_operation(*i))return false;
   for(auto i=receipts.rbegin();i!=receipts.rend();++i)if(!apply_trade(*i))return false;
  }else for(auto i=order.rbegin();i!=order.rend();++i)if(!apply_key(*i))return false;
  if(draft.smith_){
   unsigned opening=smith_capital;
   for(size_t i=0;i<draft.receipts_.size();++i)if(draft.receipts_[i]=="~")opening+=sb::offers[i].price;
   if(draft.balance(draft.smith_)!=opening)return false;
  }
  reverse=false;
 }
 if(order.empty()){
  for(const auto& receipt:receipts)if(!apply_trade(receipt))return false;
  for(const auto& receipt:operations)if(!apply_operation(receipt))return false;
 }else for(const auto& key:order)if(!apply_key(key))return false;
 for(const auto& [id,amount]:wallets)if(!draft.has_wallet(id)||draft.balance(id)!=amount)return false;
 draft.revision_+=static_cast<uint32_t>(records.size()+receipts.size()+operations.size());*this=std::move(draft);return true;
}
bool Ledger::valid_source_lot_receipt(const SourceLotReceipt& r)const{
 if(!valid_source_item_id(r.key)||!valid_source_item_id(r.input)||!valid_source_item_id(r.output)||
    !wallets_.count(r.merchant)||r.merchant==player_id||!r.quantity||!r.price||r.total>cap||
    uint64_t(r.quantity)*r.price!=r.total)return false;
 if(const auto* w=weapon(source_record(r.input))){
  const auto o=source_durable_offers_.find({r.merchant,w->definition});
  return r.quantity==1&&r.input==r.output&&o!=source_durable_offers_.end()&&(r.buy?o->second.buy:o->second.sell)==int(r.price);
 }
 // Merged or consumed historical IDs need not be live. This supported
 // fixed-price subset retains the exact original request/result strings.
 return std::any_of(source_lot_offers_.begin(),source_lot_offers_.end(),[&](const auto& entry){
  const auto& o=entry.second;return o.merchant==r.merchant&&(r.buy?o.buy:o.sell)==int(r.price);
 });
}
bool Ledger::validate_source_lot_receipts()const{
 if(!source_lot_mode_)return source_lot_receipts_.empty()&&!source_lot_pruned_;
 if(source_lot_receipts_.size()>200||source_lot_pruned_>9007199254740991ULL-source_lot_receipts_.size())return false;
 std::set<std::string> keys;
 for(const auto& r:source_lot_receipts_)
  if(!valid_source_lot_receipt(r)||!keys.insert(r.key).second||
     std::find(receipts_.begin(),receipts_.end(),r.key)!=receipts_.end())return false;
 return true;
}
void Ledger::write_source_lot_receipts(std::ostream& out)const{
 if(source_lot_receipts_.empty()&&!source_lot_pruned_)return;
 out<<"SBLOTRECEIPTS1 "<<source_lot_pruned_<<" "<<source_lot_receipts_.size()<<"\n";
 for(const auto& r:source_lot_receipts_)
  out<<r.key<<" "<<r.merchant<<" "<<r.buy<<" "<<r.input<<" "<<r.quantity<<" "<<r.price<<" "<<r.output<<" "<<r.total<<"\n";
}
bool Ledger::read_source_lot_receipts(std::istream& in){
 size_t n;
 if(!source_lot_mode_||!source_lot_receipts_.empty()||source_lot_pruned_||
    !(in>>source_lot_pruned_>>n)||(!source_lot_pruned_&&!n)||n>200)return false;
 source_lot_receipts_.resize(n);
 for(auto& r:source_lot_receipts_){
  unsigned buy;
  if(!(in>>r.key>>r.merchant>>buy>>r.input>>r.quantity>>r.price>>r.output>>r.total)||buy>1)return false;
  r.buy=buy!=0;
 }
 return validate_source_lot_receipts();
}
void Ledger::write_source_durable_market(std::ostream& out)const{
 if(source_durable_offers_.empty())return;
 out<<"SBDURABLEMARKET1 "<<source_durable_offers_.size()<<"\n";
 for(const auto& [key,o]:source_durable_offers_){
  out<<o.merchant<<" "<<o.definition<<" "<<o.buy<<" "<<o.sell<<" "<<o.minimum<<" "<<o.minimum_present<<" "<<o.stock_order.size();
  for(auto id:o.stock_order)out<<" "<<id;out<<"\n";
 }
}
bool Ledger::read_source_durable_market(std::istream& in){
 size_t n;
 if(!source_lot_mode_||!source_durable_offers_.empty()||!(in>>n)||!n||n>max_lots)return false;
 for(size_t i=0;i<n;++i){
  SourceDurableOffer o;unsigned present;size_t m;
  if(!(in>>o.merchant>>o.definition>>o.buy>>o.sell>>o.minimum>>present>>m)||present>1||m>max_lots||!preferred_weapon_slot(o.definition))return false;
  o.minimum_present=present!=0;o.stock_order.resize(m);
  for(auto& id:o.stock_order)if(!(in>>id)||!id)return false;
  auto key=std::make_pair(o.merchant,o.definition);
  if(!source_durable_offers_.emplace(std::move(key),std::move(o)).second)return false;
 }
 return true;
}
void Ledger::write_source_lots(std::ostream& out)const{
 if(!source_lot_mode_)return;
 out<<"SBSOURCELOTS1 "<<source_weapon_serial_<<" "<<source_weapon_ids_.size()<<"\n";
 for(const auto& row:source_weapon_ids_)out<<row.record<<" "<<row.source<<" "<<source_storage_.count(row.record)<<" "<<source_stock_.count(row.record)<<"\n";
 out<<source_lot_offers_.size()<<"\n";
 for(const auto& [key,o]:source_lot_offers_)out<<o.merchant<<" "<<o.item<<" "<<o.buy<<" "<<o.sell<<" "<<o.minimum<<"\n";
}
bool Ledger::read_source_lots(std::istream& in){
 size_t count;
 if(source_lot_mode_||source_weapon_serial_||!(in>>source_weapon_serial_>>count)||!source_weapon_serial_||
    source_weapon_serial_>9007199254740991ULL||count>2*max_lots)return false;
 source_lot_mode_=true;source_weapon_ids_.resize(count);
 std::set<uint32_t> ids;std::set<std::string> names;
 for(auto& row:source_weapon_ids_){
  unsigned storage,stock;
  if(!(in>>row.record>>row.source>>storage>>stock)||!row.record||!valid_source_item_id(row.source)||
     !ids.insert(row.record).second||!names.insert(row.source).second||storage>1||stock>1)return false;
  if(storage)source_storage_.insert(row.record);if(stock)source_stock_.insert(row.record);
 }
 if(!(in>>count)||count>max_lots)return false;
 for(size_t i=0;i<count;++i){
  SourceLotOffer o;
  if(!(in>>o.merchant>>o.item>>o.buy>>o.sell>>o.minimum)||!source_lot_offers_.emplace(std::make_pair(o.merchant,o.item),o).second)return false;
 }
 return true;
}
bool Ledger::set_source_weapon_identities(std::vector<SourceWeaponIdentity> ids,uint64_t next){
 if(source_weapon_serial_||ids.size()!=weapons_.size()||ids.empty()||!next||next>9007199254740991ULL)return false;
 std::set<uint32_t> records;std::set<std::string> names;
 for(const auto& row:ids)
  if(!weapon(row.record)||!valid_source_item_id(row.source)||!records.insert(row.record).second||!names.insert(row.source).second)return false;
 source_weapon_ids_=std::move(ids);source_weapon_serial_=next;return true;
}
bool Ledger::read_source_weapon_ids(std::istream& in){
 uint64_t next;size_t count;
 if(!(in>>next>>count)||count!=weapons_.size()||!count||count>max_lots)return false;
 std::vector<SourceWeaponIdentity> ids(count);
 for(auto& row:ids)if(!(in>>row.record>>row.source))return false;
 return set_source_weapon_identities(std::move(ids),next);
}
bool Ledger::set_source_quarantine(unsigned flags,std::vector<std::string> entries){
 if(source_quarantine_flags_||!source_quarantine_.empty()||flags>7||(!flags&&entries.empty())||entries.size()>max_lots)return false;
 size_t remaining=256*1024;
 for(const auto& s:entries){if(s.empty()||s.size()>remaining)return false;remaining-=s.size();}
 source_quarantine_flags_=flags;source_quarantine_=std::move(entries);return true;
}
void Ledger::write_source_quarantine(std::ostream& out)const{
 if(!source_quarantine_flags_&&source_quarantine_.empty())return;
 out<<"SBSOURCEQUAR1 "<<source_quarantine_flags_<<" "<<source_quarantine_.size()<<"\n";
 constexpr char hex[]="0123456789abcdef";
 for(const auto& s:source_quarantine_){
  for(unsigned char c:s)out<<hex[c>>4]<<hex[c&15];
  out<<"\n";
 }
}
void Ledger::write_weapons(std::ostream& out)const{
 if(weapons_.empty())return;
 if(smith_){
  // Old pristine receipts retain byte-identical SBSMITH1. SBSMITH2 is
  // emitted only for a sold record whose current instance has changed.
  bool modified=false;
  for(unsigned i=0;i<stock_ids_.size();++i)
   if(!receipts_[i].empty()&&!pristine_smith_instance(weapons_.at(stock_ids_[i]),offers[i]))modified=true;
  out<<(pruned_smith_receipts()?"SBSMITH3 ":modified?"SBSMITH2 ":"SBSMITH1 ")<<smith_<<"\n";
  for(unsigned i=0;i<stock_ids_.size();++i)
   out<<stock_ids_[i]<<" "<<(receipts_[i].empty()?"-":receipts_[i])<<"\n";
 }
 out<<(reservations_.empty()?"SBWEAPONS1 ":"SBWEAPONS2 ")<<weapons_.size()<<"\n";
 for(const auto& [id,w]:weapons_)out<<id<<" "<<w.owner<<" "<<w.definition<<" "<<w.power<<" "<<w.rate<<" "<<w.reach<<" "<<w.wear<<" "<<w.slot<<" "<<w.quality<<" "<<w.level<<" "<<w.grade<<"\n";
 if(!reservations_.empty()){
  out<<reservations_.size()<<"\n";
  for(const auto& [key,r]:reservations_){
   out<<key<<" "<<r.actor<<" "<<r.expires<<" "<<r.ids.size();
   for(auto id:r.ids)out<<" "<<id;
   out<<"\n";
  }
 }
 if(source_weapon_serial_&&!source_lot_mode_){
  out<<"SBWEAPONIDS1 "<<source_weapon_serial_<<" "<<source_weapon_ids_.size()<<"\n";
  for(const auto& row:source_weapon_ids_)out<<row.record<<" "<<row.source<<"\n";
 }
 if(!source_reservation_clocks_.empty()){
  out<<"SBRESCLOCK1 "<<source_reservation_clocks_.size()<<"\n";
  for(const auto& [key,c]:source_reservation_clocks_){
   out<<key<<" "<<c.origin_minute<<" "<<c.expiry_minute<<" "<<c.phase<<" "<<c.expected.size();
   for(const auto& expected:c.expected)out<<" "<<std::quoted(expected);
   out<<"\n";
  }
 }
}
bool Ledger::read_weapons(std::istream& in,bool reserved){
 size_t n;if(!(in>>n)||!n||n>max_lots)return false;
 std::map<uint32_t,DurableWeapon> draft;std::set<std::pair<Id,unsigned>> occupied;
 for(size_t i=0;i<n;++i){
  DurableWeapon w;if(!(in>>w.id>>w.owner>>w.definition>>w.power>>w.rate>>w.reach>>w.wear>>w.slot>>w.quality>>w.level>>w.grade)||
     !w.id||!wallets_.count(w.owner)||!valid_weapon(w)||(w.slot&&!occupied.emplace(w.owner,w.slot).second)||!draft.emplace(w.id,w).second)return false;
 }
 Ledger parsed;
 parsed.weapons_=std::move(draft);
 if(reserved){
  size_t count;if(!(in>>count)||!count||count>n)return false;
  size_t remaining=n;
  for(size_t i=0;i<count;++i){
   std::string key;Id actor;uint64_t expires;size_t size;
   if(!(in>>key>>actor>>expires>>size)||!size||size>remaining||parsed.reservations_.count(key))return false;
   remaining-=size;
   std::vector<uint32_t> ids(size);
   for(auto& id:ids)if(!(in>>id))return false;
   if(!parsed.reserve_weapons(actor,key,expires,ids))return false;
  }
 }
 weapons_=std::move(parsed.weapons_);
 reservations_=std::move(parsed.reservations_);locked_=std::move(parsed.locked_);
 return true;
}
void EconomyConfig::register_primary(){
 if(!plans.empty()||!enabled())return;
 ProductionPlan p;p.actor=worker;p.peer=vendor;p.input=1;p.output=3;p.price=value[1]*2;p.capital=worker_silver;p.product_price=product_price;p.travel_ticks=travel_ticks;p.route=route;p.distance=distance;plans.push_back(std::move(p));
}
unsigned EconomyConfig::quote(Id actor,unsigned item,bool buy)const{
 if(actor==vendor&&item>=1&&item<=2)return value[item]*(buy?2:1);
 if(!buy)return 0;
 for(const auto& p:plans)if(p.actor==actor&&p.output==item&&p.product_price)return p.product_price;
 return 0;
}
bool EconomyConfig::producer(Id actor)const{return std::any_of(plans.begin(),plans.end(),[&](const auto& p){return p.actor==actor;});}
bool EconomyConfig::reward_actor(Id id)const{return id&&(id==reward_owner||std::find(additional_reward_owners.begin(),additional_reward_owners.end(),id)!=additional_reward_owners.end());}
bool Ledger::add_source_actor(Id id,unsigned initial_capital){
 if(!id||id==player_id||serial_!=1||revision_||smith_||source_lot_mode_||wallets_.count(id)||source_actor_seeds_.size()>=256||initial_capital>cap)return false;
 source_actor_seeds_.emplace(id,initial_capital);wallets_.emplace(id,initial_capital);return true;
}
void Ledger::write_source_actors(std::ostream& out)const{
 if(source_actor_seeds_.empty())return;
 out<<"SBSOURCEACTORS1 "<<source_actor_seeds_.size()<<"\n";
 for(const auto& [id,seed]:source_actor_seeds_)out<<id<<" "<<seed<<"\n";
}
Ledger::Ledger(const EconomyConfig& c):primary_(c.worker),item_count_(c.item_count),extended_(c.plans.size()>1){
 if(!c.persistent())return;
 wallets_.emplace(player_id,c.player_silver);
 if(c.reward_owner){
  wallets_.emplace(c.reward_owner,0);
  for(Id id:c.additional_reward_owners)wallets_.emplace(id,0);
 }
 if(!c.enabled())return;
 wallets_.emplace(c.vendor,c.vendor_silver);wallets_.emplace(c.worker,c.worker_silver);
 for(const auto& p:c.plans){wallets_.emplace(p.actor,p.capital);if(p.peer)wallets_.emplace(p.peer,0);}
 for(const auto& n:c.nodes)harvests_.emplace(n.id,Harvest{});
}
ProductionJob Ledger::job(Id actor)const{auto i=jobs_.find(actor);return i==jobs_.end()?ProductionJob{}:i->second;}
uint64_t Ledger::produced(Id actor)const{auto i=produced_.find(actor);return i==produced_.end()?0:i->second;}
unsigned Ledger::balance(Id id)const{auto i=wallets_.find(id);return i==wallets_.end()?0:i->second;}
unsigned Ledger::quote(const EconomyConfig& c,Id actor,unsigned item,bool buy)const{
 if(source_lot_mode_){
  auto i=source_lot_offers_.find({actor,item});if(i==source_lot_offers_.end())return 0;
  const auto price=buy?i->second.buy:i->second.sell;return price>0?unsigned(price):0;
 }
 if(buy&&item==1&&quantity(c.vendor,1)>=herb_batch&&stock(actor,item)){
  for(const auto& p:c.plans)if(p.kind==4&&p.peer==actor)return c.value[1]*2;
 }
 return c.quote(actor,item,buy);
}
unsigned Ledger::quantity(Id id,unsigned item)const{unsigned q=0;for(const auto& [k,l]:lots_)if(l.owner==id&&l.item==item)q+=l.quantity;return q;}
bool Ledger::available(Id id,uint64_t tick)const{auto i=harvests_.find(id);return i!=harvests_.end()&&tick>=i->second.ready;}
bool Ledger::add(Id owner,unsigned item,unsigned quality,unsigned qty,uint32_t* result){
 if(!wallets_.count(owner)||!source_item_allowed(item)||quality>100||!qty||qty>cap)return false;
 if(source_lot_mode_){
  if(lots_.size()>=max_lots)return false;
  const auto id=allocate_source_record();if(!id)return false;
  lots_.emplace(id,Lot{id,owner,item,quality,qty});return merge_source_lot(id,result);
 }
 for(auto& [id,l]:lots_)if(l.owner==owner&&l.item==item&&l.quality==quality){
  if(l.quantity>cap-qty)return false;l.quantity+=qty;return true;
 }
 if(lots_.size()>=max_lots||serial_==UINT32_MAX)return false;
 auto id=serial_++;lots_.emplace(id,Lot{id,owner,item,quality,qty});return true;
}
bool Ledger::take(uint32_t id,unsigned qty){
 auto i=lots_.find(id);if(i==lots_.end()||!qty||qty>free_lot_quantity(id))return false;
 if(i->second.quantity==qty){lots_.erase(i);if(source_lot_mode_)erase_source_record(id);}else i->second.quantity-=qty;return true;
}
bool Ledger::transfer(uint32_t id,Id buyer,unsigned qty,unsigned price,bool expose,uint32_t* result){
 auto i=lots_.find(id);if(i==lots_.end()||!qty||qty>free_lot_quantity(id)||i->second.owner==buyer||!wallets_.count(buyer))return false;
 const auto l=i->second;const uint64_t cost=uint64_t(qty)*price;
 if(cost>balance(buyer)||cost>cap-balance(l.owner))return false;
 if(source_lot_mode_){
  uint32_t moving=id;
  if(qty<l.quantity){
   if(lots_.size()>=max_lots)return false;
   moving=allocate_source_record();if(!moving)return false;
   i->second.quantity-=qty;lots_.emplace(moving,Lot{moving,buyer,l.item,l.quality,qty});
  }else{
   i->second.owner=buyer;source_storage_.erase(id);unexpose_source_stock(id);
  }
  if(expose)expose_source_stock(moving);
  if(!merge_source_lot(moving,result))return false;
 }else if(!take(id,qty)||!add(buyer,l.item,l.quality,qty))return false;
 wallets_[buyer]-=unsigned(cost);wallets_[l.owner]+=unsigned(cost);return true;
}
bool Ledger::transfer_batch(Id from,Id to,unsigned item,unsigned capacity){
 unsigned available=0;for(const auto& [id,l]:lots_)if(l.owner==from&&l.item==item)available+=free_lot_quantity(id);
 if(!capacity||!available)return false;
 // Original handoff policy fills the remaining batch capacity when possible,
 // otherwise transfers exactly one. Every source lot retains its quality.
 unsigned remaining=available>=capacity?capacity:1;
 auto draft=*this;
 while(remaining){
  const auto* l=draft.stock(from,item);if(!l)return false;
  const auto n=std::min(remaining,draft.free_lot_quantity(l->id));
  if(!draft.transfer(l->id,to,n,0))return false;
  remaining-=n;
 }
 *this=std::move(draft);return true;
}
const Lot* Ledger::stock(Id owner,unsigned item)const{
 if(source_lot_mode_){
  for(const auto& row:source_weapon_ids_){auto i=lots_.find(row.record);if(i!=lots_.end()&&i->second.owner==owner&&i->second.item==item&&free_lot_quantity(i->first))return &i->second;}
  return nullptr;
 }
 for(const auto& [id,l]:lots_)if(l.owner==owner&&l.item==item)return &l;return nullptr;
}
bool Ledger::gather(const GatherNode& n,uint64_t tick,uint64_t seed,Id actor){
 if(revision_>=UINT32_MAX-100||!available(n.id,tick)||tick>UINT64_MAX-n.respawn)return false;
 auto draft=*this;auto& h=draft.harvests_.at(n.id);
 if(h.count>=UINT64_MAX/2)return false;
 auto amount=n.min+unsigned(random_at(seed,n.id,5,h.count*2)%(n.max-n.min+1));
 auto quality=unsigned(random_at(seed,n.id,5,h.count*2+1)%101);
 if(!draft.add(actor,n.item,quality,amount))return false;
 h.ready=tick+n.respawn;++h.count;
 // The existing concept explicitly permits resource identification as
 // gathering mastery. Learn only from committed personal work; never from
 // NPC jobs, invalid commands, or fabricated XP.
 if(draft.extended_&&actor==player_id){
  auto& learned=draft.field_knowledge_[n.item];
  if(learned==UINT64_MAX)return false;
  ++learned;
 }
 ++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::drop_encounter_reward(const EconomyConfig& c,Id owner){
 if(!owner)owner=c.reward_owner;
 if(!c.reward_actor(owner)||revision_>=UINT32_MAX-100||quantity(owner,7))return false;
 auto draft=*this;
 // Original serneld-runtime reward: two serneld_bone, default quality 50.
 if(!draft.add(owner,7,50,2))return false;
 ++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::collect_encounter_reward(const EconomyConfig& c,Id owner){
 if(!owner)owner=c.reward_owner;
 if(!c.reward_actor(owner)||revision_>=UINT32_MAX-100)return false;
 const auto* lot=stock(owner,7);
 if(!lot||lot->quantity!=2||lot->quality!=50)return false;
 auto draft=*this;if(!draft.transfer(lot->id,player_id,2,0))return false;
 ++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::trade(const EconomyConfig& c,Id npc,bool buy,uint32_t id,unsigned qty,unsigned price){
 if(!source_lot_mode_)return trade_impl(c,npc,buy,id,qty,price,nullptr);
 const auto key="trade:"+std::to_string(source_weapon_serial_)+":"+std::to_string(source_lot_pruned_+source_lot_receipts_.size()+
     live_smith_receipts()+source_reserved_receipts_.size()+source_production_receipts_.size()+source_offer_receipts_.size());
 std::string result;return trade_source_lot(c,npc,buy,source_record_id(id),qty,price,key,result);
}
bool Ledger::trade_source_lot(const EconomyConfig& c,Id npc,bool buy,const std::string& input,unsigned qty,unsigned price,const std::string& key,std::string& result){
 if(!source_lot_mode_||!valid_source_item_id(key)||!valid_source_item_id(input)||!qty||!price||source_offer_key(key)||
    std::find(receipts_.begin(),receipts_.end(),key)!=receipts_.end()||std::any_of(source_reserved_receipts_.begin(),source_reserved_receipts_.end(),[&](const auto& r){return r.command.key==key;})||std::any_of(source_production_receipts_.begin(),source_production_receipts_.end(),[&](const auto& r){return r.key==key;}))return false;
 for(const auto& r:source_lot_receipts_)if(r.key==key){
  if(r.merchant!=npc||r.buy!=buy||r.input!=input||r.quantity!=qty||r.price!=price)return false;
  result=r.output;return true;
 }
 const auto id=source_record(input);if(!id||(!lots_.count(id)&&!weapon(id)))return false;
 Ledger draft=*this;uint32_t moved=0;
 if(weapon(id)){if(!draft.trade_source_weapon(npc,buy,id,qty,price,&moved))return false;}
 else if(!draft.trade_impl(c,npc,buy,id,qty,price,&moved))return false;
 SourceLotReceipt r{key,input,draft.source_record_id(moved),npc,buy,qty,price,unsigned(uint64_t(qty)*price)};
 if(!draft.valid_source_lot_receipt(r))return false;
 draft.append_source_receipt_key(key,false);draft.source_lot_receipts_.push_back(r);
 if(!draft.compact_source_receipts()||!draft.validate_source_reserved_receipts()||!draft.validate_source_receipt_order())return false;
 result=r.output;*this=std::move(draft);return true;
}
bool Ledger::trade_source_weapon(Id npc,bool buy,uint32_t id,unsigned qty,unsigned price,uint32_t* result){
 const auto* w=weapon(id);
 if(!source_lot_mode_||!w||qty!=1||w->slot||locked_.count(id)||source_lot_reserved_quantity(id)||
    w->owner!=(buy?npc:player_id)||revision_>=UINT32_MAX-100)return false;
 const auto it=source_durable_offers_.find({npc,w->definition});
 if(it==source_durable_offers_.end()||!price||price>cap||(buy?it->second.buy:it->second.sell)!=int(price)||
    w->quality<it->second.minimum||(buy&&!source_stock_.count(id)))return false;
 const Id seller=w->owner,buyer=buy?player_id:npc;
 if(balance(buyer)<price||balance(seller)>cap-price)return false;
 unexpose_source_stock(id);source_storage_.erase(id);weapons_.at(id).owner=buyer;
 if(!buy)expose_source_stock(id);
 wallets_.at(buyer)-=price;wallets_.at(seller)+=price;++revision_;
 if(result)*result=id;return true;
}
bool Ledger::trade_impl(const EconomyConfig& c,Id npc,bool buy,uint32_t id,unsigned qty,unsigned price,uint32_t* result){
 if(revision_>=UINT32_MAX-100||!qty||qty>cap)return false;
 auto it=lots_.find(id);if(it==lots_.end())return false;auto l=it->second;
 unsigned expected=quote(c,npc,l.item,buy);
 if(!expected||price!=expected||l.owner!=(buy?npc:player_id))return false;
 if(source_lot_mode_){
  const auto& offer=source_lot_offers_.at({npc,l.item});
  if(l.quality<offer.minimum||(buy&&!source_stock_.count(id)))return false;
 }
 auto draft=*this;if(!draft.transfer(id,buy?player_id:npc,qty,price,!buy&&source_lot_mode_,result))return false;
 ++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::start_job(const EconomyConfig& c,uint64_t tick,unsigned index){
 if(index>=c.plans.size()||!tick||revision_>=UINT32_MAX-100)return false;
 const auto& p=c.plans[index];if(job(p.actor).start)return false;
 // Source marketplace pickup slots are exclusive. Serialize visits to
 // the same peer, but allow independent farm and craft routes concurrently.
 for(const auto& [actor,j]:jobs_){const auto& other=c.plans[j.plan];if((p.peer&&(p.peer==other.peer||p.peer==actor))||other.peer==p.actor)return false;}
 if(p.kind==0){
  if(!stock(p.peer,p.input)||stock(p.actor,p.input)||stock(p.actor,p.output)||balance(p.actor)<p.price)return false;
 }else if(p.kind==1){
  if(stock(p.actor,p.output)||!available(p.node,tick))return false;
  if(p.output==1){for(const auto& pickup:c.plans)if(pickup.kind==4&&pickup.peer==p.actor&&(quantity(c.vendor,1)>=herb_batch||quantity(pickup.actor,1)))return false;}
 }else if(p.kind==2){
  if(!stock(p.actor,p.input)||stock(p.peer,p.input)||stock(p.peer,p.output)||produced(p.peer))return false;
 }else if(p.kind==3){
  if(!stock(p.actor,p.input)||stock(p.actor,p.output))return false;
 }else if(p.kind==4){
  if(quantity(p.actor,1)||!quantity(p.peer,1)||quantity(c.vendor,1)>=herb_batch)return false;
 }else if(p.kind==5){
  if(!quantity(p.actor,1)||quantity(p.peer,1)>=herb_batch)return false;
 }else return false;
 jobs_[p.actor]={index,tick,p.kind==3?1u:0u};++revision_;return true;
}
void Ledger::acquire(const EconomyConfig& c,bool present,uint64_t tick,uint64_t seed,Id actor){
 if(!actor)actor=primary_;
 auto j=job(actor);if(!j.start||j.stage)return;const auto& p=c.plans[j.plan];
 auto draft=*this;
 if(present){
  if(p.kind==0){const auto* l=draft.stock(p.peer,p.input);if(l){auto purchase=draft;if(purchase.transfer(l->id,p.actor,1,p.price))draft=std::move(purchase);}}
  if(p.kind==1){const auto n=std::find_if(c.nodes.begin(),c.nodes.end(),[&](const auto& x){return x.id==p.node;});if(n!=c.nodes.end())draft.gather(*n,tick,seed,p.actor);}
  // Both logistics legs are real visits. Recheck stock and destination
  // capacity at arrival, including concurrent player sales or purchases.
  if(p.kind==4&&!draft.quantity(actor,1)&&draft.quantity(c.vendor,1)<herb_batch)
   draft.transfer_batch(p.peer,actor,1,herb_batch);
  if(p.kind==5&&draft.quantity(p.peer,1)<herb_batch)
   draft.transfer_batch(actor,p.peer,1,herb_batch-draft.quantity(p.peer,1));
  if(p.kind==2&&!draft.stock(p.peer,p.input)&&!draft.stock(p.peer,p.output)&&!draft.produced(p.peer)){
   const auto* l=draft.stock(p.actor,p.input);if(l){auto delivery=draft;if(delivery.transfer(l->id,p.peer,1,0))draft=std::move(delivery);}
  }
 }
 draft.jobs_.at(actor).stage=1;++draft.revision_;*this=std::move(draft);
}
void Ledger::finish(const EconomyConfig& c,Id actor){
 if(!actor)actor=primary_;
 auto j=job(actor);if(!j.start||!j.stage)return;const auto& p=c.plans[j.plan];
 auto draft=*this;
 if((p.kind==0||p.kind==3)&&!draft.stock(actor,p.output)){
  if(const auto* input=draft.stock(actor,p.input)){
   const auto id=input->id,quality=input->quality;auto production=draft;
   if(production.take(id,1)&&production.add(actor,p.output,quality,1)&&production.produced(actor)<UINT64_MAX){++production.produced_[actor];draft=std::move(production);}
  }
 }
 draft.jobs_.erase(actor);++draft.revision_;*this=std::move(draft);
}
void Ledger::write(std::ostream& out)const{
 // Preserve the old SBSCENE11 ledger serialization for that historical fixture.
 if(extended_)out<<"SBLEDGER2 "<<serial_<<" "<<revision_<<"\n";
 else out<<"SBLEDGER1 "<<serial_<<" "<<revision_<<" "<<job()<<" "<<stage()<<"\n";
 out<<wallets_.size()<<"\n";for(const auto& [id,v]:wallets_)out<<id<<" "<<v<<"\n";
 out<<lots_.size()<<"\n";for(const auto& [id,l]:lots_)out<<id<<" "<<l.owner<<" "<<l.item<<" "<<l.quality<<" "<<l.quantity<<"\n";
 out<<harvests_.size()<<"\n";for(const auto& [id,h]:harvests_)out<<id<<" "<<h.ready<<" "<<h.count<<"\n";
 if(extended_){
  out<<jobs_.size()<<"\n";for(const auto& [id,j]:jobs_)out<<id<<" "<<j.plan<<" "<<j.start<<" "<<j.stage<<"\n";
  out<<produced_.size()<<"\n";for(const auto& [id,count]:produced_)out<<id<<" "<<count<<"\n";
  // Optional canonical extension: old v2 saves with no knowledge section
  // remain byte-identical. Never invent missing historical progress.
  const auto n=std::count_if(field_knowledge_.begin(),field_knowledge_.end(),[](auto v){return v!=0;});
  if(n){
   out<<"SBKNOW1 "<<n<<"\n";
   for(unsigned i=1;i<=item_count_;++i)if(field_knowledge_[i])out<<i<<" "<<field_knowledge_[i]<<"\n";
  }
 }
}
bool Ledger::read(std::istream& in,const EconomyConfig& c,uint64_t tick){
 Ledger d(c);std::string tag;size_t n=0;
 if(!source_actor_seeds_.empty()&&(!c.enabled()||!source_lot_mode_))return false;
 for(const auto& [id,seed]:source_actor_seeds_)if(!d.add_source_actor(id,seed))return false;
 unsigned smith_balance=smith_capital;
 if(smith_){
  if(!c.enabled()||!d.wallets_.emplace(smith_,smith_capital).second)return false;
  for(unsigned i=0;i<stock_ids_.size();++i){
   const auto* w=weapon(stock_ids_[i]);const auto& o=offers[i];
   const bool sold=!receipts_[i].empty();
   if(!w||!valid_smith_instance(*w,o,smith_,sold,source_lot_mode_))return false;
   if(sold)smith_balance+=o.price;
  }
  d.smith_=smith_;d.stock_ids_=stock_ids_;d.receipts_=receipts_;
 }
 if(!(in>>tag>>d.serial_>>d.revision_)||tag!=(d.extended_?"SBLEDGER2":"SBLEDGER1")||!d.serial_)return false;
 auto valid_job=[&](Id actor,const ProductionJob& j){
  if(j.plan>=c.plans.size()||!j.start||j.start>tick||j.stage>1)return false;
  const auto& p=c.plans[j.plan];const auto elapsed=tick-j.start;
  return actor==p.actor&&elapsed<2*p.travel_ticks+p.work_ticks&&j.stage==unsigned(elapsed>=p.travel_ticks);
 };
 if(!d.extended_){ProductionJob j;if(!(in>>j.start>>j.stage)||(!j.start&&j.stage))return false;if(j.start){if(!valid_job(c.worker,j))return false;d.jobs_.emplace(c.worker,j);}}
 if(!(in>>n)||n!=d.wallets_.size())return false;
 std::set<Id> seen;uint64_t total=0,expected=0;for(auto [id,v]:d.wallets_)expected+=v;
 for(size_t i=0;i<n;++i){Id id;unsigned v;if(!(in>>id>>v)||!d.wallets_.count(id)||!seen.insert(id).second||v>cap)return false;d.wallets_[id]=v;total+=v;}
 if(total!=expected||(smith_&&d.balance(smith_)!=smith_balance))return false;
 if(!(in>>n)||n>max_lots)return false;
 std::set<std::array<uint64_t,3>> unique;
 for(size_t i=0;i<n;++i){Lot l;if(!(in>>l.id>>l.owner>>l.item>>l.quality>>l.quantity)||!l.id||l.id>=d.serial_||!d.wallets_.count(l.owner)||!d.source_item_allowed(l.item)||l.quality>100||!l.quantity||l.quantity>cap||(!source_lot_mode_&&!unique.insert({l.owner,l.item,l.quality}).second)||!d.lots_.emplace(l.id,l).second)return false;}
 if(!(in>>n)||n!=d.harvests_.size())return false;
 seen.clear();
 for(size_t i=0;i<n;++i){Id id;Harvest h;if(!(in>>id>>h.ready>>h.count)||!d.harvests_.count(id)||!seen.insert(id).second||(!h.count)!=(!h.ready)||h.count>UINT64_MAX/2)return false;auto node=std::find_if(c.nodes.begin(),c.nodes.end(),[&](const auto& x){return x.id==id;});if(node==c.nodes.end()||(h.count&&(h.ready<node->respawn||h.ready-node->respawn>tick)))return false;d.harvests_[id]=h;}
 if(d.extended_){
  if(!(in>>n)||n>c.plans.size())return false;std::set<Id> peers;
  for(size_t i=0;i<n;++i){Id actor;ProductionJob j;if(!(in>>actor>>j.plan>>j.start>>j.stage)||!valid_job(actor,j)||!d.jobs_.emplace(actor,j).second)return false;auto peer=c.plans[j.plan].peer;if(peer&&!peers.insert(peer).second)return false;}
  // Match the runtime's exclusive actor/peer reservation rule on restore.
  // A peer may not simultaneously be away on its own production trip.
  for(const auto& [actor,j]:d.jobs_)if(peers.count(actor))return false;
  if(!(in>>n)||n>c.plans.size())return false;
  for(size_t i=0;i<n;++i){Id actor;uint64_t count;if(!(in>>actor>>count)||!count||!c.producer(actor)||!d.produced_.emplace(actor,count).second)return false;}
  in>>std::ws;
  if(!in.eof()){
   if(!(in>>tag>>n)||tag!="SBKNOW1"||!n||n>d.item_count_)return false;
   uint64_t sum=0;
   for(size_t i=0;i<n;++i){
    unsigned item;uint64_t count;
    if(!(in>>item>>count)||!item||item>d.item_count_||!count||count>d.revision_||d.field_knowledge_[item])return false;
    uint64_t committed=0;
    for(const auto& node:c.nodes)if(node.item==item)
     committed=std::min<uint64_t>(d.revision_,committed+d.harvests_.at(node.id).count);
    if(count>committed||sum+count>d.revision_)return false;
    d.field_knowledge_[item]=count;sum+=count;
   }
  }
 }
 for(const auto& [id,w]:weapons_)if(id>=d.serial_||d.lots_.count(id)||!d.wallets_.count(w.owner))return false;
 d.weapons_=weapons_;d.reservations_=reservations_;d.locked_=locked_;
 d.source_weapon_ids_=source_weapon_ids_;d.source_weapon_serial_=source_weapon_serial_;
 d.source_lot_mode_=source_lot_mode_;d.source_storage_=source_storage_;d.source_stock_=source_stock_;d.source_lot_offers_=source_lot_offers_;d.source_durable_offers_=source_durable_offers_;
 d.source_lot_receipts_=source_lot_receipts_;d.source_lot_pruned_=source_lot_pruned_;d.source_offer_receipts_=source_offer_receipts_;
 d.source_lot_reservations_=source_lot_reservations_;d.source_reserved_receipts_=source_reserved_receipts_;
 d.source_production_summary_=source_production_summary_;d.source_production_receipts_=source_production_receipts_;
 d.source_receipt_order_=source_receipt_order_;d.source_smith_ordered_=source_smith_ordered_;
 std::map<Id,uint64_t> historical_production;
 if(!d.validate_source_production_history(c,historical_production))return false;
 for(const auto& [actor,count]:historical_production)if(d.produced(actor)<count)return false;
 if((d.source_lot_mode_&&!d.validate_source_lots(c))||!d.validate_source_offer_receipts(c)||!d.validate_source_lot_receipts()||!d.validate_source_lot_reservations()||!d.validate_source_reserved_receipts()||!d.validate_source_receipt_order())return false;
 d.source_reservation_clocks_=source_reservation_clocks_;
 d.source_quarantine_flags_=source_quarantine_flags_;d.source_quarantine_=source_quarantine_;
 *this=std::move(d);return true;
}
}
