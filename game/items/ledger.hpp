#pragma once
#include "game/contracts/authority.hpp"
#include <array>
#include <cstdint>
#include <istream>
#include <map>
#include <ostream>
#include <vector>
#include <string>
#include <utility>
namespace sb {
// Immutable original definitions: 1 mugwort, 2 mushroom, 3 dried mugwort.
struct GatherNode {Id id=0;unsigned item=0;std::array<int32_t,3> p{};unsigned min=0,max=0;uint64_t respawn=0;};
struct EconomyConfig {
 Id vendor=0,worker=0;unsigned player_silver=0,vendor_silver=0,worker_silver=0;
 std::array<unsigned,4> value{};unsigned product_price=0;
 std::vector<GatherNode> nodes;
 std::vector<std::array<int32_t,3>> route;
 std::vector<uint64_t> distance;uint64_t travel_ticks=0;
 bool enabled()const{return vendor!=0;}
};
struct Lot {uint32_t id=0;Id owner=0;unsigned item=0,quality=0,quantity=0;};
struct Harvest {uint64_t ready=0,count=0;};
class Ledger {
 uint32_t serial_=1,revision_=0;
 std::map<Id,unsigned> wallets_;
 std::map<uint32_t,Lot> lots_;
 std::map<Id,Harvest> harvests_;
 uint64_t job_=0;unsigned stage_=0;
 bool add(Id,unsigned,unsigned,unsigned);
 bool take(uint32_t,unsigned);
 bool transfer(uint32_t,Id,unsigned,unsigned);
 const Lot* stock(Id,unsigned)const;
public:
 Ledger()=default;
 explicit Ledger(const EconomyConfig&);
 uint32_t revision()const{return revision_;}
 unsigned balance(Id)const;
 const auto& lots()const{return lots_;}
 const auto& harvests()const{return harvests_;}
 uint64_t job()const{return job_;}
 unsigned stage()const{return stage_;}
 bool available(Id,uint64_t)const;
 bool gather(const GatherNode&,uint64_t,uint64_t);
 bool trade(const EconomyConfig&,Id,bool,uint32_t,unsigned,unsigned);
 bool start_job(const EconomyConfig&,uint64_t);
 void acquire(const EconomyConfig&,bool);
 void finish(const EconomyConfig&);
 void write(std::ostream&)const;
 bool read(std::istream&,const EconomyConfig&,uint64_t);
};
}
