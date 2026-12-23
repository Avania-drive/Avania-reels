# Editor y Avania Reels · Revisor (avania-reels)

Dos apps en reels.goavania.com con barra común «Editor · Revisor» (`.apps` en `app/css/app.css`). **Revisor** (`/`): app estática (HTML, CSS y JavaScript sin dependencias ni compilación) para que Pascual revise los vídeos que entrega
el editor (motor de Avania Reels), marque errores por tiempo y exporte las correcciones en Markdown/JSON/ZIP de capturas.

- **Regla de oro: el vídeo nunca sale del ordenador.** Se abre con `URL.createObjectURL` desde el disco. Nada de subir,
  `fetch` a terceros ni CDN. La CSP de nginx (`deploy/nginx.conf`) solo permite `'self'` y `blob:`; única excepción,
  la letra Inter de Google Fonts (la carga el estilo maestro, como en Avania Setex).
- Datos en el navegador (IndexedDB `revisor-edit-ai`): `videos` (revisión por huella del archivo), `capturas` (JPG),
  `ondas`, `accesos` (FileSystemHandle para reabrir), `ajustes` (clientes, librerías, últimos valores) y, desde el 7-dic
  (versión 2 de la base), `adjuntos` (archivos del tipo de cambio «Insertar archivos»).
- **Insertar archivos** (7-dic, pedido de Pascual): tipo de cambio con acciones A pantalla completa / Encima del vídeo /
  Sustituir este tramo / Meter entre medias y una lista ordenada de archivos (diapositivas, capturas, vídeos, PDF; hasta 20,
  2 GB cada uno). Única excepción a la regla de oro: **estos archivos sí se suben** (el vídeo revisado no) al enviar las
  correcciones al pedido, por `POST /editor/api/correcciones/archivo` (subida en flujo a `correcciones/` de la salida en
  Drive, con el nombre «Insertar NN-k …»; nginx sin búfer, 2 GB). Lo ya subido no se repite (`x.drive`). En el ZIP van en
  `archivos/`. Código: `pintarAdjuntos`/`anadirAdjuntos`/`nombreAdjunto` en `app/js/app.js`; reglas del motor en `motor/CLAUDE.md` (puesto 10).
- **Revisiones también en el servidor** (4-dic, pedido de Pascual: verlas en el Mac Mini y en cualquier ordenador):
  `app/js/nube.js` sube cada revisión (solo marcas y textos; **ni vídeo ni capturas**) a `/editor/api/revisiones/<huella>`
  → `editor/server.mjs` → Postgres local `avania-postgres`, base `avania_reels` (usuario `reels_app`, tabla `revisiones`,
  esquema en `deploy/sql/`; conexión en `/var/lib/avania-reels-editor/postgres.url`, solo root, no se lee ni se copia).
  Manda la más reciente (`actualizado`). Al abrir el Revisor se suben las revisiones que solo estaban en el navegador;
  al abrir un vídeo se trae la versión del servidor si es más nueva y las capturas que falten se sacan del vídeo
  (`rehacerCapturas`). Cliente de Postgres sin dependencias copiado en `editor/vendor/postgres`. El contenedor del
  Editor está también en la red `avania-db_default`. Copias: cada noche con las demás bases (`/root/avania-db/copia.sh`).
- **Ajustes también en el servidor** (4-dic): `clientes`, `librerias` y `ultimo` se guardan en la tabla `ajustes`
  (`/editor/api/ajustes`, `deploy/sql/002_ajustes.sql`) desde `guardarAjuste()` de `app/js/db.js`; al abrir el Revisor o
  el Editor, `sincronizarAjustes()` trae los más nuevos y sube los que solo estaban en el navegador (manda `t`, ms).
  Lo demás del Editor sigue en archivos de `/var/lib/avania-reels-editor` a propósito: permisos de Google y llaves de
  equipos (secretos, solo root) y colas/`cancelados.json`/`destinos.json` (los vigila el motor). Pedidos y estados, en Drive.
