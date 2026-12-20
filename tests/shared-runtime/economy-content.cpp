#include "game/world/fixture.hpp"
#include "game/items/ledger.hpp"
#include <cassert>
#include <fstream>
#include <sstream>
#include <iostream>
int main(int argc,char** argv){
 assert(argc==2);
 std::ifstream in(argv[1]);
 sb::Scene world;
 assert(sb::read_scene(in,world));
 const auto& c=world.economy;
 const auto& plan=c.plans.at(1);
 assert(c.policy.pickup=="weaving_market"&&c.policy.trade_weight==1.75);
 assert(!c.policy.working(419,false)&&c.policy.working(420,false));
 assert(c.policy.working(540,false)&&!c.policy.working(540,true));
 assert(!c.policy.working(1000,false)&&c.policy.working(1000,true));
 assert(plan.output==8);
 assert(c.recipe(plan.output)&&std::string(c.recipe(plan.output))=="workshop:binding");
 assert(c.place(plan.output)&&std::string(c.place(plan.output))=="weaving");
 sb::Ledger ledger(c);
 assert(ledger.gather(c.nodes.front(),1,91));
 assert(ledger.trade(c,c.vendor,false,ledger.lots().begin()->first,1,c.value[plan.input]));
 assert(ledger.start_job(c,2,1));
 ledger.acquire(c,true,2+plan.travel_ticks,91,plan.actor);
 std::stringstream save;
 ledger.write(save);
 sb::Ledger restored(c);
 assert(restored.read(save,c,2+plan.travel_ticks));
 restored.finish(c,plan.actor);
 assert(restored.quantity(plan.actor,plan.output)==1);
 assert(restored.quote(c,plan.actor,plan.output,true)==17);
 std::cout<<"PASS new workshop output after mid-production restore\n";
}
