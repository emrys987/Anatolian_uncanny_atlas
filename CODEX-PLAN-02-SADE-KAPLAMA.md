# CODEX GELİŞTİRME PLANI — İlk Kaplamaya Sadık, Sakin Harita

> Bu bir uygulama emri değil, **plan**dır. Fazları sırayla uygula, her fazın sonunda
> `npm run verify:map` çalıştır ve ekran görüntüsünü **aç, bak**. Ölçmeden "oldu" deme.

---

## 0. Hedef

Harita, `assets/turkey-color-source.png` dosyasındaki **ilk boyanmış görselin** sakinliğine
dönsün: yumuşak ton, düşük kontrast, gözü yormayan yüzey. Buna karşılık **dinamikler
birebir aynı kalsın**: kamera geçişi, zoom, pan, bölge hover'ı, pinler, sis, demand render.

Ayrıca tek somut arıza: **güney kıyısı aşağıya akıyor.**

---

## 1. Ölçüm — sorun "detay" değil

Aynı ekran boyutunda (harita ~950×400 px) ölçüldü. Referans: `assets/turkey-color-source.png`
boyanmış hâli, aynı ölçeğe indirilerek.

| Metrik | 3D harita (şimdi) | İlk boyanmış görsel | Fark |
|---|---|---|---|
| Ortalama parlaklık | **87,6** | 108,2 | **%19 daha karanlık** |
| Standart sapma (kontrast) | **56,8** | 46,9 | **%21 daha kontrastlı** |
| Laplacian detay enerjisi | 14,87 | 21,41 | %31 **daha az** ince detay |

**Sonuç:** Harita boyanmış görselden daha *detaylı* değil; daha **karanlık ve daha
kontrastlı**. "Göz yorma" buradan geliyor. Yani çözüm dokuyu bulanıklaştırmak değil,
**ton ve ışığı sıkıştırmak**.

Bunu destekleyen ikinci ölçüm: albedo zaten düzleştirilmiş.

| Katman | Detay (Laplacian) |
|---|---|
| Kaynak boyama | 19,02 |
| Üretilen albedo (`turkey-color.png`) | **4,62** |

Albedo kaynağın dörtte biri kadar detaylı. Daha da bulanıklaştırmak boyamayı yok eder.
Kontrast **shader'ın ışığından** ve **rölyefin yüksekliğinden** geliyor:

- `src/map/TerrainFromTextures.tsx:140` → `litRelief = max(0.45, 0.55 + diffuse * 0.45)`
  → ışık çarpanı **0,45–1,00** arası, yani 2,2× kontrast.
