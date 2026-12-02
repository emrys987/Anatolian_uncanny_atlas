import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { measureTurquoiseArtifactRatio } from './align-color-map.mjs';
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';
import { deltaE2000, rgbToLab } from './verify-albedo-fidelity.mjs';

const defaultRoot = process.cwd();
export const TONE_MEASURE_WIDTH = 950;
export const TONE_MEASURE_HEIGHT = 401;

function readLuminance(rgba, pixel) {
  const offset = pixel * 4;
  return (rgba[offset] ?? 0) * 0.2126 + (rgba[offset + 1] ?? 0) * 0.7152 + (rgba[offset + 2] ?? 0) * 0.0722;
}

export function measureLuminanceMetrics(rgba, width, height, landMask) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3
    || rgba.length !== width * height * 4 || landMask.length !== width * height) {
    throw new Error('Tone image and land mask dimensions must match and be at least 3x3.');
  }
  const luminance = new Float32Array(width * height);
  let sum = 0;
  let squareSum = 0;
  let landPixels = 0;
  let darkPixels = 0;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    if ((landMask[pixel] ?? 0) < 128) continue;
    const value = readLuminance(rgba, pixel);
    luminance[pixel] = value;
    sum += value;
    squareSum += value * value;
    if (value < 22) darkPixels += 1;
    landPixels += 1;
  }
  if (landPixels === 0) throw new Error('Tone mask does not contain any land pixels.');

  let detailSum = 0;
  let detailPixels = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const pixel = y * width + x;
      const neighbors = [pixel - 1, pixel + 1, pixel - width, pixel + width];
      if ((landMask[pixel] ?? 0) < 128 || neighbors.some((neighbor) => (landMask[neighbor] ?? 0) < 128)) continue;
      detailSum += Math.abs(4 * (luminance[pixel] ?? 0) - neighbors.reduce((value, neighbor) => value + (luminance[neighbor] ?? 0), 0));
      detailPixels += 1;
    }
  }
  const mean = sum / landPixels;
  return {
    mean,
    standardDeviation: Math.sqrt(Math.max(0, squareSum / landPixels - mean * mean)),
    detailEnergy: detailSum / Math.max(1, detailPixels),
    darkPixelRatio: darkPixels / landPixels,
    landPixels,
  };
}

export function evaluateToneMatch(rendered, reference) {
  const detailMin = 14;
  const detailMax = 16;
  const standardDeviationMax = 55;
  const checks = {
    mean: Math.abs(rendered.mean - reference.mean) <= 10,
    standardDeviation: rendered.standardDeviation <= standardDeviationMax,
    detailEnergy: rendered.detailEnergy >= detailMin && rendered.detailEnergy <= detailMax,
    darkPixelRatio: rendered.darkPixelRatio < 0.03,
  };
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    thresholds: {
      meanDifferenceMax: 10,
      standardDeviationMax,
      detailMin,
      detailMax,
      darkPixelRatioMax: 0.03,
    },
  };
}

function linearRgbHue(r, g, b) {
  const red = srgbToLinearChannel(r);
  const green = srgbToLinearChannel(g);
  const blue = srgbToLinearChannel(b);
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const chroma = maximum - minimum;
  if (chroma < 1e-6) return null;
  const hue = maximum === red
    ? ((green - blue) / chroma) % 6
    : maximum === green
      ? (blue - red) / chroma + 2
      : (red - green) / chroma + 4;
  return ((hue * 60) + 360) % 360;
}

