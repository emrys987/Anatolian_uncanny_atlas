import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import turkeyGeo from '../data/geo/turkey.geo.json';
import regionalGeo from '../data/geo/regions.geo.json';
import polygonClipping from 'polygon-clipping';
import { regions } from '../data/regions';
import { simplifyRing } from './geo-core.mjs';
import { toGeo, toWorld } from './projection';
import { terrainGrid } from './terrain-sampler';
import { RELIEF_MAX } from './terrain-height';

type Ring = [number, number][];
type PolygonCoordinates = Ring[];
type Geometry = { type: 'Polygon'; coordinates: PolygonCoordinates } | { type: 'MultiPolygon'; coordinates: PolygonCoordinates[] };
type RegionFeature = { properties: { id: string }; geometry: Geometry };
const geometry = (turkeyGeo.features[0] as unknown as { geometry: Geometry }).geometry;
const polygons: PolygonCoordinates[] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
const tolerance = 0.015625;
const heightCap = RELIEF_MAX;
export const MAX_TERRAIN_VERTICES = 50_000;
const regionFeatures = regionalGeo.features as unknown as RegionFeature[];
const countryPolygons: PolygonCoordinates[] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
export const MAX_TEXTURE_TERRAIN_VERTICES = 160_000;
const TEXTURE_TERRAIN_EDGE_LENGTHS = [0.035, 0.045, 0.06] as const;

