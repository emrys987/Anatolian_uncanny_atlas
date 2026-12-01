# CODEX GÖREV TALİMATI — Haritanın Zoom ile 2D'den 3D'ye Kusursuz Geçişi

> Bu belge tek başına yeterli bir brief'tir. Baştan sona oku. Kod yazmaya başlamadan önce
> **Faz 0**'ı uygula ve bulgularını `RELIEF-REPORT.md` dosyasına yaz. Sonra fazları sırayla
> uygula. Her fazın sonunda `npx tsc --noEmit`, `npm test` ve `npm run build` yeşil olmalı.
> Bir şey belirsizse bu belgedeki kararı uygula; yeni bir mimari icat etme.

---

## 0. Tek cümlelik hedef

Harita, tepeden bakıldığında **Map of Runeterra** gibi sakin, yumuşak, boyanmış bir
kartografya gibi görünsün; kullanıcı bir bölgeye yaklaştığında aynı yüzey **kesintisiz
biçimde gerçek bir rölyef dioramasına** dönüşsün — hiçbir şey zıplamadan, şişmeden,
sınırlar yüzeyden kopmadan ve 60 fps'te.

Mevcut dal (`codex/zoom-terrain-relief`) bunun tam tersini yapıyor: harita her yakınlaşmada
şişiyor, arazi "kırık cam" gibi görünüyor, sınır çizgileri havada uçuyor ve kamera geçişi
zikzak çiziyor. Bu brief, o davranışı **sıfırdan doğru mimariyle** değiştirmek için yazıldı.

---

## 1. Ortam ve kapsam

- Proje: `/Users/tuna/Documents/anatolian_tales` (React 19 + TypeScript + Vite + R3F/three 0.187).
- Dal: `codex/zoom-terrain-relief`; worktree: `/private/tmp/anatolian-tales-zoom`.
- Dokunulacak alan: `src/map/**`, `src/components/AtlasMap.tsx`, `src/components/AtlasMap`'e bağlı
  kamera/layer kodu, `scripts/build-heightmap.mjs`, `scripts/heightmap-core.mjs`,
  `scripts/srtm-dem.mjs`, `public/terrain/**`, ilgili testler.
- **Dokunulmayacak alan:** folklor verisi (`src/data/folkloreData.ts`,
  `src/data/activeFolkloreData.ts`), grimoire, ses, intro/title ekranı, bölge sınırlarının
  coğrafi kaynağı (`src/data/geo/*.json`), erişilebilirlik davranışları.
- Referans görselleri: `docs/3d-relief/referans-01-overview.png` ve
  `docs/3d-relief/referans-02-close.png`. Mevcut bozuk hâlin kanıtı:
  `docs/3d-relief/mevcut-01-overview.png`, `mevcut-02-bolge.png`, `mevcut-03-yakin.png`.
  (Codex görsel okuyamıyorsa bu dosyalar insan doğrulaması içindir; aşağıdaki tarif esastır.)

---

## 2. Referans: Map of Runeterra neyi doğru yapıyor?

Referans **3D değil**; yüksek çözünürlüklü, elle boyanmış bir harita. Ama "kusursuz" hissi
şu altı şeyden geliyor:

1. **Tek ve tutarlı ışık.** Tüm kıta aynı yumuşak ışıkla boyanmış. Sert gölge, siyah
   üçgen, parlama yok. En karanlık kara tonu bile neredeyse siyah değil.
2. **Alçak ve yumuşak rölyef.** Dağlar "duvar" değil; geniş tabanlı, yuvarlak sırtlar.
   Yükseklik, harita genişliğinin çok küçük bir yüzdesi.
3. **Atmosfer.** Deniz koyu petrol yeşili; kıyıda açık turkuaz bir self (shallow-water)
   halkası; üstte yavaşça sürüklenen sis. Kara, sis ve deniz birbirine yumuşak geçer.
4. **Sıcak, düşük kontrastlı palet.** Adaçayı yeşili, yanık sienna, kayrak grisi, altın
   vurgular. Doygunluk düşük; parlak turkuaz/ateş turuncusu yok.
5. **Zoom hissi.** Tekerlek imlecin altındaki noktayı sabitler; hedef yumuşak bir eğriyle
   kayar; hiçbir şey "snap" etmez, kamera sallanmaz, pinler kaymaz. Yaklaştıkça aynı
   boyanın daha fazla detayı açılır.
6. **Pinler.** Koyu obsidyen madalyonlar + altın mühürler; ekran boyutu sabit; haritanın
   üstünde süzülür ama zeminle ilişkisi nettir (yumuşak gölge/halo).

### Bizim farkımız

Runeterra düz bir tablo. Biz aynı estetiği **gerçek rölyefle** istiyoruz. Bunun tek doğru
yolu şudur:

> **Geometri sabittir. "3D'ye geçiş" bir geometri animasyonu değil, bir kamera + ışık
> olayıdır.**

Tepeden bakan kamera gerçek bir rölyefi zaten düz görür. Kullanıcı yaklaşıp kamera 30°
eğildiğinde dağlar ortaya çıkar. Yani:

- Genel görünüm: kamera tam tepeden (`tilt = 0°`), ışık düz/ambient ağırlıklı → boyanmış harita.
- Bölge odaklı: kamera `tilt ≈ 28–30°`, ana ışık devreye girer → diorama.
- Aradaki geçiş: sadece `tilt` ve `u3D` (ışık kontrastı) uniform'u. **Arazi z'si asla
  kare başına değişmez.** Böylece sınırlar, pinler, sis ve arazi birbirinden asla kopmaz.

