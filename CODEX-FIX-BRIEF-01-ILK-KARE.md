# CODEX — ARIZA TEŞHİSİ VE İLK KARE TALİMATI

> **Bu brief öncekinden farklı bir iş yapıyor.** `CODEX-ZOOM-TERRAIN-PROMPT.md` neyin
> inşa edileceğini anlatıyordu; bu belge **inşa edilenin neden hiç görünmediğini** anlatıyor.
> Faz 1–7 uygulandı ve tüm testler yeşil, ama ürün hiçbir kare çizmedi. Sebep ölçüldü.

---

## 0. Önce yanlış teşhisi düzelt

`RELIEF-REPORT.md` şöyle diyor:

> *"Codex gömülü tarayıcısı WebGL'i başlatamadı ve uygulamanın yedek ekranına geçti."*

**Bu doğru değil.** WebGL başlıyor, sorun yok. Sayfa 3D sahne kurulurken **JavaScript
hatası** fırlatıyor, `WebGLErrorBoundary` hatayı yakalıyor ve `AtlasMapFallback`'e düşüyor.
Kullanıcının gördüğü yedi kutu, yedek görünümdeki yedi bölge düğmesi.

Yani "bu ortamda WebGL yok" bir ortam kısıtı değil, **teşhis edilmemiş iki yazılım hatası**.
Aynı makinede, aynı tarayıcıyla hata düzeltildikten sonra harita çizildi:
`docs/3d-relief/kanit-iki-duzeltme-sonrasi.png`.

---

## 1. Ölçülmüş kanıt (yeniden keşfetme, doğrula)

### Hata A — DOM öğeleri React Three Fiber ağacına kaçıyor

Konsol:

```
R3F: Span is not part of the THREE namespace! Did you forget to extend?
The above error occurred in the <CanvasImpl> component.
React will try to recreate this component tree from scratch using the error boundary you provided, WebGLErrorBoundary.
3D harita görünümü hatası: Error: R3F: Span is not part of the THREE namespace!
```

Kaynak:

- `src/components/AtlasMap.tsx:5` → `import { createPortal } from 'react-dom';`
- `src/components/AtlasMap.tsx:569` → `PinLayer` içinde `anchors.map((anchor, index) => createPortal(<div …>{anchor.content}</div>, overlayTarget.current, anchor.key))`

**Neden patlıyor:** `PinLayer` `<Canvas>` içinde render ediliyor. React portalı, portalı
**oluşturan renderer'ın** host config'ini kullanır; burada o renderer `react-dom` değil,
`@react-three/fiber`'dır. Dolayısıyla portal hedefi gerçek bir DOM düğümü olsa bile
`<div>`, `<button>`, `<span>` çocukları three.js nesnesi olarak yaratılmaya çalışılır.
`THREE.Span` yoktur → fırlatır → error boundary → yedek ekran.

**Kanıt:** `PinLayer`'ın `return` bloğunu geçici olarak devre dışı bıraktığımızda hata
kayboldu ve `<canvas>` oluştu. `anchors` içeriği (bölge mühürleri, kayıt pinleri) geri
geldiğinde hata da geri geliyor.

**Neden drei `Html` çalışıyor da bu çalışmıyor:** `node_modules/@react-three/drei/web/Html.js:123`
portal kullanmıyor; `ReactDOM.createRoot(target).render(...)` ile **ayrı bir React root**
açıyor. Aradaki fark tam olarak bu.

### Hata B — Arazi fragment shader'ı derlenmiyor

Konsol:

```
THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false
Material Type: ShaderMaterial
Program Info Log: Fragment shader is not compiled.
ERROR: 0:204: 'active' : Illegal use of reserved word
ERROR: 0:204: 'active' : syntax error
```

Kaynak: `src/map/TerrainFromTextures.tsx:126`

```glsl
float active = uActiveRegion > 0.5 ? 1.0 - step(0.5, abs(regionId - uActiveRegion)) : 0.0;
```

