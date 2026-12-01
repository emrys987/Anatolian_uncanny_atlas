import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTerrainShaderMaterial } from '../src/map/TerrainFromTextures';

function texture(): THREE.DataTexture {
  return new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
}

describe('terrain shader material', () => {
  it('uses a custom terrain shader with explicit normals and no normal map', () => {
    const color = texture();
    const height = new THREE.DataTexture(new Uint8Array(8), 2, 2, THREE.RGFormat, THREE.UnsignedByteType);
    const biome = texture();
    const silhouette = texture();
    const uniform = { value: 0.5 };
    const material = createTerrainShaderMaterial(color, height, biome, silhouette, 0.4, uniform);

    expect(material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(material.type).toBe('ShaderMaterial');
    expect(material.uniforms.uHeight?.value).toBe(height);
    expect(material.uniforms.uSilhouette?.value).toBe(silhouette);
    expect(material.uniforms.u3D).toBe(uniform);
    expect(material.uniforms.uHeightGamma?.value).toBe(1.6);
    expect(material.uniforms.uReliefMax?.value).toBe(0.62);
    expect(material.uniforms.uCoastDistance).toBeUndefined();
    expect(material.vertexShader).toContain('decodeHeight16');
    expect(material.vertexShader).toContain('vTerrainNormal');
    expect(material.vertexShader).toContain('aSkirtNormal');
    expect(material.vertexShader).toContain('uSkirtFloor');
    expect(material.fragmentShader).not.toContain('normalMap');
    expect(material.fragmentShader).toContain('discard');
    material.dispose();
  });
});
