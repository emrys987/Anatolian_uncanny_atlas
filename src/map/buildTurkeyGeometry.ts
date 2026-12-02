import * as THREE from 'three';
import turkeyGeo from '../data/geo/turkey.geo.json';
import { simplifyRing } from './geo-core.mjs';
import { toGeo, toWorld } from './projection';
import { terrainGrid } from './terrain-sampler';
import { RELIEF_MAX } from './terrain-height';

type Ring = [number, number][];
type PolygonCoordinates = Ring[];
type Geometry = { type: 'Polygon'; coordinates: PolygonCoordinates } | { type: 'MultiPolygon'; coordinates: PolygonCoordinates[] };
const geometry = (turkeyGeo.features[0] as unknown as { geometry: Geometry }).geometry;
const polygons: PolygonCoordinates[] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
const tolerance = 0.015625;
const heightCap = RELIEF_MAX;
const countryPolygons: PolygonCoordinates[] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
export const MAX_TEXTURE_TERRAIN_VERTICES = 250_000;
export const TERRAIN_GRID_SPACING = 0.025;
export const TERRAIN_SKIRT_FLOOR = -0.32;
export const TERRAIN_SKIRT_SIMPLIFICATION_TOLERANCE = 0.001953125;
const TERRAIN_COLUMNS = Math.ceil(terrainGrid.plane.width / TERRAIN_GRID_SPACING);
const TERRAIN_ROWS = Math.ceil(terrainGrid.plane.height / TERRAIN_GRID_SPACING);
const countrySkirtRings = countryPolygons.map((polygon) => simplifiedRing(polygon[0] ?? [], TERRAIN_SKIRT_SIMPLIFICATION_TOLERANCE));
const TERRAIN_SKIRT_SEGMENTS = countrySkirtRings.reduce((sum, ring) => sum + Math.max(0, ring.length - 1), 0);
export const TERRAIN_VERTEX_COUNT = (TERRAIN_COLUMNS + 1) * (TERRAIN_ROWS + 1) + TERRAIN_SKIRT_SEGMENTS * 4;

function simplifiedRing(ring: Ring, epsilon = tolerance): Ring {
  return simplifyRing(ring.map(([lng, lat]) => toWorld(lat, lng)), epsilon).map(([x, y]) => {
    const [lat, lng] = toGeo(x, y);
    return [lng, lat];
  });
}

function toShape(polygon: PolygonCoordinates): THREE.Shape {
  const shape = new THREE.Shape();
  simplifiedRing(polygon[0] ?? []).forEach(([lng, lat], index) => {
    const [x, y] = toWorld(lat, lng);
    if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  });
  shape.closePath();
  polygon.slice(1).map(simplifiedRing).forEach((ring) => {
    const hole = new THREE.Path();
    ring.forEach(([lng, lat], index) => {
      const [x, y] = toWorld(lat, lng);
      if (index === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    });
    hole.closePath();
    shape.holes.push(hole);
  });
  return shape;
}

export function createTurkeyShapes(): THREE.Shape[] { return polygons.map(toShape); }

function ringArea(points: [number, number][]): number {
  let area = 0;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) continue;
    area += start[0] * end[1] - end[0] * start[1];
  }
  return area * 0.5;
}