`active` **GLSL'de ayrılmış kelimedir** (`.active` built-in'i ile çakışır). Aynı değişken
128, 132 ve 134. satırlarda da kullanılıyor.

**Sonuç:** `ShaderMaterial` derlenemez, arazi hiçbir kare çizilmez. Yani Hata A düzeltilse
bile ekranda yalnızca siyah bir harita ve üstünde mühürler görünür.

### Hata C (süreç) — 155 yeşil test hiçbir şeyi kanıtlamıyor

Testler `jsdom` içinde çalışıyor. `jsdom` içinde `<Canvas>` yok: R3F reconciler'ı hiç
çalışmıyor, WebGL context'i hiç açılmıyor. Dolayısıyla **bu iki hata test paketinden
geçilebilir**. Geçti de. "43 dosya / 155 test yeşil" bu projede "ürün açılıyor" demek
değildir. Bu, 2 saatin neden boşa gittiğinin tek sebebi.

---

## 2. Görev — sırayla, kanıtla

### Faz A — Görsel doğrulamayı önce kur (kod düzeltmesinden önce)

Amaç: hatayı **kırmızı** görmek. Düzeltmeden önce yazılacak.

`scripts/verify-map-visual.mjs` + `npm run verify:map` ekle:

- `playwright-core` (devDependency; tarayıcı indirmez) + `channel: 'chrome'` ile sistemdeki
  Chrome'u kullan. Bu makinede `/Applications/Google Chrome.app` var.
