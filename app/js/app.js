import { $, $$, esc, uid, fmt, fmtDur, parseT, fechaLarga, fmtBytes, huella, descargar, nombreArchivo, zip, aviso, cartel } from './util.js';
import * as db from './db.js';
import { TIPOS, tipo, PRIORIDADES, ACCIONES, accion, GENERALES, FORMATOS, CLIENTES_INICIO, etiquetaLib } from './catalogo.js';
import { analizar, ondaMp4, ondaSimple } from './onda.js';
import * as nube from './nube.js';
import { reanudar } from './seguimiento.js';

const app = $('#app');
const v = $('#v');
const pv = document.createElement('video'); // segundo reproductor, invisible: miniaturas y capturas
pv.muted = true; pv.preload = 'auto'; pv.playsInline = true; pv.id = 'pv';
document.body.appendChild(pv); // tiene que estar en la página: Chrome no decodifica vídeos sueltos

const S = {
  file: null, url: null, rec: null, fps: 30,
  onda: null, ondaMax: 1, ondaTarea: 0,
  libs: { estilos: [], efectos: [] }, libsProyecto: null,
  clientes: [], ultimo: {}, filtro: '', draft: null, urls: new Map(),
  deseado: null, activo: null, dict: null,
};
window.__revisor = S; // para pruebas

// ---------------------------------------------------------------- arranque
init();
async function init() {
  db.persistir(); reanudar();
  await Promise.race([db.sincronizarAjustes(), new Promise(r => setTimeout(r, 4000))]);   // ajustes del servidor (sin esperar más de 4 s)
  S.clientes = await db.ajuste('clientes', CLIENTES_INICIO);
  S.ultimo = await db.ajuste('ultimo', {});
  await cargarLibs();
  enlazar();
  pintarRecientes();
  estadoMenu();
  quienSoy();
  avisoNube();
  subirLocales();
  abrirDesdeEditor();
}

// Un vídeo de Drive (a través del Editor) que se usa como un archivo del disco pero se lee por trozos (Range):
// mismo nombre, tamaño, slice() y arrayBuffer() que un File. El reproductor lo pide directamente por su dirección.
class ArchivoRemoto {
  constructor(url, name, size, type) { Object.assign(this, { url, name, size, type }); }
  slice(a = 0, b = this.size) {
    const n = this.size, ini = Math.max(0, a < 0 ? n + a : Math.min(a, n)), fin = Math.max(ini, b < 0 ? n + b : Math.min(b, n));
    return { size: fin - ini, arrayBuffer: () => this.rango(ini, fin) };
  }
  async rango(a, b) {
    if (b <= a) return new ArrayBuffer(0);
    const r = await fetch(this.url, { headers: { Range: `bytes=${a}-${b - 1}` } });
    if (r.status === 206) return r.arrayBuffer();
    if (r.ok) return (await r.arrayBuffer()).slice(a, b);   // el servidor no ha hecho caso del trozo
    throw new Error('No he podido leer el vídeo de Drive (' + r.status + ')');
  }
  arrayBuffer() { return this.rango(0, this.size); }
}

// ---------------------------------------------------------------- abrir una versión que viene del Editor de Avania Reels
// /?drive=<id>&pedido=<carpeta de salida>&cliente=…&nombre=…&version=…&estilo=…
// El vídeo se trae de Google Drive (a través del Editor) y se abre igual que uno del disco, con los datos ya puestos.
async function abrirDesdeEditor() {
  const q = new URLSearchParams(location.search), id = q.get('drive');
  if (!id) return;
  history.replaceState(null, '', '/');
  const ver = q.get('version'), est = q.get('estilo') || '';
  const libEst = activos('estilos').find(e => e.codigo && e.codigo === est);
  S.preset = { cliente: q.get('cliente') || '', nombre: q.get('nombre') || '', version: ver ? 'v' + String(ver).replace(/^v/i, '') : null,
    estilo: libEst ? etiquetaLib(libEst) : est, pedido: q.get('pedido') ? { salidaId: q.get('pedido'), nombre: q.get('nombre') || '' } : null };
  S.preset.drive = { id };
  try { await abrirDeDrive(id); } catch (e) { aviso(e.message, 'error'); }
  finally { S.preset = null; }
}
// Abre por trozos un vídeo de Drive (a través del Editor). Lanza un error con el texto para Pascual si no puede.
async function abrirDeDrive(id) {
  aviso('Abriendo el vídeo de Google Drive…');
  {
    // Sin bajarlo entero (4-dic: en el iPhone, bajar 30 MB a la memoria cerraba la pestaña): se ve y se lee por trozos
    const url = '/editor/api/medio/' + encodeURIComponent(id);
    const r = await fetch(url, { headers: { Range: 'bytes=0-0' }, cache: 'no-store' });
    if (!r.ok) throw new Error(r.status === 401 ? 'Conecta Google Drive en el Editor (Ajustes) y vuelve a probar.' : 'No he podido traer el vídeo de Drive.');
    const total = +((r.headers.get('content-range') || '').split('/')[1] || 0) || (r.status === 200 ? +r.headers.get('content-length') || 0 : 0);
    try { await r.body?.cancel(); } catch { }
    if (!total) throw new Error('No he podido traer el vídeo de Drive (sin tamaño).');
    const nombre = `${S.preset?.nombre || 'video'} ${S.preset?.version || ''}`.trim().replace(/[\\/:*?"<>|]/g, '-') + '.mp4';
    await abrirArchivo(new ArchivoRemoto(url, nombre, total, r.headers.get('content-type') || 'video/mp4'));
  }
}

// ---------------------------------------------------------------- menú lateral (como Avania Setex)
function estadoMenu() {
  const hay = !!S.rec;
  $$('#menu .need-video').forEach(b => { b.disabled = !hay; });
  const inicio = !hay || app.classList.contains('ver-inicio');
  $('#navInicio').classList.toggle('on', inicio);
  $('#navRevision').classList.toggle('on', !inicio);
  $('#menuOrg').textContent = hay ? S.rec.nombre : 'Avania Reels · Revisor';
  $('#menuAv').textContent = ((hay ? S.rec.cliente || S.rec.nombre : 'R') || 'R').trim().charAt(0).toUpperCase();
  $('#menuAcct').classList.toggle('single', !hay);
}
// Quién usa el Revisor (23-dic): cada usuario ve y sube solo sus revisiones. En este navegador cada copia lleva `dueno`;
// las de antes, sin dueño, son del propietario (Pascual era el único usuario).
let yoP = null;
function yo() {
  yoP ??= fetch('/acceso/yo', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json()).then(j => (j.ok ? j : {})).catch(() => ({}));
  return yoP;
}
async function quienSoy() {
  const j = await yo();
  if (j.email) $('#menuUser').textContent = j.email;
}
const esMia = (r, j) => (r?.dueno ? r.dueno === j.email : !!j.propietario);
async function misLocales() {
  const j = await yo();
  return (await db.all('videos')).filter(r => esMia(r, j));
}
function verInicio(si) {
  if (si && !v.paused) v.pause();
  app.classList.toggle('ver-inicio', !!si && !!S.rec);
  if (si) pintarRecientes();
  else setTimeout(pintarOnda, 50);
  estadoMenu();
}
async function salir() {
  await guardarYa();
  try { await fetch('/acceso/salir', { method: 'POST', credentials: 'same-origin' }); } catch { }
  location.replace('/entrar');
}
// Tema: claro, oscuro o el del sistema (sin elección guardada = sistema, como Avania Setex). Lo aplica antes js/tema.js.
function temaActual() { const t = document.documentElement.getAttribute('data-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; }
function ponerTema(t) {
  const html = document.documentElement;
  if (t === 'light' || t === 'dark') html.setAttribute('data-theme', t); else html.removeAttribute('data-theme');
  try { if (t === 'auto') localStorage.removeItem('revisor-tema'); else localStorage.setItem('revisor-tema', t); } catch { }
  marcarTema();
  setTimeout(pintarOnda, 30);
}
function marcarTema() {
  const t = temaActual(), nombres = { light: 'Claro', dark: 'Oscuro', auto: 'Sistema' };
  document.querySelectorAll('#temaSel [data-tema]').forEach(b => {
    const on = b.dataset.tema === t;
    b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    b.title = on ? `Tema: ${nombres[t]}${document.documentElement.classList.contains('side-min') ? ' (pulsa para cambiar)' : ''}` : nombres[b.dataset.tema];
  });
}
function enlazarTema() {
  const orden = ['light', 'dark', 'auto'];
  $('#temaSel').addEventListener('click', e => {
    const b = e.target.closest('[data-tema]'); if (!b) return;
    // Con el menú plegado solo se ve el activo: cada clic pasa al siguiente.
    const plegado = document.documentElement.classList.contains('side-min') && !document.body.classList.contains('sideopen');
    ponerTema(plegado && b.dataset.tema === temaActual() ? orden[(orden.indexOf(b.dataset.tema) + 1) % 3] : b.dataset.tema);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (temaActual() === 'auto') setTimeout(pintarOnda, 30); });
  // Si se cambia en otra pestaña
  addEventListener('storage', e => { if (e.key === 'revisor-tema') { const t = e.newValue; if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); marcarTema(); setTimeout(pintarOnda, 30); } });
  marcarTema();
}
function enlazarMenu() {
  const html = document.documentElement;
  $('#sideToggle').onclick = () => {
    const min = !html.classList.contains('side-min');
    html.classList.toggle('side-min', min);
    try { localStorage.setItem('revisor-menu-plegado', min ? '1' : '0'); } catch { }
    $('#sideToggle').setAttribute('aria-expanded', String(!min));
    $('#sideToggle').title = min ? 'Desplegar el menú' : 'Plegar el menú';
    marcarTema();
    setTimeout(pintarOnda, 60);
  };
  $('#menuBtn').onclick = () => document.body.classList.add('sideopen');
  $('#sideBack').onclick = () => document.body.classList.remove('sideopen');
  $('#sidebar').addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('#menuLib, #temaSel')) document.body.classList.remove('sideopen'); });
  enlazarTema();
  $('#menuAcct').onclick = () => { if (S.rec) abrirDatos(false); };
  $('#navInicio').onclick = () => verInicio(true);
  $('#navRevision').onclick = () => { if (S.rec) verInicio(false); };
  $('#navGenerar').onclick = () => { if (S.rec) { verInicio(false); abrirExport(); } };
  $('#navDatos').onclick = () => { if (S.rec) abrirDatos(false); };
  $('#menuLib').onclick = () => {
    if (html.classList.contains('side-min')) { pintarLib(); $('#dlgLib').showModal(); return; }
    const abierto = $('#menuLib').getAttribute('aria-expanded') === 'true';
    $('#menuLib').setAttribute('aria-expanded', String(!abierto));
    $('#libSub').classList.toggle('hidden', abierto);
  };
  $('#libSub').addEventListener('click', e => { const b = e.target.closest('[data-lib]'); if (!b) return; libTab = b.dataset.lib; pintarLib(); $('#dlgLib').showModal(); });
  $('#navAyuda').onclick = () => $('#dlgAyuda').showModal();
  $('#menuLogout').onclick = salir;
}

async function cargarLibs() {
  try { const r = await fetch('data/librerias.json', { cache: 'no-cache' }); if (r.ok) S.libsProyecto = await r.json(); } catch { }
  const local = await db.ajuste('librerias', null);
  if (local && local.editadoLocal) S.libs = local;
  else if (S.libsProyecto) S.libs = { ...structuredClone(S.libsProyecto), editadoLocal: false };
  else if (local) S.libs = local;
}
const activos = lista => (S.libs[lista] || []).filter(x => x.activo !== false && x.nombre);

