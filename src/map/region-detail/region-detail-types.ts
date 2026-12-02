import type { RegionId } from '../../types/folklore';

export interface RegionDetailBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface RegionDetailManifestEntry {
  id: RegionId;
  bounds: RegionDetailBounds;
  scene: { width: number; height: number; centerX: number; centerY: number };
  relief: { minMeters: number; maxMeters: number; gamma: number; scale: number };
  textures: {
    albedo: string;
    height: string;
    normal: string;
    ao: string;
    mask: string;
    rivers?: string;
  };
  textureSize: { width: number; height: number };
  resolution: {
    nominalWidth: number;
    textureWidth: number;
    vertexBudgetLimited: boolean;
    gpuBudgetLimited: boolean;
  };
  aoTextureSize: { width: number; height: number };
  riverTextureSize?: { width: number; height: number };
  sourceTiles: Array<{ name: string; etag: string | null; lastModified: string | null }>;
  albedoFidelity: {
    meanDeltaE: number;
    p90DeltaE: number;
    meanHueDifference: number;
    darkPixelRatio: number;
  };
  bytes: number;
  checksum: string;
}

export interface RegionDetailManifest {
  version: 1;
  generatedAt: string;
  source: {
    product: 'SRTM 1 Arc-Second Global, version 3';
    doi: string;
    attribution: string;
  };
  regions: Record<RegionId, RegionDetailManifestEntry>;
}
