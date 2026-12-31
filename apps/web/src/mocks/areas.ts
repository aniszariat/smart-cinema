/**
 * Areas of the mock API (docs/02 §8.3). `VITE_MOCK_AREAS` lists the ones answered in the browser;
 * the rest go to the real API through the Vite proxy. Each backend phase removes its area.
 */
export const MOCK_AREAS = ['guest', 'customer', 'admin'] as const;
export type MockArea = (typeof MOCK_AREAS)[number];

function isMockArea(value: string): value is MockArea {
  return (MOCK_AREAS as readonly string[]).includes(value);
}

/**
 * Reads `VITE_MOCK_AREAS`: not set → every area (frontend phases); empty → none (real API only);
 * otherwise a comma-separated list. Unknown names are reported and ignored.
 */
export function parseMockAreas(value: string | undefined): MockArea[] {
  if (value === undefined) return [...MOCK_AREAS];
  const areas: MockArea[] = [];
  for (const name of value.split(',').map((part) => part.trim().toLowerCase())) {
    if (!name) continue;
    if (isMockArea(name)) {
      if (!areas.includes(name)) areas.push(name);
    } else {
      console.warn(`VITE_MOCK_AREAS: unknown area "${name}" (expected ${MOCK_AREAS.join(', ')})`);
    }
  }
  return areas;
}
