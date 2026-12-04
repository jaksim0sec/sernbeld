# STAT-001 — 공통 스탯·전투 수치·마력 성질

- 상태: in_progress / INTEGRATED (T1/T2 및 T2.5 데이터 계약 구현 종결; 다음 T3; 검증 범위는 하단 참조)
- 이번 기준: 4a8a9695573ad8da7fca5f9c13d269cd9cddd347
- [원본 설계](../../superpowers/specs/2026-11-30-stat-system-design.md) · [구현 계획](../../superpowers/plans/2026-11-30-stat-system.md)
- 의존: MOTION-11261538의 공유 경로 조정 및 INFRA-001의 검증 등록 협의. 이 기록은 신규 코어와 직접 테스트만 점유한다.
- 승인: 합의 원칙과 제안 수치 분리; 실제 생산 밸런스는 미승인.

## T1 공통 스탯과 리소스 소유권

- 구현: [entity-stats.js](../../../src/core/entity-stats.js) 공통 4+5 스탯, 파생 최대치, 범위 제한, 원자적 MP/SP 소비, 체력 변경, 기세 조작 및 자연 감소, 회복 지연, 상태 스냅샷, 버전 1 exportState/restore, 기존 저장 이관. 개체별 최대치 override 지원. 능력치 변경 시 현재 자원 자동 충전 없음.
- Ruling: 기존 Save.vitals의 MP 20/30과 SP 30을 보존하고 기존 vitals도 유지; 실제 writer 전환 전 중복 저장을 활성화하지 않음. MP/SP/기세 지연 미정은 자동 갱신 비활성, 테스트에서만 명시. 0 HP에서 수동 reset 외 회복 불가; 부활 정책 미정.
- 검증: Node 22.16.0 격리 디렉터리, [entity-stats.mjs](../../../tests/entity-stats.mjs) RED (ERR_MODULE_NOT_FOUND) → GREEN (exit 0, defaults, atomic spending, recovery, migration, persistence and isolation PASS). 추가 복원/override/멱등 이관 검사 포함. 로컬 Git blob SHA: 구현 ffcf47c961a49a20279b201696686312c3a586e3; 테스트 f529f3a3d484618193dddbde174b781026f63a9a.
- 미완료: 실제 Player.updateStamina, Save, lab player/target HP, NPC/monster 생성, skill consumption, HUD 연결. 현행 STAMINA 100/25 per sec/.8s와 legacy save 30/20/30 사이 의미 보존 검토 필요. MOTION이 gameplay.part.js, combat-resolver.js, lab-training-target.js, game.js, sw.js 및 관련 검증 파일 점유 중. 동시 소유권 변경하지 않음.
- 직접 integration/region-lifecycle/foundation/player-physics/lab-training-target/check-infra 및 browser/CI: NOT RUN. GitHub DNS 불가로 전체 로컬 checkout 불가. 독립 리뷰어 없음; 작성자 자체 검사. T1 종결 조건 미충족.
- 계획 보강: 공통 엔티티 초기화 및 lifecycle, 상태 UI, growth, 기세 획득, 지력의 스킬 구성, 상태효과, 이동 및 비공격 증폭, 행운의 채집/전리품, 실제 성질 효과별 검증.

## T2 AP 및 실피격 결과 통합
AP·실제 피해·피격 단계·특수 효과 계약, 실제 상호 공격과 마나 배분. 직접 검증: PASS (아래 T2 종결 기록).

## T2.5 스킬 조각 등록 규격 및 모션 ID 연결

