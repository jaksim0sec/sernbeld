# 남녀 인체 모델 재평가 — 2026-12-11

상태: 소스/기존 증거 재검토 완료, 실제 전체 메시·시각 재검증 NOT RUN, 재제작 미착수.
검토 기준: sernbeld_main `fc13d4d54a72c061096c425632947d362450ec2d`, 원본 main `b5c3c2740337985613d1a1f490de09863a95a808`. 사용자 관찰과 제안, 확인된 기술적 사실, 검증되지 않은 원인 후보를 분리한다.

## 판정 (잠정)

| 모델 | 사용자 관찰 | 권고 | 판정 한계 |
| --- | --- | --- | --- |
| 남성 | 현 외형 전반에 불만족, 다시 만드는 방향 선호 | 몸체 메시 신규 제작을 우선 후보로 검토. 기존 얼굴/손/리그는 분리 평가하고 재사용 가능한 것은 보존 | 외형 불만의 구체 부위별 원인, 토폴로지·웨이트 결함 및 국소 수정 대비 비용은 아직 실측되지 않음 |
| 여성 | 현 외형도 개선 필요, 기존 메시 재사용 가능성 확인 필요 | 기존 몸체를 비교 기준으로 유지하고 국소 형상·가중치 수정으로 해결 가능한지 먼저 검증. 실패하면 신규 제작 비교 | 원본 몸체의 관절 변형, 접합, 실루엣 및 조형 승인 미확인 |
| 공통 | 사용자 보고 '피부 날다람쥐' 현상이 아직 해결되지 않음 | 의상 없는 피부 표면과 의상 표면을 분리한 재현으로 원인 확정 | 발생 체형·부위·자세·LOD·원본/공용 호스트 차이 미확정. 기존 의상 데이터로 피부 결함을 확정하지 않음 |

## 확인된 소스 및 과거 증거

- 실제 몸체는 [studio-v1 원본](../../assets/models/characters/studio-v1.json.gz), 47본 공용 계약 및 [형상](../../src/entities/character/studio-geometry.js), [스키닝](../../src/entities/character/studio-model.js)을 사용한다. 구형 독립 여성 에셋의 34,812 정점/69,556 삼각형은 [이력](../CHARACTERS.md)이며 현 통합 여성 메시의 수치로 인용하지 않는다. 두 체형 원본을 같은 파일에서 관리하며 LOD는 별도 사이드카다.
- 원본 JS는 본 피벗을 1428로 나누어 바인딩하고, 각 파트 팔레트를 전역 본 인덱스로 변환하며 원본 8비트 4영향 웨이트를 GPU 정규화 속성으로 유지한다. 1인칭 팔 인덱스는 팔 관련 웨이트 >127인 정점을 포함한 삼각형에서 파생된다. 기존 얼굴은 30개 변형 필드, 역전/면적 제한, 목 접합 보정을 사용한다. 현재 몸체 비례 편집 기능은 없다. 새 몸체는 얼굴 편집 및 목 접합을 단순 복사해도 안전하다고 가정하지 않는다.
- [GARMENT-001](../tasks/active/GARMENT-001.md): 여성 극단 자세 의상 겨드랑이 초기 p95 2.5506/p99 3.7368, 후보 p95 2.3233/p99 3.4873; 남성 후보 2.1300/2.7039. 실제 의상 변형/간섭의 증거이지 맨 피부의 날다람쥐 결함을 측정한 수치가 아니다. 여성 카라 이전 표본 941/945가 피부 내부였으며 국소 재피팅 후 기준 자세 검증 PASS; 움직임과 실제 시각은 별도. 인체 native LBS와 의상 reference-space DQ(셔츠 affine 25% 혼합)의 차이는 간섭 원인 후보이다.
- [SHARED-001](../tasks/active/SHARED-001.md): 기존 CPU 본/스킨 샘플 남녀 184/136 Native/WASM PASS(47977357125); 이후 26경로 비교 및 상태 해시 보존 PASS(48784365583). 이는 표본 수치·모션 접촉의 보존 증거이지 전체 메시 조형, 토폴로지 또는 피부 변형 무결성 승인이 아니다. 원래 여성 rock-0 손목 거리 47.392mm가 표현 보정으로 25mm가 된 기록도 피부 늘어짐과 별개다.

## 재현과 판정 절차 (차기 별도 작업)

