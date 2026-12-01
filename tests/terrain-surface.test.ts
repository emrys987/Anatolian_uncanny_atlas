import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { createTexturedTerrainGeometry, MAX_TEXTURE_TERRAIN_VERTICES } from '../src/map/buildTurkeyGeometry';
import { containsPoint, toGeo } from '../src/map/geo-core.mjs';
import { terrainGrid } from '../src/map/terrain-sampler';

describe('textured country terrain geometry', () => {
  it('follows the country outline and keeps texture UVs in the shared map frame', () => {
    const geometry = createTexturedTerrainGeometry();
    const positions = geometry.getAttribute('position');
    const uvs = geometry.getAttribute('uv');
    const plane = terrainGrid.plane;

    expect(positions.count).toBeGreaterThan(100_000);
    expect(positions.count).toBeLessThanOrEqual(MAX_TEXTURE_TERRAIN_VERTICES);
    expect(uvs.count).toBe(positions.count);

    let maxUvError = 0;
    for (let index = 0; index < positions.count; index += 1) {
      maxUvError = Math.max(
        maxUvError,
        Math.abs(uvs.getX(index) - (positions.getX(index) / plane.width + 0.5)),
        Math.abs(uvs.getY(index) - (positions.getY(index) / plane.height + 0.5)),
      );
    }
    expect(maxUvError).toBeLessThan(1e-5);

    const country = turkeyGeo.features[0] as unknown as Parameters<typeof containsPoint>[0];
    for (let triangle = 0; triangle < positions.count / 3; triangle += 127) {
      const first = triangle * 3;
      const x = (positions.getX(first) + positions.getX(first + 1) + positions.getX(first + 2)) / 3 + plane.centerX;
      const y = (positions.getY(first) + positions.getY(first + 1) + positions.getY(first + 2)) / 3 + plane.centerY;
      const [latitude, longitude] = toGeo(x, y);
      expect(containsPoint(country, longitude, latitude)).toBe(true);
    }

    geometry.dispose();
  });
});
