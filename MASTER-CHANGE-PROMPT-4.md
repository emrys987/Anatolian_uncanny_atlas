# MASTER CHANGE PROMPT 4 — Faz 5: Grimoire Yenileme (Ayrı Prototip)

> Bu dosya, **mevcut çalışan ajanı rahatsız etmeden** grimoire/okuma deneyimini baştan kuran
> yeni bir ajana verilecek tek prompttur. **Önce plan sun, onay bekle, sonra sıralı uygula.**

---

## CODEX'E TALİMAT

1. **Önce plan sun:** aşağıdaki maddeleri kapsayan tek uygulama planı ver (her madde için:
   dokunulacak **yeni** dosya, yaklaşım, risk, doğrulama). **Onay gelmeden kod yazma.**
2. **Yalnızca yeni dosya ekle.** Mevcut hiçbir dosyayı değiştirme/silme (izolasyon, Madde 1).
3. **Veri katmanı salt-okunur:** `src/data/folkloreData.ts`, `src/types/folklore.ts`,
   `src/data/regions.ts` **okunur, değiştirilmez.**
4. Her madde sonunda kalite kapıları: `npx tsc -b` · `npm test` · `npm run data:check`.
5. `prefers-reduced-motion`, klavye erişilebilirliği ve 60fps korunur.
6. Gerekli skill'leri `.agents/skills/` altından **yükleyip okuyarak** uygula (Madde 6).

---

## 0) AMAÇ

Grimoire (kitap/sayfa okuma) deneyimi **bozuk**: sayfa animasyonu gerçek bir sayfa çevirmeye
benzemiyor, içerik sırası istenen düzende değil, sabit **2 sayfa** var ve bir varlığın
**birden fazla hikâyesi** sayfa ilerledikçe açılmıyor.

**İstenen yeni akış:**

```
Bölge (harita) → Karakter/Öge pini → TAM EKRAN sayfa
                                        ├─ geri dön butonu
                                        └─ sayfa ileri → AYNI ögenin sonraki hikâyesi
```

**Somut örnek:** `Marmara ve Trakya → Bocuk pini → "Bocuk" hikâyesi` → sayfa ileri →
`"Bocuk karısı / Bocuk cadısı"` hikâyesi → son sayfa.

> Öge (pin), aynı karakterin farklı hikâyelerini/kayıtlarını **tek pin altında** toplar.
> Farklı karakterler **ayrı pin**tir. Varyantlar birleştirilmez; her hikâye kendi kaynağını korur.

---

## 1) İZOLASYON — AYRI PROTOTİP (ZORUNLU)

Proje bir git deposu değil ve başka bir ajan aktif çalışıyor. Bu yüzden **hiçbir paylaşılan
dosyaya dokunmadan** ayrı bir prototip girdisi kurulur.

**Eklenecek (yalnız yeni dosyalar):**

```
grimoire.html                                  # yeni ikinci Vite girdisi → /grimoire.html
src/prototype/grimoire/
├── main.tsx                                   # kendi React kökü (MapProvider'a bağlanmaz)
├── GrimoirePrototypeApp.tsx                   # bölge → öge → tam ekran akışı
├── styles.grimoire.css                        # İZOLE stil (src/styles.css'e dokunulmaz)
├── elementGroups.ts                           # öge gruplama tablosu (Appendix A) + türetme
├── components/
│   ├── ElementPin.tsx                         # bölge içindeki karakter/öge pini
│   ├── RegionTray.tsx                         # bölge seçimi / bölge çubuğu
│   ├── GrimoireStage.tsx                      # tam ekran sahne + geri dön + sayfa kontrolü
│   ├── ParchmentPage.tsx                      # tek parşömen sayfası (iskelet)
│   ├── PageTurn.tsx                           # sayfa-çevirme sarmalayıcı (motion)
│   ├── SilverIllustration.tsx                 # gümüş kalem vektör görsel (placeholder altyapı)
│   ├── HandwrittenNarrative.tsx               # el yazısı hikâye metni
│   └── PageOrnament.tsx                       # kenar süsleri (köşe filigranları)
└── art/
    └── ornaments.tsx                          # SVG köşe/süs bileşenleri
```

**Asla değiştirilmeyecek:** `index.html`, `src/main.tsx`, `src/App.tsx`,
`src/components/Grimoire.tsx`, `src/components/LivingArtwork.tsx`, `src/styles.css`,
`src/context/MapReducer.tsx`, `src/data/**`, `src/types/**`, `vite.config.ts`, `package.json`.

**Çalıştırma:** `npm run dev` → `http://localhost:5173/grimoire.html`.
`vite.config.ts` çok-girdili yapıyı zaten destekler; **build'i bozmaz** (ek HTML girdisi otomatik
dahil olur). `package.json`'a script eklemek gerekmez; gerekirse `dev:grimoire` **eklenebilir** ama
zorunlu değil.

