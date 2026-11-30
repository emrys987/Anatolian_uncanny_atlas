#!/usr/bin/env bash
#
#  Anadolu'nun Tekinsiz Haritası — skills.sh kurulum betiği
#  ------------------------------------------------------------------
#  Bu betik, projede ihtiyaç duyacağın agent skill'lerini skills.sh
#  ekosisteminden indirir ve Codex'in okuyacağı `.agents/skills/`
#  klasörüne yerleştirir.
#
#  Kullanım:
#      bash install-skills.sh                       # çekirdek set
#      SKILL_OPTIONAL=1 bash install-skills.sh       # çekirdek + opsiyonel set
#      SKILL_AGENT=claude-code bash install-skills.sh  # başka bir ajan için
#
#  Tek komut (kopyala-yapıştır):
#      bash ~/Documents/anatolian_tales/install-skills.sh
#
set -uo pipefail

# Hedef ajan: codex | claude-code | cursor | windsurf | gemini-cli | opencode | '*'
# (Not: ortamda zaten AGENT/OPTIONAL tanımlı olabileceği için SKILL_ öneki kullanılır.)
SKILL_AGENT="${SKILL_AGENT:-codex}"
CLI=(npx --yes skills@latest)

# Betiği her zaman kendi klasöründen (proje kökü) çalıştır.
cd "$(dirname "$0")"

FAILED=()
add() {
  local repo="$1"; shift
  echo ""
  echo "──────── ${repo} ────────"
  if ! "${CLI[@]}" add "$repo" --agent "$SKILL_AGENT" -y "$@"; then
    echo "⚠️   ${repo} indirilemedi (atlandı)."
    FAILED+=("$repo")
  fi
}

echo "🎯  Hedef ajan : ${SKILL_AGENT}"
echo "📂  Proje kökü: $(pwd)"
echo "=================================================="

# ─────────────────────────────────────────────────────────────
#  1) 3D / WebGL / React Three Fiber  (harita + shader'lar)
# ─────────────────────────────────────────────────────────────
add emalorenzo/three-agent-skills \
  -s three-best-practices \
  -s r3f-best-practices

add cesartevisual/threejs-skills \
  -s threejs-r3f \
  -s threejs-scene \
  -s threejs-shaders \
  -s threejs-spatial-data

add j4flmao/agent-skills \
  -s web3d-webgl

# ─────────────────────────────────────────────────────────────
#  2) Animasyon / Motion  (kitap sayfası çevirme, mikro-etkileşim)
# ─────────────────────────────────────────────────────────────
add motiondivision/ai-kit \
  -s animate \
  -s docs \
  -s add-component

add schoepplake/framer-motion-skill \
  -s framer-motion

add emilkowalski/skill \
  -s emil-design-eng \
  -s choreograph \
  -s gestures

# ─────────────────────────────────────────────────────────────
#  3) Tasarım / UI  (Runeterra estetiği, görsel yön)
# ─────────────────────────────────────────────────────────────
add anthropics/skills \
  -s frontend-design \
  -s canvas-design \
  -s algorithmic-art

add nextlevelbuilder/ui-ux-pro-max-skill \
  -s ui-ux-pro-max \
  -s ui-styling \
  -s design-system

add pbakaus/impeccable \
  -s impeccable

add leonxlnx/taste-skill \
  -s design-taste-frontend

# ─────────────────────────────────────────────────────────────
#  4) React / TypeScript / Tailwind / State
# ─────────────────────────────────────────────────────────────
add vercel-labs/agent-skills \
  -s vercel-react-best-practices \
  -s vercel-composition-patterns \
  -s web-design-guidelines \
  -s vercel-react-view-transitions

add wshobson/agents \
  -s typescript-advanced-types \
  -s tailwind-design-system \
  -s react-state-management

# ─────────────────────────────────────────────────────────────
#  5) OPSİYONEL ekler  →  SKILL_OPTIONAL=1 bash install-skills.sh
# ─────────────────────────────────────────────────────────────
if [[ "${SKILL_OPTIONAL:-0}" == "1" ]]; then
  echo ""
  echo "➕  Opsiyonel set indiriliyor..."

  add cesartevisual/threejs-skills \
    -s threejs-testing \
    -s threejs-web \
    -s threejs-webgpu

  add j4flmao/agent-skills -s web-performance

  add emilkowalski/skill \
    -s review-animations \
    -s mobile-native \
    -s pick-ui-library

  add anthropics/skills \
    -s web-artifacts-builder \
    -s webapp-testing

  add motiondivision/ai-kit \
    -s transition-preview \
    -s css-spring

  add shadcn-ui/ui -s shadcn

  add wshobson/agents -s web-component-design
fi

echo ""
echo "=================================================="
echo "✅  Kurulum tamam. Yüklü skill'ler:"
echo ""
"${CLI[@]}" list || true
echo ""
echo "📁  Konum: $(pwd)/.agents/skills/"
echo "ℹ️   Codex'i yeniden başlatınca skill'ler otomatik algılanır."

if (( ${#FAILED[@]} > 0 )); then
  echo ""
  echo "⚠️  İndirilemeyen repolar: ${FAILED[*]}"
  exit 1
fi
