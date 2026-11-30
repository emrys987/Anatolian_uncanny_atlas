# HANDOFF & UYGULAMA PLANI — "Anadolu'nun Tekinsiz Haritası"
### Yeni bir Codex oturumuna devredilecek tam brief

> **Yeni oturum:** Bu dosyayı baştan sona oku. Önce `.agents/skills/`'teki ilgili skill'leri,
> sonra `AGENTS.md`, `MASTER-PROMPT.md` (anayasa) ve `MASTER-CHANGE-PROMPT*.md` dosyalarını
> referans al. **Herhangi bir kod yazmadan önce §9'daki gibi bir plan sun ve onay bekle.**

---

## 1) PROJE ÖZETİ

Interaktif **3D folklorik irfan haritası** + **dijital grimoire** (kitap). Anadolu'nun tekinsiz
anlatılarını (memorat/efsane/halk inanışı) **League of Legends Runeterra Interactive Map**
estetiğinde gezilebilir kılan bir web deneyimi.

**Konum:** `/Users/tuna/Documents/anatolian_tales`

**Teknoloji yığını (SABİT):**
- React 19 · TypeScript (strict) · Vite 7 · Tailwind v4 (`@tailwindcss/vite`)
- `three` 0.187 · `@react-three/fiber` 9 · `@react-three/drei` 10 · `three-stdlib`
- `framer-motion` · `lucide-react`
- Durum: `useReducer` + `localStorage` (`src/context/MapReducer.tsx`)
- Ses: Web Audio API (prosedürel, harici dosya yok)

**İçerik:** `anadolu-korku-hikayeleri-derlemesi.md` → 71 kayıt, 7 bölge, 27 kaynak URL.
Veri generator'la üretilir ve testle doğrulanır. **Veri katmanı içeriği DEĞİŞTİRİLMEZ.**

---

## 2) ÇALIŞTIRMA & KALİTE KAPILARI

```bash
npm run dev            # geliştirme sunucusu (Vite)
npm run build          # tsc -b && vite build
npm test               # vitest (şu an 47 test: 46 geçer, 1 FAIL)
npm run data:check     # 71 kayıt + kaynak URL doğrulama
npm run map:verify     # Türkiye coğrafyası IoU doğrulaması (~%99.8)
npm run geo:regions    # il→bölge birleştirme (regions.geo.json üretir)
npm run geo:heightmap  # DEM/gri PNG → public/terrain/turkey-heightmap.png
```

**Her değişiklikten sonra zorunlu:** `npx tsc -b` hatasız · `npm test` yeşil ·
`npm run data:check` geçer · `npm run map:verify` geçer. 60fps + `prefers-reduced-motion`.

---

## 3) ÖNEMLİ DOSYALAR

| Alan | Dosyalar |
|---|---|
| Tip/veri | `src/types/folklore.ts`, `src/data/folkloreData.ts`, `src/data/regions.ts` |
| Coğrafya | `src/data/geo/turkey.geo.json`, `regions.geo.json` (7 MultiPolygon), `turkey-provinces.geo.json`, `province-region-map.json`, `ATTRIBUTION.md` |
| Projeksiyon | `src/map/geo-core.mjs`, `src/map/projection.ts` |
| Bbox/hizalama | `scripts/geo-bounds.mjs` (`createGeoBounds`, `geoToPixel`, `rasterizeGeometryMask`) |
| 3D sahne | `src/components/AtlasMap.tsx` |
| Terrain | `src/map/TerrainFromTextures.tsx`, `src/map/terrain-sampler.ts`, `src/map/buildTurkeyGeometry.ts` |
| Ambiyans | `src/map/mapAmbience.ts` (göller, nehirler, parçacıklar, sınır kalınlığı) |
| Grimoire | `src/components/Grimoire.tsx`, `src/components/LivingArtwork.tsx` |
| Intro (mevcut) | `src/components/intro/ScrollIntro.tsx`, `InkOutline.tsx`, `src/hooks/useIntroState.ts` |
| Kabuk | `src/App.tsx`, `src/styles.css`, `src/main.tsx` |
| Asset'ler | `public/terrain/` (turkey-color.png, turkey-heightmap.png, turkey-silhouette.png), `assets/` |
| Script'ler | `scripts/build-*.mjs`, `dem-reader.mjs`, `heightmap-core.mjs`, `export-turkey-silhouette.mjs` |
| Dokümanlar | `MASTER-PROMPT.md`, `SKILLS.md`, `AGENTS.md`, `MASTER-CHANGE-PROMPT.md`, `MASTER-CHANGE-PROMPT-2.md`, `MASTER-CHANGE-PROMPT-3.md`, `PROGRESS.md` |

