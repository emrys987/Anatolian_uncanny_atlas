import { describe, expect, it } from 'vitest';
import { getMapCameraBounds } from '../src/map/camera-bounds';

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
});
