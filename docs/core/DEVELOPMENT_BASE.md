# SERNBELD — 공통 개발 기반 명세

> **현행 적용 경계 (2026-12-15):** 이 문서는 아키텍처와 승인 계약의 원본이지 활성 작업 큐가 아니다. §9 채택 결정이 이전 제안보다 우선하며, 실제 상태·현재 작업·전투 보류는 [현행 SHARED-001](../tasks/active/SHARED-001.md)에서만 읽는다. M0~M7은 의존성 지도이지 모든 과거 실험을 완료해야 하는 직렬 게이트가 아니다. 승인되지 않은 게임 규칙의 구현/검증을 정식 설계로 해석하지 않는다. 이전 [정확한 원문](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/core/DEVELOPMENT_BASE.md) 보존.

- 문서 역할: 콘텐츠 범위, 시스템 분류, 실행 구조, 소유권, 제작 및 이식의 공통 기준
- 대상: 오프라인 우선 공유 런타임 기반 Web/WASM 및 Android 네이티브 게임. Android를 우선 네이티브 대상으로 한다. Linux는 헤드리스 검증 대상이다.
- 상태: sernbeld_main 채택본. §9의 확정 결정과 제한을 함께 적용한다.
- 조사 기준: `main@b5c3c2740337985613d1a1f490de09863a95a808`, `research/native-android-runtime@697c8657fd1ddc8be2e8b6c1bced240e5c51dba3`.
- 기존 `AGENTS.md`, TRACE, 분야별 승인 계약은 유지한다. 상충하는 계약의 변경은 별도 합의를 거친다.

## 1. 목적과 제품 범위

세른벨드는 세계 속에서 자신의 삶을 개척하는 하이 판타지 오픈월드 RPG다. 전투·탐험뿐 아니라 생활·생산·경제·사회 활동을 핵심 플레이로 취급한다. 직업은 고정된 시작 클래스가 아니라 활동, 숙련, 지식 및 사회적 관계를 통해 형성되는 전문화다. NPC와 세계는 플레이어가 참여하지 않는 동안에도 정의된 규칙에 따라 변화한다. 커스텀 기술과 마력의 구성, 캐릭터 외형과 모션, 회화적 아트 디렉션은 계승한다.

새 개발 기반은 기존 웹 구현의 구조를 그대로 일반화하는 것이 아니다. 기존 콘텐츠와 검증된 동작·계약을 기준으로, 플랫폼에 독립적인 실행 구조를 수립한다. 브라우저는 게임 실행 대상 중 하나이며 HTML/Three.js는 기존 제작·검수 환경으로 유지한다.

### 범위의 구분

| 구분 | 정책 |
|---|---|
| 계승 | 기존 승인 콘텐츠, 규격, 게임플레이 의미, 원본 에셋 및 검증 근거 |
| 목표 | 기획상 명시된 미개발 콘텐츠. 담당 시스템의 설계 입력으로 사용하며 즉시 구현을 강제하지 않는다. |
| 후보 | 채택이 확정되지 않은 콘텐츠. 기술적 실험 또는 별도 기획 승인 대상으로만 관리한다. |
| 제외·퇴역 | 폐기된 콘텐츠와 이전 구현. 저장 호환 및 역사적 테스트 자료를 제외하고 신규 런타임에 옮기지 않는다. |

구체적인 수치·개별 콘텐츠 수량·출시 일정은 이 문서에서 확정하지 않는다. 콘텐츠 목표와 구현 상태를 별도로 기록한다. 후보를 근거로 공용 인터페이스나 추상화 계층을 선행 구축하지 않는다.

## 2. 콘텐츠 및 시스템 분류

다음 6개 대분류, 34개 관리 영역을 공식 분류 체계로 사용한다. 영역 ID는 안정적으로 유지한다. 각 영역은 책임의 경계이며 반드시 독립 클래스, 라이브러리, 프로세스 또는 디렉터리 하나를 의미하지 않는다. 하위 항목은 해당 영역의 수용 범위이며 전부 구현 완료됐거나 채택됐다는 의미가 아니다. 영역별 목표는 기존 승인 기획과 작업 기록을 참조하고, 신규 제안은 별도 승인 전까지 후보로 표시한다. 분류표의 미완료 항목은 조사 기준 시점의 참고이며 최신 구현 상태의 원장은 시스템 레지스트리와 TRACE다.

### A. World — 세계 및 공간

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| A01 | 월드·지역 | 대륙, 권역, 마을, 필드, 독립 공간, 지역 전환, 활성화·비활성화 | `region-lifecycle`, 월드 배치 / 실제 리소스 스트리밍·지역 전환·저장 복원 |
| A02 | 건축·시설 | 건물, 실내, 출입구, 가구, 작업장, 상점, 길드, 유적, 시설 슬롯 | `town-v14`, `architecture-kit`, `building-interior` / 시설 이용·실내 자원 수명 통합 |
| A03 | 자연환경 | 지형, 경사, 수역, 식생, 낮·밤, 기후·날씨, 환경 조건 | 지형 패치·렌더링 / 환경 상태와 이동·생태의 연결; 심화 기후는 후보 |
| A04 | 생태 | 종족, 생물, 서식지, 개체군, 집단 행동, 생성·소멸·재생성 | 유골 군대, 생태 프로토타입 / 현 월드 조우·활성화·생태 상태 통합 |
| A05 | 탐험·교통 | 지도 지식, 지점 발견, 웨이포인트, 포탈, 이동 스크롤, 탐험 기믹 | 기존 지도·웨이포인트 / 발견·이동 해금·포탈 정책 |

### B. Actor — 개체 및 행동

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| B01 | 엔티티 | 안정 ID, 생성·해제, 플레이어, NPC, 생물, 유골, 상호작용 개체, 드롭 | `entity-registry`, `region-lifecycle` / 공통 런타임 등록·해제 및 상태 수명 |
| B02 | 외형 | 체형, 얼굴, 눈, 헤어, 의상, 액세서리, 장착 외형, 프리셋 | Character Studio 및 의상 레지스트리 / 공용 외형 데이터·플랫폼 렌더 연결 |
| B03 | 이동·충돌 | 걷기, 달리기, 점프, 회피, 수영, 등반, 턱 넘기, 경사, 접촉, 경로 | Player·world-collision 계열 / 실제 충돌·등반·수영 의미의 이식 |
| B04 | 모션 | 기준 리그, 스키닝, 로코모션, 전투·생활 모션, 표정, 제스처, IK, 전환 | Studio·avatar-motion·gesture 계열 / 자세 소유권·접촉·모션 리소스 공통화 |
| B05 | 행동·AI | 행동 선택, 일과, 필요, 직업 행동, 순찰, 추적, 집단, 논리 이동, AI LOD | `npc-behavior`, `npc-scheduler`, `resident-activity`, 유골 런타임 / 공용 행동 수명·부하 관리 |
| B06 | 상호작용 | 대상 선택, 접근, 조사, 줍기, 대화 시작, 시설 이용, 착석, 운반 | 기존 NPC·시설·아이템 접근 처리 / 공통 요청·조건·취소·결과 규격 |

### C. Gameplay — 게임 규칙

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| C01 | 능력·성장·직업 | HP/MP/SP, 능력치, 경험, 숙련, 재능, 전문화, 기술 습득, 직업 자격 | `entity-stats`, mastery 및 스킬 규격 / 활동 기반 성장·전문화 |
| C02 | 전투 | 조준, 공격, 방어, 피격, 피해, 상태 이상, 패배, 회복, 전리품 발생 | `combat-*`, 유골 전투 / 실행 단계·이동·모션·자원 소유권 정리 |
| C03 | 기술·마법 | 기술 조각, 커스텀 구성, 마법진, 마력 성질·배분, 컴파일, 실행, 해금, 재사용 대기 | `skill-engine`, `skill-runner`, `skill-library`, `mana-natures` / 실제 성장·경제·효과 연결 |
| C04 | 아이템·장비 | 정의, 스택, 개별 인스턴스, 소유·보관, 사용·소비, 장착, 내구도, 강화·재련·개조·마력 부여 | `shared-items`, `inventory` / 아이템 변형 규격·효과·저장 호환 |
| C05 | 생산·생활 | 채집, 농업, 낚시, 요리, 조제, 가공, 제작, 수리, 작업 시설, 레시피, 생산 품질 | 공용 경제·생활 세계·starter 생산 콘텐츠 / 실제 생산 루프 및 숙련 |
| C06 | 경제·유통 | 화폐, 지갑, 거래, 재고, 가격, 납품, 운송, 공급망, 고용, 유료 서비스 | `shared-items`, 생활 세계 거래 / 서비스·물류·장기 경제 검증 |
| C07 | 사회·조직 | 관계, 친화도, 평판, 길드, 세력, 소속, 관계 변화, 사회적 인정 | `world-society`, NPC 관계·담화 / 조직·직업·사건 연결 |

