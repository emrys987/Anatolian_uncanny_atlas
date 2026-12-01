import { unpackHeight16 } from './terrain-height';

export { createTerrainHeightSampler, terrainGrid } from './terrain-height';
export type { TerrainHeightSampler } from './terrain-height';

export interface HeightmapPixels {
  width: number;
  height: number;
  samples: Uint16Array;
  packedRg: Uint8Array;
}

export function readHeightmapPixels(image: CanvasImageSource & { width: number; height: number }): HeightmapPixels {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not create a canvas context to sample the terrain heightmap.');
  context.drawImage(image, 0, 0, image.width, image.height);
  const rgba = context.getImageData(0, 0, image.width, image.height).data;
  const packedRg = new Uint8Array(image.width * image.height * 2);
  for (let index = 0; index < image.width * image.height; index += 1) {
    packedRg[index * 2] = rgba[index * 4] ?? 0;
    packedRg[index * 2 + 1] = rgba[index * 4 + 1] ?? 0;
  }
  return {
    width: image.width,
    height: image.height,
    samples: unpackHeight16(packedRg),
    packedRg,
  };
}
