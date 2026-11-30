# MASTER PROMPT — Görsel Üretim (Codex İçin) · PORTRELER

> **Görev:** `GORSEL-PORTRELER.md`'deki **42 portreyi** üret. Her **karakter için TEK portre**;
> bölge/hikâye varyantları aynı portreyi paylaşır. **Sahneler bu aşamada üretilmez** (sonraki faz).
> Çıktı: `public/art/portre/<portraitId>.svg`. Bu iş **kod yazmaz**; yalnızca görsel üretir.

---

## CODEX'E TALİMAT

1. **Önce plan sun:** kaç portre, hangi sırayla, dosya adlandırma ve doğrulama yöntemi. Onay bekle.
2. Portreleri **tek tek** üret (her portre = bir üretim çağrısı). Aynı isteği tekrarlama.
3. Stil çekirdeği **sabit**; yalnızca `[SUBJECT]` değişir. §1 şablonuna birebir uy.
4. **Araç: Recraft plugin (MCP)** — `generate_image`, **vektör modeli** (`recraftv4_vector`).
   Ayrıntı: EK 1.
5. Kaynak sadakati: fiziksel betimleme **yalnız** `GORSEL-PORTRELER.md` ve derleme dosyasından.
   **Uydurma görünüş ekleme.** Soyut/silüet kayıtlar soyut kalır.
6. Hiçbir kod dosyasını değiştirme. Yalnızca `public/art/portre/` altına yeni SVG ekle.

---

## 0) KAPSAM

- **Yalnız portre (1:1).** Sahne (21:9) **şimdilik yok**.
- **Karakter başına tek portre.** Aynı varlığın varyantları (ör. alkarısı: Çukurova/Kemaliye/
  Çemişgezek/Rize cazi) **tek portreyi** paylaşır; farkı sonra sahneler verir.
- **Toplam 42 portre** (`GORSEL-PORTRELER.md` tablosu).

---

## 1) STİL ÇEKİRDEĞİ (sabit — her portrede aynı)

**Seçim:** Gümüş kalem çizgi · **koyu isli parşömen** zemin · **kemik-gümüş** mürekkep · ağır tarama
+ derin siyah gölge · çok az **kül-yeşili** vurgu · **cursed/tekinsiz** atmosfer.

### 1.1 Portre şablonu (1:1)
```
monochrome silverpoint illustration on dark smoked parchment, pale bone-silver pen lines,
heavy cross-hatching and deep black shadows, faint ashen-green accent, cold desaturated palette,
scorched and soot-stained edges dissolving into darkness, strong dark vignette,
ominous cursed atmosphere, low and looming, no halo, no upward gaze,
centered subject, square 1:1 composition, no text, no frame, no modern elements --
[SUBJECT]
```
> `[SUBJECT]` = `GORSEL-PORTRELER.md` tablosundaki **Subject (EN)** metni.
> Özne kompozisyonun merkezinde; tehditkâr/tekinsiz duruş; **kutsal/melek okuması yok**.

### 1.2 Sahne şablonu (21:9) — ERTELENDİ
Bu aşamada kullanılmaz. (Sonraki fazda, hikâyeleri ayırmak için üretilecek.)
```
wide panoramic monochrome silverpoint illustration on dark smoked parchment, pale bone-silver
pen lines, heavy cross-hatching and deep black shadows, faint ashen-green accent, cold desaturated
palette, scorched and soot-stained edges dissolving into darkness, atmospheric gloom,
ominous cursed vignette, no halo, no upward gaze,
wide 21:9 panoramic composition, no text, no hard border, no modern elements --
[SUBJECT]
```

### 1.3 Araç & çıktı biçimi
- **ARAÇ (aktif): Recraft plugin (MCP)** — `generate_image`, **vektör** modeli (`recraftv4_vector`;
  daha ucuz `recraftv2_vector`). Ayrıntı: **EK 1**.
- **Çıktı:** SVG → `public/art/portre/<portraitId>.svg`.
- `<portraitId>` = `GORSEL-PORTRELER.md` tablosundaki kimlik (ör. `portre-bocuk`).
- Oran 1:1; araç farklı döndürürse kare kırp.

---

## 2) KAYNAK

- **Portre listesi:** `GORSEL-PORTRELER.md` (42 satır: portraitId · karakter · kapsam · Subject EN).
- **Derleme (gerçeklik kaynağı):** `anadolu-korku-hikayeleri-derlemesi.md`.
- **Öge/pin gruplaması:** `MASTER-CHANGE-PROMPT-4.md` (EK A).

**Sadakat kuralları (ihlal edilemez):**
- Kaynakta olmayan görünüş, kıyafet, coğrafya veya aksesuar **eklenmez**.
- Soyut/silüet kayıtlar (ör. *Cin*, *Karakoncoloz*, *Çarşamba karısı*, *Mılaketler*, *Ğanim*)
  soyut kalır: gölge/sis/silüet; uydurma yüz/beden yok.
- Modern öğe, fotoğraf, neon, 3D render plastiği **yok**.
- Figürü "kurtarıcı/melek" gösteren hiçbir öğe yok (hale, yukarı bakış, simetrik parlak ışık).

---

## 3) ÜRETİM SIRASI

