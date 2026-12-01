import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import regionalGeo from '../src/data/geo/regions.geo.json' with { type: 'json' };
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import riverPaths from '../src/map/river-paths.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';

export const REGION_DISTANCE_RANGE_PIXELS = 16;

function distanceTransform(seeds, width, height) {
  const distances = new Float32Array(seeds.length);
  distances.fill(width + height + 1);
  for (let index = 0; index < seeds.length; index += 1) if (seeds[index]) distances[index] = 0;
  const relax = (x, y, offsets) => {
    const index = y * width + x;
    let best = distances[index] ?? width + height;
    for (const [dx, dy, step] of offsets) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      best = Math.min(best, (distances[ny * width + nx] ?? width + height) + step);
    }
    distances[index] = best;
  };
  const forward = [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2]];
  const backward = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2]];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) relax(x, y, forward);
  for (let y = height - 1; y >= 0; y -= 1) for (let x = width - 1; x >= 0; x -= 1) relax(x, y, backward);
  return distances;
}

function markRiverSegment(mask, grid, start, end) {
  const [startX, startY] = grid.geoToPixel(start[1], start[0]);
  const [endX, endY] = grid.geoToPixel(end[1], end[0]);
  const dx = endX - startX;
  const dy = endY - startY;
  const radius = 0.85;
  const left = Math.max(0, Math.floor(Math.min(startX, endX) - radius));
  const right = Math.min(grid.width - 1, Math.ceil(Math.max(startX, endX) + radius));
  const top = Math.max(0, Math.floor(Math.min(startY, endY) - radius));
  const bottom = Math.min(grid.height - 1, Math.ceil(Math.max(startY, endY) + radius));
  const lengthSq = Math.max(1e-8, dx * dx + dy * dy);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const amount = Math.max(0, Math.min(1, ((x + 0.5 - startX) * dx + (y + 0.5 - startY) * dy) / lengthSq));
      const distance = Math.hypot(x + 0.5 - startX - dx * amount, y + 0.5 - startY - dy * amount);
      if (distance <= radius) mask[y * grid.width + x] = 1;
    }
  }
}

/** RGBA channels: region ID, boundary distance, river distance, and country land coverage. */
export function createRegionLayerPixels(regions, country, grid, rivers, distanceRange = REGION_DISTANCE_RANGE_PIXELS) {
  if (!Number.isInteger(grid.width) || !Number.isInteger(grid.height) || grid.width < 2 || grid.height < 2) throw new Error('Region layer grid dimensions are invalid.');
  if (!Number.isFinite(distanceRange) || distanceRange <= 0) throw new Error('Region distance range must be positive.');
  const land = rasterizeGeometryMask(country, grid, 1);
  const ids = new Uint8Array(land.length);
  for (let regionIndex = 0; regionIndex < regions.features.length; regionIndex += 1) {
    const feature = regions.features[regionIndex];
    if (!feature) continue;
    const mask = rasterizeGeometryMask({ type: 'FeatureCollection', features: [feature] }, grid, 1);
    for (let index = 0; index < ids.length; index += 1) if (land[index] && mask[index]) ids[index] = regionIndex + 1;
  }

  const boundarySeeds = new Uint8Array(ids.length);
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const index = y * grid.width + x;
      const id = ids[index] ?? 0;
      if (!id) continue;
      if ((x > 0 && ids[index - 1] && ids[index - 1] !== id)
        || (x + 1 < grid.width && ids[index + 1] && ids[index + 1] !== id)
        || (y > 0 && ids[index - grid.width] && ids[index - grid.width] !== id)
        || (y + 1 < grid.height && ids[index + grid.width] && ids[index + grid.width] !== id)) boundarySeeds[index] = 1;
    }
  }
  const riverSeeds = new Uint8Array(ids.length);
  for (const river of rivers) {
    for (let index = 0; index + 1 < river.points.length; index += 1) {
      const start = river.points[index];
      const end = river.points[index + 1];
      if (start && end) markRiverSegment(riverSeeds, grid, start, end);
    }
  }
  const boundaryDistances = distanceTransform(boundarySeeds, grid.width, grid.height);
  const riverDistances = distanceTransform(riverSeeds, grid.width, grid.height);
  const output = new Uint8Array(ids.length * 4);
  for (let index = 0; index < ids.length; index += 1) {
    const offset = index * 4;
    output[offset] = ids[index] ?? 0;
    output[offset + 1] = Math.round(Math.min(distanceRange, boundaryDistances[index] ?? distanceRange) / distanceRange * 255);
    output[offset + 2] = Math.round(Math.min(distanceRange, riverDistances[index] ?? distanceRange) / distanceRange * 255);
    output[offset + 3] = land[index] ?? 0;
  }
  return output;
}

export function getRegionLayerIdAtGeo(pixels, grid, latitude, longitude) {
  if (pixels.length !== grid.width * grid.height * 4) throw new Error('Region layer dimensions do not match its pixel data.');
  const [pixelX, pixelY] = grid.geoToPixel(latitude, longitude);
  const x = Math.max(0, Math.min(grid.width - 1, Math.floor(pixelX)));
  const y = Math.max(0, Math.min(grid.height - 1, Math.floor(pixelY)));
  return pixels[(y * grid.width + x) * 4] ?? 0;
}

export async function buildRegionLayer({ outputPath = resolve(process.cwd(), 'public/terrain/turkey-region-layer.png'), width = 2048 } = {}) {
  const grid = createGeoBounds(turkeyGeo, width);
  const pixels = createRegionLayerPixels(regionalGeo, turkeyGeo, grid, riverPaths);
  await mkdir(resolve(outputPath, '..'), { recursive: true });
  await writeFile(outputPath, PNG.sync.write({ width: grid.width, height: grid.height, data: Buffer.from(pixels) }, { colorType: 6, inputColorType: 6, bitDepth: 8, deflateLevel: 9 }));
  return { grid, pixels };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  buildRegionLayer().then(({ grid }) => console.log(`Region layer generated: ${grid.width}x${grid.height}.`)).catch((error) => {
    console.error(`Region layer generation failed: ${error.message}`);
    process.exitCode = 1;
  });
}
