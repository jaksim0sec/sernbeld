#pragma once
#include <cstdint>
#include <map>
#include <vector>
namespace sb {
struct Entity {
    std::uint64_t id=0, revision=0, owner=0;
    std::uint32_t definition=0, region=1;
    std::int32_t x=0,y=0,z=0;
    bool alive=true;
};
class Registry {
    std::map<std::uint64_t,Entity> rows_;
public:
    const Entity* find(std::uint64_t id) const {
        auto i=rows_.find(id);
        return i==rows_.end() || !i->second.alive ? nullptr : &i->second;
    }
    void put(Entity row) { rows_[row.id]=row; }
    const auto& rows() const { return rows_; }
    std::vector<Entity> changes(std::uint64_t after) const {
        std::vector<Entity> out;
        for(const auto& p:rows_) if(p.second.revision>after) out.push_back(p.second);
        return out;
    }
};
}
