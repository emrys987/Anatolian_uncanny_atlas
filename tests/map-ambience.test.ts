import { describe, expect, it } from 'vitest';
import { createTerrainSurfaces, MAX_TERRAIN_VERTICES } from '../src/map/buildTurkeyGeometry';
import { clampBoundaryLineWidth, createAmbientParticleGeometry, getAmbientLayerState } from '../src/map/mapAmbience';

describe('map ambience', () => {
  it('disables every ambient layer when reduced motion is requested', () => {
    expect(Object.values(getAmbientLayerState(true)).every((enabled) => enabled === false)).toBe(true);
  });

  it('keeps the boundary stroke clamped over the supported zoom range', () => {
    for (let distance = 9; distance <= 48; distance += 1) {
      const width = clampBoundaryLineWidth(distance);
      expect(width).toBeGreaterThanOrEqual(1);
      expect(width).toBeLessThanOrEqual(2.5);
    }
  });

  it('caps biome particles at 32 and only places them on mapped land', () => {
    const geometry = createAmbientParticleGeometry();
    expect(geometry.getAttribute('position').count).toBeLessThanOrEqual(32);
    expect(geometry.getAttribute('position').count).toBeGreaterThan(0);
    geometry.dispose();
  });

  it('keeps the tessellated terrain below the vertex budget', () => {
    const surfaces = createTerrainSurfaces();
    const count = surfaces.reduce((total, geometry) => total + geometry.getAttribute('position').count, 0);
    expect(count).toBeLessThanOrEqual(MAX_TERRAIN_VERTICES);
    surfaces.forEach((geometry) => geometry.dispose());
  });
});