export function measureRenderedColorMetrics(rendered, reference, width, height, landMask) {
  const pixelCount = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3
    || rendered.length !== pixelCount * 4 || reference.length !== pixelCount * 4 || landMask.length !== pixelCount) {
    throw new Error('Rendered color images and land mask must have matching dimensions of at least 3x3.');
  }
  const errors = [];
  let hueDifferenceSum = 0;
  let hueSamples = 0;
  let landPixels = 0;
  let darkPixels = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if ((landMask[pixel] ?? 0) < 128) continue;
    const offset = pixel * 4;
    const renderedLab = rgbToLab(rendered[offset] ?? 0, rendered[offset + 1] ?? 0, rendered[offset + 2] ?? 0);
    const referenceLab = rgbToLab(reference[offset] ?? 0, reference[offset + 1] ?? 0, reference[offset + 2] ?? 0);
    errors.push(deltaE2000(renderedLab, referenceLab));
    const renderedHue = linearRgbHue(rendered[offset] ?? 0, rendered[offset + 1] ?? 0, rendered[offset + 2] ?? 0);
    const referenceHue = linearRgbHue(reference[offset] ?? 0, reference[offset + 1] ?? 0, reference[offset + 2] ?? 0);
    const renderedChroma = Math.hypot(renderedLab[1] ?? 0, renderedLab[2] ?? 0);
    const referenceChroma = Math.hypot(referenceLab[1] ?? 0, referenceLab[2] ?? 0);
    if (renderedChroma >= 4 && referenceChroma >= 4 && renderedHue !== null && referenceHue !== null) {
      const difference = Math.abs(renderedHue - referenceHue);
      hueDifferenceSum += Math.min(difference, 360 - difference);
      hueSamples += 1;
    }
    if (readLuminance(rendered, pixel) < 22) darkPixels += 1;
    landPixels += 1;
  }
  if (landPixels === 0) throw new Error('Rendered color mask does not contain any land pixels.');
  errors.sort((left, right) => left - right);
  return {
    meanDeltaE: errors.reduce((sum, value) => sum + value, 0) / landPixels,
    p90DeltaE: errors[Math.ceil(landPixels * 0.9) - 1] ?? 0,
    meanHueDifference: hueDifferenceSum / Math.max(1, hueSamples),
    darkPixelRatio: darkPixels / landPixels,
    landPixels,
  };
}

export function evaluateRenderedColorMatch(metrics) {
  // Relief lighting changes the apparent hue slightly; the unlit albedo is separately checked against source.
  const meanHueDifferenceMax = 10;
  const checks = {
    meanDeltaE: metrics.meanDeltaE <= 10,
    p90DeltaE: metrics.p90DeltaE <= 18,
    hueDifference: metrics.meanHueDifference <= meanHueDifferenceMax,
    darkPixelRatio: metrics.darkPixelRatio < 0.03,
  };
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    thresholds: { meanDeltaE: 10, p90DeltaE: 18, meanHueDifference: meanHueDifferenceMax, darkPixelRatio: 0.03 },
  };
}

function measureWindowDetail(rgba, width, height, landMask, centerX, centerY, halfWidth, halfHeight) {
  const left = Math.max(1, Math.floor(centerX - halfWidth));
  const right = Math.min(width - 1, Math.ceil(centerX + halfWidth));
  const top = Math.max(1, Math.floor(centerY - halfHeight));
  const bottom = Math.min(height - 1, Math.ceil(centerY + halfHeight));
  let sum = 0;
  let count = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const pixel = y * width + x;
      const neighbors = [pixel - 1, pixel + 1, pixel - width, pixel + width];
      if ((landMask[pixel] ?? 0) < 128 || neighbors.some((neighbor) => (landMask[neighbor] ?? 0) < 128)) continue;
      sum += Math.abs(4 * readLuminance(rgba, pixel) - neighbors.reduce((value, neighbor) => value + readLuminance(rgba, neighbor), 0));
      count += 1;
    }
  }
  return { detailEnergy: sum / Math.max(1, count), samples: count };
}

export function measureMountainWindowMetrics(rendered, reference, grid, landMask) {
  const windows = [
    { name: 'Toros', latitude: 37.2, longitude: 35.4 },
    { name: 'Kaçkar', latitude: 40.8, longitude: 41.2 },
    { name: 'Ağrı', latitude: 39.7, longitude: 44.3 },
  ];
  return windows.map((window) => {
    const [x, y] = grid.geoToPixel(window.latitude, window.longitude);
    const renderedDetail = measureWindowDetail(rendered, grid.width, grid.height, landMask, x, y, 42, 26);
    const referenceDetail = measureWindowDetail(reference, grid.width, grid.height, landMask, x, y, 42, 26);
    const ratio = renderedDetail.detailEnergy / Math.max(referenceDetail.detailEnergy, 1e-6);
    return { ...window, ...renderedDetail, referenceDetailEnergy: referenceDetail.detailEnergy, ratio, passed: ratio >= 0.85 };
  });
}

export function measureCanvasTerrainDetail(rgba, width, height) {
  const mask = new Uint8Array(width * height);
  const left = Math.floor(width * 0.12);
  const right = Math.ceil(width * 0.88);
  const top = Math.floor(height * 0.22);
  const bottom = Math.ceil(height * 0.78);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x >= left && x < right && y >= top && y < bottom && readLuminance(rgba, pixel) >= 22) mask[pixel] = 255;
  }
  return measureLuminanceMetrics(rgba, width, height, mask);
}

