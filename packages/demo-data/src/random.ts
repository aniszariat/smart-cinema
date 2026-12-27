/** Seeded randomness, so the demo data is the same on every run (and in the mock API and the seed). */

/** 32-bit FNV-1a hash of a string. */
export function hashString(value: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** mulberry32: returns a function giving numbers in [0, 1). */
export function createRandom(seed: string): () => number {
  let state = hashString(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A stable UUID (version 4 layout) derived from a key: the same key always gives the same id.
 * Used for demo ids until the database creates real ones with gen_random_uuid().
 */
export function deterministicUuid(key: string): string {
  const hex = [0, 1, 2, 3]
    .map((part) =>
      hashString(`${key}|${part}`, 2166136261 ^ (part * 0x9e3779b9))
        .toString(16)
        .padStart(8, '0'),
    )
    .join('');
  const variant = ((parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
