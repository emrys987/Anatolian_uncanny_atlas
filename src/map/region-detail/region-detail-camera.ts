import { easeInOutCubic } from '../camera-rig';
import {
  REGION_DETAIL_CAMERA_FOV,
  REGION_DETAIL_MAX_DISTANCE_SCALE,
  REGION_DETAIL_MAX_TILT_DEGREES,
  REGION_DETAIL_MAX_YAW_DEGREES,
  REGION_DETAIL_MIN_DISTANCE_SCALE,
  REGION_DETAIL_MIN_TILT_DEGREES,
  REGION_DETAIL_RELIEF_SCALE,
  REGION_DETAIL_TARGET_PADDING,
  REGION_DETAIL_TILT_DEGREES,
} from './region-detail-config';
import type { RegionDetailScene } from './build-region-detail-geometry';

export interface DetailPose {
  target: [number, number, number];
  distance: number;
  yawDegrees: number;
  tiltDegrees: number;
}

export interface DetailTargetBounds {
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

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function getDetailCameraPosition(pose: DetailPose): [number, number, number] {
  const tilt = (finiteOr(pose.tiltDegrees, REGION_DETAIL_TILT_DEGREES) * Math.PI) / 180;
  const yaw = (finiteOr(pose.yawDegrees, 0) * Math.PI) / 180;
  const distance = positiveDistance(pose.distance);
  const horizontal = Math.cos(tilt) * distance;
  return [
    pose.target[0] + Math.sin(yaw) * horizontal,
    pose.target[1] - Math.cos(yaw) * horizontal,
    pose.target[2] + Math.sin(tilt) * distance,
  ];
}

export function fitDetailDistance(
  scene: RegionDetailScene,
  aspect: number,
  fovDegrees = REGION_DETAIL_CAMERA_FOV,
  tiltDegrees = REGION_DETAIL_TILT_DEGREES,
  reliefHeight = REGION_DETAIL_RELIEF_SCALE,
): number {
  const safeWidth = Math.max(0.01, finiteOr(scene.width, 0.01));
  const safeHeight = Math.max(0.01, finiteOr(scene.height, 0.01));
  const safeAspect = Math.max(0.5, finiteOr(aspect, 1));
  const verticalHalfFov = (clamp(finiteOr(fovDegrees, REGION_DETAIL_CAMERA_FOV), 5, 120) / 2) * (Math.PI / 180);
  const horizontalTangent = Math.tan(verticalHalfFov) * safeAspect;
  const verticalTangent = Math.tan(verticalHalfFov);
  const tilt = (clamp(finiteOr(tiltDegrees, REGION_DETAIL_TILT_DEGREES), 0, 89) * Math.PI) / 180;
  const cosine = Math.cos(tilt);
  const sine = Math.sin(tilt);
  const relief = Math.max(0, finiteOr(reliefHeight, 0));
  const halfWidth = safeWidth / 2;
  const halfHeight = safeHeight / 2;
  let distance = Math.max(safeWidth, safeHeight, 1) * 1.2;
  for (let iteration = 0; iteration < 14; iteration += 1) {
    const eyeY = -distance * cosine;
    const eyeZ = distance * sine;
    let requiredRatio = 0;
    let behindCamera = false;
    for (const x of [-halfWidth, halfWidth]) {
      for (const y of [-halfHeight, halfHeight]) {
        for (const z of [0, relief]) {
          const offsetY = y - eyeY;
          const offsetZ = z - eyeZ;
          const depth = offsetY * cosine - offsetZ * sine;
          if (depth <= 0.001) {
            behindCamera = true;
            break;
          }
          const screenY = offsetY * sine + offsetZ * cosine;
          requiredRatio = Math.max(
            requiredRatio,
            Math.abs(x) / (horizontalTangent * depth),
            Math.abs(screenY) / (verticalTangent * depth),
          );
        }
        if (behindCamera) break;
      }
      if (behindCamera) break;
    }
    if (behindCamera) {
      distance *= 1.8;
      continue;
    }
    distance *= requiredRatio / 0.88;
  }
  return distance;
}

export function clampDetailPose(pose: DetailPose, bounds: DetailTargetBounds, fitDistance: number): DetailPose {
  const width = Math.max(0, finiteOr(bounds.maxX - bounds.minX, 0));
  const height = Math.max(0, finiteOr(bounds.maxY - bounds.minY, 0));
  const paddingX = width * REGION_DETAIL_TARGET_PADDING;
  const paddingY = height * REGION_DETAIL_TARGET_PADDING;
  const centerX = finiteOr((bounds.minX + bounds.maxX) / 2, 0);
  const centerY = finiteOr((bounds.minY + bounds.maxY) / 2, 0);
  const safeFit = positiveDistance(fitDistance);
  return {
    target: [
      clamp(finiteOr(pose.target[0], centerX), bounds.minX - paddingX, bounds.maxX + paddingX),
      clamp(finiteOr(pose.target[1], centerY), bounds.minY - paddingY, bounds.maxY + paddingY),
      finiteOr(pose.target[2], 0),
    ],
    distance: clamp(
      positiveDistance(pose.distance),
      safeFit * REGION_DETAIL_MIN_DISTANCE_SCALE,
      safeFit * REGION_DETAIL_MAX_DISTANCE_SCALE,
    ),
    yawDegrees: clamp(
      finiteOr(pose.yawDegrees, 0),
      -REGION_DETAIL_MAX_YAW_DEGREES,
      REGION_DETAIL_MAX_YAW_DEGREES,
    ),
    tiltDegrees: clamp(
      finiteOr(pose.tiltDegrees, REGION_DETAIL_TILT_DEGREES),
      REGION_DETAIL_MIN_TILT_DEGREES,
      REGION_DETAIL_MAX_TILT_DEGREES,
    ),
  };
}

export function interpolateDetailPose(from: DetailPose, to: DetailPose, progress: number): DetailPose {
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
    yawDegrees: from.yawDegrees + (to.yawDegrees - from.yawDegrees) * t,
    tiltDegrees: from.tiltDegrees + (to.tiltDegrees - from.tiltDegrees) * t,
  };
}

export function getDetailPoseFromCamera(
  position: readonly [number, number, number],
  target: readonly [number, number, number],
): DetailPose {
  const offsetX = position[0] - target[0];
  const offsetY = position[1] - target[1];
  const offsetZ = position[2] - target[2];
  const distance = Math.hypot(offsetX, offsetY, offsetZ);
  if (distance < 1e-6) {
    return { target: [target[0], target[1], target[2]], distance: 0.001, yawDegrees: 0, tiltDegrees: REGION_DETAIL_TILT_DEGREES };
  }
  return {
    target: [target[0], target[1], target[2]],
    distance,
    yawDegrees: (Math.atan2(offsetX, -offsetY) * 180) / Math.PI,
    tiltDegrees: (Math.asin(clamp(offsetZ / distance, -1, 1)) * 180) / Math.PI,
  };
}
