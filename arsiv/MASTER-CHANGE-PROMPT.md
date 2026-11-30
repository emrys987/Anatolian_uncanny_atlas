# MASTER CHANGE PROMPT — Faz 2: Immersive Harita (tek prompt, sıralı)

Bu **tek** prompt üç iş paketi içeriyor ve hepsi birlikte uygulanacak. Codex'e bu dosyayı
bütün olarak ver.

> ### CODEX'E TALİMAT (baştan oku)
> 1. **Önce plan:** aşağıdaki üç paketi kapsayan tek bir uygulama planı sun (dosya listesi,
>    yeni modüller, veri kaynağı, doğrulama yöntemi, riskler). **Onay gelmeden tek satır kod
>    yazma.**
> 2. **Sonra sıralı uygula:** **A → B → C** sırasıyla. Her paket bittiğinde kalite kapılarını
>    (`npx tsc -b`, `npm test`, `npm run data:check`) çalıştır; kırılma varsa bir sonrakine geçme.
> 3. **Küçük, gözden geçirilebilir diff'ler** üret; paketleri ayrı commit'lerde tut.
> 4. Aşağıdaki **Ortak Kurallar** üç paket için de bağlayıcıdır.

---

## GENEL BAĞLAM ve MEVCUT DURUM

Uygulama: **"Anadolu'nun Tekinsiz Haritası"** — React 19 + TypeScript (strict) + Vite 7 ·
Tailwind v4 (`@tailwindcss/vite`) · `three` 0.187 · `@react-three/fiber` 9 · `@react-three/drei` 10 ·
`framer-motion` · `lucide-react`. Veri katmanı: `src/data/folkloreData.ts` (71 kayıt, generator +
doğrulama + testlerle üretilmiş). Durum: `src/context/MapReducer.tsx` (`useReducer` + `localStorage`).

Şu an: build geçiyor, 18 test yeşil, `data:check` 71 kaydı doğruluyor. Aşağıda üç iş paketiyle
HUD sadeleşecek, harita gerçek Türkiye geometrisiyle yeniden kurulacak ve sinematik bir parşömen
açılışı eklenecek.

---

## ORTAK KURALLAR (üç paket için geçerli)

- **Stack sabit:** yukarıdaki sürümler korunur; yeni ağır bağımlılık eklenmez (geo/simplify için
  hafif, gerekçeli paketler istisna ve planında belirtilir).
- **Kalite kapıları:** `npx tsc -b` hatasız · `npm test` yeşil · `npm run data:check` geçer.
  Ek olarak B paketinde `npm run map:verify` geçer.
- **Veri katmanı dokunulmaz:** `src/data/folkloreData.ts`, `src/types/folklore.ts`,
  `scripts/folklore-source.mjs` **içerik olarak değiştirilmez** (yeni geo dosyaları eklenebilir).
- **Erişilebilirlik + hareket:** `prefers-reduced-motion` tüm yeni animasyonlarda desteklenir;
  klavye ile gezinme ve odak yönetimi korunur; kaldırılan UI'nin görevleri (gerekiyorsa) başka
  yere taşınır.
- **Performans:** 3D'de `useFrame` içinde `setState` **yok**; geometri/materyal `dispose`;
  hedef 60fps; `frameloop="demand"` korunur.
- **Görsel dil:** obsidyen paneller + antik altın tipografi (master prompt Bölüm 3); modern/foto
  öğe yok. Palet: deniz `#060e12`→`#0c1d24`; altın `#c8aa6e`/`#785a28`/`#f0e6d2`.
- **Kaldırılan UI'nin artıkları:** kullanılmayan state, action, import ve CSS sınıfları temizlenir.
- **Tek doğruluk kaynağı:** harita geometrisi ve projeksiyon **tek modülden** gelir; hiçbir poligon
  iki yerde kopyalanmaz.
