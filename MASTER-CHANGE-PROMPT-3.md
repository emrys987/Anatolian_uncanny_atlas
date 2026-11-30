# MASTER CHANGE PROMPT 3 — Faz 4: Harita Düzeltmeleri + Giriş Ekranı

> Codex'e verilecek tek prompt. **Önce plan sun, onay bekle, sonra sıralı uygula.**

## CODEX'E TALİMAT
1. **Önce plan:** aşağıdaki 6 maddeyi kapsayan tek uygulama planı sun (her madde için: dokunulacak
   dosya/fonksiyon, yaklaşım, riskler). **Onay gelmeden kod yazma.**
2. **Sonra sırayla uygula** (madde numarası sırasıyla). Her madde sonunda kalite kapıları:
   `npx tsc -b` · `npm test` · `npm run data:check` · `npm run map:verify`.
3. Küçük, gözden geçirilebilir diff'ler.
4. Veri katmanı (`src/data/folkloreData.ts`, `src/types/folklore.ts`) içeriği değişmez.
5. `prefers-reduced-motion`, klavye erişilebilirliği ve 60fps korunur.

## İlgili mevcut kod (referans)
- `src/components/AtlasMap.tsx` — bölge çizgileri (`regionLines`, `activeRegionLines`, `boundaryProgress`
  ~230-235, 302-323), pin görünürlüğü (`visibleAtZoom` ~295), overlay projeksiyonu (`useFrame` ~291-299),
  `MapControls ... maxDistance={48}` (~148), kamera `overviewDistance`.
- `src/map/buildTurkeyGeometry.ts` — `createRegionBoundaryPaths`, `terrainHeightAt`.
- `src/map/geo-bounds.mjs` — ortak bbox/pad/`geoToPixel` (silüet, DEM, sampler).
- `src/map/terrain-sampler.ts` — `TERRAIN_HEIGHT`, `terrainGrid`, CPU height sampler.
- `src/map/TerrainFromTextures.tsx` — `public/terrain/` dokuları, displacement shader, `uv` kullanımı.
- `src/App.tsx` — intro wiring, `visibleRecords`, `is-intro` sınıfı.
- `src/components/intro/ScrollIntro.tsx` — mevcut parşömen açılışı.
- `src/styles.css` — `.map-html-target`, `.map-entity-overlay`, `.map-overlay-anchor`, `.record-pin`,
  `.scroll-intro`, `.map-crest`, `.app-shell.is-intro`.

---

## 1) Bölge sınırları daha belirgin + hover'da "camsı" parlayan bölge
Mevcut sınır-draw animasyonu güzel ama **çok silik**. Amaç: 7 bölge sınırı net ayrılsın; hover/odak
olan bölge **temiz, camsı bir parlamayla** aydınlansın.

- **Sınır çizgileri:** daha belirgin hale getir (opaklık ↑, kontrast ↑). İstersen **çift çizgi**:
  altında koyu kontur + üstünde altın çizgi (daha okunur). Kalınlık `clampBoundaryLineWidth` ile
  zoom'a göre tutarlı kalsın.
- **Bölge dolgusu (glass glow):** Her bölge için `ShapeGeometry` dolgu mesh'i ekle (region poligonundan).
  - Normalde: görünmez veya çok düşük opaklık.
  - Hover/odak: **camsı parlama** → düşük opaklıkta beyaz-altın, kenarlarda daha parlak (rim),
    merkezde şeffafa sönümlenen gradient; `AdditiveBlending` veya `screen` benzeri; ince bir
    **sweep/shimmer** animasyonu (yavaş). "Clean" olsun — gürültülü/parlak plastik değil.
  - Bölge dışına taşmasın (ülke poligonu ile kesişim); `depthWrite:false`; sıralama düzgün.
- Hover → ilgili bölge sınırı draw animasyonu **+** dolgu glow; diğer bölgeler söner.
- **Performans:** materyaller/geometriler `useMemo` + `dispose`; `useFrame` içinde allocation yok.

