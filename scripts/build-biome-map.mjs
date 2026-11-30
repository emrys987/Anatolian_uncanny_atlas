import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import regionalGeo from '../src/data/geo/regions.geo.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';

export const BIOME_PALETTES = Object.freeze({
  'marmara-trakya': [208, 230, 211],
  ege: [227, 221, 183],
  akdeniz: [232, 215, 185],
  'ic-anadolu': [238, 217, 169],
  karadeniz: [195, 220, 207],
  'dogu-anadolu': [207, 222, 236],
  'guneydogu-anadolu': [234, 207, 169],
});

const DEFAULT_ROOT = process.cwd();
const BIOME_STRENGTH = 46;

export function buildBiomePixels(regionCollection, countryGeometry, grid) {
  const countryCoverage = rasterizeGeometryMask(countryGeometry, grid, 4);
  const channels = new Uint8Array(grid.width * grid.height * 4);
  const weightedColors = new Float32Array(grid.width * grid.height * 3);
  const totalWeights = new Uint16Array(grid.width * grid.height);

  for (const feature of regionCollection.features) {
    const palette = BIOME_PALETTES[feature.properties.id];
    if (!palette) throw new Error(`Missing biome palette for region: ${feature.properties.id}`);
    const regionCoverage = rasterizeGeometryMask(feature, grid, 4);
    for (let index = 0; index < regionCoverage.length; index += 1) {
      if (countryCoverage[index] === 0 || regionCoverage[index] === 0) continue;
      const weight = regionCoverage[index];
      const offset = index * 3;
      weightedColors[offset] += palette[0] * weight;
      weightedColors[offset + 1] += palette[1] * weight;
      weightedColors[offset + 2] += palette[2] * weight;
      totalWeights[index] += weight;
    }
  }

  for (let index = 0; index < countryCoverage.length; index += 1) {
    if (countryCoverage[index] === 0) continue;
    const targetOffset = index * 4;
    const colorOffset = index * 3;
    const weight = totalWeights[index];
    channels[targetOffset] = weight > 0 ? Math.round(weightedColors[colorOffset] / weight) : 255;
    channels[targetOffset + 1] = weight > 0 ? Math.round(weightedColors[colorOffset + 1] / weight) : 255;
    channels[targetOffset + 2] = weight > 0 ? Math.round(weightedColors[colorOffset + 2] / weight) : 255;
    channels[targetOffset + 3] = Math.round((countryCoverage[index] / 255) * BIOME_STRENGTH);
  }

  return channels;
}

export async function buildBiomeMap({ outputPath = resolve(DEFAULT_ROOT, 'public/terrain/turkey-biomes.png'), width = 2048 } = {}) {
  const grid = createGeoBounds(turkeyGeo, width);
  const pixels = buildBiomePixels(regionalGeo, turkeyGeo, grid);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, PNG.sync.write(
    { width: grid.width, height: grid.height, data: Buffer.from(pixels) },
    { colorType: 6, inputColorType: 6, bitDepth: 8, deflateLevel: 9 },
  ));
  return { grid, pixels };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const outputPath = process.argv[2] ? resolve(process.argv[2]) : undefined;
  const { grid } = await buildBiomeMap({ outputPath });
  console.log(`Biyom dokusu üretildi: ${grid.width}x${grid.height}`);
}
