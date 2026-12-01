import { describe, expect, it } from 'vitest';
import { CAMERA_TILT_FROM_TOP_DEGREES, CAMERA_TRANSITION_SECONDS, fitRegionBounds, getCameraOffset, getMapCameraBounds, getCameraPositionForTarget } from '../src/map/camera-bounds';

describe('map camera bounds', () => {
  it('caps zooming out at 30 units on wide viewports', () => {
    const bounds = getMapCameraBounds(1.6);
    expect(bounds.overviewDistance).toBe(21);
    expect(bounds.maxDistance).toBe(30);
  });

  it('keeps the full overview fit available on narrow viewports', () => {
    const bounds = getMapCameraBounds(0.45);
    expect(bounds.overviewDistance).toBeGreaterThan(30);
    expect(bounds.maxDistance).toBe(bounds.overviewDistance);
  });

  it('never sets the control limit below the calculated overview fit', () => {
    for (const aspect of [0.45, 0.75, 1, 1.4, 2.4]) {
      const bounds = getMapCameraBounds(aspect);
      expect(bounds.maxDistance).toBeGreaterThanOrEqual(bounds.overviewDistance);
    }
  });

  it('fits the complete regional boundary and centers its bounds', () => {
    const fit = fitRegionBounds([[-3, -1], [5, -1], [5, 3], [-3, 3]], 1.5);
    expect(fit.centerX).toBe(1);
    expect(fit.centerY).toBe(1);
    expect(fit.distance).toBeGreaterThan(7);
  });

  it('uses the selected 36-degree oblique camera pitch from top-down', () => {
    expect(CAMERA_TILT_FROM_TOP_DEGREES).toBe(36);
    const offset = getCameraOffset(10, CAMERA_TILT_FROM_TOP_DEGREES);
    expect(offset.horizontal).toBeCloseTo(10 * Math.sin((36 * Math.PI) / 180));
    expect(offset.vertical).toBeCloseTo(10 * Math.cos((36 * Math.PI) / 180));
  });

  it('slows focus transitions to one and a half seconds', () => {
    expect(CAMERA_TRANSITION_SECONDS).toBe(1.5);
  });

  it('derives the camera position from its target so target height changes do not alter the orbit offset', () => {
    const target = { x: 4, y: -2, z: 1.25 };
    const camera = getCameraPositionForTarget(target, 12, 36);
    expect(camera.x).toBe(target.x);
    expect(camera.y - target.y).toBeCloseTo(-12 * Math.sin((36 * Math.PI) / 180));
    expect(camera.z - target.z).toBeCloseTo(12 * Math.cos((36 * Math.PI) / 180));
    const raisedTarget = getCameraPositionForTarget({ ...target, z: 2 }, 12, 36);
    expect(raisedTarget.z - camera.z).toBeCloseTo(0.75);
  });

  it('keeps the overview top-down and tilts only for a regional view', () => {
    expect(getCameraOffset(10, 0)).toEqual({ horizontal: 0, vertical: 10 });
  });

  it('leaves additional room for the raised terrain when fitting a tilted region', () => {
    const points: [number, number][] = [[0, 0], [0, 8], [1, 8], [1, 0]];
    expect(fitRegionBounds(points, 0.8, 1.886, CAMERA_TILT_FROM_TOP_DEGREES).distance).toBeGreaterThan(fitRegionBounds(points, 0.8, 0, CAMERA_TILT_FROM_TOP_DEGREES).distance);
  });
});
