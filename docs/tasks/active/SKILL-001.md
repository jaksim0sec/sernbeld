# SKILL-001 — 순환 슬롯 전투 개편

- 기준: main 58c60c2cc1fb37834ed6d43fa4b3b13ba42a176d, 2026-12-02. 구현 단계 DESIGNED (계획 등록), 런타임 변경 없음. 사용자 승인: 순환형 조작, 기본 공격의 무마력 분리, 모든 슬롯의 양수 MP, 기술별 반복 제한, 지력 구성 총량, 자연 회복. 아래 수치와 경계 정책은 구체화 과정에서 도출한 임시 플레이테스트 프로필이다.
- 기존 STAT-001의 완료 단계·미완료 검증·저장/모션/카메라 개선을 보존한다. 이 계획은 기존 블록 조합의 자동 연속 실행 및 마나 0 스킬 허용 부분만 대체한다. 기존 STAT-001이 공용 경로를 점유 중이므로 planned(비점유)로 등록하며, T1 착수 전 최신 scope 조정 및 충돌 확인을 실시한다. 단순 문서 등록 때문에 기존 작업을 종결하거나 범위를 해제하지 않는다.
- 변경 예정 경로는 동반 JSON 참조. 새 전투 엔진, 원소 충전 게이지, 궁극기 전용 버튼, 새 특성 스탯, 무기별 마력 성질 고정은 도입하지 않는다.

## 실제 코드에서 발견한 제약과 조정

- [스킬 컴파일러](../../../src/core/skill-engine.js): v2는 최대 3개의 action과 100% share를 한 번에 실행하며, 물리 fragment의 최소 MP 0을 허용한다. 현재 전체 조합 비용을 시작 시 지불한다. 새 순환 단위와 실행 단위를 분리해야 한다.
- [fragment 등록](../../../src/core/skill-fragments.js): 물리 최소 MP=0, 마법 최소 MP=1, 공통 staminaBase=8; 무기군 내 기본 위력은 한손검 14, 대검 24, 활 12, 마법봉 14로 거의 동일하다. 등급만으로 반복·최소 MP를 결정하면 대형 범위/이동/관통의 실제 효용을 놓친다. 보호막/회복은 효과 참조만 있고 실제 능력은 미등록이다.
- [스탯](../../../src/core/entity-stats.js): 공용 최대 MP=50+5I, 회복량 기본 3×(0.5+R/20)이나 실월드 createPlayerStats는 구형 최대 MP 30을 override하며 MP 회복 지연이 null(비활성)이다. 실월드 루프의 MP tick 연결도 필요하다. 테스트 공간은 별도로 MP 5/s, 지연 2s를 사용한다. 그대로는 대형 슬롯 및 회복 사이클이 불가능하다.
- [AP](../../../src/core/combat-numbers.js): 지력 10, 기세 0에서 MP 4의 배율은 1.263, MP 48은 2.766. 대형 스킬의 추가 비용이 같은 무기군 기본 위력 차이로 자동 보상되지는 않는다. 기존 AP 산식 자체는 유지하고 실제 접촉·범위·시간·피격을 측정하여 fragment별 위력/비용만 수정한다.
- [실월드 런타임](../../../src/gameplay/gameplay.part.js): 기본 공격은 현재 별도 procedural swing, 커스텀 스킬은 paid runner; 테스트 공간의 paid/preview 경로는 별도다. 입력·카메라·리그를 새로 만들지 말고 공용 실행 경로로 수렴시킨다.

## 확정 규칙과 임시 밸런스

기본 공격: 각 무기군의 가장 단순한 동작을 1회, MP 0, 마력 성질/마법 FX 없이 실행. 기존 물리 접촉 및 무기 조준은 유지하며 MP 부족과 무관하다. 한손검 slash, 대검 gsweep, 활 shot의 일반 화살을 우선 사용한다. 마법봉 bolt는 본질적으로 마력 투사체라 0 MP로 복제하면 안 된다. 기존 지팡이 물리 동작/접촉을 확인하고 없다면 기존 procedural 공격을 물리 타격으로 연결한다(신규 모션 필요 여부는 실제 외형 검증). 맨손 및 미지원 무기는 기존 일반 공격 유지.

