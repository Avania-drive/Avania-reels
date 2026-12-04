#!/bin/sh
# Pone (o cambia) el usuario y la contraseña de reels.goavania.com.
# La contraseña no se ve al escribirla y no se guarda en claro en ningún sitio.
set -e
FICHERO=/etc/avania-reels/htpasswd
printf "Usuario [pascual]: "; read USUARIO; USUARIO=${USUARIO:-pascual}
stty -echo; printf "Contraseña nueva: "; read C1; printf "\nRepítela: "; read C2; stty echo; echo
[ -n "$C1" ] || { echo "La contraseña no puede estar vacía."; exit 1; }
[ "$C1" = "$C2" ] || { echo "No coinciden. No se ha cambiado nada."; exit 1; }
HASH=$(printf '%s' "$C1" | openssl passwd -6 -stdin)
mkdir -p /etc/avania-reels
printf '%s:%s\n' "$USUARIO" "$HASH" > "$FICHERO.nuevo"
chmod 644 "$FICHERO.nuevo"; mv "$FICHERO.nuevo" "$FICHERO"
echo "Listo: ya puedes entrar en https://reels.goavania.com con el usuario «$USUARIO»."
