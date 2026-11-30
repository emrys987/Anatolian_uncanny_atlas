# MASTER PROMPT — "ANADOLU'NUN TEKİNSİZ HARİTASI"
### Etkileşimli 3D Folklorik İrfan Haritası & Yaşayan Grimoire — Uygulama Anayasası

> **Bu dosya projenin tek yetkili briefidir.** Bir ajan (Codex/Claude/aşama) bu projede
> herhangi bir göreve başlamadan önce bu dokümanı + `AGENTS.md` + `SKILLS.md` + kaynak veri
> dosyasını (`anadolu-korku-hikayeleri-derlemesi.md`) okur. Çelişki olursa **veri sadakati
> > görsel şıklık**. Brief ile kaynak veri çelişirse **kaynak veri kazanır**.

---

## BÖLÜM 0 — GÖREV TANIMI

React + TypeScript + Vite ile, Anadolu'nun tekinsiz anlatılarını (memorat, efsane, halk
inanışı) **League of Legends Interactive Runeterra Map** estetiğinde gezilebilir kılan bir
**3D folklorik irfan haritası** ve bu haritadaki her varlığa açılan **3D sayfa-çeviren
dijital grimoire** inşa et. Uygulama tamamen kendi-kendine yeterli olmalı: dış ses dosyası
yok (Web Audio API ile prosedürel), her varlık için dış görsel zorunluluğu yok (prosedürel
`<LivingArtwork />`), tüm keşif ilerlemesi `localStorage`'da kalıcı.

**Ölçüt:** Anlatı içeriği, kaynak derleme dosyasındaki 71 kayda **birebir sadık**; görsel
deneyim ise Runeterra haritasının karanlık yağlıboya + gravür atmosferinde **tek bir
sanatçının elinden çıkmış** gibi tutarlı olmalı.

---

## BÖLÜM 1 — TEKNİK YIĞIN & MİMARİ

- **Çekirdek:** React 18+, TypeScript (**strict: true**), Vite
- **Stil:** Tailwind CSS, `lucide-react`
- **3D:** `three`, `@react-three/fiber`, `@react-three/drei` (topografik relief harita,
  sis/deniz shader'ları, kamera uçuşları, `<Html>` pin overlay'leri)
- **Motion:** `framer-motion` (3D kitap sayfası fizikleri + UI geçişleri)
- **Ses:** Web Audio API (prosedürel ambiyans/SFX — rüzgâr, tandır uğultusu, mistik çan)
- **Durum:** `useReducer` (`src/context/MapReducer.tsx`) + `localStorage` kalıcılığı
- **Mimari:** modüler komponentler, katı TS arayüzleri, `any` yasak

**Klasör yapısı (hedef):**
```
src/
├── types/folklore.ts              # katı arayüzler (Bölüm 2)
├── data/folkloreData.ts           # 71 kayıt, normalize edilmiş
├── context/MapReducer.tsx         # useReducer + localStorage + Web Audio köprüsü
├── components/
│   ├── map/                       # TurkeyTerrain, RegionCrest, EntityPin, LeyLines, CameraRig
│   ├── grimoire/                  # TomeModal, PageFlip, SeamlessPageIllustration, LivingArtwork
│   └── hud/                       # FilterBar, FieldJournal, AudioToggle, GodRays/Vignette
├── audio/                         # ProceduralAmbience.ts, Sfx.ts
└── art/                           # SVG etching katmanları, shader parçaları
public/art/                        # (opsiyonel) <id>.webp/.png drop-in portreler
```

---

## BÖLÜM 2 — VERİ KAYNAĞI & VERİ MODELİ (SADAKAT PROTOKOLÜ)

### 2.1 Tek doğruluk kaynağı
`anadolu-korku-hikayeleri-derlemesi.md` — birleştirilmiş bölgesel rapor derlemesi:

| Bölge | Kayıt No aralığı | Kayıt sayısı |
|---|---|---|
| Marmara ve Trakya | 1–7 | 7 |
| Ege | 1–14 | 14 |
| Akdeniz | 1–7 | 7 |
| İç Anadolu | 1–8 | 8 |
| Karadeniz | 1–10 | 10 |
| Doğu Anadolu | 1–8 | 8 |
| Güneydoğu Anadolu | 1–17 | 17 |
| **TOPLAM** | | **71** |

Ek olarak: her bölgenin "düşük güvenli / karşılaştırmalı / bölgeye genellenemeyen iddialar"
bölümleri **ayrı işaretlenir**, ana kayıtlara karıştırılmaz. 27 bibliyografik kaynak URL'si vardır.

### 2.2 Alan etiketi varyantları → normalize şema
Kaynakta alan adları bölgeden bölgeye değişir; parser bunları **tek şemaya** eşler:

| Normalize alan | Kaynaktaki olası etiketler |
|---|---|
| `name` | `**Ad:**` · `**Ad/varlık:**` · başlık ("N. …") |
| `location` | `**Yer:**` · başlıktaki "—" sonrası |
| `summary` | `**Anlatı özeti …**` · `**Özet:**` |
| `motifs` | `**Korku motifleri:**` · `**Motifler:**` |
| `narrativeTypeRaw` | `**Anlatı türü:**` |
| `confidenceRaw` | `**Güven:**` · `**Güven düzeyi:**` |
| `sources` | `**Kaynak URL:**` + `**Doğrudan kaynak:**` indeksleri |

### 2.3 Katı TypeScript arayüzleri (`src/types/folklore.ts`)
```ts
export type RegionId =
  | 'marmara-trakya' | 'ege' | 'akdeniz' | 'ic-anadolu'
  | 'karadeniz' | 'dogu-anadolu' | 'guneydogu-anadolu';

/** UI filtreleri için sadeleştirilmiş tür. */
export type NarrativeType =
  | 'Memorat' | 'Efsane' | 'Halk İnanışı' | 'Söz Varlığı' | 'Karma';

export type ConfidenceLevel =
  | 'Yüksek' | 'Orta-Yüksek' | 'Orta' | 'Düşük' | 'Karma';

export interface SourceRef {
  index: number;        // kaynaktaki [n]
  label: string;
  url: string;          // DergiPark / Academia / Kültür Portalı …
}

export interface GeoPoint { lat: number; lng: number; label: string; }

export interface ArtDirection {
  subject: string;              // portre prompt'unun [KARAKTER …] kısmı
  scene: string;                // sahne prompt'unun [SAHNE …] kısmı
  illustrationSide: 'top' | 'bottom';  // sayfa 1 üst, sayfa 2 alt
}

export interface FolklorRecord {
  id: string;                   // slug: "bocuk-camlica-kesan-edirne"
  name: string;                 // Ad / Ad-varlık
  region: RegionId;
  location: string;             // tam Yer
  geo: GeoPoint;                // pin için gerçek koordinat
  summary: string;              // Özet / Anlatı özeti (birebir, kısaltmadan)
  motifs: string[];             // Motifler dizisi
  narrativeTypeRaw: string;     // kaynaktaki serbest metin (Page 1 badge tooltip)
  narrativeType: NarrativeType; // UI filtresi
  confidenceRaw: string;        // metodolojik gerekçe metni (Page 2)
  confidence: ConfidenceLevel;  // UI rozeti
  sources: SourceRef[];
  variantOf?: string;           // bölgesel varyant bağı (ör. "alkarisi")
  art?: ArtDirection;
  lowConfidence?: boolean;      // dashed "Düşük Güvenli Aday" halkası
}
```

### 2.4 Sadakat kuralları (İHLAL EDİLEMEZ)
1. **Uydurma yok.** Kaynakta olmayan görünüş, olay, coğrafya veya motif **eklenmez**.
2. **Varyantları birleştirme.** *Bocuk* ≠ *Bocuk karısı/cadısı*; *Markut* ≠ *Marsık*;
   *Erzincan–Kemaliye alkarısı* ≠ *Çukurova alkarısı* ≠ *Tunceli–Çemişgezek alkarısı* ≠ *Rize cazi*.
   Her biri **ayrı kayıt**, kendi `Kaynak URL`'si ve güven düzeyiyle.
