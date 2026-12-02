# Rölyef geçişi — uygulama raporu

## Faz 0 — başlangıç ölçümü

- Çalışma alanı: `codex/zoom-terrain-relief`, başlangıç commit'i `e5d407c` (`origin/main`). Önceki arazi/SRTM değişiklikleri bu dalda kaydedilmemiş durumdaydı; uygulamadan önce bu hâl ayrı kontrol noktası commit'ine alındı.
- Referans karşılaştırması: `docs/3d-relief/mevcut-01-overview.png`, `mevcut-02-bolge.png`, `mevcut-03-yakin.png` ile `referans-01-overview.png` ve `referans-02-close.png` incelendi. Mevcut yakın görünümde sivri/üçgen arazi aydınlatması, yüzeyden kopuk çizgiler ve harita ile kesişen sis düzlemleri var.
- Yükseklik kaynağı: 117 SRTM karosu, harita hizalı 2048×864 Float32 GeoTIFF; ölçülen kara kapsaması %100. En yüksek raster örneği yaklaşık 5.055 m ve 39.702°K / 44.297°D.
- Renk kaynağı 2730×1536; mevcut hizalı çıktı 2048×864. 4096×1728 çıktı ölçeklenecek; bu işlem kaynakta olmayan gerçek ayrıntı üretmez.
- Mevcut arazi ağı ölçümü: 138.333 vertex / 46.111 üçgen; tessellation kenar hedefi 0,035 dünya birimi. Harita genişliği 16,444 birim.
- Kamera ölçüm notu: bölge fit sonuçları 6,67–8,88 aralığında, `MapControls` alt sınırı 9; `FocusRig` aynı akışta kamera, hedef, mesafe ve eğimi güncelliyor. Görünür dalgalanma ve sınır hizası riski mevcut.

### Başlangıç doğrulaması

- `npx tsc --noEmit`: geçti.
- `npm test`: 38 dosya, 147 test geçti. Mevcut Three.js CommonJS deprecation uyarısı ve reduced-motion bilgilendirmesi görüldü.
- `npm run build`: başarılı, 2592 modül derlendi. Three.js vendor çıktısı 500 kB uyarı sınırını aşıyor.
- Gömülü tarayıcı 3D/WebGL fallback'ini gösterdi; başlangıç görseli bu tarayıcıda canlı olarak doğrulanamadı. Referans/mevcut ekran görüntüleri dosyadan incelendi.

## Sonuçlar

### Faz 1 — kamera rig'i ve sabit arazi ölçeği

- `FocusRig` artık tek kamera geçiş akışını yürütüyor: 1,1 sn simetrik `easeInOutCubic`, logaritmik mesafe, 30° bölge eğimi. Bölge/konum hedefinin yüksekliği geçiş başında bir kez örnekleniyor; kamera hareketi boyunca yeniden hesaplanmıyor.
- Kontroller geçiş boyunca kapalı ve damping kapalı; bitişte hedef senkronize edilip `update()` bir kez çağrılıyor. Kare döngüsünde `controls.update()` çağrısı kalmadı.
- Pan sürekli açık. Tekerlek yakınlaştırması imleç altındaki arazi noktasını koruyacak şekilde uygulanıyor; harita hedefi tüm pan/zoom yollarında bbox'ın %8 dış payına sıkıştırılıyor. En yakın mesafe 6.
- Kamera mesafesine bağlı arazi ve katman ölçekleri kaldırıldı. Overlay, parçacık ve pinler artık ölçeklenmemiş yükseklik kullanıyor. Mevcut GPU coast fade'i CPU örnekleyicide henüz bulunmuyor; kıyıdaki küçük yükseklik farkı Faz 2'de tek yükseklik kaynağına geçerken giderilecek. Eski statik yükseklik eğrisi ve bölgesel Ağrı düzeltmesi de Faz 2 kapsamına bırakıldı.
- Yeni `tests/camera-rig.test.ts`: ease eğrisi ve süre, log mesafe monotonluğu, açı/konum, imleç sabitlemeli zoom, mesafe limitleri, hedef sınırı ve NaN ilerleme kontrolü.
- `npx tsc --noEmit`: geçti.
- `npm test`: 39 dosya, 147 test geçti. Testlerin var olan 8-bit/prosedürel yükseklik çıktısı uyarıları ve Three.js CommonJS deprecation uyarıları görüldü.
- `npm run build`: başarılı. Önceden görülen büyük Three.js/harita bundle uyarısı sürüyor.
- Kaynak taraması: `reliefScale`, `MIN_RELIEF_SCALE`, `MAX_RELIEF_SCALE`, `getTerrainReliefScale`, `uReliefScale` ve kare içi `controls.update` kullanımı kalmadı.
- Görsel kamera geçişi bu fazda canlı tarayıcıda doğrulanmadı; mevcut gömülü tarayıcı WebGL fallback'inde kalıyor. Son ekran görüntüsü ölçütleri Faz 7'de tekrar denenecek.

