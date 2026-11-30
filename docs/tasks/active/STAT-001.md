# STAT-001 — 공통 스탯·전투 수치·마력 성질

- 상태: in_progress / PARTIAL (T1 공통 코어 및 모션랩 HP 어댑터 이관, 나머지 런타임 통합 미완료)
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
AP·실제 피해·피격 단계·특수 효과 계약, 실제 상호 공격과 마나 배분. 직접 검증: NOT RUN.

## T3 마력 성질과 스킬/FX 연결
6종 데이터·기존 18종 이관·선택/저장/판정 및 월드 좌표 검증. 직접 검증: NOT RUN.

## T4 실게임 통합 및 밸런스
실제 브라우저·DPS·저장·모바일·PWA·통합 검증 및 승인. 직접 검증: NOT RUN.

다음: STAT-001/T1 — MOTION 공유 경로 인계 후 실제 단일 자원 권한 연결 및 직접 회귀. INFRA 검증 등록 협의. T1을 완료로 표시하지 않는다.

## T1 경로 인계 (2026-11-30)
사용자 MOTION 종결 지시에 따라 해당 작업을 archive로 이전하고 T1 런타임 경로 점유를 인계 받음. INFRA 검증 실행기 점유는 유지. 기존 T1 코어 결과 및 미검증은 보존.

## T1 HP 권한 이관 (2026-11-30)
- 기존 `createCombatHealth`의 별도 HP 저장을 제거하고 `createEntityStats`를 사용한다. 주입한 stats가 있을 때 같은 인스턴스를 읽고 변경하며, 기존 API와 피격 이벤트·최대치·제압·reset 동작을 보존한다. HP reset은 다른 리소스를 충전하지 않는다. 모션랩 플레이어의 기존 HP 어댑터와 연습 대상은 자동으로 공용 HP 코어를 사용하고 연습 대상의 stats를 노출한다. 별도의 회복 tick은 추가하지 않아 기존 동작을 보존한다.
- 기준 b2181b26af4c6a4ec655cc8d61c899c985aa7792; 기존 combat-resolver, lab-training-target, entity-stats 및 신규 stat-runtime 검증의 assertion을 연결 도구 V8에서 실행(PASS; ESM import/export를 명시적으로 주입하고 Node assert의 사용 메서드만 대응). 실제 Node 실행/전체 checkout/Chromium/CI/실기기 NOT RUN. PWA 의존 경로 등록 및 버전 184; 실제 오프라인 검증 NOT RUN. gameplay.part.js와 game.js는 변경하지 않음.
- 다음: 실제 카엘 Combat HP 및 Player 이동 SP, 저장 이관, 스킬 런타임 MP, registry/lifecycle 및 HUD 단일화. 모션랩 플레이어도 HP와 SP가 아직 동일 컴포넌트가 아니므로 T1 종결 금지. GitHub DNS 실패로 전체 로컬 checkout 및 번들 재생성 환경 확보 필요.