- 상태: DESIGNED / 구현 및 직접 검증 NOT RUN. 사용자 요청으로 T2와 T3 사이에 독립 기능 단계를 삽입; 기존 단계 주소와 T2 종결 근거는 유지.
- 목표: 기존 manifest 기반 gesture registry의 ID 조회를 재사용하고, 별도 스킬 조각 데이터로 모션·효과·FX·호환 무기·타이밍·비용·해금 메타데이터를 연결한다. 정식 thrust 전용 compiler와 lab 전용 authored-action 경로를 공통 등록/검증 권한으로 연결한다.
- 완료 기준: 지원되는 새 행동을 데이터 등록만으로 정식 편집기에서 조립·저장·재로드·실제 시전할 수 있고, 기존 모션/전투/저장 및 자원·접촉 판정이 보존되어야 한다. 알 수 없는 ID, 중복, 부적합 무기, 미지원 효과, 잠긴 조각은 지출 전 거절. 기존 생활/대화 모션 및 절차적 이동·IK는 전투 템플릿에 강제 편입하지 않는다.
- 상세: [구현 계획 T2.5](../../superpowers/plans/2026-11-30-stat-system.md#t25--registered-skill-fragments-and-motion-id-binding). 직업 성장 전체, 미승인 특수 효과, 마력 팔레트는 이 단계 범위 밖. T3는 이 등록 계약을 선행 조건으로 사용.
- 다음: 최신 main과 TRACE 점유 범위를 대조하고 T2.5 실제 구현 및 직접 검증. 기존 최종 게이트 보존.

## T3 마력 성질과 스킬/FX 연결
6종 데이터·기존 18종 이관·선택/저장/판정 및 월드 좌표 검증. 직접 검증: NOT RUN.

## T4 실게임 통합 및 밸런스
실제 브라우저·DPS·저장·모바일·PWA·통합 검증 및 승인. 직접 검증: NOT RUN.

다음: STAT-001/T3 — 등록된 스킬 조각의 정식 실행 경로 통합 및 마력 성질/FX. T2.5 데이터 계약 종결 근거와 이월 범위는 하단 참조.

## T1 경로 인계 (2026-11-30)
사용자 MOTION 종결 지시에 따라 해당 작업을 archive로 이전하고 T1 런타임 경로 점유를 인계 받음. INFRA 검증 실행기 점유는 유지. 기존 T1 코어 결과 및 미검증은 보존.

## T1 HP 권한 이관 (2026-11-30)
- 기존 `createCombatHealth`의 별도 HP 저장을 제거하고 `createEntityStats`를 사용한다. 주입한 stats가 있을 때 같은 인스턴스를 읽고 변경하며, 기존 API와 피격 이벤트·최대치·제압·reset 동작을 보존한다. HP reset은 다른 리소스를 충전하지 않는다. 모션랩 플레이어의 기존 HP 어댑터와 연습 대상은 자동으로 공용 HP 코어를 사용하고 연습 대상의 stats를 노출한다. 별도의 회복 tick은 추가하지 않아 기존 동작을 보존한다.
- 기준 b2181b26af4c6a4ec655cc8d61c899c985aa7792; 기존 combat-resolver, lab-training-target, entity-stats 및 신규 stat-runtime 검증의 assertion을 연결 도구 V8에서 실행(PASS; ESM import/export를 명시적으로 주입하고 Node assert의 사용 메서드만 대응). 실제 Node 실행/전체 checkout/Chromium/CI/실기기 NOT RUN. PWA 의존 경로 등록 및 버전 184; 실제 오프라인 검증 NOT RUN. gameplay.part.js와 game.js는 변경하지 않음.
- 다음: 실제 카엘 Combat HP 및 Player 이동 SP, 저장 이관, 스킬 런타임 MP, registry/lifecycle 및 HUD 단일화. 모션랩 플레이어도 HP와 SP가 아직 동일 컴포넌트가 아니므로 T1 종결 금지. GitHub DNS 실패로 전체 로컬 checkout 및 번들 재생성 환경 확보 필요.

## T1 구현 종결 (2026-11-30)
- 구현 커밋 [8ec61f2](https://github.com/jaksim0sec/sernbeld/commit/8ec61f2eb5a993564cc8c58dbe097c49cce3e592)의 실제 Kael Player/Combat과 모션랩 플레이어는 같은 개체 stats 인스턴스를 참조. 이동 SP 소비·회복과 HP tick은 각각 core의 단일 리소스 채널만 갱신. 기존 SP 100/25 per sec/.8s/restart 30, HP 4/s/6s를 유지. legacy vitals SP 30은 기존 이동에서 사용하지 않던 값이므로 최초 이관은 실제 기존 이동 SP 100을 보존; 기존 root hp 및 MP 20/30을 반영하고 이후 versioned stats를 권위 저장으로 사용. 기존 hp/vitals는 checkpoint에서 파생 호환 mirror. 제압 후 HP만 복구; 저장된 HP 0의 재진입은 기존 부활 경로로 추가 비용 없이 처리. MP/기세 미합의 자동 정책 비활성 유지.
- NPC에 비전투 stats capability 및 getState/setState 연결; 연습 대상별 stats; lab 복제 저장은 기존 regionEntities/stats 제거, 독립 초기화. HUD SP 비율 실제 max, HP 실제 max, 기술 편집기에 현재 MP/최대 MP 표시, 4+5 snapshot 노출. 성장 API는 기존 core 사용, 미합의 성장 배분 UI와 몬스터 콘텐츠는 추가하지 않음.
- 실전 skill runner는 현재 stats와 mastery로 컴파일 검증하고 SP/MP 원자적 소비, 중복 시전 거부 및 행동 불가 시 취소. Combat.startSkill에서 실제 onStep executor를 요구; 무료 편집기 미리보기 보존. 등록 모션별 비용·AP·실제 custom skill 행동 executor/접촉·FX 연결은 T2/T3의 범위로 남겨 두며, 미리보기를 실제 시전으로 간주하지 않음.
- 검증: 연결 V8에서 entity-stats, combat-resolver, lab-training-target, region-lifecycle, stat-runtime assertion PASS (정적 import/export 주입과 사용 assert 대응). player-physics 동일 기준 SHA/변경 SHA 양쪽 전체 assertion PASS(이동·등반·수영·카메라 등 21개 로그; 로더 초기화를 위한 AbortController stub 및 메모리 read 주입). 전체 source 6개 실제 원문 concat과 game.js blob 663e314a6e4a5a34c2539d8ed8f5a4b256ced771 바이트 문자열 동일 PASS; 구문 검사 PASS(ESM import/import.meta만 파서 대응 변환). PWA 버전 185. Foundation 전체 실행은 연결 환경 top-level await 제약으로 미실행, Node CLI, world-playability, check-infra, 실제 Chromium/실기기/배포/CI NOT RUN; 로컬 git DNS 실패. INFRA 점유 중인 검증 실행기 변경하지 않음.
- 사용자 지시에 따라 T1 구현 종결. 미실행 검증을 PASS로 바꾸지 않고 T4 최종 게이트에 유지; 신규 실제 실패는 재현 시 수정. 다음 T2. 사용자 시각 품질 승인으로 해석하지 않음.

## T2 AP 및 실피격 결과 1차 통합 (2026-11-30)
- 공통 AP 식 및 피해 정책, 실제 HP 손실과 pre-clamp 피해 분리, 15/35% 비율 및 fatal 우선 판정, block 이벤트, 공격 ID 및 단계 필드 도입. 기존 resolver 호출은 damage를 provisional basePower로 받아 호환; 기존 공격자 지정 reaction은 무시. 양방향 lab 및 기존 world resolver 호출 경로에 적용. 유료 마나 단계는 지출 권한 연결 전 명시적으로 거절. 치명타는 순수 계산의 opt-in이며 실제 기본 비활성. 실제 보호막/치유/기절/기세 획득 정책 미확정.
- combat-numbers, combat-resolver, lab-training-target 연결 V8 assertion PASS (ESM 주입 및 assert 대체). Node CLI, browser, world-playability, CI, check-infra NOT RUN. PWA 186; 실제 오프라인 NOT RUN. 로컬 Git DNS 실패 및 연결 도구에서 game.js 원문 suffix 비교 불일치로 생성물/게임플레이 소스 변경하지 않음(저장소 실제 번들 불일치로 단정할 수 없음). 기존 per-weapon fixture와 magic preview live bypass는 남음.
- T2 PARTIAL 유지. 남은 범위: 실제 compiled step 실행/지출 증명/단계 중복 방지, action별 metadata 및 미합의 마법 판정 gate, 상태 효과/기세 정책 및 직접 실게임 검증. 생산 밸런스 승인 아님.

## T2 사용자 평가 인계 (2026-11-30)
- main `a6df0217abb8a51561a86811bf1d503c5add8c79`에서 world Combat.startSkill, workbench live cast, motion lab 제작 기술 시전 버튼 및 MP/HP 상태, 단계별 유료 receipt, 단일 대상 할당, action fixture, 미합의 magic/support gate 확인. 상태효과 및 기세 획득은 명시 정책 주입 전 비활성. 생산 밸런스 승인 아님.
- `82185c22237445e81d7b992a2b2ee7776180bdf3`에서 skill-runner, combat-resolver, paid-combat assertion 연결 V8 PASS. 최신 SHA Pages build/deployment success (46414149785); main validation 46414150811 조회 당시 진행 중. 최신 전체 Node/Chromium 및 실제 기기 직접 검증은 이 세션에서 NOT RUN.
- 사용자 평가: 개발자 모드 → 모션 테스트 공간 → 연습 대상 접근/조준 → 제작 기술 시전, MP 10 감소 및 HP 감소/피격, 사거리 밖에서는 피해 없음, 반복 단계별 피해, 일반 공격/반격, 초기화. 무료 미리보기와 실전 시전 구분. 사용자 평가 요청에 따라 인계하되 T2 종결 및 미승인 상태효과/기세/비공격 정책을 구현 완료로 표기하지 않음.

## T2 구현 종결 (2026-11-30)
- 위 인계 기록 보존. 직접 기능 검증을 이후 CI에서 확인하여 T2 구현 종결. 코드 SHA [a6df021](https://github.com/jaksim0sec/sernbeld/commit/a6df0217abb8a51561a86811bf1d503c5add8c79).
- SP/MP 원자적 단일 지출, compiled mana 보존, 같은 개체 stats에 결합한 일회용 단계 receipt, AP 계산과 single-target 배분, 단계/피격 dedup 및 no implicit refund. 기존 world 무기 B 및 action별 lab fixture는 임시 수치. 카엘 workbench 실전 시전과 lab 제작 기술 시전 버튼/MP 표기 연결, 무료 미리보기 유지. 기존 pose는 피해를 재발행하지 않는 시각 피드백. 새 전용 찌르기 원본 모션과 마력 FX는 T3/T4 대상. NPC 전투 미등록.
- 기세 성공 이벤트 dedup, 상태 효과 ID/면역/refresh/replace/stack/expiry/cancel 계약을 opt-in으로 구현·검증; 생산 정책 없음. 순수 마법/치유/보호는 시각 재생만, 다중 대상 mana 할당·치명타·비공격 수치 및 이동/회복 변경은 승인 전 비활성. 기존 이동 비용/속도/스태미나를 보존. 최종 정책 및 수치 승인과 효과별 실게임 검증은 T3/T4에 명시적으로 유지.
- 직접 연결 V8 assertion PASS: paid-combat, paid-combat-runtime(실제 Kael Combat 추출; 1/60s, .12s, 2s, 취소/거부/중복 방지), combat-numbers, skill-engine, skill-runner, combat-resolver, lab-training-target. Node ESM/assert/FS 및 JSON-only structuredClone 대응한 격리 환경; standalone Node CLI와 구분. 신규 스위트는 기존 combat-resolver CI entry에서 실행하도록 등록.
- GitHub Actions [46414150811](https://github.com/jaksim0sec/sernbeld/actions/runs/46414150811), 코드 SHA a6df021: 실제 Node build-game --check(바이트 동일), game.js syntax, check-infra, foundation, skill-engine/runner/orbit/library, combat-resolver, lab-training-target, player-physics, world-collision-runtime, world-performance, world-playability --no-browser PASS. Chromium world-playability 및 gesture-lab-browser PASS(새 실제 유료 기술 HP 감소/MP·SP 차감/중복 거부와 기존 모션/FX/상호 피격 포함). PWA 189. 기존 추출 collision 테스트에 createPlayerStats 주입 누락 수정 후 통과; wildlife-removal의 주민 등록 문자열 assertion은 whitespace 허용으로 동일 의미 유지 수정(다음 CI 재확인).
- 전체 CI는 PASS 아님. 바위 등반 wristGap .10925670206837793 실패는 이전 SHA 5f486c9의 [46409428029](https://github.com/jaksim0sec/sernbeld/actions/runs/46409428029)와 a6df021에서 동일하게 재현된 기존 traversal 문제. 의상 clearance PARTIAL 유지. 최종 전체 CI, gated Pages 배포, 실기기/오프라인 및 사용자 시각 승인 미확인. 해당 실패와 정책 결정은 T4 최종 게이트 유지. T2 직접 기능 검증 종결이며 생산 밸런스/시각 승인과 구분. 다음 T3; STAT-001 전체는 in_progress.

## T2 평가 경로 분리
- 사용자 지적: 원본 모션 FX와 실제 마나/스킬 판정이 혼재해 비교 불가. 별도 `?motionLab=1&statLab=1` 전투 수치 테스트 추가. 동일 B10/I10/K0 fixture의 MP 0/10/20/50/100, 반복/속도/위력/배분, 실제 지출 및 각 단계 AP/실제 피해/피격 결과를 출력. 초기화 후 동일 거리 재현, 반격 기본 OFF 및 선택 ON. 기존 모션 참조 동작/시각 원본 유지; 전투 수치 모드에서는 참조 접촉 및 공격 경로 차단. 마력 성질 FX는 T3로 남기며 임의 색상/효과 미부여. 기존 원본 suffix 일치 및 갱신 번들 구문 검사 PASS; 브라우저/CI 직접 미실행. T2 종결 아님.

## T2 평가 결함 수정: 장착 및 원본 스킬 복구
- statLab은 기존 motionLabPreviews 장착 UI와 원본 gesture runtime을 공유. 선택한 물리 clip별 기존 B, 실제 원본 무기/모션/발사체 접촉, 마나 배분/반복/속도/위력과 일회용 receipt 연결. 주먹 placeholder는 이 평가 경로에서 제거. 순수 마법/지원은 삭제하지 않고 참조 재생으로 명시(생산 정책 미승인).
- MP 0 물리 단계는 원본 마력 FX 숨김, 실제 화살 보존(무마력 rain의 원본 마법 화살 생성 차단). MP 양수는 임시 원본 FX이며 성질별 최종 연출은 T3. 원본 검기 등의 접촉은 실전 물리 피해를 추가 발행하지 않음. 기존 일반 모션 모드 보존.
- 실제 브라우저/시각 확인은 별도. PWA 191.

- 후속: 기존 검 타격 테스트의 1.3m 초기 거리 복원. 신규 lab-action-plan V8 단위 검증 PASS, CI entry 등록 및 기존 브라우저 스위트에 statLab 원본 검/clip 보존·MP 0/10 비교 회귀 추가. 브라우저 실행 결과는 아직 미확인.

## T2.5 선행 단계 추가 (2026-11-30)
사용자가 T3 전에 등록 규격 확립을 명시했다. 위 T2.5 및 구현 계획을 기준으로 재개한다. 과거 T3 직행 기록은 당시 결정으로 보존하며, 신규 구현/검증을 완료했다고 해석하지 않는다.

## T2.5 데이터 계약 종결 (2026-11-30)
- 사용자 지시: 이번 단계는 데이터 정리 범위로 종결하며 브라우저 테스트는 요구하지 않음.
- `src/core/skill-fragments.js` (schema v1): 19개 정의(레거시 thrust production 1개, 기존 물리 authored lab 11개, 마법/지원 preview 7개). 독립 스킬 ID, 모션 ID, 무기, handler/FX 참조, timing, 비용, 해금 메타데이터 및 참조 검증. 기존 gesture registry 및 모션 JSON 유지. 정식 컴파일러의 기존 thrust와 lab action plan이 공용 등록 데이터를 참조.
- 직접 검증 PASS: 기존 v1/v2 컴파일 계획 432건 동등성 비교; V8에서 실제 fetched source의 skill-engine 30, skill-library 28, skill-runner 30, paid-combat 36, lab-action-plan 164 assertion(합계 288). 로컬 GitHub DNS 제한으로 native Node CLI/전체 checkout NOT RUN; V8 import/assert/fs/URL/structuredClone 어댑터 사용. 브라우저 NOT RUN(사용자 범위 지정), 전체 CI/실기기/기존 실패 항목은 최종 게이트 유지. PWA 194, 신규 모듈 캐시 등록.
- 코드 기준: `0d01518bc80eae33fcb8e411939182c8e094d94e` (등록 계약 직접 검증 추가); [등록 예시 및 계약](../../superpowers/plans/2026-11-30-stat-system.md#t25-data-contract-closure-2026-11-30-user-narrowed-to-data-fix-no-browser-gate).
- T3 이월: 정식 workbench의 authored fragment 선택, 실제 무기·해금 검사, 저장/컴파일/유료 실행 연결은 아직 미구현이며 완료로 간주하지 않는다. 기존 lab/preview 가용성 및 생산 정책 게이트 유지. T3에서 신규 레지스트리를 중복 작성하지 않고 이 등록 계약을 사용한다.

## T3 마력 팔레트 및 FX 1차 통합 (2026-11-30)
- 구현: `src/core/mana-natures.js` 6종 색상 정의·18개 기존 모션 기본 성질 및 원본 색상 참조·중립색 보존 tint adapter. `skill-fragments.js`의 `impactStyle`은 성질 선택과 별개인 행동 소유 피격 형상. `skill-engine` v1/v2 optional `manaNature`, paid receipt 및 resolver의 실제 nature 전달, 기존 workbench 행동별 선택·저장. statLab 유료 11개 행동 및 참조 전용 7개 FX 선택 연결; 기존 무료 motionLab 원본 색상 유지. 순수 마법/지원은 여전히 비유료·비피해 참조 전용, 추가 효과·수치 정책 미승인 유지.
- 시전 FX는 이벤트 범위와 addFx별 시전 당시 palette/ground를 캡처하고 지연 후속·다음 시전 시 복원. 기존 geometry/모션 JSON·물리 무기/화살 material·먼지 및 무마력 gate 보존. 확정 피격 FX는 `skillImpactStyle`로 형태/시간을 결정, `getManaNature`로 색만 선택. 동작별 차이는 행동 데이터에 유지. 신규 모듈 PWA 등록(195), gameplay.part.js/game.js 동시 갱신·원본 및 결과 concat 동일, 구문 검사 PASS.
- 직접 검증: 코드 SHA e5d95c0a19ed2d9bb8df1f58ba0e7f92e6c3d91a에서 fetched-source V8 skill-engine 30, skill-library 28, skill-runner 30, paid-combat 36, lab-action-plan 164, mana-natures 815, 합계 1,103 assertion PASS. all 18×6 palette mapping, white/gray core, zero mana, save/compile/receipt, 실피격 피해량·비용 보존, 참조 gate 및 행동 style ID. 실제 addFx/updateFx 추출의 지연/중첩 palette 및 ground 복원 PASS. ESM/Node assert/fs/URL/structuredClone adapters; native Node CLI/로컬 Chromium은 GitHub DNS 제한으로 NOT RUN.
- 실제 Chromium regression 추가: statLab 같은 검/마나에 focus/erosion의 shader uniform 및 확정 피격 color/shape/damage/parts 비교, MP0. 아직 실행 결과 미확인. [CI e5d95c0](https://github.com/jaksim0sec/sernbeld/actions/runs/46440181070) 조회 당시 진행 중; 이전 [Pages 6a3473b](https://github.com/jaksim0sec/sernbeld/actions/runs/46439630518) 성공(사용자 평가 경로 포함), 최신 배포 미확인. 전체 CI, 실기기/시각, 모든 FX의 world-space/cleanup 및 기존 문제 검증은 보존.
- 사용자 평가 경로: 개발자 모드 → 전투 수치 테스트 (`?motionLab=1&statLab=1`) → 한손검/검 모션 1 → 마나 10, 집중/침식 교체 후 시전. 동일 행동의 색상과 실루엣, MP0 및 원본 무기, preview-only의 비피해 구분 확인. 색상만 선택했다고 보호/치유/침식 등을 실제 부여하지 않음.
- T3 PARTIAL. 정식 Kael workbench에서 authored 조각의 선택/저장/실제 실행 통합은 아직 미구현: studio-integration의 authored 실행기는 developer-only이며 별도 lab 장착 인벤토리를 사용한다. 실제 장착·기본/전문화 해금 권한 및 공유 pose/contact executor를 기존 인벤토리/런타임에 연결하기 전 production availability를 열지 않는다. 특수 효과 정책, 실제 검증·시각 승인도 남아 있음. 다음 STAT-001/T3: 사용자 팔레트 평가 결과 반영 및 정식 authored 실행 경로 구현. T4 최종 게이트 유지.

## T3 통합 테스트 공간 수정 (2026-12-01)
- 단일 모션 테스트 공간에서 장착 스킬의 실제 MP/SP 소비, AP·피해·마력 성질·원본 모션을 함께 검증한다. 기존 statLab URL은 같은 공간의 호환 별칭이며 별도 메뉴 제거. 이동·생활 참조 및 저장 제작 기술의 기존 실행을 유지하고 같은 결과 패널을 사용한다. 참조 재생에는 receipt가 없으므로 실제 피해 없음. 저장 제작 기술은 기존 설정을 그대로 사용하며 테스트용 수치를 덮어쓰지 않는다. 순수 마법/지원의 미승인 정책 유지.
- 생성 전후 source concat 확인 및 V8 구문 검사 PASS. 동일 페이지의 장착 스킬 MP0/10 및 성질별 비교를 검증하도록 기존 Chromium 회귀 수정; 직접 브라우저 및 Node CLI/CI/배포 NOT RUN. 전체 T3 production authored 실행 및 T4 잔여 게이트 유지.

## T3 정식 authored 실행 연결 (2026-12-01)
- 카엘 기술 편집기에 장착/해금 권한을 만족하는 행동 선택 추가. 기존 스킬 ID와 v1/v2 저장 유지; 장착 해제 시 저장은 보존하되 실전 실행은 거절. 정식 등록된 오른손 단독 한손검의 slash/backhand/cleave/dash 4종을 기본 해금으로 임시 연결; 실제 인벤토리에 없는 대검/활 등은 lab-only, 미합의 마법/치유/보호는 preview-only 유지. 전문화 정책·생산 밸런스는 미승인.
- 정식 카엘 및 모션 테스트 공간 저장 기술의 동일 compiler/receipt/원본 authored player 연결. 등록 모션 길이/속도에 따른 단계 실행, 실제 장착 item 및 원본 motion registry 확인 후 MP/SP 원자 지출, 실제 검의 피해/사거리 및 공유 resolver 연결, 교체/이동 불가/취소 및 중복 단계 방어. 실전에는 기존 실제 장착 모델을 유지하고 FX의 숨은 source 무기 proxy는 노출하지 않음. 원본 참조·lab 11종과 색상 6종 유지.
- 검증: 실제 fetched-source V8 compiler/library/runner 78 assertion PASS(ESM/Node assert/structuredClone 어댑터); 수정 모듈 및 전체 번들 V8 구문 PASS, 기준 source 6개 concat과 기존 game.js 일치 및 변경 source로 생성물 재구성. PWA 197. native Node CLI/Chromium/실기기 미실행(로컬 GitHub DNS 제약). 기존 테스트에 context/저장/장착 불일치/실제 clip/유료 실행 회귀 추가; CI 실제 결과 미확인.
- T3 구현 범위 연결 완료, 직접 브라우저 게이트 및 사용자 시각 품질·미승인 정책은 완료로 간주하지 않음. 다음 T3 직접 Chromium/실행 검증, T4 전체 통합·밸런스·잔여 품질 게이트 보존.

- 후속 직접 검증(d2e5d9d): lab-action-plan 165, paid-combat-runtime 36(실제 Kael Combat class 추출 및 신규 bounded runner), mana-natures 815 assertion PASS. 합계 추가 1,016 assertion, 앞선 78 포함 1,094 assertion. 연결 V8 ESM/FS/assert/URL/structuredClone 어댑터 사용; 실제 Chromium/Node CLI 결과와 구분.

## T4 착수 — 최신 통합 회귀 및 조작 가능성 복구 (2026-12-01)
- 기준 `67c753d358115f9afc376e2b3e42d730f9e7f5da`, [main CI 46485103776](https://github.com/jaksim0sec/sernbeld/actions/runs/46485103776): 직접 Node 물리/실월드·combat core PASS, 통합 43/45 PASS, 의상 PARTIAL 및 check-infra FAIL. Chromium world-collision-browser 기존 wristGap .10925670206837793 FAIL; gesture-lab-browser는 라이브러리 클릭 시 scroll panel이 pointer events를 가로채 FAIL, 이후 통합 스킬/팔레트 회귀는 실행되지 않음. Pages 별도 배포 성공, 검증 게이트 배포는 skipped.
- 원인: 세로 flex scroll panel의 자식 row가 기본 flex-shrink로 높이 0까지 축소. stat lab의 직접 자식만 shrink 방지하여 원래 무기/스킬 장착, 라이브러리 및 수치 조작을 유지하고 세로 스크롤로 해결. 격리 Chromium HTML/CSS 재현에서 780×360 및 360×780 모두 row 0→44px, 실제 click PASS. 실제 게임 회귀에는 780×360 및 390×844 row 높이 및 클릭 가능성 검사를 추가. 실제 전체 게임 Chromium 재실행은 NOT RUN (로컬 GitHub DNS 제한). PWA 198; 오프라인 미확인.
- TRACE 충돌: NPC-11252115의 CURRENT_STATE.md 점유를 보존하고 STAT-001에서 해당 파일의 독점 범위만 해제; 해당 문서 내용은 변경하지 않음. HUD CSS의 다른 active 점유 없음. 실제 check-infra 재실행 NOT RUN.
- T4 PARTIAL. 정식 authored browser, 실제 DPS/TTD·save/모바일/오프라인, 기존 traversal/garment 게이트 및 수치·정책 승인 미완료. 기존 스킬/장착 UI 유지; 미승인 효과나 성장·행운 확률은 활성화하지 않음. 다음 최신 CI에서 실게임 클릭 및 이어지는 회귀 확인.

## MOVEMENT-002 우선 복구에 따른 순차 범위 인계 (2026-12-01)
사용자 등반 오류 집중 수정 지시로 gameplay/game.js/sw.js/player-physics 편집 범위만 MOVEMENT-002로 인계. STAT-001/T4의 구현·검증 의무 유지, 이동 작업 이후 재조정. 77d9aba CI의 모션랩 버튼 접근 후 `Attack input failed or replaced equipment` 회귀 확인; 기존 통합/수치/장착 검증은 미완료 상태로 보존.

## T4 unified browser fixture repair (2026-12-01)
- Code commit `d7452cde6a9b1795a999bb5ede563b544a758dc3` on main. Previous browser failure from 77d9aba is consistent with the stopped animation loop: `customButton.disabled` is updated by the actual game frame, but the test manually advances only avatars between casts and then triggers the attack via the button. Refresh the real frame before independent casts/recasts and after cleanup; explicitly fund/reset visual reference cases with MP10 and keep MP0 for physical recasts and the existing zero-mana comparison. Added per-cast actual MP debit/preview exemption checks and detailed failure context; no existing weapon, hit, color, root, or save assertion removed. This is a test harness fix, not a demonstrated production defect fix.
- Verification: fetched test source parses in V8 after removal of ESM imports (PASS). Remote main commit confirmed; [CI 46533179635](https://github.com/jaksim0sec/sernbeld/actions/runs/46533179635) contracts and browser in progress at observation, earlier direct physics statuses success; actual updated gesture browser result NOT RUN locally / pending CI. No local checkout (GitHub DNS failure). MOVEMENT-002 shared runtime ownership preserved. T4 remains PARTIAL: actual full browser result, DPS/TTD, production balance/visual policy approval and mobile/offline final gates are not claimed complete.

## 후속 스킬 조각 기반 정비 (2026-12-01)
- 사용자 지시: 기존 스탯 핵심 기반 위에 실제 스킬 조각화의 핵심 계약부터 정비. 기존 18개 authored motion + legacy thrust 정의를 재사용; 별도 레지스트리, 무기 추가, 신규 성장/해금 또는 특수 효과 정책은 만들지 않는다.
- 기존 lab은 motion ID를 직접 장착하고 paid stage ID로 사용했음. 이제 canonical fragment ID를 장착/단계/receipt/피격 이벤트의 식별자로 사용하고 원본 motion ID는 재생 참조로만 사용한다. 기존 clip ID의 장착 API와 DOM selector는 호환 경계로 유지; quick slot과 combat 목록의 표시명은 기존 fragment.name을 사용(정식 한국어 이름/조각 콘텐츠 기획은 후속). 실제 source/pose/FX, 비용·타이밍·기존 production 저장과 lab/preview 정책 보존. 현재 lab 접촉 adapter는 모션별 기존 default fragment만 실행 가능하므로 중복 모션의 신규 variant는 아직 활성화하지 않고 ID 불일치 거절.
- 직접 V8 실제 fetched source RED (motion ID != canonical ID) → GREEN tests/lab-action-plan.mjs, tests/mana-natures.mjs, tests/paid-combat.mjs; 누적 실행 assertions 1024. V8 ESM/Node assert/fs/URL/structuredClone 대응; native Node 및 실제 Chromium은 NOT RUN(로컬 GitHub DNS 불가). 기존 browser regression에 canonical equip/legacy selector/weapon identity 확인 추가. 공유 gameplay/game.js/sw.js 점유 변경 없이 기존 network-first 캐시 경로 사용. 기존 T4 밸런스/실기기/offline 게이트 유지. 정식 해금/스킬 조각 명칭/마법 지원은 후속 결정.

### 공용 등급 색상 (2026-12-01)
- 사용자 잠정 승인 C안 + B 전설 색을 gradeRegistry에 등록하고 기존 도감 희귀도 호환 매핑, 가방/획득 토스트, 제작 슬롯 및 모션랩 표시 연결. 기존 저장 등급 ID·경제 정책·해금/비용/모션·마력 성질 변경 없음. 개별 스킬 등급은 앞선 제안값을 잠정 메타데이터로 등록(정식 희소성 밸런스 미승인). 보호막/치유의 공용 효과 분리와 독립 아이콘 등록은 기존 후속 과제로 유지. 사용자 확인으로 동시 작업 없음; 기존 ITEM/MOVEMENT 기록 보존, 관련 표시 코드만 변경. 직접 V8 원본 아이템 회귀+팔레트 RED/GREEN 및 조각 등록/구버전/오류 검증, 변경 JS 문법 및 bundle suffix 정합성 확인. 실제 Chromium/모바일/PWA/전체 CI 미실행.

### 승인된 스킬 조각 명칭·등급 (2026-12-01)
- 사용자 승인에 따라 17개 행동 조각의 한국어 명칭을 적용하고 마력 폭발 rare, 마력 개화 heroic으로 변경. 일반 5, 상급 6, 희귀 5, 영웅 1, 전설 0. 기존 ID·비용·모션/FX 연결·해금·availability는 유지.
- 보호막/회복은 contentKind: effect-reference로 표시한 호환 레코드이며 정식 조각 후보에서 제외한다. 기존 preview 조회 및 재생을 보존하기 위해 레지스트리에서 삭제하지 않았다. 등급 필드는 현재 호환 규격 때문에 남아 있다. 독립 FX 실행 계약 및 스킬 목록 분리, 독립 아이콘은 후속 미완료. 대검/활 lab, 공격 마법 preview의 실게임 연결 또한 미완료.
- 원격 main 코드 커밋 c14984da40441e7e0a0d32cac1ac7f642239bef9 재조회 및 19개 레코드 분류 확인. 브라우저·CI 미확인. 기존 T4 게이트 유지.

### 조각 SVG와 효과 참조 분리 (2026-12-01)
- 승인된 조각 17종의 24단위 currentColor 개별 SVG를 안정 iconId로 등록하여 제작 슬롯·선택 미니 패널·랩 목록·빠른 장착에 연결. 미지원 조각도 제작 선택 목록에서 비활성으로 확인 가능; 실제 해금/실행 권한 유지.
- 보호막/회복을 skillFragments에서 제거하고 effectResources의 fx.shield/fx.heal로 분리. 원본 모션 및 기존 ID는 효과 참조의 조회 호환으로만 유지. 랩은 별도 effectId 및 선택 버튼으로 기존 FX 시연을 보존하며 등급/스킬 장착 상태를 부여하지 않음. 독립 대상 기반 FX 실행 API(시전 모션 없이)는 미구현.
- V8 변경 6개 파일 구문 및 17+2 분리, 19개 개별 SVG, 기존 효과 lookup/정식 실행 거절 직접 검사 PASS. 기존 회귀 수정; native Node/Chromium/CI 미실행. 로컬 GitHub DNS 불가. MOVEMENT-002의 gameplay.part.js/game.js/sw.js 점유 유지; 대검·활·마법봉의 정식 장착 모델/실전 시전/마법 판정·수치 연결은 아직 미완료. 기존 실행 가능한 5개 정식 조각과 7개 물리 lab 권한 유지.

- 후속 직접 검증: 코드 SHA 2740cb2의 원격 실제 소스와 combat.json을 사용한 V8 ESM/Node assert/fs/URL/structuredClone 어댑터 실행에서 lab-action-plan 193, mana-natures 815, skill-engine 40, skill-library 31, 합계 1,079 assertions PASS. Native Node/Chromium 및 시각·실기기 검증과는 구분. 별도 효과 레코드는 생산 스킬로 컴파일/저장되지 않으며 기존 참조 ID 해석 및 마력 표현은 유지.

- 사용자 지시로 MOVEMENT-002 공유 런타임 점유 3개 경로 인계. 이동 잔여 검증은 TODO로 이관하고 기존 기능/회귀 기준 보존.

### 사용자 지정 연결 범위 및 공용 실행 (2026-12-01)
- 코드 `8d2ec3225326f9b69f39f5fa91517489c47c5cd6`. 사용자의 정정: 17개만을 위한 예외적 기능이 아니라 기존 타격 체계의 조각 데이터 입력 계약 확장. 무기 진행 영향은 미확정, 대검/활/마법봉은 임시 장비. 보호막/회복은 원본 모션·FX 참조 등록만 유지하고 독립 실행 API/지원 효과 수치는 보류. 통합 검증 때문에 후속 개발을 막지 않는다.
- 기존 compiler/library/resource runner, 유료 receipt 및 CombatResolver의 AP·HP·충돌·중복 처리 유지. 실월드와 lab의 접촉 처리를 createAuthoredContactHandler로 합침. 조각 fieldTag/contactKinds/minManaPerStep가 데이터로 들어가며, 근접·segment·area 공통 조회만 처리. 원본 마력탄/낙뢰/마력 폭발 접촉을 사용하고 마력 개화의 지연 폭발에 area 접촉을 연결. canonical ID/모션/FX/등급/저장 v1/v2 보존. 16 authored 조각과 기존 thrust production 등록. 스킬 생성기는 기존 physical discipline 저장 계약을 사용(마법 숙련/직업 정책은 미정). 1단계 1대상 기존 규칙 유지; 관통/범위 등 다중 대상 정책은 확정하지 않음.
- 임시 장비 trial_greatsword, trial_bow, trial_wand: 기존 아이템/인벤토리의 실제 장착 모델 및 SVG 아이콘 등록; 개발자 메뉴 '임시 전투 장비 받기'에서 지급, 상인 초기 상품에는 포함하지 않음. 활 왼손, 대검/마법봉/한손검 오른손 단일 장착 권한. 가격·가치 0, 임시 dmg/rate/reach 및 마법 최소 1MP/단계·SP8·B14는 기술 검증용 구현 판단이지 정식 무기/경제/밸런스 정책 승인 아님. 정식 아트 별도 P2. 원본 활의 동적 시위와 실제 장착 임시 모델 간 시각 정합성은 미검증. 별도 마나 주입 숫자 입력 추가.
- ITEM-001의 shared-items.js는 그 작업의 기존 점유를 유지하며 상인 초기 stock에서 provisional 아이템을 제외하는 국소 호환 수정만 적용(기존 공급/거래/예약 계약 변경 없음). NPC 작업의 CURRENT_STATE.md는 기존 점유 유지, 전투 항목만 순차 갱신. 별도 독점 범위 추가 없음.
- PASS: 13개 변경 모듈/테스트 V8 구문 검사, 원본 game.js의 gameplay suffix 일치 확인 후 해당 suffix만 재생성, PWA 200. 실제 원격 코드 기반 V8 ESM/Node assert/fs/URL/structuredClone adapter: lab-action-plan 315(16 authored 조각별 저장→유료 runner→공통 contact adapter→실제 대상 HP/중복 방지 합성 fixture 포함), mana-natures 840, skill-engine 40, skill-library 31, paid-combat 36, 합계 1262 assertion PASS. 브라우저 모션 이벤트·실제 장비/시각·모바일/PWA/전체 CI NOT RUN; 사용자 진척 지시에 따라 별도 TODO로 추적하며 다른 개발을 막지 않는다. 카엘 전투 대상 추가는 이번 범위 아님.


### 최신 CI 회귀 정비 (2026-12-01)
- 기준 main 6694136: [통합 CI 46572041487](https://github.com/jaksim0sec/sernbeld/actions/runs/46572041487) contracts 43/45 PASS, 기존 의상 PARTIAL, check-infra FAIL(임시 3종 catalog ID의 underscore). 별도 Pages success는 gated 배포 PASS가 아님.
- 카탈로그의 ID만 규격에 맞는 item.trial-greatsword/bow/wand로 수정, runtimeItemId에 기존 trial_* ID를 그대로 명시. 저장·등록·게임 코드는 변경하지 않음. 실제 원격 7개 카탈로그 전체 및 infra-contract checkCatalog의 ID/필드 검사에서 RED 3건 → GREEN 0건(V8; 파일 존재 검사는 이전 CI에 의존). 전체 check-infra 재실행은 CI 대기.
- [UI CI 46571803983](https://github.com/jaksim0sec/sernbeld/actions/runs/46571803983)의 .skill-slot.is-selected 실패는 기존 공용 use 심볼 검사와 신규 inline 콘텐츠 glyph 계약 불일치. 공용 조작 버튼 및 빈 슬롯의 기존 엄격한 검사 유지; 선택된 채운 슬롯은 실제 thrust 등록 glyph의 경로, 24 viewBox, 크기, stroke/fill 및 상세창 일치 검사로 분리. 기존 선택 대비/저장/복귀 assertions 보존. 변경 테스트 V8 구문 PASS, 실제 Chromium NOT RUN.
- 여성 바위 wristGap 최신 실브라우저 0.05006666m(기존 0.1092567m 대비 개선, 기준 0.03m 미충족)는 MOVEMENT-002 잔여 범위로 유지. 기술 실행/실기기/오프라인 및 최종 승인 미완료. 기존 임시 장비·미합의 효과 정책 보존.


### 8d2ec32 대상 직접 검증 보강 (2026-12-01)
- 사용자 지정 대상은 공용 조각/임시 장비 통합 커밋 8d2ec32이며 전역 TODO 일괄 종결이 아님. [6694136 실제 Chromium](https://github.com/jaksim0sec/sernbeld/actions/runs/46572041487) gesture-lab-browser PASS, 동일 기능을 보존한 [09cf3cc CI](https://github.com/jaksim0sec/sernbeld/actions/runs/46575387132) gesture-lab-browser 및 world-playability PASS. 실제 검 마나 0/10 focus/erosion AP·피해 14/22.189475/22.189475, 피격 1회. [UI SEED](https://github.com/jaksim0sec/sernbeld/actions/runs/46575387040) PASS. 기존 바위 회귀 FAIL 때문에 후속 전체 browser suite는 실행되지 않음.
- 실제 Kael inventory 4개 무기 유형 × 등록 authored 16조각의 개별 저장·무장/비무장 권한·원본 clip·실제 MP/SP 지출·종료 및 장착 유지·재로드를 기존 custom-skills-browser에 추가. 기존 thrust/저장 검증 유지. 독립 물리 실패 시 해당 브라우저 검증을 별도 실행하도록 기존 workflow에 조건부 단계 추가(전체 실패/배포 차단 조건 불변). V8 테스트 구문 검사 PASS; 새 브라우저 실행은 CI 미확인. 이 검증은 실제 Kael 적 대상 미등록 상태의 시전/장착/저장 검증이며 16종 실제 피격이나 모바일/PWA/시각 승인까지 증명하지 않음. 생산 밸런스, 지원 FX 및 다중 대상 정책 미변경.


### 임시 테스트 월드 블록 조립 UI (2026-12-01)
- 상단 수치 UI만 임시 블록형으로 교체. 장착 연동 단일 블록·원래 수치 및 배분·저장 기술·무기/스킬 장착·참조 재생·J/K/공격 버튼 보존. 직접 조립: 기존 compiler 최대 3개 행동, 등록 조각 선택, 반복/속도/위력/성질/마나 비율, 드래그/↑↓ 순서 변경, 복제/삭제/균등 배분. v2 compiler 및 paid runner 연결, 기존 검증 권한/밸런스/정식 제작 UI 변경 없음. 임시 블록 비저장. PWA 201.
- 이전 672d238 CI contracts 및 실제 16종 inventory/browser PASS; 별도 바위 손목 오류로 전체 CI FAIL. 새 조립 UI 실제 브라우저 회귀 추가(추가/순서/복제/삭제/배분 오류/2조각 실제 자원·clip). 구문 및 bundle suffix 검증 PASS, 신규 브라우저/시각/실기기 NOT RUN. 기존 T4 게이트 보존.


### 임시 조립 조작 흐름 개선 (2026-12-01)
- 기존 장착 연동/직접 조립/저장 기술 및 실제 유료 시전을 유지. 무기·조각 장착 줄을 조립보다 먼저 배치, 시전 모드/버튼/비용과 검증 안내를 스크롤 고정 헤더에 통합. 접어도 실전 시전 및 모드 선택 유지. 새 조합은 현 장착에서 실행 가능한 조각을 초기값으로 사용하고 호환 불가 선택은 막되 기존 조합은 유지. 등록 행동/속도/반복/위력/마력 성질/순서/복제/삭제 및 배분 옵션 보존. 공유 rebalanceShare로 마나 비율 자동 합계 100%; 조립 오류 시 시전 차단. 정식 마법진 및 저장/컴파일/전투 정책 변경 없음. PWA 202.
- V8 변경 JS 구문 및 기존 bundle suffix 일치/재생성 PASS. 기존 브라우저 회귀에 마나 자동 배분, 호환 무기 옵션, 세로/가로 스크롤 시 시전 버튼 접근 검사 추가. 실제 Chromium/실기기/CI 미실행(로컬 GitHub DNS 제한); 기존 T4 검증 및 시각 승인 미완료.

## T4 조합 단계 FX 소유권 격리 (2026-12-01)
- 사용자 제보: 여러 행동 조립 시 비정상 동작, 동시 시전 여부 불명. compiler는 순차 timestamps를 사용. 재현 영상/정확한 조합은 미확인.
- 기존 persistent weapon FX가 무마력 단계에서 전체 scene child를 숨기고 이전 callback이 다음 단계의 quality/query/hitstop/weapon shader를 공유하는 경로 확인. `gesture-props.js`에 단계별 owner와 지연 FX context 복원, 무마력 단계의 자체 FX만 숨김, 이전 단계 local shader/hitstop 차단, 기존 world tail/물리 화살 유지. 컴파일·자원 지불·조립 UI·모션 원본은 유지. PWA 203.
- 검증: 변경된 실제 addFx/updateFx/hitStop 함수 추출 V8 fixture PASS (이전 FX와 지연 자식 유지, neutral mesh 비표시/화살 유지, 단계별 query/palette/floor/quality, 이전 hitstop 차단과 현재 hitstop 유지). 모듈/브라우저 테스트/SW 구문 검사 PASS. 새 bow.rain → zero-mana bow.shot → bow.pierce 실제 composer regression 추가. Chromium/CI/실기기 NOT RUN; 로컬 GitHub DNS 불가. 증상 전체 해소 여부 및 시각 품질 미판정, T4 최종 게이트 유지.


## T5 실전 전투 테스트 월드

- 기준 main `7b55c0f`. 개발자 모션 테스트 월드에서 녹슨 파수꾼(추격 및 지반 파쇄)과 잔뢰술사(거리 유지형 잔뢰 낙인)를 등록. 전용 스킬 ID와 기존 대검·마법봉 조각, 원본 모션·이펙트를 연결한다. 공용 resolver의 팀·지역·벽 판정과 paid runner의 자원 지불을 통과해야 피해가 발생한다.
- 단일 대상 조각의 제한을 유지하고 휩쓸기·회전·광역·관통의 무효화 원인이었던 유료 단계 일괄 1대상 제한을 분리했다. 단계마다 대상당 한 번만 처리하며 광역은 동일 AP를 대상별 방어·HP로 계산한다. 마나는 단계 비용에서 한 번 지불한다. 차폐와 거리·시야각을 통과한 대상만 약하게 보조 조준하며 착점·투사체 방향은 생성 시 고정한다. 화살비는 실제 범위 1회, 낙하 화살은 해당 범위를 표현한다. 마나를 부여한 대지 강타는 폭발 반경에서 판정한다.
- 플레이어·두 상대·연습 인형의 적중 이벤트를 등록된 방향별 피격 모션에 연결. 날아감 및 즉사 판정 시 충돌을 거쳐 밀려나고, 최종 HP 0은 사망 자세에서 멈춘다. 모션랩 플레이어와 상대는 재시작으로 회복한다. 카엘의 리스폰 정책에서는 착지 뒤 기존 복귀 흐름을 사용한다. 기절은 독립 효과 정책으로 유지한다.
- 실전 전투 시작/재시작, HP·MP·SP, 상대 시전·승패를 메인 전투 패널에 연결. 기존 3블록 제작 및 SP·MP 소비 경로를 재사용하고 랩 전용 조합을 브라우저에 별도 저장한다. 상대 프로필, 수치·마나 재생 및 조준 보조 범위는 테스트용이다.
- 직접 PASS: Node 빌드·코어 및 유료 단계/마나/HP·조준·차폐·관통, 실제 Chromium의 모션랩 전투·두 대상 폭발·방향별 반응·두 상대 시전·승패·리로드·저장 격리, 기존 모션랩 전체 회귀 및 카엘의 16조각 시전·자원·저장, Chromium PWA 오프라인 회귀. 물리 실기기 조작감, 정식 밸런스 및 배포 확인은 별도.

### T5 조합 전개와 내 스킬 조작 개선

- 기준 main `1d6ee20`. 실브라우저에서 유료 조합의 첫 단계 중 일반 피격을 주면 HP가 10 줄고 남은 단계 전체가 조용히 취소되는 현상을 재현했다. 일반 피격은 짧은 반응을 합성하고 조합을 이어 간다. 강한 피격과 날아감·사망은 시전을 중단하며 모션랩에서 이유를 표시한다. 클립 완료는 해당 단계의 시간만 한 번 기록하고 다음 단계의 실행은 다음 프레임으로 넘긴다.
- 모션랩에서 이름·행동 순서·마나 배분을 편집하고, 실제 자원으로 조합을 시험하거나 저장과 동시에 장착한다. 키보드·모바일 공격 입력에 현재 장착 기술을 연결한다. 구버전 랩 조합은 기존 저장 키로 복구하고 필요한 무기를 장착하는 버튼을 제공한다. 한 무기로 성립할 수 없는 행동 조합은 저장을 차단한다.
- 직접 검증 기준은 경피격 중 베기→찌르기→역베기 2회와 단계별 마나 3/0/2/1, 강피격 중단, 서로 다른 무기 조합 오류, 모바일 세로·가로 조작, 2행동 이름 저장·리로드·키보드 시전이다. 테스트 월드와 카엘의 기존 스킬 브라우저 회귀 및 빌드·코어 검사도 실행했다. 모바일 실기기는 미검증.

### T5 추격·방향 전환·집단 공격·낙착

- 기준 main `9117d51`. 모션랩 전투 진입 사각형을 맵에 표시하고, 기존보다 넓은 추격 범위와 2.5m 이탈 여유·0.8초 유지 시간을 적용했다. 시야와 이동 충돌을 별도로 검사한다. 이탈하면 원위치로 걸어가며, 시야가 막히거나 다른 개체가 앞을 막으면 방향을 틀어 접근한다.
- 전투/비전투 대기에 기존 보행, 제자리 돌기 및 시선 애니메이션을 계속 적용한다. 탐색 방향에서 전신으로 돌아가기까지 각속도를 제한하고, 대기 중에는 간격을 유지하며 측면으로 돈다.
- 적 그룹은 공격권 1개와 공격 사이 .45초 여유를 공유한다. 거리·시야·자원·상태가 맞는 적에게 순환 배정하고, 시전 종료, 피격 취소, 사망 또는 2.4초 접근 제한에 따라 반환한다. 공격이 없는 적은 추격·견제를 계속한다. [Reckoning 공격권 설계 사례](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf)
- 플레이어와 적의 날아감·사망에 누운 상태의 관절 한계 내 자세, 실제 지면 접촉 보정, 착지 확인 이후의 고정 자세를 적용했다. 공중 사망의 경우 물리 착지까지 대기한다. 시각 자세 및 캡처는 뼈와 스킨에 적용하며, 이동 충돌은 기존 권한을 유지한다.
- Node에서 10개체 순환·동시 공격 상한·이탈 및 공격권 회수, Chromium에서 구 경계 바깥 추격·회전 상한·대기 관절 움직임·복귀와 재진입·실제 적 2인 교대·플레이어 공중 착지·남녀 적의 전신 메시 높이 및 고정 자세를 확인했다. 조작감과 실제 기기의 밀집 성능은 미검증이다.

### T5 전투 중 점프·시전 중 이동·취소 마나

- 전체 비용을 시작 시 확보하고, 실제 발사·타격·범위 발동을 한 단계의 마나 사용 시점으로 기록한다. 취소하면 미발동 단계의 마나를 반환한다. 이미 발사한 투사체와 설치된 범위 효과는 유지하며 사용한 MP와 이미 지불한 SP는 유지한다.
- 점프 중 시작 및 시전 중 점프를 허용한다. 등반·수영·미끄러짐 상태의 기존 제약은 유지한다. 모션랩과 카엘에서 시전 중 이동 목표 속도에 0.8을 곱한다. 조준·회전·점프 높이와 스킬 자체의 이동은 별도로 유지한다.
- 모션랩 브라우저에서 발동 전 취소, 첫 발사 뒤 중단, 피격 시 MP 반환, 공중 시전 및 점프 중 연계, 시전·평시 이동량 비교를 검증한다. 카엘의 제작 기술 및 공용 전투/자원 회귀도 확인한다.

### T5 전투 조작 연속성·시전 표시·모션랩 성능

- 모바일 드래그 각도는 한 프레임 상한을 넘은 값을 이후 프레임에 적용하며, 포커스를 잃으면 터치·키·버튼 큐를 함께 비운다. 플레이어 시전 이동 감속은 완만히 적용하고, 적은 추격·선회 방향 및 스킬 앞뒤 포즈를 블렌딩한다.
- 유료 행동의 이름과 진행 바, 발동 전 예상 근접 부채꼴·투사체 선·범위 원을 추가했다. 입력을 거부하면 현재 자세·자원 오류를 화면에 표시한다. 범위 표시는 [FFXIV 지면 지정 안내](https://na.finalfantasyxiv.com/uiguide/battle/battle-target/groundtarget_about.html)의 원칙을 참고했다.
- 모션랩에서 상대 캐릭터 LOD, 렌더 픽셀 상한, 그림자 재생성 주기 및 편집기 상태 계산을 조정했다. Chromium SwiftShader, 390×844/DPR 2, 동일 전투 스크립트에서 최대 삼각형 약 398k→206k, 프레임 처리 p95 약 15.3→12.4ms. 모바일 실기기 성능과 카엘 전역 성능은 별도다. Chromium 전투 회귀 및 빌드·코어 30/30 통과.

### T5 플레이어 시전과 복귀 동작

- 진행 바, 단계·적 기술 시전 이름 및 월드 궤도 표시를 제거했다. 발동 이펙트와 자원·거부·중단·결과 안내는 유지한다.
- 모션랩과 카엘에서 기존 80% 이동 감속을 시전 및 복귀 구간의 수평 조작 잠금으로 바꿨다. 키보드 회전 및 이동 카메라 추종을 쉬는 동안 수동 시점, 점프·낙하 물리와 충돌을 사용하는 스킬 자체 이동은 계속된다. 동작이 끝나면 누르고 있던 입력으로 이어서 움직인다.
- 플레이어의 일반·강피격은 HP와 적중 효과에 반영하고, 시전 도중 경직·밀림·카메라 흔들림으로 자세를 덮지 않는다. 공용 피해 분류에서 날아감(최대 HP의 35% 이상)과 사망은 시전을 끊으며 미발동 MP를 반환한다. 적은 기존 경직 판정을 사용한다.
- Chromium에서 이동 중 시전 시작, 전진·회전 키 홀드, 복귀 직후 재이동, 시점과 점프, 두 피격 단계에서 연계 유지, 날아감과 남은 MP 반환 및 시전 표시 제거를 확인했다. 카엘 스킬 16종, 모션랩과 빌드·코어 30/30도 통과했다. 모바일 실기기 조작감은 미검증이다.

## T6 읽히는 실전 전투

- 기준 main `5984fcb`. 1:1 실제 입력에서 낙뢰의 기존 문양 지름은 실제 피해 지름보다 작았고, 착점 중앙에서 평시 이동으로 빠져나갈 시간이 부족했다. 일반·강피격 중 연계 및 기존 시전 UI 제거는 T5 정책을 유지한다.
- 낙뢰는 고정한 지면 좌표와 반경을 예고·판정에 같이 쓴다. 지반 파쇄는 칼을 들어 올리는 동작과 무기 마력을 우선 사용한다. 두 광역기의 준비 구간만 원본 준비 시간에 범위를 벗어나는 데 필요한 이동 시간을 더한다. 활성 구간과 복귀 구간의 길이는 원본을 따른다. 기존 공격권은 위험 구간이 끝나면 반환되고 적은 자기 복귀 동작을 이어 간다. 다른 적은 플레이어 복귀 때 기존 거리 선택과 추격을 활용한다.
- 시전 입력에서 방향을 확보하고 조준 보조를 적용한 방향을 포즈·사거리 판정·스킬 자체 이동에서 공유한다. 적이나 카메라를 추적해 이미 결정된 타격 방향을 갱신하지 않는다. 모션랩 실전의 3인칭은 충돌을 검사하는 기존 카메라로 어깨 너머 여백을 확보한다. 시야 밖 준비 소리는 적의 범위와 카메라 방향을 사용한다.
- 전투의 전체 화면 섬광·이펙트 기원 멈춤을 제거하고, 동적 조명과 먼지·잔해·지면 장식의 수명과 점유를 줄였다. 실제로 방어 판정이 들어오면 적중과 다른 접촉 효과를 표시한다. 작업대의 자원·무기·자세 오류와 모션랩의 피격 중단·미사용 MP 반환을 기존 안내에 표시한다.
- 화살비는 떨어지는 화살의 경로 시간으로 발사 시각을 계산해서 기존 단일 범위 적중 시점에 도착하도록 했다. 모션랩도 카엘의 기존 적응형 해상도를 공유하여 느린 프레임이 이어질 때 화면 해상도만 낮춘다.
- 직접 검증: 실제 Chromium 키 입력으로 1:1에서 지반 파쇄와 낙뢰를 피했으며, 낙뢰 복귀 중 마력탄을 적중시키고 1인칭으로 전환했다. 390×844 모바일 에뮬레이션에서 터치 이동·연속 시전과 2인 교전, 위험 행동 최대 1개, 안정적인 장면 실행을 확인했다. 빌드·코어·월드 35/35, 조합/낙뢰 반경·회피 회귀, 카엘 실제 인벤토리 스킬 16종, 오프라인 회귀도 통과했다.
- 남은 조건: 모바일 실기기의 터치 응답 및 장기전 프레임, 시야 밖 소리의 체감, 시야 전환·대상 변경의 장기 검증, 기존 데이터에 정식 효과 정책이 연결되지 않은 방어·회복·버프/디버프의 실전 확인. Chromium 소프트웨어 렌더링에서도 긴 프레임이 관측됐으므로 성능 종결로 보지 않는다.

### T6 조합 방향과 복귀 시간

- 매 행동의 발동 방향을 고정한다. 새 시점이나 회전 입력은 후속 행동부터 적용한다. 입력이 없으면 자동 조준을 재탐색하지 않고 직전 방향을 이어 간다. 1인칭 팔과 3인칭 몸통은 방향이 바뀔 때 회전을 연결한다.
- 플레이어 클립의 최종 `Recover` 단계만 두 배 속도로 재생하고 조합 블록 사이에 붙던 0.12초를 제거한다. 기존 발동·제자리 판정·착지·화살비 단계와 이미 발사한 효과는 유지한다. 조합 타이밍 계산과 실제 모션에 같은 길이를 쓴다.
- Chromium 고정 60Hz 입력 재현에서 조합 각 단계의 판정 방향이 고정되고, 카메라와 키보드 회전이 각각 다음 단계에 반영되며, 입력이 없으면 직전 방향을 유지했다. 베기와 역베기 사이 간격은 33프레임, 역베기 반복은 32프레임이었다. 모션랩 실전 및 카엘 16종 스킬과 빌드·코어 30/30 통과. 모바일 실기기 조작감은 미검증이다.

### T6 복귀 재생 품질 조정

- 기준 main `c80b1f3`. 모바일 PWA에서 스킬 동작의 자연스러움 저하가 보고됐다. 기존 2배 복귀 재생은 0.18초 종료 블렌딩을 기본 배속 기준 0.09초로 압축했다. 복귀 속도를 1.25배로 완화하고 종료 블렌딩을 실제 0.18초 기준(복귀 길이 이내)으로 유지한다. 조합 사이 별도 대기는 부활시키지 않고, 발동·적중·원본 키프레임과 조준 정책 및 적 모션은 유지한다.
- 검증: 원본 18개 전투 클립의 복귀 타이밍과 계획 시간, 0.75/1/1.25 스킬 속도 및 60/30/20Hz·120ms 스텝에 대한 격리 검증을 실행했다. 실제 브라우저/CI 및 모바일 PWA 실기기 조작감·배포 확인은 미검증이다.

### T6 3인칭 카메라 기준 높이 조정 (2026-12-01)

- 사용자 요청에 따라 초기 및 자동 추적의 공용 3인칭 카메라 기준점과 충돌 검사 시작점을 1.23m에서 1.43m로 조정했다. 20cm는 소폭 조정이라는 요청에 따른 구현 판단이다. 기존 수동 pitch/yaw, 조준, 어깨 오프셋, 붐 길이·압축·복귀 및 1인칭 경로는 변경하지 않았다. 등반도 공용 높이를 사용하며 기존 전용 오프셋·안전 궤도 탐색을 유지한다. PWA 214.
- 검증: 실제 카메라 함수 추출 V8 회귀에서 기존 초기/벽/복귀/급경사·종횡비, 등반 대체 궤도 및 hysteresis, 신규 초기·자동 추적·어깨·높이 보정·충돌 pivot 검사 PASS. 기존 값에서 신규 회귀 RED 확인. native Node 전체 테스트, Chromium, 모바일 실기기 화면 및 배포는 NOT RUN. 실제 전투 가독성 및 등반 시각 검증은 기존 게이트 유지.

### T6 3인칭 참조 구도 수정 (2026-12-01)
- 사용자 제공 1번(현재)과 2번(목표)에서 머리 위치는 거의 같고 발·지면 경계가 위로 올라가는 구도를 확인했다. 앞선 높이만 조정한 구현은 불충분했다. 기존 1.43m pivot과 3.1m boom을 유지하고 평시·실전 초기화 및 카엘 보행 기본 pitch를 -0.30rad(약 17.2° 하향, 모션랩 이전 -0.10rad 대비 약 11.5° 추가)로 통일했다. 시점 전환은 실제 player.pitch에 상대 오프셋을 적용하며 조준과 수동 회전·자동 yaw 추적은 같은 상태를 공유한다. 1인칭 진입 기본·비행/명시 지정 pitch 보존. PWA 215.
- 검증: 실제 solver V8의 기존 붐·충돌·등반 회귀, 신규 초기·전환·portrait projection 및 기존 이동 자동 yaw 테스트 PASS. 기존 source concat 일치 확인 후 동일 방식 game.js 재생성. 스크린샷 기반 각도 추정이며 실제 Chromium/모바일 화면 일치·배포 NOT RUN. 기존 시각 검증 유지.

## T7 Frame consistency and shared combat execution

- Status: PARTIAL. The recovered frame pipeline passed parity and frame-order checks. Reopened the rendered rotation criteria after the user reproduced snaps on main. See the T7–T8 correction below.
- Plan: [Combat Continuity & Frame Pipeline Integration](../../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md#t7-frame-consistency-and-shared-combat-execution).
- Goal: resolve same-frame look, movement, knockback/root-motion, pose, final camera and camera-dependent updates; consolidate equivalent world/lab combat execution without duplicating resource receipts, stage completion, refunds or contact authority.
- Acceptance: actual frame-stage traces and equivalent-input combat outputs agree; final position and camera are synchronized; no double advancement; existing heading semantics are preserved. Confirm heading prerequisite against the refreshed main before editing; do not blindly reapply.
- Direct verification: relevant player-physics, paid-combat-runtime, gesture-lab-browser, custom-skills-browser and lab-encounter-browser regressions plus new same-frame and parity assertions.

## T8 Animation and action continuity

- Status: PARTIAL. Reopened action boundaries and contact alignment. The presentation correction below adds rendered-root regressions and leaves visual approval open.
- Plan: [T8](../../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md#t8-animation-and-action-continuity).
- Goal: remove unintended neutral-pose resets and preserve pose, weapon and action continuity between authored attacks and transitions to movement/reaction; restore appropriate control at eligible phase boundaries without altering committed contacts or refund rules.
- Acceptance: continuous measured pose handoffs and predictable re-aiming; no duplicate or reset under rapid input; authored timing and foot-plant contracts preserved.
- Direct verification: chained-skill and transition regressions at variable frame rates, pose/weapon traces, actual authored skill browser replay.

### T7–T8 Rendered rotation and contact alignment

Baseline `510eb96`. The former combat yaw expression applied a fraction of the entire residual once per frame. In the lab at 60 Hz, a 180° attack request rotated the root 44.41° on its first frame. Re-aiming at each new action repeated the same step. Ordinary and strong hit reactions copied impact-time simulation yaw into the actor after its pose and root had already been resolved. The same replay showed a 167.26° jump at the ordinary hit boundary. Launch used a second, independent turn toward the source. When the reaction cleared, locomotion resumed from the hidden `bodyYaw` that had continued to advance behind it. Changing view also reset that accumulator; first-person head sampling temporarily wrote aim yaw to the same root before writing the camera-facing weapon orientation.

| Value | Writers and consumers |
| --- | --- |
| `player.heading`, `player.facingYaw`, `player.moveHeading` | Player teleport, movement, traversal and `faceToward()` own simulation heading and keyboard facing. Physics derives movement heading from horizontal velocity. The avatar reads the applicable heading or movement direction. Retargeting and stance IK read the chosen transform without feeding it back to the Player. |
| `player.yaw` | Look input, first-person steering, camera follow, traversal and view/spawn entry supply the camera yaw. The camera rig consumes it. Aim snapshots it at commitment or a fresh input boundary. |
| `combat.swing.aimYaw`, `gestureLab.castYaw` | Legacy combat windup and the authored action adapter commit one world direction. The resolver owns the melee cone, thrust segment and release or area policy. The avatar, authored displacement, weapon and effects use that commitment. Later stage input can choose a new commitment. |
| `bodyYaw`, `actor.group.quaternion`, `actor.group.rotation` | The player avatar runtime owns rendered yaw and velocity and writes the walking root once. First-person eye sampling projects the skeleton into a temporary aim frame without modifying the actor. Traversal owns its contact pose and seeds the following turn with the rendered exit transform. Actor replacement and teleport are cuts. The lab training target and opponents write their own roots before posing, and `poseCombatReaction()` only poses the skeleton. |
| Authored pelvis and stance | `gesture-retarget.js` applies source yaw and pelvis pitch/roll to the local pelvis. `combat-stance.js` positions the local pelvis and solves planted feet in world space. Local capture and blend carry joints across actions. The separate rendered turn state carries the root, keeping intentional local coil and spin in the animation. |

The turn solver integrates acceleration, cruise and braking along a committed short arc. Locomotion has a 360°/s limit and 2,880°/s² acceleration, with headroom above the 2.4 rad/s keyboard turn. Combat uses 540°/s and 4,320°/s², so a stationary half-turn takes about 458 ms. A stalled frame advances at most 50 ms of turning, which caps yaw at 27° per rendered step. A new target inherits angular velocity and brakes before reversing. Hit reactions start from the rendered angle and carry their result through recovery. The default 1.25× authored recovery and the same-frame camera pipeline stay in use.

An action begins anticipation immediately. Its authored clock stretches only the needed part of the windup when the turn budget exceeds the original window. Root-moving clips use the end of the first authored phase as their alignment deadline, ahead of the main travel. Later animation and effects retain their keyed timing. A legacy swing likewise expands its windup only if needed. Paid thrust reserves and commits its existing receipt, delays an unaligned segment until the turn is ready, and retains the immediate segment when already aligned. A delayed thrust still returns unspent MP when interrupted before release. The existing gesture and effect formats are unchanged. PWA cache 220 includes the turn module.

Direct verification is in [combat rotation Chromium replay](../../../tests/combat-rotation-browser.mjs) and [paid combat runtime](../../../tests/paid-combat-runtime.mjs). The live replay observes the final world root quaternion and write count, camera, local pose via world-space pelvis/torso/weapon quaternions, contact direction, authority, phase and input at 20/30/60/120 Hz. It includes long frames, alternating aim, held movement, hit directions, ±π, view transitions and walls in the lab and Kael. A registered disposable opponent supplies the aim/defeat case. The pass gates use the turn policy for root speed/acceleration, authored startup envelopes for torso and weapon, and one degree at committed melee contact. The staged sample excludes the intentionally fast blade during the active cut from the boundary threshold.

Chromium verified 34 angle/rate/wall scenarios and two mixed-action target-loss replays on the correction. The same test failed on the baseline rotation, extra root writes, action boundaries and melee alignment. Across 20,366 rendered-state samples, the largest quaternion step was 27.00° including stalls. The matched 60 Hz half-turn opened at 0.60° and its ordinary hit peaked at 6.00°, compared with 44.41° and 167.26° on the baseline. The largest authored melee heading error dropped from 24.14° to below the 1° gate. Lab encounter, Kael inventory (all 16 authored actions), PWA offline restart, the turn/paid-runtime contracts and the 35 build/core/world checks passed.

The earlier world boulder wrist-gap fixture and motion-lab incompatible-option assertion failed on both the untouched baseline and the correction. Those failures are tracked separately from presentation rotation. Review the paired Chromium recordings for visual acceptability of the turn, anticipation and view changes, and verify real-device touch feel before closing the visual gate.

## T9 Combat interaction and spatial consistency

- Status: PARTIAL. Recovered implementation covers melee reachability, spacing and committed release on disengagement. Chromium encounter replay passed pursuit, wall rejection, melee/ranged ledge handling, disengagement and victory.
- Plan: [T9](../../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md#t9-combat-interaction-and-spatial-consistency).
- Goal: synchronize visible contact, damage and reaction; improve existing pursuit, engagement spacing and obstacle/elevation handling; prevent unintended tracking of defeated targets.
- Acceptance: readable contact causality, appropriate spacing and clean disengagement in single/multiple enemy scenarios while preserving committed actions, world effects and resource contracts.
- Direct verification: combat resolver/encounter regressions and browser scenarios around walls and height changes.

### T9 hit-validation follow-up

- Reproduced a projectile missing between the sampled spheres on a standing body and an area attack rejecting an elevated body with a valid vertical overlap. Contact uses a swept segment against the continuous capsule and an area cylinder against the capsule slice. Directional attacks preserve their authored bearing test. The world ray checks the contact point.
- A combat capability may provide `hurtboxes()` returning world-space upright capsules as `{x,y,z,radius,height}`, where `y` is the base and radius is capped at half the full height. Combat falls back to `body()` when the provider is absent. Multiple volumes share the target's existing stage deduplication, and movement and aim can still use `body()` independently.
- During an active lab opponent reaction, equal or weaker hits still apply HP loss and let the current reaction advance. A stronger hit or defeat can replace it.
- Verification: the resolver regression covers vertical overlap, compound and rig-free contacts, three simultaneous targets, per-stage deduplication, walls and entity-to-entity damage. Chromium motion-lab encounter passed at default and low graphics, including repeat damage at 30 FPS (48 to 38 HP while the knockdown continued) and lethal override. The same fixture on `0de21392` reset the knockdown. Lab and Kael contact replays passed at 20/30/60/120 FPS. The local build/core/world check passed 37 of 38 checks. The stale garment bindings check also failed on untouched `0de21392`.
- Pending checklist coverage includes pose-driven bounds for live actors, complete authored impact and periodic-hit policies, and developer volume overlays. The existing STAT-001 final gates still apply.

## T10 Camera stability and combat readability

- Status: PARTIAL. Recovered implementation covers third-person dip, boom recovery and hazard cue timing. Camera-comfort and same-frame dip passed. Chromium confirmed camera clearance during near-wall knockback in both views and the lightning warning progression. Physical-device feel remains open.
- Plan: [T10](../../superpowers/plans/2026-12-01-combat-continuity-frame-pipeline.md#t10-camera-stability-and-combat-readability).
- Goal: collision-safe third-person hit/landing dip, stable boom response and readable anticipation/active/impact/lingering effects without changing established camera composition or effect identity.
- Acceptance: camera-comfort and actual encounter replay in both views; final camera collision safety, same-frame response and distinguishable danger timing.
- Direct verification: camera-comfort, mobile-regression and targeted combat browser recordings.

### T7–T10 integrated gate and continuity

- User-requested follow-up L work based on recording 16269.mp4 and the supplied frame-pipeline proposal. Four independently meaningful implementation stages, appended without renumbering existing T1–T6. The detailed English plan is authoritative for preservation, exclusions, exact scenarios and regression requirements.
- Baseline 19c4928 lacks the heading prerequisite. The recovered tree contains its main simulation ownership and pose write-back removal, plus changes to keyboard yaw initialization and third-person locomotion heading selection. Compare these differences with the supplied heading-unification patch before integrating. The r180 skeleton-cache fix remains in the baseline.
- Checkpoint fixes preserve first-stage aim at cast input and keep equipped paid casts locked before the first pose and across stage boundaries.
- Node build/core/world 35/35 PASS on the checkpoint. Chromium lab encounter and gesture lab PASS, including frame order, one displacement per frame, same-frame knockback and camera follow, held movement, aim lock, re-aim, refunds and the chain at 20/30/60/120 Hz with a 94 ms frame. The earlier 20 Hz pose-gap failure did not recur in the resumed runs. Custom skills and world-playability Chromium passed before the final equipped-cast lock fix. Emulated mobile reproduced the baseline PARTIAL for touch close immediately after map drag in both orientations.
- This is a local continuation checkpoint. Resume with heading alignment and targeted T9–T10 scenarios. Final integration, main/CI/deployment, visual approval and physical-device verification remain open. Previous T1–T6 evidence, pending Kael content, support FX decisions and existing ownership remain intact.

### T7–T10 heading and terrain follow-up

- Main checkpoint [4b9d418](https://github.com/jaksim0sec/sernbeld/commit/4b9d4184ebbd19885c9ad3f07347768ded39fb17) has the same Git tree as local recovery commit 1b5d2a6. Matched the supplied heading patch's presentation selection and finite steering guard, restored its reaction fallback, and applied its original player-physics regression. Retained the recovered keyboard fallback to simulation heading when orbit and actor angles differ.
- Player physics, camera comfort, paid combat parity, generated bundle comparison and infra checks passed. In Chromium the player remained at least .348 m outside the wall face during knockback. Camera distance from the wall stayed at or above .089 m in third person and .408 m in first person. The melee enemy rejected targets through a wall and on the .85 m ledge, while the ranged enemy retained the ledge sightline. The lightning warning brightened within its fixed footprint and cleared before recovery. Existing encounter, re-aim, resource and ordinary world skill replays passed.
- Emulated mobile retained the pre-existing map drag/touch-close PARTIAL. Real-device combat feel, visual approval, final CI/deployment and any remaining final matrix checks are open. PWA cache version 219.


### Armed traversal camera and mobile controls follow-up

- Camera recovery from the collision fallback jumped directly from the eye to the minimum third-person boom. The mantle exit also changed the eye-height compensation and could add the encounter shoulder offset only after the handoff ended. The camera now eases the checked return from the eye, fades the shoulder offset through the handoff, and blends the first-person height compensation back in. The authored motions, gesture data and traversal poses are preserved.
- Mobile sprint uses the initiating pointer until release or cancellation. Gameplay buttons disable native touch gestures to keep move, look and action pointers independent. The floating stick uses a 5 px dead zone and full input at 44 px. Touch walking keeps a camera-relative command under manual orbit control. Keyboard steering and Shift sprint retain their bindings.
- Chromium reproduced a 1.073 m first-frame boom jump on `bac5cc2`. The same fallback recovery measured 0.111 m after the correction. The armed mantle stayed within 0.020 m/frame after exit in both views. A five-finger sequence verified move, look, sprint, jump and attack together, including individual sprint release and cancellation. Physical-device feel remains open. PWA cache 221.

### T10 third-person skill camera follow-up

- Shared world/lab frame pipeline now recenters only toward a committed skill yaw at an orbit gap of at least 120 degrees; the yaw step is capped at 2.8 rad/s and at 50 ms per frame, with a 20-degree composition margin. Manual look, held look pointer and keyboard turn cancel automatic movement for the current action. No follow in first-person, traversal, swimming, sliding, downed, reaction-locked or modal/editor states. Cast commitment, motion data and pitch input remain unchanged.
- Default third-person downward pitch is -0.40 rad (approximately 23 degrees), a provisional framing adjustment in response to the reported lost overhead view; the existing pivot and boom remain unchanged. Steep overhead recovery also recognizes vertical clearance outside the avatar.
- Direct V8 extracted-controller and camera-math checks PASS. Full Node/Chromium, actual visual framing, deployment and device feel NOT RUN; prior gates remain open. PWA 222.

### T10 visible skill rotation correction

- The prior threshold compared camera-initialized aim against the camera, missing authored rotations on the pelvis. Sample the completed blended world-space pelvis heading, converted to orbit yaw, and follow only the same action's sample on the next frame; fall back to committed aim on entry. Keep the existing 120-degree trigger, 20-degree margin and rate cap. Unwrap the observed heading across the angular seam while following. No traversal or manual-look follow; move and action pointers remain independent.
- Accumulate only combat-orbit yaw separately so automatic movement cannot masquerade as manual combo re-aim. Preserve authored motion, contact geometry, pitch, and input bindings.
- Direct V8 controller, actual frame-function fixtures, quaternion projection and aim checks plus exact source concatenation comparison PASS. Full Node/Chromium, actual on-device feel, final CI/deployment NOT RUN here. PWA 223.


## Encounter-pressure follow-up (2026-12-03)
- User reports passive walking defeats the threat of even high-power, large enemy groups. Baseline edb453b02dca3d6290ea3cf6d7dc27ec920a4bb1: single owner, .45s group recovery, 1.85/1.4 m/s opponent movement versus 2.6 m/s player walk; hostile ground cue adds enough time for a walking player to clear the radius.
- Bounded approach reservations and individually staggered cast starts (easy/normal/hard 1/2/3 slots, .45/.45/.36s start separation). Preserve round-robin opportunity, lease expiry, leash, cast lock, resource receipt, collision, cue-to-impact geometry and authored poses. Pursuit speed changes only during pursuit; easy preserves original pace, normal/hard 3.35/4.05 m/s melee and 90% thereof ranged. Ground lead retains authored timing with difficulty-specific escape reference speed 2.6/5.4/6.3 m/s, below player sprint 7.5 m/s. Values are provisional, not user-approved balance.
- Existing two skill identities unchanged; broader action variety and mobile combat feel remain open. Scheduler regression PASS in isolated V8 (3600 frames); updated browser regression checks easy cue consistency and normal walk versus sprint; real Chromium, full CI, deployment and device NOT RUN in connector environment. Source/bundle suffix checked against baseline; PWA 241.

## Formal equipment and neutral basic attacks (2026-12-03)
- Retired runtime trial_greatsword, trial_bow, trial_wand and their active catalog registrations; legacy saves migrate to approved training equipment with instance/slot/ownership retained, base stats and grade normalized. Lab inventory now uses the same formal definitions, presentation and actual equipped damage/reach. No new art or unsupported spear fragment introduced.
- Neutral basic actions: sword.slash, greatsword.gsweep, bow.shot, wand.bolt; 0 MP, existing resource runner; wand retains a neutral projectile and paid casts retain their previous velocity. Legacy thrust remains only for compatibility and is excluded from new UI choices; unsupported weapon groups retain the existing fallback. Full removal of legacy paths and unsupported groups require follow-up.
- Direct isolated V8 checks: shared-item migration, equipped instance preservation, all four fragment mappings and changed module parsing PASS. Initial UI CI failed because the retired thrust tile was still expected; changed regression fixtures to registered equipment and slash. Actual browser render, final CI/deployment and device NOT RUN locally. PWA 255.

## Apprentice sword retirement and basic attack recheck (2026-12-04)
- Remove remaining apprentice sword definition and replace starter grant/equip and carry reference with approved training_sword. Migrate legacy and canonical saves before ledger initialization, preserving instance ID/slot/ownership and normalizing stats/grade; persist changed saves. Test fixtures use formal equipment.
- Four registered preferred-hand configurations use the same authored zero-mana basic route and actual equipment stats; added exact Combat fixture coverage for melee and projectile contacts in lab/world, plus legacy/canonical migration regression. Browser/device and full CI remain separate gates; dual-wield/nonpreferred-hand authored motion is not expanded here.

- Direct V8 execution of `tests/shared-items.mjs` and `tests/skill-cycle.mjs` with repository modules and minimal Node assertion/file adapters: PASS, including retired sword migration and all four formal equipment attacks against a registered target in both world and lab fixtures (0 MP, neutral nature, damage, melee/segment contact). Exact five-part source concatenation equals remote game.js; main 0025ee6. This is controlled-clock combat logic, not Chromium or rendered motion verification. CI run 47137272752 not yet confirmed.

## T7–T10 Combat integration and runtime quality (2026-12-04)

Reopened the existing locomotion, attack-boundary, encounter, hit/feedback and camera criteria from baseline `e8ff89e`. The lab and current world use the same combat locomotion, reaction and authored contact paths.

| Authority | Runtime path |
| --- | --- |
| Input and intent | Input consumes pointer and keyboard events. Player look updates the orbit first. Movement intent and committed action yaw are separate. |
| Player displacement | Player advances at 60 Hz. Combat glide, authored root translation and reaction shove use swept collision and update the same interpolation anchors. |
| Rotation and pose | Character runtime owns rendered root yaw under the selected locomotion, attack, reaction or traversal state. The authored pose blends over stance and gait. Camera rig and orbit assist own the view. |
| Opponent engagement | Encounter owns attack reservations. Each combatant steers its own root, retains a committed bearing for the action and applies its own reaction pose. The practice dummy has a separate training lifecycle. |
| Resources, damage and presentation | Combat and the receipt-backed runner reserve resources. Effects call stage release and query the resolver. The resolver validates contact, applies HP once and emits impact/reaction events. HUD reads the resulting combat and cycle state. |

- Dodge and slash previously ran together in Chromium at 17.38 m/s lateral speed. An active dodge now owns horizontal movement. Casts admit follow-up input during final recovery and clear a buffered basic attack on combat suspension, reset or stale equipment/teleport. Lab and world share the same reaction-locked locomotion. Target assist and authored root translation use one swept displacement and credit the clip's authored forward step.
- A follow-up light hit previously changed a player knockdown at age 0.167 s into a fresh hit reaction. HP still drops on every accepted impact. Equal or weaker hits preserve the ongoing pose and shove, and defeat can replace either. Multi-enemy pursuit caps its step at the desired gap and reuses nearby collision candidates across detour attempts. Enemy aim commits to the encounter target ID.
- Single-target arcs now prioritize the first reachable contacted body by surface distance. Damage in an authored melee phase waits for the source strike marker. Slash, backhand, cleave and sweep previously caused damage at 0.159, 0.149, 0.500 and 0.333 s against their 0.20, 0.18, 0.58 and 0.42 s source markers. Effects integrate from their event time inside a long frame. An arrow and delayed rain/bloom retain their release receipts and world coordinates when equipment changes. Old FX dispose after their tails or on teleport.
- Combat camera skips hostile searches outside its existing engagement memory. Hit health reads use the resource authority directly and combat effects skip unused prop-hand samples. The workbench refreshes the existing HUD after presentation/contact so it reflects the current resource and action state. No attack power, pursuit speed, threat-slot budget or weapon art changes. PWA cache 276.

**Direct verification.** Chromium at 390×844 touch emulation passed the encounter, dodge/attack, repeated-hit and equipment-swap regressions. The bow shot survived an about-face and swap and hit exactly once (100 → 95 HP). Bow rain and bloom each reached the original ground point once after a swap and sidestep. The hard test arena at 20/60 Hz exercised 1/2/6 opponents while stationary and on a walking route. At 60 Hz walking defeat occurred at 8.90/5.05/3.15 s, and six opponents kept minimum body separation of 0.140 m with at most three concurrent casts. Those results apply to the tested route and existing difficulty values. The 20/30/60/120 Hz lab/world rotation suite passed aim retention, target loss, first/third-person handoff and wall scenarios. Its old Kael wall coordinates entered traversal on the current island, so the wall case now mounts a blocking wall through the current world's placement API. Mobile simultaneous move/look/sprint/jump/attack and armed mantle camera passed. The world inventory test passed all 17 authored bindings and reload. Lab captures cover anticipation, contact and recovery from three angles across the four weapon families, including the authored leap and backstep. These samples leave whole-motion and device feel approval open.

**Remaining gates.** Existing traversal presentation at the former wall location still uses its separate root path. Pose-driven hurtboxes, exhaustive motion and terrain combinations, physical-device input-to-display latency and cold-render stalls remain open. The UI SEED RGB expectation, stale garment bindings and overlapping NPC/render scopes are independent pending checks. Final CI and Pages status require the integrated SHA. Keep STAT-001 PARTIAL until those conditions and the full runtime matrix are verified.


## 개발자 초월자 모드 (2026-12-05)
- 사용자 승인 범위: 독립 모션·전투 테스트 공간 전용, 기본 OFF. 공격 ×1000, 피해 및 경직 면역, 자원 소비 면제, 회피 재사용 대기 제거, 시전 가속 ×2, 이동 ×1/1.5/2/3, 수동 즉시 부활·완전 회복. 별도 스킬 쿨타임은 기존 순환 계약에 없으므로 입력 잠금·접촉·회복 모션은 유지한다. 일반 월드와 저장에 적용하지 않으며 기존 스킬 영수증 및 충돌 판정을 재사용한다.
- 검증: 생성 game.js 원본 gameplay suffix 일치 확인 후 동일 변경으로 동기화; PASS (V8 isolated adapter with mock stats; normal/free payment, drain, immunity, toggle restoration). 기존 lab-encounter-browser에 실제 판정·토글·자원·부활 회귀 추가. 로컬 GitHub DNS 실패로 Node/Chromium/실기기/전체 build/CI NOT RUN; 실제 이동 및 시전 속도, 보상 경로 및 UI 추가 확인 필요. 기존 STAT 최종 게이트 유지.

### Defeat ashes and dropped rewards

- A defeated lab or field combatant lands before its body dissolves from the downed pose. Posed mesh samples become a short drift of ash. The body is hidden after the dissolve and the released effects finish on their existing clocks.
- Starter and lab opponents drop one clear crystal at the settled position. Starter rewards use one receipt per opponent per game day. Lab records are kept for the current practice encounter and clear on restart. A grounded render mesh and the existing pickup action read the same loose item record. The item requires a visible, in-range pickup and moves to inventory once.
- The reward receipt and its loose record commit together in one save. A failure keeps the prior ledger. Saves retain uncollected records and prevent issuing the same receipt after a reload or pickup. Field skeleton rewards retain their existing daily receipt and now drop the two bone fragments on the ground. See [BONE-001](BONE-001.md#defeat-ashes-and-loose-bone-fragments). PWA cache 283.
- PASS in Chromium for the settled ash effect, disappearance, visible real-world drop, touch collection and lab reset. Field pickup changed inventory by exactly one after two attempts. Core 28/28 passed, including save rollback, reload and receipt deduplication. Physical-device appearance remains open.
