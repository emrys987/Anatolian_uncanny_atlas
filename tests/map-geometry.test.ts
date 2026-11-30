import { describe, expect, it } from 'vitest';
import { toGeo, toWorld } from '../src/map/projection';
import { verifyTurkeyMap } from '../src/map/geo-core.mjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json';

describe('verified Turkey map geometry', () => {
  it('round-trips geographic coordinates through the shared projection', () => {
    const world = toWorld(39.9, 32.8);
    expect(toGeo(world[0], world[1])).toEqual([39.9, 32.8]);
  });

  it('selects a simplified outline with the required overlap and city coverage', () => {
    const result = verifyTurkeyMap(turkeyGeo);
    expect(result.iou).toBeGreaterThanOrEqual(0.97);
    expect(result.coastlineRatio).toBeGreaterThanOrEqual(0.95);
    expect(result.bboxAspectDeviation).toBeLessThanOrEqual(0.01);
    expect(result.outsideReferenceCities).toEqual([]);
  }, 30_000);
});
