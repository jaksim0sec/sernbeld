#include "game/application/preview_host.h"
#include <algorithm>
#include <array>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>

namespace {
std::string read(const std::string& path){
    std::ifstream in(path,std::ios::binary);
    if(!in) return {};
    return {std::istreambuf_iterator<char>(in),std::istreambuf_iterator<char>()};
}
#define REQUIRE(condition) do { if(!(condition)){std::cerr<<"Host ABI FAIL: "<<#condition<<" at "<<__LINE__<<"\n";sb_close();return 1;} } while(false)
}
int main(int argc,char** argv){
    REQUIRE(argc==2);
    const auto scene=read(std::string(argv[1])+"/scene.txt");
    const auto glb=read(std::string(argv[1])+"/blacksmith.glb");
    REQUIRE(!scene.empty()&&!glb.empty());
    REQUIRE(sb_command_tick()==-1&&sb_state()==nullptr);
    REQUIRE(sb_open(scene.data(),scene.size(),glb.data(),glb.size(),42,0,91,0));
    REQUIRE(sb_command_tick()==0);
    const auto* state=sb_state();REQUIRE(state!=nullptr);
    std::array<double,SB_PLAYER_STATE_COUNT> initial{};
    std::copy_n(state,initial.size(),initial.begin());
    const std::string saved=sb_save();
    REQUIRE(!saved.empty());
    REQUIRE(sb_step(1,0,0,1000,0));
    REQUIRE(sb_command_tick()==1);
    REQUIRE(!sb_step(1,0,0,1000,0));
    const std::string moved=sb_save();
    REQUIRE(saved!=moved);
    const auto malformed=saved+"junk";
    REQUIRE(!sb_restore(malformed.data(),malformed.size()));
    REQUIRE(std::string(sb_save())==moved);
    REQUIRE(sb_restore(saved.data(),saved.size()));
    REQUIRE(sb_command_tick()==0);
    state=sb_state();REQUIRE(state&&std::equal(initial.begin(),initial.end(),state));
    REQUIRE(std::string(sb_save())==saved);
    // An invalid load must not destroy an already running session.
    REQUIRE(!sb_open(scene.data(),scene.size(),glb.data(),glb.size()-1,42,0,91,0));
    REQUIRE(std::string(sb_save())==saved);
    sb_close();sb_close();
    REQUIRE(sb_command_tick()==-1&&sb_state()==nullptr);
    REQUIRE(sb_open(scene.data(),scene.size(),glb.data(),glb.size(),42,0,91,0));
    REQUIRE(std::string(sb_save())==saved);
    sb_close();
    std::cout<<"PASS native shared host: open, commands, atomic restore, close and reopen\n";
}