1. 원본 남녀를 동일 조명/크기/카메라에서 차렷·T/A 기준 자세, 정면·측면·후면·사선으로 렌더한다. 얼굴·머리·손·몸통·사지·목 접합을 구분해 모델 자체의 형상, 메시 연속성, 경계, 퇴화/중복 면, 비다양체, 국소 밀도 및 웨이트를 확인한다. 의상 대신 피부 영역을 보여주는 중립적 진단 렌더 또는 와이어프레임을 사용한다.
2. 차렷→팔 들기/내리기, 팔꿈치 굽힘·비틀기, 보행/달리기, 수영, 등반 등 기존 모션을 양쪽 체형에 동일 조건으로 재생하고 문제 발생 프레임을 저장한다. 원본 rest, CPU 스키닝, 실제 GPU LOD0/원거리의 동일 정점·면을 비교한다. 겨드랑이 등 연결부의 에지 연장, 면적비, 반전/교차, 접합 간격, 본별 웨이트와 합을 기록한다. 기존 웨이트/토폴로지 문제인지, pose/바인딩/LOD 경로 문제인지 분리하며 수치 기준을 기존 정상 표본과 사용자 시각 기준으로 정한다.
3. 의상 비표시/표시와 마스크 비활성 진단을 비교하고 피부 결함이 의상에서만 나타나는지 분리한다. 원본 Web과 공용 Web/Native에서 동일 포즈로 비교하여 이식 과정의 회귀도 확인한다.
4. 남성: 기존 몸체의 국소 수정 후보와 신규 메시 후보를 같은 47본/포즈에 바인딩해 변형 및 시각을 비교. 전반 형상 수정과 리토폴로지가 동시에 필요한 경우 새 몸체 메시 선택을 우선한다. 여성: 기존 메시 국소 보정 우선, 광범위한 토폴로지/스키닝 결함 또는 조형 불합격일 경우 재제작 비교. 어느 쪽도 이전 사용자의 외형 불만만으로 토폴로지 실패를 선언하지 않는다.
5. 얼굴 30개 제어, 헤어/눈/입/장식, 손 그립, 목/손 접합, 양 체형 의상 및 가림/베이크, LOD, 1/3인칭, IK/접지/장비 접촉, NPC, 기존 외형 저장과 26경로 보존을 각각 검증한다. 추후 몸체 비례 조절은 별도 명세·승인으로 다루며 기본 몸체 품질을 먼저 확보한다.

## 범위 및 미검증

[현재 리그 계약](../contracts/CHARACTER_RIG.md)의 deferred redesign 경계를 유지한다. 47본 이름·순서·계층·인터페이스 및 물리/표현 분리 보존, 비례 하드코딩 금지, IK/접촉/부착점 변경 기록, 선제 리팩터링 금지. 이번 기록은 몸체 변경 승인이나 SHARED-001 작업 범위 확대가 아니다. 남성 신규 제작은 사용자 선호에 따른 잠정 우선 후보이며 여성 재사용 확정도 아니다. 압축된 실제 studio-v1 데이터를 현재 실행 환경에서 내려받아 해제/렌더하지 못했으므로 정점·면·웨이트/변형 전체 계측 및 신규 시각 비교는 NOT RUN. 소스와 기존 CI/작업 기록만 재검토했다. 원인 및 모델별 최종 폐기/재사용 판단은 위 실물 비교 이후 기록한다.


## Actual studio-v1 source topology checkpoint — 2026-12-11

Source inspection pinned to `c60307c83494f5ee5d04a83108fa8d6c6d15d462`. Retrieved the canonical gzip through the GitHub file API (blob `482e20fb439c3fbd911d986f0d3ad5fc60160969`, 9,706,616 compressed bytes, 19,574,671 decompressed bytes). Decoded gzip with length and CRC32 verification, parsed JSON and reconstructed positions using the same base-plus-fitted-face array assembly as `studio-geometry.js:454–458`. No source or runtime modifications.

| Raw-index metric | Female | Male |
| --- | ---: | ---: |
| Assembled vertex count | 59,549 | 75,523 |
| Total triangles | 111,876 | 149,646 |
| Draw parts | 17 | 23 |
| Bones | 47 | 47 |
| First body part vertices | 36,762 | 40,800 |
| First body part triangles | 73,520 | 81,534 |
| First body part connected components | 1 | 8 |
| First body part boundary edges (incidence 1) | 0 | 62 |
| First body part nonmanifold edges (incidence >2) | 0 | 0 |
| Invalid referenced vertices / weighted palette references | 0 / 0 | 0 / 0 |

