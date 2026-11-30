# MASTER CHANGE PROMPT 2 — Faz 3: Bölgesel Runeterra Haritası · Bozuk Sayfa Onarımı · Açılış Cilası · Resmî LoL Haritası Referansı

Bu tek prompt **beş iş paketi** içerir. Codex'e bu dosyayı bütün olarak ver.

> ### CODEX'E TALİMAT
> 1. **Önce plan:** beş paketi kapsayan tek uygulama planı sun (dosya listesi, yeni modüller,
>    veri kaynağı + lisans, doğrulama yöntemi, riskler). **Onay gelmeden kod yazma.**
> 2. **Sonra sırayla uygula: Paket 1 → 2 → 3 → 4 → 5.** Her paket sonunda kalite kapılarını çalıştır.
> 3. Küçük, gözden geçirilebilir diff'ler; paket başına ayrı commit.
> 4. **Ortak Kurallar** beş paket için de bağlayıcıdır.

---

## GENEL BAĞLAM
Proje: **"Anadolu'nun Tekinsiz Haritası"** — React 19 + TypeScript (strict) + Vite 7 · Tailwind v4 ·
`three` 0.187 · `@react-three/fiber` 9 · `@react-three/drei` 10 · `framer-motion`. Mevcut durum:
`npm test` 23 test yeşil, `npm run map:verify` **IoU %99.8** geçiyor, `npm run data:check` geçiyor.

## DURUM TESPİTİ (kanıtlı)
1. **Grimoire sayfa/metin bozuk — KÖK NEDEN:** `src/components/Grimoire.tsx:63` `className="modal-scrim"`
   kullanıyor; ancak `src/styles.css`'te **`.modal-scrim` için temel kural yok** (yalnız 151. satırda
   `@media (max-width:720px)` içinde `padding` var). Overlay `position: fixed` olmadığından modal,
   `overflow:hidden` + `height:100dvh` olan `.app-shell` içine akıyor → kitap kırpılıyor/dağılıyor.
2. **Bölgeler haritayı kaplamıyor:** `src/data/geo/regions.geo.json` yalnız **7 Point** (anchor)
   içeriyor. `AtlasMap.tsx:181-189` her anchor'a daire + halka çiziyor; gerçek bölge alanı yok.
   İç Anadolu için `index === 3` sabit kodlu yarıçap hack'i var (kaldırılmalı).
3. **Terrain renkleri:** `buildTurkeyGeometry.ts:53-58` her vertex'i **en yakın anchor**'a göre
   (Öklid/Voronoi) boyuyor → blob görünüm, gerçek bölge sınırı değil.
4. **Ölü CSS:** kaldırılan keşif/arşiv/deftere ait `.entry-region`, `.entry-arrow`, `.empty-list`,
   `.section-label`, `.map-edge`, `.legend-mark`, `.legend-approx` vb. hâlâ duruyor.
5. **Açılış:** `ScrollIntro` temel bir `scaleY` unfurl + düz çizgi animasyonu; istenen sinematik
   "Çapulcular Haritası" hissinin altında.

---

## ORTAK KURALLAR (beş paket)
- **Kalite kapıları:** `npx tsc -b` hatasız · `npm test` yeşil · `npm run data:check` geçer ·
  `npm run map:verify` geçer.
- **Veri katmanı dokunulmaz:** `src/data/folkloreData.ts`, `src/types/folklore.ts`,
  `scripts/folklore-source.mjs` içeriği değişmez. (Yeni geo dosyaları eklenir.)
- **Tek doğruluk kaynağı:** projeksiyon `src/map/projection.ts` + `geo-core.mjs`; harita, intro ve
  bölge katmanı **aynı** projeksiyonu kullanır. Poligon iki yerde kopyalanmaz.
- **Erişilebilirlik + hareket:** `prefers-reduced-motion`; klavye; odak yönetimi.
- **Performans:** `useFrame` içinde `setState` yok; geometri/materyal `dispose`; hedef 60fps;
  `frameloop="demand"` korunur.
- **Görsel dil:** master prompt Bölüm 3 (obsidyen + antik altın). Modern/foto öğe yok.
- **Ölü kod temizliği:** kaldırılan her UI'nin CSS/import/state artığı silinir.
- **Skill'ler:** plan aşamasında ilgili `.agents/skills/` girdileri okunur (paketlerde belirtildi).

