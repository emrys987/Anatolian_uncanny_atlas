import { describe, expect, it } from 'vitest';
import { evaluateRenderedColorMatch, evaluateToneMatch, measureCanvasTerrainDetail, measureFocusReliefReadability, measureLuminanceMetrics, measureMountainWindowMetrics, measureRenderedColorMetrics, resizeAlbedoReference, resizeCropToBounds } from '../scripts/measure-map-tone.mjs';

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

describe('rendered terrain tone metrics', () => {
  it('uses Rec.709 luminance, population deviation, and four-neighbor Laplacian energy', () => {
    const rgba = new Uint8Array(3 * 3 * 4);
    for (let pixel = 0; pixel < 9; pixel += 1) {
      rgba[pixel * 4] = 100;
      rgba[pixel * 4 + 1] = 100;
      rgba[pixel * 4 + 2] = 100;
      rgba[pixel * 4 + 3] = 255;
    }
    const metrics = measureLuminanceMetrics(rgba, 3, 3, new Uint8Array(9).fill(255));

    expect(metrics.mean).toBeCloseTo(100);
    expect(metrics.standardDeviation).toBe(0);
    expect(metrics.detailEnergy).toBe(0);
    expect(metrics.landPixels).toBe(9);
  });

  it('compares tone and detail against the first-painted reference with fixed bounds', () => {
    const reference = { mean: 124, standardDeviation: 40, detailEnergy: 17.68, landPixels: 100 };
    expect(evaluateToneMatch({ mean: 117, standardDeviation: 43, detailEnergy: 15.2, darkPixelRatio: 0, landPixels: 100 }, reference).passed).toBe(true);
    expect(evaluateToneMatch({ mean: 111, standardDeviation: 44, detailEnergy: 15.2, darkPixelRatio: 0, landPixels: 100 }, reference).passed).toBe(false);
    expect(evaluateToneMatch({ mean: 117, standardDeviation: 56, detailEnergy: 15.2, darkPixelRatio: 0, landPixels: 100 }, reference).passed).toBe(false);
    expect(evaluateToneMatch({ mean: 117, standardDeviation: 42, detailEnergy: 13.9, darkPixelRatio: 0, landPixels: 100 }, reference).passed).toBe(false);
  });

  it('measures rendered color difference, hue drift, and dark clipping on land pixels', () => {
    const width = 5;
    const height = 5;
    const reference = solid(width, height, [112, 101, 77]);
    const target = Uint8Array.from(reference);
    const mask = new Uint8Array(width * height).fill(255);
    const metrics = measureRenderedColorMetrics(target, reference, width, height, mask);

    expect(metrics.meanDeltaE).toBe(0);
    expect(metrics.p90DeltaE).toBe(0);
    expect(metrics.meanHueDifference).toBe(0);
    expect(metrics.darkPixelRatio).toBe(0);
    expect(evaluateRenderedColorMatch(metrics).passed).toBe(true);
  });

  it('keeps linear-light hue stable when relief lighting only changes brightness', () => {
    const encode = (linear: number) => Math.round(255 * (linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055));
    const decode = (srgb: number) => {
      const channel = srgb / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const color: [number, number, number] = [128, 90, 60];
    const shaded: [number, number, number] = [encode(decode(color[0]) * 0.55), encode(decode(color[1]) * 0.55), encode(decode(color[2]) * 0.55)];
    const metrics = measureRenderedColorMetrics(solid(5, 5, shaded), solid(5, 5, color), 5, 5, new Uint8Array(25).fill(255));

    expect(metrics.meanHueDifference).toBeLessThan(1);
  });

  it('rejects clipped land and large rendered palette shifts', () => {
    const width = 5;
    const height = 5;
    const reference = solid(width, height, [112, 101, 77]);
    const target = solid(width, height, [64, 110, 91]);
    const mask = new Uint8Array(width * height).fill(255);
    for (let channel = 0; channel < 3; channel += 1) target[channel] = 4;
    const metrics = measureRenderedColorMetrics(target, reference, width, height, mask);

    expect(metrics.meanDeltaE).toBeGreaterThan(10);
    expect(metrics.darkPixelRatio).toBeGreaterThan(0.03);
    expect(evaluateRenderedColorMatch(metrics).passed).toBe(false);
  });

  it('allows the small apparent hue shift introduced by 3D relief lighting', () => {
    expect(evaluateRenderedColorMatch({ meanDeltaE: 8, p90DeltaE: 16, meanHueDifference: 9, darkPixelRatio: 0.01 }).passed).toBe(true);
  });

  it('checks overview relief detail in the Toros, Kaçkar, and Ağrı windows', () => {
    const width = 7;
    const height = 7;
    const reference = solid(width, height, [100, 100, 100]);
    const rendered = Uint8Array.from(reference);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const value = (x + y) % 2 === 0 ? 120 : 80;
        const offset = (y * width + x) * 4;
        rendered[offset] = value;
        rendered[offset + 1] = value;
        rendered[offset + 2] = value;
      }
    }
    const mask = new Uint8Array(width * height).fill(255);
    const grid = { width, height, geoToPixel: () => [3, 3] };
    const windows = measureMountainWindowMetrics(rendered, reference, grid, mask);

    expect(windows.map((window) => window.name)).toEqual(['Toros', 'Kaçkar', 'Ağrı']);
    expect(windows.every((window) => window.passed)).toBe(true);
  });

  it('measures more visible high-frequency relief in a focused terrain canvas', () => {
    const width = 9;
    const height = 9;
    const overview = solid(width, height, [100, 100, 100]);
    const focused = Uint8Array.from(overview);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const value = (x + y) % 2 === 0 ? 130 : 70;
        const offset = (y * width + x) * 4;
        focused[offset] = value;
        focused[offset + 1] = value;
        focused[offset + 2] = value;
      }
    }

    expect(measureCanvasTerrainDetail(focused, width, height).detailEnergy)
      .toBeGreaterThan(measureCanvasTerrainDetail(overview, width, height).detailEnergy);
  });

  it('requires readable contrast and at least six ridges in the focused mountain window', () => {
    const width = 128;
    const height = 64;
    const ridges = solid(width, height, [100, 100, 100]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = Math.round(100 + 70 * Math.sin((2 * Math.PI * 8 * x) / (width - 1)));
        const offset = (y * width + x) * 4;
        ridges[offset] = value;
        ridges[offset + 1] = value;
        ridges[offset + 2] = value;
      }
    }
    const flat = solid(width, height, [100, 100, 100]);

    const readable = measureFocusReliefReadability(ridges, width, height);
    expect(readable.percentileRange).toBeGreaterThanOrEqual(50);
    expect(readable.horizontalPeakCount).toBeGreaterThanOrEqual(6);
    expect(readable.passed).toBe(true);
    expect(measureFocusReliefReadability(flat, width, height).passed).toBe(false);
  });

  it('aligns screenshot land pixels to the projected land bounds without stretching map padding', () => {
    const source = solid(4, 4, [90, 110, 130]);
    const resized = resizeCropToBounds(source, 4, 4, { left: 1, top: 1, right: 2, bottom: 2 }, 6, 6, { left: 2, top: 2, right: 3, bottom: 3 });

    expect([...resized.slice((2 * 6 + 2) * 4, (2 * 6 + 2) * 4 + 3)]).toEqual([90, 110, 130]);
    expect([...resized.slice(0, 4)]).toEqual([0, 0, 0, 0]);
  });

  it('downsamples the painted reference in linear light like an sRGB texture filter', () => {
    const checker = new Uint8Array([
      0, 0, 0, 255, 255, 255, 255, 255,
      255, 255, 255, 255, 0, 0, 0, 255,
    ]);

    expect([...resizeAlbedoReference(checker, 2, 2, 1, 1)]).toEqual([188, 188, 188, 255]);
  });
});
