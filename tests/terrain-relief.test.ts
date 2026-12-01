import { describe, expect, it } from 'vitest';
import { getRegionalReliefScale, getTerrainReliefScale, MAX_RELIEF_SCALE, MIN_RELIEF_SCALE, remapTerrainHeight } from '../src/map/terrain-relief';

describe('terrain relief scale', () => {
  it('uses the base relief at overview distance and the maximum at minimum distance', () => {
    expect(getTerrainReliefScale(30, 30, 9)).toBe(2.0);
    expect(getTerrainReliefScale(9, 30, 9)).toBe(2.8);
  });

  it('increases smoothly and stays clamped outside the camera range', () => {
    expect(getTerrainReliefScale(20, 30, 9)).toBeGreaterThan(1);
    expect(getTerrainReliefScale(12, 30, 9)).toBeGreaterThan(getTerrainReliefScale(20, 30, 9));
    expect(getTerrainReliefScale(1, 30, 9)).toBe(2.8);
    expect(getTerrainReliefScale(40, 30, 9)).toBe(2.0);
  });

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

  it('limits peak terrain displacement to a modest relief scale', () => {
    expect(MIN_RELIEF_SCALE).toBe(2.0);
    expect(MAX_RELIEF_SCALE).toBe(2.8);
  });
});