// ---------------------------------------------------------------- guardado
let tGuardar = null;
function guardar() {
  if (!S.rec) return;
  S.rec.actualizado = Date.now();
  clearTimeout(tGuardar);
  tGuardar = setTimeout(guardarYa, 250);
}
function guardarYa() {
  clearTimeout(tGuardar); tGuardar = null;
  if (!S.rec) return Promise.resolve();
  if (!S.rec.dueno && yoP) yoP.then(j => { if (j.email && S.rec && !S.rec.dueno) S.rec.dueno = j.email; });
  const rec = structuredClone(S.rec);
  nube.subir(rec);   // también al servidor (solo marcas y textos)
  return db.put('videos', rec).catch(e => aviso('No se ha podido guardar: ' + e.message, 'error'));
}
window.addEventListener('beforeunload', () => { if (tGuardar) guardarYa(); nube.vaciar({ alSalir: true }); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (tGuardar) guardarYa(); nube.vaciar({ alSalir: true }); } });

// ---------------------------------------------------------------- revisiones en el servidor (Pascual, 4-dic-2026)
// Para seguir una revisión en cualquier ordenador. Solo marcas y textos: el vídeo y las capturas no salen del ordenador
// (las capturas se vuelven a sacar del vídeo al abrirlo en el otro ordenador: rehacerCapturas).
function avisoNube() {
  const el = $('#liveNube'), txt = el && el.lastElementChild;
  let avisado = false;
  nube.alCambiar(e => {
    if (!el) return;
    el.classList.toggle('on', e === 'ok'); el.classList.toggle('sube', e === 'subiendo'); el.classList.toggle('error', e === 'error');
    txt.textContent = e === 'error' ? 'sin conexión: guardado solo aquí' : e === 'subiendo' ? 'guardando en el servidor…' : 'guardado en el servidor';
    if (e === 'error' && !avisado) { avisado = true; aviso('No llego al servidor: las correcciones se guardan en este ordenador y se subirán solas al volver la conexión.', 'error'); }
    if (e === 'ok') avisado = false;
  });
}
// Lo que había solo en este navegador (por ejemplo, revisiones de antes de existir el servidor) se sube al abrir el Revisor.
// El servidor se queda con la más reciente.
async function subirLocales() {
  // Las borradas en otro ordenador (o al eliminar su pedido en el Editor) se quitan también de aquí, con capturas y onda;
  // así no queda copia y no se vuelven a subir. Si aquí hay cambios posteriores al borrado, se respetan.
  let fuera = new Map(), quitadas = 0; try { fuera = await nube.borradas(); } catch { }
  try {
    for (const r of await misLocales()) {
      if (!r?.id || !Array.isArray(r.anotaciones)) continue;
      if (fuera.has(r.id) && (+r.actualizado || 0) <= fuera.get(r.id)) { await quitarLocal(r); quitadas++; continue; }
      nube.subir(r);
    }
    if (quitadas) pintarRecientes();
    await nube.vaciar();
  } catch { }
}
async function quitarLocal(r) {
  for (const a of r.anotaciones || []) await db.del('capturas', a.id);
  await db.del('videos', r.id); await db.del('ondas', r.id); await db.del('accesos', r.id);
}
// Capturas que faltan (revisión hecha en otro ordenador): se sacan del vídeo, en su tiempo, sin parar al usuario.
let tareaCapturas = 0;
async function rehacerCapturas() {
  const yo = ++tareaCapturas, rec = S.rec;
  if (!rec) return;
  let hechas = 0;
  for (const a of [...rec.anotaciones]) {
    if (yo !== tareaCapturas || S.rec !== rec) return;
    if (await db.get('capturas', a.id)) continue;
    const shot = await capturarEn(a.start).catch(() => null);
    if (yo !== tareaCapturas || S.rec !== rec) return;
    if (shot) { await db.put('capturas', { id: a.id, blob: shot }); olvidarUrl(a.id); hechas++; }
  }
  if (hechas) pintarLista();
}

// ---------------------------------------------------------------- abrir vídeo
async function elegirArchivo() {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'Vídeo', accept: { 'video/*': ['.mp4', '.mov', '.m4v', '.webm', '.mkv'] } }] });
      return abrirArchivo(await h.getFile(), h);
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('#fileInput').click();
}

async function abrirArchivo(file, handle) {
  if (!file) return;
  if (S.draft) cerrarForm();
  await guardarYa();
  S.ondaTarea++;
  $('#errorFormato').hidden = true;
  if (!(await cargarVideo(file))) return;
  const id = await huella(file);
  S.file = file;
  if (handle) db.put('accesos', { id, handle }).catch(() => { });
  const quien = await yo();
  let rec = await db.get('videos', id);
  if (rec && !esMia(rec, quien)) rec = null;   // es de otro usuario de este navegador: se empieza la propia
  // ¿Está en el servidor una versión más reciente (hecha en otro ordenador)?
  const enNube = await nube.leer(id);
  // Borrada en otro ordenador o al eliminar su pedido: la copia de este navegador también se va (si no tiene cambios posteriores)
  if (rec && enNube?.borrado && (rec.actualizado || 0) <= (enNube.borradoEn || 0)) { await quitarLocal(rec); rec = null; }
  if (enNube?.revision && (!rec || (enNube.revision.actualizado || 0) > (rec.actualizado || 0))) {
    rec = { ...enNube.revision, dueno: quien.email || enNube.revision.dueno };
    await db.put('videos', structuredClone(rec)).catch(() => { });
  }
  const nuevo = !rec;
  if (rec) {
    rec.archivo = { nombre: file.name, tamano: file.size };
    rec.duracion = v.duration;
  } else rec = nuevoRec(id, file);
  if (quien.email) rec.dueno = quien.email;
  if (S.preset?.pedido) rec.pedido = S.preset.pedido;
  if (S.preset?.drive) rec.drive = S.preset.drive;   // para reabrirla desde «Revisiones guardadas» (6-dic)
  S.rec = rec; S.filtro = ''; S.onda = null; S.fps = rec.fps || 30;
  entrarRevision();
  if (nuevo) abrirDatos(true);
  else { guardar(); aviso(`Revisión recuperada: ${rec.anotaciones.length} correcciones`, 'ok'); }
  prepararOnda();
  if (!nuevo) rehacerCapturas();
}

function cargarVideo(file) {
  return new Promise(res => {
    v.pause();
    if (S.url) URL.revokeObjectURL(S.url);
    const url = file.url || URL.createObjectURL(file);   // ArchivoRemoto: su dirección (se reproduce por trozos)
    S.url = file.url ? null : url;
    let hecho = false;
    const fin = (ok, det) => {
      if (hecho) return; hecho = true;
      clearTimeout(to); v.removeEventListener('loadedmetadata', onMeta); v.removeEventListener('error', onErr);
      if (!ok) errorFormato(file, det);
      res(ok);
    };
    const onMeta = () => (v.videoWidth ? fin(true) : fin(false, 'Chrome solo reconoce el sonido de este archivo, no la imagen.'));
    const onErr = () => fin(false, '');
    const to = setTimeout(() => fin(false, 'El archivo no ha respondido.'), 25000);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('error', onErr);
    v.src = url; v.load();
    pv.src = url;
  });
}

function errorFormato(file, det) {
  S.rec = null;
  app.classList.add('vacio'); app.classList.remove('ver-inicio'); estadoMenu();
  v.removeAttribute('src'); v.load();
  $('#errorDetalle').textContent = `${file.name}${det ? ' · ' + det : ''}`;
  $('#errorFormato').hidden = false;
}
v.addEventListener('error', () => { if (S.rec && v.error) aviso('El navegador ha dejado de poder leer este vídeo. Pide al editor la versión MP4.', 'error'); });

function sinVersion(nombre) { return nombre.replace(/[\s_\-.]*v\d{1,2}\b/i, '').replace(/[_]+/g, ' ').trim() || nombre; }
function versionDe(nombre) { const m = nombre.match(/\bv(\d{1,2})\b/i) || nombre.match(/[_\-\s]v(\d{1,2})(?![a-z0-9])/i); return m ? 'v' + parseInt(m[1], 10) : null; }
const vnum = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0;
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

function formatoDe(w, h) { const r = w / h; return r < 0.7 ? 'Reel 9:16' : r < 0.9 ? 'LinkedIn 4:5' : r > 1.3 ? 'YouTube 16:9' : 'Cuadrado 1:1'; }

function nuevoRec(id, file) {
  const base = file.name.replace(/\.[^.]+$/, '');
  return {
    id, archivo: { nombre: file.name, tamano: file.size },
    cliente: S.ultimo.cliente && S.clientes.includes(S.ultimo.cliente) ? S.ultimo.cliente : S.clientes[0],
    nombre: sinVersion(base), guion: '', version: versionDe(base) || 'v1',
    formato: formatoDe(v.videoWidth, v.videoHeight), estilo: S.ultimo.estilo || '',
    duracion: v.duration, fps: null, anotaciones: [], generales: {}, revision: null,
    creado: Date.now(), actualizado: Date.now(),
    // Si viene del Editor, con sus datos
    ...(S.preset ? Object.fromEntries(Object.entries({ cliente: S.preset.cliente, nombre: S.preset.nombre, version: S.preset.version, estilo: S.preset.estilo }).filter(([, x]) => x)) : {}),
  };
}

function entrarRevision() {
  app.classList.remove('vacio', 'ver-inicio');
  document.body.classList.remove('sideopen');
  $('#errorFormato').hidden = true;
  estadoMenu();
  const vert = v.videoHeight > v.videoWidth * 1.1;
  app.classList.toggle('vertical', vert);
  const hc = $('#hoverCanvas');
  const k = 200 / Math.max(v.videoWidth, v.videoHeight);
  hc.width = Math.round(v.videoWidth * k); hc.height = Math.round(v.videoHeight * k);
  $('#tTot').textContent = fmt(v.duration);
  pintarCabecera(); pintarLista(); pintarMarcas(); actualizarTiempo(); pintarOnda();
  v.playbackRate = 1; $$('#velocidad button').forEach(b => b.classList.toggle('on', b.dataset.v === '1'));
}

// ---------------------------------------------------------------- recientes
let enServidor = new Map();   // id → resumen de las revisiones del servidor
// Revisiones guardadas (23-dic): de 10 en 10 con flechas, casillas para elegir y «Borrar seleccionadas».
const POR_PAGINA = 10;
const R = { pagina: 0, elegidas: new Set(), lista: [] };
async function pintarRecientes() {
  const pintar = locales => {
    const todas = new Map();
    for (const r of enServidor.values()) todas.set(r.id, { id: r.id, nombre: r.nombre, cliente: r.cliente, version: r.version, n: r.correcciones, actualizado: r.actualizado, otro: true, salidaId: r.salidaId, archivo: r.archivo });
    for (const r of locales) { const s = todas.get(r.id); if (!s || (r.actualizado || 0) >= (s.actualizado || 0)) todas.set(r.id, { id: r.id, nombre: r.nombre, cliente: r.cliente, version: r.version, n: r.anotaciones.length, actualizado: r.actualizado, otro: false, salidaId: r.pedido?.salidaId || r.drive?.salidaId || null, archivo: r.archivo?.nombre || '' }); }
    R.lista = [...todas.values()].sort((a, b) => (b.actualizado || 0) - (a.actualizado || 0));
    for (const id of [...R.elegidas]) if (!todas.has(id)) R.elegidas.delete(id);
    const paginas = Math.max(1, Math.ceil(R.lista.length / POR_PAGINA));
    R.pagina = Math.min(R.pagina, paginas - 1);
    const recs = R.lista.slice(R.pagina * POR_PAGINA, (R.pagina + 1) * POR_PAGINA);
    const el = $('#recientes');
    if (!recs.length) { el.innerHTML = ''; return; }
    const nSel = R.elegidas.size, todasPag = recs.every(r => R.elegidas.has(r.id));
    el.innerHTML = '<h3>Revisiones guardadas</h3>'
      + `<div class="rec-barra"><label class="rec-todas"><input type="checkbox" data-todas ${todasPag ? 'checked' : ''}> Elegir las de esta página</label>
        ${R.lista.length > recs.length ? `<button type="button" class="btn ghost" data-sel-todas>Elegir todas (${R.lista.length})</button>` : ''}
        ${nSel ? `<button type="button" class="btn danger" data-borrar-sel>Borrar ${nSel === 1 ? 'la seleccionada' : `las ${nSel} seleccionadas`}</button><button type="button" class="btn ghost" data-ninguna>Quitar selección</button>` : ''}</div>`
      + recs.map(r => `
    <div class="reciente${r.otro ? ' otro' : ''}${R.elegidas.has(r.id) ? ' elegida' : ''}" data-id="${esc(r.id)}">
      <input type="checkbox" class="r-sel" data-sel="${esc(r.id)}" ${R.elegidas.has(r.id) ? 'checked' : ''} aria-label="Elegir «${esc(r.nombre)}»">
      <div class="r-tit"><b>${esc(r.nombre)}</b><span>${esc(r.cliente)} · ${esc(r.version)} · ${r.n} correcciones · ${new Date(r.actualizado).toLocaleDateString('es-ES')}</span>
        <small class="r-donde">${r.salidaId ? `Vídeo en Google Drive (pedido «${esc(r.nombre)}», carpeta finales) · <a href="https://drive.google.com/drive/folders/${encodeURIComponent(r.salidaId)}" target="_blank" rel="noopener" data-fuera="1">Abrir la carpeta en Drive</a>` : `Vídeo en el ordenador${r.archivo ? `: «${esc(r.archivo)}»` : ''}`}</small></div>
      <button class="r-del" data-del="${esc(r.id)}" title="Borrar esta revisión">✕</button>
    </div>`).join('')
      + (paginas > 1 ? `<div class="rec-pags"><button type="button" class="btn ghost" data-pag="-1" ${R.pagina ? '' : 'disabled'} aria-label="10 anteriores">‹</button>
        <span>${R.pagina * POR_PAGINA + 1}–${R.pagina * POR_PAGINA + recs.length} de ${R.lista.length}</span>
        <button type="button" class="btn ghost" data-pag="1" ${R.pagina < paginas - 1 ? '' : 'disabled'} aria-label="10 siguientes">›</button></div>` : '');
  };
  pintar(await misLocales());
  try { enServidor = new Map((await nube.lista()).map(r => [r.id, r])); pintar(await misLocales()); } catch { }
}