### Uygulama günlüğü

- Faz 0 — ölçüm ve temiz başlangıç kontrol noktası (`aebc9a9`).
- Faz 1 — kamera rig'i uygulandı ve doğrulandı (`6f72578`).
- Faz 2 — ortak 16 bit yükseklik alanı ve özel arazi shader'ı uygulandı (`terrain: unify fixed terrain relief`).
  - Tek yükseklik eğrisi: 16 bit RG decode, gamma 1,6, `RELIEF_MAX = 0,62`; CPU sampler ve GPU vertex displacement aynı veriyi kullanıyor.
  - SRTM yükseklik rasterı gerçek 16 bit korunarak RG byte çiftleri biçiminde paketlendi. Normal map, kıyı sıfırlama fade'i, bölgesel relief/Ağrı hack'i ve eski 8 bit relief helper'ı kaldırıldı.
  - Arazi özel `ShaderMaterial` kullanıyor; geniş stencil ile normali vertex shader'da açıkça hesaplıyor. Eski StandardMaterial normal-map yaması yok.
  - Gerçek SRTM rasterındaki 10.000 deterministik rastgele kara konumunda CPU/GPU taklidi maksimum farkı `< 1e-3`.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 40 dosya, 146 test geçti.
  - `npm run build`: geçti; Three.js vendor (777,65 kB) ve AtlasMap (506,66 kB) chunk'ları 500 kB uyarı sınırını aşıyor.
- Faz 3 — düzenli arazi ağı, kıyı eteği ve yüksek çözünürlüklü düzleştirilmiş albedo üretildi (`terrain: grid terrain and flatten albedo`).
  - Düzensiz arazi yüzeyi yerine 658×278 hücreli düzenli bbox ağı geldi; 2 üçgen/hücre. GeoJSON dış kıyı halkalarının 3.634 segmenti aynı geometriye eteği ekliyor; deniz altı tabanı `z = -0,45`.
  - Grid ve etek birlikte 198.397 tepe noktası / 373.116 üçgen; 250.000 vertex kabul sınırının altında. Shader ülke maskesi dışındaki grid parçalarını atıyor.
  - `turkey-color.png` 4096×1728 üretildi. Kaynak resim 2730×1536 olduğundan bu yalnızca örnekleme yoğunluğunu artırıyor; yeni kartografik ayrıntı üretmiyor. Build sırasında 24 px düşük geçiren luminance dengelemesi ve %25 doygunluk azaltımı uygulanıyor.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 40 dosya, 148 test geçti.
  - `npm run build`: geçti; Three.js vendor (777,65 kB) ve AtlasMap (506,99 kB) chunk'ları 500 kB uyarı sınırını aşıyor.
  - `git diff --check`: geçti. Yüksek çözünürlüklü doku ve düzenli ağ unit testi var; henüz gerçek tarayıcı/WebGL görsel karşılaştırması yapılmadı.
