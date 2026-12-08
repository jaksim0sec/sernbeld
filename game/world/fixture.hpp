#pragma once
#include <cstdint>
#include <istream>
#include <string>
#include <vector>
namespace sb {
struct Box { std::int32_t minx,miny,minz,maxx,maxy,maxz; bool climbable=false; };
struct Heightfield {
    std::int32_t x=0,z=0,cell=1000;
    std::uint32_t nx=0,nz=0;
    std::vector<std::int32_t> heights;
};
struct Water {std::int32_t minx,minz,maxx,maxz,surface;};
struct Scene {
    std::string content;
    std::uint32_t asset_bytes=0;
    std::vector<Box> boxes;
    Heightfield terrain;
    std::vector<Water> water;
};
bool read_scene(std::istream&,Scene&);
bool validate_glb(std::istream&,std::uint32_t expected);
}