export function measureFocusReliefReadability(rgba, width, height, { windowWidth = 520, windowHeight = 260 } = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 || rgba.length !== width * height * 4) {
    throw new Error('Focus relief image must contain matching RGBA dimensions of at least 3x3.');
  }
  const cropWidth = Math.max(3, Math.min(width, Math.floor(windowWidth)));
  const cropHeight = Math.max(3, Math.min(height, Math.floor(windowHeight)));
  const left = Math.floor((width - cropWidth) / 2);
  const top = Math.floor((height - cropHeight) / 2);
  const values = [];
  for (let y = top; y < top + cropHeight; y += 1) {
    for (let x = left; x < left + cropWidth; x += 1) {
      const value = readLuminance(rgba, y * width + x);
      if (value >= 22) values.push(value);
    }
  }
  values.sort((a, b) => a - b);
  const p5 = values[Math.floor(values.length * 0.05)] ?? 0;
  const p95 = values[Math.floor(values.length * 0.95)] ?? 0;
  const row = top + Math.floor(cropHeight / 2);
  const profile = [];
  for (let x = left; x < left + cropWidth; x += 1) {
    let sum = 0;
    let count = 0;
    for (let offset = -2; offset <= 2; offset += 1) {
      const sampleX = Math.max(left, Math.min(left + cropWidth - 1, x + offset));
      sum += readLuminance(rgba, row * width + sampleX);
      count += 1;
    }
    profile.push(sum / count);
  }
  const radius = Math.max(2, Math.round(cropWidth * 0.02));
  const minSeparation = Math.max(4, Math.round(cropWidth * 0.015));
  const candidates = [];
  for (let x = radius + 1; x < cropWidth - radius - 1; x += 1) {
    const value = profile[x] ?? 0;
    if (value <= (profile[x - 1] ?? 0) || value < (profile[x + 1] ?? 0)) continue;
    let leftMinimum = Infinity;
    let rightMinimum = Infinity;
    for (let offset = 2; offset <= radius; offset += 1) {
      leftMinimum = Math.min(leftMinimum, profile[x - offset] ?? 0);
      rightMinimum = Math.min(rightMinimum, profile[x + offset] ?? 0);
    }
    if (value - leftMinimum >= 5 && value - rightMinimum >= 5) candidates.push({ x, value });
  }
  const selected = [];
  for (const candidate of candidates.sort((a, b) => b.value - a.value)) {
    if (selected.every((other) => Math.abs(other.x - candidate.x) >= minSeparation)) selected.push(candidate);
  }
  const horizontalPeakCount = selected.length;
  const percentileRange = p95 - p5;
  return {
    crop: { left, top, width: cropWidth, height: cropHeight },
    p5,
    p95,
    percentileRange,
    horizontalPeakCount,
    passed: percentileRange >= 50 && horizontalPeakCount >= 6,
  };
}

function sampleRgba(data, width, height, x, y, channel) {
  const px = Math.max(0, Math.min(width - 1, x));
  const py = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = px - x0;
  const fy = py - y0;
  const read = (column, row) => data[(row * width + column) * 4 + channel] ?? 0;
  const top = read(x0, y0) * (1 - fx) + read(x1, y0) * fx;
  const bottom = read(x0, y1) * (1 - fx) + read(x1, y1) * fx;
  return top * (1 - fy) + bottom * fy;
}

export function resizeCropToBounds(rgba, sourceWidth, sourceHeight, sourceBounds, width, height, targetBounds) {
  const output = Buffer.alloc(width * height * 4);
  const sourceCropWidth = sourceBounds.right - sourceBounds.left + 1;
  const sourceCropHeight = sourceBounds.bottom - sourceBounds.top + 1;
  const targetCropWidth = targetBounds.right - targetBounds.left + 1;
  const targetCropHeight = targetBounds.bottom - targetBounds.top + 1;
  for (let y = targetBounds.top; y <= targetBounds.bottom; y += 1) {
    for (let x = targetBounds.left; x <= targetBounds.right; x += 1) {
      const targetX = x - targetBounds.left;
      const targetY = y - targetBounds.top;
      const sourceX = sourceBounds.left + ((targetX + 0.5) * sourceCropWidth / targetCropWidth) - 0.5;
      const sourceY = sourceBounds.top + ((targetY + 0.5) * sourceCropHeight / targetCropHeight) - 0.5;
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) output[offset + channel] = Math.round(sampleRgba(rgba, sourceWidth, sourceHeight, sourceX, sourceY, channel));
      output[offset + 3] = 255;
    }
  }
  return output;
}

