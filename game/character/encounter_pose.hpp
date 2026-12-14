#pragma once
#include "game/character/encounter_gait.hpp"
#include "game/character/rig.hpp"
#include <array>
#include <functional>
#include <vector>
#include <istream>
namespace sb {
// Original rigid skeleton's joint order (not the separate 47-joint human rig).
constexpr unsigned encounter_joints=21;
struct EncounterRigidJoint {int parent=-1;Vec3 rest{};Quat rotation{0,0,0,1};};
struct EncounterGripKey {double t=0;Quat q{};};
struct EncounterHand {Vec3 h,pn,g,e,grip,palm;};
struct EncounterTargetKey {double t=0;unsigned ease=0;std::array<double,9> values{};};
struct EncounterTargetTrack {unsigned width=0;std::vector<EncounterTargetKey> keys;};
enum EncounterChannel {ecHip,ecYaw,ecPel,ecWaist,ecChest,ecNeck,ecHead,ecLf,ecRf,ecKp,ecRh,ecLh,ecRp,ecLp,ecGrip,ecHs,ecL2,ecFs,ecCount};
using EncounterTargets=std::array<std::array<double,9>,ecCount>;
struct EncounterTargetClip {double duration=0;bool loop=false;std::array<EncounterTargetTrack,ecCount> tracks;};
struct EncounterPoseModel {
    std::array<EncounterRigidJoint,encounter_joints> joints;
    double body_scale=1,rest_hip=0,arm_length=0;
    Vec3 shoulder{},chest_rest{};
    std::array<double,2> ankles{};
    std::array<EncounterHand,2> hands;
    std::array<std::vector<EncounterGripKey>,4> grips;
    std::array<std::vector<Vec3>,2> soles;
    // Rigid attachment coordinates in the right-hand local frame.
    std::array<Vec3,2> attachment;
    EncounterTargetClip stance,action;
};
struct EncounterRigidPart {unsigned joint=0;std::array<double,16> local{};};
struct EncounterRigidPose {
    Vec3 pelvis{};
    std::array<Quat,encounter_joints> rotations{};
    std::array<BoneFrame,encounter_joints> frames{};
    std::array<Vec3,2> attachment{};
};
using EncounterFloor=std::function<double(double,double)>;
std::array<double,16> encounter_part_matrix(const EncounterRigidPose&,const EncounterRigidPart&);
bool read_encounter_pose_model(std::istream&,EncounterPoseModel&);
EncounterTargets sample_encounter_targets(const EncounterTargetClip&,double time,double lag_scale=1);
EncounterRigidPose encounter_stance_pose(const EncounterPoseModel&,const EncounterGait&);
double encounter_requested_travel(const EncounterPoseModel&,unsigned elapsed);
EncounterRigidPose encounter_action_pose(const EncounterPoseModel&,const EncounterGait&,const EncounterRigidPose& entry,
    unsigned elapsed,Vec3 world_root,double heading,const EncounterFloor&,bool adapt_feet=false);
}
