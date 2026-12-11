# 기준 캐릭터와 리그 계약

## sernbeld_main 적용 경계

B02/B04/F01. studio-v1의 47본 이름·순서·계층, 기준 프레임, 발 기준 1.76m, 원본 정점/토폴로지, 얼굴 및 LOD·가중치·팔레트·의상 가림 계약을 보존한다. 공용 데이터와 모션은 렌더 객체 없이 접근하고 CPU 포즈 및 판정용 접촉과 GPU 스키닝을 분리한다. 기존 JS 로더/바인더는 추출·비교용 원본이지 native의 Three 의존 조건이 아니다.

아래 원래 계약의 수치·승인·검증 기록은 그대로 계승한다. 이전 플랫폼의 경로/API와 구현 상태는 기준 구현·증거에 한정한다. 위 적용 경계와 [공통 개발 기반](../core/DEVELOPMENT_BASE.md)이 새 구현의 실행 우선 기준이다.


## Deferred body mesh redesign — current-work boundary (2026-12-11)

The owner intends to address body mesh redesign and body-shape customization in a separate future task. Until that work is explicitly authorized, the following constraints apply to ongoing work, including SHARED-001:

- Preserve the existing 47-bone structure and its interfaces (names, order, hierarchy and existing consumers).
- Do not introduce new hardcoded dependencies on the current body's specific anatomical proportions.
- Preserve separation between authoritative physics/movement state and visual body/animation processing.
- Record any changes to body-dependent IK, contact points, equipment attachment points or equivalent assumptions in the relevant existing task record, identifying affected code and dependencies.
- Do not perform anticipatory refactoring for the future body redesign.

This is a preservation constraint, not authorization to redesign the body or change the current task's objective, scope or acceptance criteria. The existing studio-v1 source and all current compatibility and verification obligations remain in force.

실제 게임 기준은 [Character Studio 런타임](../CHARACTERS.md#active-character-runtime)이다. [원본 남녀 데이터](../../assets/models/characters/studio-v1.json.gz), [로더](../../src/entities/character/studio-source.js), [형상 생성](../../src/entities/character/studio-geometry.js), [캐릭터 생성](../../src/entities/character/studio-model.js)을 공용으로 쓴다. 구형 독립 여성 에셋은 독립 검증과 이력 참조용이다.

- 인체 버전은 `studio-v1`이다. 47개 본의 이름·순서·계층, 기준 프레임, 인체 정점과 토폴로지는 이 원본과 로더에서 읽는다. 거리 LOD에는 [생성된 인덱스](../../assets/models/characters/studio-v1.lod.json.gz)를 사용한다.
- 의상의 발 기준 제작 높이는 1.76m이며 마지막으로 적용된 IK와 본 행렬을 따른다. 축과 참조 프레임은 [공통 바인더](../../src/entities/character/clothing/garment-binding.js)와 양쪽 체형에서 확인한다. 관절 이름만 일치해도 바인딩이 호환된다고 판단하지 않는다.
- 의상 모델링은 캐릭터 데이터를 읽기 전용으로 쓴다. 바인딩 정책은 의상에 둔다. 본·정점·LOD 생성 방식 변경 시 피부, 목/손 접합, 기존 의상과 저장된 외형 프로필을 함께 검증한다.
- 원본, 제품의 표시 형상, GPU가 그린 자세를 각각 재현할 수 있어야 한다. [의상 작업 흐름](../workflows/CLOTHING.md)에 비교 항목과 실행 경로가 있다.