Mevcut koddaki en büyük hata tam da budur: `reliefScale` kamera mesafesine bağlı olarak
her karede değişiyor ve tüm katmanlar bu değişkeni kovalamak zorunda kalıyor.

---

## 3. Mevcut durumun ölçülmüş teşhisi (bunları tekrar keşfetmeye çalışma, doğrula ve düzelt)

Aşağıdaki sayılar bu dalda ölçüldü. Kod referansları mevcut hâle aittir.

### 3.1 Kamera / geçiş (zikzak ve "oturmayan" his)

| # | Bulgu | Kanıt / konum |
|---|-------|----------------|
| K1 | **Kamera iki kez sahipleniliyor.** `drei`'nin `MapControls`'u `useFrame(() => controls.update(), -1)` ile her karede çalışıyor; `FocusRig` ayrıca kendi `useFrame`'inde `camera.position.set(...)`, `camera.lookAt(...)` ve `controls.current.update()` yapıyor. Damping açıkken OrbitControls, `spherical` durumundan kamera konumunu yeniden yazar → manuel yazımla çatışır. | `src/components/AtlasMap.tsx:297-334`; `node_modules/@react-three/drei/core/MapControls.js` |
| K2 | **`minDistance = 9`, ama bölge fit mesafeleri 6.67–8.88.** `güneydoğu-anadolu` 6.67, `akdeniz` 7.86, `marmara-trakya` 8.02, `ege` 8.88 (16:9). Kontrol her karede 9'a clamp eder, tween 6.67'ye çeker → kamera iki değer arasında salınır. | Ölçüm: `fitRegionBounds(...)`; `AtlasMap.tsx:336` |
| K3 | **Kapalı çevrim yükseklik.** `reliefScale = f(kamera mesafesi)`; `target.z = heightAtGeo(target) * reliefScale`; `distance = |camera - target|` → reliefScale değişir → target.z değişir → distance değişir. Hedef her karede yeniden hesaplandığı için harita zoom sırasında nefes alıyor gibi inip kalkıyor. | `AtlasMap.tsx:307, 313, 323-330` |
| K4 | **Geçiş eğrisi asimetrik.** 1.5 s + `1-(1-t)^3` (cubic-out) + damping → hızlı fırlayıp sonra sürünme; başlangıç ve bitiş yumuşak değil. | `AtlasMap.tsx:302-303`; `CAMERA_TRANSITION_SECONDS = 1.5` |
| K5 | **`enablePan` bölgeye girince kapanıyor, `enableZoom` açılıyor.** Jest ortasında kontrol bayrağı değişimi pointer durumunu düşürebilir. | `AtlasMap.tsx:336` |

### 3.2 Arazi shader'ı ve ışık (kırık cam görünümü)

| # | Bulgu | Kanıt / konum |
|---|-------|----------------|
| T1 | **Vertex normali ölü kod.** `transformedNormal` `#include <begin_vertex>` içinde atanıyor; ama three'nin fiziksel vertex shader'ında `#include <normal_vertex>` (yani `vNormal = normalize(transformedNormal)`) **`begin_vertex`'ten önce** çalışır. Dolayısıyla bu atama `vNormal`'e hiç ulaşmaz. Tüm arazi düzlemin normaliyle (0,0,1) aydınlanır. | `src/map/TerrainFromTextures.tsx:82-83`; three `meshphysical_vert.glsl` sırası: `defaultnormal_vertex → normal_vertex → begin_vertex` |
| T2 | **Işık normal haritasından geliyor.** `turkey-normal.png` (Sobel, `strength = 2.8`) + `normalScale = 1.35` → 8-bit yükseklikten türetilmiş, çok yüksek frekanslı, düz taban normalin üstüne binen yapay kabartma. Gerçek rölyef gölgesi yok; sadece gürültü var. | `TerrainFromTextures.tsx:199-216`; `scripts/build-heightmap.mjs` `makeNormalMap` |
| T3 | **Çift gölgeleme.** `turkey-color.png` zaten yoğun baked hillshade içeren bir rölyef haritası. Üstüne 3D ışık + normal map binince aynı dağ üç kez gölgeleniyor. | `public/terrain/turkey-color.png` |
| T4 | **Biome tint tam opak.** `mix(vec3(1.0), biomeTint.rgb, biomeTint.a)` ve alpha=255 → bölge renkleri boyanmış sanatı ezip düz renk lekeleri oluşturuyor. | `TerrainFromTextures.tsx` fragment `map_fragment` bloğu |
| T5 | **Global fog rengi griye boğuyor.** `uGlobalFogStrength = 0.38`, renk `#899191` → kontrast ve palet ölüyor. | `mapAmbience.ts` `GLOBAL_TERRAIN_FOG_STRENGTH` |
| T6 | **Normal, 1 texel'lik merkezi farkla hesaplanıyor** (0.008 dünya birimi), mesh kenarı 0.035 → vertex başına ölçek uyuşmazlığı; aliasing/parıltı. | `TerrainFromTextures.tsx:75-81` |

### 3.3 Yükseklik ve katman uyumsuzluğu (havada uçan sınırlar)

