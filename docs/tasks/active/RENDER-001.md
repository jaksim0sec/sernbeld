# RENDER-001 — Painterly Anime 표준 렌더링

규모 XL. 사용자 승인 기준: 제공한 셰이더 연구실의 실험 자연 화풍. 플레이어와 해골의 회화적 절충은 별도 시각 승인 필요. [표준 계약](../../contracts/PAINTERLY_RENDERING.md).

## T1 공통 셰이더 기반
- **PROTOTYPED / PARTIAL**: 공통 조명, 대기, 색보정, 물 표면 함수, 8개 프로파일, 공유 uniform 바인딩 및 generic opaque material factory를 등록. 운영 world/render/actor 경로는 수정하지 않았다.
- Node 22 구문 검사 PASS, mock Three API 계약 PASS (8개 프로파일, uniform 객체 공유, skinned shader 선언, sRGB 맵 검증).
- Chromium WebGL2 가상 디스플레이에서 원본 연구실의 GLSL_TOON/ATMOS/WATER와 신규 GLSL을 컴파일하고 32×32 픽셀로 비교. 낮/밤 × 실험 ON/OFF × 일반 표면/물 8개 조건, 모든 채널 차이 0, GL error 0. 실제 Three material 조합, 실게임 모델, 성능, 기기 검증 NOT RUN. 수중 분기는 기존 게임 방식에서 유지했지만 비교 테스트 범위 밖이다.
- 실행 환경에 Git clone/CDN 접근 제한이 있어 전체 게임 build/CI 및 infra 검사 NOT RUN. 별도 렌더링 통합을 통과하기 전 전체 표준 적용 완료로 판정하지 않는다.

## T2 자연 환경 연결
WORLD-002의 월드 렌더 경로 점유를 조정한 뒤 기존 shared/clock, terrain/vegetation/props/sky/water에 공용 함수를 연결. 기존 수중·bake/impostor·LOD·텍스처·그림자·시간대 보존. 실제 원본과 동일 장면 비교, 모바일 성능 기준 측정. 원본 연구실의 실험 화풍이 기준.

## T3 캐릭터 계열 연결
BONE-001, HAIR-11260710, GARMENT-001 및 기타 관련 점유 조정 후, 실제 플레이어/NPC/해골/장비와 신규 엔티티에 같은 공용 조명·대기 계약을 연결. 얼굴·헤어의 전용 표현, 해골 회화색, 모델 고유 재질 보존. 중간 프로파일 비교용 시각 환경을 제공하고 사용자 평가 시점에 인계. 고정된 월드 조명과 카메라 회전에 따른 얼굴 보정을 분리.

## T4 통합 검증과 기본값 확정
시각 승인 후에만 전역 기본값으로 승격. 낮·노을·밤/실내·그늘/수면·수중, 다수 개체, 모바일 프레임시간·draw calls·shader compile, PWA/build 및 실제 플레이 검증. 별도 셰이더 중복을 줄이되 기존 특수 표면은 보존.

다음: RENDER-001/T2 착수 전 WORLD-002 경로 점유 조정. T1 generic Three shader compile/visual 검증 및 실제 연구실 장면 A/B를 함께 확인. 기존 승인 범위를 넘어서는 캐릭터 프로파일·전역 교체는 미승인.

## T2–T3 runtime application (user explicitly authorized)
- **INTEGRATED / PARTIAL**. Terrain, grass, trees, far impostors, props, water, supported GLB equipment and bone materials use common painterly lighting/atmosphere. Water bake sun visibility and underwater absorption retained. Studio face/body, hair and garment shaders retain authored surface calculations and add common painterly finish in game and lab. Creator preview without environment is unchanged. No geometry, rig, world layout or combat changes. Legacy lamp geometry is not restored; local active scene lamp sources are not wired yet. Character blend and haze ×5 are provisional.
- Shared world/game/PWA and garment-pose scope transferred; existing verification gates retained. Cache bumped and new module precached. V8 syntax checks on modified sources PASS (ESM imports stripped for parsing); generated game.js assembled by exact source concatenation after checking baseline parity. Actual Three/WebGL runtime, full infra, device and deployment NOT RUN. Do not claim visual approval or completion until real game comparison.

## T3 correction — protect human anime shading
- User rejected application of the natural painterly finish to human skin and hair. Removed only the Studio body/face and hair finish calls; original face/body material block matches pre-integration baseline exactly, and current hair runtime is untouched. Shared environment remains available to clothing. Natural/world, bone, equipment and cloth finish remain unchanged. Generic finish explicitly leaves skin/hair material objects unchanged; those profile presets are not production human materials.
- No new environment tint was introduced for human skin/hair; a future restricted adaptation requires separate visual approval. Source-level equality, syntax and isolated material policy verification only; real Three runtime, visual approval, PWA deployment and device checks remain NOT RUN.

