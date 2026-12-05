export const REGION_DETAIL_FLAG = 'regionDetail';
export const REGION_DETAIL_SCENE_WIDTH = 10;
export const REGION_DETAIL_RELIEF_SCALE = 1.35;
export const REGION_DETAIL_SKIRT_FLOOR = -0.45;
export const REGION_DETAIL_BACKDROP_Z = -0.62;
export const REGION_DETAIL_CAMERA_FOV = 34;
export const REGION_DETAIL_TILT_DEGREES = 52;
export const REGION_DETAIL_MIN_TILT_DEGREES = 38;
export const REGION_DETAIL_MAX_TILT_DEGREES = 62;
export const REGION_DETAIL_MAX_YAW_DEGREES = 12;
export const REGION_DETAIL_MIN_DISTANCE_SCALE = 0.75;
export const REGION_DETAIL_MAX_DISTANCE_SCALE = 1.6;
export const REGION_DETAIL_TARGET_VERTICES = 150_000;
export const REGION_DETAIL_MAX_VERTICES = 180_000;
export const REGION_DETAIL_TARGET_PADDING = 0.06;
export const REGION_DETAIL_TOP_COLOR = '#4a6350';
export const REGION_DETAIL_SKIRT_COLOR = '#1b2926';

export function isRegionDetailEnabled(search: string): boolean {
  const query = search.startsWith('?') ? search.slice(1) : search;
  return new URLSearchParams(query).get(REGION_DETAIL_FLAG) === '1';
}
