import { readFile, writeFile } from 'node:fs/promises';
import polygonClipping from 'polygon-clipping';
import { simplifyRing } from '../src/map/geo-core.mjs';

const root = new URL('../', import.meta.url);
const [provinceCollection, regionAssignments, turkeyCollection] = await Promise.all([
  readFile(new URL('src/data/geo/turkey-provinces.geo.json', root), 'utf8').then(JSON.parse),
  readFile(new URL('src/data/geo/province-region-map.json', root), 'utf8').then(JSON.parse),
  readFile(new URL('src/data/geo/turkey.geo.json', root), 'utf8').then(JSON.parse),
]);

const center = { lat: 39, lng: 35.8 };
const cosLat = Math.cos((center.lat * Math.PI) / 180);
const tolerance = 0.015625;
const toWorld = ([lng, lat]) => [(lng - center.lng) * cosLat, lat - center.lat];
const toGeo = ([x, y]) => [x / cosLat + center.lng, y + center.lat];
const polygonParts = (geometry) => geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
const isClosedRing = (ring) => ring.length > 3 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];

if (provinceCollection.features.length !== 81) throw new Error(`Expected 81 province features, got ${provinceCollection.features.length}`);
const provinces = new Map();
for (const feature of provinceCollection.features) {
  const code = feature.properties.shapeISO;
  if (!code || provinces.has(code)) throw new Error(`Missing or duplicate province code: ${code ?? '(empty)'}`);
  provinces.set(code, feature);
}

const assignments = new Map();
for (const [regionId, codes] of Object.entries(regionAssignments)) {
  for (const code of codes) {
    if (assignments.has(code)) throw new Error(`Province ${code} assigned to more than one region`);
    assignments.set(code, regionId);
  }
}
const unassigned = [...provinces.keys()].filter((code) => !assignments.has(code));
const unknown = [...assignments.keys()].filter((code) => !provinces.has(code));
if (unassigned.length || unknown.length || assignments.size !== 81) {
  throw new Error(`Province mapping mismatch; unassigned: ${unassigned.join(', ') || 'none'}; unknown: ${unknown.join(', ') || 'none'}`);
}

function simplifyPolygon(polygon) {
  return polygon.map((ring) => {
    const world = simplifyRing(ring.map(toWorld), tolerance);
    const simplified = world.map(toGeo);
    if (!isClosedRing(simplified)) throw new Error('Simplification produced an open or degenerate ring');
    return simplified;
  });
}

const country = polygonParts(turkeyCollection.features[0].geometry);
const output = [];
for (const regionId of Object.keys(regionAssignments)) {
  const provinceFeatures = [...provinces.entries()]
    .filter(([code]) => assignments.get(code) === regionId)
    .map(([, feature]) => feature);
  const dissolved = polygonClipping.union(...provinceFeatures.flatMap((feature) => polygonParts(feature.geometry)));
  const clipped = polygonClipping.intersection(dissolved, country);
  const coordinates = clipped.map(simplifyPolygon);
  if (!coordinates.length) throw new Error(`Region ${regionId} has no geometry after dissolve`);
  output.push({
    type: 'Feature',
    properties: { id: regionId },
    geometry: { type: 'MultiPolygon', coordinates },
  });
  const vertices = coordinates.reduce((sum, polygon) => sum + polygon.reduce((ringSum, ring) => ringSum + ring.length, 0), 0);
  console.log(`${regionId}: ${provinceFeatures.length} il, ${coordinates.length} poligon, ${vertices} köşe`);
}

await writeFile(
  new URL('src/data/geo/regions.geo.json', root),
  `${JSON.stringify({ type: 'FeatureCollection', name: 'Anatolia seven geographic regions', features: output })}\n`,
);
console.log('Wrote src/data/geo/regions.geo.json');
