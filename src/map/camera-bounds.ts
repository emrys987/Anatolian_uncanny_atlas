import { CAMERA_TILT_DEGREES } from './camera-rig';
import { RELIEF_MAX } from './terrain-height';
import type { RegionId } from '../types/folklore';

const CAMERA_FOV_DEGREES = 34;
const MAP_FIT_WIDTH = 17.5;
const MAP_FIT_HEIGHT = 10.5;
export const REGION_FOCUS_DISTANCE_SCALE = 0.65;
export const REGION_FOCUS_MIN_DISTANCE = 4.25;

export interface RegionFocusProfile {
  tiltDegrees: number;
  distanceScale: number;
  minDistance: number;
  sea: { background: string; deep: string; shelf: string };
  skirtColor: readonly [number, number, number];
}

const STANDARD_REGION_FOCUS_PROFILE: RegionFocusProfile = Object.freeze({
  tiltDegrees: CAMERA_TILT_DEGREES,
  distanceScale: REGION_FOCUS_DISTANCE_SCALE,
  minDistance: REGION_FOCUS_MIN_DISTANCE,
  sea: Object.freeze({ background: '#091619', deep: '#0b1a1d', shelf: '#213131' }),
  skirtColor: Object.freeze([0.007, 0.014, 0.013]) as readonly [number, number, number],
});

const CLOSE_REGION_FOCUS_PROFILE: RegionFocusProfile = Object.freeze({
  tiltDegrees: 64,
  distanceScale: 0.52,
  minDistance: 3.5,
  sea: Object.freeze({ background: '#60766a', deep: '#68806f', shelf: '#80947e' }),
  skirtColor: Object.freeze([0.024, 0.04, 0.03]) as readonly [number, number, number],
});

const IC_ANADOLU_FOCUS_PROFILE: RegionFocusProfile = Object.freeze({
  ...CLOSE_REGION_FOCUS_PROFILE,
  tiltDegrees: 59,
});

const AKDENIZ_FOCUS_PROFILE: RegionFocusProfile = Object.freeze({
  ...CLOSE_REGION_FOCUS_PROFILE,
  distanceScale: CLOSE_REGION_FOCUS_PROFILE.distanceScale * 0.7,
  minDistance: 2.8,
});

const closeRegionIds = new Set<RegionId>([
  'ege',
  'guneydogu-anadolu',
  'akdeniz',
  'dogu-anadolu',
]);

export function getRegionFocusProfile(regionId: RegionId | null): RegionFocusProfile {
  if (regionId === 'akdeniz') return AKDENIZ_FOCUS_PROFILE;
  if (regionId === 'ic-anadolu') return IC_ANADOLU_FOCUS_PROFILE;
  return regionId && closeRegionIds.has(regionId) ? CLOSE_REGION_FOCUS_PROFILE : STANDARD_REGION_FOCUS_PROFILE;
}

export function getPointCentroid(points: readonly [number, number][]): [number, number] | null {
  let xTotal = 0;
  let yTotal = 0;
  let count = 0;

  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    xTotal += x;
    yTotal += y;
    count += 1;
  }

  return count > 0 ? [xTotal / count, yTotal / count] : null;
}

export function getRegionFocusTarget(
  regionId: RegionId | null,
  pinPositions: readonly [number, number][],
  fallback: [number, number],
): [number, number] {
  if (regionId !== 'akdeniz') return fallback;
  return getPointCentroid(pinPositions) ?? fallback;
}

function getTiltComponents(tiltDegrees: number) {
  const angle = (Math.max(0, Math.min(80, tiltDegrees)) * Math.PI) / 180;
  return { horizontal: Math.sin(angle), vertical: Math.cos(angle) };
}

export interface MapCameraBounds {
  overviewDistance: number;
  maxDistance: number;
}

export interface RegionMapBounds {
  centerX: number;
  centerY: number;
  distance: number;
}

export function getRegionFocusDistance(
  fitDistance: number,
  minDistance = REGION_FOCUS_MIN_DISTANCE,
  distanceScale = REGION_FOCUS_DISTANCE_SCALE,
): number {
  const safeMinDistance = Number.isFinite(minDistance) ? Math.max(0.001, minDistance) : REGION_FOCUS_MIN_DISTANCE;
  const safeFitDistance = Number.isFinite(fitDistance) ? Math.max(0.001, fitDistance) : safeMinDistance;
  const safeDistanceScale = Number.isFinite(distanceScale) ? Math.max(0.1, distanceScale) : REGION_FOCUS_DISTANCE_SCALE;
  return Math.max(safeMinDistance, safeFitDistance * safeDistanceScale);
}

export function fitRegionBounds(
  points: readonly [number, number][],
  aspect: number,
  maxTerrainHeight = RELIEF_MAX,
  tiltDegrees = CAMERA_TILT_DEGREES,
): RegionMapBounds {
  if (points.length === 0) throw new Error('A region needs at least one map point to fit.');
  const safeAspect = Math.max(0.5, aspect);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const width = Math.max(0.75, Math.max(...xs) - Math.min(...xs));
  const height = Math.max(0.75, Math.max(...ys) - Math.min(...ys));
  const verticalFov = (CAMERA_FOV_DEGREES / 2) * (Math.PI / 180);
  const horizontalFov = Math.atan(Math.tan(verticalFov) * safeAspect);
  const tilt = getTiltComponents(tiltDegrees);
  const projectedHeight = height * tilt.vertical + Math.max(0, maxTerrainHeight) * tilt.horizontal;
  const distance = Math.max(projectedHeight / (2 * Math.tan(verticalFov)), width / (2 * Math.tan(horizontalFov))) * 1.16 + 0.82;
  return { centerX: (Math.min(...xs) + Math.max(...xs)) / 2, centerY: (Math.min(...ys) + Math.max(...ys)) / 2, distance };
}

export function getMapCameraBounds(
  aspect: number,
  mapWidth = MAP_FIT_WIDTH,
  mapHeight = MAP_FIT_HEIGHT,
  tiltDegrees = 0,
): MapCameraBounds {
  const safeAspect = Math.max(0.5, aspect);
  const halfFovRadians = (CAMERA_FOV_DEGREES / 2) * (Math.PI / 180);
  const verticalFov = halfFovRadians;
  const horizontalFov = Math.atan(Math.tan(verticalFov) * safeAspect);
  const tilt = getTiltComponents(tiltDegrees);
  const projectedMapHeight = Math.max(0, mapHeight) * tilt.vertical + RELIEF_MAX * tilt.horizontal;
  const overviewDistance = Math.max(
    21,
    mapWidth / (2 * Math.tan(horizontalFov)),
    projectedMapHeight / (2 * Math.tan(verticalFov)),
  );
  return {
    overviewDistance,
    maxDistance: Math.max(30, overviewDistance),
  };
}
