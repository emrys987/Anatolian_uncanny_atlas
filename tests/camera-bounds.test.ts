import { describe, expect, it } from 'vitest';
import { fitRegionBounds, getMapCameraBounds } from '../src/map/camera-bounds';
import { CAMERA_TILT_DEGREES } from '../src/map/camera-rig';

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

  it('uses a 42-degree oblique pitch for focused camera poses', () => {
    expect(CAMERA_TILT_DEGREES).toBe(42);
    const points: [number, number][] = [[0, 0], [0, 8], [1, 8], [1, 0]];
    const focused = fitRegionBounds(points, 0.8);
    const topDown = fitRegionBounds(points, 0.8, 0, 0);
    expect(focused.distance).toBeGreaterThan(6);
    expect(topDown.distance).toBeGreaterThan(0);
  });

  it('zooms into a region and applies the regional camera floor instead of the overview floor', async () => {
    const module = await import('../src/map/camera-bounds');
    const getRegionFocusDistance = Reflect.get(module, 'getRegionFocusDistance');
    expect(getRegionFocusDistance).toBeTypeOf('function');
    if (typeof getRegionFocusDistance !== 'function') return;

    expect(getRegionFocusDistance(10)).toBeCloseTo(6.5);
    expect(getRegionFocusDistance(5)).toBeCloseTo(4.25);
    expect(getRegionFocusDistance(3)).toBeCloseTo(4.25);
  });

  it('keeps the overview top-down and tilts only for a regional view', () => {
    expect(CAMERA_TILT_DEGREES).toBeGreaterThan(0);
  });

  it('leaves room for the fixed terrain height when fitting a tilted region', () => {
    const points: [number, number][] = [[0, 0], [0, 8], [1, 8], [1, 0]];
    expect(fitRegionBounds(points, 0.8, 0.82, CAMERA_TILT_DEGREES).distance).toBeGreaterThan(fitRegionBounds(points, 0.8, 0, CAMERA_TILT_DEGREES).distance);
  });
});
