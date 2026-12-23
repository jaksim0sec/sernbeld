# 기준 캐릭터와 리그 계약

## sernbeld_main 적용 경계

B02/B04/F01. studio-v1의 47본 이름·순서·계층, 기준 프레임, 발 기준 1.76m, 원본 정점/토폴로지, 얼굴 및 LOD·가중치·팔레트·의상 가림 계약을 보존한다. 공용 데이터와 모션은 렌더 객체 없이 접근하고 CPU 포즈 및 판정용 접촉과 GPU 스키닝을 분리한다. 기존 JS 로더/바인더는 추출·비교용 원본이지 native의 Three 의존 조건이 아니다.

아래 원래 계약의 수치·승인·검증 기록은 그대로 계승한다. 이전 플랫폼의 경로/API와 구현 상태는 기준 구현·증거에 한정한다. 위 적용 경계와 [공통 개발 기반](../core/DEVELOPMENT_BASE.md)이 새 구현의 실행 우선 기준이다.


## Shared body (2026-12-23, owner instruction)

The body redesign deferred on 2026-12-11 is now authorized: the owner supplied one shared body and asked for every character to be replaced with it. Everybody uses one mesh and one 47-bone rig; a body is only a set of values.

- **Source.** [shared-body-v1](../../assets/models/characters/shared-body-v1.json.gz) holds the shape and the face library. [shared-body.js](../../src/entities/character/shared-body.js) lays it over the studio-v1 female topology, so weights, palettes, the 30 face controls, hair, LOD lists, coverage and motions stay valid. The original studio-v1 data remains in the repository unchanged.
- **Values.** `BODY_SHAPE` and `BODY_HEIGHT` hold the owner's fixed proportions and standing heights (2026-12-23: women 1.76 m, men 1.84 m, adult proportions); `BODY_FACE` and `BODY_FEATURES` in `appearance.js` hold where men's and women's faces start. The rig stays 1.76 m and the actor's group carries the height. Do not adjust them without the owner. Bone rest positions pass through the same `deform()` as the skin, so joints always match the surface. Joints of both bodies moved. Code reads joints from the source and must not assume proportions.
- **Bones.** Names, order, hierarchy and consumers of the 47 bones are unchanged.
- **Clothes.** One authored garment set (female) serves everyone. `tools/fit-shared-garments.mjs` moves it exactly as the skin beneath moves and stores the result in `shared-fit-v1.json.gz`, together with the skin that always lies inside a garment and is therefore never drawn. Run it after changing a shape, the body or a garment; `--check` verifies the stored file.
- **Outfits.** A complete outfit is one mesh per body, made by `tools/build-officer-uniform.mjs` and worn with `prepareUniform()`, `wearUniform(actor)` and `wearDefaults(actor)`. Tunic and sleeves are one continuous surface, and so are both trouser legs: `tools/uniform/cloth-surface.mjs` weaves them from a volume, because separate tubes pushed into each other read as doll joints. Panels and sleeves are parted with the arms held out, shaped with the arms lowered, and carried to the reference pose by the exact weights that ship. The outfit is cut on a fixed dress form (`FORM`) and then fitted to `BODY_SHAPE`; rerun the tool after changing the body. Folds need a cause (armhole, belt, elbow) and stay low and broad; seams are thin lines, never grooves. `CLAY=1` with `OUT=<file>` renders it in one colour for checking form. Skin inside is never drawn. Coat tails and skirts hang over the thighs, knees and ankles like a tent in the vertex shader, keep their length, and trail the hips on a damped spring.
- **Lengths.** `leg`, `trunk`, `reach` and `nape` stretch between soft limits below a head that stays in place, so face and hair are unaffected; 1 changes nothing. `source.shapeMasks` lets a tool call `deform()` on finished vertices.
- **Own features.** `featureAdjustments` in a profile scale and move the living face's eyes, brows and mouth, relative to the registered defaults, through every expression.
- **Face.** `face/runtime.js` draws eyes, brows and mouth as one mesh on the head bone and handles blinking, gaze, speech and expressions. A character owns the shape of its eyes, brows and mouth; an expression only moves them. The head and neck of the skin are lit from beside the camera, as in the owner's reference viewer: no cast shade on the face, only the jaw's shadow on the neck. The body keeps the world light. Exports without the web host set `sharedFace` to null and keep the fixed features.
- **Residents' faces.** `resolveNpcAppearance` varies the owner's approved starting shape within `NPC_FACE_RANGE`; it must not draw face values around zero. Resting faces keep the mouth shut and the brows down. Skin is mostly `porcelain` and `peach` (user direction, 2026-12-23); the other tones are exceptions.
- **Standing.** `standing-pose.js` plays the authored `life` and `social` motions while nobody moves; the walk cycle at speed zero is not a pose.
- **Rebuilding the asset.** `tools/pack-shared-body.mjs <parts.json>`; supplied export SHA-256 `2f67cf1b52897163fc92e3045f93a7ba8357c4832c7f1adada3aef3d053259cc`.
- **Not adopted.** The supplied driven shoulder bones and shoulder smoothing are left out: shirts cover the area, and extra bones would break the 47-bone contract. Head tilt values of expressions and the head's turn towards what the eyes are on are added to the finished pose by `face.turn(dt)`, once per posed frame.

실제 게임 기준은 [Character Studio 런타임](../CHARACTERS.md#active-character-runtime)이다. [원본 남녀 데이터](../../assets/models/characters/studio-v1.json.gz), [로더](../../src/entities/character/studio-source.js), [형상 생성](../../src/entities/character/studio-geometry.js), [캐릭터 생성](../../src/entities/character/studio-model.js)을 공용으로 쓴다. 구형 독립 여성 에셋은 독립 검증과 이력 참조용이다.

- 토폴로지·가중치는 `studio-v1`, 형태는 `shared-body-v1`이다. 47개 본의 이름·순서·계층, 기준 프레임, 인체 정점은 로더의 결과에서 읽는다. 거리 LOD에는 [생성된 인덱스](../../assets/models/characters/studio-v1.lod.json.gz)를 사용한다.
- 의상의 발 기준 제작 높이는 1.76m이며 마지막으로 적용된 IK와 본 행렬을 따른다. 축과 참조 프레임은 [공통 바인더](../../src/entities/character/clothing/garment-binding.js)와 양쪽 체형에서 확인한다. 관절 이름만 일치해도 바인딩이 호환된다고 판단하지 않는다.
- 의상 모델링은 캐릭터 데이터를 읽기 전용으로 쓴다. 바인딩 정책은 의상에 둔다. 본·정점·LOD 생성 방식 변경 시 피부, 목/손 접합, 기존 의상과 저장된 외형 프로필을 함께 검증한다.
- 원본, 제품의 표시 형상, GPU가 그린 자세를 각각 재현할 수 있어야 한다. [의상 작업 흐름](../workflows/CLOTHING.md)에 비교 항목과 실행 경로가 있다.
