import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json' with { type: 'json' };
import { createGeoBounds, rasterizeGeometryMask } from './geo-bounds.mjs';

const defaultRoot = process.cwd();
const sourceName = 'turkey-color-source.png';
const edgeMarginRatio = 0.005;
const seaColor = [6, 14, 18];
const landFallbackColor = [72, 77, 62];

function isCyanLandArtifact(data, offset) {
  const red = data[offset] ?? 0;
  return (data[offset + 1] ?? 0) > red + 22 && (data[offset + 2] ?? 0) > red + 18;
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function despillCyanLandPass(source, width, height, landMask) {
  const output = Buffer.from(source);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      const offset = pixel * 4;
      if ((landMask[pixel] ?? 0) < 128 || !isCyanLandArtifact(source, offset)) continue;
      const samples = [[], [], []];
      for (let neighborY = Math.max(0, y - 1); neighborY <= Math.min(height - 1, y + 1); neighborY += 1) {
        for (let neighborX = Math.max(0, x - 1); neighborX <= Math.min(width - 1, x + 1); neighborX += 1) {
          if (neighborX === x && neighborY === y) continue;
          const neighbor = neighborY * width + neighborX;
          const neighborOffset = neighbor * 4;
          if ((landMask[neighbor] ?? 0) < 128 || isCyanLandArtifact(source, neighborOffset)) continue;
          for (let channel = 0; channel < 3; channel += 1) samples[channel]?.push(source[neighborOffset + channel] ?? 0);
        }
      }
      if ((samples[0]?.length ?? 0) === 0) continue;
      for (let channel = 0; channel < 3; channel += 1) output[offset + channel] = Math.round(median(samples[channel] ?? []));
    }
  }
  return output;
}

export function despillCyanLandPixels(rgba, width, height, landMask) {
  const pixelCount = width * height;
  if (rgba.length !== pixelCount * 4 || landMask.length !== pixelCount) throw new Error('Albedo color and land mask dimensions differ.');
  return despillCyanLandPass(despillCyanLandPass(rgba, width, height, landMask), width, height, landMask);
}

export function measureTurquoiseArtifactRatio(rgba, width, height, landMask) {
  const pixelCount = width * height;
  if (rgba.length !== pixelCount * 4 || landMask.length !== pixelCount) throw new Error('Albedo color and land mask dimensions differ.');
  let landPixels = 0;
  let artifacts = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if ((landMask[pixel] ?? 0) < 128) continue;
    landPixels += 1;
    if (isCyanLandArtifact(rgba, pixel * 4)) artifacts += 1;
  }
  return artifacts / Math.max(1, landPixels);
}

export function featherLandMask(landMask, width, height, radius = 2) {
  const pixelCount = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || landMask.length !== pixelCount || !Number.isInteger(radius) || radius < 1 || radius > 8) {
    throw new Error('Land mask dimensions must be valid and feather radius must be an integer from 1 to 8.');
  }
  const horizontal = new Float32Array(pixelCount);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width - 1, x + radius);
      let sum = 0;
      for (let sampleX = left; sampleX <= right; sampleX += 1) sum += landMask[y * width + sampleX] ?? 0;
      horizontal[y * width + x] = sum / Math.max(1, right - left + 1);
    }
  }
  const feathered = new Uint8Array(pixelCount);
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let sampleY = top; sampleY <= bottom; sampleY += 1) sum += horizontal[sampleY * width + x] ?? 0;
      feathered[y * width + x] = Math.round(sum / Math.max(1, bottom - top + 1));
    }
  }
  return feathered;
}

function blendAlbedoToSea(rgba, featheredMask) {
  const output = Buffer.from(rgba);
  for (let pixel = 0; pixel < featheredMask.length; pixel += 1) {
    const coverage = (featheredMask[pixel] ?? 0) / 255;
    if (coverage >= 1) continue;
    const offset = pixel * 4;
    for (let channel = 0; channel < 3; channel += 1) {
      output[offset + channel] = Math.round((seaColor[channel] ?? 0) * (1 - coverage) + (rgba[offset + channel] ?? 0) * coverage);
    }
  }
  return output;
}

