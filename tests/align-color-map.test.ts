import { describe, expect, it } from 'vitest';
import { alignColorPixels, despillCyanLandPixels, detectPaintedLandBounds, featherLandMask, isPaintedLandColor, measureTurquoiseArtifactRatio, processAlignedAlbedo } from '../scripts/align-color-map.mjs';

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

  it('uses the stricter cyan threshold and a channel-wise 3x3 land median', () => {
    const width = 3;
    const height = 3;
    const pixels = new Uint8Array(width * height * 4);
    const mask = new Uint8Array(width * height).fill(255);
    const neighbors: [number, number, number][] = [
      [70, 60, 10], [90, 60, 20], [90, 60, 30],
      [100, 60, 40], [100, 123, 119], [110, 60, 50],
      [110, 60, 60], [250, 60, 240], [130, 60, 70],
    ];
    neighbors.forEach((color, index) => setPixel(pixels, width, index % width, Math.floor(index / width), color));

    const corrected = despillCyanLandPixels(pixels, width, height, mask);
    const center = (1 * width + 1) * 4;
    expect([...corrected.slice(center, center + 3)]).toEqual([105, 60, 45]);
    expect(measureTurquoiseArtifactRatio(corrected, width, height, mask)).toBe(0);
    expect(measureTurquoiseArtifactRatio(pixels, width, height, mask)).toBeCloseTo(1 / 9);
  });

  it('preserves original painted land RGB and only blends the two-pixel coastline into sea', () => {
    const width = 11;
    const height = 11;
    const pixels = new Uint8Array(width * height * 4);
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) setPixel(pixels, width, x, y, [121, 116, 82]);
    for (let y = 3; y <= 7; y += 1) {
      for (let x = 3; x <= 7; x += 1) {
        mask[y * width + x] = 255;
      }
    }
    const output = processAlignedAlbedo(pixels, width, height, mask);

    expect([...output.slice((5 * width + 5) * 4, (5 * width + 5) * 4 + 3)]).toEqual([121, 116, 82]);
    expect([...output.slice(0, 3)]).toEqual([6, 14, 18]);
    expect(output[(5 * width + 2) * 4]).toBeGreaterThan(6);
    expect(output[(5 * width + 2) * 4]).toBeLessThan(121);
  });

  it('cleans the center of a wider turquoise spill with the pre-feather and post-feather median passes', () => {
    const width = 9;
    const height = 9;
    const pixels = new Uint8Array(width * height * 4);
    const mask = new Uint8Array(width * height).fill(255);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) setPixel(pixels, width, x, y, [100, 90, 70]);
    for (let y = 1; y <= 7; y += 1) for (let x = 1; x <= 7; x += 1) setPixel(pixels, width, x, y, [50, 110, 100]);

    const output = processAlignedAlbedo(pixels, width, height, mask);
    const center = (4 * width + 4) * 4;

    expect([...output.slice(center, center + 3)]).toEqual([100, 90, 70]);
    expect(measureTurquoiseArtifactRatio(output, width, height, mask)).toBe(0);
  });

  it('creates a two-pixel feather around the output-resolution land mask', () => {
    const width = 9;
    const height = 9;
    const mask = new Uint8Array(width * height);
    for (let y = 2; y <= 6; y += 1) for (let x = 2; x <= 6; x += 1) mask[y * width + x] = 255;

    const feathered = featherLandMask(mask, width, height, 2);
    expect(feathered[4 * width + 4]).toBe(255);
    expect(feathered[4 * width + 1]).toBeGreaterThan(0);
    expect(feathered[4 * width + 1]).toBeLessThan(255);
    expect(feathered[4 * width + 0]).toBeGreaterThan(0);
    expect(feathered[4 * width + 0]).toBeLessThan(feathered[4 * width + 1] ?? 0);
  });

});