## T3 의상 색 보정 (2026-12-04)

- 의상 전용 마무리에서 광원 혼합의 휘도를 보존하면서 색 변화량을 18%로 낮춰 원본 천의 색 계열을 우선한다. 공통 대기 처리와 기존 의상의 직물·주름 계산은 그대로 사용한다.
- 실제 Chromium WebGL에서 동일 카메라와 메시로 낮, 일몰, 밤의 플레이어 셔츠와 바지 픽셀을 비교했다. 흰 셔츠의 일몰 주황 기운을 줄였고 밤에는 명도가 내려가면서 중성에 가까운 색을 유지했다. 셰이더 오류 없음. 실기기 미검증.


## T3 캐릭터 공용 2/3톤 (2026-12-04)
- 사용자 승인: ZIP Character Tone Lab의 2톤 + 세 번째 해골 색상 옵션(회보랏빛 아이보리). 정확한 기본 경계 .10, softness .035, 암부 .58; 3톤 함수도 제공하되 기본 2톤. 피부·셔츠·카라·바지 및 bone/creature GLB 경로에 공통 band 연결. 플레이어/NPC Studio 모델 공용. 기존 얼굴 국소 보정, 헤어/눈, 직물 디테일 유지. 공용 태양 방향 사용; 천의 부드러운 중복 조명은 제거하고 일주 밝기/대기 유지. 자연 및 장비 기본 프로파일 불변.
- 기존 활성 원본 정찰대 리그에 선택 팔레트 색상만 적용한 별도 GLB를 연결. 계층별 신체 모델은 아직 런타임 교체하지 않음. 소스 JS 구문 및 GLB 비색상 데이터 보존 PASS; 실제 WebGL/게임/시간대/실기기 NOT RUN. 테스트용 랩과 달리 공용 월드 조명을 연결하므로 시각 최종 확인 필요.

## T3 의상 전체 미표시 회귀 수정 (2026-12-04)
- 공용 2톤 도입 후 셔츠(카라 공유)·바지 fragment에 CHARACTER_TONE_GLSL이 직접 포함되면서 applyPainterlyCharacterFinish의 PAINTERLY_GLSL과 중복 정의됨. 장착/피부 마스크는 계속 활성화되어 렌더 실패 시 몸이 비어 보일 수 있음. 공용 finish 조합 단계에서 동일 함수 블록을 한 번만 포함하도록 수정. 기존 카라 재피팅, 셰이더 수식, 재질, 가림, 스킨 가중치 유지.
- 실제 소스 템플릿과 finish 조합을 V8에서 실행: 수정 전 함수 중복 RED, 수정 후 셔츠/카라·바지 및 helper 없는 표면에서 각각 정의 1회 PASS. 회귀를 clothing 검증 그룹에 등록. 네트워크 제한으로 로컬 checkout 및 실제 WebGL/전체 CI/실기기 검증 NOT RUN; 기존 시각 게이트 유지.

## T2 — Wind Temple Lab v3 natural environment transplant (2026-12-04)
- User authorized replacement of grass, natural shading and beach appearance from `sernbeld_wind_temple_lab_v3.html`. Existing terrain heightfield, collision, swimming, content, character/gear materials and shared clock are not replaced.
- Reference seven-triangle blades, deterministic instancing, wind, colors, distance fade, separate flower cards, noise, terrain palette, clouds, natural light and depth-based shore water are connected to existing masks, height textures and shadow/bake inputs. Tree/rock geometry and asset identities retained; natural lighting and tree impostors use the new profile. Existing flower distribution and road/town masks retained. Temple, pit, lake geometry and unrelated content excluded. Mobile low/medium use reference low preset; mobile high uses mid. Desktop uses reference presets. Existing night clock and underwater absorption retained.
- JS source-part parser checks: PASS; PASS; PASS (single-line ESM imports omitted and import.meta replaced for parser only); generated game.js updated via exact unique source-part substitution. Runtime WebGL/shader compilation, actual-game visual comparison, performance and deployment NOT RUN. User visual acceptance pending.