| # | Bulgu | Kanıt / konum |
|---|-------|----------------|
| H1 | **CPU sampler coast fade'i bilmiyor.** GPU'da yükseklik `rawHeight * coastFade`; CPU'da (`createTerrainHeightSampler`) fade yok. Kıyıya 6 px kala arazi 0'a inerken çizgiler/pinler/glow tam yükseklikte kalır. Ölçüm: 47.921 kara pikselinde maksimum **0.550**, ortalama **0.051** dünya birimi sapma (maksimum rölyef 2.296 iken). | `src/map/terrain-sampler.ts:50-65`; `TerrainFromTextures.tsx:69`; `Map.tsx` overlay'ler |
| H2 | **Coast fade mesh tarafından örneklenemiyor.** Fade 6 heightmap px = 0.048 dünya birimi; mesh kenarı 0.035 → geçişte ~1.4 vertex var. Kıyı boyunca tüm ülke 0 yüksekliğinde düz bir halka + basamak oluşuyor. | `coast-distance.ts:10-16`; `buildTurkeyGeometry.ts:24` |
| H3 | **Mesh yükseklik alanını 4.4× eksik örnekliyor.** 2048 px / 16.444 = 124.6 texel/dünya birimi; vertex aralığı 0.035 → 4.4 texel. 8-bit yükseklik (5200 m / 255 = 20.4 m/adım) + lineer filtre + düzensiz tessellation → teras/moiré. | `buildTurkeyGeometry.ts:24, 88` |
| H4 | **Sınır çizgileri seyrek örneklenmiş.** `simplifiedRing(..., 0.015625)` ile kısaltılan poligonun her vertex'ine z veriliyor; iki vertex arası düz çizgi, arazi tümseğinin içinden/altından geçiyor → kesikli, havada asılı çizgiler. | `buildTurkeyGeometry.ts:202-261` |
| H5 | **Region glow polygonları araziden 8× kaba.** 0.28 kenar uzunluğuyla tessellate edilip +0.065 yukarı itiliyor; tepe/vadi arasında yüzüyor, büyük yarı saydam üçgenler oluşuyor. | `buildTurkeyGeometry.ts:215-251` |
| H6 | **Intro reveal sadece araziyi ölçekliyor.** 2.6 s boyunca `uScale` 0→1, ama çizgiler/pinler tam yükseklikte → intro sırasında her şey havada. | `AtlasMap.tsx` `revealProgress`, `TerrainFromTextures.tsx` `uScale` |

### 3.4 Sis / bulut düzlemleri (haritayı kesen düzlemler)

| # | Bulgu | Kanıt / konum |
|---|-------|----------------|
| F1 | **Sis düzlemi araziyi kesiyor.** 80×60 düzlem `z = 0.015`; arazi 0–2.3 arasında. Düzlem, arazi yüzeyini kestiği yerde düz kenarlı, bloklu sis adaları üretiyor. `depthTest: true`, `depthWrite: false`. | `AtlasMap.tsx:150-224`, `LAND_BORDER_FOG_LAYER_Z = 0.015` |
| F2 | **Bulut gölgesi düzlemi zirveleri kesiyor.** `z = 1.08`, zirveler 2.3 → haritanın üstünde büyük koyu lekeler. | `AtlasMap.tsx` `createCloudShadowMaterial`, `<mesh position={[0,0,1.08]}>` |
| F3 | **Coast maskesi dikeyde aynalanıyor.** `createCoastDistanceTexture` `flipY = true`; sis/su shader'ı ayrıca `coastUv.y = 1.0 - coastUv.y` yapıyor → çift flip. Ölçüm: Antalya (36.90N) örneği 41.01N'e, Samsun (41.30N) 36.61N'e düşüyor. Yani kıyı sisi yanlış kıyıda. | `coast-distance.ts:createCoastDistanceTexture`; `AtlasMap.tsx` fog + water fragment |

### 3.5 Ölçek ve doku

| # | Bulgu | Ölçüm |
|---|-------|-------|
| S1 | Harita düzlemi | **16.444 × 6.937** dünya birimi |
| S2 | Rölyef | `MIN 2.0 × 0.82 = 1.64` → `MAX 2.8 × 0.82 = 2.296` dünya birimi = genişliğin **%10–14'ü**. Gerçek Türkiye oranı ~%0.32. Yaklaşık 30–45× abartı; 30° eğimde "dağ duvarı". |
| S3 | Mesh | **138.333 vertex / 46.111 üçgen**, düzensiz `TessellateModifier` çıktısı (sliver üçgenler). |
| S4 | Renk dokusu | **2048 × 864**. Bölge zoom'unda ekranın ~2 dünya birimi = ~250 texel → bulanık/bulaşmış. |
| S5 | Yükseklik dokusu | **8-bit**, 20.4 m/adım. |
| S6 | Performans | Bu makinede headless 1440×900'de 60 fps ölçüldü; yani darboğaz GPU değil. Yine de mimari hafifletilmeli: pin başına bir `useFrame` + drei `Html` DOM yazımı, kare başına çift `controls.update()`, her karede `heightAtGeo` + `toGeo`, iki tam ekran prosedürel noise quad'ı, `frameloop="always"`. |

---

## 4. Zorunlu mimari kararlar (bunları tartışmaya açma)

### 4.1 Tek yükseklik fonksiyonu — tek doğruluk kaynağı

Yükseklik **tek yerde** tanımlanır ve **hem GPU hem CPU aynı formülü** kullanır:

```
raw   = decodeHeight(heightTexture, uv)         // 0..1, 16-bit
h     = pow(clamp(raw, 0, 1), HEIGHT_GAMMA)     // HEIGHT_GAMMA = 1.6
z     = h * RELIEF_MAX                          // RELIEF_MAX = 0.62 dünya birimi
```

- `coast fade` **kaldırılır**. Kıyıda yükseklik 0'a zorlanmaz; kıyı bir **etek (skirt)**
  ile denizin altına iner. Böylece CPU/GPU farkı doğal olarak sıfır olur.
- `getRegionalReliefScale` / Ağrı Dağı özel hack'i **silinir** (doğal SRTM zaten zirveyi verir).
- CPU tarafında aynı fonksiyon `heightAtGeo(lat, lng)` olarak yazılır; overlay'ler, pinler,
  kamera hedefi ve debug çizimi **sadece bunu** kullanır.
- Test: 10.000 rastgele kara noktasında `|cpu - gpu| < 1e-3`.

### 4.2 Geometri sabit, 3D kamera + ışıkla açılır

- `reliefScale` diye bir kare-başı değişken **olmayacak**. Ne arazi z'si, ne overlay
  gruplarının z ölçeği, ne pin yüksekliği kameraya bağlı olacak.
- Kameraya bağlı tek şey: `tilt` (0 → 30°) ve `u3D` (ışık kontrastı 0 → 1).
- Genel görünümde `tilt = 0` olduğu için rölyef zaten görünmez; ekstra "flatten" gerekmez.
- Bölge odaklı görünümde `tilt = 30°`, `u3D = 1`.

### 4.3 Mesh: düzenli grid + etek

- `TessellateModifier` **kaldırılır**. Ülke bbox'ı üzerinde **düzenli grid** kur:
  hedef kenar **≤ 0.025 dünya birimi** (~658 × 278 ≈ 183k vertex). Vertex'ler ülke
  poligonunun dışındaysa ya maskeyle atılır ya da fragment'te `discard` edilir.
- Kıyı kenarına **etek**: dış kenardan `z = -0.45`'e inen dikey/konik şerit. Deniz düzlemi
  `z = -0.30` olduğu için etek suyun altında kalır; kâğıt inceliğinde kenar görünmez.
- Düzensiz/sliver üçgen yok; tüm üçgenler benzer boyutta.
- Normaller vertex başına, **geniş bir stencil** (2–4 texel) ile hesaplanır; `vNormal`
  gerçekten kullanılır. İstersen fragment'te `dFdx/dFdy(worldPos)` ile türev tabanlı normal
  kullan — ama tek bir yöntem seç, ikisini birden kullanma.

> **Kritik:** `MeshStandardMaterial` + `onBeforeCompile` ile string patchlemek yerine
> **kendi `ShaderMaterial`'ın** yaz. three'nin `normal_vertex`/`begin_vertex` sırasına
> bağımlı kalmak bu hatayı tekrar üretir. Kendi shader'ında `vViewNormal`'ı doğrudan sen
> yazarsın.

### 4.4 Sınırlar, bölgeler, nehirler: yüzeye gömülü, shader tabanlı

`Line2` / tessellate edilmiş polygon overlay'leri **kaldırılır**. Haritadaki tüm çizgiler
arazinin fragment shader'ında, doku tabanlı çizilir:

- **Kıyı çizgisi:** signed coast distance (SDF) alanından `abs(sd) < width` iso-çizgisi.
  Altın `#c9b483`, `fwidth` ile AA, yumuşak dış glow.
- **Bölge sınırları:** build zamanında 2048×864 RGBA bir "region layer" dokusuna
  rasterize edilir (R = bölge index 1–7, G = sınır maskesi, B = nehir maskesi, A = kara).
  Shader bu dokuyu örnekler; çizgi genişliği dünya biriminde sabittir, zoom'da kalınlaşmaz.
- **Bölge vurgusu (hover/aktif):** aynı bölge dokusundan okunan bölge index'i ile
  `uActiveRegion`, `uHoverRegion` uniform'ları; yüzeye yayılan yumuşak altın tint + iç
  kenar gradyanı. **Hiç geometri yok.**
