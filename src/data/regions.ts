import type { RegionMeta } from '../types/folklore';
import regionalGeometry from './geo/regions.geo.json';
import { containsPoint, toGeo, toWorld } from '../map/geo-core.mjs';

type Position = [number, number];
type RegionPolygon = Position[][];
type RegionGeometry = { type: 'Polygon'; coordinates: RegionPolygon } | { type: 'MultiPolygon'; coordinates: RegionPolygon[] };
type RegionFeature = { type: 'Feature'; properties: { id: string }; geometry: RegionGeometry };
const features = regionalGeometry.features as unknown as RegionFeature[];

function ringCentroid(ring: Position[]): { area: number; x: number; y: number } {
  let twiceArea = 0;
  let x = 0;
  let y = 0;
  for (let index = 0; index < ring.length - 1; index += 1) {
    const current = ring[index];
    const next = ring[index + 1];
    if (!current || !next) continue;
    const a = toWorld(current[1], current[0]);
    const b = toWorld(next[1], next[0]);
    const cross = a[0] * b[1] - b[0] * a[1];
    twiceArea += cross;
    x += (a[0] + b[0]) * cross;
    y += (a[1] + b[1]) * cross;
  }
  const signedArea = twiceArea / 2;
  if (Math.abs(signedArea) < 1e-10) return { area: 0, x: 0, y: 0 };
  return { area: signedArea, x: x / (6 * signedArea), y: y / (6 * signedArea) };
}

function nearestInteriorPoint(feature: RegionFeature, desired: Position): Position {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const positions = polygons.flat(2);
  const minLng = Math.min(...positions.map(([lng]) => lng));
  const maxLng = Math.max(...positions.map(([lng]) => lng));
  const minLat = Math.min(...positions.map(([, lat]) => lat));
  const maxLat = Math.max(...positions.map(([, lat]) => lat));
  const [desiredX, desiredY] = toWorld(desired[1], desired[0]);
  let nearest: Position | undefined;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (let lat = minLat + 0.005; lat < maxLat; lat += 0.01) {
    for (let lng = minLng + 0.005; lng < maxLng; lng += 0.01) {
      if (!containsPoint(feature, lng, lat)) continue;
      const [x, y] = toWorld(lat, lng);
      const distance = Math.hypot(x - desiredX, y - desiredY);
      if (distance < nearestDistance) {
        nearest = [lng, lat];
        nearestDistance = distance;
      }
    }
  }

  if (!nearest) throw new Error(`Could not find an interior point for region: ${feature.properties.id}`);
  return nearest;
}

function pointForRegion(id: string): { lat: number; lng: number } {
  const feature = features.find((entry) => entry.properties.id === id);
  if (!feature) throw new Error(`Missing polygon for region: ${id}`);
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  let weight = 0;
  let x = 0;
  let y = 0;
  for (const polygon of polygons) {
    polygon.forEach((ring, index) => {
      const centroid = ringCentroid(ring);
      const signedWeight = Math.abs(centroid.area) * (index === 0 ? 1 : -1);
      weight += signedWeight;
      x += centroid.x * signedWeight;
      y += centroid.y * signedWeight;
    });
  }
  let candidate: Position = weight > 1e-10 ? toGeo(x / weight, y / weight) : [0, 0];
  if (!containsPoint(feature, candidate[1], candidate[0])) {
    candidate = nearestInteriorPoint(feature, [candidate[1], candidate[0]]).reverse() as Position;
  }
  return { lat: candidate[0]!, lng: candidate[1]! };
}

export const regions: RegionMeta[] = [
  { id: 'marmara-trakya', name: 'Marmara ve Trakya', shortName: 'Marmara', subtitle: 'Boğazların eşiği', color: '#3f5145', mapPosition: pointForRegion('marmara-trakya') },
  { id: 'ege', name: 'Ege', shortName: 'Ege', subtitle: 'Dağların ardındaki kıyı', color: '#625f48', mapPosition: pointForRegion('ege') },
  { id: 'akdeniz', name: 'Akdeniz', shortName: 'Akdeniz', subtitle: 'Torosların gölgesi', color: '#63513d', mapPosition: pointForRegion('akdeniz') },
  { id: 'ic-anadolu', name: 'İç Anadolu', shortName: 'İç Anadolu', subtitle: 'Bozkırın sessizliği', color: '#796342', mapPosition: pointForRegion('ic-anadolu') },
  { id: 'karadeniz', name: 'Karadeniz', shortName: 'Karadeniz', subtitle: 'Sisli yamaçlar', color: '#30483e', mapPosition: pointForRegion('karadeniz') },
  { id: 'dogu-anadolu', name: 'Doğu Anadolu', shortName: 'Doğu', subtitle: 'Yüksek dağlar, eski izler', color: '#64706f', mapPosition: pointForRegion('dogu-anadolu') },
  { id: 'guneydogu-anadolu', name: 'Güneydoğu Anadolu', shortName: 'Güneydoğu', subtitle: 'Taşın belleği', color: '#71563d', mapPosition: pointForRegion('guneydogu-anadolu') },
];
