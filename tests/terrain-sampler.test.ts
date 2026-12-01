import { describe, expect, it } from 'vitest';
import { adjustHeightmapForRegionalRelief, createTerrainHeightSampler, TERRAIN_HEIGHT } from '../src/map/terrain-sampler';
import { remapTerrainHeight } from '../src/map/terrain-relief';

describe('terrain height sampling for map anchors', () => {
  it('uses the shared geo-to-pixel transform and bilinear displacement scale', () => {
    const geoToPixel = (latitude: number, longitude: number): [number, number] => [latitude + longitude + 0.5, latitude + longitude + 0.5];
    const sampler = createTerrainHeightSampler(new Uint8Array([0, 64, 128, 255]), 2, 2, geoToPixel);

    expect(sampler(0.25, 0.25)).toBeCloseTo(remapTerrainHeight(111.75 / 255) * TERRAIN_HEIGHT);
  });

  it('keeps the Ağrı peak at half height after the nonlinear relief curve', () => {
    const adjusted = adjustHeightmapForRegionalRelief(
      new Uint8Array([255, 255, 255]),
      3,
      1,
      (x) => x < 1 ? [39.7, 44.3] : x < 2 ? [40.2, 44.3] : [38.2, 38.0],
    );
    expect(remapTerrainHeight((adjusted[0] ?? 0) / 255)).toBeCloseTo(0.5, 2);
    expect(adjusted[1]).toBeLessThan(255);
    expect(adjusted[1]).toBeGreaterThan(adjusted[0] ?? 0);
    expect(adjusted[2]).toBe(255);
  });
});
