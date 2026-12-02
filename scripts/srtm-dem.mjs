import { mkdir, stat, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeArrayBuffer } from 'geotiff';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';

export const SRTM_TILE_SIZE = 3601;
export const SRTM_NODATA = -32768;
export const SRTM_DOWNLOAD_BASE = 'https://s3.amazonaws.com/elevation-tiles-prod/skadi';
export const SRTM_SOURCE_DOI = 'https://doi.org/10.5066/F7PR7TFT';
export const MIN_LAND_COVERAGE = 0.999;

export function getSrtmTileName(latitude, longitude) {
  const south = Math.floor(latitude);
  const west = Math.floor(longitude);
  const latHemisphere = south >= 0 ? 'N' : 'S';
  const lonHemisphere = west >= 0 ? 'E' : 'W';
  return `${latHemisphere}${String(Math.abs(south)).padStart(2, '0')}${lonHemisphere}${String(Math.abs(west)).padStart(3, '0')}`;
}

export function sampleHgtAtGeo(buffer, latitude, longitude, tileSouth, tileWest, tileSize = SRTM_TILE_SIZE) {
  if (buffer.length !== tileSize * tileSize * 2) throw new Error(`SRTM HGT tile must contain ${tileSize}x${tileSize} signed 16-bit posts.`);
  const pixelX = Math.max(0, Math.min(tileSize - 1, (longitude - tileWest) * (tileSize - 1)));
  const pixelY = Math.max(0, Math.min(tileSize - 1, (tileSouth + 1 - latitude) * (tileSize - 1)));
  const x0 = Math.floor(pixelX);
  const y0 = Math.floor(pixelY);
  const x1 = Math.min(tileSize - 1, x0 + 1);
  const y1 = Math.min(tileSize - 1, y0 + 1);
  const fractionX = pixelX - x0;
  const fractionY = pixelY - y0;
  const neighbors = [
    [x0, y0, (1 - fractionX) * (1 - fractionY)],
    [x1, y0, fractionX * (1 - fractionY)],
    [x0, y1, (1 - fractionX) * fractionY],
    [x1, y1, fractionX * fractionY],
  ];
  let weightedElevation = 0;
  let validWeight = 0;
  for (const [x, y, weight] of neighbors) {
    if (weight <= 0) continue;
    const elevation = buffer.readInt16BE((y * tileSize + x) * 2);
    if (elevation === SRTM_NODATA) continue;
    weightedElevation += elevation * weight;
    validWeight += weight;
  }
  return validWeight > 0 ? weightedElevation / validWeight : Number.NaN;
}

function parseTileName(name) {
  const match = name.match(/^([NS])(\d{2})([EW])(\d{3})$/u);
  if (!match) throw new Error(`Invalid SRTM tile name: ${name}`);
  return {
    south: Number(match[2]) * (match[1] === 'S' ? -1 : 1),
    west: Number(match[4]) * (match[3] === 'W' ? -1 : 1),
  };
}

function groupLandPixelsByTile(grid, landMask) {
  if (landMask.length !== grid.width * grid.height) throw new Error('Land mask dimensions do not match the map grid.');
  const groups = new Map();
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const index = y * grid.width + x;
      if (landMask[index] === 0) continue;
      const [latitude, longitude] = grid.pixelToGeo(x + 0.5, y + 0.5);
      const tileName = getSrtmTileName(latitude, longitude);
      const indices = groups.get(tileName) ?? [];
      indices.push(index);
      groups.set(tileName, indices);
    }
  }
  return groups;
}

