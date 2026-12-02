import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';
import { readDemSource, sampleRasterAtGeo } from './dem-reader.mjs';
import { createFallbackElevations, normalizeElevations, normalizeSrtmElevations, sampleBilinear } from './heightmap-core.mjs';
import { alignColorMap } from './align-color-map.mjs';
import { buildBiomeMap } from './build-biome-map.mjs';
import { buildRegionLayer } from './build-region-layer.mjs';

export { detectPaintedLandBounds, isPaintedLandColor } from './align-color-map.mjs';

const defaultRoot = process.cwd();
export const ALBEDO_TEXTURE_WIDTH = 2730;
export const HEIGHT_TEXTURE_WIDTH = 1024;
const supportedExtensions = new Set(['.tif', '.tiff', '.hgt', '.asc', '.bil', '.png']);

export function createAlbedoGrid(featureCollection = turkeyGeo, width = ALBEDO_TEXTURE_WIDTH) {
  if (!Number.isInteger(width) || width < 2) throw new Error('Albedo raster width must be an integer greater than one.');
  const base = createGeoBounds(featureCollection);
  const scale = width / base.width;
  return {
    ...base,
    width,
    height: Math.round(base.height * scale),
    padding: Math.round(base.padding * scale),
    scale: base.scale * scale,
    geoToPixel: (latitude, longitude) => base.geoToPixel(latitude, longitude).map((pixel) => pixel * scale),
    pixelToGeo: (x, y) => base.pixelToGeo(x / scale, y / scale),
    worldToPixel: (x, y) => base.worldToPixel(x, y).map((pixel) => pixel * scale),
    pixelToWorld: (x, y) => base.pixelToWorld(x / scale, y / scale),
  };
}

async function pathExists(path) {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

async function getSourcePaths(root, inputPath) {
  if (inputPath) {
    const info = await stat(inputPath);
    if (info.isFile()) return [inputPath];
    if (!info.isDirectory()) throw new Error(`DEM input must be a file or directory: ${inputPath}`);
    const entries = await readdir(inputPath, { withFileTypes: true });
    const candidates = entries
      .filter((entry) => entry.isFile() && supportedExtensions.has(extname(entry.name).toLowerCase()))
      .map((entry) => join(inputPath, entry.name))
      .sort((left, right) => left.localeCompare(right));
    if (candidates.length === 0) throw new Error(`No supported DEM files found in ${inputPath}`);
    return candidates;
  }

  const demDirectory = resolve(root, 'assets/dem');
  if (await pathExists(demDirectory)) {
    const entries = await readdir(demDirectory, { withFileTypes: true });
    const candidates = entries
      .filter((entry) => entry.isFile() && supportedExtensions.has(extname(entry.name).toLowerCase()))
      .map((entry) => join(demDirectory, entry.name))
      .sort((left, right) => left.localeCompare(right));
    if (candidates.length > 0) return candidates;
  }

  const alignedPng = resolve(root, 'assets/turkey-heightmap.png');
  return await pathExists(alignedPng) ? [alignedPng] : [];
}

async function readGrayPng(path) {
  const image = PNG.sync.read(await readFile(path));
  if (image.width < 2 || image.height < 2) throw new Error(`Heightmap PNG must be at least 2x2 pixels: ${path}`);
  const values = new Float32Array(image.width * image.height);
  const channels = image.data.length / values.length;
  for (let index = 0; index < values.length; index += 1) {
    const offset = Math.floor(index * channels);
    const red = image.data[offset] ?? 0;
    const green = image.data[offset + 1] ?? red;
    const blue = image.data[offset + 2] ?? red;
    values[index] = (red + green + blue) / 3;
  }
  return { width: image.width, height: image.height, values };
}

function scaleAlignedPng(source, grid, landMask) {
  const values = new Float32Array(grid.width * grid.height);
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const index = y * grid.width + x;
      if (landMask[index] === 0) continue;
      const sourceX = ((x + 0.5) / grid.width) * source.width - 0.5;
      const sourceY = ((y + 0.5) / grid.height) * source.height - 0.5;
      values[index] = sampleBilinear(source.values, source.width, source.height, sourceX, sourceY);
    }
  }
  return normalizeElevations(values, landMask);
}