- Faz 4 — kıyı, bölge, nehir ve vurgu çizgileri shader/doku katmanına taşındı (`terrain: rasterize terrain map layers`).
  - Yeni `turkey-region-layer.png` RGBA atlası 2048×864 ve 236 kB: R bölge no 1–7, G iç bölge sınırına piksel uzaklığı, B nehre uzaklık, A ülke kara maskesi.
  - Kıyı SDF, bölge sınırı ve nehir vurguları özel arazi shader'ında `fwidth` ile ekran pikseli cinsinden antialias ediliyor. Aktif/hover bölge shader uniform'u ile yumuşak altın tint alıyor.
  - Bölge hover ve seçimi artık yüzey UV'sinden ID okuyor. Eski `Line2`/`LineGeometry`, kıyı ve sınır geometrileri, yükseltilmiş bölge dolguları ile bunların `useFrame` güncellemeleri kaldırıldı. Motif ilişkisi ve pin fanout çizgileri bu kapsamın dışında kaldı.
  - Nehir tanımları tek JSON kaynağına taşındı; aynı veri uygulama çizimi ve atlas üretiminde kullanılıyor. `npm run geo:region-layer` yalnızca bu atlası yeniden üretir; `geo:heightmap` tümünü üretir.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 40 dosya, 147 test geçti.
  - `npm run build`: geçti; AtlasMap chunk'ı 477,10 kB'ye düştü, Three.js vendor 752,53 kB ile 500 kB uyarısını aşıyor.
  - Kod taraması: `Line2`, `LineGeometry`, `LineMaterial`, `TessellateModifier`, `createRegionGlowGeometries`, `createRegionBoundaryPaths`, `createTurkeyBorderGeometries` kalmadı. Eski çizgi geometrilerinin harita katmanlarından kalktığı doğrulandı; gerçek WebGL görüntüsündeki çizgi görünümü henüz tarayıcıda ölçülmedi.
- Faz 5 — deniz, sis ve bulut katmanları rölyefle çakışmayacak biçimde düzenlendi (`terrain: keep atmosphere above relief`).
  - Deniz düzlemi `z = -0,30`; açık petrol tonlu sığ su halkası ve batimetri signed coast-distance alanından çiziliyor.
  - Kıyı uzaklık dokusunda çift dikey flip kaldırıldı; su ve sis tek north-up UV dönüşümünü kullanıyor.
  - Sis/bulut katmanları `RELIEF_MAX + 0,34 / +0,38` üstünde, depth test kapalı. Deniz yüzeyinde depth test korunuyor.
  - Yeni yapısal testler katman yüksekliğini, derinlik ayarını, tek UV konvansiyonunu ve sığ su halkasını doğruluyor.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 41 dosya, 150 test geçti.
  - `npm run build`: geçti; AtlasMap 477,51 kB, Three.js vendor 752,53 kB. Three.js vendor 500 kB uyarı sınırını aşıyor.
- Faz 6 — pin/crest katmanı ve çizim döngüsü sadeleştirildi (`terrain: project all map anchors in one layer`).
  - Per-marker Drei `Html` kaldırıldı. Tek `PinLayer` useFrame'i, kamera/sahne boyutu değişince bütün DOM butonlarını ekrana projekte ediyor; ekran dışı ankrajlar gizleniyor. Pin ve crest butonları, erişilebilir adlar ve odak davranışı korunuyor.
  - Fanout liderleri tek bir `LineSegments` geometrisinde birleşti. Motif çizgisi de tek geometri olarak kaldı.
  - Canvas `frameloop="demand"` kullanıyor. Etkin haritada hareketli su/bulut/parçacıklar, debug ölçümü veya kamera hareketi kare ister; yükleme kapalıyken arka plan animasyon döngüsü başlamıyor.
  - DPR üst sınırı 1,5. Kare aralığı 20 ms'yi bir saniye aşarsa DPR 1'e indirilir. `?debug=terrain` overlay'i p95 kare hızını, renderer draw call sayısını, arazi vertex sayısını, DPR, eğim, kamera mesafesi/hedefini ve 10.000 örnekli CPU/shader örnekleme modelinin en büyük farkını gösterir.
  - Shader'ın filtrelenmiş RG kanallarını yuvarlama sırası CPU örnekleyiciyle eşlendi. 10.000 deterministik kara örneği için CPU/GPU shader-model farkı `< 1e-3` test ediliyor. Düzenli grid ve etek toplamı 198.397 vertex; geometri bütçesi 250.000.
  - Yeni testler, per-marker Html/Line olmadığı, talep üzerine çizim, DPR sınırı, ekran projeksiyonu ve p95/DPR politikalarını doğruluyor.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 43 dosya, 155 test geçti.
  - `npm run build`: geçti; AtlasMap 454,28 kB, Three.js vendor 752,41 kB. Three.js vendor 500 kB uyarısını aşıyor.
  - İlk görsel kontrol yedek ekrana düştü. Sonraki gerçek Chrome/Playwright teşhisinde WebGL bağlamının oluştuğu, fakat R3F ağacındaki `createPortal` nedeniyle `<span>` öğesinin Three nesnesi olarak kurulmaya çalışıldığı ve `WebGLErrorBoundary`'nin fallback'e geçtiği doğrulandı. Eski “WebGL başlatılamadı” açıklaması hatalıydı.