function srgbToLinearChannel(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbChannel(value) {
  const channel = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(channel * 255)));
}

export function resizeAlbedoReference(rgba, sourceWidth, sourceHeight, width, height) {
  if (![sourceWidth, sourceHeight, width, height].every(Number.isInteger)
    || sourceWidth < 1 || sourceHeight < 1 || width < 1 || height < 1
    || rgba.length !== sourceWidth * sourceHeight * 4) {
    throw new Error('Albedo reference dimensions must be positive integers that match the source image.');
  }
  const output = Buffer.alloc(width * height * 4);
  const scaleX = sourceWidth / width;
  const scaleY = sourceHeight / height;
  for (let y = 0; y < height; y += 1) {
    const top = y * scaleY;
    const bottom = (y + 1) * scaleY;
    for (let x = 0; x < width; x += 1) {
      const left = x * scaleX;
      const right = (x + 1) * scaleX;
      const sums = [0, 0, 0];
      let totalWeight = 0;
      for (let sampleY = Math.floor(top); sampleY < Math.ceil(bottom); sampleY += 1) {
        const weightY = Math.max(0, Math.min(bottom, sampleY + 1) - Math.max(top, sampleY));
        for (let sampleX = Math.floor(left); sampleX < Math.ceil(right); sampleX += 1) {
          const weightX = Math.max(0, Math.min(right, sampleX + 1) - Math.max(left, sampleX));
          const weight = weightX * weightY;
          const sourceOffset = (sampleY * sourceWidth + sampleX) * 4;
          for (let channel = 0; channel < 3; channel += 1) sums[channel] = (sums[channel] ?? 0) + srgbToLinearChannel(rgba[sourceOffset + channel] ?? 0) * weight;
          totalWeight += weight;
        }
      }
      const outputOffset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) output[outputOffset + channel] = linearToSrgbChannel((sums[channel] ?? 0) / Math.max(totalWeight, 1e-8));
      output[outputOffset + 3] = 255;
    }
  }
  return output;
}

function findLandBounds(mask, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    if ((mask[pixel] ?? 0) < 128) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (right < left || bottom < top) throw new Error('Could not detect the projected land mask bounds.');
  return { left, top, right, bottom };
}

function detectRenderedMapBounds(rgba, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  const xStart = Math.floor(width * 0.08);
  const xEnd = Math.ceil(width * 0.92);
  const yStart = Math.floor(height * 0.12);
  const yEnd = Math.ceil(height * 0.88);
  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      const offset = (y * width + x) * 4;
      const luminance = (rgba[offset] ?? 0) * 0.2126 + (rgba[offset + 1] ?? 0) * 0.7152 + (rgba[offset + 2] ?? 0) * 0.0722;
      if (luminance <= 55) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error('Could not detect the map in the verification screenshot.');
  return { left, top, right, bottom };
}

function describe(metrics) {
  return `mean ${metrics.mean.toFixed(1)} · σ ${metrics.standardDeviation.toFixed(1)} · detail ${metrics.detailEnergy.toFixed(2)}`;
}

