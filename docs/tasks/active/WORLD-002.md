# WORLD-002 실월드 재구조화 및 공용 물리 통합

> **2026-12-04 현재 적용 범위:** 구 카엘 전용 구조물/배치/주민·의뢰는 역사적 fixture이며 복구 대상이 아니다. 이후 BONE-001/T7의 동굴·성소·야영지 철거 결정이 이 문서의 과거 성소 유지 문구보다 우선한다. WORLD-001/T8 공용 30분 soak·7일 부하·실제 UI/사건/그룹·실기기 게이트를 현재 월드의 대응 시나리오에서 계승한다. 현재 구현/검증은 아래 최신 기록을 우선하고 이전 FAIL/PARTIAL/NOT RUN은 삭제하지 않는다.

- 기준: `jaksim0sec/sernbeld` / `main` / `26146c856cc64813b9ff52fd2f1f9fd69262316c` (2026-12-03).
- 상태: T1 직접 Chromium 스폰/이관/복귀 PASS; T2 공용 등록·질의·배치 구현 및 직접 parity PASS. 최종 브라우저/시각/성능/PWA 게이트 미완료. T3 착수 가능(독립 구현을 CI 대기로 막지 않음).
- 목표: 테스트월드와 실제 월드의 차이는 콘텐츠 데이터뿐이어야 한다. 동일 형상·입력·정책에서 동일 물리 결과를 내고 신규 맵/물체 추가 시 물리 코드 수정이 필요 없어야 한다.
- 계승: [공용 표면 개편 명세](../../knowledge/WORLD_SURFACE_REFACTOR_PLAN.md), [물리 기준](../../knowledge/PHYSICS_ENGINE_BASELINE.md), [MOTION-11261538](../archive/MOTION-11261538.md), [MOVEMENT-002](MOVEMENT-002.md), [WORLD-001](../archive/WORLD-001.md). 공용 collision registry/runtime, shape adapter, Player solver 및 테스트월드에서 검증한 동작을 우선 재사용한다. 새 엔진 도입이나 물리 계수 변경을 전제하지 않는다.
- 보존: 이동·모션·카메라·입력·전투·장비·스킬, NPC/경제/대화/거래/인벤토리·저장, 재사용 가능 모델·에셋, 테스트월드의 개발 기능 및 역사적 검증 기록. 카엘 배치와 그 배치에만 필요한 코드·콘텐츠는 제거 대상이다.
- 제외: 신규 마을의 본격적인 디자인·건축·아트 제작, 별도 합의 없는 신규 게임플레이·경제 규칙·엔진 도입. 신규 실월드는 실제 게임으로 실행 가능한 최소 기반이다.
- 점유: planned는 편집권을 주장하지 않는다. T1 시작 시 최신 HEAD 및 TRACE scope를 재확인하고 SKILL-001의 gameplay.part.js/game.js/sw.js와 랩 경로, STAT-001의 실월드/충돌 회귀와 표시 경로, MOVEMENT-002의 물리 회귀, NPC/ITEM/WORLD 관련 공용 기능 및 INFRA-001의 카탈로그 등 겹치는 경로만 순차 조정한다. 별도 T로 분리하지 않으며 다른 작업의 미완료 검증과 사용자 변경을 보존한다.

## T1 카엘 폐기 및 의존성 분리

- 카엘 전용 지형·건축·도로·랜드마크, 주민·상점·의뢰 배치, 생성·스폰·지도·저장/PWA 참조를 실제 호출 관계에 따라 공용 기능에서 분리한다.
- 카엘을 정식 플레이 경로에서 제거하고 재사용 가능한 에셋/정의와 지역 전용 인스턴스를 구분한다. 기존 저장의 지역/위치 참조는 새 유효 스폰으로 이관하고 캐릭터·소유·경제·진행을 조용히 초기화하지 않는다. 폐기 지역 전용 진행 처리에 별도 결정이 필요하면 확인한다.
- 카엘 없이 부팅 가능한 최소 실월드 및 스폰/복귀 경로를 확보한다. 테스트월드 진입 및 독립 저장은 유지한다.
- 직접 검증: 기존/신규 저장 부팅·이관·재로드, 스폰, 테스트월드 진입/복귀, 공용 등록 및 dangling reference 검사. 기존 카엘 회귀는 역사적 증거를 보존하고 동일 의미의 대체 fixture로 이관한다.
- 완료 기준: 카엘 의존성 없이 실월드 실행 가능 및 공용 기능/데이터 보존. 결과 NOT RUN.

## T2 월드 물리 및 배치 구조 통합

