# Sernbeld Stat and Combat System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the shared status/attribute system, AP, actual damage, reactions and weapon-independent mana natures to the playable game without discarding existing combat assets.

**Architecture:** Keep the entity registry and existing combat resolver as the contact authority. A shared stats component owns resources; a pure combat calculation produces a single committed result consumed by game adapters, motion, HUD and FX. Extend the existing skill compiler/runner and save schema rather than creating a second skill engine.

**Tech Stack:** Existing JavaScript ES modules, Three.js game runtime, Node assert regression suites, Chromium/Playwright, existing generated game.js and PWA cache.

**Spec:** [Original uploaded design](../specs/2026-11-30-stat-system-design.md), unchanged in substance. **TRACE:** [STAT-001](../../tasks/active/STAT-001.md). Baseline inspected: 3f5836a5f4c5d9435dfe81628668c110796e7ae9.

## Global constraints

- Four status stats (health, mana, stamina, momentum); five attributes (vitality, recovery, intellect, willpower, luck). No extra base attack/defense/element stats; existing mastery/control fields retain their current semantics, not new attributes.
- Ordinary zero-mana attacks work. Vitality never changes AP; intellect changes AP only with actual mana injection. No weapon-specific nature lock.
- Preserve existing traversal, combat geometry, world occlusion, region isolation, save v1, equipment, character rig, all 18 motion presets and their visual identity. No unsolicited rebalance or new UI framework.
- All numerical coefficients below are **provisional test profile**, not approved production balance. Confirm production changes separately; preserve existing live behavior until the applicable gate. No guessed shield, heal, stun, erosion, pure-magic minimum or crit policies.
- Prefer incremental integration over a rewrite (duplicate systems create divergent state); do not treat palette migration alone as implementing gameplay effect semantics.
- Read AGENTS.md, nearest applicable instructions, current main, TRACE scopes and existing tests before each T. MOTION-11261538 currently owns gameplay.part.js, game.js, sw.js, combat-resolver.js, lab-training-target.js, gesture-props.js and relevant tests/assets; coordinate explicit path handoff or implement shared changes under that owner. INFRA-001 owns tools/verify.mjs; coordinate any test registration. No competing claims, branch changes, force pushes or overwriting concurrent edits.

## Current code evidence and file map

| Existing path | Verified behavior / intended change |
| --- | --- |
| src/core/entity-registry.js | Existing combat capability; reuse, optionally add stats capability. |
| src/core/combat-resolver.js | begin accepts damage/reaction; cast seen set; apply calls receive, emits actual HP delta. createCombatHealth owns separate fixed HP; unify storage, distinguish damage before HP clamp from applied HP loss. |
| src/core/lab-training-target.js | Contact proxy uses fixed 14/24 and attacker reaction; own HP and displacement. Reuse movement/grounding; remove live bypass. |
| src/gameplay/gameplay.part.js | Save vitals defaults 30 stamina /20 mana /30 maxMana; normal attack uses w.dmg and >=18 reaction; lab presets use 14/24/18/12 and magic blast; player lab and Kael health adapters diverge. Trace all writers before replacement. |
| src/core/skill-engine.js | Strict allowed fields, v1/v2 configurations, per-step integer mana allocation. Extend without breaking old records. |
| src/core/skill-runner.js, skill-library.js | Runner spends compiled cost once; library preserves unsupported versions. Extend existing contract, not a parallel executor. |
| src/entities/character/gesture-props.js, assets/motions/claude-v1/combat.json | Existing FX and motion definitions; retain shape/timing and split nature from action. |
| tests/combat-resolver.mjs, tests/lab-training-target.mjs, tests/world-playability.mjs, tests/custom-skills-browser.mjs | Extend direct and browser regressions; preserve prior legitimate coverage. |
| tools/build-game.mjs, game.js, sw.js | Rebuild generated source; update actual cache imports/version as applicable. |

Proposed new files: src/core/entity-stats.js (T1), src/core/combat-numbers.js (T2), src/core/mana-natures.js (T3), tests/entity-stats.mjs, tests/combat-numbers.mjs, tests/mana-natures.mjs. Exact new API names below are planning decisions, not existing APIs. Existing entry points must remain compatible during migration. Actual UI/save writer locations and nearest instructions must be checked at execution; do not invent paths.