C04의 아이템 강화는 개별 인스턴스의 변형으로 취급한다. 강화 전용 원장이나 별도 능력치 계산기를 구축하지 않는다. 강화 정책은 정의 데이터, 적용된 변형은 인스턴스 상태, 재료·화폐 소모는 기존 트랜잭션, 결과 성능은 공용 능력치·효과 시스템이 소유한다. 제작·재련·수리의 작업 실행은 C05를 사용한다. 변형 종류와 수치, 성공·실패 정책, 시각적 변화는 별도 기획 승인 대상이며 현 단계에 선행 구현하지 않는다.

### D. Narrative — 서사·지식

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| D01 | 퀘스트·사건 | 의뢰, 조건, 목표, 진행, 완료·실패, 보상, 연쇄, 자율 세계 사건 | `npc-quests`, `npc-requests`, 길드 의뢰판 / 공통 진행·표시·보상 계약 및 사건 참조 |
| D02 | 대화 | 참여 대화, 주변 발화, 그룹 대화, 선택지, 조건, 화제, 기억, 서비스 연결 | `npc-dialogue`, `npc-topic`, `npc-conversation`, `npc-participation` / 현 월드 연결·UI 독립 |
| D03 | 세계관 | 역사, 신화, 문명, 문화, 종족, 지역·세력 서사, 콘텐츠 간 정합성 | 기획 및 유골 세계관 문서 / 안정 ID와 실제 콘텐츠 참조 |
| D04 | 지식·기록 | 도감, 발견, 책, 기술 지식, 정보 획득, 튜토리얼, 안내 기록 | 대화 지식·일부 진행 상태 / 독립 지식 소유 및 조회 계약 |

세계 사건의 발생·지속·종료는 퀘스트 수락 여부와 독립적이다. 퀘스트는 사건을 참조하고 참여와 보상을 관리할 수 있다. 기존 길드 의뢰, 필요 기반 NPC 납품, 외상 퀘스트는 성격이 다르므로 데이터 저장소를 무조건 합치지 않는다. 실제로 공유하는 목표·조건·진행·보상 계약만 추출한다.

### E. Presentation — 표현 및 인터페이스

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| E01 | HUD | 미니맵, 방위·시간, 퀘스트 추적, HP/MP/SP, 스킬, 상호작용 표시, 터치 조작 | `index.html`, `hud.css`, `combat-hud-effects`, `entity-health-arcs` / 공용 상태 모델 |
| E02 | 개별 UI | 메인 메뉴, 캐릭터 생성, 지도, 인벤토리, 장비, 강화, 상점, 제작, 대화, 프로필, 설정, 알림, 로딩·오류·복구 | UI SEED, `styles/`, `src/ui/` / 화면 라우팅·포커스·입력·공용 컴포넌트 |
| E03 | 카메라·연출 | 1/3인칭, 충돌 회피, 조준, 대화, 프리뷰, 화면 전환, 시네마틱 후보 | 기존 CameraRig 및 제어 코드 / 공통 카메라 상태·월드 질의 |
| E04 | 렌더링 | 장면, 재질, 조명, 그림자, 식생, 물, 대기, LOD, 후처리, 품질 설정 | Painterly·Broken-color Oil 계약, Three.js 렌더 / 셰이더·색역·스키닝 parity |
| E05 | 이펙트 | 마법, 공격, 피격, 이동, 상태, 재 소멸, 포탈, 환경, 제작 연출 | 기존 스킬·전투 표현 / 공용 효과 정의·생명주기·부착·자원 예산 |
| E06 | 오디오 | BGM, 환경음, 발소리, 상호작용·전투 효과음, 공간 음향, 채널·볼륨·중단 복구 | 전용 공용 체계 확인 필요 / 오디오 리소스·재생 이벤트 및 플랫폼 연동; 음성 콘텐츠는 후보 |

HUD, 화면 UI, 월드 내 UI는 표시 위치와 생명주기를 구분하되 디자인 토큰, 아이콘, 폰트, 접근성, 입력·포커스 규격은 공유한다. UI와 이펙트는 게임 상태의 권위자가 아니다. 미니맵과 월드맵은 동일한 월드·발견 정보를 조회한다. 현재 HTML/CSS/SVG는 디자인과 웹 표현의 원본으로 활용하되 공통 게임 규칙의 의존성이 되어서는 안 된다.

### F. Infrastructure — 공용 기반 및 생산 체계

| ID | 영역 | 수용 범위 | 기존 기반 및 주요 미완료 범위 |
|---|---|---|---|
| F01 | 에셋·리소스 | 출처, ID, 원본, 변환, manifest, 로딩, 캐시, 공유, 참조 수명, 해제 | `assets/`, 카탈로그, export/bake 도구 / 단일 원본·플랫폼 산출물 체계 |
| F02 | 데이터·계약 | 스키마, 안정 ID, 참조, 버전, 이벤트, 명령, 데이터 검증, 문자열·현지화 | 코어 정의·카탈로그·이벤트 / 실행용 정의 분리 및 교차 검증 |
| F03 | 지속성 | 새 게임, 저장·로드, 버전 이관, 월드 차이, 자동 저장, 복구 | Save 및 `sernbeld.save.v1` / 플랫폼 독립 저장 구조와 이관 검증 |
| F04 | 플랫폼 | 실행·종료, 시간, 파일, 입력 장치, 터치, 화면, 앱 중단·복귀, 그래픽 표면, 배포 | PWA·브라우저 런타임, Android 실험 / 호스트 인터페이스 및 공통 빌드 |
| F05 | 제작 도구 | HTML/Three.js 모델·모션·UI 스튜디오, 월드 배치, 내보내기, 프리뷰, 디버그 랩 | `tools/dev/`, 기존 제작 도구 / 공통 exporter 및 실제 런타임 자료 재사용 |
| F06 | 품질·운영 | TRACE, 등록 검증, 회귀, 시각 비교, 성능·메모리, 빌드, 배포, 진단 | `tests/`, `tools/verify.mjs`, GitHub Actions / 공유 런타임·Android 검증 체계 |

### 범위 유보

- 주거 소유·가구 배치, 동료, 탈것, 범죄·치안, 지역 정치, 심화 기후·환경 퍼즐, 음성 대화·시네마틱은 별도 승인 후보로 유지한다.
- 실시간 멀티플레이는 향후 전환 가능성을 열어 두되 현재 필수 구현 범위는 아니다. 3.5의 호환 조건만 적용한다. 가챠, 시즌 패스, 고정 클래스 및 일일 과제는 현 공통 기반의 필수 범위가 아니다.
- 폐기된 카엘 전용 배치·주민·대사, 기존 동굴·성소·야영지 및 구형 임시 전투 콘텐츠는 자동 복원하지 않는다. 공간·전투·저장 등 공용 규격과 회귀 fixture만 계승한다.

## 3. 실행 아키텍처

콘텐츠 분류는 제품의 수용 범위이고 실행 계층은 코드의 책임·의존 방향이다. 둘을 동일시하지 않는다. 공통 코어는 브라우저 객체, DOM, Three.js, WebGL 컨텍스트, Android Activity, JNI 객체를 직접 참조하지 않는다.

