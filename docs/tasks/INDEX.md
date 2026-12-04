# 작업 상태와 인수인계

프로젝트 전체에서 다음 할 일을 찾을 때는 [전역 TODO](../core/TODO.md)를 확인한다. 개별 작업의 진행 상태와 검증 근거는 이 작업 기록에서 유지한다.

여러 시스템에 걸치거나 다음 세션·동시 작업과 계약을 공유할 때 [양식](templates/task.md)으로 ID를 만들고 `active/`의 작업에 연결한다. 완료 후 근거와 결정은 남기고 `archive/`로 이동한다. 한 파일이나 문구 수정처럼 바로 검증 가능한 작업은 커밋과 간단한 결과로도 충분하다.

- 구현 단계는 `PROPOSED`, `DESIGNED`, `PROTOTYPED`, `REGISTERED`, `INTEGRATED`의 해당 범위를 기록한다.
- 결과별 검증은 `VERIFIED` 여부와 PASS·FAIL·PARTIAL·NOT RUN, 승인에는 `APPROVED` 여부와 승인 대상을 기록한다. 외형 승인과 게임 내 작동 승인처럼 다른 범위를 독립적으로 추적한다.
- 통합 직전 최신 main과 기준 SHA 사이의 관련 변경을 확인한다. 동시에 작업 중인 계약·경로·저장 형식이 있으면 해당 변경을 보존한 채 검증하고 기록을 갱신한다.

[개발 인프라 구축](active/INFRA-001.md)

[상호작용 UI v2](archive/NPC-001.md)

[NPC 데이터 계약 후속](archive/NPC-002.md)

[달리기 스태미나](archive/MOVEMENT-001.md)

## 작업 주소 규약

TRACE의 작업 주소는 `AREA-NNN` 또는 `AREA-NNN/Tn`이다. 작업 ID는 저장소 내에서 고유하고, 단계 ID(`T1`, `T2` 등)는 해당 작업 내에서만 고유하다. 예: `WORLD-001/T8`은 생활 세계 베타 인프라의 통합 검증·최적화 단계다.

- 재개 시: 최신 main → AGENTS.md → 이 색인 또는 `active/<작업ID>.json`의 detail → 상세 Markdown의 해당 단계 및 이후 관련 기록 순으로 확인한다. 완료·보관 작업은 archive에서 찾는다. JSON이 없는 기존 작업은 Markdown을 직접 참조한다.
- `T8`처럼 작업 ID가 생략된 경우 현재 명시된 작업으로 유일하게 해석할 수 있을 때만 사용한다. 모호하면 작업 ID를 확인한다. 단계가 존재하지 않으면 임의 생성하거나 다른 단계로 바꾸지 않는다.
- 새 다단계 작업은 `## T1 단계명` 형식으로 안정된 단계 ID, 목표/완료 기준, 구현·검증·남은 범위를 기록한다. 시작한 단계 ID는 재번호화하거나 다른 의미로 재사용하지 않는다. 기존 `T8 초기`, `T8 후속` 등의 누적 기록도 같은 주소의 근거로 인정한다.
- 재개 시 단계의 선행 의존성·실제 코드·최신 검증 결과를 대조하고, 미완료 범위부터 수행한다. 종료 시 같은 단계 아래 결과와 한계·다음 행동을 갱신하고 구조화 기록의 `next`도 실제 다음 작업 주소와 맞춘다. 단계 번호 자체는 완료 증거가 아니다.
- 주소 표준은 기존 ID, Markdown 및 JSON 스키마와 호환된다. 현재 단계 단위의 별도 기계 검사는 없으며 기존 범위·링크 검사를 유지한다. 간단한 작업에 단계 번호를 강제하지 않는다.

## T 분할과 진행 기준

- T는 사용자에게 의미 있는 독립 기능·결과 단위다. S(간단 수정)는 0~1T, M(일반 기능·콘텐츠)은 1~3T, L(시스템 변경)은 2~4T를 기본으로 한다. XL은 실제 위험·의존성에 따라 분할한다. 기본 상한 초과 시 구체적인 의존성·검증 환경·세션 경계 등 불가피한 이유를 기록한다. 조사, 설계, 구현, 테스트, 문서, 커밋, 보고 같은 절차만으로 T를 늘리지 않는다.
- 각 T의 완료 기준은 해당 기능의 구현과 직접 관련된 최소 검증이다. 작은 변경은 한 T 안에서 원인 확인부터 검증·기록까지 처리한다. 별도 최종 검증 T는 독립 작업량이 실제로 큰 경우에만 둔다.
- 단계 결과와 전체 작업의 통합 상태를 구분한다. 직접 검증 PASS이면 해당 범위의 T를 종결할 수 있다. 최종 게이트는 전체 작업 기록에 계속 남긴다. 직접 검증이 미완료이면 해당 T는 미완료로 유지하되, 다음 T의 선행 계약·기능을 충족하고 위험이 없으면 진행할 수 있다.
- CI 대기·취소·독립 검증의 NOT RUN만으로 순차 진행을 정지시키지 않는다. 실제로 실패한 관련 검증, 불충족 선행 계약 또는 다음 단계의 신뢰성을 훼손하는 문제만 차단한다. 불명확한 의존성은 확인한다. 실패나 미실행을 PASS로 바꾸지 않는다.
- 기존 활성 계획에도 이 규칙을 즉시 적용한다. 시작된 T 주소·역사적 결과를 보존하고, 아직 시작하지 않은 중복 절차 T는 통합 가능하다. 기존 필수 실기기/실게임 검증을 TODO로 이관하거나 삭제하지 않고, 필요하면 같은 작업의 최종 게이트로 모은다. 상세 기록과 JSON next를 실제 실행 가능한 다음 주소로 맞춘다.

