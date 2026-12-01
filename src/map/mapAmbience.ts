import * as THREE from 'three';
import { containsPoint } from './geo-core.mjs';
import regionalGeo from '../data/geo/regions.geo.json';
import { toWorld } from './projection';
import { terrainHeightAt } from './buildTurkeyGeometry';

export interface LakeSurface {
  id: string;
  name: string;
  color: string;
  geometry: THREE.BufferGeometry;
  shoreline: THREE.Vector3[];
}
export interface RiverPath { id: string; name: string; points: THREE.Vector3[] }

type RegionFeature = {
  properties: { id: string };
  geometry: { type: 'Polygon'; coordinates: [number, number][][] } | { type: 'MultiPolygon'; coordinates: [number, number][][][] };
};
const regionFeatures = regionalGeo.features as unknown as RegionFeature[];

export const LAND_BORDER_PATHS: readonly (readonly [number, number][])[] = [
  [[26.1, 41.7], [26.45, 41.61], [26.82, 41.51], [27.2, 41.43], [27.58, 41.37], [27.9, 41.29], [28.1, 41.2]],
  [[43.5, 41.1], [43.78, 40.94], [44.05, 40.7], [44.42, 40.38], [44.8, 40.0], [44.72, 39.55], [44.42, 39.12], [43.9, 38.35], [43.4, 37.6]],
  [[43.4, 37.6], [42.72, 37.32], [42.02, 37.12], [41.32, 36.97], [40.62, 36.86], [39.9, 36.77], [39.1, 36.7], [38.25, 36.66], [37.3, 36.7]],
];

export const LAND_BORDER_FOG_PROFILE = Object.freeze({
  coreRange: 0.95,
  middleRange: 2.6,
  outerRange: 4.8,
  coreStrength: 0.95,
  middleStrength: 0.72,
  outerStrength: 0.5,
});
export const GLOBAL_TERRAIN_FOG_STRENGTH = 0.38;
export const LAND_BORDER_FOG_LAYER_Z = 0.015;
export const REGIONAL_FOG_PROFILE = Object.freeze({ easternRange: 2.1, edgeFadeDistance: 1.2, easternStrength: 0.46, coastalStrength: 0.48 });

export function getFogAnimationTime(elapsedTime: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : elapsedTime;
}

const regionalFogZones = [
  {
    channel: 1,
    points: [
      [24.2, 40.75], [25.7, 40.75], [26.25, 40.32], [26.85, 39.62], [27.45, 38.85],
      [28.05, 37.95], [27.75, 37.15], [27.2, 36.3], [24.2, 36.3],
    ] as const,
  },
  {
    channel: 2,
    points: [
      [25.7, 36.45], [27, 36.5], [28.2, 36.48], [29.3, 36.4], [30.2, 36.5],
      [31.4, 36.42], [32.6, 36.4], [34, 36.48], [35.4, 36.38], [37.25, 36.48],
      [37.25, 34.75], [25.7, 34.75],
    ] as const,
  },
] as const;

const regionalFogWorldZones = regionalFogZones.map((zone) => ({
  channel: zone.channel,
  points: zone.points.map(([longitude, latitude]) => toWorld(latitude, longitude)),
}));

function smoothstep(edge0: number, edge1: number, value: number): number {
  const amount = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function createBorderPathSegments(path: readonly [number, number][]): THREE.Vector4[] {
  const segments: THREE.Vector4[] = [];
  for (let index = 0; index + 1 < path.length; index += 1) {
    const start = path[index];
    const end = path[index + 1];
    if (!start || !end) continue;
    const [startX, startY] = toWorld(start[1], start[0]);
    const [endX, endY] = toWorld(end[1], end[0]);
    segments.push(new THREE.Vector4(startX, startY, endX, endY));
  }
  return segments;
}

function distanceToSegments(x: number, y: number, segments: readonly THREE.Vector4[]): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const segment of segments) {
    const dx = segment.z - segment.x;
    const dy = segment.w - segment.y;
    const amount = THREE.MathUtils.clamp(
      ((x - segment.x) * dx + (y - segment.y) * dy) / Math.max(dx * dx + dy * dy, 1e-8),
      0,
      1,
    );
    nearest = Math.min(nearest, Math.hypot(x - (segment.x + dx * amount), y - (segment.y + dy * amount)));
  }
  return nearest;
}

