import { folkloreData } from '../../data/folkloreData';
import type { FolklorRecord, RegionId } from '../../types/folklore';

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

// Appendix A is the explicit pin map. Record data remains the read-only source for every story.
const elementDefinitions: readonly ElementDefinition[] = [
  {
    region: 'marmara-trakya', elementId: 'bocuk-camlica', name: 'Bocuk', kind: 'character',
    recordIds: ['marmara-trakya-bocuk', 'marmara-trakya-bocuk-karisi-bocuk-cadisi'],
  },
  { region: 'marmara-trakya', elementId: 'cin-trakya', name: 'Cin', kind: 'character', recordIds: ['marmara-trakya-cin'] },
  { region: 'marmara-trakya', elementId: 'peri-trakya', name: 'Peri', kind: 'character', recordIds: ['marmara-trakya-peri'] },
  { region: 'marmara-trakya', elementId: 'hortlak-gelibolu', name: 'Hortlak', kind: 'character', recordIds: ['marmara-trakya-hortlak'] },
  { region: 'marmara-trakya', elementId: 'karakoncoloz-gelibolu', name: 'Karakoncoloz', kind: 'character', recordIds: ['marmara-trakya-karakoncoloz'] },
  { region: 'marmara-trakya', elementId: 'carsamba-karisi-gelibolu', name: 'Çarşamba karısı', kind: 'character', recordIds: ['marmara-trakya-carsamba-karisi'] },

  { region: 'ege', elementId: 'markut-usak', name: 'Markut / Marsık', kind: 'character', recordIds: ['ege-markut', 'ege-marsik'] },
  { region: 'ege', elementId: 'andik-usak', name: 'Andık', kind: 'character', recordIds: ['ege-andik'] },
  { region: 'ege', elementId: 'cin-usak', name: 'Cin', kind: 'character', recordIds: ['ege-cin'] },
  { region: 'ege', elementId: 'heybeli-aynali', name: 'Heybeli / Aynalı', kind: 'character', recordIds: ['ege-heybeli-aynali'] },
  { region: 'ege', elementId: 'maykil', name: 'Maykıl', kind: 'character', recordIds: ['ege-maykil'] },
  { region: 'ege', elementId: 'sucu-kiz', name: 'Sucu Kız', kind: 'character', recordIds: ['ege-sucu-kiz'] },
  { region: 'ege', elementId: 'sarikli-sultan', name: 'Sarıklı Sultan / Uzun Sultan', kind: 'character', recordIds: ['ege-sarikli-sultan-uzun-sultan'] },
  { region: 'ege', elementId: 'seytan-usak', name: 'Şeytan', kind: 'character', recordIds: ['ege-seytan'] },
  { region: 'ege', elementId: 'ejderha-evran', name: 'Ejderha / Evran', kind: 'character', recordIds: ['ege-ejderha-evran'] },
  { region: 'ege', elementId: 'cadi-hortlak-ege', name: 'Cadı / Hortlak', kind: 'character', recordIds: ['ege-cadi-hortlak'] },
  { region: 'ege', elementId: 'cingene-bohcaci', name: 'Çingene / Bohçacı', kind: 'character', recordIds: ['ege-cingene-bohcaci'] },
  { region: 'ege', elementId: 'arap-mustafa', name: 'Arap Mustafa', kind: 'character', recordIds: ['ege-arap-mustafa'] },
  { region: 'ege', elementId: 'organci-bobrekci', name: 'Organcı / Böbrekçi', kind: 'character', recordIds: ['ege-organci-bobrekci'] },

  {
    region: 'akdeniz', elementId: 'alkarisi-regional', name: 'Alkarısı (Çukurova)', kind: 'character',
    recordIds: [
      'akdeniz-cukurova-alkarisi-lohusa-ve-bebegi-hedefleyen-gece-varligi',
      'akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet',
      'akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus',
    ],
  },
  { region: 'akdeniz', elementId: 'kirk-basmasi-akdeniz', name: 'Albasması / Kırk basması', kind: 'character', recordIds: ['akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi'] },
  { region: 'akdeniz', elementId: 'albis-akdeniz', name: 'Albıs', kind: 'character', recordIds: ['akdeniz-osmaniye-sumbas-cevresinde-albis-genc-kiza-musallat-olan-varlik'] },
  { region: 'akdeniz', elementId: 'hortlak-ceyhan', name: 'Hortlak', kind: 'character', recordIds: ['akdeniz-adana-ceyhan-hortlagi-mezardan-donen-yerel-olu'] },
  { region: 'akdeniz', elementId: 'cin-peri-adana-kulliyat', name: 'Cin / Peri (külliyat)', kind: 'character', recordIds: ['akdeniz-adana-memoratlari-kulliyati-cin-peri-karsilasmalari-icin-dogrulanabilir-ama-ayrintisi-erisilemeyen-kaynak'] },

  {
    region: 'ic-anadolu', elementId: 'at-binen-varlik', name: 'At binen varlık / Yaban adamları', kind: 'character',
    recordIds: ['ic-anadolu-yaban-adamlari', 'ic-anadolu-at-binen-cin'],
  },
  { region: 'ic-anadolu', elementId: 'tanri-misafiri', name: 'Tanrı misafiri / ermiş', kind: 'character', recordIds: ['ic-anadolu-tanri-misafiri-ermis'] },
  { region: 'ic-anadolu', elementId: 'sahmeran', name: 'Şahmeran', kind: 'character', recordIds: ['ic-anadolu-sahmeran'] },
  { region: 'ic-anadolu', elementId: 'soz-varligi-ic-anadolu', name: 'Hortlak/Cadı/Obur', kind: 'lexicon', recordIds: ['ic-anadolu-hortlak-hartlah-hirtlak-obur-ubur-cadi-goncolos-koncalis-concolos-karakoncolos'] },
  { region: 'ic-anadolu', elementId: 'enkebit', name: 'Enkebit', kind: 'character', recordIds: ['ic-anadolu-enkebit'] },
  { region: 'ic-anadolu', elementId: 'hinkir-munkur', name: 'Hınkır Munkur', kind: 'character', recordIds: ['ic-anadolu-hinkir-munkur'] },
  { region: 'ic-anadolu', elementId: 'alkarisi-regional', name: 'Alkarısı / Albastı', kind: 'character', recordIds: ['ic-anadolu-alkarisi-albasti'] },

  {
    region: 'karadeniz', elementId: 'alkarisi-regional', name: 'Alkarısı / Cazi', kind: 'character',
    recordIds: [
      'karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik',
      'karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi',
    ],
  },
  {
    region: 'karadeniz', elementId: 'cadi-obur-karadeniz', name: 'Cadı / Cazu / Obur', kind: 'character',
    recordIds: [
      'karadeniz-giresun-cepni-varyanti-cadi-cazu-cazi-oburun-yeni-doganin-cigerine-veya-kalbine-yonelmesi',
      'karadeniz-trabzon-carsibasi-varyanti-dogum-sonrasi-cadi-obur-tehdidi',
      'karadeniz-bayburt-varyanti-cadi-obur-adlarinin-dogum-ve-yavru-olumu-cevresindeki-kullanimi',
      'karadeniz-artvin-varyanti-cadi-oburun-insan-ve-hayvan-yavrusuna-musallat-olmasi',
    ],
  },
  { region: 'karadeniz', elementId: 'cin-peri-karadeniz', name: 'Cin ve Peri', kind: 'character', recordIds: ['karadeniz-cin-ve-peri-karsilasmalari-tekinsiz-yer-ihlal-ve-ceza-motifi'] },
  { region: 'karadeniz', elementId: 'congolos-karadeniz', name: 'Congolos / Karakoncolos', kind: 'character', recordIds: ['karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi'] },
  { region: 'karadeniz', elementId: 'tekinsiz-mekan-karadeniz', name: 'Tekinsiz mekân', kind: 'place', recordIds: ['karadeniz-tekinsiz-mekan-memoratlari-dogu-karadeniz-de-yerin-korku-uretmesi'] },
  { region: 'karadeniz', elementId: 'su-kultu-giresun', name: 'Su kültü', kind: 'place', recordIds: ['karadeniz-giresun-su-kultu-ve-su-cevresindeki-sinir-kacinma-motifleri'] },

  {
    region: 'dogu-anadolu', elementId: 'alkarisi-regional', name: 'Alkarısı (Doğu)', kind: 'character',
    recordIds: [
      'dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant',
      'dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi',
      'dogu-anadolu-tunceli-cemisgezek-alkarisi-yasli-ve-cirkin-kadin',
    ],
  },
  { region: 'dogu-anadolu', elementId: 'milaketler', name: 'Mılaketler', kind: 'character', recordIds: ['dogu-anadolu-milaketler'] },
  { region: 'dogu-anadolu', elementId: 'kara-kura', name: 'Kara-kura', kind: 'character', recordIds: ['dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik'] },
  {
    region: 'dogu-anadolu', elementId: 'uyku-baskisi-dogu', name: 'Kamos / Karabasan', kind: 'character',
    recordIds: [
      'dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi',
      'dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu',
    ],
  },
  { region: 'dogu-anadolu', elementId: 'at-binen-varlik', name: 'At binen cin', kind: 'character', recordIds: ['dogu-anadolu-at-binen-cin-caferi-turkleri-arasinda-gece-ati-yoran-varlik'] },

  {
    region: 'guneydogu-anadolu', elementId: 'cin-mardin-musallat', name: 'Cin (musallat)', kind: 'character',
    recordIds: [
      'guneydogu-anadolu-evi-ele-geciren-cinler-ve-ezanla-kaybolan-baba-figuru',
      'guneydogu-anadolu-nusaybin-de-yeni-gelinin-kiyafetlerini-kirleten-cinler',
      'guneydogu-anadolu-baskavak-ta-yarali-kiz-ve-demirden-korkan-cinler',
      'guneydogu-anadolu-kur-an-in-yaninda-susan-ve-cengelli-igneyle-yakalanan-cinler',
      'guneydogu-anadolu-lohusanin-koyunlar-arasindaki-golge-tarafindan-ele-gecirilmesi',
      'guneydogu-anadolu-tandira-sicak-su-doken-kadinin-carpilmasi',
      'guneydogu-anadolu-ayi-kiligindaki-cinin-magaraya-kacirdigi-kiz',
    ],
  },
  {
    region: 'guneydogu-anadolu', elementId: 'mir-osman', name: 'Mir Osman', kind: 'character',
    recordIds: ['guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi', 'guneydogu-anadolu-mir-osman-ve-nusaybin-in-cift-kismet-i'],
  },
  { region: 'guneydogu-anadolu', elementId: 'hacire', name: 'Hacire', kind: 'character', recordIds: ['guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin'] },
  { region: 'guneydogu-anadolu', elementId: 'pirabok', name: 'Pirabok', kind: 'character', recordIds: ['guneydogu-anadolu-pirabok-un-firat-a-donusu-ve-cin-ailesi-tarafindan-parcalanmasi'] },
  { region: 'guneydogu-anadolu', elementId: 'ganim', name: 'Ğanim', kind: 'character', recordIds: ['guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik'] },
  { region: 'guneydogu-anadolu', elementId: 'sevresk', name: 'Şevresk', kind: 'character', recordIds: ['guneydogu-anadolu-sevresk-in-gece-kapi-calmasi-ve-odunlarin-sicramasi'] },
  { region: 'guneydogu-anadolu', elementId: 'kedi-mezar-bekcisi', name: 'Kedi biçimli mezar bekçisi', kind: 'character', recordIds: ['guneydogu-anadolu-kedi-bicimli-mezar-bekcisi'] },
  { region: 'guneydogu-anadolu', elementId: 'mir-arap-sandik', name: 'Mir Arap / Sandık', kind: 'character', recordIds: ['guneydogu-anadolu-mir-arap-in-sandigi-ve-hazineyi-koruyan-yilan'] },
  { region: 'guneydogu-anadolu', elementId: 'falci-cini', name: 'Falcı cini', kind: 'character', recordIds: ['guneydogu-anadolu-erkek-sesiyle-buyu-bozan-falci-ve-gorunmeyen-yardimci'] },
  { region: 'guneydogu-anadolu', elementId: 'serce-ruhlar', name: 'Serçe ruhlar', kind: 'character', recordIds: ['guneydogu-anadolu-olen-cocuklarin-serce-olarak-donusu'] },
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

export function groupsByRegion(records: readonly FolklorRecord[]): Record<RegionId, ElementGroup[]> {
  const groups = buildElementGroups(records);
  return Object.fromEntries(
    allRegionIds.map((region) => [region, groups.filter((group) => group.region === region)]),
  ) as Record<RegionId, ElementGroup[]>;
}

export const prototypeElementGroups = buildElementGroups(folkloreData);
export const prototypeGroupsByRegion = groupsByRegion(folkloreData);
