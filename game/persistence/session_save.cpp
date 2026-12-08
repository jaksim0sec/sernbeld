#include "game/application/session.hpp"
#include <sstream>
#include <locale>
namespace sb {
std::string Session::save() const {
    std::ostringstream o;o.imbue(std::locale::classic());
    o<<"SBSAVE1 "<<scene_.content<<" "<<seed_<<" "<<secret_<<" "<<tick_<<" "<<revision_<<" "<<next_id_<<"\n";
    auto rows=changes(0);
    o<<rows.size()<<"\n";
    for(const auto& e:rows)o<<e.id<<" "<<e.revision<<" "<<e.owner<<" "<<e.definition<<" "<<e.region<<" "<<e.x<<" "<<e.y<<" "<<e.z<<" "<<e.alive<<"\n";
    o<<counters_.size()<<"\n";
    for(const auto& p:counters_)o<<p.first.first<<" "<<p.first.second<<" "<<p.second<<"\n";
    return o.str();
}
bool Session::restore(const std::string& data) {
    if(data.size()>4*1024*1024)return false;
    std::istringstream in(data);in.imbue(std::locale::classic());
    std::string version,content;
    std::uint64_t seed,secret,tick,revision,next;
    if(!(in>>version>>content>>seed>>secret>>tick>>revision>>next)||version!="SBSAVE1"||content!=scene_.content||next<4||next>4097)return false;
    Session candidate(scene_,seed,secret);
    candidate.tick_=tick;candidate.revision_=revision;candidate.next_id_=next;
    std::size_t n=0;if(!(in>>n)||n>4096||n>revision)return false;
    Id previous=0;Revision maximum=0;
    for(std::size_t i=0;i<n;++i) {
        Entity e;
        if(!(in>>e.id>>e.revision>>e.owner>>e.definition>>e.region>>e.x>>e.y>>e.z>>e.alive)||
           e.id<=previous||e.id>=next||!e.revision||e.revision>revision||e.region!=1||
           e.x < -position_limit||e.x>position_limit||e.z < -position_limit||e.z>position_limit||
           e.y<0||e.y>position_limit||e.id==smithy_id||
           (e.id==player_id?(e.definition!=1||e.owner!=player_id||!e.alive):(e.definition!=3||e.owner!=0)))return false;
        previous=e.id;if(e.revision>maximum)maximum=e.revision;candidate.entities_.put(e);
    }
    if(maximum!=revision)return false;
    for(Id i=4;i<next;++i)if(!candidate.entities_.rows().count(i))return false;
    if(!(in>>n)||n>4096*16)return false;
    for(std::size_t i=0;i<n;++i) {
        Id id;std::uint32_t domain;std::uint64_t count;
        if(!(in>>id>>domain>>count)||!candidate.entities_.rows().count(id)||domain<1||domain>16||!count||
           !candidate.counters_.emplace(std::make_pair(id,domain),count).second)return false;
    }
    // Canonical text encoding, no trailing data or noncanonical integer forms.
    if(candidate.save()!=data)return false;
    *this=std::move(candidate);return true;
}
}