| 계층 | 책임 | 의존 및 제약 |
|---|---|---|
| Application | 부팅, 게임 세션, 프레임 진행, 시스템 조립, 월드 전환 | 하위 시스템을 조립한다. 자체적으로 도메인 상태를 중복 관리하지 않는다. |
| Presentation | HUD·화면 모델, 카메라, 장면 표현, 효과, 음향 표현 | 게임 상태를 조회하고 명령을 전달한다. 그래픽·UI 백엔드는 플랫폼 구현 가능. |
| Gameplay | 성장, 전투, 기술, 아이템, 생산, 경제, 사회, 퀘스트, 대화, 세계 시뮬레이션 | Runtime의 실행 계약과 콘텐츠 정의를 사용한다. 플랫폼과 표현 계층을 직접 호출하지 않는다. |
| Runtime | 엔티티, 공간 질의, 충돌, 이동, 모션, 리소스, 렌더·오디오 실행 기반 | 플랫폼 중립 타입과 명시적 호스트 계약을 사용한다. 세른벨드 개별 콘텐츠를 하드코딩하지 않는다. |
| Platform | OS·브라우저 연결, 파일, 시간, 입력, 저장, 그래픽·오디오 표면 | 공용 호스트 계약을 구현한다. 게임 규칙을 소유하지 않는다. |
| Content & Assets | 콘텐츠 정의, 스키마, 에셋 manifest, 원본과 생성물 | 실행 계층에서 읽는 입력 자료. 플랫폼별 수동 복제 금지. |

Application에서 호스트 구현을 주입한다. Gameplay → Runtime/공용 계약의 의존은 허용하지만 역방향 게임 규칙 의존을 금지한다. Runtime의 저수준 충돌·애니메이션 실행과 Gameplay의 이동·행동 정책이 중복 소유되지 않도록 책임을 나눈다. 세른벨드 고유의 등반·수영·회피·자원 소비 정책은 game에 두고 engine은 필요한 실행 기능을 제공한다. 기존 구현을 이식할 때 이 경계 때문에 알고리즘을 불필요하게 분할하지 않는다. 플랫폼별 표현 구현은 동일한 명령 및 상태 계약에 연결한다.

### 3.1 목표 코드 구조

아래는 신규 공통 런타임의 논리적 목표 경로다. 기존 웹 소스는 병행 이식 중 보존하고, 해당 시스템을 실제로 이식할 때만 필요한 파일을 생성한다. 빈 계층, 사용하지 않는 인터페이스, 전 영역별 강제 모듈화를 만들지 않는다.

```text
sernbeld/
├── engine/
│   ├── entity/
│   ├── spatial/
│   ├── collision/
│   ├── movement/
│   ├── animation/
│   ├── rendering/
│   ├── audio/
│   └── resources/
├── game/
│   ├── application/
│   ├── world/
│   ├── ecology/
│   ├── actor/
│   ├── interaction/
│   ├── progression/
│   ├── combat/
│   ├── skills/
│   ├── items/
│   ├── production/
│   ├── economy/
│   ├── society/
│   ├── quests/
│   ├── dialogue/
│   ├── knowledge/
│   ├── contracts/             # 공용 명령·상태 계약(필요한 것만)
│   └── persistence/
├── presentation/
│   ├── hud/
│   ├── screens/
│   ├── components/
│   ├── camera/
│   ├── effects/
│   ├── theme/
│   └── localization/
├── content/
│   ├── schemas/
│   ├── worlds/
│   ├── buildings/
│   ├── species/
│   ├── actors/
│   ├── professions/
│   ├── skills/
│   ├── items/
│   ├── recipes/
│   ├── services/
│   ├── factions/
│   ├── quests/
│   ├── dialogues/
│   └── lore/
├── assets/
│   ├── source/
│   ├── runtime/
│   └── manifest/
├── platform/
│   ├── web/
│   └── android/
├── tools/
├── tests/
└── docs/
```

### 3.1.1 공용 엔진 정상화: 현재 구현과 목표 경계 (2026-12-15)

목표 산출물은 **원본 게임의 실행 가능한 신규 개발 기반**이다. 다음은 기존 작업 ID가 아니라 제품에 필요한 실제 구성과 의존 관계다.

```text
원본 정의·에셋 (src/, assets/)
        ↓ 공용 콘텐츠 준비 (content/worlds/)
  버전 고정 월드 정의 + 표현 자산
        ↓
  sernbeld_authority (Scene, Session, domain owners)
        ↓
  sernbeld_runtime (공용 명령, 조회, 복원, 수명 경계)
       ↙                              ↘
 Web/WASM host + 기존 렌더             Android JNI + native renderer
       ↓                              ↓
 원본 제품 Web / offline HTML         동일 콘텐츠의 Android 제품
```

Native headless는 같은 공용 코어와 런타임을 실행할 수 있다. 테스트/진단 실행기는 위 계층의 소비자다. 제품은 테스트 실행기 또는 진단 장면을 필요로 하지 않아야 한다.

| 현재 코드의 실질적인 간극 | 만들 결과 / 직접 완료 증거 |
| --- | --- |
| CMake 공용 코어는 존재하지만 host 연결이 플랫폼 대상별 직접 소스로 포함되고 test targets가 항상 생성됨 | 공용 runtime target, 제품-only 구성, 실제 native ABI 실행; WASM/Android는 같은 타깃을 링크 |
| 제품 Web package 생성이 region 조합, 기존 소스 조각 추출, 진단 자산 준비에 의존; Android는 전체 authority-content를 패키징하는 별도 진입 | 원본 정의에서 한 번 생성되는 제품 콘텐츠 계약; 각 플랫폼이 같은 콘텐츠 ID/해시·월드 정의를 소비, 진단 선택은 독립 |
| Session이 세계 데이터, 권위 상태와 tick 중재, 보존 포맷을 소유; Scene에는 원본 데이터와 mutable collision cache가 혼재 | 원본 데이터의 명시적 수명과 권위 상태의 단일 갱신 경계, 저장 복원에서 안전한 재사용; 승인된 동작을 변경하지 않는 의존성 분리 |
| Web preview는 제품/진단 공용 렌더 경로이며 Android Activity는 별도 프레임 루프와 표현을 구현 | 공통 실행/입력/스냅샷 계약, 플랫폼 독립적인 시간·명령 정책, 표현 자원과 수명은 각 플랫폼 소유; 실제 플레이 동작 비교 |
| Web 전체 지역은 동작하나 Android는 별도 diagnostic scene 실행; 원본 UI 및 콘텐츠 범위 일부 미연결 | 동일 원본 지역의 실제 제품 실행을 양 플랫폼에서 검증; 미구현 기능은 개별 개발로 돌아갈 수 있는 상태를 명시 |

실행 순서는 의존성으로 정한다. 먼저 런타임과 제품 빌드 경계를 확립하고, 공용 제품 콘텐츠 계약을 연결한 뒤, 실제 제품 경로에서 프레임·상태·리소스 결합을 정리한다. 원본 플레이 경험 및 저장을 보존하며 양 플랫폼의 실행 결과를 비교한다. 어느 단계도 특정 도메인 전체 완료를 요구하지 않는다. 전투 기획 확장이나 새 렌더 엔진 채택은 이 정상화의 요건이 아니다. 기존 단일 HTML/실기기 품질 게이트를 유지하고 완료 판단은 실제 제품 실행, 콘텐츠 재사용, 독립 빌드, 변경 범위에 근거한다.

**빌드 사용:** `cmake -S . -B build/runtime -DCMAKE_BUILD_TYPE=Release -DSERNBELD_BUILD_TESTS=OFF`, `cmake --build build/runtime --target sernbeld_runtime --parallel`. Web은 기존 `authority_preview` 타깃, Android는 기존 `sernbeld_authority_preview` 타깃 이름을 호환 유지한다. 검증은 기본 ON 구성의 기존 타깃을 사용하며 `authority_host_native`는 기존 생성 콘텐츠로 같은 host ABI의 짧은 직접 실행 검증을 제공한다. 별도 새 엔진이나 별도 게임 규칙이 아니다.

### 3.2 언어 및 런타임 정책

