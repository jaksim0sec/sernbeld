# SERNBELD — Combat Continuity & Frame Pipeline Integration (L)

**Repository:** `jaksim0sec/sernbeld`  
**Integration branch:** `main`  
**Status:** PROPOSED; implementation and runtime verification NOT RUN.  
**Related active work:** [STAT-001](../../tasks/active/STAT-001.md), [GARMENT-001](../../tasks/active/GARMENT-001.md).

## 0. Objective and prerequisites

Follow AGENTS.md, TRACE, and the validation policy. Refresh main before implementation, inspect the current code and task records, and resolve ownership with STAT-001 and any concurrent work before editing shared runtime paths. Do not create overlapping active ownership or renumber existing TRACE stages. Record implementation and evidence in the appropriate active task.

Treat the previously supplied heading-unification patch as an already applied prerequisite. Verify its presence on the actual implementation baseline; do not blindly reapply it or alter its established direction semantics. Preserve the Three.js r180 skeleton-frame-cache fix. Any missing prerequisite or unexpected divergence must be documented before proceeding.

The goal is not to add combat features, but to connect the existing movement, animation, skills, reactions, AI, camera and effects into a temporally and spatially coherent combat experience.

Observed issues in recording `16269.mp4`:

- Repeated returns to a neutral pose and discontinuous transitions between attacks.
- Discontinuity between attack direction and visible character rotation.
- Difficulty re-aiming and responding during lengthy skill sequences.
- Weak causal readability between attacks, damage, reactions and effects.
- Excessive crowding and overlapping character bodies.
- Unstable encounters around obstacles and elevation changes.
- Abrupt camera compression and loss of visibility near walls.
- Overlapping effects that obscure the state of combat.

The recording establishes visual symptoms, not verified internal causes. Reproduce each relevant symptom and establish its cause from the actual code and runtime before changing behavior.

The four implementation units below group the six sections of the original proposal to comply with the normal TRACE L-size stage limit. Final integrated verification is a gate, not a separate implementation stage. Assign actual TRACE addresses through the existing task owner when implementation starts.

## Unit 1. Frame consistency and shared combat execution

### Frame pipeline

Primary inspection targets:

- `src/gameplay/gameplay.part.js`
- `src/entities/character/studio-integration.js`
- `src/entities/character/gesture-lab.js`
- `src/core/combat-actions.js`
- `src/core/skill-runner.js`

Compare the actual world and motion-lab ticks. Investigate all paths that consume position, direction or pose from inconsistent points in the same frame. In particular, verify:

1. Whether world `combat.attack()` runs before `player.look()` and therefore uses previous-frame aim.
2. Whether knockback and authored root motion change position after camera updates.
3. Whether third-person camera application overwrites work performed by the first-person camera rig.
4. Whether NPC LOD, labels and other camera-dependent systems use an intermediate rather than final camera.
5. Whether stored view settings and the active view mode act as competing authorities.

Target update order:

1. Input and UI processing.
2. Look input and direction resolution.
3. Attack and cast requests.
4. Movement and physical simulation.
5. Combat state, skill runner and hit-reaction updates.
6. Final position resolution, including knockback and authored root motion.
7. State preparation for camera and pose computation.
8. Character pose and final camera resolution.
9. Final-camera-dependent NPC, terrain, label and shadow updates.
10. Rendering.

This is a reference order, not a mandatory mechanical rearrangement. Adjust it to actual dependencies while preserving same-frame consistency. Ensure root motion, skill time, reaction time and positional corrections are applied only once per frame. Maintain consistency between player position, renderPos and movement-camera internal state after displacement.

Direct acceptance:

- Basic attacks use same-frame look input.
- Knockback and root motion are reflected in the camera in the frame they occur.
- Presentation code does not write gameplay heading back into the simulation.
- Camera-dependent visibility and LOD consume the resolved camera.

### World and motion-lab combat execution

Investigate the lab-specific `attemptCast`, `customRunner`, direct hit-reaction advancement and swing-time advancement. Consolidate common combat execution through the same Combat.update path or shared frame-stage functions. Inject lab-only encounters, training targets, temporary equipment, resource ticks and statistics through narrow hooks where needed.

Preserve these contracts:

- Skill combinations and stage execution.
- Resource-payment receipts.
- `completeStage` / `onExternalComplete`.
- Refunds for unreleased actions.
- Contact resolution and damage deduplication.
- Already released projectiles and persistent world-space effects.
- Isolation between world inventory and temporary lab inventory.

Unifying function names or call order alone is insufficient. Under equivalent initial conditions and input, verify that the world and lab follow the same contracts for direction, displacement, damage, resource expenditure and stage completion.

## Unit 2. Animation and action continuity

Focus on repeated pose discontinuities observed around 13–18 s, 51–57 s and 64–66 s.

### Pose handoff

Make the outgoing pose of an attack connect naturally to the incoming pose of the next attack.

- Preserve the previous final pose and blend state across transitions.
- Investigate paths that insert unnecessary neutral poses between actions.
- Distinguish attack-to-attack, attack-to-locomotion and attack-to-reaction transitions.
- Preserve continuity of center-of-mass movement, torso rotation and weapon orientation.
- Preserve normal recovery when a character genuinely needs to return to a resting stance.

Do not treat uniformly faster recovery playback or longer blend times as a sufficient solution. Preserve the existing authored motion and fix the handoff that produces the discontinuity.

### Action control

Do not treat a complete skill combination as a single uninterruptible animation. Use existing anticipation, release and recovery phase information to establish when the next action is permitted.

- Preserve the direction and contact geometry of actions already committed.
- Apply new aim input to the next eligible action.
- Examine where movement or follow-up actions can resume during recovery in accordance with the actual motion.
- Preserve existing interruption and resource-refund rules.
- Do not implement unrestricted cancellation of every action.

Failure conditions:

- Repeated neutral/attention poses between chained attacks.
- Abrupt upper-body and lower-body transitions into inconsistent states.
- Disagreement between attack direction and visible weapon motion.
- Pose resets or duplicate execution under rapid input.
- Unnatural compression of motion as combination speed increases.

Direct acceptance: demonstrate continuous chained poses, predictable re-aiming and coherent transitions back to movement using actual authored skills. Measure frame-to-frame joint rotation, position and weapon orientation around transition boundaries; distinguish intended motion from discontinuities. Verify that changes preserve authored contact timing and existing resource rules.

## Unit 3. Combat interaction and spatial consistency

Focus on the encounter issues observed around 15–26 s, 38–51 s and 58–63 s.

### Attack and reaction causality

Investigate the timing relationships between anticipation, release, contact, actual damage, hit reaction and recovery. Use existing combat events and animation connections to ensure each result produces an appropriate visible response.

Do not force stagger onto every attack or arbitrarily change damage classifications. Resolve cases in which damage has no visible feedback or feedback occurs at an inconsistent time.

### Enemy spatial behavior

Build upon existing pursuit, attack-token and engagement-distance systems. Investigate:

- Excessive body overlap between enemies and the player.
- Multiple enemies converging on the same position.
- Repeated movement in place or trapping around walls.
- Pursuit of unreachable targets or inappropriate attacks across elevation changes.
- Range and line-of-sight checks that disagree with actual engagement feasibility.

Improve coordination between existing movement and combat decisions before considering any new navigation or general-purpose AI system.

### Encounter completion

Distinguish the conditions for starting a new action from the conditions for completing an already committed action after a target is defeated.

Do not remove released projectiles or persistent effects solely because the target has died. Preserve deliberate area attacks and attacks into empty space. Prevent unnecessary automatic tracking or repeated behavior directed at a defeated target.

Direct acceptance: verify damage and reaction timing, one- and two-enemy encounters, spacing near walls, elevation differences and clean disengagement. Retain all existing contact, resource and encounter contracts.

## Unit 4. Camera stability and combat readability

### Camera

Separate the purposes of first-person and third-person camera processing.

- Investigate first-person bob, sway and roll calculations that are subsequently discarded in third-person mode.
- Preserve a small hit and landing dip in third person.
- Include the dip in collision-safe final camera resolution rather than adding unchecked displacement afterward.
- Investigate discontinuous boom compression, recovery and repeated oscillation near walls.
- Preserve current camera composition and manual look controls.

Do not manufacture impact feedback through excessive camera shake. Follow the existing camera-comfort limits.