- **Skill kullanımı:** plan aşamasında ilgili `.agents/skills/` girdileri okunur (her pakette
  belirtildi).

---

# İŞ PAKETİ A — Salt-Harita Düzeni (HUD Sadeleştirme)

> Kapsanan istekler: **(1)** sol keşif + sağ arşiv bölümlerinin ve "Defterim"in tamamen
> kaldırılması · **(4)** sağda solda duran dağınık küçük yazıların temizlenmesi.

## Amaç
Sayfayı **salt haritaya** indirmek. Kullanıcı haritada "kaybolma" hissi yaşamalı. Sol filtre/keşif
rayı, sağ arşiv rayı ve "Defterim" (saha defteri) **tamamen kaldırılacak**. Ekranda yalnızca şu
kalacak: 3D harita, **pusula**, **koordinat bilgisi**, küçük bir **ses aç/kapa** düğmesi, bir de
bölge odaktayken görünen **"Tüm Anadolu'ya Dön"** düğmesi. Bunların dışındaki tüm mikro-yazılar
silinecek.

## Kapsam

**Değişecek dosyalar**
- `src/App.tsx`
- `src/styles.css`
- (gerekirse) `src/context/MapReducer.tsx` — yalnızca ölü state/action temizliği
- (gerekirse) `tests/map-state.test.ts`, `tests/grimoire.test.tsx` — kaldırılan UI'ye bağlı testler

**Değişmeyecek**
- `src/data/*`, `src/types/*`, `scripts/*` (veri/generator)
- `src/components/Grimoire.tsx` davranışı (kitap açılıp kapanmaya devam eder)
- `AtlasMap` sahne mantığı (yalnızca dış layout değişiyor)

## Kaldırılacaklar (net liste)

`src/App.tsx`
- `JournalPanel` bileşeni (14–45. satırlar) ve `journal-trigger` düğmesi (107. satır).
- `filter-rail` `<aside>` bloğu (111–126. satırlar): arama, ANLATI TÜRÜ pilleri, GÜVEN DÜZEYİ
  seçimi, MOTİF LEY-LINE seçimi, "Yalnızca favoriler", "Filtreleri temizle".
- `archive-rail` `<aside>` bloğu (144–164. satırlar): bölge şeridi + kayıt listesi.
- `topbar-meta` ("71 kayıt · 7 bölge", 101. satır).
- `map-toolbar` bloğu (129–132. satır) — bölge başlığı ve "Tüm harita" butonu yerine sade yüzen
  geri-dön düğmesi (aşağıya bak).
- `map-legend` (138. satır) ve `map-footline` (141. satır).
- `bottom-bar` `<footer>` (167. satır).
- Artık kullanılmayan `search`, `favoritesOnly`, `filteredRecords`, `motifs` state/hesapları.
- Kullanılmayan ikon importları (`Search`, `SlidersHorizontal`, `BookMarked`, `ChevronDown`, `Eye`,
  `Bookmark`, `Check` vb. — yalnızca hâlâ kullanılanlar kalır).

`src/styles.css`
- Yukarıdaki kaldırılan bloklara ait sınıflar (`filter-rail`, `archive-rail`, `journal-*`,
  `topbar-meta`, `map-legend`, `map-footline`, `bottom-bar`, `map-toolbar`, `region-*`,
  `record-list*`, `record-card*`, `filter-*`, `select-label`, `search-field` vb.) silinir.
- Map canvas tam ekranı kaplayacak şekilde `.atlas-layout`, `.map-column`, `.map-canvas-wrap`
  yeniden düzenlenir.

## Korunacaklar
- **Pusula** (`.map-compass`, 139. satır) ve **koordinat** (`.map-coordinate`, 137. satır) korunur —
  kullanıcı bunları beğendi. Temiz bir köşeye (öneri: pusula sağ-alt, koordinat onun üstünde/yanında)
  yerleştir; tek, toplu bir blok olarak dur.
