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
// One authored triangle-mesh collision source (original WorldCollision
// triangleMesh registration). Faces keep file order; `closed` is the original
// exactly-welded, consistently wound topology test that enables volume
// (interior) semantics. Policy: every mesh blocks; support/traverse per face.
struct MeshSource {
    std::uint32_t id=0;
    Bounds3 bounds{};
    bool closed=false,support=false,traverse=false;
    std::vector<std::int32_t> faces;
};
struct MeshHold {Point3 point,normal;std::size_t feature;};
struct MeshSupport {double y,gx,gz;std::uint32_t source;};
struct MeshContact {double nx,nz,depth;std::size_t feature;};
// Immutable face data; preorder tree uses the inherited query ABI. No render dependency.
struct MeshCollision {
    std::vector<MeshFace> faces;
    std::vector<double> nodes;
    std::vector<MeshSource> sources;          // registration (first appearance) order
    std::vector<std::uint32_t> face_source;   // face index -> sources index
    // Position of each face in its source's original buildFaceTree leaf order;
    // the original visits faces in this order and contact order is consumed.
    std::vector<std::uint32_t> face_rank;
    bool build();
    std::vector<std::int32_t> query(const Bounds3&)const;
    std::optional<MeshSupport> support(double x,double z,double maximum)const;
    std::vector<MeshContact> contacts(double x,double z,double y,double radius,double height)const;
    std::optional<MeshHold> hold(std::uint32_t source,Point3 origin,Point3 direction,double reach)const;
    double ceiling(double x,double z,double y,double target,double radius,double height)const;
};
}
