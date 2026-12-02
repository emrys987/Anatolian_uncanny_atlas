# CODEX-PLAN-04 — BÖLGE DETAY GÖRÜNÜMÜ (RUNETERRA TARZI)

> **Branch:** `feature/region-detail-3d`
> **Taban:** `main` @ `d791a3f` · onaylı harita tag'i: `map-approved-2026-12-02`
> **Tür:** araştırma brief'i + uygulama planı. Kod yazmadan önce tamamını oku.
> **Kural:** Onaylanan genel harita görünümü değişmeyecek. Bu iş yalnızca bölgeye
> tıklandığında açılan **yeni detay katmanını** ekleyecek.

---

## 0. Tek cümle hedef

Bölgeye tıklandığında, mevcut genel haritanın üzerine **yüksek çözünürlüklü, eğik ve
atmosferik bir bölge dioraması** açılsın; hikâyelerin yoğunlaştığı alt bölge kadrajın
merkezinde olsun; pin'ler ve grimoire akışı aynen çalışsın. Referans his:
**League of Legends “Map of Runeterra”** — boyanmış kartografya + gerçek yükseklik
hissi + katmanlı sis/parallax + yumuşak zoom; fotogerçekçi arazi değil.

---

## 1. Onaylı taban ve değişmezler

Bu branch'e geçmeden önce şunlar doğrulandı ve **korunacak**:

- `main` temiz, onaylı harita merge edilmiş: `8998d7c`, sonrasında `d791a3f`.
- `npx tsc --noEmit` temiz.
- `npm test`: **47 dosya / 185 test** yeşil.
- `npm run verify:map` yeşil; genel görünüm ekran görüntüsü
  `docs/3d-relief/sonra-01-overview.png`.
- Albedo kaynak boyamaya sadık: CIEDE2000 ortalama **2.31**; palet derecelendirmesi yok.
- Rölyef: `RELIEF_MAX = 0.60`, `HEIGHT_GAMMA = 1.75`, normal adımı 3 texel,
  `litRelief 0.62–1.00`, genel görünüm `u3D` tabanı `0.22`.
- Genel görünümde `CAMERA_TILT_DEGREES = 42`; bölge odağında aynı mesh yakınlaşıyor.

**Yasak:** `CODEX-PLAN-03-RELIEF-VE-RENK.md`'yi bu branch'e uygulamak; genel haritanın
albedosunu, paletini, kamera tilt'ini, pin davranışını veya sis yoğunluğunu değiştirmek.

**Yeni görünüm yalnızca `activeRegion != null` iken ve yalnızca yeni detay katmanında
devreye girer.** Genel görünüm piksel olarak aynı kalmalı; bunu otomatik diff ile kanıtla.

---

## 2. Şimdiki bölge görünümü neden “aşırı detaylı” değil?

Mevcut bölge odağı, genel haritanın **aynı mesh'ini** yakınlaştırıyor. Doku bütçesi
bölge ölçeğine göre çok düşük:

| Bölge | Albedo kırpımı (2730 px kaynak) | Height kırpımı (1024 px kaynak) | 1440 px ekranda yaklaşık upscale |
|---|---:|---:|---:|
| Marmara ve Trakya | 690×502 | 259×188 | height ~5× |
| Ege | 709×595 | 266×223 | height ~5× |
| Akdeniz | 1095×457 | 411×171 | height ~5× |
| İç Anadolu | 1133×769 | 425×288 | height ~4× |
| Karadeniz | 1551×375 | 582×141 | height ~6× |
| Doğu Anadolu | 973×766 | 365×287 | height ~5× |
| Güneydoğu Anadolu | 910×345 | 341×129 | height ~7× |

Yani bölgeye yaklaştıkça **gerçek yükseklik verisi 4–7 kat büyütülüyor**; albedo da
1.5–3× büyütülüyor. Ekranda “detay” değil, yumuşatılmış boya görünüyor. Yeni katmanın
çözeceği asıl sorun bu.

Hedef doku bütçesi (bölge başına):

- Albedo: **2048 px** genişlik (gerekirse 3072), kaynak boyadan kırpılmış.
- Height: **2048×~1500** (bölge en-boy oranına göre), 16-bit RG paketli.
- Normal: 2048 veya 1024, height'tan türetilmiş.
- AO: 1024, height'tan **offline** pişirilmiş.
- Maske + nehirler: 1024–2048, vektör kaynaklardan rasterize.

---

## 3. Referans araştırması: Runeterra haritası gerçekte ne yapıyor?

Resmî harita: `https://map.leagueoflegends.com/`.
Yapım ekibinin vaka çalışması: `https://airtight.cc/projects/runeterra`.

Vaka çalışmasında açıkça yazanlar:

- **Map image tiling system** — harita tek dev doku değil, karolara bölünmüş.
- **Dynamic height maps** — yükseklik verisi shader'da derinlik/rölyef için kullanılıyor.
- **Custom shaders** — sis, deniz, ışık, parallax etkileri.
- **Interactive audio effects** — bölgeye göre prosedürel/etkileşimli ses.

Bu projede zaten üçünün tohumu var: heightmap, shader, prosedürel ses. Eksik olan
**bölge ölçeğinde yüksek çözünürlük + katmanlı derinlik + sinematik kadraj**.

Araştırma sırasında resmî haritayı aç ve şu üç davranışı not et:

1. Bölgeye tıklayınca kamera nasıl yaklaşıyor; tilt/zoom aynı anda mı, kademeli mi?
2. Sis/deniz/parallax katmanları hangi hızda ve hangi derinlikte hareket ediyor?
3. Pin/POI'ler ne zaman görünüyor; yazılar araziye nasıl oturuyor?

**Uyarı:** Resmî haritanın iç implementasyonunu tahmin etme. Vaka çalışmasındaki üç
teknikten fazlasını iddia etme. Hissi kopyala, kodunu değil.

---

## 4. Tasarım kararları (ADR)

### ADR-1 — Aynı Canvas, ayrı detay katmanı

İkinci bir `<Canvas>` açma. Aynı WebGL context'i içinde `RegionDetailLayer` grubu
render edilecek; geçiş perdesi kapalıyken genel terrain gizlenecek.

- **Neden:** Tarayıcı başına WebGL context limiti, iki context'in bellek/performans
  maliyeti, pin projeksiyonunun ve kamera durumunun ikiye ayrılması.
- **Sonuç:** Tek renderer, tek kamera; detay katmanı kendi geometri/materyalini yönetir.

### ADR-2 — Varlıklar build-time üretilecek, runtime'da DEM parse edilmeyecek

Bölge height/normal/AO/albedo/mask dosyaları `scripts/build-region-detail.mjs` ile
üretilecek; runtime yalnızca doku yükleyecek.

