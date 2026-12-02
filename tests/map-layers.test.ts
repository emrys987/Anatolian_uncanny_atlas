import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import regionalGeo from '../src/data/geo/regions.geo.json';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { createGeoBounds } from '../scripts/geo-bounds.mjs';
import { createRegionLayerPixels, getRegionLayerIdAtGeo } from '../scripts/build-region-layer.mjs';
import riverPaths from '../src/map/river-paths.json';
import { getRegionLayerIdAtUv } from '../src/map/region-layer';

describe('terrain region layer', () => {
  it('reads north-up region IDs from mesh UVs', () => {
    expect(getRegionLayerIdAtUv(new Uint8Array([1, 2, 3, 4]), 2, 2, 0.25, 0.75)).toBe(1);
    expect(getRegionLayerIdAtUv(new Uint8Array([1, 2, 3, 4]), 2, 2, 0.25, 0.25)).toBe(3);
  });

  it('rasterizes region IDs, internal boundaries, river distances, and land coverage into one RGBA layer', () => {
    const grid = createGeoBounds(turkeyGeo, 512);
    const layer = createRegionLayerPixels(regionalGeo, turkeyGeo, grid, riverPaths);
    const sample = (latitude: number, longitude: number) => getRegionLayerIdAtGeo(layer, grid, latitude, longitude);

    expect(layer).toHaveLength(grid.width * grid.height * 4);
    expect(sample(39.933, 32.86)).toBe(4);
    expect(sample(38.5, 43.0)).toBe(6);
    expect(sample(36.1, 26.4)).toBe(0);

    const boundaryDistances: number[] = [];
    const riverDistances: number[] = [];
    let seaLandCoverage = 0;
    for (let offset = 0; offset < layer.length; offset += 4) {
      if ((layer[offset + 3] ?? 0) === 0) seaLandCoverage += 1;
      if ((layer[offset + 1] ?? 255) < 24) boundaryDistances.push(layer[offset + 1] ?? 255);
      if ((layer[offset + 2] ?? 255) < 24) riverDistances.push(layer[offset + 2] ?? 255);
    }
    expect(boundaryDistances.length).toBeGreaterThan(100);
    expect(riverDistances.length).toBeGreaterThan(20);
    expect(seaLandCoverage).toBeGreaterThan(0);
  });

  it('stores distance fields that the shader can convert to fixed screen-pixel strokes', async () => {
    const { createTerrainShaderMaterial } = await import('../src/map/TerrainFromTextures');
    const color = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
    const height = new THREE.DataTexture(new Uint8Array(8), 2, 2, THREE.RGFormat, THREE.UnsignedByteType);
    const biome = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
    const region = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
    const coast = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
    const reliefLighting = { value: 1 };
    const focusProgress = { value: 1 };
    const material = createTerrainShaderMaterial(color, height, biome, region, coast, 0.3, reliefLighting, focusProgress);

    expect(material.uniforms.uRegionLayer?.value).toBe(region);
    expect(material.uniforms.uCoast?.value).toBe(coast);
    expect(material.uniforms.uActiveRegion).toBeDefined();
    expect(material.uniforms.uHoverRegion).toBeDefined();
    expect(material.fragmentShader).toContain('fwidth(boundaryDistance)');
    expect(material.fragmentShader).toContain('fwidth(riverDistance)');
    expect(material.fragmentShader).toContain('uActiveRegion');
    expect(material.fragmentShader).toContain('uHoverRegion');
    [color, height, biome, region, coast, material].forEach((resource) => resource.dispose());
  });
});
