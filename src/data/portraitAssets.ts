export interface PortraitAssetDefinition {
  id: string;
  name: string;
  sourceDescription: string;
  stage: 'sample';
  recordIds: readonly string[];
}

const sharedAlkarisiRecordIds = [
  'akdeniz-cukurova-alkarisi-lohusa-ve-bebegi-hedefleyen-gece-varligi',
  'akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet',
  'akdeniz-osmaniye-sumbas-cevresinde-albis-genc-kiza-musallat-olan-varlik',
  'ic-anadolu-alkarisi-albasti',
  'karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik',
  'karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi',
  'dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant',
  'dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi',
  'dogu-anadolu-tunceli-cemisgezek-alkarisi-yasli-ve-cirkin-kadin',
] as const;

// Portraits can be shared while the underlying regional records and their stories stay separate.
const portraitIdsByRecordId: Readonly<Record<string, string>> = {
  'marmara-trakya-bocuk': 'bocuk',
  'dogu-anadolu-milaketler': 'milaketler',
  ...Object.fromEntries(sharedAlkarisiRecordIds.map((recordId) => [recordId, 'alkarisi'])),
};

export const portraitAssets = {
  bocuk: {
    id: 'bocuk',
    name: 'Bocuk',
    sourceDescription: 'descriptions.md §01',
    stage: 'sample',
    recordIds: ['marmara-trakya-bocuk'],
  },
  alkarisi: {
    id: 'alkarisi',
    name: 'Alkarısı',
    sourceDescription: 'descriptions.md §18 and related regional entries',
    stage: 'sample',
    recordIds: sharedAlkarisiRecordIds,
  },
  milaketler: {
    id: 'milaketler',
    name: 'Mılaketler',
    sourceDescription: 'descriptions.md §30',
    stage: 'sample',
    recordIds: ['dogu-anadolu-milaketler'],
  },
} as const satisfies Readonly<Record<string, PortraitAssetDefinition>>;

export function portraitIdForRecord(recordId: string): string {
  return portraitIdsByRecordId[recordId] ?? recordId;
}

export function portraitAssetPathForRecord(recordId: string): string | undefined {
  const portraitId = portraitIdForRecord(recordId);
  return Object.prototype.hasOwnProperty.call(portraitAssets, portraitId)
    ? `/art/portre/${portraitId}.svg`
    : undefined;
}

