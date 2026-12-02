# Bölge detayı — başlangıç tabanı

Tarih: 2026-12-03  
Dal: `feature/region-detail-3d`  
Başlangıç commit'i: `0c9494eb985ae4cabbfa2b56d3b335462ea1f1c5`  
Tag: `region-detail-*` yok

## Başlangıç doğrulaması

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | Başarılı |
| `npm test` | 47 dosya, 185 test geçti |
| `npm run build` | Başarılı; Three.js vendor paketi 752.41 kB, 500 kB uyarı sınırının üzerinde |
| `npm run verify:map` | Başarılı; albedo, genel görünüm, Ege/Akdeniz odağı, kıyı eteği ve WebGL kontrolleri geçti |

Harita doğrulamasının ayrıntıları:

- Albedo kaynağı: CIEDE2000 ortalama 2.31, p90 5.25; turkuaz kara artefaktı %0.155.
- Genel görünüm: siyah olmayan canvas pikselleri %21.2; harita rölyef ayrıntısı ve kıyı örneklemesi geçti.
- Ege odağı: 42° eğim, 7 pin; Akdeniz odağı: 42° eğim, 3 pin.
- Akdeniz merkez 520×260 rölyef p95−p5 değeri 155.6/255.
- Shader/R3F hatası ve sayfa hatası yok. Tarayıcı yalnızca `/favicon.ico` için 404 kaydetti.
- Render edilen albedo için doğrulayıcı CIEDE2000 8.43 / p90 16.74 ve 9.43° hue farkı ölçtü; mevcut kontrol eşikleri geçti.

## Görsel taban

- [Genel görünüm](./baseline-overview.png) — 1440×900. Yedi bölge arması ve yükseltili Türkiye haritası görünür.
- [Akdeniz odağı](./baseline-akdeniz-focus.png) — 1440×900. Yakın rölyef, pinler ve kıyı eteği görünür.

Görseller açılarak incelendi. Doğrulayıcı normalde `docs/3d-relief/sonra-01-overview.png` ve `sonra-02-south-focus.png` üzerine yazdığı için bu iki referans çalıştırma öncesi geçici olarak korundu ve sonrasında geri yüklendi. Bu dosyaların içeriğinde değişiklik yok.

## Çalışma alanı notu

`skills-lock.json` başlangıçta değiştirilmişti. Bu kullanıcı değişikliğine dokunulmadı.
