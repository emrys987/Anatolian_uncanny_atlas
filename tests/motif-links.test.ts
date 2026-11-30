import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { findMotifRecords } from '../src/map/motif-links';

describe('motif cross references', () => {
  it('finds records with the same motif across all regions', () => {
    const matches = findMotifRecords(folkloreData, 'gece baskını');
    expect(matches).toHaveLength(3);
    expect(new Set(matches.map((record) => record.region))).toEqual(new Set(['marmara-trakya', 'akdeniz', 'dogu-anadolu']));
  });

  it('matches Turkish letter casing and returns no records when no motif is selected', () => {
    expect(findMotifRecords(folkloreData, 'GECE BASKINI')).toHaveLength(3);
    expect(findMotifRecords(folkloreData, null)).toEqual([]);
  });
});
