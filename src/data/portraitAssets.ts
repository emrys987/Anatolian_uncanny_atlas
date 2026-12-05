export interface PortraitAssetDefinition {
  id: string;
  name: string;
  stage: 'sample';
  file: string;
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
  'marmara-trakya-bocuk': 'bocuk-user',
  'marmara-trakya-hortlak': 'hortlak-user',
  'marmara-trakya-karakoncoloz': 'karakoncoloz-user',
  'karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi': 'karakoncoloz-user',
  'marmara-trakya-carsamba-karisi': 'carsamba-karisi-user',
  'ic-anadolu-sahmeran': 'sahmeran-user',
  'ege-sarikli-sultan-uzun-sultan': 'sarikli-sultan-user',
  'dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik': 'kara-kura-user',
  'dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu': 'karabasan-user',
  'akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi': 'kirk-basmisi-user',
  'ege-andik': 'andik-user',
  'ege-cingene-bohcaci': 'bohcaci-user',
  'ic-anadolu-at-binen-cin': 'at-binen-cin-user',
  'akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus': 'alkusu-user',
  'guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin': 'hacire-user',
  'guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik': 'alkarisi-user',
  'guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi': 'mir-osman-user',
  'dogu-anadolu-milaketler': 'milaketler',
  ...Object.fromEntries(sharedAlkarisiRecordIds.map((recordId) => [recordId, 'alkarisi-user'])),
};

export const portraitAssets = {
  bocuk: {
    id: 'bocuk',
    name: 'Bocuk',
    stage: 'sample',
    file: 'bocuk.svg',
    recordIds: ['marmara-trakya-bocuk'],
  },
  alkarisi: {
    id: 'alkarisi',
    name: 'Alkarısı',
    stage: 'sample',
    file: 'alkarisi.svg',
    recordIds: sharedAlkarisiRecordIds,
  },
  milaketler: {
    id: 'milaketler',
    name: 'Mılaketler',
    stage: 'sample',
    file: 'milaketler.svg',
    recordIds: ['dogu-anadolu-milaketler'],
  },
  'bocuk-user': {
    id: 'bocuk-user',
    name: 'Bocuk',
    stage: 'sample',
    file: 'bocuk-user.png',
    recordIds: ['marmara-trakya-bocuk'],
  },
  'hortlak-user': {
    id: 'hortlak-user',
    name: 'Hortlak',
    stage: 'sample',
    file: 'hortlak-user.png',
    recordIds: ['marmara-trakya-hortlak'],
  },
  'karakoncoloz-user': {
    id: 'karakoncoloz-user',
    name: 'Karakoncoloz',
    stage: 'sample',
    file: 'karakoncoloz-user.png',
    recordIds: [
      'marmara-trakya-karakoncoloz',
      'karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi',
    ],
  },
  'carsamba-karisi-user': {
    id: 'carsamba-karisi-user',
    name: 'Çarşamba karısı',
    stage: 'sample',
    file: 'carsamba-karisi-user.png',
    recordIds: ['marmara-trakya-carsamba-karisi'],
  },
  'sahmeran-user': {
    id: 'sahmeran-user',
    name: 'Şahmeran',
    stage: 'sample',
    file: 'sahmeran-user.png',
    recordIds: ['ic-anadolu-sahmeran'],
  },
  'sarikli-sultan-user': {
    id: 'sarikli-sultan-user',
    name: 'Sarıklı Sultan',
    stage: 'sample',
    file: 'sarikli-sultan-user.png',
    recordIds: ['ege-sarikli-sultan-uzun-sultan'],
  },
  'kara-kura-user': {
    id: 'kara-kura-user',
    name: 'Kara-Kura',
    stage: 'sample',
    file: 'kara-kura-user.png',
    recordIds: ['dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik'],
  },
  'karabasan-user': {
    id: 'karabasan-user',
    name: 'Karabasan',
    stage: 'sample',
    file: 'karabasan-user.png',
    recordIds: ['dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu'],
  },
  'kirk-basmisi-user': {
    id: 'kirk-basmisi-user',
    name: 'Kırk Basması',
    stage: 'sample',
    file: 'kirk-basmisi-user.png',
    recordIds: ['akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi'],
  },
  'andik-user': {
    id: 'andik-user',
    name: 'Andık',
    stage: 'sample',
    file: 'andik-user.png',
    recordIds: ['ege-andik'],
  },
  'bohcaci-user': {
    id: 'bohcaci-user',
    name: 'Bohçacı',
    stage: 'sample',
    file: 'bohcaci-user.png',
    recordIds: ['ege-cingene-bohcaci'],
  },
  'at-binen-cin-user': {
    id: 'at-binen-cin-user',
    name: 'At Binen Cin',
    stage: 'sample',
    file: 'at-binen-cin-user.png',
    recordIds: ['ic-anadolu-at-binen-cin'],
  },
  'alkusu-user': {
    id: 'alkusu-user',
    name: 'Alkuşu',
    stage: 'sample',
    file: 'alkusu-user.png',
    recordIds: ['akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus'],
  },
  'hacire-user': {
    id: 'hacire-user',
    name: 'Hacire',
    stage: 'sample',
    file: 'hacire-user.png',
    recordIds: ['guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin'],
  },
  'mir-osman-user': {
    id: 'mir-osman-user',
    name: 'Mir Osman',
    stage: 'sample',
    file: 'mir-osman-user.png',
    recordIds: ['guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi'],
  },
  'alkarisi-user': {
    id: 'alkarisi-user',
    name: 'Alkarısı',
    stage: 'sample',
    file: 'alkarisi-user.png',
    recordIds: [...sharedAlkarisiRecordIds, 'guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik'],
  },
} as const satisfies Readonly<Record<string, PortraitAssetDefinition>>;

export function portraitIdForRecord(recordId: string): string {
  return portraitIdsByRecordId[recordId] ?? recordId;
}

export function portraitAssetPathForRecord(recordId: string): string | undefined {
  const portraitId = portraitIdForRecord(recordId);
  return Object.prototype.hasOwnProperty.call(portraitAssets, portraitId)
    ? `/art/portre/${portraitAssets[portraitId as keyof typeof portraitAssets].file}`
    : undefined;
}

