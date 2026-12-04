# Skeleton proportions

## Current design targets — 2026-12-04

Authoritative forward-looking proportion targets: [body-targets.json](body-targets.json). These supersede the historical studies below as design targets, not as records of actual mesh dimensions. The user specified low-rank at 85% original scale and high-rank at seven heads. Mid-rank stage 1 stays unchanged pending review.

| Bare dimension | Low | Mid | High |
|---|---:|---:|---:|
| Height (m) | 1.156 | 1.615 | 1.900 (provisional) |
| Skull height (m) | .346 | .301 | .271429 |
| Head count | 3.34 | 5.36 | 7.00 |
| Shoulder pivot span / height | 15.8% | 18.4% | 23.5% (provisional) |
| Shoulder pivot height / height | 62.7% | 73.7% | 77% (provisional) |
| Hip pivot height / height | 35.0% | 43.6% | 48% (provisional) |
| Knee pivot height / height | 22.5% | 25.7% | 26% (provisional) |

Measurement convention: actual bare mesh, rest-pose floor to skull apex divided by actual skull mesh vertical extent. Exclude helmet and equipment. High-rank acceptance: 7.00 ± 0.05 heads; provisional height 1.900 ± .005 m. The historical deleted high GLB at `c7002d51` was measured from its accessor bounds and translation hierarchy: 1.956691 m height, .390662 m skull height, **5.00865 heads**. It did not satisfy seven heads. A global scale cannot correct that ratio. High normalized landmarks are unapproved estimates from the supplied clothed illustration; no claim of exact reference fidelity. No new geometry or runtime changes in this revision. Stage 1 remains proportion alignment before stage 2 anatomical sculpting.

## Mid-rank body study v2 (2026-12-04)

Independent review prototype based on the original low-rank gameplay rig. The previous mid body is shown for historical comparison. Source: guard blob `d4c70814a1948bd7b72396d16f4ccda54a600a43`. Generate with `node docs/references/skeleton-proportions/mid-study.mjs` from repo root. Output: [GLB](skeleton_mid_study.glb), [comparison render](mid-study-comparison.png). Columns left to right: low source, previous mid, new mid. Top: front; bottom: side. Same scale, same rest pose, CPU rasterized original vertex colors and transformed normals (not game shader).

| Bare dimension (m) | Low | Previous mid | New mid |
|---|---:|---:|---:|
| Height | 1.360 | 1.630 | 1.620 |
| Skull width | .536 | .509 | .357 |
| Skull height | .407 | .387 | .305 |
| Skull depth | .440 | .418 | .290 |
| Hip pivot above sole | .476 | .639 | .763 |
| Shoulder pivot span | .215 | .288 | .263 |
| Femur pivot distance | .176 | .246 | .320 |
| Tibia pivot distance | .225 | .316 | .379 |

New skull width varies vertically rather than uniform scale; thigh, shin, upper arm, forearm, shaft and joint girth have independent deformation parameters. Existing 41 nodes, 20 meshes, 10,271 vertices, index and vertex color bytes retained; positive sampled Jacobians, recomputed normals and bounds, zero sole elevation PASS. Front/side inspection shows a more slender body; skull remains stylized and jaw/eye contour and rest-pose arm silhouette are not yet approved. No equipment, motion, game-shader, browser or mobile check performed. Do not treat as production approved or replace gameplay model until review.

## Stage 1 — Mid-rank proportion alignment (2026-12-04)

The user agreed to separate proportion alignment from local shape sculpting. The v2 study is historical and was rejected as a finished body; its direction alone was accepted. Stage 1 uses the original low rig, not the v2 mesh. It retains the source facial structure, rib/hip shapes, and rest pose; skull dimensions are adjusted with constant axis scales (no height-dependent taper), while limbs receive independent length and constant cross-section adjustments with endpoint-aware interpolation. Stage 2 will reshape each anatomical part separately after proportion review.

