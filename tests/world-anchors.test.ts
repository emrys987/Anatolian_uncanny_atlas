import { describe, expect, it } from 'vitest';
import { getSurfaceAnchorHeight, getSurfaceLayerOffsetCorrection } from '../src/map/world-anchors';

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

  it('keeps its terrain-relative height aligned with the amplified surface', () => {
    expect(getSurfaceAnchorHeight(0.72, 0.19, 1, 2.6)).toBeCloseTo(2.062);
  });

  it('scales the terrain below a layer while keeping its clearance fixed', () => {
    const terrainHeight = 0.72;
    const surfaceOffset = 0.045;
    const reliefScale = 2.6;
    const transformedHeight = (terrainHeight + surfaceOffset) * reliefScale
      + getSurfaceLayerOffsetCorrection(reliefScale, surfaceOffset);

    expect(transformedHeight).toBeCloseTo(terrainHeight * reliefScale + surfaceOffset);
  });
});
