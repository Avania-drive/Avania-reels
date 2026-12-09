// Catálogo del Avania Reels · Editor. Todo sale del encargo de Pascual (4-dic-2026) y de los documentos de Avania Reels.
// Los estilos (R01…, E01…) se comparten con el Revisor: viven en /data/librerias.json (y en el navegador si se editan).

// ───────── Rutas (Ajustes) ─────────
export const RUTAS = [
  { k: 'raiz', nombre: 'Raíz', para: 'Carpeta madre de todo', def: 'Avania Reels' },
  { k: 'brutos', nombre: 'Brutos', para: 'Los vídeos en bruto de cada pedido', def: 'Avania Reels/01 Brutos' },
  { k: 'pedidos', nombre: 'Pedidos', para: 'Fichas de pedido que lee el motor', def: 'Avania Reels/02 Pedidos', subs: ['pendientes', 'en curso', 'terminados', 'avisos'] },
  { k: 'recursos', nombre: 'Recursos y estilos', para: 'Documentos de estilo (R01…, estilos aprobados, pautas) y vídeos de referencia', def: 'Avania Reels/03 Recursos' },
  { k: 'miniaturas', nombre: 'Miniaturas de estilos', para: 'La imagen de muestra de cada estilo', def: 'Avania Reels/03 Recursos/miniaturas' },
  { k: 'tipografias', nombre: 'Tipografías', para: 'Archivos de fuentes .ttf / .otf', def: 'Avania Reels/04 Tipografias' },
  { k: 'iconos', nombre: 'Iconos', para: 'Bibliotecas de iconos por modelo', def: 'Avania Reels/05 Iconos', subs: ['IC1', 'IC2', 'IC3', 'IC4', 'IC5'] },
  { k: 'musica', nombre: 'Música', para: 'Pistas de música con su ficha', def: 'Avania Reels/06 Musica' },
  { k: 'sonidos', nombre: 'Efectos de sonido', para: 'Whoosh, pop, ding, golpe, tic-tac…', def: 'Avania Reels/07 Efectos de sonido' },
  { k: 'marcas', nombre: 'Marcas y logos', para: 'Logos y fichas de marca de cada cliente', def: 'Avania Reels/08 Marcas' },
  { k: 'luts', nombre: 'LUTs', para: 'Tablas de color de cámara (p. ej., DJI D-Log a Rec.709)', def: 'Avania Reels/09 LUTs' },
  { k: 'salidas', nombre: 'Salidas', para: 'Todo lo que genera el motor', def: 'Avania Reels/10 Salidas' },
  { k: 'tutoriales', nombre: 'Tutoriales', para: 'Una carpeta por tutorial (estilo R11), por cliente: brutos, capturas y salida', def: 'Avania Reels/11 Tutoriales' },
  { k: 'definitivos', nombre: 'Definitivos', para: 'Los vídeos aprobados, por cliente (botón «Aprobar»)', def: 'Avania Reels/12 Definitivos' },
];