Reference: supplied three-tier illustration. Mid bare skull top is occluded by helmet; shoulders and hips are partly obscured; pose is not orthographic. Approximate projected landmarks: sole y293, inferred skull top y60, shoulder y123, hip y190–195, knee y230–234. Thus hip/height ~42–45%, shoulder ~73%, knee ~25–27%, skull height ~18–20%. These are estimates, not measured 3D anatomy. Retain provisional 1.615 m bare height for this study; the reference's 1.66 m helmet-inclusive extrapolation does not establish exact bare stature. Depth and rest-pose splay remain inferred.

| Metric | Previous v2 | Stage 1 |
|---|---:|---:|
| Height | 1.620 m | 1.615 m |
| Head width / height | 22.1% | 19.9% |
| Head height / height | 18.8% | 18.7% |
| Shoulder pivot span / height | 16.2% | 18.4% |
| Shoulder pivot height / height | 73.8% | 73.7% |
| Hip pivot height / height | 47.1% | 43.6% |
| Knee pivot height / height | 28.0% | 25.7% |
| Femur length | .320 m | .299 m |
| Tibia length | .379 m | .334 m |

[Stage 1 GLB](skeleton_mid_proportion.glb) · [front/side comparison](mid-proportion-comparison.png), columns low source / v2 / Stage 1. Generate with `node docs/references/skeleton-proportions/mid-proportion.mjs`. CPU rasterization of actual mesh, not the game shader. 10,271 transformed vertices, source hierarchy, index and color bytes unchanged, positive sampled Jacobians, sole elevation ~0: PASS. Front/side proportion comparison rendered: PARTIAL (occlusion and unapproved artistic estimates). Shape detail, pose, game lighting/animation, browser and devices NOT RUN. No runtime replacement, equipment, high forms or habitat changes.

## Stage 1 — Three-tier actual proportion comparison (2026-12-04)

[Low GLB](skeleton_low_proportion.glb) · [Mid GLB](skeleton_mid_proportion.glb) · [High GLB](skeleton_high_proportion.glb) · [Same-scale comparison render](tier-proportion-comparison.png). Columns low/mid/high; rows front/side/three-quarter. This is a CPU rasterization of actual GLB mesh vertices, normals and colors, not game lighting. Generate low/high and validate all three from repo root with `node docs/references/skeleton-proportions/tier-proportion.mjs`. Mid GLB stays byte-identical. The source guard GLB and gameplay remain unchanged.

| Actual bare mesh measure | Low | Mid | High |
|---|---:|---:|---:|
| Height (m) | 1.155960 | 1.614538 | 1.900506 |
| Skull height (m) | .345899 | .301136 | .271429 |
| Heads | 3.34190 | 5.36150 | 7.00186 |
| Skull width (m) | .455826 | .321759 | .256500 |
| Shoulder span / height | 15.82% | 18.39% | 23.49% |
| Shoulder pivot height / height | 62.73% | 73.66% | 77.01% |
| Hip pivot height / height | 35.01% | 43.61% | 48.01% |
| Knee pivot height / height | 22.50% | 25.70% | 26.02% |
| Ankle pivot height / height | 6.51% | 5.77% | 8.52% |

Low uniform vertex and translation scale .85; high solves limb lengths, rib/waist heights, head dimensions and shoulder span from body-targets.json. Positive sampled Jacobians for high (10,271 vertices), source joint hierarchy and vertex colors/indices preserved across all three, sole elevation near zero, height/heads tolerances and high normalized landmark tolerances PASS in isolated JS execution. The high arm lengths, depth, cross-section and remaining non-target widths are provisional modeling decisions. The three-view comparison shows the requested size/rank direction, but high foot height and bulky stylized ribs, facial and joint forms still require local sculpting. Art approval PARTIAL; game shader, motion, browser, device and full repository infrastructure verification NOT RUN. No restoration of removed runtime variants or habitats.

## High rank — existing-mesh reference refinement (2026-12-04)