- **Cada usuario, sus revisiones** (23-dic, Pascual: «se están mezclando todos»): en el servidor la revisión es de
  `(propietario, huella)` (`deploy/sql/003_revisiones_por_usuario.sql`; `propietario` = email de la sesión, X-Usuario);
  todas las rutas de `/editor/api/revisiones` filtran por él. En el navegador cada copia lleva `dueno`; las de antes sin
  dueño son del propietario (`esMia()`/`misLocales()` en `app/js/app.js`), y solo se suben las propias. «Eliminar pedido» borra las de todos.
- **Revisiones guardadas** (23-dic): de 10 en 10 con flechas ‹ ›, casilla por revisión, «Elegir las de esta página»,
  «Elegir todas (N)» y «Borrar las N seleccionadas» (`POST /editor/api/revisiones/borrar`, `nube.borrarVarias`).
- La huella del vídeo = SHA-256 de tamaño + primer y último mega (no lee el archivo entero).
- Forma de onda (`app/js/onda.js`): en MP4/MOV lee el índice `moov` y el audio AAC por trozos del disco y lo descodifica
  con WebCodecs; con WebM < 700 MB usa `decodeAudioData`. Probado con 4,7 GB / 28 min sin colgarse.
- Librerías de estilos y efectos: `app/data/librerias.json` (las del proyecto). Si Pascual las edita en la app se
  guardan en su navegador; para fijarlas, que exporte el JSON y se sustituye este archivo.
- Estructura exacta de la exportación: `generarMd()` en `app/js/app.js`. No cambiarla sin que Pascual lo pida.

## Avania Reels · Editor (`/editor`, pedido de Pascual del 4-dic)

Panel de pedidos de edición: Pascual sube de 1 a 5 brutos a **Google Drive** (subida reanudable por trozos de 32 MB
desde el navegador), elige estilo, letras, colores, iconos y música y envía; el **motor** (en este servidor) monta el
vídeo y la web enseña la «sala de edición» (10 puestos; el 10, «Actualizar la revisión», aplica las correcciones del Revisor y espera a «Generar») leyendo `estado.json` de la carpeta de salida.

- Web: `app/editor/` (JS sin compilación: `main.js` rutas y Ajustes, `pedido.js` nuevo pedido y envío, `pedidos.js`
  panel y sala, `librerias.js` estilos/letras/colores/iconos/música, `drive.js` API de Drive desde el navegador,
  `catalogo.js` listas fijas). CSP propia en nginx (permite `www.googleapis.com`); la del Revisor sigue estricta.
- Librerías compartidas con el Revisor: misma IndexedDB `revisor-edit-ai` (`app/js/db.js`) y `app/data/librerias.json`.
- Servicio `editor/server.mjs` (contenedor `avania-reels-editor`, Node sin dependencias, datos en
  `/var/lib/avania-reels-editor`, **solo root**): OAuth de Google (el ID y la clave del cliente los pega Pascual en
  Ajustes; nunca en el código ni en el chat), cuentas permitidas, accesos de 1 h al navegador, proxy `/medio/<id>`,
  cola de avisos (`avisos/`), pausa del motor, correcciones del Revisor → `correcciones/` del pedido.
- Todo en Drive bajo «Avania Reels» (rutas en `ajustes.json` de la raíz). Contrato del estado: `motor/estado-json.md`.
- **Modo automático** (5-dic): opción «Paradas para aprobar» del pedido y botón «Aprobar y terminar en automático» en la
  sala → `automatico: true`; el motor no para en corte, muestra ni revisión (reglas en `motor/CLAUDE.md`).
  Desde el 6-dic, «Pasar a automático» y «Eliminar pedido» están siempre en la cabecera de cada pedido; con el motor
  trabajando, el automático se apunta en `respuestas.json` y el motor aprueba solo la siguiente parada
  (`seguirEnAutomatico`). Eliminar un pedido sin cancelar lo cancela primero.
