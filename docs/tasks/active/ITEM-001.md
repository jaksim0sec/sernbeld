# ITEM-001 공용 아이템 코어 및 NPC 경제

기준 d65140c3765a26c360ab85f8aa5382e363c17380; 사용자 제공 v0.1 명세 및 JSON. 사용자 확인: 다른 동시 개발 세션 없음. 범위: 아이템 코어, 저장/거래/장착/채집 연결, 번들/PWA, 검증 등록. 기존 이동 및 인프라 기록은 완료로 간주하지 않으며 변경하지 않는다.

상태: INTEGRATED (1차), PARTIAL. [변경 계약과 검증 범위](../../contracts/SHARED_ITEMS.md). 기존 레거시 재산 보존 예외, 임시 밸런스·채집 표현은 계약 참조. 전체 카엘/브라우저 및 인프라 검증 NOT RUN; 다음 단계는 실제 배치, 세부 서비스 계약, UI 개인 실물 선택 및 CI 확인.

## 2026-11-25 생활 세계 Beta T1 부분 진행

기준 3a4d71429cd2244f866c0b9d247bccfc90d7e4b0. 기존 ITEM-001 점유 범위 내에서 공급 계획·소유 재고 예약·저장 실패 복구 보강. V8 원본 12 시나리오 및 추가 공급/예약/복구 검증 PASS. 계약 참조. T0 전체 기준선·T1 공용 commitOperation/시장 예약/실제 등록 단계 연결 미완료. MOVEMENT-002, INFRA-001 활성 점유 경로 및 기존 기록 변경 없음. 전체 검증 NOT RUN, 상태 blocked 유지.

T1 추가: 정책 등록 기반 공용 `commitOperation` transfer/canExecute 구현, 기존 거래와 영수증 namespace 공유. V8 추가 14 checks PASS. 소비/생산/요청/시장 예약 및 등록 경로 연결은 미완료. 기존 blocked 상태 유지.

T1 추가: 소비/생산 정책 등록 및 단일 저장, 명시 입력 슬롯 바인딩, 실제 재료 소모/산출물/필요 변화와 영수증. 추가 16 checks V8 PASS. 실제 콘텐츠 미등록. 시장 예약/실행·공통 gather/offer/request·등록 초기화/스케줄러 및 전체 검증은 미완료. blocked 유지.

T1 추가: 정책 기반 복수 시장 구매 및 판매자 재고 예약·논리 만료 API, 기존 trade 경쟁 방지. 추가 14 checks V8 PASS. 실제 게임의 접근/영업·등록 연결, gather/offer/request 공통 핸들러, 스케줄러 및 전체 검증 미완료. blocked 유지.

T1 추가: 공용 gather/offerUpdate, 실제 채집 노드 어댑터 및 picked 경쟁·offer expected/예약 검증. 추가 16 checks V8 PASS. 실제 지도/상인 등록 연결과 requestComplete 및 전체 검증은 남음. blocked 유지.

T8 후속: 검증 함수 내부 owner/record/holding lookup 인덱스 사용, 저장/검증 계약 유지. V8 shared-items 12 scenarios 및 74 checks 통과. 실제 게임 장착은 canonical getter로 통합. 최종 CI/실기기 검증 별도.

- 2026-12-01 STAT-001 순차 호환 수정(8d2ec32): 임시 검증용 provisional 무기를 smith 초기 stock에서만 제외. 기존 ITEM-001 소유권, 경제 정책 및 blocked 잔여 작업은 그대로 유지. 실제 경제 전체 회귀는 별도 TODO. 임시 장비는 게임 진행 및 거래 밸런스 확정 아님.

### 가방·채집 모델 썸네일 (2026-12-04)

- 등록된 무기 10종과 채집물 13종을 실제 게임의 장착 메시와 채집 메시에서 렌더하고, 투명 WebP를 가방 슬롯·상세 및 채집 안내·획득 알림의 공용 아이콘 조회에 연결했다. 모델이 없는 항목은 등록된 기본 아이콘을 사용한다.
- 모바일 세로 Chromium에서 길뚝쑥 채집 전 안내, 실제 줍기 알림, 가방에 들어온 채집물, 훈련용 목검 슬롯·상세의 이미지를 디코드하여 확인했다. PWA 썸네일 23종 저장 및 오프라인 응답, 코어 27/27, 번들 일치 검사 PASS.
