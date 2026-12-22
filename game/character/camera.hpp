#pragma once
#include "game/world/fixture.hpp"
#include "game/world/locomotion.hpp"
namespace sb {
// Presentation-only state. Never serialized or used for game-rule decisions.
// Boom, shoulder pivot (metres) and vertical field of view (degrees).
struct CameraFrame {double boom=3.1,pivot=1.43,fov=52;};
struct CameraView {Point3 eye{},target{};double boom=0,aim_y=0;bool fallback=false,initialized=false;};
// View-local right/forward axes -> world X/Z, with unit-circle saturation.
// This is presentation/input mapping only; the session still accepts world commands.
std::array<double,2> view_direction(double yaw,double right,double forward);
double camera_ray(const Scene&,Point3 origin,Point3 direction,double length);
CameraView third_person_camera(const Scene&,const Locomotion&,CameraView previous,double yaw,double pitch,double aspect,double dt,bool reset,CameraFrame frame={});
}
