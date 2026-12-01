import { describe, expect, it } from 'vitest';
import { createTexturedTerrainGeometry, MAX_TEXTURE_TERRAIN_VERTICES, TERRAIN_VERTEX_COUNT } from '../src/map/buildTurkeyGeometry';
import { terrainGrid } from '../src/map/terrain-sampler';

describe('regular terrain grid and coastline skirt', () => {
  it('uses evenly spaced grid vertices under the vertex budget and closes the coast below sea level', () => {
    const geometry = createTexturedTerrainGeometry();
    const positions = geometry.getAttribute('position');
    const uvs = geometry.getAttribute('uv');
    const skirt = geometry.getAttribute('aSkirt');
    const skirtNormal = geometry.getAttribute('aSkirtNormal');
    const plane = terrainGrid.plane;

    expect(positions.count).toBeLessThanOrEqual(MAX_TEXTURE_TERRAIN_VERTICES);
    expect(positions.count).toBe(TERRAIN_VERTEX_COUNT);
    expect(skirt).toBeDefined();
    expect(skirtNormal).toBeDefined();
    expect(uvs.count).toBe(positions.count);

    const firstY = positions.getY(0);
    let columns = 0;
    while (columns + 1 < positions.count && Math.abs(positions.getY(columns + 1) - firstY) < 1e-7) columns += 1;
    columns += 1;
    expect(columns).toBeGreaterThan(500);
    const step = positions.getX(1) - positions.getX(0);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThanOrEqual(0.025 + 1e-6);
    for (let column = 1; column < columns; column += 1) {
      expect(positions.getX(column) - positions.getX(column - 1)).toBeCloseTo(step, 5);
    }
    expect(Math.abs(positions.getX(0) + plane.width / 2)).toBeLessThan(1e-5);
    expect(skirt!.count).toBe(positions.count);

    let skirtBottoms = 0;
    for (let index = 0; index < positions.count; index += 1) {
      if (skirt!.getX(index) < 0.5) continue;
      if (positions.getZ(index) < -0.449) skirtBottoms += 1;
    }
    expect(skirtBottoms).toBeGreaterThan(100);
    expect(geometry.index).not.toBeNull();
    expect(geometry.index!.count).toBeGreaterThan(positions.count * 5);

    geometry.dispose();
  });

});