- 실월드와 테스트월드의 생성/등록/수명주기, 지형/형상/수역과 표면 질의를 비교한다. 기존 공용 registry/runtime 및 shape adapter를 단일 권위로 사용하고 맵 ID/전용 좌표/렌더 이름 기반 물리 분기를 제거한다. 형상, 재질/표면 정책, actor profile 차이는 데이터로 명시한다.
- 지형·건물·바위·나무·수역의 공용 배치 규격: stable ID/region/transform, shape, support/block/climb/mantle/nav/camera/water, decorative 및 제거/지역 수명주기. 렌더·물리 transform은 같은 배치 원본에서 파생하고 LOD가 물리를 바꾸지 않게 한다. 모든 시각 메시를 자동 고체로 취급하지 않는다.
- 보행·단차·경사·미끄러짐·낙하·착지·등반/턱 오르기·수영/출수, NPC 경로·카메라·IK가 같은 표면 원본을 목적별 명시적 filter로 소비한다. 기존 모션·전투·입력은 불필요하게 재작성하지 않는다.
- 직접 검증: 양쪽 실제 월드에 동일 형상/transform/정책/profile/고정 tick/입력을 배치하여 접촉·법선·지지·위치·속도·상태 전환을 명시한 오차 내 비교한다. 30/45/60/90도 경사, 계단/턱, 복합물, 곡면/바위, 입출수, 카메라 경계를 포함한다. 등록 누락/중복·렌더-물리 불일치·지역 제거/재등록을 검사한다. 같은 Player 클래스를 호출하는 것만으로 parity를 인정하지 않는다.
- 완료 기준: 동일 조건 물리 결과 일치, 공용 등록 작동, 맵별 물리 override 제거 또는 검증된 공용 adapter로 이관. 결과 NOT RUN.

## T3 신규 실월드 기반 구축 및 통합 검증

- 공용 등록 규격으로 자연 지형·수역·건축/자연물·NPC·전투 엔티티를 실제 월드에 구성한다. 최소 동선·스폰/복귀·상호작용·전투·저장을 연결한다. 신규 마을 완성 디자인은 후속이다.
- 카엘 전용 TODO는 폐기할 배치 요구와 보존할 공용 기능 검증으로 구분한다. 카엘 신규 제작은 보류하고 역사적 기록은 유지한다. 생활 세계 30분 soak, NPC 대화/의뢰/경제, 이동/전투 및 기존 실기기/성능 게이트는 새 실월드로 의미를 보존해 이관한다. 미확정 콘텐츠를 임의 승인하지 않는다.
- 직접 검증: 실제 게임 부팅, 두 월드 진입/복귀, 이동·등반·수영·전투·NPC·거래·인벤토리·저장 E2E. 물체를 새 위치/회전/지역에 배치해 solver 변경 없이 작동하는지 확인하고 렌더-충돌 overlay 및 실제 시각/조작을 확인한다.
- 완료 기준: 신규 실월드가 공용 런타임으로 실행 및 확장 가능, 주요 기존 기능과 저장 유지. 결과 NOT RUN.

## 전체 최종 게이트

| 요구/보존 기준 | 검증 방법 | 결과 |
| --- | --- | --- |
| 공용 물리·양쪽 월드 parity | player-physics, world-collision-runtime, world-collision-browser 및 동일 fixture 비교 | NOT RUN |
| 실월드 생활·전투·저장·테스트 기능 | world-playability 대체/확장, NPC/경제/저장·lab 회귀, 실제 Chromium | NOT RUN |
| 시각·조작·성능 | 충돌 overlay/영상, 모바일 터치, S22급 프레임 및 장기 실행 | NOT RUN |
| 통합 | check-infra, 관련 verify/CI, 번들/PWA/오프라인 및 원격 main 확인 | NOT RUN |

