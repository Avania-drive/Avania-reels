# Revisor EDIT AI (avania-reels)

App estática (HTML, CSS y JavaScript sin dependencias ni compilación) para que Pascual revise los vídeos que entrega
el editor (motor EDIT AI), marque errores por tiempo y exporte las correcciones en Markdown/JSON/ZIP de capturas.

- **Regla de oro: el vídeo nunca sale del ordenador.** Se abre con `URL.createObjectURL` desde el disco. Nada de subir,
  `fetch` a terceros ni CDN. La CSP de nginx (`deploy/nginx.conf`) solo permite `'self'` y `blob:`; única excepción,
  la letra Inter de Google Fonts (la carga el estilo maestro, como en Avania Setex).
- Datos en el navegador (IndexedDB `revisor-edit-ai`): `videos` (revisión por huella del archivo), `capturas` (JPG),
  `ondas`, `accesos` (FileSystemHandle para reabrir), `ajustes` (clientes, librerías, últimos valores).
- La huella del vídeo = SHA-256 de tamaño + primer y último mega (no lee el archivo entero).
- Forma de onda (`app/js/onda.js`): en MP4/MOV lee el índice `moov` y el audio AAC por trozos del disco y lo descodifica
  con WebCodecs; con WebM < 700 MB usa `decodeAudioData`. Probado con 4,7 GB / 28 min sin colgarse.
- Librerías de estilos y efectos: `app/data/librerias.json` (las del proyecto). Si Pascual las edita en la app se
  guardan en su navegador; para fijarlas, que exporte el JSON y se sustituye este archivo.
- Estructura exacta de la exportación: `generarMd()` en `app/js/app.js`. No cambiarla sin que Pascual lo pida.

## Publicación (reels.goavania.com)

- Repositorio: `Avania-drive/Avania-reels` (público). Remoto local `git@github-reels:…` con la llave
  `~/.ssh/id_ed25519_reels` (llave de despliegue con escritura en ese repositorio).
- En el servidor: copia en `/var/www/avania-reels` (clon por HTTPS). El temporizador systemd
  `avania-reels-actualizar.timer` ejecuta cada minuto `/usr/local/bin/avania-reels-actualizar` (= `deploy/actualizar.sh`):
  si hay commits nuevos en `main`, los trae. **Publicar = `git push` a main.** Si el repo pasa a privado, cambiar el
  remoto de `/var/www/avania-reels` a `git@github-reels:Avania-drive/Avania-reels.git`.
- Docker `avania-reels` (nginx:alpine, 127.0.0.1:8083) con etiquetas de Traefik y certificado Let's Encrypt.
  Arranque: `cd /var/www/avania-reels/deploy && docker compose -p avania-reels up -d`.
  Si cambia `nginx.conf`: `docker restart avania-reels` (va montado como archivo; un reload seguiría leyendo el viejo).
  Dos contenedores: `avania-reels` (nginx) y `avania-reels-acceso` (sesiones).
- **Aspecto = Avania Setex** (lo pidió Pascual, 4-dic): menú lateral `#sidebar` con las medidas del de Setex, tarjetas,
  Warm Clinic (`app/css/tema.css`) y estilo maestro `app/css/avania-ui.css` (copia de `/root/avania-brand`, se actualiza
  con `sync.sh`; no editar aquí). Estilos propios en `app/css/app.css`.
  Tema: selector Claro · Oscuro · Sistema abajo del menú (`localStorage` `revisor-tema`, lo aplica `js/tema.js` antes de
  pintar; sin elección = sistema). Toda regla oscura nueva necesita sus dos versiones: `@media (prefers-color-scheme:
  dark) :root:not([data-theme="light"])` y `:root[data-theme="dark"]`.
- **Entrada como Setex**: pantalla `/entrar` (email + contraseña) → servicio `auth/server.mjs` (contenedor
  `avania-reels-acceso`, Node sin dependencias) que comprueba la clave preguntando al nginx interno (:8081, `auth_basic`
  contra el htpasswd) y da una cookie firmada de 30 días. nginx protege todo con `auth_request`; públicos solo `/entrar`
  y lo que necesita para pintarse. Freno: 8 fallos en 15 min por IP. Clave de firma en `/var/lib/avania-reels/sesion.key`.
- Usuario y contraseña: `/etc/avania-reels/htpasswd` (fuera de git). Los pone Pascual con
  `sh /var/www/avania-reels/deploy/cambiar-clave.sh`. Usuario: correo, como en Avania Setex
  (`pascual.vila@avania.es`). **No leer ni pedir la contraseña.**

## Pruebas

Chromium sin pantalla con Playwright (`/usr/lib/node_modules/openclaw/node_modules/playwright-core`), vídeos de prueba
hechos con ffmpeg. Para probar la entrada: copia local con un usuario temporal (correo inventado y clave aleatoria) en
un htpasswd del scratchpad, nunca en el de producción. Probar escritorio 1360 y móvil 390. Este servidor decodifica vídeo por software: los saltos tardan
más que en el Mac.

Bitácora: `bitacora.md`.
