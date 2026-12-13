# 세른벨드 전역 TODO

프로젝트 전체에서 아직 해야 할 일, 미완료 검증, 알려진 문제와 후속 개발 과제를 자연어 체크리스트로 관리한다. [현재 상태](CURRENT_STATE.md)는 구현 사실의 색인, [TRACE 작업 기록](../tasks/INDEX.md)은 개별 작업의 진행·범위·검증 원본이다. 이 문서는 다음 할 일을 찾는 전역 진입점이며 상세 계획이나 상태를 중복 관리하지 않는다.

## 운영 규칙

- 사용자가 요청한 작업을 우선한다. 완료 후 작업 여유가 있거나 다음 과제가 정해지지 않았을 때 이 문서를 확인한다. 여유 없이 종료하거나 작업 중일 때는 별도 착수를 강제하지 않는다.
- 위에서부터 우선 검토하되 최신 sernbeld_main, 작업 상세, 실제 검증 결과와 의존성·점유 범위를 확인한 후 지금 처리 가능한 항목을 선택한다. 진행 중인 다른 작업을 침범하지 않는다. 미합의 기능·디자인·비호환 변경은 제안으로 남기고 자의적으로 적용하지 않는다.
- 작업 도중 발견한 미해결 문제, 누락된 요구, 미완료 검증, 후속 과제는 종료 전 여기에 한 줄로 기록하거나 기존 항목에 연결한다. 중복 항목을 만들지 않는다. 장기·다단계 작업은 TRACE ID 및 상세 기록으로 연결한다.
- 각 항목은 실행할 일과 완료 판단 기준을 명시한다. 이미 해결된 항목은 최신 근거 확인 후 완료로 표시하거나 완료 기록으로 옮긴다. 부분 완료·실패·미실행을 완료로 처리하지 않는다. 과제 삭제나 우선순위 변경으로 미완료 요구를 숨기지 않는다.
- 우선순위는 잠정 운영 순서다. P1은 기존 기능·검증 안정화, P2는 확정 방향의 콘텐츠·품질 보강, P3은 여유 시간의 기반 개선이다. 사용자 지시가 우선한다.
> 2026-12-04 정리: 과거 카엘 전용 배치와 철거한 해골 거점은 실행 대상이 아니다. 기존 승인·실패·미검증 증거는 상세 기록 및 [정리 전 TODO 원본](https://github.com/jaksim0sec/sernbeld/blob/3a833beb73acade39e60172b8b7b238a21b7c4ca/docs/core/TODO.md)에 보존한다. 공용 검증은 동일 조건·SHA의 증거를 공유하되 서로 다른 완료 기준을 면제하지 않는다.

## sernbeld_main · 현재 최우선
- [x] [SHARED-001/T1](../tasks/active/SHARED-001.md): 공용 권위 실행기, 엔티티/명령/정수 RNG/저장과 원본 대장간 연결의 실제 수직 슬라이스; 공통 Linux/WASM/Android 검증. M1 완료(과거 M2 범위 검증 기록, 현재 T2 재개): [CI 47990753587](https://github.com/jaksim0sec/sernbeld/actions/runs/47990753587). 이전 NATIVE-001 parity 실패와 실제 재질/리그/기기 게이트를 계승한다. [문서 색인](TRACE_DOCUMENTS.md)과 [자산 원장](ASSET_PRESERVATION.md)을 이식 입력으로 활용한다.
- [ ] **[SHARED-001/T2 재개](../tasks/active/SHARED-001.md#t2-verified-checkpoint--2026-12-09)**: 2mm 궤적 오차 초과 재현/lockstep 및 원본 지형 등록 검증, 대규모 충돌 성능 회귀, 원본 등반 플래너·카메라 기준 입력·렌더 보간/계단 완화·원본 모션 계승, 남은 실제 플랫폼/실기기 게이트. 패치 적용·108만 충돌 쿼리·독립 회귀 13개·Native/WASM 및 ARM64 확인은 완료 기록 참조. 사용자 합의: 물리·등반/수영 우선 → 원본 조작 의미 복원 → 관련 게임플레이 상태를 소비하는 단일 공용 카메라 계층 및 표현 복원. 사용자 지적 5개(이동 방향·부분/완전 관통·자동 등반·카메라 자동 회전·계단 끊김) 및 전투/수영/등반 카메라 전환 보존: [개별 회귀 합격 기준](../tasks/active/SHARED-001.md#t2-user-reported-regression-acceptance--2026-12-09). 2026-12-10: [고원 원본 활성화·V10 압축·지붕/외곽 지형 후보](../tasks/active/SHARED-001.md#2026-12-10--verified-highland-activation-and-exact-source-kit-compaction). 고원 후보 Chromium PASS, 활성 패키지 재검증·V10 실제 재질/거주·비용·지붕 양면/외곽 오차 검증 미완료. 승인 Web V1 및 기존 저장 유지. [고원 재검증·외곽 원본 수식 이식](../tasks/active/SHARED-001.md#2026-12-10--packaged-highland-regression-and-exact-outer-authority): 고원 패키지·지붕 직접 검증 PASS, 외곽 18,400 원본 비교 PASS; 신규 외곽 통합·렌더 및 V10 비용 검증 대기. [V10 패키지 승격·외곽 LOD](../tasks/active/SHARED-001.md#2026-12-10--v10-packaged-promotion-and-source-conforming-outer-lod): 단독 마을 V10 거주/비용 및 지붕 복원 PASS, 외곽 정확 권위 PASS. 최신 48587883788: 기존 손목 접촉·26개 경로 물리 해시 및 보존 지표, 외곽 독립 오차 6.58cm, 정확 LOD/해제, 일반 Chromium 및 Android PASS. 48595258535 실제 고밀도 복원/렌더/LOD 비용·해제 및 리그 PASS. 통합 Web 기본 지역 v5 승격, v2/v3/v4 기존 저장·경로 보존. 새 기본 경로/강 수중 셰이더/별칭 복원 CI PASS. 최종 모바일 검수 불합격(렉, 대장간 하부 누락, 건물/지형 배치 체감 차이). 원본 대장간 받침/접근 계단 시각 누락 복원 후보의 부동소수점 비교 오류 수정, 실제 패키지 113개 건물 본체와 도로 3390점 일치, 원본 적응형 160m LOD/DPR 적용 후보. 48742472986 전체 8개 CI PASS, 원본 받침/계단 10개 실제 렌더, 순차 고정 DPR 비교 및 오프라인 단일 HTML 검증 PASS. 내부 지형 삼각형 감소, SwiftShader 프레임 간격 증가: 실기기 성능 개선 미입증. 두 번째 모바일 검수 불합격: 심각한 렉, 계단 등판 불가. 정확한 WASM 3경로 재현·해결 후보 실험 기록, 원본 그래픽 프로필 환경/그림자 적용 후보. 원본 그래픽 프로필 CI 통과, 체감 성능 개선 미입증. v5 계단 원본 박스 충돌 및 지형 진입부/동일 시각 구조 후보, 기존 feature 보존 및 이전 v5 저장 이관·3경로 등판/하강 CI 추가. 원본 정점/삼각형/재질 보존 공간 분할 후보(외곽 고밀도 4×4, 마을 불투명 36m), 로컬 실제 데이터 프러스텀·1,442,048개 삼각형 일치 검증. 48775223138 실제 WASM 대장간 3경로 등판/하강·이전 v5 이관 PASS. 48776283431 전체 계단군 실행 중, Android 포함 나머지 7개 통과. 단일 물리랩 누락 의존성 및 오프라인 계단 테스트 카메라 방향 수정; 48775223138 전체 8개 및 오프라인 PASS, 48777816426 물리랩 PASS. 실제 WASM 실험 112개 계단군 335/336 직선 경로 통과, 남은 식당 가구 내부 잘못된 시작점 대체 4경로 성공. 원본 가구 박스 충돌 후보 및 실제 상단 지지·하강·저장 검증 개선; 48780420916 실제 패키지 339경로(일반 336, 대장간 3)·이전 진행 중 등반 2×120틱·공간 분할 실제 CI 증거 확보. 시작 위치/정확한 하강 판정 및 CI 독립 실행 수정; 48784365583 전체 8개 CI PASS, 339경로/이전 등반 2×120틱/리그 26경로/오프라인 실제 키입력 PASS, 검증 HTML SHA256 일치. 2026-12-11 사용자가 NPC 미완성 범위를 안내받은 뒤 현재 T2 Web 기준본을 잠정 승인. 실기기 FPS/지연 및 mesh 전용 진행 중 등반 저장 검증은 미확인 상태 유지; NPC 잔여 및 최종 게이트 유지. [승인 기록](../tasks/active/SHARED-001.md#t2--provisional-owner-acceptance-2026-12-11).
- [ ] **[SHARED-001/T5 source-first combat restoration](../tasks/active/SHARED-001.md#t5--source-first-combat-restoration-2026-12-11)**: restore demonstrated original combat losses before advancing; execute independent original-Web vs Native/WASM comparison, then restore authority/contact/catalog/AI/presentation and world integration in the existing T5 scope. Preserve T2 acceptance and deferred rig constraints; initial static audit is not runtime parity.
- [ ] **[SHARED-001/T5.7 residual source-world integration](../tasks/active/SHARED-001.md#2026-12-14--t51-dependency-gate-and-t52-source-contact-restoration)**: T5.1 handoff does not waive full original world/host JSON admission, full resident scheduler/market routes and authored stock, society/knowledge/relationships/requests and exact receipts. Source-vs-shared continuation, conservation and canonical save/reload plus final platform/user gates before M5 closure. Independent of T5.2 contact work.
- 아래는 기존 main에서 계승한 이식 및 회귀 요구사항이다. 원래 작업의 진행/점유는 [TRACE_BRANCH.json](TRACE_BRANCH.json)에 분리되어 있다. 공용 런타임에 필요한 범위만 신규 로컬 작업으로 등록한다.

## P1 · 안정화와 필수 검증

- [ ] **미니맵 카토그래피 개편**: [UI 규격](../UI_UX_DESIGN_GUIDELINES.md#미니맵-카토그래피-2026-12-08). 실제 시작 마을 및 외곽 수역에서 도로/건물 위치, 플레이어 회전, 목적지 경계, 발견 마커, 06/19시 아이콘 전환, 모바일/PC 글자 잘림과 지도 캐시 성능 확인. 실제 브라우저 NOT RUN; 전체 지도와의 데이터 차이 추가 점검.

- [ ] **엔티티 호라이즌 HP (S)**: [UI 계약](../UI_UX_DESIGN_GUIDELINES.md#엔티티-호라이즌-체력-표시-2026-12-08). 시작 지역 상대·유골·랩 인형/상대에서 실제 피격/회복·사망/재활성·카메라 회전·주야간·벽 차폐·거리·메뉴 숨김 및 모바일 성능/PWA 확인. 플레이어 HUD 보존. 실브라우저 NOT RUN.

- [ ] **승인 대장간 V10 / Broken-color Oil 실제 적용 검수 (WORLD-002, RENDER-001 연계)**: [건축 아트 계약](../contracts/ARCHITECTURE_BROKEN_COLOR.md), [실월드 기록](../tasks/active/WORLD-002.md). 원본 GLB 로딩/공용 텍스처, 모루 접촉과 내부 출입·충돌, 광원 4슬롯/불꽃, 기존 마을 색채·주야간 및 PWA/모바일 성능 확인. 단독 승인과 런타임 승인을 구분. V10 공용 원본 모듈 5종의 실제 배치 수(stats.architectureKit), 창틀·유리/등불·작업대 접촉과 draw call 회귀 확인.

- [ ] **생활형 NPC 통합 (NPC-004)** ([T1~T5 기록](../tasks/active/NPC-004.md)): 35명 행동 권위·약초/식당 공급망·기존 영업·T5 사건/지식/관계/대화 논리 부분 연결. T4 농가 버섯 생산·식당 공급 부분 연결; 다른 농가·공방 실생산·서비스·유상 물류(T4 잔여), 실제 지형·모션·모든 직업 경제/그룹·공동 활동·7일/브라우저/실기기·성능 게이트 미완료; 기존 WORLD-002, NPC, RENDER, ITEM 검증 및 점유권 유지. 정식 밸런스/아트 승인 전.

- [ ] **유골족 전투·조우·생태 품질 (BONE-001/T9–T11, 신규 3D 에셋 불필요)**: [T9 재조립·기존 무기 전투](../tasks/active/BONE-001.md#t9-implementation-and-validation-2026-12-05)의 실기기 입력 지연·전투 체감·시각 및 통합 게이트, [T10 지형 기반 군집·첫 조우](../tasks/active/BONE-001.md#t10--a--terrain-aware-placement-and-first-encounter-p0p1-reopens-t8), [T11 목적 기반 집단 행동](../tasks/active/BONE-001.md#t11--a--purpose-driven-population-behavior-p1). T8 실게임 게이트 계승.

- [ ] **유골족 전역 분대 및 공용 전투 (BONE-001/T8)**: [작업 기록](../tasks/active/BONE-001.md). 실제 지면·충돌로 14/14 배치 검증, 분대 5곳 직접 활성화, 3계층 GLB·피격·재조립·저장/재로드 및 PWA Chromium 검증은 T9 기록을 계승한다. 전체 14곳의 일반 이동 경로·시야·접근 활성화·조우 동선 및 누적 개체 프레임 비용, 실기기와 잠정 배치·밸런스·시각 평가가 남아 있다.

- [ ] **무기 수납·미리보기 렌더 회귀 (S)**: 실제 장착 인스턴스/GLB에 수납·복귀 디졸브를 연결하고 장착/프로필/아이템 프리뷰를 고정 주간 조명·단일 sRGB 인코딩으로 분리. `tests/presentation-regression.mjs` 직접 내장 Three r180 격리 검사 PASS; 전체 무기·등반/수영·낮/밤 세 화면 실제 WebGL 및 모바일/PWA 확인 미완료. 실월드 별/링 별도 재현 검증 필요(기존 모션랩 연출 보존).

- [ ] **인게임 흰색 글래스 시각·성능 검증 (S)**: [원본 글래스 기준](../UI_UX_DESIGN_GUIDELINES.md#인게임-글래스-표면-기준-2026-12-04). 낮/밤, 밝은 하늘/어두운 지형, HUD·대화·줍기 알림·지도·기술 헤더, 모바일 가로/세로 및 14px backdrop-filter 프레임 비용과 PWA 업데이트를 실제 게임에서 확인. 커넥터 환경에서 실브라우저/실기기 NOT RUN. HUD 원호 10° 회전 및 점프/회피 슬롯 교환 후 터치·화면 확인 포함. 2026-12-08: bffbfca/8b2dae5의 검정 말풍선·꼬리 덮어쓰기만 제거해 78c6a6d 원본 흰색 글래스 규칙을 복원; 거리별 크기·디버그 숨김 보존. 원본 CSS 동일성 PASS, 실제 브라우저 및 GPU 비용 NOT RUN.

- [ ] **Painterly Anime 공용 렌더링 (RENDER-001)**: [작업 기록](../tasks/active/RENDER-001.md), [계약](../contracts/PAINTERLY_RENDERING.md). 자연·물·GLB 장비/유골·밝기 전용 의상(셔츠·카라·바지)과 복원된 인간 피부/얼굴/눈/헤어의 실제 Three 컴파일, 낮/밤·그늘·1/3인칭 및 마을 광원 접근/교체 페이드 시각, 동일 조건 1/3/6개체 frame time·draw call, 모바일 성능·PWA·시각 승인 및 최종 게이트. BONE/GARMENT는 각 콘텐츠 고유 외형·동작만 별도 평가.

- [ ] **정식 훈련 장비 및 기본 공격** ([STAT-001](../tasks/active/STAT-001.md), [장비 카탈로그](../catalog/training-weapons.json)): 네 무기군의 실제 GLB·그립/수납·무마력 기본 공격·피해/발사체·조작·기존 저장/상점·PWA 및 임시 밸런스 검증. 임시 장비 이관과 레거시 찌르기 저장 호환 보존. 아이템별 표시 개선은 P2 참조.

- [ ] **실월드 재구조화 및 생활 세계 통합 (WORLD-002)** ([T1~T3](../tasks/active/WORLD-002.md)): 현재 보정 지형과 시작 지역에서 NPC/경제/의뢰/전투/저장 E2E, 배치 parity·물리·PWA·실기기·성능·최종 통합 검증. [WORLD-001/T8](../tasks/archive/WORLD-001.md)의 공용 smoke 타임아웃 재현 및 Chromium 30분 soak, 실제 UI/사건/그룹·고빈도 7일 부하·S22급 기기 게이트를 계승한다. 폐기한 카엘 전용 배치와 대사는 역사적 fixture에만 남기며, 현 월드의 상인 납품/주민 대화 등 대응 시나리오로 검증한다. 바위 접촉 및 전투 회전 잔여는 MOVEMENT/STAT 원본 참조.

- [ ] **테스트 월드 전투 설정** ([STAT-001](../tasks/active/STAT-001.md), [브라우저 회귀](../../tests/lab-encounter-browser.mjs)): 구형 블록 편집기 없이 장비·정식 스킬 작업대, 적 수/난이도/최대 HP·재시작/정리, 모바일 양 방향 및 1/2/3 슬롯 압박·걷기 대응 확인. 12월 4일 직접 검증의 통과 범위는 재사용하고 나머지 설정·배포·실기기만 확인. 초월자 모드의 토글·피해/자원·시전 속도·이동·부활·일반 월드 저장 격리 브라우저 검증 추가.

- [ ] **Eye preset visual approval (S)**. The [eye reference fidelity comparison](../CHARACTERS.md#eye-reference-fidelity) records the two Chromium iterations, both bodies and all ten presets at three angles. Portrait switching, custom controls and persistence passed. Await physical-device visual evaluation. The reference head silhouette and painted shading still differ. The studio currently has static eye presets, so live blinking has no browser coverage.

- [ ] **PWA 화면 방향 실기기 검증 (S)**: [방향 전환](../PWA.md#런타임-방향-전환-실험적) — 설정 선택/복원 모의 API Node PASS. Chromium 페이지 접근 차단으로 실제 게임 검증 NOT RUN. Android 설치 앱 가로·세로·자동, 재실행 복원, HUD·카메라·터치 및 오프라인 전환 확인 후 종결.

- [ ] **전투 실행·연속성·조작 통합** ([STAT-001/T7–T10](../tasks/active/STAT-001.md), [CONTROL-001](../tasks/active/CONTROL-001.md), [SKILL-001](../tasks/active/SKILL-001.md)): 12월 4일 직접 검증을 기준으로 공유 자세/이동/조준/입력/카메라/피격/판정·자원·발사체의 잔여 회귀, pose-driven hurtbox, 전체 모션/지형 조합, 실기기 input-to-display 지연·cold-render stall·체감·최종 CI/배포를 검증한다. CONTROL의 조작감 평가 및 SKILL의 제작/저장/순환 UI 검증은 각 기록에 유지. [이전 계획](../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md)은 역사적 기준.

- [ ] **상옵 그래픽 프레임 안정화**: 모바일 상옵에서 심한 버벅거림 사용자 보고(2026-11-30). 동일 기기·카메라·경로에서 중/상옵 frame time p50/p95, CPU/GPU 비용·draw calls·triangles 및 해상도 전환 스파이크를 비교해 병목을 확정한다. `src/gameplay/gameplay.part.js`의 GRAPHICS 및 적응형 DPR, 그림자 해상도/갱신, 원거리 나무·잔디·바위 범위, NPC LOD와 지형 분할을 검토한다. 근거리 외형·실루엣·조작·충돌을 보존하며 실제 프레임 예산에 따라 원거리/그림자 비용을 조절하고 설정 진동을 방지한다. 완료 기준: 동일 조건 상옵 p95 프레임 시간 및 끊김 개선 실측, 중/하옵 회귀 없음, 시각 비교 및 실제 S22급 모바일 검증. 초기 로딩 PERF-001과 별개. 2026-12-08 식생 T1/T2 및 그림자·주변부 후처리 T3 코드 적용 및 격리 회귀 PASS([RENDER-001](../tasks/active/RENDER-001.md)); 실제 GPU/시각/실기기 및 최종 게이트 미검증. NPC 최적화는 별도 작업.

- [ ] **공용 SEED·HUD v8·마법진 UI 검증** ([UI 규격](../UI_UX_DESIGN_GUIDELINES.md), [SKILL-001](../tasks/active/SKILL-001.md), [브라우저 회귀](../../tests/ui-seed-browser.mjs)): 가로/세로 safe area·공용 아이콘/색상·메뉴 숨김·다중 터치·공격/점프/달리기·기술 편집/시험/저장/삭제/복귀·마나 궤도 및 부족/준비/시전 성공/거절 반응, 모바일 GPU 비용·실기기 체감. 이전 아이콘/RGB 실패 및 최신 HUD 미검증은 통과 처리하지 않는다. 기존 SKILL/WORLD 최종 게이트 유지.

- [ ] **종결된 공용 모션의 잔여 검증** ([MOTION-11261538](../tasks/archive/MOTION-11261538.md), [영상 원장](../tasks/archive/MOTION-11261538-video-bugs.md)): 제스처 시각·실제 접촉·양 체형/의상/소품·V01 B01~B20 및 W01~W12 미이관/미검증 항목을 현재 월드와 랩에서 대조. 이동·등반·수영·카메라는 MOVEMENT/CONTROL, 전투는 STAT, 의상은 GARMENT, 실제 월드 통합/성능은 WORLD의 게이트를 재사용한다. 남은 asset manifest/제스처 실브라우저 검증은 원본에서 추적. 사용자 지시로 구현 종결된 작업 자체는 재개하지 않으며 PARTIAL/NOT RUN/FAIL을 보존한다.

- [ ] **NPC 행동·이동 품질** ([NPC-11252115/T6](../tasks/active/NPC-11252115.md)): 현재 월드 및 적절한 다인 fixture에서 아이콘/30분 캐시/접근·근무 복귀·모션·일과/밀집도/경로 성능과 브라우저·실기기·최종 CI를 검증. 폐기한 카엘 주민 배치 복원은 제외.

- [ ] **최초 캐릭터 로딩 구조 개선** ([PERF-001](../tasks/active/PERF-001.md), T1 보류): 사용자 명시 재개 전 자동 착수 금지. 재개 시 5분 지연 실측, 현재 월드의 외형·의상·주민/생활·저장·PWA 보존과 초기 진입 비용 개선. 구 카엘 50명은 비교용 부하 fixture로만 사용.

- [ ] **공용 아이템 경제 잔여 범위** ([ITEM-001](../tasks/active/ITEM-001.md)): blocked 기록을 WORLD-001/002 통합 및 현재 코드와 대조해 미완료 등록/접근·서비스·소유권·거래·채집·저장·장착 호환만 검증. 실제 월드 E2E는 WORLD-002와 공유.
- [ ] **의상 전체 품질** ([GARMENT-001](../tasks/active/GARMENT-001.md)): 극단 어깨 변형 기준 수정 및 기존 CI는 통과했다([근거](https://github.com/jaksim0sec/sernbeld/actions/runs/45589861513)). 남녀 실제 게임 자세에서 전체 의상 간섭, 실루엣·실기기 품질을 검증하고 남은 실패만 수정한다.
- [ ] **등반·턱 오르기 실게임 검증** ([MOVEMENT-002](../tasks/active/MOVEMENT-002.md)): 남녀 손발 접촉, 처마·차양·원기둥·경사 및 카메라를 실제 화면에서 확인한다. [T4 후속](../tasks/archive/MOTION-11261538.md#등반-자세와-수영-진입-후속)의 비정형 바위 손 접촉 오차, 꺾인 모서리, 모바일 조작감 확인을 포함한다. 사용자 지시에 따라 잔여 작업을 여기서 관리: 2026-12-01 완만한 바위 상부 facet 도달 수정 후 실제 Chromium wristGap 3cm 기존 기준 및 다른 각도 lip/hand gap, 램프·수영·착지, 남녀 리그·카메라·모바일 검증. 이전 실패 .1092567m; 합성 V8 423 assertions PASS; 이후 실제 Chromium [46572041487](https://github.com/jaksim0sec/sernbeld/actions/runs/46572041487) 여성 0° wristGap 0.05006666m로 개선됐으나 3cm 기준 FAIL. 다른 각도/품질 검증 유지. 공유 런타임 점유 해제.
- [ ] **지도 드래그 직후 터치 닫기** ([알려진 검증 범위](../knowledge/INDEX.md)): 모바일 Chromium의 PARTIAL 사례를 재현하고 실제 터치로 닫히는지 검증한다. 실기기 확인 여부를 분리 기록한다.

## P2 · 콘텐츠와 플레이 품질

- [ ] **정식 아이템 에셋 제작: 물결갓버섯 스튜 (starter_mushroom_stew)** — 임시 SVG는 [공용 아이템 정의](../../src/core/shared-items.js)의 `icon.svgPath` 및 기존 `iconURL`에서 렌더. 정식 아이콘과 식당 완성품 소품(해당 표현 등록 시) 제작·교체 및 실제 UI 검증. [카탈로그](../catalog/starter-kitchen.json), [NPC-004](../tasks/active/NPC-004.md).

- [ ] **시작 마을 원본 설계 (WORLD-002/T3)**: [실제 마을 코드](../../src/core/world-layout.js), [검증 기록](../tasks/active/WORLD-002.md). 실제 시점별 주야간 렌더, 동선/계단/경사/기존 상호작용, 길드·여관 서비스와 주민, 시각적 완성도 및 모바일 성능 검증.

- [ ] **유골족 신규·수정 3D 에셋 의존 품질 (BONE-001/T12)**: [작업 기록](../tasks/active/BONE-001.md#t12--b--new-or-revised-3d-asset-dependent-quality-p1p2-design-approval-before-production). 계층별 골격/재질, 전용 무기·복식·식별 소품, 실제 필요한 서식·환경·랜드마크 조형을 사용자 설계 승인 후 제작·통합. 기존 비례 및 아이템 에셋 TODO와 검증 공유; T7 철거 콘텐츠 복원 금지. T9–T11은 에셋 승인 대기 없이 진행 가능.

- [ ] **월드 3대 권역 및 환경 디자인** ([기획 기록](../content/world-region-design.md), [카탈로그](../catalog/world-region-design.json)): 합의된 큰 배치·산지 보존·고대 석재 지면 원칙을 유지하고, 실제 보정 지형 기준 권역 경계·동선·공개 지명·랜드마크·도시 부지와 식생/지면 아트 규격을 별도 확정한다. 자연권역 콘텐츠 및 성소 상세 미확정; 사용자 합의 전 런타임 제작 착수 금지. 구현 후 실제 시각·이동·모바일 성능 검증.

- [ ] **정식 아이템 에셋 제작: 훈련용 목검 (training_sword)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 등록된 승인 GLB 유지, 정식 모델 기반 아이템 표시로 교체하고 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 대검 (training_greatsword)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 등록된 승인 GLB 유지, 정식 모델 기반 아이템 표시로 교체하고 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 활 (training_bow)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 등록된 승인 GLB 유지, 정식 모델 기반 아이템 표시로 교체하고 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 마법봉 (training_wand)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 등록된 승인 GLB 유지, 정식 모델 기반 아이템 표시로 교체하고 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).

- [ ] **모듈형 3D 헤어 제작·물리·통합** ([HAIR-11260710](../tasks/active/HAIR-11260710.md) / T1~T6). 레퍼런스 01/07/08이 남녀 기본 두상·생성창·플레이어에 연결됐다. 독립 스프링/충돌, 나머지 스타일, S22급 실기기 프레임 및 전체 이동·의상 조합은 같은 작업에서 추적한다.

- [ ] **NPC 대화 콘텐츠 재사용 및 통합 검증** ([NPC-11252342/T4](../tasks/active/NPC-11252342.md)): 이미 등록된 범용/고유/그룹/참여 정의 중 현재 지역에 적용 가능한 공용 콘텐츠와 그룹 순환/참여 계약을 검증한다. 카엘 고유 대사는 보관하고 신규 장소/인물용으로 임의 배치하지 않는다. 카탈로그·최종 SHA CI·실게임/실기기 게이트 유지.

- [ ] **임시 NPC 상태 말풍선 제거**: NPC 행동·담화 개발 중에는 `src/gameplay/gameplay.part.js`의 `devStatus`/`npc-dev-status` 및 `styles/menus-and-overlays.css`의 표시를 유지한다. 정식 행동·담화 기능 안정화와 개발용 관찰 필요성 종료를 확인한 뒤 임시 표시만 제거하고 실제 발화·현재 주민 등록을 보존한다. 제거 후 번들·실게임 검증. 현재 월드 및 다인 부하 fixture의 동선·모바일 성능 및 상태 표시 실화면은 추가 검증 필요.

- [ ] **생태·생활 경제 콘텐츠 후보 재검토** ([구 카엘 기획](../content/kael-economy-20261125.md)): 재사용 가능한 에셋·채집·아이템·상점 후보를 현재 월드와 새 마을 방향에 맞춰 선별하고 사용자 승인 후 등록/배치한다. 구 카엘 배치 복원 금지. 신규 아이템은 [등록 계약](../contracts/DELIVERABLES.md)을 따른다.
- [ ] **이동·카메라 실기기 체감** ([MOVEMENT-002](../tasks/active/MOVEMENT-002.md), [CONTROL-001](../tasks/active/CONTROL-001.md), [지식 기록](../knowledge/INDEX.md)): 현재 월드와 랩에서 계단 추적·모서리·낙하·방향 전환의 잔여 체감 문제를 확인하며 기존 이동/카메라 게이트와 공유한다.

- [ ] **세르넬드 초원 정찰대 실기기 검증** ([BONE-001](../tasks/active/BONE-001.md)): S22급에서 원본 골격 3기와 교전할 때 프레임·입력·장비 회수와 신규 캐릭터 진행을 확인한다.

- [ ] **정식 아이템 에셋 제작: 세르넬드 보수검 (skeleton_soldier_sword)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 첨부 장착 GLB의 그립·재질·정식 아이콘 최종 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 세르넬드 감은 활 (skeleton_archer_bow)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 첨부 장착 GLB의 그립·재질·정식 아이콘 최종 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 청정석 지팡이 (skeleton_mage_staff)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 첨부 장착 GLB의 그립·재질·정식 아이콘 최종 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 보존의 마도서 (skeleton_king_open_grimoire)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 첨부 장착 GLB의 그립·재질·정식 아이콘 최종 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 유골 조각 (serneld_bone)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 정식 인벤토리 아이콘과 월드 회수 소품 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 보존 코어 (serneld_core)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 정식 인벤토리 아이콘과 월드 회수 소품 검수, 교체 후 실제 동선·장착 또는 회수 확인.
- [ ] **정식 아이템 에셋 제작: 옛 문장의 깃발 (serneld_banner)** — [임시 SVG 정의](../../src/core/serneld-content.js), [카탈로그](../catalog/serneld.json). 정식 인벤토리 아이콘과 월드 회수 소품 검수, 교체 후 실제 동선·장착 또는 회수 확인.

<!-- 신규 아이템 등록 시 P2에 개별 체크 항목 추가: **정식 아이템 에셋 제작: 이름 (아이템 ID)** — 임시 SVG 경로, 필요한 정식 아이콘/해당 3D 모델, 카탈로그 또는 작업 기록, 실제 교체 및 검증 완료 기준. -->

## P3 · 개발 기반

- [ ] **공통 스탯·스킬 조각 계약** ([STAT-001/T1~T6](../tasks/active/STAT-001.md)): 현재 등록 17종의 피격/피해·DPS/TTD·자원·범위/관통·장착 시각·저장·모바일/PWA 및 정식 진행/경제/비용/숙련 정책의 잔여 확인. 보호막/회복 독립 FX API는 사용자 지시 보류. 이전 직접 통과·실패 증거는 상세 기록에 유지. 실행 및 실제 전투 검증은 P1과 공유.

- [ ] **모션 테스트 공간 전투 체감** ([STAT-001/T6](../tasks/active/STAT-001.md#t6-읽히는-실전-전투)): 장기전·시야 밖 소리·터치 응답·성능 및 랩 저장 격리를 P1 전투 게이트와 함께 확인. 구 카엘 상대 등록은 현재 WORLD-002의 공용 상대 검증으로 대체.

- [ ] **TRACE 생산 파이프라인 실증** ([INFRA-001](../tasks/active/INFRA-001.md)): 신규 전체 의상·생태 에셋의 실제 품질/LOD, 독립 세션 UI 및 병렬 통합을 검증하고 재사용 효과를 기록한다.
- [ ] **Pages 게시 소스 확인** ([검증 정책](../validation/VALIDATION_POLICY.md)): 실제 배포 경로와 검증 SHA를 확인하여 검증 실패 산출물 차단 여부를 입증한다. 설정 변경이 필요하면 승인 범위를 확인한다.

새로 발견한 일은 해당 우선순위에 추가한다. 완료된 과제의 상세 근거는 TRACE 작업 기록 또는 검증 근거 링크에서 유지한다.

- [ ] **NPC 대화 UI 외형 개편** ([UI-11260149](../tasks/active/UI-11260149.md) / T2): T1 CSS main 반영·간이 Chromium 5개 화면 통과. 실제 GameUI 회귀·화면 캡처 및 최종 게이트는 동일 작업 T2에서 검증한다.

- [ ] **순환 슬롯 및 스킬 작업대** ([SKILL-001/T2](../tasks/active/SKILL-001.md)): 정식 작업대 조작·제작/저장/삭제·장착·순환·예약 입력·실월드/랩 호환 및 최신 브라우저/실기기 검증. HUD 및 공용 실행은 P1 참조. 밸런스는 사용자 지시대로 논리 검토하며 수치 변경은 근거가 있을 때만.

- [ ] **해골 계층별 조형 검토 (BONE-001)**: [최신 비교 기록](../references/skeleton-proportions/README.md)의 하·중급 후속 수정과 상급 8등신 조형/색채 후보 사용자 평가 후 장착·리그 모션·교차/충돌·게임 셰이더·실기기 검증. 승인 전 원본 런타임 유지.

- [ ] **남녀 몸체 메시 재평가 및 별도 재설계 후보** ([2026-12-11 검토](../knowledge/BODY_MODEL_REVIEW_2026-12-11.md)): 남성 신규 몸체 우선 후보, 여성 재사용 가능성 우선 검증; 피부 날다람쥐 원인 분리 및 양 체형 원본/포즈/LOD 실측, 47본/얼굴/의상/저장/접촉 보존. 실제 제작은 별도 승인 범위, 현재 SHARED-001 유지.

- [ ] **여성 카라 및 캐릭터 의상 품질** ([GARMENT-001](../tasks/active/GARMENT-001.md), [RENDER-001](../tasks/active/RENDER-001.md)): 여자 목 회전·LOD·실루엣/간섭 및 양 체형 실제 게임 자세와 S22급 시각 검증. 공용 조명/2톤 검증은 P1 렌더 항목과 공유.


- [ ] **고원 지상 유적 실월드 검증** ([1차 배치 기록](../content/serneld-highland-architecture.md)): 실제 브라우저 셰이더/시각·기단/아치 통행·기존 분대 시야/생성·모바일 프레임 및 PWA. 지형/격리 형상 PASS, 실제 게임 NOT RUN.

- [ ] 빵모자 `hat.baker-boy-cap` — [원본](../../assets/models/clothing/baker-boy-cap-v1/README.md), [구조 검증](../../tests/baker-boy-cap.mjs), [의상 스튜디오](../../tools/dev/index.html): 남녀, 헤어, 포즈, LOD 및 실제 렌더/실기기 확인. 기본 지급 및 가방 장착 연결 구현; 실제 렌더/저장 재접속 검증 필요. 정식 모델 기반 썸네일로 임시 SVG 교체 필요 (`baker_boy_cap`, `src/gameplay/gameplay.part.js`); 판매 미등록.

- [ ] **정식 아이템 에셋 제작: 직조 천 (starter_woven_cloth)** — 임시 SVG는 [공용 아이템 정의](../../src/core/shared-items.js), 정식 아이콘 및 필요한 소품 제작·실제 UI 검증. [생산 카탈로그](../catalog/starter-production.json).
- [ ] **정식 아이템 에셋 제작: 말린 길뚝쑥 (starter_dried_mugwort)** — 임시 SVG는 [공용 아이템 정의](../../src/core/shared-items.js), 정식 아이콘 및 필요한 소품 제작·실제 UI 검증. [생산 카탈로그](../catalog/starter-production.json).
- [ ] **정식 아이템 에셋 제작: 연마석 (starter_polishing_stone)** — 임시 SVG는 [공용 아이템 정의](../../src/core/shared-items.js), 정식 아이콘 및 필요한 소품 제작·실제 UI 검증. [생산 카탈로그](../catalog/starter-production.json).
- [ ] **정식 아이템 에셋 제작: 시작 마을 직업 상품 15종** — 여행용 담요·토끼풀 차·조개 단추·소금별초 약주머니·바퀴 쐐기돌·향 방석·자개 그릇·쑥 기름 손잡이 감개·포장솜·꽃잎 절임·약초 다발·꽃다발·말린 물결갓버섯·사료 덩이·꽃 염료. 임시 SVG는 [공용 아이템 정의](../../src/core/shared-items.js), 레시피·가격은 잠정(승인 전). [생산 카탈로그](../catalog/starter-production.json), [NPC-004](../tasks/active/NPC-004.md).

- [ ] **마을 좌표 기반 잔디 군락 시각 검수 (WORLD-002/T3)**: [기록](../tasks/active/WORLD-002.md). 중심 군락/외곽 자연스러운 전이, 도로/꽃·기존 거리 컬링 보존, 실제 WebGL 셰이더와 모바일 비용 확인.

- [ ] **PWA 빌드 번호 알림 실제 배포 검증 (S)**: [PWA 계약](../PWA.md). 실제 설치 완료 시 번호 표시, 같은 번호 억제, 새 번호 연속 배포 및 다른 탭 활성화, Android 오프라인/복귀 동작 확인. 격리 회귀 PASS; 실브라우저/Pages NOT RUN.

- [ ] **PC UI 확대·은화 헤더 (S)**: [UI 지침](../UI_UX_DESIGN_GUIDELINES.md). 900/1440 이상 PC와 모바일 가로/세로에서 HUD/가방/더보기 헤더의 동일 은화 표시, 긴 숫자·상세/미리보기·구매/판매/지출 후 갱신, 기존 터치/키보드 조작 및 화면 잘림 확인. 격리 계약 검사 PASS, 실브라우저/배포 NOT RUN.

- [ ] **채집 접근 토큰 A안·월드 오버레이 공용 투영** ([ITEM-001](../tasks/active/ITEM-001.md#2026-12-08--경량-채집-접근-토큰-및-공용-월드-오버레이)): 실게임 PC/모바일·1/3인칭 위치, 이름/아이콘 가독성, 채집 클릭/E, NPC 거리별 말풍선 및 랩 전리품 확인. 전체 빌드/브라우저 미실행.

- [ ] **미니맵 호형 레이블·V14 랜드마크 (S)**: [UI 기준](../UI_UX_DESIGN_GUIDELINES.md#미니맵의-최소-탐험-정보-2026-12-08). 가로/세로, 92~156px 지도 호형 글자, 마을/야외 전환, 실제 건물/도로, 시설 아이콘 중첩, 추적 마름모/화살표, 전체 지도 클릭·모션랩·성능 토글·PWA 확인. 전체 지도 개편 별도. 실제 브라우저/실기기 NOT RUN.

- [x] [SHARED-001/T3](../tasks/active/SHARED-001.md): 원본 시설·주민·실내·지역 자원 수명 연결. 실제 이름별 모델/실내 detail GPU 검증 및 지역 범위, 원본 없는 길드 실내 별도 제작 판단. M4 경제는 별도.

- [x] [SHARED-001/T4](../tasks/active/SHARED-001.md): 생활형 수직 슬라이스의 명시 범위 및 6/6 CI 통과([48046278692](https://github.com/jaksim0sec/sernbeld/actions/runs/48046278692)). 전체 동적 스케줄러·직업 이식 및 정식 숙련 밸런스는 별도 잔여.
- [ ] [SHARED-001/T5](../tasks/active/SHARED-001.md#t5--combat-vertical-slice-m5): 공용 전투 수직 슬라이스. T5.1~4 방향 조준·접근 및 양 호스트 6/6 PASS. 첫 원본 Nova/Thunder Native/WASM PASS; 원본 루트·양 호스트 장착 실제 입력 검증 대기. 이전 V10 emulator tick 0 원인 미확인. 장착 인벤토리·원본 포즈/효과·다른 핸들러 미완. T5.1 원본 skill cycle·콜백 완료 환불·장비별 바인딩 Native/WASM PASS, Android 빌드·에뮬레이터 PASS, 브라우저·오프라인 검증 진행 중(49088515286) — 라이브러리 항목 저장·호스트 cycle 조작 미완. T5.5 적 반응, T5.6 표현, T5.7 실제 월드. 전투·조준 카메라 정책과 일반 이동/수영/등반 전환은 [사용자 회귀 합격 기준](../tasks/active/SHARED-001.md#t2-user-reported-regression-acceptance--2026-12-09) 계승.
