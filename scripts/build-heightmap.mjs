import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';
import { readDemSource, sampleRasterAtGeo } from './dem-reader.mjs';
import { createFallbackElevations, normalizeElevations, sampleBilinear } from './heightmap-core.mjs';
import { alignColorMap } from './align-color-map.mjs';
import { buildBiomeMap } from './build-biome-map.mjs';

export { detectPaintedLandBounds, isPaintedLandColor } from './align-color-map.mjs';

const defaultRoot = process.cwd();
const supportedExtensions = new Set(['.tif', '.tiff', '.hgt', '.asc', '.bil', '.png']);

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
  if (coverageRatio < 0.99) console.warn(`Uyarı: DEM kara piksellerinin ${(coverageRatio * 100).toFixed(1)}%'ini kapsıyor; kapsanmayan alanlar siyah kalacak.`);
  return { values: normalizeElevations(elevations, landMask), coverageRatio };
}

function writeGrayscalePng(path, width, height, samples, bitDepth = 8) {
  const pngSamples = bitDepth === 16 ? Uint16Array.from(samples) : Buffer.from(samples);
  const encoded = PNG.sync.write(
    { width, height, data: pngSamples },
    { bitDepth, colorType: 0, inputColorType: 0, deflateLevel: 9 },
  );
  return writeFile(path, encoded);
}

function makeSixteenBit(samples, landMask) {
  const output = new Uint16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    if (landMask[index] === 0) continue;
    output[index] = Math.round(((samples[index] ?? 0) / 255) * 65535);
  }
  return output;
}

function makeNormalMap(samples, width, height, strength = 2.8) {
  const rgba = new Uint8Array(width * height * 4);
  const valueAt = (x, y) => samples[Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))] ?? 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = ((valueAt(x + 1, y) - valueAt(x - 1, y)) / 255) * strength;
      const dy = ((valueAt(x, y - 1) - valueAt(x, y + 1)) / 255) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
      const offset = (y * width + x) * 4;
      rgba[offset] = Math.round((nx * 0.5 + 0.5) * 255);
      rgba[offset + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      rgba[offset + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

function parseArguments(argv) {
  const options = { inputPath: null, include16Bit: false, includeNormal: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--input') {
      const next = argv[index + 1];
      if (!next) throw new Error('--input requires a file or directory path.');
      options.inputPath = resolve(next);
      index += 1;
    } else if (argument === '--16bit') options.include16Bit = true;
    else if (argument === '--normal') options.includeNormal = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

export async function buildHeightmap({ root = defaultRoot, inputPath = null, outputDir = resolve(root, 'public/terrain'), include16Bit = false, includeNormal = false, forceFallback = false } = {}) {
  const sourceRoot = resolve(root);
  const outputDirectory = resolve(outputDir);
  const grid = createGeoBounds(turkeyGeo);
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

  await writeGrayscalePng(resolve(outputDirectory, 'turkey-heightmap.png'), grid.width, grid.height, samples);
  if (include16Bit) {
    const sixteenBit = makeSixteenBit(samples, landMask);
    await writeGrayscalePng(resolve(outputDirectory, 'turkey-heightmap-16bit.png'), grid.width, grid.height, sixteenBit, 16);
  } else await rm(resolve(outputDirectory, 'turkey-heightmap-16bit.png'), { force: true });
  if (includeNormal) {
    const normal = makeNormalMap(samples, grid.width, grid.height);
    await writeFile(resolve(outputDirectory, 'turkey-normal.png'), PNG.sync.write(
      { width: grid.width, height: grid.height, data: Buffer.from(normal) },
      { colorType: 2, inputColorType: 6, bitDepth: 8, deflateLevel: 9 },
    ));
  } else await rm(resolve(outputDirectory, 'turkey-normal.png'), { force: true });
  const colorPath = resolve(sourceRoot, 'assets', 'turkey-color-source.png');
  await alignColorMap({ root: sourceRoot, sourcePath: colorPath, outputPath: resolve(outputDirectory, 'turkey-color.png'), grid, landMask });
  await buildBiomeMap({ outputPath: resolve(outputDirectory, 'turkey-biomes.png'), width: grid.width });
  console.log(`Heightmap üretildi: ${grid.width}x${grid.height} · kaynak: ${sourceName}`);
  return { grid, landMask, samples, source: sourceName };
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
    if (options.help) {
      console.log('Kullanım: node scripts/build-heightmap.mjs [--input <dosya|klasör>] [--16bit] [--normal]');
      return;
    }
    await buildHeightmap({
      root: defaultRoot,
      inputPath: options.inputPath,
      include16Bit: options.include16Bit,
      includeNormal: options.includeNormal,
    });
  } catch (error) {
    console.error(`Heightmap üretilemedi: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
