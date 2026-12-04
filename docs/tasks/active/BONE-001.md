# BONE-001 — 세르넬드 유골 군대

> **2026-12-04 현재 적용 범위:** T7 철거 상태와 원본 초원 정찰대 런타임이 현재 기준이다. T2/T6의 동굴·성소·야영지 구현 계획은 역사적이며 자동 재개하지 않는다. 7등신 상급·85% 하급은 이전 비교 시안이다. 최신 하급 95% 추가 축소/중급 대퇴골 후속/상급 8등신 및 표면 색채 연구는 독립 후보이며 사용자 최종 승인과 실게임 통합 전에는 원본을 교체하지 않는다.

기준 main `034cb50`. [세계관 및 공간·전투 설계](../../content/serneld-skeletons.md)는 사용자 확정 문안을 실제 콘텐츠에 연결한 기준이다.

- 왕의 결속은 침식의 억제와 현세 파수꾼의 복구를 동시에 담당한다. 해방 후 공격적 명령의 종료와 잔존 개체군의 잔류 마력을 구분했다.
- 전투 가능 여부와 서열을 분리했다. 왕은 수동적 제어장치로 배치했고, 문지기와 최후의 근위기사는 별개로 유지한다. 일시적으로 쓰러진 1페이즈 파수꾼은 왕을 무력화해도 최종 승부 전에 복구한다.
- 초원에서 위치·수기·환경으로 진실을 읽을 수 있게 했고 기존 시작 스폰, 카엘의 연혁, 필수 진행을 바꾸지 않았다. 외곽은 입문, 동굴은 분대/수문장, 성소는 등록상 별도 지역이다.

## T1 — 원본 리그·장비와 공용 기술

- 원본 Motion HTML에서 실제 정점·색·피벗과 두 손의 grip 트랙을 추출했다. 별도 1.36 m Y-up/+Z-forward GLB에서 부위별 정점을 감축하고 19개 렌더 파트로 결합했다. 발바닥 기준, 검/활/지팡이/책의 손잡이, 관절별 타깃은 실제 위치를 사용한다.
- 재생성은 저장소 루트에서 `blender -b --python tools/export-skeleton-runtime.py -- <원본 Viewer.html> assets/models/skeleton/skeleton_guard.glb`. 무기 GLB 네 개는 첨부 ZIP의 원본이다. 색·손잡이 조정은 런타임 변환으로 적용한다.
- 기존 combat capability, 지급 영수증, contact authority, 움직이는 스탠스/피격/장착 어댑터를 공용으로 사용한다. 근접 활성 프레임을 공용 발동 시간에 연결하고, 재조립용 aim·FX·유효 시체 검증을 같은 경로에 연결한다.
- 직접 확인 기준은 원본/게임 GLB 화면, 열린/쥔 손, 무기 접점, 활성 프레임 큰 dt, MP 반환과 시체 중복/적군 전환이다.

## T2 — 초원·동굴·성소의 실제 전투

- 역할 7개와 전투원 9개. 초원은 검병·궁병, 야영지는 검병·중갑병·마법사, 심층부는 문지기, 성소는 왕과 왕좌의 파수꾼을 배치한다.
- 공용 목표 선택·접근 슬롯·충돌/차폐·스탯·피격을 사용한다. 복구는 원래 군대 또는 플레이어로 이적한다. 임시 무기 교체도 같은 무기군의 데이터로 적용하고 플레이어 소유는 고유 장비 원장으로 기록한다.
- 길 양쪽에서 시야와 엄폐, 접근 거리, 전선 겹침, 시체 경합, 화로 둘과 차폐, 실유료 기술의 옥좌 문장 결계 해제, 왕/파수꾼 전환과 반복 부활 중단을 검증한다.

## T3 — 해방 이후 및 검증

- 지역 체크포인트에 생명/진영/시체를 저장한다. 내용 플래그에는 관문·결계·해방과 읽은 도서, 성소 입장을 저장한다. 회수 원장은 아이템과 일괄 적용한다. 해방 이후 초원의 야간 행군을 해제하고 잔존 분대는 동굴 인근에 제한한다.
- 실제 브라우저에서 접근-전투-회수-성소-해방-재로드를 확인하고, 모바일 GPU와 아트 최종 품질은 별도의 결과로 남긴다.

### 검증 결과

