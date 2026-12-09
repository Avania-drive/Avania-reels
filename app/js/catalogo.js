// Tipos de cambio, acciones rápidas (con la frase que rellenan) y apartados de cambios generales.

export const TIPOS = [
  { id: 'subtitulo', nombre: 'Subtítulo', color: '#facc15' },
  { id: 'corte', nombre: 'Corte / silencio', color: '#f87171' },
  { id: 'texto', nombre: 'Texto en pantalla', color: '#60a5fa' },
  { id: 'zoom', nombre: 'Zoom o cámara', color: '#a78bfa' },
  { id: 'efecto', nombre: 'Efecto', color: '#f472b6' },
  { id: 'musica', nombre: 'Música', color: '#34d399' },
  { id: 'sfx', nombre: 'Efecto de sonido', color: '#2dd4bf' },
  { id: 'volumen', nombre: 'Volumen', color: '#fb923c' },
  { id: 'color', nombre: 'Color / filtro', color: '#e879f9' },
  { id: 'animacion', nombre: 'Animación / gráfico', color: '#38bdf8' },
  { id: 'orden', nombre: 'Orden de escenas', color: '#c4b5fd' },
  { id: 'insertar', nombre: 'Insertar archivos', color: '#14b8a6' },   // 7-dic: diapositivas, capturas, vídeos que faltan
  { id: 'otro', nombre: 'Otro', color: '#9ca3af' },
];
export const tipo = id => TIPOS.find(t => t.id === id) || TIPOS[TIPOS.length - 1];

export const PRIORIDADES = { imprescindible: 'Imprescindible', mejor: 'Mejor si se puede' };

const q = s => `«${String(s).trim()}»`;
const tramo = a => (a.end != null ? ' (todo el tramo marcado)' : '');
const cuantos = a => { const n = (a?.archivos || []).length; return n > 1 ? `los ${n} archivos adjuntos` : 'el archivo adjunto'; };

