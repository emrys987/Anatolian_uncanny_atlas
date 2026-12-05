import regionGeo from '../../data/geo/regions.geo.json';
import turkeyGeo from '../../data/geo/turkey.geo.json';
import type { RegionId } from '../../types/folklore';
import { REGION_DETAIL_SCENE_WIDTH } from './region-detail-config';
import type { RegionDetailBounds } from './region-detail-types';

type Position = [number, number];
type Ring = Position[];
type LocalRing = Array<[number, number]>;

interface GeoFeature {
  properties?: { id?: string };
  geometry: { type: string; coordinates: unknown };
}

const COS_LATITUDE = Math.cos((39 * Math.PI) / 180);
const REGION_PADDING = 0.08;
const regionFeatures = (regionGeo as unknown as { features: GeoFeature[] }).features;
const countryFeatures = (turkeyGeo as unknown as { features: GeoFeature[] }).features;

function collectPositions(value: unknown, positions: Position[]): void {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === 'number' && typeof value[1] === 'number') {
    positions.push([value[0], value[1]]);
    return;
  }
  value.forEach((entry) => collectPositions(entry, positions));
}

function getBounds(features: readonly GeoFeature[]): RegionDetailBounds {
  const positions: Position[] = [];
  features.forEach((feature) => collectPositions(feature.geometry.coordinates, positions));
  if (positions.length === 0) throw new Error('Region geometry has no coordinates.');
  const latitudes = positions.map(([, latitude]) => latitude);
  const longitudes = positions.map(([longitude]) => longitude);
  return {
    minLat: Math.min(...latitudes),
    maxLat: Math.max(...latitudes),
    minLng: Math.min(...longitudes),
    maxLng: Math.max(...longitudes),
  };
}

function padAndClamp(bounds: RegionDetailBounds, country: RegionDetailBounds): RegionDetailBounds {
  const latitudePadding = (bounds.maxLat - bounds.minLat) * REGION_PADDING;
  const longitudePadding = (bounds.maxLng - bounds.minLng) * REGION_PADDING;
  return {
    minLat: Math.max(country.minLat, bounds.minLat - latitudePadding),
    maxLat: Math.min(country.maxLat, bounds.maxLat + latitudePadding),
    minLng: Math.max(country.minLng, bounds.minLng - longitudePadding),
    maxLng: Math.min(country.maxLng, bounds.maxLng + longitudePadding),
  };
}

function getPolygonRings(feature: GeoFeature): Ring[] {
  const coordinates = feature.geometry.coordinates;
  if (!Array.isArray(coordinates)) return [];
  if (feature.geometry.type === 'Polygon') return coordinates as Ring[];
  if (feature.geometry.type === 'MultiPolygon') return (coordinates as Ring[][]).flat();
  return [];
}

export interface RegionDetailSceneLayout {
  id: RegionId;
  bounds: RegionDetailBounds;
  scene: { width: number; height: number; centerX: number; centerY: number };
  rings: LocalRing[];
}

export function getRegionDetailSceneLayout(regionId: RegionId): RegionDetailSceneLayout {
  const feature = regionFeatures.find((entry) => entry.properties?.id === regionId);
  if (!feature) throw new Error(`No region geometry found for ${regionId}.`);
  const country = getBounds(countryFeatures);
  const bounds = padAndClamp(getBounds([feature]), country);
  const worldWidth = (bounds.maxLng - bounds.minLng) * COS_LATITUDE;
  const worldHeight = bounds.maxLat - bounds.minLat;
  if (!(worldWidth > 0) || !(worldHeight > 0)) throw new Error(`Region ${regionId} has a zero-sized bounding box.`);
  const sceneWidth = REGION_DETAIL_SCENE_WIDTH;
  const sceneHeight = sceneWidth * (worldHeight / worldWidth);
  const centerLng = (bounds.minLng + bounds.maxLng) / 2;
  const centerLat = (bounds.minLat + bounds.maxLat) / 2;
  const toLocal = ([longitude, latitude]: Position): [number, number] => [
    ((longitude - centerLng) * COS_LATITUDE / worldWidth) * sceneWidth,
    ((latitude - centerLat) / worldHeight) * sceneHeight,
  ];
  const rings = getPolygonRings(feature)
    .filter((ring) => ring.length >= 4)
    .map((ring) => ring.map(toLocal))
    .map((ring) => {
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (!first || !last) return ring;
      if (first[0] === last[0] && first[1] === last[1]) return ring;
      return [...ring, first];
    });
  return {
    id: regionId,
    bounds,
    scene: { width: sceneWidth, height: sceneHeight, centerX: 0, centerY: 0 },
    rings,
  };
}