## T2 — Cliff strata regression (2026-12-04)
- User reported unnatural geological layers after the v3 transplant. Confirmed the terrain shader used height-quantized color steps at 3.6 m intervals, repeated edge darkening/highlights, and the same sawtooth in relief normals. Restore the pre-v3 continuous triplanar rock palette/streaks and ledge moss, without either the old or new height-periodic bands; use continuous rock streak/noise relief and retain the new slope mask and grass density, natural lighting, coast, other terrain surfaces and unchanged geometry/collision.
- Exact single-match source/generated-part parity and scoped substitution checks PASS. PWA cache bumped. Runtime GLSL compilation, actual-world visual comparison, full build/CI, device and deployment NOT RUN; existing T2/T4 and TODO gates remain open. Visual acceptance pending.

## 2026-12-07 — Starter town lighting hotfix
- Standard town materials now receive day/night hemispheric fill; four pooled non-shadow point lights follow nearby authored window geometry, and shared lamp uniforms feed painterly terrain. No per-window dynamic lights. Standard sunlight scales with the existing clock. PWA 325. Source/generated suffix parity checked; browser GLSL, visual quality and mobile performance NOT RUN.

## 2026-12-08 — Peripheral vision preview
- World camera only: after normal rendering, copy the display-encoded framebuffer on GPU and blend four bilinear samples with a soft elliptical mask (center discarded; 1.65 CSS px maximum diagonal offset). Existing color pipeline, MSAA, camera, underwater CSS filter and DOM HUD preserved. No change to motion lab or preview renders. `?peripheralBlur=0` bypasses the effect for A/B. Adaptive DPR resizes the capture texture; render statistics accumulate the extra draw. PWA 326.
- Exact source/generated suffix parity and isolated JS syntax PASS. Browser shader compilation, actual game visual comparison, mobile GPU cost and deployment NOT RUN; visual acceptance pending.


### 2026-12-08 — coordinated NPC simulation work
- User-requested runtime update in owned gameplay/bundle/PWA paths; no material, model or shader change. See NPC-11252115 latest entry for tests and remaining device/visual gates.


### 2026-12-08 — Vegetation performance (user T1/T2; NPC excluded)
- Baseline `ee263ae3b18a01a1afb1f6a66e4991434e916071`. T1: 128m billboard chunks use conservative camera-independent swept bounds; nearby tree and rock instances retain original per-variant selection/caps, transforms, colliders and IDs, with four render-only spatial groups and conservative wind bounds. Main and shadow frusta cull separately; no camera-only visibility restriction on casters.
- T2: preserve original grass/flower RNG stream, density, toroidal wrapping, shaders and quality counts; split seeds into 4×4 buckets per material and conservatively reject out-of-range/off-frustum wrapped bounds, including both sides of seams. Static height/mask baking deferred pending visual and GPU profiling. More draw calls are a tradeoff; measure actual GPU/frame time before claiming improvement.
- Validation: source syntax, exact generated suffix parity, isolated regression (all original seed tuples retained, 20,000 randomized wrap cases, quadrant and billboard bounds) PASS in V8. Browser/WebGL visual continuity, actual mobile FPS/CPU/GPU, full CI/deployment NOT RUN. PWA 332. Existing NPC/runtime and rendering quality gates retained. See [regression](../../../tests/vegetation-culling.mjs).

### 2026-12-08 — Shadow and peripheral postprocess performance (user optimization T3; NPC logic excluded)
- Baseline `0bf689fec43fe4a862a08feb7f4f025c30a970a9`. Medium/low shadow-map refresh intervals 50/66ms instead of every frame; high desktop/mobile unchanged (0/32ms). Immediate refresh on teleport, graphics invalidation, backwards frame clock or shadow-center XZ movement ≥10% of extent (including yaw). Bounded periodic refresh retains moving casters; no indefinite static cache, caster disabling, range/resolution/bias/material changes. Motion lab unchanged.
- Peripheral blur uses 64-sector indexed clip-space ring, conservatively inset inside the existing .74 discard radius. UV and fragment shader unchanged; theoretical raster coverage 57.1% of viewport. Full display-encoded framebuffer copy and MSAA retained, not claimed optimized. Existing peripheralBlur=0 A/B switch preserved.
- V8 syntax (single-line ESM imports removed/import.meta substituted for parsing), exact source/generated suffix parity, cadence/forced invalidation/UV/winding/coverage (13112 samples) PASS. Synthetic 60Hz counts {"0":60,"32":30,"50":20,"66":15}. Regression registered in world verification. PWA 333. Actual WebGL, GPU frame-time, visual, device, full CI/deployment NOT RUN; no measured FPS claim. TODO retains measurement gate.


