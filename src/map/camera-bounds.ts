import { MAX_RELIEF_SCALE } from './terrain-relief';
import { TERRAIN_HEIGHT } from './terrain-sampler';

const CAMERA_FOV_DEGREES = 34;
const MAP_FIT_WIDTH = 17.5;
const MAP_FIT_HEIGHT = 10.5;
export const CAMERA_TILT_FROM_TOP_DEGREES = 36;
export const CAMERA_TRANSITION_SECONDS = 1.5;

function getTiltComponents(tiltDegrees: number) {
  const angle = (Math.max(0, Math.min(80, tiltDegrees)) * Math.PI) / 180;
  return { horizontal: Math.sin(angle), vertical: Math.cos(angle) };
}

export function getCameraOffset(distance: number, tiltDegrees = 0): { horizontal: number; vertical: number } {
  const tilt = getTiltComponents(tiltDegrees);
  return {
    horizontal: distance * tilt.horizontal,
    vertical: distance * tilt.vertical,
  };
}

export function getCameraPositionForTarget(
  target: { x: number; y: number; z: number },
  distance: number,
  tiltDegrees: number,
): { x: number; y: number; z: number } {
  const offset = getCameraOffset(distance, tiltDegrees);
  return { x: target.x, y: target.y - offset.horizontal, z: target.z + offset.vertical };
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

export function fitRegionBounds(
  points: readonly [number, number][],
  aspect: number,
  maxTerrainHeight = TERRAIN_HEIGHT * MAX_RELIEF_SCALE,
  tiltDegrees = CAMERA_TILT_FROM_TOP_DEGREES,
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
  const projectedMapHeight = Math.max(0, mapHeight) * tilt.vertical + TERRAIN_HEIGHT * MAX_RELIEF_SCALE * tilt.horizontal;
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
