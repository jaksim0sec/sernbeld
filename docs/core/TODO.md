# 세른벨드 전역 TODO — current priorities

이 문서는 실행 순서만 관리한다. 상태·증거·기술 지식은 각각 [현행 상태](CURRENT_STATE.md), [작업 기록](../tasks/active/SHARED-001.md), [지식](../knowledge/INDEX.md)에 둔다. 사용자의 최신 지시 우선. 전체 [2026-12-15 이전 TODO 원문](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/core/TODO.md)은 유실 없이 보존되며 아래 분류는 완료 선언이 아니다.

## 현재 우선순위
1. [SHARED-001 로드맵 A–F](../tasks/active/SHARED-001.md#engine-roadmap)의 첫 미충족 결과부터 진행한다. [공용 개발 기반 §3.1.1](DEVELOPMENT_BASE.md#311-공용-엔진-정상화-현재-구현과-목표-경계-2026-12-15): 목표 제품 의존성 기준으로 런타임 타깃·공용 제품 콘텐츠·권위 상태·플랫폼 실행을 연결한다. [SHARED-001](../tasks/active/SHARED-001.md)은 구현 증거·현행 체크포인트로 사용하고 기존 작업 순서를 자동 계승하지 않는다. 실제 제품 경로와 구조 차이로 다음 구현을 선정한다.
2. 승인된 이동·리그·카메라 보호: [T2](../tasks/active/SHARED-001.md#t2--authoritative-traversal-and-original-character-m2)의 실제 회귀 및 남은 기기 검증은 영향 범위에 맞게 수행. 이미 합격한 반복 작업은 원래 기준에 변화가 없으면 재개하지 않는다.
3. [T3/T4](../tasks/active/SHARED-001.md): 전체 지역·Android·NPC·경제·사회/지식·대화·지도·UI의 남은 제품 범위는 보존한다. 구조 개선과 실제 의존성에 따라 필요한 기능을 선택하고, 동작·성능을 측정한다.
4. T5 전투: **기존 방향 확장 보류**. 기획 재정립 전 전투 특화 모션/스킬/조작/전투 fixture 호환성은 자동 작업 대상 아님. 공용 기술은 보존. [현행 T5 상태](../tasks/active/SHARED-001.md#t5--combat-vertical-slice-m5).
5. 최종 제품 통합: 원본 주요 기능 보존 및 실제 Web/Android 품질, S22급 기기 측정, 저장 이관·배포 게이트는 제품 변경과 함께 해당 시점에 검증. M6/M7 전체 착수나 배포 전환을 이 목록만으로 승인하지 않는다.

## 별도 후보·상속 백로그 (자동 재개 금지)
기존 main의 미완료 과제는 [이전 TODO 원문](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/core/TODO.md)과 [기존 작업 색인](../tasks/INDEX.md)에 보존한다. 실제 현재 월드 필요성과 사용자 승인에 따라 선택한다. 기존 작업 주소·미완료 게이트를 완료로 변경하지 않았다.
- World/render/UI: WORLD-002, RENDER-001, CONTROL-001, UI-11260149, PERF-001; 지도, HUD/SEED, PWA, 실기기·렌더 비용.
- Actors/content: NPC-004, NPC-11252115, NPC-11252342, ITEM-001, QUEST-001; 기존 의상/헤어/인체/에셋 및 콘텐츠 후보: GARMENT-001, HAIR-11260710, BONE-001. BONE 전투 및 STAT-001/SKILL-001의 전투 설계는 보류.
- 지식·제작: 기존 [선례](../references/INDEX.md), [지식](../knowledge/INDEX.md), [보존 원장](ASSET_PRESERVATION.md). 개발 연구 및 승인 원본은 삭제하지 않는다.
