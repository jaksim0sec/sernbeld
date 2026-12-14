# 세른벨드 작업 진입점

저장소 `jaksim0sec/sernbeld`, 통합 브랜치 `sernbeld_main`. 최신 HEAD와 실제 변경 범위부터 확인한다. `main`은 원본 게임 비교 기준, `research/native-android-runtime`은 연구 이력이다. 승인 없는 브랜치 전환·병합·Pages 전환 금지. 저장소 변경은 검증 및 원격 반영 확인 후 보고한다.

**목적:** 원본 게임을 유지하면서 공용 런타임을 정돈한다. 실험용 장면의 완성도를 제품의 완성도로 착각하지 않는다. 최신 사용자 지시와 승인된 계약이 우선하고, 오래된 작업의 next/계획/기록은 그 당시의 증거일 뿐이다. 현행 [SHARED-001](docs/tasks/active/SHARED-001.md)과 [TODO](docs/core/TODO.md)가 현재 작업 경로다. 과거 전투 방향은 기획 재정립 전 확장 보류. 기술 기반과 승인된 이동 V1, 원본 자산, 실제 사용자 저장은 보호한다.

## 필요한 문서만 읽기
- [현재 상태](docs/core/CURRENT_STATE.md): 구현/통합 경계. [작업 색인](docs/tasks/INDEX.md) 또는 JSON detail/next: 현행 작업 및 주소. [개발 기반](docs/core/DEVELOPMENT_BASE.md): 공용 계약. 해당 코드·테스트를 직접 대조한다.
- [지식](docs/knowledge/INDEX.md), [선례](docs/references/INDEX.md), [자산 원장](docs/core/ASSET_PRESERVATION.md)은 관련 문제 해결 시 조회한다. [역사 기록](docs/tasks/archive/SHARED-001-history.md)은 재현·근거 확인이 필요할 때만 열고 정상 재개에서 통째로 읽지 않는다. 상속된 작업은 [브랜치 경계](docs/core/TRACE_BRANCH.json)에 따라 참고 자료이며 현재 점유권/지시가 아니다.

| 작업 | 현재 공용 기준 | 제작 원본·이식 증거 |
| --- | --- | --- |
| 공용 기반·데이터·실행 | [개발 기반](docs/core/DEVELOPMENT_BASE.md), [SHARED-001](docs/tasks/active/SHARED-001.md) | [시스템 등록](docs/core/SYSTEM_REGISTRY.json), [기존 연구](native/shared-runtime/README.md) |
| 의상·장착·리그 | [의상 절차](docs/workflows/CLOTHING.md), [리그](docs/contracts/CHARACTER_RIG.md) | [기존 스튜디오](tools/dev/index.html), [장착 참고](src/entities/character/clothing/README.md) |
| 3D 에셋·생태·건축 | [모델 제작](docs/workflows/MODEL_ASSETS.md), [산출물](docs/contracts/DELIVERABLES.md) | [자산 원장](docs/core/ASSET_PRESERVATION.md), [에셋 스튜디오](tools/dev/assets.html) |
| UI·마법진 | [UI/UX](docs/UI_UX_DESIGN_GUIDELINES.md), [UI 제작](docs/workflows/UI_UX.md) | [웹 SEED](styles/seed.css), [UI 작업대](tools/dev/ui.html) |
| 물리·충돌·동선 | [모션·물리 계약](docs/contracts/MOTION_INTERACTION.md), [디버깅](docs/workflows/DEBUGGING.md) | [기존 물리 회귀](tests/player-physics.mjs), [월드 비교](tests/world-playability.mjs) |
| NPC·아이템·스킬·저장 | [생활 제작](docs/workflows/LIVING_WORLD_CONTENT.md), [개발 기반](docs/core/DEVELOPMENT_BASE.md) | [기존 코어](src/core/), [콘셉트](세른벨드_게임_컨셉_종합.md) |
| 검증·플랫폼 | [검증 정책](docs/validation/VALIDATION_POLICY.md), [공용 CI](.github/workflows/sernbeld-shared-validation.yml) | [웹 PWA](docs/PWA.md), [기존 검증](tools/verify.mjs) |

