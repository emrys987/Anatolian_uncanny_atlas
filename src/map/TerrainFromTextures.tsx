import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { RegionId } from '../types/folklore';
import { regions } from '../data/regions';
import type { TerrainHeightSampler } from './terrain-height';
import { HEIGHT_GAMMA, measureHeightShaderParity, RELIEF_MAX } from './terrain-height';
import { createTerrainHeightSampler, readHeightmapPixels, terrainGrid } from './terrain-sampler';
import { getRegionLayerIdAtUv, readRegionLayerIds } from './region-layer';
import { createTexturedTerrainGeometry, TERRAIN_SKIRT_FLOOR } from './buildTurkeyGeometry';
import { getFogAnimationTime } from './mapAmbience';

interface TerrainFromTexturesProps {
  globalFogStrength: number;
  reducedMotion: boolean;
  onHeightSamplerReady: (sampler: TerrainHeightSampler | null) => void;
  onSelectRegion: (region: RegionId) => void;
  onHoverRegion: (region: string | null) => void;
  activeRegion: RegionId | null;
  hoveredRegion: string | null;
  coastTexture: THREE.DataTexture | null;
  u3D: { value: number };
  debugHeightParity?: boolean;
  onHeightParityMeasured?: (error: number) => void;
}

const texturePaths = [
  '/terrain/turkey-color.png',
  '/terrain/turkey-height-rg.png',
  '/terrain/turkey-biomes.png',
  '/terrain/turkey-region-layer.png',
] as const;

