#pragma once
#include <cstdint>
#include <istream>
#include <string>
#include <vector>
namespace sb {
struct Box { std::int32_t minx,miny,minz,maxx,maxy,maxz; };
struct Scene {
    std::string content;
    std::uint32_t asset_bytes=0;
    std::vector<Box> boxes;
};
bool read_scene(std::istream&,Scene&);
bool validate_glb(std::istream&,std::uint32_t expected);
}
