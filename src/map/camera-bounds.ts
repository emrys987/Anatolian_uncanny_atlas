import { CAMERA_TILT_DEGREES } from './camera-rig';
import { RELIEF_MAX } from './terrain-height';

const CAMERA_FOV_DEGREES = 34;
const MAP_FIT_WIDTH = 17.5;
const MAP_FIT_HEIGHT = 10.5;
export const REGION_FOCUS_DISTANCE_SCALE = 0.65;
export const REGION_FOCUS_MIN_DISTANCE = 4.25;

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

export function getRegionFocusDistance(fitDistance: number, minDistance = REGION_FOCUS_MIN_DISTANCE): number {
  const safeMinDistance = Number.isFinite(minDistance) ? Math.max(0.001, minDistance) : REGION_FOCUS_MIN_DISTANCE;
  const safeFitDistance = Number.isFinite(fitDistance) ? Math.max(0.001, fitDistance) : safeMinDistance;
  return Math.max(safeMinDistance, safeFitDistance * REGION_FOCUS_DISTANCE_SCALE);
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
