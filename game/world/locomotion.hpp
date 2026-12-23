#pragma once
#include "game/world/fixture.hpp"
#include "game/contracts/authority.hpp"
#include "game/world/traversal_search.hpp"
namespace sb {
// Existing Player ground/water subset; mantle, full mesh and rig pending.
// Ordinary physics retains binary64 metres and metres/sec across ticks.
// The existing integer fields are the micrometre compatibility projection;
// traversal anchors remain integer until their planner is migrated.
// Stamina units are 1/120, delay is integral ticks.
constexpr std::int64_t micro=1000000;
struct Mantle {
    // Immutable box index, or high-bit tagged mesh feature (1-based); zero means no action.
    std::uint32_t source=0,elapsed=0;
    std::int64_t x=0,y=0,z=0,ax=0,az=0,tx=0,ty=0,tz=0;
};
struct Climb {
    // One immutable primitive face; actual root path and four hold locations
    // are derived from its geometry, not an unconstrained vertical velocity.
    std::uint32_t source=0,face=0,elapsed=0,ticks=0,lead=0,boost=0;
    std::int64_t x=0,y=0,z=0,tx=0,ty=0,tz=0;
};
// Immutable surface-action authority (mesh and heightfield terrain). The legacy Mantle/Climb rows remain
// compatibility projections; do not regenerate planted anchors every frame.
// Reserved outside the bounded triangle index space. The scene content
// identity binds the immutable terrain geometry, not a synthetic triangle.
constexpr std::uint32_t terrain_traversal_feature=0x7fffffffu;
constexpr std::uint32_t box_traversal_flag=0x40000000u;
inline bool box_traversal_feature(std::uint32_t id){return (id&0xc0000000u)==box_traversal_flag&&id!=terrain_traversal_feature;}
struct MeshAnchor {
    std::uint32_t feature=0; // one-based triangle index, terrain sentinel, or zero
    Point3 point{},normal{};
};
struct LowerFace {std::uint32_t feature=0;double x=0,z=0,nx=0,nz=0;};
struct MeshTraversal {
    // 1 mantle, 2 latch, 3 climb, 4 crest.
    unsigned kind=0,moving=0;
    std::uint32_t feature=0;
    bool steep_side=false,lift_first=false,boost=false;
    double x=0,z=0,nx=0,nz=0,along=0,tilt=0,old_tilt=0,over=0,duration=0;
    Point3 from{},to{};
    std::array<MeshAnchor,4> holds{},previous{};
    // Source primitive corner entry and stacked-face handoff metadata.
    std::optional<Point3> approach,entry_via;
    std::vector<LowerFace> lower;
    bool pull=false;
};
struct Locomotion {
    std::int64_t x=0,y=0,z=6000000,vx=0,vy=0,vz=0;
    std::int32_t stamina=12000,wait=0;
    bool ground=true,exhausted=false,swimming=false,sliding=false;
    Mantle mantle;
    Climb climb;
    std::uint32_t grab=0;
    std::int32_t climb_drain=0;
    // Absent for legacy saves and integer-authored traversal. Present for
    // ordinary movement, including swimming and combat displacement.
    std::optional<std::array<double,6>> continuous;
    std::optional<MeshTraversal> mesh_action;
    traversal_search::Work search;
    traversal_search::Stats search_stats;
    unsigned auto_retry=0;
    bool auto_suppressed=false;
    // Sticky lateral direction during a held curved-face command. Stored
    // command axes are in the authority's existing world-direction frame;
    // original device-local identity will be supplied by the input layer.
    int lateral_dir=0,lateral_x=0,lateral_z=0;
    // Projection of PlayerVitals' derived SP maximum; current SP is owned here.
    std::int32_t stamina_max=12000;
    void clear_lateral(){lateral_dir=lateral_x=lateral_z=0;}
    // Stable registry/save compatibility projection, derived from movement only.
    std::array<std::int32_t,3> position_mm()const;
    Point3 position_metres()const{return continuous?Point3{(*continuous)[0],(*continuous)[1],(*continuous)[2]}:Point3{x/double(micro),y/double(micro),z/double(micro)};}
    Point3 velocity_metres()const{return continuous?Point3{(*continuous)[3],(*continuous)[4],(*continuous)[5]}:Point3{vx/double(micro),vy/double(micro),vz/double(micro)};}
};
struct TraversalContact {Point3 point{},normal{};double weight=0;};
struct TraversalFrame {int mode=0;double phase=0,nx=0,nz=0,from_y=0,to_y=0;std::array<TraversalContact,4> contacts{};};
TraversalFrame traversal_frame(const Scene&,const Locomotion&);
// Exact point support for presentation; does not modify movement.
double presentation_floor(const Scene&,double x,double z,double maximum);
// Forced horizontal speed is an internal committed action, never host input.
// pace replaces the player's two speeds for a body whose own steering already
// shapes its velocity; every surface rule stays the same.
void advance_locomotion(const Scene&,Locomotion&,Move,double forced_speed=-1,double pace=-1);
// Swept positional displacement, independent of ordinary velocity.
void displace_combat(const Scene&,Locomotion&,double dx,double dz);
bool valid_locomotion(const Locomotion&,bool active_dodge=false,std::int32_t horizontal_limit_mm=position_limit);
bool valid_continuous(const Scene&,const Locomotion&);
bool valid_mesh_traversal(const Scene&,const Locomotion&);
// Restore only bounded deterministic memo progress, never trust saved collision evidence.
bool restore_traversal_search(const Scene&,Locomotion&,std::uint64_t tick,unsigned cached);
void limit_horizontal_velocity(Locomotion&,double metres_per_second);
bool valid_climb(const Scene&,const Locomotion&);
bool valid_mantle(const Scene&,const Locomotion&);
std::int32_t millimetres(std::int64_t);
}
