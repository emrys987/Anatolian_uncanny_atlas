export const MIN_RELIEF_SCALE = 2.0;
export const MAX_RELIEF_SCALE = 2.8;
export const TERRAIN_HEIGHT_EXPONENT = 0.72;
const ARARAT_CENTER = { latitude: 39.7, longitude: 44.3 };
const ARARAT_RADIUS = { latitude: 0.34, longitude: 0.42 };
const ARARAT_PEAK_SCALE = 0.5;

export function remapTerrainHeight(height: number): number {
  const clamped = Math.max(0, Math.min(1, height));
  return clamped ** TERRAIN_HEIGHT_EXPONENT;
}

export function getRegionalReliefScale(latitude: number, longitude: number): number {
  const latitudeDistance = (latitude - ARARAT_CENTER.latitude) / ARARAT_RADIUS.latitude;
  const longitudeDistance = (longitude - ARARAT_CENTER.longitude) / ARARAT_RADIUS.longitude;
  const araratInfluence = Math.exp(-0.5 * (latitudeDistance ** 2 + longitudeDistance ** 2));
  return 1 - (1 - ARARAT_PEAK_SCALE) * araratInfluence;
}

export function getTerrainReliefScale(distance: number, overviewDistance: number, minimumDistance: number): number {
  const span = Math.max(0.001, overviewDistance - minimumDistance);
  const progress = Math.max(0, Math.min(1, (overviewDistance - distance) / span));
  const eased = progress * progress * (3 - 2 * progress);
  return MIN_RELIEF_SCALE + (MAX_RELIEF_SCALE - MIN_RELIEF_SCALE) * eased;
}