- C++는 공유 엔진 및 측정으로 필요성이 확인된 연산의 기본 후보로 한다. Web은 WASM, Android는 NDK 빌드로 동일한 소스를 실행한다.
- 기존 순수 JS 게임 규칙은 보존 가능한 계약·알고리즘이다. 실행 환경으로 브라우저 JS와 Android QuickJS, 양쪽 동일 QuickJS, C++ 이식의 비용 및 일치성을 비교한 뒤 단일 권위 구현을 선택한다. 기존 browser-dependent JS를 그대로 옮길 수 있다고 가정하지 않는다.
- 콘텐츠 정의는 검증 가능한 JSON 또는 동등한 버전 관리 형식으로 분리한다. 복잡한 범용 스크립트 언어를 JSON 안에 만들지 않는다.
- C++/JS 또는 호스트 경계를 넘을 때 안정된 핸들, 버전이 있는 타입·ABI, 명시적 소유권 및 묶음 단위 호출을 사용한다. 객체·관절별 매 프레임 JNI/JS 호출을 기본 구조로 삼지 않는다.
- 렌더러 후보(sokol_gfx, bgfx), 로더(cgltf), 오디오(miniaudio), Android 호스트(GameActivity), 물리(Jolt)는 독립적으로 검증한다. 연구 단계의 후보를 필수 의존성으로 간주하지 않는다. Jolt 채택 시에도 기존 이동·지형 접촉·등반 정책을 자동 대체하지 않는다.
- 웹과 네이티브의 GPU 리소스 및 그래픽 백엔드는 독립 소유한다. 렌더 명세와 에셋은 공유한다. 미래 Metal/iOS 지원을 막는 플랫폼 종속 API는 공통 코어에 유입시키지 않되, iOS 구현을 선행하지 않는다.

### 3.3 상태 소유권

| 상태 또는 결과 | 최종 소유자 | 제한 |
|---|---|---|
| 엔티티 ID·활성 상태 | 엔티티 런타임 | 렌더 객체의 존재와 논리 엔티티 생존을 동일시하지 않는다. |
| 지역 활성 상태 | 월드 생명주기 | 리소스 관리자가 실제 로딩·해제를 수행한다. |
| 시뮬레이션 시간 | World Clock | 호스트 시간·프레임 시간과 별도이며 중단·복귀 정책을 명시한다. |
| 위치·속도·접촉 상태 | 이동 시스템 | AI·스킬·모션·UI는 이동 의도를 요청한다. |
| 몸 방향·이동/행동 중재 | 공용 행동·이동 조정기 | 이동, 조준, 피격, 등반 간 우선순위를 한곳에서 결정한다. |
| 행동 실행 단계·취소 | 행동 처리기 | 행동별 실행 규칙을 사용하고 비용·결과를 중복 처리하지 않는다. |
| 시뮬레이션 관절·접촉 포즈 | 모션 시스템 | 루트 이동 요구는 이동 시스템에 전달한다. 판정에 필요한 포즈와 화면용 보간·장식 포즈를 구분한다. |
| HP/MP/SP·성능 | 능력치 시스템 | 전투·아이템 효과는 변경 요청을 제출한다. 파생 능력치는 원본 상태에서 계산한다. |
| 적중·피해 결과 | 전투 시스템 | 효과·모션·UI의 존재를 실제 적중 조건으로 사용하지 않는다. |
| 기술 실행 단계·비용 요구 | 기술 실행기 | 실제 자원 차감·환급은 자원 소유자가 확정한다. 중복 적용을 방지한다. |
| 아이템 소유·변형·화폐 | 공용 아이템·경제 원장 | 장착·생산·거래·강화가 원장을 우회하지 않는다. |
| NPC 행동 선택·일과 | AI/스케줄러 | 공용 행동·경제·상호작용을 통해 실행한다. |
| 사회 관계·평판 | 사회 시스템 | 대화와 경제의 확정 결과를 반영한다. |
| 발견·지식 | 지식 시스템 | 지역 발견 및 NPC가 아는 정보의 권위 상태를 관리한다. |
| 대화 세션·대화 기억 | 대화 시스템 | 사회 관계·지식은 해당 소유자에게 변경을 요청한다. UI는 영속 상태를 소유하지 않는다. |
| 사건 상태 | 세계/사건 처리기 | 퀘스트 상태와 구분한다. |
| 퀘스트 진행 | 퀘스트 처리기 | 목표·보상은 중복 확정되지 않는다. |
| 카메라·UI·효과 | 표현 계층 | 게임 권위 상태를 직접 수정하지 않는다. |
| 저장 직렬화·이관 | 지속성 시스템 | 도메인 소유권을 대체하지 않고 확정 상태를 수집한다. |

기존 공유 아이템 원장에 화폐·소유·거래가 함께 존재한다는 점을 보존한다. 디렉터리 분류가 데이터의 중복 소유를 요구하지 않는다.

### 3.4 실행 순서 및 수명

- 입력 수집 → 명령·AI 의도 정리 → 행동 승인/중재 → 이동·충돌 및 필요한 포즈/접촉 갱신 → 기술 발현·판정·트랜잭션 확정 → 이벤트 발행 → 표현·보간·렌더링.
- 위 순서는 기본 실행 경계다. 포즈 기반 판정 및 표면 IK의 세부 순서는 기존 검증 규격과 실제 이식 테스트에 따라 확정한다. 프레임 단계를 임의로 바꿔 기존 동작을 변질시키지 않는다.
- 물리·전투 시뮬레이션은 고정 또는 명시적으로 제한된 시간 단계, 렌더링은 보간 가능한 스냅샷을 사용한다. 생활 세계는 논리 시간·정해진 스케줄·업데이트 예산으로 운용하며 모든 NPC를 동일 프레임 빈도로 갱신하지 않는다.
- 명령은 소유 시스템에서 조건을 검증하고 성공·실패 결과를 반환한다. 여러 도메인에 걸친 비용·보상·소유권 변경은 명시적 조정과 실패 처리로 일관성을 보장한다. 필수 상태 변경은 실행 순서에 명시하고, 이벤트는 확정 이후 알림에 사용한다. 이벤트 구독 실패가 확정된 결과를 되돌리거나 필수 갱신을 누락시키지 않도록 한다.
- 지역 상태는 논리 활성화, 충돌 활성화, 표현 활성화, 리소스 수명을 구분한다. 지역 이동 및 앱 중단 시 진행 중 행동, 참조, 비동기 로딩, 구독, GPU 및 오디오 리소스의 정리 정책을 갖는다.

### 3.5 실시간 멀티플레이 전환 호환 조건

현재는 로컬 단일 플레이어 세션을 구현한다. 실시간 멀티플레이를 위해 별도 엔진·네트워크 프레임워크·서버를 선행 구축하지 않는다. 다만 이후 서버 권위형 실시간 게임으로 전환할 때 게임 규칙 전체를 다시 작성하지 않도록 다음 경계를 유지한다.

- 공통 시뮬레이션은 렌더링·UI·입력 장치 없이도 생성하고 진행할 수 있어야 한다. 입력 주체는 특정 전역 플레이어 객체 대신 세션과 행위자 ID로 식별한다. 로컬 카메라·HUD·입력 포커스는 플레이어 권위 상태와 분리한다.
- 이동 의도, 상호작용, 기술 사용, 거래 등은 상태 직접 대입이 아닌 명시적 명령으로 처리한다. 호출자가 전달한 대상·수량·조건은 소유 시스템에서 검증한다. 현재는 로컬 실행기가 권위자이며 향후 원격 권위자로 바뀔 수 있다.
- 시뮬레이션 시간과 렌더 시간, 호스트 시간은 분리한다. 게임 결과에 영향을 미치는 난수와 시간은 시뮬레이션에서 관리하고 테스트 시 재현 가능하게 한다. 모든 플랫폼의 비트 단위 결정론을 현 단계의 요구로 강제하지 않는다.
- 상태 조회·표현은 안정 ID와 확정 상태를 사용한다. 스냅샷은 필요한 범위만 생성하며 매 틱 전체 월드를 복사·직렬화하지 않는다. 저장용 스키마와 미래 네트워크 메시지 형식은 동일할 필요가 없다.
- 지역의 표현 가시성이나 클라이언트 UI 상태가 논리 시뮬레이션의 진행 여부를 직접 결정하지 않는다. 로컬 게임의 일시정지 정책과 미래 공유 월드의 시간 진행 정책은 구분한다.

서버 호스팅, 전송 프로토콜, 복제 범위, 지연 보정, 예측·롤백, 계정·인증 및 다중 사용자 저장은 멀티플레이 채택 시 별도 결정한다. 위 경계를 현재 기능의 단위·통합 테스트에 활용하되 가상의 온라인 기능을 위한 추상화를 추가하지 않는다.

## 4. 데이터 및 에셋 계약

### 4.1 데이터 종류와 소유