- **Brutos del Mac** (6-dic): si se edita en un Mac, los brutos se eligen de su carpeta `~/AvaniaReels/Brutos` (no se
  suben; `mac` + `equipo` en `pedido.json`); el motor los clona a la carpeta del pedido. **Desde el 9-dic no se copian
  nunca a Drive** (Pascual: ralentiza muchísimo); a Drive va todo lo demás. Por eso un pedido con brutos del Mac no se puede
  pasar al servidor (la sala lo impide). Código: `pintarMac()` en `pedido.js`, `traerDelMac` en `motor.mjs`.
- **Inventario antes de enviar** (6-dic): «Enviar a edición» abre un resumen de todo el pedido; solo «Sí, enviar a edición»
  (`enviarYa()`) lo manda.
- **Plantillas** (6-dic): Librerías › Plantillas (`plantillas.js`), varias por cliente y una predeterminada (★) que se
  pone sola al elegir el cliente en un pedido nuevo. Guardan estilo, letras, colores, iconos, música, opciones, destino y
  formato (no brutos ni textos del vídeo). Ajuste `plantillas` en el servidor (`EN_SERVIDOR` de `app/js/db.js` y
  `CLAVES_AJUSTES` de `editor/server.mjs`). `pedido.json` → `plantilla: { id, nombre, conCambios }`.
- **Seguimiento de acciones** (6-dic): `app/js/seguimiento.js` (común al Revisor y al Editor): `seguimiento({titulo,pasos})`
  → `paso()`, `terminar()`, `seguirMotor({pedido,salidaId,aviso,parada,tipo})`, que consulta cada 3 s
  `GET /editor/api/seguimiento` (cola, motor, `estado.json`). Se guarda en `localStorage` `avania-seguimientos` y
  `reanudar()` lo recupera. Desde el 7-dic el panel va **arriba a la derecha** (abajo tapaba botones) y «–» lo encoge a una pastilla
  («1 en marcha», `localStorage` `avania-seguimientos-min`); un seguimiento nuevo lo vuelve a abrir. `ocupado(btn,texto,fn)` para botones. Toda acción nueva que avise al motor debe usarlo.
- **Visor de la revisión** (6-dic): parada `revision` en `pintarTurno()` de `pedidos.js`; vídeo + tarjetas por punto con
  «▶ Ver» (usa `tiempoPrevia`, si no `tiempo`).
- **Tablero y archivo** (7-dic): `vistaPedidos()` en `pedidos.js`: columnas por `columnaDe(estado)` (Enviados, En edición,
  Te toca, Terminados); archivar = `archivado` + `final` en `pedidos.json` (solo lo escribe la web); los archivados no se leen.
- **Eliminar desde el Archivo** (23-dic, Pascual): en cada pedido archivado «Eliminar» y arriba «Eliminar los N» (los que se ven
  con la búsqueda o el cliente elegido). `eliminarVarios()` en `vistaPedidos()`: inventario de cada uno, una confirmación con
  casilla y lista, y borra uno tras otro con `inventarioDe(p)`/`eliminarDe(p, inv)` (las mismas de «Eliminar pedido» de la sala,
  ahora a nivel de módulo). Borra para siempre en Drive, como la sala.
- **Lotes y «Procesar»** (7-dic): «Cómo se envía» en el pedido nuevo (`pintarEnvio()`, `b.lote`, `b.procesar`); `enviarYa()`
  crea un pedido por bruto con `crearPedido()`. «Procesar: No» = `estado.json` «En espera» sin aviso; el interruptor del
  tablero y «Procesar ahora» de la sala usan `procesarPedido()` (`pedidos.js`); apagar = `/editor/api/retirar`. El motor
  (`revisarPendientes`) no coge los «En espera».
- **Cambiar nombre** (7-dic; carpetas 8-dic): `renombrar()` en la sala (`pedidos.js`): índice, `pedido.json` ×2, `pedido.md`,
  `estado.json` solo con el motor parado y, en Drive, carpeta de salida y de brutos (con su fecha) o la del tutorial («NN …»)
  y el vídeo de Definitivos si está aprobado. El id del pedido no cambia nunca, ni su carpeta de «02 Pedidos» (el motor la busca por él).