---

# İŞ PAKETİ 1 — Bozuk Grimoire (Sayfa & Metin) Onarımı

## Amaç
Kitap modalının ve içindeki tüm metinlerin **düzgün, ortalanmış, kaydırılabilir ve okunur** olması.
Kök neden olan eksik overlay stili giderilir.

## Gereksinimler
1. **`src/styles.css`'e `.modal-scrim` temel kuralını ekle** (Grimoire overlay'i):
   - `position: fixed; inset: 0; z-index: 60; display: grid; place-items: center;`
   - `padding: clamp(10px, 3vh, 32px);`
   - `background: radial-gradient(ellipse at 50% 40%, rgba(6,14,18,.72), rgba(3,7,10,.9));`
   - `backdrop-filter: blur(6px);` · `overflow: auto;` (küçük ekranda modal kaydırılabilsin).
2. **`.grimoire-shell`** ortalanmış kalır; `max-height: min(92dvh, 820px)` ve iç kaydırma doğru
   çalışsın. `.book-stage` ve `.paper-page` (`overflow: auto`) taşma durumunu düzelt: uzun özet
   metni sayfa içinde kaydırılabilmeli, kırpılmamalı.
3. **Metin okunurluğu:** `.record-narrative` (özet), `.confidence-note`, `.location-note`,
   `.source-link`, `.motif-list li` satır yükseklikleri ve kontrastları parşömen üzerinde net olsun;
   `overflow-wrap: anywhere` uzun URL'ler için korunur. `white-space: pre-wrap` kaynak metnindeki
   `[n]` işaretleriyle birlikte düzgün sarılsın.
4. **Kaynak URL'leri taşmasın:** uzun DergiPark/Academia linkleri satır kırsın, kutudan taşmasın.
5. **Hareket:** sayfa-çevirme animasyonu (framer-motion `rotateY`) ve reduced-motion davranışı
   korunur; modal açılış/kapanışına yumuşak giriş eklenebilir (`scale/opacity`).
6. **Ölü CSS temizliği:** kaldırılan UI sınıflarını (`.entry-region`, `.entry-arrow`, `.empty-list`,
   `.section-label`, `.map-edge`, `.legend-mark`, `.legend-approx`, `.map-coordinate-top`,
   `.sound-copy`, `.sound-icon`, `.sound-led`, `.brand-mark` — kullanılmıyorsa) sil. Bir sınıfın
   kullanılmadığından emin olmak için `src/**` içinde grep'le.
7. **`.source-column`** için gerekli stil eksikse ekle (grid 2. kolon).

## Kabul kriterleri
- Uygulama açılınca bir pin'e tıklayınca kitap **ekran ortasında, tam görünür, kaydırılabilir** açılır.
- Sayfa 1 (başlık + illüstrasyon + özet) ve Sayfa 2 (motifler, konum, güven notu, kaynaklar)
  metinleri **taşmadan, okunur**; kaynak linkleri satır kırıyor.
- Klavye ←/→, Esc, Tab tuzağı çalışıyor (mevcut testler korunur).
- Kaldırılan UI'ye ait ölü CSS kalmadı.
- `npx tsc -b` temiz · `npm test` yeşil. Yeni `tests/grimoire-layout.test.tsx`: modal scrim'in
  `position: fixed` olduğu ve özet/kaynak metinlerinin DOM'da görünür olduğu doğrulanır.

## Skill'ler
`vercel-react-best-practices`, `frontend-design`, `impeccable`, `ui-ux-pro-max`.

---

# İŞ PAKETİ 2 — Bölgelerin Haritayı TAMAMEN Kaplaması

## Amaç
7 bölge, ülke kara parçasını **boşluksuz ve üst üste binmeden** kaplasın; her bölge kendi renk
katmanı ve ince altın sınırıyla görünsün (Runeterra choropleth hissi). Mevcut "anchor'a daire çizme"
yaklaşımı tamamen kaldırılır.

## Kök neden
`regions.geo.json` nokta içeriyor; bölge alanı yok. `AtlasMap` daire/halka çiziyor.

