# Görsel Karakter & Tema Ağacı — Anadolu'nun Tekinsiz Haritası

> **Amaç:** 71 kaydın **tamamı** için, görsel üretimde kullanılacak *konu (tema)* listesi.
> Ağaç: **Bölge → Öge/karakter (pin) → Hikâye → görsel konu**.
> Bu dosya, `MASTER-PROMPT-GORSEL-URETIM.md` ile birlikte kullanılır.

## Stil çekirdeği (sabit — her görselde aynı)

**Seçim:** Gümüş kalem çizgi · **koyu isli parşömen** zemin · **kemik-gümüş** mürekkep · ağır
tarama + derin siyah gölge · çok az **kül-yeşili** vurgu · **cursed/tekinsiz** atmosfer.

**Portre (1:1) — sabit gövde:**
> monochrome silverpoint illustration on dark smoked parchment, pale bone-silver pen lines,
> heavy cross-hatching and deep black shadows, faint ashen-green accent, cold desaturated palette,
> scorched and soot-stained edges dissolving into darkness, strong dark vignette,
> ominous cursed atmosphere, low and looming, no halo, no upward gaze,
> centered subject, square 1:1 composition, no text, no frame, no modern elements

**Sahne (21:9) — sabit gövde:**
> wide panoramic monochrome silverpoint illustration on dark smoked parchment, pale bone-silver
> pen lines, heavy cross-hatching and deep black shadows, faint ashen-green accent, cold desaturated
> palette, scorched and soot-stained edges dissolving into darkness, atmospheric gloom,
> ominous cursed vignette, no halo, no upward gaze,
> wide 21:9 panoramic composition, no text, no hard border, no modern elements

**Değişken:** `[SUBJECT]` (aşağıdaki tablolarda). Prompt = `gövde + [SUBJECT]`.

**Dosya adı:** portre `public/art/<id>.svg` · sahne `public/art/<id>-scene.svg`.

**Sadakat:** Fiziksel betimleme **yalnız kaynaktan**. Kaynak görünüş vermiyorsa → `(soyut/silüet)`.

---

## 1. Marmara ve Trakya

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Bocuk | Bocuk | `marmara-trakya-bocuk` | Beyaz çarşaflı, iri ve çelimsiz insansı; dondurucu kış gecesi; arkada kabak feneri ışığı | a tall gaunt humanoid draped in ragged frost-white linen sheets standing in a frozen Thracian winter night, faint pumpkin lantern glow behind |
| Bocuk | Bocuk karısı / Bocuk cadısı | `marmara-trakya-bocuk-karisi-bocuk-cadisi` | Kadın biçimli cadı; loş ahırda bir ineğe eğilmiş, sağıyor; soğuk kış havası | a gaunt witch-woman in a dim barn at night, leaning over a cow and milking it, cold winter air |
| Cin | Cin | `marmara-trakya-cin` | Görünmez/karanlıklı erkek ruh; tekinsiz köy gecesi `(soyut/silüet)` | a shadowy male spirit in a dim Anatolian village at night, unseen and oppressive |
| Peri | Peri | `marmara-trakya-peri` | Güzel, şen, oynak genç kız ruhu; ay ışıklı çayır | a beautiful playful young woman spirit with flowing hair in a moonlit meadow, faintly luminous |
| Hortlak | Hortlak | `marmara-trakya-hortlak` | Mezardan doğrulan kefenli ölü; sisli mezarlık `(soyut/silüet)` | a shrouded corpse rising from a grave at night, mist over a graveyard |
| Karakoncoloz | Karakoncoloz | `marmara-trakya-karakoncoloz` | Adlandırılamayan kötücül gölge; mezarlık eşiği `(soyut/silüet)` | an unnamed malevolent shadow lingering at the edge of a graveyard at night, indistinct |
| Çarşamba karısı | Çarşamba karısı | `marmara-trakya-carsamba-karisi` | Peçeli, kadınsı, kötücül figür; gece yürüyüşü `(soyut/silüet)` | a veiled sinister female figure walking at night, indistinct |

