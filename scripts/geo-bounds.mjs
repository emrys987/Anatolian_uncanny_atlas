import { toGeo, toWorld } from '../src/map/geo-core.mjs';

export const DEFAULT_MAP_WIDTH = 2048;
export const DEFAULT_MAP_PADDING = 0.02;

function getGeometry(featureCollection) {
  const feature = featureCollection?.features?.[0];
  const geometry = feature?.geometry ?? featureCollection?.geometry;
  if (!geometry || !Array.isArray(geometry.coordinates)) throw new Error('GeoJSON does not contain a polygon geometry.');
  return geometry;
}

function collectPositions(value, output) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === 'number' && typeof value[1] === 'number') {
    output.push([value[0], value[1]]);
    return;
  }
  for (const child of value) collectPositions(child, output);
}

function getPolygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  throw new Error(`Unsupported GeoJSON geometry: ${geometry.type}`);
}

export function getPolygonRings(featureCollection) {
  const polygons = getPolygons(getGeometry(featureCollection));
  return polygons.flatMap((polygon) => polygon.map((ring) => ring.map(([lng, lat]) => [lng, lat])));
}

/**
 * Create the shared north-up raster transform used by the silhouette, DEM and
 * browser terrain sampler. Pixel (0, 0) is the top-left of the padded image.
 */
export function createGeoBounds(featureCollection, width = DEFAULT_MAP_WIDTH, paddingRatio = DEFAULT_MAP_PADDING) {
  if (!Number.isInteger(width) || width < 2) throw new Error('Raster width must be an integer greater than one.');
  if (!Number.isFinite(paddingRatio) || paddingRatio < 0 || paddingRatio >= 0.5) throw new Error('Padding ratio must be between 0 and 0.5.');

  const positions = [];
  collectPositions(getGeometry(featureCollection).coordinates, positions);
  if (positions.length < 3) throw new Error('Polygon geometry must contain at least three positions.');

  const worldPositions = positions.map(([lng, lat]) => toWorld(lat, lng));
  const minX = Math.min(...worldPositions.map(([x]) => x));
  const maxX = Math.max(...worldPositions.map(([x]) => x));
  const minY = Math.min(...worldPositions.map(([, y]) => y));
  const maxY = Math.max(...worldPositions.map(([, y]) => y));
  const worldWidth = maxX - minX;
  const worldHeight = maxY - minY;
  if (!(worldWidth > 0) || !(worldHeight > 0)) throw new Error('Polygon geometry has a zero-sized bounding box.');

  const height = Math.max(2, Math.round(width / (worldWidth / worldHeight)));
  const padX = Math.round(width * paddingRatio);
  const padY = Math.round(width * paddingRatio);
  const scale = Math.min((width - padX * 2) / worldWidth, (height - padY * 2) / worldHeight);
  const planeWidth = width / scale;
  const planeHeight = height / scale;
  const planeMinX = minX - padX / scale;
  const planeMaxY = maxY + padY / scale;

  const worldToPixel = (x, y) => [padX + (x - minX) * scale, padY + (maxY - y) * scale];
  const pixelToWorld = (x, y) => [minX + (x - padX) / scale, maxY - (y - padY) / scale];
  const geoToPixel = (lat, lng) => {
    const [x, y] = toWorld(lat, lng);
    return worldToPixel(x, y);
  };
  const pixelToGeo = (x, y) => {
    const [worldX, worldY] = pixelToWorld(x, y);
    return toGeo(worldX, worldY);
  };
  const worldToGeo = (x, y) => toGeo(x, y);

  return {
    width,
    height,
    padding: padX,
    scale,
    bounds: { minX, maxX, minY, maxY },
    plane: {
      width: planeWidth,
      height: planeHeight,
      centerX: planeMinX + planeWidth / 2,
      centerY: planeMaxY - planeHeight / 2,
    },
    geoToPixel,
    pixelToGeo,
    worldToPixel,
    pixelToWorld,
    worldToGeo,
  };
}

/** Rasterize polygon rings with even-odd scanlines and 2x coverage sampling. */
export function rasterizeGeometryMask(featureCollection, grid, supersample = 2) {
  if (!Number.isInteger(supersample) || supersample < 1 || supersample > 4) throw new Error('Supersampling must be an integer from 1 to 4.');
  const rings = getPolygonRings(featureCollection).map((ring) => ring.map(([lng, lat]) => {
    const [x, y] = grid.geoToPixel(lat, lng);
    return [x * supersample, y * supersample];
  }));
  const highWidth = grid.width * supersample;
  const highHeight = grid.height * supersample;
  const coverage = new Uint8Array(grid.width * grid.height);
  const xs = [];

  for (let y = 0; y < highHeight; y += 1) {
    const scanY = y + 0.5;
    xs.length = 0;
    for (const ring of rings) {
      for (let index = 0; index < ring.length; index += 1) {
        const start = ring[index];
        const end = ring[(index + 1) % ring.length];
        if (!start || !end || (start[1] > scanY) === (end[1] > scanY)) continue;
        xs.push(start[0] + ((scanY - start[1]) * (end[0] - start[0])) / (end[1] - start[1]));
      }
    }
    xs.sort((left, right) => left - right);
    for (let pair = 0; pair + 1 < xs.length; pair += 2) {
      const left = Math.max(0, Math.ceil(xs[pair] - 0.5));
      const right = Math.min(highWidth - 1, Math.floor(xs[pair + 1] - 0.5));
      for (let x = left; x <= right; x += 1) {
        const pixelX = Math.floor(x / supersample);
        const pixelY = Math.floor(y / supersample);
        coverage[pixelY * grid.width + pixelX] += 1;
      }
    }
  }

  const totalSamples = supersample * supersample;
  for (let index = 0; index < coverage.length; index += 1) coverage[index] = Math.round((coverage[index] / totalSamples) * 255);
  return coverage;
}
