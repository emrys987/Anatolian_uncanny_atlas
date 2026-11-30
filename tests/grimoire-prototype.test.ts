import { describe, expect, it } from 'vitest';
import { folkloreData } from '../src/data/folkloreData';
import { buildElementGroupIndex, buildElementGroups, groupsByRegion, resolveElementGroupsForRecords } from '../src/grimoire/elementGroups';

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

  it('keeps regional families on separate source-record pins and marks low-confidence pins', () => {
    const grouped = groupsByRegion(folkloreData);
    const regionalRecordIds = [
      'akdeniz-cukurova-alkarisi-lohusa-ve-bebegi-hedefleyen-gece-varligi',
      'akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet',
      'ic-anadolu-alkarisi-albasti',
      'karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik',
      'karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi',
      'dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant',
      'dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi',
      'dogu-anadolu-tunceli-cemisgezek-alkarisi-yasli-ve-cirkin-kadin',
    ];
    const regionalGroups = regionalRecordIds.map((recordId) =>
      Object.values(grouped).flat().find((group) => group.elementId === recordId),
    );

    expect(regionalGroups.every(Boolean)).toBe(true);
    expect(regionalGroups.map((group) => group?.stories.length)).toEqual(regionalRecordIds.map(() => 1));
    expect(grouped['ic-anadolu'].find((group) => group.elementId === 'ic-anadolu-enkebit')?.lowConfidence).toBe(true);
    expect(grouped['marmara-trakya'].find((group) => group.elementId === 'bocuk-camlica')?.lowConfidence).toBe(false);
  });

  it('labels places and lexicon pins with their corresponding kinds', () => {
    const grouped = groupsByRegion(folkloreData);

    expect(grouped.karadeniz.find((group) => group.elementId === 'tekinsiz-mekan-karadeniz')?.kind).toBe('place');
    expect(grouped['ic-anadolu'].find((group) => group.elementId === 'soz-varligi-ic-anadolu')?.kind).toBe('lexicon');
  });

  it('keeps different entities at a shared coordinate in separate one-story groups', () => {
    const groups = buildElementGroups(folkloreData);
    const index = buildElementGroupIndex(groups);
    const bocukRecords = folkloreData.filter((record) => record.id.startsWith('marmara-trakya-bocuk'));
    const egeCluster = folkloreData.filter((record) =>
      record.region === 'ege' && record.geo.lat.toFixed(2) === '38.68' && record.geo.lng.toFixed(2) === '29.42',
    );

    const bocukPinGroups = resolveElementGroupsForRecords(bocukRecords, index);
    expect(bocukPinGroups).toHaveLength(1);
    expect(bocukPinGroups[0]?.stories.map(({ record }) => record.id)).toEqual(bocukRecords.map((record) => record.id));

    const egePinGroups = resolveElementGroupsForRecords(egeCluster, index);
    expect(egePinGroups.map((group) => group.elementId)).toEqual(egeCluster.map((record) => record.id));
    expect(egePinGroups.every((group) => group.stories.length === 1)).toBe(true);
  });
});
