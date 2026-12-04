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
