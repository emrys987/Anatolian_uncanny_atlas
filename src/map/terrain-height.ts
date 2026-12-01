import turkeyGeo from '../data/geo/turkey.geo.json';
import { createGeoBounds } from '../../scripts/geo-bounds.mjs';

export const HEIGHT_GAMMA = 1.6;
export const RELIEF_MAX = 0.62;
export const terrainGrid = createGeoBounds(turkeyGeo);

export type TerrainHeightSampler = (latitude: number, longitude: number) => number;

export function decodeHeight16(highByte: number, lowByte: number): number {
  const high = Math.max(0, Math.min(255, Math.round(Number.isFinite(highByte) ? highByte : 0)));
  const low = Math.max(0, Math.min(255, Math.round(Number.isFinite(lowByte) ? lowByte : 0)));
  return (high * 256 + low) / 65535;
}

export function unpackHeight16(packedRg: ArrayLike<number>): Uint16Array {
  if (packedRg.length % 2 !== 0) throw new Error('Packed 16-bit height data must contain high/low byte pairs.');
  const samples = new Uint16Array(packedRg.length / 2);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = (Math.max(0, Math.min(255, packedRg[index * 2] ?? 0)) << 8)
      | Math.max(0, Math.min(255, packedRg[index * 2 + 1] ?? 0));
  }
  return samples;
}

function bilinearChannel(samples: ArrayLike<number>, width: number, height: number, u: number, v: number, channel: 'high' | 'low'): number {
  const pixelX = Math.max(0, Math.min(1, u)) * width - 0.5;
  const pixelY = (1 - Math.max(0, Math.min(1, v))) * height - 0.5;
  const x = Math.max(0, Math.min(width - 1, pixelX));
  const y = Math.max(0, Math.min(height - 1, pixelY));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const read = (column: number, row: number) => {
    const packed = samples[row * width + column] ?? 0;
    return channel === 'high' ? packed >>> 8 : packed & 255;
  };
  const top = read(x0, y0) * (1 - fx) + read(x1, y0) * fx;
  const bottom = read(x0, y1) * (1 - fx) + read(x1, y1) * fx;
  return top * (1 - fy) + bottom * fy;
}

export function heightAtUv(samples: ArrayLike<number>, width: number, height: number, u: number, v: number): number {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
  if (width < 1 || height < 1) throw new Error('Heightmap dimensions must be positive.');
  const safeU = Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0.5));
  const safeV = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
  const highByte = Math.floor(bilinearChannel(samples, width, height, safeU, safeV, 'high') + 0.5);
  const lowByte = Math.floor(bilinearChannel(samples, width, height, safeU, safeV, 'low') + 0.5);
  const normalized = ((highByte * 256) + lowByte) / 65535;
  return Math.max(0, Math.min(1, normalized)) ** HEIGHT_GAMMA * RELIEF_MAX;
}

/** Estimates the packed RG texture's linear-filter sampling error against the CPU sampler. */
export function measureHeightShaderParity(samples: ArrayLike<number>, width: number, height: number, sampleCount = 10_000): number {
  let seed = 0x51f15e;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  let maximumDifference = 0;
  for (let index = 0; index < sampleCount; index += 1) {
    const u = random();
    const v = random();
    const highByte = Math.floor(bilinearChannel(samples, width, height, u, v, 'high') + 0.5);
    const lowByte = Math.floor(bilinearChannel(samples, width, height, u, v, 'low') + 0.5);
    const shaderRaw = ((highByte * 256) + lowByte) / 65535;
    const shaderHeight = shaderRaw ** HEIGHT_GAMMA * RELIEF_MAX;
    maximumDifference = Math.max(maximumDifference, Math.abs(heightAtUv(samples, width, height, u, v) - shaderHeight));
  }
  return maximumDifference;
}

export function heightAtGeo(
  samples: ArrayLike<number>,
  width: number,
  height: number,
  latitude: number,
  longitude: number,
  geoToPixel: (latitude: number, longitude: number) => [number, number] = terrainGrid.geoToPixel,
): number {
  const [pixelX, pixelY] = geoToPixel(latitude, longitude);
  return heightAtUv(samples, width, height, pixelX / width, 1 - pixelY / height);
}

export function createTerrainHeightSampler(
  samples: Uint16Array,
  width: number,
  height: number,
  geoToPixel: (latitude: number, longitude: number) => [number, number] = terrainGrid.geoToPixel,
): TerrainHeightSampler {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
  return (latitude, longitude) => heightAtGeo(samples, width, height, latitude, longitude, geoToPixel);
}
