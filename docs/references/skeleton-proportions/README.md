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
