import { describe, expect, it } from 'vitest';
import { createSouthernCoastProbeLocations, isTerrainDebugEnabled } from '../src/map/terrain-debug';

describe('terrain visual debug probes', () => {
  it('selects a stable, evenly distributed set of southern coastline locations', () => {
    const ring: [number, number][] = Array.from({ length: 200 }, (_, index) => [26 + index * 0.05, index < 100 ? 36.5 : 38.5]);
    const locations = createSouthernCoastProbeLocations([ring], 64);

    expect(locations).toHaveLength(64);
    expect(locations.every(({ latitude }) => latitude < 37.5)).toBe(true);
    expect(locations[0]?.longitude).toBeCloseTo(26.025);
    expect(locations.at(-1)?.longitude).toBeGreaterThan(30);
    expect(locations.every(({ longitude }) => longitude < 36.7)).toBe(true);
    expect(isTerrainDebugEnabled('?debug=terrain')).toBe(true);
    expect(isTerrainDebugEnabled('?debug=other')).toBe(false);
  });
});
