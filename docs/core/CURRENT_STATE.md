# 현재 구현과 기준 자료

**현행 기준 2026-12-15 / product 53527b4**. 현재 브랜치는 sernbeld_main, 기존 main은 원본 제품 비교 기준(관측 302f6ea). 실제 구현 증거와 다음 행동의 원본은 [SHARED-001](../tasks/active/SHARED-001.md), 시스템별 소스는 [registry](SYSTEM_REGISTRY.json), 공용 계약은 [개발 기반](DEVELOPMENT_BASE.md)이다. 이전 [main 상세 상태 및 제작 기준](https://github.com/jaksim0sec/sernbeld/blob/53527b4b0b1c9a4fa80a78318f09869e248bcad6/docs/core/CURRENT_STATE.md)은 역사적 비교 자료이며 현재 브랜치 이식 증거가 아니다.

| 영역 | 관측된 구현과 경계 | 소스·계약 |
| --- | --- | --- |
| 공용 권위 | C++ static library, native/WASM/NDK hosts, Session, stable registry and save; diagnostic host is not full game | [CMake](../../CMakeLists.txt), [Session](../../game/application/session.cpp) |
| 이동/충돌/리그 | 기존 V1 보존 기준과 실제 원본 비교; 남은 자세/곡면/실기기 품질은 T2 | [locomotion](../../game/world/locomotion.cpp), [motion contract](../contracts/MOTION_INTERACTION.md), [rig](../contracts/CHARACTER_RIG.md) |
| 월드 및 표현 | 원본 region Web host, terrain/LOD/chunks and town; Android full region not established | [Web](../../platform/web/preview.mjs), [world presentation](../../platform/web/world-presentation.mjs), [Android](../../platform/android/app/src/main/java/dev/sernbeld/authority/AuthorityActivity.kt) |
| 생활·경제 | Ledger and source scheduler in Session; scoped native and host interaction evidence; full source roster/requests/social/world integration open | [ledger](../../game/items/ledger.cpp), [living contract](../contracts/LIVING_WORLD.md) |
| 전투 | Experimental combat authority and isolated fixtures integrated in one Web region; owner requested design reset; no production combat approval | [encounter](../../game/combat/encounter.cpp), [T5](../tasks/active/SHARED-001.md#t5--combat-vertical-slice-m5) |
| UI / map | Partial region HUD and map, diagnostic host; original complete menus and UI parity not established | [region HUD](../../platform/web/region-hud.mjs), [UI contract](../UI_UX_DESIGN_GUIDELINES.md) |
| 저장/기기 | Versioned canonical saves and replay exist; fixture vs product compatibility to be separated after scope decision; actual S22 full product performance not established | [save](../../game/persistence/session_save.cpp), [validation](../validation/VALIDATION_POLICY.md) |

Latest product CI [49343747943](https://github.com/jaksim0sec/sernbeld/actions/runs/49343747943) 8/8 jobs PASS, including offline full region HTML. It does not establish full-game parity, physical device performance or owner approval. Do not duplicate changing test lists here. [TODO](TODO.md) routes current priorities.

## 공용 기반의 현재 진입점
[작업 색인](../tasks/INDEX.md), [문서 색인](TRACE_DOCUMENTS.md), [자산 원장](ASSET_PRESERVATION.md), [지식](../knowledge/INDEX.md), [선례](../references/INDEX.md). Existing main authoring and original assets remain reference/protected; old proposed plans are not live instructions.
