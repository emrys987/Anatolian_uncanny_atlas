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

const portraitFilesById: Readonly<Record<string, string>> = {
  'bocuk-user': 'bocuk-user.png',
  'hortlak-user': 'hortlak-user.png',
  'karakoncoloz-user': 'karakoncoloz-user.png',
  'carsamba-karisi-user': 'carsamba-karisi-user.png',
  'sahmeran-user': 'sahmeran-user.png',
  'sarikli-sultan-user': 'sarikli-sultan-user.png',
  'kara-kura-user': 'kara-kura-user.png',
  'karabasan-user': 'karabasan-user.png',
  'kirk-basmisi-user': 'kirk-basmisi-user.png',
  'andik-user': 'andik-user.png',
  'bohcaci-user': 'bohcaci-user.png',
  'at-binen-cin-user': 'at-binen-cin-user.png',
  'alkusu-user': 'alkusu-user.png',
  'hacire-user': 'hacire-user.png',
  'mir-osman-user': 'mir-osman-user.png',
  'alkarisi-user': 'alkarisi-user.png',
  milaketler: 'milaketler.svg',
};

export function portraitAssetPathForRecord(recordId: string): string | undefined {
  const portraitId = portraitIdsByRecordId[recordId] ?? recordId;
  const file = portraitFilesById[portraitId];
  return file ? `${import.meta.env.BASE_URL}art/portre/${file}` : undefined;
}
