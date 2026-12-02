import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { createGeoBounds, rasterizeGeometryMask } from '../scripts/geo-bounds.mjs';
import { createFallbackElevations, normalizeElevations, normalizeSrtmElevations, sampleBilinear } from '../scripts/heightmap-core.mjs';
import { ALBEDO_TEXTURE_WIDTH, buildHeightmap, createAlbedoGrid, createPackedHeightRgba, downsampleHeightSamples, HEIGHT_TEXTURE_WIDTH, sampleDemSources } from '../scripts/build-heightmap.mjs';
import regionalGeo from '../src/data/geo/regions.geo.json';
import { buildBiomePixels, BIOME_PALETTES } from '../scripts/build-biome-map.mjs';

describe('terrain heightmap alignment', () => {
  it('provides a 2730x1152 albedo target aligned to the map projection', () => {
    const colorGrid = createAlbedoGrid();
    const heightGrid = createGeoBounds(turkeyGeo);
    expect(colorGrid.width).toBe(ALBEDO_TEXTURE_WIDTH);
    expect(colorGrid.width).toBe(2730);
    expect(colorGrid.height).toBe(1152);
    expect(colorGrid.plane.width).toBeCloseTo(heightGrid.plane.width, 6);
    expect(colorGrid.plane.height).toBeCloseTo(heightGrid.plane.height, 6);
    expect(colorGrid.plane.centerX).toBeCloseTo(heightGrid.plane.centerX, 6);
    expect(colorGrid.plane.centerY).toBeCloseTo(heightGrid.plane.centerY, 6);
  });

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
  it('box-filters decoded 16-bit samples into the 1024-wide terrain texture', () => {
    const samples = Uint16Array.from([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30]);
    expect(HEIGHT_TEXTURE_WIDTH).toBe(1024);
    expect([...downsampleHeightSamples(samples, 4, 4, 2, 2)]).toEqual([5, 9, 21, 25]);
  });

  it('bilinearly samples raster values and forces masked sea to zero', () => {
    expect(sampleBilinear(new Uint8Array([0, 64, 128, 255]), 2, 2, 0.5, 0.5)).toBeCloseTo(111.75);
    expect([...normalizeElevations(new Float32Array([0, 50, 100]), new Uint8Array([0, 255, 255]))]).toEqual([0, 0, 65535]);
  });

  it('min-max normalizes below-sea-level and above-sea-level land values', () => {
    expect([...normalizeElevations(new Float32Array([-100, 0, 100, 500]), new Uint8Array([255, 255, 255, 0]))]).toEqual([0, 32768, 65535, 0]);
  });

  it('maps real SRTM meters to a fixed 0–5200m range instead of stretching each tile to its own maximum', () => {
    const elevations = new Float32Array([-100, 0, 1300, 2600, 5200, 6000, Number.NaN]);
    const landMask = new Uint8Array([255, 255, 255, 255, 255, 255, 255]);

    expect([...normalizeSrtmElevations(elevations, landMask)]).toEqual([0, 0, 16384, 32768, 65535, 65535, 0]);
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
      return sampleBilinear(fallback, grid.width, grid.height, x, y) / 65535;
    };
    const [seaX, seaY] = grid.geoToPixel(36.1, 26.4);

    expect(sampleGeo(39.2, 41.8)).toBeGreaterThan(sampleGeo(38.8, 33.2));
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
    expect([...result.values]).toEqual([1260, 1386, 2647]);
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
  it('writes packed RG 16-bit height and aligned companion textures', async () => {
    const outputDirectory = await mkdtemp(resolve(tmpdir(), 'atlas-heightmap-'));
    try {
      const result = await buildHeightmap({ root: process.cwd(), outputDir: outputDirectory, forceFallback: true, colorWidth: 256 });
      const heightBytes = readFileSync(resolve(outputDirectory, 'turkey-heightmap.png'));
      const height16Bytes = readFileSync(resolve(outputDirectory, 'turkey-heightmap-16bit.png'));
      const packedBytes = readFileSync(resolve(outputDirectory, 'turkey-height-rg.png'));
      const colorBytes = readFileSync(resolve(outputDirectory, 'turkey-color.png'));
      const maskBytes = readFileSync(resolve(outputDirectory, 'turkey-silhouette.png'));
      const biomeBytes = readFileSync(resolve(outputDirectory, 'turkey-biomes.png'));
      const regionLayerBytes = readFileSync(resolve(outputDirectory, 'turkey-region-layer.png'));
      const heightmap = PNG.sync.read(heightBytes);
      const highPrecisionHeightmap = PNG.sync.read(height16Bytes);
      const packedHeightmap = PNG.sync.read(packedBytes);
      const color = PNG.sync.read(colorBytes);
      const silhouette = PNG.sync.read(maskBytes);
      const biomes = PNG.sync.read(biomeBytes);
      const regionLayer = PNG.sync.read(regionLayerBytes);

      expect(heightBytes[24]).toBe(8);
      expect(heightBytes[25]).toBe(0);
      expect(height16Bytes[24]).toBe(16);
      expect(height16Bytes[25]).toBe(0);
      expect([heightmap.width, heightmap.height]).toEqual([1024, 432]);
      expect([result.heightGrid.width, result.heightGrid.height]).toEqual([1024, 432]);
      expect([color.width, color.height]).toEqual([256, 108]);
      expect(result.colorReport.turquoiseArtifactRatio).toBeLessThan(0.003);
      expect([silhouette.width, silhouette.height]).toEqual([result.grid.width, result.grid.height]);
      expect([highPrecisionHeightmap.width, highPrecisionHeightmap.height]).toEqual([heightmap.width, heightmap.height]);
      expect([packedHeightmap.width, packedHeightmap.height]).toEqual([heightmap.width, heightmap.height]);
      expect(packedHeightmap.data).toHaveLength(packedHeightmap.width * packedHeightmap.height * 4);
      expect(createPackedHeightRgba(new Uint16Array([0, 0x1234, 65535]))).toEqual(new Uint8Array([0, 0, 0, 255, 0x12, 0x34, 0, 255, 255, 255, 0, 255]));
      expect([biomes.width, biomes.height]).toEqual([result.grid.width, result.grid.height]);
      expect([regionLayer.width, regionLayer.height]).toEqual([result.grid.width, result.grid.height]);
      expect(biomes.data).toHaveLength(biomes.width * biomes.height * 4);
      expect(regionLayer.data).toHaveLength(regionLayer.width * regionLayer.height * 4);
      const [cityX, cityY] = result.grid.geoToPixel(39.933, 32.86);
      const [seaX, seaY] = result.grid.geoToPixel(36.1, 26.4);
      expect(biomes.data[(Math.round(cityY) * biomes.width + Math.round(cityX)) * 4 + 3]).toBeGreaterThan(0);
      expect(biomes.data[(Math.round(seaY) * biomes.width + Math.round(seaX)) * 4 + 3]).toBe(0);
      expect(heightmap.data).toHaveLength(heightmap.width * heightmap.height * 4);
      expect([...result.samples].some((sample) => sample % 257 !== 0)).toBe(true);
      const packedFirst = ((packedHeightmap.data[0] ?? 0) << 8) | (packedHeightmap.data[1] ?? 0);
      expect(packedFirst).toBe(highPrecisionHeightmap.data[0]);
      expect(result.source).toBe('procedural fallback');
    } finally {
      await rm(outputDirectory, { recursive: true, force: true });
    }
  }, 30_000);

  it('removes the retired normal map and always writes packed 16-bit output', async () => {
    const outputDirectory = await mkdtemp(resolve(tmpdir(), 'atlas-heightmap-cleanup-'));
    try {
      const oldOptionalFiles = ['turkey-normal.png'];
      await Promise.all(oldOptionalFiles.map((name) => writeFile(resolve(outputDirectory, name), 'old asset')));
      await buildHeightmap({ root: process.cwd(), outputDir: outputDirectory, forceFallback: true, colorWidth: 256 });

      for (const name of oldOptionalFiles) expect(() => readFileSync(resolve(outputDirectory, name))).toThrow();
      expect(() => readFileSync(resolve(outputDirectory, 'turkey-heightmap-16bit.png'))).not.toThrow();
      expect(() => readFileSync(resolve(outputDirectory, 'turkey-height-rg.png'))).not.toThrow();
    } finally {
      await rm(outputDirectory, { recursive: true, force: true });
    }
  });
});
