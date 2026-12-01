import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTerrainShaderMaterial } from '../src/map/TerrainFromTextures';

function texture(): THREE.DataTexture {
  return new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
}

describe('terrain shader material', () => {
  it('uses the region and coast atlases for screen-fixed lines and hover highlights', () => {
    const color = texture();
    const height = new THREE.DataTexture(new Uint8Array(8), 2, 2, THREE.RGFormat, THREE.UnsignedByteType);
    const biome = texture();
    const region = texture();
    const coast = texture();
    const uniform = { value: 0.5 };
    const material = createTerrainShaderMaterial(color, height, biome, region, coast, 0.4, uniform);

    expect(material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(material.uniforms.uHeight?.value).toBe(height);
    expect(material.uniforms.uRegionLayer?.value).toBe(region);
    expect(material.uniforms.uCoast?.value).toBe(coast);
    expect(material.uniforms.u3D).toBe(uniform);
    expect(material.uniforms.uHeightGamma?.value).toBe(1.6);
    expect(material.uniforms.uReliefMax?.value).toBe(0.62);
    expect(material.uniforms.uActiveRegion?.value).toBe(0);
    expect(material.uniforms.uHoverRegion?.value).toBe(0);
    expect(material.vertexShader).toContain('decodeHeight16');
    expect(material.vertexShader).toContain('vTerrainNormal');
    expect(material.vertexShader).toContain('aSkirtNormal');
    expect(material.fragmentShader).toContain('uRegionLayer');
    expect(material.fragmentShader).toContain('uCoast');
    expect(material.fragmentShader).toContain('fwidth(boundaryDistance)');
    expect(material.fragmentShader).toContain('fwidth(riverDistance)');
    expect(material.fragmentShader).toContain('fwidth(coastDistance)');
    expect(material.fragmentShader).toContain('uActiveRegion');
    expect(material.fragmentShader).toContain('uHoverRegion');
    expect(material.fragmentShader).toContain('vec3 gold = vec3(0.79, 0.70, 0.51)');
    expect(material.fragmentShader).not.toContain('normalMap');
    material.dispose();
  });
});