async function borrarElegidas() {
  const ids = [...R.elegidas];
  if (!ids.length) return;
  const n = ids.length;
  if (!confirm(`¿Borrar ${n === 1 ? 'esta revisión' : `estas ${n} revisiones`}? Se pierden sus correcciones, también en el servidor y en tus demás ordenadores. Los vídeos no se tocan.`)) return;
  try { await nube.borrarVarias(ids); } catch (e) { aviso(e.message, 'error'); return; }
  for (const id of ids) {
    enServidor.delete(id);
    const r = await db.get('videos', id);
    if (r) await quitarLocal(r);
    if (S.rec && S.rec.id === id) cerrarRevisionBorrada();
  }
  R.elegidas.clear();
  aviso(n === 1 ? 'Revisión borrada' : `${n} revisiones borradas`, 'ok');
  pintarRecientes();
}
function cerrarRevisionBorrada() {
  S.rec = null; v.pause(); v.removeAttribute('src'); v.load(); app.classList.add('vacio'); app.classList.remove('ver-inicio'); document.title = 'Avania Reels · Revisor'; estadoMenu();
}

async function abrirReciente(id) {
  const acc = await db.get('accesos', id);
  const rec = await db.get('videos', id) || (enServidor.has(id) ? { archivo: { nombre: enServidor.get(id).archivo } } : null);
  if (acc?.handle) {
    try {
      let p = await acc.handle.queryPermission({ mode: 'read' });
      if (p !== 'granted') p = await acc.handle.requestPermission({ mode: 'read' });
      if (p === 'granted') return abrirArchivo(await acc.handle.getFile(), acc.handle);
    } catch (e) { console.warn(e); }
  }
  // Vino de un pedido del Editor: el vídeo está en Drive (6-dic, antes pedía el archivo del disco y no lo encontraba)
  const completo = (await db.get('videos', id)) || (await nube.leer(id))?.revision || null;
  const salidaId = completo?.pedido?.salidaId;
  if (completo?.drive?.id || salidaId) {
    S.preset = { cliente: completo.cliente || '', nombre: completo.nombre || '', version: completo.version || null, estilo: completo.estilo || '',
      pedido: completo.pedido || null, drive: completo.drive || null };
    try {
      let driveId = completo.drive?.id || null;
      if (driveId) { try { await abrirDeDrive(driveId); return; } catch { driveId = null; } }   // movido o borrado: se busca otra vez
      aviso('Buscando el vídeo en la carpeta del pedido…');
      const r = await fetch(`/editor/api/video-version?salidaId=${encodeURIComponent(salidaId)}&version=${encodeURIComponent(completo.version || '')}`, { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!j.ok || !j.id) throw new Error(j.error === 'sin-drive' ? 'Conecta Google Drive en el Editor (Ajustes) y vuelve a probar.'
        : j.error === 'sin-version' ? `El pedido «${completo.nombre}» no tiene la ${completo.version} en Drive${j.versiones?.length ? ` (tiene: ${j.versiones.map(x => 'v' + x).join(', ')})` : ''}.`
        : j.error === 'sin-archivo' ? `No encuentro «${j.archivo}» en la carpeta del pedido en Drive (¿se ha movido o borrado?).`
        : `No encuentro el pedido «${completo.nombre}» en Drive (¿se ha eliminado?).`);
      S.preset.drive = { id: j.id };
      await abrirDeDrive(j.id);
      return;
    } catch (e) {
      aviso(e.message + ' También puedes abrir el archivo desde tu ordenador.', 'error');
      return;
    } finally { S.preset = null; }
  }
  aviso(`Abre el archivo «${rec?.archivo?.nombre || 'del vídeo'}» para seguir con esta revisión`);
  elegirArchivo();
}

async function borrarReciente(id) {
  const s = enServidor.get(id);
  const r = await db.get('videos', id) || (s ? { nombre: s.nombre, version: s.version, anotaciones: [] } : null);
  const n = Math.max(r?.anotaciones.length || 0, s?.correcciones || 0);
  if (!r || !confirm(`¿Borrar la revisión de «${r.nombre}» (${r.version})? Se pierden sus ${n} correcciones, también en el servidor y en los demás ordenadores.`)) return;
  await nube.borrar(id); enServidor.delete(id);
  for (const a of r.anotaciones) await db.del('capturas', a.id);
  await db.del('videos', id); await db.del('ondas', id); await db.del('accesos', id);
  if (S.rec && S.rec.id === id) cerrarRevisionBorrada();
  R.elegidas.delete(id);
  pintarRecientes();
}

// ---------------------------------------------------------------- cabecera y datos
function pintarCabecera() {
  const r = S.rec;
  $('#chCliente').textContent = r.cliente;
  $('#titulo').textContent = r.nombre;
  $('#chVersion').textContent = `${r.version} · ${r.formato}`;
  $('#bAprobar').hidden = !r.pedido;
  $('#chEstilo').textContent = r.estilo ? 'Estilo ' + r.estilo : 'Sin estilo';
  $('#titulo').title = 'Clic para cambiar el nombre: ' + r.nombre;
  document.title = `${r.nombre} · Avania Reels · Revisor`;
  estadoMenu();
}

function editarTitulo() {
  if (!S.rec || $('#titulo input')) return;
  const t = $('#titulo');
  t.innerHTML = `<input value="${esc(S.rec.nombre)}">`;
  const i = t.firstChild; i.focus(); i.select();
  let hecho = false;
  const fin = ok => {
    if (hecho) return; hecho = true;
    const val = i.value.trim();
    if (ok && val && val !== S.rec.nombre) { S.rec.nombre = val; guardar(); aviso('Nombre cambiado. Las correcciones siguen con este vídeo.', 'ok'); comprobarAnterior(); }
    pintarCabecera();
  };
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fin(true); } if (e.key === 'Escape') { e.preventDefault(); fin(false); } e.stopPropagation(); });
  i.addEventListener('blur', () => fin(true));
}

let datosNuevo = false, versionTocada = false;
function abrirDatos(nuevo) {
  datosNuevo = nuevo; versionTocada = false;
  const r = S.rec;
  $('#datosArchivo').textContent = `${r.archivo.nombre} · ${fmtBytes(r.archivo.tamano)} · ${fmtDur(r.duracion)}`;
  pintarSelectClientes(r.cliente);
  $('#dClientesEdit').hidden = true;
  $('#dNombre').value = r.nombre;
  $('#dVersion').innerHTML = Array.from({ length: 30 }, (_, i) => `<option>v${i + 1}</option>`).join('');
  $('#dVersion').value = r.version;
  $('#dFormato').innerHTML = FORMATOS.map(f => `<button type="button" data-f="${f}" class="${r.formato === f ? 'on' : ''}">${f}</button>`).join('');
  const est = activos('estilos').map(etiquetaLib);
  if (r.estilo && !est.includes(r.estilo)) est.unshift(r.estilo);
  $('#dEstilo').innerHTML = '<option value="">Sin indicar</option>' + est.map(e => `<option>${esc(e)}</option>`).join('');
  $('#dEstilo').value = r.estilo || '';
  $('#dGuion').value = r.guion || '';
  $('#dCancelar').hidden = nuevo;
  $('#dOk').textContent = nuevo ? 'Empezar revisión' : 'Guardar';
  $('#dlgDatos').showModal();
  if (nuevo) sugerirVersion();
}

function pintarSelectClientes(sel) {
  const l = [...S.clientes]; if (sel && !l.includes(sel)) l.push(sel);
  $('#dCliente').innerHTML = l.map(c => `<option>${esc(c)}</option>`).join('');
  $('#dCliente').value = sel || l[0];
}

async function sugerirVersion() {
  if (!datosNuevo || versionTocada) return;
  const c = norm($('#dCliente').value), n = norm($('#dNombre').value);
  const prev = (await db.all('videos')).filter(r => r.id !== S.rec.id && norm(r.cliente) === c && norm(r.nombre) === n);
  if (prev.length) {
    const max = Math.max(...prev.map(r => vnum(r.version)));
    if (vnum($('#dVersion').value) <= max) $('#dVersion').value = 'v' + Math.min(30, max + 1);
  }
}

async function guardarDatos() {
  const r = S.rec;
  const nombre = $('#dNombre').value.trim();
  if (!nombre) { aviso('Pon un nombre al vídeo', 'error'); return; }
  const antes = [r.cliente, r.nombre, r.version].join('|');
  r.cliente = $('#dCliente').value; r.nombre = nombre; r.version = $('#dVersion').value;
  r.formato = $('#dFormato .on')?.dataset.f || r.formato;
  r.estilo = $('#dEstilo').value; r.guion = $('#dGuion').value;
  S.ultimo = { cliente: r.cliente, estilo: r.estilo };
  db.guardarAjuste('ultimo', S.ultimo);
  $('#dlgDatos').close();
  pintarCabecera(); guardar(); await guardarYa();
  if (datosNuevo || antes !== [r.cliente, r.nombre, r.version].join('|')) comprobarAnterior();
  datosNuevo = false;
}

// ---------------------------------------------------------------- versión anterior
async function comprobarAnterior() {
  const r = S.rec; if (!r || r.revision) return;
  const n = vnum(r.version);
  const prev = (await db.all('videos'))
    .filter(x => x.id !== r.id && norm(x.cliente) === norm(r.cliente) && norm(x.nombre) === norm(r.nombre) && vnum(x.version) < n)
    .sort((a, b) => vnum(b.version) - vnum(a.version))[0];
  if (!prev) return;
  const items = [
    ...prev.anotaciones.map(a => ({ ...a, deVersion: prev.version })),
    ...(prev.revision?.items || []).filter(i => i.estado === 'sigue'),
  ].map(i => ({ ...i, estado: null }));
  if (!items.length) return;
  r.revision = { idAnterior: prev.id, version: prev.version, items };
  guardar(); pintarLista(); abrirRevision();
}