- **Ses düğmesi** (`sound-toggle`, 102–106. satır) korunur; kompakt hâle getir (yalnızca ikon +
  durum). Prosedürel ambiyans davranışı `useProceduralAmbience` aynen kalır.
- **Marka başlığı** ("Tekinsiz Harita") korunur ama minimal: küçük, üst köşe, dikkat çekmeyen.
- **`Grimoire`** modalı ve açılışı: bir pin veya bir kayıt seçilince kitap açılmaya devam eder.
- **Keşif/favori durumu**: `discoveredIds` (pinlerde "Keşfedildi" işareti) ve `favoriteIds`
  (kitaptaki ayraç) **korunur**; bunların UI'sı kalkıyor ama davranış bozulmaz.

## Yeni minimal yerleşim
- `.map-canvas-wrap` (veya eşdeğeri) viewport'un tamamını kaplar (full-bleed).
- Yüzen HUD katmanları (pointer-events yalnız kendi düğmelerinde):
  - **Üst-sol:** marka başlığı (küçük).
  - **Üst-sağ:** ses aç/kapa (kompakt).
  - **Alt-sağ:** pusula + koordinat bloğu.
  - **Bölge/kayıt odaktayken:** "⟵ Tüm Anadolu'ya Dön" düğmesi (üst-sol veya üst-orta).
    Tıklanınca `RETURN_OVERVIEW` dispatch edilir. `activeRegion || selectedRecordId` yoksa görünmez.
- Hiçbir sabit mikro-yazı, etiket, "eyebrow", footer veya legend kalmayacak.

## MapReducer notu
- `narrativeFilter`, `confidenceFilter`, `motifFilter` state'leri haritayı süzmek için kullanılıyordu.
  UI kalktığı için pratikte `'Tümü'`/`null` kalırlar → tüm kayıtlar görünür. Bu **kabul edilebilir**;
  reducer'ı bozmadan bırak (ileride motif ley-line'ı kitaptan tetiklenecek).
- `journalOpen` + `TOGGLE_JOURNAL` artık kullanılmıyor: ya kaldır (ilgili testi güncelle) ya da
  yorumla bırak. `favoriteIds`/`discoveredIds` **kalır**.
- `AtlasMap`'e artık `records` olarak doğrudan `folkloreData` (veya yalnızca bölge/pin işaretlemesi
  için gerekli sade liste) geçilebilir.

## Teknik yönlendirme
- Yüzen HUD için `position: absolute` + `inset` yerleşimi; `pointer-events: none` ile sarmalayıp
  sadece düğmelere `pointer-events: auto`.
- Tailwind v4 utility'lerini mümkün olduğunca kullan; kalan özel stiller `styles.css`'te.
- Mobilde (≤ 560px) HUD blokları çakışmayacak şekilde küçülür.

## A — Kabul kriterleri
- DOM'da `filter-rail`, `archive-rail`, `journal-*`, `bottom-bar`, `map-legend`, `map-footline`
  ve `topbar-meta` **yok**.
- Ekranda yalnızca: 3D harita · marka (küçük) · ses düğmesi · pusula · koordinat · (odakta)
  geri-dön düğmesi.