export async function measureMapTone({ root = defaultRoot, screenshotPath = resolve(root, 'docs/3d-relief/sonra-01-overview.png'), screenshotBuffer = null } = {}) {
  const screenshot = PNG.sync.read(screenshotBuffer ?? await readFile(screenshotPath));
  const targetGrid = createGeoBounds(turkeyGeo, TONE_MEASURE_WIDTH);
  if (targetGrid.height !== TONE_MEASURE_HEIGHT) throw new Error(`Unexpected tone measurement grid height: ${targetGrid.height}.`);
  const landMask = rasterizeGeometryMask(turkeyGeo, targetGrid, 2);
  const landBounds = findLandBounds(landMask, targetGrid.width, targetGrid.height);
  const colorImage = PNG.sync.read(await readFile(resolve(root, 'public/terrain/turkey-color.png')));
  const alignedSource = resizeAlbedoReference(colorImage.data, colorImage.width, colorImage.height, targetGrid.width, targetGrid.height);
  const reference = measureLuminanceMetrics(alignedSource, targetGrid.width, targetGrid.height, landMask);

  const screenBounds = detectRenderedMapBounds(screenshot.data, screenshot.width, screenshot.height);
  const screenAspect = (screenBounds.right - screenBounds.left + 1) / (screenBounds.bottom - screenBounds.top + 1);
  const mapAspect = (landBounds.right - landBounds.left + 1) / (landBounds.bottom - landBounds.top + 1);
  if (Math.abs(screenAspect - mapAspect) > 0.08) throw new Error(`Rendered map crop aspect ${screenAspect.toFixed(3)} does not match land projection ${mapAspect.toFixed(3)}.`);
  const renderedPixels = resizeCropToBounds(screenshot.data, screenshot.width, screenshot.height, screenBounds, targetGrid.width, targetGrid.height, landBounds);
  const rendered = measureLuminanceMetrics(renderedPixels, targetGrid.width, targetGrid.height, landMask);
  const tone = evaluateToneMatch(rendered, reference);
  const renderedColor = measureRenderedColorMetrics(renderedPixels, alignedSource, targetGrid.width, targetGrid.height, landMask);
  const color = evaluateRenderedColorMatch(renderedColor);
  const detailEnergyRatio = rendered.detailEnergy / Math.max(reference.detailEnergy, 1e-6);
  const mountainWindows = measureMountainWindowMetrics(renderedPixels, alignedSource, targetGrid, landMask);

  const colorGrid = createGeoBounds(turkeyGeo, colorImage.width);
  const colorMask = rasterizeGeometryMask(turkeyGeo, colorGrid, 2);
  const turquoiseArtifactRatio = measureTurquoiseArtifactRatio(colorImage.data, colorImage.width, colorImage.height, colorMask);
  const passed = tone.passed && color.passed && turquoiseArtifactRatio < 0.003;
  return { passed, reference, rendered, tone, renderedColor, color, detailEnergyRatio, mountainWindows, turquoiseArtifactRatio, screenBounds };
}

async function main() {
  try {
    const result = await measureMapTone();
    console.log(`İlk boyama: ${describe(result.reference)}`);
    console.log(`Harita:      ${describe(result.rendered)}`);
    console.log(`Render CIEDE2000: mean ${result.renderedColor.meanDeltaE.toFixed(2)} · p90 ${result.renderedColor.p90DeltaE.toFixed(2)} · ortalama hue farkı ${result.renderedColor.meanHueDifference.toFixed(2)}°`);
    console.log(`Rölyef ayrıntı oranı: ${(result.detailEnergyRatio * 100).toFixed(1)}% · kara koyu kırpılması: ${(result.renderedColor.darkPixelRatio * 100).toFixed(2)}%`);
    console.log(`Turkuaz kara artefaktı: ${(result.turquoiseArtifactRatio * 100).toFixed(3)}%`);
    for (const window of result.mountainWindows) {
      console.log(`[${window.passed ? 'PASS' : 'FAIL'}] ${window.name} rölyef ayrıntısı: ${window.detailEnergy.toFixed(2)} / kaynak ${window.referenceDetailEnergy.toFixed(2)} (${(window.ratio * 100).toFixed(1)}%)`);
    }
    console.log(`Hedef kaynak ortalama parlaklık farkı: ≤ ${result.tone.thresholds.meanDifferenceMax}`);
    console.log(`Hedef sapma: ≤ ${result.tone.thresholds.standardDeviationMax}`);
    console.log(`Hedef ekran ayrıntısı: ${result.tone.thresholds.detailMin.toFixed(2)}–${result.tone.thresholds.detailMax.toFixed(2)}`);
    for (const [name, passed] of Object.entries(result.tone.checks)) console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}`);
    for (const [name, passed] of Object.entries(result.color.checks)) console.log(`[${passed ? 'PASS' : 'FAIL'}] render ${name}`);
    console.log(`[INFO] rendered/source relief detail ${(result.detailEnergyRatio * 100).toFixed(1)}%; Mountain windows: ${result.mountainWindows.map((window) => `${window.name} ${(window.ratio * 100).toFixed(0)}%`).join(' · ')}`);
    console.log(`[${result.turquoiseArtifactRatio < 0.003 ? 'PASS' : 'FAIL'}] turkuaz artefakt oranı < 0.3%`);
    if (!result.passed) process.exitCode = 1;
  } catch (error) {
    console.error(`Harita tonu ölçülemedi: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
