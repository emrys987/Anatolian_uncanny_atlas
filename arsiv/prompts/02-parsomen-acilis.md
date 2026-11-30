# PROMPT 02 — Parşömen Açılışı + Haritanın Mürekkeple Belirmesi

> Kapsanan istek: **(2)** Sayfa açılışında **sarılı bir parşömen** görünsün; parşömen yavaşça
> **açılsın**; açıldıktan sonra **boş kâğıt üzerinde harita sınırları oluşmaya başlasın**
> (Çapulcular Haritası hissi), sonra 3D haritaya geçilsin.

## Görev
Bu projede **önce detaylı bir plan sun**, onay bekle, sonra uygula.

Amaç: uygulama ilk açıldığında kısa, sinematik bir **açılış sekansı**:
rulo parşömen → açılma (unfurl) → boş parşömen üzerine **mürekkeple çizilen** Türkiye sınırları →
yumuşak geçişle canlı 3D harita.

> Bağımlılık: çizilen hat, `PROMPT 03`'te oluşturulacak **ortak geometri/projeksiyon** modülünü
> kullanmalı ki 3D kıyı hattıyla birebir aynı olsun. `03` henüz yapılmadıysa mevcut
> `turkeyOutline` / projeksiyon kullanılır ve `03` sonrası otomatik aynı kaynağa bağlanır.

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
1. **Kapalı rulo (0 – ~0.8s):** ekranın ortasında **sarılı** parşömen rulosu; altın/kırmızı
   şerit bağı ve mum/altın kilit; hafif "nefes" (breathe) animasyonu; çevresi karanlık vinyet.
2. **Açılma (0.8 – ~2.2s):** rulo **dikey olarak açılır** — üst ve alt silindir birbirinden
   uzaklaşır, ortadaki kâğıt ortaya çıkar. Gerçek "unroll" hissi: silindir gradyanları,
   `box-shadow`, kâğıt grain, kenarlarda kıvrılma. (clip-path / scaleY / SVG transform.)
3. **Mürekkep çizimi (2.2 – ~4s):** boş parşömen üzerine harita **çizilir**:
   - Önce **Türkiye kıyı hattı** sol→sağ, `stroke-dasharray/dashoffset` ile (tüy kalem hissi;
     hafif `feTurbulence + feDisplacementMap` ile kenar pürüzü).
   - Ardından **dağ/iç sınır taramaları** ve **bölge arması** işaretleri belirir (soluk→koyu).
   - İsteğe bağlı: yer adları için küçük noktalar/işaretler sırayla belirir.
4. **Geçiş (4 – ~4.6s):** parşömen overlay'i **crossfade** ile saydamlaşır; altındaki 3D harita
   ortaya çıkar. 3D sahnede de kıyı hattı kısa bir "çizilme" (drawRange/scale) ile belirir;
   armalar ve pin'ler **stagger** ile gelir.

### Davranış kuralları
- **Atlanabilir:** herhangi bir tıklama, `Esc`, `Space` veya dokunma → intro anında biter,
  harita görünür.
- **Bir kez:** `localStorage` anahtarı `anatolian-tales.intro.v1` (`"seen"`). İkinci ziyarette
  intro **gösterilmez**. İstenirse `?intro=1` (veya `?intro=force`) ile yeniden tetiklenir.
- **Reduced motion:** `prefers-reduced-motion: reduce` → intro tümden atlanır; harita anında.
- **Performans:** intro bitince overlay **unmount** edilir; 3D canvas intro sırasında arkada
  hazırlanabilir ama `frameloop` intro bitince aktifleşir (ya da intro bittiğinde mount edilir).
  Bellek/CPU sızıntısı yok; animasyon 60fps.
- **Ses (opsiyonel):** açılışta hafif **kâğıt açılma** ve **mürekkep** SFX (mevcut prosedürel
  Web Audio altyapısıyla; harici dosya yok). Ses kapalıysa sessiz geçer.

### Tek doğruluk kaynağı
- Çizilen kıyı hattı, 3D haritadaki hat ile **aynı** kaynaktan gelir: `PROMPT 03`'ün
  `src/map/projection.ts` + geometri modülü (yoksa geçici olarak `turkeyOutline` tek yerden
  export edilir ve `AtlasMap` de oradan import eder). **İki yerde poligon kopyalanmaz.**

## Teknik yönlendirme
- `framer-motion`: `motion` + `AnimatePresence`; aşamalı akış için `useAnimate` zaman çizelgesi
  veya adım adım `state` + `onAnimationComplete`.
- Parşömen dokusu ve rulo: CSS gradient + SVG `feTurbulence` noise; yanmış kenar vinyeti.
- Mürekkep çizimi: SVG `path` + `pathLength`/`strokeDasharray`; çizgi uçlarında küçük "damla".
- Crossfade: overlay `opacity: 1 → 0`, altındaki canvas `opacity: 0 → 1`; `pointer-events`
  intro bitince haritaya geçer.
- Overlay erişilebilirliği: `role="presentation"`; intro'nun atlanabilir olduğunu belirten gizli
  bir "Atla" düğmesi (klavye için) bulunsun.

## Kabul kriterleri
- İlk açılışta akıcı sekans: rulo → açılma → mürekkeple sınır çizimi → haritaya geçiş (60fps).
- Çizilen hat, haritadaki kıyı ile **birebir aynı** (ortak modülden).
- Tıklama/klavye/dokunma ile atlanabiliyor; `prefers-reduced-motion`'da atlanıyor.
- İkinci açılışta gösterilmiyor (`localStorage`); `?intro=1` ile zorlanabiliyor.
- Intro bittiğinde overlay DOM'dan kalkıyor; harita tam etkileşimli.
- `npx tsc -b` temiz · `npm test` yeşil (`tests/scroll-intro.test.tsx` dahil) ·
  `npm run data:check` geçer.

## Sunulacak plan (onay için)
1. Zaman çizelgesi ve aşama süreleri.
2. Parşömen açılma tekniği (SVG mi, CSS mi) ve gerekçesi.
3. Ortak geometri modülünün nereden besleneceği.
4. Atlama / reduced-motion / localStorage akışı.
5. 3D sahnede "çizilme" efektinin nasıl tetikleneceği (canvas ↔ overlay geçişi).

## Kullanılacak skill'ler (plan aşamasında oku)
`animate`, `framer-motion`, `choreograph`, `emil-design-eng`, `canvas-design`, `frontend-design`.