| 종류 | 내용 | 보존·변경 규칙 |
|---|---|---|
| 정의(Definition) | 콘텐츠 ID, 속성, 조건, 참조, 기본값 | 버전 관리되는 원본. 런타임 개체 상태로 덮어쓰지 않는다. |
| 인스턴스(Instance) | 개체 ID, 정의 ID, 소유, 장착, 내구도, 변형, 개별 진행 | 해당 도메인이 소유하며 지속이 필요한 부분만 저장한다. |
| 런타임 상태 | 위치, 속도, 실행 단계, 활성 리소스, 현재 포즈 | 수명을 명시한다. GPU 핸들, DOM, 콜백 등을 저장하지 않는다. |
| 파생·표현 상태 | 최종 능력치, UI 모델, 렌더·효과 스냅샷, 캐시 | 권위 데이터에서 재계산한다. 필요한 경우 버전과 무효화 조건을 기록한다. |
| 저장 상태 | 버전, 플레이어·월드 차이, 인벤토리·경제, 관계, 퀘스트, 지식, 설정 | 안정 ID 기반 복원, 이관, 검증 및 오류 복구를 지원한다. |

- 기존 영속 ID 및 참조 의미를 최대한 유지한다. 이름·표시 문자열·배열 인덱스를 영속 ID로 사용하지 않는다. 현재 ID 문법이 영역마다 다른 경우 이관 없이 일괄 변경하지 않는다.
- 데이터 등록 시 스키마, ID 중복, 참조 존재, 수치·범위, 필요 에셋, 저장 버전 호환성을 검사한다.
- 콘텐츠 정의와 실행 규칙을 분리한다. 변동 가능한 정책과 구성은 데이터화하되 실제 트랜잭션·충돌·조건 검증의 권위는 공용 실행 코드에 둔다.
- 기존 저장 키 `sernbeld.save.v1`에서 새 형식으로 이관할 때 기존 파일을 보존하고, 미지원 ID·버전·필드는 명시적으로 처리한다. 이전 저장을 로드할 수 있다는 사실과 의미가 정확히 보존된다는 사실을 별도 검증한다.
- 도메인 트랜잭션이 완료된 상태만 저장 대상으로 삼는다. 여러 도메인의 저장 스냅샷은 동일한 확정 경계에서 수집하고, 진행 중인 행동·거래의 복원 또는 취소 정책을 명시한다. 중단된 쓰기·불완전한 파일의 복구 방법을 플랫폼 계약에 포함한다.

### 4.2 단일 에셋 출처

원본은 HTML 스튜디오, 모델 제작 소스, 승인 GLB, 원본 텍스처 등 실제로 권위가 있는 제작 자료다. 모든 자산의 원본을 강제로 같은 파일 형식으로 바꾸지 않는다. 각 자산에 하나의 공식 출처와 재생성 방법을 지정한다.

1. 기존 스튜디오 또는 승인 원본에서 exporter를 통해 공통 런타임 자료를 생성한다.
2. manifest에 안정 ID, 원본 경로/버전, 생성기 및 버전, 산출물 경로/해시, 형식, 단위, 축, 피벗, 바운드, 재질, 필요한 리그·LOD·충돌 정책을 기록한다.
3. 플랫폼 빌드는 공통 자료에서 GPU 및 배포 형식에 맞는 파생 산출물을 생성한다. 동일 에셋을 플랫폼별로 수동 수정·동기화하지 않는다.
4. 리소스 관리자는 ID로 로딩하고 중복 참조와 실제 해제를 관리한다. 비동기 로딩 취소 및 실패 시 명확한 상태를 제공한다.
5. 원본·생성기·산출물이 다를 경우 승인된 원본과 변환 규격을 기준으로 수정하고 시각·충돌·스키닝 일치성을 재검증한다.

계승 우선 대상: 기준 47본 리그 및 가중치·의상 바인딩, 얼굴/헤어 원본, 원본 모션 및 IK 규격, 지형 수정 데이터, 대장간 V10 및 건축 재사용 키트, 회화적 안료 텍스처·재질, 유골 및 장비 GLB, 공용 UI 아이콘·SEED. 실제 승인·검증 범위는 개별 계약과 TRACE 기록을 따른다.

GLB는 장면·모델·리그·모션 등 시각 데이터의 후보 표준이며 게임 동작을 숨겨 실행하는 저장소가 아니다. 충돌, 시설 슬롯, 배치, 역할, 레시피 등 게임 정의는 명시적 데이터로 연결한다. 기존 미터 단위·발 기준·회전 규격 및 렌더/충돌 좌표 관계를 우선 보존한다.

KTX2/Basis Universal, LOD, 압축, 메시 최적화는 산출물 크기·디코드 피크·GPU 메모리·로드 지연·시각 손실을 함께 측정한 뒤 채택한다. 승인된 원본을 손실 압축 결과로 대체하지 않는다.

### 4.3 UI 및 오디오 공통 계약

- 화면 상태와 게임 상태를 분리하고 명령·조회 모델을 정의한다. 동일한 메뉴·HUD 기능이 웹/Android에서 서로 다른 게임 로직을 갖지 않는다.
- 공용 디자인 토큰, 글꼴, 아이콘, 레이아웃 규칙, 화면 전환, 모달·포커스, 터치·키보드 입력을 관리한다. 플랫폼 특성에 따라 표현 구현만 달라질 수 있다.
- 기존 UI SEED를 시각 기준으로 유지한다. WebView 합성, 공유 UI 렌더러 또는 플랫폼별 UI 선택은 비용·입력·가독성 측정 후 확정한다.
- 화면 방향·safe area, 입력 장치 변경, 앱 중단·복귀, 로딩·오류·빈 상태, 텍스트 크기·자막·현지화 준비를 기본 화면 계약에 포함한다. 다국어 번역이나 음성 제작을 선행하지 않는다.
- 오디오는 게임 사건 및 재질·환경 정보로 재생을 요청한다. 믹서·음량·중단 복귀는 공용 오디오 계약과 플랫폼 호스트가 담당한다.

## 5. 기존 코드 이식 지도

현재 `game.js`는 약 3.1MB의 생성 번들이며 `*.part.js`는 독립 모듈이 아닌 연결용 소스 조각이다. `src/core/` 등 독립 모듈과 구분한다. 번들을 새 언어로 일괄 번역하거나 브라우저 결합부를 그대로 공유 런타임에 넣지 않는다.

이식 조치는 다음 중 하나로 기록한다: **계승**(계약/독립 로직 보존), **추출**(데이터·순수 계산 분리), **재구현**(플랫폼 결합 제거 후 같은 동작), **퇴역**(역사적 자료만 보존). 현 시점에 개별 이식 작업이 완료됐다는 의미는 아니다.

