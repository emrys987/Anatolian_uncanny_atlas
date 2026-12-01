export function readRegionLayerIds(image: CanvasImageSource & { width: number; height: number }): Uint8Array {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not read the terrain region layer.');
  context.drawImage(image, 0, 0, image.width, image.height);
  const rgba = context.getImageData(0, 0, image.width, image.height).data;
  const ids = new Uint8Array(image.width * image.height);
  for (let index = 0; index < ids.length; index += 1) ids[index] = rgba[index * 4] ?? 0;
  return ids;
}

export function getRegionLayerIdAtUv(ids: Uint8Array, width: number, height: number, u: number, v: number): number {
  if (ids.length !== width * height) throw new Error('Region ID dimensions do not match its pixel array.');
  const pixelX = Math.max(0, Math.min(width - 1, Math.floor(Math.max(0, Math.min(1, u)) * width)));
  const pixelY = Math.max(0, Math.min(height - 1, Math.floor((1 - Math.max(0, Math.min(1, v))) * height)));
  return ids[pixelY * width + pixelX] ?? 0;
}
