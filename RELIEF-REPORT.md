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

Uygulama fazları ilerledikçe bu bölüme değişen ölçümler, test komutları ve sonuçları eklenecek. Doğrulanmayan görsel veya performans kriterleri tamamlandı olarak işaretlenmeyecek.
