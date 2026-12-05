import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAP_CONTEXT_ARTWORK_NORTH_PLANE,
  MAP_CONTEXT_ARTWORK_NORTH_TEXTURE,
  MAP_CONTEXT_ARTWORK_PLANE,
  MAP_CONTEXT_ARTWORK_SOUTH_PLANE,
  MAP_CONTEXT_ARTWORK_SOUTH_TEXTURE,
  MAP_CONTEXT_ARTWORK_TEXTURE,
  MAP_CONTEXT_PLANE,
  MAP_CONTEXT_TEXTURE,
  type MapContextPlaneSet,
} from './map-context';
import { SEA_PLANE_Z } from './mapAmbience';

export interface MapContextLayerProps {
  /** Optional geographic registration for a local scene such as a raised region detail. */
  planes?: MapContextPlaneSet;
  /** Z position of the flat context underlay. */
  baseZ?: number;
}

const DEFAULT_PLANES: MapContextPlaneSet = {
  context: MAP_CONTEXT_PLANE,
  artwork: MAP_CONTEXT_ARTWORK_PLANE,
  north: MAP_CONTEXT_ARTWORK_NORTH_PLANE,
  south: MAP_CONTEXT_ARTWORK_SOUTH_PLANE,
};

/** Flat, non-interactive regional context under the raised map surface. */
export function MapContextLayer({ planes = DEFAULT_PLANES, baseZ = SEA_PLANE_Z }: MapContextLayerProps) {
  const texture = useLoader(THREE.TextureLoader, MAP_CONTEXT_TEXTURE);
  const artworkTexture = useLoader(THREE.TextureLoader, MAP_CONTEXT_ARTWORK_TEXTURE);
  const northTexture = useLoader(THREE.TextureLoader, MAP_CONTEXT_ARTWORK_NORTH_TEXTURE);
  const southTexture = useLoader(THREE.TextureLoader, MAP_CONTEXT_ARTWORK_SOUTH_TEXTURE);
  for (const mapTexture of [texture, artworkTexture, northTexture, southTexture]) {
    mapTexture.colorSpace = THREE.SRGBColorSpace;
    mapTexture.wrapS = THREE.ClampToEdgeWrapping;
    mapTexture.wrapT = THREE.ClampToEdgeWrapping;
    mapTexture.generateMipmaps = true;
    mapTexture.minFilter = THREE.LinearMipmapLinearFilter;
    mapTexture.magFilter = THREE.LinearFilter;
    mapTexture.anisotropy = 4;
  }

  const layers = [
    { key: 'context', plane: planes.context, texture, z: baseZ + 0.006, order: 1 },
    { key: 'north', plane: planes.north, texture: northTexture, z: baseZ + 0.008, order: 2 },
    { key: 'south', plane: planes.south, texture: southTexture, z: baseZ + 0.008, order: 2 },
    { key: 'artwork', plane: planes.artwork, texture: artworkTexture, z: baseZ + 0.008, order: 2 },
  ] as const;

  return (
    <>
      {layers.map(({ key, plane, texture: layerTexture, z, order }) => (
        <mesh
          key={key}
          position={[plane.centerX, plane.centerY, z]}
          renderOrder={order}
          frustumCulled={false}
        >
          <planeGeometry args={[plane.width, plane.height]} />
          <meshBasicMaterial map={layerTexture} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
