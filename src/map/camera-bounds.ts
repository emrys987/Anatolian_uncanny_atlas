const CAMERA_FOV_DEGREES = 34;
const MAP_FIT_WIDTH = 17.5;

export interface MapCameraBounds {
  overviewDistance: number;
  maxDistance: number;
}

export interface RegionMapBounds {
  centerX: number;
  centerY: number;
  distance: number;
}

export function fitRegionBounds(points: readonly [number, number][], aspect: number): RegionMapBounds {
  if (points.length === 0) throw new Error('A region needs at least one map point to fit.');
  const safeAspect = Math.max(0.5, aspect);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const width = Math.max(0.75, Math.max(...xs) - Math.min(...xs));
  const height = Math.max(0.75, Math.max(...ys) - Math.min(...ys));
  const verticalFov = (CAMERA_FOV_DEGREES / 2) * (Math.PI / 180);
  const horizontalFov = Math.atan(Math.tan(verticalFov) * safeAspect);
  const distance = Math.max(height / (2 * Math.tan(verticalFov)), width / (2 * Math.tan(horizontalFov))) * 1.16 + 0.82;
  return { centerX: (Math.min(...xs) + Math.max(...xs)) / 2, centerY: (Math.min(...ys) + Math.max(...ys)) / 2, distance };
}

export function getMapCameraBounds(aspect: number): MapCameraBounds {
  const safeAspect = Math.max(0.5, aspect);
  const halfFovRadians = (CAMERA_FOV_DEGREES / 2) * (Math.PI / 180);
  const overviewDistance = Math.max(21, MAP_FIT_WIDTH / (2 * Math.tan(halfFovRadians) * safeAspect));
  return {
    overviewDistance,
    maxDistance: Math.max(30, overviewDistance),
  };
}
