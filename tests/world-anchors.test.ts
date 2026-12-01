import { describe, expect, it } from 'vitest';
import { getSurfaceAnchorHeight } from '../src/map/world-anchors';

describe('terrain-bound HTML anchors', () => {
  it('follows the relief reveal height without changing the screen-space offset', () => {
    expect(getSurfaceAnchorHeight(0.72, 0.31, 0)).toBeCloseTo(0.31);
    expect(getSurfaceAnchorHeight(0.72, 0.31, 0.5)).toBeCloseTo(0.67);
    expect(getSurfaceAnchorHeight(0.72, 0.31, 1)).toBeCloseTo(1.03);
  });

  it('clamps progress when an animation value goes beyond its endpoints', () => {
    expect(getSurfaceAnchorHeight(0.72, 0.19, -1)).toBeCloseTo(0.19);
    expect(getSurfaceAnchorHeight(0.72, 0.19, 2)).toBeCloseTo(0.91);
  });

  it('keeps terrain clearance fixed because the terrain itself is not zoom-scaled', () => {
    expect(getSurfaceAnchorHeight(0.72, 0.19, 1)).toBeCloseTo(0.91);
  });
});