## Review focus

- Legacy or malformed saves, missing fields and nonfinite values: safe migration without free refill on each load (T1).
- Interrupted/duplicate casts, multi-stage and multi-target costs: one spend, explicit allocation, unique hit keys (T2).
- Zero damage, overkill, full absorption and repeated hits on defeated targets: result ordering and one event (T2).
- FX disabled, caster movement or region unload: contact/result independent of rendering, cleanup and world-space ownership (T3).
- Old skill version or unsupported nature/action pair: preserve records, reject unsupported behavior rather than silently inventing damage (T3).

## T1 — Shared stats and resource ownership

**Files:** Create src/core/entity-stats.js, tests/entity-stats.mjs. Modify gameplay.part.js and existing HP/lab adapters only after scope handoff. Retain compatibility wrappers for old callers.

**Interfaces (proposed):** createEntityStats({attributes, current, profile, onChange}) -> {snapshot(), spend({mana,stamina}), applyHealth(delta), tick(dt,context), reset()}; snapshot returns copies of {attributes,current,max}. All numeric inputs finite, nonnegative where appropriate; health delta signed; reject malformed runtime mutation and clamp on save load. Profiles may explicitly override maxima for entities without changing the five-attribute model.

- [x] Write failing assertions in tests/entity-stats.mjs: default attributes 10, maxima 100, current HP/MP/SP 100, momentum 0; with V=20,I=10,W=10 maxima 140/100/120; insufficient dual-resource spend leaves both unchanged; NaN/Infinity/negative costs rejected; HP never below zero or above max; snapshots cannot mutate authority.
- [x] Run `node tests/entity-stats.mjs`; RED: ERR_MODULE_NOT_FOUND (Node 22.16.0).
- [x] Implement the component and provisional formulas HPmax=60+4V, MPmax=50+5I, SPmax=60+2V+2W, Kmax=100; FR=.5+R/20; recovery 2/3/10 per second; HP delay 6s; momentum decay 160/(10+W). Treat MP/SP delay and momentum gain/decay-start as explicit profile inputs, not invented production rules. No passive revive at HP=0. Test R=10, W=10, dt partition equivalence, HP delay boundary and max clamp; no automatic max refill on stat change.
- [x] Integrate player and lab target with one per-entity authority; NPCs/monsters may opt in without enabling combat or changing social AI. Map current movement SP and skill mana consumption to this component; retain existing movement costs/conditions and HUD denominator from actual max. Do not have both old and new tick paths mutate resources.
- [x] Add old-save migration fixture: preserve known current legacy amounts and unrelated fields (including inventory/customSkills), fill missing attributes with baseline defaults, preserve explicit entity overrides, normalize malformed values, no fresh reset on reload; decide legacy max transition in test profile and require approval for live semantics. Lab state must not leak into world save. Test region suspend/resume and reset.
- [ ] Run entity-stats, foundation, region-lifecycle, player-physics and lab-training-target suites; rebuild game.js and verify byte equality if runtime integration changes. Record exact results and commit only scoped files. Gate: shared runtime HP/MP/SP ownership proven, no regression in traversal or save.

### T1 integration and acceptance supplement (2026-11-30)

- [x] Implement versioned exportState/restore, atomic spend, explicit maximum overrides, bounded attribute mutation, HP recovery delay and configurable MP/SP/momentum delay. Isolated Node regression PASS; save migration retains legacy maxMana 30 and current values rather than automatically topping up; legacy fields retained until all live writers switch together. Missing MP/SP/momentum delays disable those automatic updates, not a production balance decision.
- [x] Audit all live resource writers: Player.updateStamina currently owns 100 max, 25/s recovery, .8s delay, restart 30; do not silently replace with provisional 10/s. Save.vitals defaults 30 stamina, 20 mana, 30 maxMana; determine real authoritative amounts at load and preserve current behavior by an explicit compatibility profile. Use one update owner, including climbing, sprinting, swimming, exhausted restart, cast spend and HUD ratios. Do not persist disposable lab stats into world save.
- [x] Use the existing entity registry's optional stats capability and getState/setState lifecycle: initialize one stats component per player, NPC and monster when created, including non-combat NPCs without enabling attacks; preserve entity-specific maxima and region suspend/resume, unmount/remount, reset and actual save reload. Verify real registry and region lifecycle, not just separate component instances.
- [x] Expose all four state stats and five attributes as read-only snapshot for UI; existing stamina HUD and mana budget read actual maxima/current values; momentum display and attribute inspection use existing SEED UI with user review before adding permanent screens. Test that changes reflect committed state, not duplicate HUD counters.
- [x] Growth contract: mutations through bounded attribute update, explicit per-entity growth source and cap policy; no automatic level system or growth points; keep production allocation disabled until approved. Test max increase does not refill current resources, decrease clamps and overrides survive.
- [ ] After scope handoff, run direct runtime regressions named above and check-infra. This stage is not complete until both actual player and lab target use the shared authority.