- Faz 7 — kartografik renk cilası ve teslim raporu.
  - Albedo build adımı 24 px düşük geçiren luminance dengelemesini ve %25 doygunluk azaltımını koruyor; yeşil, sienna ve kayrak tonlarına %12 hafif palet yaklaştırması eklendi. `public/terrain/turkey-color.png` 4096×1728 olarak yeniden üretildi.
  - Arazi/aktif bölge sınırlarında antik altın rengi `#c9b383` değerine yaklaştırıldı. Genel arazi sisi gücü 0,38'den 0,14'e indirildi ve sis rengi adaçayı tonuna çekildi; bölge dışı katmanlı sınır sisi korundu.
  - Reduced-motion mevcut akışta geçiş tween'ini atlıyor, su/bulut/parçacık animasyonlarını kapatıyor ve sisi sabitliyor. Fallback ve hikâye düğmelerinin testleri yeşil.
  - `npx tsc --noEmit`: geçti.
  - `npm test`: 43 dosya, 155 test geçti.
  - `npm run build`: geçti. AtlasMap 454,28 kB; Three.js vendor 752,41 kB ve 500 kB uyarısını aşıyor.
  - Önceki “canlı WebGL başlatılamadı” teşhisi yanlıştı; gerçek neden R3F ağacına kaçan DOM portalı ve GLSL ayrılmış kelimeydi. İlk kare doğrulama aracı ve düzeltme kayıtları bu raporun sonundaki bölüme eklendi.

### Kabul ölçütü durumu

- Kod/test ile doğrulandı: TypeScript, tüm testler ve üretim build'i; relief ölçek hack'lerinin ve Line2/tessellated overlay'lerin kaldırılması; 10.000 örneklik CPU/shader-model yükseklik paritesi; sabit 198.397 vertex ağ; deniz/sis düzlemlerinin yükseklik ve derinlik kuralları; 4096 px albedo; demand render ve reduced-motion akışı; pin/crest butonlarının aria/fallback akışı.
- Tarayıcı/insan görsel doğrulaması: genel bakış ilk karesi gerçek Chrome'da doğrulandı; bölge geçişi, yakın zoom, kıyı sürekliliği/renk-ışık değerlendirmesi ve canlı draw-call/p95 FPS ölçümü ayrıca incelenecek. `?debug=terrain` performans ölçülerini gösterir.
- Teknik kalan risk: Three.js vendor chunk 752,41 kB ile Vite'ın 500 kB uyarısını aşıyor. Kaynak albedo 2730×1536; 4096×1728 çıktı yeni resim ayrıntısı üretmiyor.

Görsel olarak doğrulanmayan veya ölçülmeyen kriterler tamamlandı olarak işaretlenmeyecek.

## İlk kare arıza teşhisi ve düzeltmesi

