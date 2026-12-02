import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import regionsGeo from '../src/data/geo/regions.geo.json' with { type: 'json' };
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import riverPaths from '../src/map/river-paths.json' with { type: 'json' };
import { createAlbedoGrid } from './build-heightmap.mjs';
import { detectPaintedLandBounds, featherLandMask } from './align-color-map.mjs';
import { createGeoBounds, getPolygonRings, rasterizeGeometryMask } from './geo-bounds.mjs';
import { getSrtmTileName, SRTM_DOWNLOAD_BASE, SRTM_SOURCE_DOI, SRTM_TILE_SIZE } from './srtm-dem.mjs';
import {
  createAmbientOcclusion,
  createNormalPixels,
  createRegionHeightSamples,
  packRegionHeightRgba,
  padAndClampBounds,
  sampleHgtBicubicAtGeo,
  selectRegionTextureWidth,
  REGION_DETAIL_GAMMA,
  REGION_DETAIL_RELIEF_SCALE,
  REGION_DETAIL_VERTEX_BUDGET,
} from './region-detail-core.mjs';
import { measureAlbedoFidelity } from './verify-albedo-fidelity.mjs';

export const REGION_IDS = Object.freeze([
  'marmara-trakya', 'ege', 'akdeniz', 'ic-anadolu', 'karadeniz', 'dogu-anadolu', 'guneydogu-anadolu',
]);
export const REGION_DETAIL_BUDGETS = Object.freeze({ regionTarget: 4 * 1024 * 1024, regionCap: 7 * 1024 * 1024, totalTarget: 24 * 1024 * 1024, totalCap: 36 * 1024 * 1024, gpuTarget: 24 * 1024 * 1024, gpuCap: 32 * 1024 * 1024 });

function estimateEntryGpuBytes(entry) {
  const pixels = entry.textureSize.width * entry.textureSize.height;
  const aoPixels = entry.aoTextureSize.width * entry.aoTextureSize.height;
  const riverPixels = entry.riverTextureSize ? entry.riverTextureSize.width * entry.riverTextureSize.height : 0;
  return Math.ceil((pixels * 4 * 4 + aoPixels * 4 + riverPixels * 4) * (4 / 3));
}

const ATTRIBUTION = 'SRTM data courtesy of the U.S. Geological Survey.';
const PRODUCT = 'SRTM 1 Arc-Second Global, version 3';
const ROOT = process.cwd();

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function getCoordinateBounds(feature) {
  const rings = getPolygonRings({ features: [feature] });
  const positions = rings.flat();
  return {
    minLat: Math.min(...positions.map(([, latitude]) => latitude)),
    maxLat: Math.max(...positions.map(([, latitude]) => latitude)),
    minLng: Math.min(...positions.map(([longitude]) => longitude)),
    maxLng: Math.max(...positions.map(([longitude]) => longitude)),
  };
}

function boundsFeature(bounds) {
  return {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [bounds.minLng, bounds.minLat], [bounds.maxLng, bounds.minLat],
          [bounds.maxLng, bounds.maxLat], [bounds.minLng, bounds.maxLat], [bounds.minLng, bounds.minLat],
        ]],
      },
    }],
  };
}

function findOpaqueBounds(mask, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let index = 0; index < mask.length; index += 1) {
    if ((mask[index] ?? 0) < 128) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (right < left || bottom < top) throw new Error('Cannot find opaque pixels in the projected country mask.');
  return { left, top, right, bottom };
}

function parseTileName(name) {
  const match = name.match(/^([NS])(\d{2})([EW])(\d{3})$/u);
  if (!match) throw new Error(`Invalid SRTM tile name: ${name}`);
  return {
    south: Number(match[2]) * (match[1] === 'S' ? -1 : 1),
    west: Number(match[4]) * (match[3] === 'W' ? -1 : 1),
  };
}

