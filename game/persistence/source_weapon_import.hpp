#pragma once
#include "game/persistence/source_profile_import.hpp"
#include "game/items/ledger.hpp"
#include <initializer_list>
namespace sb::source_weapons {
using source_profile::Value;
using source_profile::get;
using source_profile::num;
inline bool array(const Value* v){return v&&v->kind==Value::array;}
inline bool object(const Value* v){return v&&v->kind==Value::object;}
inline bool string(const Value* v){return v&&v->kind==Value::string;}
inline bool is(const Value* v,const char* text){return string(v)&&v->text==text;}
inline bool only(const Value* v,std::initializer_list<const char*> keys){
    if(!object(v))return false;
    for(const auto& entry:v->fields)if(std::none_of(keys.begin(),keys.end(),[&](const char* k){return entry.first==k;}))return false;
    return true;
}
inline bool integer(const Value* v,unsigned& out,unsigned lo=0,unsigned hi=std::numeric_limits<unsigned>::max()){
    if(!num(v)||v->n<lo||v->n>hi||std::floor(v->n)!=v->n)return false;
    out=static_cast<unsigned>(v->n);return true;
}
inline bool scaled(const Value* v,double unit,int32_t& out){
    if(!num(v)||v->n<0)return false;
    const double q=v->n*unit;
    if(!std::isfinite(q)||q>std::numeric_limits<int32_t>::max())return false;
    out=static_cast<int32_t>(std::llround(q));return true;
}
// Numeric item:N identities are reversible without a new alias table.
// Other valid JS IDs must await a general identity mapping.
inline bool record_id(const Value* v,uint32_t& out){
    if(!string(v)||v->text.compare(0,5,"item:")!=0||v->text.size()<=5||v->text[5]<'1'||v->text[5]>'9')return false;
    uint64_t n=0;
    for(std::size_t i=5;i<v->text.size();++i){
        char c=v->text[i];if(c<'0'||c>'9')return false;
        n=n*10+unsigned(c-'0');if(n>=UINT32_MAX)return false;
    }
    out=static_cast<uint32_t>(n);return true;
}
struct State {unsigned balance=0;uint32_t serial=0;std::vector<DurableWeapon> weapons;};
inline bool decode(const std::string& json,State& out){
    Value root;if(!source_profile::Parser(json).parse(root))return false;
    unsigned version=0;
    if(root.get("v")&&(!integer(root.get("v"),version)||version!=1))return false;
    // Pending demo quarantine cannot be treated as completed acquisition.
    for(const char* flag:{"combatDemoSwordGranted","combatVisualDemoEquipped","worldTestWeaponsQuarantinedV1"}){
        if(const auto* v=root.get(flag);v&&v->kind!=Value::boolean)return false;
    }
    auto enabled=[&](const char* k){auto v=root.get(k);return v&&v->truth;};
    if((enabled("combatDemoSwordGranted")||enabled("combatVisualDemoEquipped"))&&!enabled("worldTestWeaponsQuarantinedV1"))return false;
    auto e=root.get("itemEconomy");
    if(!only(e,{"version","nextSerial","owners","records","holdings","wallets","offers","transactions","quarantine","reservations","receiptSummary"})||
        !integer(get(e,"version"),version)||version!=1)return false;
    // No lossy filtering: an economy with unsupported receipts, market,
    // reservations, non-player owners, lots or quarantine is refused.
    for(const char* key:{"offers","transactions","quarantine"}){
        auto v=get(e,key);if(!array(v)||!v->elements.empty())return false;
    }
    if(auto v=get(e,"reservations");v&&(!array(v)||!v->elements.empty()))return false;
    if(auto v=get(e,"receiptSummary");v&&(!object(v)||!v->fields.empty()))return false;
    auto owners=get(e,"owners"),wallets=get(e,"wallets"),records=get(e,"records"),holdings=get(e,"holdings");
    if(!array(owners)||owners->elements.size()!=1||!array(wallets)||wallets->elements.size()!=1||
       !array(records)||!array(holdings)||records->elements.size()!=holdings->elements.size()||records->elements.size()>4096)return false;
    auto owner=&owners->elements[0],wallet=&wallets->elements[0];State result;unsigned serial=0;
    if(!only(owner,{"id","kind"})||!is(get(owner,"id"),"player:local")||!is(get(owner,"kind"),"player")||
       !only(wallet,{"ownerId","currencyId","balance"})||!is(get(wallet,"ownerId"),"player:local")||
       !is(get(wallet,"currencyId"),"silver")||!integer(get(wallet,"balance"),result.balance,0,1000000)||
       !integer(get(e,"nextSerial"),serial,1,UINT32_MAX-1))return false;
    result.serial=serial;
    std::map<uint32_t,unsigned> slots;
    for(const auto& h:holdings->elements){
        auto l=h.get("location");uint32_t id;unsigned slot=0;
        if(!only(&h,{"itemRecordId","ownerId","location"})||!record_id(h.get("itemRecordId"),id)||
           !is(h.get("ownerId"),"player:local")||!is(get(l,"holderId"),"player:local"))return false;
        if(is(get(l,"kind"),"inventory")){if(!only(l,{"kind","holderId"}))return false;}
        else if(is(get(l,"kind"),"equipped")){
            if(!only(l,{"kind","holderId","slotId"}))return false;
            if(is(get(l,"slotId"),"right"))slot=1;else if(is(get(l,"slotId"),"left"))slot=2;else return false;
        }else return false;
        if(!slots.emplace(id,slot).second)return false;
    }
    uint32_t previous=0;std::set<unsigned> equipped;
    for(const auto& r:records->elements){
        DurableWeapon w;auto definition=r.get("definitionId"),stats=r.get("stats"),grade=r.get("grade"),traits=r.get("traits");
        if(!only(&r,{"id","definitionId","recordType","usageType","quality","level","grade","wear","stats","traits","legacyState"})||
           !record_id(r.get("id"),w.id)||w.id<=previous||w.id>=result.serial||!string(definition)||
           !is(r.get("recordType"),"unique")||!is(r.get("usageType"),"long_use")||!array(traits)||!traits->elements.empty()||
           !integer(r.get("quality"),w.quality,0,100)||!integer(r.get("wear"),w.wear,0,100)||!integer(r.get("level"),w.level,1))return false;
        if(auto legacy=r.get("legacyState");legacy&&(!object(legacy)||!legacy->fields.empty()))return false;
        w.definition=definition->text;w.owner=player_id;
        auto slot=slots.find(w.id);if(slot==slots.end())return false;
        w.slot=slot->second;if(w.slot&&!equipped.insert(w.slot).second)return false;
        if(!migrate_retired_training_weapon(w)){
            constexpr const char* grades[]={"low","normal","high","rare","heroic","legendary"};
            unsigned k=0;while(k<6&&!is(grade,grades[k]))++k;if(k==6)return false;w.grade=k;
            if(!only(stats,{"dmg","rate","reach"})||!scaled(get(stats,"dmg"),resource_unit,w.power)||
               !scaled(get(stats,"rate"),1000,w.rate)||!scaled(get(stats,"reach"),1000,w.reach))return false;
        }
        if(!preferred_weapon_slot(w.definition))return false;
        previous=w.id;result.weapons.push_back(std::move(w));
    }
    out=std::move(result);return true;
}
}