function simplifiedRing(ring: Ring): Ring {
  return simplifyRing(ring.map(([lng, lat]) => toWorld(lat, lng)), tolerance).map(([x, y]) => {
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

function toTextureTerrainShape(polygon: PolygonCoordinates): THREE.Shape {
  const toLocal = ([longitude, latitude]: [number, number]): [number, number] => {
    const [x, y] = toWorld(latitude, longitude);
    return [x - terrainGrid.plane.centerX, y - terrainGrid.plane.centerY];
  };
  const shape = new THREE.Shape();
  polygon[0]?.map(toLocal).forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  });
  shape.closePath();
  polygon.slice(1).map((ring) => ring.map(toLocal)).forEach((ring) => {
    const hole = new THREE.Path();
    ring.forEach(([x, y], index) => {
      if (index === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    });
    hole.closePath();
    shape.holes.push(hole);
  });
  return shape;
}

/** Builds a textured land surface whose triangles stop at the source coastline. */
export function createTexturedTerrainGeometry(): THREE.BufferGeometry {
  const shapes = countryPolygons.map(toTextureTerrainShape);
  const source = new THREE.ShapeGeometry(shapes);
  const positions = source.getAttribute('position');
  const uvs = new Float32Array(positions.count * 2);
  for (let index = 0; index < positions.count; index += 1) {
    uvs[index * 2] = positions.getX(index) / terrainGrid.plane.width + 0.5;
    uvs[index * 2 + 1] = positions.getY(index) / terrainGrid.plane.height + 0.5;
  }
  source.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  try {
    for (const maxEdgeLength of TEXTURE_TERRAIN_EDGE_LENGTHS) {
      const tessellated = new TessellateModifier(maxEdgeLength, 6).modify(source);
      if (tessellated.getAttribute('position').count <= MAX_TEXTURE_TERRAIN_VERTICES) {
        tessellated.computeBoundingSphere();
        return tessellated;
      }
      tessellated.dispose();
    }
    throw new Error(`Could not tessellate the country terrain within the ${MAX_TEXTURE_TERRAIN_VERTICES}-vertex budget.`);
  } finally {
    source.dispose();
  }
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

export function createTerrainSurfaces(): THREE.BufferGeometry[] {
  const tessellator = new TessellateModifier(0.28, 6);
  let vertexCount = 0;
  const result: THREE.BufferGeometry[] = [];
  for (const feature of regionFeatures) {
    const region = regions.find((entry) => entry.id === feature.properties.id);
    if (!region) continue;
    const featurePolygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const polygon of featurePolygons) {
      const source = new THREE.ShapeGeometry(toShape(polygon));
      const remaining = MAX_TERRAIN_VERTICES - vertexCount;
      let geometry: THREE.BufferGeometry = tessellator.modify(source);
      if (geometry.getAttribute('position').count > remaining) {
        geometry.dispose();
        geometry = new TessellateModifier(0.52, 4).modify(source);
      }
      if (geometry.getAttribute('position').count > remaining) {
        geometry.dispose();
        geometry = source.index ? source.toNonIndexed() : source.clone();
      }
      source.dispose();
      const positions = geometry.getAttribute('position');
      if (vertexCount + positions.count > MAX_TERRAIN_VERTICES) {
        geometry.dispose();
        continue;
      }
      const colors: number[] = [];
      const base = new THREE.Color(region.color);
      const stone = new THREE.Color('#a9a58e');
      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index); const y = positions.getY(index);
        const height = terrainHeightAt(x, y);
        const left = terrainHeightAt(x - 0.025, y); const right = terrainHeightAt(x + 0.025, y);
        const down = terrainHeightAt(x, y - 0.025); const up = terrainHeightAt(x, y + 0.025);
        positions.setZ(index, height);
        const nx = left - right; const ny = down - up;
        const hillshade = THREE.MathUtils.clamp(0.7 + (nx * -0.5 + ny * 0.55), 0.48, 1.12);
        const mottling = 0.91 + fbm(x * 12.5, y * 12.5) * 0.14 + smoothNoise(x * 38, y * 38) * 0.035;
        const alpine = THREE.MathUtils.smoothstep(height, 0.34, 0.66) * 0.33;
        const tint = base.clone().lerp(stone, alpine).multiplyScalar(hillshade * mottling);
        colors.push(tint.r, tint.g, tint.b);
      }
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      vertexCount += positions.count;
      result.push(geometry);
    }
  }
  return result;
}
export interface RegionBoundaryPath { regionId: string; points: THREE.Vector3[] }
export function createRegionBoundaryPaths(heightAtGeo?: (lat: number, lng: number) => number): RegionBoundaryPath[] {
  return regionFeatures.flatMap((feature) => {
    const featurePolygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    return featurePolygons.flatMap((polygon) => polygon.map((ring) => ({
      regionId: feature.properties.id,
      points: simplifiedRing(ring).map(([lng, lat]) => {
        const [x, y] = toWorld(lat, lng);
        return new THREE.Vector3(x, y, (heightAtGeo?.(lat, lng) ?? terrainHeightAt(x, y)) + 0.045);
      }),
    })));
  });
}
export interface RegionGlowGeometry { regionId: string; geometry: THREE.BufferGeometry }
export function createRegionGlowGeometries(heightAtGeo?: (lat: number, lng: number) => number): RegionGlowGeometry[] {
  const tessellator = new TessellateModifier(0.28, 6);
  return regionFeatures.flatMap((feature) => {
    const regionPolygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    const clipped = polygonClipping.intersection(regionPolygons, countryPolygons);
    const parts = clipped.map((polygon) => {
      const shape = new THREE.Shape();
      polygon[0]?.forEach(([lng, lat], index) => {
        const [x, y] = toWorld(lat, lng);
        if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
      });
      shape.closePath();
      polygon.slice(1).forEach((ring) => {
        const hole = new THREE.Path();
        ring.forEach(([lng, lat], index) => {
          const [x, y] = toWorld(lat, lng);
          if (index === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
        });
        hole.closePath();
        shape.holes.push(hole);
      });
      const source = new THREE.ShapeGeometry(shape);
      const result = tessellator.modify(source);
      source.dispose();
      const positions = result.getAttribute('position');
      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index); const y = positions.getY(index);
        const [lat, lng] = toGeo(x, y);
        positions.setZ(index, (heightAtGeo?.(lat, lng) ?? terrainHeightAt(x, y)) + 0.065);
      }
      result.computeVertexNormals();
      return result;
    });
    const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    parts.forEach((part) => { if (part !== merged) part.dispose(); });
    return merged ? [{ regionId: feature.properties.id, geometry: merged }] : [];
  });
}
export function createTurkeyBorderGeometries(heightAtGeo?: (lat: number, lng: number) => number): THREE.BufferGeometry[] {
  return polygons.map((polygon) => new THREE.BufferGeometry().setFromPoints(simplifiedRing(polygon[0]!).map(([lng, lat]) => {
    const [x, y] = toWorld(lat, lng);
    return new THREE.Vector3(x, y, (heightAtGeo?.(lat, lng) ?? terrainHeightAt(x, y)) + 0.045);
  })));
}
export function createTurkeyExtrusions(): THREE.ExtrudeGeometry[] {
  return createTurkeyShapes().map((shape) => new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.08, bevelThickness: 0.08 }));
}
