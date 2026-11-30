# Anadolu'nun Tekinsiz Haritası — Skill Derlemesi

Bu proje için [skills.sh](https://skills.sh) ekosisteminden seçilmiş **ajan skill'leri**.
Her skill bir `SKILL.md` klasörüdür; Codex bunları `.agents/skills/` altından okur ve
görev türüne göre otomatik devreye sokar.

## Tek komutla kurulum

```bash
bash ~/Documents/anatolian_tales/install-skills.sh
```

Opsiyonel (genişletilmiş) set için:

```bash
OPTIONAL=1 bash ~/Documents/anatolian_tales/install-skills.sh
```

Farklı bir ajan için (örn. Claude Code):

```bash
AGENT=claude-code bash ~/Documents/anatolian_tales/install-skills.sh
```

---

## Neden bu set?

Projenin üç zor ekseni var: **3D topografik harita + shader'lar**, **framer-motion ile
kitap sayfası fizikleri**, ve **Runeterra kalitesinde karanlık-fantezi arayüz estetiği**.
Aşağıdaki set bu üç eksene ve React/TS/Tailwind altyapısına göre derlendi.

---

## 1) 3D / WebGL / React Three Fiber

| Repo | Skill | Ne sağlar / Projede nerede işe yarar |
|---|---|---|
| `emalorenzo/three-agent-skills` | `three-best-practices` | Three.js performans + bellek yönetimi kuralları (dispose, instancing, frame-loop) — 7 bölgeli terrain mesh ve pin'lerde 60fps |
| `emalorenzo/three-agent-skills` | `r3f-best-practices` | `@react-three/fiber` + `drei` + `zustand` en iyi pratikleri — `<Html>` pin overlay'leri, `MapControls`, Suspense yükleme |
| `cesartevisual/threejs-skills` | `threejs-r3f` | R3F + Drei entegrasyonu: sahne grafiği, olaylar, React yaşam döngüsü |
| `cesartevisual/threejs-skills` | `threejs-scene` | Kamera çerçeveleme, koordinat dönüşümleri, responsive renderer — region focus kamera uçuşları |
| `cesartevisual/threejs-skills` | `threejs-shaders` | GLSL shader yazım/hata ayıklama — sis, deniz-mürekkep shader'ları, kindling efektleri |
| `cesartevisual/threejs-skills` | `threejs-spatial-data` | GIS/coğrafi koordinat ve büyük-ölçek veri işleme — gerçek konumlara (Keşan, Harput vs.) pin oturtma |
| `j4flmao/agent-skills` | `web3d-webgl` | Three.js/R3F sahne üretim kuralları: yükleme, instancing, disposal, frame-loop disiplini |

## 2) Animasyon / Motion (kitap sayfası + mikro-etkileşim)

| Repo | Skill | Ne sağlar / Projede nerede işe yarar |
|---|---|---|
| `motiondivision/ai-kit` | `animate` | Motion (Framer Motion) ile giriş/çıkış, scroll, layout, drag, spring animasyonları — **sayfa çevirme fizikleri** |
| `motiondivision/ai-kit` | `docs` | Motion API'sini ezberden değil doğru kaynaktan yazma |
| `motiondivision/ai-kit` | `add-component` | Hazır animasyonlu bileşenler (modal, carousel, tabs) — UI parçaları |
| `schoepplake/framer-motion-skill` | `framer-motion` | Üretim kalitesinde Motion desenleri: `AnimatePresence`, gesture, `whileInView`, layout animasyonları |
| `emilkowalski/skill` | `emil-design-eng` | UI cila felsefesi: press/hover, transition vs keyframe, detay zanaatkârlığı |
| `emilkowalski/skill` | `choreograph` | Çok elemanlı koreografi — staggered liste, hero girişi, "tek niyetli hareket" |
| `emilkowalski/skill` | `gestures` | 1:1 parmak takibi, sürükle/swipe — sayfa köşesi sürükleme ve swipe ile çevirme |

## 3) Tasarım / UI (Runeterra estetiği)

| Repo | Skill | Ne sağlar / Projede nerede işe yarar |
|---|---|---|
| `anthropics/skills` | `frontend-design` | Şablon-vari görünmeyen, kasıtlı görsel yön: tipografi, estetik kararlar — obsidyen+altın palet |
| `anthropics/skills` | `canvas-design` | Poster/sabit görsel tasarım felsefesi — bölge armaları, medalyon çerçeveleri |
| `anthropics/skills` | `algorithmic-art` | p5.js ile prosedürel/jeneratif sanat — `<LivingArtwork />` prosedürel yedek görseller ve ambient animasyonlar |
| `nextlevelbuilder/ui-ux-pro-max-skill` | `ui-ux-pro-max` | 80 stil + 194 palet + 74 font eşleşmesi + 141 UX kuralı içeren aranabilir tasarım zekâsı |
| `nextlevelbuilder/ui-ux-pro-max-skill` | `ui-styling` | shadcn/Radix + Tailwind ile erişilebilir arayüz, tema, dark mode |
| `nextlevelbuilder/ui-ux-pro-max-skill` | `design-system` | Token mimarisi (primitive→semantic→component), CSS değişkenleri, tipografi ölçekleri |
| `pbakaus/impeccable` | `impeccable` | Arayüz tasarla/critique et/polish et — son geçiş görsel rafinasyonu, DESIGN.md üretimi |
| `leonxlnx/taste-skill` | `design-taste-frontend` | "AI-yapımı" görünmeyi engelleyen anti-slop frontend zevki — landing/hero disiplini |

## 4) React / TypeScript / Tailwind / State

| Repo | Skill | Ne sağlar / Projede nerede işe yarar |
|---|---|---|
| `vercel-labs/agent-skills` | `vercel-react-best-practices` | Waterfall, bundle boyutu, re-render optimizasyonu — 69 öncelikli kural |
| `vercel-labs/agent-skills` | `vercel-composition-patterns` | Compound component, context, render prop — ölçeklenebilir `MapReducer` ve HUD API'leri |
| `vercel-labs/agent-skills` | `web-design-guidelines` | Vercel Web Interface Guidelines: boşluk, tipografi, etkileşim, erişilebilirlik denetimi |
| `vercel-labs/agent-skills` | `vercel-react-view-transitions` | Native `ViewTransition` API ile sayfa/rota geçişleri (3D uçuşlara alternatif) |
| `wshobson/agents` | `typescript-advanced-types` | Discriminated union, koşullu tipler — `strict` modda folklore veri modeli |
| `wshobson/agents` | `tailwind-design-system` | Tailwind v4 ile token tabanlı tasarım sistemi, component kütüphanesi |
| `wshobson/agents` | `react-state-management` | `useReducer`/Zustand/Jotai/React Query seçimi — merkezi uygulama durumu |

---

## 5) Opsiyonel ekler (`OPTIONAL=1`)

| Repo | Skill | Ne zaman işine yarar |
|---|---|---|
| `cesartevisual/threejs-skills` | `threejs-testing` | WebGL özellikleri için deterministik görsel testler |
| `cesartevisual/threejs-skills` | `threejs-web` | Uçtan uca 3D web deneyimi planlama |
| `cesartevisual/threejs-skills` | `threejs-webgpu` | WebGPU/TSL'e geçiş istersen |
| `j4flmao/agent-skills` | `web-performance` | Core Web Vitals / LCP / INP optimizasyonu |
| `emilkowalski/skill` | `review-animations` | Mevcut animasyon kodu için yüksek-çıta denetim |
| `emilkowalski/skill` | `mobile-native` | Mobilde native his (100vh bug, tap gecikmesi, PWA) |
| `emilkowalski/skill` | `pick-ui-library` | Bileşen/kütüphane seçimi (drawer, toast, command menu…) |
| `anthropics/skills` | `web-artifacts-builder` | React + Tailwind + shadcn çok-bileşenli artifact üretimi |
| `anthropics/skills` | `webapp-testing` | Playwright ile uygulama testi ve ekran görüntüsü doğrulama |
| `motiondivision/ai-kit` | `transition-preview` / `css-spring` | Easing/spring önizleme ve CSS `linear()` spring üretimi |
| `shadcn-ui/ui` | `shadcn` | shadcn/ui bileşen yönetimi (kullanacaksan) |
| `wshobson/agents` | `web-component-design` | React/Vue/Svelte bileşen mimari desenleri |

---

## Yönetim komutları

```bash
# Yüklü skill'leri listele
npx skills@latest list

# Yeni bir skill ekle
npx skills@latest add <owner>/<repo> -s <skill> -a codex -y

# Repodaki tüm skill'leri gör (indirmeden)
npx skills@latest add <owner>/<repo> -l -y

# Skill'leri güncelle
npx skills@latest update -y

# Skill kaldır
npx skills@latest remove <skill-adı>
```

## Notlar

- Kurulumlar proje köküne `.agents/skills/` altına yapılır (Codex bu yolu otomatik tarar).
- Global kurmak için (tüm projelerde geçerli): komutlara `-g` ekle → `~/.agents/skills/`.
- Her kurulum `skills-lock.json` dosyasına işlenir; başka makinede geri yüklemek için:
  `npx skills@latest experimental_install -y`
- Skill'ler **tam ajan izniyle** çalışır — kullanmadan önce `SKILL.md` içeriğini gözden geçir.