export async function sampleDemSources(sources, grid, landMask) {
  const elevations = new Float32Array(grid.width * grid.height);
  elevations.fill(Number.NaN);
  let validSamples = 0;
  let landSamples = 0;
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const index = y * grid.width + x;
      if (landMask[index] === 0) continue;
      landSamples += 1;
      const [latitude, longitude] = grid.pixelToGeo(x + 0.5, y + 0.5);
      let elevation = Number.NaN;
      for (const source of sources) {
        elevation = sampleRasterAtGeo(source, longitude, latitude);
        if (Number.isFinite(elevation)) break;
      }
      if (!Number.isFinite(elevation)) continue;
      elevations[index] = elevation;
      validSamples += 1;
    }
  }
  if (validSamples === 0) throw new Error('DEM inputs do not overlap the Turkey map bounds or contain no valid elevation samples.');
  const coverageRatio = validSamples / Math.max(1, landSamples);
  if (coverageRatio < 0.999) throw new Error(`DEM kara kapsaması ${(coverageRatio * 100).toFixed(3)}%; en az 99.9% gerekli.`);
  return { values: normalizeSrtmElevations(elevations, landMask), coverageRatio };
}

function writeGrayscalePng(path, width, height, samples, bitDepth = 8) {
  let pngSamples;
  if (bitDepth === 16) pngSamples = Uint16Array.from(samples);
  else {
    pngSamples = Buffer.alloc(samples.length);
    for (let index = 0; index < samples.length; index += 1) pngSamples[index] = Math.round((samples[index] ?? 0) / 257);
  }
  const encoded = PNG.sync.write(
    { width, height, data: pngSamples },
    { bitDepth, colorType: 0, inputColorType: 0, deflateLevel: 9 },
  );
  return writeFile(path, encoded);
}

