// Opens a scene through the real host ABI, walks, gathers-state, saves, restores.
#include "game/application/preview_host.h"
#include <cmath>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>
static std::string rd(const char* p){std::ifstream i(p,std::ios::binary);return {std::istreambuf_iterator<char>(i),{}};}
int main(int c,char**v){
 if(c!=3){std::cerr<<"usage: region_probe scene.txt world.glb\n";return 2;}
 auto s=rd(v[1]),g=rd(v[2]);
 if(!sb_open(s.data(),s.size(),g.data(),g.size(),42,0,91,0)){std::cout<<"OPEN FAIL: "<<sb_open_error()<<"\n";return 1;}
 const double* st=sb_state();if(!st)return 1;
 const double x=st[0],z=st[2];std::cout<<"open ok spawn "<<st[0]<<" "<<st[1]<<" "<<st[2]<<"\n";
 for(int i=0;i<180;i++){auto t=(uint32_t)sb_command_tick();if(!sb_step(1,t,0,1000,0)){std::cout<<"STEP FAIL at "<<i<<"\n";return 1;}}
 st=sb_state();
 if(!st||!(std::hypot(st[0]-x,st[2]-z)>0.01)){std::cerr<<"Movement failed\n";return 1;}
 const double endX=st[0],endZ=st[2];
 std::cout<<"after 180 ticks "<<st[0]<<" "<<st[1]<<" "<<st[2]<<"\n";
 std::string gs=sb_gather_state()?sb_gather_state():"";std::cout<<"gather_state bytes "<<gs.size()<<"\n";
 std::cout<<"encounter "<<(sb_encounter()?"present":"none")<<"\n";
 if(gs.empty()||sb_encounter()){std::cerr<<"Unexpected product state\n";return 1;}
 const char* data=sb_save();
 if(!data||!*data)return 1;
 std::string saved=data;
 if(!sb_step(1,(uint32_t)sb_command_tick(),1000,0,0))return 1;
 if(!sb_restore(saved.data(),saved.size())){std::cout<<"RESTORE FAIL\n";return 1;}
 st=sb_state();
 const auto* restored=sb_gather_state();
 if(!st||st[0]!=endX||st[2]!=endZ||!restored||gs!=restored||sb_encounter()){
  std::cerr<<"Restored position, gathering or encounter state mismatch\n";return 1;
 }
 std::cout<<"restore ok, save bytes "<<saved.size()<<", tag "<<saved.substr(0,saved.find(' '))<<"\n";
 sb_close();std::cout<<"PASS region probe\n";
}