// ───────── Pedido ─────────
export const PAPELES = ['Principal', 'Segunda cámara', 'Plano recurso (b-roll)', 'Voz en off', 'Otro'];
export const DESTINOS = ['Reel', 'Short', 'YouTube 16:9', 'LinkedIn', 'Anuncio Meta', 'Otro'];
export const FORMATOS = ['9:16', '16:9', '4:5', '1:1'];   // 4:5 = 1080×1350, vídeos de LinkedIn (7-dic)
export const CTAS = ['Comenta una palabra', 'Enlace en la bio', 'Más información', 'Escríbenos por WhatsApp', 'Reserva tu cita', 'Sin llamada a la acción'];
export const OPCIONES = {
  densidad: { titulo: 'Densidad de animaciones', valores: ['Pocas', 'Medias', 'Muchas'], def: 'Medias' },
  // 7-dic: el HDR del iPhone lo pasa siempre a color normal el motor (antes «No tocar» lo dejaba sin convertir: colores raros)
  color: { titulo: 'Color de la imagen', valores: ['No tocar (color como se grabó)', 'Aplicar LUT', 'Corrección ligera', 'Imagen plana (log), cámara desconocida', 'Look de película'], def: 'No tocar (color como se grabó)', antiguos: { 'No tocar (conservar el HDR del móvil)': 'No tocar (color como se grabó)' } },
  subtitulos: { titulo: 'Subtítulos', valores: ['Sí', 'No'], def: 'Sí' },
  muestra: { titulo: 'Muestra antes del vídeo completo', valores: ['Sí', 'No'], def: 'Sí' },
  paradas: { titulo: 'Paradas para aprobar', valores: ['Con paradas', 'Automático'], def: 'Con paradas' },
};
export const MAX_BRUTOS = 5;
// Lote (7-dic): un pedido por cada bruto, con la misma configuración
export const MAX_LOTE = 20;
// Tutoriales (estilo R11, 5-dic): carpeta por tutorial y cliente «11 Tutoriales/<cliente>/<NN> <nombre>/» con brutos/, capturas/ y salida/
export const ESTILO_TUTORIAL = 'R11';
export const MAX_RECURSOS = 150;
export const ACEPTA_RECURSOS = 'image/*,video/*,.pdf,.md,.txt,.doc,.docx,.mov,.mp4';
export const tipoRecurso = f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|heic)$/i.test(f.name) ? 'imagen' : /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name) ? 'video' : 'documento';

// ───────── Estilos: lo que añade el Editor a la librería compartida (documento, etiquetas, letras y colores) ─────────
// resumen y etiquetas se rellenan al leer cada documento; hasta entonces quedan vacíos («pendiente»).
export const ESTILOS_EXTRA = {
  R01: { doc: 'RECURSO-01', pareja: 'elegante', paleta: 'negro-oro', iconos: 'IC4' },
  R02: { doc: 'RECURSO-02', pareja: 'interfaz', paleta: 'magenta-noche' },
  R03: { doc: 'RECURSO-03', pareja: 'explicativa', paleta: 'beige-calido' },
  R04: { doc: 'RECURSO-04', pareja: 'impacto', iconos: 'IC3' },
  R05: { doc: 'RECURSO-05', pareja: 'oscura-serif', paleta: 'naranja-noche' },
  R06: { doc: 'RECURSO-06', pareja: 'editorial' },
  R07: { doc: 'RECURSO-07', pareja: 'una-familia' },
  R08: { doc: 'RECURSO-08', pareja: 'reel-superior', paleta: 'reel-superior' },
  R09: { doc: 'RECURSO-09', pareja: 'reel-superior', iconos: 'IC2' },
  R10: { doc: 'TECNOLOGICO', pareja: 'interfaz', paleta: 'tecnologico' },
  E01: { doc: 'ESTILO-APROBADO-youtube-avania-clinical', pareja: 'clinica', iconos: 'IC1' },
  E02: { doc: 'ESTILO-shorts-avania-clinical', pareja: 'clinica' },
  E03: { doc: 'ESTILO-APROBADO-duesthetic-black-friday', pareja: 'elegante', paleta: 'duesthetic' },
  E00: { doc: 'CELULAR-CLAUDE', pareja: 'impacto' },
};

