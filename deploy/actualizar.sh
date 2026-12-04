#!/bin/sh
# Publicación automática: trae de GitHub la rama main y la deja en /var/www/avania-reels.
# Lo lanza cada minuto el temporizador avania-reels-actualizar.timer (systemd).
DIR=/var/www/avania-reels
cd "$DIR" || exit 0
git fetch -q origin main 2>/dev/null || exit 0
LOCAL=$(git rev-parse HEAD)
REMOTO=$(git rev-parse origin/main 2>/dev/null) || exit 0
[ "$LOCAL" = "$REMOTO" ] && exit 0
git reset -q --hard origin/main && logger -t avania-reels "publicada la versión $(git rev-parse --short HEAD)"
