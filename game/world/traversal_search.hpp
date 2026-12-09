#pragma once
#include <any>
#include <map>
#include <vector>
#include <cstdint>
#include <algorithm>
#include <initializer_list>
#include <utility>
namespace sb::traversal_search {
// Source: traversalAttempt/traversalMemo and WorldCollision query adapters.
// Cache only immutable geometry evidence, never a chosen action or a clock delay.
constexpr unsigned query_limit=384,memo_limit=4096,retry_ticks=8;
using Key=std::vector<double>;
enum Query { entry=1,stance_sample,primitive_candidates,hold,clear,stance,box_ring,overhead,stand,lean_clear,crest_center,crest_support,crest_lip,side_top,coplanar };
enum Attempt { grab=1,automatic,air_contact,swim_exit,boost,diagonal,side,up,down };
struct Work {
    Key key;
    std::map<Key,std::any> memo;
    std::uint64_t failed_until=0;
    bool pending=false;
    void reset(){key.clear();memo.clear();failed_until=0;pending=false;}
};
struct Stats {
    std::uint64_t queries=0,hits=0,deferred=0,failed_skips=0;
    unsigned tick_queries=0,max_tick=0;
    void begin_tick(){tick_queries=0;}
};
struct Defer {};
struct Context {Work& work;Stats& stats;unsigned limit=query_limit;};
inline thread_local Context* active=nullptr;
struct Scope {
    Context* previous;
    explicit Scope(Context& current):previous(active){active=&current;}
    ~Scope(){active=previous;}
};
template<class F> auto memo(Key key,F&& read)->decltype(read()){
    using R=decltype(read());
    if(!active)return read();
    auto& w=active->work;auto& s=active->stats;
    if(auto i=w.memo.find(key);i!=w.memo.end()){++s.hits;return std::any_cast<const R&>(i->second);}
    if(s.tick_queries>=active->limit)throw Defer{};
    ++s.queries;++s.tick_queries;s.max_tick=std::max(s.max_tick,s.tick_queries);
    auto value=read();
    if(w.memo.size()<memo_limit)w.memo.emplace(std::move(key),value);
    return value;
}
template<class F> auto attempt(Work& w,Stats& stats,Key key,std::uint64_t tick,F&& build)->decltype(build()){
    if(w.key!=key){w.reset();w.key=std::move(key);}
    if(w.failed_until>tick){++stats.failed_skips;return {};}
    if(w.failed_until){w.memo.clear();w.failed_until=0;}
    w.pending=false;Context context{w,stats};Scope scope(context);
    try{
        auto result=build();
        if(result)w.reset();
        else{w.failed_until=tick+retry_ticks;w.memo.clear();}
        return result;
    }catch(const Defer&){
        w.pending=true;++stats.deferred;return {};
    }
}
}