- **Aprobar** (8-dic): botón «✓ Aprobar» en cada versión de la sala y en el Revisor (junto a «Generar correcciones», solo con
  vídeos de un pedido) → `POST /editor/api/aprobar` (`server.mjs`): copia dentro de Drive la versión a
  `12 Definitivos/<cliente>/<nombre>.mp4` (ruta `definitivos` de Ajustes) y escribe `aprobado.json` en la salida; aprobar otra
  versión manda la copia anterior a la papelera. El Revisor, al aprobar o al guardar correcciones, pasa a la sala
  `/editor/#pedido/<salidaId>` (la sala acepta id o carpeta de salida); ya no abre el panel de seguimiento.
- **LUT del pedido** (9-dic): con «Aplicar LUT», fila «LUT» en Opciones de edición (`pintarLut()`/`dialogoLut()` en `pedido.js`):
  desplegable + galería de la carpeta `luts` («09 LUTs»); imagen de ejemplo al lado de cada LUT como `<nombre>.ejemplo.jpg`
  (960 px). «Importar LUT» pide .cube/.3dl; la imagen es opcional desde el 10-dic. `b.opciones.lut { id, nombre }` → `pedido.json` `opciones.lut { archivo, driveId }`.
- **Librerías › Looks** (10-dic, Pascual): página `#looks` del menú (`vistaLooks()` en `pedido.js`) con los looks de película y los LUTs
  de «09 LUTs»; elegir uno pone `opciones.color` en «Look de película» o «Aplicar LUT» del pedido (o del cambio de estilo: está en
  `VISTAS_CAMBIO`). «Quitar» vuelve a «No tocar». La imagen de ejemplo al importar un LUT es **opcional** (se puede añadir después).
- **Look de película** (9-dic): opción de Color de la imagen con 10 looks de la guía «10 Film Looks» (`LOOKS` en `catalogo.js`,
  fotogramas en `app/editor/looks/`, `pintarLook()` en `pedido.js`). `opciones.look` en `pedido.json`; el motor copia el fotograma a
  `biblioteca/looks/` e imita solo color, contraste, grano y brillo (D-Log antes por el LUT de DJI). «Copiar prompt» = prompt de la guía para Higgsfield.
- **Cambiar estilo** (9-dic): botón de la sala → `#cambiar` (`app/editor/js/cambio.js`): resumen antes → ahora y los mismos menús
  (Estilos, Tipografías, Colores, Iconos, Música, Plantillas) más densidad, color/LUT y subtítulos. Mientras dura, `B()`
  (`estado.js`) devuelve `S.cambio.b` en vez del borrador del pedido nuevo (no se toca); `localStorage` `editor-cambio`;
  salir a otra vista lo abandona. «Rehacer con este estilo» → `pedido.json` ×2 + `pedido.md` + `salida/cambios-estilo.json`
  (`{ n, cambios, rehacer }`) + índice y aviso `estilo` al motor (no se avisa si está en espera, pendiente o con el corte
  sin aprobar). Motor: `prepararEstilo()` pone en marcha solo los puestos de `rehacer` y quita la parada vieja; reglas en
  `motor/CLAUDE.md` («Cambio de estilo»): conserva el corte, muestra si hay paradas, versión N+1, `estilosAplicados`.
  Deshacer (9-dic): «↶ Deshacer» por fila y «↶ Deshacer todo» en la barra (vuelven a lo que lleva el pedido, `S.cambio.pj`);
  cada cambio guarda `estiloAntes` en `cambios-estilo.json` → sección «Volver a un estilo anterior» del resumen y botón
  «↶ Volver al estilo anterior» de la sala (abre el resumen con el estilo de antes del último cambio, para rehacerlo).
- **Velocidad** (7-dic): caché del navegador `cache` (`estado.js`, `editor-cache-v1`): raíz, ajustes, índice, estados
  resumidos (`_resumen`), ids por ruta de salida y últimas salas. Pintar primero con la caché y refrescar por detrás; toda
  vista nueva que lea Drive debería hacer lo mismo. El estado se considera igual si no cambia `modifiedTime` de Drive.