3. **Güven düzeyi = iddianın değil kaydın izlenebilirliği.** Yüksek/Orta/Düşük etiketi,
   doğaüstünün gerçekliğini değil kaynağın saha/akademik niteliğini gösterir; gerekçe metni
   Page 2'de aynen gösterilir.
4. **Düşük güvenli iddialar ayrı tutulur.** *Enkebit*, *Hınkır Munkur*, Akdeniz'e genellenemeyen
   *Karakoncolos*, Güneydoğu genellemeleri vb. `lowConfidence: true` + kesikli halka ile işaretlenir.
5. **Kaynak URL'leri korunur.** Her kayıt en az bir tıklanabilir `Kaynak URL` taşır.

---

## BÖLÜM 3 — GÖRSEL YÖN: RUNETERRA ESTETİĞİ

### 3.1 Renk & ışık
- **Abisal deniz arka planı:** `#060e12` → `#0c1d24`; animasyonlu sürüklenen deniz-sisi,
  soluk batimetri çizgileri, pusula gülü filigranları, koyu kenar vinyeti.
- **Kararmış altın & obsidyen UI:** çerçeveler/armalar/pin'ler/tipografi aksanı
  `#c8aa6e`, `#785a28`, `#f0e6d2`; yarı saydam obsidyen paneller
  `rgba(10, 18, 24, 0.88)` + `backdrop-filter: blur(8px)`.

### 3.2 Tipografi
- **Başlık/arma:** `Cinzel` / `Cormorant Garamond`, geniş harf aralığı (`tracking-[0.2em]`),
  büyük harf bölge/varlık adları.
- **Anlatı metni:** `Crimson Pro` / `Inter` (editoryal okunabilirlik).

### 3.3 3D biyom boyaması (desatüre karanlık-fantezi)
| Bölge | Biyom hissi |
|---|---|
| Marmara ve Trakya | Puslu koyu-zümrüt tepeler, boğaz kıyıları, alacakaranlık sisi |
| Ege | Pürüzlü zeytin-slate sırtlar, antik harabe silüetleri, derin koylar |
| Akdeniz | Toros yalçın kayalıkları, koyu Çukurova ovası |
| İç Anadolu | Kurak altın-okra bozkır, tuzla solgunluğu, volkanik tepeler (Shurima esintili) |
| Karadeniz | Yoğun sisli koyu çam ormanları, dik zümrüt kıyı dağları (Ionia/Shadow Isles sisi) |
| Doğu Anadolu | Yüksek, karlı, çentikli sıradağlar; Fırat/Karasu geçitleri (Freljord esintili) |
| Güneydoğu Anadolu | Sıcak aşınmış kireçtaşı platoları, Mezopotamya düzlükleri, alacakaranlık amberi |

### 3.4 Çalışma/odak modları
- **Overview:** 7 bölge, süzülen büyük süslü dairesel **armalar** + büyük harf adlar.
  Hover → topografik sınır aydınlanır + kayıtlı varlık sayısı görünür.
- **Region Focus:** bölgeye tıkla → kamera açılı perspektifle **yumuşak uçuş**; gerçek
  alt-konumlarda **Entity Pin**'leri açılır (Keşan, Gelibolu, Uşak/Karahallı, Çukurova,
  Konya/Kadınhanı, Rize, Giresun, Tunceli, Harput, Mardin/Nusaybin/Savur …).
- **Kontroller:** damped orbit/pan/zoom (`MapControls`/özel rig), **"Tüm Anadolu'ya Dön"**
  butonu + bölge hızlı-geçiş çubuğu. 60fps; `prefers-reduced-motion` desteklenir.

---

## BÖLÜM 4 — ENTITY PIN'LERİ & YAŞAYAN PORTRELER

