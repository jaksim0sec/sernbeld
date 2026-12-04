# Skeleton proportions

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