- **Neden:** Deterministik çıktı, düşük CPU, mobilde güvenli bellek, tekrar üretilebilir
  görsel test.
- **Sonuç:** `public/terrain/regions/<id>/...` + `region-detail-manifest.json`.

### ADR-3 — Hibrit görünüm: gerçek DEM geometrisi + boyalı albedo + prosedürel mikro detay

- Makro form: SRTM'den gelen gerçek yükseklik.
- Renk: `assets/turkey-color-source.png`'den bölge kırpımı; **palet derecelendirmesi yok**.
- Mikro detay: shader içinde düşük frekanslı prosedürel gürültü + normal map.
- AO: offline, height'tan.
- **Yeni biyom, yeni yaratık, yeni folklor öğesi uydurulmayacak.** Prosedürel doku
  yalnızca yüzey dokusu; anlatısal içerik değil.

### ADR-4 — Kadraj bölge merkezine değil, hikâye yoğunluğuna

Bölge bbox merkezi yerine `activeFolkloreData` içindeki kayıtların ağırlıklı
yoğunluk merkezi hedeflenecek. Pin'lerin çoğu neredeyse kamera oraya bakacak.

- **Neden:** Kullanıcı “hikâyelerin yoğunlaştığı kısım” dedi; bbox merkezi çoğu bölgede
  boş bozkır/dağ olabilir.
- **Sonuç:** `computeStoryFocus()` saf fonksiyonu + test.

### ADR-5 — Eğik ama sınırlı kamera

- Tilt: **52°** başlangıç; 38–62° arası.
- Yaw: **±12°**; serbest orbit yok.
- Pan: kapalı; hedef bölge sınırı içinde kalır.
- Zoom: tekerlek, imleç merkezli; min/max fit mesafesinin 0.75×–1.6×'i.
- **Neden:** Runeterra hissi eğik perspektiften gelir; serbest uçuş diorama hissini
  bozar ve motion sickness riskini artırır.

### ADR-6 — Geçiş perdesi; genel harita değişmez

Bölgeye tıklanınca 420 ms'lik mürekkep/sis perdesi kapanır; perde kapalıyken genel
terrain gizlenir, detay katmanı hazırlanır, perde açılır. Genel haritanın materyali,
rengi, kamera tilt'i değişmez.

- **Neden:** İki mesh'i aynı anda çapraz soldurmak z-fighting ve iki katman maliyeti
  getirir. Perde hem ucuz hem temaya uygun.
- **Sonuç:** `RegionTransitionVeil` + `detailActive` durumu.

### ADR-7 — Kalite kademeleri ve güvenli geri dönüş

- Yüksek: 2048 dokular, 180k vertex, 30 fps atmosfer, DPR 1.5.
- Orta: 1024–1536 dokular, 100k vertex, statik atmosfer, DPR 1.25.
- Düşük: mevcut bölge odağı (eski davranış) + uyarı yok.
- Varlık yüklenemezse veya shader derlenemezse **mevcut `FocusRig` bölge görünümüne
  sessizce düş**.

### Reddedilen alternatifler

| Alternatif | Neden reddedildi |
|---|---|
| İkinci Canvas | Context limiti, bellek, pin projeksiyonu duplikasyonu |
| Runtime DEM parse / raymarch | Mobilde pahalı, deterministik test zor |
| Cesium/3D Tiles | Bu ölçek için aşırı; mevcut R3F mimarisini terk eder |
| Bölge başına elle boyanmış sanat | Kaynak yok; folklor/biyom uydurma riski |
| Ağır SSAO/DOF/bloom ilk fazda | 60 fps hedefiyle çelişir; ölçmeden eklenmeyecek |
| Palet grading | Onaylı rengi bozar; CIEDE2000 testi zaten var |

---

## 5. Kullanıcı yolculuğu

1. Genel harita açılır; onaylı görünüm aynen.
2. Kullanıcı bir bölge armasına tıklar (mevcut `onSelectRegion`).
3. Perde kapanır; `activeRegion` zaten state'te.
4. Detay katmanı yüklenir (Suspense); en fazla 700 ms içinde görünür.
5. Kamera, hikâye yoğunluk merkezine 52° eğimle bakar; bölge adı ve kayıt sayısı HUD'da.
6. Pin'ler araziye oturur; hover'da medalyon, tıklayınca mevcut grimoire açılır.
7. `ESC`, “Tüm Anadolu'ya Dön” veya tarayıcı geri tuşu → perde + genel harita.
8. Genel haritaya dönüldüğünde kamera, kullanıcının bıraktığı bölge odağına değil,
   **onaylı genel görünüm pozuna** döner (mevcut davranış korunur).

---

## 6. Varlık pipeline'ı

### 6.1 Girdiler

| Girdi | Yol | Not |
|---|---|---|
| Ülke sınırı | `src/data/geo/turkey.geo.json` | Mevcut |
| Bölge sınırları | `src/data/geo/regions.geo.json` | 7 feature |
| Boyanmış renk | `assets/turkey-color-source.png` | 2730×1152, tek doğru palet |
| SRTM kaynağı | `assets/dem/turkey-srtm-source.tif` | **2048 genişlik; bölge detayı için yetersiz** |
| SRTM indirici | `scripts/srtm-dem.mjs` | 1 arc-sec HGT tile mantığı burada |
| Nehirler | `src/map/river-paths.json` | Vektör; yüksek çözünürlükte rasterize |
| Bölge katmanı | `public/terrain/turkey-region-layer.png` | Referans; detayda yeniden üret |

> **Kritik:** Mevcut 2048 px TIF'i 2048 px bölge dokusuna upscale etmek “detay”
> üretmez. Bölge başına SRTM 1 arc-sec tile'larından **yeniden örnekleme** yap.
> `scripts/srtm-dem.mjs` içindeki `groupLandPixelsByTile`, `fetchTile`,
> `sampleHgtAtGeo` fonksiyonlarını yeniden kullan; ham tile'ları
> `assets/dem/.cache/` altında tut (gitignore).

### 6.2 Yeni script: `scripts/build-region-detail.mjs`

Adımlar:

1. Her bölge için GeoJSON bbox'ını **%8 padding** ile genişlet; ülke sınırına clamp et.
2. Bölge bbox'ına düşen SRTM tile'larını indir/önbellekten oku.
3. Bölge için hedef genişlik seç:
   - bbox genişliği < 700 km → **2048**
   - 700–900 km → **2560**
   - > 900 km → **3072**
   - Vertex bütçesini aşarsa 2048'e düş.