const terrainVertexShader = `
  uniform sampler2D uHeight;
  uniform vec2 uHeightSize;
  uniform vec2 uPlaneSize;
  uniform float uReliefMax;
  uniform float uHeightGamma;
  uniform float uSkirtFloor;
  attribute float aSkirt;
  attribute vec3 aSkirtNormal;
  varying vec2 vTerrainUv;
  varying vec3 vTerrainNormal;

  float decodeHeight16(vec2 packed) {
    float highByte = floor(packed.r * 255.0 + 0.5);
    float lowByte = floor(packed.g * 255.0 + 0.5);
    return (highByte * 256.0 + lowByte) / 65535.0;
  }

  float rawHeightAtUv(vec2 uv) {
    return decodeHeight16(texture2D(uHeight, clamp(uv, 0.0, 1.0)).rg);
  }

  float heightAtUv(vec2 uv) {
    return pow(clamp(rawHeightAtUv(uv), 0.0, 1.0), uHeightGamma) * uReliefMax;
  }

  void main() {
    vec2 normalStep = vec2(2.0) / uHeightSize;
    float centerHeight = heightAtUv(uv);
    float westHeight = heightAtUv(uv - vec2(normalStep.x, 0.0));
    float eastHeight = heightAtUv(uv + vec2(normalStep.x, 0.0));
    float southHeight = heightAtUv(uv - vec2(0.0, normalStep.y));
    float northHeight = heightAtUv(uv + vec2(0.0, normalStep.y));
    float slopeX = (eastHeight - westHeight) / (2.0 * normalStep.x * uPlaneSize.x);
    float slopeY = (northHeight - southHeight) / (2.0 * normalStep.y * uPlaneSize.y);

    vec3 displaced = position;
    displaced.z = mix(centerHeight, uSkirtFloor, aSkirt);
    vTerrainUv = uv;
    vec3 terrainNormal = normalize(vec3(-slopeX, -slopeY, 1.0));
    vTerrainNormal = normalize(mix(terrainNormal, normalize(aSkirtNormal), aSkirt));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const terrainFragmentShader = `
  uniform sampler2D uColorMap;
  uniform sampler2D uBiome;
  uniform sampler2D uRegionLayer;
  uniform sampler2D uCoast;
  uniform float uRegionDistanceRange;
  uniform float uCoastDistanceRange;
  uniform float uActiveRegion;
  uniform float uHoverRegion;
  uniform float u3D;
  uniform float uGlobalFogStrength;
  uniform float uGlobalFogTime;
  uniform vec3 uGlobalFogColor;
  varying vec2 vTerrainUv;
  varying vec3 vTerrainNormal;

  float fogHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fogNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fogHash(i), fogHash(i + vec2(1.0, 0.0)), f.x), mix(fogHash(i + vec2(0.0, 1.0)), fogHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec4 regionLayer = texture2D(uRegionLayer, vTerrainUv);
    if (regionLayer.a < 0.5) discard;
    vec3 albedo = texture2D(uColorMap, vTerrainUv).rgb;
    vec4 biome = texture2D(uBiome, vTerrainUv);
    albedo = mix(albedo, biome.rgb, biome.a * 0.10);

    float regionId = floor(regionLayer.r * 255.0 + 0.5);
    float boundaryDistance = regionLayer.g * uRegionDistanceRange;
    float riverDistance = regionLayer.b * uRegionDistanceRange;
    float boundaryAa = max(fwidth(boundaryDistance), 0.0001);
    float riverAa = max(fwidth(riverDistance), 0.0001);
    float boundaryWidth = boundaryAa * 1.05;
    float riverWidth = riverAa * 0.85;
    float boundaryLine = 1.0 - smoothstep(max(0.0, boundaryWidth - boundaryAa), boundaryWidth + boundaryAa, boundaryDistance);
    float riverLine = 1.0 - smoothstep(max(0.0, riverWidth - riverAa), riverWidth + riverAa, riverDistance);

    vec4 coast = texture2D(uCoast, vTerrainUv);
    float coastDistance = abs((coast.b * 2.0 - 1.0) * uCoastDistanceRange);
    float coastAa = max(fwidth(coastDistance), 0.0001);
    float coastWidth = coastAa * 1.15;
    float coastLine = 1.0 - smoothstep(max(0.0, coastWidth - coastAa), coastWidth + coastAa, coastDistance);

    float activeMask = uActiveRegion > 0.5 ? 1.0 - step(0.5, abs(regionId - uActiveRegion)) : 0.0;
    float hovered = uHoverRegion > 0.5 ? 1.0 - step(0.5, abs(regionId - uHoverRegion)) : 0.0;
    float focusedEdge = max(activeMask, hovered) * (1.0 - smoothstep(boundaryWidth + boundaryAa, boundaryWidth * 4.0 + boundaryAa, boundaryDistance));
    vec3 gold = vec3(0.79, 0.70, 0.51);
    vec3 riverColor = vec3(0.39, 0.52, 0.49);
    vec3 coastColor = vec3(0.79, 0.70, 0.51);
    albedo = mix(albedo, gold, clamp(activeMask * 0.12 + hovered * 0.09 + focusedEdge * 0.1, 0.0, 0.24));
    albedo = mix(albedo, riverColor, riverLine * 0.46);
    albedo = mix(albedo, gold, boundaryLine * mix(0.38, 0.66, max(activeMask, hovered)));
    albedo = mix(albedo, coastColor, coastLine * 0.76);

    vec3 normal = normalize(vTerrainNormal);
    vec3 keyDirection = normalize(vec3(-0.38, 0.52, 0.76));
    float diffuse = max(dot(normal, keyDirection), 0.0);
    float litRelief = max(0.45, 0.55 + diffuse * 0.45);
    albedo *= mix(1.0, litRelief, clamp(u3D, 0.0, 1.0));

    vec2 broadUv = vTerrainUv * vec2(9.0, 7.0) + vec2(uGlobalFogTime * 0.042, -uGlobalFogTime * 0.031);
    vec2 detailUv = vTerrainUv * vec2(24.0, 19.0) + vec2(-uGlobalFogTime * 0.084, uGlobalFogTime * 0.061) + vec2(7.3, -2.8);
    float fogVariation = clamp(0.55 + fogNoise(broadUv) * 0.28 + fogNoise(detailUv) * 0.30, 0.0, 1.0);
    albedo = mix(albedo, uGlobalFogColor, clamp(uGlobalFogStrength * u3D * fogVariation, 0.0, 0.45));

    gl_FragColor = vec4(albedo, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTerrainShaderMaterial(
  colorTexture: THREE.Texture,
  heightTexture: THREE.DataTexture,
  biomeTexture: THREE.Texture,
  regionLayerTexture: THREE.Texture,
  coastTexture: THREE.DataTexture,
  globalFogStrength: number,
  u3D: { value: number },
): THREE.ShaderMaterial {
  const image = heightTexture.image as { width: number; height: number };
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorMap: { value: colorTexture },
      uHeight: { value: heightTexture },
      uBiome: { value: biomeTexture },
      uRegionLayer: { value: regionLayerTexture },
      uCoast: { value: coastTexture },
      uHeightSize: { value: new THREE.Vector2(image.width, image.height) },
      uPlaneSize: { value: new THREE.Vector2(terrainGrid.plane.width, terrainGrid.plane.height) },
      uReliefMax: { value: RELIEF_MAX },
      uHeightGamma: { value: HEIGHT_GAMMA },
      uSkirtFloor: { value: TERRAIN_SKIRT_FLOOR },
      uRegionDistanceRange: { value: 16 },
      uCoastDistanceRange: { value: 8 },
      uActiveRegion: { value: 0 },
      uHoverRegion: { value: 0 },
      u3D,
      uGlobalFogStrength: { value: globalFogStrength },
      uGlobalFogTime: { value: 0 },
      uGlobalFogColor: { value: new THREE.Color('#7d8a6a') },
    },
    vertexShader: terrainVertexShader,
    fragmentShader: terrainFragmentShader,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    transparent: false,
    toneMapped: true,
  });
}