// Campos: text · elige (botones) · lib-efecto · lib-estilo
export const ACCIONES = {
  subtitulo: [
    { id: 'eliminar', nombre: 'Eliminar subtítulo', frase: () => 'Eliminar el subtítulo que aparece en este momento.' },
    {
      id: 'cambiar', nombre: 'Cambiar texto',
      campos: [{ k: 'pone', label: 'Pone' }, { k: 'debe', label: 'Debe poner' }],
      frase: c => (c.pone || c.debe) ? `Pone ${q(c.pone || '…')} → debe poner ${q(c.debe || '…')}.` : 'Cambiar el texto del subtítulo.',
    },
    {
      id: 'anadir', nombre: 'Añadir subtítulo',
      campos: [{ k: 'texto', label: 'Texto que falta' }],
      frase: c => c.texto ? `Añadir el subtítulo ${q(c.texto)}, que falta en este momento.` : 'Añadir el subtítulo que falta en este momento.',
    },
    {
      id: 'mover', nombre: 'Mover',
      campos: [{ k: 'dir', label: 'Hacia dónde', tipo: 'elige', opciones: ['Subir', 'Bajar', 'Centrar'] }],
      frase: c => ({ Subir: 'Subir el subtítulo de este momento.', Bajar: 'Bajar el subtítulo de este momento.', Centrar: 'Centrar el subtítulo de este momento.' }[c.dir] || 'Mover el subtítulo de este momento.'),
    },
    {
      id: 'partir', nombre: 'Partir en dos',
      campos: [{ k: 'tras', label: 'Cortar después de (opcional)' }],
      frase: c => c.tras ? `Partir este subtítulo en dos, cortando después de ${q(c.tras)}.` : 'Partir este subtítulo en dos.',
    },
    { id: 'unir', nombre: 'Unir con el siguiente', frase: () => 'Unir este subtítulo con el siguiente.' },
    {
      id: 'destacar', nombre: 'Destacar palabra',
      campos: [
        { k: 'palabra', label: 'Palabra' },
        { k: 'efecto', label: 'Color o efecto', sugerencias: ['color amarillo', 'color dorado', 'negrita', 'más grande', 'caja de color', 'subrayado'] },
      ],
      frase: c => `Destacar la palabra ${q(c.palabra || '…')}${c.efecto ? ' con ' + c.efecto.trim() : ''}.`,
    },
    {
      id: 'estilo', nombre: 'Cambiar estilo',
      campos: [{ k: 'estilo', label: 'Estilo de la librería (opcional)', tipo: 'lib-estilo' }, { k: 'como', label: 'O descríbelo (opcional)' }],
      frase: c => c.estilo ? `Cambiar el estilo de este subtítulo a ${q(c.estilo)}${c.como ? ': ' + c.como.trim() : ''}.` : `Cambiar el estilo de este subtítulo${c.como ? ': ' + c.como.trim() : ''}.`,
    },
    {
      id: 'desincronizado', nombre: 'Desincronizado',
      campos: [{ k: 'cuando', label: 'El subtítulo…', tipo: 'elige', opciones: ['Sale antes', 'Sale tarde'] }],
      frase: c => ({
        'Sale antes': 'El subtítulo sale antes que la voz: retrasarlo para que vaya sincronizado.',
        'Sale tarde': 'El subtítulo sale tarde respecto a la voz: adelantarlo para que vaya sincronizado.',
      }[c.cuando] || 'El subtítulo no va sincronizado con la voz.'),
    },
  ],
  corte: [
    { id: 'eliminar-tramo', nombre: 'Eliminar tramo', frase: (c, a) => `Eliminar este tramo${tramo(a)}.` },
    { id: 'acortar-pausa', nombre: 'Acortar pausa', frase: () => 'Acortar esta pausa o silencio.' },
    {
      id: 'recuperar', nombre: 'Recuperar algo cortado',
      campos: [{ k: 'que', label: 'Qué falta (opcional)' }],
      frase: c => c.que ? `Recuperar lo que se ha cortado aquí: ${q(c.que)}.` : 'Recuperar lo que se ha cortado en este punto.',
    },
  ],
  texto: [
    { id: 'eliminar-texto', nombre: 'Eliminar texto', frase: () => 'Eliminar el texto en pantalla de este momento.' },
    {
      id: 'cambiar-texto', nombre: 'Cambiar texto',
      campos: [{ k: 'pone', label: 'Pone' }, { k: 'debe', label: 'Debe poner' }],
      frase: c => (c.pone || c.debe) ? `El texto en pantalla pone ${q(c.pone || '…')} → debe poner ${q(c.debe || '…')}.` : 'Cambiar el texto en pantalla.',
    },
    {
      id: 'anadir-texto', nombre: 'Añadir texto',
      campos: [{ k: 'texto', label: 'Texto' }],
      frase: c => c.texto ? `Añadir el texto en pantalla ${q(c.texto)}.` : 'Añadir un texto en pantalla en este momento.',
    },
  ],
  efecto: [
    {
      id: 'anadir-efecto', nombre: 'Añadir efecto',
      campos: [{ k: 'efecto', label: 'Efecto de la librería', tipo: 'lib-efecto' }, { k: 'detalle', label: 'Palabra o detalle (opcional)' }],
      frase: c => `Añadir ${c.efecto ? q(c.efecto) : 'un efecto'}${c.detalle ? ' con la palabra ' + q(c.detalle) : ''}.`,
    },
    {
      id: 'quitar-efecto', nombre: 'Quitar efecto',
      campos: [{ k: 'efecto', label: 'Qué efecto (opcional)', tipo: 'lib-efecto' }],
      frase: c => c.efecto ? `Quitar el efecto ${q(c.efecto)} de este momento.` : 'Quitar el efecto de este momento.',
    },
    {
      id: 'cambiar-efecto', nombre: 'Cambiar efecto',
      campos: [{ k: 'de', label: 'Efecto actual (opcional)', tipo: 'lib-efecto' }, { k: 'a', label: 'Cambiar por', tipo: 'lib-efecto' }],
      frase: c => `Cambiar ${c.de ? 'el efecto ' + q(c.de) : 'el efecto de este momento'} por ${c.a ? q(c.a) : 'otro'}.`,
    },
  ],
  zoom: [
    { id: 'anadir-zoom', nombre: 'Añadir zoom', frase: () => 'Añadir un zoom en este momento.' },
    { id: 'quitar-zoom', nombre: 'Quitar zoom', frase: () => 'Quitar el zoom de este momento.' },
    { id: 'mas-suave', nombre: 'Más suave', frase: () => 'Hacer este zoom o movimiento de cámara más suave.' },
    { id: 'mas-fuerte', nombre: 'Más fuerte', frase: () => 'Hacer este zoom o movimiento de cámara más fuerte.' },
  ],
  volumen: volumen(),
  // Insertar archivos (7-dic, Pascual: «a veces hay que meter nuevos archivos de vídeo… diapositivas o capturas»).
  // a = la corrección (o el borrador): a.archivos son los archivos adjuntos
  insertar: [
    { id: 'completa', nombre: 'A pantalla completa', frase: (c, a) => `Insertar ${cuantos(a)} a pantalla completa en este momento${tramo(a)}, en el orden en que están.` },
    { id: 'encima', nombre: 'Encima del vídeo', campos: [{ k: 'donde', label: 'Dónde', tipo: 'elige', opciones: ['Arriba', 'Abajo', 'En una esquina', 'Medio y medio'] }],
      frase: (c, a) => `Poner ${cuantos(a)} encima del vídeo${c.donde ? ` (${c.donde.toLowerCase()})` : ''}, sin tapar la cara, en este momento${tramo(a)}; la persona sigue hablando.` },
    { id: 'sustituir', nombre: 'Sustituir este tramo', frase: (c, a) => `Sustituir este tramo${tramo(a)} por ${cuantos(a)}, manteniendo el audio.` },
    { id: 'entre', nombre: 'Meter entre medias', frase: (c, a) => `Meter ${cuantos(a)} en este punto, entre medias (el vídeo se alarga), con una transición suave.` },
  ],
  sfx: [
    { id: 'anadir-sfx', nombre: 'Añadir sonido', campos: [{ k: 'cual', label: 'Qué sonido (opcional)' }], frase: c => c.cual ? `Añadir el efecto de sonido ${q(c.cual)} en este momento.` : 'Añadir un efecto de sonido en este momento.' },
    { id: 'quitar-sfx', nombre: 'Quitar sonido', frase: () => 'Quitar el efecto de sonido de este momento.' },
  ],
};