**Kabul:** Bir bölgenin üzerine gelince o bölge belirgin şekilde (ama zarif) parlar; sınırları net
okunur; reduced-motion'da glow statik ve yine de belirgin.

## 2) Hikaye/yaratık pinleri yalnız bölge seçilince görünsün
- **Overview** (`activeRegion === null`): **hiç pin olmasın**, yalnız 7 bölge arma/crest görünsün.
- **Bölgeye tıklanınca:** kamera o bölgeye odaklanır **ve** o bölgenin pinleri (o bölgeye ait kayıtlar)
  **stagger** ile ortaya çıkar.
- **"Tüm Anadolu'ya Dön":** pinler kaybolur, arma geri gelir.
- Uygulama: `AtlasMap` pin görünürlüğünü **zoom koşulu yerine** `activeRegion` varlığına bağla
  (mevcut `visibleAtZoom` mantığını kaldır/değiştir). `App` overview'de pin'e ihtiyaç duymuyorsa
  AtlasMap yalnız `activeRegion` set olduğunda pin render etsin.

**Kabul:** Açılışta ve overview'de sadece 7 arma var; bir bölge seçilmeden hiçbir pin/anlatı görünmez;
bölge seçilince o bölgenin pinleri animasyonla gelir.

## 3) Pin konumlarını düzelt (coğrafi hizalama)
Pin'ler, boyanmış haritaya göre **kaymış** görünüyor. Kök neden büyük olasılıkla boyanmış
`public/terrain/turkey-color.png` ile silüet/geometri bbox'ının hizasız olması.

- **Kalibrasyon:** `turkey-color.png`'i silüetle **aynı bbox/padding** olacak şekilde hizala:
  - Tercih: üretim script'inde boyanmış görselin **kara sınır kutusunu** tespit edip (deniz renginden
    ayırarak) silüet bbox'ına **affine ölçekle/kaydır**; `public/terrain/turkey-color.png`'i bu hizalı
    sürümle değiştir. (Manuel kaydırma gerekiyorsa `src/map/geo-bounds.mjs` sabitleriyle oyna.)
  - Alternatif: `TerrainFromTextures` shader'ına `uColorOffset`/`uColorScale` uniform'ları ekleyip
    dokuyu UV'de kalibre et.
- **Orientation kontrolü:** CPU height sampler (`geoToPixel`, sol-üst origin + `-0.5` texel) ile GPU
  `uv` (three.js `flipY=true`) **aynı yönde** mi doğrula; değilse hizala (flipY veya sampler ofseti).
- **Doğrulama testi:** bilinen noktalar (İstanbul, İzmir, Antalya, Trabzon, Van, Mardin) hem silüet
  maskesinde hem `turkey-color.png`'in kara bölgesinde **içeride** olmalı; pin ekran konumu ile
  haritadaki gerçek konum arasındaki piksel farkı eşik altında. `tests/map-alignment.test.ts` ekle.

**Kabul:** Pin'ler haritadaki doğru illerde/coğrafyada; belirgin kayma yok; test bunu doğruluyor.

## 4) Zoom-out sınırı (harita küçücük kalmasın)
- `MapControls` `maxDistance` değerini küçült (ör. 48 → **~30**) ve/veya overview için sabit üst sınır
  koy; harita bir noktadan sonra küçülmesin.
- `FocusRig`'in `overviewDistance` hesabı yeni `maxDistance` ile uyumlu olsun (fit korunur, taşma yok).

**Kabul:** Kullanıcı ne kadar uzaklaştırırsa uzaklaştırsın harita okunur boyutta kalıyor.

## 5) Pin'ler ekran kaydırılınca süzülmesin (sabit kalsın)
- Overlay projeksiyonunu **pencerenin değil, canvas'ın kendi bounding rect'inin** koordinatlarına göre
  hesapla; DPR'yi hesaba kat; `.map-html-target`/`.map-entity-overlay` canvas ile **birebir aynı**
  konum/boyutta olsun.
