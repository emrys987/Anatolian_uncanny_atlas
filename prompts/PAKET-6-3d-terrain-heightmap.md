# PAKET 6 — Heightmap Boru Hattı + Doku-Tabanlı 3D Terrain

> Codex'e verilecek tek prompt. **Önce plan sun, onay bekle, sonra uygula.**

## Görev
Düz boyanmış Türkiye haritasını **interaktif 3D kabartma haritaya** çevir. Yöntem: boyanmış resim
= **doku**, gri **heightmap** = yükseklik, elimizdeki **silüet** = alpha mask. Ham DEM formatlarını
(GeoTIFF/HGT) okuyup uygulamanın bbox'ına **birebir hizalı** gri PNG'ye dönüştüren bir boru hattı kur
ve terrain'i mevcut sahneye entegre et.

## Mevcut durum (kullanılacaklar)
- Gerçek geometri: `src/data/geo/turkey.geo.json` (MultiPolygon).
- Projeksiyon: `src/map/geo-core.mjs` (`toWorld`/`toGeo`, equirectangular + `cos(lat)`), `MAP_CENTER`.
- Silüet üretici: `scripts/export-turkey-silhouette.mjs` (aynı bbox/scale/pad mantığı).
- Sahne: `src/components/AtlasMap.tsx`, geometri: `src/map/buildTurkeyGeometry.ts`.
- Kalite kapıları: `npx tsc -b`, `npm test`, `npm run data:check`, `npm run map:verify` (geçiyor olmalı).

---

## KISIM A — Heightmap üretim & format dönüştürme