슬롯: ordered [{fragmentId, manaPerRepeat, repeat, manaNature}]를 기본 계약으로 하며 장착된 회로마다 cursor 하나. 한 버튼 탭은 현재 슬롯만 시작하고, 슬롯 내부 반복 설정만 기존 runner로 실행한다. 다음 슬롯은 다음 별도 입력을 요구하며 자동 연계하지 않는다. 같은 기술을 다른 슬롯에 두어도 총 비용을 각각 계산한다. 순환은 마지막에서 첫 슬롯으로 돌아온다. 반복은 기술별 상한 및 기존 숙련 제한의 교집합. 복잡한 share/조건/블록/속도·강도 사용자 슬라이더는 신규 회로에서 제거하고 기존 authored 동작 타이밍과 위력을 기본값으로 사용한다. 성질 선택은 보존한다.

슬롯 확장 (2026-12-23, 새 엔진만): tempo(steady/quick/gathered)와 focused(마나를 마지막 반복에 집중)는 선택값이다. 총 비용, 구성 용량, 한 입력 한 슬롯은 그대로다. 새 엔진에서는 유료 기술의 마지막 발현 뒤 회복 구간에서 다음 행동이 이어받는다. 수치는 SHARED-001의 Combat flow에 있다.

구성 용량 C=floor(40+2I), 회로 비용 Σ(manaPerRepeat×repeat), 실시간 MP 최대 M=50+5I, I=지력. C와 현재 MP는 별개이며 각 슬롯 비용은 M 이하이어야 한다. 기본 I=10에서 C=60, M=100; I=30에서 C=100, M=200. 구성 용량은 순환의 설계 한계이며 MP를 예약하거나 최대 MP를 감소시키지 않는다. 기존 30 override 및 저장된 구형 override는 명시적인 마이그레이션으로 정리하고 현재 MP는 비율 보존(예: 20/30→약 67/100); 신규 플레이어는 최대 MP로 시작. 특수한 의도적 override는 보존. 재로드로 회복하거나 자원 복제하지 않는다.

실시간 회복: 실월드와 랩 공통 MP/s=5×(0.5+R/20), 마지막 유료 슬롯의 실제 종료/중단 이후 지연 1.2초. 기본 공격, 걷기, 회피, 달리기 중에도 MP 회복 가능; 유료 시전 동안만 억제. 실패 입력은 지연을 갱신하지 않는다. R=10에서 MP 6은 지연 포함 2.4초, MP 48은 10.8초(잔여 MP 0 가정). 기본 SP 비용/회복 및 기세 규칙은 일단 유지. 공격 적중으로 MP를 별도 생성하지 않는다.

| 실제 fragment ID | 최소 MP/회 | 최대 MP/회 | 기술별 최대 반복 |
| --- | ---: | ---: | ---: |
| thrust | 4 | 12 | 3 |
| sword.slash | 4 | 16 | 3 |
| sword.backhand | 6 | 20 | 2 |
| sword.cleave | 12 | 30 | 1 |
| sword.dash | 14 | 32 | 1 |
| greatsword.gsweep | 6 | 20 | 2 |
| greatsword.gspin | 15 | 35 | 1 |
| greatsword.gslam | 38 | 65 | 1 |
| bow.shot | 4 | 16 | 3 |
| bow.pierce | 10 | 28 | 2 |
| bow.backstep | 10 | 24 | 1 |
| bow.rain | 38 | 65 | 1 |
| wand.bolt | 6 | 20 | 3 |
| wand.boltL | 14 | 32 | 1 |
| wand.thunder | 28 | 55 | 1 |
| wand.nova | 38 | 65 | 1 |
| wand.bloomcast | 48 | 80 | 1 |

모든 슬롯의 최저 MP>0. 위 표는 기존 실제 기술 ID 17종(legacy thrust 포함)의 시작 프로필이며, 마력 개화·대지 강타·화살비·마력 폭발처럼 큰 기술은 repeat=1 고정이다. 낮은 마나 기술도 무한 장착이 불가능하다. 기술 등급/무기군이 아니라 실제 동작 길이, 이동/회피, 범위, 관통 등으로 차등화한다. wand.thunder는 범위 예고를 보존한다. 보호막/회복은 독립 효과 계약이 승인·구현되기 전 회로에 넣지 않는다.