- Harita tam ekran ve responsive; pin → kitap akışı çalışıyor; keşfedildi/favori işaretleri çalışıyor.
- `npx tsc -b` temiz · `npm test` yeşil (kaldırılan UI'ye bağlı testler güncellenir) ·
  `npm run data:check` geçer.
- Kullanılmayan import/state/CSS artığı yok.

## A — Kullanılacak skill'ler
`ui-ux-pro-max`, `impeccable`, `design-system`, `frontend-design`, `vercel-react-best-practices`,
`vercel-composition-patterns`.

---

# İŞ PAKETİ B — Gerçek Türkiye Haritası, Runeterra Tarzı ⭐ (en önemli)

> Kapsanan istek: **(3)** Mevcut harita tamamen yanlış ve istenen stilde değil. **Gerçek** Türkiye
> haritası oluşturulup **Runeterra haritası tarzında** üretilecek. Bu, **döngüler ve
> karşılaştırmalarla** sağlanacak.

## Amaç
`AtlasMap`'teki elle yazılmış kaba poligonu, **gerçek Türkiye coğrafyasına sahip** ve **League of
Legends Runeterra Interactive Map** estetiğinde bir 3D topografik haritayla değiştirmek. Doğruluk,
bir **doğrulama döngüsü + otomatik karşılaştırma** ile garanti edilir.

## Mevcut sorun (tespit)
- `src/components/AtlasMap.tsx` → `turkeyOutline` (23–32. satırlar): düz çizgilerle bağlanmış ~46
  noktalı uydurma bir poligon. Ege kıyısı, Trakya, Boğazlar, Karadeniz girinti-çıkıntısı, adalar ve
  göller yok → silüet **yanlış**.
- Projeksiyon `toWorld` (19–21. satır): `[(lng-35)*0.63, (lat-39)*1.03]` — enlem ölçeği düzeltmesi
  yok → şekil bozuk (gerçekte boylam dereceleri enleme göre daralır).
- Kabartma: 12 statik `ridgeTriangles` (34–47. satır) — gerçek dağ sıralarıyla ilgisi yok.

## Gereksinimler

### 1) Gerçek geometri kaynağı
- Türkiye sınırını **gerçek GeoJSON**'dan al ve projeye vendor et: `src/data/geo/turkey.geo.json`
  (kaynak + lisans notu dosyanın başında yorumla). Önerilen kaynaklar: Natural Earth
  `ne_10m_admin_0_countries` (TUR) veya `world-atlas` / `geojson` paketindeki Türkiye poligonu.
- Opsiyonel çekme script'i: `scripts/fetch-geo.mjs` (çıktı **commit'lenir**; script başarısız olursa
  mevcut dosyaya dokunmaz).
- Mümkünse koru: **Trakya**, **İstanbul/Çanakkale Boğazları**, **Marmara adaları**, Ege kıyı
  girintileri. Adalar opsiyonel; en az ana kara doğru olmalı.

### 2) Bölge sınırları / maskeleri
- 7 bölge için `src/data/geo/regions.geo.json` (gerçek idari bölge sınırı yoksa makul yaklaşım).
  Amaç: **biyom boyama** ve arma konumu. Kesin idari sınır şart değil; bölge merkezleri +
  Voronoi/yakınlık ile maske üretmek yeterli.

### 3) Ortak projeksiyon (tek doğruluk kaynağı)
- `src/map/projection.ts`: tutarlı bir projeksiyon. Öneri: **equirectangular + `cos(lat)` düzeltmesi**
  veya gerçek **Mercator**. `toWorld(lat,lng) → [x,y]` ve tersi buradan gelir.
- `AtlasMap` de, C paketindeki parşömen açılışı da **aynı** projeksiyonu kullanır. İki yerde
  kopyalanmaz.

### 4) 3D geometri
- `src/map/buildTurkeyGeometry.ts`: GeoJSON ring'lerinden (`Polygon`/`MultiPolygon`, delikler dahil)
  `THREE.Shape` → `ExtrudeGeometry` (relief kalınlığı + hafif bevel). Ayrı bir **üst yüzey**
  (landmesh) ve **kıyı hattı** (`LineLoop`) üretir.
- **Sadeleştirme:** Douglas–Peucker ile köşe sayısını düşür (perf), ama IoU hedefini koruyacak
  şekilde — sadeleştirme toleransı doğrulama döngüsüyle seçilir (aşağıda).

