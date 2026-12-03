// WORLD-002/T1: migrate only the legacy map-local player state.
// Invoke from the replacement real-world boot path, never from the lab or Kael.
// Persist only after a valid replacement spawn is established.
export function migrateKaelLocation(data, replacementLayoutId) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.v !== 1) {
    throw new TypeError('Expected a version 1 Sernbeld save');
  }
  if (typeof replacementLayoutId !== 'string' || !replacementLayoutId.trim() ||
      replacementLayoutId === 'kael-v1' || replacementLayoutId === 'motion-lab') {
    throw new TypeError('Expected a replacement real-world layout ID');
  }
  if (data.worldLayoutId === replacementLayoutId) return data;
  // Existing saves do not have a layout ID. Do not treat another new layout
  // as Kael, or silently overwrite a previous migration's archived state.
  if ((Object.hasOwn(data, 'worldLayoutId') && data.worldLayoutId !== 'kael-v1') ||
      Object.hasOwn(data, 'retiredKaelLocation')) {
    throw new Error('Unexpected world layout or existing Kael archive');
  }
  const retiredKaelLocation = structuredClone({
    pos: data.pos ?? null,
    yaw: data.yaw ?? 0,
    waypoints: data.waypoints ?? [],
    picked: data.picked ?? {},
  });
  return {
    ...data,
    worldLayoutId: replacementLayoutId,
    retiredKaelLocation,
    pos: null,
    yaw: 0,
    waypoints: [],
    picked: {},
  };
}