function abrirRevision() {
  const rv = S.rec.revision; if (!rv) return;
  $('#revTitulo').textContent = `Correcciones de la ${rv.version}: ¿están resueltas en la ${S.rec.version}?`;
  pintarRevision();
  $('#dlgRev').showModal();
}
function pintarRevision() {
  const rv = S.rec.revision;
  $('#revLista').innerHTML = rv.items.map((a, i) => `
    <div class="rev" data-i="${i}">
      <img data-cap="${a.id}" alt="">
      <div>
        <div class="l1"><b class="t">${tiempoTxt(a)}</b> · ${esc(tipo(a.tipo).nombre)}${accion(a.tipo, a.accion) ? ' · ' + esc(accion(a.tipo, a.accion).nombre) : ''} · <span class="prio ${a.prioridad}">${PRIORIDADES[a.prioridad]}</span> <span class="peq">(${esc(a.deVersion || rv.version)})</span></div>
        <div style="margin-top:4px;white-space:pre-line">${esc(a.texto)}</div>
      </div>
      <div class="botones"><button data-e="resuelto" class="${a.estado === 'resuelto' ? 'on' : ''}">Resuelto</button><button data-e="sigue" class="${a.estado === 'sigue' ? 'on' : ''}">Sigue mal</button></div>
    </div>`).join('');
  cargarImgs($('#revLista'));
}

// ---------------------------------------------------------------- reproductor
const ahora = () => (S.deseado ?? v.currentTime);
function playPause() { if (!S.rec) return; if (v.paused) v.play().catch(() => { }); else v.pause(); }
v.addEventListener('play', () => { $('#bPlay').textContent = '❚❚'; bucle(); medirFps(); });
v.addEventListener('pause', () => { $('#bPlay').textContent = '▶'; actualizarTiempo(); });
v.addEventListener('timeupdate', () => { if (v.paused) actualizarTiempo(); });
function bucle() { actualizarTiempo(); if (!v.paused) requestAnimationFrame(bucle); }

function actualizarTiempo() {
  const t = ahora(), d = v.duration || 0;
  $('#tAct').textContent = fmt(t);
  const p = d ? Math.min(100, t / d * 100) : 0;
  $('#progreso').style.width = p + '%';
  $('#cabezal').style.left = p + '%';
  $('#cabezal2').style.left = p + '%';
  if (S.rec) {
    const a = S.rec.anotaciones.find(a => t >= a.start - 0.05 && t <= (a.end ?? a.start + 1.5));
    const id = a?.id || null;
    if (id !== S.activo) {
      $$('#lista .item.activo').forEach(e => e.classList.remove('activo'));
      if (id) $(`#lista .item[data-id="${id}"]`)?.classList.add('activo');
      S.activo = id;
    }
  }
}

// Búsqueda fluida: nunca se encola más de una petición, así arrastrar va suave aunque el vídeo pese mucho
let buscando = false, pendiente = null, tBusca = 0;
function irA(t) {
  if (!S.rec) return;
  const d = v.duration || 0;
  t = Math.max(0, Math.min(d ? d - 0.001 : 0, t));
  S.deseado = t; actualizarTiempo();
  if (buscando && Date.now() - tBusca < 1500) { pendiente = t; return; }
  buscando = true; tBusca = Date.now(); pendiente = null; v.currentTime = t;
}
v.addEventListener('seeked', () => {
  if (pendiente != null) { const t = pendiente; pendiente = null; tBusca = Date.now(); v.currentTime = t; return; }
  buscando = false; S.deseado = null; actualizarTiempo();
});
function esperarBusqueda() {
  if (!buscando) return Promise.resolve();
  return new Promise(r => { const f = () => { if (!buscando) { v.removeEventListener('seeked', f); r(); } }; v.addEventListener('seeked', f); setTimeout(r, 2000); });
}
function saltar(s) { irA(ahora() + s); }
function fotograma(dir) { v.pause(); const f = S.fps || 30; irA((Math.round(ahora() * f) + dir) / f + 0.0005); }

// Si el archivo no dice los fotogramas por segundo, se miden al reproducir
function medirFps() {
  if (S.rec?.fps || !('requestVideoFrameCallback' in v) || S.midiendo) return;
  S.midiendo = true;
  let last = null; const ds = [];
  const cb = (_, m) => {
    if (last != null) { const d = m.mediaTime - last; if (d > 0.004 && d < 0.1) ds.push(d); }
    last = m.mediaTime;
    if (ds.length < 30 && !v.paused) v.requestVideoFrameCallback(cb);
    else {
      S.midiendo = false;
      if (ds.length >= 30 && S.rec) { ds.sort((a, b) => a - b); const f = 1 / ds[15]; S.fps = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].reduce((b, c) => Math.abs(c - f) < Math.abs(b - f) ? c : b, 30); S.rec.fps = S.fps; guardar(); }
    }
  };
  v.requestVideoFrameCallback(cb);
}

// ---------------------------------------------------------------- línea de tiempo
const tl = $('#timeline');
function tDeX(x) { const r = $('#pista').getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * (v.duration || 0); }
let arrastrando = false, eraPlay = false;
tl.addEventListener('pointerdown', e => {
  if (!S.rec || e.button !== 0) return;
  tl.setPointerCapture(e.pointerId); arrastrando = true; eraPlay = !v.paused; v.pause();
  irA(tDeX(e.clientX));
});
tl.addEventListener('pointermove', e => {
  if (!S.rec) return;
  const t = tDeX(e.clientX);
  if (arrastrando) irA(t);
  mostrarHover(e.clientX, t);
});
const soltar = () => { if (arrastrando) { arrastrando = false; if (eraPlay) v.play().catch(() => { }); } };
tl.addEventListener('pointerup', soltar);
tl.addEventListener('pointercancel', soltar);
tl.addEventListener('pointerleave', () => { if (!arrastrando) tl.classList.remove('hovering'); });

function mostrarHover(x, t) {
  tl.classList.add('hovering');
  const r = tl.getBoundingClientRect(), hv = $('#hover');
  const w = hv.offsetWidth || 200;
  hv.style.left = Math.max(w / 2, Math.min(r.width - w / 2, x - r.left)) + 'px';
  $('#hoverT').textContent = fmt(t);
  if (!arrastrando) pedirMiniatura(t); else $('#hoverCanvas').getContext('2d').drawImage(v, 0, 0, $('#hoverCanvas').width, $('#hoverCanvas').height);
}
let pvOcupado = false, pvPend = null;
function pedirMiniatura(t) {
  pvPend = t;
  if (pvOcupado) return;
  pvOcupado = true; pv.currentTime = pvPend; pvPend = null;
  setTimeout(() => { pvOcupado = false; }, 1200); // por si un salto no responde
}
pv.addEventListener('seeked', () => {
  const c = $('#hoverCanvas');
  try { c.getContext('2d').drawImage(pv, 0, 0, c.width, c.height); } catch { }
  if (pvPend != null) { pv.currentTime = pvPend; pvPend = null; } else pvOcupado = false;
});

function pintarMarcas() {
  const d = v.duration || S.rec?.duracion || 1;
  const anns = S.rec?.anotaciones || [];
  $('#marcas').innerHTML = anns.map(a => `<div class="marca-t" style="left:${a.start / d * 100}%;background:${tipo(a.tipo).color}"></div>`).join('');
  $('#rangos').innerHTML = anns.filter(a => a.end != null).map(a => `<div class="rango" style="left:${a.start / d * 100}%;width:${Math.max(0.2, (a.end - a.start) / d * 100)}%;background:${tipo(a.tipo).color}"></div>`).join('');
}

// ---------------------------------------------------------------- forma de onda
function estadoOnda(t) { $('#ondaEstado').textContent = t; }
async function prepararOnda() {
  const tarea = ++S.ondaTarea, r = S.rec, file = S.file, dur = v.duration;
  const cancel = () => tarea !== S.ondaTarea;
  S.onda = null; pintarOnda(); estadoOnda('Preparando la forma de onda…');
  const info = await analizar(file);
  if (cancel()) return;
  if (info?.fps) { S.fps = info.fps; r.fps = info.fps; guardar(); }
  const guardada = await db.get('ondas', r.id);
  if (cancel()) return;
  if (guardada) return ponerOnda(guardada);
  let res = null;
  try {
    if (info?.audio && !info.audio.error) {
      res = await ondaMp4(file, info.audio, dur, p => { if (!cancel()) estadoOnda(`Calculando la forma de onda en segundo plano… ${Math.round(p * 100)} %`); }, cancel);
    } else if (info?.audio?.error === 'sin audio') { estadoOnda('Este vídeo no tiene sonido'); return; }
    else if (file.size < (file.url ? 80e6 : 700e6)) { estadoOnda('Calculando la forma de onda…'); res = await ondaSimple(file, dur); }
  } catch (e) {
    console.warn('onda', e);
    if (!cancel() && file.size < (file.url ? 80e6 : 700e6)) { try { estadoOnda('Calculando la forma de onda…'); res = await ondaSimple(file, dur); } catch (e2) { console.warn(e2); } }
  }
  if (cancel()) return;
  if (!res) { estadoOnda('Forma de onda no disponible para este archivo'); return; }
  db.put('ondas', { id: r.id, ...res }).catch(() => { });
  ponerOnda(res);
}
function ponerOnda(o) {
  S.onda = o;
  const s = Array.from(o.picos).filter(x => x > 0).sort((a, b) => a - b);
  S.ondaMax = s.length ? s[Math.floor(s.length * 0.995)] || s[s.length - 1] : 1;
  estadoOnda(''); pintarOnda();
}
function pintarOnda() {
  const c = $('#onda'), dpr = devicePixelRatio || 1;
  const W = Math.max(1, Math.round(c.clientWidth * dpr)), H = Math.max(1, Math.round(c.clientHeight * dpr));
  c.width = W; c.height = H;
  const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  g.fillStyle = '#1f2a2d'; g.fillRect(0, H / 2, W, 1);
  if (!S.onda || !S.rec) return;
  const { res, picos } = S.onda, d = v.duration || S.rec.duracion, max = S.ondaMax || 1;
  g.fillStyle = '#3fb8a9';
  for (let x = 0; x < W; x++) {
    const a = Math.floor(x / W * d * res), b = Math.max(a + 1, Math.floor((x + 1) / W * d * res));
    let m = 0; for (let i = a; i < b && i < picos.length; i++) if (picos[i] > m) m = picos[i];
    const h = Math.min(1, m / max) * (H / 2 - 2);
    if (h > 0.5) g.fillRect(x, H / 2 - h, 1, h * 2);
  }
}
let tResize; window.addEventListener('resize', () => { clearTimeout(tResize); tResize = setTimeout(pintarOnda, 120); });

// ---------------------------------------------------------------- capturas
function capturarDe(video, max = 1280) {
  const w = video.videoWidth, h = video.videoHeight;
  if (!w) return Promise.resolve(null);
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  try { c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); } catch { return Promise.resolve(null); }
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
}
function capturarEn(t) {
  return new Promise(res => {
    let hecho = false;
    const fin = async () => { if (hecho) return; hecho = true; pv.removeEventListener('seeked', fin); res(await capturarDe(pv)); };
    pv.addEventListener('seeked', fin);
    pvPend = null; pvOcupado = true;
    pv.currentTime = t;
    setTimeout(fin, 4000);
  });
}
async function urlCaptura(id) {
  if (S.urls.has(id)) return S.urls.get(id);
  const c = await db.get('capturas', id);
  if (!c?.blob) return null;
  const u = URL.createObjectURL(c.blob); S.urls.set(id, u); return u;
}
function olvidarUrl(id) { const u = S.urls.get(id); if (u) { URL.revokeObjectURL(u); S.urls.delete(id); } }
function cargarImgs(root) { $$('img[data-cap]', root).forEach(async img => { const u = await urlCaptura(img.dataset.cap); if (u) img.src = u; }); }

// ---------------------------------------------------------------- marcar error
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

async function marcar(tipoId) {
  if (!S.rec) return;
  if (S.draft) { if (tipoId && !S.draft.tipo) { S.draft.tipo = tipoId; pintarForm(); } return; }
  v.pause();
  await esperarBusqueda();
  const t = v.currentTime;
  const shot = await capturarDe(v);
  S.draft = { id: uid(), start: t, end: null, tipo: tipoId || null, accion: null, campos: {}, texto: '', prioridad: 'imprescindible', archivos: [], nuevo: true, _t: t, _shot: shot, _frase: '', _blobs: new Map() };
  abrirForm();
}