User explicitly requires deformation of existing parts only, no added bones, replacement meshes, or new topology. The supplied bare master-rank turnaround supersedes the earlier armored concept for visual landmarks; retain agreed 1.90 m / 7 heads rather than the sheet's illustrative 1.36 m scale. Approximate projected front landmarks: top y101, sole y604, shoulders y222, hips y342, knees y444, ankles y559, elbow y300, wrist y365; shoulder pivot span ~97 px, skull width ~75 px. Manual estimates, not exact 3D reconstruction. The sheet's text shoulder width includes outer silhouette rather than pivot span; illustration prioritized.

[Before / pass 1 / pass 2 actual model render](high-reference-comparison.png) (front, side, three-quarter; CPU rasterization, same scale). [Final review GLB](skeleton_high_reference.glb); [pass 1](skeleton_high_reference_pass1.glb). Generate in order from root: `node docs/references/skeleton-proportions/high-reference-pass1.mjs`, then `node docs/references/skeleton-proportions/high-reference-refine.mjs`. Both passes start from the unchanged high proportion GLB. No new vertices, triangles, nodes, parts, or colors. The arm rest pose is lowered toward the reference for comparison; animation compatibility is not established.

| Actual mesh measure | Before | Pass 2 |
|---|---:|---:|
| Height (m) | 1.900506 | 1.900000 |
| Heads | 7.001864 | 7.000000 |
| Skull width (m) | .256500 | .280868 |
| Shoulder pivot span / H | 23.49% | 19.80% |
| Shoulder pivot Y/H | 77.01% | 76.40% |
| Hip pivot Y/H | 48.01% | 51.80% |
| Knee pivot Y/H | 26.02% | 31.80% |
| Ankle pivot Y/H | 8.52% | 8.80% |

Pass 1 reduces cage width/height and pelvis width, separately deforms the existing connected spinal components, adjusts skull width and orbit neighborhood, limb axes, proportions and foot shape. Actual render review: body closer to front turnaround, but orbits still large and limb-end/shaft distinction weak. Pass 2 slightly widens and deepens cage, further adjusts orbit and lower-face proportions, pelvis taper, shaft/end thickness, foot contour. Both preserve source mesh definitions, joint hierarchy, index and color bytes, buffer length, 10,271 vertices and 20,402 triangles. Finite geometry, index range, unit normal tolerance, positive sampled Jacobians (pass 2 minimum .524), ground and 7-head checks PASS; 24 pre-existing near-zero-area triangles unchanged. Visual PARTIAL: original tooth, rib and foot shapes remain recognizably different from reference; no new geometry permitted. Depth and local thickness factors are artistic estimates. Game shader, animation, intersection testing, real browser/device and full infrastructure NOT RUN. Other tiers and runtime untouched, including unrelated world changes.

## High rank — user-marked local adjustment (2026-12-04)

From the user's red/blue/green/orange annotated front view: red/blue upper chest arch raised at center, sides retained; green bidirectional arrow interpreted provisionally as shortening the exposed lumbar gap by lowering the lower rib shell (spine/pelvis pivots unchanged); orange upper femur broadened medially; red foot lowered and toe silhouette widened. No other body parts intentionally modified. Both passes start from skeleton_high_reference.glb. First render's arch was too peaked; second pass softens and broadens the arch, slightly increases proximal femur flare. Ankle lowered by 38 mm, shin geometry and ankle pivot adjusted together to retain floor and overall height.

[Before / pass 1 / pass 2 render](high-annotated-comparison.png), front/side/three-quarter, same scale CPU rasterization. [Review GLB](skeleton_high_annotated.glb). Reproduce pass 1 via `node docs/references/skeleton-proportions/high-annotated-pass1.mjs`, then pass 2 via `node docs/references/skeleton-proportions/high-annotated-refine.mjs`. Height 1.900 m, 7.000 heads, ankle Y/H 8.8% → 6.8%; head/shoulder/hip/knee unchanged. Existing 10,271 vertices / 20,402 triangles, original index/color bytes and hierarchy preserved; finite values, normalized normals, positive sampled Jacobians (min .773), no increase in 24 pre-existing tiny triangles. Geometry PASS; visual PARTIAL. Green arrow interpretation and exact deformation magnitudes provisional; no game animation, shader, intersection, browser or device validation. Existing runtime and other tiers preserved.


