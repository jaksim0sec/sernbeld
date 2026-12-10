#pragma once
#include "game/world/fixture.hpp"
#include <cstdint>
#include <functional>
#include <optional>
#include <vector>
namespace sb {
// Port of the original WorldCollision contract used by Player.candidate():
//   src/core/world-collision-runtime.js  (surfaceBoundarySweep, meshContacts,
//     interiorContact, leavingClosedSide, connectedWalkFace, reachableWalkFace,
//     sweepFace, meshDescent, meshCeiling, meshSlope, staticSweep, contacts)
//   src/core/world-collision-legacy.js   (sweepPrimitive, closestSweepTime)
//   src/render/world-render.part.js      (playerContact, playerCeiling)
// Only geometry present in the shared Scene is covered: axis-aligned authored
// boxes and authored triangle-mesh sources. Body: vertical cylinder.
// Results are double-precision metres; no state is written.
namespace collision {
constexpr double skin=.002;
// Stable collider identity for the original "existing overlap may only
// decrease" rule: box index, closed-source recovery key, or open face.
enum class Kind:std::uint8_t {box=1,source=2,face=3,cylinder=4,highland=5};
struct Collider {Kind kind=Kind::box;std::uint32_t index=0;bool operator==(const Collider& o)const{return kind==o.kind&&index==o.index;}};
struct Contact {double nx=0,nz=0,depth=0,toi=0;Collider collider{};std::uint32_t instance=0;};
struct MoveContext {bool grounded=false;double floor=0;bool finite_floor=false;};
struct Slope {double ux=0,uz=0,k=0;};
// Original meshSlope tri-state: nullopt = no mesh support exactly at floor
// (undefined), walk = known walkable (null), else the uphill slide basis.
struct MeshSlope {bool present=false,walk=false;Slope slope{};};

// Body overlap at feet y: registered boxes then mesh faces (playerContacts).
// `from` (optional) enables leavingClosedSide, as in the original candidate.
std::vector<Contact> contacts(const Scene&,double x,double z,double y,double radius,double height,const double* from=nullptr);
// Original surfaceBoundarySweep restricted to triangle-mesh sources.
std::vector<Contact> boundary_sweep(const Scene&,double x,double z,double y,double dx,double dz,double radius,double height,const MoveContext* move);
// Original staticSweep: continuous circle sweep against registered boxes and cylinders.
std::vector<Contact> static_sweep(const Scene&,double x,double z,double y,double dx,double dz,double radius,double height);
// Highest source cylinder top (point or body-disk support); no traversal admission.
std::optional<double> cylinder_support(const Scene&,double x,double z,double maximum,double radius);
// Original meshDescent: block-only faces arresting downward motion. Returns limitY.
std::optional<double> mesh_descent(const Scene&,double x,double z,double y,double target,double radius);
// Original playerCeiling for boxes and meshes (no roof slabs in the scene).
double ceiling(const Scene&,double x,double z,double y,double target,double radius,double height);
MeshSlope mesh_slope(const Scene&,double x,double z,double floor);
// Original immutable mesh traversal queries. Source identities refer to
// the authored Scene; no gameplay state, pose or search budget is owned here.
struct MeshEntry {std::uint32_t source=0;std::size_t face=0;double toi=0,nx=0,nz=0;Point3 normal{};};
struct ClimbFace {Point3 point{},normal{};double along=0,grade=0;std::size_t feature=0;};
struct MantlePoint {Point3 point{},normal{};std::size_t feature=0;};
struct MantlePlan {std::uint32_t source=0;double toi=0,nx=0,nz=0,over=0;MantlePoint stand{};std::array<MantlePoint,2> hands{};};
std::vector<MeshEntry> mesh_traversal_entries(const Scene&,double x,double z,double y,double dx,double dz,double radius,double height,double reach,double alignment);
std::optional<ClimbFace> mesh_climb_face(const Scene&,std::uint32_t source,double x,double z,double y,double dx,double dz,double lo,double hi);
// Stop at the first visitor-accepted offer, matching the source generator.
// Optional counts measure actual stance sample work without changing it.
bool visit_mesh_mantle_plans(const Scene&,const MeshEntry&,double x,double z,double y,double dx,double dz,double radius,double height,double step,double reach,const std::function<bool(const MantlePlan&)>& visitor,std::size_t* samples=nullptr);
std::vector<MantlePlan> mesh_mantle_plans(const Scene&,const MeshEntry&,double x,double z,double y,double dx,double dz,double radius,double height,double step,double reach);
// Exact source meshSupport selection for traversal (includes feature/normal).
std::optional<MantlePoint> mesh_traversal_support(const Scene&,double x,double z,double maximum,double minimum);
// Exposed for conformance tests only.
std::optional<Contact> interior(const Scene&,std::size_t source,double x,double z,double y,double radius,double height);
}
}
