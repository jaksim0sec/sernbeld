# SHARED-001 — sernbeld_main 공용 개발 기반

- Baseline main: `b5c3c2740337985613d1a1f490de09863a95a808`; research: `697c8657fd1ddc8be2e8b6c1bced240e5c51dba3`.
- User-authorized independent integration branch: `sernbeld_main`; no merge into main, no default branch/Pages change.
- [Development base](../../core/DEVELOPMENT_BASE.md) is the adopted scope and architecture. [NATIVE-001](NATIVE-001.md) is the historical research trace, not a concurrent local claim.
- M0: scope/ownership/stacks/branch policy established; actual system registration starts with inherited BVH. M1 not complete.
- Existing web src/assets/tools and production contract preservation required. Offline-only; no networking implementation.

## T1 — Executable shared foundation and authority slice (M1)
COMPLETE — scoped M1 acceptance verified. Historical entry: Branch setup: copy verified BVH source to engine/spatial (one canonical source), retain research diagnostics and original fixture paths, root CMake + branch-specific validation, register system and inherited TRACE boundaries. Source is unchanged from research, prior evidence below. New branch CI not yet run at preparation.
Remaining actual feature: local headless authority, entity identity/lifecycle/command verification, seed and separate RNG streams, integer/fixed-point contracts, saved state/restore, original V10 content manifest and asset loading. Connect Web/WASM and Android local host with the same simulation, not an empty demo. Existing legacy float collision exception, source authoring and rig contracts retained. Use domain-specific acceptance and no speculative network transport. Complete only with actual runnable slice and scope-specific checks.

## T2 — Authoritative traversal and original character (M2)
COMPLETE — scoped M2 acceptance verified (see closure below). Actual original terrain, static triangle collision, traversal, original 47-bone rig, native and Web rendering, contact pose and camera are connected; final live contact/production-scene host tests and arbitrary curved/overhang parity remain distinct checks. Actual rendering backend and QuickJS adoption remain measured decisions, not approved dependencies. Later M3–M7 follow development base; create local tasks at implementation time, not empty placeholders.

## T3 — Starter town, facilities, residents and interaction (M3)
IN PROGRESS. First increment: continuous original starter-town corridor, source-derived guild/inn/store and approved V10 smithy, original building catalog and resident identities, immutable scene registration and shared proximity/visibility interaction. Preserve legacy exterior-only entry policy; do not pretend services are implemented. Remaining: original full layout, resident navigation and schedule lifecycle, indoor facility space, asset residency and platform UI. No M4 economy changes.

## Verification and blockers
- Research 47962277714: BVH ordered parity and ARM64 build PASS; synthetic input; desktop benchmark only.
- Research 47963387385: desktop/WASM compile and Android APK build PASS; QuickJS parity FAIL (AbortController missing); native visual fidelity PARTIAL; device NOT RUN.
- Research trace retains inherited main scope collisions INFRA-001/WORLD-002 and NPC-004/WORLD-002. New branch checker separates claims, preserves the historical FAIL. New branch checks NOT RUN at preparation.
- No production web integration, APK for the new authority runtime, or S22 benchmark claimed. Existing legacy web remains usable as reference; current task is not a deployment cutover.
- Next: inspect new branch CI, correct relevant failures, implement T1 actual shared authority slice. 

## T1 착수 명세 보강 — 최초 공용 기반 구현 단위 (2026-12-08)

기존 T1 주소 유지. [공용 문서 색인](../../core/TRACE_DOCUMENTS.md), [보존 원장](../../core/ASSET_PRESERVATION.md), [공통 개발 기반](../../core/DEVELOPMENT_BASE.md) §9를 읽고 착수한다.