- `src/map/terrain-height.ts:5` → `RELIEF_MAX = 0.62` (harita genişliğinin %3,8'i).
- `src/map/terrain-height.ts:4` → `HEIGHT_GAMMA = 1.6` (ovalar da kabarıyor).
- `src/map/TerrainFromTextures.tsx:61` → normal **2 texel** adımla hesaplanıyor
  (2048 px'lik yükseklikte 0,016 dünya birimi) → her küçük sırt parlıyor.

---

## 2. İkinci arıza: güney kıyısının "akması"

`src/map/buildTurkeyGeometry.ts:130-138`:

```ts
for (const [pointIndex, z, skirtValue] of [
  [start, 0, 0], [start, TERRAIN_SKIRT_FLOOR, 1],
  [end,   0, 0], [end,   TERRAIN_SKIRT_FLOOR, 1],
] as const) {
  positions[vertex * 3]     = pointIndex[0];
  positions[vertex * 3 + 1] = pointIndex[1];
  positions[vertex * 3 + 2] = z;
  uvs[vertex * 2]     = pointIndex[0] / width + 0.5;   // ← üst ve alt AYNI uv
  uvs[vertex * 2 + 1] = pointIndex[1] / height + 0.5;  // ← üst ve alt AYNI uv
```

Etek (skirt) üst kenarı `z = 0`, alt kenarı `z = -0.45` (`TERRAIN_SKIRT_FLOOR`).
İki kenar **aynı UV'yi** alıyor; yani doku 0,45 dünya birimi boyunca **dikey geriliyor**.
Deniz düzlemi `z = -0.30` (`mapAmbience.ts:39`), yani eteğin 0 ile -0,30 arasındaki
0,30'luk bandı **suyun üstünde ve görünür**. Kamera güneyden baktığı için bu bandın en
geniş yüzü güney kıyısında: kıyı renkleri aşağı doğru sütunlar hâlinde akıyor.

Kanıt görseli: `docs/3d-relief/sonra-01-overview.png` güney kıyısı kırpımı
(Antalya körfezi ve Güneydoğu'da dikey soluk şeritler).

---

## 3. Değişmeyecekler (dinamikler)

Bu planda **dokunulmayacak**:

- `src/map/camera-rig.ts` — tween süresi, easeInOutCubic, log mesafe, tilt 30°.
- `PinLayer` tek `useFrame` mimarisi, `frameloop="demand"`, DPR politikası.
- Bölge hover/aktif tint mantığı (uniform'lar), pin/crest erişilebilirliği.
- Sis/bulut katmanlarının yükseklik kuralı (`RELIEF_MAX + 0.34/0.38`) — Faz 3'te
  `RELIEF_MAX` düşerse bu sabitler de **otomatik** düşer, formül korunur.
- Folklor verisi, grimoire, ses, intro.

---

## 4. Fazlar

### Faz 1 — Eteği sustur (P0, en görünür arıza)

Dosya: `src/map/buildTurkeyGeometry.ts`, `src/map/TerrainFromTextures.tsx`

#### 1.0 Önce yanlış varsayımı düzelt: taban derinliği bu işi çözmez

Eteğin üst kenarı `z = 0` **değil**. Vertex shader
(`TerrainFromTextures.tsx:71`) `displaced.z = mix(centerHeight, uSkirtFloor, aSkirt)`
yapıyor; yani üst kenar arazi yüksekliğini izliyor. 3.640 kıyı halkası noktasında ölçüldü:

| Ölçüm | p50 | p90 | max |
|---|---|---|---|
| Kıyıdaki arazi yüksekliği | 0,0001 | 0,035 | 0,300 |
| Görünür bant (`h + 0,30`) | **0,300** | 0,335 | 0,600 |

Kıyı noktalarının yalnızca %5,1'inde `h > 0,10`.

**Sonuç:** Görünür bantı belirleyen şey **deniz düzlemi (−0,30) ile kıyı yüksekliği**
arasındaki farktır. `TERRAIN_SKIRT_FLOOR` yalnızca eteğin *suyun altında kalan* kısmını
belirler. −0,45'i −0,34 yapmak görünür bandı 0,30'dan 0,04'e indirmez; bandı hiç
değiştirmez. Bant yapısaldır: kıyı ile deniz arasında 0,30 birimlik bir uçurum var
(harita yüksekliğinin %4,3'ü).

Deniz düzlemini yükseltmek de çözüm değil: −0,30 → −0,10 yapmak 0,10 dünya birimi ≈ 23 km
gerçek kıyıyı sular altında bırakır.

**Doğru çözüm:** uçurumu yok etmeye çalışmak değil, **uçurum gibi göstermek**. Etek
dokusuz, ışıksız ve tek renk olacak. Böylece bant kalır ama "akan boya" olmaktan çıkar,
kıyının gölgeli yüzü olur.

> Not: Genel görünümde kamera `tilt = 0` (`AtlasMap.tsx:237`). Dikey bir yüz tilt 0'da
> teorik olarak görünmez; buradaki bant **perspektif** yüzünden görünüyor — kadrajın alt
> kenarındaki ışınlar dikeyden ~15–20° sapıyor. Güney kıyısı kadrajın altında olduğu için
> "aşağı akma" en çok orada. Bölge görünümünde (`tilt = 30°`) aynı yüz çok daha görünür
> olacak, bu yüzden düzeltme şart.

#### 1.1 Yapılacaklar

1. Etek vertex'lerinde doku örneklemesini **kes**. Shader'da:
   ```glsl
   vec3 skirtColor = vec3(0.086, 0.106, 0.094);   // koyu toprak/kaya, paletle uyumlu
   albedo = mix(albedo, skirtColor, step(0.5, aSkirt));
   ```
   (`aSkirt` fragment'e `varying float vSkirt` olarak taşınacak.)
2. Etek ışık almasın: `litRelief` uygulanırken `vSkirt > 0.5` ise çarpan 1,0 kalsın.
3. Etek kıyı çizgisiyle aynı altın çizgiyi almasın; `coastLine` maskesi `vSkirt < 0.5`
   ile sınırlansın.
4. `TERRAIN_SKIRT_FLOOR` **−0,45 → −0,32**: yalnızca gereksiz derinliği kırpar, görünür
   bandı değiştirmez. Kozmetik; geçme koşulu **değil**.

#### 1.2 Kilitlenen kabul ölçütü — "dikey gradyan yok"

Bantın yüksekliği (0,30–0,34) kabul ölçütü **değildir**, çünkü kıyı yüksekliği ve deniz
düzlemi tarafından belirlenir. Kilitlenecek ölçüt, bandın *nasıl göründüğü*:

- **Ölçüm:** `?debug=terrain` açıkken uygulama, kıyı halkasından 64 noktanın (lat < 37,5)
  ekran koordinatını ve yüksekliğini `window.__terrainCoastProbe` üzerinden yayınlar.
- **Test:** `scripts/verify-map-visual.mjs` her noktanın 2 px ve 12 px altındaki pikseli
  örnekler.
- **Geçme koşulu:** tüm noktalarda **|ΔL| ≤ 4/255** ve **hue farkı ≤ 3°**.
  (Şimdiki hâlde bu fark, gerilmiş dokudan dolayı onlarca birim.)
- **Ek yapısal test:** `tests/terrain-shader.test.ts` — etek dalında `uColorMap`
  örneklenmiyor, `litRelief` etekte 1,0'a sabitleniyor, `coastLine` etekte 0.

**Kabul:** Yukarıdaki piksel testi yeşil; güney kıyısında dikey renk şeridi yok; etek düz
koyu bir bant olarak okunuyor.

### Faz 2 — Tonu sıkıştır (P0, "göz yorma")

Dosya: `src/map/TerrainFromTextures.tsx`

1. `litRelief = max(0.45, 0.55 + diffuse * 0.45)` →
   **`litRelief = max(0.70, 0.74 + diffuse * 0.26)`** (aralık 0,70–1,00 = 1,43× kontrast).
2. Ana ışık yönünü yumuşat: `keyDirection` `(-0.38, 0.52, 0.76)` → `(-0.25, 0.35, 0.90)`
   (daha tepeden, daha az yan gölge).
3. Karanlık tabanı kaldır: fragment sonunda
   ```glsl
   albedo = mix(albedo, albedo * 1.12 + 0.018, 0.55);
   ```
   (gölgeleri aç, siyaha kaçmayı engelle).
4. `u3D` etkisini sınırla: `albedo *= mix(1.0, litRelief, clamp(u3D, 0.0, 1.0) * 0.75);`

**Hedef ölçüm:** ortalama parlaklık **87,6 → 100–108**, standart sapma **56,8 → ≤ 50**.

### Faz 3 — Rölyefi alçalt ve yumuşat (P1)

Dosya: `src/map/terrain-height.ts`, `src/map/TerrainFromTextures.tsx`

1. `RELIEF_MAX` **0.62 → 0.44** (genişliğin %3,8'i → %2,7'si).
2. `HEIGHT_GAMMA` **1.6 → 2.0** (ovalar düzleşir, yalnızca gerçek dağlar kalır).
3. Normal adımı **2 texel → 4 texel**: `vec2 normalStep = vec2(4.0) / uHeightSize;`
   (daha geniş, daha yumuşak eğim; mikro-parlama gider).
4. Yükseklik dokusunu **2048×864 → 1024×432** indir (build adımında box-filter).
   Amaç: SRTM'in 20 m'lik mikro kırışıklığı kaybolsun, sıradağ siluetleri kalsın.
   `heightAtUv` ve CPU örnekleyici aynı veriyi kullandığı için parite testi korunur.

**Kabul:** `tests/terrain-parity.test.ts` hâlâ `< 1e-3`; bölge zoom'unda yüzeyde
"tırtıklı" mikro gölge yok; dağ sıraları hâlâ okunuyor.

### Faz 4 — Doku hijyeni (P2)

Dosya: `scripts/align-color-map.mjs`, `scripts/build-heightmap.mjs`

1. Albedo çıktısını **4096×1728 → 2730×1536** (kaynağın kendi boyu). 1,5× büyütme
   bilgi eklemiyor, yalnızca yumuşatma/aliasing ekliyor.
2. Kıyıdaki **turkuaz artefaktları** temizle: kara maskesi içinde kalan ve
   `g > r + 40 && b > r + 30` olan pikselleri 3×3 komşu kara ortalamasıyla değiştir
   (despill). Ölçüm: maskeli kara piksellerinde turkuaz oranı **< %0,3**.
3. Maskeyi albedo çözünürlüğünde üret (2048 → 2730/1536), böylece kıyı kenarı
   basamaklanmaz; kenara 2 px feather uygula.
4. Doygunluk **-25% → -12%**: ilk boyamanın renk kimliği korunsun.

### Faz 5 — Kıyı ve deniz sakinleşsin (P2)

Dosya: `src/map/TerrainFromTextures.tsx`, `src/map/mapAmbience.ts`

1. Altın kıyı çizgisi kalınlığı `coastAa * 1.15` → `coastAa * 0.8`; opaklık `0.76 → 0.55`.
2. Sığ su halkası (shelf) doygunluğu %30 azaltılsın; turkuaz yerine petrol yeşili.
3. `GLOBAL_TERRAIN_FOG_STRENGTH = 0.14` kalsın; fog rengi `uGlobalFogColor` albedo'ya
   daha yakın bir adaçayı tonuna çekilsin (kontrastı düşürür, gri perde yapmaz).

### Faz 6 — Doğrulama ve rapor

`scripts/measure-map-tone.mjs` ekle (yeni):

- `docs/3d-relief/sonra-01-overview.png` üzerinde harita bölgesini kırpar,
- ortalama parlaklık, standart sapma, Laplacian detayını hesaplar,
- `assets/turkey-color-source.png`'i aynı ekran boyutuna indirip aynı metrikleri üretir,
- ikisini yan yana yazar ve **eşik ihlalinde çıkış kodu 1** döner.

Eşikler (Faz 6 sonunda yeşil olmalı):

| Metrik | Eşik |
|---|---|
| Ortalama parlaklık | 100 ≤ x ≤ 115 |
| Standart sapma | ≤ 50 |
| Detay enerjisi | 12 ≤ x ≤ 16 (dokuyu yok etme) |
| Turkuaz artefakt oranı | < %0,3 |
| Güney kıyısı dikey şerit | görsel kontrol: yok |

---

## 5. Sadelik bütçesi (özet)

| Parametre | Şimdi | Hedef |
|---|---|---|
| `RELIEF_MAX` | 0,62 | **0,44** |
| `HEIGHT_GAMMA` | 1,6 | **2,0** |
| Normal adımı | 2 texel | **4 texel** |
| Yükseklik dokusu | 2048×864 | **1024×432** |
| `litRelief` aralığı | 0,45–1,00 | **0,70–1,00** |
| Etek derinliği | -0,45 | **-0,32** (kozmetik; görünür bandı değiştirmez) |
| Etek dokusu | albedo (gerilmiş) | **düz koyu renk** |
| Albedo | 4096×1728 (1,5× büyütme) | **2730×1536 (kaynak)** |
| Doygunluk | -25% | **-12%** |
| Kıyı çizgisi opaklığı | 0,76 | **0,55** |

---

## 6. Kabul kriterleri

1. `npm run verify:map` yeşil; `npx tsc --noEmit` 0 hata; `npm test` geçiyor.
2. `docs/3d-relief/sonra-01-overview.png` yeniden üretildi ve **gözle** bakıldı.
3. Ortalama parlaklık 100–115; standart sapma ≤ 50; detay 12–16.
4. Kıyı altı bantta dikey gradyan yok: `window.__terrainCoastProbe` noktalarında
   |ΔL| ≤ 4/255 ve hue farkı ≤ 3° (Faz 1.2'deki piksel testi).
5. Kıyıda turkuaz artefakt oranı < %0,3.
6. Dinamikler değişmedi: tween süresi 1,1 s, tilt 30°, hover tint, pin konumları,
   `frameloop="demand"`, DPR 1,5 — hepsi aynı.
7. Bölge zoom'unda (tilt 30°) rölyef hâlâ okunuyor; "düz kâğıt" değil.

---

## 7. Yasaklar

- ❌ Albedo'yu daha fazla bulanıklaştırmak (zaten kaynağın dörtte biri detayda).
- ❌ Albedo'yu 4096'ya büyütmeye devam etmek.
- ❌ Eteği dokuyla kaplamak veya UV'sini gerili bırakmak.
- ❌ `RELIEF_MAX`'ı 0,30'un altına indirmek (harita tamamen düzleşir, 3D anlamı kalmaz).
- ❌ Kamera rig'ine, tween eğrisine, hover mantığına dokunmak.
- ❌ Bloom/DOF/vignette eklemek.
- ❌ `npm test` yeşil diye görsel kriteri tamam saymak.

---

## 8. Doğrulama komutları

```bash
npx tsc --noEmit
npm test
npm run build
npm run verify:map          # tarayıcı + ekran görüntüsü + siyah oranı
node scripts/measure-map-tone.mjs   # Faz 6'da eklenecek
```

Her fazdan sonra `docs/3d-relief/sonra-01-overview.png` dosyasını **aç ve bak**;
sayılar yeşil ama görüntü bozuksa faz bitmemiştir.
