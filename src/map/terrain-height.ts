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

function sampleHeightPixels(samples: ArrayLike<number>, width: number, height: number, x: number, y: number): number {
  const sampleX = Math.max(0, Math.min(width - 1, x));
  const sampleY = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(sampleX);
  const y0 = Math.floor(sampleY);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = sampleX - x0;
  const fy = sampleY - y0;
  const top = (samples[y0 * width + x0] ?? 0) * (1 - fx) + (samples[y0 * width + x1] ?? 0) * fx;
  const bottom = (samples[y1 * width + x0] ?? 0) * (1 - fx) + (samples[y1 * width + x1] ?? 0) * fx;
  return top * (1 - fy) + bottom * fy;
}

export function heightAtUv(samples: ArrayLike<number>, width: number, height: number, u: number, v: number): number {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
  if (width < 1 || height < 1) throw new Error('Heightmap dimensions must be positive.');
  const pixelX = (Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0.5)) * width) - 0.5;
  const pixelY = (1 - Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5))) * height - 0.5;
  const normalized = sampleHeightPixels(samples, width, height, pixelX, pixelY) / 65535;
  return Math.max(0, Math.min(1, normalized)) ** HEIGHT_GAMMA * RELIEF_MAX;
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
