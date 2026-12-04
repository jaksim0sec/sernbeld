# GARMENT-001 기본 셔츠 품질 회귀

기준 main 523187365c81bd69a5e34b97da497e9e4970865b. 사용자의 의상 품질 개선 요청. 승인 원본·인체·리그·장비·기존 가림 계약을 보존한다. INFRA-001 소유 alignment 및 WORLD-001 gameplay/PWA는 변경하지 않는다.

확인된 증거: [Actions 45581484306](https://github.com/jaksim0sec/sernbeld/actions/runs/45581484306)의 여성 극단 자세 armpit p95 2.5505975, p99 3.7367852, 최대 절대 연장 .03668598m. 기준 p95 < 2.5, p99 < 3.5. 전완 단면은 남녀 attention/bend/twist/IK/walk/run/LOD와 독립 소매에서 기존 판정 통과; 측정 최악은 남성 굽힘 근위 단면 약 -.294mm. 과거 여성 -29mm 진단은 현재 측정에서 재현되지 않음. 전체 의상과 실제 시각 품질은 여전히 PARTIAL.

원인 가설: 어깨 인접 정점의 본 가중치 전이가 급한 상태에서 결합 극단 회전 시 상대 연장이 커진다. 공통 바인더의 기존 gradientLimit/smoothing 파라미터만 후보 비교하며 인체나 원본 형상은 수정하지 않는다. [후보 실행기](../../../tools/garment-quality-search.mjs)와 [검증 워크플로](../../../.github/workflows/garment-quality.yml). 기존 일반 포즈 및 커프/IK, 극단 포즈, baked 전완 단면, 원본/가림/바지 보존, 전체 회귀 통과 후에만 변경된 소스 및 재생성 사이드카를 원격 main이 같은 경우 fast-forward 반영한다. 기존 극단 목표를 완화하지 않고 통과한 후보에서만 필수 assert로 승격한다. 후보 실패 또는 병렬 변경 시 반영하지 않는다. GitHub Actions에서 실제 실행되며 이 커밋 자체에서는 후보 실행 NOT RUN. 시각 품질 및 전체 피부 간섭은 별도 검증 범위다.

1차 후보 [Actions 45583511913](https://github.com/jaksim0sec/sernbeld/actions/runs/45583511913) FAIL: 8개 weight-only 후보 중 최선 p99 3.534, maxExtension 43.86mm(기존 36.69mm), 목표 불충족. 기존 생산 소스 및 bake 유지. 2차: 공용 pose의 정책 opt-in 방식으로 DQ와 affine linear blend 혼합, CPU/GPU 동일 계산, rigid anchor 보존, 원본/마스크/바지 불변을 후보별 비교한다. 기존 테스트 목표 유지. 새 후보는 실제 검증 전에는 런타임에 등록하지 않는다. 후보 탐색 스크립트의 결과와 전체 CI를 통과한 경우에만 원격 main이 동일한지 재검사 후 통합한다.

검증된 후보: {"smoothing":10,"gradient":12,"linearBlend":0.25,"stress":[{"sex":"male","armpit":{"count":27032,"p95":2.1299722049996,"p99":2.7038831516906483,"max":9.729473929547375,"maxExtension":0.025887503774767708},"whole":{"count":68434,"p95":1.5964377231520233,"p99":2.3856425290151133,"max":9.729473929547375,"maxExtension":0.025887503774767708}},{"sex":"female","armpit":{"count":46109,"p95":2.3232714907655403,"p99":3.4873371645214926,"max":13.165983916514483,"maxExtension":0.03593501388003563},"whole":{"count":99478,"p95":1.9121585092439695,"p99":2.94602556326628,"max":13.165983916514483,"maxExtension":0.03593501388003563}}]}
동일 원본·기준 형상·가림·바지 보존, 기존 소매 단면 검사, 엄격해진 극단 포즈 검사, 생성물 검사 및 전체 기존 CI PASS(기존 유예 제외). 실기기 시각 품질과 전체 부위의 간섭은 미검증. Actions 45589861513에서 검증 후 반영.

## 2026-11-29 모션 개편 후 의상 추종·관통 회귀

사용자 보고: 모션 개선 후 인체 관통 및 의상 추종 불량 악화. V01-B08/LIVE-B25의 기존 미검증 범위와 연결하되 동일 원인으로 확정하지 않는다. 현재 인체는 native LBS, 의상은 reference-space DQ(셔츠 25% affine 혼합)이며 기준 포즈에서 계산한 가중치 및 마스크를 사용한다. 따라서 동일 최종 본을 사용해도 관절 주변 표면 간격이 일정하다는 보장은 없다. 현재 onBeforeRender에서 최종 bone matrix를 참조하므로 프레임 지연 자체는 아직 입증되지 않았다.

확정된 수학적 결함: 부모 기준 hemisphere가 바뀌는 경계에서 복수 본의 DQ 가중합이 불연속적으로 반전할 수 있다. 공용 CPU/GPU pose에서 최대 가중 본을 기준으로 hemisphere를 정렬하고, 직교에 가까운 영향만 연속적인 affine 변환으로 이행한다. 일반적으로 정렬된 DQ, rigid cuff, 기존 셔츠 affine 비율, 바인딩 원본·마스크·사이드카·모션을 유지한다. 추가 palette/정점 버퍼 또는 CPU 전신 변형은 없다. 기존 shirt-runtime에 4/8 영향, 0/25% affine, 180도 연속성/90도 보존/rigid anchor 회귀를 추가한다. 합성 수학 및 소스 구문 검증 외 실제 캐릭터 자산·WebGL·실기기 검증은 NOT RUN이다. 전체 관통 원인 해결이나 실제 모션 개선으로 선언하지 않는다.

남은 완료 기준: 남녀 실제 걷기/달리기/점프/등반/수영/전투 및 전환 포즈의 최종 IK 이후 피부·의상 단면 간격, 허벅지/무릎/골반/어깨/팔꿈치/허리 경계, LOD와 1인칭의 시각 및 성능 비교; 필요 시 정확한 피부 표면 대응 기반 바인딩 보강과 사전 계산 데이터 재검증. 기존 TODO의 의상 전체 품질 항목에서 추적한다.

### Motion fit candidate evaluation (2026-11-29)

Previous commit 1bcedd3: Actions 46257510629 contracts PASS (42/43 PASS, existing clearance PARTIAL, 0 blocking), browser blocked by the pre-existing male 30 Hz mid-height mantle leg rotation test (0.979638 rad); deployment skipped. The existing sleeve sections reached a minimum of -0.368 mm, within their existing 3 mm tolerance. This is not proof of whole-garment clearance.

The trousers policy discards native interpolated skin weights and replaces them with an analytic hip/knee field. This is a plausible mismatch, not a confirmed cause of the reported clipping. Added a read-only, isolated comparison of 25/50/75% native weight retention within existing anatomical support and rigid cuffs. Actual male/female meshes and current motion animator are sampled across attention, authored bent/knee/step poses and multiple walk/run/air/swim frames. Compare signed radial gaps on matched thigh/shin rays, reject missing baseline samples or per-action/side/joint deterioration, require at least 15% mean penetration-depth improvement and no increase in penetrating rays, and require the existing trousers regression. Preserve reference positions, source mesh, coverage and topology exactly. Report/patch only; production source and bake are not changed. The runner does not claim to cover pelvis, shirt, full traversal IK or visual quality; these remain required. Candidate workflow execution and mobile rendering NOT RUN at authoring. The older shirt candidate script embeds an obsolete pose implementation; do not rerun it unchanged over the continuity fix.


## 2026-12-01 temporal rendering report

User reports clothing appears to update at a lower rate than the body. Source audit: `garment-pose.js` recomputes final bone-world DQ uniforms in `onBeforeRender` for every garment draw, and sets `uniformsNeedUpdate`; `shirt.js` delegates to this path and pants use it directly. No garment-specific FPS limiter identified. The lab shadow-map refresh is separately limited to 50ms, but garment meshes neither cast nor receive shadows, so this is not evidence of the reported cause. Added an opt-in consecutive GPU probe (`GARMENT_TEMPORAL=1 node tests/garment-render.mjs`) for both sexes and shirt/pants, using a persistent shader across changing poses, with CPU reference sampled after each draw to avoid masking a stale upload. V8 syntax parse PASS; actual browser/mobile execution NOT RUN (checkout unavailable in connector environment). Do not claim reproduction or runtime repair; keep this report within the existing garment quality TODO, and investigate the first measured mismatch before changing skinning or frame scheduling.

### Video and renderer-cache investigation (2026-12-01)

User recording 16266.mp4: portrait Samsung Internet motion lab, 1080×2340, 1138 video frames over 19.356 s (~58.8 fps); HUD shows 60 fps. Consecutive crops from ~1.5 s show skin flashing through the back/hip/knee together at approximately three-frame intervals while the garment silhouette continues moving. The update notice is visible, so the exact deployed SHA in the recording is unknown.

Confirmed source-level defect in the bundled Three.js r180 (vendor blob e9a6f6c59b0062733635f6b7c56c6bf3608f785e): WebGLRenderer calls projectObject (which calls WebGLObjects.update and caches skeleton.update by info.render.frame) BEFORE incrementing the frame counter, then calls shadowMap.render, which invokes WebGLObjects.update under the incremented frame ID for shadow casters. The next main projection therefore reuses the previous frame's skeleton palette when the previous frame rendered shadows. In contrast, garment onBeforeRender reads current bone matrices and refreshes its DQ uniforms. The motion lab requests shadow refresh every 50 ms, making the stale body palette recur at roughly 3-frame intervals at 60 fps. This contradicts the initial hypothesis that only clothes were throttled.

Extracted the exact vendor WebGLObjects implementation and verified the renderer call ordering; simulated 12 consecutive poses and a shadow pass every third frame in V8. Current ordering: stale body palette on zero-based frames 1,4,7,10, current garment every frame; proposed frame-counter move before scene projection: 0 stale frames, 12 skeleton updates in both cases. This is a source-derived isolated reproduction, not a mobile WebGL execution. Root correction: increment info.render.frame before the first projectObject call, keeping the same ID throughout projection/shadow/color passes. Update vendor fragment and generated game.js together, test alternating shadow refresh with body AND garment GPU probes (the prior garment-only probe with shadows disabled cannot catch this), verify main/CI and real game. Do not change clothing weights, masks, or disable shadows to hide it. No runtime edit made in this investigation; exact recording build and post-fix device behavior NOT RUN.


### Renderer frame ID correction (2026-12-01)

Moved the vendored r180 frame-counter increment ahead of XR/scene projection, preserving the same ID for projection, shadow and color passes. Regenerated game.js by exact source concatenation. No change to shadow cadence, garment weights, pose math, masks, geometry or animation. Added a mandatory world-performance regression extracting the real WebGLObjects implementation and the real renderer stage order. It checks 24 consecutive poses at each shadow interval 0/1/2/3/5 (including shared skeletons), exactly one skeleton update per frame. Baseline RED on stale skeleton; patched V8 regression PASS (120 frame samples). Existing bundle source equality checked; PWA shell version advanced. Browser/mobile, full native Node suite and deployment are NOT RUN in the connector environment (checkout network unavailable); visual quality and existing garment gates remain open.


## 여성 카라 소실 원인 및 재피팅 (2026-12-04)
- 실제 현재 Studio 기본 여성 인체를 의상 bake의 기준 자세로 변환, 원본 카라 표본 945개 중 941개가 피부 안쪽(중앙 간격 -17.34mm). 남성 945개 중 내부 0, 중앙 +3.23mm. 기존 카라 데이터와 장착 및 5,152면은 정상 존재. 기존 여성 원본 피팅 기준이 현재 인체 목 단면과 불일치.
- 현재 실제 목/머리 피벗과 인체 표면으로 기존 fitCollarSurface를 재실행, 카라 2,835정점·5,152면 동일 토폴로지에 재배치. 최소 표면 샘플 간격 +2.665mm, 퇴화/비다양체 0. 기존 색/상의/남성 데이터 보존, 원본 소스 asset 로드 시 국소 패치, 기존 bake의 카라 rest도 같은 위치로 갱신. 기존 스킨 가중치는 유지. 기준 자세 geometry PASS; 실제 WebGL, 움직이는 목, LOD/실기기 검증 NOT RUN.

## 의상 전체 미표시 회귀 (2026-12-04)
- 카라 재피팅과 동시 반영된 공용 2톤 GLSL 중복 함수 정의를 [RENDER-001](RENDER-001.md)에서 수정. 셔츠/카라/바지와 피부 가림 계약, 재피팅은 보존. 소스 조합 회귀 PASS; 실제 WebGL 및 시각 검증 NOT RUN.

## 2026-12-04 여성 셔츠 어깨와 목둘레 관통
- 현재 기본 장착 상태의 Chromium WebGL에서 차렷·보행·비틀기, 정면·사선·측면·후면, LOD0/2를 비교했다. 여성 상의 어깨와 목둘레의 피부 노출은 카라 슬롯의 소실과 별개로 재현됐다. 정면 비교에서 어깨 영역의 피부색 픽셀이 82~89% 줄었고 남성 비교 이미지는 픽셀 단위로 일치했다. 팔을 크게 들고 비틀 때 소매 위쪽의 일부 관통은 남아 있다.
- 여성 셔츠 표시 정점을 어깨와 목둘레에서 국소 재피팅하고 소매 방향으로 감쇠시켰다. 근거리와 원거리의 공용 정점에 동일하게 적용하며 바인딩 캐시에서 한 번 계산한다. 인체 가림, 본 가중치, 카라 원본과 바지에는 변경이 없다.
- 실제 게임의 의상 GPU 위치 검사 및 연속 프레임 프로브 PASS. 여성 극단 자세의 어깨 변형 p99 기준은 수정 전부터 FAIL(3.586 / 상한 3.5). 기기 화면 및 배포 검증은 별도다.

### Female shirt fit follow-up
- Matched male/female Chromium WebGL views at attention, walk, bend, twist, hand IK and neck turn showed a gap between the female collar base and shirt opening, a ridge at the shoulder-to-sleeve transition, and skin patches behind the elbows. Turning off wrinkle normals also isolated some of the sharp banding on the female mesh.
- Extended the existing collar base into the shirt opening, blended the shoulder panel into the sleeve cap, and fitted elbow clearance around the reference rig. Retargeted authored normals on the edited panels and reduced the shirt's wrinkle normal strength. The original front collar slit, independent equipment slots, topology, skin mask, and skin weights are preserved. The adjustment runs on the shared binding for all LODs.
- Compared production material views and a skin/shirt/collar color-ID pass. In the sampled rear-neck crop across six poses, exposed skin pixels went from 460 to 6 (remaining at twist). In the sampled rear-elbow crops, 263 went to zero. Male comparison frames matched pixel-for-pixel. S22 not run.
- The existing regression suite still reports failure for the female extreme shoulder strain threshold (p99 3.549 vs 3.586 before this change, target <3.5). The regular forearm alignment poses passed their thresholds; the existing whole-garment diagnostic remains PARTIAL.
