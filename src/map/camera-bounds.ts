const CAMERA_FOV_DEGREES = 34;
const MAP_FIT_WIDTH = 17.5;

export interface MapCameraBounds {
  overviewDistance: number;
  maxDistance: number;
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
