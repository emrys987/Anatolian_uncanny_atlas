import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createAmbientOcclusion,
  createNormalPixels,
  createRegionHeightSamples,
  packRegionHeightRgba,
  padAndClampBounds,
  sampleHgtBicubicAtGeo,
  selectRegionTextureWidth,
} from '../scripts/region-detail-core.mjs';
import { buildRegionDetailAssets } from '../scripts/build-region-detail.mjs';
import { verifyRegionAssets } from '../scripts/verify-region-assets.mjs';

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(resolve(tmpdir(), 'region-detail-assets-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('region detail asset core', () => {
  it('selects texture width from the projected region width and falls back under the vertex budget', () => {
    expect(selectRegionTextureWidth(699)).toBe(2048);
    expect(selectRegionTextureWidth(700)).toBe(2560);
    expect(selectRegionTextureWidth(900)).toBe(2560);
    expect(selectRegionTextureWidth(901)).toBe(3072);
    expect(selectRegionTextureWidth(901, true)).toBe(2048);
  });

  it('pads a region bbox by eight percent and clamps it to the country bbox', () => {
    expect(padAndClampBounds(
      { minLat: 30, maxLat: 45, minLng: 25, maxLng: 45 },
      { minLat: 32, maxLat: 43, minLng: 26, maxLng: 45 },
    )).toEqual({ minLat: 32, maxLat: 43, minLng: 26, maxLng: 45 });
  });

  it('bicubically samples a planar HGT surface at the requested geographic pixel', () => {
    const tileSize = 5;
    const tile = Buffer.alloc(tileSize * tileSize * 2);
    for (let y = 0; y < tileSize; y += 1) {
      for (let x = 0; x < tileSize; x += 1) tile.writeInt16BE(2 * x + 3 * y, (y * tileSize + x) * 2);
    }
    const latitude = 41 - 1.5 / (tileSize - 1);
    const longitude = 29 + 2.5 / (tileSize - 1);

    expect(sampleHgtBicubicAtGeo(tile, latitude, longitude, 40, 29, tileSize)).toBeCloseTo(9.5, 6);
  });

  it('normalizes land with percentile clipping and leaves masked pixels at zero', () => {
    const result = createRegionHeightSamples(
      Float32Array.from([0, 10, 20, 30, 40, Number.NaN]),
      Uint8Array.from([255, 255, 255, 255, 255, 0]),
      6,
      1,
    );

    expect(result.minMeters).toBeCloseTo(0.8, 1);
    expect(result.maxMeters).toBeCloseTo(39.2, 1);
    expect(result.samples[0]).toBe(0);
    expect(result.samples[4]).toBe(65535);
    expect(result.samples[5]).toBe(0);
  });

  it('creates finite upward normals and bounded AO while keeping outside pixels transparent', () => {
    const width = 5;
    const height = 5;
    const heights = new Uint16Array(width * height).fill(32768);
    const mask = new Uint8Array(width * height).fill(255);
    mask[0] = 0;

    const normal = createNormalPixels(heights, width, height, 10, 10, 1);
    const ao = createAmbientOcclusion(heights, width, height, mask, { directions: 8, maxSteps: 4, blurRadius: 0 });

    expect([...normal.slice((2 * width + 2) * 4, (2 * width + 2) * 4 + 3)]).toEqual([128, 128, 255]);
    expect([...ao].every((value, index) => index % 4 !== 3 || value === (mask[Math.floor(index / 4)] === 0 ? 0 : 255))).toBe(true);
    for (let index = 0; index < ao.length; index += 4) {
      if (mask[index / 4] === 0) continue;
      expect(ao[index]).toBeGreaterThanOrEqual(140);
      expect(ao[index]).toBeLessThanOrEqual(255);
    }
  });

  it('packs 16-bit height in RG channels and uses a north-up normal convention', () => {
    expect([...packRegionHeightRgba(Uint16Array.from([0x1234]))]).toEqual([0x12, 0x34, 0, 255]);
    const width = 3;
    const height = 3;
    const northHigh = new Uint16Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) northHigh[y * width + x] = (height - y) * 1000;
    }
    const normal = createNormalPixels(northHigh, width, height, 10, 10, 1);
    expect(normal[(1 * width + 1) * 4 + 1]).toBeLessThan(128);
  });
});

