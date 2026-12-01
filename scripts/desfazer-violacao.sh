#!/usr/bin/env bash
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REGRA="${1:-}"
ORIGEM="$ROOT/docs/violacoes/$REGRA"
if [ ! -d "$ORIGEM" ]; then
  echo "Uso: bash scripts/desfazer-violacao.sh G11|G12" >&2
  exit 2
fi
find "$ORIGEM" -type f | while IFS= read -r arquivo; do
  rel="${arquivo#"$ORIGEM"/}"
  rm -f "$ROOT/$rel"
  echo "removido $rel"
done