// ───────── Tipografías (todas libres, Google Fonts) ─────────
export const FUENTES = [
  { f: 'Anton', g: 'Anton', pesos: [400] },
  { f: 'Montserrat', g: 'Montserrat:ital,wght@0,400;0,500;0,700;0,800;0,900;1,800', pesos: [400, 500, 700, 800, 900] },
  { f: 'Jost', g: 'Jost:wght@400;600;700', pesos: [400, 600, 700] },
  { f: 'Cormorant Garamond', g: 'Cormorant+Garamond:ital,wght@0,500;0,700;1,500;1,600', pesos: [500, 700], cursiva: true },
  { f: 'Inter', g: 'Inter:wght@400;600;700;900', pesos: [400, 600, 700, 900] },
  { f: 'Poppins', g: 'Poppins:wght@500;700;800;900', pesos: [500, 700, 800, 900] },
  { f: 'Playfair Display', g: 'Playfair+Display:ital,wght@0,400;0,700;1,400;1,700', pesos: [400, 700], cursiva: true },
  { f: 'Instrument Serif', g: 'Instrument+Serif:ital@0;1', pesos: [400], cursiva: true },
  { f: 'Archivo Black', g: 'Archivo+Black', pesos: [400] },
  { f: 'Caveat', g: 'Caveat:wght@400;700', pesos: [400, 700] },
  { f: 'Bricolage Grotesque', g: 'Bricolage+Grotesque:wght@400;800', pesos: [400, 800] },
  { f: 'Space Grotesk', g: 'Space+Grotesk:wght@400;700', pesos: [400, 700] },
  { f: 'Space Mono', g: 'Space+Mono:wght@400;700', pesos: [400, 700] },
  { f: 'Figtree', g: 'Figtree:wght@400;700;900', pesos: [400, 700, 900] },
];
export const URL_FUENTES = 'https://fonts.googleapis.com/css2?' + FUENTES.map(x => 'family=' + x.g.replace(/ /g, '+')).join('&') + '&display=swap';
// Fuentes que se sabe que no son libres: hay que tener licencia para usarlas en vídeos de clientes.
export const FUENTES_CON_LICENCIA = ['coolvetica', 'helvetica', 'futura', 'gotham', 'proxima nova', 'avenir', 'gilroy', 'circular', 'sf pro', 'din'];

const F = (familia, peso = 400, cursiva = false) => ({ familia, peso, cursiva });
export const PAREJAS = [
  { id: 'elegante', nombre: 'Elegante', fuentes: [F('Jost', 700), F('Cormorant Garamond', 600, true)], nota: 'Acento en oro', estilos: ['R01', 'E03'] },
  { id: 'impacto', nombre: 'Impacto', fuentes: [F('Anton'), F('Montserrat', 800)], estilos: ['E00', 'R04', 'Avance YouTube'] },
  { id: 'reel-superior', nombre: 'Reel superior', fuentes: [F('Montserrat', 900), F('Instrument Serif', 400, true), F('Archivo Black')], nota: 'Archivo Black en pantallas', estilos: ['R08', 'R09'] },
  { id: 'editorial', nombre: 'Editorial', fuentes: [F('Playfair Display', 700), F('Poppins', 500), F('Playfair Display', 400, true)], estilos: ['R06'] },
  { id: 'una-familia', nombre: 'Una sola familia', fuentes: [F('Poppins', 800), F('Poppins', 500)], estilos: ['R07', 'R09'] },
  { id: 'clinica', nombre: 'Clínica', fuentes: [F('Anton'), F('Inter', 600)], estilos: ['E01', 'E02'] },
  { id: 'oscura-serif', nombre: 'Oscura serif', fuentes: [F('Inter', 900), F('Instrument Serif', 400, true)], estilos: ['R05'] },
  { id: 'explicativa', nombre: 'Explicativa', fuentes: [F('Bricolage Grotesque', 800), F('Inter')], estilos: ['R03'] },
  { id: 'interfaz', nombre: 'Interfaz', fuentes: [F('Inter', 700), F('Inter')], estilos: ['R02', 'R10'] },
  { id: 'clinical-nueva', nombre: 'Nueva marca AVANIA Clinical', fuentes: [F('Space Grotesk', 700), F('Space Mono')], nota: 'Desde el vídeo 3 del canal; confírmala antes de usarla', estilos: [] },
];
export const ROLES_FUENTE = ['Títulos', 'Subtítulos', 'Acento'];

