# 산출물과 시스템 등록

## sernbeld_main 적용 경계

F01/F02/F05/F06. 안정 ID, 승인·검증 범위, 원본 및 변환 버전·해시, 단일 원본·manifest, 실행 등록을 공통 계약으로 사용한다. 기존 catalog의 REGISTERED/INTEGRATED는 기존 웹 범위다. 새 런타임 등록은 시스템 레지스트리와 실제 정의/manifest/호출 경로에 연결한다. 아이템 임시 SVG와 정식 자산 TODO, 저장 이관 규칙을 보존하고 DOM 연결 및 SW precache는 웹 호스트에 한정한다. [자산 계승 원장](../core/ASSET_PRESERVATION.md)을 확인한다.

아래 원래 계약의 수치·승인·검증 기록은 그대로 계승한다. 이전 플랫폼의 경로/API와 구현 상태는 기준 구현·증거에 한정한다. 위 적용 경계와 [공통 개발 기반](../core/DEVELOPMENT_BASE.md)이 새 구현의 실행 우선 기준이다.


새 자료는 안정적인 ID, 출처·원본 위치, 대상 계약/버전, 현재 구현·검증·승인 범위, 재현 방법을 해당 에셋 메타데이터나 [작업 기록](../tasks/INDEX.md)에 남긴다. 런타임 값은 기존 레지스트리·저장 스키마를 따른다.

| 산출물 | 추가 정보와 실제 등록 경로 |
| --- | --- |
| 일반 3D | 분류, 미터 단위 크기, 축·피벗, 재질, LOD, 충돌 정책. [에셋 흐름](../workflows/MODEL_ASSETS.md)과 [월드 배치 코드](../../src/gameplay/gameplay.part.js) |
| 의상 | 슬롯, 체형, 리그 버전, 관절 범위, 가림, 레이어, 재질. [의상 등록 계약](../../src/entities/character/clothing/README.md) |
| 공용 엔티티 | 안정 ID·kind·region·ref 필수. 선택적 `capabilities`는 기능명→실행 중 어댑터 객체/함수이며 `getCapability(id, name)` 또는 `list({region, kind, capability})`로 접근한다. 지역 mount/suspend/resume과 함께 등록·해제하며 저장에는 기존 getState/setState만 사용한다. 미지원 기능은 null/조회 제외; 어댑터의 실제 구현·갱신·자원 해제는 해당 시스템 책임. [레지스트리](../../src/core/entity-registry.js), [회귀](../../tests/region-lifecycle.mjs) |
| 전투 | `combat` capability: `body()` (발 위치·radius·height), `alive()`, `health()`, `receive(hit)`. [공용 판정](../../src/core/combat-resolver.js)이 cast별 중복, 지역·자기 제외, 월드 차폐 및 HP 변화를 검증; 시각·저장·행동은 어댑터 책임. |
| NPC | ID, 지역, 역할, 외형, 생활 행동, 대화, 저장 상태. [엔티티](../../src/core/entity-registry.js), [지역](../../src/core/region-lifecycle.js), 게임의 `Townsfolk` |
| 아이템 | ID, 분류, 설명, 스택/인스턴스 정책, 외형, 상호작용. [인벤토리](../../src/core/inventory.js)와 게임의 아이템 정의 |
| 건물 | 배치 기준, 출입구·동선, 보행면·충돌, 상호작용, 지역. 게임의 `box2`·계단과 [실제 이동 검증](../../tests/world-playability.mjs) |
| UI | 화면 목적, 행동 경로, 계층, 화면 상태, SEED 및 핸들러 연결. [UI 흐름](../workflows/UI_UX.md) |
| 스킬 | 행동 조합, 비용, 조건, 효과, 저장 포맷. [컴파일러](../../src/core/skill-engine.js), [저장소](../../src/core/skill-library.js), [실행기](../../src/core/skill-runner.js) |
| 시연 | 참조 및 입력, 실행 환경/경로, 조작, 검증 범위 |
| 콘텐츠 기획 | 세계관에서의 목적, 요구 시스템과 의존성, 미결정 사항, 완료 기준. 여러 작업이 참조할 ID는 [작업 인덱스](../tasks/INDEX.md)에 등록 |

## 신규 아이템 등록 및 후속 에셋 제작 (필수)

- 신규 아이템 도감 정의를 등록할 때는 해당 아이템을 식별할 수 있는 **임시 SVG 아이콘을 함께 제작하고 실제 UI에 연결**한다. 정식 아트 제작을 기다리느라 콘텐츠 등록을 지연하지 않는다. 기존 아이템의 아이콘을 일괄 교체하라는 뜻은 아니다.
- 같은 변경에서 [전역 TODO](../core/TODO.md)의 P2 콘텐츠 항목에 아이템별 정식 에셋 제작 과제를 등록한다. 안정적인 아이템 ID, 이름, 임시 SVG 위치, 필요한 정식 아이콘 및 해당되는 경우 월드/장착 3D 모델, 관련 카탈로그 또는 작업 기록을 명시한다. 같은 ID의 과제가 있으면 갱신하며 중복 등록하지 않는다.
- 임시 SVG 등록은 정식 에셋 제작 완료가 아니다. 정식 에셋 제작·런타임 교체·표시 및 해당 상호작용 검증까지 확인한 뒤 TODO를 완료 처리한다. 정식 에셋 제작은 전역 TODO 운영 규칙에 따라 여유 시간에 수행한다. 아이템 ID와 저장 호환은 교체 전후 유지한다.
- 신규 아이템 등록 완료 전 SVG 연결과 TODO 등록 여부를 확인한다. 둘 중 하나라도 누락되면 등록 작업은 미완료로 기록한다.

## 저장 호환

게임 저장 키 `sernbeld.save.v1`과 데이터 버전의 실제 읽기·정규화는 `Save` 정의를 확인한다. 기존 스택과 개별 고유 아이템, 지역 기본값 대비 변경분, 사용자 기술 스키마는 각 코어 모듈이 관리한다. 기존 저장 로드, 새 저장 작성, 재로드, 모르는 필드/버전 처리를 변경 전후에 검증한다. 지역의 표시·갱신과 저장된 상태의 수명은 별도로 확인한다.

## 기계 검사 가능한 산출물 카탈로그

`docs/catalog/*.json`은 배열 단위로 저장한다. 기존 런타임 레지스트리를 대체하지 않고, 새 콘텐츠의 영속 ID·현재 단계·원본/런타임 경로·승인 범위·검증 근거를 연결한다. 기존 사례는 [existing.json](../catalog/existing.json) 참고. `id`, `kind`, `title`, `stage`, `source`, `approval`, `checks`가 공통 필드다. REGISTERED/INTEGRATED에는 실제 `runtime` 경로, asset/building에는 `collision`(decorative/walkable/blocking/mixed), `units`, `pivot`, garment에는 `slot`, `rig`, `bodies`가 필요하다. `checks`는 criterion/result/evidence를 사용하며 미검증을 숨기지 않는다. `node tools/check-infra.mjs`로 배치 내외 중복 ID·경로·필수 필드를 검사한다. 이것은 등록 메타데이터 검사이며 실제 런타임 사용을 보증하지 않는다.