## Gereksinimler

### 1) Gerçek bölge poligonları üret
- **Kaynak:** Türkiye'nin 81 ili GeoJSON'u (`src/data/geo/turkey-provinces.geo.json` olarak vendor;
  lisans notu ekle) + il→bölge eşleme tablosu. Alternatif: hazır "7 coğrafi bölge" GeoJSON'u
  (varsa ve lisanslıysa doğrudan kullan). Seçimi planında gerekçelendir.
- **Script:** `scripts/build-region-geo.mjs`
  - Provinces GeoJSON'u oku → il→bölge eşlemesiyle grupla → her bölge için **poligon birleştir**
    (`polygon-clipping` gibi hafif bir union kütüphanesi; yeni bağımlılık gerekçesiyle).
  - Birleşik ring'leri `geo-core.mjs` `simplifyRing` ile sadeleştir (makul epsilon).
  - Çıktı: `src/data/geo/regions.geo.json` **FeatureCollection**, 7 adet `MultiPolygon/Polygon`,
    her feature `properties.id` = (`marmara-trakya`, `ege`, `akdeniz`, `ic-anadolu`, `karadeniz`,
    `dogu-anadolu`, `guneydogu-anadolu`).
  - `package.json`'a `"geo:regions": "node scripts/build-region-geo.mjs"`. Çıktı commit'lenir.
- **Doğrulama:** `map:verify`'a **kapsama kontrolü** ekle: 7 bölgenin **birleşimi** ile ülke
  poligonu arasında IoU **≥ 0.98** (bölgeler ülkeyi kaplıyor) ve bölgeler arası **çakışma ≈ 0**
  (pairwise intersection alanı toplamı küçük). Eşik altı → başarısız çıkış.

### 2) `regions.ts` ve `InkOutline` uyarlaması
- `src/data/regions.ts` artık `regions.geo.json`'dan **nokta** değil **poligon** okuyacak; harita
  konumu için bölgenin **centroid**'i hesaplanır (poligon centroid). `RegionMeta.mapPosition` bu
  centroid olur.
- `src/components/intro/InkOutline.tsx` crest'leri de aynı centroid'lerden alsın.

### 3) 3D bölge katmanı (`src/map/buildTurkeyGeometry.ts` + `AtlasMap.tsx`)
- Her bölge için `THREE.Shape`(ler) → `ShapeGeometry`, kara yüzeyinin **hemen üstüne** (z ≈ 0.19)
  yerleştirilir. Doldurma: bölge rengi, düşük opaklık (`~0.14–0.22`), `depthWrite:false`.
  - Kenar yumuşaklığı için bölge içine kenarlara doğru sönümlenen hafif radial/doku (isteğe bağlı),
    ama **kapsama boşluksuz** kalmalı.
- Her bölgenin çevresi ince **altın sınır** (`LineLoop`, `#c8aa6e`, düşük opaklık) olarak çizilir.
- **"Anchor daire + halka" kodu kaldırılır** (`AtlasMap.tsx:181-189`) ve `index === 3` hack'i silinir.
- Bölge **arma/crest**'leri artık bölgenin centroid'inde `Html` olarak durur (tıklama → `SET_REGION`
  davranışı korunur).
- Kapsama, deniz üzerine taşmasın: bölge poligonları zaten kıyıyı izler; kesinlik için bölge
  geometrisini ülke poligonuyla **kesiştir (intersect)**.

### 4) Performans
- Bölge geometrileri `useMemo` ile bir kez üretilir; unmount'ta `dispose`.
- Toplam köşe bütçesi: sadeleştirme ile makul tutulur (planında sayı belirt).

## Kabul kriterleri
- Ekranda 7 bölge, ülkeyi **boşluksuz** kaplıyor; aralarında ince altın sınırlar; arma bölge
  merkezinde.
- Eski daire/halka ve `index===3` hack'i koddan silindi.
- `npm run map:verify` bölge kapsama IoU **≥ 0.98** ve çakışma ≈ 0 ile **geçer**.
- Yeni `tests/region-coverage.test.ts`: 7 bölge id'si mevcut; birleşim IoU eşiği; centroid'ler
  Türkiye sınırı içinde.
