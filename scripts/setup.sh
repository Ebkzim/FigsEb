#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

NODE_MAJOR=22
NODE_MINOR=12
NVM_VERSION=v0.41.0
NEW_SHELL_NEEDED=0

step() { printf '\n\033[1m› %s\033[0m\n' "$1"; }
ok() { printf '  ✓ %s\n' "$1"; }
fail() { printf '\n  ✗ %s\n' "$1" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

node_ready() {
  has node && node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>$NODE_MAJOR||(a===$NODE_MAJOR&&b>=$NODE_MINOR)?0:1)"
}

ffmpeg_ready() {
  has ffmpeg || return 1
  local encoders
  encoders="$(ffmpeg -hide_banner -encoders 2>/dev/null || true)"
  case "$encoders" in *libwebp_anim*) ;; *) return 1 ;; esac
  case "$encoders" in *libopus*) ;; *) return 1 ;; esac
  case "$encoders" in *libvpx-vp9*) ;; *) return 1 ;; esac
}

sudo_cmd() {
  if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi
}

install_node() {
  if [ "$(uname)" = "Darwin" ] && has brew; then
    brew install node
    return
  fi
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ ! -s "$NVM_DIR/nvm.sh" ]; then
    has curl || fail "instale o curl e rode o setup de novo"
    curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/$NVM_VERSION/install.sh" | PROFILE=/dev/null bash
  fi
  . "$NVM_DIR/nvm.sh"
  nvm install "$NODE_MAJOR"
  nvm alias default "$NODE_MAJOR" >/dev/null
  NEW_SHELL_NEEDED=1
}

install_ffmpeg() {
  if [ "$(uname)" = "Darwin" ]; then
    has brew || fail "instale o homebrew (https://brew.sh) e rode o setup de novo"
    brew install ffmpeg
  elif has apt-get; then
    sudo_cmd apt-get update -qq && sudo_cmd apt-get install -y -qq ffmpeg
  elif has dnf; then
    sudo_cmd dnf install -y ffmpeg
  elif has pacman; then
    sudo_cmd pacman -S --needed --noconfirm ffmpeg
  elif has zypper; then
    sudo_cmd zypper --non-interactive install ffmpeg
  else
    fail "instale o ffmpeg pelo gerenciador do seu sistema e rode o setup de novo"
  fi
}

step "node"
if node_ready; then
  ok "node $(node -v) já instalado"
else
  install_node
  node_ready || fail "não foi possível instalar o node $NODE_MAJOR.$NODE_MINOR+"
  ok "node $(node -v) instalado"
fi

step "ffmpeg"
if ffmpeg_ready; then
  ok "ffmpeg já instalado"
else
  install_ffmpeg
  ffmpeg_ready || fail "o ffmpeg instalado não tem webp, opus e vp9; instale uma versão completa"
  ok "ffmpeg instalado"
fi

step "dependências"
npm ci --no-fund --no-audit --loglevel=error
ok "dependências instaladas"

printf '\n\033[1mpronto.\033[0m para abrir o painel: npm start\n'
if [ "$NEW_SHELL_NEEDED" -eq 1 ]; then
  printf 'abra um novo terminal antes, para o node ficar disponível.\n'
fi