## High rank — eight-head lower-body review (2026-12-04)

User reports the seven-head render looks like six heads; requests exploring eight heads, increasing physical stature and prioritizing lower-body balance. The new independent review target is 2.10 m / 8 heads (exact height and landmarks provisional). The previous 1.90 m / 7-head source and its generators remain unchanged. [Review GLB](skeleton_high_eight_head.glb) · [actual before/after render](high-eight-head-comparison.png) (left old, right new; front/side/three-quarter; same world scale). Generate using `node docs/references/skeleton-proportions/high-eight-head.mjs`.

| Bare rest-pose metric | 7-head source | 8-head review |
| --- | ---: | ---: |
| Height | 1.900 m | 2.100 m |
| Skull height | .27143 m | .26250 m |
| Heads | 7.000 | 8.000 |
| Hip Y/H | 51.8% | 56.82% |
| Knee Y/H | 31.8% | 32.38% |
| Femur pivot distance | .3844 m | .5158 m |
| Tibia pivot distance | .4801 m | .5544 m |
| Femur/tibia | .801 | .930 |

Added length primarily to femur rather than uniformly stretching legs; narrowed knee/ankle stance and foot width by 9% / depth by 5%; kept feet height, pelvis, torso and arm mesh positions/normals unchanged locally. Skull uniformly scaled to 96.71% about its lower Y bound, preserving its existing shape. No new geometry or parts. Actual isolated JS checks: 10,271 vertices / 20,402 triangles, unchanged topology, named hierarchy, indices and vertex colors; finite geometry, unit normals, ground and 8-head ratio PASS; min sampled Jacobian .8645; 24 pre-existing near-zero faces unchanged. Three-view CPU render inspected; longer-legged silhouette and reduced thigh/shin disparity visible. Visual PARTIAL: relatively narrow shoulders and short-looking arms remain possible tradeoffs; user review required. Game shader, animation, intersection, browser/device and infrastructure checks NOT RUN. Other ranks and runtime unchanged.


## High rank — form refinement without species redesign (2026-12-04)

User accepts the eight-head proportion direction but requests stronger upper-rank presence without a new jaw or substantial species changes. Plan: preserve 2.10 m, eight heads, all part identities, colors, ground and lower-body pivots; expand shoulder span and upper rib cage, gently taper lower ribs, refine existing skull contours only, vary shaft curvature and thickness, slightly adjust pelvis outline and arm rest posture. Both passes start from the approved-direction eight-head review GLB, not each other. [Three-view before / pass 1 / pass 2](high-form-comparison.png) · [same-scale low/mid/high comparison](high-form-tier-comparison.png) · [pass 2 GLB](skeleton_high_form.glb) · [pass 1 GLB](skeleton_high_form_pass1.glb). Generate from root via `node docs/references/skeleton-proportions/high-form.mjs`.

| Metric | Before | Pass 1 | Pass 2 |
| --- | ---: | ---: | ---: |
| Height | 2.10 m | 2.10 m | 2.10 m |
| Heads | 8.00 | 8.00 | 8.00 |
| Shoulder pivot span | .3762 m | .4262 m | .4322 m |
| Skull width | .27163 m | .27747 m | .27986 m |
| Hip Y/H | 56.82% | 56.82% | 56.82% |

Pass 2 selected provisionally after actual render inspection: wider shoulders (+14.9% pivot span), upper cage lateral deformation up to 20% with central fade, lower taper up to 3.5%, slightly more shaft mass and curvature than pass 1. Existing orbital neighborhood displaced by up to 4 mm, skull dome/cheek modulation up to 3.5%; no jaw, new teeth, parts or material edits. Existing arms lowered toward body and lengthened modestly (16 mm vertical component per upper/lower arm segment); legs retain all pivot positions and foot geometry. Both retain 10,271 vertices, 20,402 triangles, mesh definitions, node hierarchy, indices and color bytes; 7,944 vertices deformed. Geometry checks PASS (finite, normals, ground, head count, locked pivots/meshes, positive sampled Jacobians min .9002 pass 2, same 24 tiny faces). CPU render review PARTIAL: broader upper-body silhouette and species resemblance visible; local skull and bone-detail changes intentionally subtle, rest pose still symmetrical. Game shader, intersection, equipment/grip, animation, browser/device and infrastructure NOT RUN. User visual approval pending. No runtime changes or changes to low/mid variants.


