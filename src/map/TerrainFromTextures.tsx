import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { TerrainHeightSampler } from './terrain-sampler';
import { adjustHeightmapForRegionalRelief, createTerrainHeightSampler, readHeightmapPixels, TERRAIN_HEIGHT, terrainGrid } from './terrain-sampler';
import { MAX_RELIEF_SCALE, MIN_RELIEF_SCALE, TERRAIN_HEIGHT_EXPONENT } from './terrain-relief';
import { createTexturedTerrainGeometry } from './buildTurkeyGeometry';
import { getFogAnimationTime } from './mapAmbience';
import { COAST_DISTANCE_RANGE_PIXELS, COAST_TERRAIN_FEATHER_PIXELS } from './coast-distance';

interface TerrainFromTexturesProps {
  revealProgress: MutableRefObject<number>;
  reliefScale: MutableRefObject<number>;
  globalFogStrength: number;
  reducedMotion: boolean;
  onHeightSamplerReady: (sampler: TerrainHeightSampler | null) => void;
  coastDistanceTexture: THREE.Texture | null;
}

interface DisplacementUniforms {
  uBiome?: { value: THREE.Texture };
  uCoastDistance?: { value: THREE.Texture };
  uScale?: { value: number };
  uReliefScale?: { value: number };
  uGlobalFogStrength?: { value: number };
  uGlobalFogTime?: { value: number };
}

interface DisplacementShader {
  uniforms: DisplacementUniforms;
  vertexShader: string;
  fragmentShader: string;
}

const texturePaths = [
  '/terrain/turkey-color.png',
  '/terrain/turkey-heightmap.png',
  '/terrain/turkey-silhouette.png',
  '/terrain/turkey-biomes.png',
] as const;

