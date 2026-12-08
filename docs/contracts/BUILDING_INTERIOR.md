# Building interior runtime — T1 foundation

## sernbeld_main 적용 경계

A02/F01. 실내 논리 활성, 충돌, 표현 가시성, 리소스 수명을 분리한다. 미터·Y-up·yaw·local door/room bounds·포탈·지연 해제 의미를 유지한다. 시야/카메라 질의와 GPU 로딩은 어댑터 책임이다. 기존 JS API는 비교용이며 가시성이 게임 상태를 삭제하지 않는다.

아래 원래 계약의 수치·승인·검증 기록은 그대로 계승한다. 이전 플랫폼의 경로/API와 구현 상태는 기준 구현·증거에 한정한다. 위 적용 경계와 [공통 개발 기반](../core/DEVELOPMENT_BASE.md)이 새 구현의 실행 우선 기준이다.


Status: implemented independent manager, no live building registration yet. T2 is guild asset and town adapter. Existing WORLD-002/NPC-004 own town-v14.js; do not modify their files as part of this isolated foundation.

## Contract
- `src/world/building-interior.js` exports `createBuildingInteriorManager` and `sampleBuildingInterior`. Coordinates are world metres, seconds for timing; bounds use local half-extents and Three Y-up yaw. Door positions use building-local coordinates. Camera visibility is supplied by adapter (conservative aperture/frustum test, not per-frame raycast). For complex rooms use a custom sample callback with true room volume and portal proximity.
- register({id, sample(context), loadFull, loadProxy?, mapping?, onMode?, onError?}) returns unregister. Loader returns an initially detached/hidden resource with setActive(bool), dispose(), optional update(dt,context). Deactivation must detach from rendered hierarchy and stop animation/shadow/light candidates; disposal releases owned resources only, not shared textures/materials. No NPC or collision mutation. Proxy and full are separate resources; fallback stays visible until ready. onMode controls exclusive facade/mapping/real window representation. Mapping shader is NOT implemented here.
- Modes 0 facade, 1 mapping, 2 proxy, 3 full. Distance enter/exit 45/55, 20/26, 8/12 m; door prefetch 30/36 m, inside/near door overrides view. Update evaluation at 5 Hz, active-only animation tick; loading cap 2, idle cache cap 4 and 60s expiry; failed load retry 5s. Values provisional; active/prefetched resources not counted as idle cache. Pending results are disposed after unregister/unmount; no force cancellation of underlying loader. On teleport use update(context,now,{force:true}); on region suspension/resumption call suspend/resume, on unmount dispose. No buildings registered means no loads.
- T2: instantiate once per town in createTownV14Visuals, register guild after model placement using actual world bounds and doorway, connect gameplay update with camera/player, lifecycle and teleport. Keep collision independent, use existing four-light pool and shared Broken-color Oil pigments. Do not route blacksmith through this system until its open frontage is separately reviewed. Existing private houses stay untouched.
- T2 entry must retain current guild NPC and board anchors; no change to living-world schedule. Provide a visible fallback during load; ensure high-detail room ready before a player crosses the doorway (asset-specific prefetch measurement and entry transition policy).
- T1 validation: `node tests/building-interior.mjs` (same standalone suite executed in JS tool runtime before commit: 18 assertions). Browser, Three adapter, actual asset loading, gameplay, S22 and full CI not run. No claim of runtime performance improvement until measured with registered assets.
