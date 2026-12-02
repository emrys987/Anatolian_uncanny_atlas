export const CAMERA_TWEEN_SECONDS = 1.1;
export const CAMERA_TILT_DEGREES = 42;
export const OVERVIEW_RELIEF_FLOOR = 0.22;
export const CAMERA_MIN_DISTANCE = 6;
export const CAMERA_WHEEL_SENSITIVITY = 0.001;

export type CameraTarget = readonly [x: number, y: number, z: number];

export interface CameraPose {
  target: CameraTarget;
  distance: number;
  tiltDegrees: number;
}

export interface RegionFocusEffects {
  fogVisibility: number;
  neighborBrightness: number;
}

export interface CameraTargetBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function positiveDistance(distance: number): number {
  return Math.max(0.001, finiteOr(distance, 0.001));
}

export function clampCameraDistance(distance: number, minDistance: number, maxDistance: number): number {
  const min = Math.max(0.001, finiteOr(minDistance, CAMERA_MIN_DISTANCE));
  const max = Math.max(min, finiteOr(maxDistance, min));
  return Math.max(min, Math.min(max, positiveDistance(distance)));
}

export function easeInOutCubic(progress: number): number {
  const t = Math.max(0, Math.min(1, finiteOr(progress, 0)));
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

export function get3DTransitionProgress(tiltDegrees: number): number {
  const t = Math.max(0, Math.min(1, finiteOr(tiltDegrees, 0) / CAMERA_TILT_DEGREES));
  return t * t * (3 - 2 * t);
}

export function getReliefLightingProgress(tiltDegrees: number): number {
  const focusProgress = get3DTransitionProgress(tiltDegrees);
  return OVERVIEW_RELIEF_FLOOR + (1 - OVERVIEW_RELIEF_FLOOR) * focusProgress;
}

export function getRegionFocusEffects(progress: number): RegionFocusEffects {
  const t = Math.max(0, Math.min(1, finiteOr(progress, 0)));
  return {
    fogVisibility: 1 + (0.1 - 1) * t,
    neighborBrightness: 1 + (0.82 - 1) * t,
  };
}

export function interpolateCameraPose(from: CameraPose, to: CameraPose, progress: number): CameraPose {
  const t = easeInOutCubic(progress);
  if (t === 0) return from;
  if (t === 1) return to;
  const fromDistance = positiveDistance(from.distance);
  const toDistance = positiveDistance(to.distance);
  const distance = Math.exp(Math.log(fromDistance) + (Math.log(toDistance) - Math.log(fromDistance)) * t);
  return {
    target: [
      from.target[0] + (to.target[0] - from.target[0]) * t,
      from.target[1] + (to.target[1] - from.target[1]) * t,
      from.target[2] + (to.target[2] - from.target[2]) * t,
    ],
    distance,
    tiltDegrees: from.tiltDegrees + (to.tiltDegrees - from.tiltDegrees) * t,
  };
}

export function getCameraPosition(pose: CameraPose): [number, number, number] {
  const angle = (finiteOr(pose.tiltDegrees, 0) * Math.PI) / 180;
  const distance = positiveDistance(pose.distance);
  return [
    pose.target[0],
    pose.target[1] - distance * Math.sin(angle),
    pose.target[2] + distance * Math.cos(angle),
  ];
}

export function clampCameraTarget(
  target: CameraTarget,
  bounds: CameraTargetBounds,
  paddingRatio = 0.08,
): [number, number, number] {
  const centerX = finiteOr((bounds.minX + bounds.maxX) / 2, 0);
  const centerY = finiteOr((bounds.minY + bounds.maxY) / 2, 0);
  const width = Math.max(0, finiteOr(bounds.maxX - bounds.minX, 0));
  const height = Math.max(0, finiteOr(bounds.maxY - bounds.minY, 0));
  const padding = Math.max(0, finiteOr(paddingRatio, 0.08));
  const minX = bounds.minX - width * padding;
  const maxX = bounds.maxX + width * padding;
  const minY = bounds.minY - height * padding;
  const maxY = bounds.maxY + height * padding;
  return [
    Math.max(minX, Math.min(maxX, finiteOr(target[0], centerX))),
    Math.max(minY, Math.min(maxY, finiteOr(target[1], centerY))),
    finiteOr(target[2], 0),
  ];
}

export function zoomCameraPoseAroundPoint(
  pose: CameraPose,
  point: CameraTarget,
  deltaY: number,
  minDistance: number,
  maxDistance: number,
  sensitivity = CAMERA_WHEEL_SENSITIVITY,
): CameraPose {
  const currentDistance = positiveDistance(pose.distance);
  const delta = finiteOr(deltaY, 0);
  const nextDistance = clampCameraDistance(
    currentDistance * Math.exp(delta * finiteOr(sensitivity, CAMERA_WHEEL_SENSITIVITY)),
    minDistance,
    maxDistance,
  );
  const ratio = nextDistance / currentDistance;
  return {
    target: [
      point[0] + (pose.target[0] - point[0]) * ratio,
      point[1] + (pose.target[1] - point[1]) * ratio,
      point[2] + (pose.target[2] - point[2]) * ratio,
    ],
    distance: nextDistance,
    tiltDegrees: finiteOr(pose.tiltDegrees, 0),
  };
}
