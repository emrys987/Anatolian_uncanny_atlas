# CODEX GELİŞTİRME PLANI — Gerçek 3D Rölyef + Orijinal Kaplama Rengi

> Bu bir plandır. Fazları sırayla uygula. Her fazdan sonra `npm run verify:map` çalıştır,
> `docs/3d-relief/sonra-01-overview.png` ve `sonra-02-south-focus.png` dosyalarını **aç, bak**.
> Ölçmeden ve görmeden "oldu" deme.

---

## 0. İki şikayet, iki ayrı arıza

1. **"3 boyutlu hiçbir detay gözükmüyor."**
2. **"Renk iğrenç; orijinal kaplamanın rengine dön."**

Bunlar aynı hatanın iki yüzü değil. Ayrı ayrı ölçüldü.

---

## 1. Ölçüm — ne bozuldu

### 1.1 Genel görünümde gerçek rölyef ışığı sıfır

`src/components/AtlasMap.tsx:238`:

```ts
const tiltDegrees = activeRegion ? CAMERA_TILT_DEGREES : 0;
```

`src/components/AtlasMap.tsx:296` ve `:416`:

```ts
terrainLighting.value = get3DTransitionProgress(tiltDegrees);
```

`src/map/camera-rig.ts:45` → `get3DTransitionProgress(0) === 0`.

Shader (`src/map/TerrainFromTextures.tsx:157-158`):

```glsl
float litRelief = max(0.70, 0.74 + diffuse * 0.26);
albedo *= mix(1.0, litRelief, clamp(u3D, 0.0, 1.0) * 0.75);
```

**Sonuç:** Genel görünümde (`tilt = 0`) `u3D = 0`, yani gerçek geometri rölyefi
**tamamen kapalı**. Genel görünümdeki tek derinlik ipucu, boyanmış dokunun içine
gömülü hillshade idi. Onu da Faz 4 kaldırdı.

### 1.2 Gömülü hillshade silindi

`scripts/align-color-map.mjs:403-404`:

```js
const graded = flattenReliefShading(despilled, grid.width, grid.height, landMask);
```

Albedo detay enerjisi (Laplacian, aynı pencere):

| Katman | Detay |
|---|---|
| `assets/turkey-color-source.png` | **17,68** |
| `public/terrain/turkey-color.png` | **11,61** |

%34 kayıp. Yani haritanın "3D görünen" kısmı boyanın kendisiydi; o düzleştirildi.

### 1.3 Gerçek rölyef de küçültüldü

> `db55b4f` "beğenilen" değil, **göz yoran** hâldi. Aşağıdakiler hedef değil, nereden
> nereye gelindiğini gösterir; hedef değerler §2.5'te.

| Parametre | İlk 3D hâl (göz yoran) | Şimdi |
|---|---|---|
| `RELIEF_MAX` | 0,62 | **0,44** |
| `HEIGHT_GAMMA` | 1,6 | **2,0** |
| Normal adımı | 2 texel | **4 texel** |
| `litRelief` aralığı | 0,45–1,00 | **0,70–1,00** |
| `u3D` çarpanı | 1,00 | **0,75** |
| Yükseklik dokusu | 2048×864 | **1024×432** |

Bölge görünümünde (`tilt = 42`) bile gerçek rölyefin katkısı yarıya indi.

### 1.4 Renk kimliği kayboldu

`scripts/align-color-map.mjs:23-35` her pikseli üç sabit paletten birine çekiyor:
`sage [125,138,106]`, `sienna [169,122,82]`, `slate [111,116,114]`.

Ölçüm (kara pikselleri, kaynak boyamaya göre):

| Metrik | Kaynak boyama | Şimdiki albedo |
|---|---|---|
| ΔE (Lab) ortalama | — | **24,8** |
| ΔE p90 | — | **44,1** |
| Ortalama parlaklık | 127,2 | **114,1** |
| Ortalama doygunluk | 0,435 | 0,427 |

Doygunluk aynı; **ton tamamen kaymış**. Batıdaki zeytin yeşili kahveye, doğudaki kar
mavisi düz griye, güneydoğudaki bakır turuncuya dönmüş. "İğrenç" olan bu.

Kanıt: aynı boru hattı **derecelendirme atlanarak** çalıştırıldığında albedo ile kaynak
arasındaki ΔE **0,08** (pratikte birebir). Yani renk kaybı kaçınılmaz değil; tamamen
`gradeMutedCartographicColor` + `flattenReliefShading` kaynaklı.

Ayrıca `TerrainFromTextures.tsx:38` `terrainToneContrast = 1.2` kontrastı %20 artırıyor,
`camera-rig.ts:56` `neighborBrightness = 0.65` bölge görünümünde diğer bölgeleri %35
karartıyor. Ekran görüntüsündeki neredeyse siyah alanlar buradan.