// ───────── Colores ─────────
const C = (hex, rol, nombre) => ({ hex, rol, nombre });
export const ROLES_COLOR = { fondo: 'Fondo', tarjeta: 'Tarjetas', texto: 'Texto', acento: 'Acento', resaltado: 'Resaltado', negativo: 'Negativo', otro: 'Otro' };
export const PALETAS = [
  { id: 'negro-oro', nombre: 'Negro y oro', colores: [C('#060A10', 'fondo', 'Fondo'), C('#B99E57', 'acento', 'Oro'), C('#D6BB7B', 'resaltado', 'Oro claro'), C('#F9F3E0', 'otro', 'Oro brillo'), C('#D9C08A', 'otro', 'Oro texto'), C('#FFFFFF', 'texto', 'Blanco'), C('#E5383B', 'negativo', 'Rojo (solo lo negativo)')], degradado: ['#B99E57', '#D6BB7B', '#F9F3E0'] },
  { id: 'clinical-navy', nombre: 'AVANIA Clinical · Navy noche', colores: [C('#0b1d2c', 'fondo', 'Navy'), C('#13293d', 'tarjeta', 'Tarjetas'), C('#00aca6', 'acento', 'Teal'), C('#2FD1C8', 'resaltado', 'Turquesa luminoso'), C('#F3EEE6', 'texto', 'Crema'), C('#D8C6A6', 'otro', 'Arena')] },
  { id: 'clinical-crema', nombre: 'AVANIA Clinical · Crema clínica', colores: [C('#F3EEE6', 'fondo', 'Fondo'), C('#FFFFFF', 'tarjeta', 'Tarjetas'), C('#0b1d2c', 'texto', 'Texto'), C('#00aca6', 'acento', 'Teal'), C('#007a76', 'resaltado', 'Teal para texto'), C('#E07A5F', 'negativo', 'Coral')] },
  { id: 'clinical-nueva', nombre: 'AVANIA Clinical · Paleta nueva', colores: [C('#214669', 'fondo', 'Harbor Navy'), C('#078673', 'acento', 'Emerald Green'), C('#F0DCCB', 'texto', 'Vanilla Cream')] },
  { id: 'avania', nombre: 'AVANIA agencia', colores: [C('#051c2c', 'fondo', 'Navy'), C('#d50037', 'acento', 'Rojo'), C('#FFFFFF', 'texto', 'Blanco'), C('#555555', 'otro', 'Gris')] },
  { id: 'magenta-noche', nombre: 'Magenta noche (R02)', colores: [C('#090308', 'fondo', 'Fondo'), C('#5e214f', 'otro', 'Resplandor'), C('#571e49', 'tarjeta', 'Tarjetas'), C('#FF3C7E', 'acento', 'Rosa')] },
  { id: 'beige-calido', nombre: 'Beige cálido (R03)', colores: [C('#D8C6A6', 'fondo', 'Fondo'), C('#EADCC4', 'tarjeta', 'Tarjetas'), C('#1C1A12', 'texto', 'Texto'), C('#A08860', 'acento', 'Caqui'), C('#B5422D', 'negativo', 'Teja')] },
  { id: 'reel-superior', nombre: 'Reel superior (R08)', colores: [C('#F2E205', 'resaltado', 'Amarillo'), C('#E6D50D', 'tarjeta', 'Tarjeta amarilla'), C('#CD0007', 'negativo', 'Tarjeta roja'), C('#15CFE6', 'acento', 'Tarjeta cian'), C('#3CC24A', 'otro', 'Marco verde')] },
  { id: 'tecnologico', nombre: 'Tecnológico (R10)', colores: [C('#121018', 'fondo', 'Oscuro'), C('#9B35C0', 'acento', 'Violeta'), C('#FF8A00', 'resaltado', 'Naranja'), C('#E9DDE9', 'texto', 'Claro'), C('#E5484D', 'negativo', 'Rojo')], degradado: ['#9B35C0', '#FF8A00'] },
  { id: 'naranja-noche', nombre: 'Naranja noche (R05)', colores: [C('#000000', 'fondo', 'Negro'), C('#FF6812', 'acento', 'Naranja'), C('#FFFFFF', 'texto', 'Blanco')] },
  { id: 'duesthetic', nombre: 'Duesthetic', como: 'negro-oro' },
  { id: 'idp', nombre: 'Instituto Dental Parque', pendiente: 'Rosa empolvado y malva: faltan los códigos exactos.', colores: [] },
];
export const paleta = (id, propias = []) => {
  const p = [...PALETAS, ...propias].find(x => x.id === id);
  if (p && p.como) return { ...PALETAS.find(x => x.id === p.como), id: p.id, nombre: p.nombre };
  return p || null;
};

