import { describe, expect, it } from 'vitest';
import regionsGeo from '../src/data/geo/regions.geo.json';
import turkeyGeo from '../src/data/geo/turkey.geo.json';
import { regions } from '../src/data/regions';
import { containsPoint, verifyRegionCoverage } from '../src/map/geo-core.mjs';

const expectedRegionIds = [
  'marmara-trakya',
  'ege',
  'akdeniz',
  'ic-anadolu',
  'karadeniz',
  'dogu-anadolu',
  'guneydogu-anadolu',
];

describe('regional map geometry', () => {
  it('contains exactly seven polygon features', () => {
    expect(regionsGeo.features.map((feature) => feature.properties.id).sort()).toEqual([...expectedRegionIds].sort());
    expect(regionsGeo.features.every((feature) => feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon')).toBe(true);
  });

  it('covers the country without meaningful overlap', () => {
    const result = verifyRegionCoverage(regionsGeo, turkeyGeo);
    expect(result.iou).toBeGreaterThanOrEqual(0.98);
    expect(result.overlapRatio).toBeLessThanOrEqual(0.001);
  }, 15000);

  it('keeps all region centroids on land and inside their own region', () => {
    expect(regions).toHaveLength(7);
    for (const region of regions) {
      const feature = regionsGeo.features.find((entry) => entry.properties.id === region.id);
      expect(feature).toBeTruthy();
      expect(containsPoint(feature, region.mapPosition.lng, region.mapPosition.lat)).toBe(true);
      expect(containsPoint(turkeyGeo.features[0], region.mapPosition.lng, region.mapPosition.lat)).toBe(true);
    }
  });

  it('places fallback region pins near the true centroid instead of the southwest edge', () => {
    const marmara = regions.find((region) => region.id === 'marmara-trakya');
    const akdeniz = regions.find((region) => region.id === 'akdeniz');

    expect(marmara?.mapPosition.lat).toBeGreaterThan(40.2);
    expect(marmara?.mapPosition.lng).toBeGreaterThan(27.5);
    expect(akdeniz?.mapPosition.lng).toBeGreaterThan(32.5);
  });
});
