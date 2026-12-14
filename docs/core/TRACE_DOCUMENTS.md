# 공용 TRACE 문서 색인

현행 상태·다음 작업은 [SHARED-001](../tasks/active/SHARED-001.md)과 [TODO](TODO.md)로만 라우팅한다. 원래 증거는 [고정 SHA 보관 색인](../tasks/archive/SHARED-001-history.md)에서 필요할 때 조회한다. 과거 문서의 next, 과거 FAIL/PASS, 실험 호환성은 최신 목표를 지시하거나 현재 결과를 보증하지 않는다.

[기계 색인](TRACE_DOCUMENTS.json)은 기존 main의 127개 Markdown/JSON/CSV 및 루트 진입 문서의 원래 경로와 blob을 추적한다. 기존 문서 및 역사적 검증 근거는 보존한다. 새로운 실행·데이터·플랫폼의 우선 계약은 [공통 개발 기반](DEVELOPMENT_BASE.md)이다.

| 책임 | 공용 진입점 | 기존 제작/검증 증거 |
|---|---|---|
| 제품 범위·실행 | [개발 기반](DEVELOPMENT_BASE.md), [시스템 등록](SYSTEM_REGISTRY.json) | [기존 구조](../STRUCTURE.md), [콘셉트](../../세른벨드_게임_컨셉_종합.md) |
| 계약·데이터 | [산출물](../contracts/DELIVERABLES.md), [아이템](../contracts/SHARED_ITEMS.md), [생활 세계](../contracts/LIVING_WORLD.md), [대화](../contracts/NPC_DIALOGUE.md) | 기존 소스·카탈로그 |
| 모델·건축 | [보존 원장](ASSET_PRESERVATION.md), [제작](../workflows/MODEL_ASSETS.md), [건축](../contracts/ARCHITECTURE_BROKEN_COLOR.md), [실내](../contracts/BUILDING_INTERIOR.md) | [선례](../references/INDEX.md) |
| 캐릭터·이동 | [리그](../contracts/CHARACTER_RIG.md), [의상](../workflows/CLOTHING.md), [물리·모션](../contracts/MOTION_INTERACTION.md), [캐릭터](../CHARACTERS.md), [눈](../CHARACTER_EYES.md) | 기존 스튜디오/회귀 |
| 표현 | [UI/UX](../UI_UX_DESIGN_GUIDELINES.md), [UI 절차](../workflows/UI_UX.md), [회화 렌더](../contracts/PAINTERLY_RENDERING.md) | 기존 CSS/HTML/SVG/셰이더 |
| 생활 콘텐츠 | [생활 제작](../workflows/LIVING_WORLD_CONTENT.md) | 경제·대화 기록 |
| 품질·플랫폼 | [검증](../validation/VALIDATION_POLICY.md), [디버깅](../workflows/DEBUGGING.md), [지식](../knowledge/INDEX.md) | [웹 PWA](../PWA.md), 기존 CI |
| 작업 | [TRACE](INFRASTRUCTURE_SPEC.md), [작업 색인](../tasks/INDEX.md), [SHARED-001](../tasks/active/SHARED-001.md) | [브랜치 경계](TRACE_BRANCH.json) |

웹 API·실행 명령은 플랫폼별 구현/비교에 한정한다. 기존 승인 수치·게임 의미·원본은 유지한다. 카엘 등 퇴역 콘텐츠는 역사적 fixture로만 유지한다. 새로운 작업은 sernbeld_main의 TRACE와 실제 등록 경로를 사용하고 검증된 시점에 갱신한다. HTML/Three 제작 도구 자체를 제거하지 않는다.