- **Sayfa scroll'unu kaldır:** `body`/`.app-shell` mobilde dahil `overflow: hidden` (harita tam ekran);
  sayfa kaydırma pin'leri kaydırmasın. (Mevcut `@media (max-width:1020px){ body{overflow:auto} }`
  kuralı gözden geçirilip kaldırılmalı.)
- Kayma devam ederse,elle projeksiyon yerine **drei `<Html>`** ile pin'i 3D noktasına bağlamayı değerlendir.
- `will-change` ve gereksiz reflow'lardan kaçın; 60fps korunur.

**Kabul:** Pan/zoom sırasında pin, ait olduğu coğrafi noktaya yapışık kalır; süzülme/sürüklenme yok.

## 6) Giriş: scroll animasyonunu kaldır → tema uyumlu başlık ekranı
Mevcut parşömen açılışı **kaldırılacak** (dosya silinmesin; kullanımdan çıkarılsın ki sonra dönebiliriz).

- **Yeni `TitleScreen`** (`src/components/intro/TitleScreen.tsx`):
  - Arka planda **blurlu harita** (canvas görünür + `filter: blur(...)` + koyu overlay + hafif vignette),
    hafif süzülen sis.
  - Ortada, temaya uygun başlık: **"Anadolu Tekinsiz Hikayeler Haritası"** — Cinzel/Georgia, antik altın,
    geniş harf aralığı, yumuşak fade-in; altında ince süs çizgisi.
  - Altta (sayfanın alt kısmında) **"Keşfe Başla"** butonu — altın çerçeveli, hover'da parlayan.
  - **Butona basınca:** blur yumuşakça kalkar (0'a), başlık ve buton fade-out olur, harita netleşir ve
    tam etkileşimli hale gelir.
- **Erişilebilirlik:** buton odaklanabilir; **Enter/Space** ile de çalışır; `prefers-reduced-motion`'da
  blur/fade anında (animasyonsuz).
- **Davranış:** Her açılışta göster (auto-advance yok; kullanıcı bastığında geçilir). İstersen
  `?skipIntro=1`/`localStorage` ile atlama opsiyonu ekle ama varsayılan "göster".
- **Performans:** blur geçişi 60fps; blur'u canvas'a uygulamak yerine gerekirse ayrı bir overlay katmanı
  ile yap (ağır `filter` reflow yaratmasın).

**Kabul:** Açılışta blurlu harita üzerinde başlık + "Keşfe Başla" görünür; basınca harita netleşir,
yazılar kaybolur; klavye ile de çalışır; reduced-motion desteklenir.

---

## GENEL KABUL KRİTERLERİ (DoD)
- [ ] Bölge sınırları belirgin; hover'da bölge "camsı" ve zarif şekilde parlıyor.
- [ ] Overview'de yalnız 7 arma; pin/anlatı yalnız bölge seçilince görünüyor.
- [ ] Pin'ler doğru coğrafyada (hizalama testi geçiyor).
- [ ] Zoom-out sınırı var; harita küçücük kalmıyor.
- [ ] Pan/zoom'da pin'ler sabit; süzülme yok; sayfa scroll'u yok.
- [ ] Giriş: blurlu harita + "Anadolu Tekinsiz Hikayeler Haritası" + "Keşfe Başla"; basınca netleşiyor.
- [ ] `npx tsc -b` temiz · `npm test` yeşil · `data:check` + `map:verify` geçer · 60fps · veri katmanı değişmedi.

## İLK CEVABIN
Kod yazmadan önce her madde için: (1) dokunulacak dosya/fonksiyon, (2) teknik yaklaşım,
(3) riskler/bağımlılıklar, (4) test/doğrulama yöntemi. Özellikle **madde 3 (hizalama)** ve
**madde 5 (overlay projeksiyonu)** için kök-neden analizini net yaz.