### 5) Terrain (kabartma)
İki yaklaşımdan birini seç ve planında gerekçelendir:
- **(a) DEM** varsa düşük çözünürlüklü yükseklik haritası → vertex displacement.
- **(b) Prosedürel (önerilen):** çok oktavlı fBm noise + **bölge bazlı genlik**:
  - Doğu Anadolu / Karadeniz / Akdeniz → yüksek, engebeli.
  - İç Anadolu → düz tuzla, alçak.
  - Güneydoğu → orta yüksek plato.
  - Ege → orta, parçalı sırtlar.
- Dağ sıraları kabaca **gerçek yerlerde** olsun: Toroslar (güney), Kuzey Anadolu Dağları (kuzey),
  Doğu'daki yüksek volkanik kuşak. Bölge genliği + yönlü (anisotropik) noise ile yaklaş.
- **Kıyı şelfi/batimetri:** deniz tabanı için negatif yükseklik + eş-derinlik çizgileri.

### 6) Runeterra stili (master prompt Bölüm 3 ile birebir)
- **Deniz:** `#060e12` → `#0c1d24`; yavaş sürüklenen **deniz-sisi** katmanı; soluk **batimetri**
  eş-çizgileri; kenar **vinyeti**; pusula filigranı (HUD pusulasından ayrı, zeminde).
- **Biyom renkleri:** Marmara koyu-zümrüt/pus · Ege zeytin-slate · Akdeniz koyu Toros · İç Anadolu
  altın-okra · Karadeniz sisli koyu çam · Doğu Anadolu kar/gri-slate · Güneydoğu kehribar-kireç.
  (Master prompt Bölüm 3.3 tablosu.)