## 공용 아키텍처 작업 진입
공용 계약 및 등록은 [개발 기반](docs/core/DEVELOPMENT_BASE.md), [시스템 레지스트리](docs/core/SYSTEM_REGISTRY.json), [문서 색인](docs/core/TRACE_DOCUMENTS.md)에 둔다. 오프라인 C++ 권위 코어·원본 자산 단일 출처·정수/고정소수점 계약을 보존한다. 기존 승인 범위 밖의 네트워크·전체 이식·새 제품 설계·비호환 변경은 자의적으로 추진하지 않는다. M6 확장 및 배포 전환 금지. 현재 브랜치의 기본 인프라 검사는 `node tools/check-infra.mjs`, `node tests/infra-contract.mjs`, `node tools/check-asset-preservation.mjs`.

## 실행 우선 원칙 (Bias towards action)
1. 현재 사용자 목표와 실제 제품의 다음 의미 있는 결과를 먼저 정한다. T는 독립 기능 결과 단위이며 절차별 분할 금지. 관련 코드·계약·증거가 충분하면 실행한다. 다른 작업의 점유와 사용자 변경을 보존한다.
2. 중요한 전환점, 반복 실패, 사용자 반복 교정 또는 여러 변경에도 제품 결과가 진전되지 않을 때는 **전체 목표와 실제 의존성을 재검토한다**. 지금 작업이 제품의 병목인지, 더 큰 누락을 뛰어넘었는지, 검증용 구현을 정식 기능으로 오인했는지 확인한다. 관련 없는 실험의 완성·과거 fixture 호환성·독립 CI를 선행 조건으로 만들지 않는다. 기존 승인 기준을 무단 약화하지 않는다.
3. 검증은 [정책](docs/validation/VALIDATION_POLICY.md)에 따라 변경 위험에 비례한다. 해당 T의 직접 증거와 제품 최종 게이트를 분리하고 실제 입력→결과 및 사용자에게 전달되는 산출물을 확인한다. PASS/FAIL/PARTIAL/NOT RUN과 승인은 별개.
4. 기록은 **교체 가능한 현행 checkpoint + 재사용 지식 + 필요시 조회하는 과거 증거**로 운영한다. 같은 상태·next·CI 로그를 누적 복제하지 않는다. 수정된 결정은 기존 지시를 supersede하고 현행 원본에서 제거한다. 정확한 이전 근거는 SHA/보관 링크로 유지한다. 미해결 실제 요구는 숨기지 않고, 보류·폐기된 후보를 현행 의무로 남기지 않는다. 장기·병렬 작업은 기존 Markdown/JSON 및 점유 계약, 카탈로그 요구를 유지한다. 단순 변경은 새 기록을 강제하지 않는다.
5. 관련한 후속 행동을 같은 실행에서 수행할 수 있으면 불필요하게 분절하지 않는다. 중대한 미합의 변경 또는 진짜 권한/환경 차단만 사용자에게 인계한다. 작업 종료 시 현행 상태·next 및 변경된 관련 지식만 갱신한다.

## 작업 진행 상태 표시 및 사용자 인계
사용자가 직접 평가 가능한 최초의 의미 있는 시점에는 개입필요로 인계한다. 접근 경로, 확인할 항목, 알려진 결함과 미검증 항목을 명시한다. 자동 검증과 주관적 평가를 불필요하게 직렬화하지 않는다. 평가를 막는 실제 결함은 먼저 해결한다. 자체 진행 가능한 구체적 필수 작업이 남아 있으면 지속가능, 외부 선행 조건만 남아 자체 진행 불가하면 대기. 상태는 하나만 사용하며 완료에는 상태 표시를 하지 않는다. 사용자에게 기술 검증을 떠넘기거나 배경 실행을 약속하지 않는다.