- `npx tsc -b` temiz · `npm test` yeşil.

## Skill'ler
`threejs-spatial-data`, `threejs-scene`, `threejs-r3f`, `r3f-best-practices`, `algorithmic-art`.

---

# İŞ PAKETİ 3 — Runeterra Biyom Eşlemesi ve Doku

## Amaç
Harita, **League of Legends Runeterra haritası** gibi görünsün: her bölge tanınabilir bir Runeterra
biyomuna benzesin (Konya/İç Anadolu → **Shurima** çölü; Marmara → **Demacia** yeşil ovaları;
Karadeniz → sisli koyu orman (**Ionia/Shadow Isles** hissi) vb.). Terrain düz vertex rengi değil,
"yağlıboya/gravür" dokuya sahip olsun.

## Bölge → Runeterra eşlemesi (başlangıç paleti)
| Bölge | Runeterra analoğu | Renk/atmosfer |
|---|---|---|
| Marmara ve Trakya | **Demacia** | Açık yeşil ovalar, ahşap/taş, puslu boğaz |
| Ege | **Ionia** (kıyı) | Zeytin-yeşil, mermer beyazı, derin mavi koylar |
| Akdeniz | **Targon** (Toroslar) | Kireç/beyaz kayalık, koyu çam, Akdeniz mavisi |
| İç Anadolu | **Shurima** | Okra/amber kum, tuzla beyazı, bazalt siyahı |
| Karadeniz | **Ionia/Shadow Isles** | Sisli koyu zümrüt çam ormanı, yağmur, yeşil sis |
| Doğu Anadolu | **Freljord** | Kar/buz mavisi, slate taş, yüksek zirveler |
| Güneydoğu Anadolu | **Noxus/Shurima sınırı** | Kızıl-kahve taş, Mezopotamya ovası, kehribar |

> Palet sabit "marka" değil; kullanıcı ince ayar yapabilir. Renkleri `src/data/regions.ts` (veya
> yeni `src/map/biomes.ts`) içinde tek yerden yönet.

## Gereksinimler
1. **Terrain boyama (Voronoi yerine gerçek bölge):** `createTerrainSurfaces` her vertex için
   **point-in-polygon** ile hangi bölgede olduğunu bulur (7 bölge poligonu) → o bölgenin Runeterra
   paletinden renk. Bölge içi **çok oktavlı noise** ile ton varyasyonu; sınırlarda iki bölge rengi
   arasında **yumuşak geçiş** (biraz bulanıklaştırma) → doğal boyama.
2. **Kabartma:** mevcut ridge yaklaşımını koru/geliştir; bölge bazlı genlik (Doğu/Karadeniz yüksek,
   İç Anadolu düz tuzla). Kıyı şelfi/batimetri için deniz tabanı negatif yükseklik.
3. **Deniz/atmosfer (Runeterra):** `#060e12`→`#0c1d24` deniz; yavaş sürüklenen **sis** katmanı;
   soluk **batimetri** eş-çizgileri; kıyı **glow**'u; kenar **vinyet**; zeminde pusula filigranı.
4. **Doku/painterly his:** düz renk yerine hafif `bump/normal` + ince **kontur çizgileri** +
   `fog`. Işık: sıcak altın key + soğuk teal rim; yumuşak gölge.
5. **Sınır hattı:** ülke kıyısı antik altın; bölge sınırları daha soluk altın.
6. **Tutarlılık:** palet ve ışık master prompt Bölüm 3 ile uyumlu; "tek elden çıkmış" his.

## Kabul kriterleri
- Haritada 7 farklı, tanınabilir biyom; İç Anadolu belirgin **Shurima** (okra/amber, tuzla),
  Karadeniz belirgin **koyu sisli orman**, Marmara **yeşil/Demacia**, Doğu **kar/Freljord**.
- Sınırlar yumuşak geçiyor; düz vertex rengi / blob görünüm yok.
- Deniz/atmosfer Runeterra hissi veriyor; 60fps korunuyor.
- `npx tsc -b` temiz · `npm test` yeşil. Yeni `tests/biome-mapping.test.ts`: her bölge için bir
  örnek koordinat doğru biyoma düşüyor.

