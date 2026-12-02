#!/usr/bin/env bash
# Enciende la pieza: visión radial (vision) y después la app JUCE.
# Cerrar RUMOR también detiene la visión.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VISION_DIR="$ROOT/vision"
VISION_LOG="${VISION_LOG:-/tmp/rumor-vision.log}"
VISION_PID=""

if [[ "$(uname -s)" == "Linux" && -z "${DISPLAY:-}" && -S /tmp/.X11-unix/X0 ]]; then
  export DISPLAY=:0
  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"
fi

cleanup() {
  if [[ -n "${VISION_PID}" ]] && kill -0 "${VISION_PID}" 2>/dev/null; then
    kill "${VISION_PID}" 2>/dev/null || true
    wait "${VISION_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [[ ! -d "${VISION_DIR}/.venv" ]]; then
  python3 -m venv "${VISION_DIR}/.venv"
  "${VISION_DIR}/.venv/bin/pip" install --upgrade pip
  "${VISION_DIR}/.venv/bin/pip" install -r "${VISION_DIR}/requirements.txt"
fi

echo "Visión → ${VISION_LOG}"
(
  cd "${VISION_DIR}"
  # shellcheck disable=SC1091
  source .venv/bin/activate
  exec python main.py --headless
) >"${VISION_LOG}" 2>&1 &
VISION_PID=$!

find_rumor() {
  local candidate app
  for candidate in \
    "${ROOT}/build/Rumor_artefacts/Release/Standalone/RUMOR" \
    "${ROOT}/build-linux/Rumor_artefacts/Release/Standalone/RUMOR"
  do
    if [[ -x "${candidate}" && ! -d "${candidate}" ]]; then
      printf '%s\n' "${candidate}"
      return 0
    fi
  done
  for app in \
    "${ROOT}/build/Rumor_artefacts/Release/Standalone/RUMOR.app" \
    "${ROOT}/build-linux/Rumor_artefacts/Release/Standalone/RUMOR.app"
  do
    if [[ -d "${app}" ]]; then
      printf 'app:%s\n' "${app}"
      return 0
    fi
  done
  return 1
}

if ! RUMOR="$(find_rumor)"; then
  echo "No está el ejecutable de RUMOR. Compilá el Standalone antes (docs/raspberry-pi.md)." >&2
  exit 1
fi

echo "RUMOR. Al cerrar esta ventana se apaga también la visión."
if [[ "${RUMOR}" == app:* ]]; then
  open -W "${RUMOR#app:}"
else
  "${RUMOR}"
fi
