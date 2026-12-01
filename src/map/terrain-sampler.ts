import turkeyGeo from '../data/geo/turkey.geo.json';
import { createGeoBounds } from '../../scripts/geo-bounds.mjs';
import { getRegionalReliefScale, remapTerrainHeight, TERRAIN_HEIGHT_EXPONENT } from './terrain-relief';

export const TERRAIN_HEIGHT = 0.82;
export const terrainGrid = createGeoBounds(turkeyGeo);

export type TerrainHeightSampler = (latitude: number, longitude: number) => number;
export interface HeightmapPixels {
  width: number;
  height: number;
  samples: Uint8Array;
}

export function adjustHeightmapForRegionalRelief(
  samples: ArrayLike<number>,
  width: number,
  height: number,
  pixelToGeo: (x: number, y: number) => [number, number] = terrainGrid.pixelToGeo,
): Uint8Array {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
  const adjusted = new Uint8Array(samples.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const [latitude, longitude] = pixelToGeo(x + 0.5, y + 0.5);
      const regionalScale = getRegionalReliefScale(latitude, longitude);
      const sample = Math.max(0, samples[index] ?? 0);
      adjusted[index] = Math.round(sample * (regionalScale ** (1 / TERRAIN_HEIGHT_EXPONENT)));
    }
  }
  return adjusted;
}

export function sampleHeightPixels(samples: ArrayLike<number>, width: number, height: number, x: number, y: number): number {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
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

export function createTerrainHeightSampler(
  samples: ArrayLike<number>,
  width: number,
  height: number,
  geoToPixel: (latitude: number, longitude: number) => [number, number] = terrainGrid.geoToPixel,
): TerrainHeightSampler {
  if (samples.length !== width * height) throw new Error('Heightmap dimensions do not match the pixel array.');
  return (latitude, longitude) => {
    const [x, y] = geoToPixel(latitude, longitude);
    // geoToPixel returns coordinates from the image's top-left edge; array
    // samples and WebGL texel centers are offset by half a pixel.
    const normalizedHeight = sampleHeightPixels(samples, width, height, x - 0.5, y - 0.5) / 255;
    return remapTerrainHeight(normalizedHeight) * TERRAIN_HEIGHT;
  };
}

export function readHeightmapPixels(image: CanvasImageSource & { width: number; height: number }): HeightmapPixels {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not create a canvas context to sample the terrain heightmap.');
  context.drawImage(image, 0, 0, image.width, image.height);
  const rgba = context.getImageData(0, 0, image.width, image.height).data;
  const samples = new Uint8Array(image.width * image.height);
  for (let index = 0; index < samples.length; index += 1) samples[index] = rgba[index * 4] ?? 0;
  return { width: image.width, height: image.height, samples };
}