## 2. Ege

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Markut / Marsık | Markut | `ege-markut` | Siyah insanımsı varlık; parlayan tandırın üstünde, elinde sepet; gece | a black humanoid figure perched above a glowing tandır oven, holding a basket, night |
| Markut / Marsık | Marsık | `ege-marsik` | Siyah insanımsı varlık; köy evinde tandırın yanında çömelmiş | a black humanoid figure crouching beside a tandır oven in a village house at night |
| Andık | Andık | `ege-andik` | Yarı insanımsı yaratık; karanlık pencereden içeri bakar; ağzından kötü koku | a half-human creature with a horse-like head peering through a dark window at night, foul mist |
| Cin | Cin | `ege-cin` | Görünmez, pis/terk edilmiş mekânlarda; soyut `(soyut/silüet)` | a formless unseen presence in a dark abandoned place, oppressive |
| Heybeli / Aynalı | Heybeli / Aynalı | `ege-heybeli-aynali` | Suskun, insana benzeyen varlık; bacadan ocağa iner; is/kurum | a silent humanoid figure descending a chimney into a dim hearth, soot, wordless |
| Maykıl | Maykıl | `ege-maykil` | Siyah giyinen, yüzü görünmeyen, uçan papaz; eski ören yeri | a faceless priest in black robes levitating above ancient ruins, a dark old Anatolian site |
| Sucu Kız | Sucu Kız | `ege-sucu-kiz` | Uzun saçlı, solgun yüzlü genç kız; taş sarnıçtan (avgan) çıkıyor; soğuk sis | a pale long-haired maiden emerging from a stone cistern (avgan), wet dark hair, cold mist |
| Sarıklı Sultan / Uzun Sultan | Sarıklı Sultan | `ege-sarikli-sultan-uzun-sultan` | Uzun boylu genç kız silüeti; kırmızı fes, uzun sopa; kutsal orman | a tall girl-silhouette with a red fez holding a long staff in a dark sacred forest |
| Şeytan | Şeytan | `ege-seytan` | Boynuzlu, sivri kulaklı, yarasa kanatlı, toynaklı yakışıklı figür; ıssız yer | a handsome horned demon with pointed ears, bat wings and hooves in a desolate place |
| Ejderha / Evran | Ejderha / Evran | `ege-ejderha-evran` | Kıvrılmış ejderha/yılan (evran); karanlık Denizli manzarası | a coiled dragon-serpent (evran) in a dark Denizli landscape |
| Cadı / Hortlak ⚠️ | Cadı / Hortlak | `ege-cadi-hortlak` | Cadı ve dirilmiş ölü karşılaştırmalı silüet `(soyut/silüet)` | a comparative silhouette of a witch and a risen corpse |
| Çingene / Bohçacı | Çingene / Bohçacı | `ege-cingene-bohcaci` | Bohça taşıyan göçer figür; alacakaranlık yol; uğursuz | a wandering nomad carrying a bundle (bohça) at dusk on a lonely road, ominous |
| Arap Mustafa | Arap Mustafa | `ege-arap-mustafa` | Sırtında heybe taşıyan, uzun boylu, esmer yabancı; ıssız yol | a tall dark-skinned stranger with a satchel (heybe) on his back, lonely road |
| Organcı / Böbrekçi | Organcı / Böbrekçi | `ege-organci-bobrekci` | Yüzsüz modern yabancı; şehir ara sokağı `(soyut/silüet)` | a faceless modern stranger lurking in a city alley, ominous |