### 2026-12-08 — Authored garment brightness-only correction
- User requests neutral, restrained brightness instead of world color changes. Studio shirt/collar/pants retain original shader geometry, wrinkle/grain/seam/mask calculations and single linear-to-output conversion. Neutral directional multiplier .72–1 and shared day multiplier .60–1; no world paintAtmos/paintGrade, colored haze/underwater tint or double lighting in authored cloth finish. Generic world/cloth factory, human skin/hair, bone, equipment and hat PBR unchanged. Values provisional pending visual acceptance.
- V8 module syntax and both existing material/character tone regressions executed with isolated mock Three/assert/fs/URL: PASS. Real WebGL, actual-game appearance, mobile and deployment NOT RUN. Existing TODO visual gate retained. PWA 336.


### 2026-12-08 — Town light residency / abrupt switching
- Confirmed previous camera-nearest 4-slot pool was completely reassigned every .25s at full intensity; equal-distance crossing, dense windows and entering range caused discontinuities. New fixed 4-slot pool keeps source identity, selects every .2s with 3m retention preference and 40m+ warm range, smoothly fades a source out before reassigning at zero and fades in over .55s. Shared painterly lamp strengths follow the same gain; all existing PBR window/lamp emissive materials are independent of slot selection and fade at night transition over .8s. Existing physical light ranges/colors/intensities and four-slot mobile budget unchanged. No baked far-field illumination; dense lights still compete for slots. Values provisional.
- Isolated source syntax and deterministic pool regression PASS (movement, oscillation, swap, capacity, distance, day, reset). Actual game visual/GPU and PWA deployment NOT RUN. PWA 339.

## 2026-12-23 — Windfield look across the new engine
- User request: take the whole look of the supplied `Windfield_meadow_1.html` as it is; a first adaptation with softened values was rejected as visibly different. The reference's own noise, hashes, colours, blade and flower sizes, density (62 tufts and up to 14 flowers per square metre), cloud shadow, light equation, day palette, sky, near mist, motes, bloom, edge softening and grade are used unchanged.
- `platform/web/render/meadow.mjs` holds the palette, light path, motes, final grade and paving mask; `environment.mjs` shares them across ground, plants, trees, rocks, stonework, water, sky and haze. Town materials take sun, shade and fog from the same palette.
- The light now moves with the hour as in the reference, low in the north, and dynamic shadows follow it. The old baked sun visibility belonged to one fixed sun and is no longer read; baked occlusion remains.
- Differences that remain, and why: distant haze is stretched because the reference ends at 90 m; flowers past the plant range continue as specks; blades turn toward the orbiting camera; pale surfaces stay out of the bloom so skin keeps its colour. Lakeside pebbles and the painted mountain ridges are not used.
- Human skin, hair and authored cloth shaders are untouched under the T3 protection rule, so characters stay bright at night.
- A top-down mask of paving, dirt and tilled soil (64 m around the player) stops grass on roads and cuts terrain that poked through them. Render only; collision and saves are unchanged.
- Checked in Chromium with software WebGL against the reference at the same lens: day and dusk; plus dawn, night, town, shore. Phone GPU frame time is not measured. Submitted plant vertices at the default phone setting are about 2.7 times the previous ones; the low setting uses under half of that.

## 2026-12-23 — Frame cost on phones
- User report: unplayable lag. Measured in Chromium with software WebGL at a phone viewport, so counts are exact and times only comparative; no phone frame rate has been measured.
- Grass was the largest cost: 1.6 million vertices a frame, each looking up height, slope, cover, soil and flowers, most of them for tufts that turned out not to exist. `render/grass.mjs` now settles all of that once per patch of ground, on the CPU, from the same seeds and the same functions. Far tufts are fewer and wider. Same places, colours, wind and density near the eye.
- The per-pixel lattice noise is read from one stored texture instead of four hashes per look; statistics of cloud shade are unchanged, the individual clouds are not. Ground is drawn after what stands on it. Phones filter shadows from 4 taps instead of 16.
- `render/shadow-cache.mjs`: what stands still is drawn into the shadow map once and kept until the light, the place or the loaded chunks change; only characters are redrawn, 15 times a second instead of the whole town 4 times a second.
- The final grade takes its glow from a quarter-size copy instead of a full mip chain. Far trees are drawn in 512 m groups.
- The page: test attributes are written 4 times a second on the product page (`dom.mjs`), unchanged text is not rewritten, and phones no longer blur the moving picture behind eight HUD buttons.
- `graphics-pace.mjs`: automatic quality lowers sharpness, then detail, while frames come late; 메뉴 → 화질 pins one. Kept per profile.
