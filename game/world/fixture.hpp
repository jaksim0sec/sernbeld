#pragma once
#include <cstdint>
#include <istream>
#include <string>
#include <vector>
#include <map>
#include <set>
#include <utility>
#include <memory>
#include "game/contracts/authority.hpp"
#include "game/world/mesh_collision.hpp"
#include "game/items/ledger.hpp"
#include "game/combat/encounter.hpp"
namespace sb {
namespace outer_source {struct Source;}
struct Box { std::int32_t minx,miny,minz,maxx,maxy,maxz; bool climbable=false; };
struct Heightfield {
    std::int32_t x=0,z=0,cell=1000;
    std::uint32_t nx=0,nz=0;
    std::vector<std::int32_t> heights;
};
struct Water {std::int32_t minx,minz,maxx,maxz,surface;};
// Source rendered river ribbon; waterfall sheets deliberately excluded.
struct RiverTriangle {std::array<Point3,3> points;};
constexpr double river_cell=24.;
// Original non-climbable tree trunks; millimetre registration, no mesh proxy.
struct Cylinder {std::int32_t x,z,r,y0,y1;};
constexpr double cylinder_cell=24.;
// Source highland analytic shapes, in metres and original yaw basis.
struct HighlandPrimitive {std::uint32_t source=0;bool cylinder=false;double x=0,z=0,hx=0,hz=0,c=1,s=0,bottom=0,top=0;bool walking_only=false;};
struct SurfacePatch {std::int32_t minx,minz,maxx,maxz,h0,h1,axis;};
struct TownTarget {std::uint32_t id=0,kind=0;std::int32_t x=0,y=0,z=0;std::string identity,name,title,line;};
struct ResidentEvent {std::uint32_t minute=0,mode=0;std::vector<std::array<std::int32_t,3>> route;std::vector<std::uint64_t> distance;};
struct ResidentSchedule {std::uint32_t id=0;std::vector<ResidentEvent> events;};
struct SourceJointRoute {Id assistant=0,carpenter=0;unsigned assistant_start=0,assistant_end=0,carpenter_start=0,carpenter_end=0;std::vector<std::array<int32_t,3>> route;};
struct Scene {
    std::string content;
    std::uint32_t asset_bytes=0;
    std::vector<Box> boxes;
    Heightfield terrain;
    std::vector<Water> water;
    std::vector<RiverTriangle> river_faces;
    std::map<std::pair<int,int>,std::vector<std::uint32_t>> river_grid;
    std::vector<Cylinder> cylinders;
    std::map<std::pair<int,int>,std::vector<std::uint32_t>> cylinder_grid;
    std::vector<HighlandPrimitive> highland_primitives;
    // Ordinary source-box collision is analytic; original mesh faces remain
    // registered for stable traversal features and old save references.
    std::set<std::uint32_t> walking_mesh_sources;
    std::string previous_content;
    std::string region_without_encounter;
    // Additional explicitly registered ancestors of the live-pose preview.
    std::string live_pose_legacy,live_pose_previous;
    // Explicit isolated equipped live-pose evaluation, never a world grant.
    std::string live_pose_fixture_weapon;
    std::vector<SurfacePatch> patches;
    MeshCollision mesh;
    std::int32_t spawn_x=0,spawn_z=6000;
    bool bounded=false;
    // SBSCENE14 adds the original procedural fallback outside the immutable
    // SBSCENE13 grid. Legacy limits and content remain unchanged.
    bool full_region=false,outer_region=false;
    std::shared_ptr<const outer_source::Source> outer;
    std::int32_t horizontal_limit_mm()const{return outer_region?1500000:full_region?source_grid_position_limit:position_limit;}
    std::vector<TownTarget> targets;
    std::vector<ResidentSchedule> schedules;
    EconomyConfig economy;
    SourceJointRoute source_joint;
    EncounterDefinition encounter;
};
std::vector<std::uint32_t> cylinder_candidates(const Scene&,double minx,double minz,double maxx,double maxz);
std::vector<std::uint32_t> highland_candidates(const Scene&,double minx,double minz,double maxx,double maxz);
std::optional<double> highland_support(const Scene&,double x,double z,double maximum,double radius);
bool read_scene(std::istream&,Scene&,std::string* diagnostic=nullptr);
bool validate_glb(std::istream&,std::uint32_t expected);
}
