#pragma once
#include <array>
#include <vector>
#include <optional>
#include <cstdint>
namespace sb {
using Point3=std::array<double,3>;
using Bounds3=std::array<double,6>;
struct MeshFace {
    std::uint32_t source=0;
    bool support=false;
    bool traverse=false;
    std::array<Point3,3> points{};
    Point3 normal{};
    Bounds3 bounds{};
};
struct MeshHold {Point3 point,normal;std::size_t feature;};
struct MeshSupport {double y,gx,gz;std::uint32_t source;};
struct MeshContact {double nx,nz,depth;std::size_t feature;};
// Immutable face data; preorder tree uses the inherited query ABI. No render dependency.
struct MeshCollision {
    std::vector<MeshFace> faces;
    std::vector<double> nodes;
    bool build();
    std::vector<std::int32_t> query(const Bounds3&)const;
    std::optional<MeshSupport> support(double x,double z,double maximum)const;
    std::vector<MeshContact> contacts(double x,double z,double y,double radius,double height)const;
    std::optional<MeshHold> hold(std::uint32_t source,Point3 origin,Point3 direction,double reach)const;
    double ceiling(double x,double z,double y,double target,double radius,double height)const;
};
}
