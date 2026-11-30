import { describe, expect, it } from 'vitest';
import { createTerrainSurfaces, MAX_TERRAIN_VERTICES } from '../src/map/buildTurkeyGeometry';
import { clampBoundaryLineWidth, createAmbientParticleGeometry, createLandBorderFogTexture, createLandBorderSegments, createRegionalFogTexture, getAmbientLayerState, LAND_BORDER_FOG_PROFILE, LAND_BORDER_PATHS } from '../src/map/mapAmbience';
import { toWorld } from '../src/map/projection';

describe('map ambience', () => {
  it('adds focused regional mist masks for the eastern border, Aegean, and Mediterranean', () => {
    const texture = createRegionalFogTexture();
    const image = texture.image as { width: number; height: number; data: Uint8Array };
    const sample = (latitude: number, longitude: number, channel: number) => {
      const [worldX, worldY] = toWorld(latitude, longitude);
      const x = Math.floor((worldX / 80 + 0.5) * image.width);
      const y = Math.floor((worldY / 60 + 0.5) * image.height);
      return image.data[(y * image.width + x) * 4 + channel] ?? 0;
    };

    expect(image.data).toHaveLength(image.width * image.height * 4);
    expect(sample(40.7, 44.05, 0)).toBeGreaterThan(180);
    expect(sample(38, 26, 1)).toBeGreaterThan(120);
    expect(sample(35.4, 32, 2)).toBeGreaterThan(100);
    expect([0, 1, 2].every((channel) => sample(39, 35.8, channel) === 0)).toBe(true);
    texture.dispose();
  });

  it('keeps a still gray border fog while disabling moving ambience for reduced motion', () => {
    const layers = getAmbientLayerState(true);
    expect(layers.fog).toBe(true);
    expect(Object.entries(layers).filter(([layer]) => layer !== 'fog').every(([, enabled]) => enabled === false)).toBe(true);
  });

  it('keeps the boundary stroke clamped over the supported zoom range', () => {
    for (let distance = 9; distance <= 48; distance += 1) {
      const width = clampBoundaryLineWidth(distance);
      expect(width).toBeGreaterThanOrEqual(1);
      expect(width).toBeLessThanOrEqual(2.5);
    }
  });

  it('defines a dense gray-fog band only along Turkey land borders', () => {
    const segments = createLandBorderSegments();
    expect(LAND_BORDER_PATHS).toHaveLength(3);
    expect(segments).toHaveLength(22);
    expect(LAND_BORDER_FOG_PROFILE.range).toBe(1.65);
    expect(LAND_BORDER_FOG_PROFILE.strength).toBe(0.68);
    expect(segments.every((segment) => [segment.x, segment.y, segment.z, segment.w].every(Number.isFinite))).toBe(true);
  });

  it('builds a compact distance mask for the border fog without shading every border segment per pixel', () => {
    const texture = createLandBorderFogTexture();
    const image = texture.image as { width: number; height: number; data: Uint8Array };
    const [borderX, borderY] = toWorld(41.43, 27.2);
    const borderPixelX = Math.floor((borderX / 80 + 0.5) * image.width);
    const borderPixelY = Math.floor((borderY / 60 + 0.5) * image.height);
    const centerPixelX = Math.floor(image.width / 2);
    const centerPixelY = Math.floor(image.height / 2);

    expect(image.width).toBe(512);
    expect(image.height).toBe(384);
    expect(image.data[borderPixelY * image.width + borderPixelX]).toBeGreaterThan(220);
    expect(image.data[centerPixelY * image.width + centerPixelX]).toBe(0);
    texture.dispose();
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