## Skill'ler
`threejs-shaders`, `threejs-scene`, `algorithmic-art`, `canvas-design`, `frontend-design`,
`three-best-practices`.

---

# İŞ PAKETİ 4 — Açılış (Parşömen) Animasyonunun İyileştirilmesi

## Amaç
İlk açılışı **çok daha güzel, sinematik** yap: gerçekçi sarılı parşömen → zarif açılma → boş
parşömen üzerine **mürekkeple çizilen** harita (**Çapulcular Haritası** hissi) → canlı 3D haritaya
yumuşak geçiş. Mevcut basit `scaleY` unfurl'un yerine geçer.

## Gereksinimler
1. **Kapalı rulo:** ortada, **altın/kırmızı ipek bağ** ve **mum kilit** ile sarılı parşömen;
   hafif "nefes"; çevresi karanlık vinyet; kenarlarda lifli kâğıt dokusu.
2. **Açılma (unfurl):** gerçek rulo açılma hissi — üst/alt **silindir rulolar** birbirinden
   uzaklaşır; kâğıt **ortaya doğru** açılır; silindir gölgeleri, kıvrılma, hafif esneme (spring).
   Bağ çözülür, mum kırılır (küçük parçacık).
3. **Mürekkep çizimi:** boş parşömen üzerine, **tüy kalem** hissiyle:
   - Türkiye **kıyı hattı** yavaşça çizilir (`pathLength`/`strokeDasharray`), uçlarında hafif
     "mürekkep damlası"; kenar pürüzü için hafif `feTurbulence`.
   - Ardından **dağ taramaları** ve **bölge sınır işaretleri**, sonra **7 arma noktası** sırayla
     belirir (soluk→koyu, kademeli).
   - İsteğe bağlı: bölge adları el yazısıyla "yazılır" gibi belirir.
4. **Geçiş:** parşömen dokusu **crossfade** ile 3D haritaya karışır; 3D sahnede kıyı hattı kısa bir
   "çizilme" ile görünür; armalar/pin'ler **stagger** ile gelir.
5. **Çizilen hat, 3D haritayla birebir** — ortak `projection` + geometri modülünden (Paket 2 ile).
6. **Atlanabilir:** tık/`Esc`/`Space`/dokunma → anında harita. **Reduced motion** → atlanır.
   **Bir kez:** `localStorage` `anatolian-tales.intro.v1`; `?intro=1` ile zorlanır. (Mevcut
   `useIntroState` korunur.)
7. **Ses (opsiyonel):** kâğıt açılma + mürekkep ucu SFX (prosedürel Web Audio; harici dosya yok).
8. **Performans:** overlay bitince unmount; canvas intro sonrası aktif; 60fps.

## Kabul kriterleri
- Açılış belirgin şekilde daha sinematik: rulo → bağ/mum çözülmesi → açılma → mürekkep çizimi →
  haritaya geçiş; takılma yok.
- Çizilen kıyı hattı 3D haritayla **aynı** (ortak modül).
- Atlanabilir; reduced-motion'da atlanır; ikinci açılışta görünmez; `?intro=1` ile zorlanır.
- `npx tsc -b` temiz · `npm test` yeşil (`tests/scroll-intro.test.tsx` güncellenir/korunur).

## Skill'ler
`animate`, `framer-motion`, `choreograph`, `emil-design-eng`, `canvas-design`, `frontend-design`.

---

# İŞ PAKETİ 5 — Resmî Runeterra Haritası Referansı: Animasyon · Yeryüzü Şekilleri · 3D Açılış

