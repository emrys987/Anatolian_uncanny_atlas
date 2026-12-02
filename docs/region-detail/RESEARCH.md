# Bölge detayı — araştırma notları

Tarih: 2026-12-03

## Resmî Runeterra haritasından üç gözlem

1. Dünya haritası, karanlık deniz üzerinde boyalı kara kütleleri ve bölge armalarıyla tek bir genel bakış sunuyor.
2. Bir bölge arması seçildiğinde sembol, ad, kısa alt başlık, özellikler, anlatı metni ve bağlantıları içeren ayrı bir bilgi paneli açılıyor.
3. Bölge paneli portreler ve öne çıkan içerik kartlarıyla haritadaki keşfi editoryal içeriğe bağlıyor.

Kaynak: [Map of Runeterra](https://map.leagueoflegends.com/en_US), 2026-12-03 tarihinde etkileşimli olarak incelendi. Bu gözlemler görsel ve etkileşim referansıdır; Anadolu folklor içeriği için kaynak oluşturmaz.

## Airtight vaka çalışması

Airtight, Map of Runeterra'yı React/WebGL ile yapılmış animasyonlu 3D harita olarak tanımlıyor. Proje notlarında döşemeli harita görselleri, dinamik heightmap'ler, özel shader efektleri ve etkileşimli ses belirtiliyor. Bu, harita yüzeyi ve atmosferi için uygulanabilir örnektir; bu fazda uygulamanın arayüzü veya ses sistemi değiştirilmez.

Kaynak: [Airtight — Map of Runeterra](https://airtight.cc/projects/runeterra/).

## Veri ve koordinat kaynağı

- Projedeki `assets/dem/turkey-srtm-source.tif`, EPSG:4326 ve EGM96 metre değerleriyle hizalı 2048×864 birleşik rasterdır. `assets/dem/srtm-manifest.json`, bu türevin 117 SRTM karosundan üretildiğini bildiriyor.
- Ham HGT içerikleri mevcut SRTM üretiminde bellekte işleniyor, depoda saklanmıyor. Birleşik rasterı 2048–3072 px bölge dokusuna büyütmek yeni yükselti ayrıntısı sağlamaz. Bölgesel üretim ham SRTM 1 arc-second HGT karolarını indirip `assets/dem/.cache/` altında tutmalıdır.
- USGS, SRTM 1 arc-second Global verisini yaklaşık 30 m aralıklı, WGS84 yatay datumlu ve EGM96 düşey datumlu olarak listeliyor; bazı karolarda boşluk bulunabileceğini de belirtiyor. [USGS SRTM ürün bilgisi](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm?qt-science_center_objects=0).
- Bölge sınırları `src/data/geo/regions.geo.json` içinden alınır. `src/map/geo-core.mjs` içindeki `toWorld`/`toGeo` projeksiyonu (equirectangular, 39° enlem ölçeği) ve `scripts/geo-bounds.mjs` raster dönüşümü mevcut harita ile hizayı korur.
- Nehir girdisi `src/map/river-paths.json` içindeki beş vektör akışıdır; faz 1 yeni akış veya folklor iddiası eklemez.
- Mevcut albedo kaynağı `assets/turkey-color-source.png` (2730×1536 RGB). Renk işleme ve doğrulama için `scripts/align-color-map.mjs` ile `scripts/verify-albedo-fidelity.mjs` desenleri kullanılmalıdır.

## Teknik kararlar

- Üretim çevrimdışı doku varlıkları üretir; faz 1'de harita katmanları veya runtime shader değişmez.
- BufferGeometry, doku/renk uzayı ve shader girişleri için sürüme uygun referans [Three.js belgeleri](https://threejs.org/docs/); R3F frame ve renderer yaşam döngüsü için [R3F hooks belgeleri](https://r3f.docs.pmnd.rs/api/hooks) kullanılmalı.
- MapLibre bu projede kullanılmıyor. Yalnızca elevation, gölgeleme, kamera eğimi ve sis kavramları için başvurulabilir; MapLibre bağımlılığı veya API'si eklenmez.
- Faz 1'de okunan proje becerileri: `threejs-spatial-data`, `maplibre-terrain-rendering`, `threejs-terrain-and-landscapes`. Faz 2: `threejs-scene`, `threejs-camera-direction`, `r3f-best-practices`, `three-best-practices`; Faz 3: `threejs-shaders`, `threejs-procedural-materials`, `threejs-atmosphere-aerial-perspective`; sonraki etkileşim ve görsel QA becerileri `CODEX-PLAN-04-BOLGE-DETAY-3D.md` §16.1'de listelenmiştir.