**Paylaşılan veriyi tüketme (salt-okunur import):**

```ts
// src/prototype/grimoire/elementGroups.ts
import { folkloreData } from '../../data/folkloreData';
import type { FolklorRecord, RegionId } from '../../types/folklore';
```

> Kural: prototip, paylaşılan veriyi **yalnız okur**. Eksik bir gruplama/alan gerekirse
> `folkloreData`'yı değil, **kendi izole eşleme tablosunu** (`elementGroups.ts`) güncelle.

---

## 2) AKIŞ & UX

### 2.1 Bölge → öge pini
- Üstte/harici bir **bölge çubuğu** (7 bölge) — prototipte basit, temaya uygun.
- Bir bölge seçilince o bölgenin **öge pinleri** (karakterler) listelenir/yerleşir.
  Her pin = **bir öge** (ör. `Bocuk`, `Cin`, `Peri`). Pinde: öge adı + hikâye sayısı rozeti
  (ör. `2 hikâye`) + varsa ⚠️ düşük güven işareti.
- Pin tıklanınca **tam ekran grimoire** açılır.

### 2.2 Tam ekran grimoire
- **Tam ekran** (viewport'u kaplar), arka planda koyu tekinsiz atmosfer; ortada parşömen sayfa.
- **Geri dön butonu** (sol üst, klavye odaklı, `aria-label="Bölgeye dön"`): kapatır, öge pinlerine
  döner. **ESC** de aynı işi yapar.
- **Sayfa ileri/geri:** köşeye tıkla, İleri/Geri okları, **klavye ←/→**, sürükle/swipe.
- **Sayfa göstergesi:** `Bocuk · 1 / 2` (öge adı · kaçıncı hikâye / toplam).
- **İlerleme:** aynı ögenin hikâyeleri sırayla; son sayfada "sonraki öge"ye geçiş veya
  "bölgeye dön" sunulabilir (öge içinde kalması esastır).
- Sayfa değişince URL hash'i güncelle (opsiyonel): `#/grimoire/marmara-trakya/bocuk/1` — yeniden
  yüklenebilirlik için. (Zorunlu değil; yaparsan geri/ileri tarayıcı tuşları da çalışsın.)

### 2.3 Sayfa içeriği sırası (her hikâye = bir veya daha fazla sayfa)
- **Üst şerit:** öge adı · `Yer` · `Anlatı türü` rozeti · `Güven` rozeti.
- **Görsel bölgesi:** gümüş kalem vektör illüstrasyon (Madde 4; şu an placeholder).
- **El yazısı hikâye:** kaynaktaki `summary` **birebir**, okunaklı el yazısıyla.
- **Alt şerit:** motif etiketleri + `Kaynak URL` (tıklanabilir) + güven gerekçesi (`confidenceRaw`).
  İstersen bunu aynı hikâyenin **ikinci sayfası** yap (aşağıdaki sayfa modeli).

### 2.4 Sayfa modeli (önerilen, esnek)
Her **hikâye (kayıt)** için 1–2 sayfa:
- **Sayfa A — Anlatı:** üst şerit + gümüş illüstrasyon + el yazısı `summary`.
- **Sayfa B — İzler:** motifler, konum, güven gerekçesi, kaynaklar (istenirse).
Bu model, "sayfa ileri = sonraki hikâye" beklentisiyle çelişmesin diye şöyle kurulur:
**sayfa ilerledikçe** önce aynı hikâyenin B sayfası, sonra sonraki hikâyenin A sayfası gelir;
gösterge `Bocuk · hikâye 1/2` biçiminde hikâye bazında da okunur. (Alternatif: yalnız Sayfa A;
izler, sayfa altındaki açılır bölmede. Hangisi seçilirse **tutarlı** uygulanır.)

---

## 3) VERİ MODELİ — BÖLGE → ÖGE → HİKÂYELER

`elementGroups.ts`, `folkloreData`'dan **öge gruplarını** türetir. Gruplama anahtarı:
`variantOf` (mevcut) + **Appendix A**'daki açık eşleme. Çıktı tipi:

```ts
export interface StoryRef { record: FolklorRecord; }
export interface ElementGroup {
  elementId: string;          // pin kimliği, ör. "bocuk-camlica"
  region: RegionId;
  name: string;               // pin başlığı, ör. "Bocuk"
  aliases?: string[];         // aynı varlığın yerel/özel adları, ör. ["Bocuk karısı", "Bocuk cadısı"]
  kind: 'character' | 'place' | 'lexicon';
  lowConfidence: boolean;     // tüm hikâyeler ⚠️ ise true
  stories: StoryRef[];        // sıralı; sayfa ilerledikçe bu dizi gezilir
}
export function buildElementGroups(records: readonly FolklorRecord[]): ElementGroup[];
export function groupsByRegion(records: readonly FolklorRecord[]): Record<RegionId, ElementGroup[]>;
```

**Kurallar:**
- Aynı `elementId` → tek pin; `stories` dizisi sayfa sırası.
- Farklı karakter → farklı `elementId` (ör. Marmara'da `bocuk-camlica`, `cin-trakya`,
  `peri-trakya`, `hortlak-gelibolu` ayrı pinler).
- **Varyantlar birleştirilmez:** her hikâye kendi `Yer`, `Güven`, `Kaynak URL`'sini korur.
- `alkarisi-regional` gibi **bölgeler arası** aileler bölge bazında filtrelenir
  (bir bölgenin pininde yalnız o bölgenin hikâyeleri görünür).
- `place` (ör. *Tekinsiz mekân*, *Su kültü*) ve `lexicon` (ör. *söz varlığı*) türleri de
  pin olabilir; görsel/süs farkıyla ayrılır.

---

## 4) SAYFA SANAT YÖNÜ (STİL ŞARTNAMESİ)

Genel his: **eski, kararmış bir el yazması kitap** — tekinsiz, mistik, el yapımı. Haritanın
karanlık-fantezi diline bağlı; sayfa **koyu isli parşömen** dünyasında.

### 4.1 Parşömen (koyu-isli)
- Zemin: **koyu isli parşömen** — koyu sepya-kömür (`#241d16` → `#1a1410` aralığı), is lekesi ve
  hafif kül dokusu (tekrar eden noise; çok zayıf, soğuk aydınlanma).
- **Kenarları yanık/eskimiş:** düzensiz (organik) kenar; kenarda **kömür/siyaha** (`#0d0a07`)
  sönüm. Uygulama: SVG `feTurbulence` tabanlı maske **veya** `mask-image` + `clip-path` + koyu
  "char" gradyanı; köşelerde yırtık/kararmış hissi.
- **Bol kenar boşluğu:** metin/görsel asla kenara dayanmaz; geniş iç marj (kitap sayfası hissi).

### 4.2 Gümüş kalem illüstrasyonlar (vektörel, placeholder altyapı)
- Görseller **hazır değil.** Bu yüzden `SilverIllustration` bileşeni şöyle çalışır:
  1. `public/grimoire-art/<recordId>.svg` (veya `.webp`) **varsa** onu render eder.
  2. Yoksa **kırık görsel göstermez**; parşömene sınırlı, sakin bir **boş görsel alanı** çizer:
     ince gümüş çerçeve izi + küçük köşe süsü + çok soluk bir "bekleyen illüstrasyon" işareti
     (ör. hafif bir runik/geometrik filigran). Alan, gerçek görselin oturacağı boyutu **rezerve**
     eder ki sonradan drop-in yapıldığında düzen kaymasın.
- Stil (gerçek görsel geldiğinde hedefi): **koyu isli parşömene gümüş kalemle çizilmiş** monokrom
  ince çizgi vektör; **kemik-gümüş** (`#cfc9bb`, `#e2ddd0`) çizgi, **derin siyah** gölge
  (`#0a0806`), ağır çapraz tarama (hatching), sert dolgu yok, çok az **kül-yeşili** (`#7d8f7a`)
  vurgu. Kenarları karanlığa **yumuşak siniyor** (`mix-blend-mode: screen`/`lighten` veya düşük
  opaklık). Çerçeve/kutu **yok**.
- Yerleşim: sayfanın belirli bir kuşağında (ör. üst 1/3 veya alt 1/4). Sayfalar arasında dönüşümlü
  (üst/alt) olabilir. Görsel + metin ilişkisi: görsel yüzer gibi, metin onun altında akar.

### 4.3 El yazısı hikâye metni
- **Okunaklı el yazısı** fontu. Türkçe karakterleri (ç ğ ı İ ö ş ü) desteklediğini **doğrula**.
  Adaylar: *Caveat*, *Kalam*, *Patrick Hand*, *Shadows Into Light* (Google Fonts) veya
  kendi barındırdığın bir font. Yedek: serif italik (Georgia italic).
- Gövde: ~16–19px, satır aralığı rahat (1.7–1.9), ölçü `max-width` ile ~60–70 karakter.
- Başlık/öge adı: el yazısından farklı, **kitapvari serif** (Cinzel/Cormorant/Georgia).
- İlk harf **drop-cap** (isteğe bağlı, ince süslü).
- Renk: **kemik-gümüş** mürekkep (`#cfc9bb`, `#e2ddd0`; koyu zemin üzerinde açık), hafif düzensiz görünüm.

### 4.4 Kenar süsleri
- Sayfa kenarlarında **küçük süslemeler**: köşe filigranları (vine/rozet), ince gümüş/altın
  çizgi çerçeve izi, üst/alt ortada küçük bir amblem. SVG bileşenler (`PageOrnament`, `ornaments.tsx`).
- Ölçülü: süs, metni bastırmaz; kenar boşluğunda kalır.

### 4.5 Palet & token
`styles.grimoire.css` içinde CSS değişkenleri (izole):
```
--vellum: #241d16; --vellum-2: #1a1410; --vellum-edge: #0d0a07;
--ink-bone: #cfc9bb; --ink-bone-hi: #e2ddd0; --ink-shadow: #0a0806;
--ash-green: #7d8f7a; --ash-green-dim: #5f7060; --night: #0a0f12;
```
`design-system` / `tailwind-design-system` skill'i ile üç katmanlı token (primitive→semantic→
component) düzenini izle.