- Her pin, `<Html>` overlay olarak Runeterra **konum medalyonu** gibi: dairesel koyu-altın
  filigran çerçeve içinde varlığın portresi + hafif ambiyans animasyonu (süzülen korlar,
  dönen sis, nefes alan gölge nabzı, titreyen mum ışığı).
- Altında: **Varlık Adı**, konum alt-etiketi, renk-kodlu tür/güven noktası.
- **Ziyaret edilmemiş** pin hafif altın nabız atar; **ziyaret edilmiş** (`localStorage`)
  pin "Keşfedildi" damgası taşır.
- **`<LivingArtwork />` (yeniden kullanılabilir):** ya `public/art/<id>.webp|png` varsa onu,
  yoksa **çok katmanlı prosedürel karanlık-gravür SVG + WebGL/Canvas atmosfer shader'ı**
  fallback'ini render eder. Böylece **71 varlığın tamamı** kutudan çıktığı gibi tutarlı,
  animasyonlu bir görsele sahip olur; görsel dosyaları sonradan damla-damla değiştirilebilir.

---

## BÖLÜM 5 — INTERAKTİF SAYFA-ÇEVİREN GRIMOIRE (Kitap Modalı)

Pin'e veya bölgesel çekmecedeki bir varlığa tıklanınca **3D/2.5D kitap modalı** açılır.

### 5.1 Sayfa çevirme
- Görünüm: yaşlandırılmış koyu vellum + eskitilmiş parşömen (kapak `#141210`, kâğıt
  `#e8dec8`, hafif grain + yanmış/vinyetli kenarlar).
- Etkileşim: köşeye tıkla, İleri/Geri okları, **klavye ←/→**, sürükle/swipe.
- Animasyon: gerçekçi `perspective(1800px)` + `rotateY` katlanma, dinamik sırt-gölge
  gradient'leri (`framer-motion`), ince **kâğıt hışırtısı** SFX (Web Audio).

### 5.2 Kesintisiz 1/4 sayfa "yaşayan sahne" illüstrasyonları (KRİTİK)
- Her sayfa, yüksekliğin **~1/4'ünü (%25)** kaplayan anlatısal illüstrasyon içerir:
  **tek sayfada üst 1/4**, **çift sayfada alt 1/4** (dönüşümlü).
- **Sert çerçeve/kutu YOK.** İllüstrasyon, çok duraklı CSS `mask-image` gradient'leriyle
  kâğıda **siner** (üst için `linear-gradient(to bottom, black 55%, transparent 100%)`,
  alt için `linear-gradient(to top, black 55%, transparent 100%)`), organik mürekkep-yıkama
  kenar maskeleri + `mix-blend-mode: multiply` / `luminosity` ile entegre olur.
- Her illüstrasyonda **doğrudan sayfada oynayan** hafif canlı hareket: yükselen baca dumanı,
  titreyen ocak/tandır ateşi, salınan sazlar, su üstünde süzülen sis, düşen kar, karanlıkta
  parlayan gözler — büyülü bir hareketli illüstrasyon hissi.

### 5.3 Çok sayfalı içerik yapısı (kaynağa sıkı bağlı)
**Sayfa 1 — Anlatı ve Karşılaşma**
- Üst 1/4 kesintisiz sahne illüstrasyonu.
- Varlık başlığı, tam `Yer`, tür rozeti (`Memorat` / `Efsane` / `Halk İnanışı`),
  kaynaktaki tam **Özet** metni (kısaltmadan).

**Sayfa 2 — Motifler, Korunma ve Saha Değerlendirmesi**
- Alt 1/4 kesintisiz sahne illüstrasyonu.
- **Korku Motifleri:** tıklanabilir etiketler; tıklanınca Türkiye genelinde o motifi paylaşan
  diğer varlıklar aydınlanır (*"iğneyle yakalama"*, *"lohusa/bebek"*, *"ters ayak"*, *"su başı"* …).
