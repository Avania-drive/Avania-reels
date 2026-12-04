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
