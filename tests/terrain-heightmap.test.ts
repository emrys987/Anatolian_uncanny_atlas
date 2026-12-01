import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { createGeoBounds, rasterizeGeometryMask } from '../scripts/geo-bounds.mjs';
import { createFallbackElevations, normalizeElevations, normalizeSrtmElevations, sampleBilinear } from '../scripts/heightmap-core.mjs';
import { buildHeightmap, sampleDemSources } from '../scripts/build-heightmap.mjs';
import regionalGeo from '../src/data/geo/regions.geo.json';
import { buildBiomePixels, BIOME_PALETTES } from '../scripts/build-biome-map.mjs';

describe('terrain heightmap alignment', () => {
  it('uses the application projection and shares the silhouette pixel dimensions', () => {
    const grid = createGeoBounds(turkeyGeo);
    const silhouette = readFileSync(resolve(process.cwd(), 'assets/turkey-silhouette-on-black.png'));
    const silhouetteWidth = silhouette.readUInt32BE(16);
    const silhouetteHeight = silhouette.readUInt32BE(20);

    expect(grid.width).toBe(silhouetteWidth);
    expect(grid.height).toBe(silhouetteHeight);

    const [pixelX, pixelY] = grid.geoToPixel(39.9, 32.8);
    const [latitude, longitude] = grid.pixelToGeo(pixelX, pixelY);
    expect(latitude).toBeCloseTo(39.9, 8);
    expect(longitude).toBeCloseTo(32.8, 8);
  });

  it('rasterizes land inside and leaves sea outside the country silhouette', () => {
    const grid = createGeoBounds(turkeyGeo);
    const mask = rasterizeGeometryMask(turkeyGeo, grid);
    const pointValue = (latitude: number, longitude: number) => {
      const [x, y] = grid.geoToPixel(latitude, longitude);
      return mask[Math.round(y) * grid.width + Math.round(x)] ?? 0;
    };

    expect(pointValue(39.9, 32.8)).toBeGreaterThan(0);
    expect(pointValue(36.1, 26.4)).toBe(0);
  });
});

describe('height sampling and fallback', () => {
  it('bilinearly samples grayscale values and forces masked sea to zero', () => {
    expect(sampleBilinear(new Uint8Array([0, 64, 128, 255]), 2, 2, 0.5, 0.5)).toBeCloseTo(111.75);
    expect([...normalizeElevations(new Float32Array([0, 50, 100]), new Uint8Array([0, 255, 255]))]).toEqual([0, 0, 255]);
  });

  it('min-max normalizes below-sea-level and above-sea-level land values', () => {
    expect([...normalizeElevations(new Float32Array([-100, 0, 100, 500]), new Uint8Array([255, 255, 255, 0]))]).toEqual([0, 128, 255, 0]);
  });

  it('maps real SRTM meters to a fixed 0–5200m range instead of stretching each tile to its own maximum', () => {
    const elevations = new Float32Array([-100, 0, 1300, 2600, 5200, 6000, Number.NaN]);
    const landMask = new Uint8Array([255, 255, 255, 255, 255, 255, 255]);

    expect([...normalizeSrtmElevations(elevations, landMask)]).toEqual([0, 0, 64, 128, 255, 255, 0]);
  });

  it('paints all seven regional biome palettes on the shared Turkey raster and leaves sea transparent', () => {
    const grid = createGeoBounds(turkeyGeo, 256);
    const rgba = buildBiomePixels(regionalGeo, turkeyGeo, grid);
    expect(rgba).toHaveLength(grid.width * grid.height * 4);
    for (const [red, green, blue] of Object.values(BIOME_PALETTES)) {
      let count = 0;
      for (let offset = 0; offset < rgba.length; offset += 4) {
        if (rgba[offset] === red && rgba[offset + 1] === green && rgba[offset + 2] === blue && rgba[offset + 3] > 0) count += 1;
      }
      expect(count).toBeGreaterThan(0);
    }
    const [seaX, seaY] = grid.geoToPixel(36.1, 26.4);
    expect(rgba[(Math.round(seaY) * grid.width + Math.round(seaX)) * 4 + 3]).toBe(0);
  });

  it('keeps the deterministic fallback approximate, with highlands and the Tuz basin shaped as expected', () => {
    const grid = createGeoBounds(turkeyGeo);
    const landMask = rasterizeGeometryMask(turkeyGeo, grid);
    const fallback = createFallbackElevations(grid.width, grid.height, grid.pixelToGeo, landMask);
    const sampleGeo = (latitude: number, longitude: number) => {
      const [x, y] = grid.geoToPixel(latitude, longitude);
      return sampleBilinear(fallback, grid.width, grid.height, x, y) / 255;
    };
    const [seaX, seaY] = grid.geoToPixel(36.1, 26.4);

    expect(sampleGeo(39.7, 44.3)).toBeGreaterThan(sampleGeo(38.8, 33.2));
    expect(fallback[Math.round(seaY) * grid.width + Math.round(seaX)]).toBe(0);
  });

  it('mosaics adjacent DEM rasters with first-source priority at overlaps', async () => {
    const source = (originX: number, values: number[]) => ({
      width: 2,
      height: 2,
      values: new Float32Array(values),
      noData: null,
      originX,
      originY: 40.5,
      pixelWidth: 1,
      pixelHeight: -1,
      crs: 'EPSG:4326',
    });
    const grid = {
      width: 3,
      height: 1,
      pixelToGeo: (x: number) => [40.5, 30.5 + (x - 0.5)],
    };
    const result = await sampleDemSources([
      source(30.5, [100, 110, 100, 110]),
      source(31.5, [200, 210, 200, 210]),
    ], grid, new Uint8Array([255, 255, 255]));

    expect(result.coverageRatio).toBe(1);
    expect([...result.values]).toEqual([5, 5, 10]);
  });

  it('rejects a DEM that leaves more than one tenth of one percent of land uncovered', async () => {
    const source = {
      width: 2,
      height: 2,
      values: new Float32Array([100, 200, 100, 200]),
      noData: null,
      originX: 30.5,
      originY: 40.5,
      pixelWidth: 1,
      pixelHeight: -1,
      crs: 'EPSG:4326',
    };
    const grid = {
      width: 3,
      height: 1,
      pixelToGeo: (x: number) => [40.5, 30.5 + (x - 0.5)],
    };
    await expect(sampleDemSources([source], grid, new Uint8Array([255, 255, 255]))).rejects.toThrow(/99\.9%/u);
  });
});