1. **Yeni script:** `scripts/build-heightmap.mjs`
   - **Girdi formatları** (desteklenecek): GeoTIFF `.tif/.tiff`, SRTM `.hgt`, ASCII grid `.asc`,
     BIL/HDR; ayrıca **doğrudan gri PNG** (varsa).
   - **GeoTIFF okuma:** build-time `geotiff` npm paketi (yalnız `devDependencies`, runtime değil)
     VEYA Python `rasterio`/`gdalwarp` alternatifi. Planında seçimini gerekçelendir.
   - **Projeksiyon/hizalama:** `turkey.geo.json`'un bbox'ı + `geo-core.mjs` projeksiyonu ile
     **AYNI** bbox/scale/pad. Bu mantığı ortak bir util'e çıkar: `scripts/geo-bounds.mjs` ve
     `export-turkey-silhouette.mjs` de onu kullansın (tek doğruluk kaynağı).
   - **Resampling:** DEM'i bu bbox'a yeniden örnekle (bilinear); denizin altını 0'a çek.
   - **Çıktı:** `public/terrain/turkey-heightmap.png`
     - **8-bit gri PNG** (deniz = siyah/0, en yüksek zirve = beyaz/255, min-max normalize).
     - Opsiyonel `--16bit` ile 16-bit gri PNG (yüksek hassasiyet; not: three.js `TextureLoader`
       8-bit yükler, 16-bit için `DataTexture`/highest-precision yolu gerekir — 8-bit ana çıktıdır).
     - Opsiyonel `--normal` ile `public/terrain/turkey-normal.png` (Sobel ile normaller).
   - **Fallback:** DEM dosyası yoksa → `assets/` içindeki gri PNG'yi kullan; o da yoksa →
     prosedürel fBm üret **ama silüetle maskele** ve konsola "yaklaşık" uyarısı bas.
   - `package.json`'a `"geo:heightmap": "node scripts/build-heightmap.mjs"`.
   - **DEM kaynak önerisi (README'ye yaz):** Copernicus DEM GLO-30 (GeoTIFF) veya SRTM 1-arc
     (.hgt) — ikisi de ücretsiz. En kolay: Tangram Heightmapper'tan gri PNG (dönüştürme gerekmez).

2. **Varlık yerleşimi:** `public/terrain/` klasörü + `public/terrain/README.md`:
   hangi dosya nereden gelir, lisans, nasıl üretilir, hizalama kuralı.

> **Önemli format notu:** GPU/three.js için hedef **8-bit gri PNG**'dir. "Ham yükseklik" verisi ise
> GeoTIFF/HGT olabilir; bu script tam olarak o dönüşümü ve hizalamayı yapar.

---

## KISIM B — Doku-tabanlı 3D terrain bileşeni

3. **Yeni bileşen:** `src/map/TerrainFromTextures.tsx`
   - `public/terrain/`'den **boyanmış doku**, **heightmap**, **silüet** yükler
     (`painted.colorSpace = SRGBColorSpace`).
   - **Grid mesh:** bbox oranında `PlaneGeometry(W, H, 512, 512)` (performansa göre segment sayısı
     ayarlanabilir; planında bütçe belirt).
   - **Displacement:** `MeshStandardMaterial` + `onBeforeCompile` ile vertex'te
     `transformed.z += texture2D(uHeight, uv).r * uScale * HEIGHT` enjeksiyonu
     (`#include <begin_vertex>` değiştir). `uScale` uniform'u **0 → 1** açılış animasyonu için.
   - **Maske:** `alphaMap` = silüet, `alphaTest: 0.5` → yalnız kara görünür; denizde fragment düşer.
   - **Normal:** varsa `turkey-normal.png` → `normalMap` (ışıkta kabartma belirginleşir).
   - **Su:** ayrı düz plane + basit animasyonlu shader, `#060e12`/`#0c1d24`; hafif dalga/parıltı;
     `prefers-reduced-motion`'da statik.
   - **Işık/atmosfer:** sıcak altın key + soğuk teal rim; `fog` + mist katmanı + kenar vinyet
     (mevcut `map-mist`/HUD ile uyumlu).
   - **Açılış:** `uScale` 0→1 ease ile ramp'lanır → **kabartma düz zeminden yükselir**; intro
     bitince tam yükseklik. Reduced-motion'da anında 1.

4. **Entegrasyon:** `AtlasMap.tsx` yeni terrain'i kullanır; mevcut davranışlar korunur
   (`MapControls`, bölge/ kayıt odağı, `frameloop="demand"`, WebGL error boundary, pin overlay'leri).
   - **Pin'ler yüzeye otursun:** pin konumunda heightmap örneklenip z'sine eklenir (pin havada
     durmasın/denize düşmesin).
   - Geometri/materyal `dispose`; `useFrame` içinde `setState` YOK; hedef 60fps.

---

## KISIM C — Doğrulama & testler

5. **Yeni test:** `tests/terrain-heightmap.test.ts`
   - heightmap PNG geçerli ve boyutları **silüetle birebir** aynı (bbox hizası).
   - Bilinen noktalar beklenen bantta: **Ağrı Dağı** yüksek, **Tuz Gölü** düşük/düz,
     **deniz kenarı** ~0.
   - Prosedürel fallback kullanıldıysa maskeleme doğru (kara dışında 0).
6. **Mevcut kapılar korunur:** `npm run map:verify` (coğrafya 99.8% testi) bozulmaz.
7. **Kalite kapıları:** `npx tsc -b` temiz · `npm test` yeşil · `npm run data:check` ·
   `npm run geo:heightmap` çalışıyor.

---

## KABUL KRİTERLERİ
- [ ] `npm run geo:heightmap` bir DEM'den (veya yoksa gri PNG/fallback'ten) hizalı grip PNG üretiyor.
- [ ] Sahne, boyanmış dokuyu **kabartılmış** bir Türkiye üzerinde gösteriyor; deniz ayrı ve canlı.
- [ ] Açılışta kabartma 0'dan yükseliyor; reduced-motion'da anında tam.
- [ ] Pin'ler yüzeye oturuyor; kamera/pin/odağın mevcut davranışı bozulmadı.
- [ ] heightmap ↔ silüet ↔ doku **aynı bbox**; testle doğrulanıyor.
- [ ] `tsc -b` temiz · `npm test` yeşil · 60fps.

## İLK CEVABIN
Kod yazmadan önce: (1) DEM okuma kütüphanesi seçimi (JS `geotiff` mi Python mu) ve gerekçesi,
(2) bbox/projeksiyon hizalama tasarımı ve ortak util, (3) displacement + alphaTest + su shader
planı, (4) pin yüzeye oturtma yöntemi, (5) testler ve riskler.