- Vite dev sunucusunu kendisi başlatsın (port 5199, `--strictPort`), bitince kapatsın.
- 1440×900 viewport, `deviceScaleFactor: 1`.
- **Şunları bekle ve doğrula:**
  1. `console` üzerinde gelen **her** `error` tipi mesaj toplanır; `pageerror` de dahil.
  2. "Keşfe Başla" düğmesine tıkla, 8 sn bekle.
  3. `.map-fallback` **görünür olmamalı**.
  4. `<canvas>` olmalı ve `width > 0`.
  5. Canvas piksel örneklemesi: `page.evaluate` ile `canvas.toDataURL` alıp (ya da
     `gl.readPixels` yerine `drawImage` ile offscreen canvas'a kopyalayıp) 64×64'lük
     ızgarada **siyah olmayan piksel oranı %15'ten büyük** olmalı. Düz siyah ekran = FAIL.
  6. Ekran görüntüsünü `docs/3d-relief/sonra-01-overview.png` olarak yaz.
  7. Konsolda `R3F:` veya `Shader Error` geçen tek bir satır varsa **FAIL**.
- Script çıkış kodu 0 değilse süreç başarısız olsun; çıktıda hangi maddenin düştüğü yazsın.

Bu script bu hâliyle **kırmızı** olmalı: R3F hatası + Shader Error. Çıktıyı rapora ekle.

### Faz B — Hata B (shader)

`float active` → `float activeMask` (ve 128/132/134. satırlardaki tüm kullanımları).
Başka ayrılmış kelime var mı diye tüm GLSL kaynağını tara; en azından şunlar yasak:
`active, filter, input, output, sample, common, partition, resource, subroutine, patch,
attribute, varying, restrict, coherent, volatile, buffer, shared, layout, precise, cast`.

Kalıcı koruma: `tests/shader-source.test.ts` — GLSL kaynak dizgilerini tarayıp bu
tanımlayıcıların değişken adı olarak kullanılmadığını doğrulasın.

### Faz C — Hata A (overlay katmanı)

`createPortal` **tamamen kalkacak**. Doğru mimari şu:

1. Overlay DOM'u `<Canvas>`'ın **kardeşi** olarak, normal React DOM ağacında render edilir.
   `AtlasMap` zaten `<div ref={overlayTarget} className="map-html-target" />` tutuyor;
   içeriği buraya basılacak.
2. `anchors` `ReliefMap` içinde hesaplanıyor (çünkü `heightAtGeo` orada). Bunu yukarı taşı:
   `ReliefMap`, `useEffect(() => onAnchorsChange(anchors), [anchors])` ile `AtlasMap`'e
   bildirsin; `AtlasMap` `useState` ile tutup `map-html-target` içinde render etsin.
3. Her anchor `<div className="terrain-map-anchor" data-terrain-anchor={key}>` olarak
   DOM'da dursun ve bir `Map<string, HTMLDivElement>` ref kaydına yazılsın.
4. `PinLayer` (Canvas içinde, tek `useFrame`) bu ref kaydındaki düğümlerin `style.transform`
   ve `visibility` değerlerini yazsın. **`useFrame` içinde React state güncellemesi yok.**
5. Alt bileşenlerde (`RecordPin`, bölge mühürleri) hiçbir değişiklik gerekmiyor; onlar
   zaten sade DOM.

Kalıcı koruma: `tests/overlay-dom.test.ts` — `src/components/AtlasMap.tsx` içinde
`createPortal` geçmediğini ve `map-html-target` içeriğinin Canvas dışında render
edildiğini doğrulasın (kaynak taraması yeterli).

> Alternatif olarak drei `<Html>` de "çalışır" ama anchor başına ayrı React root + ayrı
> useFrame demektir; 71 pin için kabul edilemez. Bu yüzden ref tabanlı çözüm zorunlu.

### Faz D — İlk kare

`npm run verify:map` yeşile döndüğünde `sonra-01-overview.png` **gerçekten haritayı**
göstermeli. Göstermiyorsa Faz D bitmemiştir. Ekran görüntüsünü aç ve kendin bak; script
yeşil ama görüntü siyahsa script yanlış yazılmıştır, ürün değil.

---

## 3. Bundan sonra geçerli olan süreç kuralları

1. **Ekran görüntüsü olmadan "görsel kriter sağlandı" yazmak yasak.** Rapor cümlesi
   "ölçtüm, gördüm, dosya şu" biçiminde olacak. Görmüyorsan "görmedim" yazacaksın.
2. **`npm test` yeşil olması teslim kriteri değildir.** Teslim kriteri
   `npm run verify:map` + gözle bakılmış ekran görüntüsüdür.
3. Bir hata gördüğünde **konsolu oku**. "Ortam desteklemiyor" cümlesini ancak konsolda
   `WebGL context creation failed` gibi açık bir mesaj varsa kurabilirsin.
4. Tarayıcı otomasyonunda WebGL gerekirse şu bayraklar bu makinede çalışıyor:
   `--use-gl=angle --use-angle=metal --enable-unsafe-swiftshader --ignore-gpu-blocklist`
   (Playwright, `channel: 'chrome'`).
5. Bir şeyi "doğruladım" diyorsan, komutu ve çıktısını rapora yapıştır.

---

## 4. Bu brief'in kapsamı dışında

Kamera hissi, palet, kıyı sürekliliği, sis yüksekliği, performans — hiçbirine dokunma.
Önce **tek bir doğru kare** çizilsin. Ondan sonra `CODEX-ZOOM-TERRAIN-PROMPT.md`'deki
görsel kabul maddeleri sırayla ele alınır.

---

## 5. Teslim

1. `npm run verify:map` çıktısı (önce kırmızı, sonra yeşil).
2. `npx tsc --noEmit`, `npm test`, `npm run build` çıktıları.
3. `docs/3d-relief/sonra-01-overview.png` — gerçek harita.
4. `RELIEF-REPORT.md`'ye kısa bir düzeltme notu: "önceki 'WebGL başlatılamadı' teşhisi
   yanlıştı; gerçek neden R3F ağacına kaçan DOM portalı ve GLSL ayrılmış kelimeydi."
5. Tek mesajda: hangi hata hangi satırdaydı, neyle düzeldi, hangi komut ne döndürdü.
