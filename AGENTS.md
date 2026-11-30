# AGENTS.md — Anadolu'nun Tekinsiz Haritası

Codex için proje yönergeleri. Bu dosya her oturumda otomatik okunur.

> 📜 **Tek yetkili brief:** [`MASTER-PROMPT.md`](./MASTER-PROMPT.md) — proje başlamadan
> önce onu oku. Veri kaynağı: `anadolu-korku-hikayeleri-derlemesi.md` (7 bölge · 71 kayıt).

## Proje

Etkileşimli **3D folklorik irfan haritası** + **dijital grimoire** (React + TypeScript + Vite).
Görsel yön: **League of Legends Runeterra Interactive Map** — karanlık-fantezi kartografya,
obsidyen paneller, antik altın tipografi, animasyonlu sis ve prosedürel ambiyans ses.

## Stack

- **Core:** React 18+, TypeScript (`strict: true`), Vite
- **3D:** `three`, `@react-three/fiber`, `@react-three/drei`
- **Motion:** `framer-motion` (3D sayfa-çevirme fizikleri), Tailwind CSS, `lucide-react`
- **Ses:** Web Audio API (harici dosya YOK — tamamen prosedürel)
- **Durum:** `useReducer` (`src/context/MapReducer.tsx`) + `localStorage`

## Kurallar

- **İçerik sadakati:** Folklor verisi yalnızca derleme dosyasından gelir. Uydurma detay
  ekleme; farklı bölgesel varyantları birleştirme. *Bocuk* ≠ *Bocuk Karısı*,
  *Markut* ≠ *Marsık*, *Kemaliye Alkarısı* ≠ *Çukurova Alkarısı* — her biri ayrı kayıt,
  kendi `Kaynak URL`si ve güven düzeyiyle.
- **Tip güvenliği:** Tüm veri `src/types/folklore.ts` içindeki katı arayüzlere uyar.
  `any` yok. `tsc --noEmit` hatasız kalmalı.
- **Performans:** 3D sahnede 60fps hedefi. `useFrame` içinde `setState` YOK; animasyonlar
  ref + `delta` ile. Geometri/materyal dispose edilir.
- **Erişilebilirlik + hareket:** `prefers-reduced-motion` desteği; klavye ile sayfa çevirme
  (←/→) ve ESC ile kapatma her modalde bulunmalı.
- **Görsel bütünlük:** Kitap illüstrasyonları sert çerçeveli OLMAMALI; `mask-image`
  gradient + `mix-blend-mode` ile kâğıda sindirilir.

## Skill kullanımı

`.agents/skills/` altında görev türüne göre devreye giren skill'ler var. Öne çıkanlar:

- **3D/R3F:** `r3f-best-practices`, `three-best-practices`, `threejs-r3f`, `threejs-shaders`,
  `threejs-spatial-data`, `web3d-webgl`
- **Motion:** `animate`, `framer-motion`, `emil-design-eng`, `choreograph`, `gestures`
- **Tasarım:** `frontend-design`, `ui-ux-pro-max`, `impeccable`, `design-taste-frontend`
- **React/TS:** `vercel-react-best-practices`, `vercel-composition-patterns`,
  `typescript-advanced-types`, `tailwind-design-system`

Gerekçeler ve tam liste: [`SKILLS.md`](./SKILLS.md).

## Komutlar

```bash
npm run dev       # geliştirme
npm run build     # üretim derlemesi
npx tsc --noEmit  # tip kontrolü (zorunlu, hatasız olmalı)
```
