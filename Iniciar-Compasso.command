#!/bin/bash
# Compasso — Iniciador nativo para macOS (Apple Silicon M1/M2/M3/M4 e Intel)
# Clique duas vezes no Finder ou execute: ./Iniciar-Compasso.command
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

find_python() {
  for cand in \
    "$(command -v python3 2>/dev/null || true)" \
    "/opt/homebrew/bin/python3" \
    "/usr/local/bin/python3" \
    "/Library/Frameworks/Python.framework/Versions/Current/bin/python3" \
    "/usr/bin/python3"
  do
    if [ -n "$cand" ] && [ -x "$cand" ]; then
      if "$cand" -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" 2>/dev/null; then
        echo "$cand"
        return 0
      fi
    fi
  done
  return 1
}

if ! PY="$(find_python)"; then
  MSG="O Compasso precisa do Python 3.9 ou superior instalado no Mac.\n\nInstale com:\n  brew install python\nou baixe em https://www.python.org/downloads/macos/"
  echo -e "$MSG"
  osascript -e "display dialog \"O Compasso precisa do Python 3.9+ no macOS. Instale via Homebrew (brew install python) ou python.org.\" buttons {\"OK\"} default button 1 with title \"Compasso\"" >/dev/null 2>&1 || true
  exit 1
fi

PORT="${COMPASSO_PORT:-8765}"
echo "================================================="
echo "  compasso. — Estúdio local de foco (macOS)"
echo "  Python: $("$PY" --version)"
echo "  Painel:  http://127.0.0.1:${PORT}/"
echo "  Estúdio: http://127.0.0.1:${PORT}/site.html"
echo "  Pressione Ctrl+C para encerrar com segurança."
echo "================================================="

exec "$PY" "$DIR/app.py" --open "$@"