- **Tutoriales** (5-dic, estilo R11): número por cliente y carpeta `11 Tutoriales/<cliente>/<NN> <nombre>/` con `brutos/`,
  `capturas/` (hasta 150 imágenes, grabaciones de pantalla o documentos, numerados al enviar) y `salida/`. En
  `pedido.json`: `tutorial` y `recursos`; el motor los baja a `recursos/`. Código: `esTutorial()` y `carpetaTutorial()` en
  `pedido.js`.
- Revisor ↔ Editor: «Abrir en el Revisor» = `/?drive=<id>&pedido=<salidaId>&cliente&nombre&version&estilo`
  (`abrirDesdeEditor()` en `app/js/app.js`); botón «Guardar en la carpeta del pedido» solo si viene de un pedido. Al pulsarlo se cierra el modal y sale en el centro
  «Guardando en la carpeta…» (`cartel()` de `app/js/util.js`, 7-dic). En Ajustes, «2 · Carpetas» es plegable (`#ajCarpetas`).

## Motor de Avania Reels (servidor; y desde el 4-dic también, si se elige, en el Mac Mini)

- `motor/motor.mjs`: lo despierta `avania-reels-motor.path` (systemd, `DirectoryNotEmpty` de la cola: **sin revisiones
  periódicas**) → `avania-reels-motor.service` (oneshot, Nice 10, CPUQuota 150 %, MemoryMax 3G). Uno a la vez (cerrojo).
  Por aviso: mueve el pedido pendientes → en curso → terminados, baja pedido y brutos (solo lectura, 0444) a
  `/srv/avania-reels/pedidos/<id>/`, biblioteca a `/srv/avania-reels/biblioteca/`, lanza `claude -p` como usuario **avania-reels**
  (no ve `/var/lib/avania-reels-editor`) con `motor/CLAUDE.md` y `motor/permisos-claude.json`, y sube a Drive lo que
  aparece en `estado.json` mientras trabaja. Registro: `/srv/avania-reels/registro-motor.txt` y `Avania Reels/registro-motor.txt`.
- **HDR del móvil** (7-dic, Pascual: «salgo colorado como un cangrejo»): al recibir los brutos, `colorNormal()` de
  `motor.mjs` pasa a SDR Rec.709 los HDR (HLG, PQ, Dolby Vision; `hdrDe()` con ffprobe) con `cadenaSDR()` (zscale a 203 nits,
  BT.709, tonemap mobius) y H.264 crf 16, audio copiado. En el servidor, a la vez, a 1080 por el lado corto (4K 60 fps: ~4 min
  por minuto de vídeo); en los Mac, a su tamaño. Una sola vez por bruto: `color-brutos.json` en la carpeta del pedido (fuera
  de `brutos/`). El original sigue en Drive. Sin `zscale` en el ffmpeg del equipo, el pedido para con un error que lo explica.
  La opción del Editor ahora es «No tocar (color como se grabó)» (la antigua «…conservar el HDR del móvil» se traduce sola).
- **Cámara de cada bruto** (9-dic): antes de `colorNormal()`, `camarasBrutos()` (`camaraDe()`: etiquetas, textos del archivo y
  planitud con `signalstats`) → `camara-brutos.json` del pedido `{ marca, modelo, perfil, plano, medida, lut }`; tras la
  biblioteca, `lutsDeCamara()` pone en `lut` el LUT de cámara de «09 LUTs» (`lutDeCamara()`); resumen en el dato del puesto 1.
  Opción del Editor «Imagen plana (log), cámara desconocida» (`PLANA` en `pedido.js`): corrección fuerte a ojo si no hay LUT.
- Órdenes: `avania-reels-motor estado | pausar | seguir | procesar | tiempos`. `tiempos` = mediciones de cada turno
  (bajada, biblioteca, Claude y cada puesto, subidas; por equipo), también al final de cada línea del registro y en
  `tiempos.json` de la carpeta de salida (5-dic, para comparar servidor y Mac antes del modo local). Pausa = los avisos pasan a `avisos-en-espera/`.