// ───────── Iconos ─────────
export const MODELOS_ICONO = [
  { id: 'IC1', nombre: '3D plastilina brillante', detalle: 'Render suave, vista tres cuartos', origen: 'Estilo YouTube AVANIA Clinical; se generan con IA (Fal) con el prompt base de ese documento' },
  { id: 'IC2', nombre: 'Cristal 3D («liquid glass»)', detalle: 'Translúcido, borde blanco brillante, flota', origen: 'R09' },
  { id: 'IC3', nombre: 'Línea blanca neón', detalle: 'Se dibuja o hace pop', origen: 'R04' },
  { id: 'IC4', nombre: 'Línea fina en caja dorada discontinua', detalle: 'Tipo Lucide', origen: 'R01' },
  { id: 'IC5', nombre: 'Plano minimalista', detalle: 'Icono de línea sobre bloque de color, sin sombras ni 3D', origen: 'Pauta del reel del vídeo 2' },
];
// Iconos de muestra (dibujo de línea propio; los de verdad están en la carpeta de iconos)
export const ICONOS_BASE = {
  'diente con escudo': '<path d="M7 4c-2 0-3 2-3 4 0 3 1 5 2 8 .4 1.4 2 1.4 2.3 0L9 13h2l.7 3c.3 1.4 1.9 1.4 2.3 0 .5-1.5.9-2.8 1.2-4"/><path d="M12 4.5C11 4 9 3.6 7 4"/><path d="M15 9l3-1.2L21 9v2.5c0 2-1.3 3.4-3 4-1.7-.6-3-2-3-4z"/>',
  'calendario con check': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  'monedas con X': '<ellipse cx="9" cy="7" rx="5" ry="2.5"/><path d="M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7M4 11v4c0 1.4 2.2 2.5 5 2.5"/><path d="M16 14l5 5M21 14l-5 5"/>',
  'chat con check': '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5l2.5 2.5 4.5-4.5"/>',
  'móvil con lupa': '<rect x="5" y="2" width="11" height="20" rx="2"/><circle cx="16" cy="14" r="3.5"/><path d="M18.5 16.5L21 19"/>',
  'reloj despertador': '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2M5 4L2.5 6.5M19 4l2.5 2.5"/>',
  'documento con check': '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4M9 14l2 2 4-4"/>',
  'apretón de manos': '<path d="M2 11l4-4 4 2 3-2 4 1 5 3"/><path d="M6 13l4 4c.8.8 2 .8 2.8 0l5.2-5M9 16l-1 1M12 18l-1 1"/>',
  'megáfono': '<path d="M3 10v4h4l8 5V5L7 10z"/><path d="M18 9a4 4 0 0 1 0 6M7 14l1.5 5h3L10 14"/>',
  'regalo con X': '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8C10 4 7 4 7 6s3 2 5 2c2 0 5 0 5-2s-3-2-5 2"/>',
  'etiqueta de precio': '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  'balanza': '<path d="M12 3v18M7 21h10M4 7h16M4 7l-3 7c0 1.7 1.3 3 3 3s3-1.3 3-3zM20 7l-3 7c0 1.7 1.3 3 3 3s3-1.3 3-3z"/>',
  'candado': '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  'silla de sala de espera': '<path d="M7 3v9h10M7 12v9M17 12v9M5 12h14M17 3v9"/>',
};

// ───────── Música y efectos de sonido ─────────
export const MUSICA_CONOCIDA = [
  { titulo: 'Energy Vlog', uso: 'Canal de YouTube', buscar: 'energy vlog' },
  { titulo: 'atlasaudio Black Friday', uso: 'Anuncios', buscar: 'atlasaudio' },
];
export const AMBIENTES = ['Tranquila', 'Enérgica', 'Hip-hop', 'Lo-fi', 'Corporativa', 'Emotiva', 'Electrónica'];
export const LICENCIAS = ['Propia', 'Libre de derechos', 'Banco con licencia'];
export const NIVELES_MUSICA = [
  { id: 'muy-baja', nombre: 'Muy baja', detalle: 'Como YouTube: al 10 % y bajando cuando hablas' },
  { id: 'baja', nombre: 'Baja', detalle: 'Unos 13–16 dB por debajo de la voz, como R09' },
  { id: 'media', nombre: 'Media', detalle: 'Se oye claramente, sin tapar la voz' },
];
export const SONIDOS = ['Whoosh', 'Pop', 'Ding', 'Golpe grave', 'Tic-tac', 'Teclas', 'Campana'];
export const CANTIDAD_SONIDOS = ['Ninguno', 'Pocos', 'Muchos'];

