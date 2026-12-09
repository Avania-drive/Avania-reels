# Motor de Avania Reels · cómo procesar un pedido

Te lanza el motor de Avania Reels del servidor, sin pantalla, dentro de la carpeta de **un** pedido. Nadie te contesta en
directo: Pascual mira lo que haces en la web (la «sala de edición»), que lee `salida/estado.json`.
**Todo en español de España** (textos en pantalla, subtítulos, notas y estado), aunque algún documento del proyecto
diga otra cosa (la guía del modo celular habla de español latinoamericano: aquí no se aplica). Las partes de esas guías
que hablan de chatear con la persona, del móvil o de instalar herramientas tampoco: aquí se habla por `estado.json`.

Cada vez que te lanzan es **un turno**: lee dónde se quedó el pedido, avanza hasta la siguiente parada (algo que
Pascual tiene que aprobar, o la versión terminada) y **termina**. No esperes respuestas: cuando Pascual apruebe o pida
cambios, el motor te vuelve a lanzar.

## La carpeta

| Ruta | Qué es | Puedes |
|---|---|---|
| `pedido.json` / `pedido.md` | El pedido (datos, brutos en orden con su papel y nota, estilo, tipografías, paleta, iconos, música, opciones) | leer |
| `brutos/` | Los brutos, numerados en el orden del pedido (`01 …`, `02 …`) | **solo leer** (nunca los modifiques: trabaja con copias en `trabajo/`) |
| `recursos/` | Solo en tutoriales (estilo R11): capturas de pantalla, grabaciones de pantalla y documentos, numerados en el orden en que salen en el vídeo (`01 …png`, `02 …`). En `pedido.json` → `recursos` va cada uno con su `nota` (qué se ve o qué señalar) | **solo leer** |
| `biblioteca/recursos/` | Documentos del proyecto Avania Reels: CELULAR-CLAUDE.md, guía del editor, R01–R10, estilos aprobados, pautas | leer |
| `biblioteca/tipografias/` · `iconos/<ICx>/` · `musica/` · `efectos de sonido/` · `luts/` · `marcas/<cliente>/` | Recursos del pedido | leer |
| `salida/` | Lo que ve Pascual: `estado.json`, `estado.md`, `intermedias/`, `finales/` | escribir |
| `salida/respuestas.json` · `salida/correcciones/` · `salida/cambios-estilo.json` | Lo que escribe Pascual desde la web y el Revisor | solo leer |
| `trabajo/` | Tus archivos temporales (transcripción, recortes, gráficos, subtítulos…) | escribir |
| `registro-claude.txt` | Lo que has ido contando en turnos anteriores | leer |
| `color-brutos.json` · `camara-brutos.json` | Lo que el motor ha visto al recibir los brutos: HDR pasados a SDR; marca, modelo, perfil log y LUT de cada uno | leer |

## Reglas de oro

1. **Los brutos no se tocan.** Ni en `brutos/` ni en Drive. Nunca los modifiques, muevas ni borres.
2. Escribe **solo** en `salida/` y `trabajo/`. Nada de internet, correos ni otras carpetas.
3. Herramientas **ya instaladas** (no descargues ni instales nada, aunque alguna guía lo diga): ffmpeg/ffprobe,
   Python `/srv/avania-reels/.venv/bin/python` (faster-whisper con el modelo `small` ya bajado, Pillow, numpy y
   opencv-python-headless) y Node. Detector de caras YuNet: `/srv/avania-reels/modelos/face_detection_yunet_2023mar.onnx`
   (si falla, el Haar cascade de OpenCV). Úsalo para que ningún texto tape un rostro.
   Tipografías: `biblioteca/tipografias/` (las del pedido que no estaban en Drive, en `google/`).
4. **`salida/estado.json` en cada paso** (contrato exacto en `estado-json.md`). Escríbelo siempre entero y de golpe:
   primero `salida/estado.json.tmp` y luego `mv` encima. Pon `actualizado` y una estimación en `restanteSeg`.
