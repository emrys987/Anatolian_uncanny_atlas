# PROMPT 03 — Gerçek Türkiye Haritası, Runeterra Tarzı  ⭐ (en önemli)

> Kapsanan istek: **(3)** Mevcut harita tamamen yanlış ve istenen stilde değil. **Gerçek**
> Türkiye haritası oluşturulup **Runeterra haritası tarzında** üretilecek. Bu, **döngüler ve
> karşılaştırmalarla** sağlanacak.

## Görev
Bu projede **önce detaylı bir plan sun**, onay bekle, sonra uygula.

Amaç: `AtlasMap`'teki elle yazılmış kaba poligonu, **gerçek Türkiye coğrafyasına sahip** ve
**League of Legends Runeterra Interactive Map** estetiğinde bir 3D topografik haritayla
değiştirmek. Doğruluk, bir **doğrulama döngüsü + otomatik karşılaştırma** ile garanti edilir.

## Mevcut sorun (tespit)
- `src/components/AtlasMap.tsx` → `turkeyOutline` (23–32. satırlar): düz çizgilerle bağlanmış
  ~46 noktalı uydurma bir poligon. Ege kıyısı, Trakya, Boğazlar, Karadeniz girinti-çıkıntısı,
  adalar ve göller yok → silüet **yanlış**.
- Projeksiyon `toWorld` (19–21. satır): `[(lng-35)*0.63, (lat-39)*1.03]` — enlem ölçeği
  düzeltmesi yok → şekil bozuk (gerçekte boylam dereceleri enleme göre daralır).
- Kabartma: 12 statik `ridgeTriangles` (34–47. satır) — gerçek dağ sıralarıyla ilgisi yok.

## Gereksinimler

### 1) Gerçek geometri kaynağı
- Türkiye sınırını **gerçek GeoJSON**'dan al ve projeye vendor et:
  `src/data/geo/turkey.geo.json` (kaynak + lisans notu dosyanın başında yorumla).
  Önerilen kaynaklar: Natural Earth `ne_10m_admin_0_countries` (TUR) veya `world-atlas` /
  `geojson` paketindeki Türkiye poligonu. Daha yüksek çözünürlük istersen Natural Earth 1:10m.
- Opsiyonel çekme script'i: `scripts/fetch-geo.mjs` (çıktı **commit'lenir**; script başarısız
  olursa mevcut dosyaya dokunmaz).
- Mümkünse koru: **Trakya**, **İstanbul/Çanakkale Boğazları**, **Marmara adaları**, Ege kıyı
  girintileri. Adalar opsiyonel; en az ana kara doğru olmalı.

### 2) Bölge sınırları / maskeleri
- 7 bölge için `src/data/geo/regions.geo.json` (gerçek idari bölge sınırı yoksa makul
  yaklaşım). Amaç: **biyom boyama** ve arma konumu. Kesin idari sınır şart değil; bölge
  merkezleri + Voronoi/yakınlık ile maske üretmek yeterli.

### 3) Ortak projeksiyon (tek doğruluk kaynağı)
- `src/map/projection.ts`: tutarlı bir projeksiyon. Öneri: **equirectangular + `cos(lat)`
  düzeltmesi** veya gerçek **Mercator**. `toWorld(lat,lng) → [x,y]` ve tersi buradan gelir.
- `AtlasMap` de, ileride parşömen açılışı da **aynı** projeksiyonu kullanır. İki yerde
  kopyalanmaz.

### 4) 3D geometri
- `src/map/buildTurkeyGeometry.ts`: GeoJSON ring'lerinden (`Polygon`/`MultiPolygon`, delikler
  dahil) `THREE.Shape` → `ExtrudeGeometry` (relief kalınlığı + hafif bevel). Ayrı bir
  **üst yüzey** (landmesh) ve **kıyı hattı** (`LineLoop`) üretir.
- **Sadeleştirme:** Douglas–Peucker ile köşe sayısını düşür (perf), ama IoU hedefini koruyacak
  şekilde — sadeleştirme toleransı doğrulama döngüsüyle seçilir (aşağıda).

### 5) Terrain (kabartma)
İki yaklaşımdan birini seç ve planında gerekçelendir:
- **(a) DEM** varsa düşük çözünürlüklü yükseklik haritası → vertex displacement.
- **(b) Prosedürel (önerilen):** çok oktavlı fBm noise + **bölge bazlı genlik**:
  - Doğu Anadolu / Karadeniz / Akdeniz → yüksek, engebeli.
  - İç Anadolu → düz tuzla, alçak.
  - Güneydoğu → orta yüksek plato.
  - Ege → orta, parçalı sırtlar.
- Dağ sıraları kabaca **gerçek yerlerde** olsun: Toroslar (güney), Kuzey Anadolu Dağları
  (kuzey), Doğu'daki yüksek volkanik kuşak. Bölge genliği + yönlü (anisotropik) noise ile yaklaş.
- **Kıyı şelfi/batimetri:** deniz tabanı için negatif yükseklik + eş-derinlik çizgileri.

