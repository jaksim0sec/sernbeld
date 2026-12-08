# 생활 세계 콘텐츠 작성

## 현재 공용 제작·검증 절차

1. [생활 세계](../contracts/LIVING_WORLD.md), [공용 아이템](../contracts/SHARED_ITEMS.md), [대화](../contracts/NPC_DIALOGUE.md) 계약으로 지역/장소/NPC/정의 ID와 승인 범위를 확인한다.
2. needs/actions/roles/profiles, 실제 시설/공급·작업 정책 및 조건을 검증 가능한 정의로 등록한다. 스케줄·needWeights·interruptPolicy·논리 시간 의미를 계승하고 행위자 ID 명령으로 실행한다.
3. 생산/소비/거래는 공용 원장과 명시 트랜잭션을 사용한다. 사회/사건/지식·대화/요청은 실제 권위 결과와 연결하며 별도 재화·관계 저장을 중복 생성하지 않는다.
4. 헤드리스에서 등록·시간 진행·저장/복원·오류 롤백·중복 보상·지역 비활성을 검증하고 실제 월드/표현에 연결한다. 카엘은 역사적 fixture로만 유지한다.
5. 논리 7일 및 밀집/비관측 스케줄 비용, 실제 30분 진행과 기기 frame time은 각각 측정한다. 기존 테스트는 비교 자료이지 새 런타임 PASS가 아니다.

## 기존 웹 제작 절차 — 계승 원본 및 비교 명령

아래는 분기 시점 제작 환경 및 검증 명령을 보존한 기록이다. 실제 제작/기존 웹 비교에 사용하되 새 공용 런타임의 필수 실행 의존성이나 완료 판정으로 사용하지 않는다. [검증 정책](../validation/VALIDATION_POLICY.md)을 따른다.


[생활 세계 계약](../contracts/LIVING_WORLD.md), [공용 경제](../contracts/SHARED_ITEMS.md), [산출물 등록](../contracts/DELIVERABLES.md)을 먼저 읽는다. 승인받은 실제 콘텐츠만 등록하며 테스트 시계나 fixture는 tests/에 둔다.

1. 기존 지역·장소·주민·아이템 정의 ID 확인. 새 아이템은 도감/실물·소유/품질·내구 계약에 등록하고 초기 지급/공급원을 별도 승인받는다.
2. [production 진입점](../../src/core/living-world-content.js)의 definitions에 needs, actions, roles, profiles 등록. 기존 주민 ID만 override 가능. roleId:null은 기존 일과 유지. 필요 범위/threshold, 게임 분, 가중치, interruptPolicy, 실제 placeId를 지정한다. 의뢰 needKey는 role/profile/action needWeights에 포함한다.
3. trusted handlers의 plan은 읽기 전용 조회를 사용하고 성공 plan 또는 실패 이유 반환. 소비·생산·거래는 configureItems의 공용 정책과 command, 필요하면 reserve 사용. 이동은 기존 route adapter를 사용하며 효과와 경제 거래 중복 금지.
4. societyHandlers의 평가/전파/지표는 실제 상태 기반. 사건은 안정 원인 key, 영향 NPC, 실제 subjectRefs, factKeys 및 직접 관찰자를 명시. 원인이 사라지면 평가 결과에서 제외. 단순 관측으로 재산/친화도 변화 금지.
5. conversationTemplates는 지역, 2~4명 slot/tag, turn/초, eventTypeId 및 화자가 실제 아는 factRefs 지정. participationActions는 reply/question/share/request. requestPolicies는 실제 필요, 공급 정의, 품질, 수량, 보상, TTL, needDelta 등록. 재원 및 공급 가능성 검증. 관계 정책은 의미 있는 행동에만 연결.
6. 전체 참조 검사 및 기존/새 저장 초기화, 재로드, 오류 롤백, 빈 콘텐츠 검증. 실제 콘텐츠의 ID/승인/검증 근거를 카탈로그와 작업 기록에 남긴다.

## NPC-003 그래프 대화 작성

- 기존 선형 group turns 및 NPC 인사/서비스를 보존한다. 새 고유/범용/사건 화제는 [NPC 대화 계약](../contracts/NPC_DIALOGUE.md)의 version=1 graph를 등록한다. 고유 NPC와 범용 템플릿은 같은 topicId에 대해 우선순위로 선정되며, 사건은 해당 NPC가 아는 active event의 별도 화제로 노출한다. 새로운 엔진이나 독립 재화·관계 저장을 만들지 않는다.
- 개인 1NPC+player, 사건 최대 4NPC+player; ambientPath는 그룹 관찰·참여가 필요한 경우에만 명시한다. 명시 선택으로만 허용 효과를 실행하고, 실패/stale/종료 및 화제 복귀를 작성한다. 기존 지식·quote·접근·scheduler 검증을 사용한다. 신규 production 작성 전 승인 범위를 확인하고 fixture는 tests/에 둔다.

## 검증

- `node tests/living-world-integration.mjs`, `node tests/living-world-runtime.mjs`: 목적→공급→변화→담화→참여/미참여→해결, 중복 보상 방지. 미등록 정책은 fallback으로 남으며 완성 콘텐츠로 간주하지 않는다.
- `node tools/verify.mjs core world browser`, `node tools/build-game.mjs --check`, `node tools/check-infra.mjs`, PWA 오프라인 재실행. 변경 번들과 precache를 함께 확인.
- 성능은 동일 모바일 월드/카메라 frame p50/p95, heap, draw calls, localStorage 실제 쓰기, 30분 실플레이 및 7일 논리 진행을 기록. 2ms p95/4ms slice 목표 및 10% 회귀 한계는 실제 측정 없이는 통과로 표기하지 않는다.

- 논리 부하 회귀: `node tests/living-world-performance.mjs`. 100/300/1000 인구의 초기 스케줄링, 7일 sparse queue, 비관측/밀집 담화 카운터 및 저장 크기 계측. 기기 프레임 시간과 구분한다.

- 첫 production 사례: 카엘 상인 3명의 기존 채집물 납품(품질·NPC 자금·친화도·1회 보상) 및 상인/부두 일꾼 담화. `tests/kael-living-content.mjs`는 실제 production 모듈을 읽는다. 기존 일과를 대체하지 않으며 그룹 크기별 2~4인 템플릿을 등록한다. 신규 아이템은 [신규 아이템 등록 규칙](../contracts/DELIVERABLES.md#신규-아이템-등록-및-후속-에셋-제작-필수)에 따라 임시 SVG 아이콘을 실제 연결하고 같은 변경에서 전역 TODO에 정식 에셋 제작을 등록한다.