describe('region detail asset build and manifest verification', () => {
  it('writes one region as PNG layers with a verifiable checksum and budget report', async () => {
    const root = process.cwd();
    const outputDirectory = await createTemporaryDirectory();
    const result = await buildRegionDetailAssets({
      root,
      outputDir: outputDirectory,
      regionIds: ['ege'],
      widthOverride: 32,
      aoWidth: 16,
      riverWidth: 32,
      elevationAt: async () => 100,
      contactSheetPath: resolve(outputDirectory, 'contact-sheet.png'),
      budgetReportPath: resolve(outputDirectory, 'BUDGET.md'),
    });
    const verified = await verifyRegionAssets({
      manifestPath: resolve(outputDirectory, 'region-detail-manifest.json'),
      assetsRoot: outputDirectory,
      expectedRegionIds: ['ege'],
    });
    const albedo = PNG.sync.read(await readFile(resolve(outputDirectory, 'ege/albedo.png')));
    const heightmap = PNG.sync.read(await readFile(resolve(outputDirectory, 'ege/height.png')));
    const mask = PNG.sync.read(await readFile(resolve(outputDirectory, 'ege/mask.png')));

    expect(result.manifest.version).toBe(1);
    expect(result.manifest.regions.ege.checksum).toMatch(/^[a-f0-9]{64}$/u);
    expect(result.manifest.regions.ege.albedoFidelity.meanDeltaE).toBeLessThan(4);
    expect(result.manifest.regions.ege.albedoFidelity.p90DeltaE).toBeLessThan(8);
    expect(result.manifest.regions.ege.resolution.textureWidth).toBe(32);
    expect(verified.regions).toEqual(['ege']);
    expect(verified.gpuTargetMetByRegion.ege).toBe(true);
    expect(verified.totalBytes).toBeGreaterThan(0);
    expect([albedo.width, albedo.height]).toEqual([heightmap.width, heightmap.height]);
    expect([mask.width, mask.height]).toEqual([heightmap.width, heightmap.height]);
    expect(await readFile(resolve(outputDirectory, 'contact-sheet.png'))).toBeTruthy();
    expect(await readFile(resolve(outputDirectory, 'BUDGET.md'), 'utf8')).toContain('ege');

    const withoutRiver = structuredClone(result.manifest);
    const entryWithoutRiver = withoutRiver.regions.ege;
    delete entryWithoutRiver.textures.rivers;
    delete entryWithoutRiver.riverTextureSize;
    const checksum = createHash('sha256');
    let bytesWithoutRiver = 0;
    for (const file of ['albedo.png', 'height.png', 'normal.png', 'ao.png', 'mask.png']) {
      const data = await readFile(resolve(outputDirectory, 'ege', file));
      bytesWithoutRiver += data.length;
      checksum.update(file);
      checksum.update('\0');
      checksum.update(data);
    }
    entryWithoutRiver.bytes = bytesWithoutRiver;
    entryWithoutRiver.checksum = checksum.digest('hex');
    await rm(resolve(outputDirectory, 'ege/rivers.png'));
    const withoutRiverPath = resolve(outputDirectory, 'region-detail-manifest-no-rivers.json');
    await writeFile(withoutRiverPath, `${JSON.stringify(withoutRiver, null, 2)}\n`);
    const verifiedWithoutRiver = await verifyRegionAssets({
      manifestPath: withoutRiverPath,
      assetsRoot: outputDirectory,
      expectedRegionIds: ['ege'],
    });
    expect(verifiedWithoutRiver.regions).toEqual(['ege']);
  }, 30_000);
});
