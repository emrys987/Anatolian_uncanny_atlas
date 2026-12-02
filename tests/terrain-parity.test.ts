import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { heightAtUv, HEIGHT_GAMMA, measureHeightShaderParity, RELIEF_MAX } from '../src/map/terrain-height';

function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function gpuHeightReference(samples: Uint16Array, width: number, height: number, u: number, v: number): number {
  const x = Math.max(0, Math.min(width - 1, u * width - 0.5));
  const y = Math.max(0, Math.min(height - 1, (1 - v) * height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const sampleChannel = (column: number, row: number, channel: 'high' | 'low'): number => {
    const packed = samples[row * width + column] ?? 0;
    return channel === 'high' ? Math.floor(packed / 256) : packed & 255;
  };
  const filteredChannel = (channel: 'high' | 'low') => {
    const top = sampleChannel(x0, y0, channel) * (1 - fx) + sampleChannel(x1, y0, channel) * fx;
    const bottom = sampleChannel(x0, y1, channel) * (1 - fx) + sampleChannel(x1, y1, channel) * fx;
    return Math.floor(top * (1 - fy) + bottom * fy + 0.5);
  };
  const raw = (filteredChannel('high') * 256 + filteredChannel('low')) / 65535;
  return (raw ** HEIGHT_GAMMA) * RELIEF_MAX;
}

describe('CPU/GPU terrain height parity', () => {
  it('matches the packed shader sampling equation at 10,000 random land points', () => {
    const heightPng = PNG.sync.read(readFileSync(resolve(process.cwd(), 'public/terrain/turkey-height-rg.png')));
    const silhouette = PNG.sync.read(readFileSync(resolve(process.cwd(), 'public/terrain/turkey-silhouette.png')));
    const width = heightPng.width;
    const height = heightPng.height;
    const silhouetteWidth = silhouette.width;
    const silhouetteHeight = silhouette.height;
    const samples = new Uint16Array(width * height);
    for (let index = 0; index < samples.length; index += 1) {
      const offset = index * 4;
      samples[index] = ((heightPng.data[offset] ?? 0) << 8) | (heightPng.data[offset + 1] ?? 0);
    }

    const random = makeRandom(0x51f15e);
    let compared = 0;
    let maximumDifference = 0;
    while (compared < 10_000) {
      const x = Math.floor(random() * width);
      const y = Math.floor(random() * height);
      const maskX = Math.min(silhouetteWidth - 1, Math.floor((x + 0.5) * silhouetteWidth / width));
      const maskY = Math.min(silhouetteHeight - 1, Math.floor((y + 0.5) * silhouetteHeight / height));
      const land = silhouette.data[(maskY * silhouetteWidth + maskX) * 4] ?? 0;
      if (land === 0) continue;
      const u = (x + random()) / width;
      const v = 1 - (y + random()) / height;
      const cpu = heightAtUv(samples, width, height, u, v);
      const gpu = gpuHeightReference(samples, width, height, u, v);
      maximumDifference = Math.max(maximumDifference, Math.abs(cpu - gpu));
      compared += 1;
    }

    expect(compared).toBe(10_000);
    expect(maximumDifference).toBeLessThan(1e-3);
    expect(measureHeightShaderParity(samples, width, height, 10_000)).toBeLessThan(1e-3);
  }, 30_000);
});
