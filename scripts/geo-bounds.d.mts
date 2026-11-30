export const DEFAULT_MAP_WIDTH: number;
export const DEFAULT_MAP_PADDING: number;

export interface GeoBoundsGrid {
  width: number;
  height: number;
  padding: number;
  scale: number;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  plane: { width: number; height: number; centerX: number; centerY: number };
  geoToPixel(latitude: number, longitude: number): [number, number];
  pixelToGeo(x: number, y: number): [number, number];
  worldToPixel(x: number, y: number): [number, number];
  pixelToWorld(x: number, y: number): [number, number];
  worldToGeo(x: number, y: number): [number, number];
}

export function createGeoBounds(featureCollection: unknown, width?: number, paddingRatio?: number): GeoBoundsGrid;
export function getPolygonRings(featureCollection: unknown): [number, number][][];
export function rasterizeGeometryMask(featureCollection: unknown, grid: GeoBoundsGrid, supersample?: number): Uint8Array;
