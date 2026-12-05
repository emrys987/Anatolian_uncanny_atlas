import * as THREE from 'three';

export function RegionDetailMesh({ geometry, mask }: { geometry: THREE.BufferGeometry; mask: THREE.Texture }) {
  return (
    <mesh geometry={geometry} frustumCulled>
      <meshStandardMaterial
        vertexColors
        map={mask}
        alphaTest={0.5}
        roughness={0.96}
        metalness={0}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