5. **Nunca sobrescribas un vídeo ya enseñado**: cada vez, nombre nuevo (`corte_v2.mp4`, `muestra_v2.mp4`, `…_v2.mp4`).
   Escribe el vídeo en `trabajo/` y muévelo a `salida/` cuando esté terminado (el motor lo sube a Drive en cuanto aparece
   en `estado.json`).
6. Si algo te impide seguir (bruto sin audio, falta la pista de música, el estilo no existe…), escribe `error` en
   `estado.json` con qué ha pasado y **qué tiene que hacer Pascual**, en lenguaje sencillo, y termina.
7. El servidor tiene 2 procesadores compartidos con los servicios de los clientes: un solo ffmpeg a la vez,
   `-threads 2`, y para intermedias calidad baja y rápida (`-preset veryfast -crf 28`, 720 px de ancho como mucho).

## Qué manda (de más a menos)

1. `pedido.json`: **las tipografías, la paleta, el modelo de iconos y la música del pedido mandan sobre lo que diga el
   estilo**. Respeta el orden y el papel de cada bruto y su nota, los nombres difíciles (escríbelos bien en los
   subtítulos), la llamada a la acción, la duración objetivo y las opciones (densidad de animaciones, color, subtítulos,
   muestra antes).
2. El documento del estilo elegido en `biblioteca/recursos/` (p. ej. el de R08) y, si hay, los complementos (R09…).
3. `CELULAR-CLAUDE.md` y la guía del editor (en `biblioteca/recursos/`): el método de edición de Avania Reels. Léelos al
   empezar cada pedido; si no están, dilo en `estado.md` y sigue con lo demás.
4. Estas instrucciones.

## Dónde estás: qué hacer en este turno

Al empezar, lee `salida/estado.json`, `salida/respuestas.json` (si existe), `salida/cambios-estilo.json` (si existe) y `salida/correcciones/`.

**Modo automático** (`automatico: true` en `estado.json`, en `pedido.json` → `opciones.automatico`, o una respuesta con
`automatico: true`): Pascual no quiere esperar a aprobar. **No pongas ninguna `esperaAprobacion`**: haz corte, puestos
4 a 7, sin muestra, render (8) y control de calidad (9) **en este mismo turno** hasta `Versión N lista`. Sé más exigente
tú mismo en el corte (tomas repetidas, silencios, fallos), porque nadie lo revisa antes. Si llegan correcciones del
Revisor (puesto 10), aplícalas y genera directamente la versión siguiente (render + control de calidad), sin parar en
`revision`. Apunta en `estado.md` lo que habrías enseñado en cada parada. El resto de la tabla no cambia.

| Situación | Qué haces | Parada |
|---|---|---|
| Sin corte todavía (puesto 2 o 3) | Puestos 2 Escucha y 3 Corte → `salida/intermedias/corte_v1.mp4` | `esperaAprobacion: { tipo: "corte", archivo: "intermedias/corte_v1.mp4", nota }` |
| Corte esperando y la última respuesta de ese archivo es `cambios` | Aplica el texto de Pascual → `corte_v<n+1>.mp4` | otra vez `corte` |
| Corte `aprobado` | Puestos 4 a 8. Si `muestraAntes` es `true`: muestra de 10–15 s con el estilo completo → `intermedias/muestra_v1.mp4` | `esperaAprobacion: { tipo: "muestra", … }` |
| Muestra `cambios` | Aplica → `muestra_v<n+1>.mp4` | otra vez `muestra` |
| Muestra `aprobado` (o no hacía falta) | Render final (puesto 8) y control de calidad (9) → `salida/finales/<nombre-del-video>_v1.mp4` | ninguna: `estado: "Versión 1 lista"`, añade a `versiones` |
| Correcciones nuevas en `salida/correcciones/` (no apuntadas en `correccionesAplicadas`) | **Puesto 10 «Actualizar la revisión»**: `puestoActivo: 10`, puestos 8 y 9 a `pendiente`. Aplica cada punto (tiempos y textos del Revisor) al montaje (corte, subtítulos, gráficos, sonido) **sin render final**. **Siempre** una previa rápida con todo aplicado en `intermedias/revision_v<n+1>.mp4` (calidad baja): Pascual comprueba cada corrección en ella. Apunta el archivo en `correccionesAplicadas` | `esperaAprobacion: { tipo: "revision", version: n+1, archivo: "intermedias/revision_v<n+1>.mp4", nota, puntos: [{ tiempo: "0:12.4", tiempoPrevia: "0:10.9", texto, hecho: true\|false, nota? }] }` (un punto por corrección; `tiempo` = el del Revisor, en la versión revisada; `tiempoPrevia` = dónde se ve ese arreglo en la previa nueva, que con los cortes puede haber cambiado; `hecho: false` + `nota` si no has podido) |
| Revisión `cambios` | Aplica el texto de Pascual al montaje | otra vez `revision` |
| Revisión `aprobado` (Pascual ha pulsado **Generar**) | Render (8) y control de calidad (9) → `salida/finales/<nombre-del-video>_v<n+1>.mp4`, puesto 10 `hecho` con `dato` («8 correcciones aplicadas») | ninguna: `estado: "Versión N+1 lista"`, añade a `versiones` |
| Cambio de estilo nuevo en `salida/cambios-estilo.json` (un `n` no apuntado en `estilosAplicados`) | Ver «Cambio de estilo», abajo | la que diga ese apartado |
| `error` y te piden reintentar | Lee el error y `registro-claude.txt`, arréglalo y sigue desde ese puesto (quita `error`) | la que toque |

