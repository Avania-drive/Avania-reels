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
# Servicios nuevos o cambios en docker-compose.yml: los levanta (solo toca lo que ha cambiado)
echo "$CAMBIOS" | grep -q '^deploy/docker-compose.yml' && (cd "$DIR/deploy" && docker compose -p avania-reels up -d >/dev/null 2>&1)
echo "$CAMBIOS" | grep -q '^auth/' && docker restart avania-reels-acceso >/dev/null 2>&1
echo "$CAMBIOS" | grep -q '^editor/' && docker restart avania-reels-editor >/dev/null 2>&1
# nginx.conf va montado como archivo: git lo sustituye por otro, así que hay que reiniciar (un reload seguiría viendo el viejo)
echo "$CAMBIOS" | grep -q '^deploy/nginx.conf' && docker restart avania-reels >/dev/null 2>&1
# Motor de Avania Reels: si cambian sus servicios o su orden, se vuelven a copiar (el código del motor se usa directamente desde aquí)
if echo "$CAMBIOS" | grep -q '^deploy/avania-reels-motor' && [ -f /etc/systemd/system/avania-reels-motor.path ]; then
  cp "$DIR/deploy/avania-reels-motor.service" "$DIR/deploy/avania-reels-motor.path" /etc/systemd/system/
  install -m 755 "$DIR/deploy/avania-reels-motor" /usr/local/bin/avania-reels-motor
  systemctl daemon-reload; systemctl restart avania-reels-motor.path
fi
echo "$CAMBIOS" | grep -q '^motor/CLAUDE-raiz.md' && [ -d /srv/avania-reels ] && cp "$DIR/motor/CLAUDE-raiz.md" /srv/avania-reels/CLAUDE.md
# Versión publicada: el motor del Mac Mini la compara con la suya y, si es otra, se actualiza solo
[ -d /var/lib/avania-reels-editor ] && git rev-parse HEAD > /var/lib/avania-reels-editor/version
logger -t avania-reels "publicada la versión $(git rev-parse --short HEAD)"
