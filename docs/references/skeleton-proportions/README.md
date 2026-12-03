# Skeleton proportions

The ground-up rigid rig in `assets/models/skeleton/skeleton_guard.glb` is the low rank reference (blob `d4c70814a1948bd7b72396d16f4ccda54a600a43`, approved bone colors). `comparison.png` shows the original mid and high proportion study in the same orthographic scale. Runtime meshes are in `assets/models/skeleton/`.

| Form | Bare height |
|---|---:|
| Low | 1.36 m |
| Mid | 1.63 m |
| High | 1.957 m |
| Tomb warden | 3.358 m |
| Last king | 2.146 m |

The source vertex colors, topology and named rigid joint hierarchy carry over. Shaft lengths change along the child-pivot axes while preserving the endpoints. Shaft cross-section, pelvis, ribcage, skull, hand and foot sizes are set independently. Each variant retains 41 nodes, 20 meshes and 10,271 vertices. The generator checks for a positive deformation Jacobian at every vertex, updates normals and position bounds, and aligns the soles to the ground.

From the repository root, run `node docs/references/skeleton-proportions/deform.mjs assets/models/skeleton/skeleton_guard.glb assets/models/skeleton`. The original GLB is the generator input and is preserved. See [BONE-001](../../tasks/active/BONE-001.md) for runtime validation and open art and device checks.