export function createPackedHeightRgba(samples) {
  const rgba = new Uint8Array(samples.length * 4);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(0, Math.min(65535, Math.round(samples[index] ?? 0)));
    const offset = index * 4;
    rgba[offset] = value >>> 8;
    rgba[offset + 1] = value & 255;
    rgba[offset + 2] = 0;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

export function downsampleHeightSamples(samples, sourceWidth, sourceHeight, targetWidth, targetHeight) {
  if (!Number.isInteger(sourceWidth) || !Number.isInteger(sourceHeight) || sourceWidth < 1 || sourceHeight < 1
    || !Number.isInteger(targetWidth) || !Number.isInteger(targetHeight) || targetWidth < 1 || targetHeight < 1
    || targetWidth > sourceWidth || targetHeight > sourceHeight || samples.length !== sourceWidth * sourceHeight) {
    throw new Error('Height sample dimensions must be valid, match the sample array, and not upscale.');
  }
  const output = new Uint16Array(targetWidth * targetHeight);
  for (let targetY = 0; targetY < targetHeight; targetY += 1) {
    const top = Math.floor(targetY * sourceHeight / targetHeight);
    const bottom = Math.max(top + 1, Math.floor((targetY + 1) * sourceHeight / targetHeight));
    for (let targetX = 0; targetX < targetWidth; targetX += 1) {
      const left = Math.floor(targetX * sourceWidth / targetWidth);
      const right = Math.max(left + 1, Math.floor((targetX + 1) * sourceWidth / targetWidth));
      let sum = 0;
      let count = 0;
      for (let sourceY = top; sourceY < bottom; sourceY += 1) {
        for (let sourceX = left; sourceX < right; sourceX += 1) {
          sum += samples[sourceY * sourceWidth + sourceX] ?? 0;
          count += 1;
        }
      }
      output[targetY * targetWidth + targetX] = Math.round(sum / Math.max(1, count));
    }
  }
  return output;
}

function parseArguments(argv) {
  const options = { inputPath: null, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--input') {
      const next = argv[index + 1];
      if (!next) throw new Error('--input requires a file or directory path.');
      options.inputPath = resolve(next);
      index += 1;
    } else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

export async function buildHeightmap({ root = defaultRoot, inputPath = null, outputDir = resolve(root, 'public/terrain'), forceFallback = false, colorWidth = ALBEDO_TEXTURE_WIDTH } = {}) {
  const sourceRoot = resolve(root);
  const outputDirectory = resolve(outputDir);
  const grid = createGeoBounds(turkeyGeo);
  const heightGrid = createGeoBounds(turkeyGeo, HEIGHT_TEXTURE_WIDTH);
  const landMask = rasterizeGeometryMask(turkeyGeo, grid, 2);
  await mkdir(outputDirectory, { recursive: true });
  await writeGrayscalePng(resolve(outputDirectory, 'turkey-silhouette.png'), grid.width, grid.height, landMask);

  const sourcePaths = forceFallback ? [] : await getSourcePaths(sourceRoot, inputPath);
  let samples;
  let sourceName;
  if (sourcePaths.length === 0) {
    samples = createFallbackElevations(grid.width, grid.height, grid.pixelToGeo, landMask);
    sourceName = 'procedural fallback';
    console.warn('Uyarı: DEM/yükseklik PNG bulunamadı; yaklaşık fBm terrain üretildi.');
  } else if (sourcePaths.length === 1 && extname(sourcePaths[0]).toLowerCase() === '.png') {
    const source = await readGrayPng(sourcePaths[0]);
    samples = scaleAlignedPng(source, grid, landMask);
    sourceName = basename(sourcePaths[0]);
  } else {
    if (sourcePaths.some((path) => extname(path).toLowerCase() === '.png')) throw new Error('Use an aligned grayscale PNG by itself or provide DEM rasters, not a mixed input directory.');
    const sources = await Promise.all(sourcePaths.map((path) => readDemSource(path)));
    const result = await sampleDemSources(sources, grid, landMask);
    samples = result.values;
    sourceName = sourcePaths.map((path) => basename(path)).join(', ');
  }

  const heightSamples = downsampleHeightSamples(samples, grid.width, grid.height, heightGrid.width, heightGrid.height);
  await writeGrayscalePng(resolve(outputDirectory, 'turkey-heightmap.png'), heightGrid.width, heightGrid.height, heightSamples);
  await writeGrayscalePng(resolve(outputDirectory, 'turkey-heightmap-16bit.png'), heightGrid.width, heightGrid.height, heightSamples, 16);
  const packedHeight = createPackedHeightRgba(heightSamples);
  await writeFile(resolve(outputDirectory, 'turkey-height-rg.png'), PNG.sync.write(
    { width: heightGrid.width, height: heightGrid.height, data: Buffer.from(packedHeight) },
    { colorType: 6, inputColorType: 6, bitDepth: 8, deflateLevel: 9 },
  ));
  await rm(resolve(outputDirectory, 'turkey-normal.png'), { force: true });
  const colorPath = resolve(sourceRoot, 'assets', 'turkey-color-source.png');
  const colorGrid = createAlbedoGrid(turkeyGeo, colorWidth);
  const colorLandMask = rasterizeGeometryMask(turkeyGeo, colorGrid, 2);
  const colorReport = await alignColorMap({ root: sourceRoot, sourcePath: colorPath, outputPath: resolve(outputDirectory, 'turkey-color.png'), grid: colorGrid, landMask: colorLandMask });
  await buildRegionLayer({ outputPath: resolve(outputDirectory, 'turkey-region-layer.png'), width: grid.width });
  await buildBiomeMap({ outputPath: resolve(outputDirectory, 'turkey-biomes.png'), width: grid.width });
  console.log(`Heightmap üretildi: ${heightGrid.width}x${heightGrid.height} · kaynak: ${sourceName}`);
  return { grid, heightGrid, landMask, samples, heightSamples, colorReport, source: sourceName };
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
    if (options.help) {
      console.log('Kullanım: node scripts/build-heightmap.mjs [--input <dosya|klasör>]');
      return;
    }
    await buildHeightmap({
      root: defaultRoot,
      inputPath: options.inputPath,
    });
  } catch (error) {
    console.error(`Heightmap üretilemedi: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
