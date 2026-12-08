# T1 Android authority preview (diagnostic)
The shared C++ authority is the only simulation. JNI submits integer movement commands and reads a ten-number committed snapshot; the renderer uses the original V10 GLB through the existing research cgltf v1.15 mesh extraction approach. The candidate is enabled only for the optional preview target. No QuickJS or WebView.
Build from repository root after SDK/NDK/Gradle setup:
```sh
node content/worlds/prepare-authority.mjs
gradle -p platform/android assembleDebug
```
ARM64 APK: app/build/outputs/apk/debug/app-debug.apk. Use the touch pad, run toggle, Jump, Save/Load. Save is isolated in app-private storage. Original GLB mesh/base-color factor only, no approved character rig, production materials or full movement parity (flat ground locomotion only). Device execution, visual quality and performance must be separately verified.

CI-only Android runtime smoke: `gradle -p platform/android -PauthoritySmokeAbi=x86_64 assembleDebug assembleDebugAndroidTest`, then `bash platform/android/smoke-emulator.sh` on an active x86_64 emulator. Default remains ARM64. Emulator correctness is not a physical device or performance claim.