---

## 4) ŞU ANA KADAR TAMAMLANAN — YENİDEN YAPMA

- ✅ **Gerçek Türkiye geometrisi + projeksiyon** (kaba poligon kaldırıldı). `map:verify` IoU %99.8.
- ✅ **7 bölge poligonları** (`regions.geo.json`, il-union ile üretiliyor).
- ✅ **Terrain** : `public/terrain/` dokularıyla **displacement shader** (yükseklikle kabartma),
  silüet = alpha mask; `uScale` açılış kontrolü.
- ✅ **Ambiyans**: su shader'ı, bulut gölgeleri, parçacıklar, göller (Tuz/Van/Eğirdir/Beyşehir),
  nehirler (Fırat/Karasu/Kızılırmak/Sakarya/Yeşilırmak), kıyı + bölge sınır çizgileri.
- ✅ **Faz 4 / madde 1**: Bölge dolgusu + hover'da **camsı parlama** (test: `map-region-glow.test.ts`).
- ✅ **Faz 4 / madde 2**: **Pin'ler yalnız bölge seçilince görünüyor** (`AtlasMap.tsx:299`).
- ✅ Grimoire modalı düzeltildi (`.modal-scrim` var), focus trap, klavye ←/→ + Esc.
- ✅ Heightmap boru hattı (GeoTIFF/HGT/ASC/BIL okuyucu + gri PNG üretimi), prosedürel fallback.
- ✅ Kabuk sadeleştirildi (sol/sağ paneller + defter kaldırıldı), pusula + koordinat + ses düğmesi.

> **Durum:** `npm test` → **46 geçer, 1 FAIL** (`tests/map-alignment.test.ts`). Build geçiyor.

---

## 5) KALAN / EKSİK İŞLER — ÖNCELİKLİ BACKLOG

### 🔴 P0 — Kırık hizalama (Faz 4 / madde 3)
**Sorun:** `public/terrain/turkey-color.png` (2048×864), geometrinin bbox'ına (`createGeoBounds`)
**hizalı değil** → pin'ler boyalı haritaya göre kaymış görünüyor. `tests/map-alignment.test.ts`
İstanbul'da düşüyor (`landVotes = 0`).
**İki kök neden:**
1. Renk dokusu bbox'a kayıtlı (registered) değil (şekil de stilize).
2. İstanbul **Boğaz üzerinde** → 5×5 pencere tamamen turkuaz deniz (doğru haritada bile su çıkar);
   görüntünün **sağ kenarında koyu bant** bbox tespitini bozuyor.
**Yapılacak:**
- `scripts/align-color-map.mjs`: deniz sınıflayıcıyı sağlamlaştır (koyu/düşük-doygun = deniz; kenar
  bantlarını yok say) → boyanmış **kara bbox'ını** bul → silüet kara bbox'ına **affine (ölçek+kaydır)**
  → hizalı `turkey-color.png` yaz (2048×864). Opsiyonel `scripts/color-calibration.json` ile manuel
  override + dev overlay. `package.json`'a `"geo:align-color"`.
- **Testi düzelt:** birincil ölçüt **boyanmış kara bbox ≈ silüet kara bbox** (tolerans birkaç px).
  Şehir kontrolü kalırsa: Boğaz/kıyı şehirlerini çıkar; **Ankara, Konya, Kayseri, Şanlıurfa** gibi
  kara içi noktalar + 3×3 pencere + eşik ≥ 5.

