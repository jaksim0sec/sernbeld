# 현재 구현과 기준 자료

아래 기존 웹의 구현 상태는 분기 기준 `main@b5c3c2740337985613d1a1f490de09863a95a808`의 비교 자료다. 새 공용 런타임의 실제 상태는 [공통 개발 기반](DEVELOPMENT_BASE.md), [시스템 레지스트리](SYSTEM_REGISTRY.json), [SHARED-001](../tasks/active/SHARED-001.md)에서 판단한다. 아래의 기존 웹 동작은 신규 엔진에 이식 완료된 것으로 보지 않는다. 아래는 영역별 진입점이다. [구조 이력](../STRUCTURE.md)과 [지난 기능 계획](../superpowers/plans/)은 당시의 변경과 제안을 추적할 때 사용한다.

| 영역 | 지금 작업할 기준 | 확인 범위 |
| --- | --- | --- |
| 게임·아트 | [게임 콘셉트](../../세른벨드_게임_컨셉_종합.md) | 확정 방향과 예시·미정 설정은 해당 문서의 구분을 따른다 |
| 캐릭터 | [Character Studio 런타임](../CHARACTERS.md#active-character-runtime), [기준 리그](../contracts/CHARACTER_RIG.md) | 플레이어와 NPC 공용 남녀 체형. 구형 독립 여성 메시도 저장소에 있다 |
| 의상 | [등록 계약](../../src/entities/character/clothing/README.md), [선례](../references/INDEX.md) | 카라·긴소매 셔츠·바지 기본 장착. 개별 포즈와 실기기 외형 검증 범위는 별도 확인 |
| UI | [UI/UX 지침](../UI_UX_DESIGN_GUIDELINES.md) 및 [공용 SEED](../../styles/seed.css) | 캐릭터 생성이 시스템 UI 기준. 마법진의 게임 콘텐츠 표현은 별도 목적에 맞춘다 |
| 달리기 스태미나 | [플레이어 물리](../../src/gameplay/gameplay.part.js), [회귀 검증](../../tests/player-physics.mjs) | 지상 달리기 중 소모, 소진 시 걷기 속도, 회복 중 허리 옆 원형 HUD |
| 등반·턱 오르기 | [물리](../../src/gameplay/gameplay.part.js), [표면 IK·카메라](../../src/entities/character/studio-integration.js), [작업 기록](../tasks/active/MOVEMENT-002.md) | 지형·벽·건물·원기둥(opt-in) 등반, 측면 이동, 턱 오르기와 처마·차양·전망대 돌출부 넘기(지붕·원뿔·차양은 `addRoof` 지면/일방향 발판); 50° 초과 지형은 미끄러짐(전용 포즈)·재점프 불가; 리그 좌우 대응 및 도달 보정, 충돌 없는 대체 등반 카메라. 실제 리그/현재 월드·랩 시각 품질 및 바위 접촉 재검증 필요 |
| 독립 모션 테스트 | [런타임](../../src/gameplay/gameplay.part.js), [전투 회귀](../../tests/lab-encounter-browser.mjs) | 플레이 설정 → 개발자 모드 → 모션 테스트 공간 → 실전 전투 시작. 녹슨 파수꾼과 잔뢰술사가 추격·선회·복귀하며, 난이도별 1/2/3개 공격 슬롯과 시전 시작 간격을 공유하며, 보통·어려움에서 추격 속도 및 지면 공격 대응 시간 조정. 기존 사망 자세 검증 기록은 STAT 상세 참조. 최신 사망/보상 정책은 실제 코드와 작업 기록으로 확인한다. 시야 보조 조준, 차폐, 광역·관통, 공용 피격 단계(최대 HP·피격 직전 HP 평균 대비 피해량, 15%/35% 경계 및 사망 우선 유지), HP·MP·SP, 승패·재시작, 랩 전용 블록 편집기 제거, 장비 및 정식 마법진 장착·재시전 유지, 적 수(1~6)·난이도·체력(공란은 기본) 설정을 전투 재시작 시 적용. 초월자 모드(공격 ×1000, 피해·경직 면역, MP/SP 무료 소비, 회피 재사용 대기 제거, 시전 가속, 이동 ×1~3, 부활·회복)는 랩 세션 전용이며 실제 브라우저 검증 대기. 시전 중 이동은 공용 action/locomotion 소유권을 따르고 회피와 공격의 수평 이동 충돌을 방지한다. 마지막 복귀 구간의 후속 입력은 최신 STAT/CONTROL 계약을 따른다. 일반·강피격의 피해를 받으며 연계 유지, 날아감·사망 시 중단 및 미발동 MP 반환. 적의 준비·위험·복귀를 원본 동작 단계로 구분하며, 낙뢰는 지면 예고와 판정을 같은 반경에서 해결한다. [전투 가독성 검증](../tasks/active/STAT-001.md#t6-읽히는-실전-전투). 기존 이동 구조물·인형은 일반 진입에서 사용 가능.  적이 쓰러진 자리에 재가 흩어지고 전리품을 줍는다. |
| 실월드 시작 기반 | [WORLD-002](../tasks/active/WORLD-002.md), [공용 배치](../../src/core/world-placement.js), [월드 전환 회귀](../../tests/world-replacement-browser.mjs) | 기존 섬 지형·수역·야외 길·웨이포인트 및 사용자 높이 보정 복구. 카엘 전용 구조물·지역 배치 비활성. 시작 시설 8개·주민 2명·채집/납품·공용 상대 2명 등록. 퇴역 카엘 scheduler 원본 보존. 지형 복구 후 Chromium 신규/기존 저장·스폰·랩 복귀 및 카엘 배제 PASS; 실제 신규 콘텐츠 E2E·통합·실기기/성능 게이트는 WORLD-002 참조. |
| 세르넬드 유골 군대 | [BONE-001](../tasks/active/BONE-001.md), [세계관](../content/serneld-skeletons.md) | 원본 초원 정찰대와 5집단/14분대(고원 8분대), 잠정 3계층 GLB. 패배한 유골은 재와 전리품을 남기며, 술사 또는 플레이어의 장시간 재조립 시전으로 일어난다. Chromium에서 실제 재조립, 장비 회수, 계층·직군 조합 7종의 적중과 저장 검증을 수행했다. 일반 동선의 조우 품질, 누적 성능과 실기기·시각 평가는 상세 기록 참조. |
| 생태·생활 경제 기획 | [구 카엘 후보 기록](../content/kael-economy-20261125.md) | 역사적 후보 자료; 기존 카엘 배치/통합 요구는 퇴역. 현재 월드용 선정·승인 필요. |
| NPC 대화·상호작용 | [계약](../contracts/NPC_DIALOGUE.md), [회귀](../../tests/npc-dialogue.mjs), [DOM 검증](../../tests/npc-dialogue-browser.mjs) | 기존 액션과 일과 재사용; 참여 패널/비참여 발화 분리, 안정 ID NPC 상태·참여 대화 기억 및 조건 재검증, 코어 참여 대화 세션·명시적 페이지 진행 연결. NPC 실제 경제 소유권 및 생활 엔진 기초는 별도 공용 계약 참조; 의뢰 완료·정보 중재 기반 친화도, 그룹 참여 선택/hold 연결; NPC-003/T4 공용 그래프·동일 세션 서비스·사건별 그룹 참여/current speaker 및 권위 지식·관계 트랜잭션 연결(격리 모듈·DOM 회귀); T5 [최종 CI](https://github.com/jaksim0sec/sernbeld/actions/runs/45606026442) 8071107 contracts 41/42, Chromium 11/12, 기존 PARTIAL 각 1, blocking 0, 패키징·배포 PASS. 그래프 DOM 4 viewport 및 NPC 50명 외형 검증 통과. [NPC-003 종결](../tasks/archive/NPC-003.md); 전체 게임 신규 graph E2E/실기기 NOT RUN, 실기기 TODO 이관 없음 |
| 아이템·NPC 공용 경제 | [공용 아이템 계약](../contracts/SHARED_ITEMS.md), [회귀](../../tests/shared-items.mjs) | 공용 실물/소유/지갑·거래·기존 저장 변환 1차, 현재 실월드/브라우저 잔여 검증은 ITEM-001 및 WORLD-002 참조 |
| 아이템·스킬·저장 | [코어](../../src/core/), [게임 진입](../../src/gameplay/gameplay.part.js), [산출물 계약](../contracts/DELIVERABLES.md) | 등록·저장 API와 런타임 호출 경로를 각각 확인 |
| 빌드·배포 | [검증·통합](../validation/VALIDATION_POLICY.md), [PWA](../PWA.md) | 배포된 SHA, 검증한 SHA, 작업 HEAD를 구분 |

| 생활 세계 인프라 | [계약](../contracts/LIVING_WORLD.md), [기존 검증](../tasks/archive/WORLD-001.md), [현재 지역 통합](../tasks/active/WORLD-002.md) | 공용 경제·등록·스케줄러·논리 이동·사건·담화 LOD·필요 기반 요청/친화도 및 직접/그룹 대화 연결. 기존 카엘 배치·주민·납품/담화는 비활성 역사적 fixture. 현재 월드의 신규 지역 통합과 30분/7일 부하·실기기 검증은 WORLD-002에서 계승. |

- 기본 공격·장비 정리: 한손검 베기, 대검 휩쓸기, 활 속사, 마법봉 마력탄의 무마력 기본 공격 연결. 테스트 공간은 등록 훈련 장비와 실 장비 성능/외형을 사용하고 임시 장비 정의와 지급 메뉴를 퇴역. 기존 저장의 임시 장비는 훈련 장비로 변환하고 찌르기는 신규 선택에서 제외(레거시 저장 호환 유지). 실행 검증 미확인.
- 스킬: [STAT-001](../tasks/active/STAT-001.md) 및 [SKILL-001](../tasks/active/SKILL-001.md). 등록 17종 authored binding, 마력 성질 6종, 공용 실행/저장/실전 접촉 및 정식 작업대·순환 슬롯. 12월 4일 실제 인벤토리 17종·재로드, 랩/실월드 회전·동시 입력·발사체 유지 직접 검증 PASS 범위 기록. 보호막/회복 독립 FX API 보류; 정식 진행/경제 밸런스·실기기 및 전체 게이트 미완료. 이전 임시 무기/블록 편집기는 역사적 기록.

- Painterly Anime v1 ([RENDER-001](../tasks/active/RENDER-001.md)): 자연·물·GLB 장비/유골과 Studio 의상에 공용 조명·대기 연결. 인간 피부·얼굴·눈·헤어는 사용자 피드백에 따라 기존 애니메이션 셰이더 복원. 실제 런타임/시각·성능·배포 검증 미완료.

- NPC 행동·대화 콘텐츠: [NPC-11252115/T6](../tasks/active/NPC-11252115.md), [NPC-11252342/T4](../tasks/active/NPC-11252342.md). 기존 카엘 시절 인원 배치·경비·부두 및 고유 대사는 역사적 기준. 공용 행동/접근/모션·그룹 순환과 등록된 범용 콘텐츠를 현재 지역 및 다인 fixture에서 재검증한다. T4의 24 named/15 group/12 reply 등록 증거는 상세 기록 참조. 새 마을용 배치는 미확정.

- **Starter town architectural candidate (WORLD-002/T3)**: original trade court, hillside housing and guild hall, shared placement, collision and scoped palette; data checks only. Actual gameplay, visual approval, service completeness and device gates remain open.

- **Blacksmith V10 / Broken-color Oil (PARTIAL):** original GLB and shared pigment maps integrated in v14 town source, collision/contact proxies and 4-slot light pool. See [architecture contract](../contracts/ARCHITECTURE_BROKEN_COLOR.md) and [WORLD-002](../tasks/active/WORLD-002.md); runtime/browser/device gates pending.

- **V10 reusable architecture kit (PARTIAL):** original GLB geometry harvested into five reusable modules, connected to v14 barrels/crates/workbenches/window frames and service facade lanterns. See [architecture contract](../contracts/ARCHITECTURE_BROKEN_COLOR.md). Browser appearance/contacts/device performance pending.

## 공용 기반의 현재 진입점
[SHARED-001/T1](../tasks/active/SHARED-001.md)부터 시작한다. 문서·자산 계승은 [TRACE 문서 색인](TRACE_DOCUMENTS.md)과 [자산 원장](ASSET_PRESERVATION.md)을 참조한다. 초기 08ced22의 TRACE, Native/WASM BVH parity, ARM64 compile은 [CI 47968621600](https://github.com/jaksim0sec/sernbeld/actions/runs/47968621600) PASS; 공용 권위 시뮬레이션과 실제 APK는 미구현이다.
