import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createChamferDistanceField, createCoastDistanceTexture, createCoastTextureData, createSignedCoastDistanceField, getTerrainCoastFade } from '../src/map/coast-distance';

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

  it('signs coast distance so land is positive and sea is negative', () => {
    const land = new Uint8Array(9);
    land[4] = 255;

    const distances = createSignedCoastDistanceField(land, 3, 3);

    expect(distances[4]).toBeGreaterThan(0);
    expect(distances[1]).toBeLessThan(0);
    expect(distances[1]).toBeCloseTo(-distances[4]);
  });

  it('fades terrain displacement over a full mesh edge from the shore', () => {
    expect(getTerrainCoastFade(-1)).toBe(0);
    expect(getTerrainCoastFade(0)).toBe(0);
    expect(getTerrainCoastFade(1)).toBeCloseTo(0.074);
    expect(getTerrainCoastFade(3)).toBeCloseTo(0.5);
    expect(getTerrainCoastFade(6)).toBe(1);
    expect(getTerrainCoastFade(20)).toBe(1);
  });

  it('packs normalized fog distance, land coverage and signed coast distance into RGBA channels', () => {
    const land = new Uint8Array(9);
    land[4] = 1;

    const textureData = createCoastTextureData(land, 3, 3);

    expect(textureData).toHaveLength(36);
    expect(textureData[4 * 4]).toBe(0);
    expect(textureData[4 * 4 + 1]).toBe(255);
    expect(textureData[0 * 4 + 1]).toBe(0);
    expect(textureData[0 * 4]).toBe(255);
    expect(textureData[4 * 4 + 2]).toBeGreaterThan(128);
    expect(textureData[0 * 4 + 2]).toBeLessThan(128);
  });

  it('orients the signed-distance texture like the north-up terrain textures', () => {
    const texture = createCoastDistanceTexture(new Uint8Array(4 * 4 * 4), 4, 4);

    expect(texture.flipY).toBe(true);
    expect(texture.format).toBe(THREE.RGBAFormat);
    expect(texture.generateMipmaps).toBe(false);
    texture.dispose();
  });
});