T1 implementation closed by user direction: see TRACE for V8 assertion results, exact source concatenation, and remaining unrun checks. The live action executor, per-motion cost policies, AP and FX remain T2/T3. Unrun validation remains in the final gate rather than blocking progression.

## T2 — AP, contact results, reactions and effects contract

**Files:** Create src/core/combat-numbers.js, tests/combat-numbers.mjs. Modify combat-resolver.js, lab-training-target.js, gameplay.part.js, skill-engine.js/skill-runner.js as needed and existing combat tests.

**Interfaces:** attackPower({basePower,mana,intellect,momentum}) -> number; classifyReaction({damage,hpBefore,hpMax}) -> null|'hit'|'heavy'|'blast'|'fatal'; resolveDamage({attackPower,target,modifiers,damagePolicy}) -> {damage,absorbed,critical}; target receive returns canonical result (legacy boolean callers supported until migrated). Result includes castId, stageId, sourceId, targetId, attackPower, damageBeforeHpClamp, damage (actual HP loss), hpBefore, hpAfter, hpMax, reaction, defeated, point, origin, effects. Only successful authoritative application publishes result; zero-HP-loss block event may be separate, not a damage reaction.

- [x] Write pure tests: B=10,I=10,K=0 and M=0/10/20/50/100 => AP 10/15.849625/20/28.073549/35.849625 within 1e-5; K=100 multiplier 1.25; B=0 => AP 0; M=0 with any I/V => B*FK; marginal gains decline; reject invalid inputs, overflow and nonfinite outputs. V8 assertion PASS; RED and standalone Node CLI not captured.
- [x] Implement E=(I+10)/20, FM=log2(2+M*E/10), FK=1+K/400, AP=B*FM*FK. Inject explicit damage policy; lab no-defense identity policy only, not final armor formula. Critical proposal .25*L/(L+40), multiplier 1.5, kept opt-in with seeded/injected RNG; test L=10/40/100 and disabled path. Do not round until display.
- [x] Write resolver tests: HPmax=100 D=0/14.999/15/34.999/35 => none/hit/heavy/heavy/blast; before=8,D=10 => fatal with actual loss 8; max=500,D=35 => hit; dead target ignored; shield absorbs all => no damage reaction; same source/target ID in different region cannot hit; blocker and repeat segment do not duplicate; independent stages may hit once each.
- [x] Refactor existing resolver/adapters so target defense/absorption, actual final D, HP commit and classification are computed once. Use the pre-clamp D for ratio, actual HP loss for HUD. Dispatch reaction from result, not attacker weapon/magic. Keep direction from origin independent. Existing hit/heavy/blast motion, fatal terminal blast/landing without recover, separate explicitly defined stun; no implicit stun. Both player and target must use same result. Preserve collision/ground and camera ownership; no FX dependency for hit detection.
- [x] Connect compiled per-step mana and weapon/action basePower to actual execution. Existing allocation sum equals total; runner spends once before start, rejects stale/insufficient resources atomically; stage tokens deduplicate. Define no implicit refund, no double spend, no casting if unsupported policy; document cancellation/refund as unresolved for production. Test total 10 across 3 steps (4/3/3 for equal distribution), insufficient mana no cast, interrupted cast no second debit, distinct stage hits and multi-target policy explicit. Avoid giving every target the whole pooled mana again: use only approved stage/target allocation; unsupported multi-target semantics stay gated.
- [x] Replace temporary weapon-type damage/reaction in lab with per-action test fixture base powers; normal world w.dmg may map as explicit provisional base metadata, not final balance. Verify real hit and counterattack with FX enabled/disabled, lethal terminal animation, reset, no duplicate events. Avoid live changes requiring unresolved pure magic, shield or stun policies; keep those preview-only or explicitly unavailable for gameplay rather than claiming implemented.
- [x] Run combat-numbers, combat-resolver, lab-training-target, foundation (skill compiler/runner), world-playability --no-browser and targeted browser fixture where reaction correctness depends on motion; regenerate bundle and PWA as needed. Commit scoped work. Gate: one authority and result across reciprocal real hits; no preview pretending to be gameplay.