function getRegionGrid(region, width, countryBounds, enforceTextureWidth = true) {
  const paddedBounds = padAndClampBounds(getCoordinateBounds(region), countryBounds, 0.08);
  const rect = boundsFeature(paddedBounds);
  const probe = createGeoBounds(rect, 4096, 0);
  const widthKm = (probe.bounds.maxX - probe.bounds.minX) * 111.32;
  const aspect = probe.height / probe.width;
  const tierWidth = selectRegionTextureWidth(widthKm);
  const tierHeight = Math.max(2, Math.round(tierWidth * aspect));
  const tierVertexEstimate = Math.ceil(tierWidth / 6) * Math.ceil(tierHeight / 6);
  let vertexBudgetLimited = tierVertexEstimate > REGION_DETAIL_VERTEX_BUDGET;
  let textureWidth = vertexBudgetLimited ? 2048 : tierWidth;
  const nominalWidth = tierWidth;
  const preGpuWidth = textureWidth;
  let gpuBudgetLimited = false;
  if (enforceTextureWidth) {
    const estimateGpuBytes = (candidateWidth) => {
      const candidateHeight = Math.max(2, Math.round(candidateWidth * aspect));
      const fullPixels = candidateWidth * candidateHeight;
      const aoPixels = 1024 * Math.max(2, Math.round(1024 * aspect));
      return Math.ceil((fullPixels * 20 + aoPixels * 4) * (4 / 3));
    };
    while (textureWidth > 512 && estimateGpuBytes(textureWidth) > REGION_DETAIL_BUDGETS.gpuTarget) {
      textureWidth = Math.max(512, Math.floor((textureWidth - 64) / 64) * 64);
    }
    gpuBudgetLimited = textureWidth < preGpuWidth;
    if (estimateGpuBytes(textureWidth) > REGION_DETAIL_BUDGETS.gpuCap) {
      throw new Error(`This region cannot fit the 32 MiB GPU cap even at ${textureWidth}px texture width.`);
    }
  } else {
    textureWidth = width;
    vertexBudgetLimited = false;
  }
  const grid = createGeoBounds(rect, textureWidth, 0);
  const rawMask = rasterizeGeometryMask({ features: [region] }, grid, 2);
  const mask = featherLandMask(rawMask, grid.width, grid.height, 2);
  const estimatedVertices = Math.ceil(grid.width / 6) * Math.ceil(grid.height / 6);
  return { grid, mask, bounds: paddedBounds, widthKm, estimatedVertices, nominalWidth, vertexBudgetLimited, gpuBudgetLimited };
}

function listMaskTiles(grid, mask) {
  const names = new Set();
  for (let index = 0; index < mask.length; index += 1) {
    if ((mask[index] ?? 0) === 0) continue;
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    const [latitude, longitude] = grid.pixelToGeo(x + 0.5, y + 0.5);
    names.add(getSrtmTileName(latitude, longitude));
  }
  return [...names].sort();
}

