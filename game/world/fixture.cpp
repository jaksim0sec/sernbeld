#include "game/world/fixture.hpp"
#include <algorithm>
#include <array>
namespace sb {
bool read_scene(std::istream& in,Scene& out) {
    Scene s; std::string tag; unsigned n=0;
    if(!(in>>tag>>s.content>>s.asset_bytes>>n) || tag!="SBSCENE1" ||
       s.content.size()!=64 || s.content.find_first_not_of("0123456789abcdef")!=std::string::npos ||
       s.asset_bytes<20 || s.asset_bytes>32u*1024*1024 || n==0 || n>256) return false;
    for(unsigned i=0;i<n;++i) {
        Box b{};
        if(!(in>>b.minx>>b.miny>>b.minz>>b.maxx>>b.maxy>>b.maxz)) return false;
        const std::int32_t vals[]={b.minx,b.miny,b.minz,b.maxx,b.maxy,b.maxz};
        for(auto v:vals) if(v < -1000000 || v > 1000000) return false;
        if(b.minx>=b.maxx||b.miny>=b.maxy||b.minz>=b.maxz) return false;
        s.boxes.push_back(b);
    }
    in>>std::ws;if(!in.eof()) return false;
    out=std::move(s);return true;
}
bool validate_glb(std::istream& in,std::uint32_t expected) {
    auto u32=[&](std::uint32_t& v) {
        unsigned char b[4]; if(!in.read(reinterpret_cast<char*>(b),4)) return false;
        v=std::uint32_t(b[0])|(std::uint32_t(b[1])<<8)|(std::uint32_t(b[2])<<16)|(std::uint32_t(b[3])<<24);return true;
    };
    std::uint32_t magic,version,size;
    if(!u32(magic)||!u32(version)||!u32(size)||magic!=0x46546c67||version!=2||size!=expected||size<20) return false;
    std::uint32_t used=12; bool json=false,bin=false; std::array<char,4096> buf{};
    while(used<size) {
        std::uint32_t n,type;
        if(size-used<8||!u32(n)||!u32(type)||n%4||n>size-used-8) return false;
        if(!json) {if(type!=0x4e4f534a||!n)return false;json=true;}
        else if(type==0x004e4942) {if(bin)return false;bin=true;}
        for(auto left=n;left;) {auto take=std::min<std::uint32_t>(left,buf.size());if(!in.read(buf.data(),take))return false;left-=take;}
        used+=8+n;
    }
    return json&&bin&&in.peek()==std::char_traits<char>::eof();
}
}
