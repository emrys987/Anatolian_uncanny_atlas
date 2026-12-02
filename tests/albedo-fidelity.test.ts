import { describe, expect, it } from 'vitest';
import { deltaE2000, measureAlbedoFidelity } from '../scripts/verify-albedo-fidelity.mjs';

function solid(width: number, height: number, color: [number, number, number]): Uint8Array {
  const pixels = new Uint8Array(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    pixels[pixel * 4] = color[0];
    pixels[pixel * 4 + 1] = color[1];
    pixels[pixel * 4 + 2] = color[2];
    pixels[pixel * 4 + 3] = 255;
  }
  return pixels;
}

describe('original albedo fidelity', () => {
  it('implements the CIEDE2000 reference pair', () => {
    expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 4);
  });

  it('passes unchanged source color and hillshade metrics', () => {
    const width = 5;
    const height = 5;
    const reference = solid(width, height, [112, 101, 77]);
    const target = Uint8Array.from(reference);
    const mask = new Uint8Array(width * height).fill(255);
    const result = measureAlbedoFidelity(target, reference, width, height, mask);

    expect(result.meanDeltaE).toBe(0);
    expect(result.p90DeltaE).toBe(0);
    expect(result.saturationRatio).toBe(1);
    expect(result.brightnessRatio).toBe(1);
    expect(result.detailEnergyRatio).toBe(1);
    expect(result.passed).toBe(true);
  });

  it('fails a palette shift even when saturation and brightness stay close', () => {
    const width = 5;
    const height = 5;
    const reference = solid(width, height, [112, 101, 77]);
    const target = solid(width, height, [121, 116, 82]);
    const mask = new Uint8Array(width * height).fill(255);

    expect(measureAlbedoFidelity(target, reference, width, height, mask).passed).toBe(false);
  });
});