function volumen() {
  const de = c => ({ Voz: ' de la voz', 'Música': ' de la música', Todo: '' }[c.que] || '');
  const campos = [{ k: 'que', label: 'Qué audio', tipo: 'elige', opciones: ['Voz', 'Música', 'Todo'] }];
  return [
    { id: 'subir', nombre: 'Subir', campos, frase: (c, a) => `Subir el volumen${de(c)} ${a.end != null ? 'en este tramo' : 'en este momento'}.` },
    { id: 'bajar', nombre: 'Bajar', campos, frase: (c, a) => `Bajar el volumen${de(c)} ${a.end != null ? 'en este tramo' : 'en este momento'}.` },
    { id: 'silenciar', nombre: 'Silenciar', campos, frase: (c, a) => `Silenciar${c.que === 'Voz' ? ' la voz' : c.que === 'Música' ? ' la música' : ' el audio'} ${a.end != null ? 'en este tramo' : 'en este momento'}.` },
  ];
}

export const accion = (tipoId, accId) => (ACCIONES[tipoId] || []).find(a => a.id === accId) || null;

export const GENERALES = [
  { id: 'voz', nombre: 'Volumen de la voz', opciones: ['Subir', 'Bajar', 'Igualar en todo el vídeo'] },
  { id: 'musica', nombre: 'Volumen de la música', opciones: ['Subir', 'Bajar', 'Cambiar de pista'] },
  { id: 'color', nombre: 'Color y filtros', opciones: ['Aplicar corrección de color', 'Más cálido', 'Más frío', 'Más contraste', 'Menos contraste', 'Más luminoso', 'Más oscuro', 'Más saturado', 'Menos saturado'] },
  { id: 'subtitulos', nombre: 'Subtítulos en general', opciones: ['Más grandes', 'Más pequeños', 'Cambiar color', 'Cambiar posición', 'Cambiar tipo de letra', 'Cambiar estilo', 'Quitar todos'] },
  { id: 'estilo', nombre: 'Estilo general', lib: 'estilos' },
  { id: 'ritmo', nombre: 'Ritmo general', opciones: ['Más rápido', 'Más lento', 'Quitar más pausas', 'Más cortes', 'Menos cortes'] },
  { id: 'inicio', nombre: 'Inicio y final', opciones: ['Mejorar el gancho', 'Cambiar el cierre', 'Añadir llamada a la acción', 'Cambiar la llamada a la acción'] },
  { id: 'notas', nombre: 'Notas libres' },
];

export const FORMATOS = ['Reel 9:16', 'YouTube 16:9', 'LinkedIn 4:5', 'Cuadrado 1:1'];
export const CLIENTES_INICIO = ['AVANIA Clinical', 'Duesthetic', 'Instituto Dental Parque', 'Otro'];

export const etiquetaLib = it => (it.codigo ? `${it.codigo} · ${it.nombre}` : it.nombre);