- **Painterly/gravür doku:** hafif `bump`/`normal`, kontur çizgileri, `fog`, mistik ışık (mevcut
  `ambientLight`/`directionalLight`'ı yeniden ayarla; sıcak altın + soğuk teal karşıtlığı).
- **Sınır hattı:** antik altın `#c8aa6e` (`LineLoop`).
- **Armalar ve pinler:** yeni projeksiyonla doğru konumlara oturur; pin'ler `folkloreData.geo`
  (lat/lng) ile yerleşir — projeksiyon düzelince kendiliğinden doğru olur.

### 7) DÖNGÜ + KARŞILAŞTIRMA (kritik — istek burada karşılanır)
`scripts/verify-turkey-map.mjs` + `package.json`'a `"map:verify"` script'i:
1. **Referans maske:** gerçek Türkiye poligonunu bir raster ızgaraya (örn. 512×256) doldur → `A`.
2. **Üretilen maske:** haritanın kullandığı kara poligonunu (sadeleştirme sonrası) aynı ızgaraya
   doldur → `B`.
3. **IoU** = `|A∩B| / |A∪B|`. **Hedef: ≥ 0.97.**
4. **Döngü:** Douglas–Peucker toleransını kaba→ince tara; IoU ≥ 0.97'yi geçen **en düşük köşe
   sayılı** sürümü seç (perf). Yakınsamazsa toleransı artır, raporla.
5. **İkincil metrikler:** kıyı uzunluğu oranı, aspect/bounding-box, ve şu referans noktaların kara
   içinde kalması: İzmir, İstanbul, Antalya, Trabzon, Van, Mardin, Samsun.
6. Eşik altındaysa **başarısız çıkış kodu**; her adımı konsola raporla.
7. **Görsel karşılaştırma (isteniyor):** dev sunucusunu başlatıp (Playwright / `webapp-testing`)
   haritanın kare görüntüsünü al; referans Türkiye silüetiyle **piksel-diff / SSIM** uygula;
   döngüde seed ve sadeleştirme ayarlarını iyileştirip tekrar karşılaştır. Sonucu raporla.

### 8) Entegrasyon
- `AtlasMap.tsx` yeni `projection` + `buildTurkeyGeometry` kullanır; `turkeyOutline` ve
  `ridgeTriangles` **kaldırılır**.
- Region crest'leri gerçek bölge merkezlerine göre; `src/data/regions.ts` konumları güncellenir.
- Mevcut interaksiyonlar korunur: `<Html>` medalyon pin'ler, pin kümeleri, `MapControls`, damped
  fly-to, `frameloop="demand"`, `reduce motion` davranışı, WebGL error boundary.

### 9) Performans
- Sadeleştirilmiş ama IoU hedefli geometri; terrain düşük-çokgenli; hedef 60fps.
- Geometri/materyal `dispose` edilir; `useFrame` içinde `setState` yok.

## B — Kabul kriterleri
- `npm run map:verify` çıkar ve **IoU ≥ 0.97** ile **geçer**.
- Silüet görsel olarak **gerçek Türkiye**; Ege kıyısı, Trakya, Boğazlar, Karadeniz, Güneydoğu doğru.
- Estetik master prompt Bölüm 3 (renk/ışık/doku) ile tutarlı; Runeterra hissi.
- Pin'ler doğru illerde; arma konumları bölge merkezlerinde.
- Projeksiyon tek modülden; eski poligon/projeksiyon kodunda kalmadı.
- `npx tsc -b` temiz · `npm test` yeşil · yeni `tests/map-geometry.test.ts` (IoU + referans noktalar
  + sadeleştirme kapısı) · `npm run data:check` geçer.

## B — Sunulacak plan (onay için)
1. Geo kaynağı ve vendor edilecek dosyalar.
2. Projeksiyon seçimi ve formülü.
3. Sadeleştirme + IoU döngüsünün tasarımı ve eşikleri.
4. Terrain yaklaşımı ((a) DEM mi (b) prosedürel mi) ve gerekçesi.
5. Shader/materyal planı (deniz, sis, batimetri, kontur).
6. Entegrasyon ve test planı.

## B — Kullanılacak skill'ler
`threejs-r3f`, `threejs-scene`, `threejs-shaders`, `threejs-spatial-data`, `r3f-best-practices`,
`three-best-practices`, `web3d-webgl`, `algorithmic-art` (prosedürel doku/desen).

---

# İŞ PAKETİ C — Parşömen Açılışı + Haritanın Mürekkeple Belirmesi

> Kapsanan istek: **(2)** Sayfa açılışında **sarılı bir parşömen** görünsün; parşömen yavaşça
> **açılsın**; açıldıktan sonra **boş kâğıt üzerinde harita sınırları oluşmaya başlasın**
> (Çapulcular Haritası hissi), sonra 3D haritaya geçilsin.

## Amaç
Uygulama ilk açıldığında kısa, sinematik bir **açılış sekansı**: rulo parşömen → açılma (unfurl) →
boş parşömen üzerine **mürekkeple çizilen** Türkiye sınırları → yumuşak geçişle canlı 3D harita.

> Bağımlılık: çizilen hat, `B` paketindeki **ortak geometri/projeksiyon** modülünü kullanmalı ki 3D
> kıyı hattıyla birebir aynı olsun. `B` henüz yapılmadıysa mevcut `turkeyOutline` / projeksiyon
> kullanılır ve sonra otomatik aynı kaynağa bağlanır.

## Kapsam

**Yeni dosyalar**
- `src/components/intro/ScrollIntro.tsx` — açılış overlay'i (aşamalı zaman çizelgesi).
- `src/components/intro/InkOutline.tsx` — SVG mürekkep çizimi (paylaşılan geometriden).
- `src/hooks/useIntroState.ts` — "gösterildi" bayrağı (localStorage) + atlama durumu.
- `tests/scroll-intro.test.tsx` — atlama / reduced-motion / localStorage testleri.

**Değişecek dosyalar**
- `src/App.tsx` — overlay'i mount et; haritaya geçişte görünürlük kontrolü.
- `src/styles.css` — parşömen dokusu, rulo, vinyet, mürekkep stili.
- (gerekirse) `src/main.tsx`.

**Değişmeyecek**
- `AtlasMap` sahne mantığı (yalnızca intro bittiğinde görünür/aktif olur).
- Veri katmanı.

## Gereksinimler

### Aşamalar (zaman çizelgesi)
1. **Kapalı rulo (0 – ~0.8s):** ekranın ortasında **sarılı** parşömen rulosu; altın/kırmızı şerit
   bağı ve mum/altın kilit; hafif "nefes" (breathe) animasyonu; çevresi karanlık vinyet.
2. **Açılma (0.8 – ~2.2s):** rulo **dikey olarak açılır** — üst ve alt silindir birbirinden
   uzaklaşır, ortadaki kâğıt ortaya çıkar. Gerçek "unroll" hissi: silindir gradyanları,
   `box-shadow`, kâğıt grain, kenarlarda kıvrılma. (clip-path / scaleY / SVG transform.)
3. **Mürekkep çizimi (2.2 – ~4s):** boş parşömen üzerine harita **çizilir**:
   - Önce **Türkiye kıyı hattı** sol→sağ, `stroke-dasharray/dashoffset` ile (tüy kalem hissi; hafif
     `feTurbulence + feDisplacementMap` ile kenar pürüzü).
   - Ardından **dağ/iç sınır taramaları** ve **bölge arması** işaretleri belirir (soluk→koyu).
   - İsteğe bağlı: yer adları için küçük noktalar/işaretler sırayla belirir.
4. **Geçiş (4 – ~4.6s):** parşömen overlay'i **crossfade** ile saydamlaşır; altındaki 3D harita ortaya
   çıkar. 3D sahnede de kıyı hattı kısa bir "çizilme" (drawRange/scale) ile belirir; armalar ve
   pin'ler **stagger** ile gelir.

### Davranış kuralları
- **Atlanabilir:** herhangi bir tıklama, `Esc`, `Space` veya dokunma → intro anında biter, harita
  görünür.
- **Bir kez:** `localStorage` anahtarı `anatolian-tales.intro.v1` (`"seen"`). İkinci ziyarette intro
  **gösterilmez**. İstenirse `?intro=1` (veya `?intro=force`) ile yeniden tetiklenir.
- **Reduced motion:** `prefers-reduced-motion: reduce` → intro tümden atlanır; harita anında.
- **Performans:** intro bitince overlay **unmount** edilir; 3D canvas intro sırasında arkada
  hazırlanabilir ama `frameloop` intro bitince aktifleşir (ya da intro bittiğinde mount edilir).
  Bellek/CPU sızıntısı yok; animasyon 60fps.
- **Ses (opsiyonel):** açılışta hafif **kâğıt açılma** ve **mürekkep** SFX (mevcut prosedürel Web
  Audio altyapısıyla; harici dosya yok). Ses kapalıysa sessiz geçer.

### Tek doğruluk kaynağı
- Çizilen kıyı hattı, 3D haritadaki hat ile **aynı** kaynaktan gelir: `B` paketinin
  `src/map/projection.ts` + geometri modülü (yoksa geçici olarak `turkeyOutline` tek yerden export
  edilir ve `AtlasMap` de oradan import eder). **İki yerde poligon kopyalanmaz.**

## Teknik yönlendirme
- `framer-motion`: `motion` + `AnimatePresence`; aşamalı akış için `useAnimate` zaman çizelgesi veya
  adım adım `state` + `onAnimationComplete`.
- Parşömen dokusu ve rulo: CSS gradient + SVG `feTurbulence` noise; yanmış kenar vinyeti.
- Mürekkep çizimi: SVG `path` + `pathLength`/`strokeDasharray`; çizgi uçlarında küçük "damla".
- Crossfade: overlay `opacity: 1 → 0`, altındaki canvas `opacity: 0 → 1`; `pointer-events` intro
  bitince haritaya geçer.
- Overlay erişilebilirliği: `role="presentation"`; intro'nun atlanabilir olduğunu belirten gizli bir
  "Atla" düğmesi (klavye için) bulunsun.

## C — Kabul kriterleri
- İlk açılışta akıcı sekans: rulo → açılma → mürekkeple sınır çizimi → haritaya geçiş (60fps).
- Çizilen hat, haritadaki kıyı ile **birebir aynı** (ortak modülden).
- Tıklama/klavye/dokunma ile atlanabiliyor; `prefers-reduced-motion`'da atlanıyor.
- İkinci açılışta gösterilmiyor (`localStorage`); `?intro=1` ile zorlanabiliyor.
- Intro bittiğinde overlay DOM'dan kalkıyor; harita tam etkileşimli.
- `npx tsc -b` temiz · `npm test` yeşil (`tests/scroll-intro.test.tsx` dahil) ·
  `npm run data:check` geçer.

## C — Sunulacak plan (onay için)
1. Zaman çizelgesi ve aşama süreleri.
2. Parşömen açılma tekniği (SVG mi, CSS mi) ve gerekçesi.
3. Ortak geometri modülünün nereden besleneceği.
4. Atlama / reduced-motion / localStorage akışı.
5. 3D sahnede "çizilme" efektinin nasıl tetikleneceği (canvas ↔ overlay geçişi).

## C — Kullanılacak skill'ler
`animate`, `framer-motion`, `choreograph`, `emil-design-eng`, `canvas-design`, `frontend-design`.

---

# UYGULAMA SIRASI

**A → B → C.**
- **A** bağımsız ve en hızlı kazanım; layout'u sadeleştirir.
- **B** haritanın temelini (gerçek geometri + projeksiyon + stil) kurar.
- **C**, **B**'nin ortak geometri modülünü kullanır (bağımlılık). `B` bitmeden başlatılırsa geçici
  olarak mevcut `turkeyOutline` ile çalışır.

Her paket sonunda: `npx tsc -b` → `npm test` → `npm run data:check` (B'de ayrıca `npm run map:verify`).
Kırılma varsa sonraki pakete geçilmez.

---

# TOPLU KABUL KRİTERLERİ (Definition of Done)

- [ ] Sol keşif rayı, sağ arşiv rayı ve "Defterim" DOM'dan kaldırıldı; sayfa salt-harita.
- [ ] Kalan HUD yalnızca: marka (küçük) · ses düğmesi · pusula · koordinat · (odakta) geri-dön.
- [ ] Sabit dağınık mikro-yazı/legend/footer kalmadı.
- [ ] `npm run map:verify` **IoU ≥ 0.97** ile geçiyor; silüet gerçek Türkiye.
- [ ] Harita estetiği Runeterra (renk/ışık/doku) ile tutarlı.
- [ ] İlk açılışta parşömen sekansı akıcı; atlanabilir; reduced-motion'da atlanıyor; ikinci açılışta yok.
- [ ] Çizilen kıyı hattı 3D haritayla birebir (ortak modül).
- [ ] Pin → kitap akışı, keşfedildi/favori işaretleri çalışıyor.
- [ ] `npx tsc -b` temiz · `npm test` yeşil · `npm run data:check` geçer.
- [ ] Veri katmanı içeriği değişmedi; kullanılmayan kod/CSS artığı yok; 60fps.

---

# İLK CEVABIN NE OLMALI

Bana (kullanıcıya) **kod yazmadan** önce şunu ver:
1. Üç paketi kapsayan tek uygulama planı (dosya/dizin listesi, yeni modüller).
2. B paketi için: geo kaynağı seçimi, projeksiyon formülü, sadeleştirme+IoU döngüsü tasarımı,
   terrain yaklaşımı, shader planı.
3. C paketi için: zaman çizelgesi ve teknik seçimler.
4. Riskler ve belirsizlikler (özellikle geo kaynağı erişimi ve adalar/boğazlar detayı).

Onay sonrası **A → B → C** sırasıyla, her adımda kalite kapılarını çalıştırarak uygula.
