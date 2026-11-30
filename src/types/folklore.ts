export type RegionId =
  | 'marmara-trakya'
  | 'ege'
  | 'akdeniz'
  | 'ic-anadolu'
  | 'karadeniz'
  | 'dogu-anadolu'
  | 'guneydogu-anadolu';

export type NarrativeType = 'Memorat' | 'Efsane' | 'Halk İnanışı' | 'Söz Varlığı' | 'Karma';

export type ConfidenceLevel = 'Yüksek' | 'Orta-Yüksek' | 'Orta' | 'Düşük' | 'Karma';

export interface SourceRef {
  index: number;
  label: string;
  url: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  label: string;
  precision: 'place' | 'region';
}

export interface ArtDirection {
  subject: string;
  scene: string;
  illustrationSide: 'top' | 'bottom';
}

export interface FolklorRecord {
  id: string;
  name: string;
  region: RegionId;
  location: string;
  geo: GeoPoint;
  summary: string;
  motifs: string[];
  narrativeTypeRaw: string;
  narrativeType: NarrativeType;
  confidenceRaw: string;
  confidence: ConfidenceLevel;
  sources: SourceRef[];
  variantOf?: string;
  art?: ArtDirection;
  lowConfidence?: boolean;
}

export type NarrativeFilter = NarrativeType | 'Tümü';
export type ConfidenceFilter = 'Tümü' | 'Yüksek güven' | 'Orta güven' | 'Düşük güven';

export interface RegionMeta {
  id: RegionId;
  name: string;
  shortName: string;
  subtitle: string;
  color: string;
  mapPosition: { lat: number; lng: number };
}
