import * as THREE from 'three';

export function getSurfaceAnchorHeight(baseHeight: number, offset: number, revealProgress: number): number {
  return (baseHeight * THREE.MathUtils.clamp(revealProgress, 0, 1)) + offset;
}