- Instalación (una vez): `sh /var/www/avania-reels/deploy/instalar-reels-motor.sh` (usuario avania-reels, venv con
  faster-whisper + Pillow, Claude Code, servicios). **Claude Code del motor necesita que Pascual inicie sesión**:
  `su - avania-reels`, `claude`, `/login`.
- Servidor de 2 CPU y ~7 GB compartidos con los clientes: no subir los límites sin preguntar.
- **Confianza**: Claude Code sin pantalla ignora `.claude/settings.json` en una carpeta no marcada «de confianza»;
  el motor la marca antes de cada turno (`confiar()`, `hasTrustDialogAccepted` en `.claude.json` del usuario que trabaja).
  `avania-reels-motor prueba` comprueba sesión, ffmpeg/Python y que Claude no lee la carpeta del motor.
  `avania-reels-motor biblioteca` dice qué carpeta de Drive usa para cada recurso y qué hay dentro.

## Motor en los Mac (Mac Mini, MacBook…; pedido de Pascual del 4-dic)

- Varios equipos: `equipos.json` `{ <id>: { nombre, huella } }` (el primero emparejado conserva el id `mac` y la cola
  `avisos-mac/`; los demás `avisos-<id>/`). Destino de cada pedido = `servidor` o el id del equipo.
- Cancelar: `/editor/api/cancelar` → `cancelados.json` (el motor del servidor lo vigila con `fs.watch` y para a Claude
  matando su grupo de procesos; los Mac reciben el evento `cancelar`) + aviso `cancelar` a cada motor, que borra su carpeta
  de trabajo; las `intermedias/` de Drive van a la papelera. Brutos y finales no se tocan.
- Eliminar (5-dic, solo cancelados): botón en la sala → inventario y confirmación → `POST /editor/api/eliminar` (colas,
  destinos, cancelados, revisiones del Revisor vaciadas y marcadas como borradas, aviso `eliminar` a cada motor, que borra
  su carpeta de trabajo) → la web borra **para siempre** en Drive salida, carpeta del pedido, brutos y avisos y lo quita de
  `pedidos.json`. El Revisor borra sus copias locales de las revisiones borradas (`/revisiones?borradas=1`).

- Mismo `motor/motor.mjs` en «modo equipo» (existe `~/AvaniaReels/.motor/equipo.json`): `avania-reels-motor escuchar`
  (launchd `com.avania.reels-motor`, KeepAlive) abre una conexión SSE a `/editor/equipo/escuchar` y recibe los avisos de
  los pedidos que se editan en el Mac. Sin revisiones periódicas: latido del servidor cada 25 s y reconexión si se corta.
- Servidor (`editor/server.mjs`): `/editor/equipo/*` sin sesión web (nginx), con la llave del equipo (el servidor guarda
  su sha256 en `equipos.json`). Emparejar: código de un solo uso (15 min) de Ajustes → `/editor/equipo/emparejar`.
  `destinos.json` = dónde se edita cada pedido (por id y por `s:<salidaId>`); `avisos-mac/` = cola del Mac.
  `/destino` cambia de motor y pasa la cola. El Mac pide el token de Drive a `/editor/equipo/token` (el permiso no sale del servidor).
- Actualización: `actualizar.sh` escribe el commit en `/var/lib/avania-reels-editor/version`; si el Mac tiene otro, sale y
  launchd lo relanza tras `git pull`.
- Aislamiento en el Mac (Claude trabaja con el usuario de Pascual): reglas `Read` prohibidas (Documentos, Escritorio,
  Library, `.ssh`, la carpeta del motor…), `Bash(security:*)` prohibido (la llave va en el Llavero) y sandbox de
  Claude Code (Seatbelt) con `denyRead` y red cerrada. `MOTOR_SIN_SANDBOX=1` lo quita si diera problemas.