## 병렬 작업의 기계 검사

장기/병렬 작업은 상세 Markdown과 같은 ID의 JSON 파일을 `active/`에 함께 둔다. [INFRA-001 예시](active/INFRA-001.json)처럼 id/status/baseline/detail/scope/contracts/dependencies/next를 기록한다. scope는 저장소 상대 파일·디렉터리 경로이며 in_progress/blocked 상태에서만 경로를 점유한다. 같은 파일 또는 상하위 경로의 중복 점유는 `node tools/check-infra.mjs`에서 실패한다. 완료 시 상태를 done으로 바꾸고 두 파일을 archive로 이동한 뒤 detail 링크를 갱신한다. 이 검사는 기록된 범위의 충돌만 찾으며 실제 Git 동시 편집은 최신 HEAD/병합 검증이 필요하다.

[공용 아이템/NPC 경제 1차](active/ITEM-001.md)

[생활 세계 베타 인프라](archive/WORLD-001.md)

[기본 셔츠 품질 회귀](active/GARMENT-001.md)

[최초 캐릭터 로딩 구조 개선 (PERF-001)](active/PERF-001.md)

[통합 NPC 대화 템플릿 및 진행 엔진 (NPC-003)](archive/NPC-003.md)

[NPC 초기 행동·아이콘 오류 및 이동 품질 (NPC-11252115)](active/NPC-11252115.md)

[카엘 NPC 대화 콘텐츠 배치 통합 (NPC-11252342)](active/NPC-11252342.md)

[NPC 대화 UI 외형 개편 (UI-11260149)](active/UI-11260149.md)

[모듈형 3D 헤어 제작·물리·통합 (HAIR-11260710)](active/HAIR-11260710.md)

[공용 물리·상호작용·모션 개편 (MOTION-11261538)](archive/MOTION-11261538.md) — 사용자 지시 종결, 경로 점유 해제. 기존 단계별 PASS/PARTIAL/NOT RUN 및 미이관/실게임 검증은 보관 기록과 TODO에 그대로 유지.

[공통 스탯·전투 수치·마력 성질 (STAT-001)](active/STAT-001.md) — T1/T2 및 T2.5 데이터 등록 계약 종결; 직접 검증 PASS 범위 및 미실행 최종 게이트는 상세 기록 참조. T3/T4 17종 공용 접촉 연결·임시 장비 등록(8d2ec32), V8 1262 assertion PASS. 보호막/회복 독립 API 보류; 정식 무기 정책 미정, 실제 브라우저·시각 검증 비차단 TODO. T5 모션랩 실전 전투, 범위 판정, 공용 피격 모션 및 조합 저장을 실제 Chromium에서 검증.

[STAT-001/T7–T10 — Combat continuity and frame pipeline integration](active/STAT-001.md#t7-frame-consistency-and-shared-combat-execution) — PARTIAL. T7–T8 rendered rotation and contact alignment reverified after the reported snaps. Final CI/deployment and physical-device quality remain open. [English plan](../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md). Prior verification and remaining gates preserved.

The [2026-12-04 runtime follow-up](active/STAT-001.md#t7t10-combat-integration-and-runtime-quality-2026-12-04) records the shared combat ownership, impact timing, projectile lifetime, engagement and camera regressions with current-world and motion-lab evidence.

[순환 슬롯 전투 개편 (SKILL-001)](active/SKILL-001.md) — T1/T2 계획 등록, 기존 STAT-001 점유 조정 후 착수. 기본 공격/마력 슬롯 분리, 자연 회복 및 실전 밸런스 포함.

[조작·카메라·조준·수영 개편 (CONTROL-001)](active/CONTROL-001.md) — 카메라 기준 이동 통일, 회피, 수평 자동조준·접근, 전투 시야·프레이밍, 수영 카메라. 사용자 실기기 평가 대기.

[실월드 재구조화 및 공용 물리 통합 (WORLD-002)](active/WORLD-002.md) — T1~T3 계획 등록. 카엘 폐기, 양쪽 월드 공용 물리·배치 규격, 신규 실월드 기반. T1 착수 시 공유 경로 점유 조정; 기존 검증 기록 보존.

[세르넬드 유골 군대 (BONE-001)](active/BONE-001.md) — 원본 리그와 아이템, 외곽 초원 정찰대, 철거한 콘텐츠의 저장 호환 및 검증.

[Painterly Anime 표준 렌더링 (RENDER-001)](active/RENDER-001.md) — T1 공용 셰이더 기반 등록, 원본 연구실 GLSL WebGL2 parity PASS; T2–T3 월드·캐릭터 런타임 연결; 실제 Three/시각/기기·배포 검증 미완료.
