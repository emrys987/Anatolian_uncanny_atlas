import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { buildElementGroups, groupsByRegion } from '../src/prototype/grimoire/elementGroups';

describe('isolated grimoire element groups', () => {
  it('assigns every source record to exactly one pin without changing its record', () => {
    const groups = buildElementGroups(folkloreData);
    const assignedRecords = groups.flatMap((group) => group.stories.map(({ record }) => record));

    expect(assignedRecords).toHaveLength(71);
    expect(new Set(assignedRecords.map((record) => record.id)).size).toBe(71);
    expect(assignedRecords.map((record) => record.id).sort()).toEqual(
      folkloreData.map((record) => record.id).sort(),
    );
    expect(assignedRecords.find((record) => record.id === 'marmara-trakya-bocuk')).toBe(
      folkloreData.find((record) => record.id === 'marmara-trakya-bocuk'),
    );
  });

  it('keeps both Bocuk records distinct and ordered under one pin', () => {
    const bocuk = groupsByRegion(folkloreData)['marmara-trakya'].find(
      (group) => group.elementId === 'bocuk-camlica',
    );

    expect(bocuk?.name).toBe('Bocuk');
    expect(bocuk?.aliases).toContain('Bocuk karısı / Bocuk cadısı');
    expect(bocuk?.stories.map(({ record }) => record.id)).toEqual([
      'marmara-trakya-bocuk',
      'marmara-trakya-bocuk-karisi-bocuk-cadisi',
    ]);
    expect(bocuk?.stories[0]?.record).not.toBe(bocuk?.stories[1]?.record);
  });

  it('separates shared regional families by region and marks only wholly low-confidence pins', () => {
    const grouped = groupsByRegion(folkloreData);
    const familyRegions = ['akdeniz', 'ic-anadolu', 'karadeniz', 'dogu-anadolu'] as const;
    const regionalGroups = familyRegions.map((region) =>
      grouped[region].find((group) => group.elementId === 'alkarisi-regional'),
    );

    expect(regionalGroups.every(Boolean)).toBe(true);
    expect(regionalGroups.map((group) => group?.region)).toEqual(familyRegions);
    expect(regionalGroups.map((group) => group?.stories.length)).toEqual([3, 1, 2, 3]);
    expect(grouped['ic-anadolu'].find((group) => group.elementId === 'enkebit')?.lowConfidence).toBe(true);
    expect(grouped['marmara-trakya'].find((group) => group.elementId === 'bocuk-camlica')?.lowConfidence).toBe(false);
  });

  it('labels places and lexicon pins with their corresponding kinds', () => {
    const grouped = groupsByRegion(folkloreData);

    expect(grouped.karadeniz.find((group) => group.elementId === 'tekinsiz-mekan-karadeniz')?.kind).toBe('place');
    expect(grouped['ic-anadolu'].find((group) => group.elementId === 'soz-varligi-ic-anadolu')?.kind).toBe('lexicon');
  });
});
