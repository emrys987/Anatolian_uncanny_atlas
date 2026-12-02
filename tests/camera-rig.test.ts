import { describe, expect, it } from 'vitest';
import {
  CAMERA_TILT_DEGREES,
  CAMERA_TWEEN_SECONDS,
  OVERVIEW_RELIEF_FLOOR,
  clampCameraTarget,
  clampCameraDistance,
  easeInOutCubic,
  get3DTransitionProgress,
  getReliefLightingProgress,
  getCameraPosition,
  interpolateCameraPose,
  zoomCameraPoseAroundPoint,
} from '../src/map/camera-rig';

const overview = { target: [0, 0, 0] as const, distance: 30, tiltDegrees: 0 };

describe('camera rig motion', () => {
  it('uses the prescribed symmetric transition and focus angle', () => {
    expect(CAMERA_TWEEN_SECONDS).toBe(1.1);
    expect(CAMERA_TILT_DEGREES).toBe(42);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.2) + easeInOutCubic(0.8)).toBeCloseTo(1);
  });

  it('maps camera pitch to the terrain lighting contrast', () => {
    expect(get3DTransitionProgress(0)).toBe(0);
    expect(get3DTransitionProgress(21)).toBe(0.5);
    expect(get3DTransitionProgress(42)).toBe(1);
    expect(get3DTransitionProgress(63)).toBe(1);
  });

  it('keeps a subtle overview relief floor and raises it smoothly during region focus', () => {
    expect(OVERVIEW_RELIEF_FLOOR).toBe(0.22);
    expect(getReliefLightingProgress(0)).toBe(0.22);
    expect(getReliefLightingProgress(21)).toBeCloseTo(0.61);
    expect(getReliefLightingProgress(42)).toBe(1);
    expect(getReliefLightingProgress(Number.NaN)).toBe(0.22);
  });

  it('fades fog and surrounding-region brightness with the camera focus', async () => {
    const module = await import('../src/map/camera-rig');
    const getRegionFocusEffects = Reflect.get(module, 'getRegionFocusEffects');
    expect(getRegionFocusEffects).toBeTypeOf('function');
    if (typeof getRegionFocusEffects !== 'function') return;

    expect(getRegionFocusEffects(-1)).toEqual({ fogVisibility: 1, neighborBrightness: 1 });
    expect(getRegionFocusEffects(0.5).fogVisibility).toBeCloseTo(0.55);
    expect(getRegionFocusEffects(0.5).neighborBrightness).toBeCloseTo(0.91);
    expect(getRegionFocusEffects(1).fogVisibility).toBeCloseTo(0.1);
    expect(getRegionFocusEffects(1).neighborBrightness).toBeCloseTo(0.82);
    expect(getRegionFocusEffects(Number.NaN)).toEqual({ fogVisibility: 1, neighborBrightness: 1 });
  });

  it('interpolates target and tilt without overshooting and distance in log space', () => {
    const focused = { target: [8, -3, 0.4] as const, distance: 6, tiltDegrees: 30 };
    const halfway = interpolateCameraPose(overview, focused, 0.5);

    expect(halfway.target).toEqual([4, -1.5, 0.2]);
    expect(halfway.distance).toBeCloseTo(Math.sqrt(180));
    expect(halfway.tiltDegrees).toBe(15);
    expect(interpolateCameraPose(overview, focused, 0).distance).toBe(overview.distance);
    expect(interpolateCameraPose(overview, focused, 1)).toEqual(focused);

    let previousDistance = overview.distance;
    for (let step = 1; step <= 100; step += 1) {
      const pose = interpolateCameraPose(overview, focused, step / 100);
      expect(pose.distance).toBeLessThanOrEqual(previousDistance);
      expect(pose.distance).toBeGreaterThanOrEqual(focused.distance);
      expect(Object.values(pose).flat().every((value) => Number.isFinite(value))).toBe(true);
      previousDistance = pose.distance;
    }
    expect(interpolateCameraPose(overview, focused, Number.NaN)).toEqual(overview);
  });

  it('preserves a zoomed regional distance as the start of a new focus transition', () => {
    const currentDistance = clampCameraDistance(4.25, 4.25, 30);
    const current = { target: [0, 0, 0] as const, distance: currentDistance, tiltDegrees: 42 };
    const next = { target: [4, 2, 0.2] as const, distance: 5.62, tiltDegrees: 42 };

    expect(currentDistance).toBe(4.25);
    expect(interpolateCameraPose(current, next, 0).distance).toBe(4.25);
  });

  it('positions the camera north-up from target, distance, and tilt', () => {
    const position = getCameraPosition({ target: [4, -2, 1.25], distance: 12, tiltDegrees: 30 });
    expect(position[0]).toBe(4);
    expect(position[1]).toBeCloseTo(-2 - 12 * Math.sin(Math.PI / 6));
    expect(position[2]).toBeCloseTo(1.25 + 12 * Math.cos(Math.PI / 6));
  });

  it('keeps the pointer world point fixed through exponential zoom', () => {
    const pose = { target: [0, 0, 0] as const, distance: 20, tiltDegrees: 30 };
    const pointer = [5, 2, 0.3] as const;
    const zoomed = zoomCameraPoseAroundPoint(pose, pointer, -100, 6, 40);
    const positionBefore = getCameraPosition(pose);
    const positionAfter = getCameraPosition(zoomed);
    const ratio = zoomed.distance / pose.distance;

    expect(zoomed.distance).toBeLessThan(pose.distance);
    expect(zoomed.target[0]).toBeCloseTo(pointer[0] + ratio * (pose.target[0] - pointer[0]));
    expect(zoomed.target[1]).toBeCloseTo(pointer[1] + ratio * (pose.target[1] - pointer[1]));
    expect(zoomed.target[2]).toBeCloseTo(pointer[2] + ratio * (pose.target[2] - pointer[2]));
    expect(positionAfter[0]).toBeCloseTo(zoomed.target[0] + ratio * (positionBefore[0] - pose.target[0]));
    expect(positionAfter[1]).toBeCloseTo(zoomed.target[1] + ratio * (positionBefore[1] - pose.target[1]));
    expect(positionAfter[2]).toBeCloseTo(zoomed.target[2] + ratio * (positionBefore[2] - pose.target[2]));
    expect(zoomCameraPoseAroundPoint(pose, pointer, -10000, 6, 40).distance).toBe(6);
    expect(zoomCameraPoseAroundPoint(pose, pointer, 10000, 6, 40).distance).toBe(40);
  });

  it('clamps target to padded map bounds and keeps target height unchanged', () => {
    const bounds = { minX: -8, maxX: 8, minY: -3, maxY: 3 };
    expect(clampCameraTarget([20, -10, 0.7], bounds)).toEqual([9.28, -3.48, 0.7]);
    expect(clampCameraTarget([-20, 10, 0.7], bounds)).toEqual([-9.28, 3.48, 0.7]);
    expect(clampCameraTarget([Number.NaN, Number.POSITIVE_INFINITY, Number.NaN], bounds)).toEqual([0, 0, 0]);
  });
});