## 3. Akdeniz

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Alkarısı (Çukurova) | Çukurova alkarısı: lohusa ve bebeği hedefleyen | `akdeniz-cukurova-alkarisi-lohusa-ve-bebegi-hedefleyen-gece-varligi` | Çirkin kadın varlık; uyuyan lohusa ve yeni doğan üstünde; soğan, ayna, tarak, kapalı su kapları | a hideous female night spirit looming over a sleeping mother and newborn, red cloth, onions, mirror and sealed water jars |
| Alkarısı (Çukurova) | İğneyle yakalanan alkarısı | `akdeniz-cukurova-da-igneyle-yakalanan-alkarisi-ve-yedi-yillik-hizmet` | İnsan görünümünde, göğsünde iğne; kuyu başında; çocuk iğneyi çeker; su kana bulanır | a captured alkarısı in human form with a needle in her chest, beside a well, a child pulling the needle out, water turning to blood |
| Alkarısı (Çukurova) | Alkuşu / kuşboğması | `akdeniz-cukurova-alkusu-kusbogmasi-suya-boncuk-atan-kus` | Koyu kırmızı tüylü kuş; kil su kabının üstünde; suya parlayan boncuk bırakıyor; loş oda | a dark crimson-feathered bird hovering over a clay water pitcher, dropping a glowing bead into the water, dim adobe room |
| Albasması / Kırk basması | Çukurova kırk basması | `akdeniz-cukurova-kirk-basmasi-erkek-tanigin-kisisel-gece-deneyimi` | Kısa boylu kırk erkek; uyuyan adamı yataktan çekiyor; boğucu baskı | many short stocky men pulling a sleeping man from his bed at night, oppressive weight |
| Albıs | Osmaniye/Sumbas albıs | `akdeniz-osmaniye-sumbas-cevresinde-albis-genc-kiza-musallat-olan-varlik` | Genç kıza musallat olan soluk varlık; hastalık `(soyut/silüet)` | a faint malevolent presence looming over a young unmarried girl, sickness |
| Hortlak | Adana-Ceyhan hortlağı | `akdeniz-adana-ceyhan-hortlagi-mezardan-donen-yerel-olu` | Mezardan kalkan, gece dolaşan ölü `(soyut/silüet)` | a dead man risen from his grave walking at night |
| Cin / Peri (külliyat) ⚠️ | Adana memoratları külliyatı | `akdeniz-adana-memoratlari-kulliyati-cin-peri-karsilasmalari-icin-dogrulanabilir-ama-ayrintisi-erisilemeyen-kaynak` | Cin/peri karşılaşması; karanlık Anadolu mekânı `(soyut/silüet)` | an abstract jinn-and-fairy encounter in a dark Anatolian place |

## 4. İç Anadolu

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| At binen varlık / Yaban adamları | Yaban adamları | `ic-anadolu-yaban-adamlari` | İri, kıllı yaban adamları; atların sırtına katranla yapışmış; ay ışıklı sazlık | giant shaggy wild men stuck with pine tar on the backs of sweating horses beside moonlit reeds |
| At binen varlık / Yaban adamları | At binen cin | `ic-anadolu-at-binen-cin` | Görünmeyen binici; at; örülü yele, katran (özne at) | an unseen night rider troubling a horse, braided mane, tar on the saddle |
| Tanrı misafiri / ermiş | Tanrı misafiri / ermiş | `ic-anadolu-tanri-misafiri-ermis` | Yolcu, köy odasında yemek yer; ceketinden lokma düşüyor; kış gecesi | a holy traveler eating in a village guest room, morsels of bread falling from his coat, winter night |
| Şahmeran | Şahmeran | `ic-anadolu-sahmeran` | Yılanların başı kayanın üstüne sıvı kusuyor; sarı inek süt akıtıyor; hasta köylü | the serpent queen pouring a liquid on a rock while a yellow cow pours milk over it, a sick man waiting |
| Hortlak/Cadı/Obur (söz) | Söz varlığı | `ic-anadolu-hortlak-hartlah-hirtlak-obur-ubur-cadi-goncolos-koncalis-concolos-karakoncolos` | Hortlak, cadı, obur, karakoncolos karışık silüet `(soyut/silüet)` | a composite silhouette of hortlak, witch, obur and karakoncolos |
| Enkebit ⚠️ | Enkebit | `ic-anadolu-enkebit` | Altın fesli varlık; sağ avucunun ortası delik; uyuyanın boğazını sıkıyor | a choking spirit wearing a golden fez, the center of its right palm a hole, pressing a sleeper's throat |
| Hınkır Munkur ⚠️ | Hınkır Munkur | `ic-anadolu-hinkir-munkur` | İnsana benzer yaratık; göbeğinde yavru; kurbanı boğuyor `(soyut/silüet)` | a humanoid monster carrying its offspring in its belly, strangling a victim |
| Alkarısı / Albastı ⚠️ | Alkarısı, albastı | `ic-anadolu-alkarisi-albasti` | Lohusaya musallat; ciğer tehdidi `(soyut/silüet)` | an alkarısı looming over a new mother, liver threat |

