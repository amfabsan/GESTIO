#!/bin/sh
# Registra que TÚ has aprobado el examen de un commit. Uso: sh .claude/scripts/aprobar-examen.sh [commit]
sha="$(git rev-parse --verify "${1:-HEAD}^{commit}")" || exit 1
dir="$(git rev-parse --git-common-dir)/gestio-verify/approved"
minimo=7
[ -r /dev/tty ] || { echo "Necesita un terminal interactivo." >&2; exit 1; }
echo "Commit: $sha"; git log -1 --format='  %s' "$sha"
printf "Nota obtenida en el examen (0-10): "; read -r nota < /dev/tty
case "$nota" in ''|*[!0-9]*) echo "Nota no válida." >&2; exit 1 ;; esac
[ "$nota" -ge "$minimo" ] || { echo "Nota $nota < $minimo: no se registra." >&2; exit 1; }
printf "Escribe APROBADO para confirmar que has respondido tú el examen: "; read -r conf < /dev/tty
[ "$conf" = "APROBADO" ] || { echo "Cancelado." >&2; exit 1; }
mkdir -p "$dir"
printf 'APROBADO\nnota=%s\nfecha=%s\nautor=%s\n' "$nota" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(git config user.name)" > "$dir/$sha"
echo "Registrado: $dir/$sha"