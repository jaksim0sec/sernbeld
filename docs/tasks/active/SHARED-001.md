# SHARED-001 — Shared runtime integration

**[Engine roadmap A–F](#engine-roadmap)** governs implementation order. Earlier stage sequences are evidence only.

**Current checkpoint (2026-12-21, T4).** SBSCENE16 names diagnostic scenes explicitly. Building entities come from targets and initial equipment uses the training catalog. The rig test preserves the bounded spawn field. The drift guard tracks original definitions for reviewed presentation modules. Render ownership remains open. Option A makes product modules authoritative and freezes the original renderer. It requires a one-time audit and reduces routine porting. Option B retains the original as authority and requires ongoing manual ports and drift review. Android needs separate presentation work under either option. Nearby residents already update every frame for loaded views. Shadow refresh still uses 15 ticks despite the graphics settings. Authored first-person recoil has no active product combat path. [Original full evidence and decisions at 53527b4](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/tasks/active/SHARED-001.md) is historical evidence, not a queue of instructions. See [history index](../archive/SHARED-001-history.md). Previous IDs, approvals, test failures, deferred requirements and original logs remain traceable.

## Objective and current priority
Deliver the original main game through a maintainable offline shared runtime, not a collection of diagnostic scenes. Use actual region gameplay as the primary evaluation target; compare with original main (observed 302f6ea; pin the relevant revision per comparison). Shared C++ simulation is retained. Existing approved movement, source assets, rigs, game data and real user saves are protected. No branch merge, deployment change, M6 authorization or new combat design is implied by this document reset.

**Current change.** Edit `content/worlds/economy.json` to define items, recipes, resident plans and prices. Reuse an existing route when adding another output at an existing workshop. Keep item order stable within a save generation. The catalog test rebuilds the town economy and exercises a new output through trade, production and restore. Prototype saves SBSAVE1–4 are retired. Movement V1 remains unchanged.

**Runtime checkpoint.** All producers use `content/worlds/scene-header.mjs` and SBSCENE16. The header declares bounds, terrain, residents and integrated actors. Regenerate old fixtures. Content metadata versions describe asset layouts independently. Scheduler bindings, hours, need rates and shift weights live in the catalog. The native roster test runs 35 residents through 30 simulated minutes and a restore. The catalog test exercises a new workshop recipe in both native Ledger and the autonomous WASM Session.

**Presentation boundary.** Edit map, environment, material and equipment modules under `platform/web/render/`. The web packers consume modules and prepared content directly. They do not extract classes or functions from gameplay scripts. The legacy save importer still decodes original names. Rebuilding the original terrain, town and reference animations from scratch still requires their source import tools. These inputs are separate from packaging and the C++ simulation.

**Earlier evidence (T3):** Product region entry and portable region/equipped/lab packaging at af67574 passed the affected Web authority and lab CI ([49417521054](https://github.com/jaksim0sec/sernbeld/actions/runs/49417521054), [49417521058](https://github.com/jaksim0sec/sernbeld/actions/runs/49417521058)). Seven shared jobs passed; Android emulator APK build failed on Maven HTTP 429, not a demonstrated code regression. This change restores the original WorldMapPanel, HTML and styles in the product entry using actual region terrain, town geometry and authority player position, and arbitrary pin-to-minimap navigation; original diagnostic route remains separate. Waypoint discovery/fast travel and additional original map overlays are explicitly not implemented. Existing region offline browser test now exercises map opening, pin selection, closing and keyboard access; the affected CI subsequently passed at 29a7aa1. No change to C++ or save format.

**Current priority (owner direction supersedes feature queue):** Reduce the cost of developing and maintaining the original game through the shared runtime. Feature parity is an outcome and a way to prove the architecture, not a serial list of porting tasks. Do not start facility/inventory UI merely because it was the previous next item. Use real product workflows to establish where change amplification, duplicate ownership, diagnostic coupling or measured runtime/build cost actually exists. Retain working code and accepted contracts; avoid framework creation and mechanical file splitting.

**Evidence at 29a7aa1:** [Shared validation 49441229922](https://github.com/jaksim0sec/sernbeld/actions/runs/49441229922) passed all eight jobs (including Android emulator); [portable lab 49441229862](https://github.com/jaksim0sec/sernbeld/actions/runs/49441229862) passed. The preceding Android dependency failure is not the current run result. This verifies scoped map navigation, not owner acceptance or real-device quality. The shared workflow ran for 31m39s on the map change. On Dec 14, runs [49342740792](https://github.com/jaksim0sec/sernbeld/actions/runs/49342740792) and [49343747943](https://github.com/jaksim0sec/sernbeld/actions/runs/49343747943) overlapped for about 33 minutes. The workflow previously launched the complete job set on every push. First bounded process correction: coalesce superseded first-attempt automatic push runs; manual and rerun evidence remain independent, and every job and final exact-SHA gate remains intact. Execution verification of the concurrency policy is pending; canceled runs are NOT RUN/PARTIAL, never a pass.

**Architecture observations (source inspection, not measured performance):** The product entry calls startRegion in platform/web/preview.mjs, which still selects diagnostic scene, content and save profiles in the same runtime startup; platform/web/pack.mjs copies numerous diagnostic and historical scene variants. Session construction also contains fixture-specific initialization and unconditionally registers a diagnostic marker; Session::step coordinates locomotion, ledger/economy, source clock, entity position and provisional combat. Source NPC scheduling state and legacy/source paths span session.hpp, session.cpp and session_save.cpp. These are concrete coupling boundaries, not proof of a CPU bottleneck or grounds to delete saved identities. Preserve all real saves, diagnostic evidence and existing approved behavior.

**Product/diagnostic boundary change (2026-12-15):** The fixed region profile now enters the shared runtime directly; diagnostic selection, legacy content/save-key routing and scene-switch UI live in diagnostic-entry.mjs. No duplicate gameplay loop. The product single HTML can be produced from a separate product-only staging directory without copying diagnostic scene variants or their entry module; original full preview and portable lab/equipped artifacts remain. The existing real offline region gate now builds from this product-only package and checks absence of diagnostic members. Profile equivalence was checked against the previous selector for 19 inputs (including all named modes, null/unknown and aliases); browser/asset build verification is pending. This separates packaging from historical fixture copies, not from required original region asset generation. No C++/save/motion change or measured runtime speedup.

**Verification of product boundary at c880a44:** [shared 49453309686](https://github.com/jaksim0sec/sernbeld/actions/runs/49453309686): authority/product offline browser, parity, collision, trace, Android native and kit jobs passed (7/8); Android emulator APK failed resolving Maven dependencies with HTTP 429. [Portable lab 49453309714](https://github.com/jaksim0sec/sernbeld/actions/runs/49453309714) passed. Full Android emulator and real-device quality remain open.

**State ownership/host boundary change:** Locomotion owns precise movement and current stamina; registry coordinates are a rounded identity/revision projection. Construction, tick publication and save admission now use the same position_mm projection. Presentation no longer writes registry coordinates into the snapshot only to overwrite them with the precise root. Session owns the authoritative tick; the shared C ABI exposes sb_command_tick separately from the 13-double render snapshot. Web and JNI obtain current command tick without building/reading a full snapshot, including after restore; explicit actor/tick checks remain in each authority command. Ledger remains the item/currency/transaction owner and PlayerVitals the other resources/derived limits owner. No tick order, save format, collision, movement algorithm or rules changed. Added checks to existing native/WASM authority and WASM host tests, including stale commands, detached snapshots, restore and close. Host mock boundary checks passed; full builds/CI pending. This removes unnecessary snapshot construction per command (Web previously copied two state arrays per movement step, now one), not a measured frame-time improvement.

**Command-clock verification at 8469e6e:** [49458961176](https://github.com/jaksim0sec/sernbeld/actions/runs/49458961176) passed seven jobs including Android emulator and native; authority stopped at the newly added host call-count assertion (1 != 2). Emscripten self-replacing export wrappers are the likely cause; use a separate forwarding proxy that observes every call without changing actual module exports. Do not weaken the assertion. Portable lab [49458961254](https://github.com/jaksim0sec/sernbeld/actions/runs/49458961254) passed. Product browser evidence for this revision was not reached.

**Economy read/admission boundary:** Web's 200ms closed-panel refresh and Android's 200ms gather-marker refresh previously serialized the entire economy, including NPC availability, quotes, knowledge, job and lot data. Both now use a narrow shared read-only gather projection (revision, nearby node, nodes) using the same node writer as full economy. Gather commands obtain fresh revision from that view; open inventory/transaction inspection still uses full view. No persistent caches, duplicate ledgers, save format or scheduling changes. Session::trade_reachable centralizes the existing transaction's spatial/producer-work/active-job rule for both command admission and offer availability; primary vendor/worker checks are reused for their offer rows. Comparison tests check narrow/full view parity, read-only saves, depletion, restore and actual worker/vendor offers. Original main's item runtime owns transactions/reservations and NPC scheduler owns decisions; the shared ledger/source scheduler remain distinct, with no speculative merge or rewrites. Native/WASM and browser/Android verification pending; no measured frame-time claim.

**Engine-wide normalization (owner direction, supersedes domain-specific next):** The target is a stable, maintainable shared engine that preserves the original product, not completion or optimization of NPC/economy or any individual subsystem. Reassess the whole engine after each meaningful change: lifecycle/startup/teardown, simulation ownership and update ordering, platform transport/presentation, asset and memory lifetimes, persistence, build and verification. Compare evidence, affected scope, risk and avoided future work; select a shared cause rather than extending the previous domain. Prioritize reproducible regressions and unnecessary cross-cutting copies/paths; retain required validation and atomicity. No mandatory subsystem checklist, speculative new framework, mechanical extraction or performance threshold without measurements.

**Persistence boundary change:** sb_restore previously copied the entire live Session (including Scene, terrain, registry, ledger, movement and caches), then Session::restore copied Scene and built its own independently validated candidate. The outer copy existed to enforce the host's tick/revision limits before committing. Move those caller-specified limits inside the existing atomic restore: reject out-of-range headers before Scene allocation and verify the migrated candidate before its sole commit. Core default retains 64-bit ranges; host retains tick < UINT32_MAX and revision <= UINT32_MAX. Camera/buffer reset still follows success only. This removes one full Session copy per host restore, not the necessary transactional candidate or canonical validation; no save bytes, movement, migration or rules changed. Existing native/WASM and host tests extended for bounded success, failed admission preserving exact bytes, legacy large tick and host boundary. Source inspection: a 1025x1025 int32 terrain alone is 4,202,500 bytes of avoided element copying on a full-grid scene. Actual latency and peak RSS not measured. Previous economy/clock CI [49464621540](https://github.com/jaksim0sec/sernbeld/actions/runs/49464621540) remains the prior checkpoint; exact new SHA validation required.

**Engine architecture reset (owner direction):** Existing task records supply implementation evidence and accepted contracts, not the implementation sequence. The concrete target and dependency-based implementation plan now live in [DEVELOPMENT_BASE §3.1.1](../../core/DEVELOPMENT_BASE.md#311-공용-엔진-정상화-현재-구현과-목표-경계-2026-12-15). Source tree at 710d087: authority game code 49 files, platform Web 22, Android 25, content generators 15, shared-runtime tests 47 (counts are source inventory, not complexity or performance metrics). The same game core already exists; product integration and content preparation still have important diagnostic dependencies.

**First implementation:** Extract the existing command/read/save host as CMake object target sernbeld_runtime linked to sernbeld_authority. WASM and Android use that single build target while keeping existing exported symbols and artifact names. SERNBELD_BUILD_TESTS=OFF excludes verification executable targets; Gradle uses it for APK compilation. Existing CI's native authority step also runs a direct native host ABI exercise with the same fixture assets (open/step/stale rejection/restore/invalid reopen/close). No gameplay or save-format change. Previous [710d087 CI](https://github.com/jaksim0sec/sernbeld/actions/runs/49465218671) observed all seven non-authority jobs passed, host/economy and offline full-region steps passed, remaining diagnostic browser steps still running. New exact-SHA validation required. Previous prepared lifecycle work ea709f7 is an independent candidate, not silently adopted or claimed integrated.

**Next:** [A — independent product region generation](#engine-roadmap). See the live JSON pointer.


## T1 — Executable shared foundation and authority slice (M1)
Scoped COMPLETE, historical CI [47990753587](https://github.com/jaksim0sec/sernbeld/actions/runs/47990753587). C++ headless authority, stable identity, commands, RNG, persistence and host bindings exist. No blanket production or performance claim.

## T2 — Authoritative traversal and original character (M2)
Owner accepted Web V1 at 5caad57; accepted bounded polish at 86c9093 by numerical preservation, not fresh visual review. Preserve approved collision, ordinary climbing, stair smoothing and original rig. Original WorldCollision comparison 1,080,000 queries and 13 independent regressions passed at historical scope; dense scheduler and rotated controls subsequently verified. Known residuals: complex boulder pull-up translation, inherited curved-surface continuity, female rock-0 wrist reach 0.047391865 m vs 0.03 m at historical checkpoint; do not silently waive or claim current failure without reproduction. Whole T2 / physical device / complete pose and camera parity not declared complete. See [V1 approval](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/tasks/active/SHARED-001.md#t2--user-acceptance-of-traversal-version-1-2026-12-09), [prior verified checkpoint](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/tasks/active/SHARED-001.md#t2-verified-checkpoint--2026-12-09) and [motion contract](../../contracts/MOTION_INTERACTION.md). Review only the relevant evidence when modifying the affected behavior.

### T2 user-reported regression acceptance — 2026-12-09

Preserve the five owner-defined observable requirements: camera-relative movement (including rotations and recentering), collision clearance and no tunneling, correct automatic latch/climb/mantle and jump distinction, original auto-camera follow/override, continuous stair camera and rendered body without changing authority position. Compare to pinned original main and real host behavior; previous isolated tests alone do not prove these. The [original requirements and dated evidence](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/tasks/active/SHARED-001.md#t2-user-reported-regression-acceptance--2026-12-09) are retained in full; its old OPEN/PARTIAL labels are historical rather than current tasks.

Owner-confirmed layer sequencing: protect collision, traversal, swimming and original input semantics; one camera owner consumes the relevant gameplay state/world queries, with local view state outside authoritative simulation/save. Do not create duplicate combat/movement cameras or invent a new framework. Preserve cross-mode, manual override, interpolation, step/floor clamp, source pose and IK contracts. Verify affected transitions as the relevant gameplay is integrated.

## T3 — Starter town, facilities, residents and interaction (M3)
Scoped COMPLETE at [48004170395](https://github.com/jaksim0sec/sernbeld/actions/runs/48004170395); original facilities, named residents, interior and chunk lifetime verified at the historical scope. Subsequent outer grid/road/terrain integration exists. Full region on Android, production-equivalent map/UI, complete facility service and actual device quality remain open. Do not re-open the completed scoped slice merely because a later product gap exists.

## T4 — Living economy vertical slice (M4)
Scoped COMPLETE at [48046278692](https://github.com/jaksim0sec/sernbeld/actions/runs/48046278692): gather/trade/production, farm/cook and herb/carrier chains, identification mastery, dialogue, deterministic persistence. Later source ledger, market, NPC scheduler and acquisition imports are in the current code; full roster/occupation/action/social/knowledge/request integration, exact remaining source receipts and balance remain open (historical T5.1/T5.7 allocations below). Distinguish those gaps from the verified slice.

## T5 — Combat vertical slice (M5)
**PAUSED for design reset, NOT COMPLETE.** Preserve the earlier T5.1–T5.7 addresses and technical evidence; none is a current instruction to extend provisional rules. T5.1 contains both reusable economy/persistence work and provisional skill logic; T5.2 contact/pose; T5.3 host presentation; T5.4 input/aim; T5.5 reactions; T5.6 presentation; T5.7 real world/remaining source integration. The historical full definitions and unresolved gates are in [Original full evidence and decisions at 53527b4](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/tasks/active/SHARED-001.md). Separate required non-combat integration from provisional combat. No further design-specific parity tuning, extra isolated scene or fixture-save migration solely for the old experimental rules without revalidating its necessity. Existing tests remain intact; changes to approved mandatory gates require evidence/explicit authorization. Real user save compatibility and fixture compatibility are distinct; no migration removal is authorized here.

Observed at 53527b4: actual shared region includes one original encounter, real gathering income, smith purchase/equip and save lineage. Native scenario previously exercised gathering, sale, purchase, equip and reload; integrated Web single-region HTML passed its scoped offline gate in [49343747943](https://github.com/jaksim0sec/sernbeld/actions/runs/49343747943), eight CI jobs completed successfully. [Region artifact](https://github.com/jaksim0sec/sernbeld/actions/runs/49343747943/artifacts/16785573312). This does not approve combat gameplay or establish full original product parity. Prior 372a411 owner rejection (missing player weapon) is preserved as failure; later equipment and controls are not retroactive approval. Android full region and real-device evaluation remain open.

## Verification and blockers
- Use [validation policy](../../validation/VALIDATION_POLICY.md); current scoped tests and historical failed gates are evidence, not permanent tasks for each unrelated change.
- Preserve original assets, approved behavior, and real product data. Check the actual delivered build for user-visible acceptance. Source/host differences and runtime profiling must be measured, not inferred from file size or green CI.
- Before an important dependency/priority decision, compare the next action to the actual game outcome. If the next work only improves a fixture, explain the product dependency or defer it; do not block independent integration.
- Current live next is the task JSON pointer. Historical details must not override this checkpoint or the owner's latest direction.


## Engine roadmap

2026-12-15 · jaksim0sec/sernbeld · sernbeld_main @ 4d8ed252a6fb3fc374a1a3e34c59556d4efb03e1 · 현행 실행 순서

**종착점** — 제작자가 원본 정의 한 곳에서 기존 유형의 콘텐츠를 바꾸면, 같은 월드와 게임 규칙으로 Web 단일 HTML과 Android에서 플레이하고 저장 후 이어 할 수 있다. 새 규칙은 해당 규칙 소유자에게 한 번 구현한다. 이 조건을 실제 변경으로 입증하면 엔진 정상화 작업을 종료한다. 원본 전체 이식과 배포는 별개의 판단이다.

### 다음 모델이 처음 읽을 부분

1. 최신 사용자 지시와 적용되는 AGENTS.md를 확인한다. 실제 작업 트리, 원격 HEAD, SHARED-001 현행 체크포인트, DEVELOPMENT_BASE §3.1.1, 해당 코드와 실패한 검증만 우선 본다. 이 문서의 SHA는 조사 기준이다. 되돌릴 버전이 아니다.
2. 아래 A~F는 결과의 의존 순서다. 작업 ID를 새로 만들지 않는다. 최신 코드에서 이미 충족된 조건은 건너뛴다. 과거 next, 미완료 테스트 목록, 최근 수정한 파일로 우선순위를 정하지 않는다.
3. **첫 미충족 조건을 실제로 깨뜨리는 입력 하나를 잡는다.** 이번 변경으로 어느 소비자가 어느 생산자에 더 이상 의존하지 않게 되는지 한 문장으로 말할 수 있어야 한다. 기능 연결이라면 사용자가 새로 할 수 있는 행동으로 답한다.
4. 구현 권한이 있는 경우 같은 작업에서 원인 수정, 실제 소비자 연결, 영향 검증까지 한다. 분석·테스트 작성·문서 갱신만으로 단계를 끝내지 않는다. 계획 요청은 구현이나 푸시 승인이 아니다.
5. 첫 유의미한 사용자 평가 시점에 실행물과 조작법을 제공한다. 독립 작업은 계속한다. 중대한 규칙 변경, 원본 삭제, 저장 비호환, 브랜치 병합·배포, 전투 기획 재개, M6/M7 착수는 별도 결정이다.

### 왜 이 순서인가

현재 CMake의 sernbeld_runtime은 preview_host.cpp와 sernbeld_authority를 묶는다. 테스트 OFF 구성이 있고 Web 제품 진입과 진단 선택도 일부 분리됐다. 명령 tick, 이동 좌표 투영, 수집 조회, 복원 후보 검증도 이미 개선된 부분이 있다. 이 이름들을 바꾸거나 같은 경계를 재구현하지 않는다.

남은 핵심 문제는 제품을 만드는 순서와 규칙을 바꾸는 위치다. 현재 원본 지역과 실험 장면이 먼저 만들어지고 Web 포장 중 제품 지역이 완성된다. Android는 별도 자산 경로를 사용한다. 도메인 안에서는 같은 제작법 매핑이 거래와 저장 양쪽에 있다. 이 상태에서 NPC·지형·UI를 차례로 늘리면 각 플랫폼과 저장 경로의 예외도 함께 늘어난다.

| 순서 | 끝났을 때 가능한 일 | 다음 단계가 필요한 이유 |
|---|---|---|
| A | Web 포장 전 제품 지역을 독립 생성 | 양쪽이 읽을 동일한 입력 확보 |
| B | Web과 Android에서 같은 지역을 열고 이동 | 실제 두 소비자 사이의 정책 차이 발견 |
| C | 같은 명령과 저장으로 같은 상태 전개 | 기능을 한 번 구현할 기반 확보 |
| D | 기존 유형의 제작 콘텐츠를 한 곳에서 변경 | 게임 규칙과 저장의 결합 제거 입증 |
| E | 다른 종류의 콘텐츠도 독립적으로 변경 | 특정 레시피만 통과하도록 만든 구조 배제 |
| F | 일반 기능 개발로 복귀 | 엔진 정리의 무한 반복 종료 |

### A. 제품 월드를 Web 포장에서 꺼낸다

**첫 변경 범위** — 원본 지역과 배우·리그 데이터를 만드는 경로만 다룬다. Android 렌더러, 전체 Session 개편, 지도 UI 재작성은 제외한다.

- 현재 경로를 확인한다. content/worlds/prepare-starter.mjs가 outer-scene을 기록한다. prepare-encounter-presentation.mjs가 live 장면을 만든다. compose-region.mjs는 해당 장면의 SBENCOUNTER1 이후를 잘라 붙인다. platform/web/pack.mjs에서 composeRegion을 호출한다.
- 먼저 기존 출력의 scene.txt, scene.json, identity, regionIdentity, 스폰, 기존 저장 열기 결과를 고정한다. 원본 입력과 생성기 버전을 같게 둔다. 비교용 기존 산출물은 새 생성기의 입력으로 쓰지 않는다.
- 실험 장면 **직렬화 전** 원본 배우·리그 데이터를 만드는 함수를 찾는다. 제품과 진단이 같은 생산자를 호출하게 한다. 실험용 스폰, 지급 장비, 검사장, 진단 UI는 진단 조립 단계에 둔다. 기존 포맷의 조상 ID가 필요하면 같은 원본으로 계산한다. 상수 복사나 검사 생략은 금지한다.
- content/worlds에서 제품 지역과 필요한 표현 자산을 완결한다. 기존 메타데이터에 필요한 식별 정보가 있으면 재사용한다. Web은 이를 읽고 포장한다. Android도 읽을 수 있게 브라우저 코드나 Web 빌드 디렉터리에 의존하지 않게 한다.
- 깨끗한 별도 출력 디렉터리에서 진단 장면을 생성하지 않고 제품을 만든다. 이전 빌드 캐시에 의한 거짓 성공을 막는다. 진단 빌드도 동일 생산자에서 기존 결과를 유지하는지 확인한다.

**통과** — 제품 생성 도중 encounter-pose-live/scene.*를 열지 않는다. 동일 입력에서 기존 월드 바이트·식별자·저장 호환을 유지하고 제품 단일 HTML에서 이동·지도·복원이 된다. 차이가 있으면 첫 차이의 생산자를 확인한다. 새 버전 번호나 저장 키로 불일치를 숨기지 않는다.

**막히면** — 원본 모델 변환과 실험 장면 기록이 한 함수에 섞인 경우 그 함수의 데이터 반환과 파일 쓰기만 먼저 나눈다. 실험용 파일을 다른 이름으로 복제하거나 기존 생성기를 전부 다시 쓰지 않는다.

### B. 같은 지역을 두 플랫폼의 기본 제품 경로로 연다

1. Web의 game-entry.mjs → startRegion → openAuthority와 Android의 Gradle assets → 실제 Activity 로딩 → preview_jni.cpp → sb_open을 따라간다. 파일이 APK 안에 있는지와 실제로 열린 파일을 구분한다.
2. Android 제품 빌드가 A의 지역을 소비하게 한다. Gradle에서 전체 authority-content를 무조건 싣는 경로와 진단용 선택을 분리한다. 기존 smoke 경로는 보존한다. 지형·충돌·캐릭터·마을 표시 중 실제 제품 실행을 막는 누락만 먼저 연결한다.
3. 같은 seed와 초기 상태로 두 제품을 열어 실제 로드한 월드 ID, 시뮬레이션 입력 해시, 스폰과 첫 이동 결과를 대조한다. 플랫폼용 텍스처 포맷은 달라도 된다. 카메라만 움직이는 장면을 이동 성공으로 세지 않는다.

**통과** — 오프라인 HTML과 APK에서 원본 캐릭터로 같은 지역의 같은 랜드마크에 접근하고 장애물에 막히며, 종료 후 다시 열 수 있다. 에뮬레이터와 S22 실기기 결과를 구분한다. 첫 플레이 가능 시점에 조작법·알려진 차이와 함께 제공한다. Android 다운로더 장애는 미실행으로 남기고 Native와 Web에서 C의 독립 부분을 진행한다.

### C. 명령이 들어와 저장되고 다시 실행되는 경로를 하나로 맞춘다

**대표 흐름** — 이동 → 채집 가능 범위 진입 → 채집 → 저장 → 새 세션 복원 → 같은 대상 재조회 → 다음 명령. 현재 제품 UI에 입력이 없다면 기존 명령에 닿는 최소 조작만 연결한다.

| 소유자 | 책임과 금지선 |
|---|---|
| 원본 월드 정의 | 지형·정적 배치·규칙 참조를 제공한다. 세션별 가변 캐시와 저장 상태를 공유하지 않는다. |
| Session | tick, 명령 순서, 시스템 호출과 결과 공개 시점을 소유한다. 개별 직업별 정책은 해당 규칙이 판단한다. |
| Locomotion / PlayerVitals | 정밀 위치·현재 스태미나와 나머지 생존 자원·파생 한도의 기존 경계를 보존한다. 레지스트리 좌표는 투영값이다. |
| Ledger / NPC 스케줄러 | 거래·재화·소유·예약 변경과 행동 선택을 각각 담당한다. 스케줄러가 잔액을 직접 갱신하지 않는다. |
| 저장 | 버전 해석·마이그레이션·후보 검증·원자적 교체를 담당한다. 현재 규칙은 소유자에게 조회한다. 과거 버전 매핑은 보존한다. |
| Web / Android | 입력 장치, 파일 I/O, 렌더링, 오디오, 자원 해제를 담당한다. 플랫폼이 거래 가능 여부나 다음 tick을 별도로 결정하지 않는다. |

- 기존 sb_command_tick과 명령 검사를 유지한다. 프레임 지연·일시정지·재개에 같은 입력이 다르게 소비되는 지점을 먼저 재현한다. 차이가 있는 정책만 공용화한다. 두 렌더 루프를 무조건 합치지 않는다.
- 같은 명령열에서 tick, 위치 투영, 수량, revision, 대상 상태를 비교한다. 서로 다른 기기의 벽시계·화면 픽셀·로컬 경로까지 같도록 강요하지 않는다.
- 오래된 명령, 중복 채집, 손상된 저장, 허용 범위를 벗어난 복원을 거부하고 직전 상태가 유지되는지 본다. 성공한 복원만 카메라·버퍼를 갱신한다. 닫기 → 재열기에서 이전 세션 참조가 남지 않아야 한다.
- Scene 공유나 캐시 이동은 실제 수명 충돌·중복 복제 근거가 있을 때만 한다. 복원용 독립 후보를 제거하지 않는다.

**통과** — Native/WASM과 실제 두 호스트에서 대표 흐름의 같은 시점에 같은 게임 결과가 나온다. 저장 전후 다음 명령도 일치한다. 실패하면 최초로 달라진 입력·tick·상태에서 멈춰 그 소유자만 수정한다.

### D. 제작법 한 건으로 규칙 소유권을 바로잡는다

**목표** — 이미 지원하는 단일 재료 생산 방식에서 다른 재료·결과 조합을 추가해도 실행, 거래 기록 검증, 현재 저장 복원이 같은 정의를 참조한다. 새 직업 AI나 요리 시스템을 만들지 않는다.

1. game/items/ledger.cpp의 source_recipe, game/persistence/session_save.cpp의 source_local_recipe와 source_local_place, game/application/session.cpp의 작업 선택, game/world/fixture.cpp의 허용 조건을 따라간다. 각 분기를 현행 규칙·원본 저장 번역·진단 제약으로 분류한다. 특정 ID 검사라도 기존 저장의 위조 방지에 필요하면 유지한다.
2. 원본 제작 데이터에서 안정적인 ID, 생산물, 필요 재료, 작업장과 행동 유형의 관계를 찾는다. 기존 정의를 생성 입력으로 쓴다. 같은 사실을 새 JSON에 손으로 한 번 더 쓰지 않는다. 숫자 슬롯을 바꾸거나 결과물 하나에 제작법이 항상 하나라고 새로 가정하지 않는다.
3. 현재 제작법 조회를 한 곳에 둔다. 스케줄러가 작업을 고르고 Ledger가 예약·소비·생산을 검증하며 저장이 같은 관계를 확인하게 한다. 구버전 숫자 변환은 버전별 읽기 경계에 남긴다. 과거에 유효했던 기록을 현행 밸런스만으로 거부하지 않는다.
4. 기존 제작법으로 정상 생산, 재료 부족, 작업 중 저장·재개, 중복 완료 방지, 잘못된 제작자·장소 조합 거부를 확인한다. 기존 원본 저장과 현행 저장을 모두 사용한다.
5. 그 다음 별도 임시 변경으로 기존 유형의 미사용 조합을 추가한다. 실제 제품 월드의 NPC가 선택하고 재료를 소비해 생산하며 결과가 재조회·복원되는지 확인한다. 강제 완료 호출만 성공하면 부분 통과다. 시험 콘텐츠는 기본 월드에 남기지 않는다.

**통과** — 구조 변경을 끝낸 뒤 수행한 두 번째 콘텐츠 변경에서 C++ 규칙, 저장 파서, Web 및 Android 게임 로직 수정이 각각 0건이다. 생성물과 테스트 변경은 따로 센다. 실패하면 해당 조합을 막은 분기만 조사한다. 새 연산이 필요한 조합은 이 시험의 대상이 아니다.

### E. 독립적인 두 번째 변경과 원본 재사용

**월드 변경** — 이미 지원하는 정적 충돌 건물 한 채의 배치를 임시로 이동한다. 원본 배치 → 월드 생성 → 시각 모델과 충돌 → 두 제품에서 접근 순으로 확인한다. 기존 위치의 보이지 않는 벽과 새 위치의 관통을 모두 검사한다. 기존 지도에 표시되는 건물이면 지도도 대조한다. 월드 변경으로 identity가 바뀌는 경우 정상적인 버전 정책을 적용한다. A의 동일 입력 검증과 구분한다.

**통과** — 배치 원본만 바꿨을 때 양쪽 표현과 충돌이 함께 갱신된다. 플랫폼별 좌표 보정 상수, 건물별 C++ 예외가 추가되지 않는다. 첫 사례와 다른 경로에서도 변경 비용이 줄었는지 실제 diff로 제시한다.

**원본 Web 재사용** — platform/web/pack.mjs가 지도 클래스명과 다음 함수명 사이 문자열을 잘라내므로 원본 수정이 포장을 깨뜨릴 수 있다. 지도 변경을 막거나 제품 독립 빌드에 영향을 주는 경우 원본 모듈의 명시적 export 또는 기존 생성기의 명시적 산출물로 교체한다. 기존 지도 열기·핀·닫기·키보드·오프라인 동작을 보존한다. Android에 DOM 구현을 이식하거나 HUD 전체를 재설계하지 않는다.

### F. 엔진 정상화 종료와 이후 개발

A~E에 대한 실행물·커밋·미확인 항목을 기존 체크포인트에서 한 번에 확인할 수 있게 한다. 정상화 종료는 아래 네 가지가 충족될 때 제안한다.

- 제품 입력을 진단 장면 없이 만들 수 있고 실제 양쪽 제품이 같은 월드를 읽는다.
- 실제 입력 → 게임 상태 → 저장 → 복원 → 다음 행동이 일치한다. 이동 V1, 원본 자산·리그·기존 저장과 필수 검증을 보존한다.
- 제작법과 건물 배치 두 변경의 후속 diff로 이중 구현 감소를 확인했다.
- 남은 기능과 실기기 미검증 범위를 공개했다. 사용자 체감과 실제 기기 품질은 해당 증거 전까지 미승인이다.

이후 원본 대조에서 빠진 **플레이 흐름** 단위로 복귀한다. 예컨대 채집한 재료를 시설에서 사용하고 결과를 인벤토리에서 확인하는 흐름이 끊긴다면 그 첫 단절을 고친다. 다음으로 NPC 일정·거래·대화·지식이 연결되는 생활 흐름, 지역 이동·복귀와 지도·저장 흐름을 실제 누락에 따라 선택한다. 기존 기능은 다시 만들지 않는다. 전투 기획과 배포는 별도 승인까지 보류한다.

#### 이중 개발을 끝내는 운영 원칙

| 상황 | 수정할 곳 | 하지 않을 일 |
|---|---|---|
| 기존 콘텐츠 값 변경 | 합의한 원본 정의와 생성기 입력 | JS와 C++에 같은 값을 수동 복사 |
| 이미 이관된 게임 규칙의 오류 | 공용 규칙 소유자와 회귀 사례 | Web·JNI에서 결과를 사후 보정 |
| 아직 이관되지 않은 JS 규칙 | 원본 동작을 고정하고 실제 소비 경로에서 한 구현을 선택 | 모든 JS를 일괄 번역하거나 새 VM부터 도입 |
| 원본과 의도적으로 다른 기획 | 사용자 결정 후 비교 기준과 해당 규칙 갱신 | 기존 테스트를 임의로 완화하거나 원본을 몰래 수정 |
| 독립적인 표현 변경 | 해당 플랫폼의 표현 코드 | 공용 상태·저장 포맷에 UI 사정을 추가 |

main은 비교 기준이며 원본 자산과 규칙의 출처를 구분한다. 원본 비교 SHA를 고정하고, 바뀐 main을 무조건 따라가지 않는다. 원본 운영판에도 수정이 필요하면 별도 범위로 명시한다. 이 로드맵으로 main 수정이나 기존 JS 삭제를 승인하지 않는다.

### 모델이 잘못된 목표를 좇을 때의 중단 규칙

| 징후 | 바로 할 행동 |
|---|---|
| 파일명에 preview가 남았으니 전부 개명하려 함 | 제품이 실제로 읽는 입력과 호출 경로를 확인한다. 이름만 바뀌면 중단한다. |
| 조그만 중복 하나를 지우고 전체 단계 완료 선언 | 임시 후속 변경을 직접 적용해 남은 수동 수정 위치를 센다. |
| 진단에서만 통과 | 제품 진입점에서 동일 기능을 호출한다. 진단 장면을 제품 기본값으로 바꾸지 않는다. |
| 매번 다음 NPC나 레시피 예외가 필요함 | 새 예외를 멈추고 기존 정의의 어떤 정보가 소비자까지 전달되지 않는지 찾는다. |
| 범용 ECS·이벤트 버스·스크립트 VM부터 설계 | 현재 두 소비자가 같은 이유로 막힌 구체 사례와 더 작은 해결책을 먼저 대조한다. |
| 같은 실패를 코드나 가설 변화 없이 재시도 | 첫 실패의 입력과 출력을 보존하고 환경·검증기·제품 원인을 분리한다. |
| 이전 CI의 오류를 현재 장애로 간주 | 현재 SHA와 실패 단계를 확인한다. 외부 장애는 미실행으로 표기한다. |
| 리팩터링 중 동작·저장 결과가 달라짐 | 다음 범위로 확장하지 않는다. 첫 차이를 좁히고 자기 변경만 분리해 원래 계약을 복구한다. |
| 새 문서나 점수표만 늘어남 | 기존 SHARED-001의 현재 내용만 교체한다. 과거 로그는 링크로 남긴다. |

#### 검증과 인계

- 실제 저장소 정책과 최신 워크플로가 우선이다. 영향 경로를 빠르게 확인한 뒤 필요한 최종 검증을 보존한다. 아래 명령은 기존 빌드 입력 및 브라우저 의존성 준비 후 사용하는 진입점이다. 단독으로 전체 통과를 뜻하지 않는다.
- 빌드 경계는 cmake -S . -B build/runtime -DCMAKE_BUILD_TYPE=Release -DSERNBELD_BUILD_TESTS=OFF 후 cmake --build build/runtime --target sernbeld_runtime --parallel 로 확인한다. 제품 실행 증거는 별도다.
- Web은 node platform/web/pack-single-region.mjs --product-only 후 node tests/shared-runtime/region-single-html.mjs --product-only 를 기존 CI의 SB_BROWSER_PREFIX 환경에서 실행한다. Native는 authority_host_native가 실제 제품 입력까지 여는지 확인한다. 기존 fixture 실행만으로 대체하지 않는다.
- Android는 NDK 컴파일, APK 설치·실행, 실제 지역 진입, 실기기 체감 결과를 분리한다. 필수 CI는 최종 SHA에서 확인한다. 취소·미실행·부분 성공을 통과로 기록하지 않는다.
- 후속 변경 비용은 구조 개편 diff와 분리해 원본 입력 / 공용 규칙 / 저장 / Web / Android / 생성물·시험별로 적는다. 파일 수를 줄이기 위해 한 파일에 책임을 몰아넣지 않는다.
- 인계는 아래 다섯 줄이면 된다. 기존 필수 기록 형식은 유지한다.

> 기준 SHA와 현재 결과 조건
> 실제 제품에서 전보다 가능해진 행동
> 사라진 중복 또는 의존과 남은 수동 변경 위치
> 검증한 실행물과 실패·미실행·사용자 확인 범위
> 다음 첫 미충족 조건과 그 증거가 있는 코드 위치

#### 근거 위치

[조사 기준 트리](https://github.com/jaksim0sec/sernbeld/tree/4d8ed252a6fb3fc374a1a3e34c59556d4efb03e1) · [공용 개발 기반](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/docs/core/DEVELOPMENT_BASE.md) · [현행 체크포인트](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/docs/tasks/active/SHARED-001.md) · [지역 조합](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/content/worlds/compose-region.mjs) · [Web 포장](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/platform/web/pack.mjs) · [Ledger](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/game/items/ledger.cpp#L209) · [저장](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/game/persistence/session_save.cpp#L188) · [검증 워크플로](https://github.com/jaksim0sec/sernbeld/blob/4d8ed25/.github/workflows/sernbeld-shared-validation.yml)

이 문서는 소스 검토를 바탕으로 등록한 실행 순서다. A~F의 검증 결과나 구현 완료 기록이 아니다.

### Product combat checkpoint · 2026-12-22

`game/action/arena.*` is the portable combat authority: any number of combatants, autonomous opponents, projectiles, delayed areas and exact snapshots. It links into `sernbeld_authority`; `game/sparring/duel.cpp` is only its WebAssembly binding. Rules follow SKILL-001, stat-system-design §9 and CONTROL-001, then the original resolver, encounter and lab-combatant behavior. The frozen `game/combat` encounter and the skeleton roster are unused.

- **World.** Two original human opponents (`labOpponents`) hold the original `southwest-outskirts` site. Placement lives in `platform/web/sparring/encounters.mjs`. A defeated opponent returns on a later game day while the player is away. Opponents move through `world/walker.hpp` (see Ground), projectiles use `sb_scene_ray`. A defeated player fades and returns to the spawn through `sb_respawn`.
- **Practice.** The menu lends each training weapon and starts one opponent that uses that weapon's basic attack and techniques in order.
- **Timing.** Damage follows the authored effect timeline: bolts and arrows travel, the volley lands 0.78 s after release, bloom 0.22 s. Basic attacks cost no MP or SP.
- **Contact freeze.** A contact stops the struck body, and the attacker of a direct strike, for the authored `c.stop` time scaled by mana (0.13 s at most). Other bodies and projectiles continue.
- **Momentum.** The AP bonus `1+K/400` and decay of 8/s at willpower 10 follow stat-system-design §5. This task fixes its open values: a dodge begun within 0.16 s before a contact that would have struck its starting place gives 50, once per dodge; decay starts after 6 s; hit, heavy, blast and fatal remove 10, 25, 50 and 100. The attack button warms with momentum.
- **Sound.** `platform/web/render/combat-audio.mjs` synthesizes swings, contacts, falls and perfect dodges. Training weapons sound like wood. The menu switch is stored per profile.
- **View.** `platform/web/sparring/view.mjs` ports movement follow and combat framing. `sb_camera_frame` sets boom, pivot and field of view; the default frame is unchanged.
- **Web demo.** `.github/workflows/sernbeld-pages.yml` builds the multi-file product, opens it once under `/sernbeld/` and deploys it to GitHub Pages. It does not wait for the long validation. A push to `main` still publishes the original game to the same address.
- **Mana natures.** One action each, per stat-system-design §10, applied once per paid release that lands. Values are in `platform/web/sparring/natures.mjs`; c is `charge(mana)`. Focus adds 8 momentum. Burst gives 35% of the mana to bodies within 1.6+0.5c m; conduction gives 45% to two successive bodies within 3.2+0.4c m, the second receiving half as much. The first contact loses the mana it gives, and a spread contact carries no base blow. Anchor holds the feet for 0.7+0.35c s, a dodge breaks it, then 2 s of immunity. Circulation restores health at the stat-system recovery rate for 2+c s. Erosion lowers the target's attack by 20% for 3+c s. None stuns or launches. `statuses.mjs` draws each state only while the authority holds it. Values are initial and open to tuning.
- **Opponent behavior.** `platform/web/sparring/behaviours.mjs` documents the data format: wits (reaction time, dodge chance, courage, regrouping, preferred distance, poise, rank) and patterns (distance and health windows, weight, rest, budget cost, once-only, and a string of steps with wind-up and pause). A boss with its own strings and phases needs only a record in this format; `sparring.mjs` runs one. New kinds of movement or attack shape still belong in `arena.cpp`.
- **Turns.** A group shares an attack budget of 2. The body that has waited longest, stands in view and is close goes next; starts are 0.45 s apart. A costly string takes the whole budget, others hold after a heavy hit or while a higher rank acts, and those waiting spread around the target.
- **Residents.** `bystanders.mjs` overlays positions near a fight; schedule and economy authority do not change, so trade reach still follows the schedule. Residents who see a fight move away and come back. A scheduled guard within 400 m runs over (distance only while beyond 45 m from the player), fights as an ally in the same arena, or arrives late. Sparring only makes people give room. Witnesses, the guard and some others mention the fight once; word takes one game hour to spread. The remarks and the guard's state are saved.
- **Combat flow** (2026-12-23, user direction: a fight at one's own pace, not a duel of wits; Genshin and Mabinogi rather than gritty realism). Enabled by `flow:true` in `session.mjs`; the lab and single-technique tests keep the plain rules.
  - *Strings.* `platform/web/sparring/styles.mjs` orders existing motions per weapon with their own power, speed and shove. The position survives techniques and dodges for 0.9 s. An early press waits up to 0.4 s, holding the button continues, and steering ends a swing once its blow is done. A basic swing yields to a dodge at any time; a paid technique yields after its last blow.
  - *Openers and answers.* Running, diving (blades only) and the tap within 1.2 s after a perfect dodge have their own blow. A perfect dodge also slows opponents to 0.3 (ranked ones 0.6) for 0.55 s, and the answer goes to whoever was evaded.
  - *Tossing.* An upward blow lifts small and human-sized bodies; one of a higher grade only once it has given way, or by a stronger blow. Large and huge ones are never lifted. Each blow in the air lifts less, the eighth drives the body down, and the player jumps after the target. Height belongs to the arena; the scene body stays on the ground.
  - *Throwing.* A launched or finished body gets a velocity, not a scripted shove: it flies under gravity 18 m/s², keeps its ground speed in the air, skids at 9 m/s² and comes back off walls. Distance follows the damage (about 4.6 m for 45% of its health). A body in full flight knocks over whoever of its own side stands in the way, without damage. `tumble.mjs` draws it: the trunk turns as one piece, timed to come down on its back; every joint is a spring about the rig's own axis inside the rig's own limits, so knees and elbows bend only the way they can; the body bounces once, lies along the slope and is still about half a second after landing. It follows the arena and never feeds back.
  - *Size and grade* (2026-12-23, user direction: big people must not fly, reactions follow the health pool, opponents are rated like items). `sparring/grades.mjs` holds both. Size (소형, 중형, 대형, 초대형) sets scale, body radius, reach and how a blow moves the body: up to 중형 it is thrown, 대형 topples where it stands, 초대형 only loses its balance until it is defeated. The subjugation grade uses the item grades' names and colours and sets how large a share of its own health a body takes before a great blow brings it down (`brace`; nothing for 하급 and 일반). For 대형 and above any blow that fills the share does so. The share (`strain`) starts over after a fall and recovers when the body is left alone for 5 s. Warden: 희귀 대형, 180 health; weaver: 상급 중형, 84; followers: 하급 중형, 62. The arc above a head takes the grade's colour and names it; contact effects and numbers grow with the share of health taken. Rewards by grade are open.
  - *Throwing back.* A melee swing not yet past its release +0.1 s, facing the attack, cancels it, if the press itself began it; early presses and holding only continue the string: the attacker staggers, a projectile returns to its sender. There is no guard stance.
  - *Momentum.* Contact with a living opponent gives 3 (basic), 5 (technique) or 1 (spread), a defeat 10, a thrown-back blow 20; swings that meet nothing give none. At 100 it breaks out by itself for 5 s: own speed and reach ×1.25, every melee swing strikes all, lighter reactions do not interrupt, opponents move at 0.5 (ranked 0.8) and lesser ones back away. It is then spent. The gain per contact is new; stat-system-design §5 only rules out gain from empty actions.
  - *Own rhythm.* A slot may be quick (speed ×1.4, power ×0.8) or gathered (0.5 s hold, power ×1.45, one step more lift, interrupted only by a defeat), and may put its spare mana on the last repeat. Totals and capacity do not change.
  - *Picture.* `view.mjs` widens for several opponents, frames between them and tightens on finishers. `render/flourish.mjs` draws the gold-to-orange state, clashes and dust in at most three draw calls. Basic swings show only a faint wake.
  - *Opponents.* Two light followers join the outskirts pair; the warden (poise 1) no longer flinches at light blows, so it has to be dodged or thrown back. The menu adds practice against three at once.
  - Deferred by the user: effects from the order of techniques.
- **Shared body** (2026-12-23, user instruction). All characters use the supplied shared body; the contract is in [CHARACTER_RIG](../../contracts/CHARACTER_RIG.md). Body-dependent values affected: male joint positions, therefore male IK reach, grip and sole offsets, all derived from the loaded source rather than constants. The web host connects the living face: combat states choose an expression in `sparring/presentation.mjs`, opponents and the player look at each other in `sparring/world.mjs`, and residents look, smile and talk in `preview.mjs`. Two faces are updated per frame, the longest waiting first, within 13 m. After user review (2026-12-23): residents stand, fold their arms, clasp their hands and gesture with the authored motions and turn to whom they speak with; the head follows the gaze; walking and running keep the eyes ahead and the arms beside the body; a standing guard shows its whole authored stance; a wink closes in the middle of the eye. The player wears the registered reference hair (HAIR-11260710), chosen with its colour at the top of the menu and stored per profile (`platform/web/player-look.mjs`); residents and opponents have no hair yet. `tools/character-files.mjs` lists what a web build ships; the old male body and clothes are no longer downloaded. Check: `tests/shared-body.mjs`. Open: Android draws the new shape with a still face, and device frame rate is unmeasured.
- **Clothing direction** (2026-12-23, user direction). The setting is a fantasy modern Korea: Western tailoring worn together with Korean dress, modern at first sight and traditional in its details. The first outfit is the police officer's daily uniform from the user's sheet (`officer-v1`): men in tunic and trousers, women in tunic and long skirt. Guards wear it, and the player can choose it in the menu, stored per profile. After user review (2026-12-23) it was tailored again from the correction brief: inky navy leads, leather is near black, red and brass stay small, and nothing dark is drawn to stand for a fold. Judge proportions through the follow camera (52°, 3.1 m, 23° down), which enlarges the head and shortens the legs. Avoid wide sashes, hakama pleats, knot buttons and mandarin collars, which read as Japanese or Chinese. Open: the sheet's cape, overcoat and summer dress; civilian clothes; Android.
- **Ground** (2026-12-23, user direction: one set of terrain actions for player, residents and opponents, chosen by the ground, not one system each). `game/world/walker.*` lends the player's own movement solver to any body. Whoever steers only gives direction, speed and the height of the goal; the solver decides between walking, steps, dropping, mantling, climbing and sliding, and the same surface poses draw it. A body's `Build` limits it (`shapes` in `sparring/ground.mjs`: 대형 pulls itself up to 1.1 m, 초대형 stays on foot). Opponents and residents who leave their schedule near a fight use it; scheduled walking still follows the schedule authority. `ground.mjs` reads the ground around a fight once into cells and links (`action/field.*`); steering finds its way round or over things on that, slows uphill and prefers higher places when it circles. Add a terrain action in the solver, not per kind of body.
- **Movement with weight** (2026-12-23, user: "too much NPC, a single curve"). Bodies build up and shed speed (`Stride`), run from afar and fall into a walk, turn with inertia, and settle, circle, slip in and give ground in steps of different length (`Arena::shuffle`). A longer wind-up is only a longer hold at the top (`windup`).
- **Battles of many** (2026-12-23, user direction: an equation of the whole battle; the many play what follows from it and only think when the player or an event reaches them; it is a proposal and must not narrow skills or weapons). `action/front.*` is that function: strength and grade, local companions, height and slope, reach, fortune that drifts with time. It decides who has the upper hand; each pair plays exchanges with the arena's moves, reactions, health and build. It reads numbers only, never a technique. The player is one more fighter in it. `sparring/war.mjs` wakes whoever is within 6.5 m of the player, in the line of a far weapon, or fighting someone awake (8 at most): the body enters the arena in the same pose with the health it has left, and returns after 1.6 s of quiet. Real bodies are drawn within 9 m, the rest by `crowd.mjs`: every kind acts out its motions once into a texture and is then one instanced draw per distance. `battles.mjs` holds the sides as data; the menu starts 19 against 26 and 42 against 57. A battle goes on without the player and is not kept in a save. Measured in a headless desktop browser: 0.1 ms a tick for 100 fighters, about 0.3 ms to hand them to the picture, 16 draws. Phone frame rate is not measured. Open: battles that arise from the world itself, shadows of the crowd, commands to one's own side.
- **Camera taste** (2026-12-23, user request). `platform/web/camera-taste.mjs` lets the player shift the follow camera a little from the menu: angle, field of view, distance and height, stored per profile. The authored frame and combat framing stay the base; aiming measures from the chosen resting angle.
- **Guard, weight and followed fights** (2026-12-24, user report: opponents were only beaten up, bodies flew like balloons, one's own side could not be hurt, fighters sank into hills, the first dash or volley froze the game, the page showed test buttons while loading).
  - *Guard.* `wits.guard/stance/riposte/nerve` in `behaviours.mjs`. An opponent that sees a swing puts its weapon in the way: 12% comes through, each blow wears the guard down, finishers and techniques most, and a torn guard leaves it open for 1.5 s taking 30% more. A caught blow may be answered at once; after `nerve` light blows in a row it breaks away. An opponent's swing past 45% of its wind-up is not stopped by a light blow. Explosions pass a guard, and the back is never guarded. The pose is `guards.mjs` over the authored stance. The player's own defence is unchanged: a swing timed into a blow, or a late dodge.
  - *Weight.* Supersedes the earlier throw rule for 중형. Only `blasts` in `styles.mjs` with mana paid, the burst nature with 14 mana or more, or full momentum lift a grown body, to about the waist. Blades stagger it or knock it down within a metre. 소형 still flies.
  - *Followed fights.* A site has a leash of 24 m: whoever is within 9 m of an opponent stays in the fight. In battles nobody retreats because a neighbour fell, sight lines are kept far from the player too, fighters without anybody to fight return to the front, and a stalled or 150 s old battle ends in a rout.
  - *Ground.* A body enters the arena on the real surface (it used to start below it and fall through the world); one that slips under is put back, one wedged between steep faces jumps to a foothold. The front respects cliffs and the edge of its survey. Drawn bodies stand on the real floor and the crowd's feet follow the slope.
  - *First use.* Afterimages cloned the clothes' `userData` as text, 35 MB each: 2.7 s for the first dash on a desktop. Effects share two lights, their shaders are kept, and `rehearsal.mjs` plays every technique once out of sight during loading and idle frames.
  - *Loading.* `loading.mjs` shows the original loading screen until the houses nearby stand; test controls are hidden. `finish-site.mjs`, the last step of the Pages workflow, packs models and arrays and names the first files. At 60 Mbit/s in a headless desktop browser: playable after 12.0 s instead of 18.1, town drawn after 15.3 instead of 26.2. Not measured on a phone.
- **Hwando and jochong** (2026-12-24, user request: a sword and a matchlock as new weapon kinds, with very good poses; the eastern sword must fight by its own grammar, not the one-handed sword's; the gun long and handled as in Joseon).
  - *Files.* Models: `tools/build-eastern-arms.mjs` writes the five GLB. Key poses: `tools/build-eastern-motions.mjs` writes `assets/motions/claude-v1/eastern.json`; change a pose there, not in the JSON. Definitions: `eastern-arms.js` (`weaponForType` is now the one list of weapon kinds; new kinds go last). Effects: `gesture-eastern.js`.
  - *Worn, not held.* `worn-arms.js` keeps the hwando in a scabbard at the left hip and the gun across the back until a fight is near; the hands are free. The scabbard turns to the blade only while a motion says that the blade belongs to it (`homes` in `presentation.mjs`).
  - *Joints* (user report: the gun is held too high, the sword breaks every joint). A motion only says where the weapon points; the arm solver then turned wrists by more than 100°. `tools/fit-motions.mjs` now works out every frame on both bodies within `tools/joint-limits.mjs` (the ranges of `studio-v1.json`): the direction of the blade stays, elbows and the hand on the grip give way. Channels `gr`/`gl` are how far a hand lies askew on the grip, `ll` a left hand that only rests; `actor.heldTurn` turns the weapon back in the hand. The gun is fitted strictly (`level`): barrel level, lock up, cheek to the stock. `--draft` skips the fit, names as arguments fit only those. Guard and hit reactions are records of their own for both arms.
    `tests/shared-runtime/eastern-arms.mjs` keeps this.
  - *Whipping arms* (user report after the first fit: the arms still snap). Every frame lay within the joints, but two neighbours could be opposite answers: up to 143° between two frames, and 180° in the older sword cuts. The fitter now chooses the whole path of both arms together and pays for how far each bone turns to the next frame (30 a second, then 60); `audit` reports the quickest turn. Measure motion, not single poses.
    In the game (`presentation.mjs`): the guard, the load and the return of the blade are mixed as poses, not as targets of a hand; an action ends in the guard instead of passing through hanging arms; `haste` caps a joint at 1150°/s, 2000°/s in an action.
  - *All weapons.* `tools/build-fitted-motions.mjs` writes `assets/motions/claude-v1/fitted.json` for sword, greatsword, wand, bow and spear; `session.mjs` reads it over the originals, which stay untouched and serve the lab. The bow's string hand is anchored at the jaw: the original drew it into the shoulder. Any weapon in the right hand turns in the fist (`turnWeapon`).
  - *Models* were inside out: a blade shone through its scabbard and the light came from behind. The builder now turns every closed skin outward.
  - *Far crowds* (`crowd.mjs`). The weapon and the scabbard are bones of their own, and cloth keeps the joints that it has; before, a sleeve hanging against the hip was tied to the hip and stretched.
  - *Hwando.* The first blow is the draw. Then both hands, a full turn, and the fall from one leg. After 0.7 s of quiet the blade is shaken clean and returned. Technique names come from the Muyedobotongji tradition (금계독립, 발초심사); the motions are our own reading, not a reconstruction.
  - *Jochong.* Laid to the cheek. `spends` in `styles.mjs`: one shot, then 2.6 s of loading that goes on by itself, half as fast on the move, a third of it lost to a hit. While empty a tap strikes with the butt whoever is within 2.4 m, otherwise nothing (action result 7). Techniques need no ball. After a perfect dodge the shot is always there. No guard stops a ball; it opens it. The ring around the attack button shows the loading.
  - *Powder is no magic:* flash and smoke show without mana (`solid` in `gesture-props.js`).
  - *Sides.* `battles.mjs`, `mainland`, and [two-sides](../../content/two-sides.md).
  - Not done: neither weapon can be bought or found yet, only borrowed in practice and battles. The smith's four offers are fixed in the ledger and its saves (`game/items/ledger.cpp`); adding to them needs a save migration.
- **Save.** Combat state version 10 is an exact snapshot with bounded size. Earlier states keep their techniques and restart combat rested.

Build order is unchanged: authority_preview, `bash platform/web/sparring/build.sh`, then the product packers. `tests/shared-runtime/sparring.mjs` covers rules, timing, opponents and snapshots. Open: the original 20% silver loss on defeat, loot, combat HUD redesign, Android presentation and device frame rate.
- 2026-12-23, user direction: Korean Empire. Red moves from piping to surfaces in two places: cap band and crown piping, and shoulder boards (brass edge, plum blossom). The waist keeps its plain leather belt; a red sash was tried and turned down. Cloth is near black. Under the uniform cap, hair close to the head is pressed inside the band (`uHatRing`); tied hair hangs free.
- 2026-12-23, owner's values from the proportion editor: women 1.76 m, nape 1.03, trap .13; men nape 1.14, neck 1.1, trap .66, shoulder 1, torso .93, waist .85, hip .77, sline 1.2, face mouthZ -.04. Uniform and shared clothes refitted to them.
- 2026-12-23, men's hair: the painted shell under the cap is gone. `hair/short.js` holds two cuts, `part-11` and `crop-12`, as lock paths over the fitted skull. Residents and opponents now get hair from their own dice (`residentHair`), so faces stay as they were. The head fit uses flat arrays (same results, about ten times faster) and hair levels are built when first shown. Men in uniform no longer clasp their arms through the belt pouches.
- 2026-12-23, owner on the first men's cuts: "looks greasy". Broad flat locks with needle tips and a strong sheen became rows of small lifted locks with blunt points, flatter at the sides, in a matte variant of the hair shader (`matte`, kind -1).
