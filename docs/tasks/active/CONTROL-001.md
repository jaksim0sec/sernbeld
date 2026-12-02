# CONTROL-001 — 조작·카메라·조준·수영 개편

- 기준: main d8e3e56, 2026-12-02. 사용자 지시: "모션은 그대로, 조작과 카메라, 전투 과정을 고칠 것". 레퍼런스: 원신식 3인칭 전투 화면(넓은 시야, 전장이 보이는 각도).
- 모션·이펙트·스킬 수치·AP 공식은 변경하지 않았다.

## 사용자 문제와 원인 (실제 코드·실험으로 확인)

| 문제 | 원인 |
| --- | --- |
| 자동조준이 엉망 | 카메라 시선 기준 3D 15~20° 원뿔 + 사거리 reach+0.35m. 3인칭 기본 피치(-0.40rad)로 시선이 바닥을 향해 코앞 적도 원뿔 밖 |
| 이동마다 카메라를 직접 돌려야 함 | 터치 입력이면 `MovementCameraFollow`가 아예 꺼짐. 키보드는 100° 이상 반전에서만 회전 |
| 회피·돌진·최소 이동이 어려움 | 회피 동작 없음. 키보드는 W/S 전후진 + A/D 회전(탱크 조작). 후딜 동안 이동 입력 전부 무시 |
| 전장이 안 보임 | 3인칭 붐 3.1m 고정, 전투/비전투 구분 없음 |
| 수영은 조작·카메라가 걷기와 딴판 | 육지 키보드=탱크 조작, 물속=A/D 옆이동으로 규칙이 바뀜. 물속에서 카메라 추종 꺼짐, 피치가 수면을 내려다봄 |

## 변경

- `src/core/combat-control.js` (신규, 순수 함수): 수평 기준 타깃 선택(의도 방향 ±75°, 근거리 2m는 전방향, 이전 타깃 가산점), 접근 거리, 카메라 추종/프레이밍 각속도, 회피 속도 곡선, 3인칭 시야(탐험/전투/수영) 혼합.
- 자동조준: 의도 방향 = 스틱/키 입력 방향, 없으면 카메라 수평 방향. 근접은 reach+3.2m 안의 적을 잡고 짧게 미끄러져 접근(실제 판정 reach는 그대로). 원거리 14m ±38°. 3인칭 기본 피치는 수평 조준으로 보정. 콤보 단계 사이에 방향을 누르고 있으면 다음 단계가 그쪽으로(그쪽 적을 새로 잡음).
- 조작: 키보드도 스틱과 같은 카메라 기준 이동(A/D 옆이동), 육지·물 동일. 달리기 버튼 탭/Shift = 회피(3.4m, 0.32s, 초반 0.24s 무적, SP 14), 계속 누르면 달리기. 회피 입력은 행동 중 0.3s 버퍼. 마지막 후딜 중 이동/회피 입력 시 후딜 3.5배속.
- 카메라: 이동 중 진행 방향 뒤로 천천히 돌아감(옆이동 즉시, 후퇴는 0.7s 지속 후), 수동 시점 조작 후 1.4s 동안 보조 정지. 최근 6s 내 전투(공격·시전·피격) + 16m 내 적 → 전투 시야(붐 4.7m, 피벗 1.92m, FOV +5) 및 13m 내 타깃이 시야 28° 밖이면 부드럽게 화면 안으로. 행동 중에는 시야 변화·프레이밍 정지. 텔레포트·리셋은 전투 기억과 이전 회피 입력을 버림. 1인칭 사용자는 월드 전투 동안만 임시 3인칭(저장 설정 불변).
- 수영: 카메라 추종 유지, 피치 -0.20으로 완만, 피벗 1.62m·붐 3.5m. 물에서 나오면 -0.40으로 복귀(수동 조작 시 제외).
- 피격 판정: `combat-resolver` apply에 대상 `evading()` 확인 추가(무적 중 seen 미기록).

## 공용 경로 (다른 작업 점유 경로의 좁은 편집)

사용자 직접 지시 범위 안에서 다음 점유 경로를 수정했다. 각 소유 작업의 기존 완료 근거·미완료 게이트는 그대로 둔다.
- SKILL-001: `src/gameplay/gameplay.part.js`, `game.js`, `src/entities/character/gesture-lab.js`(hurryRecovery·intent 전달), `sw.js`(모듈 등록·버전 233), `tests/skill-cycle.mjs`, `tests/lab-encounter-browser.mjs`(재조준·후딜 계약 갱신)
- STAT-001: `src/core/combat-actions.js`, `src/core/combat-resolver.js`, `src/entities/character/studio-integration.js`(붐 거리·피벗 파라미터화), `tests/camera-comfort.mjs`, `tests/paid-combat-runtime.mjs`, `tests/world-collision-runtime.mjs`, `tests/world-playability.mjs`
- MOVEMENT-002: `tests/player-physics.mjs`(키보드 탱크 조작 계약 → 카메라 기준 이동·회피 계약)
- INFRA-001: `tools/verify.mjs`(core에 combat-control 등록)
- 점유 없음: `index.html`(달리기 버튼 접근성 라벨)

## 바뀐 계약 (테스트 기대값 변경 근거)

- 키보드 A/D는 회전이 아니라 옆이동. 탱크 조작 경로(`keyboardSteering`)는 Player에 남아 있으나 Input이 더 이상 켜지 않음.
- 옆이동은 카메라를 돌린다(기존: 절대 안 돌림). 지속 후퇴는 천천히 재정렬.
- 콤보 단계 사이 키 누적 회전 → 경계 시점에 누르고 있는 방향으로 재조준.
- 마지막 후딜은 이동 입력으로 단축(기존: 입력 무시).

## 검증 (2026-12-02, 이 컨테이너)

- `node tools/verify.mjs build core world` 38/38 PASS (신규 `tests/combat-control.mjs` 포함).
- 개별: paid-combat-runtime, paid-combat, combat-encounter, lab-action-plan, mana-natures, world-collision-runtime, stat-runtime, skill-runner, entity-stats PASS.
- 브라우저: lab-encounter-browser, mobile-controls-browser, combat-rotation-browser, custom-skills-browser PASS. ui-seed-browser는 수정 전 main에서도 `#skillSatellite` 아이콘 검사로 FAIL(기존 결함, 이번 변경과 무관).
- 실험(헤드리스, 렌더 생략 프레임 진행): 실전 전투에서 카메라를 적 반대로 120° 돌려도 1.5s 안에 다시 화면 안으로, 4m 밖 적에게 한손검 기본 공격 시 2.7m 접근 후 적중, 회피 3.4m·SP 14, 옆이동 시 3s에 걸쳐 카메라 정렬, 물속 D키도 같은 규칙.
- NOT RUN: 실기기 체감, 전체 CI·배포.

## 현재 상태

개입필요 — 사용자 실기기 체감 평가 대기. 수치 조정은 `combat-control.js` 상수와 `CAMERA_ASSIST`에서 한다.