4. Yüksekliği bikübik örnekle; **p2–p98** aralığını manifest'e yaz.
5. Görsel relief için `height01 = smoothstep(p2, p98, elevation)`; `HEIGHT_GAMMA = 1.35`
   (genel haritadaki 1.75'ten daha az sıkıştırma; bölge dioraması daha okunur).
6. 16-bit packed RG height PNG üret (mevcut `build-heightmap.mjs` formatıyla uyumlu).
7. Height'tan normal map üret:
   - merkezi fark, 2 texel adım;
   - `normal = normalize(vec3(-dx, -dy, 1))`;
   - RGB = `normal * 0.5 + 0.5`.
8. Height'tan offline AO üret:
   - 8 yön × 24 adım horizon taraması;
   - 1024 çözünürlük; 2 px blur;
   - AO = 1 − ortalama horizon baskısı; `[0.55, 1.0]` aralığına clamp.
9. Albedo:
   - `turkey-color-source.png`'den aynı bbox ile kırp;
   - Lanczos/bikübik büyüt; 1.5× üzeri büyütmede hafif unsharp mask;
   - **hue/saturation derecelendirmesi yok**;
   - kaynak kırpımla CIEDE2000 ortalaması **< 4.0**, p90 **< 8.0** olmalı.
10. Maske:
    - bölge poligonunu 2 px feather ile rasterize et;
    - dışarısı `alpha=0`; shader `discard` edecek.
11. Nehir/kenar çizgileri:
    - `river-paths.json` ve bölge sınırını 2048 px tuvalde 2 px anti-aliased çiz;
    - ayrı `rivers.png` veya maskenin kanalı; yeni nehir uydurma.
12. Manifest + checksum yaz; toplam boyutu ölç.

### 6.3 Çıktılar

```
public/terrain/regions/
  marmara-trakya/
    albedo.webp        (veya .png)
    height.png         (16-bit RG)
    normal.png
    ao.png
    mask.png
    rivers.png         (opsiyonel)
  ege/
  ...
  region-detail-manifest.json
```

### 6.4 Manifest tipi

`src/map/region-detail/region-detail-types.ts`:

```ts
import type { RegionId } from '../../types/folklore';

export interface RegionDetailManifestEntry {
  id: RegionId;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  scene: { width: number; height: number; centerX: number; centerY: number };
  relief: { minMeters: number; maxMeters: number; gamma: number; scale: number };
  textures: {
    albedo: string;
    height: string;
    normal: string;
    ao: string;
    mask: string;
    rivers?: string;
  };
  textureSize: { width: number; height: number };
  checksum: string;
}

export interface RegionDetailManifest {
  version: 1;
  generatedAt: string;
  regions: Record<RegionId, RegionDetailManifestEntry>;
}
```

### 6.5 Bütçe

| Kalem | Hedef | Üst sınır |
|---|---:|---:|
| Bölge başına toplam dosya | ≤ 4 MB | 7 MB |
| 7 bölge toplamı | ≤ 24 MB | 36 MB |
| Tek bölge GPU dokusu | ≤ 24 MB | 32 MB |
| Build süresi (cache'li) | ≤ 2 dk | 5 dk |
| Build süresi (ilk indirme) | ≤ 15 dk | 25 dk |

Aşarsan **kaliteyi düşür**, “detay” diye upscale etme. Hangi bölgenin bütçeyi aştığını
script çıktısında yaz.

---

## 7. Sahne mimarisi

### 7.1 Dosyalar

```
src/map/region-detail/
  region-detail-types.ts
  region-detail-manifest.ts       // JSON import + tip doğrulama
  region-detail-config.ts         // sabitler: tilt, fov, bütçeler
  story-density.ts                // computeStoryFocus
  build-region-detail-geometry.ts // grid + maske + etek
  region-detail-material.ts       // ShaderMaterial + uniforms
  RegionDetailLayer.tsx           // yükleme + sahne
  RegionDetailMesh.tsx
  RegionDetailAtmosphere.tsx
  RegionDetailPins.tsx
  RegionDetailHud.tsx
  region-detail-camera.ts         // saf kamera matematiği
  useRegionDetailAssets.ts
```

Mevcut dosyalara dokunulacaksa minimum:

- `src/components/AtlasMap.tsx` — detay katmanını mount et, genel terrain'i gizle.
- `src/map/camera-rig.ts` — yalnızca yeni saf fonksiyonları dışa aç; mevcut sabitleri bozma.
- `src/map/pin-layer.tsx` **(yeni)** — `PinLayer`'ı `AtlasMap.tsx` içinden çıkarıp
  yeniden kullanılabilir hale getir. Davranış aynı kalacak.
- `src/styles.css` — detay HUD/geçiş perdesi sınıfları.

### 7.2 Yerel koordinat sistemi

Bölge sahnesi kendi yerel uzayında kurulur:

- `scene.width = 10` sabit; `scene.height = 10 * (bboxHeight / bboxWidth)`.
- Merkez `(0,0)`; z yukarı.
- Height `0..1` normalize; `relief.scale = 1.35` yerel birim.
- Kamera hedefi `(storyFocus.x, storyFocus.y, heightAt + 0.15)`.

Böylece bölge büyüklüğünden bağımsız kamera/ışık ayarı yapılır; pin yarıçapları da
tutarlı kalır.

### 7.3 Geometri

- Dikdörtgen grid; `columns × rows` vertex bütçesine göre seçilir.
- Hedef: **120k–180k vertex**; `Uint32Array` index.
- Her vertex: `position`, `uv`, `aSkirt`, `aSkirtNormal`.
- Maske dışı fragment'lar shader'da `discard`; geometriyi poligonla kesmek zorunda değiliz.
- Bölge sınırı boyunca **dikey etek**: kıyı/dağ kenarı havada kalmasın.
  Etek zemini `-0.45` yerel birim; mevcut `TERRAIN_SKIRT_FLOOR` mantığının bölge
  versiyonu.
- Adalar (Marmara, Ege) için her polygon ring'i ayrı etek üretir.
- `computeBoundingSphere()` + relief payı; frustum culling doğru olsun.

### 7.4 Katman sırası

1. Arka plan: bölge denizi / gökyüzü gradyanı (tek shader plane).
2. Uzak sis/perde katmanı (z = +2.0).
3. Terrain mesh (z = 0).
4. Orta sis/parallax katmanı (z = +0.6).
5. Pin overlay (DOM, mevcut `PinLayer`).
6. HUD (DOM, canvas dışı).
7. Geçiş perdesi (DOM, en üst).

Atmosfer katmanları `depthWrite=false`, `depthTest=false`, `transparent`; terrain'in
arkasında/önünde doğru sırada. **Önce statik sisle başla; hareketi sonra ekle.**

---

## 8. Kamera

### 8.1 Saf fonksiyonlar

`src/map/region-detail/region-detail-camera.ts`:

```ts
export interface DetailPose {
  target: [number, number, number];
  distance: number;
  yawDegrees: number;
  tiltDegrees: number;
}

export function getDetailCameraPosition(pose: DetailPose): [number, number, number] {
  const tilt = (pose.tiltDegrees * Math.PI) / 180;
  const yaw = (pose.yawDegrees * Math.PI) / 180;
  const horizontal = Math.cos(tilt) * pose.distance;
  return [
    pose.target[0] + Math.sin(yaw) * horizontal,
    pose.target[1] - Math.cos(yaw) * horizontal,
    pose.target[2] + Math.sin(tilt) * pose.distance,
  ];
}
```

- `fitDetailDistance(bounds, aspect, fov, tilt)` → mevcut `fitRegionBounds`'in yerel
  versiyonu.
- `clampDetailPose(pose, bounds)` → yaw ±12°, tilt 38–62°, distance 0.75–1.6× fit,
  target bbox içinde %6 padding.
- `interpolateDetailPose(from, to, t)` → `easeInOutCubic`; mevcut `interpolateCameraPose`
  ile aynı disiplin.

### 8.2 Kontroller

- Detay modunda `MapControls`/`OrbitControls`:
  - `enableRotate = true`, `enablePan = false`, `enableZoom = false`;
  - `minPolarAngle`/`maxPolarAngle` ile tilt sınırı;
  - yaw sınırı `onChange` içinde clamp;
  - tekerlek ile imleç merkezli zoom (mevcut `zoomCameraPoseAroundPoint` mantığı).
- Genel modda mevcut `enableRotate={false}` aynen kalır.
- Detay modunda `FocusRig` tween'i çalışmaz; kamera sahipliği tek yerde olur.
- Geçiş sırasında kontroller kapalı; perde açıldıktan sonra açılır.

### 8.3 Reduced motion

`prefers-reduced-motion: reduce` ise:

- kamera tween'i yok; doğrudan son poz;
- sis/parçacık otomatik hareketi yok;
- kullanıcı sürüklemesiyle manuel bakış serbest (kullanıcı tetiklediği için);
- geçiş perdesi 120 ms'ye iner.

---

## 9. Shader

### 9.1 Uniform tablosu

| Uniform | Tip | Görev |
|---|---|---|
| `uAlbedo` | sampler2D | Boyalı renk, sRGB |
| `uHeight` | sampler2D | 16-bit RG yükseklik |
| `uNormal` | sampler2D | Normal map |
| `uAO` | sampler2D | Pişirilmiş AO |
| `uMask` | sampler2D | Bölge maskesi |
| `uRivers` | sampler2D | Nehir/kenar çizgileri (opsiyonel) |
| `uHeightSize` | vec2 | Height doku boyutu |
| `uPlaneSize` | vec2 | Yerel düzlem boyutu |
| `uReliefScale` | float | Dikey abartı |
| `uHeightGamma` | float | 1.35 |
| `uSunDir` | vec3 | Ana ışık yönü |
| `uSunColor` | vec3 | Sıcak ana ışık |
| `uAmbientColor` | vec3 | Soğuk dolgu |
| `uRimColor` | vec3 | Kenar ışığı |
| `uFogColor` | vec3 | Bölgeye göre sis rengi |
| `uFogDensity` | float | Yükseklik/distance sisi |
| `uStoryFocus` | vec3 | x,y,radius |
| `uStoryStrength` | float | 0–0.06 |
| `uOpacity` | float | Geçiş |

### 9.2 Vertex

```glsl
uniform sampler2D uHeight;
uniform vec2 uHeightSize;
uniform vec2 uPlaneSize;
uniform float uReliefScale;
uniform float uHeightGamma;
attribute float aSkirt;
attribute vec3 aSkirtNormal;

float rawHeight(vec2 uv) {
  vec2 packed = texture2D(uHeight, clamp(uv, 0.0, 1.0)).rg;
  return (packed.r * 255.0 * 256.0 + packed.g * 255.0) / 65535.0;
}

void main() {
  vec2 stepUv = vec2(2.0) / uHeightSize;
  float h = pow(rawHeight(uv), uHeightGamma) * uReliefScale;
  float hw = pow(rawHeight(uv - vec2(stepUv.x, 0.0)), uHeightGamma) * uReliefScale;
  float he = pow(rawHeight(uv + vec2(stepUv.x, 0.0)), uHeightGamma) * uReliefScale;
  float hs = pow(rawHeight(uv - vec2(0.0, stepUv.y)), uHeightGamma) * uReliefScale;
  float hn = pow(rawHeight(uv + vec2(0.0, stepUv.y)), uHeightGamma) * uReliefScale;
  float dx = (he - hw) / (2.0 * stepUv.x * uPlaneSize.x);
  float dy = (hn - hs) / (2.0 * stepUv.y * uPlaneSize.y);
  vec3 n = normalize(vec3(-dx, -dy, 1.0));
  vec3 p = position;
  p.z = mix(h, -0.45, aSkirt);
  vNormal = normalize(mix(n, aSkirtNormal, aSkirt));
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
```

### 9.3 Fragment

Sıra:

1. `mask < 0.5` → `discard`.
2. `albedo = texture2D(uAlbedo, vUv).rgb`.
3. Normal map'i geometry normaliyle birleştir; `normalStrength` ~0.35.
4. Prosedürel mikro detay:
   - `fbm(vUv * 90.0)` + `fbm(vUv * 240.0)`;
   - yalnızca luminance ±%6; hue'ya dokunma;
   - `reducedMotion` için statik (time uniform kullanma).
5. AO: `ao = texture2D(uAO, vUv).r`.
6. Işık:
   ```glsl
   float diffuse = max(dot(normal, uSunDir), 0.0);
   float rim = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);
   vec3 lit = uAmbientColor + uSunColor * diffuse + uRimColor * rim * 0.25;
   ```
7. Yükseklik/aerial fog:
   ```glsl
   float fog = 1.0 - exp(-uFogDensity * vViewDepth);
   color = mix(color, uFogColor, clamp(fog, 0.0, 0.55));
   ```
8. Hikâye odağı:
   ```glsl
   float d = distance(vUv * uPlaneSize, uStoryFocus.xy);
   float glow = smoothstep(uStoryFocus.z, 0.0, d) * uStoryStrength;
   color = mix(color, vec3(0.79, 0.70, 0.51), glow);
   ```
9. `#include <tonemapping_fragment>` + `#include <colorspace_fragment>`.
10. `gl_FragColor = vec4(color, uOpacity);` — geçiş için `transparent` gerekebilir;
    alternatif: perde kapalıyken `visible` aç/kapa, opak kal. **Tercih: opak + perde.**
    `uOpacity` yalnızca atmosfer katmanlarında.

### 9.4 Shader kuralları

- `fwidth` yalnızca çizgi AA'sinde; döngü içinde türev yok.
- Doku okuma sayısı fragment başına ≤ 6.
- `discard` yalnızca maske için; erken çıkış.
- Renk uzayı: albedo `SRGBColorSpace`, height/normal/AO/mask `NoColorSpace`.
- Height texture `generateMipmaps=false`, `LinearFilter`, `ClampToEdge`.
- Normal/albedo `generateMipmaps=true`, anisotropy `min(8, max)`.
- `toneMapped: true`; genel haritayla aynı ton eğrisi.

---

## 10. Hikâye yoğunluğu

`src/map/region-detail/story-density.ts`:

```ts
export interface StoryFocus {
  x: number;
  y: number;
  density: number;
  recordIds: string[];
}

export function computeStoryFocus(
  records: readonly FolklorRecord[],
  region: RegionId,
  bounds: RegionDetailManifestEntry['bounds'],
  scene: RegionDetailManifestEntry['scene'],
): StoryFocus;
```

Algoritma:

1. Bölge kayıtlarını filtrele (`record.region === region`).
2. Her kaydı yerel koordinata çevir (`toWorld` → bbox normalize).
3. Ağırlık: `Yüksek=1.0`, `Orta-Yüksek=0.9`, `Orta=0.8`, `Düşük=0.55`;
   `lowConfidence` ise 0.4.
4. Gaussian kernel: `sigma = 0.12 * max(scene.width, scene.height)`.
5. 64×64 grid üzerinde topla; en yüksek hücreyi seç.
6. Nokta bölge poligonu dışındaysa en yakın iç noktaya clamp et
   (`containsPoint` + kısa arama).
7. Kayıt yoksa `regions.find(...).mapPosition`'a düş.

Kullanım:

- Kamera hedefi.
- `uStoryFocus` ile çok hafif altın ısı (`≤ %6`); debug'da `?storyGlow=1`.
- HUD'da “hikâye yoğunluğu” diye bir metrik gösterme; bu bir kompozisyon aracı,
  kullanıcıya “heatmap” gibi sunulmayacak.

---

## 11. Pin'ler, HUD ve erişilebilirlik

### 11.1 Pin'ler

- Mevcut `buildMapPins(records)` + `getPinFanoutOffsets` kullanılacak.
- Bölge pin'leri yerel koordinata çevrilecek; her pin için height örneklenip
  `z = height + 0.12`.
- `PinLayer`'ı `src/map/pin-layer.tsx`'e taşı; `AtlasMap` ve `RegionDetailLayer`
  aynı bileşeni kullansın. Davranış birebir aynı kalmalı.
- Pin tıklaması `onSelectPin(pin)` → mevcut grimoire akışı.
- Kümeleme/fanout korunacak; detay sahnesinde ölçek `scene.width / terrainGrid.plane.width`
  ile çarpılacak.
- Etiketlerin dağ arkasında kalması **stretch goal**; ilk sürümde en azından kamera
  arkasındakiler gizlenecek (`getAnchorScreenPoint` zaten yapıyor). Tam occlusion için
  düşük frekanslı raycast; performans ölçülmeden eklenmeyecek.

### 11.2 HUD

- Üst/alt köşe: bölge adı, `subtitle`, `${pins.length} hikâye · ${records.length} kayıt`.
- “Tüm Anadolu'ya Dön” düğmesi; mevcut `.overview-button` görsel dili.
- İpucu: “Sürükle: bak · Tekerlek: yakınlaş · ESC: dön”.
- `role="region"`, `aria-label="<Bölge> detay haritası"`.
- Yükleme sırasında `aria-live="polite"`: “<Bölge> detay haritası hazırlanıyor”.
- HUD `pointer-events: none`; düğmeler `pointer-events: auto`.

### 11.3 Klavye

- `ESC` → genel harita; odak, açan arma düğmesine döner.
- `←/→` → yaw ±2° adım.
- `↑/↓` → tilt ±2° adım.
- `+/-` → zoom.
- `Tab` → HUD düğmeleri ve pin'ler arasında mantıklı sıra.
- Klavye kısayolları yalnızca detay modunda aktif; genel haritanın mevcut
  kısayollarını ezme.

### 11.4 Hareket

- `prefers-reduced-motion`: tween yok, otomatik sis/parçacık yok, perde 120 ms.
- Kamera hızı sınırlı; ani sıçrama yok.
- Otomatik orbit/pan yok.
- `document.hidden` iken render döngüsü durur.

---

## 12. Performans ve bellek

| Metrik | Hedef | Düşürme tetiği |
|---|---:|---:|
| Vertex | 120k–180k | > 200k |
| Draw call | ≤ 12 | > 20 |
| Doku belleği (tek bölge) | ≤ 24 MB | > 32 MB |
| p95 frame | ≤ 16.7 ms | > 22 ms (2 sn) |
| DPR | 1.0–1.5 | > 1.5 |
| Atmosfer güncellemesi | 30 fps | 60 fps zorunlu değil |
| İlk açılış | ≤ 700 ms | > 1.2 sn |

Uygulama kuralları:

- `frameloop="demand"` korunur; kamera/kontrol değişiminde `invalidate()`.
- Atmosfer animasyonu için `useFrame` içinde `invalidate()`; reduced motion'da çağrı yok.
- `useFrame` içinde `setState` yok; uniform/ref güncelle.
- Her bölge değişiminde eski `geometry`, `material`, `texture` dispose.
- `renderer.info.memory` debug panelinde; 7 bölge × 3 geçiş sonrası stabil olmalı.
- Yalnızca aktif bölge yüklenir; hover'da komşu bölge prefetch (idle callback).
- `THREE.Cache.enabled = true`.
- Doku boyutları `Math.min(2048, gl.capabilities.maxTextureSize)`.
- Mobilde `dpr={[1, 1.25]}`, atmosfer statik.
- Mevcut `shouldLowerTerrainDpr` mantığını detay katmanına da uygula.

**Ölçmeden postprocessing ekleme.** SSAO/DOF/bloom gerekirse önce
`threejs-screen-space-ambient-occlusion` skill'ini oku, sonra tek tek ölç. İlk sürümde
baked AO + fog yeterli olmalı.

---

## 13. Test ve doğrulama

### 13.1 Birim testleri

- `tests/region-detail-camera.test.ts`
  - `getDetailCameraPosition` 0° tilt = tepeden; 90° = yatay.
  - yaw ±12°, tilt 38–62°, distance clamp.
  - `fitDetailDistance` aspect değişiminde monoton.
- `tests/story-density.test.ts`
  - kayıt yoksa fallback;
  - yoğunluk merkezi bölge poligonu içinde;
  - yüksek güven kaydı daha çok çeker;
  - aynı girdi → aynı çıktı.
- `tests/region-detail-manifest.test.ts`
  - 7 bölge, dosyalar mevcut, boyutlar pozitif, checksum eşleşiyor;
  - toplam boyut bütçesi.
- `tests/region-detail-geometry.test.ts`
  - vertex bütçesi, index sayısı, bounding sphere;
  - maske dışı örnekler;
  - etek vertex'leri.
- `tests/region-detail-scene.test.tsx`
  - HUD render, ESC, reduced motion;
  - yükleme hatasında fallback.
- `tests/pin-layer.test.ts` mevcut testleri korunacak.

### 13.2 Görsel doğrulama: `scripts/verify-region-detail.mjs`

Mevcut `verify-map-visual.mjs` desenini kopyala:

- Vite'ı `127.0.0.1:5199` üzerinde başlat.
- Playwright `channel: 'chrome'`, Metal flag'leri.
- `emulateMedia({ reducedMotion: 'reduce' })` ile deterministik kare.
- “Keşfe Başla” → her bölge armasına tıkla.
- Her bölge için:
  - `.region-detail` görünür ve `data-region-id` doğru.
  - `window.__regionDetailProbe`:
    ```ts
    {
      region: RegionId;
      tilt: number;
      distance: number;
      vertexCount: number;
      textureSize: [number, number];
      storyFocus: [number, number];
      drawCalls: number;
      textureMemory: number;
    }
    ```
  - tilt 50–54°; distance fit aralığında; vertex 100k–200k.
  - canvas siyah olmayan piksel > %25.
  - merkez 520×260 pencerede p95−p5 > **110/255** (mevcut bölge odağı 155.6 idi;
    yeni detay en az onun kadar okunmalı).
  - pin sayısı, bölgedeki pin sayısıyla eşleşiyor.
  - ilk pin tıklanınca grimoire açılıyor; ESC ile kapanıyor.
  - shader/R3F hatası yok.
  - ekran görüntüsü: `docs/region-detail/<id>.png`.
- Genel görünüm regresyonu:
  - detaydan dönüşte `docs/3d-relief/sonra-01-overview.png` ile karşılaştır;
  - reduced motion + sabit kamera ile ortalama mutlak fark **< 2/255**, p99 **< 8/255**;
  - fark büyükse genel harita değişmiş demektir, dur.
- Bellek:
  - 7 bölgeyi 3 tur gez; `renderer.info.memory.textures` ve `geometries` sayısı
    tur sonunda artmıyor.
- Mobil:
  - 390×844 viewport, touch drag, HUD taşmıyor, pin'ler tıklanabilir.

`package.json`:

```json
"verify:region": "node scripts/verify-region-detail.mjs"
```

### 13.3 Renk sadakati

`scripts/build-region-detail.mjs` içinde her bölge için:

- kaynak albedo kırpımı ile üretilen albedo arasında CIEDE2000;
- ortalama < 4, p90 < 8;
- hue farkı < 3°;
- koyu piksel oranı (luma < 22) < %5.

Bu, PLAN-03'teki “metrik geçti ama görüntü kötü” tuzağını önlemek için **ekran
görüntüsü incelemesiyle birlikte** değerlendirilecek.

### 13.4 Zorunlu komutlar

```bash
npx tsc --noEmit
npm test
npm run build
npm run verify:map
npm run verify:region
```

**Kural:** Ölçü geçse bile `docs/region-detail/*.png` dosyalarını aç ve bak. Görüntü
ikna etmiyorsa “oldu” deme.

---

## 14. Fazlar

### Faz 0 — Branch, taban, araştırma (0.5 gün)

**Yap:**

- `feature/region-detail-3d` branch'inde olduğunu doğrula.
- `docs/region-detail/BASELINE.md`:
  - commit/tag, test sayıları, `verify:map` çıktısı;
  - genel görünüm ve mevcut bölge odağı ekran görüntüleri.
- `docs/region-detail/RESEARCH.md`:
  - resmî harita gözlemleri (3 madde);
  - Airtight vaka çalışması notları;
  - three.js/R3F/DEM dokümanlarından çıkarılan kararlar;
  - skill listesi ve hangi fazda okunacağı.
- `docs/region-detail/DECISIONS.md`: ADR-1…7, reddedilen alternatifler.

**Çıkış:** Taban yeşil; araştırma notları ve kararlar yazılı.

### Faz 1 — Varlık pipeline'ı (1–2 gün)

**Yap:**

- `scripts/build-region-detail.mjs` + testler.
- 7 bölge için height/normal/AO/albedo/mask/rivers + manifest.
- `docs/region-detail/contact-sheet.png` (7 bölge albedo+height önizleme).
- Bütçe raporu.

**Çıkış:** Manifest testleri yeşil; toplam boyut bütçede; albedo ΔE < 4.

### Faz 2 — Geometri + kamera iskeleti (1 gün)

**Yap:**

- `build-region-detail-geometry.ts`, `region-detail-camera.ts`.
- `RegionDetailLayer` + `RegionDetailMesh`; materyal düz renk/placeholder.
- `?regionDetail=1` feature flag; varsayılan kapalı.
- Kamera 52°, sınırlı orbit, geçiş perdesi iskeleti.

**Çıkış:** Her bölge için statik detay sahnesi açılıyor; `tsc`/test yeşil; shader hatası yok.

### Faz 3 — Materyal, ışık, atmosfer (2 gün)

**Yap:**

- `region-detail-material.ts`; albedo/height/normal/AO/mask bağlantısı.
- Prosedürel mikro detay, slope/height maskeleri, aerial fog.
- Statik sis katmanları; sonra ölçerek 30 fps hareket.
- `docs/region-detail/onizleme-*.png`; görsel inceleme.

**Çıkış:** Rölyef p95−p5 > 110; renk ΔE < 4; 7 bölge görsel olarak ikna edici.

### Faz 4 — Hikâye odağı, pin'ler, HUD, grimoire (1–2 gün)

**Yap:**

- `story-density.ts` + kamera hedefi.
- `PinLayer` refactor; `RegionDetailPins`.
- HUD, geri düğmesi, klavye, `aria-live`.
- Pin tıklama → mevcut grimoire; ESC akışı.

**Çıkış:** Pin'ler doğru yerde; tıklama çalışıyor; ESC/klavye testleri yeşil.

### Faz 5 — Geçiş, erişilebilirlik, performans (1 gün)

**Yap:**

- Perde animasyonu; genel terrain'i gizleme/açma.
- `prefers-reduced-motion` tam desteği.
- DPR/atmosfer kalite kademeleri; bellek temizliği.
- Mobil viewport testi.

**Çıkış:** p95 ≤ 16.7 ms (desktop), bellek stabil, reduced motion temiz.

### Faz 6 — Doğrulama, doküman, merge (0.5 gün)

**Yap:**

- `verify:region` script'i + `docs/region-detail/*.png`.
- Genel görünüm diff testi.
- `README`/`SKILLS.md` güncellemesi (yeni skill'ler).
- Faz faz commit; son commit mesajı:
  `feat(region): high-detail 3D region diorama`.

**Çıkış:** Tüm komutlar yeşil; ekran görüntüleri onaylı; tag `region-detail-v1`.

---

## 15. Araştırma checklist'i (kod yazmadan önce)

- [ ] `AGENTS.md`, `MASTER-PROMPT.md` §3.3–3.4, `RELIEF-REPORT.md` oku.
- [ ] `src/components/AtlasMap.tsx` (`FocusRig`, `ReliefMap`, `PinLayer`) satır satır oku.
- [ ] `src/map/camera-rig.ts`, `camera-bounds.ts`, `TerrainFromTextures.tsx`,
      `buildTurkeyGeometry.ts`, `terrain-height.ts`, `terrain-sampler.ts`,
      `entity-pins.ts`, `pin-projection.ts` oku.
- [ ] `scripts/build-heightmap.mjs`, `srtm-dem.mjs`, `dem-reader.mjs`,
      `align-color-map.mjs`, `verify-map-visual.mjs` oku.
- [ ] Mevcut tabanı ölç: `npx tsc --noEmit`, `npm test`, `npm run verify:map`.
- [ ] Resmî Runeterra haritasını aç; 3 davranışı not et.
- [ ] `airtight.cc/projects/runeterra` vaka çalışmasını oku.
- [ ] three.js docs: `BufferGeometry`, `ShaderMaterial`, `DataTexture`, `Texture`,
      `LOD`, `BatchedMesh`, `Raycaster`, `WebGLRenderer.clippingPlanes`,
      `WebGLRenderTarget`, `DepthTexture`.
- [ ] R3F/drei docs: `useLoader`, `useFrame`, `useThree`, `MapControls`,
      `OrbitControls`, `Detailed`, `Bvh`, `Preload`, `AdaptiveDpr`,
      `PerformanceMonitor`.
- [ ] SRTM 1 arc-sec ürün dokümanı + attribution; 30 m posting.
- [ ] Skill'leri oku: `threejs-terrain-and-landscapes`,
      `threejs-procedural-materials`, `threejs-atmosphere-aerial-perspective`,
      `threejs-camera-direction`, `threejs-visual-validation`,
      `maplibre-terrain-rendering`.
- [ ] Kararları `DECISIONS.md`'ye yaz; ölçülemez varsayım bırakma.

---

## 16. Skill'ler ve kurulum komutları

### 16.1 Hangi fazda hangi skill?

| Faz | Skill | Ne için |
|---|---|---|
| 1 | `threejs-spatial-data` | GeoJSON/SRTM koordinat, raster hizalama |
| 1 | `maplibre-terrain-rendering` | DEM/hillshade/pitch/exaggeration tuzakları (kavramsal) |
| 1 | `threejs-terrain-and-landscapes` | Arazi katmanları, displacement, yüzey sürekliliği |
| 2 | `threejs-scene` | Kamera çerçeveleme, koordinat dönüşümü |
| 2 | `threejs-camera-direction` | Eğik diorama kadrajı |
| 2 | `r3f-best-practices`, `three-best-practices` | R3F yaşam döngüsü, dispose, performans |
| 3 | `threejs-shaders` | GLSL, uniform, normal/AO |
| 3 | `threejs-procedural-materials` | Slope/height maskeli çok ölçekli doku |
| 3 | `threejs-atmosphere-aerial-perspective` | Mesafe sisi, katmanlı derinlik |
| 3 (ops.) | `threejs-screen-space-ambient-occlusion` | Yalnızca baked AO yetmezse |
| 3 (ops.) | `threejs-parallax-occlusion-mapping` | Mikro detay; maliyet ölçülmeden kullanma |
| 4 | `gestures`, `choreograph`, `framer-motion` | Sürükleme, geçiş, HUD |
| 5 | `frontend-design`, `ui-ux-pro-max`, `impeccable` | HUD/çerçeve, Runeterra dili |
| 6 | `threejs-visual-validation`, `web3d-webgl` | Ekran görüntüsü/performans doğrulama |

### 16.2 Mevcut çekirdek set

```bash
cd ~/Documents/anatolian_tales
bash install-skills.sh
# genişletilmiş set:
OPTIONAL=1 bash install-skills.sh
```

### 16.3 Bölge detayı için yeni skill'ler (Codex)

```bash
cd ~/Documents/anatolian_tales

npx --yes skills@latest add https://github.com/scottstts/threejs-awesome-graphics-agent-skills \
  --agent codex --yes \
  --skill threejs-terrain-and-landscapes \
  --skill threejs-procedural-materials \
  --skill threejs-atmosphere-aerial-perspective \
  --skill threejs-camera-direction \
  --skill threejs-visual-validation

npx --yes skills@latest add https://github.com/maplibre/maplibre-agent-skills \
  --agent codex --yes \
  --skill maplibre-terrain-rendering
```

OpenCode veya başka ajan için:

```bash
# OpenCode
npx --yes skills@latest add https://github.com/scottstts/threejs-awesome-graphics-agent-skills \
  --agent opencode --yes \
  --skill threejs-terrain-and-landscapes \
  --skill threejs-procedural-materials \
  --skill threejs-atmosphere-aerial-perspective \
  --skill threejs-camera-direction \
  --skill threejs-visual-validation

# Tüm ajanlara
npx --yes skills@latest add https://github.com/scottstts/threejs-awesome-graphics-agent-skills \
  --agent '*' --yes --skill threejs-terrain-and-landscapes
```

### 16.4 Opsiyonel ağır skill'ler

```bash
# Yalnızca ölçüm sonrası gerekirse:
npx --yes skills@latest add https://github.com/scottstts/threejs-awesome-graphics-agent-skills \
  --agent codex --yes \
  --skill threejs-screen-space-ambient-occlusion \
  --skill threejs-parallax-occlusion-mapping
```

### 16.5 `install-skills.sh` içine eklenecek blok (opsiyonel)

```bash
# ─────────────────────────────────────────────────────────────
#  6) Bölge detayı — yüksek çözünürlüklü 3D diorama
# ─────────────────────────────────────────────────────────────
add scottstts/threejs-awesome-graphics-agent-skills \
  -s threejs-terrain-and-landscapes \
  -s threejs-procedural-materials \
  -s threejs-atmosphere-aerial-perspective \
  -s threejs-camera-direction \
  -s threejs-visual-validation

add maplibre/maplibre-agent-skills \
  -s maplibre-terrain-rendering
```

### 16.6 Doğrulama

```bash
npx --yes skills@latest list
# veya
npx --yes skills@latest ls
```

Notlar:

- Kurulumlar proje kökünde `.agents/skills/` altına gider; `.agents/` gitignored.
- `skills-lock.json` takip edilir; başka makinede `npx skills install` ile geri yüklenir.
- Skill'ler tam ajan izniyle çalışır; `SKILL.md` içeriğini kullanmadan önce oku.
- `maplibre-terrain-rendering` MapLibre API'si için değil, **DEM/hillshade/pitch/
  exaggeration kavramları** için okunacak; bu projede MapLibre kullanılmıyor.

---

## 17. Riskler ve azaltma

| Risk | Olasılık | Etki | Azaltma |
|---|---|---|---|
| Albedo upscale bulanık | Yüksek | Yüksek | Lanczos + unsharp + ΔE testi; mikro detay shader'da |
| DEM çözünürlüğü yetersiz | Orta | Yüksek | Bölge başına SRTM 1 arc-sec; 2048–3072 |
| 60 fps tutmuyor | Orta | Yüksek | Vertex/doku bütçesi, DPR, statik atmosfer, postprocessing yok |
| Genel harita regresyonu | Düşük | Çok yüksek | Aynı Canvas'ta ayrı katman + piksel diff |
| Renk kayması | Orta | Yüksek | Kaynak kırpım, palette grading yok, CIEDE2000 |
| Pin'ler arazide kayboluyor | Orta | Orta | Yerel projeksiyon + fanout; occlusion stretch |
| Motion sickness | Düşük | Orta | Sınırlı yaw/tilt, reduced motion, otomatik orbit yok |
| Varlık boyutu | Orta | Orta | Bütçe, lazy load, WebP, tek bölge bellekte |
| Build süresi | Orta | Düşük | Tile cache, paralel indirme, `--force` yok |
| SRTM attribution eksik | Düşük | Düşük | `ATTRIBUTION.md` + manifest |

---

## 18. Definition of Done

- [ ] `npx tsc --noEmit` temiz.
- [ ] `npm test` yeşil; mevcut 185 test bozulmamış.
- [ ] `npm run build` başarılı.
- [ ] `npm run verify:map` yeşil; genel görünüm diff'i eşik içinde.
- [ ] `npm run verify:region` yeşil; 7 bölge ekran görüntüsü üretilmiş.
- [ ] 7 bölge görsel olarak incelenmiş; “aşırı detaylı” hissi manuel onaylanmış.
- [ ] Bölge başına p95 ≤ 16.7 ms (desktop), mobilde ≤ 22 ms.
- [ ] 7 bölge × 3 geçiş sonrası GPU bellek artışı yok.
- [ ] `ESC`, geri düğmesi, klavye, `aria-live`, `prefers-reduced-motion` çalışıyor.
- [ ] Pin tıklama → grimoire; ESC → genel harita; odak doğru yere dönüyor.
- [ ] Yeni folklor/biyom/yaratık uydurulmamış; tüm etiketler `activeFolkloreData`'dan.
- [ ] Doku/geometri/materyal dispose ediliyor.
- [ ] `docs/region-detail/` altında baseline, research, decisions, ekran görüntüleri var.
- [ ] `SKILLS.md`/`install-skills.sh` yeni skill'lerle güncellenmiş (opsiyonel blok).
- [ ] Tag: `region-detail-v1`.

---

## 19. Ek: komutlar ve hata durumları

### 19.1 Geliştirme

```bash
cd ~/Documents/anatolian_tales
git checkout feature/region-detail-3d

# varlıkları üret
node scripts/build-region-detail.mjs

# geliştirme
npm run dev -- --port 5199 --strictPort

# tek bölge debug
# http://127.0.0.1:5199/?debug=region&region=ege
```

### 19.2 Doğrulama

```bash
npx tsc --noEmit
npm test
npm run build
npm run verify:map
npm run verify:region
```

### 19.3 Varlık üretimi başarısızsa

1. SRTM tile indirmesini kontrol et (`assets/dem/.cache/`).
2. `assets/dem/turkey-srtm-source.tif`'in 2048 olduğunu unutma; bölge için
   yeniden örnekleme yapmıyorsan bu script yanlış.
3. Manifest checksum'larını üret; eksik dosyada test fail etsin.
4. Build'i yarım bırakma; geçici dosyaları `public/terrain/regions/.tmp/` altında tut,
   başarıda atomik taşı.

### 19.4 Shader derlenmezse

- `console.error` + R3F `Shader Error` metnini oku.
- `uHeightSize` sıfır olmasın; doku yüklenmeden materyal oluşturma.
- `discard` sonrası `gl_FragColor` yazma.
- `#include <tonemapping_fragment>` ve `<colorspace_fragment>` sırasını koru.
- Fallback: `MeshStandardMaterial` + albedo; detay katmanı yine açılsın.

### 19.5 Genel görünüm değiştiyse

- `RegionDetailLayer` yalnızca `detailActive` iken render ediliyor mu?
- Genel terrain `visible` bayrağı detay kapanınca geri açılıyor mu?
- Kamera, genel görünüm pozuna dönüyor mu?
- `u3D`, `RELIEF_MAX`, `HEIGHT_GAMMA`, albedo dosyaları değişmedi mi?
- `git diff main -- src/map/TerrainFromTextures.tsx src/map/terrain-height.ts
  public/terrain/turkey-color.png` boş mu?

---

## 20. Son not: neden bu plan “prompt” olarak da kullanılabilir?

Bu dosya, Codex'e verilecek tek başına yeterli bir brief'tir:

- Neyin değişmeyeceğini net söyler (onaylı genel harita).
- Neyin ölçüldüğünü ve neden yetersiz olduğunu sayılarla gösterir.
- Hangi dosyaların okunacağını, hangi kararların neden alındığını açıklar.
- Fazları, çıktıları ve çıkış kriterlerini tanımlar.
- Skill'leri ve kurulum komutlarını verir.
- “Metrik geçti” ile “görüntü iyi” arasındaki farkı kapatacak manuel inceleme
  kuralını tekrar eder.

Uygulamaya başlarken ilk mesajın şu olsun:

> “CODEX-PLAN-04'ü oku. Faz 0'dan başla. Önce baseline ve research/decisions
> dosyalarını oluştur; kod yazma. Sonra Faz 1'e geç. Her faz sonunda tsc/test/
> verify çalıştır ve ekran görüntüsüne bak.”
