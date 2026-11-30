import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeArrayBuffer } from 'geotiff';
import { readDemSource, sampleRasterAtGeo } from '../scripts/dem-reader.mjs';
import proj4 from 'proj4';

let fixtureDirectory: string;

afterEach(async () => {
  if (fixtureDirectory) await rm(fixtureDirectory, { recursive: true, force: true });
  fixtureDirectory = '';
});

async function createFixtureDirectory() {
  fixtureDirectory = await mkdtemp(join(tmpdir(), 'atlas-dem-'));
  return fixtureDirectory;
}

describe('DEM source readers', () => {
  it('reads north-up GeoTIFF samples and their EPSG:4326 transform', async () => {
    const directory = await createFixtureDirectory();
    const values = new Uint8Array([10, 20, 30, 40]);
    const tiff = writeArrayBuffer(values, {
      width: 2,
      height: 2,
      BitsPerSample: [8],
      SampleFormat: [1],
      GeographicTypeGeoKey: 4326,
      GTRasterTypeGeoKey: 1,
      ModelPixelScale: [1, 1, 0],
      ModelTiepoint: [0, 0, 0, 30, 40, 0],
      GDAL_NODATA: '-9999',
    });
    const path = join(directory, 'tiny.tif');
    await writeFile(path, Buffer.from(tiff));

    const raster = await readDemSource(path);
    expect(raster.width).toBe(2);
    expect(raster.height).toBe(2);
    expect(sampleRasterAtGeo(raster, 30.5, 39.5)).toBeCloseTo(10);
  });

  it('reprojects EPSG:4326 locations into projected GeoTIFF coordinates', async () => {
    const directory = await createFixtureDirectory();
    const path = join(directory, 'projected.tif');
    const [centerX, centerY] = proj4('EPSG:4326', 'EPSG:32636', [32.8, 39.9]);
    const tiff = writeArrayBuffer(new Uint16Array([1234, 2000, 3000, 4000]), {
      width: 2,
      height: 2,
      BitsPerSample: [16],
      SampleFormat: [1],
      ProjectedCSTypeGeoKey: 32636,
      GTRasterTypeGeoKey: 1,
      ModelPixelScale: [1000, 1000, 0],
      ModelTiepoint: [0, 0, 0, centerX - 500, centerY + 500, 0],
      GDAL_NODATA: '-9999',
    });
    await writeFile(path, Buffer.from(tiff));

    const raster = await readDemSource(path);
    expect(raster.crs).toBe('EPSG:32636');
    expect(sampleRasterAtGeo(raster, 32.8, 39.9)).toBeCloseTo(1234);
  });

  it('reads SRTM HGT tiles as big-endian signed samples', async () => {
    const directory = await createFixtureDirectory();
    const path = join(directory, 'N39E043.hgt');
    const hgt = Buffer.alloc(8);
    [0, 100, 200, 300].forEach((value, index) => hgt.writeInt16BE(value, index * 2));
    await writeFile(path, hgt);

    const raster = await readDemSource(path);
    expect([raster.width, raster.height]).toEqual([2, 2]);
    expect(sampleRasterAtGeo(raster, 43, 40)).toBe(0);
    expect(sampleRasterAtGeo(raster, 43.5, 39.5)).toBeCloseTo(150);
  });

  it('reads ASCII grid cell centers and NoData values', async () => {
    const directory = await createFixtureDirectory();
    const path = join(directory, 'tiny.asc');
    await writeFile(path, 'ncols 2\nnrows 2\nxllcorner 30\nyllcorner 38\ncellsize 1\nNODATA_value -9999\n10 20\n30 -9999\n');

    const raster = await readDemSource(path);
    expect(sampleRasterAtGeo(raster, 30.5, 39.5)).toBe(10);
    expect(Number.isNaN(sampleRasterAtGeo(raster, 31.5, 38.5))).toBe(true);
  });

  it('reads single-band little-endian BIL/HDR files', async () => {
    const directory = await createFixtureDirectory();
    const path = join(directory, 'tiny.bil');
    await writeFile(join(directory, 'tiny.hdr'), 'NCOLS 2\nNROWS 2\nNBANDS 1\nNBITS 16\nPIXELTYPE SIGNEDINT\nBYTEORDER I\nULXMAP 30.5\nULYMAP 39.5\nXDIM 1\nYDIM 1\nNODATA -9999\n');
    const bil = Buffer.alloc(8);
    [100, 200, 300, 400].forEach((value, index) => bil.writeInt16LE(value, index * 2));
    await writeFile(path, bil);

    const raster = await readDemSource(path);
    expect(sampleRasterAtGeo(raster, 30.5, 39.5)).toBe(100);
    expect(sampleRasterAtGeo(raster, 31.5, 38.5)).toBe(400);
  });
});
