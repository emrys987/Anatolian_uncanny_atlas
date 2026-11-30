# Coğrafi veri atfı

## Türkiye il sınırları

- Paket: geoBoundaries `gbOpen/TUR/ADM1`, 81 il, `boundaryID: TUR-ADM1-25984515`.
- Sabit kaynak anlık görüntüsü: `1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc`.
- Kaynak metaverisi: OpenStreetMap; temsil edilen sınır yılı 2021.
- geoBoundaries API'sindeki `boundaryLicense` alanı CC BY-SA 2.0 bildirir; OSM'nin kendi telif sayfası harita verisini ODbL 1.0 olarak tanımlar. Her iki kaynak ve lisans bilgisi burada açıkça korunmuştur.
- İndirilmiş `turkey-provinces.geo.json` SHA-256: `9f48c490627e0da2c310a610f1a276746f6bb1940b75190c377e936ebe7d6c0b`.

Atıf: **© OpenStreetMap contributors**. OSM verisi [ODbL 1.0](https://www.openstreetmap.org/copyright) lisansı altındadır. geoBoundaries kaynak metaverisi [API kaydında](https://www.geoboundaries.org/api/current/gbOpen/TUR/ADM1/) görüntülenebilir.

Yedi bölgeye birleştirilmiş `regions.geo.json` dosyası il sınırlarından türetilmiştir. Bu veriyle birlikte dağıtılırken OSM atfını, ODbL bağlantısını ve yukarıdaki geoBoundaries kaynak metaverisini koruyun. OSM/geoBoundaries geometrileri proje kodundan ayrı coğrafi veri olarak ele alınır.

Haritadaki bölge renkleri, `scripts/build-biome-map.mjs` içindeki görsel palet değerleridir; coğrafi veri veya bölgesel folklor iddiası değildir. Üretilen `public/terrain/turkey-biomes.png`, aşağıdaki GeoJSON geometrilerini yeniden kullanır ve ayrı bir sınır kaynağı oluşturmaz.

## Bölge eşlemesi

İl→coğrafi bölge tablosu, 2020–2021 Türkiye Okullar Arası Zeka Oyunları Şampiyonası dokümanında yer alan 7 bölge/81 il tablosuna göre düzenlenmiştir. Bu doküman, `province-region-map.json` içindeki eşlemenin kaynak kaydıdır.