| 기존 경로 (`main`) | 목표 책임/경로 | 조치 및 보존 기준 |
|---|---|---|
| `game.js`, `src/gameplay/gameplay.part.js` | `game/application`, 해당 도메인, `presentation` | 프레임 루프와 초기화 결합 분해. Player, Save, Townsfolk, UI 등 실제 책임별 추출. 번들은 기준 실행물로 유지 후 퇴역. |
| `src/core/entity-registry.js`, `region-lifecycle.js` | `engine/entity`, `game/world` | 안정 ID, live-only capability, 지역 수명, 상태 복원 계약 계승. 렌더 핸들과 저장 분리. |
| `src/core/game-events.js` | 공용 이벤트 계약 | 확정 후 발행 및 구독 실패 격리 의미 계승. |
| `src/world/region.part.js`, `terrain-patch.part.js`, `terrain-runtime.part.js` | `content/worlds`, `game/world`, `engine/spatial` | 원본 지형 및 보정 데이터 추출. 높이·표면 질의와 월드 초기화 분리. |
| `src/core/world-layout.js`, `world-placement.js`, `world-location-migration.js` | `content/worlds`, `game/world` | 배치 정규화·좌표·충돌 정책·이전 위치 이관 계약 계승. |
| `src/world/town-v14.js`, `architecture-assets.js`, `architecture-kit.js`, `building-interior.js` | `content/buildings`, `assets`, `game/world` | 배치·시설·외형 데이터와 런타임 분리. 실내·출입구·충돌·광원 규격 보존. |
| `src/core/world-collision.js`, `world-collision-runtime.js`, `world-collision-legacy.js` | `engine/collision`, `engine/spatial` | 질의·표면 규칙·BVH·연속 sweep을 단계별 이식. legacy와 현재 권위 구현 구분. |
| `src/core/npc-movement.js`, Player 이동/충돌부 | `engine/movement`, `game/actor` | 공용 이동 실행과 NPC/플레이어 정책 구분. 경사·수영·등반·턱·접촉·입력 회귀 보존. |
| `src/entities/character/studio-source.js`, `studio-geometry.js`, `studio-model.js`, `appearance.js` | `assets`, `engine/animation`, `game/actor`, `presentation` | 원본 형상·체형·리그·팔레트·외형 파라미터 추출. Three 객체 생성부 재구현. |
| `src/entities/character/clothing/`, `hair/`, `registry.js`, `training-weapons.js` | `assets`, `content`, `engine/resources`, `game/items` | 원본과 등록 규격 계승. 슬롯·피팅·장착 외형·재질·LOD 보존. |
| `src/entities/character/avatar-motion.js`, `studio-integration.js`, `schoolyard-motion.js`, `gesture-*`, `presentation-turn.js` | `engine/animation`, `game/actor`, `presentation/camera` | 모션 데이터, IK 및 순수 계산 추출. 상태 결정과 시각 적용 분리. |
| `src/core/npc-behavior.js`, `npc-scheduler.js`, `resident-activity.js` | `game/actor` | 일정·조건·행동 선택 로직 계승. 공용 이동·행동 실행에 연결. |
| `src/core/living-world-*.js` | `game/world`, `game/actor`, 해당 경제·사회 도메인 | 레지스트리, 저장, 논리 시뮬레이션 계약 계승. 브라우저·콜백 결합 및 소유권 점검. |
| `src/core/serneld-content.js`, `serneld-layout.js`, `serneld-runtime.js` | `content/species`, `content/actors`, `content/worlds`, `game/ecology` | 유골 콘텐츠 데이터와 집단 행동을 구분. 공용 엔티티·전투·아이템에 연결. |
| `src/core/npc-dialogue.js`, `npc-topic.js`, `npc-conversation.js`, `npc-participation.js` | `game/dialogue`, `content/dialogues`, `presentation/screens` | 조건·그래프·세션·서비스·기억 보존. DOM 표시 분리. |
| `src/core/npc-quests.js`, `npc-requests.js`, 기존 길드 의뢰 코드 | `game/quests`, `content/quests` | 서로 다른 의뢰 의미를 유지하고 공통 목표·진행·보상 계약을 식별한다. |
| `src/core/shared-items.js`, `inventory.js` | `game/items`, `game/economy`, `game/production` | 기존 단일 원장과 트랜잭션·소유권·지갑·저장 이관을 우선 보존. 물리적 파일 분리가 원장 분리를 의미하지 않는다. |
| `src/core/entity-stats.js`, `combat-*.js` | `game/progression`, `game/combat`, `game/actor` | 순수 계산·피해·조준 규격 계승. 이동/행동/모션 권한 충돌 제거. |
| `src/core/skill-*.js`, `mana-natures.js` | `game/skills`, `content/skills` | 컴파일·검증·자원 차감·발현·취소·저장 계약 계승. |
| `src/core/world-society.js` | `game/society`, `game/knowledge` | 관계·사건 지식·거래 연결 의미를 보존하고 상태 소유권 명확화. |
| `index.html`, `styles/`, `src/ui/` | `presentation`, `platform/web` | 디자인·입력 의미·상태 표시를 계승. DOM 조작 및 CSS는 공통 게임 규칙과 분리. |
| `src/render/world-render.part.js`, `src/render/materials/`, `gltf-world-material.js`, `preview-scene.js` | `engine/rendering`, `presentation`, `assets` | 재질·조명·색역·텍스처 원본 계승. 그래픽 API별 구현 재작성 및 시각 비교. |
| `src/vendor/three-gltf.part.js` | `tools`, 기존 웹 표현 또는 검증 기준 | 새 공용 코어의 필수 의존성으로 두지 않는다. 제작 프리뷰 유지. |
| Save 정의, `pwa.js`, `sw.js`, `manifest.webmanifest` | `game/persistence`, `platform/web`, `platform/android` | 저장 의미와 오프라인 요구 계승. 플랫폼별 파일·캐시·설치 생명주기 구현. |
| `tools/dev/`, 기존 bake/export 도구 | `tools`, `assets/manifest` | 제작 환경 유지. 단일 원본에서 공통 산출물 내보내기. |
| `tools/build-game.mjs`, `tools/check-infra.mjs`, `tests/`, `.github/workflows/` | 공유 빌드, 기존 TRACE 및 검증 | 기존 웹 빌드 유지 중 공통 네이티브/WASM 빌드·계약·parity 검증 추가. |

### 현재 네이티브 연구의 위치

`research/native-android-runtime`의 Kotlin 실험, `native/shared-runtime/query.cpp`의 BVH 커널, WASM 어댑터 및 `native/shared-runtime/slice/`의 QuickJS/GLB 실험은 구현 후보와 회귀 증거로 계승한다. Kotlin 진단 앱을 두 번째 권위 엔진으로 발전시키지 않는다. 실험 결과만으로 전체 물리·캐릭터·게임플레이·그래픽·실기기 성능이 검증됐다고 판단하지 않는다. 정식 합류 시점은 기능·계약별 검증을 기준으로 한다.

## 6. 이식 및 통합 순서

각 단계는 실제 동작 가능한 범위를 제공한다. 단계 전체의 추상 설계가 끝날 때까지 구현을 지연하지 않으며, 연구와 구현을 인위적으로 분리하지 않는다. M1~M3부터 실제 원본 에셋·입력·상호작용을 연결하는 최소 수직 슬라이스를 사용하고 M4/M5의 일부를 조기에 검증한다. 전체 단계 완료를 다음 독립 작업의 일률적 차단 조건으로 삼지 않는다. 새 콘텐츠 대량 생산은 해당 콘텐츠가 사용할 공용 계약의 최소 검증 뒤 진행한다.

| 단계 | 구현 범위 | 필수 결과 |
|---|---|---|
| M0 | 분류, 책임, 원본, 기존 이식 목록 | 공식 시스템 주소·실제 소스·승인 범위·미개발 목표·의존성 기록. 신규 범위와 퇴역 범위 분리. |
| M1 | 공유 호스트, 데이터·에셋 검증, 기존 원본 로드 | 동일 콘텐츠 정의·원본 해시를 사용한 Web/WASM 및 Android 공통 코어 실행. 저장/리소스·입력 계약 최소 확보. |
| M2 | 실제 지형, 충돌, 이동, 캐릭터, 모션, 카메라 | 원본 지형과 승인 리그로 이동·경사·등반·수영·접촉 테스트. 기존 웹 참조와 상태·동작 비교. |
| M3 | 시작 마을, 대장간, 길드, 실내, 주민, 상호작용 | 실제 자산·배치·시설·NPC 연결. 지역 생명주기와 리소스 해제 및 UI 연결. |
| M4 | 생활형 수직 슬라이스 | 채집·생산·거래·숙련·NPC 대화·저장/복구를 하나의 공용 원장과 세계에서 연결. |
| M5 | 전투형 수직 슬라이스 | 유골 조우, 공용 이동·전투·스킬·자원·모션·효과·전리품·저장 통합. M4와 동일한 엔티티·아이템 계약 사용. |
| M6 | 승인 콘텐츠 및 화면 이식 | 콘텐츠 범위별 누락·기존 보존 검수. 지도·지식·사회·오디오·설정 등 관련 시스템 통합. |
| M7 | 프로덕션 전환 | Web/Android 회귀, 원본 시각 비교, S22급 실제 기기 성능, 저장 이관, 배포·복구 검증. |

M0~M7은 이식의 의존 순서다. 기존 NATIVE-001의 T 번호를 무단 변경하지 않는다. 실제 구현 단위는 TRACE 규정에 따라 기능 단위로 나누고 가능한 영역은 병행 진행한다. 렌더링, UI, 물리 백엔드 선택은 서로 독립적인 검증 경계를 유지한다.

## 7. 개발 운영 및 검증

### 7.1 시스템 등록

기존 TRACE 및 `docs/catalog/*.json`은 계속 사용한다. 콘텐츠 분류 ID와 구현 시스템 ID는 TRACE 작업 주소와 별개다. 이 문서를 상위 기준으로 삼고, 실제로 구현하는 시스템부터 `docs/core/SYSTEM_REGISTRY.json`(제안 경로)에 연결한다. 기존 동등한 레지스트리가 확인되면 그 경로를 사용하고 중복 파일을 만들지 않는다. 미구현 영역은 이 문서의 범위 정의를 참조하며 빈 시스템 레코드를 일괄 생성하지 않는다. 관리 중복을 피하기 위해 기존 계약 문서를 복제하지 않는다.

