#include "game/character/rig.hpp"
#include <fstream>
#include <cmath>
#include <iostream>
#include <string>
#define CHECK(x) do{if(!(x)){std::cerr<<"FAIL rig line "<<__LINE__<<": "<<#x<<"\n";return 1;}}while(false)
int main(int argc,char** argv){
    using namespace sb;CHECK(argc==2);
    for(auto body:{"male","female"}){
        const std::string dir=std::string(argv[1])+"/"+body;
        std::ifstream data(dir+".rig"),oracle(dir+".oracle");Rig rig;CHECK(read_rig(data,rig));
        std::vector<Quat> local(47);std::vector<BoneFrame> expected(47),actual;
        for(size_t i=0;i<47;++i){
            for(auto& v:local[i])CHECK(bool(oracle>>v));
            for(auto& v:expected[i].position)CHECK(bool(oracle>>v));
            for(auto& v:expected[i].rotation)CHECK(bool(oracle>>v));
        }
        CHECK(evaluate_pose(rig,local,actual));
        for(size_t i=0;i<47;++i){
            for(int k=0;k<3;++k)CHECK(std::abs(actual[i].position[k]-expected[i].position[k])<1e-8);
            double dot=0;for(int k=0;k<4;++k)dot+=actual[i].rotation[k]*expected[i].rotation[k];
            CHECK(std::abs(std::abs(dot)-1)<1e-8);
        }
        unsigned count;CHECK(bool(oracle>>count)&&count>20&&count<10000);
        for(unsigned i=0;i<count;++i){
            Vec3 rest,expected;std::array<unsigned,4> joints,weights;
            for(auto& v:rest)CHECK(bool(oracle>>v));for(auto& v:joints)CHECK(bool(oracle>>v));
            for(auto& v:weights)CHECK(bool(oracle>>v));for(auto& v:expected)CHECK(bool(oracle>>v));
            auto p=skin_vertex(rig,actual,rest,joints,weights);
            for(int k=0;k<3;++k)CHECK(std::abs(p[k]-expected[k])<1e-7);
        }
        auto cyclic=rig;cyclic.bones[0].parent=0;CHECK(!evaluate_pose(cyclic,local,actual));
        std::cout<<"PASS original "<<body<<" 47-bone CPU pose and "<<count<<" skin samples\n";
    }
}
