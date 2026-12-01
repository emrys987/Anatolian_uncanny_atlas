function hashNoise(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7 + 41.7) * 43758.5453123;
  return (value - Math.floor(value)) * 2 - 1;
}

function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hashNoise(ix, iy) * (1 - sx) + hashNoise(ix + 1, iy) * sx;
  const bottom = hashNoise(ix, iy + 1) * (1 - sx) + hashNoise(ix + 1, iy + 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

function fbm(x, y) {
  let amplitude = 0.5;
  let frequency = 1;
  let value = 0;
  let weight = 0;
  for (let octave = 0; octave < 5; octave += 1) {
    value += smoothNoise(x * frequency, y * frequency) * amplitude;
    weight += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return value / weight;
}

function gaussian(latitude, longitude, centerLat, centerLng, radiusLat, radiusLng) {
  return Math.exp(-(((latitude - centerLat) / radiusLat) ** 2 + ((longitude - centerLng) / radiusLng) ** 2));
}

/** Convert elevations to an 8-bit displacement field, with sea/masked pixels at zero. */
export function normalizeElevations(elevations, landMask) {
  if (elevations.length !== landMask.length) throw new Error('Elevation and land mask dimensions differ.');
  let minimum = Number.POSITIVE_INFINITY;
  let maximum = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < elevations.length; index += 1) {
    if (landMask[index] === 0) continue;
    const elevation = elevations[index];
    if (!Number.isFinite(elevation)) continue;
    minimum = Math.min(minimum, elevation);
    maximum = Math.max(maximum, elevation);
  }
  const range = maximum - minimum;
  const normalized = new Uint8Array(elevations.length);
  for (let index = 0; index < elevations.length; index += 1) {
    if (landMask[index] === 0) continue;
    const elevation = elevations[index];
    normalized[index] = Number.isFinite(elevation) && range > 0
      ? Math.round(((elevation - minimum) / range) * 255)
      : 0;
  }
  return normalized;
}

/** Keep real elevations on a shared sea-level-to-5,200m scale across every source tile. */
export function normalizeSrtmElevations(elevations, landMask) {
  if (elevations.length !== landMask.length) throw new Error('Elevation and land mask dimensions differ.');
  const normalized = new Uint8Array(elevations.length);
  for (let index = 0; index < elevations.length; index += 1) {
    if (landMask[index] === 0) continue;
    const elevation = elevations[index];
    if (!Number.isFinite(elevation)) continue;
    normalized[index] = Math.round(Math.max(0, Math.min(5200, elevation)) / 5200 * 255);
  }
  return normalized;
}

/** Sample a top-down raster at fractional pixel coordinates. */
export function sampleBilinear(data, width, height, x, y) {
  if (data.length !== width * height) throw new Error('Raster dimensions do not match its sample array.');
  const sampleX = Math.max(0, Math.min(width - 1, x));
  const sampleY = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(sampleX);
  const y0 = Math.floor(sampleY);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = sampleX - x0;
  const fy = sampleY - y0;
  const top = data[y0 * width + x0] * (1 - fx) + data[y0 * width + x1] * fx;
  const bottom = data[y1 * width + x0] * (1 - fx) + data[y1 * width + x1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Deterministic approximate relief used only when no elevation source exists. */
export function createFallbackElevations(width, height, pixelToGeo, landMask) {
  if (landMask.length !== width * height) throw new Error('Fallback mask dimensions do not match its raster.');
  const elevations = new Float32Array(landMask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (landMask[index] === 0) continue;
      const [latitude, longitude] = pixelToGeo(x + 0.5, y + 0.5);
      const broadHighland = gaussian(latitude, longitude, 39.2, 41.8, 1.7, 2.4) * 0.17;
      const ararat = gaussian(latitude, longitude, 39.7, 44.3, 0.38, 0.46) * 0.78;
      const tuzBasin = gaussian(latitude, longitude, 38.8, 33.2, 0.7, 0.9) * 0.19;
      const texture = fbm((longitude - 35) * 0.72, (latitude - 39) * 0.72) * 0.12;
      elevations[index] = Math.max(0, 0.25 + broadHighland + ararat - tuzBasin + texture);
    }
  }
  return normalizeElevations(elevations, landMask);
}
