#!/bin/sh
# Instala el pre-push de GESTIO en el repositorio local y añade a .git/info/exclude
# los artefactos locales del flujo de verificación (informes, paquetes de revisión).
# No sobrescribe un pre-push distinto que ya exista.
set -e
root="$(git rev-parse --show-toplevel)"
destino="$(git rev-parse --git-path hooks)/pre-push"
origen="$root/.claude/git-hooks/pre-push"

if [ -f "$destino" ] && ! cmp -s "$origen" "$destino"; then
  echo "Ya existe un pre-push distinto en $destino. No lo sobrescribo; revísalo a mano." >&2
  exit 1
fi
cp "$origen" "$destino"
chmod +x "$destino"
echo "Instalado: $destino"

excl="$(git rev-parse --git-path info/exclude)"
for p in ".claude/reports/" ".claude/review/"; do
  grep -qxF "$p" "$excl" 2>/dev/null || echo "$p" >> "$excl"
done
echo "Excluidos localmente: .claude/reports/ .claude/review/"
