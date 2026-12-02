export const REGION_DETAIL_GAMMA = 1.35;
export const REGION_DETAIL_RELIEF_SCALE = 1.35;
export const REGION_DETAIL_VERTEX_BUDGET = 180_000;

import { SRTM_NODATA, sampleHgtAtGeo } from './srtm-dem.mjs';

const HEIGHT_MAX = 65_535;
const AO_MIN = Math.round(0.55 * 255);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function percentile(sortedValues, amount) {
  if (sortedValues.length === 0) throw new Error('Cannot compute elevation percentiles without valid land samples.');
  const position = (sortedValues.length - 1) * amount;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const fraction = position - low;
  return (sortedValues[low] ?? 0) * (1 - fraction) + (sortedValues[high] ?? 0) * fraction;
}

function readHeight(samples, width, height, x, y) {
  const safeX = clamp(Math.round(x), 0, width - 1);
  const safeY = clamp(Math.round(y), 0, height - 1);
  return (samples[safeY * width + safeX] ?? 0) / HEIGHT_MAX;
}

function cubicInterpolate(a, b, c, d, amount) {
  return b + 0.5 * amount * (c - a + amount * (2 * a - 5 * b + 4 * c - d + amount * (3 * (b - c) + d - a)));
}

export function sampleHgtBicubicAtGeo(buffer, latitude, longitude, tileSouth, tileWest, tileSize = 3601) {
  if (buffer.length !== tileSize * tileSize * 2 || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || !Number.isInteger(tileSouth) || !Number.isInteger(tileWest) || tileSize < 4) {
    throw new Error('Bicubic HGT sampling requires a valid signed 16-bit tile and geographic coordinate.');
  }
  const pixelX = Math.max(0, Math.min(tileSize - 1, (longitude - tileWest) * (tileSize - 1)));
  const pixelY = Math.max(0, Math.min(tileSize - 1, (tileSouth + 1 - latitude) * (tileSize - 1)));
  const x = Math.floor(pixelX);
  const y = Math.floor(pixelY);
  const fractionX = pixelX - x;
  const fractionY = pixelY - y;
  const rows = [];
  const neighborhood = [];
  for (let offsetY = -1; offsetY <= 2; offsetY += 1) {
    const sampleY = clamp(y + offsetY, 0, tileSize - 1);
    const row = [];
    for (let offsetX = -1; offsetX <= 2; offsetX += 1) {
      const sampleX = clamp(x + offsetX, 0, tileSize - 1);
      const value = buffer.readInt16BE((sampleY * tileSize + sampleX) * 2);
      if (value === SRTM_NODATA) return sampleHgtAtGeo(buffer, latitude, longitude, tileSouth, tileWest, tileSize);
      row.push(value);
      neighborhood.push(value);
    }
    rows.push(cubicInterpolate(row[0], row[1], row[2], row[3], fractionX));
  }
  const value = cubicInterpolate(rows[0], rows[1], rows[2], rows[3], fractionY);
  return clamp(value, Math.min(...neighborhood), Math.max(...neighborhood));
}

export function selectRegionTextureWidth(widthKm, vertexBudgetExceeded = false) {
  if (!Number.isFinite(widthKm) || widthKm <= 0) throw new Error('Region width must be a positive finite number of kilometres.');
  if (vertexBudgetExceeded) return 2048;
  if (widthKm < 700) return 2048;
  if (widthKm <= 900) return 2560;
  return 3072;
}

export function padAndClampBounds(region, country, padding = 0.08) {
  const values = [region?.minLat, region?.maxLat, region?.minLng, region?.maxLng,
    country?.minLat, country?.maxLat, country?.minLng, country?.maxLng, padding];
  if (!values.every(Number.isFinite) || region.minLat >= region.maxLat || region.minLng >= region.maxLng
    || country.minLat >= country.maxLat || country.minLng >= country.maxLng || padding < 0 || padding >= 0.5) {
    throw new Error('Region and country bounds must be finite, ordered geographic extents with padding below 0.5.');
  }
  const latitudePadding = (region.maxLat - region.minLat) * padding;
  const longitudePadding = (region.maxLng - region.minLng) * padding;
  return {
    minLat: Math.max(country.minLat, region.minLat - latitudePadding),
    maxLat: Math.min(country.maxLat, region.maxLat + latitudePadding),
    minLng: Math.max(country.minLng, region.minLng - longitudePadding),
    maxLng: Math.min(country.maxLng, region.maxLng + longitudePadding),
  };
}

