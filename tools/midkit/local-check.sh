#!/usr/bin/env bash
# Run from the repository root with baseline once, then without arguments.
set -uo pipefail
MODE=${1:-compare}
ROOT=$(pwd); B=native/shared-runtime/build; C=$B/authority-content; N=$B/authority-native
OUT=$B/midkit; mkdir -p "$OUT"
REPORT=$OUT/report.txt; : > "$REPORT"
fail=0
log(){ echo "$*" | tee -a "$REPORT"; }
step(){ local name=$1; shift; if "$@" > "$OUT/$name.log" 2>&1; then log "OK   $name"; else log "FAIL $name (see $OUT/$name.log)"; fail=1; fi; }
[ -f CMakeLists.txt ] && [ -d content/worlds ] || { echo "Run from the repository root"; exit 2; }

log "== 1. Generate content"
step gen-authority   node content/worlds/prepare-authority.mjs
step gen-motion-lab  node content/worlds/prepare-motion-lab.mjs
step gen-starter     node content/worlds/prepare-starter.mjs
step gen-town        node content/worlds/prepare-starter.mjs --town --kit-candidate
step gen-encounter   node content/worlds/prepare-starter.mjs --encounter
step gen-enc-present node content/worlds/prepare-encounter-presentation.mjs
step gen-studio      node content/worlds/prepare-studio-presentation.mjs
for t in skill-plan-oracle source-resource-cast-oracle source-player-profile-oracle source-save-import-oracle source-skill-cycle-oracle contact-oracle; do
  step "oracle-$t" node "tests/shared-runtime/$t.mjs"
done

log "== 2. Native build"
step cmake-config cmake -S . -B "$N" -DCMAKE_BUILD_TYPE=Release
step cmake-build  cmake --build "$N" --target authority_fixture authority_host_native --parallel

log "== 3. Authority checks"
step host-abi "$N/authority_host_native" "$C"
"$N/authority_fixture" "$C" > "$OUT/fixture.txt" 2>&1; rc=$?
if [ $rc -eq 0 ]; then log "OK   fixture (exit 0, PASS lines: $(grep -c '^PASS' "$OUT/fixture.txt"))"; else log "FAIL fixture exit=$rc (last line: $(tail -1 "$OUT/fixture.txt" | cut -c1-160))"; fail=1; fi
missing=0
: > "$OUT/gates-missing.txt"
while IFS= read -r line; do grep -qF "$line" "$OUT/fixture.txt" || { missing=$((missing+1)); echo "MISSING: $line" >> "$OUT/gates-missing.txt"; }; done < <(grep -oE "grep -F '[^']+'" .github/workflows/sernbeld-shared-validation.yml | sed "s/grep -F '//;s/'\$//")
log "INFO Missing frozen gates: $missing (see $OUT/gates-missing.txt)"

log "== 4. Product region host ABI probe"
step probe-build g++ -std=c++20 -O2 -I"$ROOT" tools/midkit/region_probe.cpp "$N/CMakeFiles/sernbeld_runtime.dir/game/application/preview_host.cpp.o" "$N/libsernbeld_authority.a" -o "$OUT/region_probe"
if [ -f content/worlds/compose-product-region.mjs ]; then
  step product-compose node content/worlds/compose-product-region.mjs "$C" "$OUT/product"
  PRODUCT=$OUT/product/scene.txt
else
  PRODUCT=$C/region/outer-scene.txt
fi
step probe-product "$OUT/region_probe" "$PRODUCT" "$C/town/world.glb"
step catalog-generate node tests/shared-runtime/economy-content.mjs "$OUT/catalog.txt"
step catalog-build g++ -std=c++17 -I"$ROOT" tests/shared-runtime/economy-content.cpp "$N/libsernbeld_authority.a" -o "$OUT/catalog"
step catalog-production "$OUT/catalog" "$OUT/catalog.txt"
log "INFO Product scene: $PRODUCT"

log "== 5. Artifact hashes"
{
  for f in scene.txt region/outer-scene.txt town/scene.txt encounter-pose-live/scene.txt; do
    [ -f "$C/$f" ] && echo "$(sha256sum "$C/$f" | cut -c1-16) $f"
  done
  [ -f "$PRODUCT" ] && echo "$(sha256sum "$PRODUCT" | cut -c1-16) PRODUCT"
  grep -E '^PASS authority fixture' "$OUT/fixture.txt" | cut -c1-110
} > "$OUT/hashes.txt"
cat "$OUT/hashes.txt" | tee -a "$REPORT"

if [ "$MODE" = baseline ]; then
  cp "$OUT/hashes.txt" "$OUT/baseline-hashes.txt"; grep '^PASS' "$OUT/fixture.txt" | sort > "$OUT/baseline-pass.txt"
  log "== Baseline saved: $OUT/baseline-*.txt"
else
  if [ -f "$OUT/baseline-hashes.txt" ]; then
    log "== Hash changes"; diff "$OUT/baseline-hashes.txt" "$OUT/hashes.txt" | tee -a "$REPORT" || true
    log "== Missing PASS lines"; grep '^PASS' "$OUT/fixture.txt" | sort | comm -23 "$OUT/baseline-pass.txt" - | tee -a "$REPORT" || true
  else log "WARN Missing baseline. Run in baseline mode first."; fi
fi
[ $fail -eq 0 ] && log "RESULT PASS" || log "RESULT FAIL"
exit $fail