describe('heightmap asset build', () => {
  it('writes 8-bit grayscale output and matching color and silhouette textures', async () => {
    const outputDirectory = await mkdtemp(resolve(tmpdir(), 'atlas-heightmap-'));
    try {
      const result = await buildHeightmap({ root: process.cwd(), outputDir: outputDirectory, include16Bit: true, includeNormal: true, forceFallback: true });
      const heightBytes = readFileSync(resolve(outputDirectory, 'turkey-heightmap.png'));
      const height16Bytes = readFileSync(resolve(outputDirectory, 'turkey-heightmap-16bit.png'));
      const colorBytes = readFileSync(resolve(outputDirectory, 'turkey-color.png'));
      const maskBytes = readFileSync(resolve(outputDirectory, 'turkey-silhouette.png'));
      const normalBytes = readFileSync(resolve(outputDirectory, 'turkey-normal.png'));
      const biomeBytes = readFileSync(resolve(outputDirectory, 'turkey-biomes.png'));
      const heightmap = PNG.sync.read(heightBytes);
      const highPrecisionHeightmap = PNG.sync.read(height16Bytes);
      const color = PNG.sync.read(colorBytes);
      const silhouette = PNG.sync.read(maskBytes);
      const normal = PNG.sync.read(normalBytes);
      const biomes = PNG.sync.read(biomeBytes);

      expect(heightBytes[24]).toBe(8);
      expect(heightBytes[25]).toBe(0);
      expect(height16Bytes[24]).toBe(16);
      expect(height16Bytes[25]).toBe(0);
      expect([heightmap.width, heightmap.height]).toEqual([result.grid.width, result.grid.height]);
      expect([color.width, color.height]).toEqual([heightmap.width, heightmap.height]);
      expect([silhouette.width, silhouette.height]).toEqual([heightmap.width, heightmap.height]);
      expect([highPrecisionHeightmap.width, highPrecisionHeightmap.height]).toEqual([heightmap.width, heightmap.height]);
      expect([normal.width, normal.height]).toEqual([heightmap.width, heightmap.height]);
      expect([biomes.width, biomes.height]).toEqual([heightmap.width, heightmap.height]);
      expect(biomes.data).toHaveLength(biomes.width * biomes.height * 4);
      const [cityX, cityY] = result.grid.geoToPixel(39.933, 32.86);
      const [seaX, seaY] = result.grid.geoToPixel(36.1, 26.4);
      expect(biomes.data[(Math.round(cityY) * biomes.width + Math.round(cityX)) * 4 + 3]).toBeGreaterThan(0);
      expect(biomes.data[(Math.round(seaY) * biomes.width + Math.round(seaX)) * 4 + 3]).toBe(0);
      expect(heightmap.data).toHaveLength(heightmap.width * heightmap.height * 4);
      expect(result.source).toBe('procedural fallback');
    } finally {
      await rm(outputDirectory, { recursive: true, force: true });
    }
  }, 30_000);

  it('removes optional outputs left by a previous build when flags are disabled', async () => {
    const outputDirectory = await mkdtemp(resolve(tmpdir(), 'atlas-heightmap-cleanup-'));
    try {
      const oldOptionalFiles = ['turkey-heightmap-16bit.png', 'turkey-normal.png'];
      await Promise.all(oldOptionalFiles.map((name) => writeFile(resolve(outputDirectory, name), 'old asset')));
      await buildHeightmap({ root: process.cwd(), outputDir: outputDirectory, forceFallback: true });

      for (const name of oldOptionalFiles) expect(() => readFileSync(resolve(outputDirectory, name))).toThrow();
    } finally {
      await rm(outputDirectory, { recursive: true, force: true });
    }
  });
});
