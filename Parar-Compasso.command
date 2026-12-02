#!/bin/bash
# Encerra o servidor local do Compasso em execução no macOS
set -euo pipefail

PORT="${COMPASSO_PORT:-8765}"
PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"

if [ -z "$PIDS" ]; then
  echo "Nenhum processo do Compasso encontrado na porta $PORT."
  exit 0
fi

echo "Encerrando Compasso (PID: $PIDS)..."
kill -TERM $PIDS 2>/dev/null || true
sleep 1
echo "Compasso encerrado."