export function processAlignedAlbedo(rgba, width, height, landMask) {
  const despilled = despillCyanLandPixels(rgba, width, height, landMask);
  const featheredMask = featherLandMask(landMask, width, height, 2);
  const feathered = blendAlbedoToSea(despilled, featheredMask);
  return despillCyanLandPixels(feathered, width, height, landMask);
}

export function isPaintedLandColor(red, green, blue) {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  const saturation = maximum === 0 ? 0 : (maximum - minimum) / maximum;
  const cyanSea = blue > red * 1.12 && green > red * 1.05 && blue > green * 0.86 && green - red > 8;
  const darkOrMutedSea = luminance < 40 || (saturation < 0.12 && luminance < 110);
  return !cyanSea && !darkOrMutedSea;
}

function validateBounds(bounds, width, height, label) {
  const valid = bounds
    && Number.isInteger(bounds.left) && Number.isInteger(bounds.top)
    && Number.isInteger(bounds.right) && Number.isInteger(bounds.bottom)
    && bounds.left >= 0 && bounds.top >= 0
    && bounds.right < width && bounds.bottom < height
    && bounds.right > bounds.left && bounds.bottom > bounds.top;
  if (!valid) throw new Error(`${label} must be a non-empty pixel bounding box inside the image.`);
  return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
}

export function detectPaintedLandBounds(data, width, height) {
  if (data.length !== width * height * 4) throw new Error('Color image dimensions do not match its RGBA pixel data.');
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const edgeMargin = Math.max(2, Math.floor(Math.min(width, height) * edgeMarginRatio));
  let largest = null;

  const isCandidate = (index) => {
    const offset = index * 4;
    return isPaintedLandColor(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0);
  };

  for (let start = 0; start < visited.length; start += 1) {
    if (visited[start]) continue;
    const startX = start % width;
    const startY = Math.floor(start / width);
    if (startX < edgeMargin || startX >= width - edgeMargin || startY < edgeMargin || startY >= height - edgeMargin || !isCandidate(start)) {
      visited[start] = 1;
      continue;
    }

    let head = 0;
    let tail = 0;
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    visited[start] = 1;
    queue[tail] = start;
    tail += 1;

    while (head < tail) {
      const index = queue[head] ?? 0;
      head += 1;
      const x = index % width;
      const y = Math.floor(index / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);

      for (let nextY = Math.max(edgeMargin, y - 1); nextY <= Math.min(height - edgeMargin - 1, y + 1); nextY += 1) {
        for (let nextX = Math.max(edgeMargin, x - 1); nextX <= Math.min(width - edgeMargin - 1, x + 1); nextX += 1) {
          const nextIndex = nextY * width + nextX;
          if (visited[nextIndex]) continue;
          visited[nextIndex] = 1;
          if (!isCandidate(nextIndex)) continue;
          queue[tail] = nextIndex;
          tail += 1;
        }
      }
    }

    if (!largest || tail > largest.size) largest = { size: tail, bounds: { left, top, right, bottom } };
  }

  if (!largest) throw new Error('Could not detect a connected painted-land region.');
  return largest.bounds;
}

function findMaskBounds(mask, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let index = 0; index < mask.length; index += 1) {
    if ((mask[index] ?? 0) === 0) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return validateBounds({ left, top, right, bottom }, width, height, 'Silhouette bounds');
}

function sampleChannel(data, width, height, x, y, channel) {
  const sampleX = Math.max(0, Math.min(width - 1, x));
  const sampleY = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(sampleX);
  const y0 = Math.floor(sampleY);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = sampleX - x0;
  const fy = sampleY - y0;
  const top = (data[(y0 * width + x0) * 4 + channel] ?? 0) * (1 - fx)
    + (data[(y0 * width + x1) * 4 + channel] ?? 0) * fx;
  const bottom = (data[(y1 * width + x0) * 4 + channel] ?? 0) * (1 - fx)
    + (data[(y1 * width + x1) * 4 + channel] ?? 0) * fx;
  return top * (1 - fy) + bottom * fy;
}

function nearestPaintedLandColor(data, width, height, x, y, maxRadius = 8) {
  const centerX = Math.round(x);
  const centerY = Math.round(y);
  for (let radius = 1; radius <= maxRadius; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const px = centerX + dx;
        const py = centerY + dy;
        if (px < 0 || px >= width || py < 0 || py >= height) continue;
        const offset = (py * width + px) * 4;
        const red = data[offset] ?? 0;
        const green = data[offset + 1] ?? 0;
        const blue = data[offset + 2] ?? 0;
        if (isPaintedLandColor(red, green, blue)) return [red, green, blue];
      }
    }
  }
  return landFallbackColor;
}

