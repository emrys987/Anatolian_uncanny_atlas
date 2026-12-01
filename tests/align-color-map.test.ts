import { describe, expect, it } from 'vitest';
import { alignColorPixels, detectPaintedLandBounds, flattenReliefShading, isPaintedLandColor } from '../scripts/align-color-map.mjs';

function setPixel(data: Uint8Array, width: number, x: number, y: number, color: [number, number, number]) {
  const offset = (y * width + x) * 4;
  data[offset] = color[0];
  data[offset + 1] = color[1];
  data[offset + 2] = color[2];
  data[offset + 3] = 255;
}

describe('painted color map registration', () => {
  it('uses the main connected land shape and ignores dark edge bands and isolated artifacts', () => {
    const width = 32;
    const height = 20;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) setPixel(data, width, x, y, [40, 140, 160]);
    for (let y = 5; y <= 10; y += 1) for (let x = 6; x <= 13; x += 1) setPixel(data, width, x, y, [196, 166, 105]);
    for (let y = 0; y < height; y += 1) setPixel(data, width, width - 1, y, [8, 12, 15]);
    setPixel(data, width, 28, 15, [200, 170, 108]);

    expect(detectPaintedLandBounds(data, width, height)).toEqual({ left: 6, top: 5, right: 13, bottom: 10 });
  });

  it('classifies cyan water and dark muted bands as sea', () => {
    expect(isPaintedLandColor(40, 140, 160)).toBe(false);
    expect(isPaintedLandColor(8, 12, 15)).toBe(false);
    expect(isPaintedLandColor(80, 82, 81)).toBe(false);
    expect(isPaintedLandColor(196, 166, 105)).toBe(true);
  });

  it('resamples the whole color crop into the silhouette bbox for the geometry mask to clip', () => {
    const source = new Uint8Array(3 * 3 * 4);
    for (let y = 0; y < 3; y += 1) for (let x = 0; x < 3; x += 1) setPixel(source, 3, x, y, [100 + x * 30, 120 + y * 20, 80]);
    const result = alignColorPixels(source, 3, 3, 20, 20, { left: 0, top: 0, right: 2, bottom: 2 }, { left: 4, top: 4, right: 15, bottom: 15 });
    const registeredBounds = detectPaintedLandBounds(result, 20, 20);

    expect(registeredBounds).toEqual({ left: 4, top: 4, right: 15, bottom: 15 });
    expect([...result.slice(0, 4)]).toEqual([6, 14, 18, 255]);
    expect([...result.slice((4 * 20 + 4) * 4, (4 * 20 + 4) * 4 + 4)]).toEqual([100, 120, 80, 255]);
  });

  it('replaces turquoise water with nearby land color so it cannot paint coastal land blue', () => {
    const source = new Uint8Array(3 * 3 * 4);
    for (let y = 0; y < 3; y += 1) for (let x = 0; x < 3; x += 1) setPixel(source, 3, x, y, [42, 154, 171]);
    const result = alignColorPixels(source, 3, 3, 8, 8, { left: 0, top: 0, right: 2, bottom: 2 }, { left: 1, top: 1, right: 6, bottom: 6 });
    const offset = (3 * 8 + 3) * 4;
    expect([...result.slice(offset, offset + 4)]).toEqual([72, 77, 62, 255]);
  });

  it('reduces baked luminance relief and saturation while preserving the land mask', () => {
    const width = 48;
    const height = 24;
    const source = new Uint8Array(width * height * 4);
    const mask = new Uint8Array(width * height).fill(255);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const shade = 42 + (x / (width - 1)) * 178;
        setPixel(source, width, x, y, [shade, shade * 0.78, shade * 0.56]);
      }
    }

    const result = flattenReliefShading(source, width, height, mask, 8);
    const sourceLeft = source[(height / 2 * width + 4) * 4] ?? 0;
    const sourceRight = source[(height / 2 * width + width - 5) * 4] ?? 0;
    const resultLeft = result[(height / 2 * width + 4) * 4] ?? 0;
    const resultRight = result[(height / 2 * width + width - 5) * 4] ?? 0;
    const sourceSaturation = (source[0]! - source[1]!) / source[0]!;
    const resultSaturation = (result[0]! - result[1]!) / result[0]!;

    expect(Math.abs(resultRight - resultLeft)).toBeLessThan(Math.abs(sourceRight - sourceLeft) * 0.5);
    expect(resultSaturation).toBeLessThan(sourceSaturation * 0.8);
    expect(result[(height / 2 * width + 4) * 4 + 3]).toBe(255);
  });
});