| 구분 | 범위 |
|---|---|
| 이미 완료 | 독립 브랜치·CMake·TRACE 경계·BVH 단일 원본. 08ced22의 [CI](https://github.com/jaksim0sec/sernbeld/actions/runs/47968621600) TRACE/Native-WASM parity/ARM64 compile PASS. |
| 보강 | 기존 문서의 공용 적용 경계, 2D·3D·내장/제작 소스 보존 원장 및 검사, 실제 최초 작업 라우팅. |
| 미구현 | 헤드리스 로컬 권위 세션, 엔티티 수명·명령·정수 tick/SEED/RNG/변경 상태·저장 복원, 원본 에셋 연결 및 양 플랫폼 실행. |
| 미해결 | 이전 QuickJS AbortController FAIL, 원본 리그/재질 PARTIAL, S22 NOT RUN. |

첫 실행 결과: game/application 권위 실행기, engine/entity 안정 ID/수명/변경 추적, game/contracts 명령·수치·RNG 경계, game/persistence 저장/복원, content/와 원본 manifest를 필요한 최소 범위에서 실제 구현한다. 기존 대장간 V10과 실제 이동 의미를 사용하는 수직 슬라이스를 Linux Native/WASM/Android에서 실행한다. HTML/Three 제작 환경과 원본은 보존한다. 온라인 전송·서버·DB는 제외한다.

직접 검증: 동일 기준 생성·RNG 격리·유효/무효 명령·생성/삭제/변경 조회·저장 복원·원본 해시·기존 이동 회귀와 대상별 실행. 빌드 성공과 실제 실행·시각 승인·실기기 성능은 분리. M1 완료에는 실행 가능한 통합 결과가 필요하다. 빈 34개 계층을 생성하지 않는다.

### T1 authority implementation increment

- C++17 local session, stable entity IDs/owner/region, tombstones, revision queries, integer command validation and fixed ticks, independent versioned seed streams, canonical versioned delta saves with transactional restore.
- Original V10 manifest/parts and authored collision boxes are read by a new build-time content preparation script; original GLB SHA-256 is verified during preparation, and the native fixture consumes GLB container bytes and proxy data. No source asset changes. GLB mesh decoding/rendering is not implemented.
- Movement is explicitly a diagnostic flat-ground proxy subset (legacy input sign, walk/run speed, step and wall contact); full movement semantics, acceleration/stamina/jump/terrain parity and production collision are not claimed. Do not use it to replace the existing Player.
- CMake builds the same core and fixture executable for Linux, WASM/Node and Android NDK. Native/WASM exact save/output parity is wired into shared CI; Android build is not an APK or device execution.
- Verification status at integration: CI NOT RUN/pending; connector environment cannot clone repository or run full TRACE/asset tests. Retain existing historical PASS/FAIL. Remaining T1: verify CI; actual browser and Android interactive host, mesh decoding/presentation and legacy movement parity. T1 remains PARTIAL.

### T1 Web preview connection
- First authority increment 16afbc3: [CI 47970596533](https://github.com/jaksim0sec/sernbeld/actions/runs/47970596533): authority fixture command succeeded (Native and Node/WASM output diff), TRACE/asset checks PASS, ARM64 build step PASS. Historical movement parity FAIL remains.
- Shared preview C ABI and browser host submit commands to C++ WASM; original V10 GLB is loaded using inherited Three loader, and position is read from authority. Includes local preview save/load; diagnostic player marker only. Build packages a static preview artifact; serve directory via local HTTP. Browser rendering, touch and Android interactive host are not yet verified; T1 remains PARTIAL.

### T1 Android preview connection
- New isolated native Activity/GLES3 presentation and JNI bridge use the exact C++ authority preview ABI (no QuickJS). Original V10 GLB decoded by optional cgltf v1.15 candidate, preserving research renderer approach; base-color geometry only, diagnostic marker. Explicit Save/Load uses app-private AtomicFile. Gradle packages original verified content and ARM64 shared authority. CI adds a debug APK artifact job.
- Save size limit raised to 4 MiB to cover the maximum entity/counter set. No networking or production web replacement.
- Browser command bridge / APK build pending for this revision; device and browser rendering NOT RUN. Full existing movement/traversal semantics (including previous QuickJS parity failure), original rig and material parity not complete. T1/M1 remains PARTIAL.

### Verification follow-up
- [dc574db CI 47971081757](https://github.com/jaksim0sec/sernbeld/actions/runs/47971081757): all four jobs PASS including Web WASM bridge/save restore and packaged preview. [c78f9db CI 47971230119](https://github.com/jaksim0sec/sernbeld/actions/runs/47971230119): TRACE/preservation, BVH parity, native/WASM authority, Web bridge/packaging, ARM64 core compile PASS. Android APK job FAIL before compilation because setup-android default requested obsolete SDK package 'tools'. Set packages to platform-tools as in the successful ARM64 job. Recheck APK job.
- Legacy PLAYER constants and collision code inspected: radius 0.35, step 0.48, acceleration, swept vector projection, stamina/traversal. Current C++ fixture differs (0.30 radius, 0.35 step, instant speed, axis fallback); explicitly NOT movement parity. Replace with source-backed semantics and verify against original; do not expand this approximation into production. Actual browser/device and original rig/material verification remain outstanding.

### T1 legacy flat locomotion increment
- [7663102 CI 47971488579](https://github.com/jaksim0sec/sernbeld/actions/runs/47971488579) all five jobs PASS, including Android ARM64 debug APK packaging. Actual Android device execution remains NOT RUN.
- Replace instant-speed axis fallback with legacy PLAYER flat subset: radius .35, body 1.72, step .48, contact skin .002, 60Hz ground/air acceleration, vector clipping, gravity/jump, sprint depletion/recovery. C++ simulation owns motion; committed micrometre state and integer stamina tick units; entity position is a millimetre projection. Float collision calculations remain explicitly non-production. Full terrain, mesh sweeps, traversal, swim, dodge and rig belong to M2; no parity claim for them.
- SBSAVE2 persists momentum, grounded/exhaustion and recovery delay; SBSAVE1 prototype saves remain readable at their committed position with zero velocity/default stamina (previous format did not retain these values). Browser/JNI both use the extended preview ABI, including jump and stamina. No legacy web save changes.
- Direct comparison executes original Player extracted by the existing research generator, not a second JS port. Checks free walk/diagonal/deceleration/jump/sprint exhaustion/recovery and V10 entrance; tolerances explicitly in test. Pending CI; full M1 not claimed. Browser visual smoke and device remain pending.

### T1 browser execution gate
- CI executes the packaged static Web preview in actual headless Chromium with original V10 GLB rendering. It checks nonempty decoded mesh/draw calls, keyboard and held touch movement, jump and local save/restore, captures a screenshot, and fails on page errors. Browser evidence is not S22 GPU performance or art approval.
- Browser gate NOT RUN at integration. Android real device execution remains outstanding independently of the prior successful APK package.

### T1 direct locomotion evidence and Android execution gate
- [79fa3dd CI 47974859939](https://github.com/jaksim0sec/sernbeld/actions/runs/47974859939) five jobs PASS. Direct legacy JS / WASM comparison 1390 ticks, maximum position error 0.000014553580001575028 m, velocity 0.0000028164840544472317 m/s, stamina 8.100187187665142e-13. Includes flat diagonal walk, stop, jump, sprint exhaustion/recovery and original V10 entrance; excludes automatic mantle, slope, swim, mesh and rig. Linux/WASM saved-state bytes match; ARM64 APK packaged. No device execution claim.
- Android debug-only x86_64 emulator ABI is opt-in; ARM64 remains the normal APK. A platform Instrumentation runner (no third-party runtime dependency) tests actual Activity startup, first GLES draw, held pad, jump, app-private save and load through JNI. Separate CI job uses emulator; physical device/ARM64 performance remains NOT RUN. New emulator and Chromium smoke results pending.

- [521fdb1 CI 47975061717](https://github.com/jaksim0sec/sernbeld/actions/runs/47975061717): Chromium job failed before browser launch because ubuntu-latest was Ubuntu 26.04, unsupported by pinned Playwright. All other jobs PASS including Android APK. Pin authority/browser and emulator runners to Ubuntu 24.04; preserve prior failure as environmental (browser NOT RUN), retain artifact even if smoke fails.

### T2 — terrain and water authority increment
- T2 begins at user direction; T1's successful 1390-tick baseline is retained and the independent Chromium/emulator/physical device gates remain open. No false T1 completion.
- SBSCENE2 supports bounded integer-mm heightfields with the original triangle split and explicit water rectangles; SBSCENE1 remains readable and existing V10 data remains unchanged. The C++ controller now consumes surface heights for step/ground/ceiling admission, limits steep uphill admission (50 degrees), handles negative terrain and swim entry/exit, buoyancy, boost and no sprint stamina drain in water. Surface water is not solid ground. Full steep downhill slide and mantle/latch, roof/mesh/region bridge, original world extraction and rig are still pending.
- SBSAVE3 adds swimming state and reads SBSAVE1/2; preview snapshot extends by one value, same web/Android runtime code. The T2 regression compares actual legacy Player in generated isolated terrain/water fixtures. Not yet a renderable full-world scene: production V10 preview stays unchanged. Direct CI pending.

- T1 independent runtime follow-up, [e364817 CI 47975470107](https://github.com/jaksim0sec/sernbeld/actions/runs/47975470107): Chromium reached real render, keyboard, held touch, save/restore but timed out on Jump: button handler absent (keyboard jump was wired). Corrected the actual missing click binding. Android x86_64 Activity instrumentation printed PASS for GLES/JNI/touch/jump/save/restore; shell gate failed because non-raw am instrument output omitted INSTRUMENTATION_CODE. Use -r raw instrumentation output and preserve both the PASS marker and exit-code assertion. Full job rerun pending. Physical ARM64 device NOT RUN.
- Add T2 Native/WASM byte comparison for underwater replay and triangle slope plus SBSAVE2 backward read. These are actual headless diagnostic scenes, not new authored map content.

### T2 — steep descent and explicit primitive mantle
- Introduce downhill acceleration (legacy SLIDE .9, max 8), contour steering and non-grounded steep support. No jump permission on steep ground after landing. SBSCENE3 adds explicit climbable flag to immutable box records; prior V10 proxies stay non-climbable to preserve prior slice behavior. Full production authoring flags still need migration.
- Implement primitive mantle with original wall gap .368, stance inset .385, reach .19, rise limit 1.72, duration 1.02+rise*.17, smooth approach/lift/cross/settle phases. Validate whole body trajectory and landing, including headroom, before activation; preserve source index, root trajectory and elapsed ticks in SBSAVE4. Existing saves remain readable. Box-only centered faces, no full hand/foot IK, tall latch, curved/rotated/mesh or multi-source lip support. Not a full traversal parity claim.
- Native/WASM tests add mantle landing, headroom rejection, steep slide, save compatibility and mid-action restore; legacy flat and water regression retained. CI pending.

- [2d2fa61 CI 47976305460](https://github.com/jaksim0sec/sernbeld/actions/runs/47976305460): all six jobs PASS, including actual Chromium rendering/keyboard/touch/jump/save, x86_64 Android Activity/GLES/JNI input and save, ARM64 APK, and legacy slope/swim/water-boundary comparisons. Physical S22 remains NOT RUN; this does not approve original rig/material fidelity or full T2.
- Automatic mantle now uses actual sweep-contact alignment rather than low speed as a proxy. Saved mantle plan is checked against the immutable source face, reach, stance, approach and trajectory. Legacy oracle now exposes slide/action state, with direct steep descent and mantle entry/landing tests. The latter tests have not yet run at integration.

### T2 original character rig CPU core
- Read original compressed studio-v1 source, preserve the male and female 47-bone order, names, parents and 1/1428 model-space pivots. Build-time extraction produces a source-hash-tagged rig and Three-based independent pose/skin oracle; no copied binary asset or original edits.
- Shared C++ validates rig topology and computes parent-relative quaternion pose plus inverse-bind rest-point skinning with original 8-bit weights and local palette remapping in the extraction. Native/WASM test compares all bones and sampled original vertex weights for both bodies against original Three hierarchy math. Model-space only: actual 1.76m appearance normalization, full geometry/GPU buffers, clothing, face/hair, animation and IK presentation are not yet integrated.
- [a18d531 CI 47976805791](https://github.com/jaksim0sec/sernbeld/actions/runs/47976805791): native/WASM authority tests and browser smoke PASS, including mantle, steep descent, water replay and old save read. New direct legacy event test and rig checks pending.

### T2 integration correction: source-derived playable motion lab
- M2 requires an integrated original-content slice, not merely isolated parity tests. Prior rig/physics verification is useful but not sufficient; both previews previously exposed only V10 and a collision marker.
- [9abf1e4 CI 47977357125](https://github.com/jaksim0sec/sernbeld/actions/runs/47977357125): male/female original 47-bone CPU pose and 184/136 weighted skin samples PASS on Native/WASM; no GPU/appearance claim. [bffda92 CI 47977000265](https://github.com/jaksim0sec/sernbeld/actions/runs/47977000265): steep slide maximum .0245 mm; primitive mantle maximum .0099 mm, entry tick 8 and landing tick 76 exact.
- Source-derived lab exporter reads original pool/stair/ramp/wall/ledge definitions, produces GLB and matching SBSCENE4 data (planar patches, boxes, water, spawn, content hash). Bounded subset; curved rock/mesh, training dummy, production terrain and tall climb pending. Shared geometry and collision coordinates, not two hand-maintained maps. V10 remains available with separate saves.
- Both hosts expose a scene switch; browser and headless tests exercise generated lab. Android water remains base-color only; character marker remains until original clothed rig presentation. Physical S22 NOT RUN. CI pending.

- Next integration increment: Web lab loads the original Studio model with canonical shirt/trousers, full 47-bone hierarchy and original locomotion driver, consuming C++ state only. The original browser renderer is reused as a presentation adapter, not new motion authority. Explicitly no full mantle IK, native character rendering or shared GPU skinning claim. Android scene load threshold accommodates the smaller lab mesh and instrumentation now visits the original lab in the actual Activity after baseline smoke. No new model/appearance design or source asset edits. Pending CI.

### T2 native original character presentation
- Exporter executes the canonical Studio/garment binding and original motion driver offline; packs original LOD indices, geometry, coverage masks, 4/8-weight influences and 32-sample bone dual-quaternion palettes for idle/walk/run/swim/air/slide. Android GLES skinning consumes them from its actual Activity. Body linear skinning and garment dual-quaternion/linear blend are retained; native base-color approximation and sampled motion are not full shader/IK parity. No alternative authored skeleton or vertex-frame animation. Source assets unchanged.
- [d7475cb CI 47978358028](https://github.com/jaksim0sec/sernbeld/actions/runs/47978358028) verified authored lab Chromium render and ledge/pool traversal; [6d2775c CI 47978602471](https://github.com/jaksim0sec/sernbeld/actions/runs/47978602471) browser timed out at original character startup. Improve startup diagnostics to surface asset/module or initialization failures. New native exporter/build/render verification pending.

### T2 mesh collision integration
- Adopt inherited immutable preorder BVH query kernel in actual C++ authority, not just the isolated query trial. Scene v5 accepts bounded source-tagged triangle faces and builds a spatial index at load. Mesh centre support, height-clipped convex cylinder projection contacts, steep-face grade and swept overhead limits join the existing movement solver. Existing scene versions retained.
- Extend the source-derived lab with original mesh-only ledge and continuous profile geometry, using the same triangle vertices for rendering and collision. No substitute AABB for those objects. This is a static triangle subset, not full current WorldCollision parity: closed-volume interior recovery, connected-face sweep, mesh mantle/climb search, block-only descent and production rock/region lifecycle remain open. Headless actual mesh obstacle regression added. Pending CI.

### T2 original tall-wall traversal and integration repair
- Add explicit jump/grab intent (36 ticks), primitive-face latch (.30 s), validated sequential rise/side steps (.30 m / .46 s), jump boost (.45 m / .34 s and 8 SP), drain 6.5 SP/s, release on strong away input and crest through existing validated mantle. Source face, four real hold bounds, path, stamina and committed action are retained in SBSAVE5; older saves remain readable. Native/WASM test exercises a 6 m wall, mid-latch save and drop. No mesh climbing or IK parity claim.
- Fix SBSCENE5 terrain header handling and use shirt runtime manifest parts to package exact source bytes. [2c3169d CI 47979428247](https://github.com/jaksim0sec/sernbeld/actions/runs/47979428247) exported original native Studio and built APK; Web startup logged missing runtime.*.part, now addressed. Prior Android lab startup failure needs new actual emulator evidence; native character is not declared runtime verified. Static mesh and tall wall tests pending.

- Previous Android lab initialization failed in native GLB/scene opening; separate exact C++/cgltf stage error strings and ensure the previous Activity is destroyed before second session. The preceding mesh test failed because SBSCENE5 terrain was skipped, corrected in 8ccfdfc. SBSAVE2 migration test now compares retained old fields, not the new grab intent (which old saves cannot contain).

### T2 collision-aware shared camera
- Replace fixed overhead offsets in both preview hosts with the original neutral third-person framing (3.1 m boom, 1.43 m pivot, -0.4 pitch), bounded height smoothing, near-plane corner tests, immediate compression and damped recovery. Common read-only camera uses exact box/triangle rays and bounded terrain sampling; native and Web drag orbit drives presentation only. The fallback suppresses the world avatar instead of placing it between the camera and wall. Save restore resets camera history.
- Scope: neutral third-person camera with safe fallback; full first-person arms, traversal-specific camera handoff, camera effect/weapon framing, exact terrain triangle ray, production world and mesh traversal IK still pending. No authority state written by camera.

### T2 mesh traversal integration
SBSCENE6 adds explicit mesh traversal permission. Immutable mesh feature identities, actual same-source ray holds and walkable landing footprint checks are consumed by existing mantle/latch/climb state and save validation. Climbing follows the real face rather than an AABB proxy; this increment supports planar/coplanar face travel, not the complete legacy arbitrary rock transition/overhang planner. Actual authored mesh ledge and mesh-only tall-wall tests added. Previous complete CI [ee6e163](https://github.com/jaksim0sec/sernbeld/actions/runs/47980529459) PASS all six jobs, including camera, native clothed model, Chromium and Android emulator.

### T2 original production terrain slice
Export a bounded 200m grid-aligned tile from the actual starter terrain generator (original 2.5m grid, terrain edits, roads and source spawn), plus the original V10 GLB at its authored starter-town smithy plot and corresponding rotated authored collision profiles. Both hosts gain a selectable production terrain slice with independent save and approved clothed character. The finite diagnostic tile cannot silently run onto nonexistent terrain; original full region coordinates retained. This is not all 121 buildings/vegetation/NPCs/river systems or region streaming; V10 render assets are preserved verbatim inside the generated GLB. Source-generated exact terrain and state replay test added; pending CI.

### T2 traversal contact bridge
Mesh ledge alignment now offers bounded lateral candidates without relaxing the real landing footprint. Authority exposes read-only same-source contact positions, normals, weights and committed progress. Contact endpoints are derived from validated actions, not a host-side collision guess. A shared C++ two-link IK solve preserves segment lengths and clamps unreachable targets. Web consumes original palm IK and reach fitting plus shared limb solve for feet; Android JNI exposes the same read-only contact and solver bridge, native palette consumer follows. This is contact-driven traversal presentation, not exact legacy arbitrary-mesh hinge/pole/torso and mantle pose parity. Pending CI.

### T2 native contact-driven pose
SBAV2 keeps the original Studio LOD/garment GPU data and adds the original 47-bone parent map, inverse-bind-derived rest pivots, palm grip frames, ankle rest height and source-derived traversal base poses. Native reads the authority contact frame, adapts each hand/foot target in actor-local metres using the shared two-link solver, and composes corrections on all descendant body/garment palette entries (no vertex playback). Web and native reuse the mantle visual tuck curve; authority positions unchanged. Native hand/foot reach and pole solver are not the entire legacy hinge/torso/gesture system. Native traversal animation is still sampled for the base pose and corrected live for contacts. Runtime visual validation pending.

### T2 integration evidence and exit assessment
- [f7cee57 CI 47989500337](https://github.com/jaksim0sec/sernbeld/actions/runs/47989500337) and [e9810d1 CI 47989856778](https://github.com/jaksim0sec/sernbeld/actions/runs/47989856778): all six jobs PASS. Native/WASM mesh-wall latch/climb/crest, original off-centre mesh ledge mantle and landing, original starter heightfield spawn/walk/save, native 47-bone clothed GPU rig startup and ledge motion, shared camera, browser and Android emulator baseline, ARM64 APK, TRACE and asset preservation. Primitive mantle original-reference entry tick 8 and landing tick 76, maximum position error 0.009856 mm. Starter: 6561 original heights and 444 authored V10 collision triangles, 9,414,824-byte combined GLB. SBAV2 original four meshes and live contact palette data packaged (3,899,340 bytes).
- 345dca8 adds actual browser and Android live mantle-contact checks, followed by original starter-scene rendering and walking; not merely headless or build smoke. 89dd303 additionally executes original rock geometry, noise, transform and curved-profile authoring, and compares the starter route directly against the original Player for 120 ticks. [Latest gate](https://github.com/jaksim0sec/sernbeld/actions/runs/47990519783) pending at recording. No full arbitrary rock/overhang transition planner, closed-volume interior recovery, exact original native hinge/pole/torso/gait driver, or full town and region streaming claim. Production terrain scope is the actual bounded 200 m starter slice with V10 plot, not a replacement world. Physical S22 visual/performance NOT RUN; full production and S22 final gate are M7. T2 exit depends on actual integrated contact and original-reference evidence, not an inferred green build. Main unchanged.

### T2 closure / T3 entry
- [a87ce08 CI 47990753587](https://github.com/jaksim0sec/sernbeld/actions/runs/47990753587) all six jobs PASS, including actual Chromium and Android emulator mantle/contact rig and starter tile. Native 4 contacts, clamp error .019 m at sampled mantle frame. Original Player 120-tick terrain route maximum .0001078413 m. M1 and M2 scoped acceptance met; close T1/T2. Keep arbitrary curved/overhang transitions, full native motion fidelity and visual approval as follow-up refinements; physical S22 and production cutover remain M7. No full parity claim.
- T3 first implementation uses the production town authoring function on the selected original plots (not a new design). Headless geometry export suppresses raster paint generation; base-color/vertex-color approximation only, original V10 embedded unchanged. First four facilities remain separate from T2 diagnostic scene. Immutable authored targets (stable source identities) registered with read-only shared interaction validation; no trade/quest effects or substitute service transaction. Full NPC appearance/schedule/navigation, true interiors and full town resource lifecycle remain required. CI pending.