### T2 mechanics supplement

- [x] Define momentum gain as explicit, deduplicated successful gameplay events (hit, defense, support, music, food, crisis resolution); source-specific gain, cooldown, diminishing/repeated-action rules and decay-start must be approved. Verify rejected/no-op actions grant nothing, replayed event cannot farm, and valid distinct sources can contribute. No permanent new gauge or arbitrary coefficient.
- [x] Define typed status-effect lifecycle independently of hit grade: stable source/effect IDs, eligibility, application timing, duration, refresh/stacking, resistance/immunity, expiry, cancellation and cleanup. Willpower resistance policy and exact values require approval. Test stun independent of ratio; supported zero-damage effects explicitly modeled separately from damage reactions.
- [ ] Define effect-specific policies for damage, healing, shielding, movement and other non-attack mana enhancement; AP only for attacks. Validate healing clamp, absorption, expiry, resource costs and effect timing, no negative damage, no AP from non-attack action. Unsupported policies remain explicitly gated.
- [x] Bind compiled repetition, speed and intensity to actual action timing and per-stage basePower/effect calculation; verify timing, stage allocation sum and no damage duplication at varied frame rates. Intellect's complex-skill capability must be an explicitly reviewed skill-budget/eligibility policy, separate from AP and existing mastery; test old valid builds remain compatible.
- [ ] Specify movement speed derivation from existing movement engine, equipment, stamina state and effects, with no direct vitality bonus. Verify exhaustion, equipment changes and effect expiry without changing traversal geometry. Define actual stamina consumption policies rather than replacing existing costs arbitrarily.

### T2 direct gate result (2026-11-30)

