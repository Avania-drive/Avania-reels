# Bitácora · Revisor EDIT AI

## 4-dic-2026 · Primera versión
- App estática en `app/`: reproductor con barra de tiempo, marcas por tipo, miniatura flotante, forma de onda,
  velocidades y paso por fotograma; panel «Marcar error» con tipos, acciones rápidas (subtítulos, corte, texto, efecto,
  zoom, volumen, sonido), dictado por voz, prioridad y captura del fotograma; lista con filtro, editar, duplicar y borrar;
  cambios generales; librerías de estilos y efectos editables con exportar/importar; revisión de versión anterior
  (Resuelto / Sigue mal); exportación Markdown, ZIP de capturas y JSON.
- Pruebas en Chromium: recorrido completo (cargar, renombrar, tramo y sin tramo, todas las acciones de subtítulo, efecto
  de librería, cambios generales, recargar, exportar, v2, formato no compatible, WebM horizontal) sin errores de consola.
  Vídeo de 4,7 GB y 28 min: listo en 0,8 s, onda en segundo plano en 34 s, la página no se traba.
- Publicación: Docker nginx `avania-reels` detrás de Traefik (HTTPS Let's Encrypt), usuario y contraseña de nginx,
  actualización automática cada minuto desde GitHub (temporizador systemd).

## 4-dic-2026 · Acceso con correo
- Usuario de acceso cambiado a `pascual.vila@avania.es` (como en Avania Setex), misma contraseña.
- `cambiar-clave.sh` propone el correo por defecto y rechaza usuarios que no sean un correo.

## 4-dic-2026 · Mismo aspecto y misma entrada que Avania Setex
- Pantalla de entrada propia (`/entrar`) con email y contraseña, igual que la de Setex, en vez de la ventanita del
  navegador. Sesión de 30 días con cookie firmada; «Salir» en el menú. Servicio nuevo `avania-reels-acceso` (Node, sin
  dependencias); la contraseña sigue siendo la misma (la comprueba nginx con su fichero de claves). Freno de 8 fallos en
  15 minutos por IP. Sin «¿Has olvidado tu contraseña?»: no hay recuperación (se cambia con `cambiar-clave.sh`).
- Toda la interfaz con el aspecto de Setex: menú lateral de 252 px con logo + REVISOR, tarjeta de arriba (vídeo abierto y
  correo), filas con icono en cajita, grupo LIBRERÍAS desplegable, Salir y pie «guardado en este ordenador»; se pliega a
  solo iconos y en móvil es un cajón con botón «Menú». Contenido en tarjetas sobre crema (Warm Clinic), Inter, filtros en
  chips, modo oscuro automático. Nuevo: pantalla «Revisiones guardadas» y ventana de atajos.
- Pruebas en Chromium (1360 claro y oscuro, 390 móvil): entrada, contraseña mala, salir, plegar, cajón; recorrido
  completo de funciones sin errores de consola.
- `actualizar.sh`: si cambia `nginx.conf` reinicia el contenedor (antes recargaba y seguía leyendo el archivo viejo).

## 4-dic-2026 · Tema claro, oscuro o del sistema
- Selector «Claro · Oscuro · Sistema» abajo del menú, encima de «Salir» (lo pidió Pascual). Por defecto, Sistema (como
  Avania Setex). La elección se guarda en el navegador (`revisor-tema`) y la aplica `js/tema.js` antes de pintar, también
  en `/entrar` (ruta pública nueva en nginx). Con el menú plegado solo se ve el icono del tema activo y cada clic pasa
  al siguiente. Logo claro u oscuro y controles nativos (`color-scheme`) siguen al tema elegido.
- Pruebas en Chromium (1360 con sistema claro y oscuro, 390 móvil): los tres modos, recarga, menú plegado, entrada;
  recorrido completo sin errores de consola.

## 4-dic-2026 · Editor EDIT AI y motor en el servidor
- Segunda app en `/editor` (pedido de Pascual): Ajustes con las 12 rutas (Drive o carpeta del servidor, «Crear
  estructura en Drive», «Comprobar», `ajustes.json` en la raíz), nuevo pedido con 1–5 brutos subidos a Drive por trozos
  y reanudables (miniatura, duración, resolución, orientación, HDR/Dolby Vision/D-Log; orden, papel y nota), estilos,
  tipografías, colores con contraste, iconos IC1–IC5, música con ficha y efectos, envío (`pedido.json`, `pedido.md`,
  aviso), panel de pedidos y sala de edición con los 9 personajes, paradas para aprobar, errores con «Reintentar»,
  confeti y modo sencillo. Mismo aspecto que el Revisor y Avania Setex (Pascual lo eligió frente al navy de la guía).
- Barra común «Editor · Revisor» y librerías compartidas (misma base del navegador y `librerias.json` v2 con R10, E00–E03).
- Revisor: «Abrir en el Revisor» trae la versión de Drive con cliente, nombre, versión y estilo ya puestos; botón
  «Guardar en la carpeta del pedido» (solo con vídeos de un pedido) que deja las correcciones en `correcciones/` y avisa
  al motor. Lo de siempre sigue igual (prueba completa del Revisor: 28 de 28).
- Servicio nuevo `avania-reels-editor` (permiso de Google guardado en el servidor, solo root; el ID y la clave del
  cliente los pega Pascual en Ajustes) y CSP propia para `/editor`.
- Motor en el servidor (Pascual lo prefirió al Mac Mini): systemd lo despierta al llegar un aviso (sin revisiones
  periódicas), uno a la vez, con prioridad baja y límites (1,5 CPU, 3 GB). Baja pedido y brutos (solo lectura), lanza
  Claude Code como usuario `editai` (solo escribe en su carpeta, no ve las claves) y sube a Drive lo que va saliendo.
  Registro en `EDIT AI/registro-motor.txt`. Órdenes `avania-motor estado | pausar | seguir | procesar`.
- Incidencia en pruebas: la primera prueba de 5 × 2 GB interceptaba la subida con Playwright y el proceso de prueba
  llegó a 4,7 GB; el sistema lo cerró. No afectó a ningún servicio (ninguno se reinició). Las pruebas grandes van ahora
  con un Drive de prueba como servidor y con límite de memoria de 3 GB.
- Incidencia al publicar (4-dic, 12:53–12:55 hora de Madrid): el actualizador instalado en el servidor era una copia
  antigua sin «levantar servicios nuevos», así que no se creó `avania-reels-editor` y nginx no arrancaba (no encontraba
  «editor»). El Revisor estuvo caído 1–2 min. Arreglado levantando los servicios a mano; `instalar-motor.sh` deja el
  actualizador al día. Lección: si cambia `actualizar.sh`, copiarlo al servidor **antes** de publicar.

## 4-dic-2026 · Todo se llama Avania Reels
- A petición de Pascual («absolutamente, para todo»): producto **Avania Reels** con dos apps, Editor y Revisor. Títulos,
  marca del menú («avania REELS»), entrada, exportación, documentos y la carpeta raíz de Drive por defecto
  («Avania Reels» en vez de «EDIT AI»). Motor: orden `avania-reels-motor`, servicios `avania-reels-motor.*`, usuario
  `avania-reels`, carpeta `/srv/avania-reels`. Se mantiene el nombre interno de la base del navegador del Revisor
  (`revisor-edit-ai`) para no perder las revisiones guardadas. La exportación ya no dice «del Mac Mini».

## 4-dic-2026 · Arreglo: la carpeta del pedido «de confianza»
- El primer pedido real se paró en el puesto 2: Claude Code sin pantalla ignoraba los permisos de `.claude/settings.json`
  porque la carpeta del pedido no estaba marcada «de confianza» (y cada pedido es una carpeta nueva). Ahora el motor la
  marca antes de cada turno. Probado con el Claude Code real del servidor (`avania-reels-motor prueba`: ffmpeg y Python
  sin pedir permiso; sigue sin poder leer la carpeta privada del motor).
- Las reglas de lectura prohibida del motor usaban `/ruta` (relativa) en vez de `//ruta` (absoluta): corregido.
- Orden nueva `avania-reels-motor biblioteca`: el motor lee bien las carpetas de «AVANIA REELS», pero «03 Recursos»,
  «07 Efectos de sonido», «09 LUTs» y «05 Iconos/IC2» están vacías: falta subir los documentos del proyecto.

## 4-dic-2026 · Motor también en el Mac Mini
- Pedido de Pascual: poder editar en el Mac Mini cuando está en casa (va más rápido). En cada pedido se elige
  «Servidor» o «Mac Mini»; los avisos siguientes van al mismo motor; en la sala, «Pasar al servidor / al Mac Mini».
- El Mac se conecta al servidor con una conexión que se queda abierta (sin revisar cada X minutos), se empareja con un
  código de un solo uso desde Ajustes y guarda su llave en el Llavero. El permiso de Google sigue solo en el servidor.
- Instalador `deploy/instalar-mac.sh`; se actualiza solo al publicar. Prueba completa: 47 de 47 (simulando el Mac en
  el servidor). Pendiente: instalarlo en el Mac de verdad y probar allí el sandbox de macOS.

## 4-dic-2026 · Varios Mac, cancelar pedido y avisos de sesión más fiables
- Pascual quiere alternar entre servidor, MacBook y Mac Mini: ahora se emparejan los Mac que haga falta (cada uno con su
  llave y su cola; volver a emparejar el mismo Mac lo reconoce por su nombre). En cada pedido y en la sala se elige el
  equipo con un desplegable.
- Botón «Cancelar pedido» en la sala: el motor que lo edita para a Claude (y a lo que haya lanzado), el pedido queda
  «Cancelado», su carpeta va a «02 Pedidos/cancelados» y se borran los temporales (pidió Pascual): carpeta de trabajo de
  cada equipo y vídeos intermedios a la papelera de Drive. Brutos y versiones finales no se tocan.
- «Claude Code no tiene la sesión iniciada» salía también por fallos de intentos anteriores (se leía todo el registro
  del pedido): ahora solo cuenta lo de ese intento y, si es otro fallo, se enseña el último mensaje de Claude Code.
  En el Mac, si la configuración de Claude no se lee bien, el motor ya no la reescribe.
- Pruebas: Mac 67 de 67 (dos Mac a la vez, cancelar mientras edita), motor del servidor con su usuario 22 de 22.

## 4-dic · Sala de edición: iconos de cristal en 3D

- Pedido de Pascual: cambiar los monigotes planos por gráficos en 3D de cristal, animados y más bonitos.
- `app/editor/js/sala.js` (`figura`): cada puesto tiene ahora un icono SVG con una pieza de color con volumen (degradados
  y brillo) detrás y un cristal esmerilado delante, que la deja ver desenfocada. Las piezas son: caja que cae en la bandeja,
  bocadillo con onda de voz, tijeras sobre la película, tarjeta «Aa» de subtítulos, esfera y pirámide con destellos,
  nota musical con mesa de mezclas, gota de color sobre la rueda RGB, botón de reproducir con anillo de progreso, y
  escudo con lupa que lo aumenta.
- Animaciones solo en el puesto activo: flota, un brillo recorre el cristal y cada pieza se mueve a su manera. Si falla,
  tiembla y sale una insignia «!». «Color original» sale en un cartel. En «Te toca» todo queda quieto.
  El modo sencillo y «reducir movimiento» las apagan.
- CSS en `editor.css` (prefijo `v3-`). Probado en Chromium, en claro y oscuro, a 1360 y 390, sin desbordes ni errores.

## 4-dic · Arreglo: el servicio del Editor se caía al cerrar un vídeo
- Al cerrar o saltar un vídeo de la sala (proxy `/editor/api/medio/…`), cancelar el flujo de Drive daba un error sin
  recoger y el contenedor `avania-reels-editor` se reiniciaba (10 veces hoy). Ahora se corta el flujo con `destroy()`.
  Probado cortando 5 descargas seguidas sin caída.

## 4-dic · Revisiones del Revisor en el servidor (verlas en cualquier ordenador)
- Pascual no veía en el Mac Mini la revisión de esta mañana: el Revisor la guardaba solo en el navegador del ordenador
  donde se hizo. Ahora cada revisión se guarda también en el Postgres del servidor (base nueva `avania_reels`, con
  copia cada noche como las demás). **Solo marcas y textos**: el vídeo y las capturas siguen sin salir del ordenador
  (lo eligió Pascual); en el otro ordenador las capturas se vuelven a sacar del vídeo al abrirlo.
- Al abrir el Revisor en un ordenador, las revisiones que solo estaban en su navegador se suben solas. «Revisiones
  guardadas» enseña también las del servidor («en otro ordenador»); al abrir el mismo vídeo se recupera la revisión.
  Si dos ordenadores cambian la misma, gana el último cambio. Borrar una revisión la borra también del servidor.
- Indicador abajo del menú: «guardado en el servidor», «guardando…» o «sin conexión: guardado solo aquí» (se reintenta solo).
- Probado en Chromium con dos navegadores contra la base real (10 de 10), escritorio 1360 y móvil 390, sin errores.

## 4-dic · «Abrir en el Revisor» desde el móvil se quedaba pillado
- En el iPhone, el Revisor bajaba el vídeo entero de Drive a la memoria antes de abrirlo: el primer intento se cortó
  a medias y en el segundo la pestaña se recargó sola al terminar la bajada (el iPhone la cerró por memoria).
- Ahora el vídeo que viene del Editor se abre al momento y se lee por trozos (`ArchivoRemoto` en `app/js/app.js`):
  el reproductor lo pide directamente al Editor, y la huella, la forma de onda y las capturas leen solo lo que necesitan.
  Misma huella que el archivo del disco, así que recupera la misma revisión. Forma de onda «simple» solo hasta 80 MB.
- Probado en Chromium como móvil 390: abre, reproduce, captura, forma de onda y datos del pedido, sin errores.

## 4-dic · Iconos siempre animados y puesto 10 «Actualizar la revisión»
- Iconos de la sala: antes solo se movía el del puesto que trabajaba, y en «Te toca» se quedaban todos quietos
  (Pascual: «no están animados»). Ahora todos flotan suaves, cada uno a su ritmo, y el que trabaja o te espera
  tiene su animación completa. Siguen quietos con «reducir movimiento» del sistema y en el modo sencillo.
- Idea de Pascual: las correcciones que se mandan desde el Revisor no se veían en la sala. Nuevo **puesto 10
  «Actualizar la revisión» (La Correctora)**: al llegar correcciones, el motor las aplica al montaje sin render final
  y para en «Te toca: revisión actualizada» con la lista de puntos (✓ aplicada / ! no se ha podido y por qué).
  **Generar** → render (8) y control de calidad (9) → versión siguiente. «Pedir cambios» para retocar antes.
  Contrato: `esperaAprobacion.tipo = "revision"` con `puntos` (`motor/estado-json.md`, tabla de `motor/CLAUDE.md`).
- El Revisor, al enviar las correcciones, dice dónde mirarlas (Editor → Pedidos → el pedido → puesto 10).
- Probado con la prueba completa del Editor (Drive de mentira) más 6 comprobaciones nuevas del puesto 10.

## 4-dic · La sala con robots de trabajo
- Pascual mandó de referencia un robot blanco en 3D con portátil («así quiero los agentes de trabajo»; era un recurso
  de Icons8 con marca de agua, así que no se usa: dibujo propio en el mismo estilo). `app/editor/js/robots.js`: un robot
  blanco brillante con visor oscuro, ojos azules que brillan y antena, y a su lado el objeto de su tarea (caja,
  micrófono con cascos, tijeras y película, tarjeta «Aa», figuras, nota y ecualizador con cascos, paleta y pincel,
  portátil con «play», escudo con gafas de inspector, hoja de correcciones con lápiz).
- Siempre flotan y parpadean; el que trabaja enciende la antena, teclea y le sale el bocadillo «…»; el que te espera
  saluda con la mano. Con error, ojos naranjas y tiembla. Quitados los iconos de cristal y su CSS (`v3-`).
- Probado en Chromium: claro y oscuro a 1360, móvil 390, sin errores ni desbordes.

## 4-dic · Miniaturas de los estilos
- Pedido de Pascual. Una miniatura vertical (9:16) por estilo, R01–R10 y E00–E03, en `app/data/miniaturas/<CÓDIGO>.png`.
  Las hace `deploy/miniaturas/generar.mjs` solo con HTML, con las tipografías, las paletas y los iconos del
  catálogo, más lo que dice la guía de «Reel superior». La persona es una silueta dibujada, sin fotos de nadie.
  Los textos van a la altura del pecho y no tapan la cara. Son **muestras orientativas para aprobar**: los
  documentos de cada estilo aún no están en Drive.
- En el Editor (Estilos y la ficha de cada estilo) salen estas si no hay una propia en Drive
  (`03 Recursos/miniaturas/<CÓDIGO>`). La de Drive manda.

## 4-dic · Ajustes también en la base de datos
- Pascual: «guarda todo lo que consideres que debes guardar en la base de datos». Lo que aún vivía solo en el navegador
  y conviene ver igual en el Mac Mini y en cualquier ordenador: **lista de clientes, librerías de estilos y efectos
  editadas y últimos valores** del formulario. Ahora se guardan también en `avania_reels` (tabla nueva `ajustes`).
  Al abrir el Revisor o el Editor se traen los más nuevos y se suben los que solo estaban en ese navegador; si dos
  ordenadores cambian lo mismo, gana el último cambio. Sin conexión se guardan en el navegador y se suben al volver.
- Se quedan fuera a propósito: vídeos y capturas (regla de Pascual), permisos de Google y llaves de los equipos
  (secretos, en archivos solo de root), colas del motor (las vigila el motor) y pedidos (viven en Drive).
- Probado con dos navegadores (escritorio 1360 y móvil 390) contra la base real con una copia aparte del servicio,
  5 de 5, sin errores; datos de prueba borrados.

## 5-dic · Eliminar un pedido cancelado (sin dejar rastro)
- Pascual: los pedidos cancelados se quedaban para siempre y no había forma de quitarlos; quiere borrarlos con todo lo
  que usaron, sin que quede nada en caché, y que antes de borrar se le pida confirmación de lo que se va a borrar.
- En la sala de un pedido **cancelado** sale «Eliminar pedido» (en los demás no; antes hay que cancelarlo). Primero hace
  inventario y lo enseña: carpeta de salida (estado, muestras, intermedias, finales, correcciones), carpeta del pedido,
  brutos subidos (con su tamaño en GB), avisos de Drive, lo que guarda el servidor (cola, destino, cancelado), revisiones
  del Revisor, carpeta de trabajo de cada motor y lo de este navegador. Hay que marcar «Entiendo que se borra todo» para
  activar «Borrar todo para siempre». **No va a la papelera de Drive: no se puede recuperar.**
- Seguridad: solo borra una carpeta si es de este pedido (la salida por su `pedido.json`; pedido y brutos porque se llaman
  como el pedido). Los brutos elegidos desde otra carpeta de Drive no se tocan. El servidor rechaza eliminar un pedido
  que no esté cancelado.
- Servidor (`/editor/api/eliminar`): quita los avisos de todas las colas, destino y cancelado, vacía las revisiones del
  Revisor de ese pedido (quedan como borradas) y manda el aviso `eliminar` a cada motor (servidor y Macs), que borra su
  carpeta de trabajo. El Revisor, al abrirse en cualquier ordenador, borra sus copias de revisiones borradas (con
  capturas y forma de onda) y no las vuelve a subir; si una se rehízo después, se respeta.
- Probado en Chromium (1360 y 390) con Drive de mentira, 36 de 36; revisiones contra la base real con filas de prueba
  (borradas al acabar); limpieza del Revisor en los dos tamaños.

## 5-dic · Mediciones de tiempos del motor
- Pascual quiere saber si trabajar en local (Mac Mini) iría más rápido que con Drive. Antes de cambiar nada, el motor
  mide cada turno: bajada de brutos (tamaño y MB/s), biblioteca, tiempo de Claude y de **cada puesto** mientras está
  activo (Escucha, Corte, Render…; lo lee de `estado.json` cada 2 s, archivo local), subidas a Drive (vídeos y veces que
  sube el estado) y en qué equipo (servidor o Mac, con procesador y memoria).
- Dónde se ve: al final de cada línea del registro del motor (`⏱ …`), `tiempos.json` en la carpeta de salida del pedido
  (Drive) y `avania-reels-motor tiempos [n]`, que enseña los últimos turnos y las medias por equipo para comparar.
- Decidido para la fase siguiente (modo local): al terminar se borran los temporales y solo quedan bruto, salida y tres
  textos (transcripción, ficha del pedido y estado), que son lo que se copia a Drive en segundo plano.
- Probado con la prueba completa del motor (Drive y Claude de mentira): 21 de 22 (el fallo es la falta de Postgres en la
  copia de pruebas, como antes).

## 5-dic · Modo automático (sin paradas)
- Pascual: se pierde mucho tiempo esperando a que apruebe. Opción nueva en el pedido, «Paradas para aprobar: Con paradas ·
  Automático». En automático el motor no para en el corte ni en la muestra: hace el vídeo entero de una vez; luego se
  revisa completo en el Revisor y las correcciones se aplican y se generan solas (sin parar en «Generar»).
- En la sala, en una parada de corte o muestra: «Aprobar y terminar en automático» (aprueba y el resto va sin paradas).
  La cabecera dice «· en automático». Campo `automatico` en `pedido.json` (opciones) y `estado.json`; reglas en
  `motor/CLAUDE.md` y `motor/estado-json.md`.
- Probado en Chromium (1360 y 390): 18 de 18.

## 5-dic · Tutoriales (estilo R11)
- Pascual: los tutoriales llevan muchas capturas de pantalla además de los brutos; una carpeta por tutorial con número.
  Decidido: número **por cliente**, todo (también el vídeo final) **dentro de la carpeta del tutorial**, y en recursos
  caben imágenes, grabaciones de pantalla y documentos.
- Con R11 en el pedido aparecen «Tutorial nº» (propone el siguiente libre del cliente) y «Capturas y recursos» (hasta 150,
  de una en una, se ordenan arrastrando y cada una admite una nota de qué se ve o qué señalar).
- Drive: `11 Tutoriales/<cliente>/<NN> <nombre>/` con `brutos/`, `capturas/` y `salida/`. La carpeta se crea al subir el
  primer archivo; al enviar se renombra si cambió el nombre y las capturas pasan a `01 …`, `02 …` en su orden.
  Ruta nueva «Tutoriales» en Ajustes (dentro de la raíz de verdad).
- Motor: baja las capturas y recursos a `recursos/` del pedido (solo lectura) y Claude las monta según R11
  (`motor/CLAUDE.md`, apartado Tutoriales). Al eliminar un tutorial se borra su carpeta entera.
- Arreglado en las pruebas: el bruto y las capturas creaban la carpeta a la vez y la segunda chocaba; ahora se crea una vez.
- Probado en Chromium (1360 y 390) con Drive de mentira: 29 de 29; eliminar, automático y motor siguen igual.

## 5-dic · Mac Mini: «El bruto «aude» no se puede leer»
- En la comparación, el pedido del Mac Mini se paró tras el corte (34 tramos · 2:16 → 1:17) con ese error. «aude» era
  `.claude` (una carpeta oculta que aparece dentro de `brutos/` en el Mac) sin sus tres primeros caracteres: la
  comprobación de brutos con ffprobe la trataba como un vídeo. Ahora solo comprueba archivos normales, no ocultos.

## 6-dic · Botones «Pasar a automático» y «Eliminar pedido» siempre a la vista
- Pascual no encontraba ninguno de los dos (ya estaban publicados): «Eliminar» solo salía en pedidos cancelados y el
  automático solo al crear el pedido o en una parada de aprobación.
- Ahora los dos están siempre en la cabecera de cada pedido (Pedidos → abrir el pedido):
  - «Pasar a automático»: vale en cualquier momento. Si el motor está trabajando, lo deja apuntado en `respuestas.json`
    y el motor aprueba solo la siguiente parada y sigue (`seguirEnAutomatico` en `motor/motor.mjs`). Después muestra
    «En automático ✓». No sale en pedidos cancelados.
  - «Eliminar pedido»: vale en cualquier pedido. Si no está cancelado, la confirmación lo avisa y primero lo cancela
    (si el motor está editando, se para) y después borra todo.
- Probado: motor en automático (aprueba corte y muestra solo → «Versión 1 lista»), eliminar 42 de 42, automático 18 de 18;
  Chromium 1360 y 390.

## 6-dic · Brutos desde la carpeta del Mac (sin subirlos a Drive)
- Pascual: si el pedido se edita en el Mac, no tiene sentido subir el bruto a Drive y que el Mac lo vuelva a bajar.
  Elegido: **una carpeta fija** en el Mac, `~/AvaniaReels/Brutos`.
- El motor del Mac crea la carpeta y manda al servidor la lista de vídeos (sin ocultos ni archivos que no son vídeo, con
  tamaño, duración y medidas por ffprobe) al conectarse, cuando cambia algo en la carpeta y cuando la web pulsa
  «Actualizar lista» (`POST /editor/equipo/brutos`, `GET /editor/api/equipo-brutos`; solo en memoria).
- En «Nuevo pedido», con un Mac elegido en «Dónde se edita», sale «Carpeta Brutos de «Mac…»» con casillas. Lo que aún
  se está copiando (cambiado hace menos de 15 s) no se puede marcar. Subir a Drive sigue como alternativa.
  En `pedido.json` el bruto va con `mac` (nombre en la carpeta) y `equipo`, sin `driveId`.
- El motor del Mac copia el bruto a la carpeta del pedido con un clon APFS (instantáneo, sin ocupar más disco) en solo
  lectura; el original no se toca. Al llegar a «Versión N lista» lo sube a Drive en segundo plano (`01 Brutos/<pedido>`,
  cola `copias-drive.json`, sigue si se reinicia) y apunta `driveId` y `brutosCarpetaId` en los dos `pedido.json`.
- No se puede enviar al servidor un pedido con brutos del Mac, ni pasarlo a otro equipo hasta que estén copiados en Drive.
  «Eliminar pedido» avisa de que el vídeo original de la carpeta Brutos no se borra.

## 6-dic · Inventario antes de enviar
- Pascual: al pulsar «Enviar a edición» el pedido se activaba directamente. Ahora sale primero un resumen de todo lo pedido
  (dónde se edita, con o sin paradas, vídeo, brutos y dónde están, estilo, tipografías, colores, iconos, música, opciones
  y textos) con «Volver y cambiar» o «Sí, enviar a edición».
- Probado en Chromium (1360 y 390): carpeta del Mac + inventario 32 de 33 (la que falla es de la prueba: el Claude de
  mentira va como root y escribe 1 byte en la copia; el original queda intacto), tutoriales 29 de 29, automático 10 de 10.

## 6-dic · Plantillas (para que todos los vídeos salgan iguales)
- Pascual: una «foto» de todo lo de las librerías junto. Elegido: **varias por cliente, una predeterminada (★)**.
- Librerías › **Plantillas** (`app/editor/js/plantillas.js`): estilo y complementos, tipografías, colores, iconos, música
  (pista, nivel, efectos), opciones (animaciones, color, subtítulos, muestra, paradas), destino y formato. No guarda
  brutos, nombre, guion, notas ni llamada a la acción. Se guardan en el servidor (ajuste `plantillas` en Postgres):
  iguales en todos los ordenadores.
- Nuevo pedido: sección «Plantilla» arriba (elegir, «igual que la plantilla» / «has cambiado algo», guardar cambios o
  guardar como plantilla nueva). Al elegir un cliente con plantilla ★, se pone sola (si el pedido no tenía plantilla o
  tenía otra sin tocar). En el menú, ★ junto a «Plantillas» (★* si hay cambios). El inventario y `pedido.json`/`pedido.md`
  dicen qué plantilla lleva y si va con cambios.
- Probado en Chromium (1360 y 390), con el servidor de ajustes simulado y un segundo ordenador: 18 de 18; tutoriales
  29 de 29 y automático 18 de 18 siguen bien.

## 6-dic · Seguimiento de cada acción (para no quedarse a ciegas)
- Pascual: al devolver la revisión desde el Revisor al Editor no se sabía si había llegado, si se estaba cargando o si se
  había quedado parada; lo mismo en muchas otras acciones. Ahora cada acción abre un **panel de seguimiento** abajo a la
  derecha con sus pasos y el estado de cada uno (en espera, en marcha, hecho, aviso, fallo).
- Acciones con seguimiento: «Enviar al pedido» del Revisor, responder en la sala (Generar, Pedir cambios, aprobar), enviar
  un pedido nuevo, Reintentar, Cancelar; los botones de Ajustes y Duplicar se quedan «ocupados» mientras trabajan.
- Pasos del motor: «Aviso al motor» (en la cola del servidor o del Mac, cuántos tiene delante, motor en pausa o Mac
  desconectado), «El motor lo recoge» y «Trabajando» (puesto, línea y %). Termina en verde con «Versión N lista» o en la
  siguiente parada, y en rojo si el motor falla o el pedido se cancela. Enlace «Ver el pedido».
- El panel sigue al recargar y se ve tanto en el Revisor como en el Editor (`app/js/seguimiento.js`, guardado en el
  navegador). Servidor: `GET /editor/api/seguimiento` junta la cola, el motor y el `estado.json` de Drive; el motor del
  servidor apunta en `motor-trabajando.json` qué está haciendo.

## 6-dic · Visor de la revisión actualizada
- Pascual: en la parada «revisión actualizada» las correcciones se veían con un icono muy pequeño y no se podía saber si
  estaban bien. Ahora: el vídeo de la revisión al lado de las correcciones, cada una en una tarjeta con «✓ Hecha» o
  «! Sin hacer» en grande, la nota del motor y «▶ Ver en el vídeo», que salta a ese momento (1,5 s antes) y lo reproduce.
  Mientras suena se marca la corrección que se está viendo. Resumen arriba: N hechas, N sin hacer.
- Motor: el vídeo de la revisión (`intermedias/revision_v<n>.mp4`) pasa a ser obligatorio y cada punto lleva
  `tiempoPrevia` (dónde se ve en ese vídeo, que con los cortes puede cambiar); sin él, el salto es aproximado.
- Probado en Chromium (1360 y 390): 19 de 19 (visor, saltos, panel en cola → trabajando → versión lista, recarga, en el
  Revisor, pausa, fallo, móvil).

## 7-dic · «Revisiones guardadas» no encontraba el vídeo
- Pascual: al pulsar «Intro 00 · v2» en Revisiones guardadas pedía el archivo y no lo encontraba. Causa: esa revisión se abrió
  desde el Editor, así que el vídeo está en Google Drive (carpeta de salida del pedido, `finales/`), no en el ordenador; la
  lista solo sabía reabrir vídeos del disco.
- Ahora: al abrir desde el Editor la revisión guarda el id del vídeo en Drive (`drive`). Al pulsarla en la lista se abre
  directamente desde Drive; las antiguas (sin ese dato) se buscan por pedido y versión con `GET /editor/api/video-version`
  (lee `estado.json` → `versiones`). Si la versión ya no está, lo dice claro (qué versiones hay).
- Cada fila dice dónde está el vídeo («Vídeo en Google Drive…» con enlace «Abrir la carpeta en Drive», o «Vídeo en el
  ordenador: «nombre»»).
- Probado en Chromium (1360 y 390): 22 de 22; búsqueda en Drive del servidor probada con un Drive simulado.

## 7-dic · Editor más rápido
- Pascual: «la carga de las ventanas es muy lenta». Causa: al entrar se hacían unas 13 consultas a Google Drive, muchas una
  detrás de otra, antes de pintar nada; y cada cambio de pantalla volvía a leerlo todo desde cero.
- Arreglos: el Editor guarda en el navegador lo último que leyó de Drive (raíz, ajustes, lista y estado de los pedidos,
  ids de vídeos y miniaturas, las 8 últimas salas; `cache` en `estado.js`, clave `editor-cache-v1`; nada secreto) y pinta
  al momento; luego lo refresca por detrás. El acceso a Drive de 1 h se guarda en la pestaña. Estado del servidor y
  acceso a Drive se piden a la vez; los ajustes y el índice se leen directamente por su id. Las librerías ya no frenan la
  lista ni la sala. Mientras la sala enseña lo guardado, lo de «Te toca» no se puede pulsar (por si estuviera viejo).
  Precarga de todos los módulos (`modulepreload`) y CSS/JS comprimidos con gzip en nginx (reinicia el contenedor web).
- Medido con un Drive simulado que tarda 300 ms por consulta: recargar Pedidos 3,1 s → 0,2-0,4 s; volver a Pedidos desde
  la sala 1,3 s → 0,1-0,3 s; volver a abrir una sala 0,8 s → 0,1-0,3 s. La primera vez en un ordenador sigue en ~2,5 s.

## 7-dic · Tablero de pedidos y archivo por cliente
- Pascual: los pedidos se van a acumular; tablero por estado y archivar los terminados por cliente para buscarlos luego.
- Pedidos › **Tablero** con cuatro columnas: Enviados (esperando al motor), En edición (trabajando; los fallos, en naranja
  con su motivo), Te toca (paradas para aprobar) y Terminados (versión lista o cancelados). En el móvil, una debajo de otra
  con «Te toca» arriba.
- En Terminados: casillas, «Todos» y «Archivar (n)». Se apunta en `pedidos.json` (`archivado` + `final` con estado y
  versiones); los archivados ya no se leen de Drive cada 20 s (la lista no se vuelve más lenta al crecer).
- Pedidos › **Archivo (n)**: agrupado por cliente, filtro por cliente, búsqueda por nombre, cliente o estilo y «Sacar del
  archivo». Pulsar una tarjeta abre su sala como siempre.
- Probado en Chromium (1360 y 390): tablero 22 de 22; seguimiento 19, automático 18, plantillas 18, tutoriales 29 y motor
  de verdad 10, sin fallos.

## 7-dic · Lotes e interruptor «Procesar»
- Pascual: poder mandar archivos por lotes y dejarlos en «Enviados», con un interruptor de procesar sí/no; al encenderlo,
  que empiece a trabajar y pase a edición.
- Nuevo pedido › **Cómo se envía**: «Un vídeo con todos los brutos» o «Lote: un vídeo por bruto» (hasta 20 brutos; cada uno
  se envía como pedido aparte, con la misma configuración, como bruto principal y con el nombre de su archivo, detrás del
  nombre del vídeo si se escribe). Y «Procesar al enviar: Sí / No». Con «No» el pedido se crea en Drive con estado
  **«En espera»** y no se avisa al motor. Los tutoriales no tienen lote.
- Tablero › Enviados: **interruptor** en cada tarjeta (encendido = en cola; apagado = en espera) y «▶ Procesar todos (n)».
  Encender = estado «Pendiente» + aviso al motor (con seguimiento); apagar antes de que empiece = nueva ruta
  `/editor/api/retirar` (lo saca de las colas y de la espera por pausa; no lo cancela). Si ya ha empezado o un Mac ya lo
  ha recibido, lo dice y remite a «Cancelar pedido». En la sala, botón «Procesar ahora» / «Dejar en espera».
- Motor: la orden `procesar` (revisar Drive a mano) se salta los pedidos «En espera»; si llega el aviso de uno, lo trata
  como pendiente. Un pedido en espera para un Mac apunta ya su destino en el servidor.
- Probado en Chromium (1360 y 390): lote-e2e 25 de 25 (incluida la orden `procesar` del motor de verdad); tablero 22,
  plantillas 18, tutoriales 29, seguimiento 19 y automático con motor de verdad, sin fallos.

## 7-dic · Cambiar el nombre de un pedido
- Pascual: «no hay ninguna manera de cambiarle el nombre al pedido». En la sala, botón «✎ Cambiar nombre» junto al título.
- Cambia el nombre en `pedidos.json` (tablero y sala), en `pedido.json` (carpeta del pedido, que el motor relee en cada
  turno, y copia en la salida), rehace `pedido.md` y renombra la carpeta de salida conservando la fecha
  («AAAA-MM-DD Nombre»; la de los tutoriales no se toca). `estado.json` solo se toca si el motor no está trabajando (si no,
  lo pisaría). Los vídeos ya hechos conservan su nombre; el id del pedido no cambia.
- Probado en Chromium (1360 y 390): renombrar-e2e 11 de 11; tablero 22 de 22.

## 7-dic · Formato 4:5 para LinkedIn
- Pascual: faltaba el 4:5 para vídeos de LinkedIn. Editor: formato «4:5» y destino «LinkedIn» (que pone 4:5 solo).
  Revisor: «LinkedIn 4:5» en Datos del vídeo y se reconoce solo al abrir un vídeo 1080×1350. El motor ya lo renderizaba
  (1080×1350, `motor/CLAUDE.md`). Probado en Chromium (1360 y 390): 6 de 6.

## 7-dic · Archivo plegable por cliente
- Pascual: «que sea plegable, que no esté tan largo». Pedidos › Archivo: cada cliente es un grupo plegable (`<details>`)
  con su número de pedidos y cuándo se archivó el último. Cerrados de entrada; se abren solos al buscar, al elegir un
  cliente o si solo hay uno. Los que se abren a mano se recuerdan en el navegador (`editor-archivo-abiertos`).
  «Abrir todos» / «Cerrar todos». Probado en Chromium (1360 y 390): tablero 28 de 28.

## 7-dic-2026 · Revisor: tipo de cambio «Insertar archivos»
- Pedido de Pascual: poder meter diapositivas, capturas o vídeos que faltan al marcar un error. Nuevo tipo «Insertar archivos»
  con cuatro acciones (pantalla completa, encima del vídeo con posición, sustituir el tramo, meter entre medias) y una zona
  para soltar o elegir archivos, que se pueden reordenar y quitar. Sin archivos no deja guardar.
- Los archivos se guardan en el navegador (almacén nuevo `adjuntos`, base v2). Al enviar las correcciones al pedido se suben
  primero a `correcciones/` del pedido en Drive (ruta nueva `/editor/api/correcciones/archivo`, en flujo, hasta 2 GB) y el
  texto los nombra en orden («Insertar 03-1 …»); no se vuelven a subir al reenviar. También van en el ZIP (`archivos/`).
- Motor: instrucciones para usarlos en el puesto 10 (sin deformar, PDF por páginas, vídeos sin su audio, avisar si falta uno).
- Pruebas en Chromium 1360 y 390 (36/36) y de la ruta del servidor contra Drive simulado (8/8). Falta probar la subida
  contra Google Drive real.

## 7-dic-2026 · Panel de seguimiento arriba a la derecha
- Pascual: el panel de seguimiento tapaba el botón de abajo a la derecha. Ahora va arriba a la derecha (en móvil, bajo la barra
  de arriba) y tiene un botón «–» que lo encoge a una pastilla («1 en marcha», «Hecho», «Con error»); se queda así al recargar
  y se abre solo cuando empieza algo nuevo. Probado en Chromium 1360 y 390, Revisor y Editor (20/20).

## 7-dic-2026 · «Guardando en la carpeta» y Ajustes › Carpetas plegable
- Revisor (Pascual): al pulsar «Guardar en la carpeta del pedido» se cierra el modal «Correcciones para el editor» y sale un
  aviso en el centro «Guardando en la carpeta…» (con «Subiendo archivo k de n» si hay archivos para insertar). Al terminar
  pasa a «✓ Guardado en la carpeta del pedido» y se va solo; si falla, se quita y sale el error. Función común `cartel()` en
  `app/js/util.js`. El aviso de «Revisión enviada» ya dice «arriba a la derecha».
- Editor › Ajustes: «2 · Carpetas» se pliega y despliega pulsando el título. Se recuerda en el navegador; sin elección, abierto
  solo si falta conectar Drive o la raíz.
- Probado en Chromium 1360 y 390 (13/13 en cada ancho). Publicado (3d49e28).

## 7-dic-2026 · Vídeos del iPhone saturados («colorado como un cangrejo»)
- Causa: el iPhone graba en HDR (HLG / Dolby Vision) y el vídeo final es normal (SDR). La opción por defecto del Editor,
  «No tocar (conservar el HDR del móvil)», hacía que el motor se saltara la conversión; y convertido «a lo directo», sin
  ajustar los brillos, sale saturado y rojizo (+30 % de saturación en la prueba).
- Ahora el motor pasa a color normal todo bruto HDR al recibirlo, una sola vez y antes de editar, con la cadena que más se
  parece al original en una prueba con niveles de iPhone (blanco a 203 nits, BT.709, tonemap «mobius»). En el servidor lo
  baja a la vez a 1080 por el lado corto (un 4K a 60 fps tarda ~4 min por minuto de vídeo; a 4K serían ~16); en los Mac
  conserva la resolución. El original sigue en Drive. La sala lo dice en el puesto 1 («1 HDR pasado a color normal»).
- Claude ya no vuelve a convertir ni sube la saturación (motor/CLAUDE.md, puesto 7).
- Editor: la opción se llama «No tocar (color como se grabó)»; los borradores y plantillas con el texto antiguo se pasan solos.
- Probado: recorrido completo del motor con Drive simulado y un HLG vertical de prueba (bruto 1080×1920 BT.709, original
  intacto, no se repite en los turnos siguientes) y la opción en Chromium 1360 y 390. Falta probarlo con un vídeo real de iPhone.

## 8-dic-2026 · Al guardar las correcciones, se pasa a la sala del pedido
- Pascual: al «Guardar en la carpeta del pedido» salían dos avisos de más (el panel de seguimiento y el aviso de abajo)
  además del del centro; mejor cambiar de pantalla al Editor para ver por dónde va.
- Ahora solo sale el aviso del centro («Guardando en la carpeta…», con los archivos para insertar si los hay). Al terminar
  dice «Guardado. Abriendo el pedido en el Editor…» y abre `/editor/#pedido/<carpeta de salida>`: la sala enseña la cola y
  el puesto 10. La sala acepta también la carpeta de salida como identificador del pedido (`vistaDetalle` en `pedidos.js`).
- Si falla, se queda en el Revisor con el error abajo. Si el pedido está cancelado, avisa y no cambia de pantalla.
- Probado en Chromium 1360 y 390 (7/7 en cada ancho; sin Drive en la prueba, la sala con datos reales falta verla).

## 8-dic-2026 · Cambiar nombre renombra las carpetas y botón «✓ Aprobar» → Definitivos
- Pascual: al cambiar el nombre del pedido deben cambiar también las carpetas de Drive. Ahora cambian la carpeta de salida y
  la de brutos (conservando la fecha), la del tutorial («NN nombre») y, si ya está aprobado, el vídeo de Definitivos. La
  carpeta de «02 Pedidos» lleva el código del pedido y no cambia (el motor la busca por él). El seguimiento dice qué se ha renombrado.
- Pascual: botón para aprobar el vídeo terminado y guardarlo en Drive, en definitivos. «✓ Aprobar» en cada versión de la sala
  y en el Revisor, al lado de «Generar correcciones» (solo si el vídeo viene de un pedido). Pide confirmación (en el Revisor avisa
  si hay correcciones marcadas, que no se envían), copia el vídeo dentro de Drive a «Avania Reels/12 Definitivos/<cliente>/<nombre>.mp4»
  y lo apunta en `aprobado.json` de la salida. La sala enseña «✓ Aprobada la versión N» con enlace a la carpeta. Aprobar otra
  versión deja una sola copia (la anterior, a la papelera). Ruta nueva «Definitivos» en Ajustes › Carpetas.
- Revisor en móvil: el título va arriba y los botones debajo (con «✓ Aprobar» no cabían).
- Probado en Chromium 1360 y 390 con Drive de mentira y una copia del servidor (25/25) y la prueba de guardar correcciones (14/14).
  Falta probarlo contra el Drive de verdad.

## 9-dic-2026 · Elegir el LUT en el pedido, con imagen de ejemplo
- Pedido nuevo › Opciones de edición: con «Color de la imagen: Aplicar LUT» sale la fila **LUT**, con un desplegable
  («Automático (D-Log → el de DJI)» o uno de la carpeta «09 LUTs») y una galería con la imagen de ejemplo de cada LUT;
  clic en la tarjeta = elegirlo. Con otra opción de color se esconde y la elección se conserva.
- «Importar LUT»: archivo .cube o .3dl + imagen de ejemplo (las dos obligatorias); se suben a «09 LUTs» y el LUT queda
  elegido. La imagen se reduce a 960 px (JPEG) y se guarda como «<nombre del LUT>.ejemplo.jpg» (el motor no la baja).
  «Añadir ejemplo» / «Cambiar ejemplo» en cada tarjeta (la imagen anterior va a la papelera). Mismo nombre: no se duplica.
- `pedido.json` → `opciones.lut { archivo, driveId }` (o `null` = automático); `pedido.md` e inventario lo dicen;
  copiar pedido y plantillas lo conservan. Motor (`motor/CLAUDE.md`, color): usa exactamente ese archivo en todos los brutos
  (si es de aspecto y el bruto es D-Log, antes el de DJI); si no está en `biblioteca/luts/`, para con error.
- Probado en Chromium con Drive de mentira (`lut-e2e.mjs` del scratchpad): 25 comprobaciones, escritorio 1360, móvil 390 y oscuro.
- Visto en la prueba (ya pasaba antes): si se escribe en un campo de «Datos del pedido» y se pulsa «Enviar a edición»
  sin salir del campo, el primer clic no hace nada (la barra de abajo se repinta al salir del campo).

## 9-dic-2026 · Porcentaje al recibir los brutos
- Pascual: al recibir los brutos, que se actualice el tanto por ciento. Antes el motor solo lo cambiaba al terminar cada
  bruto (con uno solo, 0 % hasta el final). Ahora `bajar()` avisa por cada trozo y `bajarBrutos()` pone en la sala, cada 5 s
  como mucho, «Recibiendo los brutos… 37 % (1,2 de 3,4 GB)». Probado con la función real y un Drive lento de mentira.
  La prueba antigua `motor-e2e.mjs` está desfasada (no conoce el resumen de «Enviar a edición» del 6-dic).

## 9-dic-2026 · Los brutos del Mac ya no se suben a Drive
- Pascual: los brutos no hace falta subirlos a Drive (solo ellos; el resto sí), porque ralentiza muchísimo el trabajo.
  Fuera la copia en segundo plano tras la versión 1 (`encolarCopia`/`copiarADrive`/`copiarUno`, `copias-drive.json`).
  A Drive sigue yendo todo lo demás. Un pedido con brutos del Mac solo se puede editar en ese Mac (la sala no deja pasarlo
  al servidor). Textos del pedido y de la sala cambiados. Prueba del Mac (`brutosmac-sincopia.mjs`): 32/33; el fallo es de
  la propia prueba (cambia el tamaño del original a mitad), no del cambio.

## 9-dic-2026 · Plantillas en cuadrícula
- Pascual: las plantillas salían una encima de otra (una tarjeta por cliente). Ahora todas van en una sola cuadrícula
  (3 columnas en escritorio, 1 en móvil), con el cliente encima del nombre y un filtro «Cliente» si hay más de uno.
  Probado en Chromium (escritorio, móvil y oscuro; `pl-grid-e2e.mjs` 15/15) y la prueba antigua de plantillas (18/18).

## 9-dic-2026 · Cambiar el estilo de un pedido ya en edición
- Pascual: una vez metido en edición, ¿cómo cambiar estilos, tipografías, colores, iconos, música y LUTs? (el estilo que le
  había dado no le gustaba). Antes solo se podía con «Pedir cambios» escribiendo a mano o con «Duplicar pedido» (empezaba de cero).
- Botón **«Cambiar estilo»** en la sala → pantalla de resumen con cada cosa «antes → ahora» y «Cambiar», que lleva a los
  mismos menús del pedido nuevo (con un aviso arriba y «‹ Volver al resumen»); también densidad de animaciones, color de
  la imagen con su LUT y subtítulos, y «Usa una plantilla». El pedido nuevo que hubiera a medias no se toca. Barra de abajo:
  «N cambios» + «Salir sin cambiar» / «Rehacer con este estilo».
- Al rehacer: `pedido.json` (las dos copias) y `pedido.md` con lo nuevo, historial en `cambios-estilo.json` de la salida,
  estilo en el tablero y aviso `estilo` al motor. El motor conserva el corte y rehace solo lo afectado (subtítulos,
  gráficos, sonido o color), con muestra para aprobar si el pedido tiene paradas, y saca una **versión nueva**; las
  anteriores se quedan. Si aún no ha llegado a los gráficos, solo se guarda (los hará ya con el estilo nuevo).
- Probado en Chromium con Drive de mentira (`cambio-e2e.mjs` del scratchpad, 31/31: escritorio, móvil 390 y oscuro) y la
  función del motor con casos simulados (6/6). Pruebas del LUT y de plantillas repetidas sin fallos.

## 9-dic-2026 · Deshacer cambios de estilo
- Pascual: no había manera de deshacer los cambios (ni antes de rehacer ni después de verlos en el vídeo).
- En el resumen de «Cambiar estilo», cada fila cambiada tiene «↶ Deshacer» y la barra de abajo «↶ Deshacer todo» (también
  desde los menús): vuelven a lo que lleva el pedido ahora.
- Cada cambio guarda cómo era el estilo justo antes (`estiloAntes` en `cambios-estilo.json`). En el resumen sale «Volver a un
  estilo anterior» con todos los cambios hechos, y en la sala el botón «↶ Volver al estilo anterior», que abre el resumen
  con el estilo de antes del último cambio: se revisa y se pulsa «Rehacer con este estilo» (sale otra versión; también se
  puede deshacer). Si solo se quiere el vídeo de antes, la versión anterior sigue en «Versiones».
- Probado en Chromium (`cambio-e2e.mjs`, 44/44 con lo anterior: escritorio, móvil y oscuro).

## 9-dic · «Look de película» en Color de la imagen

- Pedido de Pascual: el vídeo de Paula sale lavado (grabado en D-Log) y quiere poder darle el aspecto de una película. Fuente: guía
  «Hollywood Lighting · Part 3 · 10 Film Looks» (Vision Lab HQ), PDF compartido en Drive.
- Nueva opción **«Look de película»** en Color de la imagen (pedido nuevo y «Cambiar estilo»): galería con los 10 looks (Saw VI, 300,
  Alien, American Psycho, Basic Instinct, Black Panther, Furiosa, Hellboy, Iron Man 2, The Taking of Pelham 123), cada uno con su
  fotograma, paleta, nombre en español y una línea de qué hace. Los fotogramas, sacados del PDF tal cual (1000 px), están en
  `app/editor/looks/<NN> <película>.jpg`. Catálogo y prompts originales (en inglés, sin tocar) en `LOOKS` de `app/editor/js/catalogo.js`.
- «Copiar prompt» copia el prompt completo de la guía (inicio + grade + avoid + final) para Higgsfield Relight u otra IA que reilumine.
- `pedido.json` → `opciones.look { id, pelicula, nombre, original, imagen, grade, evitar }`; `pedido.md` lo explica. El motor copia el
  fotograma a `biblioteca/looks/` (`bajarBiblioteca`, desde el repositorio: vale también en los Mac).
- Motor (`motor/CLAUDE.md`, puesto 7): primero D-Log → LUT de DJI y después el look **solo en color, contraste, grano y brillo**
  con ffmpeg (curvas, colorbalance, eq, bloom, viñeta, grano), igual en todos los brutos (como LUT), piel natural y comprobando
  fotogramas al lado del de la película. No cambia la dirección de la luz ni añade nada: eso solo lo hace una IA generativa.
- Probado en Chromium (escritorio 1360 y móvil 390): galería, elección, pedido.json/md, copiar prompt y cambio de opción.

## 9-dic-2026 · Cámara de cada bruto e «Imagen plana (log)»
- Motor: al recibir los brutos (antes de pasar los HDR a SDR) lee marca, modelo y perfil log de cada uno: etiquetas del
  contenedor, textos dentro del archivo (primeros y últimos 8 MB) y, si nada lo dice, la imagen (rango de luma y
  saturación de 5 fotogramas con `signalstats`; el D-Log de Paula da rango 44 y saturación 2,1; una imagen normal, 90–130
  y 5–18). Lo guarda en `camara-brutos.json` del pedido y lo resume en el dato de Recepción de la sala.
- Tras bajar la biblioteca elige para cada bruto en log el LUT de su cámara de «09 LUTs» (por marca, perfil y modelo; los
  LUT de aspecto como Fuji ETERNA no cuentan). «Aplicar LUT» automático ya no es solo «D-Log → DJI».
- Editor: opción nueva de Color de la imagen «Imagen plana (log), cámara desconocida»: si hay LUT de la cámara, ese; si no,
  corrección fuerte a ojo comparando fotogramas (reglas en `motor/CLAUDE.md`, puesto 7). Un bruto plano sin LUT se trata
  así también con «Corrección ligera» o «Look de película».
- Pruebas: detección con vídeos de prueba (DJI Osmo Pocket 4 → su LUT; Sony S-Log3 → el suyo; plano sin marca → sin LUT;
  imágenes normales → no planas) y Editor en Chromium a 1360 y 390.

## 9-dic-2026 · Revisor: «Aplicar corrección de color»
- Cambios generales › Color y filtros: opción nueva «Aplicar corrección de color» (pedido de Pascual). El motor corrige el
  color de todo el vídeo aunque el pedido dijera «No tocar» (con el LUT de la cámara o la corrección fuerte si el bruto es
  log); los demás ajustes de color van encima. Regla en `motor/CLAUDE.md`, puesto 10. Probado en Chromium a 1360 y 390.

## 10-dic · Librerías › Looks
- Nueva página «Looks» en el menú de Librerías: looks de película y LUTs juntos; elegir uno cambia «Color de la imagen» del pedido o del cambio de estilo; botón «Quitar».
- Importar LUT ya no obliga a poner imagen de ejemplo (sale «Sin imagen de ejemplo» y se añade luego con «Añadir ejemplo»).

## 10-dic · Mac: modelo de transcripción
- En el Mac, Claude trabaja sin internet (sandbox) y faster-whisper no encontraba el modelo «small» en la caché. Ahora el motor, fuera del sandbox, comprueba el modelo antes de cada pedido y lo baja si falta (`modeloWhisper()` en `motor.mjs`); Claude trabaja con `HF_HUB_OFFLINE=1` para que use la copia local sin intentar conectarse.

## 10-dic · Cola del motor y velocidad
- «Reintentar» de MAD-015 no arrancaba: el aviso estaba en la cola del MacBook detrás de 9 pedidos nuevos del lote (21 vídeos, uno a uno, 10-15 min cada uno). Ahora los avisos que se piden a mano (reintentar, aprobar, correcciones, cambio de estilo, cancelar…) pasan delante de los pedidos nuevos.
- En los Mac, Claude y ffmpeg trabajan con prioridad baja (nice 15) para que el Mac siga respondiendo mientras se revisa en él.
- Velocidad comprobada: el servidor sirve los vídeos de Drive a ~16 MB/s (≈1 s hasta el primer dato) y los finales tienen el índice al principio; la lentitud venía del MacBook al 100 % con el lote.
- Nueva orden de diagnóstico: `avania-reels-motor drive <archivo de la raíz> [líneas]` y `avania-reels-motor drive pedido <trozo> [resumen]`.
- Eliminados (a petición de Pascual) 3 pedidos repetidos del lote, enviados dos veces con el mismo bruto: copias de las 9:04-9:05 de PRISAS 01 MAD, PRISAS 01 MAD 2 y PRISAS 05 PROF. Cancelados y eliminados en el servidor (colas y Mac), su salida y su carpeta de pedido a la papelera de Drive y fuera del tablero. Se quedan las copias de las 9:02. PRISAS 05 MAD(1) no es copia (otro archivo).
- Nueva orden `avania-reels-motor drive quitar <id>` (salida y carpeta del pedido a la papelera de Drive y fuera de pedidos.json).
- El MacBook no se actualiza solo (en Ajustes sale «actualizado: no»; el Mac mini sí): su `git pull --ff-only` falla en silencio. Por eso sigue con el motor viejo (sin la prioridad de los avisos manuales ni la comprobación del modelo) y los 7 «Reintentar» de MAD-015 siguen detrás del lote. Pedido a Pascual: actualizarlo a mano en el Terminal. Nueva orden `avania-reels-motor drive avisos <trozo>`.

## 15-dic-2026 · HDR del iPhone en los Mac: ffmpeg-full

- El MacBook paraba un pedido con «le falta zscale». Desde 2025 el `ffmpeg` de Homebrew viene sin zimg y `brew reinstall ffmpeg` no lo
  arregla; el completo es `ffmpeg-full`. El motor (`ffmpegHDR()` en `motor.mjs`) usa para pasar a SDR el primer ffmpeg con zscale y tonemap:
  el del PATH o el de `…/opt/ffmpeg-full/bin/` de Homebrew. No recuerda el «no», para que «Reintentar» funcione tras instalarlo con el motor encendido.
- Aviso nuevo: «En el Mac, abre Terminal y escribe brew install ffmpeg-full… y pulsa Reintentar» (pasar al servidor solo si los brutos no son del Mac).
- `deploy/instalar-mac.sh` instala `ffmpeg-full` si el ffmpeg no trae zscale.
- Después, el MacBook dijo que un bruto «no se puede leer» y era falso: al instalar `ffmpeg-full`, Homebrew deja roto el `ffmpeg` normal
  (librerías actualizadas). Ahora, en los Mac, si existe `ffmpeg-full` su carpeta va delante en el PATH para todo (motor y Claude), y si ffprobe
  falla, el motor mira si ffprobe arranca: si no, lo dice (con el error real) en vez de culpar al bruto. El aviso del bruto lleva el detalle.

## 16-dic-2026 · Tipografías: «Añadir a parejas recomendadas»

- Pedido de Pascual. En Librerías › Tipografías, con 2 o 3 letras elegidas que no sean ya una pareja de la lista, sale el botón
  «＋ Añadir a parejas recomendadas» (pide un nombre). Si ya existe, dice cuál. Las parejas propias van en `ajustes.json` de Drive
  (`parejasPropias`, como las tipografías importadas), salen al final con «Añadida por ti» y un «Quitar». Código: `botonPareja()`,
  `parejas()` en `app/editor/js/librerias.js`. Sirve también en «Cambiar estilo».
- Arreglo de paso: al cambiar de familia, el peso se ajusta al más cercano que tenga la nueva (antes podía quedar uno que no existía).
- Probado en Chromium (1360, 390 y oscuro) con el Drive de mentira: 16 comprobaciones.

## 23-dic-2026 — Usuarios y permisos por app
- Pedido de Pascual: administración de usuarios con interruptores para usar el Editor o el Revisor, y alta de marketing@avania.es.
- Página **Usuarios** (`/usuarios`, en el menú encima de «Salir», solo administradores): alta con Editor / Revisor / Administrador,
  enlace de un solo uso (7 días) para crear la contraseña, nueva contraseña, desactivar y borrar. Los cambios valen al momento.
- nginx comprueba el permiso de cada app en sus páginas; sin permiso, la entrada manda a la que sí tiene. La barra solo enseña las apps activadas.
- La entrada de siempre (fichero de claves) queda como propietario, con todo y sin poder quitárselo. Usuarios en `/var/lib/avania-reels/usuarios.json` (solo root, contraseñas con scrypt).
- Probado en una copia local (Chromium, 1360 y 390): 25 comprobaciones bien (enlaces falsos y usados, apps quitadas, desactivar, borrar, otro origen).
- Límite (resuelto el mismo día, ver más abajo): las API del Editor seguían abiertas a cualquier usuario con sesión.

## 23-dic-2026 — Revisiones por usuario, de 10 en 10 y borrado por selección
- Pascual: las revisiones de todos los usuarios se mezclaban. Ahora cada uno ve solo las suyas, en el servidor (`003_revisiones_por_usuario.sql`, aplicado el 23-dic: las existentes pasan a quien las guardó; 5 de Pascual y 1 de marketing) y en el navegador (copias con `dueno`).
- Dos personas pueden revisar el mismo vídeo sin pisarse.
- «Revisiones guardadas»: 10 por página con flechas, casillas, elegir página o todas y «Borrar seleccionadas».
- Probado en copia local con base de prueba (17 comprobaciones bien).

## 23-dic-2026 — Eliminar pedidos desde el Archivo
- Pascual: en el Archivo, poder borrar de uno en uno o todos. Eligió «eliminar del todo» (como «Eliminar pedido» de la sala: Drive para siempre, servidor, revisiones y carpeta del motor).
- Botón «Eliminar» en cada pedido archivado y «Eliminar los N» arriba (respeta la búsqueda y el cliente elegido). Inventario, lista y casilla de confirmación antes de borrar.
- Probado con el Drive de mentira (13 comprobaciones: uno, todos, cancelar no borra, el pedido activo no se toca).

## 23-dic-2026 — Funciones del Editor cerradas por usuario
- Pascual: cerrar también las funciones internas del Editor. Las que usa el Revisor (ajustes, revisiones, correcciones, aprobar, seguimiento, abrir el vídeo de Drive) piden Editor o Revisor; todas las demás (pedidos, motor, Google Drive, equipos, cancelar, eliminar…) solo el Editor. Sin ninguna app: nada.
- Probado en la copia de prueba con usuarios solo Revisor, solo Editor y sin apps.
