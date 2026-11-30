import { describe, expect, it } from 'vitest';
import { createRegionGlowGeometries } from '../src/map/buildTurkeyGeometry';

describe('regional glass glow geometry', () => {
  it('creates a non-empty clipped fill for each of the seven regions', () => {
    const fills = createRegionGlowGeometries(() => 0.2);
    expect(fills).toHaveLength(7);
    expect(fills.every((fill) => fill.geometry.getAttribute('position').count > 0)).toBe(true);
    fills.forEach((fill) => fill.geometry.dispose());
  });
});
