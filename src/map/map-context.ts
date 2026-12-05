import contextConfig from '../data/geo/map-context-bounds.json';
import turkeyGeo from '../data/geo/turkey.geo.json';
import { toWorld } from './projection';
import { createMapContextArtworkGrid } from './map-context-artwork.mjs';

const { minLng, maxLng, minLat, maxLat } = contextConfig.bounds;
const { minLng: viewMinLng, maxLng: viewMaxLng } = contextConfig.overviewBounds;
const [minX, minY] = toWorld(minLat, minLng);
const [maxX, maxY] = toWorld(maxLat, maxLng);
const [viewMinX] = toWorld(minLat, viewMinLng);
const [viewMaxX] = toWorld(minLat, viewMaxLng);
const publicAssetPath = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/u, '')}`;

export const MAP_CONTEXT_TEXTURE = publicAssetPath(contextConfig.texturePath);
export const MAP_CONTEXT_ARTWORK_TEXTURE = publicAssetPath(contextConfig.artwork.texturePath);
export const MAP_CONTEXT_ARTWORK_NORTH_TEXTURE = publicAssetPath(contextConfig.artwork.northTexturePath);
export const MAP_CONTEXT_ARTWORK_SOUTH_TEXTURE = publicAssetPath(contextConfig.artwork.southTexturePath);
export const MAP_CONTEXT_OVERVIEW_WIDTH = viewMaxX - viewMinX;
export const MAP_CONTEXT_ARTWORK_PLANE = Object.freeze(createMapContextArtworkGrid(turkeyGeo, contextConfig.artwork).plane);
const artworkExtensionHeight = MAP_CONTEXT_ARTWORK_PLANE.width * contextConfig.artwork.edgeExtensionWorldPixels / contextConfig.artwork.sourceWidth;
export const MAP_CONTEXT_ARTWORK_NORTH_PLANE = Object.freeze({
  width: MAP_CONTEXT_ARTWORK_PLANE.width,
  height: artworkExtensionHeight,
  centerX: MAP_CONTEXT_ARTWORK_PLANE.centerX,
  centerY: MAP_CONTEXT_ARTWORK_PLANE.centerY + MAP_CONTEXT_ARTWORK_PLANE.height / 2 + artworkExtensionHeight / 2,
});
export const MAP_CONTEXT_ARTWORK_SOUTH_PLANE = Object.freeze({
  width: MAP_CONTEXT_ARTWORK_PLANE.width,
  height: artworkExtensionHeight,
  centerX: MAP_CONTEXT_ARTWORK_PLANE.centerX,
  centerY: MAP_CONTEXT_ARTWORK_PLANE.centerY - MAP_CONTEXT_ARTWORK_PLANE.height / 2 - artworkExtensionHeight / 2,
});
export const MAP_CONTEXT_ARTWORK_BOUNDS = Object.freeze({
  minX: MAP_CONTEXT_ARTWORK_PLANE.centerX - MAP_CONTEXT_ARTWORK_PLANE.width / 2,
  maxX: MAP_CONTEXT_ARTWORK_PLANE.centerX + MAP_CONTEXT_ARTWORK_PLANE.width / 2,
  minY: MAP_CONTEXT_ARTWORK_SOUTH_PLANE.centerY - MAP_CONTEXT_ARTWORK_SOUTH_PLANE.height / 2,
  maxY: MAP_CONTEXT_ARTWORK_NORTH_PLANE.centerY + MAP_CONTEXT_ARTWORK_NORTH_PLANE.height / 2,
});
export const MAP_CONTEXT_PLANE = Object.freeze({
  width: maxX - minX,
  height: maxY - minY,
  centerX: (minX + maxX) / 2,
  centerY: (minY + maxY) / 2,
});

export interface MapContextPlane {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export interface MapContextPlaneSet {
  context: MapContextPlane;
  artwork: MapContextPlane;
  north: MapContextPlane;
  south: MapContextPlane;
}

export interface MapContextFitSize {
  width: number;
  height: number;
}

/** Fill the context in landscape while preserving the full country in portrait. */
export function getMapContextFitSize(aspect: number, countryWidth: number, countryHeight: number): MapContextFitSize {
  const safeAspect = Number.isFinite(aspect) ? Math.max(0.25, aspect) : 1;
  const cameraAspect = Math.max(0.5, safeAspect);
  if (safeAspect < 0.5) {
    return { width: (countryWidth * cameraAspect) / safeAspect, height: countryWidth / safeAspect };
  }
  const width = safeAspect < 1 ? countryWidth : Math.max(MAP_CONTEXT_OVERVIEW_WIDTH, countryHeight * safeAspect);
  const height = width / safeAspect;
  return { width, height };
}

/** Fit Turkey prominently in the overview while keeping the country undistorted. */
export function getMapOverviewFitSize(aspect: number, countryWidth: number, countryHeight: number): MapContextFitSize {
  const safeAspect = Number.isFinite(aspect) ? Math.max(0.25, aspect) : 1;
  if (safeAspect < 1) return getMapContextFitSize(safeAspect, countryWidth, countryHeight);
  const widthForCountry = Math.max(0.001, countryWidth) / 0.84;
  const widthForHeight = (Math.max(0.001, countryHeight) / 0.55) * safeAspect;
  const width = Math.max(widthForCountry, widthForHeight);
  return { width, height: width / safeAspect };
}