function editar(a) {
  if (S.draft) cerrarForm();
  const ac = accion(a.tipo, a.accion);
  S.draft = { ...structuredClone(a), archivos: structuredClone(a.archivos || []), nuevo: false, _t: a.start, _shot: null, _frase: ac ? ac.frase(a.campos || {}, a) : '', _blobs: new Map() };
  irA(a.start);
  abrirForm();
}

function abrirForm() {
  document.body.classList.add('form-abierto');
  $('#vistaLista').hidden = true; $('#vistaForm').hidden = false;
  pintarForm();
  setTimeout(() => $('#fTexto')?.focus(), 20);
}
function cerrarForm() {
  if (S.dict) { try { S.dict.stop(); } catch { } S.dict = null; }
  S.draft = null;
  document.body.classList.remove('form-abierto');
  $('#vistaForm').hidden = true; $('#vistaForm').innerHTML = ''; $('#vistaLista').hidden = false;
  setTimeout(pintarOnda, 30);
}

function pintarForm() {
  const d = S.draft, f = $('#vistaForm');
  const acciones = d.tipo ? (ACCIONES[d.tipo] || []) : [];
  const ac = accion(d.tipo, d.accion);
  f.innerHTML = `
    <div class="form-cab"><img id="fShot" alt=""><h2>${d.nuevo ? 'Nuevo error' : 'Editar corrección'}</h2></div>
    <div class="form-cuerpo">
      <div class="tiempos">
        <div><div class="etq">Inicio</div><div class="fila"><input id="fIni" value="${fmt(d.start)}" title="mm:ss.d"><button type="button" class="btn" data-f="ini-aqui" title="Poner el momento actual del vídeo">Aquí</button></div></div>
        <div><div class="etq">Fin (opcional)</div><div class="fila"><input id="fFin" value="${d.end != null ? fmt(d.end) : ''}" placeholder="—" title="mm:ss.d"><button type="button" class="btn" data-f="fin-aqui" title="Avanza el vídeo hasta donde acaba el error y pulsa">Fijar fin aquí</button></div></div>
      </div>
      <div><div class="etq">Tipo de cambio</div>
        <div class="tipos">${TIPOS.map(t => `<button type="button" data-tipo="${t.id}" style="--c:${t.color}" class="${d.tipo === t.id ? 'on' : ''}">${esc(t.nombre)}</button>`).join('')}</div></div>
      ${acciones.length ? `<div><div class="etq">Acciones rápidas</div>
        <div class="rapidas">${acciones.map(a => `<button type="button" data-acc="${a.id}" class="${d.accion === a.id ? 'on' : ''}">${esc(a.nombre)}</button>`).join('')}</div>
        ${ac?.campos ? pintarCampos(ac, d) : ''}</div>` : ''}
      ${d.tipo === 'insertar' ? pintarAdjuntos(d) : ''}
      <div><div class="etq">Qué hay que cambiar</div>
        <div class="texto-wrap"><textarea id="fTexto" placeholder="Escribe${SR ? ' o dicta' : ''} la corrección…">${esc(d.texto)}</textarea>
        ${SR ? `<button type="button" class="mic${S.dict ? ' on' : ''}" id="fMic" title="Dictar por voz">🎤</button>` : ''}</div>
        <div class="ayuda">Intro guarda · Mayús + Intro, salto de línea · Esc cancela</div></div>
      <div><div class="etq">Prioridad</div>
        <div class="prios">${Object.entries(PRIORIDADES).map(([k, n]) => `<button type="button" data-p="${k}" class="${d.prioridad === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    </div>
    <div class="form-pie"><button type="button" class="btn" data-f="cancelar">Cancelar</button><button type="submit" class="btn primario">Guardar <kbd>Intro</kbd></button></div>`;
  const img = $('#fShot');
  if (d._shot) img.src = URL.createObjectURL(d._shot);
  else urlCaptura(d.id).then(u => { if (u) img.src = u; });
}

// ── Archivos para insertar (7-dic): se guardan en este navegador (almacén «adjuntos») y, al «Enviar al pedido», se suben
// a la carpeta correcciones del pedido en Drive (los lee el motor). Sin pedido, van en el ZIP.
const ACEPTA_ADJ = 'image/*,video/*,.pdf,.ppt,.pptx,.key,.pages,.doc,.docx,.png,.jpg,.jpeg,.heic,.mov,.mp4';
const MAX_ADJ = 20, MAX_ADJ_BYTES = 2e9;
const iconoAdj = t => /^image\//.test(t) ? '🖼' : /^video\//.test(t) ? '🎞' : /pdf/.test(t) ? '📄' : '📎';
function pintarAdjuntos(d) {
  const l = d.archivos || [];
  return `<div class="adj"><div class="etq">Archivos para insertar <span class="peq">(diapositivas, capturas, vídeos, PDF…; en el orden en que van)</span></div>
    <div class="adj-zona" id="fAdjZona" tabindex="0"><span>Arrastra aquí los archivos o</span> <label class="btn">Elegir archivos<input type="file" id="fAdj" accept="${ACEPTA_ADJ}" multiple hidden></label></div>
    ${l.length ? `<ol class="adj-lista">${l.map((x, i) => `<li data-adj="${x.id}"><span class="adj-ic" aria-hidden="true">${iconoAdj(x.tipo)}</span><span class="adj-n" title="${esc(x.nombre)}">${esc(x.nombre)}</span>
      <span class="peq adj-t">${fmtBytes(x.tamano || 0)}${x.drive ? ' · en el pedido ✓' : ''}</span>
      <span class="adj-ops"><button type="button" data-adj-sube="${i}" title="Subir en el orden" ${i ? '' : 'disabled'}>↑</button><button type="button" data-adj-quita="${i}" title="Quitar" class="borrar">✕</button></span></li>`).join('')}</ol>` : ''}
  </div>`;
}
function anadirAdjuntos(files) {
  const d = S.draft; if (!d) return;
  d.archivos = d.archivos || [];
  for (const f of files) {
    if (d.archivos.length >= MAX_ADJ) { aviso(`Como mucho ${MAX_ADJ} archivos por corrección.`, 'error'); break; }
    if (f.size > MAX_ADJ_BYTES) { aviso(`«${f.name}» pasa de 2 GB.`, 'error'); continue; }
    const id = 'adj-' + uid();
    d._blobs.set(id, f);
    d.archivos.push({ id, nombre: f.name, tipo: f.type || '', tamano: f.size });
  }
  if (d.tipo !== 'insertar') d.tipo = 'insertar';
  d.texto = $('#fTexto')?.value ?? d.texto;
  aplicarFrase(); pintarForm();
}

function pintarCampos(ac, d) {
  const c = d.campos || {};
  const opcionesLib = lista => activos(lista).map(etiquetaLib);
  return `<div class="campos">${ac.campos.map(k => {
    if (k.tipo === 'elige') return `<div><label>${esc(k.label)}</label><div class="seg">${k.opciones.map(o => `<button type="button" data-elige="${k.k}" data-v="${esc(o)}" class="${c[k.k] === o ? 'on' : ''}">${esc(o)}</button>`).join('')}</div></div>`;
    if (k.tipo === 'lib-efecto' || k.tipo === 'lib-estilo') {
      const ops = opcionesLib(k.tipo === 'lib-efecto' ? 'efectos' : 'estilos');
      if (c[k.k] && !ops.includes(c[k.k])) ops.unshift(c[k.k]);
      return `<div><label>${esc(k.label)}</label><select data-campo="${k.k}"><option value="">— Elegir de la librería —</option>${ops.map(o => `<option ${c[k.k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    }
    return `<div><label>${esc(k.label)}</label><input data-campo="${k.k}" value="${esc(c[k.k] || '')}">${k.sugerencias ? `<div class="sugs">${k.sugerencias.map(s => `<button type="button" data-sug="${k.k}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}</div>`;
  }).join('')}</div>`;
}

// La acción rápida escribe su frase en el texto; si cambian los campos, se actualiza esa frase sin tocar lo demás
function aplicarFrase() {
  const d = S.draft, ac = accion(d.tipo, d.accion);
  const nueva = ac ? ac.frase(d.campos || {}, d) : '';
  const ta = $('#fTexto');
  let txt = ta ? ta.value : d.texto;
  const vieja = d._frase || '';
  if (vieja && txt.includes(vieja)) txt = txt.replace(vieja, nueva);
  else if (!txt.trim()) txt = nueva;
  else if (nueva && !vieja) txt = nueva + '\n' + txt;
  d._frase = nueva; d.texto = txt.replace(/^\n+/, '');
  if (ta) ta.value = d.texto;
}

function enlazarForm() {
  const f = $('#vistaForm');
  f.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !S.draft) return;
    const d = S.draft;
    if (b.dataset.adjQuita != null || b.dataset.adjSube != null) {
      d.texto = $('#fTexto').value;
      const i = +(b.dataset.adjQuita ?? b.dataset.adjSube);
      if (b.dataset.adjQuita != null) { const [x] = d.archivos.splice(i, 1); d._blobs.delete(x.id); }
      else if (i > 0) [d.archivos[i - 1], d.archivos[i]] = [d.archivos[i], d.archivos[i - 1]];
      aplicarFrase(); pintarForm(); return;
    }
    if (b.dataset.tipo) {
      if (d.tipo === b.dataset.tipo) return;
      d.texto = $('#fTexto').value;
      if (d.accion) { d.accion = null; d.campos = {}; aplicarFrase(); }
      d.tipo = b.dataset.tipo; d._frase = '';
      pintarForm(); $('#fTexto').focus();
    } else if (b.dataset.acc) {
      d.texto = $('#fTexto').value;
      if (d.accion === b.dataset.acc) { d.accion = null; d.campos = {}; }
      else { d.accion = b.dataset.acc; d.campos = {}; }
      aplicarFrase(); pintarForm();
      const primero = $('.campos input, .campos select', f);
      (primero || $('#fTexto')).focus();
    } else if (b.dataset.elige) {
      d.texto = $('#fTexto').value;
      d.campos[b.dataset.elige] = b.dataset.v; aplicarFrase(); pintarForm();
    } else if (b.dataset.sug) {
      const i = $(`input[data-campo="${b.dataset.sug}"]`, f);
      i.value = b.dataset.v; d.campos[b.dataset.sug] = b.dataset.v; aplicarFrase();
    } else if (b.dataset.p) {
      d.prioridad = b.dataset.p; $$('.prios button', f).forEach(x => x.classList.toggle('on', x === b));
    } else if (b.dataset.f === 'ini-aqui') {
      $('#fIni').value = fmt(ahora());
    } else if (b.dataset.f === 'fin-aqui') {
      const ini = parseT($('#fIni').value), t = ahora();
      if (ini != null && t <= ini) { aviso('Avanza el vídeo hasta donde acaba el error y vuelve a pulsar', 'error'); return; }
      $('#fFin').value = fmt(t); d.end = t; aplicarFrase();
    } else if (b.dataset.f === 'cancelar') cerrarForm();
    else if (b.id === 'fMic') dictar();
  });
  f.addEventListener('input', e => {
    if (!S.draft) return;
    const k = e.target.dataset.campo;
    if (k) { S.draft.campos[k] = e.target.value; aplicarFrase(); }
    else if (e.target.id === 'fTexto') S.draft.texto = e.target.value;
    else if (e.target.id === 'fFin') { const t = parseT(e.target.value); S.draft.end = t != null && !isNaN(t) ? t : null; }
  });
  f.addEventListener('change', e => {
    if (e.target.id === 'fAdj') { const l = [...e.target.files]; e.target.value = ''; anadirAdjuntos(l); return; }
    const k = e.target.dataset.campo; if (k && S.draft) { S.draft.campos[k] = e.target.value; aplicarFrase(); }
  });
  f.addEventListener('dragover', e => { if (e.target.closest('#fAdjZona')) { e.preventDefault(); $('#fAdjZona').classList.add('encima'); } });
  f.addEventListener('dragleave', e => { if (e.target.closest('#fAdjZona')) $('#fAdjZona').classList.remove('encima'); });
  f.addEventListener('submit', e => { e.preventDefault(); guardarDraft(); });
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.tagName !== 'BUTTON') { e.preventDefault(); guardarDraft(); }
    else if (e.key === 'Escape') { e.preventDefault(); cerrarForm(); }
  });
}

let guardando = false;
async function guardarDraft() {
  const d = S.draft; if (!d || guardando) return;
  const ini = parseT($('#fIni').value), fin = parseT($('#fFin').value);
  if (ini == null || isNaN(ini)) return aviso('El tiempo de inicio no es válido (usa mm:ss.d, por ejemplo 00:12.4)', 'error');
  if (fin != null && isNaN(fin)) return aviso('El tiempo de fin no es válido (usa mm:ss.d)', 'error');
  const dur = v.duration || Infinity;
  if (ini > dur) return aviso('El inicio es posterior al final del vídeo', 'error');
  if (fin != null && fin <= ini) return aviso('El fin tiene que ser después del inicio', 'error');
  d.start = ini; d.end = fin != null ? Math.min(fin, dur) : null;
  if (!d.tipo) d.tipo = 'otro';
  let texto = $('#fTexto').value.trim();
  if (d.tipo === 'insertar' && !(d.archivos || []).length) { aviso('Añade los archivos que hay que insertar (o elige otro tipo de cambio).', 'error'); return; }
  if (!texto) { const ac = accion(d.tipo, d.accion); texto = ac ? ac.frase(d.campos || {}, d) : (d.tipo === 'insertar' ? `Insertar ${d.archivos.length > 1 ? `los ${d.archivos.length} archivos adjuntos` : 'el archivo adjunto'} en este momento.` : ''); }
  if (!texto) { aviso('Escribe qué hay que cambiar', 'error'); $('#fTexto').focus(); return; }
  guardando = true;
  try {
    let shot = d._shot;
    if (Math.abs(ini - d._t) > 0.05) shot = await capturarEn(ini);
    const ann = {
      id: d.id, start: Math.round(ini * 1000) / 1000, end: d.end != null ? Math.round(d.end * 1000) / 1000 : null,
      tipo: d.tipo, accion: d.accion || null, campos: d.accion ? (d.campos || {}) : {}, texto, prioridad: d.prioridad,
      creado: d.creado || Date.now(), editado: Date.now(),
      ...(d.tipo === 'insertar' ? { archivos: (d.archivos || []).map(x => ({ id: x.id, nombre: x.nombre, tipo: x.tipo, tamano: x.tamano, ...(x.drive ? { drive: x.drive } : {}) })) } : {}),
    };
    for (const [id, blob] of d._blobs || []) if (ann.archivos?.some(x => x.id === id)) await db.put('adjuntos', { id, blob, nombre: blob.name, tipo: blob.type });
    { const antes = S.rec.anotaciones.find(x => x.id === ann.id)?.archivos || [];   // los quitados, fuera del navegador (si nadie más los usa)
      for (const x of antes) if (!ann.archivos?.some(y => y.id === x.id) && !S.rec.anotaciones.some(o => o.id !== ann.id && o.archivos?.some(y => y.id === x.id))) db.del('adjuntos', x.id); }
    const arr = S.rec.anotaciones, i = arr.findIndex(a => a.id === ann.id);
    if (i >= 0) arr[i] = ann; else arr.push(ann);
    arr.sort((a, b) => a.start - b.start);
    if (shot) { await db.put('capturas', { id: ann.id, blob: shot }); olvidarUrl(ann.id); }
    const nuevo = d.nuevo;
    guardar(); cerrarForm(); pintarLista(); pintarMarcas();
    aviso(nuevo ? `Corrección guardada en ${fmt(ann.start)}` : 'Corrección actualizada', 'ok');
  } finally { guardando = false; }
}

function dictar() {
  if (S.dict) { S.dict.stop(); return; }
  const r = new SR();
  r.lang = 'es-ES'; r.continuous = true; r.interimResults = false;
  r.onresult = e => {
    let t = '';
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
    const ta = $('#fTexto'); if (!t || !ta) return;
    ta.value = (ta.value.trim() ? ta.value.replace(/\s*$/, ' ') : '') + t.trim();
    if (S.draft) S.draft.texto = ta.value;
  };
  r.onend = () => { S.dict = null; $('#fMic')?.classList.remove('on'); };
  r.onerror = e => aviso(e.error === 'not-allowed' ? 'Chrome no tiene permiso para usar el micrófono' : 'El dictado se ha cortado', 'error');
  try { r.start(); S.dict = r; $('#fMic')?.classList.add('on'); } catch { }
}

// ---------------------------------------------------------------- lista
const tiempoTxt = a => (a.end != null ? `${fmt(a.start)} → ${fmt(a.end)}` : fmt(a.start));

function itemHtml(a, n, pend) {
  const t = tipo(a.tipo), ac = accion(a.tipo, a.accion);
  return `<div class="item${pend ? ' pend' : ''}" data-id="${a.id}"${pend ? ' data-pend="1"' : ''}>
    <img data-cap="${a.id}" alt=""><span class="num">${n}</span>
    <div>
      <div class="l1"><span class="t">${tiempoTxt(a)}</span><span class="tag" style="--c:${t.color}">${esc(t.nombre)}</span><span class="prio ${a.prioridad}">${PRIORIDADES[a.prioridad] || ''}</span></div>
      ${ac ? `<div class="acc">${esc(ac.nombre)}</div>` : ''}
      <div class="tx">${esc(a.texto)}</div>
      ${a.archivos?.length ? `<div class="adj-res">📎 ${a.archivos.map(x => esc(x.nombre)).join(' · ')}</div>` : ''}
    </div>
    ${pend ? '' : '<div class="ops"><button data-op="editar">Editar</button><button data-op="duplicar">Duplicar</button><button data-op="borrar" class="borrar">Borrar</button></div>'}
  </div>`;
}

function pintarLista() {
  const r = S.rec; if (!r) return;
  const anns = r.anotaciones;
  $('#contador').textContent = anns.length;
  const usados = TIPOS.filter(t => anns.some(a => a.tipo === t.id));
  if (S.filtro && !usados.some(t => t.id === S.filtro)) S.filtro = '';
  $('#filtro').innerHTML = !anns.length ? '' : `<button type="button" class="chipf${S.filtro ? '' : ' on'}" data-f="">Todas<span class="n">${anns.length}</span></button>` + usados.map(t => `<button type="button" class="chipf${S.filtro === t.id ? ' on' : ''}" data-f="${t.id}" style="--c:${t.color}"><i></i>${esc(t.nombre)}<span class="n">${anns.filter(a => a.tipo === t.id).length}</span></button>`).join('');
  const vis = anns.map((a, i) => ({ a, n: i + 1 })).filter(x => !S.filtro || x.a.tipo === S.filtro);
  let html = vis.length ? vis.map(({ a, n }) => itemHtml(a, n)).join('')
    : `<div class="vacia">${anns.length ? 'No hay correcciones de este tipo.' : 'Aún no hay correcciones.<br>Cuando veas algo que cambiar, pulsa <b>M</b> o «Marcar error».<br><span class="peq">S abre directamente una corrección de subtítulo.</span>'}</div>`;
  const rv = r.revision;
  if (rv) {
    const sig = rv.items.filter(i => i.estado === 'sigue'), sin = rv.items.filter(i => !i.estado).length;
    html += `<div class="bloque-pend"><h3><span>Pendiente de la ${esc(rv.version)} (${sig.length})</span><button type="button" class="btn peq-btn" data-op="revisar">${sin ? `Comprobar (${sin} sin mirar)` : 'Revisar'}</button></h3>
      ${sig.map(a => itemHtml(a, '·', true)).join('')}</div>`;
  }
  $('#lista').innerHTML = html;
  S.activo = null; actualizarTiempo();
  cargarImgs($('#lista'));
}

async function duplicar(a) {
  const n = { ...structuredClone(a), id: uid(), creado: Date.now(), editado: Date.now() };
  const c = await db.get('capturas', a.id);
  if (c) await db.put('capturas', { id: n.id, blob: c.blob });
  S.rec.anotaciones.push(n); S.rec.anotaciones.sort((x, y) => x.start - y.start);
  guardar(); pintarLista(); pintarMarcas();
  aviso('Corrección duplicada', 'ok');
}

async function borrar(a) {
  if (!confirm(`¿Borrar la corrección de ${tiempoTxt(a)}?`)) return;
  S.rec.anotaciones = S.rec.anotaciones.filter(x => x.id !== a.id);
  const usadaEnRevision = (await db.all('videos')).some(r => r.revision?.items?.some(i => i.id === a.id));
  if (!usadaEnRevision) { db.del('capturas', a.id); olvidarUrl(a.id); }
  for (const x of a.archivos || []) if (!S.rec.anotaciones.some(o => o.archivos?.some(y => y.id === x.id))) db.del('adjuntos', x.id);
  guardar(); pintarLista(); pintarMarcas();
}

// ---------------------------------------------------------------- cambios generales
function pintarGenerales() {
  const g = S.rec.generales || (S.rec.generales = {});
  $('#generales').innerHTML = GENERALES.map(ap => {
    const val = g[ap.id] || { sel: [], texto: '' };
    const con = val.sel?.length || val.texto?.trim();
    let sel = '';
    if (ap.opciones) sel = `<div class="seg">${ap.opciones.map(o => `<button type="button" data-g="${ap.id}" data-o="${esc(o)}" class="${val.sel?.includes(o) ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`;
    else if (ap.lib) {
      const ops = activos('estilos').map(etiquetaLib);
      if (val.sel?.[0] && !ops.includes(val.sel[0])) ops.unshift(val.sel[0]);
      sel = `<select data-gsel="${ap.id}"><option value="">— Cambiar a otro estilo de la librería —</option>${ops.map(o => `<option ${val.sel?.[0] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    }
    return `<div class="gen ${con ? 'con' : ''}" data-gen="${ap.id}"><h3>${esc(ap.nombre)}</h3>${sel}<textarea data-gt="${ap.id}" placeholder="${ap.id === 'notas' ? 'Escribe lo que quieras' : 'Detalles (opcional)'}">${esc(val.texto || '')}</textarea></div>`;
  }).join('');
}
function genVal(id) { const g = S.rec.generales; return g[id] || (g[id] = { sel: [], texto: '' }); }
function marcarGen(id) { const val = genVal(id); $(`.gen[data-gen="${id}"]`)?.classList.toggle('con', !!(val.sel.length || val.texto.trim())); guardar(); }

// ---------------------------------------------------------------- librerías
let libTab = 'estilos', tLib;
function pintarLib() {
  $$('#libTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === libTab));
  $('#libNota').textContent = S.libs.editadoLocal
    ? 'Has cambiado las librerías en este ordenador. Pulsa «Exportar librerías» y pásale el archivo a Claude para dejarlas igual en todos los ordenadores.'
    : 'Son las librerías del proyecto. Si las cambias aquí, se guardan en este ordenador; con «Exportar librerías» te las llevas a otro.';
  const items = S.libs[libTab] || [];
  $('#libLista').innerHTML = `<div class="lib-fila lib-cab"><span>Código</span><span>Nombre</span><span>Descripción</span><span></span></div>` +
    items.map((it, i) => `<div class="lib-fila ${it.activo !== false ? '' : 'off'}" data-i="${i}">
      <input data-k="codigo" value="${esc(it.codigo || '')}" placeholder="—">
      <input data-k="nombre" value="${esc(it.nombre)}" placeholder="Nombre">
      <input data-k="descripcion" value="${esc(it.descripcion || '')}" placeholder="Para qué sirve">
      <button type="button" data-act class="${it.activo !== false ? 'act-on' : ''}">${it.activo !== false ? 'Activo' : 'Desactivado'}</button>
    </div>`).join('');
}
function guardarLibs() { S.libs.editadoLocal = true; clearTimeout(tLib); tLib = setTimeout(() => db.guardarAjuste('librerias', structuredClone(S.libs)), 300); }

// ---------------------------------------------------------------- exportar
const PRIO = p => PRIORIDADES[p] || '';
// Nombre del archivo para insertar en Drive o en el ZIP: «Insertar 03-1 diapositiva.png» (corrección 3, primer archivo).
// Si ya se subió al pedido, el de Drive (no cambia aunque cambie la numeración).
const nombreAdjunto = (a, i, k, x) => x.drive?.nombre || `Insertar ${String(i + 1).padStart(2, '0')}-${k + 1} ${String(x.nombre).replace(/[\\/:*?"<>|]/g, '-')}`;
const nombreCaptura = (a, i) => `${String(i + 1).padStart(2, '0')}_${fmt(a.start).replace(/[:.]/g, '-')}.jpg`;

function lineasGenerales(r) {
  const out = [];
  for (const ap of GENERALES) {
    const val = r.generales?.[ap.id]; if (!val) continue;
    const sel = (val.sel || []).filter(Boolean), tx = (val.texto || '').trim();
    if (!sel.length && !tx) continue;
    const s = ap.lib ? (sel.length ? `Cambiar a «${sel[0]}».` : '') : (sel.length ? sel.join(', ') + '.' : '');
    out.push(`- ${ap.nombre}: ${[s, tx.replace(/\n+/g, '\n  ')].filter(Boolean).join(' ')}`);
  }
  return out;
}

export function generarMd() {
  const r = S.rec, ver = r.version;
  const anns = [...r.anotaciones].sort((a, b) => a.start - b.start);
  const L = [];
  L.push(`# Correcciones — ${r.cliente} · ${r.nombre} · ${ver}`, '');
  L.push(`Formato: ${r.formato} · Estilo: ${r.estilo || 'sin indicar'} · Duración: ${fmtDur(r.duracion)} · Revisado el ${fechaLarga()}`, '');
  L.push('## Instrucciones para el editor',
    '- Aplica estas correcciones sobre el proyecto de edición que ya existe de este vídeo (motor de Avania Reels). No lo rehagas desde cero.',
    `- Todos los tiempos se refieren a la versión ${ver} exportada, tal como la he visto.`,
    '- Si una corrección mueve el resto del vídeo (cortes), aplícalas de la última a la primera para que los tiempos no se desplacen.',
    '- Los estilos y efectos citados con código (R01, R08…) son los de la librería del proyecto Avania Reels.',
    '- Antes del render completo, mándame una muestra de los tramos corregidos.',
    '- Si algo no está claro, pregúntame antes de tocarlo.', '');
  L.push(`## Correcciones por momento (${anns.length} en total)`);
  if (!anns.length) L.push('- Ninguna.');
  anns.forEach((a, i) => {
    const ac = accion(a.tipo, a.accion);
    L.push(`${i + 1}. **${[`[${tiempoTxt(a)}]`, tipo(a.tipo).nombre, ac?.nombre, PRIO(a.prioridad)].filter(Boolean).join(' · ')}**`);
    const sang = ' '.repeat(String(i + 1).length + 2);
    a.texto.split('\n').filter(l => l.trim()).forEach(l => L.push(sang + l.trim()));
    if (S.conCaptura?.has(a.id) ?? true) L.push(`${sang}(captura: ${nombreCaptura(a, i)})`);
    if (a.archivos?.length) {
      L.push(`${sang}Archivos para insertar, en este orden (${S.rec.pedido ? 'en la carpeta «correcciones» del pedido' : 'en la carpeta «archivos» del ZIP'}):`);
      a.archivos.forEach((x, k) => L.push(`${sang}- ${nombreAdjunto(a, i, k, x)}`));
    }
  });
  L.push('', '## Cambios generales');
  const g = lineasGenerales(r);
  L.push(...(g.length ? g : ['- Ninguno.']));
  const pend = (r.revision?.items || []).filter(i => i.estado === 'sigue').sort((a, b) => a.start - b.start);
  if (pend.length) {
    L.push('', '## Pendiente de la versión anterior');
    pend.forEach(a => {
      const ac = accion(a.tipo, a.accion);
      L.push(`- **${[`[${tiempoTxt(a)} en la ${a.deVersion || r.revision.version}]`, tipo(a.tipo).nombre, ac?.nombre, PRIO(a.prioridad)].filter(Boolean).join(' · ')}** — sigue mal: ${a.texto.replace(/\n+/g, ' ')}`);
    });
  }
  if (r.guion?.trim()) L.push('', '## Guion de referencia', '', r.guion.trim());
  return L.join('\n') + '\n';
}

function datosJson() {
  const r = S.rec;
  const anns = [...r.anotaciones].sort((a, b) => a.start - b.start);
  return {
    app: 'Avania Reels · Revisor', formato_datos: 1, generado: new Date().toISOString(),
    cliente: r.cliente, nombre: r.nombre, version: r.version, formato: r.formato, estilo: r.estilo || null,
    duracion: Math.round(r.duracion * 10) / 10, duracion_texto: fmtDur(r.duracion), fps: r.fps || null,
    archivo: r.archivo,
    correcciones: anns.map((a, i) => ({
      n: i + 1, inicio: a.start, fin: a.end, inicio_texto: fmt(a.start), fin_texto: a.end != null ? fmt(a.end) : null,
      tipo: tipo(a.tipo).nombre, tipo_id: a.tipo, accion: accion(a.tipo, a.accion)?.nombre || null, accion_id: a.accion || null,
      campos: a.campos || {}, texto: a.texto, prioridad: PRIO(a.prioridad), captura: S.conCaptura?.has(a.id) ? nombreCaptura(a, i) : null,
      archivos: (a.archivos || []).map((x, k) => ({ archivo: nombreAdjunto(a, i, k, x), original: x.nombre, tipo: x.tipo || null, tamano: x.tamano || null, drive_id: x.drive?.id || null })),
    })),
    cambios_generales: GENERALES.map(ap => ({ apartado: ap.nombre, seleccion: r.generales?.[ap.id]?.sel || [], texto: (r.generales?.[ap.id]?.texto || '').trim() }))
      .filter(x => x.seleccion.length || x.texto),
    pendiente_version_anterior: (r.revision?.items || []).filter(i => i.estado === 'sigue').map(a => ({
      version: a.deVersion || r.revision.version, inicio_texto: fmt(a.start), fin_texto: a.end != null ? fmt(a.end) : null,
      tipo: tipo(a.tipo).nombre, accion: accion(a.tipo, a.accion)?.nombre || null, texto: a.texto, prioridad: PRIO(a.prioridad),
    })),
    guion: r.guion?.trim() || null,
    markdown: generarMd(),
  };
}

const baseNombre = () => nombreArchivo(`Correcciones - ${S.rec.cliente} - ${S.rec.nombre} - ${S.rec.version}`);

async function abrirExport() {
  if (!S.rec) return;
  await guardarYa();
  const ids = new Set();
  for (const a of S.rec.anotaciones) if (await db.get('capturas', a.id)) ids.add(a.id);
  S.conCaptura = ids;
  $('#expTexto').value = generarMd();
  $('#expPedido').hidden = !S.rec.pedido;
  $('#dlgExport').showModal();
}

async function descargarZip() {
  const anns = [...S.rec.anotaciones].sort((a, b) => a.start - b.start);
  const files = [];
  for (let i = 0; i < anns.length; i++) {
    const c = await db.get('capturas', anns[i].id);
    if (c?.blob) files.push({ name: nombreCaptura(anns[i], i), blob: c.blob });
    for (const [k, x] of (anns[i].archivos || []).entries()) { const b = await db.get('adjuntos', x.id); if (b?.blob) files.push({ name: 'archivos/' + nombreAdjunto(anns[i], i, k, x), blob: b.blob }); }
  }
  if (!files.length) return aviso('No hay capturas ni archivos que descargar', 'error');
  if (files.some(f => f.name.startsWith('archivos/')) && files.reduce((n, f) => n + (f.blob.size || 0), 0) > 1.5e9) return aviso('Los archivos para insertar pesan demasiado para un ZIP. Envíalos al pedido.', 'error');
  descargar(await zip(files), `Capturas - ${baseNombre().replace(/^Correcciones - /, '')}.zip`);
}

// ---------------------------------------------------------------- eventos
function enlazar() {
  $('#bAbrir').onclick = elegirArchivo;
  $('#bAbrir2').onclick = elegirArchivo;
  enlazarMenu();
  $('#bErrorOk').onclick = () => { $('#errorFormato').hidden = true; elegirArchivo(); };
  $('#fileInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; abrirArchivo(f, null); });

  // arrastrar y soltar
  let cont = 0;
  window.addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { cont++; document.body.classList.add('arrastrando'); } });
  window.addEventListener('dragleave', () => { if (--cont <= 0) { cont = 0; document.body.classList.remove('arrastrando'); } });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', async e => {
    e.preventDefault(); cont = 0; document.body.classList.remove('arrastrando');
    if (S.draft) { const l = [...(e.dataTransfer?.files || [])]; if (l.length) anadirAdjuntos(l); return; }   // formulario abierto: archivos para insertar
    const it = [...(e.dataTransfer?.items || [])].find(i => i.kind === 'file');
    if (!it) return;
    const f = it.getAsFile();
    const hp = it.getAsFileSystemHandle ? it.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
    const h = await hp;
    abrirArchivo(f, h && h.kind === 'file' ? h : null);
  });

  $('#recientes').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); borrarReciente(del.dataset.del); return; }
    const sel = e.target.closest('[data-sel]');
    if (sel) { e.stopPropagation(); sel.checked ? R.elegidas.add(sel.dataset.sel) : R.elegidas.delete(sel.dataset.sel); pintarRecientes(); return; }
    const tp = e.target.closest('[data-todas]');
    if (tp) { const pag = R.lista.slice(R.pagina * POR_PAGINA, (R.pagina + 1) * POR_PAGINA); for (const x of pag) tp.checked ? R.elegidas.add(x.id) : R.elegidas.delete(x.id); pintarRecientes(); return; }
    if (e.target.closest('.rec-todas')) return;
    if (e.target.closest('[data-sel-todas]')) { for (const x of R.lista) R.elegidas.add(x.id); pintarRecientes(); return; }
    if (e.target.closest('[data-ninguna]')) { R.elegidas.clear(); pintarRecientes(); return; }
    if (e.target.closest('[data-borrar-sel]')) { borrarElegidas(); return; }
    const pg = e.target.closest('[data-pag]');
    if (pg) { R.pagina = Math.max(0, R.pagina + Number(pg.dataset.pag)); pintarRecientes(); return; }
    if (e.target.closest('.rec-barra, .rec-pags')) return;
    if (e.target.closest('[data-fuera]')) return;   // enlace a la carpeta de Drive: se abre en otra pestaña
    const r = e.target.closest('.reciente'); if (r) abrirReciente(r.dataset.id);
  });

  // cabecera
  $('#titulo').addEventListener('click', editarTitulo);
  ['#chCliente', '#chVersion', '#chEstilo'].forEach(s => $(s).addEventListener('click', () => S.rec && abrirDatos(false)));
  $('#bGenerales').onclick = () => { if (!S.rec) return; pintarGenerales(); $('#dlgGenerales').showModal(); };
  $('#bGenerar').onclick = abrirExport;

  // controles
  $('#bPlay').onclick = playPause;
  $$('#controles [data-salto]').forEach(b => b.onclick = () => saltar(+b.dataset.salto));
  $$('#controles [data-fot]').forEach(b => b.onclick = () => fotograma(+b.dataset.fot));
  $('#velocidad').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    v.playbackRate = +b.dataset.v;
    $$('#velocidad button').forEach(x => x.classList.toggle('on', x === b));
  });
  $('#bMarcar').onclick = () => marcar();
  $('#bFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }));
  document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('fs', !!document.fullscreenElement); setTimeout(pintarOnda, 150); });
  // que los botones no se queden con el foco (si no, Espacio los volvería a pulsar)
  document.addEventListener('click', e => { const b = e.target.closest('#controles button, header button, #sidebar button, .card-head button'); if (b) b.blur(); });

  // lista
  $('#filtro').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; S.filtro = b.dataset.f; pintarLista(); });
  $('#lista').addEventListener('click', e => {
    const op = e.target.closest('[data-op]');
    if (op?.dataset.op === 'revisar') { abrirRevision(); return; }
    const it = e.target.closest('.item'); if (!it) return;
    if (it.dataset.pend) { const a = S.rec.revision.items.find(x => x.id === it.dataset.id); if (a) irA(Math.max(0, a.start - 1)); return; }
    const a = S.rec.anotaciones.find(x => x.id === it.dataset.id); if (!a) return;
    if (op?.dataset.op === 'editar') editar(a);
    else if (op?.dataset.op === 'duplicar') duplicar(a);
    else if (op?.dataset.op === 'borrar') borrar(a);
    else { v.pause(); irA(Math.max(0, a.start - 1)); }
  });
  $('#lista').addEventListener('dblclick', e => {
    const it = e.target.closest('.item'); if (!it || it.dataset.pend) return;
    const a = S.rec.anotaciones.find(x => x.id === it.dataset.id); if (a) editar(a);
  });
  enlazarForm();

  // datos del vídeo
  $('#fDatos').addEventListener('submit', e => { e.preventDefault(); guardarDatos(); });
  $('#dCancelar').onclick = () => $('#dlgDatos').close();
  $('#dlgDatos').addEventListener('cancel', e => { if (datosNuevo) { e.preventDefault(); guardarDatos(); } });
  $('#dFormato').addEventListener('click', e => { const b = e.target.closest('button'); if (b) $$('#dFormato button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#dVersion').addEventListener('change', () => { versionTocada = true; });
  $('#dCliente').addEventListener('change', sugerirVersion);
  $('#dNombre').addEventListener('change', sugerirVersion);
  $('#dEditarClientes').onclick = () => { $('#dClientesTxt').value = S.clientes.join('\n'); $('#dClientesEdit').hidden = !$('#dClientesEdit').hidden; };
  $('#dClientesOk').onclick = () => {
    const l = [...new Set($('#dClientesTxt').value.split('\n').map(x => x.trim()).filter(Boolean))];
    if (!l.length) return aviso('La lista no puede quedar vacía', 'error');
    const sel = $('#dCliente').value;
    S.clientes = l; db.guardarAjuste('clientes', l);
    pintarSelectClientes(l.includes(sel) ? sel : l[0]);
    $('#dClientesEdit').hidden = true; aviso('Lista de clientes guardada', 'ok');
  };

  // cambios generales
  const gen = $('#generales');
  gen.addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    const val = genVal(b.dataset.g), o = b.dataset.o;
    val.sel = val.sel.includes(o) ? val.sel.filter(x => x !== o) : [...val.sel, o];
    b.classList.toggle('on'); marcarGen(b.dataset.g);
  });
  gen.addEventListener('change', e => { const id = e.target.dataset.gsel; if (id) { genVal(id).sel = e.target.value ? [e.target.value] : []; marcarGen(id); } });
  gen.addEventListener('input', e => { const id = e.target.dataset.gt; if (id) { genVal(id).texto = e.target.value; marcarGen(id); } });

  // librerías
  $('#libTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { libTab = b.dataset.t; pintarLib(); } });
  $('#libLista').addEventListener('input', e => {
    const fila = e.target.closest('.lib-fila'); if (!fila?.dataset.i) return;
    S.libs[libTab][+fila.dataset.i][e.target.dataset.k] = e.target.value; guardarLibs();
  });
  $('#libLista').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const it = S.libs[libTab][+b.closest('.lib-fila').dataset.i];
    it.activo = it.activo === false; guardarLibs(); pintarLib();
  });
  $('#libAnadir').onclick = () => {
    (S.libs[libTab] ||= []).push({ id: uid(), codigo: '', nombre: '', descripcion: '', activo: true });
    guardarLibs(); pintarLib();
    const filas = $$('#libLista .lib-fila'); filas[filas.length - 1]?.querySelector('[data-k="nombre"]').focus();
  };
  $('#libExportar').onclick = () => {
    const out = { version: (S.libs.version || 1), estilos: S.libs.estilos.filter(x => x.nombre), efectos: S.libs.efectos.filter(x => x.nombre) };
    descargar(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), 'librerias.json');
  };
  $('#libImportar').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.estilos) || !Array.isArray(d.efectos)) throw new Error();
      S.libs = { version: d.version || 1, estilos: d.estilos, efectos: d.efectos, editadoLocal: true };
      await db.guardarAjuste('librerias', structuredClone(S.libs)); pintarLib(); aviso('Librerías importadas', 'ok');
    } catch { aviso('Ese archivo no es una exportación de librerías', 'error'); }
  });
  $('#libRestaurar').onclick = async () => {
    if (!S.libsProyecto) return aviso('No se ha podido leer el archivo de librerías del proyecto', 'error');
    if (!confirm('¿Volver a las librerías del proyecto? Se pierden los cambios hechos en este ordenador.')) return;
    S.libs = { ...structuredClone(S.libsProyecto), editadoLocal: false };
    await db.guardarAjuste('librerias', structuredClone(S.libs)); pintarLib(); aviso('Librerías del proyecto recuperadas', 'ok');
  };

  // exportar
  $('#expCopiar').onclick = async () => {
    const t = $('#expTexto').value;
    try { await navigator.clipboard.writeText(t); }
    catch { $('#expTexto').select(); document.execCommand('copy'); }
    aviso('Copiado. Ya puedes pegárselo al editor.', 'ok');
  };
  $('#expMd').onclick = () => descargar(new Blob([$('#expTexto').value], { type: 'text/markdown;charset=utf-8' }), baseNombre() + '.md');
  $('#expZip').onclick = descargarZip;
  $('#expPedido').onclick = async () => {
    const b = $('#expPedido'); b.disabled = true;
    const ped = S.rec.pedido, n = (S.rec.anotaciones || []).length;
    // 8-dic (Pascual): sin panel de seguimiento ni avisos de más. Un solo aviso en el centro mientras se guarda y,
    // con todo en Drive, se pasa a la sala del pedido en el Editor, que enseña por dónde va el motor.
    const adjs = (S.rec.anotaciones || []).flatMap(a => (a.archivos || []).filter(x => !x.drive).map(x => ({ a, x })));
    $('#dlgExport').close();
    const ct = cartel('Guardando en la carpeta…', adjs.length ? `Subiendo ${adjs.length} archivo(s) para insertar` : `${n} corrección(es) de «${S.rec.nombre}»`);
    try {
      if (adjs.length) {
        const orden = [...S.rec.anotaciones].sort((p, q) => p.start - q.start);
        for (const [j, { a, x }] of adjs.entries()) {
          const b = await db.get('adjuntos', x.id);
          if (!b?.blob) throw new Error(`«${x.nombre}» no está en este ordenador (se añadió en otro). Ábrelo allí para enviarlo, o quítalo y vuelve a añadirlo.`);
          const i = orden.indexOf(a), k = a.archivos.indexOf(x), nombre = nombreAdjunto(a, i, k, x);
          ct.detalle(`Subiendo archivo ${j + 1} de ${adjs.length}: ${x.nombre}`);
          const ra = await fetch(`/editor/api/correcciones/archivo?salidaId=${encodeURIComponent(ped.salidaId)}&nombre=${encodeURIComponent(nombre)}`, { method: 'POST', headers: { 'Content-Type': b.blob.type || 'application/octet-stream' }, body: b.blob });
          const da = await ra.json().catch(() => ({}));
          if (!ra.ok) throw new Error(da.error || `No he podido subir «${x.nombre}».`);
          x.drive = { id: da.id, nombre: da.nombre || nombre };
        }
        guardar();
        $('#expTexto').value = generarMd();
        ct.detalle(`${n} corrección(es) de «${S.rec.nombre}»`);
      }
      const r = await fetch('/editor/api/correcciones', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salidaId: ped.salidaId, pedido: ped.nombre, nombre: baseNombre(), md: $('#expTexto').value, json: datosJson() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'No se han podido guardar en Drive.');
      if (d.cancelado) { ct.cerrar(); aviso('Guardadas, pero el pedido está cancelado: el motor no las aplicará. Para retomarlo, «Duplicar pedido» en el Editor.', 'error', 9000); return; }
      ct.listo('Guardado. Abriendo el pedido en el Editor…', 5000);
      await guardarYa();
      location.href = `/editor/#pedido/${encodeURIComponent(ped.salidaId)}`;
    } catch (e) { ct.cerrar(); aviso(e.message + ' · No ha llegado: vuelve a pulsar «Guardar en la carpeta del pedido» (lo ya subido no se repite).', 'error', 9000); } finally { b.disabled = false; }
  };
  // Aprobar (8-dic, Pascual): el vídeo de un pedido se da por bueno; el servidor copia esa versión a Drive, en
  // «12 Definitivos/<cliente>/», y se pasa a la sala del pedido en el Editor (como al guardar correcciones).
  $('#bAprobar').onclick = async () => {
    const r = S.rec, ped = r?.pedido; if (!ped) return;
    const v = String(r.version || '').match(/\d+/)?.[0];
    if (!v) return aviso('No sé qué versión es este vídeo: revisa los datos del vídeo (chip de la versión).', 'error', 7000);
    const n = (r.anotaciones || []).length;
    if (!confirm(`¿Aprobar la versión ${v} de «${r.nombre}»?\n\nSe guarda una copia del vídeo en Drive, en «Definitivos / ${r.cliente}».` + (n ? `\n\nOjo: tienes ${n} corrección(es) marcada(s) que no se envían al aprobar.` : ''))) return;
    const b = $('#bAprobar'); b.disabled = true;
    const ct = cartel('Guardando en Definitivos…', `Versión ${v} de «${r.nombre}»`);
    try {
      const res = await fetch('/editor/api/aprobar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ salidaId: ped.salidaId, version: v }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'No se ha podido aprobar.');
      ct.listo('Aprobada. Abriendo el pedido en el Editor…', 5000);
      await guardarYa();
      location.href = `/editor/#pedido/${encodeURIComponent(ped.salidaId)}`;
    } catch (e) { ct.cerrar(); aviso(e.message, 'error', 9000); } finally { b.disabled = false; }
  };
  $('#expJson').onclick = () => descargar(new Blob([JSON.stringify(datosJson(), null, 2)], { type: 'application/json' }), baseNombre() + '.json');

  // revisión de la versión anterior
  $('#revLista').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    const it = S.rec.revision.items[+b.closest('.rev').dataset.i];
    it.estado = it.estado === b.dataset.e ? null : b.dataset.e;
    guardar(); pintarRevision(); pintarLista();
  });

  $$('dialog [data-cerrar]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#dlgLib').addEventListener('close', () => { if (S.rec) { pintarCabecera(); } });
  $('#dlgGenerales').addEventListener('close', () => guardarYa());

  // atajos de teclado
  window.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    const t = e.target, tag = t.tagName;
    const escribiendo = tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable || (tag === 'INPUT' && !['button', 'checkbox', 'radio', 'file'].includes(t.type));
    if (escribiendo || !S.rec || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === ' ') { e.preventDefault(); playPause(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); saltar(e.shiftKey ? -5 : -1); }
    else if (k === 'ArrowRight') { e.preventDefault(); saltar(e.shiftKey ? 5 : 1); }
    else if (k === ',' || k === '<') { e.preventDefault(); fotograma(-1); }
    else if (k === '.' || k === '>') { e.preventDefault(); fotograma(1); }
    else if (k === 'm' || k === 'M') { e.preventDefault(); marcar(); }
    else if (k === 's' || k === 'S') { e.preventDefault(); marcar('subtitulo'); }
    else if (k === 'Enter' && S.draft) { e.preventDefault(); guardarDraft(); }
    else if (k === 'Escape' && S.draft) { e.preventDefault(); cerrarForm(); }
  }, true);
}
