import { describe, expect, it } from 'vitest';
import { getSurfaceAnchorHeight } from '../src/map/world-anchors';

describe('terrain-bound HTML anchors', () => {
  it('keeps each anchor at its static sampled height and clearance', () => {
    expect(getSurfaceAnchorHeight(0.72, 0.19)).toBeCloseTo(0.91);
  });
});
