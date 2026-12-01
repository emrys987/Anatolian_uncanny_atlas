import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { describe, expect, it } from 'vitest';
import { writeArrayBuffer } from 'geotiff';
import { createGeoBounds } from '../scripts/geo-bounds.mjs';
import { readDemSource } from '../scripts/dem-reader.mjs';
import { createSrtmGeoTiffMetadata, getSrtmTileName, sampleHgtAtGeo } from '../scripts/srtm-dem.mjs';

function makeHgt(values: number[]): Buffer {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => buffer.writeInt16BE(value, index * 2));
  return buffer;
}

describe('SRTM tile addressing and sampling', () => {
  it('uses the southwest integer degree for north/east and south/west tile names', () => {
    expect(getSrtmTileName(39.25, 43.7)).toBe('N39E043');
    expect(getSrtmTileName(-1.2, -71.5)).toBe('S02W072');
  });

  it('samples HGT rows from north to south and interpolates between posts', () => {
    const tile = makeHgt([0, 10, 20, 30, 40, 50, 60, 70, 80]);

    expect(sampleHgtAtGeo(tile, 39.5, 43.5, 39, 43, 3)).toBe(40);
    expect(sampleHgtAtGeo(tile, 39.75, 43.25, 39, 43, 3)).toBe(20);
  });

  it('returns no elevation when all four surrounding HGT posts are voids', () => {
    const tile = makeHgt([-32768, -32768, -32768, -32768]);

    expect(sampleHgtAtGeo(tile, 39.5, 43.5, 39, 43, 2)).toBe(Number.NaN);
  });

  it('writes a georeferenced float DEM that the existing reader samples without a half-pixel shift', async () => {
    const grid = {
      width: 2,
      height: 2,
      pixelToGeo: (x: number, y: number): [number, number] => [42 - y, 25 + x],
    };
    const directory = await mkdtemp(resolve(tmpdir(), 'srtm-geotiff-test-'));
    const path = resolve(directory, 'tile.tif');
    try {
      const metadata = createSrtmGeoTiffMetadata(grid);
      await writeFile(path, Buffer.from(writeArrayBuffer(new Float32Array([100, 200, 300, 400]), metadata)));
      const source = await readDemSource(path);

      expect(source.crs).toBe('EPSG:4326');
      expect(source.originX).toBeCloseTo(25.5);
      expect(source.originY).toBeCloseTo(41.5);
      expect(source.pixelWidth).toBeCloseTo(1);
      expect(source.pixelHeight).toBeCloseTo(-1);
      expect(source.values[0]).toBe(100);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('bundles the real Turkey SRTM raster with its highest point at Ağrı Dağı', async () => {
    const source = await readDemSource(resolve(process.cwd(), 'assets/dem/turkey-srtm-source.tif'));
    const grid = createGeoBounds(turkeyGeo);
    let maximum = Number.NEGATIVE_INFINITY;
    let maximumIndex = -1;
    for (let index = 0; index < source.values.length; index += 1) {
      if ((source.values[index] ?? Number.NEGATIVE_INFINITY) > maximum) {
        maximum = source.values[index] ?? Number.NEGATIVE_INFINITY;
        maximumIndex = index;
      }
    }
    const [latitude, longitude] = grid.pixelToGeo(maximumIndex % source.width + 0.5, Math.floor(maximumIndex / source.width) + 0.5);

    expect([source.width, source.height]).toEqual([2048, 864]);
    expect(maximum).toBeGreaterThan(5000);
    expect(latitude).toBeCloseTo(39.702, 2);
    expect(longitude).toBeCloseTo(44.297, 2);
  });
});