| 필드 | 관리 내용 |
|---|---|
| `id`, `domain` | 안정적인 시스템 ID, 주 책임 영역 ID. 다른 영역은 참조 관계로 기록 |
| `responsibility`, `excludes` | 소유하는 상태·결과 및 소유하지 않는 책임 |
| `scope` | 지원할 구체적인 콘텐츠 종류별 채택 상태(계승·목표·후보·퇴역)와 근거 |
| `implementation` | 미개발 / 실험 / 부분 구현 / 통합 / 검증 |
| `canonicalSource`, `runtimePaths` | 권위 있는 구현·원본 위치, 실제 등록·호출 경로 |
| `dependencies`, `contracts` | 의존 시스템 ID, 인터페이스·데이터 계약 참조 |
| `migration` | 기존 경로, 계승/추출/재구현/퇴역, 이관 상태 |
| `trace`, `checks` | 실제 작업 주소, 검증 기준, 결과 및 근거 |

시스템의 구현 상태와 콘텐츠 채택 여부를 분리한다. `검증`은 명시한 검증 범위만 의미하며 전체 게임 완료로 확장하지 않는다. 한 시스템에 여러 콘텐츠가 연결될 수 있고 하나의 콘텐츠가 여러 영역을 참조할 수 있다. 상태의 권위 구현만 중복되지 않도록 한다.

### 7.2 신규 콘텐츠 및 시스템 변경 원칙

1. 구현 전 콘텐츠 분류, 기존 등록 경로, 관련 계약, 권위 상태, 지원할 확정·목표 콘텐츠를 확인한다.
2. 기존 시스템으로 수용할 수 있다면 콘텐츠 정의와 원본 에셋을 등록한다. 별도 전용 실행기를 만들지 않는다.
3. 수용 불가 시 단순 미연결, 공용 계약 결함, 본질적으로 다른 책임을 구분한다. 공용 계약 변경의 영향과 저장 호환을 검토한다.
4. 새로운 시스템이 필요한 경우 명시된 콘텐츠 요구와 책임 경계를 근거로 추가한다. 막연한 확장성, 추측에 기반한 범용 엔진 기능, 내용 없는 래퍼를 만들지 않는다.
5. 임시 예외는 목적·범위·정리 조건을 기록하고 기존 권위 상태를 우회하지 않는다. 장기적인 예외는 공식 계약으로 승인하거나 제거한다.
6. 실제 실행 경로, 등록, 참조, 생명주기, 저장 및 관련 회귀를 확인한다. 테스트용 고립 구현만 존재하는 경우 통합 완료로 기록하지 않는다.
7. 변경된 코드·원본·생성물·계약·TRACE만 갱신한다. 승인되지 않은 게임 디자인, 이식 범위, 기존 저장 형식의 중대한 변경은 임의로 수행하지 않는다.

### 7.3 필수 검증 체계

| 검증 | 요구 |
|---|---|
| 계약 | 스키마, 참조 무결성, 상태 소유권, 트랜잭션, 이벤트 및 자원 수명 |
| 동작 비교 | 동일 입력·초기 상태의 이동, 충돌, 전투, 경제, 퀘스트, 대화 및 저장 결과 비교. 허용 오차와 순서 의미는 영역별 정의. 알려진 기존 결함은 보존 대상에서 제외하되 수정 근거와 기대 동작을 기록한다. |
| 통합 | 실제 월드·원본 에셋·UI에 연결된 생활 및 전투 루프, 신규/기존 저장 로드와 재시작 |
| 시각 | 기존 승인 원본과 동일 조건 비교. 리그, 접촉, 외형, 조명, 색역, UI, 재질·효과. |
| 성능 | 동일 장면·경로·품질에서 CPU/GPU frame time p50/p95, draw calls, 메모리, 로딩, 입출력 경계 비용, 지속 발열·성능 저하 측정. |
| 플랫폼 | Web/WASM과 Android 빌드 및 실제 실행. 입력·화면 방향·중단/복귀·오프라인/저장·오디오·리소스 해제. |

브라우저의 WASM 메모리 상한과 Android 실기기 메모리 예산은 별개다. 초기/최대 heap, 리소스 피크, 배포 크기는 실제 측정에 따라 확정한다. 웹 스레딩에 필요한 COOP/COEP 등 호스팅 요건이 확보되기 전에는 단일 스레드 실행을 기준으로 한다. 네이티브 기기의 성능을 데스크톱 또는 고립 커널 벤치마크에서 추정 완료 처리하지 않는다.

완료 판단은 코드 작성, 빌드 성공, 계약 통과, 통합 동작, 시각 승인, 실기기 검증을 구분한다. 기존 TRACE의 단계별 최소 검증·최종 게이트와 `PASS/FAIL/PARTIAL/NOT RUN` 규칙을 사용한다. 확인하지 못한 결과를 완료 처리하지 않는다.

## 8. 기존 기준과 근거