- Modelo de transcripción (10-dic): antes de cada pedido, `modeloWhisper()` comprueba (fuera del sandbox) que faster-whisper «small» está en
  `~/.cache/huggingface` y lo baja si falta; Claude corre con `HF_HUB_OFFLINE=1`.
- Instalador: `deploy/instalar-mac.sh` (Homebrew, venv, YuNet, Whisper, Claude Code, emparejar, launchd, `pmset` opcional).
- Prueba: `mac-e2e.mjs` del scratchpad (47 comprobaciones: emparejar, pedido en el Mac, reconexión, correcciones al Mac,
  Mac apagado → «Pasar al servidor», actualización, quitar el Mac). **El sandbox de macOS no se ha podido probar aquí.**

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
  Tres contenedores: `avania-reels` (nginx), `avania-reels-acceso` (sesiones) y `avania-reels-editor` (Editor).
  `actualizar.sh` está **copiado** en `/usr/local/bin/avania-reels-actualizar`: si se cambia, volver a copiarlo
  (lo hace `instalar-reels-motor.sh`).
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
- **Usuarios y permisos por app** (23-dic, pedido de Pascual): página `/usuarios` (`app/usuarios.html`, `app/js/usuarios.js`,
  `app/css/usuarios.css`), solo administradores. Alta con email, nombre e interruptores Editor / Revisor / Administrador;
  da un **enlace de un solo uso (7 días)** `/clave?t=…` (`app/clave.html`, `app/js/clave.js`) para que cree su contraseña
  (mínimo 10). También «Nueva contraseña», Desactivar y Borrar. Datos en `/var/lib/avania-reels/usuarios.json` (solo root;
  scrypt, el enlace guardado como sha256). El servicio de acceso mira los permisos en **cada petición**: nginx pregunta
  `/acceso/comprobar?app=editor|revisor|admin` (`/_sesion_editor`, `/_sesion_revisor`, `/_sesion_admin`) en `/editor/`, en
  `/` + `/index.html` y en `/usuarios`; 403 → `/entrar?sin-acceso`, que manda a la app que sí tiene o explica que no tiene
  ninguna. Las API (23-dic, cerradas por app): las que usa también el Revisor (`ajustes`, `aprobar`, `correcciones`,
  `revisiones`, `seguimiento`, `video-version`, `video`, `medio`: regex en `nginx.conf`) piden cualquiera de las dos apps
  (`/_sesion_alguna`, `app=alguna`); el resto de `/editor/api/` solo con el Editor. **Una ruta nueva del Editor que use el
  Revisor hay que añadirla a esa regex.** Los archivos comunes (`/js`, `/css`) piden solo sesión.
  `app/js/apps.js` quita de la barra la app que no tiene y pone «Usuarios» encima de «Salir» a los administradores.
  El **propietario** es quien entra con el htpasswd: sesión sin `u`, todo activado, no se puede quitar desde la web.
- Usuario y contraseña del propietario: `/etc/avania-reels/htpasswd` (fuera de git). Los pone Pascual con
  `sh /var/www/avania-reels/deploy/cambiar-clave.sh`. Usuario: correo, como en Avania Setex
  (`pascual.vila@avania.es`). **No leer ni pedir la contraseña.**

## Pruebas

Chromium sin pantalla con Playwright (`/usr/lib/node_modules/openclaw/node_modules/playwright-core`), vídeos de prueba
hechos con ffmpeg. Para probar la entrada: copia local con un usuario temporal (correo inventado y clave aleatoria) en
un htpasswd del scratchpad, nunca en el de producción. Probar escritorio 1360 y móvil 390. Este servidor decodifica vídeo por software: los saltos tardan
más que en el Mac.

Editor: Drive de mentira (`drivefalso.mjs` en el scratchpad; como servidor https con `--host-resolver-rules` para
pruebas grandes: interceptar con Playwright trozos de 32 MB agota la memoria). Pruebas pesadas siempre con
`systemd-run --scope -p MemoryMax=3G` para no tocar la memoria de los clientes.

Bitácora: `bitacora.md`.
