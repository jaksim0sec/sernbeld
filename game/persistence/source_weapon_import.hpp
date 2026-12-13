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
// Retain numeric item:N IDs whenever representable without consuming the sentinel.
inline bool numeric_record_id(const Value* v,uint32_t& out){
    if(!string(v)||v->text.compare(0,5,"item:")!=0||v->text.size()<=5||v->text[5]<'1'||v->text[5]>'9')return false;
    uint64_t n=0;
    for(std::size_t i=5;i<v->text.size();++i){
        char c=v->text[i];if(c<'0'||c>'9')return false;
        n=n*10+unsigned(c-'0');if(n>=UINT32_MAX-1)return false;
    }
    out=static_cast<uint32_t>(n);return true;
}
struct SourceOwnedReservation {
    Id actor=0;std::string key;std::vector<uint32_t> ids;SourceReservationClock clock;
};
struct State {
    unsigned balance=0,smith_balance=0;uint32_t serial=0;Id smith=0;
    std::vector<DurableWeapon> weapons;std::vector<SourceSmithOffer> offers;
    std::vector<SourceWeaponIdentity> identities;uint64_t source_serial=0;
    std::vector<SourceOwnedReservation> reservations;
};
inline bool decode(const std::string& json,State& out,Id smith_target=0){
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
    // No lossy filtering of unsupported market/production/reservation or
    // quarantine state. Only the actual starter smith subset is represented.
    auto offers=get(e,"offers"),transactions=get(e,"transactions"),quarantine=get(e,"quarantine");
    if(!array(offers)||!array(transactions)||!array(quarantine)||!quarantine->elements.empty())return false;
    auto reservations=get(e,"reservations");if(reservations&&!array(reservations))return false;
    if(auto v=get(e,"receiptSummary");v&&(!object(v)||!v->fields.empty()))return false;
    auto owners=get(e,"owners"),wallets=get(e,"wallets"),records=get(e,"records"),holdings=get(e,"holdings");
    if(!array(owners)||owners->elements.empty()||owners->elements.size()>2||!array(wallets)||wallets->elements.size()!=owners->elements.size()||
       !array(records)||!array(holdings)||records->elements.size()!=holdings->elements.size()||records->elements.size()>4096)return false;
    State result;std::set<Id> owner_ids;
    auto owner_id=[&](const Value* v)->Id{
        if(is(v,"player:local"))return player_id;
        if(smith_target&&is(v,"npc:starter-smith-01"))return smith_target;
        return 0;
    };
    for(const auto& owner:owners->elements){
        Id id=owner_id(owner.get("id"));
        if(!only(&owner,{"id","kind"})||!id||!owner_ids.insert(id).second||!is(owner.get("kind"),id==player_id?"player":"npc"))return false;
        if(id!=player_id)result.smith=id;
    }
    auto serial=get(e,"nextSerial");
    if(!owner_ids.count(player_id)||!num(serial)||serial->n<1||serial->n>9007199254740991.||std::floor(serial->n)!=serial->n)return false;
    const auto source_next=static_cast<uint64_t>(serial->n);
    std::map<std::string,uint32_t> mapping;std::set<uint32_t> used;
    for(const auto& r:records->elements){
        auto id=r.get("id");uint32_t numeric=0;
        if(!string(id)||!valid_source_item_id(id->text)||mapping.count(id->text))return false;
        if(numeric_record_id(id,numeric)&&!used.insert(numeric).second)return false;
        mapping.emplace(id->text,numeric);
    }
    uint32_t free=1,previous=0,maximum=0;bool extra=source_next>=UINT32_MAX;
    for(const auto& r:records->elements){
        const auto& name=r.get("id")->text;auto& id=mapping.at(name);
        if(!id){
            while(used.count(free))++free;
            id=free;used.insert(id);++free;extra=true;
        }
        if(id<=previous||name!="item:"+std::to_string(id))extra=true;
        previous=id;maximum=std::max(maximum,id);
        result.identities.push_back({id,name});
    }
    const auto internal_next=std::max<uint64_t>(source_next<UINT32_MAX?source_next:1,uint64_t(maximum)+1);
    if(internal_next>=UINT32_MAX)return false;
    result.serial=static_cast<uint32_t>(internal_next);
    if(extra||internal_next!=source_next)result.source_serial=source_next;
    else result.identities.clear();
    auto record_id=[&](const Value* v,uint32_t& out){
        if(!string(v))return false;
        auto it=mapping.find(v->text);if(it==mapping.end())return false;
        out=it->second;return true;
    };
    std::set<Id> wallet_ids;
    for(const auto& wallet:wallets->elements){
        const Id id=owner_id(wallet.get("ownerId"));unsigned amount;
        if(!only(&wallet,{"ownerId","currencyId","balance"})||!owner_ids.count(id)||!wallet_ids.insert(id).second||
           !is(wallet.get("currencyId"),"silver")||!integer(wallet.get("balance"),amount,0,1000000))return false;
        if(id==player_id)result.balance=amount;else result.smith_balance=amount;
    }
    if(!result.smith&&(!offers->elements.empty()||!transactions->elements.empty()))return false;
    if(result.smith&&(offers->elements.size()!=4||transactions->elements.size()>4))return false;
    std::map<uint32_t,std::pair<Id,unsigned>> slots;
    for(const auto& h:holdings->elements){
        auto l=h.get("location");uint32_t id;unsigned slot=0;
        const Id owner=owner_id(h.get("ownerId"));
        if(!only(&h,{"itemRecordId","ownerId","location"})||!record_id(h.get("itemRecordId"),id)||
           !owner_ids.count(owner)||owner_id(get(l,"holderId"))!=owner)return false;
        if(is(get(l,"kind"),"inventory")){if(!only(l,{"kind","holderId"}))return false;}
        else if(is(get(l,"kind"),"equipped")){
            if(owner!=player_id||!only(l,{"kind","holderId","slotId"}))return false;
            if(is(get(l,"slotId"),"right"))slot=1;else if(is(get(l,"slotId"),"left"))slot=2;else return false;
        }else return false;
        if(!slots.emplace(id,std::make_pair(owner,slot)).second)return false;
    }
    std::set<std::pair<Id,unsigned>> equipped;
    for(const auto& r:records->elements){
        DurableWeapon w;auto definition=r.get("definitionId"),stats=r.get("stats"),grade=r.get("grade"),traits=r.get("traits");
        if(!only(&r,{"id","definitionId","recordType","usageType","quality","level","grade","wear","stats","traits","legacyState"})||
           !record_id(r.get("id"),w.id)||w.id>=result.serial||!string(definition)||
           !is(r.get("recordType"),"unique")||!is(r.get("usageType"),"long_use")||!array(traits)||!traits->elements.empty()||
           !integer(r.get("quality"),w.quality,0,100)||!integer(r.get("wear"),w.wear,0,100)||!integer(r.get("level"),w.level,1))return false;
        if(auto legacy=r.get("legacyState");legacy&&(!object(legacy)||!legacy->fields.empty()))return false;
        w.definition=definition->text;
        auto slot=slots.find(w.id);if(slot==slots.end())return false;
        w.owner=slot->second.first;w.slot=slot->second.second;
        if(w.slot&&!equipped.emplace(w.owner,w.slot).second)return false;
        if(!migrate_retired_training_weapon(w)){
            constexpr const char* grades[]={"low","normal","high","rare","heroic","legendary"};
            unsigned k=0;while(k<6&&!is(grade,grades[k]))++k;if(k==6)return false;w.grade=k;
            if(!only(stats,{"dmg","rate","reach"})||!scaled(get(stats,"dmg"),resource_unit,w.power)||
               !scaled(get(stats,"rate"),1000,w.rate)||!scaled(get(stats,"reach"),1000,w.reach))return false;
        }
        if(!preferred_weapon_slot(w.definition))return false;
        result.weapons.push_back(std::move(w));
    }
    std::sort(result.weapons.begin(),result.weapons.end(),[](const auto& a,const auto& b){return a.id<b.id;});
    if(result.smith){
        std::set<std::string> definitions;
        for(const auto& raw:offers->elements){
            SourceSmithOffer o;auto d=raw.get("definitionId"),stock=raw.get("stockRecordIds"),sell=raw.get("customerSellPrice");
            unsigned minimum=0;
            if(!only(&raw,{"merchantId","definitionId","customerBuyPrice","customerSellPrice","stockRecordIds","minimumQuality"})||
               !is(raw.get("merchantId"),"npc:starter-smith-01")||!string(d)||!definitions.insert(d->text).second||
               !integer(raw.get("customerBuyPrice"),o.price,1,1000000)||!sell||sell->kind!=Value::null_value||
               !array(stock)||stock->elements.size()>1)return false;
            if(auto v=raw.get("minimumQuality");v&&(!integer(v,minimum)||minimum))return false;
            o.definition=d->text;
            if(!stock->elements.empty()&&!record_id(&stock->elements[0],o.record))return false;
            result.offers.push_back(std::move(o));
        }
        for(const auto& transaction:transactions->elements){
            auto q=transaction.get("request"),r=transaction.get("result");unsigned quantity,price,total;uint32_t id,result_id;
            auto request=get(q,"requestId"),ok=get(r,"ok");
            if(!only(&transaction,{"request","result"})||
               !only(q,{"requestId","actorId","counterpartyId","action","itemRecordId","quantity","expectedUnitPrice"})||
               !only(r,{"ok","recordId","quantity","total"})||!string(request)||request->text.empty()||
               !is(get(q,"actorId"),"player:local")||!is(get(q,"counterpartyId"),"npc:starter-smith-01")||!is(get(q,"action"),"buy")||
               !record_id(get(q,"itemRecordId"),id)||!integer(get(q,"quantity"),quantity,1,1)||
               !integer(get(q,"expectedUnitPrice"),price,1,1000000)||!ok||ok->kind!=Value::boolean||!ok->truth||
               !record_id(get(r,"recordId"),result_id)||id!=result_id||!integer(get(r,"quantity"),quantity,1,1)||
               !integer(get(r,"total"),total)||total!=price)return false;
            auto w=std::find_if(result.weapons.begin(),result.weapons.end(),[&](const auto& x){return x.id==id;});
            if(w==result.weapons.end()||w->owner!=player_id)return false;
            auto o=std::find_if(result.offers.begin(),result.offers.end(),[&](const auto& x){return x.definition==w->definition;});
            if(o==result.offers.end()||o->record||o->price!=price||!o->receipt.empty())return false;
            o->record=id;o->receipt=request->text;
        }
        for(const auto& o:result.offers)if(!o.record)return false;
    }
    if(reservations&&!reservations->elements.empty()){
        // Source scheduler deadlines are absolute logical minutes. Native
        // Session starts at zero; preserve the deadline's remaining time and
        // the original clock origin, without claiming to restore world time.
        auto clock=root.get("clock");
        auto day=get(clock,"day"),hour=get(clock,"hour");
        constexpr uint64_t safe=9007199254740991ULL;
        if(!num(day)||day->n<1||day->n>double(safe)||std::floor(day->n)!=day->n||
           !num(hour)||hour->n<0||hour->n>=24)return false;
        const auto d=static_cast<uint64_t>(day->n)-1;
        const auto minute=static_cast<unsigned>(std::floor(hour->n*60));
        if(d>(safe-minute)/1440)return false;
        const auto origin=d*1440+minute;
        const auto phase=std::min(59u,static_cast<unsigned>(std::floor((hour->n*60-minute)*60+1e-8)));
        std::set<std::string> keys;std::set<uint32_t> locked;
        if(reservations->elements.size()>result.weapons.size())return false;
        for(const auto& entry:reservations->elements){
            SourceOwnedReservation r;auto key=entry.get("id"),expiry=entry.get("expiresAt"),allocations=entry.get("allocations");
            r.actor=owner_id(entry.get("actorId"));
            if(!only(&entry,{"id","actorId","expiresAt","allocations"})||!string(key)||!valid_source_item_id(key->text)||!keys.insert(key->text).second||
               !owner_ids.count(r.actor)||!num(expiry)||expiry->n<0||expiry->n>double(safe)||std::floor(expiry->n)!=expiry->n||
               !array(allocations)||allocations->elements.empty()||allocations->elements.size()>result.weapons.size())return false;
            r.key=key->text;r.clock.origin_minute=origin;r.clock.expiry_minute=static_cast<uint64_t>(expiry->n);r.clock.phase=phase;
            for(const auto& a:allocations->elements){
                uint32_t id;unsigned quantity,price;auto expected=a.get("expected");
                if(!only(&a,{"recordId","source","unitPrice","expected","quantity"})||
                   !record_id(a.get("recordId"),id)||!locked.insert(id).second||!is(a.get("source"),"owned")||
                   !integer(a.get("quantity"),quantity,1,1)||!integer(a.get("unitPrice"),price,0,0)||
                   !string(expected)||expected->text.size()>4096)return false;
                auto slot=slots.find(id);
                if(slot==slots.end()||slot->second.first!=r.actor||slot->second.second)return false;
                // Preserve even stale snapshots, as original reload does. They
                // are not authorization for an unsupported source operation.
                Value snap;
                if(!source_profile::Parser(expected->text).parse(snap)||!only(&snap,{"record","holding"})||
                   !is(get(snap.get("record"),"id"),a.get("recordId")->text.c_str())||
                   !is(get(snap.get("holding"),"itemRecordId"),a.get("recordId")->text.c_str())||
                   owner_id(get(snap.get("holding"),"ownerId"))!=r.actor)return false;
                r.ids.push_back(id);r.clock.expected.push_back(expected->text);
            }
            result.reservations.push_back(std::move(r));
        }
    }
    out=std::move(result);return true;
}
}
