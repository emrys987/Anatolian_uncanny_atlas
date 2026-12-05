import { toWorld } from './geo-core.mjs';

function collectPositions(value, output) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === 'number' && typeof value[1] === 'number') {
    output.push([value[0], value[1]]);
    return;
  }
  for (const child of value) collectPositions(child, output);
}

/** Register the artwork around its printed Turkey so the raised map covers it. */
export function createMapContextArtworkGrid(featureCollection, registration) {
  const { sourceWidth, sourceHeight, countryBounds } = registration ?? {};
  if (!Number.isInteger(sourceWidth) || sourceWidth < 2 || !Number.isInteger(sourceHeight) || sourceHeight < 2) {
    throw new Error('Map context artwork dimensions must be positive integers.');
  }
  const { minX, maxX, minY, maxY } = countryBounds ?? {};
  if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX < 0 || minY < 0 || maxX > 1 || maxY > 1 || minX >= maxX || minY >= maxY) {
    throw new Error('Map context artwork registration must be a normalized positive rectangle.');
  }

  const coordinates = [];
  for (const feature of featureCollection?.features ?? []) collectPositions(feature?.geometry?.coordinates, coordinates);
  if (coordinates.length < 3) throw new Error('Turkey geometry must contain at least three positions.');

  const world = coordinates.map(([longitude, latitude]) => toWorld(latitude, longitude));
  const countryMinX = Math.min(...world.map(([x]) => x));
  const countryMaxX = Math.max(...world.map(([x]) => x));
  const countryMinY = Math.min(...world.map(([, y]) => y));
  const countryMaxY = Math.max(...world.map(([, y]) => y));
  const countryWidth = countryMaxX - countryMinX;
  const countryHeight = countryMaxY - countryMinY;
  if (!(countryWidth > 0) || !(countryHeight > 0)) throw new Error('Turkey geometry must have a positive area.');

  const width = countryWidth / (maxX - minX);
  const height = width * (sourceHeight / sourceWidth);
  const countryCenterX = (countryMinX + countryMaxX) / 2;
  const countryCenterY = (countryMinY + countryMaxY) / 2;
  const sourceCenterX = (minX + maxX) / 2;
  const sourceCenterY = (minY + maxY) / 2;
  const centerX = countryCenterX + (0.5 - sourceCenterX) * width;
  const centerY = countryCenterY + (sourceCenterY - 0.5) * height;
  const left = centerX - width / 2;
  const top = centerY + height / 2;

  const worldToPixel = (x, y) => [((x - left) / width) * sourceWidth, ((top - y) / height) * sourceHeight];
  return {
    plane: { width, height, centerX, centerY },
    grid: {
      width: sourceWidth,
      height: sourceHeight,
      geoToPixel: (latitude, longitude) => worldToPixel(...toWorld(latitude, longitude)),
      worldToPixel,
    },
  };
}
