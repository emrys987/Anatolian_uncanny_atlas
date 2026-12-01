import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { TerrainHeightSampler } from './terrain-height';
import { HEIGHT_GAMMA, RELIEF_MAX } from './terrain-height';
import { createTerrainHeightSampler, readHeightmapPixels, terrainGrid } from './terrain-sampler';
import { createTexturedTerrainGeometry, TERRAIN_SKIRT_FLOOR } from './buildTurkeyGeometry';
import { getFogAnimationTime } from './mapAmbience';

interface TerrainFromTexturesProps {
  globalFogStrength: number;
  reducedMotion: boolean;
  onHeightSamplerReady: (sampler: TerrainHeightSampler | null) => void;
  u3D: { value: number };
}

const texturePaths = [
  '/terrain/turkey-color.png',
  '/terrain/turkey-height-rg.png',
  '/terrain/turkey-biomes.png',
  '/terrain/turkey-silhouette.png',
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
  uniform sampler2D uSilhouette;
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
    if (texture2D(uSilhouette, vTerrainUv).r < 0.5) discard;
    vec3 albedo = texture2D(uColorMap, vTerrainUv).rgb;
    vec4 biome = texture2D(uBiome, vTerrainUv);
    albedo = mix(albedo, biome.rgb, biome.a * 0.10);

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
  silhouetteTexture: THREE.Texture,
  globalFogStrength: number,
  u3D: { value: number },
): THREE.ShaderMaterial {
  const image = heightTexture.image as { width: number; height: number };
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorMap: { value: colorTexture },
      uHeight: { value: heightTexture },
      uBiome: { value: biomeTexture },
      uSilhouette: { value: silhouetteTexture },
      uHeightSize: { value: new THREE.Vector2(image.width, image.height) },
      uPlaneSize: { value: new THREE.Vector2(terrainGrid.plane.width, terrainGrid.plane.height) },
      uReliefMax: { value: RELIEF_MAX },
      uHeightGamma: { value: HEIGHT_GAMMA },
      uSkirtFloor: { value: TERRAIN_SKIRT_FLOOR },
      u3D,
      uGlobalFogStrength: { value: globalFogStrength },
      uGlobalFogTime: { value: 0 },
      uGlobalFogColor: { value: new THREE.Color('#858b8c') },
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

export function TerrainFromTextures({ globalFogStrength, reducedMotion, onHeightSamplerReady, u3D }: TerrainFromTexturesProps) {
  const { gl } = useThree();
  const textures = useLoader(THREE.TextureLoader, [...texturePaths]);
  const colorTexture = textures[0]!;
  const packedHeightTexture = textures[1]!;
  const biomeTexture = textures[2]!;
  const silhouetteTexture = textures[3]!;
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
  const geometry = useMemo(() => {
    const nextGeometry = createTexturedTerrainGeometry();
    nextGeometry.computeBoundingSphere();
    if (nextGeometry.boundingSphere) nextGeometry.boundingSphere.radius += RELIEF_MAX;
    return nextGeometry;
  }, []);
  const material = useMemo(
    () => createTerrainShaderMaterial(colorTexture, heightTexture, biomeTexture, silhouetteTexture, globalFogStrength, u3D),
    [biomeTexture, colorTexture, globalFogStrength, heightTexture, silhouetteTexture, u3D],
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
    silhouetteTexture.colorSpace = THREE.NoColorSpace;
    silhouetteTexture.minFilter = THREE.LinearFilter;
    silhouetteTexture.magFilter = THREE.LinearFilter;
    silhouetteTexture.wrapS = THREE.ClampToEdgeWrapping;
    silhouetteTexture.wrapT = THREE.ClampToEdgeWrapping;
    colorTexture.needsUpdate = true;
    biomeTexture.needsUpdate = true;
    silhouetteTexture.needsUpdate = true;
  }, [biomeTexture, colorTexture, gl, silhouetteTexture]);

  useEffect(() => {
    onHeightSamplerReady(heightSampler);
    return () => onHeightSamplerReady(null);
  }, [heightSampler, onHeightSamplerReady]);

  useEffect(() => () => {
    heightTexture.dispose();
    geometry.dispose();
    material.dispose();
  }, [geometry, heightTexture, material]);

  useFrame((state) => {
    material.uniforms['uGlobalFogStrength']!.value = globalFogStrength;
    material.uniforms['uGlobalFogTime']!.value = getFogAnimationTime(state.clock.elapsedTime, reducedMotion);
  });

  return <mesh geometry={geometry} material={material} position={[terrainGrid.plane.centerX, terrainGrid.plane.centerY, 0]} dispose={null} />;
}