---

## 5) MOTION — SAYFA ÇEVİRME (BOZUK KISMIN ONARIMI)

**Mevcut sorun (referans: `src/components/Grimoire.tsx`):** tek `motion.article` `mode="wait"`
ile `rotateY ±9°` + `transform-origin: left center`; bu gerçek bir çevirme değil, hafif bir
eğilme; sabit 2 sayfa; içerik sırası akışa uymuyor.

**Yeni yaklaşım:**
- Gerçekçi `perspective(1800px)` + `rotateY` katlanma; dönen sayfanın **ön/arka yüzü**
  (`backface-visibility`) ve **sırt gölgesi** gradyanı (dinamik, çevirme açısına bağlı).
- `AnimatePresence` ile giriş/çıkış; **hazır komşu sayfa** (önceden render) → takılma yok.
- Sürükleme: köşe/kenardan **1:1 parmak takibi**, bırakınca eşikle ileri/geri (`gestures` skill).
- Spring/easing: doğal kâğıt hissi; abartısız. `reduced-motion`'da anında geçiş (animasyonsuz).
- `useFrame`/state karmaşası yok; bu bir DOM/motion işi (3D sahne değil).
- Kâğıt hışırtısı SFX: **opsiyonel** — paylaşılan prosedürel ses altyapısına dokunma; istersen
  prototip içinde izole, minik bir Web Audio "hışırtı" üret (harici dosya yok).

