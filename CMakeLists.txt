cmake_minimum_required(VERSION 3.16)
project(sernbeld_shared LANGUAGES CXX)
option(SERNBELD_BUILD_TESTS "Configure native and WASM verification executables" ON)
# First inherited kernel. This is not yet the complete simulation.
add_library(sernbeld_query SHARED "${CMAKE_CURRENT_LIST_DIR}/engine/spatial/query.cpp")
target_compile_features(sernbeld_query PUBLIC cxx_std_17)
target_compile_options(sernbeld_query PRIVATE -O3 -fno-fast-math)
if(SERNBELD_BUILD_TESTS AND NOT ANDROID AND NOT EMSCRIPTEN)
  add_executable(query_native "${CMAKE_CURRENT_LIST_DIR}/native/shared-runtime/native_main.cpp")
  target_link_libraries(query_native PRIVATE sernbeld_query)
  target_compile_features(query_native PRIVATE cxx_std_17)
  target_compile_options(query_native PRIVATE -O3)
endif()

# Local authority: same translation units on desktop, WASM and Android NDK.
add_library(sernbeld_authority STATIC
  game/application/session.cpp game/world/locomotion.cpp game/world/walker.cpp game/world/fixture.cpp game/world/surfaces.cpp game/persistence/session_save.cpp game/character/rig.cpp game/character/encounter_pose.cpp game/world/mesh_collision.cpp game/world/world_collision.cpp engine/spatial/query.cpp game/character/camera.cpp game/character/limb_ik.cpp game/world/resident_schedule.cpp game/items/ledger.cpp game/progression/vitals.cpp game/combat/numbers.cpp game/combat/encounter.cpp game/combat/skill_plan.cpp game/combat/skill_cycle.cpp game/combat/contact.cpp game/action/arena.cpp game/action/field.cpp game/action/front.cpp)
target_include_directories(sernbeld_authority PUBLIC "${CMAKE_CURRENT_LIST_DIR}")
target_compile_features(sernbeld_authority PUBLIC cxx_std_17)
target_compile_options(sernbeld_authority PRIVATE -Wall -Wextra -Wpedantic -fno-fast-math -ffp-contract=off)
if(EMSCRIPTEN)
  # A budget exhaustion unwinds only the active synchronous planner. Keep
  # its C++ exception handling identical to native/Android.
  # Use native WebAssembly unwinding rather than JS invoke wrappers on
  # ordinary hot collision calls. Native and Android remain unchanged.
  target_compile_options(sernbeld_authority PUBLIC -fwasm-exceptions)
  target_link_options(sernbeld_authority INTERFACE -fwasm-exceptions)
endif()
set_target_properties(sernbeld_authority PROPERTIES POSITION_INDEPENDENT_CODE ON)

# The existing local command/state ABI is a shared runtime boundary, not
# a dependency on either presentation or its verification programs.
add_library(sernbeld_runtime OBJECT game/application/preview_host.cpp)
target_link_libraries(sernbeld_runtime PUBLIC sernbeld_authority)
set_target_properties(sernbeld_runtime PROPERTIES POSITION_INDEPENDENT_CODE ON)

if(SERNBELD_BUILD_TESTS)
add_executable(authority_fixture tests/shared-runtime/authority.cpp)
target_link_libraries(authority_fixture PRIVATE sernbeld_authority)
if(EMSCRIPTEN)
  # The monolithic test fixture holds many Session copies in one main frame.
  # Diagnose stack use explicitly; do not alter the production preview heap/stack.
  set(SB_AUTHORITY_FIXTURE_STACK 1048576 CACHE STRING "WASM test fixture stack in bytes")
  target_link_options(authority_fixture PRIVATE -sALLOW_MEMORY_GROWTH=1 -sEXIT_RUNTIME=1 -sNODERAWFS=1 -sENVIRONMENT=node
    "-sSTACK_SIZE=${SB_AUTHORITY_FIXTURE_STACK}" -sSTACK_OVERFLOW_CHECK=2 -sASSERTIONS=1)
