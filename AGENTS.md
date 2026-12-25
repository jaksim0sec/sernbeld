# 세른벨드 작업 진입점

현재 코드와 [구현 상태](docs/core/CURRENT_STATE.md)를 기준으로 요청에 관련된 행만 참고한다. 과거 패치의 기준 커밋과 실패 목록은 현재 버전에서 다시 확인한다. [전역 TODO](docs/core/TODO.md)는 후속 과제 선택을 요청받은 경우에 사용한다.

| 작업 | 먼저 읽을 문서 | 실제 시작점 |
| --- | --- | --- |
| 의상·장착·리그 | [의상 제작](docs/workflows/CLOTHING.md), [기준 리그](docs/contracts/CHARACTER_RIG.md) | [공용 의상 스튜디오](tools/dev/index.html), [장착 계약](src/entities/character/clothing/README.md) |
| 3D 에셋·생태·건축 | [에셋·월드 제작](docs/workflows/MODEL_ASSETS.md), [산출물 계약](docs/contracts/DELIVERABLES.md) | [에셋 스튜디오](tools/dev/assets.html), [아트·세계관](세른벨드_게임_컨셉_종합.md#2-아트-디렉션과-세계의-분위기) |
| UI·마법진 | [UI/UX 설계 지침](docs/UI_UX_DESIGN_GUIDELINES.md), [UI 작업과 실행 검증](docs/workflows/UI_UX.md) | [SEED](styles/seed.css), [UI 작업대](tools/dev/ui.html) |
| 물리·충돌·동선 | [디버깅과 최적화](docs/workflows/DEBUGGING.md), [에셋·월드 제작](docs/workflows/MODEL_ASSETS.md) | [물리 검증](tests/player-physics.mjs), [현재 실월드 검증](tests/world-playability.mjs), [월드 전환 회귀](tests/world-replacement-browser.mjs) |
| NPC·아이템·스킬·저장·콘텐츠 기획 | [산출물과 등록](docs/contracts/DELIVERABLES.md), [현재 구현](docs/core/CURRENT_STATE.md) | [게임 기획](세른벨드_게임_컨셉_종합.md), [코어 모듈](src/core/) |
| 최적화·리팩터링 | [디버깅과 최적화](docs/workflows/DEBUGGING.md), [구조](docs/STRUCTURE.md) | 변경 대상의 계약, 실제 성능과 보존 비교 |
| 빌드·PWA·배포 | [검증·통합](docs/validation/VALIDATION_POLICY.md), [PWA](docs/PWA.md) | [검증 실행기](tools/verify.mjs), [검증·배포 CI](.github/workflows/main-validation.yml) |

## 변경과 검증

- 작업 방법과 분할은 실제 의존성과 위험에 맞춘다. TRACE의 T는 독립적으로 검증 가능한 결과 단위다. 작은 수정은 관련 규격과 직접 검증으로 충분하다.
- 요구사항별로 결과와 보존 기준을 먼저 정한다. 공용 도구와 [승인 선례](docs/references/INDEX.md)를 재사용하고, 실패 시 [재현과 판단 근거](docs/knowledge/INDEX.md)를 확인한다.
- 통합 전에 최신 main을 다시 확인하고, 다른 작업과 겹친 경로·계약을 비교한다. 생성물과 소스는 한 변경으로 검증한다. 검증 결과와 사용자 승인 범위는 각각 기록한다.
- 작업 종료 시 변경된 계약, 확인한 실패 원인, 승인 선례와 현재 상태 중 해당하는 기준 문서만 갱신한다. 갱신 대상은 [지식 관리](docs/knowledge/INDEX.md)에 있다.

- M 이상 신규 콘텐츠의 메타데이터를 [산출물 계약](docs/contracts/DELIVERABLES.md)의 카탈로그에 남긴다. 장기·병렬 작업은 시작할 때 구조화 작업 기록을 추가하고 `node tools/check-infra.mjs`로 범위 중복과 링크를 검사한다. [인프라 명세](docs/core/INFRASTRUCTURE_SPEC.md)는 인프라 자체를 개편할 때 읽는다.

## 결과 공유와 통합

- 시각·조작 피드백이 필요하면 평가 가능한 첫 시점에 접근 경로, 확인할 동작과 알려진 한계를 공유한다. 별도로 진행 가능한 구현과 검증은 계속한다. 사용자 판단에 따라 달라지는 부분만 보류한다.
- [검증 정책](docs/validation/VALIDATION_POLICY.md)에 따라 기술 검증, 체감 품질과 사용자 승인을 구분한다. 실패·부분 통과·미실행은 그대로 밝힌다.
- 통합 대상은 원격 `main`이다. 통합 작업은 필수 검증과 원격 반영을 확인해야 완료된다. 분석·시안·패치만 요청한 경우 그 범위를 지킨다.
