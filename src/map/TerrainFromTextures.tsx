import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { TerrainHeightSampler } from './terrain-sampler';
import { createTerrainHeightSampler, readHeightmapPixels, TERRAIN_HEIGHT, terrainGrid } from './terrain-sampler';

interface TerrainFromTexturesProps {
  revealProgress: MutableRefObject<number>;
  onHeightSamplerReady: (sampler: TerrainHeightSampler | null) => void;
}

interface DisplacementUniforms {
  uBiome?: { value: THREE.Texture };
  uScale?: { value: number };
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

const TERRAIN_SEGMENTS_X = 512;
const TERRAIN_SEGMENTS_Y = 216;

function createDisplacementMaterial(colorTexture: THREE.Texture, heightTexture: THREE.Texture, silhouetteTexture: THREE.Texture, biomeTexture: THREE.Texture) {
  const shaderRef: { current: DisplacementShader | null } = { current: null };
  const heightImage = heightTexture.image as { width: number; height: number };
  const material = new THREE.MeshStandardMaterial({
    map: colorTexture,
    alphaMap: silhouetteTexture,
    alphaTest: 0.5,
    roughness: 0.94,
    metalness: 0.015,
    side: THREE.FrontSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uHeight'] = { value: heightTexture };
    shader.uniforms['uBiome'] = { value: biomeTexture };
    shader.uniforms['uScale'] = { value: 1 };
    shader.uniforms['uTerrainHeight'] = { value: TERRAIN_HEIGHT };
    shader.uniforms['uHeightTexel'] = { value: new THREE.Vector2(1 / heightImage.width, 1 / heightImage.height) };
    shader.uniforms['uPlaneSize'] = { value: new THREE.Vector2(terrainGrid.plane.width, terrainGrid.plane.height) };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uHeight;\nuniform float uScale;\nuniform float uTerrainHeight;\nuniform vec2 uHeightTexel;\nuniform vec2 uPlaneSize;',
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' +
        'float centerHeight = texture2D(uHeight, uv).r;\n' +
        'float leftHeight = texture2D(uHeight, uv - vec2(uHeightTexel.x, 0.0)).r;\n' +
        'float rightHeight = texture2D(uHeight, uv + vec2(uHeightTexel.x, 0.0)).r;\n' +
        'float downHeight = texture2D(uHeight, uv - vec2(0.0, uHeightTexel.y)).r;\n' +
        'float upHeight = texture2D(uHeight, uv + vec2(0.0, uHeightTexel.y)).r;\n' +
        'float heightDx = ((rightHeight - leftHeight) * uTerrainHeight * uScale) / (2.0 * uHeightTexel.x * uPlaneSize.x);\n' +
        'float heightDy = ((upHeight - downHeight) * uTerrainHeight * uScale) / (2.0 * uHeightTexel.y * uPlaneSize.y);\n' +
        'transformed.z += centerHeight * uScale * uTerrainHeight;\n' +
        'transformedNormal = normalize(normalMatrix * normalize(vec3(-heightDx, -heightDy, 1.0)));',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uBiome;',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n' +
        'vec4 biomeTint = texture2D(uBiome, vMapUv);\n' +
        'diffuseColor.rgb *= mix(vec3(1.0), biomeTint.rgb, biomeTint.a);',
    );
    shaderRef.current = shader;
  };
  material.customProgramCacheKey = () => 'atlas-terrain-displacement-v2-biomes';
  return { material, shaderRef };
}

export function TerrainFromTextures({ revealProgress, onHeightSamplerReady }: TerrainFromTexturesProps) {
  const textures = useLoader(THREE.TextureLoader, [...texturePaths]);
  const colorTexture = textures[0]!;
  const heightTexture = textures[1]!;
  const silhouetteTexture = textures[2]!;
  const biomeTexture = textures[3]!;
  const heightPixels = useMemo(() => {
    const image = heightTexture.image as CanvasImageSource & { width: number; height: number };
    return readHeightmapPixels(image);
  }, [heightTexture]);
  const heightSampler = useMemo(
    () => createTerrainHeightSampler(heightPixels.samples, heightPixels.width, heightPixels.height),
    [heightPixels],
  );
  const plane = terrainGrid.plane;
  const geometry = useMemo(() => {
    const nextGeometry = new THREE.PlaneGeometry(plane.width, plane.height, TERRAIN_SEGMENTS_X, TERRAIN_SEGMENTS_Y);
    nextGeometry.computeBoundingSphere();
    if (nextGeometry.boundingSphere) nextGeometry.boundingSphere.radius += TERRAIN_HEIGHT;
    return nextGeometry;
  }, [plane.height, plane.width]);
  const { material, shaderRef } = useMemo(
    () => createDisplacementMaterial(colorTexture, heightTexture, silhouetteTexture, biomeTexture),
    [biomeTexture, colorTexture, heightTexture, silhouetteTexture],
  );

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

  useFrame(() => {
    const uniforms = shaderRef.current?.uniforms;
    if (uniforms?.uScale) uniforms.uScale.value = revealProgress.current;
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
