import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCloudShadowMaterial, createLandBorderFogMaterial, createWaterMaterial } from '../src/components/AtlasMap';
import { CLOUD_SHADOW_LAYER_Z, LAND_BORDER_FOG_LAYER_Z, SEA_PLANE_Z } from '../src/map/mapAmbience';
import { RELIEF_MAX } from '../src/map/terrain-height';
import { TERRAIN_SKIRT_FLOOR } from '../src/map/buildTurkeyGeometry';

describe('terrain atmosphere layers', () => {
  it('puts the sea between the terrain skirt and the land surface', () => {
    expect(TERRAIN_SKIRT_FLOOR).toBe(-0.45);
    expect(SEA_PLANE_Z).toBe(-0.3);
    expect(SEA_PLANE_Z).toBeGreaterThan(TERRAIN_SKIRT_FLOOR);
    expect(SEA_PLANE_Z).toBeLessThan(0);
  });

  it('keeps fog and cloud planes above the maximum relief and disables depth clipping', () => {
    expect(LAND_BORDER_FOG_LAYER_Z).toBeGreaterThan(RELIEF_MAX + 0.3);
    expect(CLOUD_SHADOW_LAYER_Z).toBeGreaterThan(RELIEF_MAX + 0.3);
    const fog = createLandBorderFogMaterial();
    const cloud = createCloudShadowMaterial();
    expect(fog.material.depthTest).toBe(false);
    expect(cloud.depthTest).toBe(false);
    [fog.material, fog.mask, fog.regionalMask, fog.fallbackCoastTexture, cloud].forEach((resource) => resource.dispose());
  });

  it('uses one north-up UV transform and draws a petroleum shelf from signed coast distance', () => {
    const coast = new THREE.DataTexture(new Uint8Array([255, 0, 128, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    const water = createWaterMaterial(coast);
    const fog = createLandBorderFogMaterial();
    expect(water.fragmentShader).not.toMatch(/coastUv\.y\s*=\s*1\.0\s*-\s*coastUv\.y/u);
    expect(fog.material.fragmentShader).not.toMatch(/coastUv\.y\s*=\s*1\.0\s*-\s*coastUv\.y/u);
    expect(water.fragmentShader).toContain('offshoreDistance');
    expect(water.fragmentShader).toContain('bathymetry');
    expect(water.uniforms.uShelf?.value).toBeInstanceOf(THREE.Color);
    [coast, water, fog.material, fog.mask, fog.regionalMask, fog.fallbackCoastTexture].forEach((resource) => resource.dispose());
  });
});