### 6) Runeterra stili (master prompt Bölüm 3 ile birebir)
- **Deniz:** `#060e12` → `#0c1d24`; yavaş sürüklenen **deniz-sisi** katmanı; soluk **batimetri**
  eş-çizgileri; kenar **vinyeti**; pusula filigranı (HUD pusulasından ayrı, zeminde).
- **Biyom renkleri:** Marmara koyu-zümrüt/pus · Ege zeytin-slate · Akdeniz koyu Toros ·
  İç Anadolu altın-okra · Karadeniz sisli koyu çam · Doğu Anadolu kar/gri-slate ·
  Güneydoğu kehribar-kireç. (Master prompt Bölüm 3.3 tablosu.)
- **Painterly/gravür doku:** hafif `bump`/`normal`, kontur çizgileri, `fog`, mistik ışık
  (mevcut `ambientLight`/`directionalLight`'ı yeniden ayarla; sıcak altın + soğuk teal karşıtlığı).
- **Sınır hattı:** antik altın `#c8aa6e` (`LineLoop`).
- **Armalar ve pinler:** yeni projeksiyonla doğru konumlara oturur; pin'ler `folkloreData.geo`
  (lat/lng) ile yerleşir — projeksiyon düzelince kendiliğinden doğru olur.

### 7) DÖNGÜ + KARŞILAŞTIRMA (kritik — istek burada karşılanır)
`scripts/verify-turkey-map.mjs` + `package.json`'a `"map:verify"` script'i:
1. **Referans maske:** gerçek Türkiye poligonunu bir raster ızgaraya (örn. 512×256) doldur → `A`.
2. **Üretilen maske:** haritanın kullandığı kara poligonunu (sadeleştirme sonrası) aynı ızgaraya
   doldur → `B`.
3. **IoU** = `|A∩B| / |A∪B|`. **Hedef: ≥ 0.97.**
4. **Döngü:** Douglas–Peucker toleransını kaba→ince tara; IoU ≥ 0.97'yi geçen **en düşük köşe
   sayılı** sürümü seç (perf). Yakınsamazsa toleransı artır, raporla.
5. **İkincil metrikler:** kıyı uzunluğu oranı, aspect/bounding-box, ve şu referans noktaların
   kara içinde kalması: İzmir, İstanbul, Antalya, Trabzon, Van, Mardin, Samsun.
6. Eşik altındaysa **başarısız çıkış kodu**; her adımı konsola raporla.
7. **Görsel karşılaştırma (isteniyor):** dev sunucusunu başlatıp (Playwright / `webapp-testing`)
   haritanın kare görüntüsünü al; referans Türkiye silüetiyle **piksel-diff / SSIM** uygula;
   döngüde seed ve sadeleştirme ayarlarını iyileştirip tekrar karşılaştır. Sonucu raporla.

### 8) Entegrasyon
- `AtlasMap.tsx` yeni `projection` + `buildTurkeyGeometry` kullanır; `turkeyOutline` ve
  `ridgeTriangles` **kaldırılır**.
- Region crest'leri gerçek bölge merkezlerine göre; `src/data/regions.ts` konumları güncellenir.
- Mevcut interaksiyonlar korunur: `<Html>` medalyon pin'ler, pin kümeleri, `MapControls`,
  damped fly-to, `frameloop="demand"`, `reduce motion` davranışı, WebGL error boundary.

### 9) Performans
- Sadeleştirilmiş ama IoU hedefli geometri; terrain düşük-çokgenli; hedef 60fps.
- Geometri/materyal `dispose` edilir; `useFrame` içinde `setState` yok.

## Kabul kriterleri
- `npm run map:verify` çıkar ve **IoU ≥ 0.97** ile **geçer**.
- Silüet görsel olarak **gerçek Türkiye**; Ege kıyısı, Trakya, Boğazlar, Karadeniz, Güneydoğu doğru.
- Estetik master prompt Bölüm 3 (renk/ışık/doku) ile tutarlı; Runeterra hissi.
- Pin'ler doğru illerde; arma konumları bölge merkezlerinde.
- Projeksiyon tek modülden; eski poligon/projeksiyon kodunda kalmadı.
- `npx tsc -b` temiz · `npm test` yeşil · yeni `tests/map-geometry.test.ts`
  (IoU + referans noktalar + sadeleştirme kapısı) · `npm run data:check` geçer.

## Sunulacak plan (onay için)
1. Geo kaynağı ve vendor edilecek dosyalar.
2. Projeksiyon seçimi ve formülü.
3. Sadeleştirme + IoU döngüsünün tasarımı ve eşikleri.
4. Terrain yaklaşımı ((a) DEM mi (b) prosedürel mi) ve gerekçesi.
5. Shader/materyal planı (deniz, sis, batimetri, kontur).
6. Entegrasyon ve test planı.

## Kullanılacak skill'ler (plan aşamasında oku)
`threejs-r3f`, `threejs-scene`, `threejs-shaders`, `threejs-spatial-data`, `r3f-best-practices`,
`three-best-practices`, `web3d-webgl`, `algorithmic-art` (prosedürel doku/desen).