function pointInPolygon(x: number, y: number, points: readonly [number, number][]): boolean {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const currentPoint = points[index];
    const previousPoint = points[previous];
    if (!currentPoint || !previousPoint) continue;
    const [currentX, currentY] = currentPoint;
    const [previousX, previousY] = previousPoint;
    if ((currentY > y) !== (previousY > y) && x < ((previousX - currentX) * (y - currentY)) / (previousY - currentY) + currentX) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToPolygonEdge(x: number, y: number, points: readonly [number, number][]): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length; index += 1) {
    const start = points[index];
    const end = points[(index + 1) % points.length];
    if (!start || !end) continue;
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const amount = THREE.MathUtils.clamp(((x - start[0]) * dx + (y - start[1]) * dy) / Math.max(dx * dx + dy * dy, 1e-8), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - (start[0] + dx * amount), y - (start[1] + dy * amount)));
  }
  return nearest;
}

export function createLandBorderSegments(): THREE.Vector4[] {
  return LAND_BORDER_PATHS.flatMap(createBorderPathSegments);
}

export function createLandBorderFogTexture(width = 512, height = 384): THREE.DataTexture {
  const pixels = new Uint8Array(width * height * 4);
  const segments = createLandBorderSegments();
  for (let y = 0; y < height; y += 1) {
    const worldY = ((y + 0.5) / height - 0.5) * 60;
    for (let x = 0; x < width; x += 1) {
      const worldX = ((x + 0.5) / width - 0.5) * 80;
      let nearest = Number.POSITIVE_INFINITY;
      for (const segment of segments) {
        const dx = segment.z - segment.x;
        const dy = segment.w - segment.y;
        const amount = THREE.MathUtils.clamp(
          ((worldX - segment.x) * dx + (worldY - segment.y) * dy) / Math.max(dx * dx + dy * dy, 1e-8),
          0,
          1,
        );
        nearest = Math.min(nearest, Math.hypot(worldX - (segment.x + dx * amount), worldY - (segment.y + dy * amount)));
      }
      const pixelOffset = (y * width + x) * 4;
      pixels[pixelOffset] = Math.round((1 - smoothstep(0.08, LAND_BORDER_FOG_PROFILE.coreRange, nearest)) * 255);
      pixels[pixelOffset + 1] = Math.round((1 - smoothstep(0.16, LAND_BORDER_FOG_PROFILE.middleRange, nearest)) * 255);
      pixels[pixelOffset + 2] = Math.round((1 - smoothstep(0.28, LAND_BORDER_FOG_PROFILE.outerRange, nearest)) * 255);
      pixels[pixelOffset + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createRegionalFogTexture(width = 512, height = 384): THREE.DataTexture {
  const pixels = new Uint8Array(width * height * 4);
  const easternPath = LAND_BORDER_PATHS[1];
  const easternSegments = easternPath ? createBorderPathSegments(easternPath) : [];

  for (let y = 0; y < height; y += 1) {
    const worldY = ((y + 0.5) / height - 0.5) * 60;
    for (let x = 0; x < width; x += 1) {
      const worldX = ((x + 0.5) / width - 0.5) * 80;
      const pixelOffset = (y * width + x) * 4;
      const easternBand = 1 - smoothstep(0.12, REGIONAL_FOG_PROFILE.easternRange, distanceToSegments(worldX, worldY, easternSegments));
      pixels[pixelOffset] = Math.round(easternBand * 255);

      for (const zone of regionalFogWorldZones) {
        if (!pointInPolygon(worldX, worldY, zone.points)) continue;
        const edgeDistance = distanceToPolygonEdge(worldX, worldY, zone.points);
        const coverage = smoothstep(0, REGIONAL_FOG_PROFILE.edgeFadeDistance, edgeDistance);
        pixels[pixelOffset + zone.channel] = Math.round(coverage * 255);
      }
      pixels[pixelOffset + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const lakeDefinitions: { id: string; name: string; color: string; level: number; points: [number, number][] }[] = [
  { id: 'tuz', name: 'Tuz Gölü', color: '#d0c297', level: 0.1, points: [[32.34, 39.03], [32.62, 39.18], [33.06, 39.08], [33.39, 38.88], [33.33, 38.61], [33.08, 38.48], [32.73, 38.45], [32.46, 38.58], [32.32, 38.8]] },
  { id: 'van', name: 'Van Gölü', color: '#708f91', level: 0.34, points: [[42.57, 38.76], [42.81, 39.0], [43.2, 39.09], [43.62, 39.02], [43.9, 38.82], [43.7, 38.53], [43.43, 38.34], [43.08, 38.28], [42.74, 38.45], [42.57, 38.61]] },
  { id: 'egirdir', name: 'Eğirdir Gölü', color: '#708b87', level: 0.17, points: [[30.66, 38.04], [30.72, 38.18], [30.83, 38.2], [30.92, 38.06], [30.89, 37.91], [30.82, 37.82], [30.73, 37.84], [30.67, 37.94]] },
  { id: 'beysehir', name: 'Beyşehir Gölü', color: '#718b87', level: 0.15, points: [[31.36, 37.86], [31.48, 37.98], [31.68, 38.0], [31.88, 37.86], [31.94, 37.69], [31.83, 37.55], [31.63, 37.53], [31.45, 37.63], [31.37, 37.75]] },
];

const riverDefinitions: { id: string; name: string; points: [number, number][] }[] = [
  { id: 'firat', name: 'Fırat', points: [[39.58, 39.7], [39.32, 39.42], [39.15, 39.12], [38.92, 38.86], [38.75, 38.5], [38.42, 38.12], [38.24, 37.72], [38.05, 37.38], [37.86, 37.04], [37.93, 36.62]] },
  { id: 'karasu', name: 'Karasu', points: [[40.31, 40.12], [40.12, 39.92], [39.9, 39.83], [39.72, 39.72], [39.58, 39.7]] },
  { id: 'kizilirmak', name: 'Kızılırmak', points: [[39.78, 40.24], [39.05, 40.06], [38.31, 39.63], [37.5, 39.34], [36.73, 39.27], [35.95, 39.45], [35.18, 39.72], [34.32, 39.86], [33.42, 40.08], [34.18, 40.37], [35.15, 40.52], [35.88, 40.75], [36.02, 41.08], [35.96, 41.63]] },
  { id: 'sakarya', name: 'Sakarya', points: [[31.15, 39.83], [30.86, 40.06], [30.61, 40.3], [30.48, 40.56], [30.62, 40.78], [30.65, 41.05]] },
  { id: 'yesilirmak', name: 'Yeşilırmak', points: [[37.13, 39.83], [36.87, 40.08], [36.58, 40.29], [36.42, 40.55], [36.36, 40.81], [36.45, 41.08], [36.42, 41.26]] },
];

function closedShape(points: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach(([lng, lat], index) => {
    const [x, y] = toWorld(lat, lng);
    if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

export function createLakeSurfaces(): LakeSurface[] {
  return lakeDefinitions.map((lake) => {
    const shape = closedShape(lake.points);
    const geometry = new THREE.ShapeGeometry(shape);
    const positions = geometry.getAttribute('position');
    const centerZ = lake.level;
    for (let index = 0; index < positions.count; index += 1) positions.setZ(index, centerZ);
    const shoreline = [...lake.points, lake.points[0]!].map(([lng, lat]) => {
      const [x, y] = toWorld(lat, lng);
      return new THREE.Vector3(x, y, centerZ + 0.015);
    });
    return { id: lake.id, name: lake.name, color: lake.color, geometry, shoreline };
  });
}

export function createRiverPaths(heightAtGeo?: (lat: number, lng: number) => number): RiverPath[] {
  return riverDefinitions.map((river) => ({
    id: river.id,
    name: river.name,
    points: river.points.map(([lng, lat]) => {
      const [x, y] = toWorld(lat, lng);
      return new THREE.Vector3(x, y, Math.max(heightAtGeo?.(lat, lng) ?? terrainHeightAt(x, y), 0.075) + 0.018);
    }),
  }));
}

export function createTerrainContourGeometry(surfaces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const levels = [0.14, 0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7];
  for (const geometry of surfaces) {
    const positions = geometry.getAttribute('position');
    for (let offset = 0; offset + 2 < positions.count; offset += 3) {
      const triangle = [0, 1, 2].map((corner) => new THREE.Vector3(
        positions.getX(offset + corner), positions.getY(offset + corner), positions.getZ(offset + corner),
      ));
      for (const level of levels) {
        const crossings: THREE.Vector3[] = [];
        for (let edge = 0; edge < 3; edge += 1) {
          const a = triangle[edge]!; const b = triangle[(edge + 1) % 3]!;
          if ((a.z < level && b.z > level) || (b.z < level && a.z > level)) {
            const amount = (level - a.z) / (b.z - a.z);
            crossings.push(new THREE.Vector3(THREE.MathUtils.lerp(a.x, b.x, amount), THREE.MathUtils.lerp(a.y, b.y, amount), level + 0.007));
          }
        }
        if (crossings.length === 2) points.push(crossings[0]!, crossings[1]!);
      }
    }
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

export function createAmbientParticleGeometry(heightAtGeo?: (lat: number, lng: number) => number): THREE.BufferGeometry {
  const positions: number[] = [];
  const terrainHeights: number[] = [];
  const surfaceOffsets: number[] = [];
  const kinds: number[] = [];
  const seeds: number[] = [];
  const targets = [
    { id: 'karadeniz', count: 16, kind: 0 },
    { id: 'ic-anadolu', count: 16, kind: 1 },
  ];
  let seed = 91;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (const target of targets) {
    const feature = regionFeatures.find((entry) => entry.properties.id === target.id);
    if (!feature) continue;
    const featurePolygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    const all = featurePolygons.flat(2);
    const minLng = Math.min(...all.map(([lng]) => lng)); const maxLng = Math.max(...all.map(([lng]) => lng));
    const minLat = Math.min(...all.map(([, lat]) => lat)); const maxLat = Math.max(...all.map(([, lat]) => lat));
    let placed = 0;
    for (let attempt = 0; attempt < 700 && placed < target.count; attempt += 1) {
      const lng = minLng + random() * (maxLng - minLng); const lat = minLat + random() * (maxLat - minLat);
      if (!containsPoint(feature, lng, lat)) continue;
      const [x, y] = toWorld(lat, lng);
      const terrainHeight = heightAtGeo?.(lat, lng) ?? terrainHeightAt(x, y);
      const surfaceOffset = 0.1 + random() * 0.24;
      positions.push(x, y, terrainHeight + surfaceOffset);
      terrainHeights.push(terrainHeight);
      surfaceOffsets.push(surfaceOffset);
      kinds.push(target.kind);
      seeds.push(random() * 100);
      placed += 1;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aTerrainHeight', new THREE.Float32BufferAttribute(terrainHeights, 1));
  geometry.setAttribute('aSurfaceOffset', new THREE.Float32BufferAttribute(surfaceOffsets, 1));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  return geometry;
}

export interface AmbientLayerState { fog: boolean; water: boolean; cloudShadows: boolean; particles: boolean; boundaryPulse: boolean; reliefBreathing: boolean }
export function getAmbientLayerState(reducedMotion: boolean): AmbientLayerState {
  const active = !reducedMotion;
  return { fog: true, water: active, cloudShadows: active, particles: active, boundaryPulse: active, reliefBreathing: active };
}
export function clampBoundaryLineWidth(distance: number): number {
  return THREE.MathUtils.clamp(22 / Math.max(distance, 0.01), 1, 2.5);
}