| 기준 | 증거 | 결과 |
|---|---|---|
| 원본·실게임 실루엣과 강체 리그 | 첨부 HTML 정면과 실제 런타임의 정면·측면·후면·3/4 WebGL 캡처 대조 | PASS. 두상·흉곽·손·발볼 비율과 연결을 확인했다. 원본과 게임의 조명 색상 차이가 있다. |
| 렌더 비용 | SwiftShader 모바일 뷰포트에서 1/3/6기 절차적 보행. 장착 및 일부 가시성 포함 20/60/149 draw calls, 20,402/61,206/124,832 triangles. | PARTIAL. 독립 장면의 제출량이며 실제 모바일 프레임 예산은 미확인. |
| 실전·진영 변화 | `tests/serneld-browser.mjs`: 낮 매복·야간 행군·적중, 유료 재조립, 양 진영 상호 타격, 화로·회수·도서 3권, 성소 및 후속 저장 | PASS |
| 기존 무기군 및 지급 | `tests/custom-skills-browser.mjs`: 기존 16종과 재조립을 포함해 17종 유료 실제 장착, 런타임·저장·재로드 | PASS |
| 코어 회귀 | `node tools/verify.mjs core`, 번들 일치, TRACE 검사 | PASS |
| 전체 빌드 | 현재 트리와 변경 전 `034cb50`에서 Node 22 검사. 기존 의상 바인딩 파일의 재생성 대조 실패. | FAIL. 배포와 별도 의상 복구는 GARMENT-001과 조정. |
| 실기기·최종 아트 | S22급 실제 조작, 반복 플레이, 조명·중갑·성소 외형 및 아이템 아이콘 평가 | NOT RUN |

직접 검증에서 찾은 결함은 같은 범위에서 교정했다. 근접 접촉이 공용 적 캐스트에 빠져 있었고, 죽은 스탯의 일반 치유 경로가 체력 복귀를 막았다. 책 상호작용, 통로 표식의 바위 관통, 양 진영 슬롯 경합, 어두운 실내와 바닥 풀 노출을 브라우저에서 확인한 뒤 수정했다.

## T4 — 부팅·장비·지역과 생태 후속 교정

- 유골 리그 다운로드 및 배치는 시작 월드 이후 진행한다. 누락된 유골 모델은 월드·PWA 시작을 막지 않으며, 성소 안 저장은 동굴 출구로 복귀할 수 있다.
- 장착, 드롭, 회수와 재장착은 공용 아이템 원장의 같은 고유 레코드를 이동시킨다. 이관 전 무기 지급 기록이 있는 개체는 초기 무기를 다시 만들지 않는다. 아군은 같은 지역에서 플레이어를 따르고 다른 분대와 싸운다.
- 성소 이동에 엔티티·바닥·벽 충돌 범위를 함께 적용한다. 시간대와 주둔 규칙은 분대 데이터에 기록하고, 밤의 위협과 해방 후 교역 조건은 NPC 생활권의 지역 신호를 사용한다.
- 코어 27종, Chromium의 전투·장비·성소·재로드와 유료 스킬 17종을 검증했다. 전체 빌드는 기존 의상 바인딩 파일의 재생성 불일치로 6/7이다.
- 3D 서식지, 계층별 소품·실루엣, 떨어진 장비의 월드 표현과 두 보스의 전투 신호는 시각 논의를 남겨둔다. 실제 기기와 신규 캐릭터의 무보조 완주 밸런스는 미검증이다.


### 공용 셰이딩 후속 (2026-12-03)

- 신규 훈련 장비와 유골 리그·장비를 기존 `makeLitMaterial`의 toon/atmosphere/시간대 입력에 연결. 원본 GLB 및 장착·관절·그림자 정책은 유지하며 유골 장갑도 동일한 색상 셰이더를 사용한다. glTF 선형 색상을 기존 display-space albedo로 변환하고 원본 UV·텍스처·버텍스 컬러·노멀을 유지한다. 별도 노멀이 없는 GLB는 로드 시 한 번 생성하고 기존 flat shading을 보존한다. 미지원 PBR 특성은 변환하지 않는다.
- 템플릿 로딩 시 변환하고 원본 재질/입력 변형별 캐시를 사용한다. 텍스처 객체 공유, 새 패스·광원·프레임별 변환 없음. `tests/training-weapons.mjs`에 재질 공유·UV·버텍스 컬러·노멀·fallback 회귀 추가, `tests/serneld-browser.mjs`에 실제 재질 연결 및 GLSL 오류 검사 추가. 격리 JS 검증 PASS; 실제 Chromium 시각 비교·프레임 시간 및 S22급 실기기는 NOT RUN. 기존 BONE 검증 게이트 유지.

