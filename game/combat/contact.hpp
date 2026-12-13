#pragma once
#include "game/contracts/authority.hpp"
#include <array>
#include <functional>
#include <optional>
#include <vector>
namespace sb {
using CombatPoint=std::array<double,3>;
// Adapter provides the registered, alive, same-region hostile hurtboxes.
// Multiple boxes with the same entity ID are one target, not extra damage.
struct CombatBody {
    Id id=0;
    CombatPoint feet{};
    double height=0,radius=0;
};
struct CombatContact {
    Id id=0;
    CombatPoint point{};
    double distance=0;
};
struct CombatTarget {
    Id id=0;
    CombatPoint point{},feet{};
    double score=0,distance=0,radius=0;
};
// Ray returns clear length in metres; no renderer participation.
using CombatRay=std::function<double(CombatPoint,CombatPoint,double)>;
// Source Nova area event: current actor XZ, committed castGround, authored local offset.
CombatPoint nova_contact_origin(CombatPoint actor,double cast_ground,CombatPoint heading);
// Source sampled animation geometry, clipped to the active frame interval.
using PoseContactSample=std::array<std::int32_t,6>;
using PoseSupportSample=std::array<std::int32_t,7>;
// Exact source supportFeet correction relative to the baked flat-ground pose.
double pose_support_delta(const PoseSupportSample&,double left_relative_floor,double right_relative_floor);
std::vector<CombatContact> sampled_pose_contacts(const PoseContactSample&,const PoseContactSample&,CombatPoint actor,CombatPoint heading,double low,double high,const std::vector<CombatBody>&,const CombatRay&,std::optional<CombatPoint> previous_actor={});
std::optional<double> capsule_entry(CombatPoint from,CombatPoint delta,const CombatBody&,double padding);
std::optional<CombatPoint> area_contact(CombatPoint origin,double radius,double vertical,const CombatBody&,std::optional<CombatPoint> forward={},double min_dot=-1);
std::vector<CombatContact> segment_contacts(CombatPoint from,CombatPoint to,double padding,const std::vector<CombatBody>&,const CombatRay&);
// Original multi-target areas enumerate registered targets and take their first visible hurtbox.
// Single-target areas retain nearest eligible contact ordering.
enum class AreaContactMode { nearest, source_multiple };
std::vector<CombatContact> area_contacts(CombatPoint origin,double radius,double vertical,const std::vector<CombatBody>&,const CombatRay&,std::optional<CombatPoint> forward={},double min_dot=-1,AreaContactMode mode=AreaContactMode::nearest);
std::optional<CombatTarget> select_combat_target(const std::vector<CombatBody>&,CombatPoint origin,CombatPoint intent,double range,double half_angle,double close_range=2,Id preferred=0);
}
