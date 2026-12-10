#pragma once
#include "game/world/fixture.hpp"
#include <optional>
namespace sb {
struct SurfaceSample {double height=0,gx=0,gz=0;};
struct WaterSample {double surface,bottom;};
SurfaceSample terrain_at(const Scene&,double x,double z);
double terrain_height(const Scene&,double x,double z);
std::optional<WaterSample> water_at(const Scene&,double x,double z);
}
