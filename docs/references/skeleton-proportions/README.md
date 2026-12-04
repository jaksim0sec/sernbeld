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

## Stage 2 — High-rank iterative anatomical study (2026-12-04)

[Actual before / pass 1 / pass 2 comparison](high-shape-comparison.png): front, side, three-quarter, common scale. [Pass 1 model](skeleton_high_shape_pass1.glb), [pass 2 model](skeleton_high_shape_pass2.glb). Pass 1 is retained as evidence, not an approved asset. Reproduce with `node docs/references/skeleton-proportions/high-shape-study.mjs` and `node docs/references/skeleton-proportions/high-shape-refine.mjs` from repo root. Stage 1 and runtime remain unchanged.

| Criterion | Stage 1 | Pass 1 | Pass 2 |
|---|---:|---:|---:|
| Bare height (m) | 1.900506 | 1.900247 | 1.900228 |
| Head count | 7.001864 | 7.000912 | 7.000841 |
| Shoulder pivot Y/H | 77.01% | 78.00% | 78.00% |
| Hip pivot Y/H | 48.01% | 49.01% | 49.01% |
| Knee pivot Y/H | 26.02% | 30.51% | 31.01% |
| Ankle pivot Y/H | 8.52% | 6.51% | 6.51% |

Pass 1: shorten femur/lengthen shin by solving pivots; flatten foot height; replace merged ribs and pelvis with separate swept rib arches, sternum and paired pelvic openings; retain and locally deform skull, add lower jaw and teeth. Actual render review: cage too horizontal and thin, pelvis resembles open rings, new sweep winding inward; lower face/neck transition visibly awkward.

Pass 2: reverse new sweep winding, change rib paths and thickness, rebuild vertebral core and local segments, form broad flattened iliac blades plus lower openings/pubis, soften jaw spacing and improve occipital/neck attachment, add distinct forearm and lower-leg secondary shafts, narrow feet and taper primary shafts. Actual render review: better lower-body balance and readable separate ribs, pelvis now has surface mass. Still stylized source cranium/orbits and hands/feet, chest remains regular and side jaw/neck continuity and neutral arm stance need refinement; no claim of fidelity to occluded reference. 17,995 vertices / 35,619 triangles; 16 triangles below 1e-10 area magnitude threshold (not repaired); finite positions/normals, valid index ranges, normals unit within .02, unchanged named node hierarchy, ground and proportion tests PASS in isolated JS. New geometry is a topology change, not guaranteed watertight or intersection-free; original colors retained on copied meshes, new geometry uses sampled-style bone colors. Higher triangle count and no real device/browser/animation/game-shader or full infrastructure validation: NOT RUN. No changes to other tiers or runtime. Visual assessment PARTIAL.