### 1.5 Otomatik test bunu yakalamıyor

`node scripts/measure-map-tone.mjs` şu an **PASS** veriyor: mean 103,5 · σ 32,6 ·
detail 17,76. Çünkü yalnızca parlaklık/sapma/detay ölçüyor; **ton kimliğini** ve
**genel görünümde rölyef olup olmadığını** ölçmüyor. Test yeşil, ürün kötü.

### 1.6 Görsel kanıt

- `docs/3d-relief/kanit-albedo-mevcut.png` — şimdiki albedo (turuncu/gri, yeşil yok).
- `docs/3d-relief/kanit-albedo-passthrough.png` — derecelendirme atlanınca albedo
  (zeytin batı, altın plato, bakır güneydoğu, buz mavisi doğu; hillshade yerinde).
- `docs/3d-relief/kanit-iki-duzeltme-sonrasi.png` — beğenilen rölyefli görünüm.
- `docs/3d-relief/sonra-01-overview.png` — şimdiki düz görünüm.
- `docs/3d-relief/sonra-02-south-focus.png` — şimdiki yanmış turuncu/siyah bölge görünümü.

---

## 2. Kök neden (tek cümle)

Renk ve rölyef, "sadeleştirme" adına **iki ayrı yerde birden** kırpıldı: albedo
derecelendirilip düzleştirildi, gerçek rölyef ise hem küçültüldü hem de genel görünümde
`u3D = 0` ile tamamen kapatıldı.

---

## 2.5 İki plan çelişkisi — hangisi esas?

Önceki plan "göz yormasın" diye rölyefi kıstı; bu plan "3D görünsün" diyor. İkisi de
haklı, ama **aynı kaldıraçla** oynanınca çelişiyorlar. Kaldıraçları ayırıyoruz:

| Amaç | Kaldıraç | Karar |
|---|---|---|
| Renk kimliği | albedo | **Kaynak boyama, birebir** (tartışmasız) |
| Derinlik / silüet | `RELIEF_MAX`, `HEIGHT_GAMMA` | **Yüksek tut** (eski seviyeye yakın) |
| Yüzey parlaması / göz yorgunluğu | `normalStep`, `litRelief`, `toneContrast` | **Sakin tut** (eski düşük seviye) |
| Genel görünümde derinlik | `u3D` tabanı | **0,22** (kamera değişmez) |

Yani: **derinliği geometriden, sakinliği ışıktan** alıyoruz. `RELIEF_MAX`'ı 0,44'e
indirmek derinliği öldürdü; 0,62'ye çıkarıp `normalStep`'i 2'ye, `litRelief`'i 0,45'e
indirmek ise göz yorgunluğunu geri getirir. İkisini aynı anda yapmıyoruz.

**Karar:** Yeni plan esas (renk + görünür 3D). Eski "sakin" ölçütleri hedef değil,
**üst sınır**: render σ ≤ 50, genel görünüm detayı 14–16, kara piksellerinin <%3'ü
22/255 altında. Çelişki çıkarsa **sakinlik sınırı kazanır**; derinlik silüetten gelir,
gölge kontrastından değil.

---

## 3. Değişmeyecekler (dinamikler)

- Kamera tween süresi **1,1 s**, `easeInOutCubic`, bölge eğimi **42°** (`camera-rig.ts:2-3`).
- Zoom/pan sınırları, `frameloop="demand"`, DPR 1,5.
- Pin/hover/klavye/ESC erişilebilirliği, prosedürel ses, folklor verisi.
- **Etek düzeltmesi korunur:** etek dokusuz, ışıksız, tek koyu renk; güney kıyısı
  probu (`verify-map-visual.mjs`) yeşil kalmalı.
- `RELIEF_MAX` sis/bulut katmanı formülü (`RELIEF_MAX + 0.34/0.38`) korunur; sabit
  yükselirse katmanlar otomatik yükselir, formüle dokunma.

---

## 4. Fazlar

### Faz 1 — Albedo = orijinal boyama (P0, renk)

Dosyalar: `scripts/align-color-map.mjs`, `scripts/build-heightmap.mjs`, testler.

1. `alignColorMap` içinden **`flattenReliefShading(...)` çağrısını kaldır**.
   Boru hattı şu olsun:
   ```
   alignColorPixels → despillCyanLandPixels → featherLandMask → blendAlbedoToSea → despill
   ```
2. `gradeMutedCartographicColor` fonksiyonunu ve kullanımını **sil**. Sabit palette
   (`sage/sienna/slate`) hiçbir yerde kalmasın.
3. `despillCyanLandPixels` eşiğini sıkılaştır: kara maskesi içinde
   `b > r + 18 && g > r + 22` olan pikselleri 3×3 kara medyanıyla değiştir; 2 geçiş.
   Amaç: kıyıdaki neon turkuaz halkayı silmek, karanın rengini bozmamak.