- [AGENTS.md 및 TRACE 운영 규칙](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/AGENTS.md)
- [게임 콘셉트 종합 기획](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/세른벨드_게임_컨셉_종합.md)
- [CURRENT_STATE](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/docs/core/CURRENT_STATE.md), [STRUCTURE](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/docs/STRUCTURE.md), [TODO](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/docs/core/TODO.md)
- [분야별 계약](https://github.com/jaksim0sec/sernbeld/tree/b5c3c2740337985613d1a1f490de09863a95a808/docs/contracts), [산출물 카탈로그](https://github.com/jaksim0sec/sernbeld/tree/b5c3c2740337985613d1a1f490de09863a95a808/docs/catalog), [UI/UX 지침](https://github.com/jaksim0sec/sernbeld/blob/b5c3c2740337985613d1a1f490de09863a95a808/docs/UI_UX_DESIGN_GUIDELINES.md)
- [공유 런타임 연구](https://github.com/jaksim0sec/sernbeld/blob/697c8657fd1ddc8be2e8b6c1bced240e5c51dba3/native/shared-runtime/README.md), [수직 슬라이스](https://github.com/jaksim0sec/sernbeld/blob/697c8657fd1ddc8be2e8b6c1bced240e5c51dba3/native/shared-runtime/slice/README.md), [NATIVE-001](https://github.com/jaksim0sec/sernbeld/blob/697c8657fd1ddc8be2e8b6c1bced240e5c51dba3/docs/tasks/active/NATIVE-001.md)

이 문서는 이전 조사에서 확인된 저장소 트리, 주요 코어 모듈과 기획·계약을 바탕으로 한 개발 기준이다. 이후 HEAD 변화, 모든 호출 경로, 실제 기기 동작, 후보 라이브러리의 채택 및 전체 이식 완료는 확인된 것으로 간주하지 않는다. 각 이식 작업 시작 시 현재 코드와 문서를 다시 대조한다. 자체 검수는 문서 내부의 책임 경계·실행 가능성·이식 절차를 검토한 것이며 신규 코드 구현이나 온라인 동기화 검증을 의미하지 않는다.

## 9. 채택 결정 — sernbeld_main (2026-12-08)

이 절은 기존 1~8절을 계승하며 상충하는 부분의 실행 우선 기준이다. 채택된 목표는 **Offline-first Authoritative Shared Runtime**이다. 제품 분류 6개/34개, 상태 소유권 및 M0~M7은 유지한다. `main`은 이전 웹 제품과 동작 비교 기준, `research/native-android-runtime`은 기술 실험의 기록, `sernbeld_main`은 공통 런타임의 독립 개발·통합 기준이다. 승인 없이 main에 병합하거나 기본 브랜치 및 Pages 배포를 전환하지 않는다.

### 확정 스택과 후보
- 공용 코어: C++17 이상 / CMake, Linux headless 검증, Web Emscripten/WASM/WebGL 2, Android NDK ARM64/JNI/GLES 3. 기존 HTML/JS/Three.js 제작·프리뷰, Node.js 검증, TRACE/Actions를 유지한다.
- 콘텐츠: 버전 있는 JSON 및 JSON Schema, GLB/기존 승인 리그·모션·텍스처, 단일 원본과 exporter/manifest. 렌더링 표현과 게임 규칙을 분리한다.
- 신규 권위 규칙은 C++ 우선. 기존 순수 JS 규칙은 실제 의미와 계약을 계승하며 중복 구현 금지. QuickJS는 브라우저 의존성·비용·일치성 검증 후 선택한다. cgltf는 로더 우선 검증 후보, sokol_gfx/sokol-shdc는 렌더 우선 검증 후보, bgfx 대안. Jolt, miniaudio, GameActivity, KTX2/Basis는 실제 요구·측정에 따라 채택하며 지금 필수 의존성이 아니다. 초기 단일 스레드; iOS/Metal 구현은 제외.
- 검증된 BVH 조회 커널만 `engine/spatial/query.cpp`로 계승한다. 기존 JS의 트리 생성·충돌 판정·이동 정책이 이미 공용화된 것은 아니다. 이전 실험의 전체 C++/QuickJS/GLB 슬라이스는 `native/shared-runtime/slice/`에 격리하고 권위 구현으로 등록하지 않는다.

### 권위·수치·재현성 계약
- 최초 제품은 완전 오프라인. 로컬 세션이 유일한 권위 실행기이고 입력/UI는 행위자 ID가 있는 검증 명령을 제출하며 확정 상태만 조회한다. 헤드리스 코어는 그래픽·입력장치 없이 동작한다. 향후 2~4인 협동부터 서버 권위형으로 확장 가능하되 네트워크·서버·계정·DB·복제 프로토콜·예측을 지금 구현하지 않는다.
- 기준 월드는 승인 정의와 월드 seed, 생성기 버전 및 콘텐츠 버전으로 재구성한다. 수작업 배치도 기준 정의다. 저장은 해당 기준에 대한 확정된 변경(생성, 갱신, 삭제 포함)을 담고 버전 호환을 명시한다. seed만으로 이전 버전 월드를 복원할 수 있다고 가정하지 않는다.
- 게임 결과에 영향을 주는 지형/충돌/채집/상호작용/생태/경제와 화면 전용 잔디·먼지·장식·보간을 구분한다. 동일 기준으로 권위 생성 결과가 재현되어야 하며 표현 차이는 허용한다.
- 신규 권위 시간·화폐·수량·확률·자원·생성 키는 정수/고정소수점. 물리 60Hz, 위치 mm, 속도 고정소수점은 초기 후보 단위로서 범위·분해능·오버플로·반올림·좌표계·교환 규격과 이동 회귀를 검증하고 확정한다. 기존 부동소수점 물리를 무조건 변환하지 않는다. 물리 계산의 허용 오차와 결정론이 요구되는 생성/정수 규칙을 구분한다. 양자화만으로 비트 결정론을 주장하지 않는다. JS/JSON 경계의 64비트 값은 정확한 인코딩을 사용한다.
- Full-grid migration contract: `SBSCENE13` registers the original 1025×1025, 2.5 m grid (±1280 m X/Z, ±1000 m Y). The old scene versions keep their ±1000 m contract. `SBSAVE7` uses the existing canonical economy/motion payload but is accepted only for the matching full-grid content identity; older bounded saves remain unchanged. No playable collision outside the source sampled grid is claimed. Source-region presentation includes original `makeFarRing` geometry, original 40km ocean extent and 14km far plane; fine registered grid tiles retain the previous 320m residency radius, and original source node geometry covers the remaining grid at 320/640/1280m sizes with source skirts. Render-only far ring does not alter scene identity or saves; older bounded scene projection and residency unchanged. Original V14 street ribbons complement the old bounded crop through separate 72m source road-tail GLBs and original material sidecars, using the same authority residency policy and existing town texture templates. Terrain supports these render-only road ribbons; no raised collision proxy or new physics is added. Optional `SBRIVER1` contains source ribbon triangles in mm, indexed in 24 m buckets; waterfall sheets are visual only. Read-only water surface and movement use the same C++ authority. The extension changes content identity, not legacy scene or save grammar. `SBNATURE1` registers original non-climbable trunk cylinders in mm and 24 m buckets; the exact existing cylinder narrow phase, sweep, support and underside policies apply. Source vegetation placement/render data is separately hashed, and original Forest/Grass/Rocks factories use that data. `SBROCK1` registers original Float32 prototype triangle streams and Float32 instance matrices, with source world-space degenerate-face count validation; global feature IDs remain stable across lazy per-instance BVH materialization and tick-boundary eviction. The full rock-enabled region has a distinct content identity binding the collision rows and complete original placement list, plus a separate Web save key. Direct native/WASM movement, support, traversal and replay gates passed before packaging both together. Retain the pre-rock region fixture; older scenes and portable lab remain unchanged. Independent highland candidate `SBHIGHLAND1` uses indexed original world-space binary64 vertices and source face order for authored lathe/arch/profile meshes before rock registration. `SBHPRIM1` registers exact source rotated-box and cylinder analytic shapes for movement contact, swept admission, support, ceiling and camera rays. Original analytic traversal adapter extends the existing immutable primitive feature namespace after legacy boxes, with actual rotated-box local faces, circular cylinder holds, mantle stance, side rotation, stacked source handoff, overhang and anchor restore validation. Candidate remains separate until direct climbing/replay and render verification.
- RNG는 버전 있는 명시적 정수 알고리즘, 용도 및 안정 ID 기반 키/스트림으로 분리한다. 공개 생성 seed와 보상/드롭/민감 판정의 권위 난수는 분리한다. 생성 호출 순서·표현 난수가 다른 스트림에 영향을 주지 않도록 한다. 온라인 비밀값은 권위 서버에만 존재하며 공개 seed에서 유도하지 않는다. 오프라인 기기의 난수는 공격자에게 비밀로 보장할 수 없다. RNG 알고리즘(PCG32 등) 및 키 유도는 테스트 벡터로 확정 전까지 후보.
- 엔티티에는 안정 ID, 정의 참조, 지역, 소유 상태, 생명주기와 변경 추적을 둔다. 생성/삭제와 재진입, 저장 복원 시 ID 및 변경 의미를 보존한다. 필요한 엔티티/필드만 조회할 수 있고, 공간 질의는 미래 AOI의 입력으로 재사용한다. 델타/관심 영역의 실제 전송, per-client baseline/ACK 등은 구현하지 않는다.
- 상태 직렬화는 버전과 안정 순서, 확정 트랜잭션 경계를 따른다. 화면 상태, GPU 핸들, 비공개 RNG 상태를 일반 표현용 조회에 노출하지 않는다. 기존 저장 이관은 원본 보존 및 의미 검증 후 진행한다.

### 연구의 실증 범위와 통합 게이트
- 이전 연구 CI [47962277714](https://github.com/jaksim0sec/sernbeld/actions/runs/47962277714): 실제 기존 BVH 알고리즘에서 추출한 합성 삼각형 fixture의 Native/WASM 순서 일치와 ARM64 컴파일 PASS. 8193개 삼각형/503회 조회 데스크톱 p50 기존 JS .967ms, flat JS .458ms, WASM .424ms, native .104ms(FFI 제외). WASM 7048B. 실제 게임 FPS/모바일 성능 결과가 아니다.
- [47963387385](https://github.com/jaksim0sec/sernbeld/actions/runs/47963387385): QuickJS/cgltf desktop/WASM compile PASS, Android debug APK build PASS, 이동 비교 FAIL(AbortController missing), 원본 캐릭터/텍스처 PARTIAL, S22 실행 NOT RUN. 기존 TRACE main 점유 충돌 별도 보존. 기존 연구의 단계 ID 및 기록은 [NATIVE-001](../tasks/active/NATIVE-001.md)에서 확인한다.
- M0은 채택·이식 기준 정립, M1은 실제 권위 헤드리스 코어/데이터/엔티티/명령/RNG/저장/원본 에셋을 세 대상에 연결하는 단계다. 동일 기준 생성·RNG 격리·저장 복원·동작 parity·원본 제작 도구 보존을 직접 검증한다. 이 문장의 초기 착수 상태는 과거 기록이다. M1의 scoped 결과와 남은 제품 검증은 SHARED-001/T1 현행 체크포인트를 따른다. M2부터 기존 물리·리그·모션·카메라의 동작 의미를 검증한다.
- 작업은 [SHARED-001](../tasks/active/SHARED-001.md)에서 재개한다. 실제 구현/검증/승인은 별도 기록하며 M 번호는 이식 마일스톤, T 번호는 TRACE 작업 내 기능 단위다.
