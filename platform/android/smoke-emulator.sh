#!/usr/bin/env bash
set -euo pipefail
mkdir -p native/shared-runtime/build
out=native/shared-runtime/build/authority-android-smoke.txt
adb install -r platform/android/app/build/outputs/apk/debug/app-debug.apk
adb install -r platform/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w -r dev.sernbeld.authority.test/dev.sernbeld.authority.PreviewSmoke | tee "$out"
grep -q 'PASS Android Activity / GLES draw / JNI / held touch / jump / local save and restore' "$out"
grep -q 'PASS Android authored lab scene and ledge traversal' "$out"
grep -q 'INSTRUMENTATION_CODE: -1' "$out"
grep -q 'PASS Android authority-contact IK and mantle' "$out"
grep -q 'PASS Android original starter tile' "$out"
grep -q 'PASS Android original town corridor startup and movement' "$out"
grep -q 'PASS Android named resident rendering, dialogue and actual V10 interior detail' "$out"
grep -q 'PASS Android actual cross-region chunk eviction and reload' "$out"

grep -q 'PASS Android actual gather UI and committed lot save' "$out"

grep -q 'PASS Android actual source composite encounter and loot restore' "$out"

grep -q 'PASS Android actual original group and two rewards restore' "$out"

grep -q 'PASS Android actual dodge UI, resource and restore' "$out"

grep -q 'PASS Android actual equipped Nova and Thunder and restore' "$out"

grep -q 'PASS Android source sampled pose scene / independent save restore' "$out"

grep -q 'PASS Android source full-body pose scene / independent save restore' "$out"

grep -q 'PASS Android source live pose matrices / independent save restore' "$out"
grep -q 'PASS Android actual active live pose draw / changing matrices / predecessor migration' "$out"

grep -q 'PASS Android actual owned source equipment draw / active hand matrices / independent save restore' "$out"