// ───────── Estados y sala de edición ─────────
export const ESTADOS = ['Pendiente', 'Cortando', 'Corte para aprobar', 'Muestra para aprobar', 'Montando', 'v1 lista', 'Correcciones', 'v2 lista', 'Error'];
export const PUESTOS = [
  { n: 1, id: 'recepcion', nombre: 'Recepción', quien: 'El Cartero', hace: 'Recibe los brutos y los comprueba' },
  { n: 2, id: 'escucha', nombre: 'Escucha', quien: 'El Oyente', hace: 'Transcribe palabra a palabra' },
  { n: 3, id: 'corte', nombre: 'Corte', quien: 'La Cortadora', hace: 'Quita silencios y tomas repetidas' },
  { n: 4, id: 'subtitulos', nombre: 'Subtítulos', quien: 'El Rotulista', hace: 'Pone los subtítulos' },
  { n: 5, id: 'graficos', nombre: 'Gráficos', quien: 'La Animadora', hace: 'Titulares, iconos y animaciones' },
  { n: 6, id: 'sonido', nombre: 'Sonido', quien: 'El DJ', hace: 'Música, efectos y volumen' },
  { n: 7, id: 'color', nombre: 'Color', quien: 'La Pintora', hace: 'Color y LUT' },
  { n: 8, id: 'render', nombre: 'Render', quien: 'El Horno', hace: 'Exporta la muestra o el final' },
  { n: 9, id: 'calidad', nombre: 'Control de calidad', quien: 'El Inspector', hace: 'Revisa fotogramas, caras tapadas y volumen' },
  { n: 10, id: 'revision', nombre: 'Actualizar la revisión', quien: 'La Correctora', hace: 'Aplica las correcciones del Revisor' },
];