### 수치 자체 점검 (계획 검증, 런타임 검증 아님)

| 구성 | 지력 | 비용/용량 | 최대 MP | 장착 |
| --- | ---: | ---: | ---: | --- |
| 초기 저비용 | 10 | 32/60 | 100 | 가능 |
| 초기 개화 혼합 | 10 | 60/60 | 100 | 가능 |
| 초기 개화 과투입 | 10 | 64/60 | 100 | 불가 |
| 성장 후 개화 혼합 | 30 | 96/100 | 200 | 가능 |
| 한손검 유틸 혼합 | 10 | 44/60 | 100 | 가능 |

초기 개화 혼합은 bolt 6×2 + bloomcast 48로 60을 채운다. bolt에 8씩 넣으면 64로 초과한다. 성장 후 bolt 12×3 + bloomcast 60은 96/100이다(기존 숙련 상한 3 충족 가정). 최대 MP만 늘려 회로 제약을 우회하지 못한다. 이론 계산은 동일 슬롯의 반복당 비용을 합산했으며 실제 전투 DPS/TTD는 아직 NOT RUN.

## T1 회전 실행·기본 공격·자원 계약

- 기존 runner와 receipt를 재사용하고 슬롯 1개만 컴파일/원자적으로 지불한다. 현재 MP/SP 부족, 무기 불일치, 불능 상태 또는 busy는 차감·cursor 이동 없이 거절. 다음 슬롯을 자동 건너뛰지 않는다. 실패 사유를 HUD에 제공한다. 첫 실제 발현(release) 시 순환 이동을 커밋하며 발현 전 중단은 기존 미발현 MP 반환과 cursor 유지; 일부 발현 후 중단은 다음 슬롯 유지 및 미발현 MP만 반환. 빗나감/차폐는 발현으로 처리한다. 기본 공격/회피는 cursor를 바꾸지 않는다. 다음 슬롯 시전은 기존 안전한 회복 입력 버퍼 범위에서만 허용; 동시 시전/스킬 중복 소비 방지.
- 무기별 기본 공격 분리, 실제 MP 회복 공용화, 지력 용량 검증 및 fragment별 profile 연결. 기존 무기 호환/해금/지역/차폐/접촉/피격/마력 성질/카메라 및 애니메이션 보존. 슬롯 장착은 현재 MP가 낮아도 가능하며 지력·장비 변경으로 불법이 된 회로는 자동 축소하지 않고 편집 필요 상태.
- 저장: 기존 v1/v2 레코드는 원본 보존, 단일 기술 또는 순서/분배를 신규 버전 회로로 명시적으로 변환하는 미리보기(총량/최소·최대/반복/호환 초과 시 사용자 재편집). 0 MP를 무단 증액하거나 기존 이름/ID/데이터를 덮어쓰지 않는다. 신규 회로는 배열 순서 및 장착 ID를 영속화; cursor는 전투 세션에서 유지, 장착 변경/사망 후 재시작/로드 시 처음부터(임시 정책); 로드 시 MP 충전 없음. 미지원 저장 버전 보존.
- 완료 기준: 직접 Node 테스트로 순서/랩-월드 공용 계약, min/max/repeat/cap 경계, 회복 시간·기본공격 중 회복, 원자성·환불·동시 입력, 0 MP 기본 공격, 저장 구형/신형 및 마력별 receipt 일치 검증. 기존 skill-engine/library/runner/entity-stats/paid-combat/paid-combat-runtime/stat-runtime 회귀 유지 또는 변경된 계약의 정당한 기대값 수정. T2 선행 조건은 공용 계약의 직접 검증 PASS. 결과 NOT RUN.

## T2 회전 슬롯 UI·게임 통합·실전 밸런스