async function readCachedHgt(root, tileName) {
  const cacheDirectory = resolve(root, 'assets/dem/.cache');
  const compressedPath = resolve(cacheDirectory, `${tileName}.hgt.gz`);
  const metadataPath = resolve(cacheDirectory, `${tileName}.json`);
  try {
    const compressed = await readFile(compressedPath);
    const tile = gunzipSync(compressed);
    const expectedBytes = SRTM_TILE_SIZE * SRTM_TILE_SIZE * 2;
    if (tile.length !== expectedBytes) throw new Error(`Cached ${tileName} expands to ${tile.length} bytes, expected ${expectedBytes}.`);
    let metadata = {};
    try { metadata = JSON.parse(await readFile(metadataPath, 'utf8')); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
    return { tile, etag: metadata.etag ?? null, lastModified: metadata.lastModified ?? null };
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }

  const folder = tileName.slice(0, 3);
  const url = `${SRTM_DOWNLOAD_BASE}/${folder}/${tileName}.hgt.gz`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status} while downloading ${tileName}.`);
      const compressed = Buffer.from(await response.arrayBuffer());
      const tile = gunzipSync(compressed);
      const expectedBytes = SRTM_TILE_SIZE * SRTM_TILE_SIZE * 2;
      if (tile.length !== expectedBytes) throw new Error(`${tileName} expands to ${tile.length} bytes, expected ${expectedBytes}.`);
      await mkdir(cacheDirectory, { recursive: true });
      const temporaryPath = `${compressedPath}.${process.pid}.tmp`;
      const metadata = { etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'), url, downloadedAt: new Date().toISOString() };
      await writeFile(temporaryPath, compressed);
      await rename(temporaryPath, compressedPath);
      await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);
      return { tile, etag: metadata.etag, lastModified: metadata.lastModified };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolveDelay) => setTimeout(resolveDelay, attempt * 500));
    }
  }
  throw new Error(`Could not retrieve SRTM tile ${tileName}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

async function loadRegionTiles(root, grid, mask, concurrency = 4) {
  const tileNames = listMaskTiles(grid, mask);
  const tiles = new Map();
  let cursor = 0;
  const worker = async () => {
    while (cursor < tileNames.length) {
      const index = cursor++;
      const name = tileNames[index];
      if (!name) continue;
      tiles.set(name, await readCachedHgt(root, name));
      console.log(`SRTM karo hazır: ${name}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, tileNames.length) }, worker));
  return { tileNames, tiles };
}

function sampleElevation(tiles, latitude, longitude) {
  const tileName = getSrtmTileName(latitude, longitude);
  const entry = tiles.get(tileName);
  if (!entry) return Number.NaN;
  const { south, west } = parseTileName(tileName);
  return sampleHgtBicubicAtGeo(entry.tile, latitude, longitude, south, west);
}

function sampleChannel(data, width, height, x, y, channel) {
  const px = clamp(x, 0, width - 1);
  const py = clamp(y, 0, height - 1);
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = px - x0;
  const fy = py - y0;
  const top = (data[(y0 * width + x0) * 4 + channel] ?? 0) * (1 - fx) + (data[(y0 * width + x1) * 4 + channel] ?? 0) * fx;
  const bottom = (data[(y1 * width + x0) * 4 + channel] ?? 0) * (1 - fx) + (data[(y1 * width + x1) * 4 + channel] ?? 0) * fx;
  return top * (1 - fy) + bottom * fy;
}

function createAlbedoCrop(source, sourceBounds, countryGrid, countryTargetBounds, regionGrid) {
  const pixelCount = regionGrid.width * regionGrid.height;
  const rgba = Buffer.alloc(pixelCount * 4);
  const sourcePerCountryPixelX = (sourceBounds.right - sourceBounds.left) / (countryTargetBounds.right - countryTargetBounds.left);
  const sourcePerCountryPixelY = (sourceBounds.bottom - sourceBounds.top) / (countryTargetBounds.bottom - countryTargetBounds.top);
  for (let y = 0; y < regionGrid.height; y += 1) {
    for (let x = 0; x < regionGrid.width; x += 1) {
      const index = y * regionGrid.width + x;
      const [latitude, longitude] = regionGrid.pixelToGeo(x + 0.5, y + 0.5);
      const [countryX, countryY] = countryGrid.geoToPixel(latitude, longitude);
      const sourceX = sourceBounds.left + (countryX - countryTargetBounds.left) * sourcePerCountryPixelX;
      const sourceY = sourceBounds.top + (countryY - countryTargetBounds.top) * sourcePerCountryPixelY;
      const offset = index * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = Math.round(sampleChannel(source.data, source.width, source.height, sourceX, sourceY, channel));
        rgba[offset + channel] = value;
      }
      rgba[offset + 3] = 255;
    }
  }

  const sourcePixelsPerWorldUnit = countryGrid.scale * sourcePerCountryPixelX;
  const upscaleFactor = regionGrid.scale / sourcePixelsPerWorldUnit;
  if (upscaleFactor > 1.5) {
    const original = Buffer.from(rgba);
    for (let y = 1; y < regionGrid.height - 1; y += 1) {
      for (let x = 1; x < regionGrid.width - 1; x += 1) {
        const index = y * regionGrid.width + x;
        const offset = index * 4;
        for (let channel = 0; channel < 3; channel += 1) {
          let neighbors = 0;
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) neighbors += original[((y + dy) * regionGrid.width + x + dx) * 4 + channel] ?? 0;
          const center = original[offset + channel] ?? 0;
          rgba[offset + channel] = Math.round(clamp(center + (center - neighbors / 4) * 0.18, 0, 255));
        }
      }
    }
  }
  return rgba;
}

function createIndependentAlbedoReference(source, sourceBounds, countryGrid, countryTargetBounds, regionGrid) {
  const sourcePerCountryPixelX = (sourceBounds.right - sourceBounds.left) / (countryTargetBounds.right - countryTargetBounds.left);
  const sourcePerCountryPixelY = (sourceBounds.bottom - sourceBounds.top) / (countryTargetBounds.bottom - countryTargetBounds.top);
  const sourceAtGeo = (latitude, longitude) => {
    const [countryX, countryY] = countryGrid.geoToPixel(latitude, longitude);
    return [
      sourceBounds.left + (countryX - countryTargetBounds.left) * sourcePerCountryPixelX,
      sourceBounds.top + (countryY - countryTargetBounds.top) * sourcePerCountryPixelY,
    ];
  };
  const northwest = sourceAtGeo(...regionGrid.pixelToGeo(0, 0));
  const southeast = sourceAtGeo(...regionGrid.pixelToGeo(regionGrid.width, regionGrid.height));
  const reference = Buffer.alloc(regionGrid.width * regionGrid.height * 4);
  for (let y = 0; y < regionGrid.height; y += 1) {
    const v = (y + 0.5) / regionGrid.height;
    const sourceY = northwest[1] + (southeast[1] - northwest[1]) * v;
    for (let x = 0; x < regionGrid.width; x += 1) {
      const u = (x + 0.5) / regionGrid.width;
      const sourceX = northwest[0] + (southeast[0] - northwest[0]) * u;
      const x0 = Math.floor(sourceX);
      const y0 = Math.floor(sourceY);
      const x1 = Math.min(source.width - 1, x0 + 1);
      const y1 = Math.min(source.height - 1, y0 + 1);
      const fx = sourceX - x0;
      const fy = sourceY - y0;
      const targetOffset = (y * regionGrid.width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const top = (source.data[(y0 * source.width + x0) * 4 + channel] ?? 0) * (1 - fx)
          + (source.data[(y0 * source.width + x1) * 4 + channel] ?? 0) * fx;
        const bottom = (source.data[(y1 * source.width + x0) * 4 + channel] ?? 0) * (1 - fx)
          + (source.data[(y1 * source.width + x1) * 4 + channel] ?? 0) * fx;
        reference[targetOffset + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
      reference[targetOffset + 3] = 255;
    }
  }
  return reference;
}

function measureHueAndDarkRatio(rgba, reference, mask) {
  const hue = (data, offset) => {
    const r = (data[offset] ?? 0) / 255;
    const g = (data[offset + 1] ?? 0) / 255;
    const b = (data[offset + 2] ?? 0) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta === 0) return 0;
    const angle = max === r ? 60 * (((g - b) / delta) % 6) : max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
    return angle < 0 ? angle + 360 : angle;
  };
  let hueSum = 0;
  let dark = 0;
  let count = 0;
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    if ((mask[pixel] ?? 0) < 250) continue;
    const offset = pixel * 4;
    const delta = Math.abs(hue(rgba, offset) - hue(reference, offset));
    hueSum += Math.min(delta, 360 - delta);
    const luminance = (rgba[offset] ?? 0) * 0.2126 + (rgba[offset + 1] ?? 0) * 0.7152 + (rgba[offset + 2] ?? 0) * 0.0722;
    if (luminance < 12) dark += 1;
    count += 1;
  }
  return { meanHueDifference: hueSum / Math.max(1, count), darkPixelRatio: dark / Math.max(1, count) };
}

function resizeNearest(image, width, height, pixelReader, target, targetWidth, targetX, targetY) {
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.floor((y / height) * image.height));
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.floor((x / width) * image.width));
      const color = pixelReader(image, sourceX, sourceY);
      const targetOffset = ((targetY + y) * targetWidth + targetX + x) * 4;
      target[targetOffset] = color[0] ?? 0;
      target[targetOffset + 1] = color[1] ?? 0;
      target[targetOffset + 2] = color[2] ?? 0;
      target[targetOffset + 3] = 255;
    }
  }
}

function drawSegment(image, mask, gridWidth, gridHeight, start, end, color, baseWidth = 2048) {
  const radius = Math.max(0.65, image.width / baseWidth);
  const minimumX = Math.max(0, Math.floor(Math.min(start[0], end[0]) - radius - 1));
  const maximumX = Math.min(image.width - 1, Math.ceil(Math.max(start[0], end[0]) + radius + 1));
  const minimumY = Math.max(0, Math.floor(Math.min(start[1], end[1]) - radius - 1));
  const maximumY = Math.min(image.height - 1, Math.ceil(Math.max(start[1], end[1]) + radius + 1));
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSquared = dx * dx + dy * dy;
  for (let y = minimumY; y <= maximumY; y += 1) {
    for (let x = minimumX; x <= maximumX; x += 1) {
      const tx = (x + 0.5) * gridWidth / image.width;
      const ty = (y + 0.5) * gridHeight / image.height;
      if ((mask[Math.min(gridHeight - 1, Math.floor(ty)) * gridWidth + Math.min(gridWidth - 1, Math.floor(tx))] ?? 0) === 0) continue;
      const amount = lengthSquared === 0 ? 0 : clamp(((x + 0.5 - start[0]) * dx + (y + 0.5 - start[1]) * dy) / lengthSquared, 0, 1);
      const distance = Math.hypot(x + 0.5 - (start[0] + amount * dx), y + 0.5 - (start[1] + amount * dy));
      const coverage = clamp(radius + 0.7 - distance, 0, 1);
      if (coverage <= 0) continue;
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
      image.data[offset + 3] = Math.max(image.data[offset + 3] ?? 0, Math.round(coverage * 235));
    }
  }
}

function createRiversImage(region, grid, mask, width) {
  const height = Math.max(2, Math.round(width * grid.height / grid.width));
  const image = new PNG({ width, height, colorType: 6 });
  const scalePoint = (latitude, longitude) => {
    const [x, y] = grid.geoToPixel(latitude, longitude);
    return [x * width / grid.width, y * height / grid.height];
  };
  for (const river of riverPaths) {
    const points = river.points;
    for (let index = 0; index + 1 < points.length; index += 1) {
      const [lat0, lng0] = points[index] ?? [];
      const [lat1, lng1] = points[index + 1] ?? [];
      if (![lat0, lng0, lat1, lng1].every(Number.isFinite)) continue;
      const start = scalePoint(lat0, lng0);
      const end = scalePoint(lat1, lng1);
      drawSegment(image, mask, grid.width, grid.height, start, end, [107, 177, 189]);
    }
  }
  const rings = getPolygonRings({ features: [region] });
  for (const ring of rings) {
    for (let index = 0; index + 1 < ring.length; index += 1) {
      const [lng0, lat0] = ring[index] ?? [];
      const [lng1, lat1] = ring[index + 1] ?? [];
      if (![lat0, lng0, lat1, lng1].every(Number.isFinite)) continue;
      drawSegment(image, mask, grid.width, grid.height, scalePoint(lat0, lng0), scalePoint(lat1, lng1), [190, 151, 86]);
    }
  }
  return image;
}

async function writePng(path, width, height, data, colorType = 6) {
  await writeFile(path, PNG.sync.write({ width, height, data }, { colorType, inputColorType: 6, bitDepth: 8, deflateLevel: 9 }));
}

async function hashRegionFiles(regionDirectory) {
  const files = ['albedo.png', 'height.png', 'normal.png', 'ao.png', 'mask.png', 'rivers.png'];
  const hash = createHash('sha256');
  let bytes = 0;
  for (const file of files) {
    const path = join(regionDirectory, file);
    const content = await readFile(path);
    bytes += content.length;
    hash.update(file);
    hash.update('\0');
    hash.update(content);
  }
  return { bytes, checksum: hash.digest('hex') };
}

function makeManifestEntry(regionId, bounds, grid, relief, sourceTiles, albedoFidelity, hash, aoWidth, riverWidth, resolution) {
  return {
    id: regionId,
    bounds,
    scene: { width: 10, height: 10 * grid.height / grid.width, centerX: 0, centerY: 0 },
    relief: { minMeters: relief.minMeters, maxMeters: relief.maxMeters, gamma: REGION_DETAIL_GAMMA, scale: REGION_DETAIL_RELIEF_SCALE },
    textures: {
      albedo: `${regionId}/albedo.png`, height: `${regionId}/height.png`, normal: `${regionId}/normal.png`,
      ao: `${regionId}/ao.png`, mask: `${regionId}/mask.png`, rivers: `${regionId}/rivers.png`,
    },
    textureSize: { width: grid.width, height: grid.height },
    resolution,
    aoTextureSize: { width: aoWidth, height: Math.max(2, Math.round(aoWidth * grid.height / grid.width)) },
    riverTextureSize: { width: riverWidth, height: Math.max(2, Math.round(riverWidth * grid.height / grid.width)) },
    sourceTiles,
    albedoFidelity,
    bytes: hash.bytes,
    checksum: hash.checksum,
  };
}

async function buildOneRegion({ root, stageDirectory, region, regionId, widthOverride, aoWidth, riverWidth, elevationAt, concurrency, albedoSource, albedoContext, countryBounds }) {
  const provisionalWidth = widthOverride ?? 3072;
  const regionData = getRegionGrid(region, provisionalWidth, countryBounds, widthOverride === undefined);
  const { grid, mask, bounds, nominalWidth, vertexBudgetLimited, gpuBudgetLimited } = regionData;
  const landPixels = mask.reduce((total, value) => total + (value > 0 ? 1 : 0), 0);
  if (landPixels < 4) throw new Error(`${regionId}: region mask rasterized to fewer than four pixels.`);
  const loaded = elevationAt ? { tileNames: [], tiles: new Map() } : await loadRegionTiles(root, grid, mask, concurrency);
  const tileMetadata = [...loaded.tiles.entries()].map(([name, tile]) => ({ name, etag: tile.etag, lastModified: tile.lastModified })).sort((a, b) => a.name.localeCompare(b.name));
  const elevations = new Float32Array(grid.width * grid.height);
  elevations.fill(Number.NaN);
  for (let index = 0; index < mask.length; index += 1) {
    if ((mask[index] ?? 0) === 0) continue;
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    const [latitude, longitude] = grid.pixelToGeo(x + 0.5, y + 0.5);
    elevations[index] = elevationAt
      ? await elevationAt(latitude, longitude, regionId)
      : sampleElevation(loaded.tiles, latitude, longitude);
  }
  loaded.tiles.clear();
  const relief = createRegionHeightSamples(elevations, mask, grid.width, grid.height);
  const normal = createNormalPixels(relief.samples, grid.width, grid.height, 10, 10 * grid.height / grid.width, 2);

  const aoHeight = Math.max(2, Math.round(aoWidth * grid.height / grid.width));
  const aoSamples = new Uint16Array(aoWidth * aoHeight);
  const aoMask = new Uint8Array(aoWidth * aoHeight);
  for (let y = 0; y < aoHeight; y += 1) {
    const sourceY = Math.min(grid.height - 1, Math.floor((y + 0.5) * grid.height / aoHeight));
    for (let x = 0; x < aoWidth; x += 1) {
      const sourceX = Math.min(grid.width - 1, Math.floor((x + 0.5) * grid.width / aoWidth));
      const targetIndex = y * aoWidth + x;
      const sourceIndex = sourceY * grid.width + sourceX;
      aoSamples[targetIndex] = relief.samples[sourceIndex] ?? 0;
      aoMask[targetIndex] = mask[sourceIndex] ?? 0;
    }
  }
  const ao = createAmbientOcclusion(aoSamples, aoWidth, aoHeight, aoMask, { directions: 8, maxSteps: 24, blurRadius: 2 });

  const regionDirectory = resolve(stageDirectory, regionId);
  await mkdir(regionDirectory, { recursive: true });
  const albedo = createAlbedoCrop(albedoSource, albedoContext.sourceBounds, albedoContext.countryGrid, albedoContext.targetBounds, grid);
  const outputRiverWidth = riverWidth ?? grid.width;
  const rivers = createRiversImage(region, grid, mask, outputRiverWidth);

  const maskRgba = new Uint8Array(mask.length * 4);
  for (let index = 0; index < mask.length; index += 1) {
    const offset = index * 4;
    albedo[offset + 3] = mask[index] ?? 0;
    maskRgba[offset] = maskRgba[offset + 1] = maskRgba[offset + 2] = 255;
    maskRgba[offset + 3] = mask[index] ?? 0;
  }
  const assetTasks = [
    writePng(join(regionDirectory, 'albedo.png'), grid.width, grid.height, albedo, 2),
    writePng(join(regionDirectory, 'height.png'), grid.width, grid.height, packRegionHeightRgba(relief.samples), 2),
    writePng(join(regionDirectory, 'normal.png'), grid.width, grid.height, normal, 2),
    writePng(join(regionDirectory, 'ao.png'), aoWidth, aoHeight, ao, 4),
    writePng(join(regionDirectory, 'mask.png'), grid.width, grid.height, maskRgba, 4),
    writeFile(join(regionDirectory, 'rivers.png'), PNG.sync.write(rivers, { colorType: 6, inputColorType: 6, bitDepth: 8, deflateLevel: 9 })),
  ];
  await Promise.all(assetTasks);
  const generatedAlbedo = PNG.sync.read(await readFile(join(regionDirectory, 'albedo.png')));
  const referenceAlbedo = createIndependentAlbedoReference(albedoSource, albedoContext.sourceBounds, albedoContext.countryGrid, albedoContext.targetBounds, grid);
  const colorMetrics = measureAlbedoFidelity(generatedAlbedo.data, referenceAlbedo, grid.width, grid.height, mask);
  const hueMetrics = measureHueAndDarkRatio(generatedAlbedo.data, referenceAlbedo, mask);
  const albedoFidelity = { meanDeltaE: colorMetrics.meanDeltaE, p90DeltaE: colorMetrics.p90DeltaE, ...hueMetrics };
  const hash = await hashRegionFiles(regionDirectory);
  const resolution = { nominalWidth, textureWidth: grid.width, vertexBudgetLimited, gpuBudgetLimited };
  const entry = makeManifestEntry(regionId, bounds, grid, relief, tileMetadata, albedoFidelity, hash, aoWidth, outputRiverWidth, resolution);
  console.log(`${regionId}: ${grid.width}×${grid.height}; ${(hash.bytes / 1024 / 1024).toFixed(2)} MiB; SRTM ${(relief.coverageRatio * 100).toFixed(3)}% coverage.`);
  return { entry, grid, mask, relief, albedo };
}

function drawGlyph(target, width, x, y, char, color) {
  const glyphs = {
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
    I: ['111', '010', '010', '010', '010', '010', '111'], K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    M: ['1000001', '1100011', '1010101', '1001001', '1000001', '1000001', '1000001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'], U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'], '-': ['000', '000', '000', '111', '000', '000', '000'],
  };
  const pattern = glyphs[char] ?? glyphs['-'];
  for (let gy = 0; gy < pattern.length; gy += 1) for (let gx = 0; gx < (pattern[gy]?.length ?? 0); gx += 1) {
    if (pattern[gy]?.[gx] !== '1') continue;
    for (let sy = 0; sy < 2; sy += 1) for (let sx = 0; sx < 2; sx += 1) {
      const offset = ((y + gy * 2 + sy) * width + x + gx * 2 + sx) * 4;
      target[offset] = color[0]; target[offset + 1] = color[1]; target[offset + 2] = color[2]; target[offset + 3] = 255;
    }
  }
}

function drawLabel(target, width, x, y, label) {
  let cursor = x;
  for (const char of label.toUpperCase()) {
    drawGlyph(target, width, cursor, y, char, [219, 187, 121]);
    cursor += char === 'M' ? 18 : char === 'I' || char === '-' ? 10 : 14;
  }
}

async function writeContactSheet(manifest, outputPath, assetsRoot) {
  const cellWidth = 320;
  const labelHeight = 18;
  const cellHeight = 210;
  const regionIds = Object.keys(manifest.regions);
  const outputWidth = cellWidth * 2;
  const outputHeight = regionIds.length * cellHeight;
  const output = Buffer.alloc(outputWidth * outputHeight * 4);
  for (let index = 0; index < output.length; index += 4) {
    output[index] = 8; output[index + 1] = 12; output[index + 2] = 15; output[index + 3] = 255;
  }
  for (let row = 0; row < regionIds.length; row += 1) {
    const regionId = regionIds[row];
    const entry = manifest.regions[regionId];
    if (!entry) continue;
    drawLabel(output, outputWidth, 8, row * cellHeight + 2, regionId);
    const albedo = PNG.sync.read(await readFile(resolve(assetsRoot, entry.textures.albedo)));
    const heightmap = PNG.sync.read(await readFile(resolve(assetsRoot, entry.textures.height)));
    const mask = PNG.sync.read(await readFile(resolve(assetsRoot, entry.textures.mask)));
    const imageHeight = Math.min(cellHeight - labelHeight - 6, Math.round(cellWidth * albedo.height / albedo.width));
    const top = row * cellHeight + labelHeight;
    resizeNearest(albedo, cellWidth, imageHeight, (image, x, y) => {
      const offset = (y * image.width + x) * 4;
      const alpha = (mask.data[offset + 3] ?? 0) / 255;
      return [
        Math.round((image.data[offset] ?? 0) * alpha + 8 * (1 - alpha)),
        Math.round((image.data[offset + 1] ?? 0) * alpha + 12 * (1 - alpha)),
        Math.round((image.data[offset + 2] ?? 0) * alpha + 15 * (1 - alpha)),
      ];
    }, output, outputWidth, 0, top);
    resizeNearest(heightmap, cellWidth, imageHeight, (image, x, y) => {
      const offset = (y * image.width + x) * 4;
      const value = ((image.data[offset] ?? 0) * 256 + (image.data[offset + 1] ?? 0)) / 257;
      return [value, value, value];
    }, output, outputWidth, cellWidth, top);
  }
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, PNG.sync.write({ width: outputWidth, height: outputHeight, data: output }, { colorType: 6, inputColorType: 6, deflateLevel: 9 }));
}

function formatMiB(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

async function writeBudgetReport(manifest, outputPath) {
  const entries = Object.values(manifest.regions);
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  const lines = [
    '# Bölge detayı — varlık bütçesi', '',
    `Üretim zamanı: ${manifest.generatedAt}`, '',
    '| Bölge | Nominal → gerçek px | PNG toplamı | Dosya durumu | GPU (RGBA8 + mipmap) | GPU durumu | Albedo ΔE ort. / p90 | Karolar |',
    '|---|---:|---:|---|---:|---|---:|---:|',
  ];
  for (const entry of entries) {
    const pixels = entry.textureSize.width * entry.textureSize.height;
    const aoPixels = entry.aoTextureSize.width * entry.aoTextureSize.height;
    const riverPixels = entry.riverTextureSize ? entry.riverTextureSize.width * entry.riverTextureSize.height : 0;
    const gpuBytes = Math.ceil((pixels * 4 * 4 + aoPixels * 4 + riverPixels * 4) * (4 / 3));
    const fileStatus = entry.bytes <= REGION_DETAIL_BUDGETS.regionTarget ? 'hedef içinde' : entry.bytes <= REGION_DETAIL_BUDGETS.regionCap ? 'hedef üstü' : 'üst sınır aşıldı';
    const gpuStatus = gpuBytes <= REGION_DETAIL_BUDGETS.gpuTarget ? 'hedef içinde' : gpuBytes <= REGION_DETAIL_BUDGETS.gpuCap ? 'cap içinde' : 'üst sınır aşıldı';
    lines.push(`| ${entry.id} | ${entry.resolution.nominalWidth} → ${entry.resolution.textureWidth} | ${formatMiB(entry.bytes)} | ${fileStatus} | ${formatMiB(gpuBytes)} | ${gpuStatus} | ${entry.albedoFidelity.meanDeltaE.toFixed(2)} / ${entry.albedoFidelity.p90DeltaE.toFixed(2)} | ${entry.sourceTiles.length} |`);
  }
  lines.push('', `**Toplam:** ${formatMiB(totalBytes)} / ${formatMiB(REGION_DETAIL_BUDGETS.totalTarget)} hedef / ${formatMiB(REGION_DETAIL_BUDGETS.totalCap)} üst sınır.`, '');
  lines.push('GPU tahmini, albedo/height/normal/mask katmanlarını tam çözünürlüklü RGBA8, AO/nehrin bildirilen boyutlarında RGBA8 ve mipmap zinciri için 4/3 katsayısı kabul eder; runtime sıkıştırma veya format dönüşümü varsaymaz.', '');
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${lines.join('\n')}\n`);
}

async function atomicPublish(stageDirectory, outputDirectory) {
  const backupDirectory = `${outputDirectory}.${process.pid}.previous`;
  let hadPrevious = false;
  try {
    await stat(outputDirectory);
    await rm(backupDirectory, { recursive: true, force: true });
    await rename(outputDirectory, backupDirectory);
    hadPrevious = true;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  try {
    await rename(stageDirectory, outputDirectory);
    if (hadPrevious) await rm(backupDirectory, { recursive: true, force: true });
  } catch (error) {
    if (hadPrevious) await rename(backupDirectory, outputDirectory);
    throw error;
  }
}

export async function buildRegionDetailAssets({
  root = ROOT,
  outputDir = resolve(root, 'public/terrain/regions'),
  regionIds = REGION_IDS,
  widthOverride,
  aoWidth = 1024,
  riverWidth,
  elevationAt,
  concurrency = 4,
  contactSheetPath = resolve(root, 'docs/region-detail/contact-sheet.png'),
  budgetReportPath = resolve(root, 'docs/region-detail/BUDGET.md'),
} = {}) {
  if (!Array.isArray(regionIds) || regionIds.length === 0 || regionIds.some((id) => !REGION_IDS.includes(id))) throw new Error('Region IDs must be a non-empty subset of the seven known regions.');
  if (widthOverride !== undefined && (!Number.isInteger(widthOverride) || widthOverride < 16)) throw new Error('Width override must be an integer of at least 16 pixels.');
  if (!Number.isInteger(aoWidth) || aoWidth < 16
    || (riverWidth !== undefined && (!Number.isInteger(riverWidth) || riverWidth < 16))) {
    throw new Error('AO width and any river width override must be integers of at least 16 pixels.');
  }
  if (elevationAt !== undefined && typeof elevationAt !== 'function') throw new Error('elevationAt must be a function when supplied.');

  const sourceRoot = resolve(root);
  const destination = resolve(outputDir);
  await mkdir(dirname(destination), { recursive: true });
  const stage = `${destination}.${process.pid}.${Date.now()}.tmp`;
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  const countryBounds = getCoordinateBounds(turkeyGeo.features[0]);
  const sourceImage = PNG.sync.read(await readFile(resolve(sourceRoot, 'assets/turkey-color-source.png')));
  const sourceBounds = detectPaintedLandBounds(sourceImage.data, sourceImage.width, sourceImage.height);
  const countryGrid = createAlbedoGrid(turkeyGeo, 2730);
  const countryMask = rasterizeGeometryMask(turkeyGeo, countryGrid, 2);
  const countryTargetBounds = findOpaqueBounds(countryMask, countryGrid.width, countryGrid.height);
  const albedoContext = { sourceBounds, countryGrid, targetBounds: countryTargetBounds };
  const features = new Map(regionsGeo.features.map((feature) => [feature.properties.id, feature]));
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: { product: PRODUCT, doi: SRTM_SOURCE_DOI, attribution: ATTRIBUTION },
    regions: {},
  };
  try {
    for (const regionId of regionIds) {
      const region = features.get(regionId);
      if (!region) throw new Error(`Missing GeoJSON feature for ${regionId}.`);
      const result = await buildOneRegion({ root: sourceRoot, stageDirectory: stage, region, regionId, widthOverride, aoWidth, riverWidth, elevationAt, concurrency, albedoSource: sourceImage, albedoContext, countryBounds });
      manifest.regions[regionId] = result.entry;
    }
    await writeFile(resolve(stage, 'region-detail-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const { verifyRegionAssets } = await import('./verify-region-assets.mjs');
    await verifyRegionAssets({ manifestPath: resolve(stage, 'region-detail-manifest.json'), assetsRoot: stage, expectedRegionIds: regionIds });
    await atomicPublish(stage, destination);
    await writeContactSheet(manifest, contactSheetPath, destination);
    await writeBudgetReport(manifest, budgetReportPath);
    const totalBytes = Object.values(manifest.regions).reduce((total, entry) => total + entry.bytes, 0);
    console.log(`Bölge varlıkları yayımlandı: ${destination}; ${regionIds.length} bölge; ${formatMiB(totalBytes)}.`);
    return { manifest, outputDir: destination };
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const result = await buildRegionDetailAssets();
  const entries = Object.values(result.manifest.regions);
  const total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  const fileOverTarget = entries.filter((entry) => entry.bytes > REGION_DETAIL_BUDGETS.regionTarget);
  const gpuOverTarget = entries.filter((entry) => estimateEntryGpuBytes(entry) > REGION_DETAIL_BUDGETS.gpuTarget);
  if (fileOverTarget.length || gpuOverTarget.length || total > REGION_DETAIL_BUDGETS.totalTarget) {
    console.warn(`Varlık bütçesi hedefi aşıldı: dosya ${fileOverTarget.map((entry) => entry.id).join(', ') || 'yok'}; GPU ${gpuOverTarget.map((entry) => entry.id).join(', ') || 'yok'}; toplam ${formatMiB(total)}.`);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error));
    process.exitCode = 1;
  });
}
