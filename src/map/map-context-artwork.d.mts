export interface ContextArtworkRegistration {
  sourceWidth: number;
  sourceHeight: number;
  countryBounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface ContextArtworkPlane {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface ContextArtworkGrid {
  width: number;
  height: number;
  geoToPixel(latitude: number, longitude: number): [number, number];
  worldToPixel(x: number, y: number): [number, number];
}

export declare function createMapContextArtworkGrid(
  featureCollection: unknown,
  registration: ContextArtworkRegistration,
): { plane: ContextArtworkPlane; grid: ContextArtworkGrid };