- **Akademik Güven Düzeyi:** rozet (`Yüksek` / `Orta-Yüksek` / `Orta` / `Düşük`) + kaynaktaki
  **metodolojik gerekçe** aynen.
- **Doğrudan Kaynaklar:** tıklanabilir dış atıflar (`Kaynak URL` — DergiPark, Academia, Kültür Portalı …).

**Sayfa 3 (varsa) — Bölgesel Varyantlar ve Karşılaştırma**
- İlgili varyantlar (*Çukurova Alkarısı* vs *Kemaliye Fırat Alkarısı* vs *Rize Cazi* vs
  *Tunceli–Çemişgezek*) yan yana; her birine **kamerayı uçuran** doğrudan atlama bağlantısı.

---

## BÖLÜM 6 — DURUM YÖNETİMİ, FİLTRELER & LAB RUBRİĞİ

`useReducer` (`src/context/MapReducer.tsx`) + `localStorage`.

- **Filtre & Lens Çubuğu (üst HUD):**
  - **Anlatı Türü:** *Tümü*, *Memorat*, *Efsane*, *Halk İnanışı / Söz Varlığı*.
  - **Güven Düzeyi:** *Tümü*, *Yüksek Güven*, *Orta Güven*, *Düşük Güven / Karşılaştırmalı* —
    düşük güvenliler (*Enkebit*, *Hınkır Munkur* …) kesikli **"Düşük Güvenli Aday"** halkasıyla.
  - **Motif Çapraz-Referans Modu:** bir motif seçilince 3D haritada o motifin göründüğü tüm
    bölgeleri birleştiren ince **altın ley-line**'lar çizilir.
- **Saha Araştırmacısı Defteri (çekmece):** keşfedilen varlıklar (`X / 71` ilerleme çubuğu,
  `localStorage`), favori (yer imi) varlıklar, ve prosedürel **Web Audio** ambiyans anahtarı
  (rüzgâr, derin ocak uğultusu, mistik çan).

---

## BÖLÜM 7 — SANAT YÖNETİMİ (ART DIRECTION) ŞABLONU

**Amaç:** 71 portre ve 71 sahnenin tek bir sanatçının elinden çıkmış gibi durması. Bunun için
görsel üretim aracında (Midjourney / Flux / Imagen / Codex `imagegen`) **sabit bir Stil
Çekirdeği (Style Anchor)** kullanılır — yalnızca `[...]` içindeki kısım değişir.

### 7.1 Karakter Portresi Şablonu (pin medalyonları — `--ar 1:1`)
```
Dark Anatolian gothic folklore character portrait of [KARAKTER ADI VE RAPORDAKİ FİZİKSEL ÖZELLİĞİ],
painted in the exact visual style of League of Legends Runeterra lore illustrations,
textured dark oil painting with subtle charcoal etching lines, chiaroscuro lighting,
deep desaturated teal and obsidian shadows, muted antique gold and ember-crimson highlights,
atmospheric mist, haunting and solemn expression, centered composition,
no text, no modern elements, high detail --ar 1:1
```
> ⚠️ Fiziksel betimleme **yalnızca kaynaktan** alınır. Kaynak görünüş vermiyorsa (ör. *Çarşamba
> karısı*, *Mir Osman*) portre **soyut/silüet** kalır; uydurma beden tarifi yazılmaz.

**Örnek 1 — Bocuk (Edirne):**
`[Bocuk, a tall gaunt humanoid figure draped in ragged frost-covered white linen sheets in the dead of a freezing Thracian winter night, pale hollow eyes, faint pumpkin lantern glow in the background]`
**Örnek 2 — Sucu Kız (Uşak):**
`[Sucu Kız, a pale eerie young Anatolian village maiden with long wet dark hair emerging from an ancient stone cistern (avgan), cold ghostly mist, sorrowful haunting gaze]`
**Örnek 3 — Kamos (Harput/Elazığ):**
`[Kamos, a heavy shadowy night-demon wearing a traditional Turkish felt börk cap on its head, glowing amber eyes in pitch darkness, oppressive mist]`

