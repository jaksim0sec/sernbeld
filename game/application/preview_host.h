#pragma once
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
// One local preview session. Serialized calls. State: metres x/y/z, tick, revision, vx/vy/vz, grounded, stamina, swimming, sliding, traversal (0 none, 1 mantle, 2 climb).
// Diagnostic ABI limits tick/revision to 32 bits; core is 64-bit.
int sb_open(const char* scene,size_t scene_len,const void* glb,size_t glb_len,
            uint32_t seed_lo,uint32_t seed_hi,uint32_t secret_lo,uint32_t secret_hi);
const char* sb_open_error(void);
double sb_scene_ray(double x,double y,double z,double dx,double dy,double dz,double length);
int sb_action_cost(uint32_t tick,int32_t stamina);
int sb_motion_step(uint32_t tick,int32_t x,int32_t z,double speed);
int sb_step(uint32_t actor,uint32_t tick,int32_t x,int32_t z,uint32_t flags); // bit 0 run, bit 1 jump
// Commands use the current authoritative tick without constructing a render
// snapshot. Exact uint32 value as double; -1 means no usable local session.
// Explicit actor/tick validation in each command remains unchanged.
double sb_command_tick(void);
enum { SB_PLAYER_STATE_COUNT=13 };
const double* sb_state(void);
// Presentation-only eye xyz, target xyz, boom, fallback.
// Mode, action progress, outward normal X/Z; hands left/right, feet left/right (xyz, normal xyz, weight), from/to feet heights.
const double* sb_contacts(void);
// Raw action pose snapshot, 82 doubles. Null when no committed surface action.
const double* sb_pose_action(void);
// Bodies other than the player on the same movement solver. -1 when none is free.
int sb_walker_open(double x,double y,double z,double mantle,double climb);
void sb_walker_close(int id);
void sb_walker_place(int id,double x,double y,double z);
void sb_walker_release(int id);
const double* sb_walker_step(int id,double x,double z,double speed,double rise);
const double* sb_walker_contacts(int id);
const double* sb_walker_pose(int id);
double sb_presentation_floor(double x,double z,double maximum);
// Read-only surface used by region underwater rendering; -infinity when dry.
double sb_presentation_water(double x,double z);
// 16 doubles: root, middle, end, target, pole, weight. 9 result doubles: two rotations and clamp error.
const double* sb_limb_ik(const double*);
// Two doubles, world X/Z; view-local input right/forward, yaw in radians.
const double* sb_view_direction(double yaw,double right,double forward);
const double* sb_camera(double yaw,double pitch,double aspect,double dt,int reset);
// Registered target snapshot: count then id, kind, xyz, vx/vz, activity (0 hide,1 stand,2 work,3 walk), visible.
int sb_interior(double x,double y,double z,double yaw,double hx,double hy,double hz,int active);
int sb_chunk(double x0,double z0,double x1,double z1,int active);
const double* sb_targets(void);
uint32_t sb_nearby(void);
const char* sb_interact(uint32_t actor,uint32_t tick,uint32_t id);
// Small read-only projection for gather markers and command admission.
// Full economy/offer/lot view is only needed when inventory/trade is inspected.
const char* sb_gather_state(void);
const char* sb_economy(void);
// Read-only equipped records; explicit legacy fixture is labeled, never an owned item.
const char* sb_player_equipment(void);
// 1 gather, 2 buy, 3 sell, 4 open smith, 5 buy smith record,
// 6 equip owned record, 7 stow. Unused arguments must be zero.
int sb_economy_command(uint32_t actor,uint32_t tick,uint32_t revision,uint32_t op,uint32_t target,uint32_t lot,uint32_t quantity,uint32_t price);
// HP, MP, momentum, enemy HP/max, xyz, player/enemy phase (-1 idle), loot, allowed thrust/paid thrust/collect, paid mana.
const double* sb_encounter(void);
// Roster count, then 11 doubles per actor: id, HP/max, xyz, action phase, collected, thrust/mana/pickup allowed.
const double* sb_encounter_roster(void);
// Optional sampled encounter committed yaw; existing roster layout unchanged.
const double* sb_encounter_pose_heading(void);
// Derived source terrain support correction; no movement or save mutation.
double sb_encounter_pose_support(void);
// Read-only evaluated pose: part count, actor yaw, column-major matrices.
const double* sb_encounter_live_pose(void);
uint32_t sb_encounter_focus(uint32_t op);
// Accepted x, y, z and moved flag for one non-player body. Scene query only.
const double* sb_actor_move(double x,double y,double z,double dx,double dz,double radius,double height);
int sb_respawn(uint32_t tick);
// Presentation framing: boom and pivot in metres, vertical field of view in degrees.
int sb_camera_frame(double boom,double pivot,double fov);
int sb_dodge(uint32_t actor,uint32_t tick,int32_t x,int32_t z);
// Active ticks remaining, invulnerable, cooldown, buffered ticks.
const double* sb_dodge_state(void);
// Player reaction enum, age seconds, duration seconds, locked flag.
const double* sb_reaction_state(void);
int sb_encounter_command(uint32_t actor,uint32_t tick,uint32_t target,uint32_t op,uint32_t mana);
// count*7 uint32 words: fragment, share, repeat, quarter-speed, quarter-power, slot, nature.
int sb_skill_command(uint32_t actor,uint32_t tick,uint32_t target,uint32_t mana,uint32_t last_only,uint32_t count,const uint32_t* blocks);
int sb_aimed_skill_command(uint32_t actor,uint32_t tick,uint32_t mana,uint32_t last_only,uint32_t count,const uint32_t* blocks,int32_t x,int32_t y,int32_t z,uint32_t assist);
int sb_aim_input(uint32_t actor,uint32_t tick,int32_t x,int32_t y,int32_t z,uint32_t assist);
// Active, target, direction xyz, stage index, glide active, fragment ID.
const double* sb_aim_state(void);
const char* sb_save(void); // privileged persistence, not presentation
int sb_restore(const char* data,size_t length);
void sb_close(void);
#ifdef __cplusplus
}
#endif