/** Builds one even-spaced bbox grid and appends the coastline skirt to the same draw. */
export function createTexturedTerrainGeometry(): THREE.BufferGeometry {
  const columns = TERRAIN_COLUMNS;
  const rows = TERRAIN_ROWS;
  const gridVertexCount = (columns + 1) * (rows + 1);
  const skirtSegments = TERRAIN_SKIRT_SEGMENTS;
  const vertexCount = gridVertexCount + skirtSegments * 4;
  if (vertexCount > MAX_TEXTURE_TERRAIN_VERTICES) {
    throw new Error(`Terrain grid and coastline skirt need ${vertexCount} vertices; budget is ${MAX_TEXTURE_TERRAIN_VERTICES}.`);
  }

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skirt = new Float32Array(vertexCount);
  const skirtFace = new Float32Array(vertexCount);
  const skirtNormals = new Float32Array(vertexCount * 3);
  const indexCount = columns * rows * 6 + skirtSegments * 6;
  const indices = new Uint32Array(indexCount);
  const width = terrainGrid.plane.width;
  const height = terrainGrid.plane.height;
  let vertex = 0;
  let index = 0;

  for (let row = 0; row <= rows; row += 1) {
    const y = -height / 2 + row * (height / rows);
    for (let column = 0; column <= columns; column += 1) {
      const x = -width / 2 + column * (width / columns);
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = y;
      uvs[vertex * 2] = x / width + 0.5;
      uvs[vertex * 2 + 1] = y / height + 0.5;
      skirtNormals[vertex * 3 + 2] = 1;
      vertex += 1;
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices[index++] = a;
      indices[index++] = b;
      indices[index++] = c;
      indices[index++] = b;
      indices[index++] = d;
      indices[index++] = c;
    }
  }

  for (const ring of countrySkirtRings) {
    const localPoints = ring.map(([longitude, latitude]) => {
      const [x, y] = toWorld(latitude, longitude);
      return [x - terrainGrid.plane.centerX, y - terrainGrid.plane.centerY] as [number, number];
    });
    const outward = ringArea(localPoints) >= 0 ? 1 : -1;
    for (let point = 0; point + 1 < localPoints.length; point += 1) {
      const start = localPoints[point];
      const end = localPoints[point + 1];
      if (!start || !end) continue;
      const dx = end[0] - start[0];
      const dy = end[1] - start[1];
      const length = Math.max(1e-8, Math.hypot(dx, dy));
      const normalX = (dy / length) * outward;
      const normalY = (-dx / length) * outward;
      const base = vertex;
      for (const [pointIndex, z, skirtValue] of [
        [start, 0, 0], [start, TERRAIN_SKIRT_FLOOR, 1],
        [end, 0, 0], [end, TERRAIN_SKIRT_FLOOR, 1],
      ] as const) {
        positions[vertex * 3] = pointIndex[0];
        positions[vertex * 3 + 1] = pointIndex[1];
        positions[vertex * 3 + 2] = z;
        uvs[vertex * 2] = pointIndex[0] / width + 0.5;
        uvs[vertex * 2 + 1] = pointIndex[1] / height + 0.5;
        skirt[vertex] = skirtValue;
        skirtFace[vertex] = 1;
        skirtNormals[vertex * 3] = normalX;
        skirtNormals[vertex * 3 + 1] = normalY;
        vertex += 1;
      }
      if (outward > 0) {
        indices[index++] = base;
        indices[index++] = base + 1;
        indices[index++] = base + 2;
        indices[index++] = base + 2;
        indices[index++] = base + 1;
        indices[index++] = base + 3;
      } else {
        indices[index++] = base;
        indices[index++] = base + 2;
        indices[index++] = base + 1;
        indices[index++] = base + 2;
        indices[index++] = base + 3;
        indices[index++] = base + 1;
      }
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  result.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  result.setAttribute('aSkirt', new THREE.BufferAttribute(skirt, 1));
  result.setAttribute('aSkirtFace', new THREE.BufferAttribute(skirtFace, 1));
  result.setAttribute('aSkirtNormal', new THREE.BufferAttribute(skirtNormals, 3));
  result.setIndex(new THREE.BufferAttribute(indices, 1));
  result.computeBoundingSphere();
  return result;
}

function hashNoise(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + 41.7) * 43758.5453123;
  return (value - Math.floor(value)) * 2 - 1;
}
function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const top = THREE.MathUtils.lerp(hashNoise(ix, iy), hashNoise(ix + 1, iy), sx);
  const bottom = THREE.MathUtils.lerp(hashNoise(ix, iy + 1), hashNoise(ix + 1, iy + 1), sx);
  return THREE.MathUtils.lerp(top, bottom, sy);
}
function fbm(x: number, y: number): number {
  let amplitude = 0.5; let frequency = 1; let total = 0; let weight = 0;
  for (let octave = 0; octave < 5; octave += 1) {
    total += smoothNoise(x * frequency, y * frequency) * amplitude;
    weight += amplitude; amplitude *= 0.5; frequency *= 2.03;
  }
  return total / weight;
}
function pathDistance(x: number, y: number, path: [number, number][]): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 0; index < path.length - 1; index += 1) {
    const start = path[index]; const end = path[index + 1];
    if (!start || !end) continue;
    const [sx, sy] = toWorld(start[1], start[0]); const [ex, ey] = toWorld(end[1], end[0]);
    const dx = ex - sx; const dy = ey - sy;
    const amount = THREE.MathUtils.clamp(((x - sx) * dx + (y - sy) * dy) / Math.max(1e-8, dx * dx + dy * dy), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - (sx + dx * amount), y - (sy + dy * amount)));
  }
  return nearest;
}
const northAnatolianBelt: [number, number][] = [[28.5, 40.4], [31, 40.6], [34, 40.5], [37, 40.2], [40, 40.1], [43, 40.4]];
const taurusBelt: [number, number][] = [[27, 36.9], [29.5, 37], [32, 37.1], [34.5, 37.4], [37, 37.8]];
const easternHighlands: [number, number][] = [[38, 39.3], [40, 39.7], [42, 39.1], [44, 38.8], [44, 37.8]];

export function terrainHeightAt(x: number, y: number): number {
  const [lat, lng] = toGeo(x, y);
  const north = Math.exp(-((pathDistance(x, y, northAnatolianBelt) / 0.32) ** 2)) * 0.26;
  const taurus = Math.exp(-((pathDistance(x, y, taurusBelt) / 0.38) ** 2)) * 0.3;
  const eastern = Math.exp(-((pathDistance(x, y, easternHighlands) / 0.8) ** 2)) * 0.34;
  const volcanic = Math.max(
    Math.exp(-(((lng - 42.5) / 0.65) ** 2 + ((lat - 38.5) / 0.65) ** 2)),
    Math.exp(-(((lng - 41.5) / 0.5) ** 2 + ((lat - 39.7) / 0.55) ** 2)),
  ) * 0.16;
  const local = fbm(x * 1.1 + 7, y * 1.1 - 4);
  return THREE.MathUtils.clamp(0.055 + (local + 0.55) * 0.085 + north + taurus + eastern + volcanic, 0.035, heightCap);
}

export function createTurkeyExtrusions(): THREE.ExtrudeGeometry[] {
  return createTurkeyShapes().map((shape) => new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.08, bevelThickness: 0.08 }));
}
