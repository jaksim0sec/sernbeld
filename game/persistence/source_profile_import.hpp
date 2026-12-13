#pragma once
// Bounded original-save JSON decoding for the player-profile component only.
// Other save components are not consumed by this importer.
#include "game/progression/vitals.hpp"
#include <algorithm>
#include <cmath>
#include <limits>
#include <map>
#include <sstream>
#include <locale>
#include <string>
#include <string_view>
#include <vector>
#include <utility>
namespace sb::source_profile {
struct Value {
    enum Kind {other, object, number, null_value, array, string, boolean} kind=other;
    double n=0;
    std::size_t begin=0,end=0;
    bool truth=false;
    std::string text;
    std::vector<Value> elements;
    std::map<std::string,Value> fields;
    const Value* get(const char* key)const {
        auto it=fields.find(key);return it==fields.end()?nullptr:&it->second;
    }
};
inline const Value* get(const Value* v,const char* key){return v?v->get(key):nullptr;}
inline bool num(const Value* v){return v&&v->kind==Value::number;}
inline double number(const Value* v,double fallback){return num(v)?v->n:fallback;}
class Parser {
    std::string_view s;std::size_t i=0,budget=100000;
    void ws(){while(i<s.size()&&(s[i]==' '||s[i]=='\t'||s[i]=='\r'||s[i]=='\n'))++i;}
    bool take(char c){ws();if(i==s.size()||s[i]!=c)return false;++i;return true;}
    bool digit()const{return i<s.size()&&s[i]>='0'&&s[i]<='9';}
    bool hex(unsigned& n){
        n=0;for(int k=0;k<4;++k){if(i==s.size())return false;
            char c=s[i++];unsigned d=c>='0'&&c<='9'?unsigned(c-'0'):c>='a'&&c<='f'?unsigned(c-'a'+10):c>='A'&&c<='F'?unsigned(c-'A'+10):16;
            if(d>15)return false;
            n=n*16+d;
        }return true;
    }
    static void utf8(std::string& out,unsigned n){
        if(n<=0x7f)out+=char(n);
        else if(n<=0x7ff){out+=char(0xc0|(n>>6));out+=char(0x80|(n&63));}
        else if(n<=0xffff){out+=char(0xe0|(n>>12));out+=char(0x80|((n>>6)&63));out+=char(0x80|(n&63));}
        else{out+=char(0xf0|(n>>18));out+=char(0x80|((n>>12)&63));out+=char(0x80|((n>>6)&63));out+=char(0x80|(n&63));}
    }
    bool str(std::string& out){
        if(!take('"'))return false;
        while(i<s.size()){
            const unsigned char c=s[i++];
            if(c=='"')return true;
            if(c<0x20)return false;
            if(c!='\\'){out+=char(c);continue;}
            if(i==s.size())return false;
            switch(s[i++]){
            case '"':out+='"';break;case '\\':out+='\\';break;case '/':out+='/';break;
            case 'b':out+='\b';break;case 'f':out+='\f';break;case 'n':out+='\n';break;case 'r':out+='\r';break;case 't':out+='\t';break;
            case 'u':{unsigned n;if(!hex(n))return false;
                if(n>=0xd800&&n<=0xdbff){unsigned low;if(i+2>s.size()||s.substr(i,2)!="\\u")return false;i+=2;if(!hex(low)||low<0xdc00||low>0xdfff)return false;n=0x10000+((n-0xd800)<<10)+(low-0xdc00);}
                else if(n>=0xdc00&&n<=0xdfff)return false;
                utf8(out,n);break;}
            default:return false;
            }
        }return false;
    }
    bool literal(std::string_view l){if(s.substr(i,l.size())!=l)return false;i+=l.size();return true;}
    bool value(Value& v,unsigned depth){
        ws();v.begin=i;
        if(!value_impl(v,depth))return false;
        v.end=i;return true;
    }
    bool value_impl(Value& v,unsigned depth){
        ws();if(i==s.size()||depth>64||!budget)return false;--budget;
        if(s[i]=='{'){
            ++i;v.kind=Value::object;if(take('}'))return true;
            do{std::string key;Value child;
                if(!str(key)||!take(':')||!value(child,depth+1)||!v.fields.emplace(std::move(key),std::move(child)).second)return false;
            }while(take(','));return take('}');
        }
        if(s[i]=='['){
            ++i;v.kind=Value::array;if(take(']'))return true;
            do{Value child;if(!value(child,depth+1))return false;v.elements.push_back(std::move(child));}while(take(','));return take(']');
        }
        if(s[i]=='"'){v.kind=Value::string;return str(v.text);}
        if(s[i]=='n'){v.kind=Value::null_value;return literal("null");}
        if(s[i]=='t'){v.kind=Value::boolean;v.truth=true;return literal("true");}
        if(s[i]=='f'){v.kind=Value::boolean;return literal("false");}
        const auto begin=i;
        if(s[i]=='-')++i;
        if(!digit())return false;
        if(s[i]=='0')++i;else while(digit())++i;
        if(i<s.size()&&s[i]=='.'){++i;if(!digit())return false;while(digit())++i;}
        if(i<s.size()&&(s[i]=='e'||s[i]=='E')){++i;if(i<s.size()&&(s[i]=='+'||s[i]=='-'))++i;if(!digit())return false;while(digit())++i;}
        std::istringstream in(std::string(s.substr(begin,i-begin)));in.imbue(std::locale::classic());
        if(!(in>>v.n)||!in.eof()||!std::isfinite(v.n))return false;
        v.kind=Value::number;return true;
    }
public:
    explicit Parser(std::string_view input):s(input){}
    bool parse(Value& root){if(!value(root,0))return false;ws();return i==s.size()&&root.kind==Value::object;}
};
struct State {
    PlayerProfile profile;
    std::array<std::int32_t,4> current{};
    std::array<unsigned,3> wait{};
};
inline bool quant(double x,std::int32_t& out){
    const auto scaled=x*resource_unit;
    if(!std::isfinite(scaled)||scaled<0||scaled>std::numeric_limits<std::int32_t>::max())return false;
    out=static_cast<std::int32_t>(std::llround(scaled));return true;
}
inline bool decode(const std::string& json,State& out){
    Value root;if(!Parser(json).parse(root))return false;
    if(const auto* version=root.get("v");version&&(!num(version)||version->n!=1))return false;
    const auto* legacy=root.get("vitals");
    const auto* saved=root.get("stats");
    if(!num(get(saved,"v"))||get(saved,"v")->n!=1)saved=nullptr;
    if(!root.get("hp")&&!legacy&&!saved)return false;
    const auto* attributes=get(saved,"attributes");
    const char* attr[]={"vitality","recovery","intellect","willpower","luck"};
    State result;
    for(unsigned k=0;k<5;++k){
        auto x=number(get(attributes,attr[k]),10);if(x<0)x=10;
        if(!quant(x,result.profile.attributes[k]))return false;
    }
    const auto* overrides=get(saved,"maxOverrides");
    const auto* oldMax=saved?get(overrides,"mana"):get(legacy,"maxMana");
    const bool sentinel=num(oldMax)&&oldMax->n==30;
    const char* names[]={"health","mana","stamina","momentum"};
    for(unsigned k=0;k<3;++k){
        const auto* v=k==1?oldMax:get(overrides,names[k]);
        if(num(v)&&v->n>0&&!(k==1&&sentinel)){
            if(!quant(v->n,result.profile.overrides[k])||!result.profile.overrides[k])return false;
        }
    }
    const auto* mastery=root.get("mastery");
    auto control=[&](const char* key,unsigned& dst){
        const auto n=number(get(mastery,key),0);
        if(n<0||std::floor(n)!=n||n>9007199254740991.)return true; // original invalid -> 0
        if(n>std::numeric_limits<unsigned>::max())return false;
        dst=static_cast<unsigned>(n);return true;
    };
    if(!control("physicalControl",result.profile.physical_control)||!control("magicControl",result.profile.magic_control)||!result.profile.valid())return false;
    const auto max=result.profile.maxima();
    const auto* current=get(saved,"current");
    const auto* oldMana=get(current,"mana");
    if(!oldMana||oldMana->kind==Value::null_value)oldMana=get(legacy,"mana");
    for(unsigned k=0;k<4;++k){
        const double cap=k==3?100.:max[k]/double(resource_unit);
        const auto* raw=get(current,names[k]);
        const double initial=k==0?number(root.get("hp"),100):k==1?number(oldMana,cap):k==2?100:0;
        double v=raw?number(raw,k==3?0:cap):initial;
        if(k==1&&sentinel&&num(oldMana))v=std::clamp(oldMana->n,0.,30.)/30.*cap;
        if(!quant(std::clamp(v,0.,cap),result.current[k]))return false;
    }
    const auto* waits=get(saved,"wait");
    constexpr double limit[]={6.,1.2,.8};
    for(unsigned k=0;k<3;++k)result.wait[k]=static_cast<unsigned>(std::llround(std::clamp(number(get(waits,names[k]),0),0.,limit[k])*60));
    out=result;return true;
}
}