## Amaç
Haritayı **League of Legends "Map of Runeterra"** deneyimine (https://map.leagueoflegends.com)
benzetmek. Kullanıcı bu haritanın **animasyonunu, yeryüzü şekillerini ve 3D açılışını** çok
beğeniyor. Paket 3 (biyom/doku) ve Paket 4 (açılış) üzerine bir **referans-cilası** olarak inşa edilir.

## Referans (kanıtlı özellikler)
Riot'un resmî haritası React + WebGL ile yapılmış; şu özellikler belgelenmiş:
- **Dinamik yükseklik haritaları (dynamic height maps)** ve **özel shader efektleri** → haritaya
  derinlik/hacim.
- **Etkileşimli ses** (interactive audio).
- **Bölge/faction sınırları HER zoom seviyesinde korunur** (sınırlar harita döşemelerine işlenir).
- En dış zoom'da **bölge overlay'i** ile bölgeler renklendirilir (siyasi/atmosferik anlatı).
- **Landmark ışık efektleri** (ör. Mount Targon'un büyülü ışını).
- POI'lerde **modular rollover** (hover'da resim/avatar/tip/açıklama).
- Geleneksel kartografi yöntemleriyle **"yaşayan, nefes alan"** dünya hissi; kamera yumuşak
  zoom/pan; içerik zoom seviyesine göre açılır.

## Gereksinimler

### A) Yeryüzü Şekilleri (terrain fidelity)
1. Düz ridge yerine **dinamik yükseklik alanı (height field / DEM-benzeri)**:
   çok oktavlı fBm + **bölge bazlı genlik**; gerçek dağ kuşakları (Toroslar, Kuzey Anadolu Dağları,
   Doğu'daki yüksekvolkanik kuşak) yaklaşık doğru yerlerde.
2. **Nehirler:** Fırat, Karasu, Kızılırmak, Sakarya, Yeşilırmak — hafif oyulmuş/animasyonlu ince
   çizgiler.
3. **Göller:** **Tuz Gölü** (Shurima'ya yakışan parlak tuzla düzlüğü), Van, Eğirdir, Beyşehir —
   ayrı düz yüzeyler + kıyı çizgisi.
4. **Kıyı:** sığlık şelfi + **batimetri** eş-çizgileri; **adalar** (Gökçeada, Bozcaada, Marmara
   adaları) mümkünse.
5. **Kartografik doku:** hillshade + ince **kontur çizgileri** + painterly bump/normal; düz renk
   değil, "elle boyanmış" harita yüzeyi.

### B) Animasyon (yaşayan harita)
6. **Çok katmanlı paralaks sis:** deniz üstünde farklı hız/derinlikte sürüklenen sis bulutları.
7. **Su animasyonu:** kıyıda hafif dalga/parıltı, batimetri çizgilerinde ince kayma.
8. **Bulut gölgeleri:** çok yavaş, arazi üzerinde süzülen yumuşak gölgeler.
9. **Parçacıklar:** Karadeniz ormanlarında kor/ateşböceği; bozkır/Shurima'da toz zerreleri (çok
   hafif, düşük opaklık).
10. **Bölge sınır animasyonu:** seçilen bölgenin sınırı ince bir **çiz/gizle (draw/undraw)** ile
    vurgulanır; hover'da hafif nefes/pulse.
11. **"Nefes alan" kabartma:** çok yavaş ışık/normal salınımı (abartısız).
12. Tümü **60fps**; `prefers-reduced-motion` → tüm ambiyans durur, statik harita.

### C) Bölge sınırları her zoom'da (referans kuralı)
13. Bölge ve ülke sınırları **her zoom seviyesinde okunur** kalmalı; ekranda sabit kalınlık veya
    min/max dünya kalınlığı clamp'i ile (zoom'da kaybolmasın/şişmesin). Kamera `minDistance/maxDistance`
    aralığında test edilir.

### D) 3D Açılış (referanstan ilham)
14. Paket 4'ün parşömen sekansı **doğrudan bir 3D "haritanın doğuşu"** ile sürer:
    - Kamera **yüksek/açılı** başlar; **kabartma düz zeminden yükselir** (height field 0→tam).
    - **Sis dağılır (fog reveal)**; **bölge sınırları çizilir**; armalar ve pin'ler **stagger** ile
      belirir.
    - Kıyı hattı kısa bir "çizilme" ile okunur.
15. **Landmark ışını (opsiyonel):** bir bölgede büyülü ışık sütunu (ör. Tuz Gölü / Van) — referanstaki
    Mount Targon ışını gibi; abartısız.
16. **Ses (opsiyonel):** intro'da ve bölge odaklanmasında **prosedürel** ses seviyesi/tonu
    yumuşakça değişsin (harici dosya yok; mevcut Web Audio altyapısı).

### E) Rollover
17. Pin/armalarda **modular rollover:** hover'da isim + tür + güven noktası; mevcut yapı korunur,
    referanstaki "modular rollover" hissiyle sadeleştirilir.

## Kabul kriterleri
- Arazi belirgin şekilde **hacimli/kabartmalı**; nehir/göl/tuzla okunur; düz vertex rengi yok.
- Sis, su, bulut gölgesi, parçacık ve sınır animasyonları **60fps** ve abartısız.
- Bölge + ülke sınırları **en uzak ve en yakın zoom**'da okunur kalıyor.
- Açılışta **kabartma yükselir + sis dağılır + sınırlar çizilir** sinematik akışı çalışıyor.
- `prefers-reduced-motion`'da tüm ambiyans durur; statik ama tam okunur harita.
- `npx tsc -b` temiz · `npm test` yeşil · `data:check` + `map:verify` geçer.
- Yeni `tests/map-ambience.test.ts`: reduced-motion'da ambiyans katmanlarının kapalı olduğu ve
  sınır kalınlığı clamp'inin zoom aralığında geçerli olduğu doğrulanır.

## Skill'ler
`threejs-shaders`, `threejs-scene`, `threejs-spatial-data`, `three-best-practices`,
`r3f-best-practices`, `animate`, `framer-motion`, `choreograph`, `algorithmic-art`.

---

# UYGULAMA SIRASI
**Paket 1 → 2 → 3 → 4 → 5.**
- **1** önce (kırık sayfayı düzeltir; kullanıcı kitabı görür).
- **2** bölge poligonlarını ve kaplama katmanını kurar.
- **3** bu poligonları biyom boyamasına bağlar (2'ye bağımlı).
- **4** intro'yu cilalar (2'nin ortak geometrisini kullanır).
- **5** referans cilası: yeryüzü şekilleri + animasyon + 3D açılış (3 ve 4'e bağımlı).

Her paket sonunda: `npx tsc -b` → `npm test` → `npm run data:check` → `npm run map:verify`.

# TOPLU KABUL KRİTERLERİ (DoD)
- [ ] Kitap modalı ekran ortasında, kaydırılabilir, metinler okunur; ölü CSS temizlendi.
- [ ] 7 bölge ülkeyi boşluksuz kaplıyor; altın sınırlar; arma bölge merkezinde; eski daire/hack gitti.
- [ ] `map:verify` bölge kapsama IoU ≥ 0.98 ve çakışma ≈ 0 ile geçiyor.
- [ ] 7 tanınabilir Runeterra biyomu (Shurima/Demacia/Ionia/Freljord …); düz/blob renk yok.
- [ ] Açılış sinematik; mürekkep çizimi 3D ile birebir; atlanabilir; reduced-motion; bir kez.
- [ ] Referans (Runeterra): hacimli yeryüzü (nehir/göl/tuzla), canlı ambiyans animasyonları 60fps,
      bölge/ülke sınırları **her zoom'da okunur**, 3D "kabartma yükselme + sis dağılma" açılışı.
- [ ] `npx tsc -b` temiz · `npm test` yeşil · `data:check` + `map:verify` geçer.
- [ ] Veri katmanı içeriği değişmedi; 60fps; tek-doğruluk-kaynağı korundu.

# İLK CEVABIN
Kod yazmadan önce:
1. Beş paketi kapsayan tek plan.
2. **Paket 2:** il GeoJSON kaynağı + lisans, il→bölge eşleme yöntemi, union kütüphanesi seçimi,
   kapsama/çakışma doğrulama tasarımı, `regions.geo.json` yeni şeması.
3. **Paket 3:** biyom paleti dosyası ve terrain boyama/geçiş algoritması.
4. **Paket 1:** eksik CSS teşhisi ve düzeltme listesi.
5. **Paket 4:** zaman çizelgesi ve teknik seçimler.
6. **Paket 5:** height field + ambiyans katmanları + sınır-kalınlığı clamp tasarımı + 3D açılış
   (kabartma yükselmesi / sis dağılması) teknik planı; referansa sadakat kontrolü.
7. Riskler (özellikle il GeoJSON erişimi/lisansı ve union performansı).

Onay sonrası 1 → 2 → 3 → 4 → 5 sırayla, her adımda kalite kapılarını çalıştırarak uygula.