export function createRegionHeightSamples(elevations, mask, width, height, options = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || elevations.length !== width * height || mask.length !== width * height) {
    throw new Error('Elevation and mask arrays must match the declared raster dimensions.');
  }
  const lowerPercentile = options.lowerPercentile ?? 0.02;
  const upperPercentile = options.upperPercentile ?? 0.98;
  const gamma = options.gamma ?? REGION_DETAIL_GAMMA;
  if (!(lowerPercentile >= 0 && lowerPercentile < upperPercentile && upperPercentile <= 1)
    || !Number.isFinite(gamma) || gamma <= 0) throw new Error('Height normalization percentiles and gamma are invalid.');

  const land = [];
  let maskedLand = 0;
  for (let index = 0; index < elevations.length; index += 1) {
    if ((mask[index] ?? 0) === 0) continue;
    maskedLand += 1;
    const elevation = elevations[index] ?? Number.NaN;
    if (Number.isFinite(elevation)) land.push(elevation);
  }
  const coverageRatio = land.length / Math.max(1, maskedLand);
  if (land.length === 0 || coverageRatio < 0.999) {
    throw new Error(`SRTM elevation coverage ${(coverageRatio * 100).toFixed(3)}%; at least 99.9% of masked land is required.`);
  }

  land.sort((left, right) => left - right);
  const minMeters = percentile(land, lowerPercentile);
  const maxMeters = percentile(land, upperPercentile);
  const samples = new Uint16Array(width * height);
  for (let index = 0; index < samples.length; index += 1) {
    if ((mask[index] ?? 0) === 0) continue;
    const elevation = elevations[index] ?? minMeters;
    const amount = maxMeters - minMeters > 1e-9 ? clamp((elevation - minMeters) / (maxMeters - minMeters), 0, 1) : 0.5;
    const smooth = amount * amount * (3 - 2 * amount);
    samples[index] = Math.round(Math.pow(smooth, gamma) * HEIGHT_MAX);
  }
  return { samples, minMeters, maxMeters, coverageRatio };
}

export function packRegionHeightRgba(samples) {
  const rgba = new Uint8Array(samples.length * 4);
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    const offset = index * 4;
    rgba[offset] = (value >>> 8) & 255;
    rgba[offset + 1] = value & 255;
    rgba[offset + 2] = 0;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

export function createNormalPixels(samples, width, height, worldWidth, worldHeight, step = 2, reliefScale = REGION_DETAIL_RELIEF_SCALE) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2
    || samples.length !== width * height || !(worldWidth > 0) || !(worldHeight > 0)
    || !Number.isInteger(step) || step < 1 || !Number.isFinite(reliefScale) || reliefScale <= 0) {
    throw new Error('Normal map dimensions, scene extent, step and relief scale must be valid.');
  }
  const rgba = new Uint8Array(width * height * 4);
  const pixelWorldX = worldWidth / width;
  const pixelWorldY = worldHeight / height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = readHeight(samples, width, height, x - step, y) * reliefScale;
      const right = readHeight(samples, width, height, x + step, y) * reliefScale;
      const top = readHeight(samples, width, height, x, y - step) * reliefScale;
      const bottom = readHeight(samples, width, height, x, y + step) * reliefScale;
      const dx = (right - left) / (2 * step * pixelWorldX);
      // Raster rows increase southward; scene/world Y increases northward.
      const dy = (top - bottom) / (2 * step * pixelWorldY);
      const length = Math.hypot(dx, dy, 1);
      const offset = (y * width + x) * 4;
      rgba[offset] = Math.round(((-dx / length) * 0.5 + 0.5) * 255);
      rgba[offset + 1] = Math.round(((-dy / length) * 0.5 + 0.5) * 255);
      rgba[offset + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

export function createAmbientOcclusion(samples, width, height, mask, options = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2
    || samples.length !== width * height || mask.length !== width * height) {
    throw new Error('AO height and mask arrays must match the declared raster dimensions.');
  }
  const directions = options.directions ?? 8;
  const maxSteps = options.maxSteps ?? 24;
  const blurRadius = options.blurRadius ?? 2;
  if (!Number.isInteger(directions) || directions < 1 || !Number.isInteger(maxSteps) || maxSteps < 1
    || !Number.isInteger(blurRadius) || blurRadius < 0 || blurRadius > 8) {
    throw new Error('AO direction, horizon step and blur settings are invalid.');
  }
  const unblurred = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if ((mask[index] ?? 0) === 0) continue;
      const center = readHeight(samples, width, height, x, y);
      let horizonOcclusion = 0;
      for (let direction = 0; direction < directions; direction += 1) {
        const angle = (Math.PI * 2 * direction) / directions;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        let horizon = 0;
        for (let step = 1; step <= maxSteps; step += 1) {
          const sampleX = x + dx * step;
          const sampleY = y + dy * step;
          if (sampleX < 0 || sampleX >= width || sampleY < 0 || sampleY >= height) break;
          const neighbor = readHeight(samples, width, height, sampleX, sampleY);
          horizon = Math.max(horizon, Math.max(0, neighbor - center) / (step + 2));
        }
        horizonOcclusion += horizon;
      }
      const occlusion = clamp((horizonOcclusion / directions) * 1.8, 0, 0.45);
      unblurred[index] = Math.round(clamp(1 - occlusion, 0.55, 1) * 255);
    }
  }

  const blurred = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if ((mask[index] ?? 0) === 0) continue;
      let sum = 0;
      let count = 0;
      for (let sampleY = Math.max(0, y - blurRadius); sampleY <= Math.min(height - 1, y + blurRadius); sampleY += 1) {
        for (let sampleX = Math.max(0, x - blurRadius); sampleX <= Math.min(width - 1, x + blurRadius); sampleX += 1) {
          const sampleIndex = sampleY * width + sampleX;
          if ((mask[sampleIndex] ?? 0) === 0) continue;
          sum += unblurred[sampleIndex] ?? 255;
          count += 1;
        }
      }
      blurred[index] = Math.round(clamp(sum / Math.max(1, count), AO_MIN, 255));
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let index = 0; index < blurred.length; index += 1) {
    const offset = index * 4;
    const value = (mask[index] ?? 0) === 0 ? 0 : blurred[index] ?? 255;
    rgba[offset] = value;
    rgba[offset + 1] = value;
    rgba[offset + 2] = value;
    rgba[offset + 3] = (mask[index] ?? 0) === 0 ? 0 : 255;
  }
  return rgba;
}
