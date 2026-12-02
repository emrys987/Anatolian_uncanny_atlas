import { describe, expect, it } from 'vitest';
import { createTerrainHeightSampler } from '../src/map/terrain-sampler';
import { HEIGHT_GAMMA, RELIEF_MAX } from '../src/map/terrain-height';

describe('terrain height sampling for map anchors', () => {
  it('uses the shared geo-to-pixel transform and bilinear 16-bit displacement scale', () => {
    const geoToPixel = (latitude: number, longitude: number): [number, number] => [latitude + longitude + 0.5, latitude + longitude + 0.5];
    const samples = new Uint16Array([0, 16384, 32768, 65535]);
    const sampler = createTerrainHeightSampler(samples, 2, 2, geoToPixel);
    const expectedRaw = (0 + 16384 + 32768 + 65535) / 4 / 65535;

    expect(sampler(0.25, 0.25)).toBeCloseTo(expectedRaw ** HEIGHT_GAMMA * RELIEF_MAX);
  });

  it('applies the same natural SRTM peak height at Ağrı and elsewhere without a regional cap', () => {
    const geoToPixel = (latitude: number, longitude: number): [number, number] => [0.5, 0.5];
    const sampler = createTerrainHeightSampler(new Uint16Array([65535]), 1, 1, geoToPixel);

    expect(sampler(39.702, 44.297)).toBe(RELIEF_MAX);
    expect(sampler(37.0, 32.0)).toBe(RELIEF_MAX);
  });
});
