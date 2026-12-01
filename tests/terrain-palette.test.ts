import { describe, expect, it } from 'vitest';
import { gradeMutedCartographicColor } from '../scripts/align-color-map.mjs';

function distance(left: readonly number[], right: readonly number[]): number {
  return Math.hypot((left[0] ?? 0) - (right[0] ?? 0), (left[1] ?? 0) - (right[1] ?? 0), (left[2] ?? 0) - (right[2] ?? 0));
}

describe('muted cartographic albedo palette', () => {
  it('gently moves sage, sienna, and slate paint toward the brief palette', () => {
    const sage = gradeMutedCartographicColor(72, 118, 65, 100);
    const sienna = gradeMutedCartographicColor(151, 91, 49, 100);
    const slate = gradeMutedCartographicColor(92, 101, 103, 100);

    expect(distance(sage, [125, 138, 106])).toBeLessThan(distance([72, 118, 65], [125, 138, 106]));
    expect(distance(sienna, [169, 122, 82])).toBeLessThan(distance([151, 91, 49], [169, 122, 82]));
    expect(distance(slate, [111, 116, 114])).toBeLessThan(distance([92, 101, 103], [111, 116, 114]));
  });
});
