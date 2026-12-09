// Estado común del Editor y lo que comparte con el Revisor (librerías de estilos y efectos, clientes).
import * as D from './drive.js';
import * as K from './catalogo.js';
import * as db from '/js/db.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60);
export const hoy = () => new Date().toLocaleDateString('sv-SE');   // AAAA-MM-DD
export const medio = id => `/editor/api/medio/${encodeURIComponent(id)}`;

export const S = {
  servidor: null, drive: false, raiz: null,
  ajustes: null, ajustesId: null, ids: {},   // ids de carpeta por ruta
  libs: null, clientes: [],
  borrador: null, pedidos: [], estados: {},
};

// ───────── Caché en el navegador (7-dic, Pascual: «la carga de las ventanas es muy lenta») ─────────
// Lo último que se leyó de Drive (raíz, ajustes, índice y estado de los pedidos, ids de archivos) para pintar al momento;
// cada vista lo refresca por detrás. Nada secreto: no guarda permisos ni vídeos.
const CK = 'editor-cache-v1';
let cacheMem = null;
export const cache = {
  leer() { if (!cacheMem) { try { cacheMem = JSON.parse(localStorage.getItem(CK)) || {}; } catch { cacheMem = {}; } } return cacheMem; },
  poner(datos) {
    Object.assign(cache.leer(), datos);
    clearTimeout(cache._t); cache._t = setTimeout(() => {
      try { localStorage.setItem(CK, JSON.stringify(cacheMem)); }
      catch { try { delete cacheMem.salas; localStorage.setItem(CK, JSON.stringify(cacheMem)); } catch { } }   // lleno: fuera lo menos útil
    }, 300);
  },
  // ids de Drive por ruta dentro de una carpeta de salida (finales/x.mp4, intermedias/…): no cambian
  id(clave) { return cache.leer().rutas?.[clave] || null; },
  ponerId(clave, id) { const r = cache.leer().rutas || {}; r[clave] = id; const k = Object.keys(r); if (k.length > 600) for (const x of k.slice(0, k.length - 500)) delete r[x]; cache.poner({ rutas: r }); },
};

// ───────── Avisos en pantalla ─────────
export function aviso(msg, tipo = '', ms = 4500) {
  const d = document.createElement('div'); d.className = 'ed-aviso ' + tipo; d.textContent = msg;
  $('#avisos').appendChild(d); setTimeout(() => d.remove(), ms);
}
export function fallo(e) { console.error(e); aviso(e?.message || String(e), 'error', 8000); }