## T5 — 계층별 골격과 병종 외형

첨부 계층 도감을 기준으로 하급 1.36 m, 중급 1.63 m, 상급 1.957 m, 문지기 3.358 m, 왕 2.146 m의 게임 리그를 연결했다. 중급과 상급은 `08f228c`의 관절별 GLB를 사용한다. 문지기와 왕은 같은 원본에서 별도 비례로 생성한다. 두상·손발은 몸통·사지와 독립적으로 변형되며 발바닥과 피벗은 원본 제작 계약에 맞췄다. 검병 목도리와 가죽 주머니, 궁병 후드와 화살통, 술사 모자와 겉옷, 중갑과 근위 갑주, 왕관과 왕의 예복을 각 관절에 장착했다. 문지기는 2 m급 장병기 외형을 쓴다. 보수검 장비 기록과 기존 공격 조각이 해당 개체의 장착·투하에 계속 쓰인다.

## T6 — 유골족 거점과 왕국 구조물

동굴 입구의 길가 캠프 `(30, -35)`, 북서쪽 폐신전 `(-30, -31)`, 서쪽 소형 캠프 `(-36, 27)`를 등록했다. 지상 개체 11기 중 7기가 이 세 거점에 산다. 현지 시간에 맞춰 작업대로 걸어가 장비를 손질하고, 석벽을 두드리거나 수집물을 옮기고, 화로 가까이에서 쉰다. 자리 사이를 옮길 때 건물 앞 공터를 경유한다. 전투와 장비 줍기가 일과보다 우선한다. 새 거점에는 일과를 볼 수 있도록 근접 경계 거리 4.8 m를 적용했다. 원래 초원 부대가 야간 행군을 맡고, 문지기는 석문 앞 접근로를 지킨다.

조형 석문의 개구 폭은 4.5 m, 아치 꼭대기는 바닥에서 약 4.5 m다. 문짝의 표시와 통과 여부는 기존 문지기 처치 플래그에 연결했다. 왕좌는 원형 계단과 장식 등받이를 갖추고, 왕의 머리에서 파수꾼의 흉곽으로 결속이 연결된다. 플레이어용 보수검 조립, 석문 화로, 성소 결계, 기록 상호작용은 실제 배치에 연결된다.

| 기준 | 결과 | 증거 |
|---|---|---|
| 골격 생성 | PASS | 변형 스크립트로 4개 GLB를 재생성했다. 양의 야코비안과 발바닥 기준을 확인했다. |
| 브라우저 시각 | PARTIAL | Chromium WebGL 실월드에서 세 거점과 문지기·석문, 성소를 촬영했고 실제 관절 외형을 정면·후면·사선에서 대조했다. 청색 안광과 풀에 덮였던 작업 공간을 촬영 후 보정했다. 도감 대비 세부 마감과 사용자 평가는 열려 있다. |
| 주둔과 전투 | PASS | `tests/serneld-browser.mjs`에서 일곱 유골의 작업 지점 도착, 침입 대응과 교대, 초원 매복과 밤 행군, 동일 장비 회수, 유료 재조립, 화로·문 충돌, 결계와 해방, 저장 후 재접속, 골격 GLB 누락 시 저장 복귀를 확인했다. |
| 공용 코어와 번들 | PASS | `node tools/verify.mjs core` 27/27, `node tools/build-game.mjs --check`. |
| 전역 검증 | FAIL | `db8b05b`에서도 의상 바인딩 재생성, NPC와 RENDER의 활성 범위 중복, 카메라 테스트의 `World` 누락, 카엘 월드 배치 테스트의 모듈 해석 오류가 재현됐다. |
| 전체 대륙 분포와 실기기 | NOT RUN | 세 거점은 시작 지역에 배치했다. 다른 지역의 서식지와 S22급 기기의 체감은 후속 검증 대상이다. |

## Mid-rank body review prototype (2026-12-04)