### 5.1 Canlı illüstrasyon — "çizilerek belirme" + ambiyans hareketi (YENİ)

Sayfa açıldığında illüstrasyon **çiziliyormuş gibi** belirir; ardından **hafifçe canlı** kalır:
rüzgâr esintisi, korkunç bir karakterin nefes alması, ağaç yapraklarının salınması, süzülen sis,
uçuşan korlar. Amaç: durağan bir resim değil, **yaşayan bir el yazması**.

**A. "Çizilerek belirme" (draw-on).** İllüstrasyon, bir maskenin/çizginin ilerlemesiyle ortaya
çıkar: soldan sağa ya da yukarıdan aşağı yumuşak açığa çıkma (`mask-image`/`clip-path` animasyonu)
+ hafif opaklık; sanki kalem kâğıtta ilerliyormuş gibi. Süre ~0.8–1.6s, yumuşak easing, sayfa
başına bir kez.

**B. Ambiyans hareketi (micro-motion).** Belirme bitince illüstrasyon sakin kalır ama ölü değil:
- **Nefes:** özne çok yavaş "nefes alır" (tüm görsel ya da özne bölgesi üzerinde çok hafif
  `scale`/`translate`, ~6–9s döngü, %0.5–1 genlik).
- **Rüzgâr / yaprak:** bitki/orman sahnelerinde yaprak-saz salınımı; süzülen sis, duman.
- **Işık/kor:** tandır, ocak, fener sahnelerinde hafif titreşen sıcak kor.
- Kural: hareket **gösteriş değil**, atmosfer — düşük genlik, uzun süre, döngüsel.

**C. Uygulama düzeyi — SEÇİLDİ: L3 (gerçek vektör / SVG).** Gerçek *bölgesel* hareket (karakterin göğsü nefes
alır, belirli bir ağacın yaprakları salınır) **katmanlı/vektörel** asset gerektirir; rastgele
üretilen tek bir PNG bunu tam veremez. Seçenekler:
- **L1 — Pragmatik (raster + prosedürel katman):** üretilen illüstrasyon + `mask` ile draw-on +
  tüm-görsel nefes + **kodla üretilen** sis/yaprak/kor katmanları (SVG/CSS). Hemen çıkar; bölgesel
  hareket sınırlı.
- **L2 — Katmanlı raster:** özne şeffaf zeminde ayrı üretilir; özne ile zemin bağımsız hareket eder
  (nefes daha inandırıcı). Görsel aracı şeffaflık desteklemeli.
- **L3 — Gerçek vektör (SVG):** illüstrasyon vektör; katmanlara ayrılır (`stroke-dashoffset` ile
  çizilme + parça parça hareket). "Gümüş kalem vektörel" hedefine en sadık; en çok emek.

