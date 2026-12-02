import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { CAMERA_MIN_DISTANCE } from '../src/map/camera-rig';
import { RELIEF_MAX } from '../src/map/terrain-height';
import { createTexturedTerrainGeometry, MAX_TEXTURE_TERRAIN_VERTICES, TERRAIN_GRID_SPACING, TERRAIN_SKIRT_FLOOR, TERRAIN_SKIRT_SIMPLIFICATION_TOLERANCE, TERRAIN_VERTEX_COUNT } from '../src/map/buildTurkeyGeometry';
import { terrainGrid } from '../src/map/terrain-sampler';
import { simplifyRing, toWorld } from '../src/map/geo-core.mjs';

function distanceToSegment(point: [number, number], start: [number, number], end: [number, number]): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const amount = Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / Math.max(1e-12, dx * dx + dy * dy)));
  return Math.hypot(point[0] - start[0] - dx * amount, point[1] - start[1] - dy * amount);
}

describe('regular terrain grid and coastline skirt', () => {
  it('uses evenly spaced grid vertices under the vertex budget and closes the coast below sea level', () => {
    const geometry = createTexturedTerrainGeometry();
    const positions = geometry.getAttribute('position');
    const uvs = geometry.getAttribute('uv');
    const skirt = geometry.getAttribute('aSkirt');
    const skirtFace = geometry.getAttribute('aSkirtFace');
    const skirtNormal = geometry.getAttribute('aSkirtNormal');
    const plane = terrainGrid.plane;

    expect(positions.count).toBeLessThanOrEqual(MAX_TEXTURE_TERRAIN_VERTICES);
    expect(positions.count).toBe(TERRAIN_VERTEX_COUNT);
    expect(skirt).toBeDefined();
    expect(skirtFace).toBeDefined();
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
    expect(skirtFace!.getX(0)).toBe(0);

    let firstSkirtFace = -1;
    for (let index = 0; index < skirtFace!.count; index += 1) {
      if (skirtFace!.getX(index) > 0.5) {
        firstSkirtFace = index;
        break;
      }
    }
    expect(firstSkirtFace).toBeGreaterThan(0);
    for (let index = firstSkirtFace; index < skirtFace!.count; index += 1) {
      expect(skirtFace!.getX(index)).toBe(1);
    }
    for (let index = 0; index < firstSkirtFace; index += 1) {
      expect(skirtFace!.getX(index)).toBe(0);
    }

    let skirtBottoms = 0;
    for (let index = 0; index < positions.count; index += 1) {
      if (skirt!.getX(index) < 0.5) continue;
      if (positions.getZ(index) <= TERRAIN_SKIRT_FLOOR + 1e-6) skirtBottoms += 1;
    }
    expect(skirtBottoms).toBeGreaterThan(100);
    expect(TERRAIN_SKIRT_FLOOR).toBe(-0.32);
    expect(geometry.index).not.toBeNull();
    expect(geometry.index!.count).toBeGreaterThan(positions.count * 5);

    geometry.dispose();
  });

  it('winds every skirt face toward its declared outward normal', () => {
    const geometry = createTexturedTerrainGeometry();
    const positions = geometry.getAttribute('position');
    const skirtFace = geometry.getAttribute('aSkirtFace');
    const skirtNormal = geometry.getAttribute('aSkirtNormal');
    const indices = geometry.index!;
    const firstSkirtVertex = Array.from({ length: skirtFace.count }, (_, index) => index)
      .find((index) => skirtFace.getX(index) > 0.5)!;
    let skirtTriangles = 0;
    let inwardTriangles = 0;

    for (let index = 0; index < indices.count; index += 3) {
      const a = indices.getX(index);
      const b = indices.getX(index + 1);
      const c = indices.getX(index + 2);
      if (a < firstSkirtVertex || b < firstSkirtVertex || c < firstSkirtVertex) continue;
      const ab = new THREE.Vector3().fromBufferAttribute(positions, b).sub(new THREE.Vector3().fromBufferAttribute(positions, a));
      const ac = new THREE.Vector3().fromBufferAttribute(positions, c).sub(new THREE.Vector3().fromBufferAttribute(positions, a));
      const faceNormal = ab.cross(ac);
      const expectedNormal = new THREE.Vector3()
        .fromBufferAttribute(skirtNormal, a)
        .add(new THREE.Vector3().fromBufferAttribute(skirtNormal, b))
        .add(new THREE.Vector3().fromBufferAttribute(skirtNormal, c));
      skirtTriangles += 1;
      if (faceNormal.dot(expectedNormal) <= 0) inwardTriangles += 1;
    }

    expect(skirtTriangles).toBeGreaterThan(1000);
    expect(inwardTriangles).toBe(0);
    geometry.dispose();
  });

  it('keeps coastline simplification below one pixel at the closest supported focus distance', () => {
    const geometry = createTexturedTerrainGeometry();
    const positions = geometry.getAttribute('position');
    const plane = terrainGrid.plane;
    const gridVertexCount = (Math.ceil(plane.width / TERRAIN_GRID_SPACING) + 1)
      * (Math.ceil(plane.height / TERRAIN_GRID_SPACING) + 1);
    const skirtSegments = (positions.count - gridVertexCount) / 4;
    const mapGeometry = turkeyGeo.features[0]!.geometry;
    const polygons = mapGeometry.type === 'Polygon' ? [mapGeometry.coordinates] : mapGeometry.coordinates;
    const sourceSegments = polygons.reduce((total, polygon) => total + (polygon[0]?.length ?? 1) - 1, 0);
    let maximumWorldDeviation = 0;
    for (const polygon of polygons) {
      const sourceRing = polygon[0] ?? [];
      const sourcePoints = sourceRing.map(([longitude, latitude]) => toWorld(latitude, longitude) as [number, number]);
      const simplifiedPoints = simplifyRing(sourcePoints, TERRAIN_SKIRT_SIMPLIFICATION_TOLERANCE) as [number, number][];
      for (const point of sourcePoints) {
        let nearestDistance = Number.POSITIVE_INFINITY;
        for (let index = 0; index + 1 < simplifiedPoints.length; index += 1) {
          const start = simplifiedPoints[index];
          const end = simplifiedPoints[index + 1];
          if (start && end) nearestDistance = Math.min(nearestDistance, distanceToSegment(point, start, end));
        }
        maximumWorldDeviation = Math.max(maximumWorldDeviation, nearestDistance);
      }
    }
    const verificationViewportHeight = 900;
    const cameraVerticalFovRadians = 34 * Math.PI / 180;
    const focalLengthPixels = verificationViewportHeight / (2 * Math.tan(cameraVerticalFovRadians / 2));
    const closestSurfaceDistance = CAMERA_MIN_DISTANCE - RELIEF_MAX;
    const maximumProjectedDeviation = maximumWorldDeviation * focalLengthPixels / closestSurfaceDistance;

    expect(skirtSegments).toBeLessThan(sourceSegments * 0.75);
    expect(maximumProjectedDeviation).toBeLessThan(1);
    geometry.dispose();
  });

});
