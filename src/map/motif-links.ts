import type { FolklorRecord } from '../types/folklore';

export function findMotifRecords(records: readonly FolklorRecord[], motif: string | null): FolklorRecord[] {
  if (!motif) return [];
  const target = motif.toLocaleLowerCase('tr-TR');
  return records.filter((record) => record.motifs.some((entry) => entry.toLocaleLowerCase('tr-TR') === target));
}