Direct implementation gate passed at a6df021 (actual Chromium paid lab and reciprocal hits; Node world/foundation/build/physics; new isolated V8 assertions). See [TRACE](../../tasks/active/STAT-001.md) and [CI](https://github.com/jaksim0sec/sernbeld/actions/runs/46414150811). Production non-attack and movement modifier policies remain unchecked above: healing clamps to missing HP, absorption precedes HP commit, timed effects expire/cancel, movement owns locomotion; no AP for non-attacks. Existing walk/run/traversal and stamina/exhaustion determine speed; no vitality multiplier or new equipment/effect coefficients. Approved policies and actual application tests remain required in T3/T4. Momentum/status ledger contracts are tested, not enabled live. Overall baseline traversal CI failure and visual/device/offline checks remain final gates.

## T2.5 — Registered skill fragments and motion-ID binding

**Deliverable:** A working, data-driven skill-fragment registration contract, using the existing motion registry and one shared compilation/execution path. This user-requested insertion is a prerequisite of T3, not a renumbering of T1–T4. It is independently testable: new supported actions can be registered and composed without adding a hard-coded action branch to the compiler. The additional stage is justified by the existing split between the thrust-only production compiler and lab-only authored-action executor; otherwise T3 would extend two divergent systems.

**Current code evidence (main):** `gesture-registry.js` already loads manifest-backed, immutable motion records from category JSON files, validates IDs/keyframes and exposes get/list/sample. Keep that single lookup and preserve existing IDs, full-body/additive formats, referencePhases, root offsets, grip, overlays, sequences and retargeting. `skill-engine.js` currently allows only thrust and uses fixed step timing/cost. `combat-actions.js` has labActionPolicy and createLabActionPlan, with provisional per-clip powers and clip-duration scheduling. `skill-runner.js` has separate resource skill/action wrappers over one runner and paid-stage receipt authority. `gesture-lab.js` uses registered records directly. Do not introduce a parallel motion library or third skill engine.

- [ ] Define and document a versioned, validated registration template with stable fragment ID, display name, compatible weapon types, motion ID (or explicitly typed procedural motion reference for existing legacy actions), action/effect-handler ID, optional FX reference, phase/event bindings, resource and parameter constraints, and extensible unlock metadata (basic/specialized). Exact field names are proposed, not an implemented API. Keep keyframes/rig/grip/loop and authored motion timing owned by the motion record. Keep gameplay rules, damage, targeting, movement, interruption, props/FX attachment and unlock validation in the appropriate action/handler/runtime layer; preserve real contact and existing presentation rather than deriving gameplay damage from visual frames.
- [ ] Extend the current manifest/registry only as needed for registration across motion categories; one logical lookup, not one huge JSON file. Preserve procedural locomotion/traversal and state-driven IK as runtime behavior, not forced keyframe clips. Reject duplicate/dangling IDs and incompatible references before enabling a fragment. Existing gesture IDs remain stable. No combat-only fields required for social/life motions.
- [ ] Register representative existing combat actions through one fragment data source; retain all 18 source motions and FX with explicit supported/preview-only states. Map old thrust saves and existing lab clip IDs compatibly; do not repurpose saved IDs or silently enable unapproved magic/support policies. Use typed handler references and narrowly scoped parameters for melee, projectile, area, support and special behavior, rather than weapon-specific compiler branches or arbitrary executable code in data. Specialized unlock metadata must not implement a new profession progression system or enforce unapproved class locks.
- [ ] Integrate the current skill compiler, library, workbench and actual game/lab executors with the same registration and validation authority; keep existing one-time SP/MP spending, stage receipt dedup, compiled allocation, world-space emission, collision, interruption and save compatibility. Derive stage scheduling from the registered timing contract; distinguish motion start, contact window and completion so effects do not double-fire and repeats do not truncate recovery. Legacy thrust behavior and existing supported physical actions must remain playable.
- [ ] Direct tests: register a second compatible supported action by data only, compose/save/reload/execute it with real payment and contact; unknown/duplicate motion or action IDs, incompatible weapon, unsupported handler, invalid event time and locked fragment fail safely before resource payment. Verify old v1/v2 thrust saves, unchanged existing authored motion/FX and separate social/life playback, speed/repeat scheduling, canceled/duplicate stages and projectile behavior. Run relevant existing compiler, runner, library, motion-reference, resolver and actual Chromium game/lab regressions; rebuild generated bundle/PWA if changed. Record actual results, preserve T2/T4 pending gates.
- [ ] Before touching new paths, check latest main and TRACE ownership, update scope only for concrete implementation files and coordinate INFRA-001. Gate: data-only addition of a supported fragment reaches the real editor and actual cast through shared registration without per-skill compiler changes. Document new-content registration steps with one tested example. No new palette work or job progression implementation required; T3 consumes this contract.

### T2.5 data-contract closure (2026-11-30, user narrowed to data fix; no browser gate)

The implemented registration source is [skill-fragments.js](../../../src/core/skill-fragments.js), schema version 1. It holds 19 immutable definitions: legacy procedural thrust (production), 11 previously supported physical authored actions (lab), and 7 reference-only magic/support actions (preview). Existing motion JSON/IDs remain unchanged. The production compiler resolves its legacy action/cost/timing through this catalog; the lab uses full motion-ID lookup and the same catalog for cost/base-power policy instead of suffix-based dispatch.

**Register a fragment:** add a plain data record to `definitions`, using an existing motion ID from the gesture manifest. Example (existing authored action):

```js
{
  id: "sword.slash",
  name: "Cut",
  weaponTypes: ["sword"],
  motionId: "claude.combat.slash",
  proceduralMotionId: null,
  handlerId: "authored-combat",
  fxId: "claude.combat.slash",
  availability: "lab",
  unlock: {type: "unassigned"},
  timing: {mode: "motion"},
  staminaBase: 8,
  basePower: 14,
  legacyMotionAlias: true,
  impactStyle: "focus"
}
```

- `id` is the stable fragment ID, separate from the motion ID. For multiple fragments referencing one motion use unique fragment IDs and `legacyMotionAlias: false` on additional fragments. Only the existing canonical alias is selected by old clip-based lab selection.
- `motionId` resolves through the existing registry; actual duration, authored phases, grips, keyframes and root movement remain in that record. `fxId` currently references the existing clip-associated FX, not an independent implemented FX registry. `legacy.thrust` is explicitly procedural, with its old timing/cost preserved.
- Handler/availability pairs are explicit: legacy.thrust/production, authored-combat/lab, reference-only/preview. Preview-only records have null cost and base power. Lab numbers are preserved provisional values. Registering a record does not implement a new handler, grant production availability, or add a profession unlock. Unlock metadata supports basic, unassigned and specialized with specializationId; specialization progression is not yet enabled.
- Registration validation rejects invalid/duplicate IDs, duplicate canonical aliases, unknown handlers, incompatible or missing motion bindings and invalid costs/timing. Motion-binding verification is exercised against the actual combat JSON in [lab-action-plan.mjs](../../../tests/lab-action-plan.mjs). Existing test entry remains in combat-resolver suite.
- Verification: 432 identical legacy v1/v2 compiled-plan comparisons; direct fetched-source V8 assertions: skill-engine 30, skill-library 28, skill-runner 30, paid-combat 36, lab-action-plan 164 (including all 18 authored bindings and duplicate/missing/weapon/handler/alias regressions). Node CLI/full checkout unavailable due GitHub DNS in local container; V8 used explicit import/assert/fs/URL/structuredClone adapters. Browser explicitly not required by user and NOT RUN; no runtime bundle source changed. PWA cache bumped to 194 and registers the new module. No change to existing motion files.

**Scope decision:** T2.5 registration/data work is closed. The original larger end-to-end gate (selecting new authored fragments in the regular workbench, production save/compile/cast through authored handlers, and full specialization access enforcement) is not satisfied by a data fix. Preserve this as a concrete T3 prerequisite for real playable integration, not as PASS. Actual approved effect policies, palette tint, production handler integration and visual/device validation remain pending. Existing supported lab actions and legacy thrust behavior remain available.

## T3 — Mana nature data, skill composition and existing FX migration

### T3 content scope and palette contract (user direction, 2026-11-30)

- Before claiming a new authored action playable in the regular skill editor, connect the existing T2.5 catalog to actual editor selection, weapon/unlock validation, save/compile and shared paid execution; retain the explicit lab/preview gate until a production handler is implemented. Do not create a second catalog or count a data registration as a live cast.

- The existing 18 motion/FX presets are a small, representative set of actual in-game skills, not the entire future skill catalog or exhaustive weapon/nature combinations. Register reusable skill/action definitions and preserve their individual choreography, silhouette, timing, particles and quality. Do not create every possible recolor as a separate skill or asset.
- For the same skill, changing the supported mana nature changes the mana FX palette only; the skill's geometry, choreography, timing, emitter behavior and physical weapon/projectile visuals stay the same. Shape differences belong to the skill itself, not a mandatory nature-specific emitter. Keep a neutral/white core and relative gradient detail where present.
- Define a single data-driven palette input (canonical hex/RGB tint per nature, existing profile values as defaults), with a reusable runtime tint adapter for eligible magic FX. Derive secondary gradients from the input and preserve opacity/intensity. Adding a nature color or assigning an existing skill to another supported nature must not require rewriting emitters, duplicating assets, or branching by weapon. Document palette field format, lookup/override rules, eligible FX and a minimal example in the implementation contract. Zero-mana physical actions remain uncolored by magic.
- Keep visual tint independent of actual gameplay effects and resource accounting. Color alone neither grants nor proves a gameplay mechanic; existing explicit effect descriptors and approved policies remain authoritative. Representative effect tests are system coverage, not a demand to author a full skill catalog. Unsupported effects remain explicitly unavailable until approved.
- Acceptance: reuse the same registered skill with at least two valid nature colors, verify unchanged motion/geometry/timing/contact/cost, verify that a palette-only data edit reaches the eligible FX, and retain existing zero-mana/world-space regressions. No new production skill catalog or rebalance is implied.

**Files:** Create src/core/mana-natures.js, tests/mana-natures.mjs. Modify skill-engine.js, skill-library.js, skill-runner.js, actual existing editor/render adapter, gesture-props.js, combat.json only where necessary, gameplay.part.js and browser tests.

**Interfaces:** getManaNature(id) -> frozen definition or null; resolveManaNature({natureId,mana,action,effects}) -> {active,natureId,visualStyle,effects} or explicit unsupported error; stage.manaNature optional in compatible skill schema; stage effects explicitly described independent of nature. Preserve unknown saved versions and optional missing field; extend allowlists and roundtrip tests. Prefer compatible optional v1/v2 field; use a new version only if existing semantics require it, with migration.

- [ ] Write failing nature/skill tests: same nature valid on sword and bow or staff when action supports it; same action has distinct valid nature variants; mana=0 => no magic FX; unknown ID rejected; missing legacy value preserves previous nonmagical execution / explicit preset mapping; unknown saved version untouched; no automatic stun/heal/penetration/knockback; unsupported combination rejected; totals and timing unchanged.
- [ ] Implement six proposed palette profiles: focus #65C9D8, burst #FF9950, conduction #B88CFF, anchor #FFD27A, circulation #6FE3A8, erosion #E44959. Existing skill shapes remain skill-owned; do not impose a new shape merely because the nature changes. One per stage, independent of weapon. No added AP multiplier, elemental resistance or reaction table.
- [ ] Use existing editor and SEED controls for a single nature selection; save/reload and compiler propagate selection. Explicit action/effect descriptors control mechanics, not color. Preserve geometry and physical trails at mana zero; pure-magic actions need explicit approved minimum and base power; don't fabricate them. Healing, barrier, chain and residual weakening require actual policy and timing; until approved keep unavailable/clearly labeled preview, not fake success.
- [ ] Migrate preset mapping: slash/backhand/cleave/dash focus; gsweep/gspin/gslam burst; bolt/boltL focus; thunder conduction; nova/bloomcast burst; aegis anchor; mend circulation; shot/pierce/backstep/rain focus (zero-mana physical variants remain physical). Preserve original motion, shape, gradients and spawn timing; nova recolor is proposed, not blanket recolor. Implement erosion residual weakening only after effect policy approval (no automatic DoT plus debuff). Test all 18 IDs and cross-weapon variants, capture representative visuals of all six.
- [ ] Ensure projectile/area transforms remain world-space and genuine attachments follow owner/target; test rotating/translating caster after emission, target movement and disposal, FX-off identical results, region unload cleanup, expired visual afterglow no hit. Actual impact region and duration match effect. Preserve render quality/particle budgets; compare before/after with same scene and camera.
- [ ] Run mana-natures, foundation, claude-motion-reference, combat-resolver, custom-skills-browser and gesture-lab-browser; regenerate bundle/PWA if needed. Gate: six data profiles, actual supported effects and honest unsupported states; no claim of complete six-effect gameplay before approval and verification. Commit scoped work.

### T3 first integration and palette registration contract

Implemented (not full T3 closure): edit one `color: "#RRGGBB"` entry in [mana-natures.js](../../../src/core/mana-natures.js) to change a nature palette across authored cast FX and confirmed impact color. The source motion-ID table specifies a default nature and the original primary color used to derive secondary gradients; no per-nature emitter copies. `impactStyle` in [skill-fragments.js](../../../src/core/skill-fragments.js) independently specifies impact choreography. Explicit stage `manaNature` is optional and persists in the existing v1/v2 format. The stat lab can select any of the six palettes for existing authored actions; reference-only magic/support stays visually previewed without resource payment or damage. Standard legacy thrust supports nature selection/save and confirmed hit tint, but no authored production handler is implied.

Source-level tests PASS (1,103 assertions with V8 adapters, see TRACE); generated bundle equality and delayed FX palette/ground snapshot PASS. Native Node/Chromium and final CI/visual/device gates not yet confirmed. Browser regression added to compare shader uniform and confirmed impact color with identical action silhouette/contact/cost. Do not mark complete until remaining approved gameplay/production integration and direct validation are satisfied.

### T3 representative effect acceptance

- [ ] For each approved nature implement and assert one real representative effect: focus precise single-target delivery, burst instantaneous area, conduction explicitly defined transfer/chain, anchor actual timed barrier, circulation actual bounded healing, erosion actual residual weakening. These are representative proposals, not unconditional bonuses or weapon locks. Assert actual state delta, duration/area, cleanup, mana allocation, action compatibility and matched visual language; do not mark an effect complete on color or metadata alone. User approves numerical policies before live enablement.
- [ ] Confirm cleave/burst and greatsword/focus are legitimate optional variants if supported; test palette discrimination across nature variants of the same skill while its shape and timing remain unchanged, with white core and secondary gradients retained.

## T4 — Playable integration and balance acceptance

**Files:** Extend existing tests/world-playability.mjs, tests/custom-skills-browser.mjs; proposed tests/stat-combat-integration.mjs only if cross-layer cases cannot fit existing fixtures; update actual contracts/CURRENT_STATE/TODO after verified implementation, not now.

- [ ] Build end-to-end test matrix for old/new save, player and humanoid target, basic/charged/multi-stage attack, ranged/area collision, counter, reset, defeated state, damage-to-HUD-to-FX/motion correlation and FPS-independent resource tick. No synthetic visual-only assertion is enough.
- [ ] Measure actual effective DPS and time-to-defeat in the lab using fixed build/seed, hit cadence, missed/blocked hits, downtime and mana consumption. Compare spec HP 30–150/150–400/400–1000/1000–3000/3000–10000/10000–30000 and AP bands (2–5,8–15,15–30,20–50,50–100,100–250,300–500); standard HP100/AP10; growth HP100→600/AP10→90 illustrative only. Compare 2–5s,5–15s,15–30s,30–60s,1–3min,4–8min targets, not fabricated boss results. Solo/party and growth unapproved; report mismatch rather than tuning secretly.
- [ ] Obtain user review of nature visual language, death/reaction and gameplay feel; keep approval distinct from test results. Decisions needed: final basePower and pure-magic cost; legacy max policy; recovery delays; momentum gain/start/anti-farm; armor/damage, healing/barrier, stun/resistance, erosion, chain/area/DoT allocation, crit opt-in; growth and party balance. Record decisions before enabling respective feature in world.
- [ ] Run `node tools/build-game.mjs --check`, `node tools/check-infra.mjs`, targeted direct suites, `node tools/verify.mjs core`, `node tools/verify.mjs world`, applicable skill/browser and PWA/mobile checks, final `node tools/verify.mjs all` on merged tree. Coordinate INFRA-001 for new suites in verify runner. Capture actual command/status and known baseline failure separately; do not remove existing tests to pass. CI/deployment and actual visual evidence at final SHA per VALIDATION_POLICY.
- [ ] Check latest main, integrate without scope collision, verify commit included; update TRACE, current state, TODO and contracts for actually implemented features, record pending approval/NOT RUN honestly.

### T4 non-combat growth and probability acceptance

- [ ] Define luck modifiers for gathering and loot using existing gather/loot ownership and RNG, separately from critical-hit formula. Approve probability bounds, affected tables, and deterministic seed fixtures; test no extra reward from replay, monotonic probability if intended and preservation of inventory/loot semantics. Do not invent a new economic system.
- [ ] Approve and test growth sources/caps for all five attributes, equipment interactions and long-term HP/AP/DPS target consistency; explicitly document unresolved choices and block only the affected production features.
- [ ] Acceptance matrix includes actual NPC/monster initialization, save compatibility, momentum event deduplication, resource/HUD synchronization, status-effect lifecycle and supported non-combat use; each requirement must have direct evidence or a named unresolved policy.

## Completion and scope gates

T1, T2, T2.5, T3 and T4 are independent deliverable boundaries (shared resources, actual combat, registered action composition, nature composition, integrated playable acceptance). T3 consumes the T2.5 data contract and must fulfill the deferred production action integration gate before claiming playable authored skill support. T4 is substantive balancing and real runtime acceptance, not a standalone reporting step. T1 and pure T2/T3 tests may begin after user review; shared file changes require scope coordination. All unfinished spec items remain explicit; do not mark STAT-001 done until the intended scope is implemented and required evidence recorded, or user explicitly narrows scope. No game code changed in this planning commit. Review focus covered in T1–T3, spec sections 1–8→T1/T2/T4, 9→T2, 10→T3, 11–12→all. Independent reviewer not available in this planning session; implementation/browser/CI NOT RUN.
