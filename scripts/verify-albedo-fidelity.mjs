import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { alignColorPixels, detectPaintedLandBounds, measureTurquoiseArtifactRatio } from './align-color-map.mjs';
import { rasterizeGeometryMask } from './geo-bounds.mjs';
import { createAlbedoGrid } from './build-heightmap.mjs';

const defaultRoot = process.cwd();
const ALBEDO_THRESHOLDS = Object.freeze({
  meanDeltaE: 8,
  p90DeltaE: 15,
  saturationRatioMin: 0.95,
  saturationRatioMax: 1.05,
  brightnessRatioMin: 0.97,
  brightnessRatioMax: 1.03,
  detailEnergyRatioMin: 0.85,
  turquoiseArtifactRatioMax: 0.003,
});

function srgbToLinear(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function labPivot(value) {
  const epsilon = 216 / 24389;
  const kappa = 24389 / 27;
  return value > epsilon ? Math.cbrt(value) : (kappa * value + 16) / 116;
}

export function rgbToLab(red, green, blue) {
  const r = srgbToLinear(red);
  const g = srgbToLinear(green);
  const b = srgbToLinear(blue);
  const x = labPivot((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = labPivot((0.2126729 * r + 0.7151522 * g + 0.072175 * b) / 1.0);
  const z = labPivot((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function hueAngle(a, b) {
  const degrees = (Math.atan2(b, a) * 180) / Math.PI;
  return degrees < 0 ? degrees + 360 : degrees;
}

export function deltaE2000(first, second) {
  const [l1 = 0, a1 = 0, b1 = 0] = first;
  const [l2 = 0, a2 = 0, b2 = 0] = second;
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const cBar = (c1 + c2) / 2;
  const cBar7 = cBar ** 7;
  const twentyFive7 = 25 ** 7;
  const g = 0.5 * (1 - Math.sqrt(cBar7 / (cBar7 + twentyFive7)));
  const a1Prime = (1 + g) * a1;
  const a2Prime = (1 + g) * a2;
  const c1Prime = Math.hypot(a1Prime, b1);
  const c2Prime = Math.hypot(a2Prime, b2);
  const h1Prime = c1Prime === 0 ? 0 : hueAngle(a1Prime, b1);
  const h2Prime = c2Prime === 0 ? 0 : hueAngle(a2Prime, b2);
  const deltaL = l2 - l1;
  const deltaC = c2Prime - c1Prime;
  let deltaHue = 0;
  if (c1Prime * c2Prime !== 0) {
    const hueDifference = h2Prime - h1Prime;
    if (Math.abs(hueDifference) <= 180) deltaHue = hueDifference;
    else if (hueDifference > 180) deltaHue = hueDifference - 360;
    else deltaHue = hueDifference + 360;
  }
  const deltaH = 2 * Math.sqrt(c1Prime * c2Prime) * Math.sin((deltaHue * Math.PI) / 360);
  const lBar = (l1 + l2) / 2;
  const cBarPrime = (c1Prime + c2Prime) / 2;
  let hBarPrime = h1Prime + h2Prime;
  if (c1Prime * c2Prime === 0) hBarPrime = h1Prime + h2Prime;
  else if (Math.abs(h1Prime - h2Prime) <= 180) hBarPrime = (h1Prime + h2Prime) / 2;
  else if (h1Prime + h2Prime < 360) hBarPrime = (h1Prime + h2Prime + 360) / 2;
  else hBarPrime = (h1Prime + h2Prime - 360) / 2;
  const t = 1
    - 0.17 * Math.cos(((hBarPrime - 30) * Math.PI) / 180)
    + 0.24 * Math.cos((2 * hBarPrime * Math.PI) / 180)
    + 0.32 * Math.cos(((3 * hBarPrime + 6) * Math.PI) / 180)
    - 0.20 * Math.cos(((4 * hBarPrime - 63) * Math.PI) / 180);
  const deltaTheta = 30 * Math.exp(-(((hBarPrime - 275) / 25) ** 2));
  const cBarPrime7 = cBarPrime ** 7;
  const rC = 2 * Math.sqrt(cBarPrime7 / (cBarPrime7 + twentyFive7));
  const lOffset = lBar - 50;
  const sL = 1 + (0.015 * lOffset ** 2) / Math.sqrt(20 + lOffset ** 2);
  const sC = 1 + 0.045 * cBarPrime;
  const sH = 1 + 0.015 * cBarPrime * t;
  const rT = -Math.sin((2 * deltaTheta * Math.PI) / 180) * rC;
  const normalizedL = deltaL / sL;
  const normalizedC = deltaC / sC;
  const normalizedH = deltaH / sH;
  return Math.sqrt(Math.max(0, normalizedL ** 2 + normalizedC ** 2 + normalizedH ** 2 + rT * normalizedC * normalizedH));
}

function luminance(rgba, pixel) {
  const offset = pixel * 4;
  return (rgba[offset] ?? 0) * 0.2126 + (rgba[offset + 1] ?? 0) * 0.7152 + (rgba[offset + 2] ?? 0) * 0.0722;
}

function saturation(rgba, pixel) {
  const offset = pixel * 4;
  const red = rgba[offset] ?? 0;
  const green = rgba[offset + 1] ?? 0;
  const blue = rgba[offset + 2] ?? 0;
  const maximum = Math.max(red, green, blue);
  return maximum === 0 ? 0 : (maximum - Math.min(red, green, blue)) / maximum;
}

function measureDetailEnergy(rgba, width, height, landMask) {
  let sum = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const pixel = y * width + x;
      const neighbors = [pixel - 1, pixel + 1, pixel - width, pixel + width];
      if ((landMask[pixel] ?? 0) < 250 || neighbors.some((neighbor) => (landMask[neighbor] ?? 0) < 250)) continue;
      sum += Math.abs(4 * luminance(rgba, pixel) - neighbors.reduce((value, neighbor) => value + luminance(rgba, neighbor), 0));
      count += 1;
    }
  }
  return sum / Math.max(1, count);
}

function ratio(numerator, denominator) {
  if (denominator === 0) return numerator === 0 ? 1 : Number.POSITIVE_INFINITY;
  return numerator / denominator;
}

export function measureAlbedoFidelity(target, reference, width, height, landMask) {
  const pixelCount = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3
    || target.length !== pixelCount * 4 || reference.length !== pixelCount * 4 || landMask.length !== pixelCount) {
    throw new Error('Albedo images and land mask must have matching dimensions of at least 3x3.');
  }
  const errors = [];
  let targetSaturation = 0;
  let referenceSaturation = 0;
  let targetBrightness = 0;
  let referenceBrightness = 0;
  let landPixels = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if ((landMask[pixel] ?? 0) < 250) continue;
    const offset = pixel * 4;
    errors.push(deltaE2000(
      rgbToLab(target[offset] ?? 0, target[offset + 1] ?? 0, target[offset + 2] ?? 0),
      rgbToLab(reference[offset] ?? 0, reference[offset + 1] ?? 0, reference[offset + 2] ?? 0),
    ));
    targetSaturation += saturation(target, pixel);
    referenceSaturation += saturation(reference, pixel);
    targetBrightness += luminance(target, pixel);
    referenceBrightness += luminance(reference, pixel);
    landPixels += 1;
  }
  if (landPixels === 0) throw new Error('Land mask does not contain any opaque land pixels.');
  errors.sort((left, right) => left - right);
  const meanDeltaE = errors.reduce((sum, value) => sum + value, 0) / landPixels;
  const p90DeltaE = errors[Math.ceil(landPixels * 0.9) - 1] ?? 0;
  const saturationRatio = ratio(targetSaturation, referenceSaturation);
  const brightnessRatio = ratio(targetBrightness, referenceBrightness);
  const detailEnergyRatio = ratio(
    measureDetailEnergy(target, width, height, landMask),
    measureDetailEnergy(reference, width, height, landMask),
  );
  const checks = {
    meanDeltaE: meanDeltaE <= ALBEDO_THRESHOLDS.meanDeltaE,
    p90DeltaE: p90DeltaE <= ALBEDO_THRESHOLDS.p90DeltaE,
    saturationRatio: saturationRatio >= ALBEDO_THRESHOLDS.saturationRatioMin && saturationRatio <= ALBEDO_THRESHOLDS.saturationRatioMax,
    brightnessRatio: brightnessRatio >= ALBEDO_THRESHOLDS.brightnessRatioMin && brightnessRatio <= ALBEDO_THRESHOLDS.brightnessRatioMax,
    detailEnergyRatio: detailEnergyRatio >= ALBEDO_THRESHOLDS.detailEnergyRatioMin,
  };
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    thresholds: ALBEDO_THRESHOLDS,
    meanDeltaE,
    p90DeltaE,
    saturationRatio,
    brightnessRatio,
    detailEnergyRatio,
    landPixels,
  };
}

function findMaskBounds(mask, width, height) {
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
  if (right < left || bottom < top) throw new Error('Could not find the projected land mask bounds.');
  return { left, top, right, bottom };
}

async function getReferenceBounds(root, source) {
  try {
    const calibration = JSON.parse(await readFile(resolve(root, 'scripts/color-calibration.json'), 'utf8'));
    const bounds = calibration.sourceBounds;
    if (bounds && Number.isInteger(bounds.left) && Number.isInteger(bounds.top)
      && Number.isInteger(bounds.right) && Number.isInteger(bounds.bottom)
      && bounds.left >= 0 && bounds.top >= 0 && bounds.right < source.width && bounds.bottom < source.height
      && bounds.right > bounds.left && bounds.bottom > bounds.top) return bounds;
    if (bounds) throw new Error('Color calibration sourceBounds are outside the source image.');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  return detectPaintedLandBounds(source.data, source.width, source.height);
}

export async function verifyAlbedoFidelity({ root = defaultRoot } = {}) {
  const source = PNG.sync.read(await readFile(resolve(root, 'assets/turkey-color-source.png')));
  const target = PNG.sync.read(await readFile(resolve(root, 'public/terrain/turkey-color.png')));
  const grid = createAlbedoGrid(turkeyGeo, target.width);
  if (target.height !== grid.height) throw new Error(`Albedo size ${target.width}x${target.height} does not match projected grid ${grid.width}x${grid.height}.`);
  const landMask = rasterizeGeometryMask(turkeyGeo, grid, 2);
  const targetBounds = findMaskBounds(landMask, grid.width, grid.height);
  const sourceBounds = await getReferenceBounds(root, source);
  const reference = alignColorPixels(source.data, source.width, source.height, grid.width, grid.height, sourceBounds, targetBounds);
  const color = measureAlbedoFidelity(target.data, reference, grid.width, grid.height, landMask);
  const turquoiseArtifactRatio = measureTurquoiseArtifactRatio(target.data, grid.width, grid.height, landMask);
  return { ...color, turquoiseArtifactRatio, passed: color.passed && turquoiseArtifactRatio < ALBEDO_THRESHOLDS.turquoiseArtifactRatioMax };
}

async function main() {
  try {
    const result = await verifyAlbedoFidelity();
    console.log(`Albedo CIEDE2000: mean ${result.meanDeltaE.toFixed(2)} (≤ ${ALBEDO_THRESHOLDS.meanDeltaE}), p90 ${result.p90DeltaE.toFixed(2)} (≤ ${ALBEDO_THRESHOLDS.p90DeltaE})`);
    console.log(`Doygunluk oranı: ${result.saturationRatio.toFixed(3)} · parlaklık oranı: ${result.brightnessRatio.toFixed(3)} · hillshade detayı: ${result.detailEnergyRatio.toFixed(3)}`);
    console.log(`Turkuaz kara artefaktı: ${(result.turquoiseArtifactRatio * 100).toFixed(3)}% (< ${ALBEDO_THRESHOLDS.turquoiseArtifactRatioMax * 100}%)`);
    for (const [name, passed] of Object.entries(result.checks)) console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}`);
    console.log(`[${result.turquoiseArtifactRatio < ALBEDO_THRESHOLDS.turquoiseArtifactRatioMax ? 'PASS' : 'FAIL'}] turquoise artifact ratio`);
    if (!result.passed) process.exitCode = 1;
  } catch (error) {
    console.error(`Albedo sadakati ölçülemedi: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