## 5. Karadeniz

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Alkarısı / Cazi | Rize cazi / cazikarısı | `karadeniz-rize-cazi-cazikarisi-lohusa-ve-yeni-dogan-cevresindeki-saldirgan-disi-varlik` | Doğum evinin eşiğinde dişi tehdit; sis `(soyut/silüet)` | a female threat at the threshold of a birthing house at night, mist |
| Alkarısı / Cazi | Alkarısı / albasması / albız | `karadeniz-alkarisi-albasmasi-albiz-dogu-karadeniz-de-cadidan-ayrilan-logusa-tehdidi` | Loğusaya çöken varlık; karanlık puslu ev `(soyut/silüet)` | an alkarısı looming over a confined mother in a dark misty house |
| Cadı / Cazu / Obur | Giresun Çepni | `karadeniz-giresun-cepni-varyanti-cadi-cazu-cazi-oburun-yeni-doganin-cigerine-veya-kalbine-yonelmesi` | Kocakarı (cadı/obur); yeni doğanın ciğerine/kalbine eğilmiş; loş oda | a hag leaning over a newborn to take its liver or heart, dim room |
| Cadı / Cazu / Obur | Trabzon Çarşıbaşı | `karadeniz-trabzon-carsibasi-varyanti-dogum-sonrasi-cadi-obur-tehdidi` | Yeni doğana musallat kocakarı; karanlık ev `(soyut/silüet)` | a hag threatening a newborn in a dim house at night |
| Cadı / Cazu / Obur | Bayburt | `karadeniz-bayburt-varyanti-cadi-obur-adlarinin-dogum-ve-yavru-olumu-cevresindeki-kullanimi` | Yavruya musallat kocakarı; karanlık köy evi `(soyut/silüet)` | a hag over a newborn in a dark village house |
| Cadı / Cazu / Obur | Artvin | `karadeniz-artvin-varyanti-cadi-oburun-insan-ve-hayvan-yavrusuna-musallat-olmasi` | İnsan ve hayvan yavrusuna musallat kocakarı `(soyut/silüet)` | a hag over a newborn human and animal in a dark house |
| Cin ve Peri | Cin ve peri karşılaşmaları | `karadeniz-cin-ve-peri-karsilasmalari-tekinsiz-yer-ihlal-ve-ceza-motifi` | Tekinsiz yerde görünmez cin/peri; sis `(soyut/silüet)` | unseen jinn and fairies at a haunted place, mist |
| Congolos / Karakoncolos ⚠️ | Congolos / goncolos | `karadeniz-congolos-goncolos-karakoncolos-belgelenen-ad-sinirli-karadeniz-ayrintisi` | Kış gecesi eşikte korku varlığı; belirsiz `(soyut/silüet)` | a winter-night bogey at a dark doorstep, indistinct |
| Tekinsiz mekân (yer) | Tekinsiz mekân memoratları | `karadeniz-tekinsiz-mekan-memoratlari-dogu-karadeniz-de-yerin-korku-uretmesi` | Eşik mekân: puslu kaynak, yaşlı ağaç, mağara, ıssız yol; alacakaranlık | an ominous threshold place: a misty spring, old tree, cave and lonely path at dusk |
| Su kültü (yer) | Giresun su kültü | `karadeniz-giresun-su-kultu-ve-su-cevresindeki-sinir-kacinma-motifleri` | Kutsal su kaynağı; ritüel sunular; sis | a sacred spring with ritual offerings, water cult, mist |

