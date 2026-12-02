import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { activeFolkloreData } from '../data/activeFolkloreData';
import type {
  ConfidenceFilter,
  FolklorRecord,
  NarrativeFilter,
  RegionId,
} from '../types/folklore';

export const PERSISTENCE_KEY = 'anatolian-tales.progress.v1';

export interface MapState {
  activeRegion: RegionId | null;
  selectedRecordId: string | null;
  currentPage: number;
  narrativeFilter: NarrativeFilter;
  confidenceFilter: ConfidenceFilter;
  motifFilter: string | null;
  discoveredIds: string[];
  favoriteIds: string[];
  audioEnabled: boolean;
}

export interface MapFilters {
  narrativeType: NarrativeFilter;
  confidence: ConfidenceFilter;
  motif: string | null;
  region?: RegionId | null;
}

export interface PersistedProgress {
  discoveredIds: string[];
  favoriteIds: string[];
  audioEnabled: boolean;
}

export type MapAction =
  | { type: 'SET_REGION'; region: RegionId }
  | { type: 'RETURN_OVERVIEW' }
  | { type: 'OPEN_RECORD'; recordId: string; region: RegionId }
  | { type: 'CLOSE_RECORD' }
  | { type: 'SET_PAGE'; page: number }
  | { type: 'SET_NARRATIVE_FILTER'; filter: NarrativeFilter }
  | { type: 'SET_CONFIDENCE_FILTER'; filter: ConfidenceFilter }
  | { type: 'SET_MOTIF_FILTER'; motif: string | null }
  | { type: 'TOGGLE_FAVORITE'; recordId: string }
  | { type: 'TOGGLE_DISCOVERED'; recordId: string }
  | { type: 'SET_AUDIO_ENABLED'; enabled: boolean };

interface MapContextValue {
  state: MapState;
  dispatch: Dispatch<MapAction>;
}

const MapContext = createContext<MapContextValue | null>(null);
const knownRecordIds = new Set(activeFolkloreData.map((record) => record.id));

function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function keepKnownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && knownRecordIds.has(entry)))];
}

function emptyProgress(): PersistedProgress {
  return { discoveredIds: [], favoriteIds: [], audioEnabled: false };
}

export function loadPersistedProgress(storage: Storage | null = browserStorage()): PersistedProgress {
  if (!storage) return emptyProgress();
  try {
    const raw = storage.getItem(PERSISTENCE_KEY);
    if (!raw) return emptyProgress();
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed) || parsed['version'] !== 1) return emptyProgress();
    return {
      discoveredIds: keepKnownIds(parsed['discoveredIds']),
      favoriteIds: keepKnownIds(parsed['favoriteIds']),
      audioEnabled: parsed['audioEnabled'] === true,
    };
  } catch {
    return emptyProgress();
  }
}

export function savePersistedProgress(state: MapState, storage: Storage | null = browserStorage()): void {
  if (!storage) return;
  const payload = {
    version: 1,
    discoveredIds: keepKnownIds(state.discoveredIds),
    favoriteIds: keepKnownIds(state.favoriteIds),
    audioEnabled: state.audioEnabled,
  };
  try {
    storage.setItem(PERSISTENCE_KEY, JSON.stringify(payload));
  } catch {
    // Private browsing and storage quotas can disable persistence; the session still works.
  }
}

export function createInitialMapState(storage: Storage | null = browserStorage()): MapState {
  const progress = loadPersistedProgress(storage);
  return {
    activeRegion: null,
    selectedRecordId: null,
    currentPage: 0,
    narrativeFilter: 'Tümü',
    confidenceFilter: 'Tümü',
    motifFilter: null,
    discoveredIds: progress.discoveredIds,
    favoriteIds: progress.favoriteIds,
    audioEnabled: progress.audioEnabled,
  };
}

export function mapReducer(state: MapState, action: MapAction): MapState {
  switch (action.type) {
    case 'SET_REGION':
      return { ...state, activeRegion: action.region, selectedRecordId: null, currentPage: 0 };
    case 'RETURN_OVERVIEW':
      return { ...state, activeRegion: null, selectedRecordId: null, currentPage: 0 };
    case 'OPEN_RECORD':
      return {
        ...state,
        activeRegion: action.region,
        selectedRecordId: action.recordId,
        currentPage: 0,
        discoveredIds: state.discoveredIds.includes(action.recordId)
          ? state.discoveredIds
          : [...state.discoveredIds, action.recordId],
      };
    case 'CLOSE_RECORD':
      return { ...state, selectedRecordId: null, currentPage: 0 };
    case 'SET_PAGE':
      return { ...state, currentPage: Math.max(0, Math.floor(action.page)) };
    case 'SET_NARRATIVE_FILTER':
      return { ...state, narrativeFilter: action.filter };
    case 'SET_CONFIDENCE_FILTER':
      return { ...state, confidenceFilter: action.filter };
    case 'SET_MOTIF_FILTER':
      return { ...state, motifFilter: action.motif };
    case 'TOGGLE_FAVORITE':
      return {
        ...state,
        favoriteIds: state.favoriteIds.includes(action.recordId)
          ? state.favoriteIds.filter((recordId) => recordId !== action.recordId)
          : [...state.favoriteIds, action.recordId],
      };
    case 'TOGGLE_DISCOVERED':
      return {
        ...state,
        discoveredIds: state.discoveredIds.includes(action.recordId)
          ? state.discoveredIds.filter((recordId) => recordId !== action.recordId)
          : [...state.discoveredIds, action.recordId],
      };
    case 'SET_AUDIO_ENABLED':
      return { ...state, audioEnabled: action.enabled };
    default:
      return state;
  }
}

function normalizeText(value: string): string {
  return value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/gu, '');
}

function passesConfidenceFilter(record: FolklorRecord, filter: ConfidenceFilter): boolean {
  if (filter === 'Tümü') return true;
  if (filter === 'Yüksek güven') return record.confidence === 'Yüksek';
  if (filter === 'Orta güven') {
    return record.confidence === 'Orta' || record.confidence === 'Orta-Yüksek'
      || (record.confidence === 'Karma' && record.lowConfidence !== true);
  }
  return record.lowConfidence === true || record.confidence === 'Düşük';
}

export function filterFolkloreRecords(records: readonly FolklorRecord[], filters: MapFilters): FolklorRecord[] {
  const motifNeedle = filters.motif ? normalizeText(filters.motif) : null;
  return records.filter((record) => {
    if (filters.region && record.region !== filters.region) return false;
    if (filters.narrativeType !== 'Tümü' && record.narrativeType !== filters.narrativeType) return false;
    if (!passesConfidenceFilter(record, filters.confidence)) return false;
    if (motifNeedle && !record.motifs.some((motif) => normalizeText(motif).includes(motifNeedle))) return false;
    return true;
  });
}

export function MapProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(mapReducer, undefined, () => createInitialMapState());

  useEffect(() => {
    savePersistedProgress(state);
  }, [state.discoveredIds, state.favoriteIds, state.audioEnabled]);

  return <MapContext.Provider value={{ state, dispatch }}>{children}</MapContext.Provider>;
}

export function useMap(): MapContextValue {
  const value = useContext(MapContext);
  if (!value) throw new Error('useMap must be used inside MapProvider.');
  return value;
}
