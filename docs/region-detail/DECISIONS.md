# Bölge detayı — karar kayıtları

Bu kayıtlar Faz 0–1 uygulamasını bağlar. Faz 1 tamamlanınca uygulama katmanı henüz bu varlıkları tüketmeyecek.

## ADR-1 — Yükselti kaynağı

**Karar:** SRTM 1 Arc-Second Global v3 HGT karolarını kullan; mevcut `scripts/srtm-dem.mjs` karo adlandırma/örnekleme kodunu yeniden kullan ve ham karoları `assets/dem/.cache/` altında önbellekle. USGS atfını bölge manifestine ve mevcut atıf notuna bağla.

**Reddedilenler:** 2048×864 Türkiye rasterını yakınlaştırmak (yeni ayrıntı üretmez); prosedürel fBm'i gerçek ölçüm gibi göstermek (veri sadakatini bozar).

## ADR-2 — Bölge georeferansı

**Karar:** `regions.geo.json` poligonlarını ve `geo-core`/`geo-bounds` dönüşümlerini kullan. Her bbox'ı %8 genişlet ve Türkiye sınırlarına kırp; aynı north-up UV yönünü bütün katmanlarda koru.

**Reddedilen:** El ile bölge kırpımı veya ayrı enlem-boylam ölçeklemesi (mevcut harita ve pinlerle kayma riski).

## ADR-3 — Çözünürlük ve yükseklik kodlaması

**Karar:** Bbox genişliği <700 km ise 2048, 700–900 km ise 2560, >900 km ise 3072 piksel hedefle; vertex bütçesi aşılırsa 2048'e düş. Yüksekliği p2–p98'e göre normalize et, 1.35 gamma kullan ve mevcut packed RG16 PNG kodlamasını koru. Manifestte `relief.minMeters/maxMeters`, kullanılan p2/p98 kırpma sınırlarını temsil eder.

**Reddedilenler:** Her bölgeye sabit 3072 uygulamak (gereksiz dosya/GPU yükü); tek küresel 0–5200 m ölçeği (yerel rölyefi sıkıştırır); 8-bit height (gereksiz hassasiyet kaybı).

## ADR-4 — Normal ve AO üretimi

**Karar:** Normal haritasını üretilen height'tan merkezi farkla ve 2 texel adımla hesapla. AO'yu offline 1024 piksel genişliğinde, 8 yön × 24 adım horizon taramasıyla üret; 2 px blur uygula ve değeri 0.55–1.0 aralığında tut. Bu katmanlar ortak UV kullanır; manifest `textureSize` ana height/albedo/normal/mask çözünürlüğünü belirtir, AO kendi gerçek boyutuyla yüklenir.

**Reddedilenler:** AO'yu ilk fazda runtime postprocessing ile üretmek (GPU maliyeti ve gereksiz yeni bağımlılık); bağımsız el yapımı normal/AO (height ile pariteyi kaybettirir).

## ADR-5 — Albedo sadakati ve formatı

**Karar:** Albedo'yu `turkey-color-source.png`'den aynı georeferansla kırp; 1.5× üzeri büyütmede hafif unsharp mask uygula, renk derecelendirmesi yapma ve kayıpsız `albedo.png` yaz. CIEDE2000 ortalama <4, p90 <8 ve hue farkı <3° hedefle.

**Reddedilen:** Lossy WebP ve palet/ton düzeltmesi (kaynak rengi ve eşiklerin denetlenmesini zorlaştırır).

## ADR-6 — Bölge maskesi ve nehirler

**Karar:** Bölge poligonunu 2 px feather ile alpha maskesine rasterize et; nehirleri `river-paths.json` ve bölge sınırından ayrı `rivers.png` katmanına çiz. Nehir girdisi 2048 px temel tuvalden hedef çözünürlüğe örneklenir; maskenin dışı alpha=0 kalır.

**Reddedilen:** Nehirleri height/albedo'ya yakmak (katman doğrulaması ve sonraki shader kontrolü zorlaşır); mask kanallarına gizlemek (ilk fazda açıkça denetlenebilirlik azalır); kaynakta olmayan nehir eklemek (veri uydurmak olur).

## ADR-7 — Cache, manifest ve bütçe

**Karar:** `assets/dem/.cache/` gitignore'a eklenir; indirme yalnızca cache miss'te yapılır. Her bölge için `albedo.png`, `height.png`, `normal.png`, `ao.png`, `mask.png`, `rivers.png` ve JSON manifest yazılır. Manifest sürüm 1, bölge sınırı/sahne/relief/doku yolları/boyutları ve bölge klasörünün sıralı dosya yolu+byte SHA-256 toplamını taşır. Çıktılar `.tmp` konumunda üretilip tamamlanınca taşınır.

**Bütçe:** Hedef bölge başına ≤4 MB, toplam ≤24 MB; üst sınır sırasıyla 7 MB ve 36 MB. Tek bölgenin GPU dokuları hedef ≤24 MB, üst sınır 32 MB.

**Reddedilenler:** Kısmi çıktıyı doğrudan yayın dizinine bırakmak (yarım manifest/varlık riski); ham karoları git'e eklemek (gereksiz depo büyümesi); bütçeyi kaliteyi düşürmeden aşmak.

## ADR-8 — Katman saklama ve GPU sınırı

**Karar:** Albedo, packed height ve normal PNG'lerini RGB; AO ve maskeyi gri+alpha; nehir/sınır katmanını RGBA olarak sakla. 2048/2560/3072 nominal çözünürlükleri belirle; mipmap dâhil tek bölgenin RGBA8 yükünü 24 MiB hedefine sığdırmak için tüm eş çözünürlüklü katmanları 64 px adımla birlikte azalt. 32 MiB üst sınırı mutlak cap'tir. Manifest `resolution` alanı nominal/gerçek genişliği ve bütçe nedenini açıkça kaydeder.

**Gerekçe:** Bölgenin SRTM yüksekliği ve albedo örnekleri kayıpsız kalırken katmanların dosya boyutu küçülür; tek bir detay görünümünün GPU sınırı da build doğrulamasında ölçülür. Bu sıkıştırma ve ölçek tercihi albedo'ya renk derecelendirmesi uygulamaz.

**Reddedilen:** 32 MiB sınırını sessizce aşmak (hedef cihazlarda bellek/basınç riski); albedo ve yükseklik değerlerini kayıplı biçimde sıkıştırmak (ADR-3/5 doğruluğunu düşürür).
