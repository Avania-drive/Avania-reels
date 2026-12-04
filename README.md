# Avania Reels

Dos herramientas en **https://reels.goavania.com**, con la misma entrada (tu email y contraseña, como en Avania Setex) y una barra arriba para pasar de una a otra: **Editor** · **Revisor**. Comparten las librerías de estilos y efectos.

- **Editor** (reels.goavania.com/editor): preparas la edición de un vídeo a partir de los brutos y se la encargas al motor de Avania Reels, que la monta en el servidor. Sigues el trabajo en directo y apruebas cada paso.
- **Revisor** (reels.goavania.com): revisas el vídeo que sale, marcas cada error en su segundo exacto y generas las correcciones.

## Avania Reels · Editor

**La primera vez** (solo una): en **Ajustes**, conecta Google Drive, pulsa «Crear estructura en Drive» y luego «Comprobar». Todo vive en la carpeta **Avania Reels** de tu Drive (brutos, recursos, música, salidas…).

1. **Nuevo pedido**: arrastra de 1 a 5 brutos (se suben a Drive; si se corta la conexión, siguen donde iban) y rellena cliente, nombre y lo que quieras pedir. Arrastra los brutos para ordenarlos y dile a cada uno su papel.
2. **Elige el estilo** (y, si quieres, complementos), **las letras**, **los colores**, **los iconos** y **la música**. La barra de abajo te dice lo que falta.
3. **Enviar a edición**. El motor empieza solo en menos de un minuto. En **Pedidos** ves la sala de edición: cada personaje es un paso (el Cartero recibe los brutos, el Oyente transcribe, la Cortadora corta…).
4. **Cuando te toca** (aprobar el corte o la muestra), la sala se para y te enseña el vídeo: «Aprobar» o «Pedir cambios» con lo que quieres.
5. **Versión lista**: celebración. Pulsa «Abrir en el Revisor», marca lo que falle y, en «Generar correcciones», pulsa **«Guardar en la carpeta del pedido»**: el motor saca la versión siguiente solo.

Más cosas:
- **Duplicar pedido**: mismo encargo con otros brutos.
- Si una tarjeta se pone **naranja**, el motor no ha reaccionado en 5 minutos; si sale un **problema**, la sala te dice qué hacer y tienes «Reintentar».
- **Modo sencillo** (Ajustes): la sala sin animaciones.
- **Importar** estilos, tipografías, iconos o música: desde su pantalla; se guardan en su carpeta de Drive.

### El motor

Trabaja en el servidor, de uno en uno, y solo cuando llega un pedido o una respuesta tuya (no está mirando cada rato). Nunca modifica ni borra los brutos. Deja un registro de cada trabajo en **Avania Reels/registro-motor.txt**.

- **Pausarlo y activarlo**: en Ajustes del Editor, botón «Pausar el motor» / «Activar el motor» (o pídeselo a Claude). Lo que llegue mientras está en pausa espera y no se pierde.
- **Procesar a mano lo pendiente**: dile a Claude «procesa los pedidos pendientes».

### El motor en tus Mac (opcional: Mac Mini, MacBook…)

Puedes emparejar varios Mac y elegir en cada pedido (y en la sala, con el desplegable «Editar en») dónde se edita.

El mismo motor puede trabajar también en tu Mac Mini, que va más rápido cuando estás en casa. **En cada pedido eliges dónde se edita** («Dónde se edita: Servidor · Mac Mini», con un punto verde si el Mac está conectado). Las aprobaciones y las correcciones van al mismo sitio que su pedido. Si el Mac está apagado, el pedido espera a que se encienda; en la sala de edición, «Pasar al servidor» lo manda al servidor (y «Pasar al Mac Mini», al revés). Solo se puede cambiar en una parada, no a mitad de un turno.

- **Instalarlo (una vez)**: Ajustes del Editor → «Motor en el Mac Mini» → «Añadir Mac Mini». Te da un código y una orden para pegar en el Terminal del Mac. El instalador pone las herramientas (con Homebrew), el motor en `~/AvaniaReels` y lo deja arrancado siempre; luego, si te lo pide, `claude` → `/login`.
- **Comprobarlo**: en el Terminal del Mac, `avania-reels-motor prueba`.
- **Cancelar un pedido**: botón «Cancelar pedido» en la sala. El motor se para y borra los temporales (su carpeta de trabajo y los vídeos intermedios, a la papelera de Drive). Los brutos y las versiones finales se quedan.
- Se actualiza solo cuando se publica una versión nueva. Registro: `~/AvaniaReels/motor.log` y **Avania Reels/registro-motor-mac.txt**.
- El permiso de Google Drive sigue solo en el servidor: el Mac le pide accesos de 1 hora con su llave (guardada en el Llavero). «Quitar el Mac Mini» en Ajustes la anula.