### 🔴 P0 — Faz 4 / madde 4: Zoom-out sınırı
`AtlasMap.tsx:148` → `MapControls ... maxDistance={48}`. Küçült (~30) ki harita **küçücük kalmasın**;
`FocusRig` `overviewDistance` ile uyumlu olsun.

### 🔴 P0 — Faz 4 / madde 5: Pin'ler süzülmesin
- Overlay projeksiyonunu **canvas'ın bounding rect'ine** göre hesapla (window'a göre değil), DPR'yi kat;
  `.map-html-target`/`.map-entity-overlay` canvas ile birebir aynı boyut/konumda olsun.
- **Sayfa scroll'unu kaldır:** `body`/`.app-shell` her boyutta `overflow: hidden`
  (mevcut `@media (max-width:1020px){ body{overflow:auto} }` kaldırılsın).
- Gerekirse elle projeksiyon yerine drei `<Html>` ile pin'i 3D noktasına bağla.
- **Kabul:** pan/zoom'da pin coğrafi noktasına yapışık kalır; süzülme yok.

### 🔴 P0 — Faz 4 / madde 6: Giriş ekranı
Mevcut `ScrollIntro` **kaldırılacak** (silme; kullanımdan çıkar) → yerine `TitleScreen`:
- Arka planda **blurlu** harita (canvas görünür + blur + koyu overlay + vignette).
- Ortada temaya uygun **"Anadolu Tekinsiz Hikayeler Haritası"** başlığı (altın, geniş harf aralığı).
- Altta **"Keşfe Başla"** butonu; basınca blur kalkar, yazılar fade-out, harita interaktif olur.
- Klavye (Enter/Space), reduced-motion desteği. 60fps.

### 🟠 P1 — Grimoire derinleştirme (Faz 2'den kalan)
- **3. sayfa (bölgesel varyantlar)** — şu an 2 sayfa (`Grimoire.tsx` `Math.min(1,...)`); `variantOf`
  olan kayıtlar için karşılaştırma sayfası + kamerayı varyanta uçuran bağlantılar.
- **Tıklanabilir motifler** — kitap Sayfa 2'deki motifler buton olsun; tıklayınca `SET_MOTIF_FILTER`
  → haritada ley-line. (Şu an motifler düz `<ul>`; filtre UI'sı kaldırıldığı için başka tetikleyici yok.)

### 🟠 P1 — Runeterra biyom eşlemesini cilala (Faz 3 / madde 3)
Bölge → Runeterra analoğu paleti (Marmara=Demacia yeşili, İç Anadolu=Shurima okra/tuzla,
Karadeniz=sisli koyu orman, Doğu=Freljord kar, Akdeniz=Targon kireç, Ege=Ionia zeytin) dokuya
veya vertex boyamaya tutarlı uygulansın; sınırlarda yumuşak geçiş.

### 🟠 P1 — Gerçek DEM entegrasyonu
Şu an heightmap **prosedürel fallback** (DEM dosyası yok). `assets/dem/`'e gerçek DEM (EPSG:4326,
örn. Copernicus GLO-30 / SRTM) konunca `npm run geo:heightmap` gerçek kabartma üretsin.

### 🟡 P2 — Görsel varlık katmanı
- `<LivingArtwork />` prosedürel; `public/art/<id>.webp` drop-in desteklensin; `FolklorRecord.art`
  (`ArtDirection`) alanları **hiç doldurulmamış** (style anchor şablonlarıyla) — gerekirse üret.

### 🟡 P2 — Performans / temizlik
- Bundle: `vendor-three` ~752KB → 3D sahneyi `React.lazy` + dynamic import ile ayır.
- Ölü kod: `src/map/Gemini_Generated_Image_5xttze5xttze5xtt.png` (yanlış yerde binary) silinsin.
- Kullanılmayan CSS/import temizliği.

### 🟡 P3 — Sürüm kontrolü
- Proje **git reposu değil**. `git init` + `.gitignore` (mevcut) + checkpoint commit önerilir.

---

## 6) KISITLAR (İHLAL EDİLMEZ)

- **Veri sadakati:** `src/data/folkloreData.ts`, `src/types/folklore.ts`, `scripts/folklore-source.mjs`
  içeriği değişmez. Bölgesel varyantlar birleştirilmez (Bocuk ≠ Bocuk karısı, Markut ≠ Marsık …).
- **Tek doğruluk kaynağı:** projeksiyon ve bbox **tek modülden** (`geo-core.mjs` / `geo-bounds.mjs`);
  poligon/doku hiçbir yerde iki kez kopyalanmaz.
- **Performans:** `useFrame` içinde `setState` yok; geometri/materyal `dispose`; hedef 60fps.
- **Erişilebilirlik:** `prefers-reduced-motion`; klavye; odak yönetimi; ESC ile kapat.
- **Görsel dil:** obsidyen + antik altın (Runeterra); modern/foto öğe yok.

---

## 7) BİLİNEN SORUNLAR & KÖK NEDENLER (özet)

| # | Belirti | Kök neden | Durum |
|---|---|---|---|
| 1 | Kitap/metin bozuktu | `.modal-scrim` CSS'i yoktu | ✅ düzeltildi |
| 2 | Bölgeler haritayı kaplamıyordu | `regions.geo.json` noktaydı | ✅ poligon oldu |
| 3 | Pin'ler kaymış | renk dokusu bbox'a hizalı değil + belirsiz deniz ayrımı | ❌ P0 |
| 4 | Zoom-out'ta harita küçülüyor | `maxDistance={48}` | ❌ P0 |
| 5 | Pin'ler süzülüyor | overlay projeksiyonu + mobil `body{overflow:auto}` | ❌ P0 |
| 6 | Giriş animasyonu zayıf | `ScrollIntro` düşük kalite | ❌ P0 (title screen) |
| 7 | 3D görünüm "açılamıyor" mesajı | agent'ın **headless tarayıcısında WebGL yok** (uygulama bug'ı değil) | ℹ️ bilgi |

