import * as THREE from 'three';

const DISTANCE_WEIGHTS: readonly [number, number, number][] = [
  [1, 0, 3], [0, 1, 3], [1, 1, 4], [-1, 1, 4],
  [2, 0, 5], [0, 2, 5], [2, 1, 7], [1, 2, 7], [-2, 1, 7], [-1, 2, 7],
  [2, 2, 8], [-2, 2, 8], [3, 0, 9], [0, 3, 9], [3, 1, 10], [1, 3, 10],
  [3, 2, 11], [2, 3, 11], [-3, 1, 10], [-1, 3, 10], [-3, 2, 11], [-2, 3, 11],
];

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

/** Packs normalized coast distance in R and land coverage in G for map shaders. */
export function createCoastTextureData(landMask: Uint8Array, width: number, height: number): Uint8Array {
  if (landMask.length !== width * height) {
    throw new Error('Land mask dimensions do not match its pixel array.');
  }

  const distances = createChamferDistanceField(landMask, width, height);
  let maxDistance = 0;
  for (const distance of distances) if (distance > maxDistance && Number.isFinite(distance)) maxDistance = distance;

  const data = new Uint8Array(distances.length * 2);
  const scale = maxDistance > 0 ? 255 / maxDistance : 0;
  for (let index = 0; index < distances.length; index += 1) {
    data[index * 2] = Math.round((distances[index] ?? 0) * scale);
    data[index * 2 + 1] = landMask[index] ? 255 : 0;
  }
  return data;
}

function imageToCoastTexture(image: HTMLImageElement): THREE.DataTexture {
  const width = Math.min(1024, image.naturalWidth || image.width);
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

  const texture = new THREE.DataTexture(data, width, height, THREE.RGFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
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
