#pragma once
#include <array>
#include <istream>
#include <string>
#include <vector>
namespace sb {
using Vec3=std::array<double,3>;
using Quat=std::array<double,4>; // xyzw, identity rest
struct RigBone {std::string id;int parent=-1;Vec3 pivot{};};
struct Rig {std::string source,body;std::vector<RigBone> bones;};
struct BoneFrame {Vec3 position{};Quat rotation{0,0,0,1};};
bool read_rig(std::istream&,Rig&);
bool evaluate_pose(const Rig&,const std::vector<Quat>& local,std::vector<BoneFrame>& world);
Vec3 skin_vertex(const Rig&,const std::vector<BoneFrame>&,Vec3 rest,const std::array<unsigned,4>& joints,const std::array<unsigned,4>& weights);
}