Both rigs have exactly the same bone IDs in the same order. Both first body parts use the same nine-name palette (pelvis, waist, ribcage, neck, upper_arm_left/right, thigh_left/right, head). Neither has a separately registered chest part. Female first body part is one edge-connected-by-vertex component with no raw-index boundary edges; male first body part comprises 40,767 / 12 / 5 / 4 / 3 / 3 / 3 / 3 vertex components, plus other separately registered parts including two upper arms, two shoulder joints and two thigh surfaces. These are index-topology observations, not proof that the male assembled surface has visible holes or the female shape is visually acceptable. No positional welding or self-intersection check was executed. Female packed position count of 34,812 alone is not the current assembled count: 24,737 fitted face vertices must be appended. Weight sum tolerance ±2 on encoded 255 and weighted palette indices passed for all referenced part vertices.

Implication: direct swapping of existing body vertex-index patches or shared morph arrays cannot be assumed compatible because the current body meshes have different vertex/triangle counts and topology. A shared body topology or explicit correspondence would be a new design, not an existing feature. Preserve the current rig contract. The earlier generic surface experiment is synthetic evidence only, not an original asset comparison; the original geometry is now decoded and structurally measured, but no actual visual render, pose-specific deformation, shape/volume comparison, or candidate integration was executed. The local container could not resolve github.com for a checkout; the connector delivered bytes to a separate JS execution environment without the game renderer. Mark visual and runtime gates NOT RUN. Next scope is neutral clothed character comparison and general torso/shoulder seam, skinning, and garment fit verification from the actual asset, rather than additional synthetic proxy tests.


## Original asset topology inspection — 2026-12-11

Source revision: `41ae0421cacdaf5b1260d5d34d2b28f425adf8e3`; actual studio-v1 gzip blob `482e20fb439c3fbd911d986f0d3ad5fc60160969`. GitHub base64 fetch decoded 9,706,616 compressed bytes to 19,574,671 bytes with gzip ISIZE and CRC32 (270643805) verified. Parsed both body records and reproduced the position assembly in studio-geometry.js (Int16 base, Float32 fitted face at face.start). Counted indexed triangles, referenced vertices, connected components using union-find on vertex IDs, per-part boundary and nonmanifold edges, and four packed weights per referenced vertex.

| Metric | Female | Male |
| --- | ---: | ---: |
| Packed base vertices | 34812 | 75523 |
| Assembled position count | 59549 | 75523 |
| Referenced vertices | 55972 | 75523 |
| Triangles | 111876 | 149646 |
| Draw parts | 17 | 23 |
| Index-connected components | 17 | 40 |
| body part vertices | 36762 | 40800 |
| body part triangles | 73520 | 81534 |
| body part boundary edges | 0 | 62 |
| body part nonmanifold edges (incidence >2) | 0 | 0 |
| Out-of-range triangles | 0 | 0 |
| Referenced vertices with zero total weight | 0 | 0 |
| Packed total weight range | 255–255 | 255–255 |

Both bodies have the same ordered 47 bone IDs and parent IDs, but not identical pivots. Female has a single connected body part by vertex IDs, with no boundary edges and no separately registered chest part. Male has six additional named parts (left/right thigh surface, upper arm and shoulder joint); male upper arm parts have 606/640 boundary edges. Parts share no index IDs across draw parts. These index-space results are not spatial weld or self-intersection measurements. Closed edge incidence does not prove a valid enclosed volume or visual quality. Different original vertex counts, index layouts, part partitions and pivots rule out directly exchanging same-index morph arrays between the current original bodies. They do not rule out an authored common topology or correspondence transfer in a future approved redesign.

The earlier synthetic surface experiment is not evidence of original model shape, visual fidelity or pose-volume preservation. Original asset byte/structure inspection PASS; original clothed multi-view rendering, spatial seam and pose comparison, actual surface volume comparison, and proposed common topology compatibility remain NOT RUN. Local git access failed with DNS resolution error; the connector allowed original bytes and in-isolate numeric parsing, but the actual asset has not been rendered in the local 3D runtime. No asset, runtime, rig contract, or parallel SHARED-001 work changed. Treat reuse and replacement as candidates only.
