# 세른벨드 전역 TODO

프로젝트 전체에서 아직 해야 할 일, 미완료 검증, 알려진 문제와 후속 개발 과제를 자연어 체크리스트로 관리한다. [현재 상태](CURRENT_STATE.md)는 구현 사실의 색인, [TRACE 작업 기록](../tasks/INDEX.md)은 개별 작업의 진행·범위·검증 원본이다. 이 문서는 다음 할 일을 찾는 전역 진입점이며 상세 계획이나 상태를 중복 관리하지 않는다.

## 운영 규칙

- 사용자가 요청한 작업을 우선한다. 완료 후 작업 여유가 있거나 다음 과제가 정해지지 않았을 때 이 문서를 확인한다. 여유 없이 종료하거나 작업 중일 때는 별도 착수를 강제하지 않는다.
- 위에서부터 우선 검토하되 최신 main, 작업 상세, 실제 검증 결과와 의존성·점유 범위를 확인한 후 지금 처리 가능한 항목을 선택한다. 진행 중인 다른 작업을 침범하지 않는다. 미합의 기능·디자인·비호환 변경은 제안으로 남기고 자의적으로 적용하지 않는다.
- 작업 도중 발견한 미해결 문제, 누락된 요구, 미완료 검증, 후속 과제는 종료 전 여기에 한 줄로 기록하거나 기존 항목에 연결한다. 중복 항목을 만들지 않는다. 장기·다단계 작업은 TRACE ID 및 상세 기록으로 연결한다.
- 각 항목은 실행할 일과 완료 판단 기준을 명시한다. 이미 해결된 항목은 최신 근거 확인 후 완료로 표시하거나 완료 기록으로 옮긴다. 부분 완료·실패·미실행을 완료로 처리하지 않는다. 과제 삭제나 우선순위 변경으로 미완료 요구를 숨기지 않는다.
- 우선순위는 잠정 운영 순서다. P1은 기존 기능·검증 안정화, P2는 확정 방향의 콘텐츠·품질 보강, P3은 여유 시간의 기반 개선이다. 사용자 지시가 우선한다.

## P1 · 안정화와 필수 검증

- [ ] **무기 수납·미리보기 렌더 회귀 (S)**: 실제 장착 인스턴스/GLB에 수납·복귀 디졸브를 연결하고 장착/프로필/아이템 프리뷰를 고정 주간 조명·단일 sRGB 인코딩으로 분리. `tests/presentation-regression.mjs` 직접 내장 Three r180 격리 검사 PASS; 전체 무기·등반/수영·낮/밤 세 화면 실제 WebGL 및 모바일/PWA 확인 미완료. 실월드 별/링 별도 재현 검증 필요(기존 모션랩 연출 보존).

