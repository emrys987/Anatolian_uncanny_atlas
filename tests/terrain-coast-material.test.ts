import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createDisplacementMaterial } from '../src/map/TerrainFromTextures';

function texture(): THREE.DataTexture {
  return new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
}

describe('terrain coastline material', () => {
  it('uses the country mesh as its only coastline clip instead of raster alpha testing', () => {
    const color = texture();
    const height = texture();
    const silhouette = texture();
    const biome = texture();
    const coast = texture();
    const { material } = createDisplacementMaterial(color, height, silhouette, biome, 0.4, coast);

    expect(material.alphaMap).toBeNull();
    expect(material.alphaTest).toBe(0);
    material.dispose();
  });
});