## 6. Doğu Anadolu

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Alkarısı (Doğu) | Alkarısı / Albastı genel | `dogu-anadolu-alkarisi-albasti-dogu-anadolu-daki-genel-varyant` | Uzun boylu, uzun parmaklı-tırnaklı, dağınık saçlı, çirkin, kırmızı giysili; su başı/ağaçlık; ters ayak | a tall ugly alkarısı with long clawed fingers, disheveled hair, red garments and backward feet, near water and trees |
| Alkarısı (Doğu) | Erzincan–Kemaliye alkarısı | `dogu-anadolu-erzincan-kemaliye-alkarisi-firat-karasu-su-varligi` | Uzun saçlı, uzun memeli; Fırat kıyısında; sesi duyulur; erkeklerden korkar | a long-haired, long-breasted alkarısı by the Euphrates river, calling out, afraid of men |
| Alkarısı (Doğu) | Tunceli–Çemişgezek alkarısı | `dogu-anadolu-tunceli-cemisgezek-alkarisi-yasli-ve-cirkin-kadin` | Yaşlı ve çirkin kadın; doğum eşiği `(soyut/silüet)` | an old ugly alkarısı woman at a birthing threshold |
| Kara-kura | Kara-kura | `dogu-anadolu-kara-kura-erzurum-erzincan-da-lohusanin-cigerini-goturen-varlik` | Kedi büyüklüğünde, keçiye benzeyen yaratık; lohusanın üstüne çöker, ciğerini alır | a goat-like creature the size of a cat pressing on a new mother, stealing her liver |
| Kamos / Karabasan | Kamos | `dogu-anadolu-kamos-harput-ta-uyuyanin-uzerine-coken-gece-varligi` | Börklü gece varlığı (iri ya da cüce); yalnız uyuyanın üstüne çöker; yanında kara kedi | a night creature with a felt börk cap pressing on a lone sleeper, a black cat nearby |
| Kamos / Karabasan | Ağırlık / Karabasan | `dogu-anadolu-agirlik-karabasan-bingol-de-olaganustu-varlik-ve-uyku-korkusu` | Uyuyanın üstüne çöken ağırlık; hareket/ses yok `(soyut/silüet)` | an oppressive invisible weight on a sleeper, unable to move or cry out |
| At binen cin | At binen cin | `dogu-anadolu-at-binen-cin-caferi-turkleri-arasinda-gece-ati-yoran-varlik` | Görünmeyen binici; at; örülü yele, zift (özne at) | an unseen night rider troubling a horse, braided mane, tar |
| Mılaketler | Mılaketler | `dogu-anadolu-milaketler` | Görünmez musallat/hastalık; soyut `(soyut/silüet)` | invisible demonic affliction, oppressive, abstract |

## 7. Güneydoğu Anadolu