- [ ] **인게임 흰색 글래스 시각·성능 검증 (S)**: [원본 글래스 기준](../UI_UX_DESIGN_GUIDELINES.md#인게임-글래스-표면-기준-2026-12-04). 낮/밤, 밝은 하늘/어두운 지형, HUD·대화·줍기 알림·지도·기술 헤더, 모바일 가로/세로 및 14px backdrop-filter 프레임 비용과 PWA 업데이트를 실제 게임에서 확인. 커넥터 환경에서 실브라우저/실기기 NOT RUN. HUD 원호 10° 회전 및 점프/회피 슬롯 교환 후 터치·화면 확인 포함.

- [ ] **Painterly Anime 표준 셰이더 통합 (RENDER-001)**: [T1~T4](../tasks/active/RENDER-001.md), [공용 계약](../contracts/PAINTERLY_RENDERING.md). T1 모듈/원본 GLSL 비교 PASS 범위 보존; T2–T3 런타임 연결 및 PWA 갱신, 인간 피부/얼굴/헤어 기존 애니메이션 셰이더 복원 후 실제 Three 컴파일·시각 승인·모바일 성능·최종 검증 미완료.

- [ ] **정식 훈련 장비 및 기본 공격 통일** ([STAT-001](../tasks/active/STAT-001.md)): 네 무기군의 등록 장비·무마력 기본 공격 및 견습검 포함 임시 장비 저장 이관, 실제 GLB 장착과 랩/실월드 피해·발사체·조작 브라우저 검증. 레거시 찌르기는 저장 호환용으로 보존하고 신규 스킬 선택에서 제외. 로컬 실행·실기기 NOT RUN.

- [ ] **GLB 공용 셰이딩 시각·성능 확인 (S)**: [BONE-001 후속](../tasks/active/BONE-001.md). 훈련 장비·유골·장갑 공용 toon 재질 전환 후 실제 인게임 낮/밤 및 1·3인칭, 동일 조건 1/3/6개체 프레임 시간·draw call·셰이더 컴파일 및 PWA 갱신 검증. 원본 GLB와 기존 무기/월드 셰이더 보존.

- [ ] **실월드 재구조화 및 공용 물리 통합 (WORLD-002)** ([T1~T3](../tasks/active/WORLD-002.md)): T1 실월드 전환/저장/랩 복귀 Chromium PASS(이전 SHA), T2 공용 표면·배치·질의 직접 V8 parity PASS(9 cases). T3 신규 실월드 최소 구성·주민/거래/납품/전투 연결(직접 데이터 및 registry PASS), 실제 NPC/경제/전투/저장 E2E, 최신 Chromium parity/PWA, 기존 바위/전투 회전 브라우저 실패, 시각/실기기/성능/soak 및 통합 게이트 유지. 카엘 전용 배치는 역사적 fixture로 보존; 신규 카엘 제작 보류.

- [ ] **Test-world encounter settings** (S): legacy block composer removed; loadout and production workbench preserved; configurable enemy count, difficulty, max HP and roster cleanup. Browser regression and deployment NOT RUN in connector-only environment; verify both mobile orientations, encounter restart, 1/2/3-slot encounter pressure and walk-versus-sprint response before closure (STAT-001 encounter-pressure follow-up).

- [ ] **Eye preset visual approval (S)**. The [eye reference fidelity comparison](../CHARACTERS.md#eye-reference-fidelity) records the two Chromium iterations, both bodies and all ten presets at three angles. Portrait switching, custom controls and persistence passed. Await physical-device visual evaluation. The reference head silhouette and painted shading still differ. The studio currently has static eye presets, so live blinking has no browser coverage.

- [ ] **PWA 화면 방향 실기기 검증 (S)**: [방향 전환](../PWA.md#런타임-방향-전환-실험적) — 설정 선택/복원 모의 API Node PASS. Chromium 페이지 접근 차단으로 실제 게임 검증 NOT RUN. Android 설치 앱 가로·세로·자동, 재실행 복원, HUD·카메라·터치 및 오프라인 전환 확인 후 종결.

- [ ] **Combat continuity and frame pipeline integration (L)**: [STAT-001/T7–T10](../tasks/active/STAT-001.md#t7-frame-consistency-and-shared-combat-execution), [English implementation plan](../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md). Video-based follow-up: same-frame pipeline and lab/world parity, pose and control continuity, spatial interaction, collision-safe camera and readable combat. Rendered root and action-boundary criteria reopened under T7–T8. See the [rotation correction and direct evidence](../tasks/active/STAT-001.md#t7t8-rendered-rotation-and-contact-alignment). Final CI/deployment, physical-device combat feel and visual approval remain open. The [T9 hit-validation follow-up](../tasks/active/STAT-001.md#t9-hit-validation-follow-up) tracks pose-driven hurtboxes, authored hit policies, and volume overlays.

- [ ] **상옵 그래픽 프레임 안정화**: 모바일 상옵에서 심한 버벅거림 사용자 보고(2026-11-30). 동일 기기·카메라·경로에서 중/상옵 frame time p50/p95, CPU/GPU 비용·draw calls·triangles 및 해상도 전환 스파이크를 비교해 병목을 확정한다. `src/gameplay/gameplay.part.js`의 GRAPHICS 및 적응형 DPR, 그림자 해상도/갱신, 원거리 나무·잔디·바위 범위, NPC LOD와 지형 분할을 검토한다. 근거리 외형·실루엣·조작·충돌을 보존하며 실제 프레임 예산에 따라 원거리/그림자 비용을 조절하고 설정 진동을 방지한다. 완료 기준: 동일 조건 상옵 p95 프레임 시간 및 끊김 개선 실측, 중/하옵 회귀 없음, 시각 비교 및 실제 S22급 모바일 검증. 초기 로딩 PERF-001과 별개; 현재 코드 조사만 완료, 실기기 계측 및 수정 미착수.

- [ ] **메뉴·전투 HUD·마법진 조작부 SEED 통일 검증**: 공용 24단위 아이콘과 SEED 버튼/선택/누름 규격 적용 후 모바일 세로·가로 실화면, 메뉴 진입·공격·점프·달리기·기술 편집/시험/저장/삭제/복귀 및 마나 궤도 보존 확인. 정적 변경 검사 PASS, 독립 [UI 브라우저 회귀](../../tests/ui-seed-browser.mjs) 및 [검증 workflow](../../.github/workflows/ui-seed-validation.yml) 추가; 실제 UI CI 46571803983에서 신규 조각 SVG를 기존 공용 심볼로 검사해 FAIL; 조작/콘텐츠 아이콘 검사 분리 후 Chromium 재실행·시각 승인 대기. 전체 통합의 기존 등반 회귀 실패는 MOTION-11261538에 유지하며 우회하지 않음.

- [ ] **공용 물리·상호작용·모션 개편** ([MOTION-11261538](../tasks/archive/MOTION-11261538.md) / T1~T8, T5 사용자 승인 종결, T6 사용자 지시 종결, T7 초기 모션 시각 품질 FAIL 및 직접 재생 UX 보강; Claude 참조 124건 공용 제스처 등록·studio-v1 리타게팅/오버레이·개발자 모션랩 재생 구현; 임시 소품·마법 단계 연출·6개 연속 동작·소품 연속성·발바닥 및 양손 접촉/재생 제어 보강; 신규 제스처 실브라우저 검증 공백 확인 및 전용 CI 검사/캡처 추가(실행 결과 미확인); 실제 화면·접촉·의상·소품 정합성 및 실월드 연결 미완료): T1 공용 등록·표면 질의와 정적 Player 기반 종결(직접 Node/Chromium PASS), T3 지상 이동·곡면/비정형 충돌 구현 사용자 승인 종결(직접 Node/Chromium PASS, 전체 품질·통합 PARTIAL). T3.5 사용자 실게임 성공 승인·직접 Node/Chromium PASS로 종결; LIVE-B24 체감 범위 승인, LIVE-B25 리그·의상 원인/정량 잔여는 기존 최종 게이트와 GARMENT-001에 유지. T4 베타 사용자 승인, T5 수영·수중 판정·출수 및 랩 수면 광학 보강 사용자 승인 종결; W08/실월드·브라우저·모바일 및 최종 통합 검증은 기존 PARTIAL/NOT RUN 유지; 기능 회귀 재현 시 T3 재개. 카엘 바위 proxy parity는 T4/T7, 양 체형·반복·모바일 및 V01 잔여 증거는 같은 작업 최종 게이트 유지. T2 동세/접촉 규격 및 [영상 기반 제작 학습 선례](../knowledge/MOTION_VIDEO_LESSONS.md)에서 제작 표준을 확장하고, [영상 버그 원장 V01](../tasks/archive/MOTION-11261538-video-bugs.md)의 B01~B20은 기존 단계 개편(T3는 T1/T2 기반 실제 적용 우선)의 결과 평가 및 잔여 원인 수정 기준으로 사용하며 미이관 지상/등반/수영/카메라(NPC와 독립된 production camera 등록 mesh/region 이관, W03/W11 포함)/NPC·asset manifest 및 W01~W12, 실게임/실기기/성능은 같은 작업의 기존 후속 T·최종 게이트에서 검증.
  - 2026-11-30 사용자 지시로 구현 작업 종결 및 점유 해제. 위에 열거한 미검증/품질/통합 과제는 검증 PASS로 간주하지 않으며 후속 재현·검증 대상으로 유지.

- [ ] **NPC 초기 행동·아이콘 오류 및 이동 품질** ([NPC-11252115](../tasks/active/NPC-11252115.md) / T1~T5): 아이콘 오류, 30분 행동 캐시, 이동속도, 주민 일과/장소 분산 및 배회 목적지 밀집도·경로 안전 개선. 구현 및 격리 회귀 기록 완료, 실제 카엘·성능·실기기·최종 통합 검증은 T5에서 추적(미완료).

- [ ] **최초 캐릭터 로딩 구조 개선** ([PERF-001](../tasks/active/PERF-001.md) / T1~T3, 보류 · 재개 T1): 캐릭터 준비 후 약 5분 대기 현상을 실제 계측해 원인을 확정하고, 외형·의상·주민 50명·생활 세계·저장·PWA를 보존하면서 초기 진입 비용을 줄인다. T1 Chromium 1차 실측 PARTIAL(5분 지연 미재현, 오프라인 신규 테스트 수정); 재실측 및 실제 기기·배포 병목 확정 대기. 사용자 명시 재개 전 자동 착수 금지.

- [ ] **생활 세계 30분 연속 검증** ([WORLD-001](../tasks/archive/WORLD-001.md) / T8): [실패한 smoke](https://github.com/jaksim0sec/sernbeld/actions/runs/45583092588)의 120초 타임아웃 원인을 재현·수정하고 smoke 및 실제 Chromium 30분 soak를 통과시킨다. 30분 실행 기록을 남긴다.
- [ ] **카엘 NPC 첫 실콘텐츠 검증** ([WORLD-001](../tasks/archive/WORLD-001.md) / T8): 등록된 상인 납품 의뢰와 상인·부두 일꾼 담화를 실제 플레이에서 확인한다. 수락·제출·재원/보상·재로드·그룹 참여/종료 및 기존 일과 보존을 입증한다.
- [ ] **생활 세계 나머지 T8 게이트** ([WORLD-001](../tasks/archive/WORLD-001.md) / T8): 실제 UI·사건·그룹, 고빈도 7일 부하와 S22급 기기 성능 목표를 해당 작업 기준으로 검증한다. 논리 시뮬레이션 결과를 실기기 결과로 대체하지 않는다.
- [ ] **공용 아이템 경제 잔여 범위 정리** ([ITEM-001](../tasks/active/ITEM-001.md)): blocked 기록과 이후 WORLD-001 통합 결과를 대조하여 실제 미완료 범위만 재개하고 거래·소유·저장 및 기존 장착 호환을 검증한다.
- [ ] **의상 전체 품질** ([GARMENT-001](../tasks/active/GARMENT-001.md)): 극단 어깨 변형 기준 수정 및 기존 CI는 통과했다([근거](https://github.com/jaksim0sec/sernbeld/actions/runs/45589861513)). 남녀 실제 게임 자세에서 전체 의상 간섭, 실루엣·실기기 품질을 검증하고 남은 실패만 수정한다.
- [ ] **등반·턱 오르기 실게임 검증** ([MOVEMENT-002](../tasks/active/MOVEMENT-002.md)): 남녀 손발 접촉, 처마·차양·원기둥·경사 및 카메라를 실제 화면에서 확인한다. [T4 후속](../tasks/archive/MOTION-11261538.md#등반-자세와-수영-진입-후속)의 비정형 바위 손 접촉 오차, 꺾인 모서리, 모바일 조작감 확인을 포함한다. 사용자 지시에 따라 잔여 작업을 여기서 관리: 2026-12-01 완만한 바위 상부 facet 도달 수정 후 실제 Chromium wristGap 3cm 기존 기준 및 다른 각도 lip/hand gap, 램프·수영·착지, 남녀 리그·카메라·모바일 검증. 이전 실패 .1092567m; 합성 V8 423 assertions PASS; 이후 실제 Chromium [46572041487](https://github.com/jaksim0sec/sernbeld/actions/runs/46572041487) 여성 0° wristGap 0.05006666m로 개선됐으나 3cm 기준 FAIL. 다른 각도/품질 검증 유지. 공유 런타임 점유 해제.
- [ ] **지도 드래그 직후 터치 닫기** ([알려진 검증 범위](../knowledge/INDEX.md)): 모바일 Chromium의 PARTIAL 사례를 재현하고 실제 터치로 닫히는지 검증한다. 실기기 확인 여부를 분리 기록한다.

## P2 · 콘텐츠와 플레이 품질

- [ ] **월드 3대 권역 및 환경 디자인** ([기획 기록](../content/world-region-design.md), [카탈로그](../catalog/world-region-design.json)): 합의된 큰 배치·산지 보존·고대 석재 지면 원칙을 유지하고, 실제 보정 지형 기준 권역 경계·동선·공개 지명·랜드마크·도시 부지와 식생/지면 아트 규격을 별도 확정한다. 자연권역 콘텐츠 및 성소 상세 미확정; 사용자 합의 전 런타임 제작 착수 금지. 구현 후 실제 시각·이동·모바일 성능 검증.

- [ ] **훈련용 장비 4종 장착·경제 검증**: [카탈로그](../catalog/training-weapons.json), [제작 선례](../references/TRAINING_WEAPON_ART.md). 승인 GLB 전달 완료(6d2b74f), 원본 보존·신규 하급 아이템 정의·임시 SVG·장착 로더 연결. 실제 브라우저 시각·그립/수납·PWA·기존 저장 상점 및 임시 밸런스 검증 대기. 창은 별도; 견습검과 임시 대검·활·마법봉은 정식 장비로 이관.
- [ ] **정식 아이템 에셋 제작: 훈련용 목검 (training_sword)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 승인 GLB 등록, 정식 아이콘 교체 및 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 대검 (training_greatsword)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 승인 GLB 등록, 정식 아이콘 교체 및 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 활 (training_bow)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 승인 GLB 등록, 정식 아이콘 교체 및 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).
- [ ] **정식 아이템 에셋 제작: 훈련용 마법봉 (training_wand)** — 임시 SVG `icon.svgPath` in `src/entities/character/training-weapons.js`; 승인 GLB 등록, 정식 아이콘 교체 및 장착/표시 검증; [카탈로그](../catalog/training-weapons.json).

- [ ] **모듈형 3D 헤어 제작·물리·통합** ([HAIR-11260710](../tasks/active/HAIR-11260710.md) / T1~T6). 레퍼런스 01/07/08이 남녀 기본 두상·생성창·플레이어에 연결됐다. 독립 스프링/충돌, 나머지 스타일, S22급 실기기 프레임 및 전체 이동·의상 조합은 같은 작업에서 추적한다.

- [ ] **카엘 NPC 대화 콘텐츠 배치 통합** ([NPC-11252342](../tasks/active/NPC-11252342.md) / T1~T4, 계획): T1 중앙 키워드·배치 명세 기획, T2 외부 세션 생산 요청 및 결과 수신, T3 병합·규격 검사·키워드 재정의·자연성 검수, T4 실제 등록 및 main 통합. 현재 미착수.

- [x] **통합 NPC 대화 템플릿·진행 엔진** ([NPC-003](../tasks/archive/NPC-003.md) / T1~T5): 구현·자동 통합 검증 및 배포 종결. [CI 45606026442](https://github.com/jaksim0sec/sernbeld/actions/runs/45606026442), blocking 0. 실제 신규 graph 전체 게임 E2E 및 실기기는 NOT RUN(작업 기록 참조); 기존 WORLD-001 독립 검증 범위 유지, 실기기 TODO 신규 이관 없음.

- [ ] **임시 NPC 상태 말풍선 제거**: NPC 행동·담화 개발 중에는 `src/gameplay/gameplay.part.js`의 `devStatus`/`npc-dev-status` 및 `styles/menus-and-overlays.css`의 표시를 유지한다. 정식 행동·담화 기능 안정화와 개발용 관찰 필요성 종료를 확인한 뒤 임시 표시만 제거하고 실제 발화·50명 주민 등록을 보존한다. 제거 후 번들·실게임 검증. 현재 50명 인구의 동선·모바일 성능 및 상태 표시 실화면은 추가 검증 필요.

- [ ] **카엘 초기 생태·생활 경제 콘텐츠 통합** ([콘텐츠 범위](../content/kael-economy-20261125.md)): 승인된 항목과 실제 등록 상태를 대조한 뒤 미등록 에셋·채집·아이템·상점 연계를 우선 범위부터 완성한다. 신규 아이템은 [등록 규칙](../contracts/DELIVERABLES.md#신규-아이템-등록-및-후속-에셋-제작-필수)에 따라 임시 SVG 연결과 아이템별 정식 에셋 제작 TODO를 동시에 등록한다. 실제 배치·채집·거래·저장 검증을 포함한다.
- [ ] **이동·카메라 실기기 체감** ([이동 및 카메라 기록](../knowledge/INDEX.md)): 계단 추적, 모서리 이동, 낙하 및 방향 전환의 기존 수정 효과를 실제 카엘에서 확인한다. 재현된 잔여 문제만 수정한다.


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

- [ ] **공통 스탯·AP·피격·마력 성질** ([STAT-001](../tasks/active/STAT-001.md) / T1, T2, T2.5, T3, T4): T1 공통 스탯 및 T2 AP·실제 피격·유료 스킬 단계 구현 종결. Node world/코어 및 Chromium 유료 시전 직접 게이트 PASS(a6df021); 전체 CI의 기존 바위 등반 손목 간격 실패(.109m), 의상 진단 PARTIAL, 주민 assertion/신규 테스트 CI 재확인, 실기기·오프라인/시각 승인 최종 게이트 유지. T2.5 데이터 등록 계약·모션 ID 연결 종결(직접 V8 검증 PASS, 브라우저 사용자 제외). T3 PARTIAL: 마력 성질 6종 공용 색상·유료 lab 발현/피격·저장 연결 구현(직접 V8 1,103 assertion PASS), 정식 한손검 authored 편집/저장/유료 실행·실제 무기/해금 검사 연결 구현; 직접 Chromium/시각/실기기 확인 및 미승인 특수 효과 정책 남음. 기존 lab/preview 게이트 보존. T4 착수: 최신 67c753d CI의 통합 lab 클릭 차단 및 TRACE 중복 확인; flex shrink 수정·격리 Chromium 2 viewport 클릭 PASS, 실제 게임 재검증/DPS/저장/모바일/오프라인 및 기존 실패 유지.

- [ ] **모션 테스트 공간 전투 조작감 및 정식 콘텐츠**: [브라우저 회귀](../../tests/lab-encounter-browser.mjs)에서 두 상대 추격·시전, 피격과 승패, 조합 저장 및 격리 확인. 실기기 터치 응답·성능, 장기전 및 시야 밖 소리 구분의 체감 검증은 [STAT-001/T6](../tasks/active/STAT-001.md#t6-읽히는-실전-전투)에 기록. 정식 카엘 전투 대상 등록은 [STAT-001/T5](../tasks/active/STAT-001.md#t5-실전-전투-테스트-월드) 범위다. 이동 테스트 잔여 범위는 MOVEMENT-002 항목 참조.

- [ ] **TRACE 생산 파이프라인 실증** ([INFRA-001](../tasks/active/INFRA-001.md)): 신규 전체 의상·생태 에셋의 실제 품질/LOD, 독립 세션 UI 및 병렬 통합을 검증하고 재사용 효과를 기록한다.
- [ ] **Pages 게시 소스 확인** ([검증 정책](../validation/VALIDATION_POLICY.md)): 실제 배포 경로와 검증 SHA를 확인하여 검증 실패 산출물 차단 여부를 입증한다. 설정 변경이 필요하면 승인 범위를 확인한다.

새로 발견한 일은 해당 우선순위에 추가한다. 완료된 과제의 상세 근거는 TRACE 작업 기록 또는 검증 근거 링크에서 유지한다.

- [ ] **NPC 대화 UI 외형 개편** ([UI-11260149](../tasks/active/UI-11260149.md) / T2): T1 CSS main 반영·간이 Chromium 5개 화면 통과. 실제 GameUI 회귀·화면 캡처 및 최종 게이트는 동일 작업 T2에서 검증한다.

- [ ] **스킬 조각 통합 검증** ([STAT-001](../tasks/active/STAT-001.md)): 17종 공용 실행·제작/저장/임시 장착·피격 연결 (8d2ec32, V8 코어 1262 assertion PASS). 실제 gesture-lab-browser PASS(6694136 및 09cf3cc), UI SEED PASS(09cf3cc). 16종 실제 인벤토리 장착·유료 시전·저장 재로드 Chromium 회귀 추가 및 기존 물리 실패와 독립 실행; 672d238 실제 16종 inventory/browser PASS. 임시 블록 조립 UI 추가; 신규 CI 및 사용자 조작 확인 필요. 실제 조각별 피격·DPS/TTD·장착 시각·모바일/PWA 확인 및 오류만 수정. 카엘 전투 대상 및 정식 무기 진행·경제·비용·숙련·범위/관통 대상 정책은 미확정. 보호막/회복은 기존 모션/FX 참조만 등록, 독립 FX API는 사용자 지시로 보류. 다른 개발을 막는 게이트로 사용하지 않음.

- [ ] **순환 슬롯 전투 개편** ([SKILL-001](../tasks/active/SKILL-001.md) / T1~T2): V3 실월드·랩 UI/저장/순환 연결. 9e5ad22 Chromium UI/기본 순환 PASS, d72123d 코어 PASS(45/46, 기존 garment PARTIAL). 예약 입력·진단 중복·랩 삭제 복원 결함 수정 및 악의적 브라우저 회귀 추가. 최신 SHA Chromium·실기기 확인 필요. 사용자 지시로 밸런스는 논리 검토(수치 조정 근거 없으면 유지), 실제 판정·자원·모션 회귀 유지. STAT-001 독립 검증 보존.

- [ ] **상급 해골 조형 검토 및 런타임 적합성 (BONE-001)**: [8등신 조형 2차안](../references/skeleton-proportions/README.md#high-rank--form-refinement-without-species-redesign-2026-12-04)의 종족 정체성·실루엣 사용자 평가 후 장착, 기존 리그 모션, 교차/충돌, 게임 셰이더 및 실기기 확인. 승인 전 원본 런타임 보존.

- [ ] **공용 캐릭터 2톤 및 여성 카라 실게임 확인**: [RENDER-001](../tasks/active/RENDER-001.md), [GARMENT-001](../tasks/active/GARMENT-001.md). 동일 장면 플레이어/NPC/정찰대, 낮·밤·그늘, 여자 목 회전/LOD/시각 및 S22급 검증. 선택한 랩 프리셋과 비교.

- [ ] **HUD v8 레퍼런스 실제 게임 검증**: [HUD 규격](../UI_UX_DESIGN_GUIDELINES.md#전투-hud-v8-레퍼런스-적용-2026-12-04), [SKILL-001 HUD 후속](../tasks/active/SKILL-001.md#2026-12-04-hud-v8-presentation-follow-up). 실제 브라우저 가로/세로 safe area, 다중 터치·메뉴 숨김, 기술 부족/준비/시전 성공 및 거절, 모바일 GPU 비용과 실기기 체감 확인. 기존 UI SEED 및 SKILL/WORLD 최종 게이트 유지.
