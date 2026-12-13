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
// Archive the complete JSON entry, not a reduced weapon projection.
inline bool valid_quarantine_entry(const Value& v,unsigned flags){
    auto kind=v.get("kind"),original=v.get("original");
    if(!string(kind)||!original)return false;
    if(is(kind,"money")||is(kind,"unique"))return only(&v,{"kind","original"});
    if(is(kind,"stack"))return only(&v,{"kind","id","original"})&&string(v.get("id"));
    if(is(kind,"equip"))return only(&v,{"kind","slot","original"})&&string(v.get("slot"));
    if(!is(kind,"retired-world-test-weapon")||!(flags&4)||!only(&v,{"kind","original","holding"}))return false;
    auto h=v.get("holding"),id=get(original,"id");
    return object(original)&&object(h)&&string(id)&&valid_source_item_id(id->text)&&
        is(get(h,"itemRecordId"),id->text.c_str())&&is(get(h,"ownerId"),"player:local")&&
        (is(get(get(h,"location"),"kind"),"inventory")||is(get(get(h,"location"),"kind"),"equipped"));
}
inline bool read_quarantine(std::istream& in,Ledger& ledger){
    unsigned flags;size_t n;
    if(!(in>>flags>>n)||flags>7||n>4096||(!flags&&!n))return false;
    std::vector<std::string> entries;size_t remaining=256*1024;
    auto digit=[](char c)->int{return c>='0'&&c<='9'?c-'0':c>='a'&&c<='f'?c-'a'+10:-1;};
    for(size_t i=0;i<n;++i){
        std::string hex,raw;if(!(in>>hex)||hex.empty()||hex.size()%2||hex.size()/2>remaining)return false;
        remaining-=hex.size()/2;raw.reserve(hex.size()/2);
        for(size_t j=0;j<hex.size();j+=2){int a=digit(hex[j]),b=digit(hex[j+1]);if(a<0||b<0)return false;raw+=char(a*16+b);}
        Value v;if(!source_profile::Parser(raw).parse(v)||!valid_quarantine_entry(v,flags))return false;
        entries.push_back(std::move(raw));
    }
    return ledger.set_source_quarantine(flags,std::move(entries));
}
struct SourceOwnedReservation {
    Id actor=0;std::string key;std::vector<uint32_t> ids;SourceReservationClock clock;
};
struct State {
    unsigned balance=0,smith_balance=0;uint32_t serial=0;Id smith=0;
    std::vector<DurableWeapon> weapons;std::vector<SourceSmithOffer> offers;
    std::vector<SourceWeaponIdentity> identities;uint64_t source_serial=0;
    std::vector<SourceOwnedReservation> reservations;
    unsigned quarantine_flags=0;std::vector<std::string> quarantine;
    bool lot_mode=false;std::vector<Lot> lots;std::map<Id,unsigned> wallets;
    std::set<uint32_t> storage,stock;std::vector<SourceLotOffer> lot_offers;std::vector<SourceDurableOffer> durable_offers;
    std::vector<SourceLotReceipt> lot_receipts;
    std::vector<SourceLotReservation> lot_reservations;
    uint64_t pruned=0;SourceProductionSummary production_summary;std::vector<SourceProductionReceipt> production_receipts;
    std::vector<SourceReservedReceipt> reserved_receipts;std::vector<SourceOfferCommand> offer_receipts;std::vector<std::string> receipt_order;
};
inline unsigned source_lot_item(const Value* definition){
    return string(definition)?source_starter_item(definition->text):0;
}
inline bool offer_snapshot(const Value* v,SourceOfferSnapshot& s){
    auto price=[](const Value* v,int& out){unsigned n;if(v&&v->kind==Value::null_value){out=-1;return true;}if(!integer(v,n,0,1000000))return false;out=int(n);return true;};
    auto stock=get(v,"stockRecordIds");
    if(!price(get(v,"customerBuyPrice"),s.buy)||!price(get(v,"customerSellPrice"),s.sell)||!array(stock)||stock->elements.size()>4096)return false;
    if(auto m=get(v,"minimumQuality")){s.minimum_present=true;if(!integer(m,s.minimum,0,100))return false;}
    std::set<std::string> keys;
    for(const auto& id:stock->elements){if(!string(&id)||!valid_source_item_id(id.text)||!keys.insert(id.text).second)return false;s.stock.push_back(id.text);}
    return true;
}
inline bool offer_command(const Value* payload,const std::string& key,Id actor,const std::string& owner,uint64_t tick,SourceOfferCommand& q){
    if(!only(payload,{"policyId","definitionId","customerBuyPrice","customerSellPrice","minimumQuality","stockRecordIds","expected","tick"})||
       !string(get(payload,"policyId"))||!valid_source_item_id(get(payload,"policyId")->text)||!(q.item=source_lot_item(get(payload,"definitionId")))||
       !offer_snapshot(payload,q.offer)||!q.offer.minimum_present)return false;
    q.key=key;q.actor=actor;q.tick=tick;q.policy=get(payload,"policyId")->text;
    auto prior=get(payload,"expected");if(!prior)return false;
    if(prior->kind!=Value::null_value){
        SourceOfferSnapshot s;
        if(!only(prior,{"merchantId","definitionId","customerBuyPrice","customerSellPrice","minimumQuality","stockRecordIds"})||
           !is(get(prior,"merchantId"),owner.c_str())||source_lot_item(get(prior,"definitionId"))!=q.item||!offer_snapshot(prior,s))return false;
        q.expected=std::move(s);
    }
    return true;
}
inline bool decode(const std::string& json,State& out,Id smith_target=0,const std::map<std::string,Id>& actors={}){
    Value root;if(!source_profile::Parser(json).parse(root))return false;
    unsigned version=0;
    if(root.get("v")&&(!integer(root.get("v"),version)||version!=1))return false;
    // The original one-time demo cleanup is completed only after validation.
    for(const char* flag:{"combatDemoSwordGranted","combatVisualDemoEquipped","worldTestWeaponsQuarantinedV1"}){
        if(const auto* v=root.get(flag);v&&v->kind!=Value::boolean)return false;
    }
    auto enabled=[&](const char* k){auto v=root.get(k);return v&&v->truth;};
    const unsigned flags=(enabled("combatDemoSwordGranted")?1u:0u)|(enabled("combatVisualDemoEquipped")?2u:0u)|(enabled("worldTestWeaponsQuarantinedV1")?4u:0u);
    const bool cleanup=(flags&3)&&!(flags&4);
    auto e=root.get("itemEconomy");
    if(!only(e,{"version","nextSerial","owners","records","holdings","wallets","offers","transactions","quarantine","reservations","receiptSummary"})||
        !integer(get(e,"version"),version)||version!=1)return false;
    // No lossy filtering of unsupported market/production/reservation or
    // quarantine state. Only the actual starter smith subset is represented.
    auto offers=get(e,"offers"),transactions=get(e,"transactions"),quarantine=get(e,"quarantine");
    if(!array(offers)||!array(transactions)||!array(quarantine)||quarantine->elements.size()>4096)return false;
    auto reservations=get(e,"reservations");if(reservations&&!array(reservations))return false;
    auto summary=get(e,"receiptSummary");if(summary&&!object(summary))return false;
    auto owners=get(e,"owners"),wallets=get(e,"wallets"),records=get(e,"records"),holdings=get(e,"holdings");
    if(!array(owners)||owners->elements.empty()||owners->elements.size()>256||!array(wallets)||wallets->elements.size()!=owners->elements.size()||
       !array(records)||!array(holdings)||records->elements.size()!=holdings->elements.size()||records->elements.size()>4096)return false;
    State result;result.quarantine_flags=flags;
    result.lot_mode=std::any_of(records->elements.begin(),records->elements.end(),[](const auto& r){return is(r.get("recordType"),"lot");})||
        std::any_of(offers->elements.begin(),offers->elements.end(),[](const auto& o){return source_lot_item(o.get("definitionId"))!=0||!is(o.get("merchantId"),"npc:starter-smith-01");})||
        (summary&&!summary->fields.empty())||std::any_of(transactions->elements.begin(),transactions->elements.end(),[](const auto& t){auto k=get(t.get("request"),"kind");return is(k,"produce")||is(k,"purchase")||is(k,"transfer")||is(k,"offerUpdate");});
    if(!result.lot_mode)for(const auto& owner:owners->elements){auto id=owner.get("id");if(string(id)&&!is(id,"player:local")&&!is(id,"npc:starter-smith-01")&&actors.count(id->text)){result.lot_mode=true;break;}}
    auto raw=[&](const Value& v){return json.substr(v.begin,v.end-v.begin);};
    size_t archive_bytes=0;
    auto archive=[&](std::string entry){
        if(result.quarantine.size()>=4096||entry.size()>256*1024-archive_bytes)return false;
        archive_bytes+=entry.size();result.quarantine.push_back(std::move(entry));return true;
    };
    for(const auto& entry:quarantine->elements)
        if(!valid_quarantine_entry(entry,flags)||!archive(raw(entry)))return false;
    std::set<Id> owner_ids;
    auto owner_id=[&](const Value* v)->Id{
        if(is(v,"player:local"))return player_id;
        if(smith_target&&is(v,"npc:starter-smith-01"))return smith_target;
        if(result.lot_mode&&string(v)){
            const auto it=actors.find(v->text);if(it!=actors.end())return it->second;
        }
        return 0;
    };
    for(const auto& owner:owners->elements){
        Id id=owner_id(owner.get("id"));
        if(!only(&owner,{"id","kind"})||!id||!owner_ids.insert(id).second||!is(owner.get("kind"),id==player_id?"player":"npc"))return false;
        if(id==smith_target&&id!=player_id)result.smith=id;
    }
    if(summary&&!summary->fields.empty()){
        auto pruned=summary->get("pruned"),produced=summary->get("produced");
        constexpr double safe=9007199254740991.;
        if(!only(summary,{"pruned","produced"})||!num(pruned)||pruned->n<0||pruned->n>safe||std::floor(pruned->n)!=pruned->n||!object(produced))return false;
        result.pruned=static_cast<uint64_t>(pruned->n);
        for(const auto& [actor,recipes]:produced->fields){
            const auto it=actors.find(actor);
            if(it==actors.end()||!owner_ids.count(it->second)||!object(&recipes))return false;
            for(const auto& [recipe,n]:recipes.fields){
                if(!valid_source_item_id(recipe)||!num(&n)||n.n<1||n.n>safe||std::floor(n.n)!=n.n||
                   !result.production_summary.emplace(std::make_pair(it->second,recipe),static_cast<uint64_t>(n.n)).second)return false;
            }
        }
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
    if(result.lot_mode||extra||internal_next!=source_next)result.source_serial=source_next;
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
        result.wallets.emplace(id,amount);
        if(id==player_id)result.balance=amount;else if(id==result.smith)result.smith_balance=amount;
    }
    if(!result.smith&&!result.lot_mode&&(!transactions->elements.empty()||!offers->elements.empty()))return false;
    if(result.smith&&!result.lot_mode&&(transactions->elements.size()>4||offers->elements.size()!=4))return false;
    if(transactions->elements.size()>200)return false;
    if(offers->elements.size()>4096)return false;
    std::map<uint32_t,std::pair<Id,unsigned>> slots;
    std::map<uint32_t,const Value*> source_holdings;
    for(const auto& h:holdings->elements){
        auto l=h.get("location");uint32_t id;unsigned slot=0;
        const Id owner=owner_id(h.get("ownerId"));
        if(!only(&h,{"itemRecordId","ownerId","location"})||!record_id(h.get("itemRecordId"),id)||
           !owner_ids.count(owner)||owner_id(get(l,"holderId"))!=owner)return false;
        if(is(get(l,"kind"),"inventory")){if(!only(l,{"kind","holderId"}))return false;}
        else if(result.lot_mode&&is(get(l,"kind"),"storage")){if(!only(l,{"kind","holderId"}))return false;result.storage.insert(id);}
        else if(is(get(l,"kind"),"equipped")){
            if(owner!=player_id||!only(l,{"kind","holderId","slotId"}))return false;
            if(is(get(l,"slotId"),"right"))slot=1;else if(is(get(l,"slotId"),"left"))slot=2;else return false;
        }else return false;
        if(!slots.emplace(id,std::make_pair(owner,slot)).second)return false;
        source_holdings.emplace(id,&h);
    }
    std::set<std::pair<Id,unsigned>> equipped;
    for(const auto& r:records->elements){
        if(is(r.get("recordType"),"lot")){
            Lot l;auto definition=r.get("definitionId");
            if(!result.lot_mode||!only(&r,{"id","definitionId","recordType","quantity","quality"})||
               !record_id(r.get("id"),l.id)||!(l.item=source_lot_item(definition))||
               !integer(r.get("quantity"),l.quantity,1,1000000)||!integer(r.get("quality"),l.quality,0,100))return false;
            auto slot=slots.find(l.id);if(slot==slots.end()||slot->second.second)return false;
            l.owner=slot->second.first;result.lots.push_back(l);continue;
        }
        DurableWeapon w;auto definition=r.get("definitionId"),stats=r.get("stats"),grade=r.get("grade"),traits=r.get("traits");
        if(!only(&r,{"id","definitionId","recordType","usageType","quality","level","grade","wear","stats","traits","legacyState"})||
           !record_id(r.get("id"),w.id)||w.id>=result.serial||!string(definition)||
           !is(r.get("recordType"),"unique")||!is(r.get("usageType"),"long_use")||!array(traits)||!traits->elements.empty()||
           !integer(r.get("quality"),w.quality,0,100)||!integer(r.get("wear"),w.wear,0,100)||!integer(r.get("level"),w.level,1))return false;
        if(auto legacy=r.get("legacyState");legacy&&(!object(legacy)||!legacy->fields.empty()))return false;
        w.definition=definition->text;
        auto slot=slots.find(w.id);if(slot==slots.end())return false;
        w.owner=slot->second.first;w.slot=slot->second.second;
        if(result.storage.count(w.id)&&w.slot)return false;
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
    if(result.lot_mode){
        for(const auto& offer:offers->elements){
            const auto merchant=owner_id(offer.get("merchantId"));
            if(result.smith&&merchant==result.smith)continue;
            SourceLotOffer o;o.merchant=merchant;o.item=source_lot_item(offer.get("definitionId"));
            if(!o.item){
                auto definition=offer.get("definitionId");SourceOfferSnapshot shape;SourceDurableOffer d;d.merchant=merchant;
                if(!owner_ids.count(merchant)||merchant==player_id||!string(definition)||!preferred_weapon_slot(definition->text)||
                   !only(&offer,{"merchantId","definitionId","customerBuyPrice","customerSellPrice","stockRecordIds","minimumQuality"})||
                   !offer_snapshot(&offer,shape)||shape.buy==0||shape.sell==0)return false;
                d.definition=definition->text;d.buy=shape.buy;d.sell=shape.sell;d.minimum=shape.minimum;d.minimum_present=shape.minimum_present;
                for(const auto& name:shape.stock){
                    auto rid=mapping.find(name);if(rid==mapping.end()||!result.stock.insert(rid->second).second)return false;
                    auto w=std::find_if(result.weapons.begin(),result.weapons.end(),[&](const auto& x){return x.id==rid->second;});
                    if(w==result.weapons.end()||w->owner!=merchant||w->slot||w->definition!=d.definition)return false;
                    d.stock_order.push_back(rid->second);
                }
                result.durable_offers.push_back(std::move(d));continue;
            }
            auto stock=offer.get("stockRecordIds");
            auto price=[&](const Value* v,int& out){unsigned n;if(v&&v->kind==Value::null_value){out=-1;return true;}if(!integer(v,n,1,1000000))return false;out=int(n);return true;};
            if(!only(&offer,{"merchantId","definitionId","customerBuyPrice","customerSellPrice","stockRecordIds","minimumQuality"})||
               !owner_ids.count(merchant)||merchant==player_id||!o.item||!array(stock)||
               !price(offer.get("customerBuyPrice"),o.buy)||!price(offer.get("customerSellPrice"),o.sell))return false;
            o.shape_known=true;o.minimum_present=offer.get("minimumQuality")!=nullptr;
            if(auto m=offer.get("minimumQuality");m&&!integer(m,o.minimum,0,100))return false;
            for(const auto& rid:stock->elements){
                uint32_t id;if(!record_id(&rid,id)||!result.stock.insert(id).second)return false;
                auto l=std::find_if(result.lots.begin(),result.lots.end(),[&](const auto& x){return x.id==id;});
                if(l==result.lots.end()||l->owner!=merchant||l->item!=o.item)return false;
                o.stock_order.push_back(id);
            }
            result.lot_offers.push_back(o);
        }
    }
    if(result.smith){
        std::set<std::string> definitions;
        for(const auto& raw:offers->elements){
            if(result.lot_mode&&owner_id(raw.get("merchantId"))!=result.smith)continue;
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
            if(result.lot_mode&&!is(get(q,"counterpartyId"),"npc:starter-smith-01"))continue;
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
            if(w==result.weapons.end()||(result.lot_mode?w->owner==result.smith:w->owner!=player_id))return false;
            auto o=std::find_if(result.offers.begin(),result.offers.end(),[&](const auto& x){return x.definition==w->definition;});
            if(o==result.offers.end()||o->record||o->price!=price||!o->receipt.empty())return false;
            o->record=id;o->receipt=request->text;
        }
        if(result.offers.size()!=4)return false;
        // A compacted smith receipt has no surviving key. Only admit
        // the sold instance when the definition identifies one unique
        // player-held candidate; never invent a missing request ID.
        unsigned archived=0;
        for(auto& o:result.offers)if(!o.record){
            if(!result.pruned||!result.lot_mode)return false;
            for(const auto& w:result.weapons)if(w.definition==o.definition&&w.owner!=result.smith){
                if(o.record)return false;
                o.record=w.id;
            }
            if(!o.record||++archived>result.pruned)return false;
            o.receipt="~";
        }
    }
    if(result.lot_mode){
        std::set<std::string> keys;
        for(const auto& tx:transactions->elements){
            auto q=tx.get("request"),r=tx.get("result"),key=get(q,"requestId"),input=get(q,"itemRecordId"),output=get(r,"recordId");
            if(!string(key)||!valid_source_item_id(key->text))return false;
            result.receipt_order.push_back(key->text);
            if(result.smith&&is(get(q,"counterpartyId"),"npc:starter-smith-01")){
                if(!keys.insert(key->text).second)return false;
                continue; // exact stock/receipt contract was validated above
            }
            if(is(get(q,"kind"),"offerUpdate")){
                SourceOfferCommand command;auto actor=get(q,"actorId"),payload=get(q,"payload"),tick=get(payload,"tick"),offer=get(r,"offer"),ok=get(r,"ok");
                const auto owner=owner_id(actor);
                SourceOfferSnapshot returned;
                if(!only(&tx,{"request","result"})||!only(q,{"requestId","operationId","kind","actorId","payload"})||
                   !only(r,{"ok","operationId","kind","offer"})||!keys.insert(key->text).second||!owner_ids.count(owner)||owner==player_id||
                   !is(get(q,"operationId"),key->text.c_str())||!is(get(r,"operationId"),key->text.c_str())||!is(get(r,"kind"),"offerUpdate")||
                   !ok||ok->kind!=Value::boolean||!ok->truth||!num(tick)||tick->n<0||tick->n>9007199254740991.||std::floor(tick->n)!=tick->n||
                   !offer_command(payload,key->text,owner,actor->text,static_cast<uint64_t>(tick->n),command)||
                   !only(offer,{"merchantId","definitionId","customerBuyPrice","customerSellPrice","minimumQuality","stockRecordIds"})||
                   !is(get(offer,"merchantId"),actor->text.c_str())||source_lot_item(get(offer,"definitionId"))!=command.item||
                   !offer_snapshot(offer,returned)||returned!=command.offer)return false;
                result.offer_receipts.push_back(std::move(command));continue;
            }
            if(is(get(q,"kind"),"purchase")||is(get(q,"kind"),"transfer")){
                SourceReservedReceipt receipt;auto& cmd=receipt.command;
                auto payload=get(q,"payload"),policy=get(payload,"policyId"),reservation=get(payload,"reservationId"),tick=get(payload,"tick");
                auto allocations=get(payload,"allocations"),moved=get(r,"allocations"),ok=get(r,"ok");
                auto valid_id=[](const Value* v){return string(v)&&valid_source_item_id(v->text);};
                cmd.purchase=is(get(q,"kind"),"purchase");cmd.actor=owner_id(get(q,"actorId"));
                cmd.recipient=cmd.purchase?cmd.actor:owner_id(get(payload,"recipientId"));
                if(!only(&tx,{"request","result"})||!only(q,{"requestId","operationId","kind","actorId","payload"})||
                   !only(payload,{"policyId","reservationId","tick","allocations","recipientId"})||
                   !only(r,{"ok","operationId","kind","allocations","total"})||
                   !keys.insert(key->text).second||!is(get(q,"operationId"),key->text.c_str())||!is(get(r,"operationId"),key->text.c_str())||
                   !is(get(r,"kind"),cmd.purchase?"purchase":"transfer")||!ok||ok->kind!=Value::boolean||!ok->truth||
                   !owner_ids.count(cmd.actor)||!owner_ids.count(cmd.recipient)||(!cmd.purchase&&cmd.recipient==cmd.actor)||
                   (cmd.purchase&&get(payload,"recipientId"))||!valid_id(policy)||!valid_id(reservation)||
                   !num(tick)||tick->n<0||tick->n>9007199254740991.||std::floor(tick->n)!=tick->n||
                   !array(allocations)||allocations->elements.empty()||allocations->elements.size()>4096||
                   !array(moved)||moved->elements.size()!=allocations->elements.size())return false;
                cmd.key=key->text;cmd.policy=policy->text;cmd.reservation=reservation->text;cmd.tick=static_cast<uint64_t>(tick->n);
                if(cmd.purchase){if(!integer(get(r,"total"),receipt.result.total,0,1000000))return false;}
                else if(get(r,"total"))return false;
                std::set<std::string> seen;uint64_t total=0;
                for(size_t i=0;i<allocations->elements.size();++i){
                    const auto& raw=allocations->elements[i];const auto& res=moved->elements[i];
                    SourceOperationAllocation a;auto id=raw.get("recordId"),expected=raw.get("expected"),output=res.get("recordId");unsigned qty;
                    a.merchant=cmd.purchase?owner_id(raw.get("merchantId")):0;
                    if(!only(&raw,{"recordId","source","unitPrice","quantity","expected","merchantId"})||
                       !only(&res,{"recordId","quantity"})||!valid_id(id)||!seen.insert(id->text).second||!valid_id(output)||
                       !is(raw.get("source"),cmd.purchase?"market":"owned")||
                       !integer(raw.get("quantity"),a.quantity,1,1000000)||!integer(raw.get("unitPrice"),a.unit_price,0,1000000)||
                       !integer(res.get("quantity"),qty,a.quantity,a.quantity)||!string(expected)||expected->text.size()>4096||
                       (cmd.purchase?(!owner_ids.count(a.merchant)||a.merchant==cmd.actor):(raw.get("merchantId")||a.unit_price)))return false;
                    Value snap;const auto owner=cmd.purchase?a.merchant:cmd.actor;
                    if(!source_profile::Parser(expected->text).parse(snap)||!only(&snap,{"record","holding"})||
                       !is(get(snap.get("record"),"id"),id->text.c_str())||
                       !is(get(snap.get("holding"),"itemRecordId"),id->text.c_str())||owner_id(get(snap.get("holding"),"ownerId"))!=owner)return false;
                    if(cmd.purchase){
                        const auto definition=get(snap.get("record"),"definitionId");
                        const auto item=source_lot_item(definition);
                        if(item){
                            if(!std::any_of(result.lot_offers.begin(),result.lot_offers.end(),[&](const auto& o){return o.merchant==a.merchant&&o.item==item&&o.buy>=0&&unsigned(o.buy)==a.unit_price;}))return false;
                        }else if(a.quantity!=1||!string(definition)||!std::any_of(result.durable_offers.begin(),result.durable_offers.end(),[&](const auto& o){return o.merchant==a.merchant&&o.definition==definition->text&&o.buy==int(a.unit_price);}))return false;
                    }
                    total+=uint64_t(a.quantity)*a.unit_price;if(total>1000000)return false;
                    a.record=id->text;a.expected=expected->text;cmd.allocations.push_back(std::move(a));receipt.result.allocations.emplace_back(output->text,qty);
                }
                if(total!=receipt.result.total)return false;
                result.reserved_receipts.push_back(std::move(receipt));continue;
            }
            if(is(get(q,"kind"),"produce")){
                SourceProductionReceipt p;
                auto payload=get(q,"payload"),recipe=get(payload,"recipeId"),reservation=get(payload,"reservationId"),tick=get(payload,"tick"),seed=get(payload,"seed");
                auto allocations=get(payload,"allocations"),bindings=get(payload,"inputBindings"),outputs=get(r,"outputs"),moved=get(r,"allocations");
                auto op=get(q,"operationId"),ok=get(r,"ok");
                constexpr double safe=9007199254740991.;
                auto safe_time=[&](const Value* v,uint64_t& out){if(!num(v)||v->n<0||v->n>safe||std::floor(v->n)!=v->n)return false;out=static_cast<uint64_t>(v->n);return true;};
                auto valid_id=[](const Value* v){return string(v)&&valid_source_item_id(v->text);};
                p.actor=owner_id(get(q,"actorId"));
                if(!only(&tx,{"request","result"})||!only(q,{"requestId","operationId","kind","actorId","payload"})||
                   !only(payload,{"recipeId","reservationId","tick","seed","allocations","inputBindings"})||
                   !only(r,{"ok","operationId","kind","allocations","outputs"})||!valid_id(key)||!keys.insert(key->text).second||
                   !is(op,key->text.c_str())||!is(get(r,"operationId"),key->text.c_str())||!is(get(r,"kind"),"produce")||
                   !ok||ok->kind!=Value::boolean||!ok->truth||!owner_ids.count(p.actor)||p.actor==player_id||!valid_id(recipe)||
                   (reservation&&!valid_id(reservation))||!safe_time(tick,p.tick)||!safe_time(seed,p.seed)||
                   !array(allocations)||allocations->elements.size()!=1||!array(bindings)||bindings->elements.size()!=1||
                   !array(outputs)||outputs->elements.size()!=1||!array(moved)||moved->elements.size()!=1)return false;
                const auto& allocation=allocations->elements[0];const auto& binding=bindings->elements[0];const auto& output_row=outputs->elements[0];const auto& consumed=moved->elements[0];
                auto record=allocation.get("recordId"),expected=allocation.get("expected"),record_ids=output_row.get("recordIds");
                unsigned qty,price,index;
                if(!only(&allocation,{"recordId","source","unitPrice","expected","quantity"})||!valid_id(record)||!is(allocation.get("source"),"owned")||
                   !integer(allocation.get("quantity"),qty,1,1)||!integer(allocation.get("unitPrice"),price,0,0)||!string(expected)||expected->text.size()>4096||
                   !only(&binding,{"inputIndex","recordId","quantity"})||!integer(binding.get("inputIndex"),index,0,0)||!is(binding.get("recordId"),record->text.c_str())||!integer(binding.get("quantity"),qty,1,1)||
                   !only(&consumed,{"recordId","quantity"})||!is(consumed.get("recordId"),record->text.c_str())||!integer(consumed.get("quantity"),qty,1,1)||
                   !only(&output_row,{"definitionId","quantity","quality","recordIds"})||!(p.item=source_lot_item(output_row.get("definitionId")))||
                   !integer(output_row.get("quantity"),qty,1,1)||!integer(output_row.get("quality"),p.quality,0,100)||
                   !array(record_ids)||record_ids->elements.size()!=1||!valid_id(&record_ids->elements[0]))return false;
                Value snap;unsigned quality;
                if(!source_profile::Parser(expected->text).parse(snap)||!only(&snap,{"record","holding"})||
                   !is(get(snap.get("record"),"id"),record->text.c_str())||!is(get(snap.get("record"),"recordType"),"lot")||
                   !integer(get(snap.get("record"),"quality"),quality,p.quality,p.quality)||
                   !is(get(snap.get("holding"),"itemRecordId"),record->text.c_str())||owner_id(get(snap.get("holding"),"ownerId"))!=p.actor)return false;
                const auto input=source_lot_item(get(snap.get("record"),"definitionId"));
                if((p.item==3||p.item==4)?input!=1:(p.item==5||p.item==6)?input!=2:true)return false;
                p.key=key->text;p.recipe=recipe->text;if(reservation)p.reservation=reservation->text;p.input=record->text;p.expected=expected->text;p.output=record_ids->elements[0].text;
                result.production_receipts.push_back(std::move(p));continue;
            }
            SourceLotReceipt receipt;receipt.merchant=owner_id(get(q,"counterpartyId"));unsigned result_quantity;
            auto valid_id=[](const Value* v){return string(v)&&valid_source_item_id(v->text);};
            if(!only(&tx,{"request","result"})||
               !only(q,{"requestId","actorId","counterpartyId","action","itemRecordId","quantity","expectedUnitPrice"})||
               !only(r,{"ok","recordId","quantity","total"})||!valid_id(key)||!keys.insert(key->text).second||
               !is(get(q,"actorId"),"player:local")||!owner_ids.count(receipt.merchant)||receipt.merchant==player_id||
               (!is(get(q,"action"),"buy")&&!is(get(q,"action"),"sell"))||!valid_id(input)||!valid_id(output)||
               !integer(get(q,"quantity"),receipt.quantity,1,1000000)||!integer(get(q,"expectedUnitPrice"),receipt.price,1,1000000)||
               !integer(get(r,"quantity"),result_quantity,receipt.quantity,receipt.quantity)||
               !integer(get(r,"total"),receipt.total,1,1000000)||uint64_t(receipt.quantity)*receipt.price!=receipt.total||
               !get(r,"ok")||get(r,"ok")->kind!=Value::boolean||!get(r,"ok")->truth)return false;
            receipt.key=key->text;receipt.input=input->text;receipt.output=output->text;receipt.buy=is(get(q,"action"),"buy");
            result.lot_receipts.push_back(std::move(receipt));
        }
    }
    // A homogeneous history already carries its order in its receipt rows.
    if(unsigned(!result.lot_receipts.empty())+unsigned(!result.reserved_receipts.empty())+unsigned(!result.production_receipts.empty())+unsigned(!result.offer_receipts.empty())<2&&
       !std::any_of(result.offers.begin(),result.offers.end(),[](const auto& o){return !o.receipt.empty()&&o.receipt!="~";}))
        result.receipt_order.clear();
    if(reservations&&!reservations->elements.empty()){
        // Source deadlines are inclusive logical minutes. Keep the exact
        // allocation snapshots, including stale ones, through save/replay.
        auto clock=root.get("clock"),day=get(clock,"day"),hour=get(clock,"hour");
        constexpr uint64_t safe=9007199254740991ULL;
        if(!num(day)||day->n<1||day->n>double(safe)||std::floor(day->n)!=day->n||
           !num(hour)||hour->n<0||hour->n>=24)return false;
        const auto d=static_cast<uint64_t>(day->n)-1;
        const auto minute=static_cast<unsigned>(std::floor(hour->n*60));
        if(d>(safe-minute)/1440)return false;
        const auto origin=d*1440+minute;
        const auto phase=std::min(59u,static_cast<unsigned>(std::floor((hour->n*60-minute)*60+1e-8)));
        std::set<std::string> keys;std::set<uint32_t> locked;
        size_t allocations_total=0;
        if(reservations->elements.size()>4096)return false;
        for(const auto& entry:reservations->elements){
            SourceOwnedReservation r;SourceLotReservation lot;
            auto key=entry.get("id"),expiry=entry.get("expiresAt"),allocations=entry.get("allocations"),policy=entry.get("policyId");
            const bool market=policy!=nullptr;
            r.actor=owner_id(entry.get("actorId"));
            if(!only(&entry,{"id","actorId","expiresAt","allocations","policyId"})||!string(key)||!valid_source_item_id(key->text)||!keys.insert(key->text).second||
               !owner_ids.count(r.actor)||!num(expiry)||expiry->n<0||expiry->n>double(safe)||std::floor(expiry->n)!=expiry->n||
               !array(allocations)||allocations->elements.empty()||allocations->elements.size()>records->elements.size()||
               (market&&(!string(policy)||!valid_source_item_id(policy->text))))return false;
            allocations_total+=allocations->elements.size();if(allocations_total>4*4096)return false;
            r.key=key->text;r.clock.origin_minute=origin;r.clock.expiry_minute=static_cast<uint64_t>(expiry->n);r.clock.phase=phase;
            lot.key=r.key;lot.actor=r.actor;if(market)lot.policy=policy->text;
            std::set<uint32_t> seen;
            for(const auto& a:allocations->elements){
                uint32_t id;unsigned quantity,price;auto expected=a.get("expected");
                if(!only(&a,{"recordId","source","unitPrice","expected","quantity","merchantId"})||
                   !record_id(a.get("recordId"),id)||!seen.insert(id).second||!is(a.get("source"),market?"market":"owned")||
                   !integer(a.get("quantity"),quantity,1,1000000)||!integer(a.get("unitPrice"),price,0,1000000)||
                   !string(expected)||expected->text.size()>4096)return false;
                const auto merchant=market?owner_id(a.get("merchantId")):Id(0);
                const auto owner=market?merchant:r.actor;
                if(market?(!owner_ids.count(merchant)||merchant==r.actor):(a.get("merchantId")||price))return false;
                auto slot=slots.find(id);
                if(slot==slots.end()||slot->second.first!=owner||slot->second.second)return false;
                Value snap;
                if(!source_profile::Parser(expected->text).parse(snap)||!only(&snap,{"record","holding"})||
                   !is(get(snap.get("record"),"id"),a.get("recordId")->text.c_str())||
                   !is(get(snap.get("holding"),"itemRecordId"),a.get("recordId")->text.c_str())||
                   owner_id(get(snap.get("holding"),"ownerId"))!=owner)return false;
                const bool is_lot=std::any_of(result.lots.begin(),result.lots.end(),[&](const auto& l){return l.id==id;});
                if(is_lot||result.lot_mode){
                    if(!is_lot&&(quantity!=1||!locked.insert(id).second||(market&&!result.stock.count(id))))return false;
                    lot.allocations.push_back({id,quantity,merchant,price});
                }else{
                    if(market||quantity!=1||!locked.insert(id).second)return false;
                    r.ids.push_back(id);
                }
                r.clock.expected.push_back(expected->text);
            }
            if(!lot.allocations.empty()){
                lot.clock=std::move(r.clock);result.lot_reservations.push_back(std::move(lot));
            }else result.reservations.push_back(std::move(r));
        }
    }
    if(cleanup){
        // Original quarantineWorldTestWeapons protects receipts, allocations
        // and merchant offers, and removes only unmodified player demo records.
        std::set<uint32_t> protected_ids,removed;
        for(const auto& o:result.offers)protected_ids.insert(o.record);
        for(const auto& o:result.durable_offers)protected_ids.insert(o.stock_order.begin(),o.stock_order.end());
        for(const auto& tx:result.lot_receipts){auto id=mapping.find(tx.output);if(id!=mapping.end())protected_ids.insert(id->second);}
        for(const auto& tx:result.reserved_receipts)for(const auto& a:tx.result.allocations){auto id=mapping.find(a.first);if(id!=mapping.end())protected_ids.insert(id->second);}
        for(const auto& r:result.reservations)protected_ids.insert(r.ids.begin(),r.ids.end());
        for(const auto& r:result.lot_reservations)for(const auto& a:r.allocations)protected_ids.insert(a.record);
        for(const auto& r:records->elements){
            const auto id=mapping.at(r.get("id")->text);
            auto w=std::find_if(result.weapons.begin(),result.weapons.end(),[&](const auto& x){return x.id==id;});
            DurableWeapon baseline;
            if(w==result.weapons.end()||w->owner!=player_id||protected_ids.count(id)||w->level!=1||w->grade!=0||
               w->quality!=50||w->wear||!source_training_baseline(w->definition,baseline))continue;
            const bool retired=r.get("definitionId")->text!=w->definition;
            auto stats=r.get("stats");
            if(!retired&&(!num(get(stats,"dmg"))||get(stats,"dmg")->n!=baseline.power/double(resource_unit)||
               !num(get(stats,"rate"))||get(stats,"rate")->n!=baseline.rate/1000.||
               !num(get(stats,"reach"))||get(stats,"reach")->n!=baseline.reach/1000.))continue;
            std::string original;
            if(!retired)original=raw(r);
            else{
                // Original trial migration changes exactly definition, grade
                // and base stats before quarantine; retain every other field.
                std::ostringstream out;out.imbue(std::locale::classic());out<<"{";
                bool first=true;
                for(const auto& [key,value]:r.fields){
                    if(key=="definitionId"||key=="grade"||key=="stats")continue;
                    if(!first)out<<",";
                    first=false;out<<"\""<<key<<"\":"<<raw(value);
                }
                if(!first)out<<",";
                out<<"\"definitionId\":\""<<w->definition<<"\",\"grade\":\"low\",\"stats\":{\"dmg\":"
                   <<baseline.power/double(resource_unit)<<",\"rate\":"<<baseline.rate/1000.<<",\"reach\":"<<baseline.reach/1000.<<"}}";
                original=out.str();
            }
            if(!archive("{\"kind\":\"retired-world-test-weapon\",\"original\":"+original+
                ",\"holding\":"+raw(*source_holdings.at(id))+"}"))return false;
            removed.insert(id);
        }
        result.weapons.erase(std::remove_if(result.weapons.begin(),result.weapons.end(),[&](const auto& w){return removed.count(w.id);}),result.weapons.end());
        result.identities.erase(std::remove_if(result.identities.begin(),result.identities.end(),[&](const auto& id){return removed.count(id.record);}),result.identities.end());
        if(result.source_serial&&result.identities.empty()){
            if(result.source_serial>=UINT32_MAX)return false;
            result.serial=static_cast<uint32_t>(result.source_serial);result.source_serial=0;
        }
        result.quarantine_flags|=4;
    }
    out=std::move(result);return true;
}
}