export function alignColorPixels(sourceData, sourceWidth, sourceHeight, targetWidth, targetHeight, sourceBounds, targetBounds) {
  const source = validateBounds(sourceBounds, sourceWidth, sourceHeight, 'Source bounds');
  const target = validateBounds(targetBounds, targetWidth, targetHeight, 'Target bounds');
  const output = Buffer.alloc(targetWidth * targetHeight * 4);

  for (let index = 0; index < targetWidth * targetHeight; index += 1) {
    const offset = index * 4;
    output[offset] = seaColor[0];
    output[offset + 1] = seaColor[1];
    output[offset + 2] = seaColor[2];
    output[offset + 3] = 255;

    const x = index % targetWidth;
    const y = Math.floor(index / targetWidth);
    if (x < target.left || x > target.right || y < target.top || y > target.bottom) continue;
    const tx = (x - target.left) / Math.max(1, target.right - target.left);
    const ty = (y - target.top) / Math.max(1, target.bottom - target.top);
    const sourceX = source.left + tx * (source.right - source.left);
    const sourceY = source.top + ty * (source.bottom - source.top);
    const sample = [0, 1, 2].map((channel) => Math.round(sampleChannel(sourceData, sourceWidth, sourceHeight, sourceX, sourceY, channel)));
    const color = isPaintedLandColor(sample[0] ?? 0, sample[1] ?? 0, sample[2] ?? 0)
      ? sample
      : nearestPaintedLandColor(sourceData, sourceWidth, sourceHeight, sourceX, sourceY);
    output[offset] = color[0] ?? landFallbackColor[0];
    output[offset + 1] = color[1] ?? landFallbackColor[1];
    output[offset + 2] = color[2] ?? landFallbackColor[2];
    output[offset + 3] = 255;
  }

  return output;
}

async function loadCalibration(root) {
  const path = resolve(root, 'scripts/color-calibration.json');
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'));
    return parsed.sourceBounds ?? null;
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw new Error(`Could not read color calibration: ${error.message}`);
  }
}

export async function alignColorMap({ root = defaultRoot, sourcePath = resolve(root, 'assets', sourceName), outputPath = resolve(root, 'public/terrain/turkey-color.png'), grid = createGeoBounds(turkeyGeo), landMask = rasterizeGeometryMask(turkeyGeo, grid, 2), sourceBounds = null } = {}) {
  const sourceImage = PNG.sync.read(await readFile(sourcePath));
  const detectedBounds = detectPaintedLandBounds(sourceImage.data, sourceImage.width, sourceImage.height);
  const manualBounds = sourceBounds ?? await loadCalibration(root);
  const registeredSourceBounds = validateBounds(manualBounds ?? detectedBounds, sourceImage.width, sourceImage.height, 'Source bounds');
  const targetBounds = findMaskBounds(landMask, grid.width, grid.height);
  const registered = alignColorPixels(sourceImage.data, sourceImage.width, sourceImage.height, grid.width, grid.height, registeredSourceBounds, targetBounds);
  const data = processAlignedAlbedo(registered, grid.width, grid.height, landMask);
  const turquoiseArtifactRatio = measureTurquoiseArtifactRatio(data, grid.width, grid.height, landMask);
  await writeFile(outputPath, PNG.sync.write({ width: grid.width, height: grid.height, data }, { colorType: 2, inputColorType: 6, bitDepth: 8, deflateLevel: 9 }));
  return { width: grid.width, height: grid.height, sourceBounds: registeredSourceBounds, targetBounds, turquoiseArtifactRatio };
}

async function main() {
  const root = process.cwd();
  const result = await alignColorMap({ root });
  console.log(`Renk haritası hizalandı: ${result.width}x${result.height}; kaynak bbox ${JSON.stringify(result.sourceBounds)}; hedef bbox ${JSON.stringify(result.targetBounds)}.`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(`Renk haritası hizalanamadı: ${error.message}`);
    process.exitCode = 1;
  });
}