> **Not (madde 7):** `Canvas fallback` ("3D görünüm kullanılamıyor") headless/otomatik tarayıcıda
> WebGL olmadığında çıkar; gerçek kod hatası olsaydı `WebGLErrorBoundary` "Harita görünümü açılamadı"
> derdi. Görsel doğrulama **manuel** yapılır (`npm run dev` → tarayıcıda aç).

---

## 8) ÇALIŞMA BİÇİMİ (yeni oturum için)

1. **Önce oku:** `AGENTS.md`, `MASTER-PROMPT.md`, `MASTER-CHANGE-PROMPT-3.md`, bu dosya.
2. **Geniş kalite kapılarını çalıştır** (mevcut durumdan emin ol): `npm test` (1 FAIL beklenir),
   `npm run map:verify`, `npm run data:check` — çıktıyı raporla.
3. **Plan sun, onay bekle** (§9). Sonra **küçük adımlarla** uygula; her adımda kapıları çalıştır.
4. Her adımı ayrı gözden geçirilebilir diff olarak yap. Bağımsız işleri (madde 4,5,6) birbirini
   bloke etmeden ilerlet.
5. Uygulama sırası önerisi: **3 → 4 → 5 → 6 → (P1'ler)**. Ancak **4, 5, 6, 3'e bağlı değildir**;
   3 takılırsa 4–6'yı hemen yap, 3'ü ayrı alt-görev olarak çöz.

---

## 9) İLK CEVABIN (kod yazmadan)

Şunları içeren tek bir plan ver:
1. Mevcut durumun doğrulaması (çalıştırdığın kapıların sonucu).
2. **P0 maddeleri (3, 4, 5, 6)** için: dokunulacak dosya/fonksiyon + teknik yaklaşım + test/doğrulama.
   - Özellikle **madde 3** için renk dokusu kayıt (registration) algoritması ve testin yeni ölçütü.
3. **P1 maddeleri** (grimoire 3. sayfa + motif, biyom cilası, DEM) için kaba plan + riskler.
4. **P2/P3** (art, code-splitting, temizlik, git) için kısa notlar.
5. Uygulama **sırası** ve her adımın **kabul kriteri**.

**Onaydan sonra** uygula; her adımda `tsc -b` / `test` / `data:check` / `map:verify` yeşil kalmalı.