[단계 규약](../INDEX.md#t-분할과-진행-기준) 및 [검증 정책](../../validation/VALIDATION_POLICY.md#단계-검증과-최종-게이트)에 따라 각 T 직접 검증과 최종 게이트를 분리한다. 기존 실패·미실행은 PASS로 바꾸지 않는다.

다음 주소: `WORLD-002/T3`. T2 공용화 직접 검증 통과, 아래 최신 진행 기록 참조.

### T1 부분 구현 — 저장 좌표 이관 (2026-12-03)

- 기준 main: `23fef3b882b618e54854d18e74261d1a8f427c2c`. `Save.load()`는 `sernbeld.save.v1`의 v1 데이터를 fresh 값과 병합하고, 기존 시작 경로는 `pos`를 그대로 복원한다. 지도는 `waypoints`, 채집은 `picked`를 지역 구분 없이 소비한다. 카엘과 신규 배치 사이에 위치/발견/채집 상태를 그대로 재사용하면 충돌하거나 잘못된 위치에서 시작할 수 있다.
- `src/core/world-location-migration.js`: 실제 신규 실월드에서만 호출할 순수 이관 함수. 기존 `pos/yaw/waypoints/picked`를 `retiredKaelLocation`에 복제 보존하고 활성 위치를 초기화한다. 새 layout ID를 명시적으로 받아 동일 layout 재로드 시 무변경, 알 수 없는 layout/기존 archive 충돌은 실패한다. 다른 저장 필드는 유지한다. 새 월드 ID와 지역 전용 진행 처리 정책은 아직 결정하지 않았다. 활성 웨이포인트/채집 기록을 별도 보관하고 초기화하는 것은 전체 배치 교체를 가정한 제안이며, 유지할 장소가 확정되면 이관 규칙을 보완한다.
- **직접 단독 검증 PASS**: Node 22.16.0에서 `node --experimental-default-type=module tests/world-location-migration.mjs`, 두 파일 syntax check. 기존/신규 저장 fixture, 원본 불변, 위치 기록 보존, 캐릭터/재화/인벤토리/스킬/진행/NPC 상태 필드 유지, 직렬화 후 동일 layout 재호출, 잘못된 layout 거부 검증. 실제 Save.load/Save.write 연결 및 실제 브라우저 부팅은 NOT RUN.
- 실제 호출 경로 확인: `region.part.js`의 SERNBELD 배치/장소/스폰/텔레포트, `terrain-runtime.part.js`의 townHeight/STAIRS/heightFn, `gameplay.part.js`의 buildKael/buildKaelRoads, WorldCollision 등록, NPC NavGrid/실월드 living runtime 및 gather source, 지도·복귀 라벨·저장 위치 복원. `terrain-patch.part.js`의 데이터, HTML/PWA 및 실제 카엘 전용 콘텐츠를 다음 통합에서 함께 검사해야 한다.
- 현재 런타임은 수정하지 않았다. 신규 월드 생성 및 유효 스폰 검증 이후, 실월드 boot 경로에만 이관을 연결하고 실제 유효 위치가 확정된 후 persist해야 한다. 기존 지역 진행/경제/의뢰/NPC 상태는 이 단계에서 삭제하거나 변환하지 않았다. 랩 저장 독립성도 실제 재검증 필요.
- 점유: 이번 변경은 새 순수 모듈/테스트와 WORLD-002 기록만 점유한다. 기존 활성/blocked scope의 상하위 중복을 수동 비교하여 0건 확인. SKILL-001 (gameplay/game.js/sw.js 및 lab 테스트), MOVEMENT-002 (player-physics/world-collision-browser), STAT-001 (world-playability/world-collision-runtime)의 점유는 그대로 보존했다. 전체 check-infra, bundle, PWA, CI 및 실제 게임 검증 NOT RUN: 이 세션 실행 환경에서 github.com DNS 해석/clone 불가, 커넥터 읽기/쓰기만 가능.
- 향후 통합 예정 경로(점유 아님): `src/world`, `src/render/world-render.part.js`, `src/gameplay/gameplay.part.js`, `src/core/world-collision.js`, `src/core/world-collision-runtime.js`, `src/core/world-collision-legacy.js`, `game.js`, `sw.js`, `tests/world-playability.mjs`, `tests/world-collision-runtime.mjs`, `tests/world-collision-browser.mjs`, `tests/player-physics.mjs`, `tests/gesture-lab-browser.mjs`, `tests/lab-encounter-browser.mjs`.
- 판정: PROTOTYPED / PARTIAL. T1 완료 아님. 카엘은 여전히 정식 경로에서 실행된다. 다음 주소는 WORLD-002/T1 유지.

### T1 실월드 전환 구현 (2026-12-03)

- 정식 boot는 `sernbeld-starter` / `starter-v1`로 전환한다. 임시 자연 지형, 원점 기준 12m 평탄 시작 구역 및 웨이포인트를 제공한다. 이는 T1 실행 기반이며 마을 디자인·콘텐츠 승인이 아니다. 신규 주민/상점/의뢰 배치는 T3 대상이며 현재 0명이다.
- 지형·Player·충돌체 공용 등록 후 안전한 지상 스폰을 검증하고 이전 좌표·웨이포인트·채집값을 별도 보존한 뒤 저장한다. 기존 캐릭터·장비·재화·지역별 NPC/경제/의뢰 상태는 삭제하지 않는다. 폐기된 지역의 일과와 요청은 현재 비활성으로 보존한다. 잘못된 layout 또는 스폰 실패는 이관을 중단한다. 재접속은 새 좌표를 유지한다.
- 카엘 배치·지형 델타·GLB·생활 콘텐츠는 정식 boot/지도/PWA 요청에서 제외한다. 기존 카엘 전용 빌더와 레이아웃 정의는 역사적 회귀에만 남으며, 테스트 전용 HTTP 응답 fixture에서만 활성화한다. 정식 런타임에 카엘 선택 URL은 추가하지 않았다. 카엘 지형 패치 fragment는 번들에서 제거했다. 새 월드의 동작 랩 복귀·사망 스폰·첫 안내·지도는 시작 지역 기준이다.
- 직접 V8 격리 실행: 실제 vendored Three·지형 생성·공용 collision registry·Player와 새 이관 테스트 383 assertions PASS. 이전 카엘 Node 시편 로직도 동일 방식으로 실행하여 7 장소·9 계단·3 벽·점프/착지·3 traversal PASS. 플랫폼 어댑터를 사용했으며 Node/Chromium 실행 결과라고 주장하지 않는다. 원본 fragment 연결과 game.js 재생성/전체 V8 구문 분석 확인.
- 새 실제 브라우저 테스트는 fresh/legacy boot, 저장 이관, 구 지역 자산 요청 배제, 모션 랩 출입/좌표 복원 검증을 world-playability에 연결했다. 기존 카엘 collision/roads/NPC/50인 렌더·성능·WebGL 검증은 별도 fixture로 보존; production cold start/PWA 검증은 새 월드 기준으로 바꿨다. 해당 Chromium 테스트 및 PWA/CI 실제 결과 NOT RUN 또는 미확인. 카엘 시대의 미완료 공용 기능/30분 soak/실기기 게이트는 삭제하지 않고 새 실제 콘텐츠가 있는 T3에서 재검증한다.
- 점유: 최신 main 기준 SKILL-001, MOVEMENT-002, STAT-001, NPC-11252115에서 실제 수정한 공유 경로만 WORLD-002로 인계했다. 기존 작업의 next와 미완료 판정은 유지했다. 카탈로그 전체는 INFRA-001 점유를 보존한다; 임시 런타임 layout은 별도 승인 자산이 아니다.
- 종료 판정: 구현 완료 범위와 실제 검증을 분리한다. 실제 새 실월드 Chromium 부팅/재접속 및 lab 복귀 직접 게이트가 통과하기 전까지 T1 PARTIAL, T2 착수 준비 완료로 기록하지 않는다. 기존 기록은 당시 증거로 보존한다.

### T1 후속 증거 및 T2 구현 (2026-12-03)

- 이전 main `5e273f9e9d48356a7e7267eefafe5051d9c0deaf`의 [실제 CI](https://github.com/jaksim0sec/sernbeld/actions/runs/47031986327)에서 world-playability, world-collision/legacy/surfaces/runtime, player-physics, world-performance, gesture-lab-browser, mobile-controls-browser 직접 결과 PASS 확인. T1 fresh/legacy 부팅·저장 이관·재접속·랩 복귀 게이트 PASS. 동일 실행의 world-collision-browser(바위 traversal/posed contact), combat-rotation-browser FAIL은 해결된 것으로 간주하지 않는다. 전체 PWA 및 최종 CI 상태 미확인.
- T2: 기존 공용 collision registry/runtime과 Player solver 유지. 분석 지면 등록에서 특정 지역 이름 제한 제거; 실월드 높이장과 랩 지형/수역 provider를 공용 installWorldGround로 연결. 랩의 전역 playerTerrain/sample/stairSurface/waterLevel 교체 제거. 카메라는 등록 삼각형 ray, nav는 활성 등록 shape 및 mesh support를 사용한다. 수역 질의, 지역별 등록 카운트, 등록 제거/레거시 spatial index 정리 및 region lifecycle 연동. 물리 계수와 모션/전투 규칙은 변경하지 않았다.
- world-placement.js: 지역/stable ID, transform, 형상, 명시적 표면 정책 및 장식/수역 검증. 실월드 region.placements와 랩 box/ramp/curve/mantle에서 동일 배치 경로 사용. batch 중복/부분 실패 rollback 및 제거, mesh transform과 collision transform 공유. 기존 자연물 instancing 및 카엘 역사적 fixture의 호환 adapter는 유지; 모든 모델의 시각/LOD 검증 완료라는 의미는 아니다. PWA v250에 모듈 추가, game.js 재생성.
- 직접 격리 V8(플랫폼 API shim, 실제 소스/Three/Player 실행): world-collision-runtime 12,381 assertions PASS, player-physics 57,757 assertions PASS. 새 world-placement-parity: 실제 지형 및 랩 provider, 렌더 정점·등록 shape·Player 고정 tick, 30/45/60/90도 경사·계단·복합물·곡면·바위·수역 9 cases, 6,124 checks / 7,442 비교, 최대 오차 1.700e-13 < 0.004 PASS. 회전 바위 bounds는 변환된 실제 정점으로 비교(회전 전 AABB의 재변환에 의한 과대추정 제거). 제거/재등록/잘못된 배치/중복 검증 포함. V8 단독 실행을 실제 Chromium이나 성능 측정으로 바꾸어 주장하지 않는다. 신규 parity를 world-playability Node 및 실제 fresh/랩 Chromium 경로에 연결했으나 새 SHA에서 Chromium은 아직 미실행.
- TRACE: 기존 WORLD-002 점유 및 신규 실제 편집 경로를 확장, STAT-001에서 tests/world-collision-runtime.mjs만 이전; 해당 작업 검증 의무 유지. 소스/번들 구문 검사 PASS. 직접 게이트 충족 범위로 T3 진행 가능; 실제 브라우저/실기기 실패·PWA·전체 CI·생활 세계 soak 및 시각 승인 최종 게이트는 여전히 열린다.

### T3 — 신규 실월드 최소 구성 및 공용 런타임 연결 (2026-12-03)

- starter-v1의 기존 지형·해안·스폰 유지. 공용 배치 8개(거래대, 작업대, 쉼터, 바위, 턱), 주민 2명(상인/대장장이), 안정 ID 길뚝쑥 3개, 기존 녹슨 파수꾼·잔뢰술사 archetype 2명 배치. 임시 시설/주민/전투 위치와 납품 조건은 기존 콘텐츠·정책을 재사용하는 검증용이며 신규 마을 아트 승인이 아니다. 물리 solver/계수 변경 없음.
- 기존 Townsfolk/Society/Inventory 및 living-world registry/runtime을 실제 시작 지역에 연결. 퇴역 livingWorld root를 retiredKaelLivingWorld에 원본 그대로 보존하고 활성 root를 신규 지역 ID로 구분. request/operation ID 충돌 방지를 위해 이전 nextSerial을 이어받는다. 기존 NPC 상태·소유·재화·의뢰·장비·캐릭터는 보존. 기존 위치가 새 고체와 접촉하면 스폰으로 복귀. 기존 상인 ledger 및 일회성 납품 정책 재사용; 예약된 퇴역 작업의 자동 해제 정책은 추가하지 않았다.
- 실월드 opponent는 기존 lab combatant/encounter/공용 판정·반응·지면 질의 사용. combatant의 actor 충돌 registry 필터를 regionId 인자로 일반화(기본 motion-lab 유지), 신규 상대를 기존 WorldRegions에 등록하고 player 팀 및 actor 접촉 연결. 검증용 상대는 지역 재시작 시 재생성되며 정식 몬스터 리스폰/보상/HP 영속 정책은 미확정이다. 기존 랩 독립 저장 및 UI는 변경하지 않았다.
- 직접 실행 증거: 격리 V8에서 배치/주민/장소 참조/채집/전투 배치 bounds 및 신규 scheduler state 이관·원본 보존·멱등/serial 10 checks PASS, 실제 living-world registry의 신규 정의 등록 PASS, 정규화한 번들 및 combatant 구문 검사 PASS. 원본 gameplay suffix 일치 확인 후 bundle 재생성. Node 전체 검증이나 Chromium을 실행한 결과가 아니다.
- 실제 Chromium 회귀에 신규 시설 collider, 주민 위치·offer, 상대 registry, 퇴역 scheduler 이관, 의뢰 수락/제출·상점 매매 및 랩 왕복 저장 보존을 추가; cold-start/PWA 기대 주민 수 변경, 캐시 v251. 테스트는 작성했으나 이 세션에서 실행하지 못했다. 기존 바위 traversal/posed contact 및 combat rotation 실패 유지, 최신 실제 부팅·이동·등반·수영·전투 입력/피격/시각·30분 soak·모바일·성능·PWA·check-infra/CI 미검증. 기술 게이트와 사용자 시각 승인은 미완료.
- 점유: STAT-001에서 공유 combatant 파일만 WORLD-002에 인계. STAT 기존 검증 및 나머지 점유 유지. 신규 실월드 재구조화 완료 판정은 실제 검증 이후. T3 INTEGRATED / PARTIAL; next WORLD-002/T3 최종 직접 검증 및 통합 게이트.

### 후속 수정 — 세른벨드 본래 월드맵 복구

- `55be23b`의 변경 범위를 바로잡아 세른벨드의 섬 윤곽, 고원, 해변, 하천, 야외 도로, 꽃밭, 소도·원경 섬과 에테르 대수를 기존 지도 정의에서 다시 읽는다. 카엘 항구·수도원·회랑의 구조물과 전용 평탄화, 도로 배치, 주민·의뢰는 역사적 fixture에 남는다.
- 시작 구역과 세르넬드 전투·성소, 공용 물리, 현재 지역/저장 ID를 유지한다. 이전 저장 기록에서 복구 가능한 야외 웨이포인트만 지도에 되돌린다. 해체된 구조물에 의존했던 좌표는 보관 기록에 남긴다.

### 후속 수정 — 사용자 보정 지형 복구

- `55be23b`에서 실월드 높이 함수가 사용자 보정 델타를 제외하도록 바뀌었고, `39ab535`는 섬의 기본 배치만 복원했다. 기존 5m 보정 데이터 `src/world/terrain-patch.part.js`를 그대로 다시 번들에 넣고 정식 월드 높이 계산에 연결했다. 카엘 배치, 건물, 전용 평탄화는 기존 역사적 검증 경로에만 적용된다.
- 현재 시작 구역 안에서는 12m 지면과 기존 시설·상호작용 좌표를 유지하고 경계 바깥 20m에서 보정값을 부드럽게 적용한다. 렌더·지도·충돌은 같은 높이 필드를 소비한다. PWA 캐시는 v261.
- PASS · Chromium 신규/기존 저장 부팅, 스폰·랩 복귀, 카엘 에셋·충돌 배제. 서쪽 들판·남쪽 산·북동 고지의 렌더 지형과 충돌 높이를 보정 수치와 대조했다. 공용 배치 parity 9종 및 코어 27/27 통과.

### 후속 수정 — 지형 이동 중 GPU 버퍼 재생성 감소

- 기준 `44afa35`. Chromium SwiftShader 780×360 모바일 뷰포트와 중간 그래픽에서 시작 지점, 서쪽 들판, 남쪽 산, 북동 고지를 오갔다. 프로파일에서 WebGL 제출과 새 지형 메시 구축이 확인됐다.
- 기존 LOD 선택으로 필요한 메시 외의 최근 메시를 최소 16개 보유한다. 메시 제거 시 다른 메시가 공유하는 인덱스 버퍼를 삭제하지 않는다. 지형 인덱스는 최댓값을 수용하는 16비트 형식으로 저장한다. 카메라 및 그림자 시야 검사에는 정적 지형 메시 전체를 포함하는 월드 좌표 경계 상자를 쓴다.
- 같은 경로의 지형 메시 생성은 186회에서 122회로 줄었다. 같은 자세·조명에서 시작 지점·서쪽 들판·남쪽 산을 기존 구 경계와 새 상자 경계로 다시 렌더했으며 픽셀이 동일했다. 들판과 산에서 각각 8,712개 삼각형 제출을 줄였다. 실제 모바일 FPS는 미측정이다.


### 2026-12-05 — Terrain pit and skeleton-highland vegetation correction

- Confirmed: the road falloff exceeded the 70m distance field, creating narrow drops of 21–31m along the truncated boundary. Cap falloff at the actual field extent, preserving road center grades and the original authored height patch.
- Full 1025 × 1025 current-world heightfield audit after road correction: priority-flood using sea/coast, river corridor, road center and starter pad as protected drainage seeds. Selected dry closed basins with >=3m depth, >=0.9 local grade, <=5000m² area and <=130m extent. 67 basins / 4333 vertices corrected by sparse positive centimetre offsets (no replacement of the user sculpt, no runtime flood, no changes to protected vertices); max offset 22.27m. Residual depth 0.1m target; 0 qualifying basins remain on reanalysis. Broad natural valleys and water deliberately excluded. Thresholds are provisional visual choices, not user-approved measurements.
- Northern/northeastern plateau: up to 88% deterministic tree thinning, blended over the highland margins and corrected terrain. On the same repaired heightfield, core tree candidates 1394→169, outside the thinning zone 5356→5356; rocks exactly unchanged relative to unthinned scatter. Mushroom availability can change with retained trees; full saved gathering-node and squad/ruin placement regression NOT RUN.
- PASS: actual source heightfield audit and deterministic scatter in isolated JS; start height 12m; protected repair vertices 0. Browser/actual visual inspection, movement/collision, mobile performance, deployment and full CI NOT RUN; retain WORLD-002 final gates and BONE-001/T8 actual placement checks.


### Starting town — original architectural candidate (2026-12-05)

- A limewash-and-timber trade court below a residential garden quarter, with asymmetric civic hall, flared roofs, open shop and smith bays, fountain, planted streets, and two routes to the upper promenade. No inherited Kael or provisional town geometry. Island height patch, region/layout ID, spawn, resident/service and gathering IDs retained; provisional encounter moved north. Guild/inn/bakery/outfitter service behavior and house interiors are not implemented.
- Integrated via shared placement and collision; decorative geometry is not registered as collision. Scoped palette and material batching; generated bundle suffix parity checked, PWA cache advanced. Direct isolated JS: 1568 placement definitions, 122 solids, normalized unique IDs and material format PASS; eight existing ground-level points checked against solid box footprints (not a player simulation). Actual game Chromium render, movement/steps/ramps, transactions, night atmosphere, mobile performance, user visual approval, full CI and infrastructure check NOT RUN. Direct clone/DNS unavailable.
- Remaining: actual game eye-level/wide/night views, visual iteration, walking and NPC/encounter regression, lighting quality, service completeness, mobile performance. Retain WORLD-002/T3 and all prior gates; no completion declaration.

- Geometry-only visual diagnostic on e44db92: instantiated actual vendored Three geometries and authored transforms (32,350 nondegenerate triangles including proxy ground), projected with a depth-buffered CPU renderer from two street-level viewpoints, a wide view and a night proxy. Actual island terrain, game shading, shadows, NPCs and real night lighting were absent. The open spacing read as isolated buildings; the roof vocabulary was repetitive and emissive panes alone did not establish convincing night ambience. Result PARTIAL, not visual approval.
- Follow-up: frame the square with new street-facing infill, guild annex, taller lantern silhouette, north lane frontage; differentiated inn guest bay/secondary gable, bakery oven, outfitter display recesses, shuttered homes and additional paving. 2047 definitions / 152 solid definitions normalize; eight preserved position checks PASS. The revised appearance and actual game night lighting remain unverified. The architecture still uses authored procedural components, not bespoke sculpted meshes. Do not close the visual gate.


### 2026-12-06 — v14 actual starter town integration (PARTIAL)
- Production starter region places the uploaded v14's 121 original buildings, 12 streets, four plazas and nine fields at southwest candidate (-650,550), yaw -45 degrees, preserving authored local coordinates and original procedural facade/texture kit. Uses actual terrain, scene, clock, collision registry, character models, Townsfolk and Society; not the HTML renderer. Old origin candidate meshes removed; origin pad and independent encounter retained. Three exterior approaches receive narrow grade correction, not blanket terrain flattening.
- 13 resident definitions: original merchant/smith IDs retained, eleven additional residents, work/home anchors, guild and inn services through existing Society; local guild board templates reuse existing item ledger. Other occupations are dialogue/activity only. Fresh/legacy saves spawn at entrance; old starter local coordinates migrate once, other positions and inventory retained. PWA cache version 291.
- Isolated vendored Three geometry execution on flat test ground: 121 buildings, 184 meshes, 755 normalized collision specs, 2,244,163 finite vertices; canvas API shim (not visual or GPU test). Actual terrain orientation and anchor height checks run separately. Browser/mobile performance, navigation paths, service E2E and CI not yet verified; roofs/props are approximate collision proxies and interiors remain closed. No art approval or completion declaration.


### 2026-12-07 — v14 settlement functional remediation (PARTIAL)
- Root cause: rendered barrels, crates, planters, furniture, workbench, wood/hay piles, noticeboards, porch/stall posts and tower/forge extensions lacked explicit solid placement registration. Added stable per-building prop proxies via existing collision registry. No global solver changes or arbitrary render-mesh collision. Decorative foliage, textiles and small display goods remain nonblocking by design. Proxies are approximate and deformation/terrain/contact need browser verification.
- Retained 13 stable resident IDs including vendor/smith ledger identities; assigned independent names to vendor/smith, distinct occupation dialogue/personality and varied schedules to existing residents, and explicit home/workplace building ID metadata. Existing place aliases and runtime interaction contracts retained. This metadata is not yet an exhaustive 121-building owner/service registry. Actual navigation connectivity, unresolved anchors, interior access, remaining building assignments, occupation services and independent NPC appearance are still open. No claim of full settlement completion.
- PWA cache v292. Connector source inspection, exact replacement checks and isolated V8 syntax parsing (imports/exports stripped); no local clone/Node/Chromium/device execution in this turn. CI and runtime validation pending. Next: WORLD-002/T3 prop contact and route regression on actual terrain; complete building-by-building purpose, occupants, economic capabilities and saved NPC integration.

- Additional registration: all 121 authored buildings now have explicit purpose, resident/worker IDs and public-service status in the live region layout. Added 22 named residents with distinct occupations, personalities, dialogue and building-derived work/home anchors to the existing 13 (35 total). Staffed shops, stalls, workshops, farms; linked annex barns and second guard post to responsible workers. Residential buildings without registered occupants remain unoccupied/private, not fictitiously staffed. New workers use existing Townsfolk behavior; additional merchant/crafting capabilities and interiors NOT implemented. Names, roles, occupancy and schedules are provisional design decisions. Source regression expectations updated for 35. Isolated V8 actual layout data PASS: 121 buildings, 35 unique resident IDs/names, finite schedule anchor references, complete purpose/owner links and all shop/workshop/stall/farm/guard/barn workers. Does not demonstrate route reachability, contact, model residency, trades or device performance. PWA v293; browser/CI NOT RUN at edit time.


### 2026-12-08 — approved blacksmith V10 and shared Broken-color Oil architecture (PARTIAL)
- Approved original 9,103,960-byte GLB transferred in 12 binary parts; all Git blob SHA-1 values independently matched local original. Original SHA-256 eda4c7038805cf13a28e20a6c56aaf8878835147da88179cace5e8d9c22faa5e. Eight exact PNG maps also independently matched. Manifest and generic loader validate size/header and SHA-256 in secure browser context. No GLB rewriting, custom building shader, or duplicate active light.
- Runtime v14 town calls existing GLTFLoader; replaces smithy_01 at original plot and rotation with unit-scale GLB, +1m local Z offset, sampled foundation and approach steps, individual structural/prop collision proxies and anvil contact. Old full-building collider omitted only on successful asset load. Existing role/ID/save contracts unchanged. Contact height acceptance widened for original anvil; actual route/gesture reach remains unverified. Shared nearest 4-light pool receives authored forge/lantern candidates; animated clip retained.
- Other v14 buildings reuse original pigment PNGs with neutral structural masks for tile, stone and boards and normalized existing tint. Existing false window backing stays opaque; actual V10 glass remains Lite. PWA v327 includes assets. [Architecture art contract](../../contracts/ARCHITECTURE_BROKEN_COLOR.md).
- PASS: original split and texture blob hash parity, source replacement anchors and generated bundle suffix parity. Actual browser load/visual/terrain/contact/collision, CI and mobile/PWA performance NOT RUN at edit time. Original V10 standalone approval does not close runtime gates; old kit is explicit fallback on loading failure. Other regions' ruins and natural surfaces unchanged.


### 2026-12-08 — V10 reusable architecture kit (PARTIAL)
- Reuse exact original V10 geometry/UV/material inputs: barrel, crate, woodworking bench, rectangular window frame and wall lantern. Connected to actual v14 town assembly; originals/IDs/layout/colliders/contact surfaces retained, source GLB not changed. Uses chunk batches, no extra texture requests, shared 4-light pool. Lanterns on selected public service facades; night-only light candidates and static flame for reused fixture. Original smithy animation retained. Legacy opaque window backing deliberately unchanged.
- Local analysis of actual supplied GLB: source material/node names, selected triangle counts and complete-triangle crop boundaries checked; V8 syntax check for both modules PASS. Browser, device, actual visual equivalence/contacts, transparency and performance NOT RUN. PWA 329. [Contract](../../contracts/ARCHITECTURE_BROKEN_COLOR.md#v10-재사용-모듈-키트-v1-2026-12-08).

- Follow-up actual source geometry execution: decoded the required original GLB binary parts from main and instantiated the vendored Three geometry with placeholder material texture objects. `createArchitectureKit` returned all 5 assets (632/288/660/352/220 triangles, 2,152 total), finite positions and normals. PASS for extraction/normalization, not GLTFLoader image decode or WebGL. Added reproducible `node tests/architecture-kit.mjs` (not run in local Node; connector isolated V8 equivalent executed). Initial isolated loader initialization lacked AbortController; supplied a test-only shim. Browser and device gates remain open.

### 2026-12-08 — World-coordinate vegetation density fields
- Shared `region.vegetationDensityFields` accepts center XZ, inner/outer radius, patch size and threshold; overlapping fields intersect. Starter town uses authored square transformed into world coordinates (22m inner, 145m outer, ~6m primary patches, cutoff .65). Outside zones the shader preserves existing behavior. Grass and decorative flowers share the early coverage mask; existing road/slope/height/distance masks, seed buffers and frustum culling remain unchanged. This does not reduce allocated instance counts; GPU work reduction is unmeasured.
- Added regression assertions for field packing, empty/overlapping fields, invalid radii, and shader wiring in vegetation-culling.mjs. Connector-side isolated helper/seed tests passed; actual GLSL compilation, visual patch distribution, mobile performance and CI remain pending. WORLD-002/T3 remains PARTIAL; all other gates retained.
