# QUEST-001 퀘스트 기반 구조와 외상(크레딧) 1종

- 목표: 플레이어가 시작 자금을 최소로 받고, 빌려 쓰고 갚는 외상을 퀘스트 기록으로 관리할 수 있는 저장·원장 기초. 사용자 승인 범위(2026-12-07): 기초만, 콘텐츠·대화·UI 연결 제외.
- 기준: 24b67c4. 상태 FOUNDATION / PARTIAL; 외부 노출 콘텐츠 없음.
- 기존 구조와의 관계: 길드 의뢰판(`Save.data.requests`/`board`, 플레이어가 수락·완료하는 지역 의뢰)과 `livingWorld.requests`(욕구 기반 NPC 납품)는 그대로이며, 정책에 묶인 레코드라 대출을 담을 수 없어 별도 저장소 `livingWorld.quests`를 쓴다. 의뢰판과의 통합은 이후 병합 후보.
- 변경 경로: `src/core/npc-quests.js`, `src/core/shared-items.js`(`registerSilverPolicy`/`settleSilver`), `src/core/npc-scheduler.js`(`quests` 옵션, `offerCredit`/`acceptCredit`/`repayCredit`/`questStatus`), `tests/npc-quests.mjs`.

| 요구/보존 기준 | 검증 명령 또는 방법 | 결과와 증거 |
| --- | --- | --- |
| 수락/상환 시 은화 정확 보존, 분할 상환, 초과 상환 clamp | `node tests/npc-quests.mjs` | 51 checks PASS |
| 중복 수락/재생: 영수증이 정리된 뒤에도 이중 지급·이중 청구 없음 | 위 테스트(영수증 260개로 강제 정리 후 재생) | PASS, quest `revision` compare-and-set |
| 만료 → 기한 초과 시 default → 해당 대여자만 신규 대출 거절, 아이템 압류 없음 | 위 테스트 | PASS |
| 대여자 은화 부족, 저장 실패 원자 롤백, 재시작 중간 상태, 레거시 로드 | 위 테스트 | PASS |
| 원장 정책이 직접 상태·금액·지갑을 강제 | 위조 `settleSilver` 거절 테스트 | PASS |

- 정책 충돌 시 fail-closed(`policy_conflict`). 설계: 기록 `{id,kind:'credit',giverId,state,createdAt,dueAt,revision,data:{principal,outstanding,termTicks}}`, 상태 offered/active/repaid/defaulted/expired. 은화 이동은 정책 등록형 원장 연산 `settleSilver` 하나뿐이며 상태 판단은 저장된 quest 기록에서 한다(영수증 정리와 무관). 만료/기한 초과는 `advanceTo` 끝과 모든 퀘스트 명령 뒤에 같은 sweep으로 처리한다(새 tick 필드 없음).
- 다음 행동: 대화/Society 선택지 연결, 대여자 콘텐츠(상인 외상 한도), UI 표시, 길드 의뢰판 병합 검토. 이번 라운드는 UI·스타일을 건드리지 않는다.

작업 주소: `QUEST-001/T1`
