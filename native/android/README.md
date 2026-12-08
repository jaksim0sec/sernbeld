# SERNBELD native runtime research — NATIVE-001
Baseline: `6c11e44dc9adcbe02e9f6d2fc7fde21b69eb27d1`. Browser code untouched.
T1 is a **partial implementation**: pure Kotlin double-precision fixed-step movement, legacy endpoint primitive contacts, spatial cells, exact tread and terrain queries, water hysteresis, gravity, jumps, stamina, diagnostic GLES 3 wireframe fixtures. No C++/JNI without measured need. The collision body's wireframe is a diagnostic, not a humanoid substitute. This branch is not production parity.

## Build / test
From repository root: `node native/android/reference/export.mjs`, then `cd native/android && gradle :app:assembleDebug :app:testDebugUnitTest` using Gradle 8.7, JDK 17 and Android SDK 34. CI produces an APK independently of the reference-test gate so discrepancies can be investigated without claiming success.
The CSV exporter evaluates the actual isolated web test preamble; no duplicated reference solver. The JUnit comparison uses 1e-6 absolute tolerance per tick, including velocity, flags and stamina. It does not exercise the production collision bridge. See [TRACE record](../../docs/tasks/active/NATIVE-001.md).

## Remaining
Production continuous sweeps, mesh boundaries, registered surface policy, exact heightfield/roof adapters, climb anchors/mantles, swim exit and slope seams, camera obstruction and production interpolation. No original character rendering yet: retain source assets unchanged and port packed geometry/47-bone rig, morphs, per-part palettes, material/GLSL dependencies and clothing bakes before making claims about appearance. No generic avatar. Physical Android measurements and visual/behavioral parity are NOT RUN.

## Verified build
Implementation SHA `b63de2c365b885244ca9e63f793e63f550c1b8bf`: APK and 3 JUnit tests PASS (775 isolated reference ticks across 11 scenarios; 30/120 Hz frame partition; registration lifecycle). [APK](https://github.com/jaksim0sec/sernbeld/actions/runs/47961428640/artifacts/16124046983). TRACE global overlap FAIL (unrelated active task scopes); actual Android launch NOT RUN. See task record for limitations.
