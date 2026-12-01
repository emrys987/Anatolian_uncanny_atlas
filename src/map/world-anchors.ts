import * as THREE from 'three';

export function getSurfaceAnchorHeight(baseHeight: number, offset: number, revealProgress: number, reliefScale = 1): number {
  return (baseHeight * reliefScale * THREE.MathUtils.clamp(revealProgress, 0, 1)) + offset;
}

export function getSurfaceLayerOffsetCorrection(reliefScale: number, surfaceOffset: number): number {
  return surfaceOffset * (1 - reliefScale);
}