export function TerrainFromTextures({ globalFogStrength, reducedMotion, onHeightSamplerReady, onSelectRegion, onHoverRegion, activeRegion, hoveredRegion, coastTexture, u3D, debugHeightParity = false, onHeightParityMeasured }: TerrainFromTexturesProps) {
  const { gl } = useThree();
  const textures = useLoader(THREE.TextureLoader, [...texturePaths]);
  const colorTexture = textures[0]!;
  const packedHeightTexture = textures[1]!;
  const biomeTexture = textures[2]!;
  const regionLayerTexture = textures[3]!;
  const regionImage = regionLayerTexture.image as CanvasImageSource & { width: number; height: number };
  const regionIds = useMemo(() => readRegionLayerIds(regionImage), [regionImage]);
  const coastFallbackTexture = useMemo(() => {
    const fallback = new THREE.DataTexture(new Uint8Array([255, 0, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    fallback.colorSpace = THREE.NoColorSpace;
    fallback.minFilter = THREE.NearestFilter;
    fallback.magFilter = THREE.NearestFilter;
    fallback.flipY = true;
    fallback.needsUpdate = true;
    return fallback;
  }, []);
  const resolvedCoastTexture = coastTexture ?? coastFallbackTexture;
  const heightPixels = useMemo(() => {
    const image = packedHeightTexture.image as CanvasImageSource & { width: number; height: number };
    return readHeightmapPixels(image);
  }, [packedHeightTexture]);
  const heightTexture = useMemo(() => {
    const texture = new THREE.DataTexture(heightPixels.packedRg, heightPixels.width, heightPixels.height, THREE.RGFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
  }, [heightPixels]);
  const heightSampler = useMemo(
    () => createTerrainHeightSampler(heightPixels.samples, heightPixels.width, heightPixels.height),
    [heightPixels],
  );
  const heightParityError = useMemo(
    () => debugHeightParity ? measureHeightShaderParity(heightPixels.samples, heightPixels.width, heightPixels.height) : null,
    [debugHeightParity, heightPixels],
  );
  const geometry = useMemo(() => {
    const nextGeometry = createTexturedTerrainGeometry();
    nextGeometry.computeBoundingSphere();
    if (nextGeometry.boundingSphere) nextGeometry.boundingSphere.radius += RELIEF_MAX;
    return nextGeometry;
  }, []);
  const material = useMemo(
    () => createTerrainShaderMaterial(colorTexture, heightTexture, biomeTexture, regionLayerTexture, resolvedCoastTexture, globalFogStrength, u3D),
    [biomeTexture, colorTexture, globalFogStrength, heightTexture, regionLayerTexture, resolvedCoastTexture, u3D],
  );

  useEffect(() => {
    colorTexture.colorSpace = THREE.SRGBColorSpace;
    colorTexture.wrapS = THREE.ClampToEdgeWrapping;
    colorTexture.wrapT = THREE.ClampToEdgeWrapping;
    colorTexture.anisotropy = gl.capabilities.getMaxAnisotropy();
    biomeTexture.colorSpace = THREE.NoColorSpace;
    biomeTexture.minFilter = THREE.LinearFilter;
    biomeTexture.magFilter = THREE.LinearFilter;
    biomeTexture.wrapS = THREE.ClampToEdgeWrapping;
    biomeTexture.wrapT = THREE.ClampToEdgeWrapping;
    regionLayerTexture.colorSpace = THREE.NoColorSpace;
    regionLayerTexture.minFilter = THREE.LinearFilter;
    regionLayerTexture.magFilter = THREE.LinearFilter;
    regionLayerTexture.wrapS = THREE.ClampToEdgeWrapping;
    regionLayerTexture.wrapT = THREE.ClampToEdgeWrapping;
    colorTexture.needsUpdate = true;
    biomeTexture.needsUpdate = true;
    regionLayerTexture.needsUpdate = true;
  }, [biomeTexture, colorTexture, gl, regionLayerTexture]);

  useEffect(() => {
    const activeIndex = activeRegion ? regions.findIndex((region) => region.id === activeRegion) + 1 : 0;
    const hoverIndex = hoveredRegion ? regions.findIndex((region) => region.id === hoveredRegion) + 1 : 0;
    material.uniforms['uActiveRegion']!.value = Math.max(0, activeIndex);
    material.uniforms['uHoverRegion']!.value = Math.max(0, hoverIndex);
  }, [activeRegion, hoveredRegion, material]);

  useEffect(() => {
    onHeightSamplerReady(heightSampler);
    return () => onHeightSamplerReady(null);
  }, [heightSampler, onHeightSamplerReady]);

  useEffect(() => {
    if (heightParityError !== null) onHeightParityMeasured?.(heightParityError);
  }, [heightParityError, onHeightParityMeasured]);

  useEffect(() => () => {
    heightTexture.dispose();
    coastFallbackTexture.dispose();
    geometry.dispose();
    material.dispose();
  }, [coastFallbackTexture, geometry, heightTexture, material]);

  const getRegionAtUv = (uv: THREE.Vector2 | undefined): RegionId | null => {
    if (!uv) return null;
    const regionNumber = getRegionLayerIdAtUv(regionIds, regionImage.width, regionImage.height, uv.x, uv.y);
    return regions[regionNumber - 1]?.id ?? null;
  };

  useFrame((state) => {
    material.uniforms['uGlobalFogStrength']!.value = globalFogStrength;
    material.uniforms['uGlobalFogTime']!.value = getFogAnimationTime(state.clock.elapsedTime, reducedMotion);
  });

  return <mesh
    geometry={geometry}
    material={material}
    position={[terrainGrid.plane.centerX, terrainGrid.plane.centerY, 0]}
    dispose={null}
    onPointerMove={(event) => onHoverRegion(getRegionAtUv(event.uv))}
    onPointerOut={() => onHoverRegion(null)}
    onClick={(event) => {
      const region = getRegionAtUv(event.uv);
      if (!region) return;
      event.stopPropagation();
      onSelectRegion(region);
    }}
  />;
}