// ───────── Looks de película (9-dic, guía «Hollywood Lighting · Part 3 · 10 Film Looks» de Vision Lab HQ) ─────────
// Opción «Look de película» de Color de la imagen. `grade` y `evitar` son los prompts de la guía, en inglés y sin tocar (para
// herramientas de IA como Higgsfield Relight, botón «Copiar prompt»). El motor los usa como receta de color, contraste, grano y
// brillo con ffmpeg: la dirección de la luz no la cambia (no reilumina). Fotograma de referencia: app/editor/looks/<NN> <película>.jpg.
export const LOOK_INICIO = 'Keep the video exactly as it is: every frame, every person, every movement, the camera, the framing and everything in the shot stay the same. Only change the colour grading, the lighting and the film texture.';
export const LOOK_FINAL = 'adding, removing or changing anything in the shot, changing faces, bodies or motion, new people, props, text or logos, cartoon or CGI look.';
const L = (id, pelicula, nombre, original, es, paleta, grade, evitar) => ({ id, pelicula, nombre, original, es, paleta, imagen: `${id} ${pelicula.replace(/:/g, ' -')}.jpg`, grade, evitar });
export const LOOKS = [
  L('01', 'Saw VI', 'Verde enfermizo entre lamas', 'Slatted sickly green', 'Luz dura y sucia desde arriba, verde amarillento y oliva; sombras verde-negro, mucho contraste, desaturado y grano grueso.', ['#0f1311', '#20221d', '#363936', '#828988', '#a9c2bd'],
    "Grade: one hard, dirty light from above, raking through slatted gaps so harsh stripes of light and shadow fall across the subject and the room, with fast falloff into darkness. Sickly yellow-green and pale olive where the light lands, and grimy teal and cold cyan in everything the light doesn't reach. Deep dirty green-black shadows, very high contrast, desaturated, sickly colour with a slight bleach-bypass sheen. Heavy, gritty 35mm film grain and a harsh, slightly soft lens. Grimy and panicked.",
    'head traps, metal devices or chains, blood or wounds, adding rust or grime to surfaces, clean modern look'),
  L('02', '300', 'Contraluz de sol bronce', 'Bronze sun silhouette', 'Contraluz enorme y cálido, casi silueta; bronce, oro y sepia, negros aplastados, casi monocromo, brillo intenso y grano grueso.', ['#000000', '#17140f', '#80664a', '#c4a57c', '#efe3cc'],
    'Grade: one huge, hot sun-like backlight low behind the subject, blasting through a hazy sky, so the subject falls into a near-silhouette with only a faint rim of light on the edges. Bronze, burnished gold and sepia cream where the light lands, and dark umber and charcoal brown in everything the light doesn\'t reach. Crushed black shadows, extreme contrast, heavily desaturated, almost monochrome sepia colour, with a strong glowing bloom around the brightest areas. Heavy, coarse film grain and a soft, painterly vintage lens. Epic and defiant.',
    'capes, spears, shields or armour, replacing the sky or adding storm clouds, natural full colour, clean modern look'),
  L('03', 'Alien', 'Brillo marfil y bruma oliva', 'Ivory glow and olive haze', 'Luz cálida y suave de muchos puntos; marfil, crema y ámbar, sombras oliva-marrón, contraste medio-bajo, bruma y grano fino de los 70.', ['#231811', '#3b291c', '#60472f', '#856545', '#d9c4a0'],
    "Grade: soft, warm practical light glowing from many small sources all around the subject, filling the space evenly with a gentle low-level glow and soft falloff into the corners. Warm ivory, cream and pale amber where the light lands, and murky olive-brown and smoky grey in everything the light doesn't reach. Soft brown-black shadows, medium-low contrast, slightly hazy atmosphere with a gentle glow around every light. Fine 1970s 35mm film grain and a soft vintage anamorphic lens. Claustrophobic and eerie.",
    'padded walls or panels, grids of lights, monitors or screens, spacesuits, cold blue sci-fi look, clean modern look'),
  L('04', 'American Psycho', 'Brillo de oficina pulido', 'Polished office sheen', 'Luz frontal plana y limpia; piel cálida y sana, fondos gris salvia y oliva apagado, contraste medio, acabado brillante y grano fino.', ['#1e100a', '#31251c', '#51453b', '#8f8480', '#c9a48f'],
    "Grade: soft, flat and even office light falling on the subject from the front, clean and almost shadowless, giving the skin a smooth, polished sheen. Warm, healthy skin tones and soft tan where the light lands, and cool sage-grey, muted olive and dark wood-brown in everything the light doesn't reach. Soft grey-brown shadows, medium contrast, slightly desaturated colour with a glossy finish. Fine late-1990s 35mm film grain and a crisp, clean lens. Polished and unsettling.",
    'glasses, suits, bow ties or business cards, gritty dirty look, heavy grain'),
  L('05', 'Basic Instinct', 'Luz cálida, sala azul hielo', 'Warm key, icy blue room', 'Piel dorada y cálida sobre un fondo azul acero y cian; sombras azul marino, mucho contraste y halo suave en las luces.', ['#0c0d0c', '#222e33', '#38424c', '#6f8aa6', '#e9e2d6'],
    "Grade: a soft warm key light on the subject from the front, with hard, cold white-blue uplight washing the background from below, so the subject glows warm against a cold, dark room. Warm golden skin and creamy whites where the warm light lands, and icy steel blue and cyan in everything the light doesn't reach. Deep navy-black shadows, high contrast, glossy highlights with a soft halation glow. Fine early-1990s 35mm film grain and a smooth, slightly soft lens. Cool and seductive.",
    'white dresses, interrogation chairs, glass-block or tiled walls, cigarettes or smoke, warm cosy look'),
  L('06', 'Black Panther', 'Contorno violeta nocturno', 'Violet night rim', 'Noche: violeta, magenta y morado en las luces, índigo y azul marino en las sombras, mucho contraste y brillo de ensueño.', ['#051124', '#12113f', '#1d205b', '#233b80', '#7a5cc9'],
    "Grade: soft, cool night light from above, as if lit by a glowing violet sky, with the subject in low-key near-silhouette and only a soft cool rim of light on the edges. Violet, magenta and electric purple where the light lands, and deep indigo, navy and blue-black in everything the light doesn't reach. Inky blue-black shadows, high contrast, rich saturated colour with a soft dreamy glow around the highlights. Fine film grain and a clean cinematic lens. Mystical and serene.",
    'auroras or northern lights, stars, trees or savannah, replacing or adding sky, flat daylight look'),
  L('07', 'Furiosa: A Mad Max Saga', 'Naranja desierto quemado', 'Burnt desert orange', 'Sol duro de mediodía; naranja quemado, óxido, ocre y terracota, sombras marrón-negro, contraste medio-alto y luces quemadas.', ['#2e241d', '#584333', '#9c6d49', '#c98a5a', '#d4d6d8'],
    "Grade: harsh, bright overhead desert sun through thin high cloud, lighting everything hard and even, with short, crisp shadows under the subject. Saturated burnt orange, rust, ochre and terracotta where the light lands, and pale cool grey-blue in everything the light doesn't reach. Hard brown-black shadows, medium-high contrast, hot dusty colour with bleached highlights. Fine film grain and a sharp, wide cinematic lens. Harsh and lawless.",
    'motorbikes, trucks or war vehicles, desert or canyon, adding dust or sand, lush green tones, cool blue look'),
  L('08', 'Hellboy', 'Cara tungsteno, sala cobalto', 'Tungsten face, cobalt room', 'Cara cálida (ámbar, naranja) contra una sala azul cobalto e índigo; sombras azul-negro, mucho contraste y color saturado.', ['#03040b', '#0f1a3a', '#2a1521', '#7a2a24', '#8c5a6a'],
    "Grade: a warm tungsten key light on the subject's face from the front and side, with a cold blue fluorescent wash filling the background, so the face pops warm against a dark blue room. Saturated warm red, orange and amber skin where the light lands, and deep cobalt, indigo and navy in everything the light doesn't reach. Inky blue-black shadows, high contrast, rich saturated colour with a soft glow around the highlights. Gritty early-2000s 35mm film grain and a soft vintage lens. Pulpy and gothic.",
    'red skin, horns, prosthetics or cigars, adding machinery or cables, flat neutral look'),
  L('09', 'Iron Man 2', 'Foco blanco, acero turquesa', 'White spotlight, steel teal', 'Foco blanco que destaca a la persona; luces oro y bronce, fondo turquesa, azul acero y marino, mucho contraste y destellos.', ['#060a0e', '#12161b', '#1f2a3a', '#535553', '#8a7a68'],
    "Grade: one bright white stage spotlight from above and in front of the subject, with cool beams of light cutting through haze behind, so the subject stands out bright against a dark, cool background. Warm gold, crimson and polished bronze highlights where the light lands, and cool teal, steel blue and navy in everything the light doesn't reach. Deep blue-black shadows, high contrast, bright specular glints and a soft bloom around the highlights. Fine film grain and a crisp anamorphic-style lens. Heroic and showstopping.",
    'armour or metal suits, glowing chest lights, crowds or audiences, adding stage lights or beams, metallic skin, flat daylight look'),
  L('10', 'The Taking of Pelham 123', 'Fluorescente turquesa', 'Fluorescent teal glare', 'Fluorescente de oficina desde arriba; piel ámbar, todo lo demás turquesa, verde mar y cian, mucho contraste, color saturado y grano.', ['#0f110c', '#30453e', '#6a8a7b', '#8da99c', '#ceddd8'],
    "Grade: flat, overhead fluorescent office light pouring down on the subject, with blown-out bright highlights from above and a hard, cool glare across the frame. Warm amber-brown skin where the light lands, and saturated teal, sea-glass green and cold cyan in everything the light doesn't reach. Murky green-black shadows, high contrast, punchy, over-saturated colour with blooming highlights. Heavy, gritty film grain and a slightly soft telephoto lens. Tense and frantic.",
    'computer screens or monitors, subway maps, glasses or headsets, warm golden look, clean modern look'),
];
export const lookPorId = id => LOOKS.find(l => l.id === id) || null;
// El prompt completo de la guía (inicio + grade + avoid + final), para pegarlo en una herramienta de IA que reilumina vídeo.
export const promptLook = l => `${LOOK_INICIO}\n\n${l.grade}\n\nAvoid: ${l.evitar}, ${LOOK_FINAL}`;
