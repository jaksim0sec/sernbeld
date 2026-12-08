# NATIVE-001 — Isolated Android runtime research
Baseline `6c11e44dc9adcbe02e9f6d2fc7fde21b69eb27d1`; branch `research/native-android-runtime`. No main merge or production source changes. Scope is isolated native directory and experimental CI. Current implementation: PROTOTYPED; verification NOT RUN at commit preparation.

## T1 Native simulation and Android foundation
PARTIAL. Kotlin/JVM simulation owns 60 Hz step and input edge, 32m spatial cells, primitive contacts, projection, terrain/stair support, ceiling, jump, stamina, swim hysteresis and buoyancy. Ported from Player.advance/walk/candidate/tryMove, PLAYER and legacy playerContacts/Floor/Ceiling. The current bridge uses registered support policy, continuous staticSweep, triangle/heightfield/roof surfaces, traversal epochs and limb anchors. These are not equivalent to the legacy endpoint subset. No claim of production collision parity. Diagnostic GLES3 wireframe app has switchable flat/primitives, stairs, slope and water test scenes. Camera is a diagnostic fixed offset. Build and per-tick comparison configured in separate CI jobs; physical hardware NOT RUN. No desktop editor or separate engine. Kotlin selected to avoid a premature JNI boundary.
## T2 Canonical character presentation
NOT RUN. Authoritative studio-source loads gzip body/LOD and default clothing bakes; studio-geometry builds face features and morph/skin functions; studio-model binds geometry, poses, hair, clothing, painterly tone; appearance normalizes feature profiles. Preserve all original 47 bones and palettes; no generic model. Additional dependencies: reference-eyes, hair/catalog and geometry/runtime, garment-binding, clothing registry, painterly-standard. Assets unchanged, actual decoding/render migration remains.
## T3 Original motion and camera
NOT RUN. avatar-motion, schoolyard-motion, studio-integration, presentation-turn and surface IK share pose/physics inputs. Port original clip interpolation and body support before integrating traversal. CameraRig and world collision obstruction remain.
## T4 Extensibility and measured mobile performance
NOT RUN. External versioned geometry/material/pose interfaces, asset loading, resource lifecycle, clothing/equipment transforms, scalability and S22 CPU/GPU p50/p95, memory, initialization, sustained thermal performance. No performance claims.
## Verification
- Web/native reference fixture: NOT RUN at commit preparation; CI compares identical isolated inputs per tick. Production bridge tests, full browser regressions, original mesh/pose visual comparisons and physical Android profiling NOT RUN.
- No integration into main. Final gate: actual APK + web/native trajectories + canonical character visual comparisons and device profiling.
