import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRegionGlowGeometries } from '../src/map/buildTurkeyGeometry';
import { terrainHeightAt } from '../src/map/buildTurkeyGeometry';
import { toWorld } from '../src/map/projection';

describe('regional glass glow geometry', () => {
  it('creates a non-empty clipped fill for each of the seven regions', () => {
    const fills = createRegionGlowGeometries(() => 0.2);
    expect(fills).toHaveLength(7);
    expect(fills.every((fill) => fill.geometry.getAttribute('position').count > 0)).toBe(true);
    expect(fills.reduce((total, fill) => total + fill.geometry.getAttribute('position').count, 0)).toBeLessThanOrEqual(100_000);
    fills.forEach((fill) => fill.geometry.dispose());
  });

  it('keeps the Van Lake area above the relief so the selected-region dim layer covers it', () => {
    const vanLakeArea = [
      [38.55, 43.05],
      [38.45, 42.85],
      [38.75, 43.1],
      [38.6, 43.35],
    ] as const;
    const eastern = createRegionGlowGeometries().find((fill) => fill.regionId === 'dogu-anadolu');
    expect(eastern).toBeTruthy();
    if (!eastern) return;

    const mesh = new THREE.Mesh(eastern.geometry);
    mesh.updateMatrixWorld(true);
    for (const [latitude, longitude] of vanLakeArea) {
      const [x, y] = toWorld(latitude, longitude);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1));
      const overlayHeight = ray.intersectObject(mesh)[0]?.point.z;
      expect(overlayHeight, `${latitude}, ${longitude} should be covered by the Doğu Anadolu overlay`).toBeDefined();
      expect(overlayHeight! - terrainHeightAt(x, y), `${latitude}, ${longitude} overlay should clear the relief`).toBeGreaterThan(0.04);
    }
    eastern.geometry.dispose();
  });
});
