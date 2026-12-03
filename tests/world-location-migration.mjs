import assert from 'node:assert/strict';
import { migrateKaelLocation } from '../src/core/world-location-migration.js';

const layout = 'world002-fixture'; // Test identifier, not a production map ID.
const legacy = {
  v: 1, pos: [455, 8, -338], yaw: 1.25, intro: true,
  waypoints: ['카엘 항구'], picked: { 'plant-1': 123456 },
  inv: { wind_blossom: 3 }, uniqueItems: [{ id: 'weapon-1' }],
  nextItemSerial: 2, customSkills: [{ id: 'skill-1' }],
  equippedSkillCycles: { right: 'skill-1' }, mastery: { physicalControl: 5 },
  vitals: { stamina: 22 }, stats: { hp: 80 }, money: 17,
  guild: { registered: true, merit: 2, done: 1 },
  requests: [{ id: 'request-1' }], board: { day: 2 },
  regionEntities: { sernbeld: { 'npc-1': { lineI: 2 } } },
  npcStates: { 'npc-1': { logicalPosition: [300, -400] } },
  characterCreated: true, settings: { motion: 0.4, graphics: 'low' },
  clock: { day: 2, hour: 14 }, met: { 'npc-1': true },
  rival: { done: 2, day: 2 }, playtime: 360,
};
const original = structuredClone(legacy);
const result = migrateKaelLocation(legacy, layout);
assert.deepEqual(legacy, original, 'Input save must not be changed');
assert.equal(result.worldLayoutId, layout);
assert.deepEqual([result.pos, result.yaw, result.waypoints, result.picked], [null, 0, [], {}]);
assert.deepEqual(result.retiredKaelLocation, {
  pos: original.pos, yaw: original.yaw, waypoints: original.waypoints, picked: original.picked,
});
assert.notEqual(result.retiredKaelLocation.pos, legacy.pos);
assert.notEqual(result.retiredKaelLocation.picked, legacy.picked);
for (const key of Object.keys(original)) {
  if (!['pos', 'yaw', 'waypoints', 'picked'].includes(key)) assert.deepEqual(result[key], original[key], key);
}
// Once the replacement world saves a valid position, reloading does not reset it.
const reloaded = JSON.parse(JSON.stringify({ ...result, pos: [0, 20, 5], yaw: 0.5,
  waypoints: ['new-waypoint'], picked: { 'new-node': 123 } }));
assert.equal(migrateKaelLocation(reloaded, layout), reloaded);
assert.deepEqual(reloaded.pos, [0, 20, 5]);
assert.deepEqual(reloaded.waypoints, ['new-waypoint']);
assert.deepEqual(reloaded.picked, { 'new-node': 123 });
const fresh = { v: 1, pos: null, yaw: 0, waypoints: [], picked: {}, intro: false, inv: {}, money: 4 };
const freshResult = migrateKaelLocation(fresh, layout);
assert.equal(freshResult.intro, false);
assert.equal(freshResult.pos, null);
assert.equal(freshResult.money, 4);
assert.deepEqual(freshResult.inv, {});
assert.deepEqual(migrateKaelLocation({ ...legacy, worldLayoutId: 'kael-v1' }, layout), result);
assert.throws(() => migrateKaelLocation({ ...legacy, worldLayoutId: 'future-layout' }, layout));
assert.throws(() => migrateKaelLocation({ ...legacy, retiredKaelLocation: {} }, layout));
assert.throws(() => migrateKaelLocation({ ...legacy, v: 2 }, layout));
assert.throws(() => migrateKaelLocation(legacy, 'motion-lab'));
assert.throws(() => migrateKaelLocation(legacy, 'kael-v1'));
assert.throws(() => migrateKaelLocation(legacy, ' '));
console.log('PASS: legacy/fresh saves, map-local archive, progression preservation, reload idempotence and invalid layout guards');
