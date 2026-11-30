# Değişiklik Talepleri — Faz 2 (Immersive Harita)

Bu klasör, Codex'e **tek tek** verilecek detaylı prompt'ları içerir. Her dosya
kendi başına yeterlidir: başlık + amaç + kapsam + gereksinimler + teknik yönlendirme +
kabul kriterleri.

## Önerilen uygulama sırası

| Sıra | Dosya | Ne yapar | Bağımlılık |
|---|---|---|---|
| 1 | `01-hud-sadelestirme.md` | Sol keşif rayı + sağ arşiv rayı + defter kaldırılır; dağınık mikro-yazılar temizlenir; salt-harita düzeni | — |
| 2 | `03-gercek-turkiye-haritasi.md` | Kaba poligon yerine **gerçek** Türkiye geometrisi + Runeterra stili; doğrulama döngüsü | — |
| 3 | `02-parsomen-acilis.md` | Sarılı parşömen açılışı + haritanın mürekkeple çizilerek oluşması | `03`'ün ortak geometri modülünü kullanır |

> `02`, çizilen hattın 3D haritayla birebir aynı olması için `03`'te oluşturulacak ortak
> geometri modülüne (`src/map/geometry.ts` / `src/data/geo/`) bağlıdır. `03` bitmeden
> başlatılırsa mevcut `turkeyOutline` ile çalışır.

## Ortak kurallar (her prompt için geçerli)

- **Önce plan, sonra kod.** Codex her göreve önce kısa bir uygulama planı sunar; onay
  gelmeden dosya değiştirmez.
- **Stack sabit:** React 19 · TypeScript (`strict`) · Vite 7 · Tailwind v4
  (`@tailwindcss/vite`) · `framer-motion` · `three` 0.187 · `@react-three/fiber` 9 · `@react-three/drei` 10.
- **Kalite kapıları:** `npx tsc -b` hatasız · `npm test` yeşil · `npm run data:check` geçer.
- **Veri katmanı dokunulmaz:** `src/data/folkloreData.ts`, `src/types/folklore.ts` ve
  `scripts/folklore-source.mjs` metin/kayıt içeriği **değiştirilmez**. (Yeni geo dosyaları
  eklenebilir ama folklor verisine zarar verilmez.)
- **Erişilebilirlik + hareket:** `prefers-reduced-motion` tüm yeni animasyonlarda desteklenir;
  klavye ile gezinme ve odak yönetimi korunur.
- **Performans:** 3D'de `useFrame` içinde `setState` yok; geometri/materyal `dispose`; hedef 60fps;
  `frameloop="demand"` korunur.
- **Görsel dil:** obsidyen paneller + antik altın tipografi (master prompt Bölüm 3); modern/foto
  öğe yok.
- **Kaldırılan UI'nin artıkları:** kullanılmayan state, action, import ve CSS sınıfları temizlenir.
- **Kullanılacak skill'ler:** plan aşamasında ilgili `.agents/skills/` girdileri okunur
  (aşağıda her promptta belirtildi).

## Kapsam dışı (bugün dokunulmuyor)
Grimoire'ın 3. sayfası, motiflerin tıklanabilir olması, art-direction/`public/art/`, ambiyans
katmanları, bundle code-splitting. Bunlar ayrı bir faza bırakıldı.