async function fetchTile(tileName) {
  const subfolder = tileName.slice(0, 3);
  const url = `${SRTM_DOWNLOAD_BASE}/${subfolder}/${tileName}.hgt.gz`;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status} while downloading ${tileName}.`);
      const compressed = Buffer.from(await response.arrayBuffer());
      const tile = gunzipSync(compressed);
      if (tile.length !== SRTM_TILE_SIZE * SRTM_TILE_SIZE * 2) {
        throw new Error(`${tileName} has ${tile.length} bytes after decompression; expected ${SRTM_TILE_SIZE * SRTM_TILE_SIZE * 2}.`);
      }
      return { tile, etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified') };
    } catch (error) {
      if (attempt === 3) throw new Error(`Could not retrieve SRTM tile ${tileName}: ${error instanceof Error ? error.message : String(error)}`);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, attempt * 500));
    }
  }
  throw new Error(`Could not retrieve SRTM tile ${tileName}.`);
}

export function createSrtmGeoTiffMetadata(grid) {
  const topLeft = grid.pixelToGeo(0, 0);
  const nextColumn = grid.pixelToGeo(1, 0);
  const nextRow = grid.pixelToGeo(0, 1);
  return {
    width: grid.width,
    height: grid.height,
    ModelPixelScale: [nextColumn[1] - topLeft[1], topLeft[0] - nextRow[0], 0],
    ModelTiepoint: [0, 0, 0, topLeft[1], topLeft[0], 0],
    GeographicTypeGeoKey: 4326,
    GTModelTypeGeoKey: 2,
    GTRasterTypeGeoKey: 1,
    GeogCitationGeoKey: 'WGS 84; SRTM vertical units in meters (EGM96).',
    GDAL_NODATA: String(SRTM_NODATA),
  };
}

export async function prepareTurkeySrtm({ root = process.cwd(), outputPath = resolve(root, 'assets/dem/turkey-srtm-source.tif'), force = false, concurrency = 4 } = {}) {
  try {
    await stat(outputPath);
    if (!force) throw new Error(`SRTM source already exists at ${outputPath}; pass --force to rebuild it.`);
  } catch (error) {
    if (error instanceof Error && !('code' in error && error.code === 'ENOENT')) throw error;
  }

  const grid = createGeoBounds(turkeyGeo);
  const landMask = rasterizeGeometryMask(turkeyGeo, grid, 2);
  const pixelGroups = groupLandPixelsByTile(grid, landMask);
  const tileNames = [...pixelGroups.keys()].sort();
  const elevations = new Float32Array(grid.width * grid.height);
  elevations.fill(SRTM_NODATA);
  const tileMetadata = [];
  let nextTile = 0;
  let validSamples = 0;
  let landSamples = 0;

  for (const value of landMask) if (value > 0) landSamples += 1;

  const worker = async () => {
    while (nextTile < tileNames.length) {
      const tileName = tileNames[nextTile];
      nextTile += 1;
      if (!tileName) continue;
      const tilePixels = pixelGroups.get(tileName);
      if (!tilePixels) continue;
      const { tile, etag, lastModified } = await fetchTile(tileName);
      const { south, west } = parseTileName(tileName);
      for (const index of tilePixels) {
        const x = index % grid.width;
        const y = Math.floor(index / grid.width);
        const [latitude, longitude] = grid.pixelToGeo(x + 0.5, y + 0.5);
        const elevation = sampleHgtAtGeo(tile, latitude, longitude, south, west);
        if (!Number.isFinite(elevation)) continue;
        elevations[index] = elevation;
        validSamples += 1;
      }
      tileMetadata.push({ name: tileName, etag, lastModified });
      console.log(`SRTM karosu işlendi: ${tileName} (${tilePixels.length.toLocaleString('tr-TR')} harita pikseli)`);
    }
  };

  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, tileNames.length)) }, worker));
  const coverageRatio = validSamples / Math.max(1, landSamples);
  if (coverageRatio < MIN_LAND_COVERAGE) {
    throw new Error(`SRTM kara kapsaması ${(coverageRatio * 100).toFixed(3)}%; en az 99.9% gerekli.`);
  }

  const output = resolve(outputPath);
  await mkdir(resolve(output, '..'), { recursive: true });
  const encoded = writeArrayBuffer(elevations, createSrtmGeoTiffMetadata(grid));
  await writeFile(output, Buffer.from(encoded));
  const manifest = {
    product: 'SRTM 1 Arc-Second Global, version 3',
    source: SRTM_SOURCE_DOI,
    mirror: 'AWS Terrain Tiles / Tilezen Skadi (SRTMGL1-compatible HGT tiles)',
    accessedAt: new Date().toISOString(),
    attribution: 'SRTM data courtesy of the U.S. Geological Survey.',
    output: basename(output),
    outputGrid: { width: grid.width, height: grid.height, crs: 'EPSG:4326', verticalUnits: 'meters; EGM96' },
    landCoverage: coverageRatio,
    tileCount: tileNames.length,
    tiles: tileMetadata.sort((left, right) => left.name.localeCompare(right.name)),
  };
  await writeFile(resolve(output, '..', 'srtm-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`SRTM arazi kaynağı yazıldı: ${output} · ${tileNames.length} karo · ${(coverageRatio * 100).toFixed(3)}% kara kapsaması`);
  return { grid, coverageRatio, tileNames, outputPath: output };
}

async function main() {
  const force = process.argv.includes('--force');
  await prepareTurkeySrtm({ force });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