export function createDisplacementMaterial(colorTexture: THREE.Texture, heightTexture: THREE.Texture, silhouetteTexture: THREE.Texture, biomeTexture: THREE.Texture, globalFogStrength: number, coastDistanceTexture: THREE.Texture | null) {
  const shaderRef: { current: DisplacementShader | null } = { current: null };
  const heightImage = heightTexture.image as { width: number; height: number };
  const material = new THREE.MeshStandardMaterial({
    map: colorTexture,
    roughness: 0.94,
    metalness: 0.015,
    side: THREE.FrontSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uHeight'] = { value: heightTexture };
    shader.uniforms['uCoastDistance'] = { value: coastDistanceTexture ?? silhouetteTexture };
    shader.uniforms['uCoastDistanceRangePixels'] = { value: COAST_DISTANCE_RANGE_PIXELS };
    shader.uniforms['uCoastFeatherPixels'] = { value: COAST_TERRAIN_FEATHER_PIXELS };
    shader.uniforms['uBiome'] = { value: biomeTexture };
    shader.uniforms['uScale'] = { value: 1 };
    shader.uniforms['uReliefScale'] = { value: MIN_RELIEF_SCALE };
    shader.uniforms['uHeightExponent'] = { value: TERRAIN_HEIGHT_EXPONENT };
    shader.uniforms['uGlobalFogStrength'] = { value: globalFogStrength };
    shader.uniforms['uGlobalFogTime'] = { value: 0 };
    shader.uniforms['uGlobalFogColor'] = { value: new THREE.Color('#899191') };
    shader.uniforms['uTerrainHeight'] = { value: TERRAIN_HEIGHT };
    shader.uniforms['uHeightTexel'] = { value: new THREE.Vector2(1 / heightImage.width, 1 / heightImage.height) };
    shader.uniforms['uPlaneSize'] = { value: new THREE.Vector2(terrainGrid.plane.width, terrainGrid.plane.height) };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uHeight;\nuniform sampler2D uCoastDistance;\nuniform float uCoastDistanceRangePixels;\nuniform float uCoastFeatherPixels;\nuniform float uScale;\nuniform float uReliefScale;\nuniform float uHeightExponent;\nuniform float uTerrainHeight;\nuniform vec2 uHeightTexel;\nuniform vec2 uPlaneSize;\n' +
        'float sampleTerrainElevation(vec2 sampleUv){float rawHeight=pow(max(texture2D(uHeight,sampleUv).r,0.0),uHeightExponent);float signedCoastPixels=(texture2D(uCoastDistance,sampleUv).b*2.0-1.0)*uCoastDistanceRangePixels;float coastFade=smoothstep(0.0,uCoastFeatherPixels,signedCoastPixels);return rawHeight*coastFade;}',
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' +
        'float centerHeight = sampleTerrainElevation(uv);\n' +
        'float leftHeight = sampleTerrainElevation(uv - vec2(uHeightTexel.x, 0.0));\n' +
        'float rightHeight = sampleTerrainElevation(uv + vec2(uHeightTexel.x, 0.0));\n' +
        'float downHeight = sampleTerrainElevation(uv - vec2(0.0, uHeightTexel.y));\n' +
        'float upHeight = sampleTerrainElevation(uv + vec2(0.0, uHeightTexel.y));\n' +
        'float reliefAmount = uScale * uReliefScale;\n' +
        'float heightDx = ((rightHeight - leftHeight) * uTerrainHeight * reliefAmount) / (2.0 * uHeightTexel.x * uPlaneSize.x);\n' +
        'float heightDy = ((upHeight - downHeight) * uTerrainHeight * reliefAmount) / (2.0 * uHeightTexel.y * uPlaneSize.y);\n' +
        'transformed.z += centerHeight * reliefAmount * uTerrainHeight;\n' +
        'transformedNormal = normalize(normalMatrix * normalize(vec3(-heightDx, -heightDy, 1.0)));',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uBiome;\nuniform float uGlobalFogStrength;\nuniform float uGlobalFogTime;\nuniform vec3 uGlobalFogColor;\n' +
        'float terrainFogHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n' +
        'float terrainFogNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(terrainFogHash(i),terrainFogHash(i+vec2(1.0,0.0)),f.x),mix(terrainFogHash(i+vec2(0.0,1.0)),terrainFogHash(i+vec2(1.0)),f.x),f.y);}',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n' +
        'vec4 biomeTint = texture2D(uBiome, vMapUv);\n' +
        'diffuseColor.rgb *= mix(vec3(1.0), biomeTint.rgb, biomeTint.a);\n' +
        'vec2 broadFogUv=vMapUv*vec2(9.0,7.0)+vec2(uGlobalFogTime*0.042,-uGlobalFogTime*0.031);\n' +
        'vec2 fineFogUv=vMapUv*vec2(24.0,19.0)+vec2(-uGlobalFogTime*0.084,uGlobalFogTime*0.061)+vec2(7.3,-2.8);\n' +
        'float fogVariation=clamp(0.55+terrainFogNoise(broadFogUv)*0.28+terrainFogNoise(fineFogUv)*0.30,0.0,1.12);\n' +
        'diffuseColor.rgb=mix(diffuseColor.rgb,uGlobalFogColor,clamp(uGlobalFogStrength*fogVariation,0.0,0.76));',
    );
    shaderRef.current = shader;
  };
  material.customProgramCacheKey = () => 'atlas-terrain-displacement-v7-signed-coast-dem';
  return { material, shaderRef };
}