// ───────── Ajustes (ajustes.json en la raíz de Drive: el motor usa exactamente las mismas rutas) ─────────
export const AJUSTES_BASE = () => ({
  version: 1,
  rutas: Object.fromEntries(K.RUTAS.map(r => [r.k, { tipo: 'drive', ruta: r.def, id: null }])),
  paletasPropias: [], fuentesImportadas: [], sencillo: false, cuentas: [],
});
export async function cargarAjustes(idConocido = null) {
  S.ajustes = AJUSTES_BASE(); S.ajustesId = null;
  if (!S.raiz) return S.ajustes;
  // Con el id de la última vez se lee directamente (una consulta a Drive en vez de dos)
  let a = null, f = null;
  if (idConocido) { try { a = await D.leerJSON(idConocido); f = { id: idConocido }; } catch { a = null; } }
  if (!f) f = await D.hijo(S.raiz, 'ajustes.json');
  if (f) {
    S.ajustesId = f.id;
    try { if (!a) a = await D.leerJSON(f.id); S.ajustes = { ...AJUSTES_BASE(), ...a, rutas: { ...AJUSTES_BASE().rutas, ...(a.rutas || {}) } };
      // Rutas nuevas (p. ej. Tutoriales) que aún no estaban guardadas: dentro de la raíz de verdad, no en «Avania Reels» desde Mi unidad
      for (const r of K.RUTAS) { const x = S.ajustes.rutas[r.k]; if (r.k !== 'raiz' && !a.rutas?.[r.k] && x && S.ajustes.rutas.raiz?.ruta) x.ruta = r.def.replace(/^Avania Reels/, S.ajustes.rutas.raiz.ruta); } } catch { }
  }
  S.ajustes.rutas.raiz = { tipo: 'drive', ruta: S.ajustes.rutas.raiz?.ruta || 'Avania Reels', id: S.raiz };
  aplicarAjustes();
  cache.poner({ raiz: S.raiz, ajustes: S.ajustes, ajustesId: S.ajustesId });
  return S.ajustes;
}
// Ids de carpetas y modo sencillo a partir de S.ajustes (también con los de la caché)
export function aplicarAjustes() {
  for (const [k, r] of Object.entries(S.ajustes.rutas)) if (r.tipo === 'drive' && r.id) S.ids[k] = r.id;
  try { localStorage.setItem('editor-sencillo', S.ajustes.sencillo ? '1' : '0'); } catch { }
  document.documentElement.classList.toggle('ed-sencillo', !!S.ajustes.sencillo);
}
export async function guardarAjustes() {
  if (!S.raiz) throw new Error('Primero elige o crea la carpeta raíz.');
  S.ajustes.actualizado = new Date().toISOString();
  S.ajustes.nota = 'Rutas del Avania Reels · Editor. Las lee el motor: no cambiar a mano salvo que sepas lo que haces.';
  const f = await D.guardarArchivo(S.raiz, 'ajustes.json', S.ajustes, 'application/json', S.ajustesId || undefined);
  S.ajustesId = f.id;
  cache.poner({ ajustes: S.ajustes, ajustesId: S.ajustesId });
}
// Id de la carpeta de una ruta (la busca por su ruta si aún no se conoce)
export async function carpeta(k, { crear = false } = {}) {
  if (S.ids[k]) return S.ids[k];
  const r = S.ajustes?.rutas?.[k];
  if (!r || r.tipo !== 'drive') throw new Error(`La ruta «${K.RUTAS.find(x => x.k === k)?.nombre || k}» no está en Drive (Ajustes).`);
  // Dentro de la raíz (que puede estar en una unidad compartida): se busca desde ella, no desde «Mi unidad»
  const raizR = S.ajustes?.rutas?.raiz?.ruta;
  const f = S.raiz && raizR && k !== 'raiz' && r.ruta.startsWith(raizR + '/') ? await D.porRuta(r.ruta.slice(raizR.length + 1), { crear, desde: S.raiz }) : await D.porRuta(r.ruta, { crear });
  if (!f) throw new Error(`No encuentro la carpeta «${r.ruta}» en Drive. Ve a Ajustes y pulsa «Crear estructura en Drive».`);
  S.ids[k] = f.id; r.id = f.id; return f.id;
}

// ───────── Librerías compartidas con el Revisor ─────────
// Misma lógica que el Revisor: si se han editado en el navegador mandan esas; si no, las del proyecto.
export async function cargarLibs() {
  await Promise.race([db.sincronizarAjustes(), new Promise(r => setTimeout(r, 4000))]);   // ajustes del servidor (sin esperar más de 4 s)
  let proyecto = null;
  try { const r = await fetch('/data/librerias.json', { cache: 'no-cache' }); if (r.ok) proyecto = await r.json(); } catch { }
  const local = await db.ajuste('librerias', null);
  S.libs = local && local.editadoLocal ? local : proyecto ? { ...structuredClone(proyecto), editadoLocal: false } : local || { estilos: [], efectos: [] };
  // Las fichas del proyecto (documento, etiquetas, resumen) completan las editadas en el navegador
  if (proyecto && S.libs !== proyecto) for (const e of S.libs.estilos || []) {
    const p = (proyecto.estilos || []).find(x => x.id === e.id || (x.codigo && x.codigo === e.codigo));
    if (p) for (const k of ['resumen', 'etiquetas', 'documento', 'paraQue']) if (e[k] == null && p[k] != null) e[k] = p[k];
  }
  S.clientes = await db.ajuste('clientes', ['AVANIA Clinical', 'Duesthetic', 'Instituto Dental Parque', 'Otro']);
  S.plantillas = await db.ajuste('plantillas', []);
}
export async function guardarLibs() {
  S.libs.editadoLocal = true;
  await db.guardarAjuste('librerias', structuredClone(S.libs));
  // Copia en Drive para que el motor vea los estilos importados
  if (S.raiz) D.guardarArchivo(S.raiz, 'librerias.json', S.libs).catch(() => {});
}
export async function guardarClientes(l) { S.clientes = l; await db.guardarAjuste('clientes', l); }
export const estilos = () => (S.libs?.estilos || []).filter(e => e.activo !== false && e.nombre).map(e => ({ ...e, ...(K.ESTILOS_EXTRA[e.codigo] || {}), ...pick(e, ['pareja', 'paleta', 'iconos', 'doc']) }));
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] != null).map(k => [k, o[k]]));
export const estilo = cod => estilos().find(e => e.codigo === cod) || null;
export const paletas = () => [...K.PALETAS, ...(S.ajustes?.paletasPropias || [])];
export const paleta = id => K.paleta(id, S.ajustes?.paletasPropias || []);