- 기존 원형 마법진 workbench를 재활용. 슬롯 추가·제거·시계 방향 재정렬, 개별 MP/반복/성질 선택, 총 용량 사용량·부족 이유, 실제 장착/저장/삭제/복귀. 전투 HUD는 독립 기본 공격 버튼과 단일 스킬 버튼(현재 아이콘·MP 요구량·다음 기술 힌트), 다음 슬롯 전환과 MP 부족 상태를 표시. 장착 UI를 삭제하거나 테스트 전용 가짜 목록으로 대체하지 않는다. 복수 터치 및 홀드/이동/카메라 조작 보존. 모션랩과 실월드가 같은 회로를 실행해야 한다.
- 직접 브라우저 검증: 실제 편집/장착/저장→시전→다음→끝→처음, 부족→기본 공격/회피→자연 회복→시전; 장비 변경/피격 중단/연타/재로드/다중 터치; 기존 UI SEED 및 모바일 회귀. 기본 공격의 무마력 연출과 실제 피격, 대형 스킬의 원본 동작/FX/범위 예고/방향 연속성 확인.
- 밸런스 측정: 동일 적/HP/거리/스탯에서 무마력 기본 DPS, 기술별 AP/실제 피해/대상 수/시전·회복 시간/SP·MP, 30초/60초 총 피해 및 TTD, 마나 부족 대기 비율을 수집. I=10/30, R=10/30, 저비용/혼합/대형 집중, 한손검/대검/활/마법봉 비교. 목표: 저비용 회로의 지속성 및 대형 기술의 단발 체감 모두 유효, 저비용 무한 시전/대형 일방 지배/기본 공격 무용화 방지. 같은 역할의 범위/관통은 대상 수에 따라 별도 비교하며 다단·광역에 전체 MP를 중복 적용하지 않는다. 연출의 길이 자체를 벌칙으로 늘리지 않는다.
- 튜닝 순서: 먼저 실제 판정·시간·회복 오류를 제거 → 기술별 MP와 반복 상한 → 실제 기본 위력/접촉 정책 → 필요할 때만 공용 용량·회복 계수. 기본 공격과 회피 중 자연스럽게 마나를 회복하고 위기 대응 가능해야 한다. 수치는 측정 근거와 변경 전후를 이 기록에 남긴다. 임의로 AP 공식/새 스탯/적 HP 전면 조정 금지.
- 완료 기준: 브라우저 실제 회로/조작/저장/피격 회귀 PASS, 측정표 및 수치 조정, 접근 가능한 테스트 월드 및 사용자 체감 평가 인계. 전체 최종 게이트는 최종 SHA의 통합 CI/배포, 모바일 실기기 평가 및 기존 STAT-001 독립 게이트 보존. 결과 NOT RUN.

## 현재 상태

계획 등록만 완료. 코드 및 게임 밸런스 적용, Node/Chromium/실기기 검증은 아직 미착수. 단계는 T1/T2 두 개만 사용한다. 기존 STAT-001 점유 조정 전에는 planned 유지. 다음: SKILL-001/T1.

### T1 core checkpoint

- Implemented V3 ordered cycle configuration, 17 per-fragment paid policies, capacity and mastery validation independent of current MP, legacy conversion preview, saved equipped ID, one-slot execution adapter and receipt-release cursor. Added opt-in shared player mana profile (1.2s delay and recovery-scaled 5 MP/s, legacy 30 override ratio migration). Generic and existing live profiles remain unchanged until both adapters are integrated. Existing v1/v2 and unknown records are preserved.
- Direct V8 execution of the exact new test and modified core module bodies: 72 assertions PASS (strict assertion adapter; not Node/Chromium). Added test to verify core and offline cache 224. Full Node/CI/infra NOT RUN.
- Scope handoff: moved only changed core paths from STAT-001, kept its shared gameplay/pose/runtime ownership and all prior acceptance evidence. Remaining planned paths: src/gameplay/gameplay.part.js, game.js, src/entities/character/gesture-lab.js, src/entities/character/studio-integration.js, src/core/combat-actions.js, src/ui/skill-workbench.js, index.html, styles/hud.css, existing runtime/browser tests. Acquire shared paths before edits. T1 PARTIAL; no live cycle button or default player mana change yet. Next: connect Combat to this adapter in world and lab, wire shared MP tick and basic attack, verify source/bundle and runtime. T2 UI remains separate.

### T1 shared runtime checkpoint

