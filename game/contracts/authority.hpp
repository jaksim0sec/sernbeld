#pragma once
#include <cstdint>
namespace sb {
using Id = std::uint64_t;
using Revision = std::uint64_t;
constexpr std::uint32_t tick_hz = 60;
constexpr std::int32_t axis_scale = 1000;
constexpr std::int32_t position_limit = 1000000;
// Horizontal extent of the original 1025 x 1025 terrain grid, in mm.
constexpr std::int32_t source_grid_position_limit = 1280000;
constexpr Id player_id = 1, smithy_id = 2;
enum class Kind : std::uint32_t { player=1, building=2, fixture=3 };
enum class Result : std::uint32_t { accepted, invalid_actor, invalid_input, stale_tick, limit };
struct Move { Id actor; std::uint64_t tick; std::int32_t x,z; bool run; bool jump=false; };
// SplitMix64 v1: unsigned wraparound is part of the contract.
constexpr std::uint64_t mix(std::uint64_t x) {
    x += UINT64_C(0x9e3779b97f4a7c15);
    x = (x ^ (x >> 30)) * UINT64_C(0xbf58476d1ce4e5b9);
    x = (x ^ (x >> 27)) * UINT64_C(0x94d049bb133111eb);
    return x ^ (x >> 31);
}
constexpr std::uint64_t random_at(std::uint64_t seed, Id id, std::uint64_t domain, std::uint64_t counter) {
    return mix(mix(seed) ^ mix(id) ^ mix(domain ^ UINT64_C(0xa93e891cb54d0421)) ^ mix(counter ^ UINT64_C(0x5f682de442bc2130)));
}
}