---

## Avania Reels · Revisor

Revisa los vídeos que entrega el editor, marca cada error en su segundo exacto y genera un texto ordenado con todas las correcciones para pegárselo al editor.

**Dónde está:** https://reels.goavania.com. Se entra con tu email y contraseña, igual que en Avania Setex, y la sesión dura 30 días. Pensado para Chrome en Mac.

Tiene el mismo aspecto que Avania Setex: menú a la izquierda (se puede plegar con la flecha de arriba), tarjetas blancas sobre fondo crema. Abajo del menú eliges el tema: Claro, Oscuro o Sistema (sigue al Mac; es lo que viene por defecto).

**El vídeo nunca sale de tu ordenador.** Se abre desde tu disco y se ve en el navegador; no se sube al servidor ni a GitHub. (Si lo abres desde un pedido del Editor, se trae de tu Drive, donde ya estaba.) Las correcciones se guardan solas en Chrome, en ese mismo ordenador.

## Cómo se usa

1. **Abre el vídeo**: arrástralo a la ventana o pulsa «Abrir vídeo». La primera vez te pide cliente, nombre (el mismo que el guion), versión, formato, estilo y, si quieres, el guion.
2. **Revísalo**: muévete por la barra de tiempo (al pasar el ratón ves una miniatura) y, cuando veas un error, pulsa **M**. El vídeo se para y se abre el panel de la derecha: elige el tipo, usa una acción rápida o escribe (o dicta) qué hay que cambiar, y pulsa **Intro**.
3. **Genera las correcciones**: pulsa «Generar correcciones», luego «Copiar» y pégaselo al editor. Si quieres, descarga también las capturas (.zip).

Si cierras Chrome, al volver a abrir el mismo archivo aparecen tus correcciones donde las dejaste. En la pantalla de inicio tienes las revisiones guardadas.

## Atajos de teclado

| Tecla | Qué hace |
|---|---|
| Espacio | Reproducir / pausa |
| ← → | Atrás / adelante 1 segundo |
| Mayús + ← → | Atrás / adelante 5 segundos |
| , y . | Fotograma anterior / siguiente |
| M | Marcar error |
| S | Marcar error de subtítulo |
| Intro | Guardar la corrección |
| Esc | Cancelar la corrección |

## Más cosas

- **Error que dura un tramo**: con el panel abierto, avanza el vídeo hasta donde acaba y pulsa «Fijar fin aquí».
- **Cambiar el nombre del vídeo**: haz clic en el título. Las correcciones siguen con el vídeo y el nombre nuevo sale en la exportación.
- **Cambios generales**: lo que no va a un momento concreto (volumen, color, subtítulos en general, ritmo, inicio y final…).
- **Nueva versión** (v2, v3…): abre el archivo nuevo con el mismo cliente y nombre y una versión mayor. Te enseña las correcciones de la anterior para marcar «Resuelto» o «Sigue mal»; las que siguen mal salen en la exportación.
- **Librerías**: estilos (R01, R08…) y efectos. Se pueden añadir, renombrar, describir y desactivar. Los cambios se guardan en ese ordenador; para llevarlos a otro, pulsa «Exportar librerías» e impórtalas allí (o pásale el archivo a Claude para dejarlas fijas en el proyecto).
- **Formato que no se ve**: algunos MOV (ProRes) no se pueden ver en el navegador. La app lo avisa: pide al editor la versión MP4.
- **Lista de correcciones**: clic en una para ir a ese momento (un segundo antes); al pasar el ratón, «Editar», «Duplicar» y «Borrar». Arriba puedes filtrar por tipo.
- **Menú de la izquierda**: «Revisión» vuelve al vídeo abierto, «Revisiones guardadas» enseña las de este ordenador, «Librerías» abre estilos o efectos, «Atajos de teclado» los recuerda y «Salir» cierra la sesión.
