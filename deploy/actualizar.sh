#!/bin/sh
# Publicación automática: trae de GitHub la rama main y la deja en /var/www/avania-reels.
# Lo lanza cada minuto el temporizador avania-reels-actualizar.timer (systemd).
DIR=/var/www/avania-reels
cd "$DIR" || exit 0
git fetch -q origin main 2>/dev/null || exit 0
LOCAL=$(git rev-parse HEAD)
REMOTO=$(git rev-parse origin/main 2>/dev/null) || exit 0
[ "$LOCAL" = "$REMOTO" ] && exit 0
CAMBIOS=$(git diff --name-only "$LOCAL" "$REMOTO" 2>/dev/null)
git reset -q --hard origin/main || exit 1
echo "$CAMBIOS" | grep -q '^auth/' && docker restart avania-reels-acceso >/dev/null 2>&1
# nginx.conf va montado como archivo: git lo sustituye por otro, así que hay que reiniciar (un reload seguiría viendo el viejo)
echo "$CAMBIOS" | grep -q '^deploy/nginx.conf' && docker restart avania-reels >/dev/null 2>&1
logger -t avania-reels "publicada la versión $(git rev-parse --short HEAD)"