- **Hata A — R3F/DOM renderer çakışması:** `src/components/AtlasMap.tsx` içindeki `PinLayer`, R3F `<Canvas>` alt ağacından `react-dom` `createPortal` çağırıyordu. Chrome konsolu `R3F: Span is not part of the THREE namespace` verdi; error boundary harita yerine yedi bölge düğmesini gösterdi. DOM anchor'ları artık Canvas kardeşi `.map-html-target` içinde normal React DOM olarak çiziliyor. `PinLayer` yalnızca anchor ref haritasını tek `useFrame` içinde projekte ediyor.
- **Hata B — GLSL ayrılmış tanımlayıcı:** `src/map/TerrainFromTextures.tsx:126` içindeki `float active` shader derlemesini durduruyordu. Değişken ve kullanımları `activeMask` oldu. `tests/shader-source.test.ts`, `src` altındaki TypeScript kaynaklarında GLSL tiplerinden sonra gelen ayrılmış değişken adlarını tarıyor.
- **Otomatik regresyon testleri:** `tests/overlay-dom.test.ts` portalın kullanılmadığını ve anchor DOM'unun Canvas öncesinde dış katmanda oluşturulduğunu doğrular. İki yeni kaynak testi önce beklenen hatalarla kırmızı, düzeltmelerden sonra yeşil çalıştırıldı.
- **Görsel doğrulama:** `npm run verify:map`, Playwright Core + sistem Chrome 158.0.8127.107 ile 1440×900 ölçüsünde çalışır, Vite'ı 5199 portunda başlatıp kapatır, başlangıç düğmesine basar ve 8 saniye bekler. `canvas.toDataURL()` gerçek harita görünürken WebGL'in temizlenen drawing buffer'ı nedeniyle %0 ölçtü; bu yüzden 64×64 örnekleme, canvas'ın ekrandaki dikdörtgenini Playwright ekran görüntüsünden keserek yapar. Siyah olmayan piksel eşiği `max(R,G,B) > 32`, başarı sınırı `%15` üzeridir.

```text
Başlangıç — npm run verify:map
[FAIL] Yedek görünüm gizli
[FAIL] Canvas mevcut ve genişliği sıfırdan büyük — width=0
[FAIL] R3F/Shader derleyici hatası yok
[PAGE ERROR] R3F: Span is not part of the THREE namespace!
```

```text
Hata B izole edildikten sonra — npm run verify:map
[PASS] Yedek görünüm gizli
[PASS] Canvas mevcut ve genişliği sıfırdan büyük — width=1440
[FAIL] Canvas örneklemesinde siyah olmayan piksel oranı > %15 — 0.0%
[CONSOLE ERROR] THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false
ERROR: 0:204: 'active' : Illegal use of reserved word
```

```text
Son durum — npm run verify:map
[PASS] Yedek görünüm gizli
[PASS] Canvas mevcut ve genişliği sıfırdan büyük — width=1440
[PASS] Canvas örneklemesinde siyah olmayan piksel oranı > %15 — 21.0%
[PASS] R3F/Shader derleyici hatası yok
[INFO] Tarayıcı console.error: 1
[CONSOLE ERROR] Failed to load resource: the server responded with a status of 404 (Not Found) [http://127.0.0.1:5199/favicon.ico]
[HTTP ERROR] 404 http://127.0.0.1:5199/favicon.ico
[INFO] pageerror: 0
Tüm görsel harita doğrulamaları geçti.
```

- Chrome otomatik favicon isteğinde 404 kaydı oluşturuyor; doğrulama aracı bunu da yazdırıyor. Harita kontrolleri bu hatadan bağımsız olarak geçiyor.

- Son ekran görüntüsü `docs/3d-relief/sonra-01-overview.png` üretildi ve açılarak incelendi; gerçek Anadolu relief haritası ve 7 bölge arması görünür.
- `npx tsc --noEmit`: kod 0. `npx tsc --noEmit -p tsconfig.app.json`: kod 0. `npm test`: 45 dosya / 158 test geçti. `npm run build`: başarılı; Three.js vendor chunk 752,41 kB ile Vite'ın 500 kB uyarısını aşmaya devam ediyor.
