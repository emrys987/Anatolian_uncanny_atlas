import { describe, expect, it } from 'vitest';
import {
  HEIGHT_GAMMA,
  RELIEF_MAX,
  decodeHeight16,
  heightAtGeo,
  heightAtUv,
  terrainGrid,
  unpackHeight16,
} from '../src/map/terrain-height';

describe('single-source terrain height', () => {
  it('decodes packed high/low bytes without losing 16-bit precision', () => {
    expect(decodeHeight16(0, 0)).toBe(0);
    expect(decodeHeight16(0x12, 0x34)).toBeCloseTo(0x1234 / 65535);
    expect(decodeHeight16(255, 255)).toBe(1);
    expect([...unpackHeight16(new Uint8Array([0, 0, 0x80, 0, 255, 255]))]).toEqual([0, 32768, 65535]);
  });

  it('uses the fixed gamma curve and relief ceiling', () => {
    expect(HEIGHT_GAMMA).toBe(1.6);
    expect(RELIEF_MAX).toBe(0.62);
    expect(RELIEF_MAX).toBeLessThanOrEqual(terrainGrid.plane.width * 0.04);
    expect(heightAtUv(new Uint16Array([0]), 1, 1, 0.5, 0.5)).toBe(0);
    expect(heightAtUv(new Uint16Array([32768]), 1, 1, 0.5, 0.5)).toBeCloseTo((32768 / 65535) ** 1.6 * 0.62);
    expect(heightAtUv(new Uint16Array([65535]), 1, 1, 0.5, 0.5)).toBe(0.62);
  });

  it('maps geographic raster pixels into the same north-up UV convention', () => {
    const samples = new Uint16Array([0, 65535, 32768, 0]);
    const geoToPixel = (latitude: number, longitude: number): [number, number] => [longitude, latitude];
    const byGeo = heightAtGeo(samples, 2, 2, 0.5, 0.5, geoToPixel);

    expect(byGeo).toBe(heightAtUv(samples, 2, 2, 0.25, 0.75));
  });
});