endif()

add_executable(authority_rig_fixture tests/shared-runtime/rig.cpp)
target_link_libraries(authority_rig_fixture PRIVATE sernbeld_authority)
if(EMSCRIPTEN)
  target_link_options(authority_rig_fixture PRIVATE -sALLOW_MEMORY_GROWTH=1 -sEXIT_RUNTIME=1 -sNODERAWFS=1 -sENVIRONMENT=node)
endif()
if(NOT ANDROID AND NOT EMSCRIPTEN)
  add_executable(authority_host_native tests/shared-runtime/authority-host-native.cpp)
  target_link_libraries(authority_host_native PRIVATE sernbeld_runtime)
endif()
endif() # SERNBELD_BUILD_TESTS

if(EMSCRIPTEN)
  add_executable(authority_preview)
  target_link_libraries(authority_preview PRIVATE sernbeld_runtime)
  set_target_properties(authority_preview PROPERTIES SUFFIX ".mjs")
  target_link_options(authority_preview PRIVATE --no-entry -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,node
    -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sMAXIMUM_MEMORY=268435456
    "-sEXPORTED_FUNCTIONS=['_malloc','_free','_sb_open','_sb_open_error','_sb_step','_sb_motion_step','_sb_action_cost','_sb_actor_move','_sb_walker_open','_sb_walker_close','_sb_walker_place','_sb_walker_release','_sb_walker_step','_sb_walker_contacts','_sb_walker_pose','_sb_respawn','_sb_camera_frame','_sb_scene_ray','_sb_command_tick','_sb_state','_sb_camera','_sb_view_direction','_sb_contacts','_sb_pose_action','_sb_presentation_floor','_sb_presentation_water','_sb_limb_ik','_sb_interior','_sb_chunk','_sb_targets','_sb_nearby','_sb_interact','_sb_gather_state','_sb_economy','_sb_player_equipment','_sb_economy_command','_sb_encounter','_sb_encounter_roster','_sb_encounter_pose_heading','_sb_encounter_pose_support','_sb_encounter_live_pose','_sb_encounter_focus','_sb_dodge','_sb_dodge_state','_sb_reaction_state','_sb_encounter_command','_sb_skill_command','_sb_aimed_skill_command','_sb_aim_input','_sb_aim_state','_sb_save','_sb_restore','_sb_close']"
    "-sEXPORTED_RUNTIME_METHODS=['UTF8ToString']")
endif()

# Optional native presentation trial; no new core dependency or runtime adoption.
option(SERNBELD_AUTHORITY_PREVIEW "Build Android diagnostic presentation host" OFF)
if(ANDROID AND SERNBELD_AUTHORITY_PREVIEW)
  include(FetchContent)
  FetchContent_Declare(authority_cgltf URL https://github.com/jkuhlmann/cgltf/archive/refs/tags/v1.15.tar.gz)
  FetchContent_GetProperties(authority_cgltf)
  if(NOT authority_cgltf_POPULATED)
    FetchContent_Populate(authority_cgltf)
  endif()
  add_library(sernbeld_authority_preview SHARED platform/android/preview_jni.cpp)
  target_link_libraries(sernbeld_authority_preview PRIVATE sernbeld_runtime)
  target_include_directories(sernbeld_authority_preview PRIVATE ${authority_cgltf_SOURCE_DIR})
endif()

# Original WorldCollision / Player conformance probe (test-only, native).
if(SERNBELD_BUILD_TESTS AND NOT ANDROID AND NOT EMSCRIPTEN)
  # Compile the actual locomotion source with diagnostics only in this test executable.
  # The normal authority library remains uninstrumented.
  add_executable(collision_probe tests/shared-runtime/collision_probe.cpp game/world/locomotion.cpp)
  target_compile_definitions(collision_probe PRIVATE SB_LOCOMOTION_DIAGNOSTICS)
  target_compile_options(collision_probe PRIVATE -fno-fast-math -ffp-contract=off)
  target_link_libraries(collision_probe PRIVATE sernbeld_authority)
endif()