4. Deniz dolgusu `[6,14,18]`, feather **2 px** kalsın. Albedo **büyütülmez, bulanıklaştırılmaz**.
5. Çıktı ızgarası `createAlbedoGrid(turkeyGeo, colorWidth)` (= `ALBEDO_TEXTURE_WIDTH = 2730`,
   `build-heightmap.mjs:16,238`) kalsın; 2730×1152 doğrulandı.
6. `tests/terrain-palette.test.ts` silinir (derecelendirmeyi test ediyor).
   `tests/align-color-map.test.ts` içindeki `flattenReliefShading` beklentileri
   "passthrough" beklentisine çevrilir.
7. `npm run geo:heightmap` ile dokuları yeniden üret.

**Kabul (ölçülebilir):** yeni `scripts/verify-albedo-fidelity.mjs`

| Metrik | Eşik |
|---|---|
| ΔE ortalaması (kara) | **≤ 8** |
| ΔE p90 | **≤ 15** |
| Doygunluk oranı (albedo/kaynak) | 0,95–1,05 |
| Parlaklık oranı | 0,97–1,03 |
| Detay enerjisi oranı | **≥ 0,85** (hillshade korunacak) |
| Turkuaz kara artefaktı | < %0,3 |

### Faz 2 — Gerçek rölyefi geri getir (P0, 3D)

Dosyalar: `src/map/terrain-height.ts`, `src/map/TerrainFromTextures.tsx`.

1. `RELIEF_MAX` **0,44 → 0,60** (0,62 değil; silüet derinliği yeter, tam geri dönüş yok).
2. `HEIGHT_GAMMA` **2,0 → 1,75** (ovalar tamamen düzleşmesin, zirveler kalsın).
3. `normalStep` **`vec2(4.0)` → `vec2(3.0)`** (2 mikro-parlamayı geri getirir).
4. `litRelief` → **`max(0.62, 0.66 + diffuse * 0.34)`** (aralık 0,62–1,00 = 1,6× kontrast).
5. `u3D` çarpanı `* 0.75` → **`* 1.0`**.
6. Yükseklik dokusu **1024×432 kalsın** (parite testi ve performans); geri büyütme yok.

> Gerekçe: derinlik `RELIEF_MAX`/gamma'dan, göz yorgunluğu `normalStep`/`litRelief`'ten
> gelir. Bu yüzden birinci çifti yükseltip ikinci çifti sakin seviyede tutuyoruz.

**Kabul:** bölge ekran görüntüsünde etiketsiz dağ penceresinde
(örn. ekran merkezinde 520×260 px) **p95 − p5 parlaklık ≥ 50/255** ve yatay kesitte
**≥ 6 yerel tepe**. Ölçüm ekran görüntüsünden yapılır, shader'dan değil.

### Faz 3 — Genel görünümde de rölyef (P0, 3D)

`tilt = 0` olduğu için gerçek ışık kapalı; bunu kamera açısını değiştirmeden çöz:

1. `camera-rig.ts`'e sabit ekle:
   ```ts
   export const OVERVIEW_RELIEF_FLOOR = 0.22;
   ```
2. `AtlasMap.tsx:296` ve `:416`'da:
   ```ts
   terrainLighting.value = OVERVIEW_RELIEF_FLOOR
     + (1 - OVERVIEW_RELIEF_FLOOR) * get3DTransitionProgress(tilt);
   ```
3. Eğer çift gölgeleme (boyanmış hillshade + gerçek ışık) sert görünürse tabanı
   **0,15**'e indir. Kamera eğimini **değiştirme**; bu fazda tek değişken ışık tabanı.

**Kabul:** yeni genel görünüm görüntüsünde dağ penceresi yüksek-geçiren enerjisi
**≥ 14,0** (beğenilen kanıt: 14,85) ve Toros/Karadeniz sıradağları boya lekesi değil,
kabartma olarak okunuyor.

### Faz 4 — Ton ve kaplama çizgileri (P1)

1. `terrainToneContrast` **1,2 → 1,05**; `terrainToneLift` **0,01 → 0,015**.
2. `getRegionFocusEffects` → `neighborBrightness` **0,65 → 0,82**.
3. Shader kaplama opaklıkları: kıyı **0,55 → 0,38**, nehir **0,46 → 0,32**,
   sınır **0,38 → 0,26**, hover altını **0,09 → 0,07**.
4. Sis `GLOBAL_TERRAIN_FOG_STRENGTH = 0.14` kalsın; Faz 3'ten sonra genel görünümde
   de uygulanacağı için gri perde yaparsa `* smoothstep(0.25, 0.85, u3D)` ile çarp.
5. Bloom/DOF/vignette **yok**.