export function TerrainFromTextures({ revealProgress, reliefScale, globalFogStrength, reducedMotion, onHeightSamplerReady, coastDistanceTexture }: TerrainFromTexturesProps) {
  const textures = useLoader(THREE.TextureLoader, [...texturePaths]);
  const colorTexture = textures[0]!;
  const heightTexture = textures[1]!;
  const silhouetteTexture = textures[2]!;
  const biomeTexture = textures[3]!;
  const heightPixels = useMemo(() => {
    const image = heightTexture.image as CanvasImageSource & { width: number; height: number };
    return readHeightmapPixels(image);
  }, [heightTexture]);
  const adjustedHeightSamples = useMemo(
    () => adjustHeightmapForRegionalRelief(heightPixels.samples, heightPixels.width, heightPixels.height),
    [heightPixels],
  );
  const adjustedHeightTexture = useMemo(() => {
    const texture = new THREE.DataTexture(adjustedHeightSamples, heightPixels.width, heightPixels.height, THREE.RedFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
  }, [adjustedHeightSamples, heightPixels.height, heightPixels.width]);
  const heightSampler = useMemo(
    () => createTerrainHeightSampler(adjustedHeightSamples, heightPixels.width, heightPixels.height),
    [adjustedHeightSamples, heightPixels.height, heightPixels.width],
  );
  const plane = terrainGrid.plane;
  const geometry = useMemo(() => {
    const nextGeometry = createTexturedTerrainGeometry();
    nextGeometry.computeBoundingSphere();
    if (nextGeometry.boundingSphere) nextGeometry.boundingSphere.radius += TERRAIN_HEIGHT * MAX_RELIEF_SCALE;
    return nextGeometry;
  }, []);
  const { material, shaderRef } = useMemo(
    () => createDisplacementMaterial(colorTexture, adjustedHeightTexture, silhouetteTexture, biomeTexture, globalFogStrength, coastDistanceTexture),
    [adjustedHeightTexture, biomeTexture, coastDistanceTexture, colorTexture, globalFogStrength, silhouetteTexture],
  );

  useEffect(() => () => adjustedHeightTexture.dispose(), [adjustedHeightTexture]);

  useEffect(() => {
    const coastUniform = shaderRef.current?.uniforms.uCoastDistance;
    if (coastUniform) coastUniform.value = coastDistanceTexture ?? silhouetteTexture;
  }, [coastDistanceTexture, shaderRef, silhouetteTexture]);

  useEffect(() => {
    colorTexture.colorSpace = THREE.SRGBColorSpace;
    colorTexture.wrapS = THREE.ClampToEdgeWrapping;
    colorTexture.wrapT = THREE.ClampToEdgeWrapping;
    heightTexture.colorSpace = THREE.NoColorSpace;
    heightTexture.minFilter = THREE.LinearFilter;
    heightTexture.magFilter = THREE.LinearFilter;
    heightTexture.wrapS = THREE.ClampToEdgeWrapping;
    heightTexture.wrapT = THREE.ClampToEdgeWrapping;
    silhouetteTexture.colorSpace = THREE.NoColorSpace;
    silhouetteTexture.minFilter = THREE.LinearFilter;
    silhouetteTexture.magFilter = THREE.LinearFilter;
    silhouetteTexture.wrapS = THREE.ClampToEdgeWrapping;
    silhouetteTexture.wrapT = THREE.ClampToEdgeWrapping;
    biomeTexture.colorSpace = THREE.NoColorSpace;
    biomeTexture.minFilter = THREE.LinearFilter;
    biomeTexture.magFilter = THREE.LinearFilter;
    biomeTexture.wrapS = THREE.ClampToEdgeWrapping;
    biomeTexture.wrapT = THREE.ClampToEdgeWrapping;
    colorTexture.needsUpdate = true;
    heightTexture.needsUpdate = true;
    silhouetteTexture.needsUpdate = true;
    biomeTexture.needsUpdate = true;
  }, [biomeTexture, colorTexture, heightTexture, silhouetteTexture]);

  useEffect(() => {
    onHeightSamplerReady(heightSampler);
    return () => onHeightSamplerReady(null);
  }, [heightSampler, onHeightSamplerReady]);

  useEffect(() => {
    let active = true;
    let loadedTexture: THREE.Texture | null = null;
    void fetch('/terrain/turkey-normal.png', { method: 'HEAD' })
      .then((response) => response.ok ? new THREE.TextureLoader().loadAsync('/terrain/turkey-normal.png') : null)
      .then((texture) => {
        if (!texture) return;
        if (!active) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.NoColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        loadedTexture = texture;
        material.normalMap = texture;
        material.normalScale.set(1.35, 1.35);
        material.needsUpdate = true;
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (loadedTexture) loadedTexture.dispose();
      if (material.normalMap === loadedTexture) {
        material.normalMap = null;
        material.needsUpdate = true;
      }
    };
  }, [material]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame((state) => {
    const uniforms = shaderRef.current?.uniforms;
    if (uniforms?.uScale) uniforms.uScale.value = revealProgress.current;
    if (uniforms?.uReliefScale) uniforms.uReliefScale.value = reliefScale.current;
    if (uniforms?.uGlobalFogStrength) uniforms.uGlobalFogStrength.value = globalFogStrength;
    if (uniforms?.uGlobalFogTime) uniforms.uGlobalFogTime.value = getFogAnimationTime(state.clock.elapsedTime, reducedMotion);
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[plane.centerX, plane.centerY, 0]}
      receiveShadow
      castShadow
      dispose={null}
    />
  );
}
