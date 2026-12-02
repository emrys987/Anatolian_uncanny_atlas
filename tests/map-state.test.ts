import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import {
  createInitialMapState,
  filterFolkloreRecords,
  loadPersistedProgress,
  mapReducer,
  savePersistedProgress,
  type MapState,
} from '../src/context/MapReducer';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, String(value)),
  };
}

describe('map state', () => {
  it('opens an entity in its region and marks the visit as discovered', () => {
    const record = folkloreData[0];
    const initial = createInitialMapState(null);
    const next = mapReducer(initial, { type: 'OPEN_RECORD', recordId: record.id, region: record.region });

    expect(next.selectedRecordId).toBe(record.id);
    expect(next.activeRegion).toBe(record.region);
    expect(next.discoveredIds).toContain(record.id);
    expect(next.currentPage).toBe(0);
  });

  it('toggles favorites without mutating the previous state', () => {
    const recordId = folkloreData[0].id;
    const initial = createInitialMapState(null);
    const favorited = mapReducer(initial, { type: 'TOGGLE_FAVORITE', recordId });
    const cleared = mapReducer(favorited, { type: 'TOGGLE_FAVORITE', recordId });

    expect(initial.favoriteIds).toEqual([]);
    expect(favorited.favoriteIds).toContain(recordId);
    expect(cleared.favoriteIds).not.toContain(recordId);
  });

  it('persists only versioned progress and audio preference', () => {
    const storage = memoryStorage();
    const recordId = folkloreData[0].id;
    const state: MapState = {
      ...createInitialMapState(null),
      selectedRecordId: recordId,
      activeRegion: 'ege',
      discoveredIds: [recordId],
      favoriteIds: [recordId],
      audioEnabled: true,
    };

    savePersistedProgress(state, storage);
    const restored = loadPersistedProgress(storage);

    expect(restored.discoveredIds).toEqual([recordId]);
    expect(restored.favoriteIds).toEqual([recordId]);
    expect(restored.audioEnabled).toBe(true);
    expect(storage.getItem('anatolian-tales.progress.v1')).not.toContain('selectedRecordId');
  });

  it('ignores malformed, outdated, and unknown saved records', () => {
    const storage = memoryStorage();
    storage.setItem('anatolian-tales.progress.v1', JSON.stringify({ version: 9, discoveredIds: ['unknown'] }));
    expect(loadPersistedProgress(storage)).toEqual({ discoveredIds: [], favoriteIds: [], audioEnabled: false });
  });

  it('drops saved records that are no longer in the original branch selected set', () => {
    const storage = memoryStorage();
    storage.setItem('anatolian-tales.progress.v1', JSON.stringify({
      version: 1,
      discoveredIds: ['marmara-trakya-bocuk', 'ege-marsik'],
      favoriteIds: ['marmara-trakya-bocuk', 'ege-marsik'],
      audioEnabled: false,
    }));

    expect(loadPersistedProgress(storage)).toEqual({
      discoveredIds: ['marmara-trakya-bocuk'],
      favoriteIds: ['marmara-trakya-bocuk'],
      audioEnabled: false,
    });
  });

  it('combines narrative, confidence, and motif filters', () => {
    const record = folkloreData.find((item) => item.name.includes('Enkebit'));
    expect(record).toBeDefined();
    const results = filterFolkloreRecords(folkloreData, {
      narrativeType: record?.narrativeType ?? 'Tümü',
      confidence: 'Düşük güven',
      motif: record?.motifs[0] ?? null,
    });

    expect(results).toContainEqual(record);
    expect(results.every((item) => item.lowConfidence)).toBe(true);
  });
});