> **SEÇİLDİ: L3 — gerçek vektör (SVG).** Üretim boru hattı: (1) vektör üretici (Recraft/OpenRouter
> veya raster referans) → (2) vektörle (trace / yeniden çizim) → (3) katmanlara ayır
> (`bg` · `subject` · `foliage` · `mist` · `glow`) → (4) SVG'de `id`/`data-part` ile sakla.
> Kod, katmanları `stroke-dashoffset` + `transform` ile canlandırır. **Sahneye raster konmaz**;
> raster yalnızca referanstır. Vektör üretici erişilemezse geçici olarak L1 kullanılabilir.

**D. Erişilebilirlik & performans.** `prefers-reduced-motion` → draw-on ve tüm ambiyans **kapalı**;
illüstrasyon sabit ve tam görünür. Yalnız `transform`/`opacity`/`mask` animasyonu; `will-change`
ölçülü; 60fps.

---

## 6) SKILL PLANI (zorunlu okuma)

Uygulamadan önce ilgili skill'lerin `SKILL.md`'si okunur ve kararlara uygulanır:

| İş | Skill(ler) |
|---|---|
| Sayfa-çevirme fizikleri, giriş/çıkış, gesture | `animate`, `framer-motion`, `gestures`, `choreograph` |
| Motion API doğru kullanım | `docs` |
| UI cila, press/hover, transition disiplini | `emil-design-eng` |
| Sayfa estetiği, anti-slop, tipografi | `frontend-design`, `design-taste-frontend` |
| Palet/arama/stil zekâsı, UX kuralları | `ui-ux-pro-max`, `ui-styling` |
| Token mimarisi, tipografi ölçeği | `design-system`, `tailwind-design-system` |
| Son geçiş rafinasyonu, critique | `impeccable` |
| Süslü vektör/SVG kompozisyon | `canvas-design` (ve gerekirse `algorithmic-art` prosedürel süs) |
| React/TS mimarisi, performans | `vercel-react-best-practices`, `vercel-composition-patterns`, `typescript-advanced-types` |
| Durum yönetimi (gerekirse) | `react-state-management` |
| Erişilebilirlik/UI kuralları | `web-design-guidelines` |
| (Opsiyonel) test/görsel doğrulama | `webapp-testing`, `review-animations`, `transition-preview`/`css-spring` |

> Öncelik: Motion işleri önce `animate`/`framer-motion`/`gestures`; tasarım işleri önce
> `frontend-design` + `ui-ux-pro-max`; her commit öncesi `vercel-react-best-practices`.

---

## 7) ERİŞİLEBİLİRLİK & PERFORMANS

- **Klavye:** `←/→` sayfa, `ESC` kapat/geri, `Tab` odak tuzağı (tam ekran içinde), `Enter/Space`
  etkinleştirme. Odak, kapatınca tetikleyici pine döner.
- **`prefers-reduced-motion`:** tüm çevirme/süs animasyonları anında geçer; içerik erişilebilir kalır.
- **ARIA:** sahne `role="dialog"` + `aria-modal`; sayfa `aria-live` ile değişim duyurusu;
  butonlarda açıklayıcı `aria-label`.
- **Performans:** sayfa başına animasyon yalnız `transform`/`opacity`; görseller `loading="lazy"`
  ve sabit boyut (CLS yok); 60fps.
- **Responsive:** mobilde tam ekran sayfa, kenar boşlukları küçülür, süsler sadeleşir, swipe aktif.

---

## 8) SAYFA TEMASI — HAM BİLİNÇ AKIŞI + RAFİNE BRIEF

Kullanıcı sayfa temasını **bilinç akışı** olarak verdi. Aşağıda (8.1) ham metin birebir,
(8.2) ise uygulanacak **düzenli, betimleyici brief** yer alır. Ajan ham metnin özünü koruyarak
8.2'yi esas alır; uydurma öğe eklemez, yalnızca düzenler ve netleştirir.

### 8.1 Ham metin (kullanıcı, birebir)
> stil için biraz detaya inicem. sayfanın genel mistik yapısına uygun, sayfanın belirli
> kısımlarında görseller de olacak, görseller şuan hazır değil o yüzden o kısımlar boş
> bırakılacak ama altyapıyı ona göre hazırla. sayfa temasını bilinç akışı aktarıcam çünkü somut
> bir örnek bulamadım bunu daha düzenli, daha betimleyici anlatan bir şekilde elden geçirirsin.
> eski kenarları yanık bir parşömen kağıdı, kağıda sanki gümüş kalem ile çizilmiş görseller
> gelecek ( vektörel çizimler ) altına da okunaklı bir el yazısıyla hikaye. eski bir kitap
> tasarımında olacak kenarlarında fazlaca boşluklar olan. kenarlarda da küçük süslemeler.

### 8.2 Rafine brief (uygulanacak şartname)

**Atmosfer.** Sayfa, tekinsiz ve mistik bir **el yazması** hissi vermeli; okuyan kişi sanki
yüzyıllardır saklanan, elden ele geçmiş bir kitabı açıyormuş gibi hissetmeli. Hava sessiz, ağır
ve kutsal; korku gösterişli değil, **içe işleyen ve ölçülü**. Sayfa, haritanın karanlık-fantezi
diline bağlı; **koyu isli parşömen** dünyasında, tekinsiz ve ağır yaşar.

