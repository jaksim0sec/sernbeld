#pragma once
#include <cmath>
namespace sb::action {
struct Vec {
 double x=0,z=0;
 Vec operator+(Vec b)const{return {x+b.x,z+b.z};}
 Vec operator-(Vec b)const{return {x-b.x,z-b.z};}
 Vec operator*(double k)const{return {x*k,z*k};}
 double dot(Vec b)const{return x*b.x+z*b.z;}
 double length()const{return std::hypot(x,z);}
 Vec unit()const{const double n=length();return n>0?*this*(1/n):Vec{};}
};
}