**Kabul:** kara piksellerinin **<%3'ü** 22/255'in altında; genel görünüm ortalama
parlaklığı **95–115**; ekran görüntüsü kaynak boyamanın tonuyla gözle eşleşiyor.

### Faz 5 — Doğrulama (P0)

`scripts/measure-map-tone.mjs`'i genişlet veya yeni `scripts/verify-map-color.mjs` ekle:

1. Kaynak boyamayı, render edilen haritanın ekran kutusuna aynı ölçekle indir.
2. Yalnızca kara piksellerinde **ΔE ortalaması ≤ 10, p90 ≤ 18**, ortalama ton farkı ≤ 6°.
3. Üç dağ penceresinde yüksek-geçiren enerji: genel görünüm **≥ 0,85 × kaynak**;
   bölge görünümü **≥ 1,15 × genel**.
4. Karanlık kırpılması: kara piksellerinin **<%3'ü** luma < 22.
5. Eşik ihlalinde **çıkış kodu 1**.
6. `scripts/verify-map-visual.mjs` sonuna bağla; `npm run verify:map` bunu da çalıştırsın.

---

## 5. Bütçe tablosu

| Parametre | Şimdi | Hedef |
|---|---|---|
| Albedo kaynağı | 3 sabit palete derecelendirilmiş | **orijinal boyama (passthrough)** |
| Hillshade | düzleştirilmiş | **korunur** |
| Albedo ΔE (ort.) | 24,8 | **≤ 8** |
| `RELIEF_MAX` | 0,44 | **0,60** |
| `HEIGHT_GAMMA` | 2,0 | **1,75** |
| Normal adımı | 4 texel | **3 texel** |
| `litRelief` | 0,70–1,00 | **0,62–1,00** |
| Genel görünüm `u3D` | **0** | **0,22** |
| `terrainToneContrast` | 1,2 | **1,05** |
| `neighborBrightness` | 0,65 | **0,82** |
| Kıyı çizgisi opaklığı | 0,55 | **0,38** |

---

## 6. Kabul kriterleri

1. `npx tsc --noEmit` 0 hata; `npm test` yeşil; `npm run build` geçiyor.
2. `npm run verify:map` yeşil **ve** yeni renk/rölyef kontrolleri de yeşil.
3. Genel görünüm ekran görüntüsü: zeytin/altın/bakır/buz mavisi paleti geri geldi;
   sıradağlar kabartma olarak okunuyor; harita "düz boya" değil.
4. Bölge görünümü: turuncu-siyah yanma yok; gölgelerde doku kaybolmuyor.
5. Sakinlik sınırı: render σ ≤ 50; genel görünüm detayı 14–16; kara piksellerinin
   <%3'ü 22/255 altında. Sınır aşılırsa önce `litRelief`/`normalStep` geri çekilir,
   `RELIEF_MAX` değil.
6. Güney kıyısı etek probu hâlâ yeşil (önceki düzeltme bozulmadı).
7. Dinamikler aynı: tween 1,1 s, bölge eğimi 42°, hover tint, pin konumları,
   `frameloop="demand"`, DPR 1,5.
8. Ekran görüntüleri `docs/3d-relief/` altına yazıldı ve **gözle** kontrol edildi.

---

## 7. Yasaklar

- ❌ Sabit paletle renk derecelendirmesi (`gradeMutedCartographicColor`) geri getirmek.
- ❌ Hillshade'i albedo'dan silmek veya albedo'yu bulanıklaştırmak.
- ❌ Doygunluğu düşürmek ("sade" renk demek değil).
- ❌ `RELIEF_MAX`'ı 0,55'in altına indirmek.
- ❌ `normalStep`'i 2 texel'e, `litRelief` alt sınırını 0,60'ın altına çekmek
  (göz yorgunluğu geri gelir).
- ❌ Genel görünümde `u3D`'yi 0'da bırakmak.
- ❌ Deniz düzlemini yükseltmek (kıyıyı sular altında bırakır).
- ❌ Kamera tween'ine, zoom sınırlarına, pin/hover mantığına dokunmak.
- ❌ Bloom/DOF/vignette eklemek.
- ❌ "Testler yeşil" diye görsel kabulü geçmiş saymak.

---

## 8. Komutlar

```bash
npx tsc --noEmit
npm test
npm run build
npm run geo:heightmap        # albedo + yükseklik + bölge katmanı yeniden üretir
npm run verify:map           # tarayıcı + ekran görüntüsü + etek probu
node scripts/verify-albedo-fidelity.mjs   # Faz 1'de eklenecek
```

Her fazdan sonra `docs/3d-relief/sonra-01-overview.png` ve
`sonra-02-south-focus.png` dosyalarını aç. Sayılar yeşil ama görüntü bozuksa faz bitmemiştir.
