import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { createGeoBounds, rasterizeGeometryMask } from '../scripts/geo-bounds.mjs';
import { isPaintedLandColor } from '../scripts/build-heightmap.mjs';
import { detectPaintedLandBounds } from '../scripts/build-heightmap.mjs';

function maskBounds(mask: Uint8Array, width: number, height: number) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if ((mask[y * width + x] ?? 0) === 0) continue;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { left, top, right, bottom };
}

describe('painted map alignment', () => {
  it('registers the painted land bounds to the silhouette and keeps inland references on land', () => {
    const image = PNG.sync.read(readFileSync('public/terrain/turkey-color.png'));
    const grid = createGeoBounds(turkeyGeo, image.width);
    const mapFeature = turkeyGeo.features[0]!;
    const mapGeometry = mapFeature.geometry;
    const mainlandGeometry = mapGeometry.type === 'MultiPolygon'
      ? { ...mapGeometry, coordinates: mapGeometry.coordinates.slice(0, 2) }
      : mapGeometry;
    const mainlandMask = rasterizeGeometryMask({ type: 'FeatureCollection', features: [{ ...mapFeature, geometry: mainlandGeometry }] }, grid);
    const countryMask = rasterizeGeometryMask(turkeyGeo, grid);
    const source = PNG.sync.read(readFileSync('assets/turkey-color-source.png'));
    const sourceLandBounds = detectPaintedLandBounds(source.data, source.width, source.height);
    const paintedBounds = detectPaintedLandBounds(image.data, image.width, image.height);
    const silhouetteBounds = maskBounds(mainlandMask, grid.width, grid.height);

    expect(sourceLandBounds.right, 'dark edge band is excluded from source land bounds').toBeLessThan(source.width - 8);
    for (const edge of ['left', 'top', 'right', 'bottom'] as const) {
      expect(Math.abs(paintedBounds[edge] - silhouetteBounds[edge]), `${edge} bbox registration`).toBeLessThanOrEqual(3);
    }

    const references = [
      ['Ankara', 39.933, 32.86], ['Konya', 37.874, 32.493],
      ['Kayseri', 38.72, 35.482], ['Şanlıurfa', 37.167, 38.793],
    ] as const;
    for (const [name, latitude, longitude] of references) {
      const [x, y] = grid.geoToPixel(latitude, longitude);
      const index = Math.round(y) * grid.width + Math.round(x);
      expect(countryMask[index], `${name} country mask`).toBeGreaterThan(0);
      let landVotes = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const pixel = ((Math.round(y) + dy) * image.width + Math.round(x) + dx) * 4;
        if (isPaintedLandColor(image.data[pixel] ?? 0, image.data[pixel + 1] ?? 0, image.data[pixel + 2] ?? 0)) landVotes += 1;
      }
      expect(landVotes, `${name} painted land`).toBeGreaterThanOrEqual(5);
    }
  });
});
