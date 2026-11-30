// Live entity directory; persistent state belongs to the save system, not here.
// Optional, live-only adapters. Snapshot membership, not the adapter objects.
export function normalizeEntityCapabilities(capabilities) {
  if (capabilities === undefined) return undefined;
  if (!capabilities || typeof capabilities !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(capabilities)))
    throw new TypeError('Invalid entity capabilities');
  const entries = Object.entries(capabilities);
  if (entries.some(([name, adapter]) => !name.trim() || !adapter ||
      (typeof adapter !== 'object' && typeof adapter !== 'function')))
    throw new TypeError('Invalid entity capability adapter');
  return Object.freeze(Object.fromEntries(entries));
}

export function createEntityRegistry() {
  const entries = new Map();
  return {
    register({id, kind, region, ref, capabilities}) {
      if (typeof id !== 'string' || !id || typeof kind !== 'string' || !kind ||
          typeof region !== 'string' || !region || ref == null)
        throw new TypeError('Entity requires id, kind, region and ref');
      if (entries.has(id)) throw new Error('Duplicate entity ID: ' + id);
      const adapters = normalizeEntityCapabilities(capabilities);
      const record = {id, kind, region, ref};
      if (adapters !== undefined) record.capabilities = adapters;
      entries.set(id, record);
      return record;
    },
    get(id) { return entries.get(id) ?? null; },
    getCapability(id, name) {
      const adapters = entries.get(id)?.capabilities;
      return adapters && Object.hasOwn(adapters, name) ? adapters[name] : null;
    },
    remove(id) { return entries.delete(id); },
    removeRegion(region) {
      let count = 0;
      for (const [id, record] of entries) if (record.region === region) {
        entries.delete(id);
        count++;
      }
      return count;
    },
    list({region, kind, capability} = {}) {
      return [...entries.values()].filter(record =>
        (region === undefined || record.region === region) &&
        (kind === undefined || record.kind === kind) &&
        (capability === undefined || !!record.capabilities && Object.hasOwn(record.capabilities, capability)));
    }
  };
}
