export type CoastProbeCoordinate = readonly [longitude: number, latitude: number];
export type CoastProbeRing = readonly CoastProbeCoordinate[];

export interface TerrainCoastProbePoint {
  latitude: number;
  longitude: number;
  x: number;
  y: number;
  wallEndX: number;
  wallEndY: number;
  wallSpanPixels: number;
  depth: number;
  visible: boolean;
}

export interface TerrainCoastProbe {
  width: number;
  height: number;
  points: readonly TerrainCoastProbePoint[];
}

const SOUTHERN_SEA_COAST_EAST_LIMIT = 36.7;

declare global {
  interface Window {
    __terrainCoastProbe?: TerrainCoastProbe;
  }
}

export function isTerrainDebugEnabled(search: string): boolean {
  return new URLSearchParams(search).get('debug') === 'terrain';
}

export function createSouthernCoastProbeLocations(rings: readonly CoastProbeRing[], count = 64): Array<{ latitude: number; longitude: number }> {
  if (!Number.isInteger(count) || count < 1) throw new Error('Coast probe count must be a positive integer.');
  const southern = rings.flatMap((ring) => Array.from({ length: Math.max(0, ring.length - 1) }, (_, index) => {
    const start = ring[index];
    const end = ring[index + 1];
    if (!start || !end) return null;
    const longitude = (start[0] + end[0]) * 0.5;
    const latitude = (start[1] + end[1]) * 0.5;
    // East of this point, the southern outline is the Syria/Iraq land border.
    return latitude < 37.5 && longitude < SOUTHERN_SEA_COAST_EAST_LIMIT ? { latitude, longitude } : null;
  }).filter((point): point is { latitude: number; longitude: number } => point !== null));
  const sampleCount = Math.min(count, southern.length);
  if (sampleCount === 0) return [];
  return Array.from({ length: sampleCount }, (_, index) => {
    return southern[Math.floor(index * southern.length / sampleCount)]!;
  });
}
