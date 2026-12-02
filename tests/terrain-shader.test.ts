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
    const reliefLighting = { value: 0.22 };
    const focusProgress = { value: 0 };
    const material = createTerrainShaderMaterial(color, height, biome, region, coast, 0.4, reliefLighting, focusProgress);

    expect(material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(material.uniforms.uHeight?.value).toBe(height);
    expect(material.uniforms.uRegionLayer?.value).toBe(region);
    expect(material.uniforms.uCoast?.value).toBe(coast);
    expect(material.uniforms.uReliefLighting).toBe(reliefLighting);
    expect(material.uniforms.uFocusProgress).toBe(focusProgress);
    expect(material.uniforms.uToneContrast?.value).toBe(1);
    expect(material.uniforms.uToneLift?.value).toBe(0);
    expect(material.uniforms.uHeightGamma?.value).toBe(1.75);
    expect(material.uniforms.uReliefMax?.value).toBe(0.6);
    expect(material.uniforms.uActiveRegion?.value).toBe(0);
    expect(material.uniforms.uHoverRegion?.value).toBe(0);
    expect(material.uniforms.uNeighborBrightness?.value).toBe(1);
    expect(material.vertexShader).toContain('decodeHeight16');
    expect(material.vertexShader).toContain('vTerrainNormal');
    expect(material.vertexShader).toContain('vec2 normalStep = vec2(3.0) / uHeightSize');
    expect(material.vertexShader).toContain('aSkirtNormal');
    expect(material.fragmentShader).toContain('uRegionLayer');
    expect(material.fragmentShader).toContain('uCoast');
    expect(material.fragmentShader).toContain('fwidth(boundaryDistance)');
    expect(material.fragmentShader).toContain('fwidth(riverDistance)');
    expect(material.fragmentShader).toContain('fwidth(coastDistance)');
    expect(material.fragmentShader).toContain('uActiveRegion');
    expect(material.fragmentShader).toContain('uHoverRegion');
    expect(material.fragmentShader).toContain('uNeighborBrightness');
    expect(material.fragmentShader).not.toContain('biome.rgb');
    expect(material.fragmentShader).not.toContain('activeMask * 0.12');
    expect(material.fragmentShader).not.toContain('focusedEdge');
    expect(material.fragmentShader).toContain('max(0.62, 0.66 + diffuse * 0.34)');
    expect(material.fragmentShader).toContain('vec3(-0.25, 0.35, 0.90)');
    expect(material.fragmentShader).toContain('clamp(uReliefLighting, 0.0, 1.0)');
    expect(material.fragmentShader).toContain('uGlobalFogStrength * uFocusProgress');
    expect(material.fragmentShader).not.toContain('u3D');
    expect(material.fragmentShader).toContain('uToneContrast');
    expect(material.fragmentShader).toContain('uToneLift');
    expect(material.fragmentShader).not.toContain('albedo * 1.12');
    expect(material.vertexShader).toContain('attribute float aSkirtFace');
    expect(material.vertexShader).toContain('vSkirtFace = aSkirtFace');
    expect(material.fragmentShader).toContain('if (vSkirtFace > 0.5)');
    const skirtBranchStart = material.fragmentShader.indexOf('if (vSkirtFace > 0.5)');
    const terrainBranchStart = material.fragmentShader.indexOf('} else {', skirtBranchStart);
    const skirtBranch = material.fragmentShader.slice(skirtBranchStart, terrainBranchStart);
    expect(skirtBranch).toContain('vec3(0.007, 0.014, 0.013)');
    expect(skirtBranch).not.toContain('texture2D');
    expect(skirtBranch).not.toContain('litRelief');
    expect(skirtBranch).not.toContain('coastLine');
    expect(material.fragmentShader).not.toContain('normalMap');
    material.dispose();
  });
});
