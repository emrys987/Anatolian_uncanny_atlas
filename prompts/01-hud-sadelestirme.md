# PROMPT 01 — Salt-Harita Düzeni (HUD Sadeleştirme)

> Kapsanan istekler: **(1)** sol keşif + sağ arşiv bölümlerinin ve "Defterim"in tamamen
> kaldırılması · **(4)** sağda solda duran dağınık küçük yazıların temizlenmesi.

## Görev
Bu projede **önce bir plan sun**, onay bekle, sonra uygula.

Amaç: sayfayı **salt haritaya** indirmek. Kullanıcı haritada "kaybolma" hissi yaşamalı.
Sol filtre/keşif rayı, sağ arşiv rayı ve "Defterim" (saha defteri) **tamamen kaldırılacak**.
Ekranda yalnızca şu kalacak: 3D harita, **pusula**, **koordinat bilgisi**, küçük bir
**ses aç/kapa** düğmesi, bir de bölge odaktayken görünen **"Tüm Anadolu'ya Dön"** düğmesi.
Bunların dışındaki tüm mikro-yazılar silinecek.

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
- `map-toolbar` bloğu (129–132. satır) — bölge başlığı ve "Tüm harita" butonu yerine sade
  bir yüzen geri-dön düğmesi (aşağıya bak).
- `map-legend` (138. satır) ve `map-footline` (141. satır).
- `bottom-bar` `<footer>` (167. satır).
- Artık kullanılmayan `search`, `favoritesOnly`, `filteredRecords`, `motifs` state/hesapları.
- Kullanılmayan ikon importları (`Search`, `SlidersHorizontal`, `BookMarked`, `ChevronDown`,
  `Eye`, `Bookmark`, `Check` vb. — yalnızca hâlâ kullanılanlar kalır).

`src/styles.css`
- Yukarıdaki kaldırılan bloklara ait sınıflar (`filter-rail`, `archive-rail`, `journal-*`,
  `topbar-meta`, `map-legend`, `map-footline`, `bottom-bar`, `map-toolbar`, `region-*`,
  `record-list*`, `record-card*`, `filter-*`, `select-label`, `search-field` vb.) silinir.
- Map canvas tam ekranı kaplayacak şekilde `.atlas-layout`, `.map-column`, `.map-canvas-wrap`
  yeniden düzenlenir.

## Korunacaklar

- **Pusula** (`.map-compass`, 139. satır) ve **koordinat** (`.map-coordinate`, 137. satır)
  korunur — kullanıcı bunları beğendi. Temiz bir köşeye (öneri: pusula sağ-alt, koordinat
  onun üstünde/yanında) yerleştir; tek, toplu bir blok olarak dur.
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
  - **Bölge/ kayıt odaktayken:** "⟵ Tüm Anadolu'ya Dön" düğmesi (üst-sol veya üst-orta).
    Tıklanınca `RETURN_OVERVIEW` dispatch edilir. `activeRegion || selectedRecordId` yoksa görünmez.
- Hiçbir sabit mikro-yazı, etiket, "eyebrow", footer veya legend kalmayacak.

## MapReducer notu
- `narrativeFilter`, `confidenceFilter`, `motifFilter` state'leri haritayı süzmek için kullanılıyordu.
  UI kalktığı için pratikte `'Tümü'`/`null` kalırlar → tüm kayıtlar görünür. Bu **kabul edilebilir**;
  reducer'ı bozmadan bırak (ileride motif ley-line'ı kitaptan tetiklenecek).
- `journalOpen` + `TOGGLE_JOURNAL` artık kullanılmıyor: ya kaldır (ilgili testi güncelle) ya da
  yorumla bırak. `favoriteIds`/`discoveredIds` **kalır**.
- `finish`: `AtlasMap`'e artık `records` olarak doğrudan `folkloreData` (veya yalnızca bölge/pin
  işaretlemesi için gerekli sade liste) geçilebilir.

## Teknik yönlendirme
- Yüzen HUD için `position: absolute` + `inset` yerleşimi; `pointer-events: none` ile sarmalayıp
  sadece düğmelere `pointer-events: auto`.
- Tailwind v4 utility'lerini mümkün olduğunca kullan; kalan özel stiller `styles.css`'te.
- Mobilde (≤ 560px) HUD blokları çakışmayacak şekilde küçülür.

## Kabul kriterleri
- DOM'da `filter-rail`, `archive-rail`, `journal-*`, `bottom-bar`, `map-legend`, `map-footline`
  ve `topbar-meta` **yok**.
- Ekranda yalnızca: 3D harita · marka (küçük) · ses düğmesi · pusula · koordinat · (odakta)
  geri-dön düğmesi.
- Harita tam ekran ve responsive; pin → kitap akışı çalışıyor; keşfedildi/favori işaretleri çalışıyor.
- `npx tsc -b` temiz · `npm test` yeşil (kaldırılan UI'ye bağlı testler güncellenir) ·
  `npm run data:check` geçer.
- Kullanılmayan import/state/CSS artığı yok.

## Kullanılacak skill'ler (plan aşamasında oku)
`ui-ux-pro-max`, `impeccable`, `design-system`, `frontend-design`, `vercel-react-best-practices`,
`vercel-composition-patterns`.