### Visual readability

Clarify the distinct roles of anticipation cues, active hit areas, impact effects and lingering effects through their existing timing and presentation.

- Enemy preparation should communicate an impending action.
- Displayed danger areas must agree with actual damage areas.
- The end of an active hazard should be distinguishable from lingering visuals.
- Large effects must not continuously obscure the enemy's next action or the player's position.

Preserve the artistic identity of existing effects and mana-nature differentiation. Do not uniformly shrink all effects or substitute additional UI for readable character behavior.

Direct acceptance: verify camera safety and same-frame feedback in both view modes; demonstrate readable anticipation, active danger and recovery during actual encounters.

## Final integrated verification

Capture the latest baseline's test outcomes before changing code. Distinguish pre-existing failures from new regressions. Apply the TRACE policy: direct tests for each implementation unit, with the full integration gate on the combined result. Unrelated pending CI or independent NOT RUN items do not automatically block safe subsequent work. Relevant failures and unmet prerequisites must be resolved before dependent changes proceed.

Required tests:

- All existing Node tests.
- gesture-lab-browser.
- world-playability.
- custom-skills-browser.
- lab-encounter-browser.
- mobile-regression.
- camera-comfort.
- `node tools/build-game.mjs --check`.

Add targeted regression coverage for:

- Actual world/lab frame-stage order.
- Equivalent combat-state changes under equivalent input.
- Once-per-frame root motion and combat-clock advancement.
- Same-frame aim and camera position following knockback/root motion.
- Nonzero third-person hit dip and collision safety.
- Discontinuity measurements for joint rotations, positions and weapon orientation across attack transitions.
- Movement/attack/reaction state transitions.
- Chained actions, re-aiming, target changes, interruption and resource refunds.
- 20/30/60/120 Hz and occasional long-frame behavior.

Actual gameplay scenarios:

1. Chained attacks initiated while moving.
2. Re-aiming during a skill combination.
3. Moving and evading during a two-enemy encounter.
4. Receiving ordinary and heavy hits during an attack.
5. Attacks and knockback near a wall.
6. Combat across elevation differences.
7. First-person/third-person transitions.
8. Training targets, crafted skills and actual world skills.
9. Return to movement after encounter completion.
10. Sustained consecutive input on a mobile viewport and real-device feel where required.

Where possible, capture before/after recordings and frame logs under identical inputs. Automated correctness and visual naturalness are separate acceptance criteria.

## Preservation and exclusions

- Established heading / faceToward / facingYaw semantics.
- Aim pitch and aim-assist policy, including createPlayerSkillAim, Combat.attack aim calculations and resolver.aim.
- Foot-plant contract in combat-stance.js.
- Existing maktwoAttackCamera presentation parameters.
- Independent changes to locomotion, movement, foot IK, climbing and swimming.
- full-body-targets-v1 / additive-targets-v1 record contracts.
- Three.js skeleton-frame-cache correction.
- Artistic identity of original motions, skill data, effects and equipment.
- Other active sessions' ownership and changes.

If a conflict with an existing contract is discovered, document the cause rather than bypassing or removing the contract. Coordinate scope before incompatible changes.

## Execution and completion rules

- Work through the implementation units in dependency order, with direct verification for each.
- Preserve and report baseline failures separately; fix new relevant regressions before proceeding with dependent work.
- Never relax a test or remove a feature to obtain a passing result.
- Avoid unnecessary managers, state machines or abstractions introduced solely for consolidation.
- Rebuild game.js, verify source/generated equality, reconcile latest main and confirm the implementation commit is included in remote main.
- Do not claim browser or real-device verification that was not performed.
- Keep all required final gates in the task record until actually satisfied.
- Report the final tick order, remaining differences between world and lab, changes, evidence, known failures and unverified items.
- Follow AGENTS.md's status decision order; use exactly one status for incomplete implementation. Once accessible and meaningful, hand off subjective evaluation of first-person dash/knockback jitter and third-person dip amplitude with a concrete access path. Retain independent technical verification obligations.

The player should be able to understand what is happening, what actions are currently available, and why damage was dealt or received from the game itself.

**Combat must be continuous character behavior, not a sequence of disconnected animation clips.**
