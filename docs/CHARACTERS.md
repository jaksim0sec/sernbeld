# Character assets and canonical skin

## sernbeld_main 적용 경계

B02/B04/E04/F01. 원본 남녀 studio-v1, 47본/30 얼굴 조절, 팔레트·피부/외형 프리셋·LOD·의상 바인딩과 프로필 형식을 보존한다. 구형 여성 원본도 유지하되 현재 권위 모델로 승격하지 않는다. HTML/Three 스튜디오는 제작/검수 환경이며 생성 자료와 포즈 의미를 공용 exporter 및 런타임에 연결한다. WebGL 한도 및 PWA는 기존 백엔드의 구현/검증 결과다.

아래 원래 기록의 수치·승인·검증 범위는 그대로 계승한다. 기존 플랫폼 경로/API는 해당 환경의 비교 구현·증거에 한정한다. 위 공용 적용 경계가 신규 실행에 우선한다.


**Shared body (2026-12-23).** Every player, resident and opponent now uses one shared body with the original topology, bones and face controls; see the [rig contract](contracts/CHARACTER_RIG.md#shared-body-2026-12-23-owner-instruction). Sections below that describe separate male and female studio-v1 surfaces are the history of the source data.

Character resources are separate from world shaders and from the monolithic running `game.js`.

For current player and NPC work start at [Active character runtime](#active-character-runtime) and the [rig contract](contracts/CHARACTER_RIG.md). The registered female asset below is the earlier standalone model.

## Registered defaults

| Registry ID | Location | Status |
|---|---|---|
| `standard-toon-skin-v1` | `src/render/materials/standard-skin.js` | Canonical default skin for future humanoid model registrations |
| `female-base-v1` | `assets/models/characters/female-base-v1.mesh.json` | Available through the ESM loader |
| Female loader + pose rig | `src/entities/character/female-base.js` | Usable in a Three.js scene |
| Character registry | `src/entities/character/registry.js` | Resolves model and default skin IDs |

The female asset was extracted **without changing the geometry, topology, weights, bones or part palettes** from the uploaded file `세른펠드_여성원본_툰스킨_적용.html`. The exported JSON has the original five base64-packed typed arrays (`p`, `n`, `f`, `wi`, `ww`) and `bones`, `parts`, `hands` metadata.

- 34,812 vertices, 69,556 triangles, 17 original draw parts
- 47 articulated bones, including fingers, plus two hand grip metadata groups
- Original positions: signed 16-bit, scaled by `32 * 1428`
- Original normals: normalized signed 8-bit; local joint indices: unsigned 8-bit; bone weights: normalized unsigned 8-bit; face indices: unsigned 16-bit
- Each part has its own skinning palette of up to 16 bones; the loader preserves this for WebGL uniform limits

This is a **custom packed rig**, not a GLB, a Three.js `SkinnedMesh` skeleton, or a humanoid animation-standard retargeting format. The adapter creates one Three.js geometry plus solid and outline meshes per source part and updates their per-part matrices through `setPose`. It doesn't replace your original data or silently retopologize it.

## Standard skin (direct from supplied shader)

- View-space light: `(0.25, 0.62, 0.75)` normalized, independent of the scene sun angle
- Lit RGB: `(0.988, 0.847, 0.769)` (~`#FCD8C4`)
- Shadow RGB: `(0.914, 0.675, 0.596)` (~`#E9AC98`)
- Outline RGB: `(0.69, 0.44, 0.39)` (~`#B0705F`)
- Shade transition: `smoothstep(-0.215, -0.185, dot(viewNormal, light))`
- Rim: `0.04 * smoothstep(0.55, 0.75, 1.0 - abs(normal.z))` on lit side
- Inverted hull: front-face culling for the outline, with thickness `0.00085` in the original normalized local units
- Light-side facial appearance, no strong cast-shadows baked into the uploaded shader

This is a *character material*, not a global postprocessing filter. Facial mesh geometry, eyes, hair, and clothes should have independent assets/material assignment where appropriate.

## Example (future modular character system)

```js
import * as THREE from 'three';
import {loadRegisteredCharacter, DEFAULT_CHARACTER_SKIN}
  from './src/entities/character/registry.js';

const female = await loadRegisteredCharacter(THREE);
// Defaults: female-base-v1 + standard-toon-skin-v1
female.group.scale.setScalar(1.72); // Example world-size choice, not baked into asset
scene.add(female.group);
female.setPose({head:[20,0], upper_arm_left:[15,0]});
// When finished: scene.remove(female.group); female.dispose();
```

The loader accepts a `fetchImpl` for unit tests and a `pose` object. It uses the registered asset URL relative to the repository so a subpath deployment works.

## Active character runtime

The game imports the supplied neck-seam-fixed Character Studio through `studio-source.js`, `studio-geometry.js`, `studio-model.js` and `studio-integration.js`. `studio-v1.json.gz` holds both original body meshes and the editor data. The original 30 face controls, eyes, brows, mouth, ears and accessories remain available in the first-launch creator (`studio.html`). The older registered female asset above remains available as a standalone resource.

**Developer mode:** the creator footer opens a separate precision panel for all 30 existing face morphs, grouped by region, with sliders and editable numeric values (-1 to 1, step 0.001), undo, and JSON import/export. Exiting returns to the prior basic or advanced mode. JSON uses the existing `SERNBELD-Character/1` format and contains the complete character profile; mesh safety limits remain active. Body-rig proportions are not newly adjustable. The developer panel also has per-variant eye, brow, nose and mouth corrections: independent width/height, lateral spacing (mirrored for paired parts), vertical position and depth. The 11 authored corrections from `SERNBELD_character-3.json` (four eye variants and seven mouth variants) are registered once in `DEFAULT_FEATURE_ADJUSTMENTS`. All uses of those presets inherit the shared defaults, including NPCs; no face morph or selected appearance is registered again. Optional `featureAdjustments` keys in the existing JSON profile store only absolute overrides that differ from the registered defaults, so switching variants restores each variant’s correction and resetting returns to the registered values. Explicit identity values override nonidentity defaults; importing the supplied corrections does not apply them twice. Isolated registry/override tests PASS; actual geometry/browser tests are NOT RUN. Both preview and runtime use the same post-morph feature geometry function; the eye layers share a pivot and preserve surface-relative depth where sampled. Nose correction affects the nose overlay geometry, not the underlying mesh; use the existing nose morph controls to reshape the mesh. Geometry isolation and browser variant/JSON assertions were added; real asset execution and visual approval are NOT RUN in the connector environment. Mobile landscape/portrait interaction, JSON round-trip and normal-mode regression assertions were added to `tests/character-runtime-browser.mjs`; execution is NOT RUN in the connector-only editing environment.

The selected profile is stored in `Save.data.character`; `characterCreated` records completion, including for existing v1 saves that have not created a character yet. The player uses the actual 47-bone skinned body at the physics actor position. NPC gender is assigned through explicit cast/name metadata (with a stable fallback), and the name, ID and title seed a repeatable face profile. Equipment is parented to each real hand bone and the fingers close around the grip.

The creator and gameplay use the same facial feature meshes and colors. The canonical creator default is the supplied `SERNBELD_character-2.json` female profile (all 30 absolute morph weights, basic eyes, thin brows, cat mouth, porcelain skin, rose blush, #775e64 iris, no accessories). Both body selections use this facial starting shape; body selection still preserves the current face. The four face presets apply the previous presets' relative offsets to the new baseline, and individual-part reset returns its controlled weights to that baseline. Explicit saved profiles and seeded NPC appearance values remain unchanged. Full reset retains the selected body, as before. The profile and preset contract is covered by assertions in `tests/studio-model.mjs` and the fresh-game UI flow in `tests/character-runtime-browser.mjs`; full Node/WebGL execution remains NOT RUN in this connector-only environment. The reference-style eyes render the lash, iris and catchlight independently so iris tint and mirrored eye placement preserve the catchlight. Existing profiles keep their saved controls and selections.

The eight eye styles illustrated on the reference sheet use independent aperture contours, corner spacing and tapered lash weights. The regular open presets share a superellipse iris. Round has a taller profile. The aperture intersects these profiles, which keeps the iris proportions stable when the lids cover more of it. The screen-right catchlight uses the same mask. The studio and player use the same geometry, and the two additional closed presets retain their IDs and geometry.

Brows are selected independently. The studio applies each brow’s own geometry and face controls without reading the eye selection. In the comparison renders, Soft is selected for Default, Narrow and Half-lidded, Raised for Round, Worried for Drooping, Angled for Sharp, Straight for Neutral, and Thin for Smiling. That eye-reference pass did not change the base meshes, then-current face-control defaults or saved profile format; the subsequent canonical default update above changes only starting values, not the schema.

The travel menu contains **시점 전환** and **내 캐릭터**. First-person uses the original attack timing, wall retraction and camera recoil to drive the real arms; the old floating props stay hidden. Third-person animates the whole body and uses a collision-constrained camera boom without attack recoil. Movement camera motion remains controlled by the existing motion setting. First-person targets are adjusted to anatomical reach and viewport aspect ratio.

The service worker caches the creator, its modules and the compressed source so saved characters and character editing remain available offline after a complete online installation.

## Validation

`node tests/character-assets.mjs` uses the `three` package to check asset topology, rig palette counts, pose updates and the standard material factory.

`tests/character-fixture.html` and `tests/character-webgl.mjs` cover rendering in real Chromium WebGL when the development dependencies are installed. Desktop/mobile world regression remains in the existing workflow.

`node tests/studio-model.mjs` checks both original bodies, face deformation, bone skinning, grip and arm solving. `node tests/character-runtime-browser.mjs` exercises actual creation and reload, all 25 NPCs, hand-held weapon motion, first-person visible arm geometry, third-person framing and recoil isolation in landscape and portrait. The general UI regression tests complete the same creation flow before checking existing controls.

### Eye reference fidelity

The reference sheet and portrait recording were reviewed against the `bd2f3ea` baseline. Chromium WebGL front captures were aligned to each reference face using a single proportional scale fit to the crown, face width, nose and chin, with the centerlines matched. Eye enlargements and 50% overlays use that same transform. The second rendered iteration refined brow placement, lash tips and the lower aperture. In the female captures, the mean absolute eye-width / inner-gap error moved from 1.50 / 4.00 to 0.75 / 2.50 reference pixels. In the male captures it moved from 2.75 / 3.50 to 2.12 / 0.75. These measurements use the visible ink bounds of the left eye, doubled from the centerline for the gap. They supplement the full-face and enlarged comparisons.

**PASS** for Chromium visual checks of ten presets on both bodies from the front, quarter and side, and for custom iris color, glasses, nondefault socket controls and preset switching in the portrait game creator. Back-to-Default captures matched pixel for pixel. Editor and runtime feature positions matched, and Apply and reload preserved the full custom profile. The remaining differences include the narrower head silhouette and the painted reference’s softer skin and iris shading. The studio has static open and closed presets. Automatic blinking is unavailable for a live motion check.

Do not change the original mesh, reinterpret the skin colors, or silently apply the new material to terrain/architecture.