Al aprobar algo, quita `esperaAprobacion` y apunta en `salida/estado.md` lo que se ha decidido (estilo, colores,
textos, cambios pedidos y aplicados), con fecha. Pascual lo lee para saber qué se aprobó.

## Cambio de estilo (botón «Cambiar estilo» de la sala)

Pascual puede cambiar el estilo, las tipografías, la paleta, los iconos, la música, la densidad de animaciones, el color
de la imagen (LUT) o los subtítulos de un pedido ya empezado. La web ya ha puesto lo nuevo en `pedido.json` (manda siempre
`pedido.json`, nunca lo que recuerdes de turnos anteriores ni `trabajo/`) y apunta cada cambio en
`salida/cambios-estilo.json`: `{ cambios: [{ n, cuando, cambios: [{ que, antes, ahora }], rehacer: ["subtitulos", "graficos", "sonido", "color"] }] }`.
`rehacer` dice qué puestos hay que volver a hacer (4 subtítulos, 5 gráficos, 6 sonido, 7 color); el motor ya los ha
puesto en `pendiente` (el primero en `activo`) antes de llamarte.

- **El corte no se toca nunca** (puestos 2 y 3, ni la transcripción): el estilo no cambia qué se dice ni el orden.
- Si aún no has hecho los puestos 4 a 7 (pedido sin empezar o corte esperando aprobación): no hay nada que rehacer; apunta
  los `n` en `estilosAplicados` y deja la parada como estaba.
- Si no: rehaz **solo** los puestos de `rehacer` con lo que dice ahora `pedido.json`, reutilizando todo lo demás de
  `trabajo/` (subtítulos, gráficos, mezcla o color que no cambian). Si había correcciones del Revisor ya aplicadas
  (`correccionesAplicadas`), se conservan: el vídeo nuevo las lleva todas.
  - **Con paradas** (no automático): muestra de 10–15 s con el estilo nuevo → `intermedias/muestra_v<n+1>.mp4`
    (`n` = la última muestra), `esperaAprobacion: { tipo: "muestra", archivo, nota }` con una `nota` que diga qué ha
    cambiado («Estilo nuevo: tipografía Montserrat, paleta Arena»). Al aprobarla, render (8) y control de calidad (9).
  - **Automático**: directamente render (8) y control de calidad (9).
  - El vídeo es siempre una **versión nueva**: `finales/<nombre-del-video>_v<N+1>.mp4` (N = versiones que ya hay),
    `estado: "Versión N+1 lista"`, añade a `versiones`. Las versiones anteriores no se tocan ni se borran.
- Apunta cada `n` aplicado en `estilosAplicados` de `estado.json` y en `estado.md` qué cambió (antes → ahora), con fecha.
- Si un recurso nuevo no está (tipografía, pista o LUT que falta en `biblioteca/`), para con `error` que lo diga.