### 7.2 Sayfa 1/4 Kesintisiz Sahne Şablonu (`--ar 21:9` veya `--ar 3:1`)
Geniş yatay, kenarları **boşluklu**, parşömene sınırsız karışacak kompozisyon:
```
Wide panoramic dark Anatolian folklore vignette illustration of [SAHNE BETİMLEMESİ],
painterly ink-wash and dark oil illustration on aged parchment background,
soft vignette fading seamlessly into blank warm cream-parchment edges on all sides,
no hard borders, muted sepia, charcoal, deep teal, and subtle ember-gold tones,
League of Legends lore art style, atmospheric mist,
minimalist negative space around edges for seamless page blending --ar 21:9
```
**Örnek — Çukurova Alkuşu:** `[a ghostly dark crimson-feathered bird hovering silently over a clay water pitcher inside a dimly lit traditional Anatolian adobe room at night, a glowing bead falling into the water]`
**Örnek — Kolukısa Yaban Adamları:** `[giant shaggy wild men stuck with pine tar on the backs of sweating horses beside moonlit Anatolian reeds at night]`

### 7.3 Üretim akışı
1. `folkloreData.ts` içindeki her kaydın `art.subject` ve `art.scene` alanları bu şablonlarla
   yazılır (sadece `[...]` kısmı varlığa özgü, gerisi sabit).
2. Görseller `public/art/<id>.webp` olarak üretilir; yoksa `<LivingArtwork />` prosedürel
   fallback devreye girer (uygulama asla kırık görsel göstermez).
3. Renk paleti **Bölüm 3.1** ile birebir; her portre/sahne aynı gölge-teal + antik altın
   + kor-kırmızı aksanını taşımalı.

---

## BÖLÜM 8 — SKILL KULLANIM PLANI (Faz → Skill)

Kurulu skill'ler `.agents/skills/` altındadır (`SKILLS.md`'de tam liste). Aşamalara göre
hangi skill'in devreye gireceği:

| Faz | İş | Birincil skill'ler |
|---|---|---|
| **0. Planlama & mimari** | komponent API'leri, tip modeli, durum mimarisi, DESIGN.md | `vercel-composition-patterns`, `typescript-advanced-types`, `react-state-management`, `ui-ux-pro-max`, `impeccable` |
| **1. Veri & tip katmanı** | `folkloreData.ts` parse/normalize, `folklore.ts` arayüzleri | `typescript-advanced-types`, `vercel-composition-patterns` |
| **2. 3D harita & shader** | terrain mesh, biyom boyama, deniz/sis shader, kamera uçuşu | `r3f-best-practices`, `three-best-practices`, `threejs-r3f`, `threejs-scene`, `threejs-shaders`, `threejs-spatial-data`, `web3d-webgl` |
| **3. Pin'ler & LivingArtwork** | `<Html>` medalyonlar, prosedürel gravür/shader fallback | `threejs-r3f`, `threejs-shaders`, `frontend-design`, `algorithmic-art`, `canvas-design` |
| **4. Motion & Grimoire** | sayfa-çevirme fizikleri, koreografi, swipe/gesture | `animate`, `framer-motion`, `choreograph`, `gestures`, `emil-design-eng` |
| **5. HUD, filtreler, defter** | filtre çubuğu, ley-line modu, saha defteri drawer | `vercel-react-best-practices`, `tailwind-design-system`, `ui-styling`, `design-system` |
| **6. Sanat üretimi** | 71 portre + 71 sahne (Style Anchor akışı) | `algorithmic-art`, `canvas-design`, `frontend-design` (+ Codex `imagegen` / harici araç) |
| **7. Cila & QA** | son geçiş görsel rafinasyon, erişilebilirlik, animasyon denetimi | `impeccable`, `design-taste-frontend`, `web-design-guidelines`, `vercel-react-best-practices`, *ops:* `review-animations`, `webapp-testing` |