- Both real player constructors use the new shared mana profile, legacy ratio migration and mana tick. Generic/NPC profiles untouched. Combat now exposes equipCycle/castCycle/cycle state, and both world and lab use the same paid runner and release cursor. V3 equipped entry survives reload; incompatible equipped weapon/changed stats deny casting. Existing lab and workbench legacy controls remain available until T2 replaces those controls. New cycle API is exposed on both existing __dev.skills objects for runtime tests, not yet a public HUD flow.
- Ordinary single-equipped sword/greatsword/bow use the existing neutral authored basic action, one repeat, zero MP/SP; wand and unsupported/dual weapons retain procedural physical attack (no free magical bolt). Authored clip readiness is preloaded for eligible equipped weapons; until ready the action is rejected rather than silently invoking a different clip. Basic attack does not advance the cycle or suppress mana regeneration. Existing pose/FX sources unchanged. Basic attack motion/dual wield/actual mobile and lab input separation still require browser validation.
- Direct V8 fixture in the preceding integration attempt executed the identical modified actual Combat class with real cycle, runner, storage, stats and fragment modules and controlled contact/pose boundary: 53 assertions PASS. Verifies world/lab mode parity, per-slot reservation, first release, cancellation refund, cursor wrap, incompatible equipment, 0 MP/SP basic attack, recovery during basic and migration. It is not actual rendering/contact/Node/Chromium validation. Updated stat-runtime expected profile, exact baseline bundle suffix verified and replaced with modified source; unchanged prefix preserved. PWA 225.
- Shared gameplay/bundle/gesture/stat-runtime ownership transferred to SKILL-001 only for this agreed change; STAT-001 visual/CI/device acceptance remains open. T1 remains PARTIAL until full direct tests (including actual runtime cycle regressions) and infra checks; T2 editor/HUD and real play balance remain open. No production balance approval claimed.

### T1 direct regression follow-up

- Exact source concatenation of all six source parts equals main game.js (dd5889c). Added actual Combat plus real registered contact/resolver regression to tests/skill-cycle.mjs; both world/lab modes exercise hit, miss, MP refund, wrap, zero-MP/SP authored basic and recovery. A slot that completes without a committed release now refunds unreleased MP and invalidates those unreleased receipts; already-released world effects remain live. V8 adapter execution of the checked-in expanded test: 153 assertions PASS. Node/Chromium/device tests NOT RUN here.
- Scope check found and corrected temporary overlap on tools/verify.mjs: existing INFRA-001 retains ownership, SKILL-001 no longer claims it. Its new core test registration is retained as a narrow integration change. Full infra check still pending. T1 implementation is substantially connected but remains PARTIAL pending direct Node CI and browser confirmation; public editor/HUD switch and legacy input retirement remain T2.

### T2 initial UI/runtime integration (f75a9df)

- Reused existing orbit geometry, runes and mana ring. V3 editor writes absolute per-slot MP and repeat/nature, shows total capacity and invalid configurations, supports saved selection, explicit save/equip/delete/unequip and legacy conversion as a new copy. A three-position orbit page is a UI decision, not a circuit-size cap. Long-press reorder works within a page; adjacent order buttons allow cross-page moves. Editing an equipped record saves a new copy to avoid hot-replacing its active configuration before explicit equip. 
- The existing satellite casts only the current equipped V3 slot; without one it opens the editor. J/attack remains basic, K/satellite requests the cycle; both world and lab call the same Combat cycle. Legacy lab blocks and motion previews are retained as separate developer diagnostics, not the player-facing input route. Lab V3 records have independent local persistence. No authored motion or FX was rewritten.
- Directly checked old bundle suffix equals source before replacement. T1 exact-main contracts job on eed3c7d PASS; browser job FAIL (boulder contact, gesture transform probe, mobile pointer capture, old procedural-swing frame assertion). Added a real browser test to existing UI SEED runner for editor/equip/reload/tap/one-slot reservation/wrap/empty MP and basic recovery. T2 browser result NOT RUN/CI pending at registration; existing diagnostic tests still require adaptation to explicit diagnostic buttons and actual authored basic frame authority. Actual 17-fragment damage/DPS/TTD/balance and device verification remain open; no tuning approval or T2 completion claimed.

### T2 adversarial review and correction (2026-12-02)

User clarified balance is a logical design review, not an exhaustive empirical DPS tuning exercise. Preserve the existing provisional AP formula and profile while checking executable damage/contact/payment separately. Do not treat theoretical numbers as measured gameplay damage.

