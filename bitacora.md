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