| Öge (pin) | Hikâye | id | Konu (TR) | Subject (EN) |
|---|---|---|---|---|
| Cin (musallat) | Evi ele geçiren cinler | `guneydogu-anadolu-evi-ele-geciren-cinler-ve-ezanla-kaybolan-baba-figuru` | Aile damda şafak vakti; kadın damı yol sanıyor; görünmez cinler; ezan sesi | a family on a rooftop at dawn, a woman walking the roof seeing it as a road, unseen jinn, ezan sound |
| Cin (musallat) | Nusaybin'de yeni gelinin kıyafetleri | `guneydogu-anadolu-nusaybin-de-yeni-gelinin-kiyafetlerini-kirleten-cinler` | Tertemiz katlanmış gelin giysileri leke içinde; uzun çengelli iğne; loş oda | a bride's neatly folded clothes found stained, a long safety pin, dim room |
| Cin (musallat) | Başkavak'ta yaralı kız | `guneydogu-anadolu-baskavak-ta-yarali-kiz-ve-demirden-korkan-cinler` | Açıklanamayan yaralarla kaplı kız; odada tüfek ve av tüfeği | a girl covered in unexplained wounds, rifles and a shotgun on the wall of a room |
| Cin (musallat) | Kur'an'ın yanında susan cinler | `guneydogu-anadolu-kur-an-in-yaninda-susan-ve-cengelli-igneyle-yakalanan-cinler` | İki duman/is gibi cin; masada Kur'an; çengelli iğne; nefessiz uyanan kadın | two smoke-like spirits in a room, a Quran on a table, a safety pin, a woman waking breathless |
| Cin (musallat) | Lohusanın gölge tarafından ele geçirilmesi | `guneydogu-anadolu-lohusanin-koyunlar-arasindaki-golge-tarafindan-ele-gecirilmesi` | Koyun sürüsü arasında gizlenen gölge; yeni anne `(soyut/silüet)` | a shadow hiding among a flock of sheep, a new mother seized |
| Cin (musallat) | Tandıra sıcak su döken kadın | `guneydogu-anadolu-tandira-sicak-su-doken-kadinin-carpilmasi` | Kadın tandıra sıcak su döküyor; duman ve evi saran yangın | a woman pouring hot water into a tandır, smoke and fire spreading through a house |
| Cin (musallat) | Ayı kılığındaki cin | `guneydogu-anadolu-ayi-kiligindaki-cinin-magaraya-kacirdigi-kiz` | Ayı kılığında cin; güzel kızı karanlık mağaraya taşıyor; dışarıda yaşlı âlim dua ediyor | a bear-shaped jinn carrying a beautiful girl into a dark cave, an old scholar praying outside |
| Mir Osman | Mir Osman'ın ebe kaçırması | `guneydogu-anadolu-mir-osman-in-dogum-icin-ebe-kacirmasi` | Ters ayaklı cinlerin miri; insan ebe; şafakta altına dönen soğan kabukları | a jinn lord with backward feet in a dark village, a human midwife, onion skins turning to gold at dawn |
| Mir Osman | Mir Osman ve çift kısmet | `guneydogu-anadolu-mir-osman-ve-nusaybin-in-cift-kismet-i` | Ziyaret edilen türbe; şıllik (yassı ekmek) sunusu; şehir üstünde bolluk; alacakaranlık | a revered tomb visitation with flatbread offerings, abundance over a city at dusk |
| Hacire | Atın yelesini ören Hacire | `guneydogu-anadolu-atin-yelesini-oren-hacire-adli-disi-cin` | Dişi cin; eski evin altındaki ahırda atın yelesini örüyor; ateş ışığı | a female jinn braiding a horse's mane in a stable under an old house, firelight |
| Pirabok | Pirabok'un Fırat'a dönüşü | `guneydogu-anadolu-pirabok-un-firat-a-donusu-ve-cin-ailesi-tarafindan-parcalanmasi` | Dişi cin; Fırat kıyısında; adam onu suya bırakıyor; su beyaz ve kanlı | a female jinn by the Euphrates, a man releasing her into the water, the water turning white and bloody |
| Ğanim | Ğanim | `guneydogu-anadolu-ganim-hamile-kadinlara-ve-insanlara-dadanan-disi-varlik` | Hamile kadına dadanan dişi varlık `(soyut/silüet)` | a female jinn hovering near a pregnant woman |
| Şevresk | Şevresk | `guneydogu-anadolu-sevresk-in-gece-kapi-calmasi-ve-odunlarin-sicramasi` | Gece yarısı yerde zıplayan iki odun; siyah evler; kapı çalınması | two pieces of firewood bouncing on the ground at night, black houses, a door knocking |
| Kedi biçimli mezar bekçisi | Kedi biçimli mezar bekçisi | `guneydogu-anadolu-kedi-bicimli-mezar-bekcisi` | Siyah kedi; bir göz bebeği dik, biri yuvarlak; duvarda kıpırdamadan bakıyor | a black cat with one slit and one round pupil watching motionless on a wall above a dig |
| Mir Arap / Sandık | Mir Arap'ın sandığı | `guneydogu-anadolu-mir-arap-in-sandigi-ve-hazineyi-koruyan-yilan` | Gömülü hazine sandığı; onu koruyan yılan; karanlık mahzen | a buried treasure chest guarded by a serpent, an unopened chest in a dark vault |
| Falcı cini | Erkek sesiyle büyü bozan falcı | `guneydogu-anadolu-erkek-sesiyle-buyu-bozan-falci-ve-gorunmeyen-yardimci` | Falcı bulguru ovalıyor; yazılı kâğıt; kaybolan para; görünmeyen erkek sesi | a fortune-teller rubbing bulgur, a written paper and a coin vanishing, an unseen male voice |
| Serçe ruhlar | Ölen çocukların serçe olarak dönüşü | `guneydogu-anadolu-olen-cocuklarin-serce-olarak-donusu` | Okul avlusunda küçük serçeler; başını kaldırıp bakıyor; hüzünlü ışık | small sparrows on a schoolyard ground looking up, a soft sorrowful light |

---

## Sayım & kontrol

- **Toplam 71 kayıt** — 7 bölge. Her kayıt için **2 görsel** (portre + sahne) = **142 görsel**.
- **Soyut/silüet** işaretliler kaynakta görünüş vermiyor; soyut kompozisyon kurulur, **uydurma beden tarifi yok**.
- ⚠️ = düşük güvenli/karşılaştırmalı kayıt; görsel üretimde öncelik düşük tutulabilir.
- Dosya adları kayıt `id`'sidir: `public/art/<id>.png` (portre), `public/art/<id>-scene.png` (sahne).
