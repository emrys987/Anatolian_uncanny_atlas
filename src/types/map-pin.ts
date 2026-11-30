import type { FolklorRecord, GeoPoint, RegionId } from './folklore';

export interface MapPin {
  id: string;
  region: RegionId;
  name: string;
  kind: 'character' | 'place' | 'lexicon';
  anchor: GeoPoint;
  records: readonly FolklorRecord[];
}