// ───────── Borrador del pedido (se guarda en el navegador mientras lo preparas) ─────────
export const BORRADOR_BASE = () => ({
  id: null, creado: Date.now(),
  brutos: [],     // { uid, nombre, tamano, papel, nota, driveId, meta, carpeta }
  datos: { cliente: '', nombre: '', destino: 'Reel', formato: '9:16', duracion: '', cta: '', ctaTexto: '', guion: '', guionArchivo: '', nombresDificiles: '', notas: '' },
  opciones: Object.fromEntries(Object.entries(K.OPCIONES).map(([k, o]) => [k, o.def])),
  estilo: { principal: null, complementos: [] },
  letras: { cuantas: 2, fuentes: [{ rol: 'Títulos', familia: 'Anton', peso: 400, cursiva: false }, { rol: 'Subtítulos', familia: 'Montserrat', peso: 800, cursiva: false }], pareja: 'impacto' },
  colores: { paleta: null },
  iconos: { modelo: null, obligatorios: [], pedir: '' },
  tutorial: { numero: '', carpeta: null, carpetaNombre: '', brutos: null, capturas: null },   // solo con el estilo R11
  recursos: [],   // capturas, grabaciones de pantalla y documentos del tutorial: { uid, nombre, tamano, tipo, nota, driveId }
  musica: { pista: null, pistaNombre: '', sin: false, inicio: 0, nivel: 'baja', sonidos: 'Pocos', tiposSonido: [] },
  analizarNuevo: [],
  plantilla: null,   // id de la plantilla puesta (Librerías › Plantillas)
});
export function cargarBorrador() {
  try { S.cambio = JSON.parse(localStorage.getItem('editor-cambio')) || null; } catch { S.cambio = null; }
  try { const b = JSON.parse(localStorage.getItem('editor-borrador')); if (b) { const base = BORRADOR_BASE(); S.borrador = { ...base, ...b, opciones: { ...base.opciones, ...(b.opciones || {}) } }; return; } } catch { }
  S.borrador = BORRADOR_BASE();
}
let tB;
export function guardarBorrador() { clearTimeout(tB); tB = setTimeout(() => { try { localStorage.setItem('editor-borrador', JSON.stringify(S.borrador)); if (S.cambio) localStorage.setItem('editor-cambio', JSON.stringify(S.cambio)); } catch { } }, 200); }
// Cambiar el estilo de un pedido ya enviado (9-dic): los menús (Estilos, Letras, Colores, Iconos, Música, Plantillas)
// trabajan sobre S.cambio.b en vez de sobre el borrador del pedido nuevo, que no se toca.
export const B = () => (S.enCambio && S.cambio ? S.cambio.b : S.borrador);
export function ponerCambio(c) { S.cambio = c; try { c ? localStorage.setItem('editor-cambio', JSON.stringify(c)) : localStorage.removeItem('editor-cambio'); } catch { } }
export function nuevoBorrador(base = null) { S.borrador = base || BORRADOR_BASE(); localStorage.setItem('editor-borrador', JSON.stringify(S.borrador)); }

// ───────── Contraste (WCAG) ─────────
const lum = hex => { const n = hex.replace('#', ''); const v = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
export const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

// ───────── Motores: servidor y equipos emparejados (Mac Mini, MacBook…) ─────────
export const equipos = () => S.servidor?.equipos || [];
export const equipo = id => equipos().find(e => e.id === id) || null;
export const nombreMotor = id => id === 'servidor' || !id ? 'el servidor' : `«${equipo(id)?.nombre || 'un Mac'}»`;
