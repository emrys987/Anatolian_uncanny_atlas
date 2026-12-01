import { describe, expect, it } from 'vitest';
import { getRegionalReliefScale, remapTerrainHeight } from '../src/map/terrain-relief';

describe('static terrain height preprocessing', () => {
  it('raises low and mid elevations while preserving the zero and peak endpoints', () => {
    expect(remapTerrainHeight(0)).toBe(0);
    expect(remapTerrainHeight(0.5)).toBeCloseTo(0.5 ** 0.72);
    expect(remapTerrainHeight(0.5)).toBeGreaterThan(0.5);
    expect(remapTerrainHeight(0.8)).toBeCloseTo(0.8 ** 0.72);
    expect(remapTerrainHeight(1)).toBe(1);
    expect(remapTerrainHeight(-1)).toBe(0);
    expect(remapTerrainHeight(2)).toBe(1);
  });

  it('centers the half-height cap on the real SRTM peak near Ağrı Dağı', () => {
    expect(getRegionalReliefScale(39.702, 44.297)).toBeCloseTo(0.5, 2);
    expect(getRegionalReliefScale(39.7, 43.0)).toBeGreaterThan(0.99);
  });

  it('keeps geographic relief shaping static instead of deriving it from camera distance', () => {
    expect(getRegionalReliefScale(39.702, 44.297)).toBeCloseTo(0.5, 2);
    expect(getRegionalReliefScale(37.0, 32.0)).toBeGreaterThan(0.99);
  });
});
