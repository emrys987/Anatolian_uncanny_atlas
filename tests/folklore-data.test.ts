import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFolkloreSource, slugFor } from '../scripts/folklore-source.mjs';
import { folkloreData } from '../src/data/folkloreData';

const root = resolve(import.meta.dirname, '..');
const sourceText = readFileSync(resolve(root, 'anadolu-korku-hikayeleri-derlemesi.md'), 'utf8');
const expectedCounts = {
  'marmara-trakya': 7,
  ege: 14,
  akdeniz: 7,
  'ic-anadolu': 8,
  karadeniz: 10,
  'dogu-anadolu': 8,
  'guneydogu-anadolu': 17,
} as const;

describe('folklore corpus', () => {
  it('contains the 71 source records in their stated regions', () => {
    expect(folkloreData).toHaveLength(71);
    for (const [region, count] of Object.entries(expectedCounts)) {
      expect(folkloreData.filter((record) => record.region === region)).toHaveLength(count);
    }
  });

  it('preserves each source record’s text and references during normalization', () => {
    const parsed = parseFolkloreSource(sourceText);
    expect(parsed).toHaveLength(71);

    for (const sourceRecord of parsed) {
      const record = folkloreData.find((candidate) => candidate.id === slugFor(sourceRecord));
      expect(record, `missing normalized record: ${sourceRecord.name}`).toBeDefined();
      expect(record?.name).toBe(sourceRecord.name);
      expect(record?.location).toBe(sourceRecord.location);
      expect(record?.summary).toBe(sourceRecord.summary);
      expect(record?.narrativeTypeRaw).toBe(sourceRecord.narrativeTypeRaw);
      expect(record?.confidenceRaw).toBe(sourceRecord.confidenceRaw);
      expect(record?.motifs).toEqual(sourceRecord.motifs);
      expect(record?.sources.map((source) => source.url)).toEqual(sourceRecord.sources.map((source) => source.url));
    }
  });

  it('keeps named records and source locations distinct', () => {
    const names = new Set(folkloreData.map((record) => record.name));
    expect(names.has('Bocuk')).toBe(true);
    expect(names.has('Bocuk karısı / Bocuk cadısı')).toBe(true);
    expect(names.has('Markut')).toBe(true);
    expect(names.has('Marsık')).toBe(true);
    expect(new Set(folkloreData.map((record) => record.id)).size).toBe(folkloreData.length);
    expect(folkloreData.filter((record) => record.name === 'Bocuk').length).toBe(1);
    expect(folkloreData.filter((record) => record.name === 'Bocuk karısı / Bocuk cadısı').length).toBe(1);
    expect(folkloreData.find((record) => record.name === 'Markut')?.id)
      .not.toBe(folkloreData.find((record) => record.name === 'Marsık')?.id);
  });

  it('marks unverified candidates and region-level map positions explicitly', () => {
    const enkebit = folkloreData.find((record) => record.name.includes('Enkebit'));
    const hınkır = folkloreData.find((record) => record.name.includes('Hınkır Munkur'));
    const broadLocation = folkloreData.find((record) => record.location.includes('İç Anadolu’ya ait olduğu açıkça belirtilmez'));

    expect(enkebit?.lowConfidence).toBe(true);
    expect(hınkır?.lowConfidence).toBe(true);
    expect(broadLocation?.geo.precision).toBe('region');
  });

  it('keeps every source URL clickable and every record usable without listed motifs', () => {
    for (const record of folkloreData) {
      expect(record.name.trim().length).toBeGreaterThan(0);
      expect(record.location.trim().length).toBeGreaterThan(0);
      expect(record.summary.trim().length).toBeGreaterThan(0);
      expect(record.sources.length).toBeGreaterThan(0);
      expect(record.sources.every((source) => /^https?:\/\//.test(source.url))).toBe(true);
      expect(Array.isArray(record.motifs)).toBe(true);
    }
  });
});