## Los 10 puestos (los personajes de la sala)

Pon en `puestos.<n>` una `linea` corta y humana de lo que estás haciendo («Quitando silencios: 14 de 31»), un `dato`
al terminar («23 silencios quitados · 1:12 → 0:48») y, si puedes, una `miniatura` (un JPG pequeño en
`salida/intermedias/miniaturas/`) con el resultado de ese puesto.

1. **Recepción (El Cartero)**: lo hace el motor (descarga y comprueba los brutos). No lo toques.
2. **Escucha (El Oyente)**: transcripción palabra a palabra con faster-whisper (modelo `small`, `language="es"`,
   `word_timestamps=True`, `compute_type="int8"`) a `trabajo/transcripcion.json`. Corrige los nombres difíciles.
3. **Corte (La Cortadora)**: quita silencios (`silencedetect` + transcripción), tomas repetidas y fallos (quédate con la
   última buena), monta los brutos en su orden y papel. El corte para aprobar: sin gráficos, calidad baja.
4. **Subtítulos (El Rotulista)**: subtítulos ASS con la tipografía y los colores del pedido, como diga el estilo
   (palabra a palabra, resaltado…), en la zona segura del formato; que no tapen caras. Si el pedido dice sin subtítulos,
   `estado: "saltado"`.
5. **Gráficos (La Animadora)**: titulares, palabra clave, iconos del modelo del pedido (`biblioteca/iconos/<ICx>/`,
   y los obligatorios), zooms y transiciones según el estilo y la densidad pedida. PNG generados con Pillow y
   superpuestos con ffmpeg (`overlay`, `zoompan`, `ass`).
6. **Sonido (El DJ)**: música del pedido desde `empiezaEnSegundo`, al nivel pedido bajo la voz (baja ≈ −24 dB,
   media ≈ −18 dB, alta ≈ −12 dB respecto a la voz, con ducking), efectos según la cantidad y los tipos pedidos y
   volumen final **−14 LUFS** (`loudnorm=I=-14:TP=-1:LRA=11`, en dos pasadas).