`GORSEL-PORTRELER.md` tablosu sırasıyla (bölge bölge). Kalibrasyon için **ilk 3**:
`portre-bocuk`, `portre-sucu-kiz`, `portre-alkarisi` → sonra **dur ve onay al**.

---

## 4) KAÇINILACAKLAR (negatif liste)

`colour (ashen-green dışında), warm golden glow, bright cream parchment, sepia ink, watercolour,
oil painting, 3d render, photorealistic, photograph, neon, glossy, plastic, hard rectangular
frame, border, caption, text, letters, watermark, signature, halo, angelic, cheerful,
modern clothing, modern objects, cartoon, anime, chibi, cute, kawaii, cluttered background,
oversaturated`

> Not: zemin **koyu isli parşömen** (koyu sepya-kömür) olabilir; ama **mürekkep kemik-gümüş**,
> **vurgu yalnız kül-yeşili**. Açık krem parşömen ve sıcak altın parlaklık **yasak**.

---

## 5) TUTARLILIK (Style Anchor disiplini)

- 42 portrenin **tamamı** §1.1'deki **aynı** gövde metniyle üretilir; yalnız `[SUBJECT]` değişir.
- Çizgi kalınlığı, kontrast, gölge yoğunluğu ve parşömen rengi tüm sette **tek elden** gibi olmalı.
- Bir portre stil çekirdeğinden saparsa (açık, renkli, kare çerçeveli, "melek") **yeniden üret**.
- Kalibrasyon: ilk 3 portreyi onaylat, gövdeyi sabitle, sonra kalanı üret.

---

## 6) KALİTE KAPILARI (DoD)

- [ ] **42 portre** üretildi; dosya adları `portre-<id>.svg` ve `GORSEL-PORTRELER.md` ile birebir.
- [ ] Tümü **koyu isli parşömen** zemin + **kemik-gümüş** çizgi + ağır tarama; **renk yok** (yalnız kül-yeşili vurgu).
- [ ] Sert çerçeve/kutu **yok**; kenarlar karanlığa yumuşak siniyor.
- [ ] Soyut/silüet kayıtlar soyut; **uydurma görünüş yok**; varyantlar **tek portre**.
- [ ] Metin/imza/filigran **yok**; modern öğe **yok**; **hale/melek okuması yok**.
- [ ] 1:1 oran, tek elden tutarlı.
- [ ] `public/art/portre/` altında eksiksiz; eksik varsa **manifest** ile raporlandı.

---

## 7) TESLİM & MANIFEST

- Portreler: `public/art/portre/<portraitId>.svg`.
- **Manifest** (kod değil, rapor): `public/art/portre/MANIFEST.md` —
  `portraitId | karakter | ✓/✗ | not`.
- Eksik/atlanan portreler ve gerekçeleri manifestte belirtilir.

---

## 8) İLK CEVABIN

Üretim başlamadan önce: (1) parti planı (42, sıra), (2) dosya adlandırma, (3) kalibrasyon için ilk
3 portre, (4) doğrulama yöntemi. Ardından onay bekle.

---

## EK 1 — Recraft plugin (MCP) kullanımı

- Araç: **`generate_image`** (Recraft MCP). Kullanmadan önce aracın şemasını oku (parametre adları
  değişebilir).
- Tipik parametreler: `prompt` = `§1.1 portre gövdesi -- [SUBJECT]`; `model` = **vektör** model
  (`recraftv4_vector`; daha ucuz `recraftv2_vector`); `size`/`aspect_ratio` = `1:1`;
  `style` = `vector_illustration`.
- Çıktı **SVG** → `public/art/portre/<portraitId>.svg`.
- Kalan kredi: `get_user` aracıyla kontrol edilir.
- `@Recraft` mention'ını kullan; ChatGPT'nin kendi (raster) görsel üretimini kullanma.

## EK 2 — Doğrudan HTTP (yedek)

Recraft plugin çalışmazsa:
```
POST https://external.api.recraft.ai/v1/images/generations
Authorization: Bearer $RECRAFT_API_TOKEN
{ "prompt": "<§1.1 gövde> -- <SUBJECT>", "model": "recraftv4_vector",
  "style": "vector_illustration", "size": "1:1", "response_format": "url" }
```
`data[0].url` bir SVG'ye işaret eder → indir → `public/art/portre/<portraitId>.svg`.
(Alternatif: OpenRouter `POST /api/v1/images`, `model: recraft/recraft-v4.1-vector`, `output_format: svg`.)

## EK 3 — Uyarılar
- Recraft vektör modelleri **flat grafik/ikon** için ayarlı; **ince gümüş kalem + tarama** detayını
  birebir vermeyebilir. Kalibrasyonda test et; tutmazsa gövdeyi "fine line etching / cross-hatched
  linework, monochrome, heavy shadow" yönünde sertleştir.
- Vektör modeli **tek SVG** döndürür (katmanlı değil). Katmanlama (bg/subject/foliage) sonraki fazda.
- **Sanat yönü:** tek stil — gümüş kalem + koyu isli parşömen. (`MASTER-PROMPT.md` §7'deki
  "Runeterra yağlıboya" tarifi bu set için geçersiz.)
- **Sahneler ertelendi:** hikâyeleri ayıran sahneler sonraki fazda; şimdi yalnız portreler.