[Independent v2 study, generator, actual geometry and comparison render](../../references/skeleton-proportions/README.md#mid-rank-body-study-v2-2026-12-04). User-requested mid form only; no costumes, habitat, high-rank or gameplay replacement. Geometry checks PASS, front/side comparison rendered; user art review, in-game motion/lighting and browser/device checks remain open.

## T7 — 동굴·성소·야영지와 추가 조형 철거

사용자 요청에 따라 동굴과 지하 성소의 배치, 지형 패드, 충돌, 화로·석문·포털, 관련 개체와 보스 진행을 삭제했다. 길가 야영지·북서 폐신전·서쪽 소형 야영지의 생성물, 배치, 수리 시설과 일과를 제거했다. 체형 GLB 4개와 생성 스크립트, 복식·장병기·작업 도구·추가 안광 구현을 제거하고 PWA 목록과 카탈로그를 갱신했다. 외곽 초원에는 원본 골격을 쓰는 정찰병 3기, 기존 검과 활, 유적 기록이 남는다.

예전 성소에 저장한 캐릭터는 장비와 발견 기록을 지닌 채 시작 지점으로 복귀한다. 기존 해방 기록과 획득한 아이템은 유효하다. 이 이관은 선택 의존성인 유골 GLB 로드 전에 처리한다.

- PASS · Chromium에서 제거 지점의 등록·충돌·메시·상호작용이 사라졌음을 확인했다. 정찰병의 매복, 행군, 재조립과 장비 회수를 재검증했다. 원본 GLB 요청이 실패한 상황에서도 구 성소 저장이 시작 지점으로 이동하고 기록과 장착 아이템이 유지됐다.
- PASS · 공용 코어 27/27, PWA 시작, 번들 생성 결과 대조.
- 기존 실패 · 인프라의 NPC/RENDER 중복 범위와 `world-replacement.mjs`의 모듈 해석 오류는 수정 전부터 발생했다.

## Mid body — proportion before sculpting (2026-12-04)

User accepted only the direction of v2, not its final shape. [Stage 1 proportion-only candidate](../../references/skeleton-proportions/README.md#stage-1--mid-rank-proportion-alignment-2026-12-04) is generated independently from the retained original low rig. After proportion review, reshape skull/orbits/jaw, rib cage/spine, pelvis, limb joints and hand/foot geometry individually. Existing runtime and T7 removals preserved. Geometry PASS, CPU visual comparison PARTIAL; game/browser/animation/device NOT RUN.

## 계층별 비례 목표 수정 (2026-12-04)

[body-targets.json](../../references/skeleton-proportions/body-targets.json)을 향후 비례 기준으로 등록했다. 하급 85% 축소, 중급 현 시제품 유지, 상급 7등신. 삭제된 기존 상급 GLB 실측 5.00865등신. 상급 1.90m 및 관절 비례는 잠정 설계값. 기존 실측 기록과 런타임은 변경하지 않았다. 수치 일관성 PASS, 모델 생성·시각·게임 검증 NOT RUN.

## 계층별 비례 모델 생성 (2026-12-04)

[실제 GLB 3종과 비교 렌더](../../references/skeleton-proportions/README.md#stage-1--three-tier-actual-proportion-comparison-2026-12-04). 하급 85% 균일 축소 1.15596m, 중급 기존 1.61454m 유지, 상급 1.90051m 및 7.00186등신. 상급 목표 관절 수치, 원본 관절/색/인덱스 유지, 지면 및 치수 검사 PASS. CPU 3방향 렌더 검토 PARTIAL; 세부 조형과 게임 조명/동작/실기기 미검증. 기존 런타임 및 T7 철거 상태 보존.

## 상급형 기존 파츠 변형 (2026-12-04)

사용자가 제공한 맨몸 정·측·후·3/4 도안으로 비례와 국소 두께만 재조정. [실제 수정 전·1차·2차 비교](../../references/skeleton-proportions/README.md#high-rank--existing-mesh-reference-refinement-2026-12-04). 신규 정점·면·파츠 없음; 10,271 vertices / 20,402 triangles 동일, 인덱스·색·계층 유지, 높이 1.90m, 7등신, 지면/노멀/유한값 검사 PASS. CPU 시각 PARTIAL, 원래 치열·손발·갈비 형태 차이 남음. 팔 기본 자세를 비교용으로 낮췄으므로 게임 모션 및 실제 기기 검증 NOT RUN. 기존 비례 모델·나머지 등급·런타임 및 WORLD-002 보존.

## 사용자 표시 기반 국소 변형 (2026-12-04)

[2회 실제 렌더 및 GLB](../../references/skeleton-proportions/README.md#high-rank--user-marked-local-adjustment-2026-12-04). 흉곽 상부 아치·하부 간격·대퇴 상부·발 높이 및 너비만 보정. 초록 화살표는 요추 노출 감소로 잠정 해석. 1.90m/7등신, 10,271 vertices/20,402 triangles 및 원래 인덱스·색·계층 유지. 시각 PARTIAL, 모션/실게임 NOT RUN. 런타임 유지.


## 상급 8등신 하반신 비례 검토 (2026-12-04)

[독립 8등신 GLB 및 정·측·3/4 실측 비교](../../references/skeleton-proportions/README.md#high-rank--eight-head-lower-body-review-2026-12-04). 사용자 방향에 따라 2.10m(잠정)/8등신, 대퇴골 .3844→.5158m·정강이 .4801→.5544m, 고관절 높이 51.8→56.82%, 발 폭 및 다리 벌어짐 감소. 상체·골반·팔의 국소 형상 및 기존 토폴로지·색·인덱스 보존. 격리 JS 수치 및 구조 PASS, CPU 시각 PARTIAL, 게임 셰이더·동작·실기기·인프라 NOT RUN. 기존 7등신 모델과 런타임 유지; 사용자 평가 대기.


## 상급 조형 보강 — 종족 정체성 보존 (2026-12-04)

[수정 전·1차·2차 및 계층 비교](../../references/skeleton-proportions/README.md#high-rank--form-refinement-without-species-redesign-2026-12-04). 상급 2.10m/8등신과 하반신 피벗 유지, 어깨 간격 37.62→43.22cm, 흉곽 상부 확장·하부 수렴, 기존 두개골·사지·골반 국소 변형, 팔 자세 소폭 조정. 하악 등 새 파츠·색·토폴로지 추가 없음. 격리 JS 구조/치수 PASS, CPU 시각 PARTIAL; 실게임 셰이더·장착·동작·충돌·실기기·인프라 NOT RUN. 2차안 사용자 평가 대기, 기존 런타임 및 하·중급 유지.


## 하·중급 국소 조정 (2026-12-04)

[독립 하·중급 GLB 및 계층 비교](../../references/skeleton-proportions/README.md#minor-lowmid-rank-adjustment-2026-12-04). 하급 기존 대비 균일 95% (1.156→1.098m), 중급 대퇴골·정강이 축 직교 두께 4~12% 보강, 높이·관절·다른 메시 보존. 상급 및 런타임 변경 없음. 격리 JS 수치·구조 PASS, CPU 시각 PARTIAL; 게임·장착·동작·실기기·인프라 NOT RUN. 정확한 변형 강도는 잠정, 사용자 평가 대기.


## 중급 대퇴골 추가 보강 (2026-12-04)

[대퇴골 후속 GLB 및 비교](../../references/skeleton-proportions/README.md#mid-rank--femur-shaft-follow-up-2026-12-04). 기존 중급 대비 대퇴골 중앙 축 직교 두께 최대 35% 추가, 중앙 표본 평균 반경 26.06→35.05mm. 정강이 등 다른 메시, 키, 관절 위치, 하·상급, 런타임 유지. 격리 JS 구조 PASS, 실제 CPU 시각 PARTIAL; 게임·실기기·인프라 NOT RUN.


## 상급 뼈 표면 색채 연구 (2026-12-04)

[원본·따뜻한 아이보리·회보랏빛 아이보리 A/B](../../references/skeleton-proportions/README.md#high-rank--painterly-surface-palette-study-2026-12-04). 기존 명암을 기반으로 버텍스 색면을 재구성하고 어두운 289개 정점 보존, 9,982개 재채색. 위치·노멀·관절·비색상 바이너리 보존. PBR roughness .97 시안이나 공용 셰이더 반영 미확인. CPU 동일 조명 비교에서 색 변화 확인, 표면 매끈함은 남음. 격리 검사 PASS, 아트 PARTIAL, 게임 셰이더 및 실기기 NOT RUN. 런타임·하중급 유지.

## T8 — World squad composition and combat-only integration (2026-12-04)

User authorized distinct groups distributed across the continent, with higher density on the previously discussed northern/northeastern plateau. This step connects actual members and existing combat only. No camps, buildings, terrain edits, dungeon, sanctuary, occupation animation or new skill/economy system. Retain the original three scouts and T7 removals.

- Five affiliations (collection, restoration, defense, law, royal), independent rank and combat role, stable member and squad IDs. 14 proposed sites / 92 new members: 8 plateau squads / 72 members; six smaller exterior squads / 20 members. These are initial tuning counts, not confirmed field density. Placement checks live support, water, obstruction and local height differences, searches within 48 m, and rejects an entire invalid squad instead of placing partial or submerged members. Each squad has its own engagement bounds, shared combat slots and same-squad restoration. Existing sword, bow, staff, inventory, health, damage, recovery and allied reassembly paths are reused.
- Provisional actual rank GLBs copied from latest low-minor, mid-femur, and high-form references; high palette experiments deliberately not promoted. Original scout ivory model retained. Rank dimensions and health/power metadata supplied to existing rig and combatant; role/faction/rank visible via existing entity profile names. Optional missing rank asset falls back to original rig and original physical dimensions; rank stats retained. No claim of approved final art or combat balance.
- Groups register once on approaching a site; restore saved recruited allies even when their original group is remote. Distant groups skip idle simulation; existing item ledger/region checkpoint used. Original scout night raid and legacy liberation handling retained; new groups are residual populations, not hidden by a legacy sanctuary completion flag. Per-group daily reward/reset state is separate. Existing world and legacy save migration remain unchanged.
- PASS: direct V8 execution of exact roster/placement functions (unique IDs, intended density, all synthetic flat placements, invalid terrain/slope rejection, relocation fallback), and exact runtime function with mocked adapters (legacy scout, lazy activation, independent group targeting, duplicate prevention, distant tick suppression). Exact existing bundle suffix replacement checked. 
- NOT RUN: actual game terrain/occupancy and placement of all 14 groups, Chromium combat/rig/GLB/loot/reload and PWA, actual frame-time and resource cost after visiting many groups, device and final art. Browser regression added; user access and actual field density not yet verified. Container has no GitHub DNS access; remote connector used for source changes. Do not mark T8 complete until live checks pass.


### T8 reopened — squad discoverability and temporary inspection warps (2026-12-04)

User could fight existing skeletons but not find the other groups. Source inspection found lazy activation within 115m of unmarked nominal centers; rejected placements were not retried in-session. Executed the actual starter-world corrected height generator, road fields and triangle interpolation against all 14 sites: all 92 planned members can be placed in dry, locally walkable terrain without static obstacle queries. This confirms terrain suitability, not actual browser spawning. Added a temporary developer-menu section grouped by region, with all 14 squad labels and planned counts, a resolved observation point outside each squad, actual collision/water/visibility checks, explicit creation/registration on selection, a recoverable failure message, cached successful placement, expanded fallback search up to 72m and activation margin 145m. No canonical map labels, discovery saves, respawn reset, combat balance or terrain edits. PASS: exact terrain and placement/inspection functions executed for all 14 sites, including terrain-only line-of-sight and minimum 8m separation from a member; exact gameplay bundle suffix and module syntax checks. NOT RUN: browser, actual scene collision/visibility, real menu interaction, PWA and device. Reopen live acceptance until verified.


## Outdoor highland architecture — 2026-12-05

[Implementation and validation record](../../content/serneld-highland-architecture.md). User-authorized reference-derived surface architecture is registered in the real highlands (8 sites / 393 parts); actual terrain, geometry and batch checks PASS. Existing T8 group/visual acceptance remains open; actual browser rendering, traversal, squad placement/visibility and device cost NOT RUN. No dungeon, camp, barrier or life behavior restoration.

## Defeat ashes and loose bone fragments

The downed scout dissolves into ash and leaves the previous two-fragment reward as a visible item on the terrain at its settled position. Picking it up uses the shared world item ledger and the existing daily receipt, including receipts in older saves. The scout's actual equipped record still falls on defeat and can be scavenged. Its saved position stays available for reassembly after the body disappears, and reassembly restores the actor's visibility.

Chromium verified the fallen scout disappearing, the two-fragment ground record, paid reassembly after disappearance and scavenging of the original sword record.