## Minor low/mid rank adjustment (2026-12-04)

User requested slightly shorter low rank and slightly thicker mid-rank leg bones. Independent review candidates: [low GLB](skeleton_low_minor.glb), [mid GLB](skeleton_mid_minor.glb), [before/after](low-mid-minor-comparison.png) (low before/after, mid before/after), [three-tier same-scale render](tier-minor-comparison.png). Reproduce with `node docs/references/skeleton-proportions/tier-minor.mjs`. Low: uniform .95 scale of previous low, 1.15596→1.09816 m, 3.34190 heads unchanged; all pivot positions uniformly scaled, normals unchanged. Mid: radial expansion around existing femur and tibia axes, 4% at ends to 12% at shaft midpoint; 1.61454 m / 5.36150 heads and all joint pivots unchanged. No other mid mesh or normal changed. Both retain 10,271 vertices and 20,402 triangles, original hierarchy/index/color bytes, unit normals, finite coordinates, floor and 24 pre-existing tiny faces. Minimum sampled Jacobians .85737/1.08160 respectively. Geometry PASS, actual three-view CPU render inspected, visual PARTIAL (intentionally small adjustments). High rank unchanged; runtime, game shaders, animation, equipment, intersection, browser/device and infrastructure NOT RUN. Exact scale and radial factors provisional pending review.


## Mid rank — femur shaft follow-up (2026-12-04)

User reports thighs remain too thin. [Mid GLB](skeleton_mid_femur.glb) · [before/after](mid-femur-comparison.png) · [three-tier comparison](tier-femur-comparison.png). Generate using `node docs/references/skeleton-proportions/mid-femur.mjs`. From previous mid minor GLB, radial expansion peaks at additional 35% in femur shaft, fades to zero at joint centers; tibia and every other mesh unchanged. Mean sampled radius in central 40–60% of femur axis increases from 26.06 to 35.05 mm (~34.5%). Height 1.61454 m, 5.36150 heads and all pivots unchanged. 1,118 vertices modified, 10,271 total / 20,402 triangles, hierarchy/colors/indices preserved, finite and normal checks PASS, minimum sampled Jacobian .9681, 24 tiny faces unchanged. Actual three-view CPU comparison inspected; visual PARTIAL pending user review. Low/high and runtime untouched. Game shader, intersections, animation, equipment, browser/device and infrastructure NOT RUN.


## High rank — painterly surface palette study (2026-12-04)

User reports the approved-direction form feels smooth, homogeneous and unlike the game's anime/painterly direction. Independent color-only A/B study from `skeleton_high_form.glb`: [original / warm ivory / cooler ivory comparison](high-painterly-comparison.png), [warm GLB](skeleton_high_painterly_1.glb), [cool GLB](skeleton_high_painterly_2.glb). Reproduce using `node docs/references/skeleton-proportions/high-painterly.mjs`. Existing vertex luminance structure mapped through two five-stop display-space ramps with surface-local broad plane accents, converted back to linear glTF exactly once. Deep dark vertices (289) unchanged, 9,982 recolored; no new vertices, texture, mesh, normal or joint changes; all non-color binary bytes unchanged. Material roughness .84→.97, metallic zero; the shared bone shader does not necessarily consume roughness. Height 2.10m / 8 heads and geometry metadata unchanged. CPU comparison uses identical lighting for all three; palette separation visible but the surface still reads smooth and the two variants are close. Color-only technical PASS; art PARTIAL. No invented cracks, geometry sculpting or hard normal edits in this isolation pass. Existing painterly bone profile inspected, not executed; actual game shader and world/character comparison, device and infrastructure NOT RUN. No runtime or lower-tier changes. Further work should test the existing bone shader in-game before changing normals/geometry, and if needed add deliberate localized surface planes rather than random noise.
