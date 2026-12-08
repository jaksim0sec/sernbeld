#include "game/items/ledger.hpp"
#include <algorithm>
#include <set>
namespace sb {
namespace {constexpr unsigned cap=1000000;constexpr uint32_t max_lots=4096;}
Ledger::Ledger(const EconomyConfig& c){
 if(!c.enabled())return;
 wallets_={{player_id,c.player_silver},{c.vendor,c.vendor_silver},{c.worker,c.worker_silver}};
 for(const auto& n:c.nodes)harvests_.emplace(n.id,Harvest{});
}
unsigned Ledger::balance(Id id)const{auto i=wallets_.find(id);return i==wallets_.end()?0:i->second;}
bool Ledger::available(Id id,uint64_t tick)const{auto i=harvests_.find(id);return i!=harvests_.end()&&tick>=i->second.ready;}
bool Ledger::add(Id owner,unsigned item,unsigned quality,unsigned qty){
 if(!wallets_.count(owner)||item<1||item>3||quality>100||!qty||qty>cap)return false;
 for(auto& [id,l]:lots_)if(l.owner==owner&&l.item==item&&l.quality==quality){
  if(l.quantity>cap-qty)return false;
  l.quantity+=qty;return true;
 }
 if(lots_.size()>=max_lots||serial_==UINT32_MAX)return false;
 auto id=serial_++;lots_.emplace(id,Lot{id,owner,item,quality,qty});return true;
}
bool Ledger::take(uint32_t id,unsigned qty){
 auto i=lots_.find(id);if(i==lots_.end()||!qty||qty>i->second.quantity)return false;
 if(i->second.quantity==qty)lots_.erase(i);else i->second.quantity-=qty;return true;
}
bool Ledger::transfer(uint32_t id,Id buyer,unsigned qty,unsigned price){
 auto i=lots_.find(id);if(i==lots_.end()||!qty||qty>i->second.quantity||i->second.owner==buyer||!wallets_.count(buyer))return false;
 const auto l=i->second;const uint64_t cost=uint64_t(qty)*price;
 if(cost>balance(buyer)||cost>cap-balance(l.owner))return false;
 if(!take(id,qty)||!add(buyer,l.item,l.quality,qty))return false;
 wallets_[buyer]-=unsigned(cost);wallets_[l.owner]+=unsigned(cost);return true;
}
const Lot* Ledger::stock(Id owner,unsigned item)const{for(const auto& [id,l]:lots_)if(l.owner==owner&&l.item==item)return &l;return nullptr;}
bool Ledger::gather(const GatherNode& n,uint64_t tick,uint64_t seed){
 if(revision_==UINT32_MAX||!available(n.id,tick)||tick>UINT64_MAX-n.respawn)return false;
 auto draft=*this;auto& h=draft.harvests_.at(n.id);
 if(h.count>=UINT64_MAX/2)return false;
 auto amount=n.min+unsigned(random_at(seed,n.id,5,h.count*2)%(n.max-n.min+1));
 auto quality=unsigned(random_at(seed,n.id,5,h.count*2+1)%101);
 if(!draft.add(player_id,n.item,quality,amount))return false;
 h.ready=tick+n.respawn;++h.count;++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::trade(const EconomyConfig& c,Id npc,bool buy,uint32_t id,unsigned qty,unsigned price){
 if(revision_>=UINT32_MAX-2||!qty||qty>cap)return false;
 auto it=lots_.find(id);if(it==lots_.end())return false;auto l=it->second;
 unsigned expected=0;
 if(npc==c.vendor&&l.item<=2)expected=c.value[l.item]*(buy?2:1);
 else if(npc==c.worker&&buy&&l.item==3)expected=c.product_price;
 else return false;
 if(price!=expected||l.owner!=(buy?npc:player_id))return false;
 auto draft=*this;if(!draft.transfer(id,buy?player_id:npc,qty,price))return false;
 ++draft.revision_;*this=std::move(draft);return true;
}
bool Ledger::start_job(const EconomyConfig& c,uint64_t tick){
 if(job_||!tick||revision_>=UINT32_MAX-2||!c.travel_ticks||!stock(c.vendor,1)||stock(c.worker,1)||stock(c.worker,3)||balance(c.worker)<c.value[1]*2)return false;
 job_=tick;stage_=0;++revision_;return true;
}
void Ledger::acquire(const EconomyConfig& c,bool present){
 if(!job_||stage_!=0)return;
 auto draft=*this;
 if(present){const auto* l=draft.stock(c.vendor,1);if(l){auto purchase=draft;if(purchase.transfer(l->id,c.worker,1,c.value[1]*2))draft=std::move(purchase);}}
 draft.stage_=1;if(draft.revision_!=UINT32_MAX)++draft.revision_;*this=std::move(draft);
}
void Ledger::finish(const EconomyConfig& c){
 if(!job_||stage_!=1)return;
 auto draft=*this;
 if(const auto* input=draft.stock(c.worker,1)){
  const auto id=input->id,quality=input->quality;auto production=draft;
  if(!draft.stock(c.worker,3)&&production.take(id,1)&&production.add(c.worker,3,quality,1))draft=std::move(production);
 }
 draft.job_=0;draft.stage_=0;if(draft.revision_!=UINT32_MAX)++draft.revision_;*this=std::move(draft);
}
void Ledger::write(std::ostream& out)const{
 out<<"SBLEDGER1 "<<serial_<<" "<<revision_<<" "<<job_<<" "<<stage_<<"\n";
 out<<wallets_.size()<<"\n";for(const auto& [id,v]:wallets_)out<<id<<" "<<v<<"\n";
 out<<lots_.size()<<"\n";for(const auto& [id,l]:lots_)out<<id<<" "<<l.owner<<" "<<l.item<<" "<<l.quality<<" "<<l.quantity<<"\n";
 out<<harvests_.size()<<"\n";for(const auto& [id,h]:harvests_)out<<id<<" "<<h.ready<<" "<<h.count<<"\n";
}
bool Ledger::read(std::istream& in,const EconomyConfig& c,uint64_t tick){
 Ledger d(c);std::string tag;size_t n=0;
 if(!(in>>tag>>d.serial_>>d.revision_>>d.job_>>d.stage_)||tag!="SBLEDGER1"||!d.serial_||d.stage_>1||(!d.job_&&d.stage_)||d.job_>tick)return false;
 if(d.job_&&(!c.travel_ticks||tick-d.job_>=2*c.travel_ticks||d.stage_!=unsigned(tick-d.job_>=c.travel_ticks)))return false;
 if(!(in>>n)||n!=d.wallets_.size())return false;
 std::set<Id> seen;uint64_t total=0;
 for(size_t i=0;i<n;++i){Id id;unsigned v;if(!(in>>id>>v)||!d.wallets_.count(id)||!seen.insert(id).second||v>cap)return false;d.wallets_[id]=v;total+=v;}
 if(total!=uint64_t(c.player_silver)+c.vendor_silver+c.worker_silver)return false;
 if(!(in>>n)||n>max_lots)return false;
 std::set<std::array<uint64_t,3>> unique;
 for(size_t i=0;i<n;++i){Lot l;if(!(in>>l.id>>l.owner>>l.item>>l.quality>>l.quantity)||!l.id||l.id>=d.serial_||!d.wallets_.count(l.owner)||l.item<1||l.item>3||l.quality>100||!l.quantity||l.quantity>cap||!unique.insert({l.owner,l.item,l.quality}).second||!d.lots_.emplace(l.id,l).second)return false;}
 if(!(in>>n)||n!=d.harvests_.size())return false;
 seen.clear();
 for(size_t i=0;i<n;++i){Id id;Harvest h;if(!(in>>id>>h.ready>>h.count)||!d.harvests_.count(id)||!seen.insert(id).second||(!h.count)!=(!h.ready)||h.count>UINT64_MAX/2)return false;auto node=std::find_if(c.nodes.begin(),c.nodes.end(),[&](const auto& x){return x.id==id;});if(node==c.nodes.end()||(h.count&&(h.ready<node->respawn||h.ready-node->respawn>tick)))return false;d.harvests_[id]=h;}
 *this=std::move(d);return true;
}
}