- Evidence from exact 9e5ad22 CI: [UI SEED](https://github.com/jaksim0sec/sernbeld/actions/runs/46685272820) PASS at 780×360 and 390×740, actual V3 save/equip/reload/one-tap payment/wrap/empty-MP rejection/recovery PASS. [Contracts](https://github.com/jaksim0sec/sernbeld/actions/runs/46685272937) 45/46 PASS, one pre-existing garment PARTIAL, no blocking; full browser FAIL (boulder contact, mobile pointer capture, legacy diagnostic input expectation, old procedural-swing frame assertion).
- Counterexamples found by tracing actual routes: (1) queued skill could survive reset/teleport/interruption/blur or act on a changed circuit/equipment; (2) basic or legacy start could overlap a diagnostic gesture not owned by the same runner; (3) imported world V3 entries deleted in the lab reappeared after reload because local entries were merged; (4) existing tests exercised legacy diagnostic casts via J, and assumed every basic attack created a procedural swing. (5) current MP was not shown independently of slot cost. 
- d72123d: queue bound to interruption epoch, teleport, equipment, config/cursor; cancel on blur/visibility or invalid input, clear pending cycle when basic input is accepted; gate overlapping gesture/execution; lab snapshot authoritative after initial import; show current MP and required MP separately from construction capacity. Core actual Combat regression extended for simultaneous diagnostic activity. [Contracts](https://github.com/jaksim0sec/sernbeld/actions/runs/46687033347) PASS 45/46 with existing garment PARTIAL, blocking 0; actual cycle/receipt regression PASS. Browser run canceled by newer commit.
- 6dc29b5: real lab browser adversarial test (reset between tap and execution, repeated taps, imported cycle deletion/reload, world save isolation); updated original diagnostic tests to explicit diagnostic control and frame order test to actual authored intent without relaxing expected aim continuity; acquired test paths from STAT-001 while preserving its open acceptance criteria. Current follow-up fixes lab isolation test's checkpoint timing and separates MP labels from attack button area. Latest exact-SHA browser verification NOT RUN at record time.
- Logical balance: at I=10 and momentum=0, AP multipliers at MP 4/6/14/38/48 are 1.263/1.379/1.766/2.536/2.766. A 3×4 MP repeated basic-power slot yields 3×1.263=3.789 base-power equivalents before time/contact/HP clamp, versus 2.766 for a 48 MP single cast. This is not a measured DPS comparison: large AoE and displacement/penetration have distinct utility and recovery duration. C=60, maxMP=100 at I=10, so a 48 MP slot plus two 6 MP stages fits exactly; I=30 gives C=100 and maxMP=200. R=10/30 restores 5/10 MP per second after 1.2s; a depleted 48 MP slot requires 10.8/6.0s from the end of the cast. No extra tuning or formula changes justified by these theoretical comparisons alone. Preserve real contact/receipt/resource/animation tests, particularly nonmagical basic arrow, AoE target deduplication and no damage from uncommitted release; no empirical TTD/DPS tuning gate per user clarification. No production balance approval claimed.
- Remaining: exact final CI browser results, physical-device visual and multi-touch acceptance, existing independent STAT-001/MOVEMENT-002 regressions. No T2 completion or deployment of exact final SHA asserted here.

### T2 reopened acceptance: live combat regression report (2026-12-02)

- User reports that the magic-circle integration broke weapon connection, ordinary attacks and multiple control interactions. Treat these as blocking regressions, not additional feature requests. Do not mark T2 complete or substitute editor-only PASS for real combat acceptance.
- Static inspection at 15e62e6: Combat.attack selects an authored basic by inventory model, while worldEquipment additionally requires a single valid weapon on its preferred side; prepareExternal also requires actual weapon/grip readiness. Missing registry/readiness can reject a basic attack without a physical fallback or visible basic-input feedback. These are concrete rejection paths, not yet proven to be the exact device reproduction. The lab and world have distinct equipment sources and must each be exercised via their public controls.
- Both frame paths clear queued workbench input when a basic attack request is consumed; this is broader than accepted-action arbitration. World editor transitions clear keys/stick but do not use the existing full pointer-release routine. Existing mobile pointer-capture failures are recorded above. Reproduce actual multi-pointer movement/look/sprint/jump/basic/cycle and modal transitions, distinguish legitimate busy rejection from lost input, and test the actual equipment/weapon/pose/contact lifecycle before declaring recovery.
- Repair scope: preserve existing authored motion/FX and V3 saved records; retain independent equipment, basic attack (zero MP), and skill execution, with one shared combat arbitration contract. Do not remove the editor or roll back unrelated work. Acceptance: both public world and lab equip/switch weapon, visibly execute basic at zero MP with real contact, equip/use cycle with matching gear, return from editor without stuck movement, and sustain simultaneous move/look/hold-sprint plus combat input without stale or dropped eligible actions. No new feature work or balance tuning until these are met.
- This checkpoint is static inspection only. Local checkout unavailable (GitHub DNS failure in execution container); no source modification or runtime verification performed. User-reported acceptance FAIL; exact causal reproduction NOT RUN. Existing final CI/device gates remain open.

### T2 direct-manipulation workbench (user correction, 2026-12-02)
- The palette is an unordered grid of framed skill icons, filtered by the current production compatibility contract; only the magic-circle slots express execution order. Tapping the empty slot opens the palette, never auto-inserts. Tap a tile to insert or drag a copy onto an occupied/empty orbit position; displaced slots preview the new order without changing the draft until drop. Drag existing slots directly with a movement threshold, cancel on outside release/pointer cancellation/blur, retain slot identity for animated displacement, and support page switching by hovering over page arrows. Slot tap opens the shared adjacent inspector (below in portrait); edit mana with range and numeric input, repeat and nature with existing controls, or explicitly replace/delete the slot. Retain keyboard order controls and explicit V3 save/equip semantics. No changes to combat runtime, inventory, ability rules or saved schema.
- SEED hierarchy: circle and construction capacity primary; palette or inspector secondary; save/equip/preview/exit persist. The frame grid contains no execution numbering, and the list is not a second circuit. Existing rune/grade and orbit artwork preserved. Updated public browser regression for no implicit add, tile tap, direct drag insertion and reorder. Local full checkout/browser run unavailable (GitHub DNS); actual browser/device acceptance and the previously reported live combat regressions remain open. No T2 completion claimed.

### T2 shared display frame trial (2026-12-02)
- User requested implementation before visual evaluation. Apply one shared square frame rule in menus-and-overlays.css to bag slots and skill palette faces, preserving approved 12–55% grade gradient, original artwork, inset selection, quantities and the existing inspector. No gold filigree, invented inventory or schema changes. Skill palette uses compact adaptive grid, name captions and category filter (compatible default, all/common/weapon groups); unavailable registered fragments remain disabled outside the compatible view. The orbit alone expresses execution order. Bag retains definition aggregation, inventory actions, and existing equipped state in the detail pane; per-instance display and drag-to-equip are not part of this visual trial. Shop not changed.
- Previous 2bd3b11 UI SEED CI succeeded; Main validation failed, Pages deployment succeeded. Extend UI SEED to inspect the real bag and palette frame geometry, category/compatibility filter and screenshots in both viewport orientations. New exact-SHA CI/browser/device result pending at commit; no runtime completion claimed.

### T2 portrait sheet and arcane glass typography (2026-12-02)
- User requested a real portrait bottom sheet and removal of white-filled orbit selection and MP pills. The same palette/inspector content now occupies a bottom-anchored sheet with reserved footer, independent scroll, close/drag-down handle, and SEED transition; landscape retains adjacent panel. The orbit remains above the sheet and usable for drop/reorder. Keep existing square display frames separate from diegetic orbit circles.
- Glass slot contains the numeric total MP beneath the original rune (no pill or white selection fill); active state uses luminous outline/inset glass. Capacity prioritizes bold tabular figures; panel Korean labels use SEED hierarchy, numeric controls use system tabular numerals with no extra network-font dependency. Existing data, validation, saved records, gesture runner, inventory and combat runtime unchanged. Test actual portrait sheet bounds, footer access, collapse/reopen preservation, glass text and rune contract in UI SEED. Previous 65d9c2f UI SEED and Pages PASS; Main validation FAIL. Current exact browser, visual and real touch checks not yet run at commit; prior combat regressions remain open.

### T2 quieter glass toolbar and typography trial (2026-12-02)
- User requested larger text, more opaque center, revised icons, restrained album and glass action UI. Circuit actions (preview/save/equip/delete) stay persistent in a single top glass toolbar; saved record/name/unequip remain adjacent or on the next row on portrait/narrow landscape. Palette and inspector remain separate content, with original shared frame dimensions but local muted grade treatment; bag styling is untouched. Center prioritizes capacity, reduces decoration and separates slot cost from the rune. Thrust and three sword glyphs revised in the shared registry without changing IDs or behavior. No change to input handlers, rules, execution, inventory or saved schema.
- Static CSS delimiter and replacement checks PASS; updated UI SEED geometry assertions for toolbar and portrait sheet. Full local checkout unavailable (GitHub DNS); direct Chromium and actual device/visual acceptance NOT RUN. Existing live combat and integration gates remain open.


### T2 portrait toolbar overlap correction (2026-12-02)

- User screenshot reproduced the toolbar background extending over the full right-hand side and blocking the palette/orbit. Static cause: the former portrait `.skill-stage.is-inspecting .skill-tools` rule assigned a bottom inset with higher specificity than the later top toolbar's bottom:auto. Both vertical insets remained active on the absolute flex container.
- 4679faf: removed the obsolete portrait sheet rules; use explicit portrait grid rows for compact persistent toolbar, saved/name controls, orbit, optional pagination and bottom sheet. The sheet uses the character studio's 42dvh baseline, SEED opaque panel, top-only radius, grip and independent scrolling; adapts on short viewports to reserve orbit space. Existing content, drag/drop, controls, rules and landscape layout retained. No visual redesign of the seal or runtime changes.
- Reduced local Chromium layout fixture (representative DOM and relevant CSS declarations, not the full game): PASS at 320x568, 360x640, 390x740, 412x800, 768x1024 and 320x400 for sheet open/closed and pagination on/off (24 cases); compact toolbar, no exit/library/orbit overlap, bottom anchoring, actual slot hit test. a03fda5 strengthens the existing real game UI regression for toolbar height, button containment, overlap and selected slot hit testing. Full checkout blocked by GitHub DNS in local environment; actual game browser suite, deployment and device/visual acceptance NOT RUN. Keep T2 and existing combat regression gates open.

## 2026-12-04 HUD v8 presentation follow-up

User requested the reference HUD appearance and click feedback, without porting prototype gameplay. The skill satellite now derives progress/ready from real slot cost and mana, color from the existing mana nature, release waves only from successful cast results. No queue, cast, resource or input policy changed. Existing shared paths narrowly edited by direct request; existing SKILL/WORLD gates remain open. New HUD regression asserts filled symbol contract and bounds/hit target separation. Local full checkout unavailable (GitHub DNS); actual game browser, performance, CI and physical-device visual approval NOT RUN in this execution. Do not mark final gate complete.

## 2026-12-05 Afterimage frame-time follow-up

- User reports severe body-afterimage skill stutter, especially the first. Interpreted as the authored dash/backstep snapshot path (exact skill and cold-versus-first-slot distinction not independently confirmed). Baseline main b3b3a840; source inspection confirms actual-world gear intentionally skips equip-time ghost allocation and builds snapshots synchronously at ghost events. Lazy gear creation and first shader/bone-texture upload remain separate cold-path suspects; no runtime profile yet.
- 5342586: prepare at most one snapshot per existing dash/backstep windup update, retaining the on-demand fallback and original 3/2 visual events, life, shading, geometry, motion and combat contracts. Share the cloned skeleton among meshes referencing the same source skeleton within each independent snapshot. No additional eager world equipment allocation. Appearance/geometry invalidation and ownership cleanup preserved.
- PASS: JavaScript parse and isolated mock checks against the committed functions (one allocation per windup update, 3/2 caps, source/snapshot independence, sharing inside each snapshot, geometry invalidation and disposal, quality-zero and post-windup guards). Full checkout blocked by DNS. NOT RUN: actual Three/WebGL, cold and repeated frame time, S22/device visual parity, CI/deployment. Existing combat cold-render gate in TODO remains open; measure gear creation, first shader/bone upload and active ghost rendering separately if stutter persists. No performance or visual acceptance claimed.
