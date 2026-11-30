import { describe, expect, it } from 'vitest';
import { createChamferDistanceField, createCoastTextureData } from '../src/map/coast-distance';

describe('createChamferDistanceField', () => {
  it('uses the 3/4 chamfer weights around land pixels', () => {
    const land = new Uint8Array(25);
    land[12] = 1;

    const distances = createChamferDistanceField(land, 5, 5);

    expect(distances[12]).toBe(0);
    expect(distances[11]).toBe(3);
    expect(distances[6]).toBe(4);
  });

  it('normalizes distance values while keeping the coast at zero', () => {
    const land = new Uint8Array(9);
    land[4] = 1;

    const distances = createChamferDistanceField(land, 3, 3);

    expect(distances[4]).toBe(0);
    expect(Math.max(...distances)).toBe(4);
  });

  it('packs normalized coast distance and land coverage into RG texture channels', () => {
    const land = new Uint8Array(9);
    land[4] = 1;

    const textureData = createCoastTextureData(land, 3, 3);

    expect(textureData).toHaveLength(18);
    expect(textureData[4 * 2]).toBe(0);
    expect(textureData[4 * 2 + 1]).toBe(255);
    expect(textureData[0 * 2 + 1]).toBe(0);
    expect(textureData[0 * 2]).toBe(255);
  });
});
