import { describe, expect, it } from 'vitest';
import { createTerrainHeightSampler, TERRAIN_HEIGHT } from '../src/map/terrain-sampler';

describe('terrain height sampling for map anchors', () => {
  it('uses the shared geo-to-pixel transform and bilinear displacement scale', () => {
    const geoToPixel = (latitude: number, longitude: number): [number, number] => [latitude + longitude + 0.5, latitude + longitude + 0.5];
    const sampler = createTerrainHeightSampler(new Uint8Array([0, 64, 128, 255]), 2, 2, geoToPixel);

    expect(sampler(0.25, 0.25)).toBeCloseTo((111.75 / 255) * TERRAIN_HEIGHT);
  });
});