> **Öncelik kuralı:** 3D/motion işlerinde önce ilgili `threejs-*`/`r3f`/`animate` skill'i okunur;
> UI/tasarım işlerinde `ui-ux-pro-max` + `impeccable`; her commit öncesi `vercel-react-best-practices`
> ve `tsc --noEmit` zorunlu kapıdır.

---

## BÖLÜM 9 — YOL HARİTASI (FAZLAR & ÇIKTILAR)

1. **İskelet:** Vite + TS + Tailwind + R3F kurulumu; `folklore.ts` + `folkloreData.ts` (71 kayıt).
2. **Veri doğrulama:** her kaydın `Yer`, `Güven`, `Kaynak URL` alanı derleme ile eşleşmeli (otomatik karşılaştırma testi).
3. **3D harita iskeleti:** terrain + 7 arma + overview/focus kamera.
4. **Pin sistemi:** `<Html>` medalyonlar + `<LivingArtwork />` fallback.
5. **Grimoire:** sayfa-çevirme + 1/4 sinen illüstrasyon + 3 sayfalık içerik yapısı.
6. **HUD & durum:** filtreler, ley-line modu, saha defteri, Web Audio ambiyans.
7. **Sanat:** Style Anchor ile 71 portre + 71 sahne üretimi ve `public/art/` entegrasyonu.
8. **Cila & performans:** 60fps profili, `prefers-reduced-motion`, klavye erişilebilirliği, `tsc` temizliği.

---

## BÖLÜM 10 — KABUL KİRİTERLERİ (Definition of Done)

- [ ] `npx tsc --noEmit` **hatasız**; `any` yok.
- [ ] 71 kaydın tamamı yükleniyor; **hiçbir varyant birleştirilmemiş**; her kayıtta tıklanabilir `Kaynak URL`.
- [ ] Düşük güvenli kayıtlar kesikli halka + ayrı filtreyle görünür.
- [ ] 3D kamera geçişleri **60fps** ve `prefers-reduced-motion`'a saygılı.
- [ ] Her pin için `<LivingArtwork />` **kırık görsel olmadan** render ediliyor.
- [ ] Kitap illüstrasyonları **çerçevesiz**, kâğıda `mask-image` + blend ile siniyor ve canlı hareket içeriyor.
- [ ] Klavye ←/→ ile sayfa çevirme, ESC ile kapatma çalışıyor.
- [ ] Keşif ilerlemesi (`X / 71`) ve favoriler `localStorage`'da kalıcı.
- [ ] Web Audio ambiyans **harici dosyasız** çalışıyor (rüzgâr / uğultu / çan).
- [ ] Tüm görseller Bölüm 7 Style Anchor paletiyle **tek elden çıkmış** gibi tutarlı.

---

## BÖLÜM 11 — YAPILMAYACAKLAR (Anti-Patterns)

- ❌ Kaynakta olmayan folklor detayı/motifi/coğrafyası **uydurma**.
- ❌ Farklı bölge varyantlarını tek "hayalet/alkarısı/cin" başlığında **eritme**.
- ❌ Kitap illüstrasyonlarına **sert dikdörtgen çerçeve/kutu** koyma.
- ❌ `useFrame` içinde `setState`; geometri/materyal **dispose** etmemek.
- ❌ Harici ses dosyası veya zorunlu harici görsel bağımlılığı.
- ❌ Modern/uyumsuz görsel öğeler (fotoğraf, neon, 3D render plastiği) — estetik karanlık
  yağlıboya + gravür kalmalı.
- ❌ Erişilebilirlik/hareket-azaltma ve klavye desteğini atlamak.

---

### Kaynak referans
- **Veri:** `anadolu-korku-hikayeleri-derlemesi.md` (7 bölge · 71 kayıt · 27 kaynak URL)
- **Skill listesi:** `SKILLS.md` · **Proje kuralları:** `AGENTS.md`
- **Çalıştırma:** `bash install-skills.sh` → `.agents/skills/`
