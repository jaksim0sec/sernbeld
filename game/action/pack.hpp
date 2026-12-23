#pragma once
// Exact snapshots as a flat row of numbers. The same visitor writes and reads.
#include "game/action/vec.hpp"
#include <cmath>
#include <cstdint>
#include <vector>
namespace sb::action {
struct Writer {
 std::vector<double> out;
 template<class T> void operator()(const T& v){out.push_back(double(v));}
 template<class T> void list(std::vector<T>& v){out.push_back(double(v.size()));}
};
struct Reader {
 const std::vector<double>& in;std::size_t at=0;bool good=true;std::size_t most=64;
 double next(){if(!good||at>=in.size()||!std::isfinite(in[at])){good=false;return 0;}return in[at++];}
 double whole(double low,double high){const double x=next();if(x<low||x>high||x!=std::floor(x)){good=false;return 0;}return x;}
 void operator()(bool& v){v=whole(0,1)!=0;}
 void operator()(double& v){v=next();}
 void operator()(int& v){v=int(whole(-2147483647.,2147483647.));}
 void operator()(std::uint32_t& v){v=std::uint32_t(whole(0,4294967295.));}
 template<class T> void list(std::vector<T>& v){v.assign(std::size_t(whole(0,double(most))),T{});}
};
template<class V> void fields(V& f,Vec& v){f(v.x);f(v.z);}
}
