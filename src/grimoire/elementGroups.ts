import { folkloreData } from '../data/folkloreData';
import type { FolklorRecord, RegionId } from '../types/folklore';

export type ElementKind = 'character' | 'place' | 'lexicon';

export interface StoryRef {
  record: FolklorRecord;
}

export interface ElementGroup {
  elementId: string;
  region: RegionId;
  name: string;
  aliases?: string[];
  kind: ElementKind;
  lowConfidence: boolean;
  stories: StoryRef[];
}

interface ElementDefinition {
  region: RegionId;
  elementId: string;
  name: string;
  kind: ElementKind;
  recordIds: readonly string[];
}

// Only source records that describe the same named entity share a pin.
const elementDefinitions: readonly ElementDefinition[] = [
  {
    region: 'marmara-trakya',
    elementId: 'bocuk-camlica',
    name: 'Bocuk',
    kind: 'character',
    recordIds: ['marmara-trakya-bocuk', 'marmara-trakya-bocuk-karisi-bocuk-cadisi'],
  },
  {
    region: 'guneydogu-anadolu',
    elementId: 'mir-osman',
    name: 'Mir Osman',
    kind: 'character',
    recordIds: [
      'guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi',
      'guneydogu-anadolu-mir-osman-ve-nusaybin-in-cift-kismet-i',
    ],
  },
  {
    region: 'karadeniz',
    elementId: 'tekinsiz-mekan-karadeniz',
    name: 'Tekinsiz mekân',
    kind: 'place',
    recordIds: ['karadeniz-tekinsiz-mekan-memoratlari-dogu-karadeniz-de-yerin-korku-uretmesi'],
  },
  {
    region: 'karadeniz',
    elementId: 'su-kultu-giresun',
    name: 'Su kültü',
    kind: 'place',
    recordIds: ['karadeniz-giresun-su-kultu-ve-su-cevresindeki-sinir-kacinma-motifleri'],
  },
  {
    region: 'ic-anadolu',
    elementId: 'soz-varligi-ic-anadolu',
    name: 'Söz varlığı',
    kind: 'lexicon',
    recordIds: ['ic-anadolu-hortlak-hartlah-hirtlak-obur-ubur-cadi-goncolos-koncalis-concolos-karakoncolos'],
  },
];

const allRegionIds: readonly RegionId[] = [
  'marmara-trakya',
  'ege',
  'akdeniz',
  'ic-anadolu',
  'karadeniz',
  'dogu-anadolu',
  'guneydogu-anadolu',
];

function isLowConfidence(record: FolklorRecord): boolean {
  return record.lowConfidence === true || record.confidence === 'Düşük';
}

function cleanAlias(name: string): string {
  return name.replace(/\s*⚠️/gu, '').trim();
}

function makeGroup(
  definition: ElementDefinition,
  records: readonly FolklorRecord[],
): ElementGroup {
  const stories = records.map((record) => ({ record }));
  const aliases = [...new Set(stories.map(({ record }) => cleanAlias(record.name)))].filter(
    (name) => name !== definition.name,
  );

  return {
    elementId: definition.elementId,
    region: definition.region,
    name: definition.name,
    ...(aliases.length > 0 ? { aliases } : {}),
    kind: definition.kind,
    lowConfidence: stories.length > 0 && stories.every(({ record }) => isLowConfidence(record)),
    stories,
  };
}

export function buildElementGroups(records: readonly FolklorRecord[]): ElementGroup[] {
  const recordsById = new Map(records.map((record) => [record.id, record]));
  const consumedIds = new Set<string>();
  const groups: ElementGroup[] = [];

  for (const definition of elementDefinitions) {
    const stories: FolklorRecord[] = [];
    for (const recordId of definition.recordIds) {
      const record = recordsById.get(recordId);
      if (!record || record.region !== definition.region) continue;
      stories.push(record);
      consumedIds.add(record.id);
    }
    if (stories.length > 0) groups.push(makeGroup(definition, stories));
  }

  const fallbackGroups = new Map<string, { definition: ElementDefinition; record: FolklorRecord }[]>();
  for (const record of records) {
    if (consumedIds.has(record.id)) continue;
    const key = `${record.region}:${record.id}`;
    const definition: ElementDefinition = {
      region: record.region,
      elementId: record.id,
      name: cleanAlias(record.name),
      kind: 'character',
      recordIds: [record.id],
    };
    fallbackGroups.set(key, [{ definition, record }]);
  }

  for (const entries of fallbackGroups.values()) {
    const first = entries[0];
    if (!first) continue;
    groups.push(makeGroup(first.definition, entries.map(({ record }) => record)));
  }

  return groups;
}

export function buildElementGroupIndex(groups: readonly ElementGroup[]): ReadonlyMap<string, ElementGroup> {
  return new Map(groups.flatMap((group) => group.stories.map(({ record }) => [record.id, group] as const)));
}

export function resolveElementGroupsForRecords(
  records: readonly FolklorRecord[],
  index: ReadonlyMap<string, ElementGroup>,
): ElementGroup[] {
  const found = new Map<string, ElementGroup>();
  for (const record of records) {
    const group = index.get(record.id);
    if (group) found.set(group.elementId, group);
  }
  return [...found.values()];
}

export function groupsByRegion(records: readonly FolklorRecord[]): Record<RegionId, ElementGroup[]> {
  const groups = buildElementGroups(records);
  return Object.fromEntries(
    allRegionIds.map((region) => [region, groups.filter((group) => group.region === region)]),
  ) as Record<RegionId, ElementGroup[]>;
}

export const prototypeElementGroups = buildElementGroups(folkloreData);
export const prototypeGroupsByRegion = groupsByRegion(folkloreData);