- **Nehirler:** aynı dokunun B kanalı (build'de rasterize). Alternatif: çizgi olarak
  kalacaksa en az 4× yoğun alt bölünmüş ve tam yüzey z'siyle yerleştirilmiş olmalı.

Bu tek karar; z-fighting, havada uçan çizgi, drawRange, LineMaterial resolution, per-frame
geometry güncellemesi ve bölge polygon tessellation maliyetinin **tamamını** ortadan kaldırır.

### 4.5 Kamera: tek sahip, tek yazım

`FocusRig` yeniden yazılır; şu protokol zorunlu:

- Tek bir `CameraRig` vardır. Kamera konumunu **sadece o** yazar.
- Üçüncü şahıs kontrol (pan/zoom) için `MapControls` kalabilir, ama:
  - programatik tween sırasında `controls.enabled = false` **ve** `controls.enableDamping = false`;
  - tween bitince `controls.target.copy(target); controls.update();` bir kez; sonra
    `enableDamping = true`, `enabled = true`;
  - **`useFrame` içinde `controls.update()` çağırma** (drei zaten `-1` önceliğinde çağırıyor).
- Tween durumu: `{ fromTarget, toTarget, fromDistance, toDistance, fromTilt, toTilt, elapsed }`.
  - Süre **1100 ms**, eğri **easeInOutCubic** (simetrik).
  - `distance` **log uzayında** interpolate edilir (`exp(lerp(log(a), log(b), t))`), bu daha
    doğal bir zoom hissi verir.
  - `target` XY düzleminde lineer, `target.z` **tween başında bir kez** hesaplanır ve sabittir.
- Kamera konumu:
  ```
  camera.position = target + (0, -distance * sin(tilt), distance * cos(tilt))
  camera.lookAt(target)
  ```
  Bearing her zaman 0 (kuzey yukarı). Rotasyon yok.
- `minDistance` **kaldırılır** veya tüm bölge fit'lerinin en küçüğünden (≈6.3) küçük seçilir.
  Hedef mesafe her zaman `>= minDistance` olacak şekilde klamplanır; tween hedefi ile
  kontrol limiti asla çelişmez.
- **Zoom-to-cursor:** tekerlek olayında imlecin altındaki dünya noktası `p` hesaplanır;
  `newDistance = clamp(distance * exp(deltaY * k))`;
  `target += (p - target) * (1 - newDistance / distance)`. Böylece imlecin altındaki nokta
  sabit kalır (Runeterra hissi).
- `target` harita sınırları + %8 padding içinde klamplanır.
- Genel görünüm: `tilt = 0`, `distance = overview` (fitting + %8).
- Bölge: `tilt = 30°`, `distance = fitRegionBounds(...) * 1.14`, `target = centroid`.
- Kayıt (pin): `tilt = 30°`, `distance = max(6.0, bölgeFit * 0.62)`, `target = pin`.
- `prefers-reduced-motion`: tween yok, anında uygula.
- **Kamera hedefi ile yükseklik arasında kapalı çevrim yok.** `target.z = heightAtGeo(target)`
  sadece tween başında.
- Pan her durumda açık (bölge içinde de); zoom her durumda açık.

### 4.6 Deniz, sis, bulut: araziyi kesmeyen katmanlar

- Deniz: tek düzlem `z = -0.30`. Kıyı SDF'inden gelen **shallow-water shelf** halkası
  (açık petrol yeşili), batimetri çizgileri, çok yavaş sürüklenen sis. `depthTest: true`.
- Sis/bulut: **arazinin en yüksek noktasının üstünde** (`z > RELIEF_MAX + 0.3`) ve
  `depthTest: false`, `depthWrite: false`; ya da doğrudan deniz shader'ının içinde /
  screen-space quad olarak. Hiçbir düzlem arazi yüzeyini kesmeyecek.
- Coast maskesi için **tek bir UV konvansiyonu** seç ve her yerde aynısını kullan.
  `flipY` ile shader'daki `1.0 - uv.y` aynı anda kullanılmayacak. (Mevcut çift flip hatası.)
- Sis yoğunluğu `u3D` ile artar; genel görünümde neredeyse yok, bölgede belirgin.

### 4.7 Pin / crest katmanı

- Pinler HTML kalabilir (tooltip, erişilebilirlik, odak yönetimi korunacak) ama:
  - Her pin için ayrı `useFrame` **olmayacak**. Tek bir `PinLayer` bileşeni, tek `useFrame`
    içinde tüm pinlerin dünya konumunu ekrana projekte eder ve `ref` ile `transform` yazar.
  - Konumlar statiktir (geometri sabit olduğu için); sadece kamera değişince güncellenir.
  - Ekran boyutu sabit; `scale` ile zoom'a göre küçülüp büyümez.
  - Pin, arazi yüksekliğinin altında kalıyorsa (tepe arkasında) hafifçe soluklaşır veya gizlenir.
- `map-crest` ve `record-pin` stilleri korunur; sadece konumlama katmanı değişir.

### 4.8 Sanat yönetimi (bu olmadan teknik düzeltme yeterli olmaz)

- **Albedo düz olmalı.** `turkey-color.png`'deki baked hillshade, build sırasında yumuşak
  bir low-pass ile bastırılır (luminance'ı blur'a böl / `albedo = color / (blur + eps)`),
  doygunluk `%20–30` düşürülür, palet referansa çekilir: adaçayı `#7d8a6a`, yanık sienna
  `#a97a52`, kayrak `#6f7472`, altın `#c9b483`. Deniz `#0b1a1d → #16292b`.
- Kıyıdaki turkuaz/cyan artefaktları maskeyle temizlenir.
- Renk dokusu **en az 4096×1728** (tercihen 8192×3456) üretilir; `anisotropy = max`.
- Işık: tek ana yön (`key`), tek dolgu (`fill`), güçlü ambient. `NdotL` alt sınırı ~0.45;
  hiçbir fragment albedonun %45'inden koyu olmaz. Spekülar yok, metalness yok.
- `u3D = smoothstep(0°, 30°, tilt)`: genel görünümde düz/ambient, bölgede kontrastlı.
- Yükseklik gamma'sı **1.6**: ovalar düz kalır, sadece dağlar yükselir. Mevcut `0.72`
  tüm ülkeyi şişiriyor.
- `RELIEF_MAX = 0.62` dünya birimi (genişliğin ~%3.8'i). Üst sınır `0.04 * plane.width`.

### 4.9 Performans bütçesi

- `frameloop="demand"`; `invalidate()` sadece kontrol değişimi, tween kareleri ve hover
  geçişlerinde.
- Harita için **≤ 8 draw call**: arazi (1), deniz (1), sis (0–1), debug (0). Pinler DOM.
- Arazi vertex sayısı **≤ 250.000**.
- `useFrame` içinde allocation yok (`new THREE.Vector3()` yok), `setState` yok.
- `heightAtGeo` kare başına çağrılmaz; sadece tween başında ve pin yerleşiminde.
- Tam ekran prosedürel noise en fazla 2 oktav; mümkünse düşük çözünürlüklü noise dokusu.
- `dpr` üst sınırı 1.5; 1 saniye boyunca kare süresi > 20 ms ise otomatik 1.0'a düş.

---

## 5. Uygulama planı (fazlar)

Her faz ayrı commit. Commit mesajı: `terrain: ...`. Her faz sonunda build + test yeşil.

### Faz 0 — Keşif ve ölçüm (kod değişikliği yok)
1. Yukarıdaki dosyaları oku.
2. `npm run dev` ile aç; genel görünüm, bölge geçişi ve yakın zoom'u gözle.
3. `docs/3d-relief/mevcut-*.png` ile karşılaştır.
4. Bulguları ve ölçümleri `RELIEF-REPORT.md`'ye yaz (kısa, madde madde).
5. `npx tsc --noEmit && npm test` ile başlangıç durumunu kaydet.

### Faz 1 — Kamera rig'i (en yüksek öncelik)
- `FocusRig`'i yeni `CameraRig` ile değiştir (madde 4.5).
- `reliefScale`'i tüm koddan çıkar.
- `minDistance` çelişkisini gider.
- Tween'i simetrik easeInOutCubic + log-distance yap.
- Hedef z'sini tween başında sabitle.
- `enablePan`/`enableZoom`'u sabitle.
- Test: `camera-rig.test.ts` — monotonluk, limit, NaN, son değer.

### Faz 2 — Tek yükseklik, sabit rölyef, doğru normaller
- Yeni `src/map/terrain-height.ts`: tek `heightAtUv`, `heightAtGeo`, `RELIEF_MAX`,
  `HEIGHT_GAMMA`, 16-bit decode.
- CPU sampler'ı buna bağla; coast fade'i kaldır.
- `MeshStandardMaterial` + `onBeforeCompile`'ı bırak; kendi `ShaderMaterial`'ını yaz.
- Vertex normalini doğru hesapla; normal map'i kaldır (veya sadece çok yakın zoom'da
  `u3D` ile çok düşük güçte kullan).
- `reliefScale`, `getRegionalReliefScale`, Ağrı hack'i sil.
- Test: CPU/GPU parity; `reliefScale` referansı kalmadığına dair grep testi.

### Faz 3 — Mesh, etek, doku çözünürlüğü
- Düzenli grid + etek; `TessellateModifier`'ı kaldır.
- Yükseklik 16-bit (packed RG16 veya R32F); renk ≥4096.
- Albedo düzleştirme/regrade build adımı.
- Test: vertex sayısı, düzenli topoloji, etek kapanışı.

### Faz 4 — Shader katmanları
- Coast SDF'ten kıyı çizgisi + shelf.
- Region layer dokusu (build'de rasterize) → sınır, hover/aktif tint, nehir.
- `Line2`, `createRegionBoundaryPaths`, `createRegionGlowGeometries`,
  `createTurkeyBorderGeometries` kullanımlarını kaldır.
- Test: çizgi/z-fighting geometrisi kalmadığına dair yapısal test.

### Faz 5 — Deniz / sis / bulut
- Deniz `z = -0.30`; shelf + batimetri + sis.
- Sis/bulut araziyi kesmeyecek şekilde taşınacak; çift flip düzeltilecek.
- Test: sis z > `RELIEF_MAX + 0.3`; UV konvansiyonu tek.

### Faz 6 — Pin/crest katmanı + performans
- Tek `PinLayer` + tek `useFrame`; `frameloop="demand"`.
- Debug overlay (`?debug=terrain`): fps, draw call, tilt, distance, `|cpu-gpu|` maks.
- Test: pin z = yüzey z; draw call bütçesi.

### Faz 7 — Cila + rapor
- Palet/ışık/fog son ayar; reduced-motion; klavye/aria kontrolü.
- `RELIEF-REPORT.md` güncelle: önce/sonra sayıları, ekran görüntüsü durumları,
  test çıktısı.

---

## 6. Kabul kriterleri (hepsi sağlanacak)

**Teknik**
1. `npx tsc --noEmit` 0 hata; `npm test` tümü geçiyor; `npm run build` başarılı.
2. `reliefScale`, `MIN_RELIEF_SCALE`, `MAX_RELIEF_SCALE`, `getTerrainReliefScale`
   kodda **hiç geçmiyor** (grep temiz).
3. `useFrame` içinde `controls.update()` yok; programatik tween sırasında damping kapalı.
4. Kamera tween'i: süre 1.0–1.4 s, tek yönlü (overshoot < %0.5), son mesafe hedefe
   `1e-3` içinde, `NaN` yok. Hedef mesafe her zaman `>= minDistance`.
5. CPU/GPU yükseklik farkı 10.000 rastgele kara noktasında `< 1e-3` dünya birimi.
6. Her pin/crest/overlay z'si, aynı noktadaki yüzey z'sinden `1e-3` içinde.
7. Kıyıda "düz halka" yok; etek deniz altına iniyor; hiçbir yerde kâğıt kenarı görünmüyor.
8. Harita katmanlarında `Line2`/tessellate polygon overlay yok; sınırlar shader/doku.
9. Sis/bulut düzlemlerinin hiçbiri `z <= RELIEF_MAX + 0.3` değil (veya screen-space).
10. Harita ≤ 8 draw call; arazi ≤ 250k vertex; `frameloop` boşta `demand`.
11. Maksimum zoom'da renk dokusu ekranda texel başına ≤ 2 px (yani ≥4096 kaynak).
12. `prefers-reduced-motion` altında tween/animasyon süresi 0; hiçbir hareket yok.

**Görsel (insan doğrulaması; sen de ekran görüntüsü al)**
13. Genel görünümde harita **düz, boyanmış, sakin** okunuyor; dağ siluetleri kıyıyı
    delmiyor; siyah üçgen/parlama yok.
14. Bölge görünümünde rölyef okunuyor ama "duvar" değil; en yüksek zirve harita
    genişliğinin ~%3.8'i; hiçbir fragment albedonun %45'inden koyu değil.
15. Zoom sırasında hiçbir öğe diğerine göre kaymıyor ("şişme" yok); sınırlar yüzeyde
    kalıyor; pinler zemine yapışık.
16. Kıyı çizgisi sürekli, yumuşak, altın; kesikli/havada değil. Kıyıda açık su halkası var.
17. Geçiş tek ve akıcı: fırlama yok, geri tepme yok, zikzak yok; 60 fps.
18. Sel/turkuaz artefakt, biome renk bloğu, gri fog perdesi yok.

**İçerik / erişilebilirlik**
19. Folklor verisi, bölge sınırları, grimoire, ses, intro değişmedi.
20. Pinler `button`, `aria-label`, klavye odak sırası, ESC/ok tuşları aynı çalışıyor.
21. Fallback (`AtlasMapFallback`) ve `WebGLErrorBoundary` korunuyor.

---

## 7. Yapma listesi (bunlar bu projede yasak)

- ❌ Arazi z'sini, overlay z ölçeğini veya pin yüksekliğini kamera mesafesine bağlamak.
- ❌ `MeshStandardMaterial.onBeforeCompile` ile `transformedNormal` yamamak.
- ❌ `normalMap` + vertex normallerini aynı anda yüksek güçte kullanmak.
- ❌ `TessellateModifier` ile düzensiz mesh üretmek.
- ❌ `Line2` / `LineGeometry` ile kıyı, bölge sınırı veya nehir çizmek.
- ❌ Araziyi kesen düz sis/bulut düzlemleri.
- ❌ `useFrame` içinde `setState`, `new Vector3`, `heightAtGeo`.
- ❌ Aynı karede hem manuel kamera yazımı hem `controls.update()`.
- ❌ `reliefScale` benzeri kare-başı geometri ölçekleme.
- ❌ Bloom/DOF/vignette post-process eklemek (bu iş için gereksiz ve pahalı).
- ❌ Folklor verisine, bölge GeoJSON'una, grimoire'a dokunmak.
- ❌ Yeni ağır bağımlılık eklemek (postprocessing, leva, vb.).

---

## 8. Doğrulama ve kanıt

Her faz sonunda çalıştır ve çıktıyı rapora ekle:

```bash
npx tsc --noEmit
npm test
npm run build
```

Ek olarak:

```bash
# yasaklı semboller kalmadı mı?
rg -n "reliefScale|MIN_RELIEF_SCALE|MAX_RELIEF_SCALE|getTerrainReliefScale" src
# eski çizgi katmanı kaldı mı?
rg -n "Line2|LineGeometry|createRegionGlowGeometries|createRegionBoundaryPaths" src
```

Görsel doğrulama için 3 durumda ekran görüntüsü al (mümkünse headless Chrome ile
`scripts/screenshot-map.mjs` yaz; değilse `?debug=terrain` overlay'i ile sayıları raporla):

1. Genel görünüm (tilt 0, düz harita)
2. Geçişin ortası (~%50)
3. Bölge odaklı (tilt 30°, rölyef görünür)
4. Maksimum zoom (doku keskinliği)

`?debug=terrain` overlay'i şunları göstersin: fps (p95), draw call, vertex sayısı,
`tilt`, `distance`, `target`, `max |cpu-gpu|`, `RELIEF_MAX`.

---

## 9. Teslim

1. Fazlar tamam, tüm komutlar yeşil.
2. `RELIEF-REPORT.md`: önce/sonra ölçümleri, alınan kararlar, kalan riskler.
3. Kısa bir "ne değişti" özeti (dosya dosya).
4. Ekran görüntüleri `docs/3d-relief/sonra-*.png`.
5. Bana **tek mesajda** şunu söyle: hangi kabul kriterleri sağlandı, hangileri
   sağlanamadı ve neden. Abartma; ölçmediğin şeyi "tamam" deme.

---

## Ek A — Kamera matematiği (referans)

```ts
const tiltRad = tiltDeg * Math.PI / 180;
const cameraPos = new THREE.Vector3(
  target.x,
  target.y - distance * Math.sin(tiltRad),
  target.z + distance * Math.cos(tiltRad),
);
camera.position.copy(cameraPos);
camera.lookAt(target);
// tween sırasında controls.enabled = false, controls.enableDamping = false
// tween sonunda:
controls.target.copy(target);
controls.enableDamping = true;
controls.enabled = true;
controls.update();
```

`fitRegionBounds` mevcut dosyada kalabilir; sadece `distance` üstüne `* 1.14` uygula ve
`max(distance, 6.0)` ile klampla. `minDistance`'ı 6.0 yap (veya kaldır).

## Ek B — Arazi vertex shader iskeleti

```glsl
uniform sampler2D uHeight;
uniform vec2 uHeightTexel;
uniform vec2 uPlaneSize;
uniform float uRelief;
uniform float uGamma;

float heightAt(vec2 uv) {
  float raw = texture2D(uHeight, uv).r;   // 16-bit decode gerekiyorsa burada aç
  return pow(clamp(raw, 0.0, 1.0), uGamma) * uRelief;
}

void main() {
  vec2 uv0 = uv;
  float h0 = heightAt(uv0);
  float hl = heightAt(uv0 - vec2(uHeightTexel.x, 0.0));
  float hr = heightAt(uv0 + vec2(uHeightTexel.x, 0.0));
  float hd = heightAt(uv0 - vec2(0.0, uHeightTexel.y));
  float hu = heightAt(uv0 + vec2(0.0, uHeightTexel.y));

  float slopeX = (hr - hl) / (2.0 * uHeightTexel.x * uPlaneSize.x);
  float slopeY = (hu - hd) / (2.0 * uHeightTexel.y * uPlaneSize.y);

  vec3 pos = position;
  pos.z += h0;

  vec3 n = normalize(vec3(-slopeX, -slopeY, 1.0));
  vViewNormal = normalize(normalMatrix * n);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
```

> Not: `-slopeX, -slopeY` işaretini sahada doğrula; yön yanlışsa ışık ters gelir.
> `vViewNormal`'ı `#include <normal_vertex>`'a bırakma — kendi shader'ında doğrudan yaz.

## Ek C — Bu değişiklikten etkilenecek mevcut testler

Aşağıdaki testler **eski davranışı** kodluyor. Bunları silmek yasak değil; ama her biri için
ya yeni davranışı test eden bir sürüm yaz ya da neden kaldırıldığını commit mesajında
gerekçelendir. Hiçbir testi "geçsin diye" boşaltma.

| Test | Neden etkilenir |
|------|-----------------|
| `tests/terrain-relief.test.ts` | `MIN/MAX_RELIEF_SCALE`, `getTerrainReliefScale`, Ağrı hack'i kalkıyor. Yerine `RELIEF_MAX`, `HEIGHT_GAMMA` ve CPU/GPU parity testi gelmeli. |
| `tests/world-anchors.test.ts` | `getSurfaceAnchorHeight` artık `reliefScale` almıyor; overlay z'si sabit yükseklikten geliyor. |
| `tests/camera-bounds.test.ts` | Kamera rig'i yeniden yazılıyor; `minDistance`/tilt davranışı değişiyor. Yeni tween testleri ekle. |
| `tests/terrain-sampler.test.ts` | `adjustHeightmapForRegionalRelief` ve coast fade kalkıyor. |
| `tests/terrain-surface.test.ts` | `createTexturedTerrainGeometry` (TessellateModifier) yerine düzenli grid geliyor. |
| `tests/terrain-coast-material.test.ts` | `MeshStandardMaterial`/`normalMap` yerine kendi `ShaderMaterial` geliyor. |
| `tests/coast-distance.test.ts` | SDF artık kıyı çizgisi ve shelf için kullanılıyor; flipY konvansiyonu tekilleşiyor. |
| `tests/map-ambience.test.ts` | Sis profilleri ve düzlem z'si değişiyor. |
| `tests/terrain-heightmap.test.ts` | 16-bit çıktı ve albedo düzleştirme build adımı ekleniyor. |

Yeni zorunlu testler:

- `tests/terrain-parity.test.ts` — CPU/GPU yükseklik eşitliği (10k nokta).
- `tests/camera-rig.test.ts` — tween monotonluğu, limitler, NaN, son değer.
- `tests/terrain-shader.test.ts` — `vViewNormal`'ın vertex shader'da gerçekten yazıldığı,
  `normalMap` kullanılmadığı, `reliefScale` referansı olmadığı.
- `tests/map-layers.test.ts` — sis/bulut z'si, overlay z'si = yüzey z'si, draw call bütçesi.

---

## Ek D — Kabul edilebilir "iyi" his (sözel)

- Genel görünümde ekran görüntüsünü alıp yan yana koyduğunda, Runeterra haritasıyla aynı
  "sakinlik"te olmalı: göz nereye bakacağını bilmeli, kontrast yumuşak, deniz nefes alıyor.
- Bölge görünümünde "vay, dağlar çıktı" demelisin; "vay, cam kırıldı" değil.
- Bir bölgeye girip çıkarken kamera tek bir yay çizmeli; hiçbir karede yön değiştirmemeli.
- Zoom yaparken haritanın hiçbir noktası diğerine göre kaymamalı. Pinler çivilenmiş gibi
  durmalı. Sınırlar arazinin üstünde yüzen çizgiler değil, arazinin kendisi olmalı.
- Yakın zoom'da doku keskin, renkler referanstaki gibi yumuşak ve tozlu olmalı; parlak
  turkuaz, ateş turuncusu veya beyaz kar lekesi kalmamalı.
