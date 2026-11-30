# Anadolu'nun Tekinsiz Haritası

Etkileşimli **3D folklorik irfan haritası** ve dijital **grimoire** uygulaması.
Anadolu'nun tekinsiz anlatılarını (memorat, efsane, halk inanışı) League of Legends
Runeterra haritası estetiğiyle gezilebilir kılan bir web deneyimi.

> Bu klasör projenin köküdür. Geliştirme **Codex** ile bu dizin içinde yapılır.
>
> 📜 **Tek yetkili brief:** [`MASTER-PROMPT.md`](./MASTER-PROMPT.md)
> 🗃️ **Veri kaynağı:** `anadolu-korku-hikayeleri-derlemesi.md` (7 bölge · 71 kayıt)

## Kurulum

### 1. Ajan skill'lerini indir (tek komut)

```bash
bash install-skills.sh
```

Bu komut, bu proje için derlenmiş 3D / Motion / Tasarım / React skill'lerini
skills.sh'ten indirip `.agents/skills/` altına kurar ve Codex'in bunları
otomatik görmesini sağlar. Detaylar ve gerekçeler: **[`SKILLS.md`](./SKILLS.md)**.

### 2. Proje iskeletini kur

```bash
npm create vite@latest . -- --template react-ts
npm install
npm install three @react-three/fiber @react-three/drei framer-motion lucide-react
npm install -D tailwindcss @tailwindcss/postcss postcss autoprefixer
```

## Teknoloji yığını

| Katman | Teknoloji |
|---|---|
| Çekirdek | React 18+ · TypeScript (strict) · Vite |
| Stil | Tailwind CSS · Cinzel / Cormorant Garamond · Crimson Pro / Inter |
| 3D | `three` · `@react-three/fiber` · `@react-three/drei` |
| Motion | `framer-motion` |
| Ses | Web Audio API (prosedürel, harici dosya yok) |
| İkonlar | `lucide-react` |
| Durum | `useReducer` + `localStorage` |

## Önerilen klasör yapısı

```
src/
├── types/folklore.ts              # katı TypeScript arayüzleri
├── data/folkloreData.ts           # derleme dosyasından yapılandırılmış veri
├── context/MapReducer.tsx         # useReducer ile merkezi durum
├── components/
│   ├── map/                       # 3D Türkiye terrain, bölge armaları, pin'ler, ley-lines
│   ├── grimoire/                  # 3D sayfa-çeviren kitap, SeamlessPageIllustration
│   │   └── LivingArtwork.tsx
│   └── hud/                       # filtreler, saha defteri, ses düğmesi
└── audio/                         # Web Audio prosedürel ambiyans/SFX
public/art/                        # .webp/.png portreler (drop-in)
```

## Renk paleti (Runeterra)

| Rol | Renk |
|---|---|
| Derin deniz arka plan | `#060e12` → `#0c1d24` |
| Antik altın | `#c8aa6e` · `#785a28` · `#f0e6d2` |
| Obsidyen panel | `rgba(10, 18, 24, 0.88)` + `backdrop-blur` |
| Deri kapak / parşömen | `#141210` · `#e8dec8` |

## Çalıştırma

```bash
npm run dev      # geliştirme sunucusu
npm run build    # üretim derlemesi
npm run preview  # derlemeyi önizle
```

## Terrain kaynakları

Harita dokularını `npm run geo:heightmap` ile üret. `assets/dem/` içine kaynak yükseklik rasterı eklenmediyse uyarı verilir ve görsel amaçlı yaklaşık kabartma kullanılır; bu çıktı gerçek ölçüm değildir. Desteklenen biçimler, CRS dönüştürme ve atıf adımları [`public/terrain/README.md`](./public/terrain/README.md) ile [`assets/dem/ATTRIBUTION.md`](./assets/dem/ATTRIBUTION.md) içinde açıklanır.

---

Detaylı proje briefi için Codex oturumunda master prompt'u kullan. Skill listesi ve
gerekçeleri için [`SKILLS.md`](./SKILLS.md) dosyasına bak.