**Yüzey — koyu isli parşömen.** Sayfa, zamanla kararmış, is ve kül bulaşmış, **kenarları
yanmış/yıpranmış** gerçek bir parşömen gibi. Renk, koyu sepya-kömürden (`#241d16`) kenarlarda
**kömür/siyaha** (`#0d0a07`) döner. Yüzeyde ince kül grain, is lekeleri, soluk yanık izleri;
**dokunulabilir, ağır** bir kâğıt. Kenar çizgisi düz değil; organik, yer yer yenmiş, yer yer
kararmış.

**İllüstrasyon dili — gümüş kalem (koyu zemin).** Görseller, **koyu isli parşömene** gümüş kalemle
çizilmiş gibi: ince **kemik-gümüş** çizgi, ağır çapraz tarama (hatching) ve **derin siyah** gölge;
çok az **kül-yeşili** vurgu. Dolgu yok. Çizim karanlığa **sindirilmiş** — keskin çerçeve/kutu yok,
kenarları yumuşak, yer yer karanlığa karışır. Görseller sayfanın **belirli kuşaklarında** (ör. üst
veya alt bölge) yer alır; metinle iç içe akar.

> **Görseller henüz hazır değil.** Bu yüzden o bölgeler şimdilik **boş bırakılır**; ancak alanı,
> oranı ve yerleşimi önceden **rezerve eden bir altyapı** kurulur. Görsel eklendiğinde düzen
> kaymadan oturur; görsel yokken **kırık görüntü değil**, sakin bir boşluk (hafif çerçeve izi +
> küçük süs) görünür. (Bkz. Madde 4.2.)

**Yerleşim — eski kitap.** Sayfa, eski bir kitabın sayfası gibi tasarlanır: kenarlarda **bol
boşluk**, metin/görsel **asla kenara dayanmaz**. İçerik dar, ortalanmış ve ferah bir sütunda;
geniş marjlar sayfaya ağırlık ve tören havası verir. Sayfa numarası/folio gibi küçük kitap
işaretleri kenar boşluğunda yaşar.

**Tipografi — el yazısı.** Hikâye, **okunaklı bir el yazısıyla** yazılır: kişisel, sıcak, elle
yazılmış hissi; ama abartısız ve rahat okunur. Başlık ve öge adı farklı, **kitapvari serif** ile.
Mürekkep **kemik-gümüş** (koyu zemin üzerinde açık); satır aralığı rahat; isteğe bağlı ince bir **drop-cap**.

**Kenar ve süs dili.** Kenarlarda **küçük süslemeler**: köşe filigranları, ince gümüş/altın çizgi
izleri, üst/alt ortada küçük amblemler. Süsler ölçülü — metni bastırmaz, kenar boşluğunda kalır
ve sayfaya "el yapımı el yazması" karakterini verir.

**Hareket / canlılık.** Sayfa canlı ama sakin: çevrilirken **gerçek bir kâğıt** katlanır gibi
davranır. Görsel alanları (görsel geldiğinde) çok hafif bir nefes/salınım taşıyabilir. Hareket
gösteriş değil, **atmosfer aracıdır**; `prefers-reduced-motion`'da sadeleşir.

**Boşluk / ritim.** Beyaz alan bir eksiklik değil, tasarımın parçasıdır: görsel, metin ve boşluk
**dönüşümlü bir ritim** kurar; sayfa nefes alır.

### 8.3 Uygulama notu
- Bu brief, Madde 4 (sanat yönü) ile **birleştirilerek** tek tutarlı şartnameye bağlanır;
  çelişki olursa **bu brief önceliklidir**.
- Ham metin, ilgili bileşen dosyasının başında **yorum olarak** korunur (izlenebilirlik).
- Palet/token değerleri Madde 4.5 ile hizalı kalır; el yazısı fontu Türkçe karakterleri
  desteklemelidir (Madde 4.3).

---

## 9) KALİTE KAPILARI (DoD)

- [ ] Mevcut hiçbir dosya değişmedi (yalnız yeni dosyalar eklendi).
- [ ] `http://localhost:5173/grimoire.html` çalışıyor; `npm run build` bozulmadı.
- [ ] Akış doğru: **bölge → öge pini → tam ekran sayfa → sayfa ileri = aynı ögenin sonraki hikâyesi**.
- [ ] Örnek: `Marmara → Bocuk → "Bocuk" → ileri → "Bocuk karısı / Bocuk cadısı"`.
- [ ] **Geri dön** butonu + `ESC` + klavye `←/→` + swipe çalışıyor.
- [ ] Sayfa: yanık kenarlı parşömen, bol kenar boşluğu, kenar süsleri, gümüş kalem görsel alanı
      (placeholder, **kırık görsel yok**), okunaklı el yazısı hikâye.
