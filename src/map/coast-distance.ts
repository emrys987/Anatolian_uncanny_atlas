import * as THREE from 'three';

const DISTANCE_WEIGHTS: readonly [number, number, number][] = [
  [1, 0, 3], [0, 1, 3], [1, 1, 4], [-1, 1, 4],
  [2, 0, 5], [0, 2, 5], [2, 1, 7], [1, 2, 7], [-2, 1, 7], [-1, 2, 7],
  [2, 2, 8], [-2, 2, 8], [3, 0, 9], [0, 3, 9], [3, 1, 10], [1, 3, 10],
  [3, 2, 11], [2, 3, 11], [-3, 1, 10], [-1, 3, 10], [-3, 2, 11], [-2, 3, 11],
];
export const COAST_DISTANCE_RANGE_PIXELS = 8;
// The terrain mesh's longest edge spans about 4.4 map pixels. A six-pixel
// coast ramp keeps at least one interior vertex inside the transition zone.
export const COAST_TERRAIN_FEATHER_PIXELS = 6;

export function getTerrainCoastFade(signedDistancePixels: number): number {
  const progress = THREE.MathUtils.clamp(signedDistancePixels / COAST_TERRAIN_FEATHER_PIXELS, 0, 1);
  return progress * progress * (3 - 2 * progress);
}

/** Two-pass chamfer distance transform; land pixels are the zero-distance seeds. */
export function createChamferDistanceField(landMask: Uint8Array, width: number, height: number): Float32Array {
  if (landMask.length !== width * height || width < 1 || height < 1) {
    throw new Error('Land mask dimensions do not match its pixel array.');
  }
  const distances = new Float32Array(landMask.length);
  const infinity = Number.MAX_SAFE_INTEGER;
  for (let index = 0; index < landMask.length; index += 1) distances[index] = landMask[index] ? 0 : infinity;

  const relax = (x: number, y: number, offsets: readonly [number, number, number][], forward: boolean) => {
    const index = y * width + x;
    let best = distances[index] ?? infinity;
    for (const [dx, dy, weight] of offsets) {
      const nx = x + (forward ? -dx : dx);
      const ny = y + (forward ? -dy : dy);
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const candidate = (distances[ny * width + nx] ?? infinity) + weight;
      if (candidate < best) best = candidate;
    }
    distances[index] = best;
  };

  const forwardOffsets = DISTANCE_WEIGHTS.filter(([dx, dy]) => dy > 0 || (dy === 0 && dx > 0));
  const backwardOffsets = forwardOffsets;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) relax(x, y, forwardOffsets, true);
  for (let y = height - 1; y >= 0; y -= 1) for (let x = width - 1; x >= 0; x -= 1) relax(x, y, backwardOffsets, false);
  return distances;
}

/** Positive values are inland; negative values are offshore, in map pixels. */
export function createSignedCoastDistanceField(landMask: Uint8Array, width: number, height: number): Float32Array {
  if (landMask.length !== width * height || width < 1 || height < 1) {
    throw new Error('Land mask dimensions do not match its pixel array.');
  }
  const seaMask = new Uint8Array(landMask.length);
  for (let index = 0; index < landMask.length; index += 1) seaMask[index] = landMask[index] ? 0 : 255;
  const distanceToLand = createChamferDistanceField(landMask, width, height);
  const distanceToSea = createChamferDistanceField(seaMask, width, height);
  const signedDistances = new Float32Array(landMask.length);
  for (let index = 0; index < landMask.length; index += 1) {
    signedDistances[index] = landMask[index]
      ? (distanceToSea[index] ?? 0) / 3
      : -(distanceToLand[index] ?? 0) / 3;
  }
  return signedDistances;
}

/** Packs normalized offshore distance in R, land coverage in G, and signed coast distance in B. */
export function createCoastTextureData(landMask: Uint8Array, width: number, height: number): Uint8Array {
  if (landMask.length !== width * height) {
    throw new Error('Land mask dimensions do not match its pixel array.');
  }

  const distances = createChamferDistanceField(landMask, width, height);
  const seaMask = new Uint8Array(landMask.length);
  for (let index = 0; index < landMask.length; index += 1) seaMask[index] = landMask[index] ? 0 : 255;
  const distanceToSea = createChamferDistanceField(seaMask, width, height);
  let maxDistance = 0;
  for (const distance of distances) if (distance > maxDistance && Number.isFinite(distance)) maxDistance = distance;

  const data = new Uint8Array(distances.length * 4);
  const scale = maxDistance > 0 ? 255 / maxDistance : 0;
  for (let index = 0; index < distances.length; index += 1) {
    const offset = index * 4;
    const signedDistance = THREE.MathUtils.clamp(landMask[index]
      ? (distanceToSea[index] ?? 0) / 3
      : -(distances[index] ?? 0) / 3, -COAST_DISTANCE_RANGE_PIXELS, COAST_DISTANCE_RANGE_PIXELS);
    data[offset] = Math.round((distances[index] ?? 0) * scale);
    data[offset + 1] = landMask[index] ? 255 : 0;
    data[offset + 2] = Math.round((0.5 + signedDistance / (2 * COAST_DISTANCE_RANGE_PIXELS)) * 255);
    data[offset + 3] = 255;
  }
  return data;
}

export function createCoastDistanceTexture(data: Uint8Array, width: number, height: number): THREE.DataTexture {
  if (data.length !== width * height * 4) throw new Error('Coast texture data must use four channels at the requested dimensions.');
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}

function imageToCoastTexture(image: HTMLImageElement): THREE.DataTexture {
  const width = image.naturalWidth || image.width;
  const height = Math.max(1, Math.round(width * (image.naturalHeight || image.height) / (image.naturalWidth || image.width)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not create a canvas context for the coast silhouette.');
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  let alphaVaries = false;
  const firstAlpha = pixels[3] ?? 255;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] !== firstAlpha) { alphaVaries = true; break; }
  }
  const landMask = new Uint8Array(width * height);
  for (let index = 0; index < landMask.length; index += 1) {
    const offset = index * 4;
    const brightness = ((pixels[offset] ?? 0) + (pixels[offset + 1] ?? 0) + (pixels[offset + 2] ?? 0)) / 3;
    landMask[index] = alphaVaries ? Number((pixels[offset + 3] ?? 0) > 128) : Number(brightness > 128);
  }
  const data = createCoastTextureData(landMask, width, height);

  return createCoastDistanceTexture(data, width, height);
}

export function loadCoastDistanceTexture(source = '/terrain/turkey-silhouette.png'): Promise<THREE.DataTexture> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try { resolve(imageToCoastTexture(image)); }
      catch (error) { reject(error); }
    };
    image.onerror = () => reject(new Error(`Could not load coast silhouette: ${source}`));
    image.src = source;
  });
}