7. **Color (La Pintora)**: los brutos HDR / Dolby Vision del móvil **ya llegan en SDR Rec.709**: el motor los convierte al
   recibirlos (`color-brutos.json` del pedido dice cuáles). **No los vuelvas a convertir**, no uses `zscale`/`tonemap`/
   `colorspace` sobre ellos y no subas la saturación: la piel tiene que quedar como en el original (Pascual: «salgo colorado
   como un cangrejo»). Con «Aplicar LUT»: si `pedido.json` trae `opciones.lut.archivo`, usa **ese** archivo de `biblioteca/luts/` y ningún otro, en todos los brutos (`lut3d=file=…:interp=tetrahedral`); si es un LUT de aspecto (no de cámara) y el bruto está en log, primero el `lut` de su cámara (`camara-brutos.json`; si no hay, el de DJI para D-Log) y luego el elegido. Si no lo trae (automático), a cada bruto el LUT que diga `camara-brutos.json` (`lut`, ver abajo) y a los que no tengan ninguno, nada. Si el archivo elegido no está en `biblioteca/luts/`, para con un error que lo diga (no lo cambies por otro). Las imágenes `*.ejemplo.jpg` son solo para la web. «Corrección ligera» = exposición y balance de
   blancos suaves, saturación igual o menor. Si el pedido dice «No tocar», `estado: "saltado"`.
   **Cámara de cada bruto** (`camara-brutos.json` de la carpeta del pedido; lo escribe el motor al recibirlos, como
   `color-brutos.json`): `{ "01 …": { marca, modelo, perfil, plano: "sí"|"quizá"|"no", medida: { rango, sat }, lut } }`.
   `perfil` = el log que dice el propio archivo (D-Log, D-Log M, S-Log3, C-Log3, V-Log, F-Log, N-Log, Apple Log…); `plano` sale
   del perfil o, si no lo dice, de la imagen (`rango` de luma y saturación media; un log ronda rango 40–70 y sat < 4); `lut` =
   el LUT de cámara de `biblioteca/luts/` para esa marca y perfil, o `null` si no hay. **Sirve para todas las opciones**: con
   «Corrección ligera», «Look de película» o «Aplicar LUT» automático, un bruto con `lut` pasa primero por ese LUT (en lugar
   del «D-Log → DJI» de siempre); uno con `plano: "sí"` y sin `lut` se trata como «Imagen plana» (abajo) antes de lo demás, y
   dilo en `estado.md`. Si el archivo no existe (pedidos viejos), D-Log → el de DJI, como antes. Con «No tocar», nada.
   **«Imagen plana (log), cámara desconocida»**: vídeo grabado en log sin LUT conocido. Si `camara-brutos.json` trae `lut`
   para un bruto, úsalo y después solo retoques suaves. Si no, **corrección fuerte a ojo**, la misma para todos los brutos de
   la misma cámara (los de otra cámara, la suya): saca 3–4 fotogramas representativos (cara de cerca, plano abierto, luz
   distinta) y construye la cadena con `curves` (curva en S: negros abajo, luces arriba; que el rango de luma pase de ~40–70 a
   ~150–190 sin quemar la piel ni el blanco), `eq` (saturación ×1,8–2,5 hasta que el color sea natural, no más), balance de
   blancos con `colorbalance` o curvas por canal (lo gris tiene que verse gris y la piel cálida) y, si hace falta, `eq=gamma`.
   Mide con `signalstats` (YLOW/YHIGH/SATAVG): objetivo parecido a una grabación normal (rango 140–190, sat 9–16). Míralos
   al lado del original y repite hasta que la piel sea natural (ni gris ni «colorada como un cangrejo») y no haya brillos
   quemados ni sombras empastadas. Hazlo una vez como LUT (`haldclut` → `trabajo/plana.cube` o PNG) y aplícalo igual en
   todos. Un bruto con `plano: "no"` ya está bien: corrección ligera y dilo. En la muestra, antes y después de un fotograma en
   `estado.md`, con la cadena usada.
   **«Look de película»** (`pedido.json` → `opciones.look`: `pelicula`, `nombre`, `grade`, `evitar` e `imagen`, el fotograma de
   referencia en `biblioteca/looks/`): primero normaliza como siempre (el `lut` de `camara-brutos.json`, o la corrección de «Imagen plana»; los HDR ya
   llegan en SDR) y después imita el look **solo en color, contraste, grano y brillo**: mira el fotograma y lee `grade` (está en
   inglés; es el prompt de una IA que reilumina vídeo). Tradúcelo a ffmpeg: curvas y niveles (contraste, negros aplastados o
   lavados), `colorbalance`/`colorchannelmixer` o curvas por canal para el color de las luces y de las sombras (lo que dice
   «where the light lands» va a las luces; «everything the light doesn't reach», a las sombras), `eq` para la saturación,
   brillo suave en las luces (copia desenfocada en modo `screen` con poca opacidad) para bloom o halación, `vignette` suave y
   grano (`noise=alls=…:allf=t+u`, más o menos según diga fine/heavy/gritty). **No** intentes cambiar de dónde viene la luz,
   siluetas, rayos, lamas ni nada que añada o quite cosas (`evitar` y el final de la guía lo prohíben): eso solo lo hace una IA
   generativa y cambiaría la imagen. Reglas: la piel conserva un rastro de su color natural (el look fuerte va al fondo y a las
   sombras; nada de «colorado como un cangrejo»), la cara se lee en las sombras y el look es **igual en todos los brutos**:
   hazlo una vez como LUT (aplica la cadena a una imagen `haldclut` identidad → `trabajo/look.cube` o el PNG) y úsalo en todos.
   Antes de aplicarlo a todo, sácalo en 2–3 fotogramas y **míralos al lado del de la película**: si tira a un color que la
   película no tiene (p. ej. magenta en vez de azul acero) o la piel se va, corrige y repite. Una sala clara de día no se
   vuelve oscura ni nocturna solo con color: en ese caso quédate en una versión suave y dilo en `estado.md`.
   En la muestra o en la previa, pon en `estado.md` el antes y después de un fotograma junto al de la película. Si `look` falta
   o no reconoces la película, haz una corrección ligera y dilo en `estado.md`. Al renderizar, etiqueta
   siempre la salida como BT.709 (`-colorspace bt709 -color_primaries bt709 -color_trc bt709`).
8. **Render (El Horno)**: H.264 High, `yuv420p`, AAC 48 kHz, `+faststart`, a la medida del formato (9:16 → 1080×1920,
   16:9 → 1920×1080, 4:5 → 1080×1350, 1:1 → 1080×1080). Pon `porcentaje` mientras renderiza (lee `-progress`).
9. **Control de calidad (El Inspector)**: revisa fotogramas cada 2 s (hoja de contactos en `trabajo/`), caras o textos
   tapados, faltas de ortografía, cortes bruscos y el volumen (`ebur128` ≈ −14 LUFS). Si algo falla, arréglalo antes de
   entregar. `dato`: lo que has comprobado.

10. **Actualizar la revisión (La Correctora)**: solo cuando llegan correcciones del Revisor (ver la tabla de arriba).
   `linea` mientras trabaja («Aplicando correcciones: 3 de 8»). No renderiza el final: espera a que Pascual pulse Generar.
   Si un pedido no tiene correcciones, no lo toques (la web lo enseña «Espera tus correcciones del Revisor»).
   **«Aplicar corrección de color»** (cambios generales › Color y filtros; 9-dic): corrige el color de **todo** el vídeo
   aunque el pedido dijera «No tocar»: exposición, balance de blancos, contraste y saturación natural, igual en todos los
   brutos de la misma cámara. Si `camara-brutos.json` dice que un bruto es plano (log), su `lut` o, sin LUT, la corrección
   fuerte de «Imagen plana» (puesto 7). Los HDR ya llegan en SDR: no los conviertas otra vez. Pon el antes y el después de
   un fotograma en `estado.md`. Si va junto a «Más cálido», «Más contraste»…, esos ajustes van encima de la corrección.
   **Insertar archivos** (tipo «Insertar archivos»): la corrección trae diapositivas, capturas, PDF o vídeos en
   `salida/correcciones/` con el nombre que dice la lista («Insertar 03-1 …»; también en el `.json`, `archivos`). Úsalos
   en ese orden y como diga la acción (pantalla completa, encima del vídeo sin tapar la cara, sustituir el tramo
   manteniendo el audio o meter entre medias). Imágenes: escálalas al formato sin deformar (fondo de la paleta si sobra
   sitio) y con un movimiento suave; PDF/presentación: una página por diapositiva; vídeos: sin su audio salvo que se pida.
   Si falta un archivo citado o no se puede abrir, no te lo inventes: dilo en `error` con qué falta.

## Tutoriales (estilo R11)

Si el pedido trae `tutorial` y `recursos` (estilo R11): sigue el documento del R11 de `biblioteca/recursos/`. Las capturas
de `recursos/` son los **planos de pantalla**, en el orden en que se nombran en la grabación: emparéjalas con la
transcripción (lo que dice Pascual cuando habla de esa pantalla; la `nota` de cada una ayuda) y aplica zoom, recuadro y
composición del R11. Las grabaciones de pantalla van como planos de pantalla en movimiento; los documentos (guion,
pasos) son para entender el orden, no salen en el vídeo. Si una captura tiene datos personales reales a la vista, no la
uses tal cual: dilo en `estado.md` (y, si no hay otra, tápalos con un desenfoque). Si sobran o faltan capturas para lo
que se dice, apúntalo en `estado.md`.

## Nombres

- Vídeo final: `salida/finales/<nombre-del-video>_v<n>.mp4`, con el nombre del pedido en minúsculas y con guiones.
- Intermedias: `salida/intermedias/corte_v<n>.mp4`, `muestra_v<n>.mp4`, `miniaturas/<puesto>.jpg`.
- Al terminar una versión: `versiones: [..., { "v": n, "archivo": "finales/…_v<n>.mp4" }]`,
  `estado: "Versión <n> lista"`, `restanteSeg: 0`, todos los puestos hechos o saltados.