- [ ] Sayfa çevirme gerçek bir çevirme gibi; takılma/yığılma yok; `reduced-motion` destekli.
- [ ] İllüstrasyonlar **vektör (SVG)** ve **katmanlı**; "çizilerek belirme" + ambiyans hareketi
      (nefes, yaprak salınımı, sis) çalışıyor; `reduced-motion`'da kapalı.
- [ ] Varyantlar birleştirilmedi; her hikâye kendi `Yer`/`Güven`/`Kaynak URL`'sini gösteriyor.
- [ ] `npx tsc -b` temiz · `npm test` yeşil · `npm run data:check` geçer.

---

## 10) İLK CEVABIN

Kod yazmadan önce her madde için: (1) eklenecek dosya/bileşen, (2) teknik yaklaşım,
(3) riskler/bağımlılıklar, (4) doğrulama yöntemi. Özellikle **Madde 1 (izolasyon)** ve
**Madde 5 (sayfa-çevirme)** için net bir yaklaşım yaz. Ardından onay bekle.

---

## EK A — ÖGE (PİN) HARİTASI

`elementId` → hikâyeler (kayıt `id`'leri). Aynı `elementId` = **tek pin, çok sayfa**.
`⚠️` = düşük güvenli/karşılaştırmalı. `(yer)`/`(söz)` = karakter değil mekân/söz varlığı pini.

### Marmara ve Trakya
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Bocuk | `bocuk-camlica` | `marmara-trakya-bocuk`, `marmara-trakya-bocuk-karisi-bocuk-cadisi` |
| Cin | `cin-trakya` | `marmara-trakya-cin` |
| Peri | `peri-trakya` | `marmara-trakya-peri` |
| Hortlak | `hortlak-gelibolu` | `marmara-trakya-hortlak` |
| Karakoncoloz | `karakoncoloz-gelibolu` | `marmara-trakya-karakoncoloz` |
| Çarşamba karısı | `carsamba-karisi-gelibolu` | `marmara-trakya-carsamba-karisi` |

### Ege
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Markut / Marsık | `markut-usak` | `ege-markut`, `ege-marsik` |
| Andık | `andik-usak` | `ege-andik` |
| Cin | `cin-usak` | `ege-cin` |
| Heybeli / Aynalı | `heybeli-aynali` | `ege-heybeli-aynali` |
| Maykıl | `maykil` | `ege-maykil` |
| Sucu Kız | `sucu-kiz` | `ege-sucu-kiz` |
| Sarıklı Sultan / Uzun Sultan | `sarikli-sultan` | `ege-sarikli-sultan-uzun-sultan` |
| Şeytan | `seytan-usak` | `ege-seytan` |
| Ejderha / Evran | `ejderha-evran` | `ege-ejderha-evran` |
| Cadı / Hortlak ⚠️ | `cadi-hortlak-ege` | `ege-cadi-hortlak` |
| Çingene / Bohçacı | `cingene-bohcaci` | `ege-cingene-bohcaci` |
| Arap Mustafa | `arap-mustafa` | `ege-arap-mustafa` |
| Organcı / Böbrekçi | `organci-bobrekci` | `ege-organci-bobrekci` |

### Akdeniz
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Alkarısı (Çukurova) | `alkarisi-regional` (Çukurova alt) | `akdeniz-cukurova-alkarisi-lohusa-ve-bebegi-hedefleyen-gece-varligi`, `akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet`, `akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus` |
| Albasması / Kırk basması | `kirk-basmasi-akdeniz` | `akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi` |
| Albıs | `albis-akdeniz` | `akdeniz-osmaniye-sumbas-cevresinde-albis-genc-kiza-musallat-olan-varlik` |
| Hortlak | `hortlak-ceyhan` | `akdeniz-adana-ceyhan-hortlagi-mezardan-donen-yerel-olu` |
| Cin / Peri (külliyat) ⚠️ | `cin-peri-adana-kulliyat` | `akdeniz-adana-memoratlari-kulliyati-cin-peri-karsilasmalari-icin-dogrulanabilir-ama-ayrintisi-erisilemeyen-kaynak` |

### İç Anadolu
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| At binen varlık / Yaban adamları | `at-binen-varlik` | `ic-anadolu-yaban-adamlari`, `ic-anadolu-at-binen-cin` |
| Tanrı misafiri / ermiş | `tanri-misafiri` | `ic-anadolu-tanri-misafiri-ermis` |
| Şahmeran | `sahmeran` | `ic-anadolu-sahmeran` |
| Hortlak/Cadı/Obur (söz) | `soz-varligi-ic-anadolu` | `ic-anadolu-hortlak-hartlah-hirtlak-obur-ubur-cadi-goncolos-koncalis-concolos-karakoncolos` |
| Enkebit ⚠️ | `enkebit` | `ic-anadolu-enkebit` |
| Hınkır Munkur ⚠️ | `hinkir-munkur` | `ic-anadolu-hinkir-munkur` |
| Alkarısı / Albastı ⚠️ | `alkarisi-regional` (İA alt) | `ic-anadolu-alkarisi-albasti` |

### Karadeniz
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Alkarısı / Cazi | `alkarisi-regional` (KD alt) | `karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik`, `karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi` |
| Cadı / Cazu / Obur | `cadi-obur-karadeniz` | `karadeniz-giresun-cepni-varyanti-cadi-cazu-cazi-oburun-yeni-doganin-cigerine-veya-kalbine-yonelmesi`, `karadeniz-trabzon-carsibasi-varyanti-dogum-sonrasi-cadi-obur-tehdidi`, `karadeniz-bayburt-varyanti-cadi-obur-adlarinin-dogum-ve-yavru-olumu-cevresindeki-kullanimi`, `karadeniz-artvin-varyanti-cadi-oburun-insan-ve-hayvan-yavrusuna-musallat-olmasi` |
| Cin ve Peri | `cin-peri-karadeniz` | `karadeniz-cin-ve-peri-karsilasmalari-tekinsiz-yer-ihlal-ve-ceza-motifi` |
| Congolos / Karakoncolos ⚠️ | `congolos-karadeniz` | `karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi` |
| Tekinsiz mekân (yer) | `tekinsiz-mekan-karadeniz` | `karadeniz-tekinsiz-mekan-memoratlari-dogu-karadeniz-de-yerin-korku-uretmesi` |
| Su kültü (yer) | `su-kultu-giresun` | `karadeniz-giresun-su-kultu-ve-su-cevresindeki-sinir-kacinma-motifleri` |

### Doğu Anadolu
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Alkarısı (Doğu) | `alkarisi-regional` (DA alt) | `dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant`, `dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi`, `dogu-anadolu-tunceli-cemisgezek-alkarisi-yasli-ve-cirkin-kadin` |
| Mılaketler | `milaketler` | `dogu-anadolu-milaketler` |
| Kara-kura | `kara-kura` | `dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik` |
| Kamos / Karabasan | `uyku-baskisi-dogu` | `dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi`, `dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu` |
| At binen cin | `at-binen-varlik` (DA) | `dogu-anadolu-at-binen-cin-caferi-turkleri-arasinda-gece-ati-yoran-varlik` |

### Güneydoğu Anadolu
| Öge (pin) | elementId | Kayıt id'leri |
|---|---|---|
| Cin (musallat) | `cin-mardin-musallat` | `guneydogu-anadolu-evi-ele-geciren-cinler-ve-ezanla-kaybolan-baba-figuru`, `guneydogu-anadolu-nusaybin-de-yeni-gelinin-kiyafetlerini-kirleten-cinler`, `guneydogu-anadolu-baskavak-ta-yarali-kiz-ve-demirden-korkan-cinler`, `guneydogu-anadolu-kur-an-in-yaninda-susan-ve-cengelli-igneyle-yakalanan-cinler`, `guneydogu-anadolu-lohusanin-koyunlar-arasindaki-golge-tarafindan-ele-gecirilmesi`, `guneydogu-anadolu-tandira-sicak-su-doken-kadinin-carpilmasi`, `guneydogu-anadolu-ayi-kiligindaki-cinin-magaraya-kacirdigi-kiz` |
| Mir Osman | `mir-osman` | `guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi`, `guneydogu-anadolu-mir-osman-ve-nusaybin-in-cift-kismet-i` |
| Hacire | `hacire` | `guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin` |
| Pirabok | `pirabok` | `guneydogu-anadolu-pirabok-un-firat-a-donusu-ve-cin-ailesi-tarafindan-parcalanmasi` |
| Ğanim | `ganim` | `guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik` |
| Şevresk | `sevresk` | `guneydogu-anadolu-sevresk-in-gece-kapi-calmasi-ve-odunlarin-sicramasi` |
| Kedi biçimli mezar bekçisi | `kedi-mezar-bekcisi` | `guneydogu-anadolu-kedi-bicimli-mezar-bekcisi` |
| Mir Arap / Sandık | `mir-arap-sandik` | `guneydogu-anadolu-mir-arap-in-sandigi-ve-hazineyi-koruyan-yilan` |
| Falcı cini | `falci-cini` | `guneydogu-anadolu-erkek-sesiyle-buyu-bozan-falci-ve-gorunmeyen-yardimci` |
| Serçe ruhlar | `serce-ruhlar` | `guneydogu-anadolu-olen-cocuklarin-serce-olarak-donusu` |

> **Not:** `alkarisi-regional` ve `at-binen-varlik` bölgeler arası ailelerdir; pin oluşturulurken
> **bölgeye göre filtrelenir**. Toplam 71 kayıt, 8'i çok-sayfalı olmak üzere tüm ögelere dağılır.
