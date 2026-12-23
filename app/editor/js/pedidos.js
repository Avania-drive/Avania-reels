// Panel de pedidos y detalle con la sala de edición. El estado de cada pedido lo escribe el motor en estado.json.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { pintarSala, confeti } from './sala.js';
import { seguimiento, ocupado } from '/js/seguimiento.js';
import { S, $, $$, esc, aviso, fallo, medio, carpeta, equipos, equipo, nombreMotor, cache } from './estado.js';
import { ir, avisoSinDrive } from './main.js';
import { duplicar, pedidoMD } from './pedido.js';

const INDICE = 'pedidos.json';   // en la raíz: lista de pedidos enviados desde la web
const SIN_RESPUESTA_MS = 5 * 60e3;
let temporizador = null;

// ── Eliminar pedidos para siempre (5-dic en la sala; 23-dic también desde el Archivo, uno a uno o todos los que se ven).
// Inventario primero (qué hay en Drive y en el servidor) y nada se borra sin confirmar.
async function inventarioDe(p) {
  const vacio = () => ({ archivos: 0, carpetas: 0, bytes: 0, papelera: 0, lista: [] });
  // pedido.json de la salida: dónde están los brutos y la carpeta del pedido
  const pj = await D.hijo(p.salidaId, 'pedido.json').catch(() => null);
  const pedido = pj ? await D.leerJSON(pj.id).catch(() => ({})) : {};
  if (pedido.id && pedido.id !== p.id) throw new Error('La carpeta de salida no es de este pedido. No borro nada; avísame y lo miro.');
  const carpetas = [];
  // Solo se borra una carpeta si es de verdad la de este pedido (salida: su pedido.json; pedido y brutos: se llaman como el pedido)
  const sal = await D.info(p.salidaId).catch(() => null);
  // Tutorial (R11): su carpeta lo lleva todo (brutos, capturas y salida); solo si se llama como se creó
  const tut = pedido.tutorial?.carpetaId && await D.info(pedido.tutorial.carpetaId).catch(() => null);
  const enTut = tut && !tut.trashed && tut.name === pedido.tutorial.carpetaNombre;
  if (enTut) carpetas.push({ id: tut.id, que: 'Carpeta del tutorial', nombre: tut.name, detalle: 'brutos, capturas y recursos, y la salida (estado, muestras, versiones finales y correcciones)', ...(await D.arbol(tut.id)) });
  if (sal && !sal.trashed && !(enTut && sal.parents?.includes(tut.id))) carpetas.push({ id: sal.id, que: 'Carpeta de salida en Drive', nombre: sal.name, detalle: 'estado, muestras, intermedias, versiones finales y correcciones', ...(await D.arbol(sal.id)) });
  for (const [id, que, detalle] of [[pedido.rutas?.pedidoCarpetaId || p.pedidoCarpetaId, 'Carpeta del pedido', 'pedido.json y pedido.md'], [pedido.rutas?.brutosCarpetaId, 'Brutos subidos', 'los vídeos originales que subiste para este pedido']]) {
    if (!id || carpetas.some(c => c.id === id)) continue;
    const f = await D.info(id).catch(() => null);
    if (f && f.name === p.id) carpetas.push({ id, que, nombre: f.name, detalle, ...(await D.arbol(id)) });
  }
  // Avisos del pedido en «avisos» de Drive
  let avisos = [];
  try { const av = await D.hijo(await carpeta('pedidos'), 'avisos', true); if (av) avisos = (await D.listarConPapelera(av.id)).filter(f => f.name === p.id + '.json' || f.name.startsWith(p.id + ' ')); } catch { }
  const r = await fetch(`/editor/api/eliminar?pedido=${encodeURIComponent(p.id)}&carpetaSalida=${encodeURIComponent(p.salidaId)}`, { cache: 'no-store' });
  const srv = r.ok ? await r.json() : null;
  if (!srv) throw new Error('No he podido preguntar al servidor qué guarda de este pedido. Vuelve a intentarlo.');
  return { carpetas, avisos, srv, vacio };
}
const gbDe = n => n >= 1e9 ? (n / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' GB' : (n < 1e6 ? 'menos de 1 MB' : Math.round(n / 1e6).toLocaleString('es-ES') + ' MB');
async function eliminarDe(p, { carpetas, avisos, srv }) {
  // 0) Si no estaba cancelado: se cancela (el motor deja de trabajar en él)
  if (!srv.cancelado) {
    const rc = await fetch('/editor/api/cancelar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId }) });
    if (!rc.ok) throw new Error('No he podido cancelarlo antes de borrar. No he tocado nada; vuelve a intentarlo.');
    await new Promise(r => setTimeout(r, 1500));   // que el motor suelte el pedido
  }
  // 1) Servidor: colas, destino, cancelado, revisiones del Revisor y aviso «eliminar» a cada motor
  const r = await fetch('/editor/api/eliminar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'El servidor no ha podido borrar su parte. No he tocado Drive.');
  // 2) Drive, para siempre: primero lo que ya estaba en la papelera dentro de cada carpeta, luego las carpetas y los avisos
  const fallos = [];
  for (const c of carpetas) {
    for (const f of c.lista.filter(x => x.trashed)) await D.borrarParaSiempre(f.id).catch(() => {});
    for (const f of await D.listarConPapelera(c.id).catch(() => [])) if (f.trashed) await D.borrarParaSiempre(f.id).catch(() => {});
    await D.borrarParaSiempre(c.id).catch(() => fallos.push(c.que));
  }
  for (const f of avisos) await D.borrarParaSiempre(f.id).catch(() => {});
  // 3) Este navegador
  try {
    const brutos = carpetas.find(c => c.que === 'Brutos subidos')?.id;
    for (const k of Object.keys(localStorage)) if (brutos && k.startsWith(`editor-subida:${brutos}:`)) localStorage.removeItem(k);
    const vistos = JSON.parse(localStorage.getItem('editor-celebrados') || '[]');
    localStorage.setItem('editor-celebrados', JSON.stringify(vistos.filter(k => !k.startsWith(p.id + ':'))));
    const ult = JSON.parse(localStorage.getItem('editor-ultimo-pedido') || 'null');
    if (ult?.id === p.id) localStorage.removeItem('editor-ultimo-pedido');
  } catch { }
  delete S.estados[p.id];
  return fallos;
}

let indiceId = null;
async function leerIndice() {
  if (!S.raiz) return [];
  // Con el id de la última vez, una sola consulta a Drive (antes: buscarlo y luego leerlo)
  const c = cache.leer(), conocido = indiceId || (c.raiz === S.raiz ? c.indiceId : null);
  let d = null;
  if (conocido) { try { d = await D.leerJSON(conocido); indiceId = conocido; } catch { d = null; } }
  if (!d) {
    const f = await D.hijo(S.raiz, INDICE);
    if (!f) return [];
    indiceId = f.id;
    try { d = await D.leerJSON(f.id); } catch { return []; }
  }
  const l = Array.isArray(d.pedidos) ? d.pedidos : [];
  cache.poner({ indice: l, indiceId });
  return l;
}
async function guardarIndice(l) {
  const f = await D.guardarArchivo(S.raiz, INDICE, { version: 1, pedidos: l }, 'application/json', indiceId || undefined);
  indiceId = f.id; S.pedidos = l; cache.poner({ indice: l, indiceId });
}
// Estado recién creado (pedido nuevo): el tablero lo pinta en su columna sin esperar a leer Drive
export function apuntarEstado(id, est) { S.estados[id] = { ...est }; }
// Cambio de estilo (9-dic): el tablero y la sala enseñan el estilo nuevo
export async function ponerEstiloEnIndice(id, estilo) {
  const l = await leerIndice(), x = l.find(y => y.id === id); if (!x || x.estilo === estilo) return;
  x.estilo = estilo; await guardarIndice(l);
}
export async function anotarPedido(p) {
  const l = (await leerIndice()).filter(x => x.id !== p.id); l.unshift(p);
  await guardarIndice(l);
}
// Resumen del estado (lo que necesita el tablero) para la caché del navegador; la sala lee el estado entero
const resumen = e => e && { estado: e.estado, esperaAprobacion: e.esperaAprobacion ? { tipo: e.esperaAprobacion.tipo } : null, error: e.error ? { texto: e.error.texto || '' } : null,
  actualizado: e.actualizado, versiones: (e.versiones || []).map(v => ({ v: v.v })), automatico: !!e.automatico, _mod: e._mod, _fid: e._fid, _resumen: true };
function guardarEstadosEnCache() {
  const r = {}; for (const p of S.pedidos) if (S.estados[p.id] && !p.archivado) r[p.id] = S.estados[p.id]._resumen ? S.estados[p.id] : resumen(S.estados[p.id]);
  cache.poner({ estados: r });
}
// Lee de una vez los estado.json de todos los pedidos (una consulta a Drive por cada 40)
async function leerEstados(pedidos, { resumido = false } = {}) {
  const porCarpeta = new Map(pedidos.map(p => [p.salidaId, p]));
  const ids = [...porCarpeta.keys()];
  for (let i = 0; i < ids.length; i += 40) {
    const trozo = ids.slice(i, i + 40);
    const fs = await D.buscarVarios(`name='estado.json' and (${trozo.map(id => `'${id}' in parents`).join(' or ')})`);
    await Promise.all(fs.map(async f => {
      const p = porCarpeta.get((f.parents || []).find(x => porCarpeta.has(x))); if (!p) return;
      const prev = S.estados[p.id];
      if (prev && prev._mod === f.modifiedTime && (resumido || !prev._resumen)) return;   // sin cambios desde la última lectura
      try { S.estados[p.id] = { ...(await D.leerJSON(f.id)), _mod: f.modifiedTime, _fid: f.id }; } catch { }
    }));
  }
}
export const enMarcha = e => !!e && !e.esperaAprobacion && !e.error && !/lista/i.test(e.estado || '') && !!e.estado && e.estado !== 'Pendiente' && e.estado !== 'En espera';
const tarda = (p, e) => e && e.estado === 'Pendiente' && Date.now() - new Date(e.actualizado || p.enviado).getTime() > SIN_RESPUESTA_MS && !(equipo(motorPedido(p)) && !equipo(motorPedido(p)).conectado);   // Mac apagado: espera, no es un fallo
const claseEstado = e => !e ? '' : e.estado === 'Cancelado' ? 'cancelado' : e.error ? 'error' : e.esperaAprobacion ? 'espera' : /lista/.test(e.estado) ? 'listo' : e.estado === 'Pendiente' ? 'pendiente' : e.estado === 'En espera' ? 'en-espera' : 'va';
// Dónde se edita un pedido (lo decide el servidor: destinos.json)
export const motorPedido = p => { const d = S.servidor?.destinos || {}, m = d[p.id] || d['s:' + p.salidaId]; return equipo(m) ? m : 'servidor'; };
const hace = iso => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : new Date(iso).toLocaleDateString('es-ES'); };

// ───────── Tablero de pedidos (7-dic, Pascual: «se nos van a ir acumulando»): columnas por estado y archivo por cliente ─────────
const COLUMNAS = [
  { k: 'enviado', t: 'Enviados', d: 'En cola o en espera. Con el interruptor encendido, el motor los coge por orden' },
  { k: 'edicion', t: 'En edición', d: 'El motor está trabajando' },
  { k: 'tutoca', t: 'Te toca', d: 'Esperan tu aprobación' },
  { k: 'terminado', t: 'Terminados', d: 'Versión lista o cancelados. Selecciónalos para archivarlos' },
];
const enEspera = l => l.filter(p => S.estados[p.id]?.estado === 'En espera');
const columnaDe = e => !e || !e.estado || e.estado === 'Pendiente' || e.estado === 'En espera' ? 'enviado' : e.esperaAprobacion ? 'tutoca' : (/lista/i.test(e.estado) || e.estado === 'Cancelado') ? 'terminado' : 'edicion';
let modoLista = 'tablero';   // tablero · archivo (se recuerda mientras no se recarga)
let filtroArchivo = { texto: '', cliente: '' };
const abiertos = new Set((() => { try { return JSON.parse(localStorage.getItem('editor-archivo-abiertos') || '[]'); } catch { return []; } })());
const guardarAbiertos = () => { try { localStorage.setItem('editor-archivo-abiertos', JSON.stringify([...abiertos])); } catch { } };

// Interruptor «Procesar» (7-dic, Pascual: «cuando le demos al interruptor, que empiece a trabajar y pase a edición»)
const interruptor = (p, e) => { const on = e.estado !== 'En espera';
  return `<label class="interruptor${on ? ' on' : ''}" title="${on ? 'En cola: el motor lo coge en cuanto acabe lo anterior. Apágalo para dejarlo en espera.' : 'En espera: enciéndelo para que el motor empiece.'}">
    <input type="checkbox" role="switch" data-proc="${esc(p.id)}" ${on ? 'checked' : ''} aria-label="Procesar «${esc(p.nombre)}»"><span class="iz-pista" aria-hidden="true"><i></i></span><span class="iz-txt">${on ? 'Procesar: sí' : 'Procesar: no'}</span></label>`; };

// Encender (a la cola del motor) o apagar (fuera de la cola, a «En espera») un pedido que aún no ha empezado
export async function procesarPedido(p, si) {
  const ef = await D.hijo(p.salidaId, 'estado.json'); if (!ef) throw new Error('No encuentro el estado del pedido en Drive.');
  const e = await D.leerJSON(ef.id), ahora = new Date().toISOString();
  if (si) {
    if (e.estado !== 'En espera') { S.estados[p.id] = { ...e, _fid: ef.id }; return { ya: true, e }; }
    Object.assign(e, { estado: 'Pendiente', actualizado: ahora });
    await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef.id);
    const r = await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'pedido', pedido: p.id, carpetaSalida: p.salidaId }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { e.estado = 'En espera'; await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef.id).catch(() => {}); throw new Error(d.error || 'No he podido avisar al motor.'); }
    S.estados[p.id] = { ...e, _fid: ef.id }; return { e, aviso: d.aviso };
  }
  if (e.estado === 'En espera') { S.estados[p.id] = { ...e, _fid: ef.id }; return { ya: true, e }; }
  if (e.estado !== 'Pendiente') { S.estados[p.id] = { ...e, _fid: ef.id }; throw new Error('Ya ha empezado: para pararlo, abre el pedido y «Cancelar pedido».'); }
  const r = await fetch('/editor/api/retirar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('No he podido sacarlo de la cola.');
  if (!d.quitados) throw new Error(d.recibido ? `${nombreMotor(motorPedido(p))} ya lo ha recibido y va a empezar: para pararlo, «Cancelar pedido».` : 'El motor ya lo ha cogido: para pararlo, abre el pedido y «Cancelar pedido».');
  Object.assign(e, { estado: 'En espera', actualizado: ahora });
  await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef.id);
  S.estados[p.id] = { ...e, _fid: ef.id }; return { e };
}

function tarjeta(p, { sel = false, archivo = false } = {}) {
  const e = archivo ? (p.final || null) : S.estados[p.id], t = !archivo && tarda(p, e);
  const nv = (e?.versiones || []).length;
  return `<div class="ped-w${sel ? ' con-sel' : ''}">
    ${sel ? `<label class="ped-sel" title="Seleccionar para archivar"><input type="checkbox" data-sel="${esc(p.id)}" aria-label="Seleccionar «${esc(p.nombre)}»"></label>` : ''}
    <button type="button" class="ped col ${t ? 'tarda' : claseEstado(e)}" data-id="${esc(p.id)}">
      <span class="pe-est">${esc(e?.estado || (archivo ? 'Archivado' : 'Leyendo…'))}</span>
      <b>${esc(p.nombre)}</b><span class="muted">${esc(p.cliente)} · ${esc(p.estilo || '')}${nv ? ` · ${nv} ${nv > 1 ? "versiones" : "versión"}` : ""}</span>
      <span class="muted peq">${archivo ? `Archivado ${hace(p.archivado)}` : `Enviado ${hace(p.enviado)}${e?.actualizado && e.actualizado !== p.enviado ? ` · última noticia ${hace(e.actualizado)}` : ''}`}${!archivo && equipo(motorPedido(p)) ? ` · <span class="pe-motor">${esc(equipo(motorPedido(p)).nombre)}</span>` : ''}</span>
      ${t ? '<span class="pe-aviso">El motor no responde: avísame y lo miro (el servidor debería contestar en menos de un minuto).</span>' : ''}
      ${!archivo && e?.esperaAprobacion ? `<span class="pe-aviso tu">${e.esperaAprobacion.tipo === 'revision' ? 'Te toca: revisión actualizada, pulsa Generar' : `Te toca: aprueba ${e.esperaAprobacion.tipo === 'muestra' ? 'la muestra' : 'el corte'}`}</span>` : ''}
      ${!archivo && e?.error && e.estado !== 'Cancelado' ? `<span class="pe-aviso">${esc(e.error.texto || 'Ha fallado algo')}</span>` : ''}
    </button>
    ${!archivo && e && columnaDe(e) === 'enviado' ? interruptor(p, e) : ''}
    ${archivo ? `<span class="ped-arch-acc"><button type="button" class="btn ghost peq ped-desarch" data-desarch="${esc(p.id)}">Sacar del archivo</button><button type="button" class="btn ghost peq peligro" data-elim="${esc(p.id)}" title="Eliminar para siempre este pedido y todo lo suyo en Drive">Eliminar</button></span>` : ''}
  </div>`;
}

export async function vistaPedidos(caja) {
  caja.innerHTML = `<div class="ed-cab"><h1>Pedidos</h1><p class="muted">El estado de cada pedido lo escribe el motor; esta pantalla lo lee de Drive cada 20 segundos.</p>
    <div class="fila"><button type="button" class="btn" id="pNuevo">Nuevo pedido</button>
      <span class="seg-modo" role="tablist" aria-label="Vista"><button type="button" role="tab" data-modo="tablero">Tablero</button><button type="button" role="tab" data-modo="archivo">Archivo <span id="nArch"></span></button></span>
      <span class="muted peq" id="pRefresco"></span></div></div>
    <div id="pLista"><div class="empty">Cargando…</div></div>`;
  $('#pNuevo').onclick = () => ir('nuevo');
  if (avisoSinDrive(caja, 'ver los pedidos')) { $('#pLista').innerHTML = ''; return; }
  $$('.seg-modo [data-modo]', caja).forEach(b => b.onclick = () => { modoLista = b.dataset.modo; pintarLista(); });
  const seleccion = new Set();

  function pintarLista() {
    const l = $('#pLista'); if (!l) return;
    $$('.seg-modo [data-modo]').forEach(b => { const on = b.dataset.modo === modoLista; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    const archivados = S.pedidos.filter(p => p.archivado), activos = S.pedidos.filter(p => !p.archivado);
    $('#nArch').textContent = archivados.length ? `(${archivados.length})` : '';
    if (modoLista === 'archivo') return pintarArchivo(l, archivados);
    if (!activos.length) { l.innerHTML = `<div class="empty"><b>${archivados.length ? 'No hay pedidos activos' : 'Aún no hay pedidos'}</b>Pulsa «Nuevo pedido» para empezar.</div>`; return; }
    const por = Object.fromEntries(COLUMNAS.map(c => [c.k, []]));
    for (const p of activos) por[columnaDe(S.estados[p.id])].push(p);
    for (const k of [...seleccion]) if (!por.terminado.some(p => p.id === k)) seleccion.delete(k);
    l.innerHTML = `<div class="tablero">${COLUMNAS.map(c => `<section class="tb-col tb-${c.k}" aria-label="${esc(c.t)}">
      <header class="tb-cab"><h2>${esc(c.t)} <span class="tb-n">${por[c.k].length}</span></h2><p class="muted peq">${esc(c.d)}</p>
        ${c.k === 'enviado' && enEspera(por.enviado).length ? `<div class="tb-acc"><button type="button" class="btn peq" id="bProcTodos">▶ Procesar todos (${enEspera(por.enviado).length})</button></div>` : ''}
        ${c.k === 'terminado' && por.terminado.length ? `<div class="tb-acc"><label class="peq"><input type="checkbox" id="selTodos"> Todos</label><button type="button" class="btn peq" id="bArchivar" disabled>Archivar</button></div>` : ''}</header>
      <div class="tb-lista">${por[c.k].map(p => tarjeta(p, { sel: c.k === 'terminado' })).join('') || '<p class="tb-vacio muted peq">Nada por aquí</p>'}</div>
    </section>`).join('')}</div>`;
    enlazarTarjetas(l);
    // Interruptores «Procesar» y «Procesar todos»
    $$('[data-proc]', l).forEach(x => x.onchange = async () => {
      const p = S.pedidos.find(y => y.id === x.dataset.proc), si = x.checked, lab = x.closest('.interruptor'); if (!p) return;
      x.disabled = true; lab.classList.add('ocupado'); lab.querySelector('.iz-txt').textContent = si ? 'Poniéndolo en cola…' : 'Sacándolo de la cola…';
      try {
        const r = await procesarPedido(p, si);
        if (si && !r.ya) seguimiento({ titulo: `Procesar «${p.nombre}»`, pasos: ['Encender el pedido'], enlace: { url: `/editor/#pedido/${p.id}`, texto: 'Ver el pedido' } }).paso(0, 'ok').seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: r.aviso, tipo: 'pedido' });
        else aviso(si ? 'Ya estaba en cola.' : `«${p.nombre}» se queda en espera.`, 'ok');
      } catch (er) { fallo(er); }
      guardarEstadosEnCache(); pintarLista();
    });
    if ($('#bProcTodos')) $('#bProcTodos').onclick = ev => ocupado(ev.currentTarget, 'Poniéndolos en cola…', async () => {
      const l2 = enEspera(S.pedidos.filter(p => !p.archivado && columnaDe(S.estados[p.id]) === 'enviado'));
      if (!l2.length) return;
      const sg = seguimiento({ titulo: `Procesar ${l2.length} pedido${l2.length === 1 ? '' : 's'}`, pasos: l2.map(p => `«${p.nombre}»`) });
      let bien = 0;
      for (const [i, p] of l2.entries()) {
        sg.paso(i, 'va');
        try { await procesarPedido(p, true); bien++; sg.paso(i, 'ok', 'en cola'); } catch (er) { sg.paso(i, 'mal', er.message); }
      }
      guardarEstadosEnCache(); pintarLista();
      sg.terminar(bien === l2.length ? 'ok' : 'mal', `${bien} de ${l2.length} en cola. El motor los hace uno detrás de otro y pasan a «En edición».`);
    });
    const bA = $('#bArchivar'), todos = $('#selTodos');
    const marcar = () => { if (!bA) return; bA.disabled = !seleccion.size; bA.textContent = seleccion.size ? `Archivar (${seleccion.size})` : 'Archivar'; if (todos) todos.checked = seleccion.size && seleccion.size === por.terminado.length; };
    $$('[data-sel]', l).forEach(x => { x.checked = seleccion.has(x.dataset.sel); x.onchange = () => { x.checked ? seleccion.add(x.dataset.sel) : seleccion.delete(x.dataset.sel); marcar(); }; });
    if (todos) todos.onchange = () => { seleccion.clear(); if (todos.checked) por.terminado.forEach(p => seleccion.add(p.id)); $$('[data-sel]', l).forEach(x => { x.checked = seleccion.has(x.dataset.sel); }); marcar(); };
    if (bA) bA.onclick = ev => ocupado(ev.currentTarget, 'Archivando…', async () => {
      const ids = [...seleccion];
      try { await archivar(ids, true); seleccion.clear(); aviso(`${ids.length === 1 ? 'Pedido archivado' : ids.length + ' pedidos archivados'}. Están en «Archivo», por cliente.`, 'ok'); pintarLista(); }
      catch (e) { fallo(e); }
    });
    marcar();
  }

  function pintarArchivo(l, archivados) {
    const clientes = [...new Set(archivados.map(p => p.cliente || 'Sin cliente'))].sort((a, b) => a.localeCompare(b, 'es'));
    if (filtroArchivo.cliente && !clientes.includes(filtroArchivo.cliente)) filtroArchivo.cliente = '';
    const txt = filtroArchivo.texto.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const vale = p => (!filtroArchivo.cliente || (p.cliente || 'Sin cliente') === filtroArchivo.cliente) && (!txt || norm(`${p.nombre} ${p.cliente} ${p.estilo} ${p.id}`).includes(txt));
    const lista = archivados.filter(vale);
    // Plegable por cliente (7-dic, Pascual: «que no esté tan largo»): cerrados de entrada; abiertos al buscar, al elegir un
    // cliente o si solo hay uno; los que se abren a mano se recuerdan en este navegador
    const visibles = clientes.filter(c => lista.some(p => (p.cliente || 'Sin cliente') === c));
    const buscando = !!txt || !!filtroArchivo.cliente || visibles.length === 1;
    const abierto = c => buscando || abiertos.has(c);
    l.innerHTML = `<div class="archivo">
      <div class="ar-filtros"><input type="search" id="arBuscar" placeholder="Buscar por nombre, cliente o estilo…" value="${esc(filtroArchivo.texto)}" aria-label="Buscar en el archivo">
        <span class="chips" id="arClientes"><button type="button" data-cli="" class="${filtroArchivo.cliente ? '' : 'on'}">Todos <span class="tb-n">${archivados.length}</span></button>${clientes.map(c => `<button type="button" data-cli="${esc(c)}" class="${filtroArchivo.cliente === c ? 'on' : ''}">${esc(c)} <span class="tb-n">${archivados.filter(p => (p.cliente || 'Sin cliente') === c).length}</span></button>`).join('')}</span></div>
      ${!archivados.length ? '<div class="empty"><b>El archivo está vacío</b>En el tablero, selecciona pedidos de «Terminados» y pulsa «Archivar».</div>'
        : !lista.length ? '<div class="empty"><b>Nada coincide</b>Prueba con otra búsqueda o con «Todos».</div>'
        : `<div class="ar-plegar"><button type="button" class="btn ghost peq" data-plegar="1">Abrir todos</button><button type="button" class="btn ghost peq" data-plegar="0">Cerrar todos</button><button type="button" class="btn ghost peq peligro" id="arElimTodos" title="Eliminar para siempre todos los pedidos que se ven ahora en el archivo">Eliminar ${lista.length === 1 ? 'este pedido' : `los ${lista.length}${lista.length < archivados.length ? ' que se ven' : ''}`}</button></div>`
          + visibles.map(c => { const de = lista.filter(p => (p.cliente || 'Sin cliente') === c).sort((a, b) => String(b.archivado).localeCompare(String(a.archivado)));
            return `<details class="ar-grupo" data-grupo="${esc(c)}" ${abierto(c) ? 'open' : ''}><summary><span class="ar-flecha" aria-hidden="true"></span><h2>${esc(c)}</h2><span class="tb-n">${de.length}</span><span class="muted peq ar-ult">último archivado ${hace(de[0]?.archivado)}</span></summary>
          <div class="ed-pedidos">${de.map(p => tarjeta(p, { archivo: true })).join('')}</div></details>`; }).join('')}
    </div>`;
    $$('details.ar-grupo', l).forEach(d => d.ontoggle = () => { if (!buscando) { abiertos[d.open ? 'add' : 'delete'](d.dataset.grupo); guardarAbiertos(); } });
    $$('[data-plegar]', l).forEach(x => x.onclick = () => { const si = x.dataset.plegar === '1'; $$('details.ar-grupo', l).forEach(d => { d.open = si; abiertos[si ? 'add' : 'delete'](d.dataset.grupo); }); guardarAbiertos(); });
    const b = $('#arBuscar');
    b.oninput = () => { filtroArchivo.texto = b.value; const pos = b.selectionStart; pintarArchivo(l, archivados); const nb = $('#arBuscar'); nb.focus(); nb.setSelectionRange(pos, pos); };
    $$('#arClientes [data-cli]').forEach(x => x.onclick = () => { filtroArchivo.cliente = x.dataset.cli; pintarArchivo(l, archivados); });
    enlazarTarjetas(l);
    $$('[data-elim]', l).forEach(x => x.onclick = ev => { ev.stopPropagation(); eliminarVarios(archivados.filter(p => p.id === x.dataset.elim)); });
    const be = $('#arElimTodos'); if (be) be.onclick = () => eliminarVarios(lista);
    $$('[data-desarch]', l).forEach(x => x.onclick = ev => ocupado(ev.currentTarget, 'Sacando…', async () => {
      try { await archivar([x.dataset.desarch], false); aviso('Ha vuelto al tablero.', 'ok'); pintarLista(); leerEstados(S.pedidos.filter(p => p.id === x.dataset.desarch), { resumido: true }).then(pintarLista).catch(() => {}); } catch (e) { fallo(e); }
    }));
  }
  // Eliminar desde el Archivo (23-dic): uno o varios, con inventario y confirmación como en la sala
  async function eliminarVarios(peds) {
    if (!peds.length) return;
    const dlg = $('#dlg'), form = $('#dlgForm'), n = peds.length;
    const titulo = n === 1 ? `¿Eliminar «${esc(peds[0].nombre)}» para siempre?` : `¿Eliminar estos ${n} pedidos para siempre?`;
    let parar = false;
    form.innerHTML = `<h2>${titulo}</h2><p class="muted" id="eProg">Mirando qué hay de cada pedido en Drive… 0 de ${n}</p><div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button></div>`;
    dlg.onclose = () => { parar = true; };
    dlg.showModal();
    const invs = [], malos = [];
    for (const [i, p] of peds.entries()) {
      if (parar) return;
      try { invs.push({ p, inv: await inventarioDe(p) }); } catch (er) { malos.push(`${p.nombre}: ${er.message}`); }
      const pr = $('#eProg', form); if (pr) pr.textContent = `Mirando qué hay de cada pedido en Drive… ${i + 1} de ${n}`;
    }
    if (parar) return;
    dlg.onclose = null;
    const bytes = invs.reduce((a, x) => a + x.inv.carpetas.reduce((b, c) => b + c.bytes, 0), 0);
    const archivos = invs.reduce((a, x) => a + x.inv.carpetas.reduce((b, c) => b + c.archivos, 0), 0);
    const revs = invs.reduce((a, x) => a + (x.inv.srv.revisiones || 0), 0);
    const sinBase = invs.some(x => x.inv.srv.sinBase);
    form.innerHTML = `
      <h2>${titulo}</h2>
      <p class="muted">Se elimina todo lo que queda de ${n === 1 ? 'este pedido' : 'estos pedidos'}: en Google Drive las carpetas de salida (versiones finales, muestras, correcciones), las del pedido y los brutos subidos${archivos ? ` (${archivos} archivo(s), ${gbDe(bytes)})` : ''}${revs ? `, y ${revs} revisión(es) del Revisor` : ''}. También lo que guarda el servidor y la carpeta de trabajo del motor. <b>No va a la papelera: no se puede recuperar.</b></p>
      <ul class="elim-lista">${invs.map(({ p, inv }) => { const b = inv.carpetas.reduce((a, c) => a + c.bytes, 0); return `<li><b>${esc(p.nombre)}</b><span class="muted"> · ${esc(p.cliente || 'Sin cliente')}${b ? ' · ' + gbDe(b) : ''}</span></li>`; }).join('')}</ul>
      ${malos.length ? `<p class="pe-aviso">No los toco porque no he podido revisarlos: ${malos.map(esc).join(' · ')}</p>` : ''}
      ${sinBase ? '<p class="pe-aviso">Ahora mismo no llego a la base de revisiones: las del Revisor no se pueden quitar. Mejor inténtalo en un rato.</p>' : ''}
      <p class="muted peq">Los vídeos originales que estén en la carpeta Brutos de un Mac <b>no se tocan</b>.</p>
      <label class="elim-ok"><input type="checkbox" id="eSi"> Entiendo que se elimina todo y no se puede deshacer</label>
      <div class="dlg-pie"><button value="no" class="btn ghost">No, dejarlo</button><button type="button" class="btn peligro" id="eBorrar" disabled>${n === 1 ? 'Eliminar para siempre' : `Eliminar los ${invs.length} para siempre`}</button></div>`;
    if (!invs.length) $('#eSi', form).disabled = true;
    $('#eSi', form).onchange = ev => { $('#eBorrar', form).disabled = !ev.target.checked; };
    $('#eBorrar', form).onclick = async () => {
      const bt = $('#eBorrar', form); bt.disabled = true; $('#eSi', form).disabled = true;
      const hechos = [], fallos = [];
      for (const [i, { p, inv }] of invs.entries()) {
        bt.textContent = `Eliminando ${i + 1} de ${invs.length}…`;
        try { const f = await eliminarDe(p, inv); hechos.push(p.id); if (f.length) fallos.push(`${p.nombre} (${f.join(', ')})`); }
        catch (er) { fallos.push(`${p.nombre}: ${er.message}`); }
      }
      try { const l = (await leerIndice()).filter(x => !hechos.includes(x.id)); await guardarIndice(l); }
      catch { S.pedidos = S.pedidos.filter(x => !hechos.includes(x.id)); }
      guardarEstadosEnCache();
      dlg.close();
      aviso(fallos.length ? `${hechos.length} eliminado(s). Con problemas: ${fallos.join(' · ')}. Lo que quede, quítalo a mano desde Drive.`
        : hechos.length === 1 ? 'Pedido eliminado. No queda nada de él.' : `${hechos.length} pedidos eliminados. No queda nada de ellos.`, fallos.length ? 'error' : 'ok', 9000);
      pintarLista();
    };
  }
  function enlazarTarjetas(l) { $$('.ped', l).forEach(b => b.onclick = () => ir('pedido/' + encodeURIComponent(b.dataset.id))); }

  async function archivar(ids, si) {
    const l = await leerIndice(), ahora = new Date().toISOString();
    for (const x of l) if (ids.includes(x.id)) {
      if (si) { x.archivado = ahora; const e = S.estados[x.id]; x.final = e ? { estado: e.estado, versiones: (e.versiones || []).map(v => ({ v: v.v })) } : null; }
      else { delete x.archivado; delete x.final; }
    }
    await guardarIndice(l); guardarEstadosEnCache();
  }

  // Primero lo guardado (al momento) y luego Drive
  const c = cache.leer();
  if (c.raiz === S.raiz) {
    if (!S.pedidos.length && Array.isArray(c.indice)) S.pedidos = c.indice;
    for (const [k, v] of Object.entries(c.estados || {})) if (!S.estados[k]) S.estados[k] = v;
  }
  if (S.pedidos.length) pintarLista();
  let cargando = false;
  async function cargar() {
    if (cargando) return; cargando = true;
    const r = $('#pRefresco'); if (r) r.textContent = 'Actualizando…';
    try {
      // Índice y motor a la vez; el estado solo de los pedidos no archivados (los archivados no se vuelven a leer)
      const viejo = !S.servidorT || Date.now() - S.servidorT > 15e3;
      const [l, sv] = await Promise.all([leerIndice(), viejo ? D.estadoServidor().catch(() => null) : null]);
      S.pedidos = l; if (sv) { S.servidor = sv; S.servidorT = Date.now(); }
      await leerEstados(S.pedidos.filter(p => !p.archivado), { resumido: true });
      guardarEstadosEnCache();
      pintarLista();
      const r2 = $('#pRefresco'); if (r2) r2.textContent = '';
    } catch (e) { fallo(e); const r2 = $('#pRefresco'); if (r2) r2.textContent = ''; }
    finally { cargando = false; }
  }
  await cargar();
  temporizador = setInterval(cargar, 20e3);
  return { salir: () => clearInterval(temporizador) };
}

// ───────── Detalle: sala de edición ─────────
export async function vistaDetalle(caja, id) {
  if (avisoSinDrive(caja, 'ver el pedido')) return;
  if (!S.pedidos.length) { const c = cache.leer(); S.pedidos = c.raiz === S.raiz && Array.isArray(c.indice) ? c.indice : []; }
  // id del pedido o, desde el Revisor (8-dic), su carpeta de salida
  const es = x => x.id === id || x.salidaId === id;
  if (!S.pedidos.some(es)) S.pedidos = await leerIndice();
  const p = S.pedidos.find(es);
  if (!p) { caja.innerHTML = '<div class="empty"><b>No encuentro ese pedido</b><a href="#pedidos">Volver a pedidos</a></div>'; return; }
  let celebrado = false, ultimaEspera = null, reloj = null;
  caja.innerHTML = `
    <div class="ed-cab sala-cab"><a href="#pedidos" class="volver">‹ Pedidos</a>
      <div class="sala-tit"><h1 id="tNombre">${esc(p.nombre)}</h1><button type="button" class="btn ghost peq" id="bNombre" title="Cambiar el nombre del pedido">✎ Cambiar nombre</button></div><p class="muted">${esc(p.cliente)} · ${esc(p.estilo || '')} · enviado ${new Date(p.enviado).toLocaleString('es-ES')}</p>
      <p class="sala-motor" id="tMotor"></p>
      <div class="sala-tiempos"><span>Tiempo: <b id="tTrans">—</b></span><span>Falta (estimado): <b id="tFalta">—</b></span><span class="pe-est" id="tEstado">—</span><span class="muted peq" id="tRetraso"></span></div>
      <div class="fila"><button type="button" class="btn ghost" id="bEstiloAtras" hidden title="Deshace el último cambio de estilo: lo prepara para que lo rehagas">↶ Volver al estilo anterior</button><button type="button" class="btn ghost" id="bEstilo" hidden title="Cambia estilo, tipografías, colores, iconos, música o LUT: el motor conserva el corte y rehace solo eso">Cambiar estilo</button><button type="button" class="btn ghost" id="bDup">Duplicar pedido</button><button type="button" class="btn" id="bProc" hidden>▶ Procesar ahora</button><button type="button" class="btn ghost" id="bReint" hidden>Reintentar</button><label class="sel-motor" id="lMotor" hidden>Editar en <select id="sMotor"></select></label><button type="button" class="btn ghost peligro" id="bCancelar" hidden>Cancelar pedido</button><button type="button" class="btn ghost" id="bAuto" hidden title="El motor sigue hasta el vídeo terminado sin pararse a preguntarte">Pasar a automático</button><button type="button" class="btn ghost peligro" id="bEliminar">Eliminar pedido</button><a class="btn ghost" id="bCarpeta" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/${esc(p.carpetaTutorial || p.salidaId)}">Abrir la carpeta en Drive</a></div>
    </div>
    <div id="tuTurno"></div>
    <div class="sala" id="sala"></div>
    <section class="col ed-card" id="versiones" hidden></section>`;
  // Cambiar el nombre (7-dic, Pascual: «no hay ninguna manera de cambiarle el nombre al pedido»)
  $('#bNombre').onclick = () => {
    const dlg = $('#dlg'), form = $('#dlgForm');
    form.innerHTML = `<h2>Cambiar el nombre del pedido</h2>
      <label>Nombre del vídeo<input id="nNombre" maxlength="120" value="${esc(p.nombre)}"></label>
      <p class="muted peq">Cambia en el tablero, en la ficha del pedido y en sus carpetas de Drive (salida y brutos, o la del tutorial) y, si ya está aprobado, el vídeo de Definitivos. Los vídeos ya hechos conservan su nombre; ${enMarcha(S.estados[p.id]) ? 'como el motor está trabajando ahora, las versiones nuevas llevarán el nombre nuevo a partir del siguiente turno.' : 'las versiones nuevas llevarán el nombre nuevo.'}</p>
      <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="nGuardar">Guardar</button></div>`;
    const inp = $('#nNombre', form), bt = $('#nGuardar', form);
    inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); bt.click(); } };
    bt.onclick = async () => {
      const nuevo = inp.value.replace(/\s+/g, ' ').trim();
      if (!nuevo) return aviso('Escribe un nombre.', 'error');
      if (nuevo === p.nombre) return dlg.close();
      bt.disabled = true; bt.textContent = 'Guardando…';
      try { await renombrar(nuevo); dlg.close(); }
      catch (er) { fallo(er); bt.disabled = false; bt.textContent = 'Guardar'; }
    };
    dlg.showModal(); inp.focus(); inp.select();
  };
  async function renombrar(nuevo) {
    const viejo = p.nombre;
    const sg = seguimiento({ titulo: `Renombrar «${viejo}» → «${nuevo}»`, pasos: ['Lista de pedidos', 'Ficha del pedido (pedido.json y pedido.md)', 'Carpetas de Drive'] });
    try {
      // 1) Índice: es lo que enseñan el tablero y la sala
      const l = await leerIndice(), x = l.find(y => y.id === p.id); if (!x) throw new Error('No encuentro el pedido en la lista.');
      x.nombre = nuevo; await guardarIndice(l); p.nombre = nuevo;
      $('#tNombre').textContent = nuevo; document.title = document.title.replace(viejo, nuevo);
      sg.paso(0, 'ok');
      // 2) pedido.json (carpeta del pedido, que es la que lee el motor en cada turno, y copia en la salida) y su ficha
      let pj = null;
      for (const padre of [p.pedidoCarpetaId, p.salidaId].filter(Boolean)) {
        const f = await D.hijo(padre, 'pedido.json').catch(() => null); if (!f) continue;
        const d = await D.leerJSON(f.id).catch(() => null); if (!d) continue;
        d.nombre = nuevo; await D.guardarArchivo(padre, 'pedido.json', d, 'application/json', f.id); pj = pj || d;
        if (padre === p.pedidoCarpetaId) { const md = await D.hijo(padre, 'pedido.md').catch(() => null); await D.guardarArchivo(padre, 'pedido.md', pedidoMD(d), 'text/markdown', md?.id || null).catch(() => {}); }
      }
      // estado.json solo si el motor no está trabajando (si no, lo pisaría con su copia)
      const e = S.estados[p.id];
      if (!enMarcha(e)) {
        const ef = await D.hijo(p.salidaId, 'estado.json').catch(() => null);
        if (ef) { const d = await D.leerJSON(ef.id); d.nombre = nuevo; await D.guardarArchivo(p.salidaId, 'estado.json', d, 'application/json', ef.id); if (e) e.nombre = nuevo; }
      }
      sg.paso(1, pj ? 'ok' : 'aviso', pj ? '' : 'No he encontrado pedido.json; el nombre ya ha cambiado en la lista');
      // 3) Carpetas de Drive (8-dic, Pascual: «si cambiamos el nombre del pedido, cambia también las carpetas»): salida
      // «AAAA-MM-DD Nombre», brutos (misma fecha), tutorial «NN Nombre» y, si ya está aprobado, el vídeo de Definitivos.
      // La carpeta del pedido en «02 Pedidos» lleva el código del pedido (el motor la busca por él): esa no cambia.
      const limpio = t => t.replace(/[\\/:*?"<>|]/g, '-').trim();
      const hechas = [], fallos = [];
      const cambiar = async (id, que, nombreDe) => {
        if (!id) return;
        try { const inf = await D.info(id); if (!inf || inf.trashed) return; const n = nombreDe(inf.name); if (n && inf.name !== n) await D.renombrar(id, n); hechas.push(que); }
        catch { fallos.push(que); }
      };
      const conFecha = viejoNombre => `${(viejoNombre.match(/^\d{4}-\d{2}-\d{2}/) || [''])[0]} ${limpio(nuevo)}`.trim();
      if (p.carpetaTutorial) await cambiar(p.carpetaTutorial, 'tutorial', v => `${(v.match(/^\d{2,3} /) || [''])[0]}${limpio(nuevo)}`);
      else {
        await cambiar(p.salidaId, 'salida', conFecha);
        await cambiar(pj?.rutas?.brutosCarpetaId, 'brutos', conFecha);
      }
      try {
        const af = await D.hijo(p.salidaId, 'aprobado.json').catch(() => null);
        if (af) {
          const ap = await D.leerJSON(af.id), ext = (ap.nombre?.match(/\.\w{2,4}$/) || ['.mp4'])[0];
          if (ap.definitivoId) { await D.renombrar(ap.definitivoId, limpio(nuevo) + ext); ap.ruta = ap.ruta?.replace(/[^/]*$/, limpio(nuevo) + ext); ap.nombre = limpio(nuevo) + ext; await D.guardarArchivo(p.salidaId, 'aprobado.json', ap, 'application/json', af.id); hechas.push('vídeo en Definitivos'); }
        }
      } catch { fallos.push('vídeo en Definitivos'); }
      sg.paso(2, fallos.length ? 'aviso' : 'ok', fallos.length ? `No he podido renombrar: ${fallos.join(', ')}` : hechas.length ? `Renombradas: ${hechas.join(', ')}` : '');
      sg.terminar('ok', `Ahora se llama «${nuevo}».`);
    } catch (er) { sg.terminar('mal', er.message); throw er; }
  }
  // Cambiar estilo (9-dic): resumen y menús del pedido nuevo para este pedido; el motor conserva el corte
  const abrirCambio = (btn, volver) => ocupado(btn, 'Abriendo…', async () => {
    try {
      const f = await D.hijo(p.pedidoCarpetaId || p.salidaId, 'pedido.json') || await D.hijo(p.salidaId, 'pedido.json');
      if (!f) throw new Error('No encuentro la ficha de este pedido (pedido.json) en Drive.');
      const { empezarCambio, historialEstilos } = await import('./cambio.js');
      const ult = volver ? (await historialEstilos(p.salidaId)).pop() : null;
      empezarCambio(p, await D.leerJSON(f.id), ult?.estiloAntes || null);
    } catch (e) { fallo(e); }
  });
  $('#bEstilo').onclick = ev => abrirCambio(ev.currentTarget, false);
  $('#bEstiloAtras').onclick = ev => abrirCambio(ev.currentTarget, true);
  // ¿Ha habido cambios de estilo? Entonces se puede volver al anterior
  import('./cambio.js').then(m => m.historialEstilos(p.salidaId)).then(l => { const bt = $('#bEstiloAtras'); if (bt && l.length) { bt.dataset.hay = '1'; bt.hidden = $('#bEstilo').hidden; } }).catch(() => {});
  $('#bDup').onclick = ev => ocupado(ev.currentTarget, 'Copiando el pedido…', async () => { try { const f = await D.hijo(p.salidaId, 'pedido.json'); duplicar(await D.leerJSON(f.id)); } catch (e) { fallo(e); } });
  $('#bReint').onclick = ev => ocupado(ev.currentTarget, 'Avisando…', async () => {
    const sg = seguimiento({ titulo: `Reintentar «${p.nombre}»`, pasos: [], enlace: enlaceSala() });
    try { const d = await avisar('reintentar'); sg.seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: d?.aviso, tipo: 'reintentar' }); }
    catch (e) { sg.terminar('mal', e.message); fallo(e); }
  });
  // Procesar ahora / dejar en espera (7-dic): lo mismo que el interruptor del tablero
  $('#bProc').onclick = async ev => {
    const bp = ev.currentTarget, si = S.estados[p.id]?.estado === 'En espera';
    bp.disabled = true; bp.textContent = si ? 'Poniéndolo en cola…' : 'Sacándolo de la cola…';   // sin ocupado(): el texto lo repinta pintarMotor
    try {
      const r = await procesarPedido(p, si);
      if (si && !r.ya) seguimiento({ titulo: `Procesar «${p.nombre}»`, pasos: ['Encender el pedido'], enlace: enlaceSala() }).paso(0, 'ok').seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: r.aviso, tipo: 'pedido' });
      else if (!si) aviso('Se queda en espera. Pulsa «Procesar ahora» cuando quieras.', 'ok');
    } catch (er) { fallo(er); }
    bp.disabled = false; pintarMotor(S.estados[p.id]);
    await cargar().catch(() => {});
  };
  // Cambiar de equipo (servidor, Mac Mini, MacBook…). Solo en una parada: si está editando, que acabe su turno.
  $('#sMotor').onchange = async ev => {
    const e = S.estados[p.id] || {}, ahora = motorPedido(p), otro = ev.target.value;
    const volver = () => { ev.target.value = ahora; };
    if (otro === ahora) return;
    if (enMarcha(e)) { volver(); return aviso(`Ahora mismo lo está editando ${nombreMotor(ahora)}. Espera a la siguiente parada (cuando te toque aprobar o esté lista la versión).`, 'error', 8000); }
    if (p.brutosMac && otro !== p.brutosMac) {   // brutos de la carpeta de un Mac: no se suben a Drive (9-dic), solo allí
      const pj = await D.hijo(p.salidaId, 'pedido.json').then(f => f && D.leerJSON(f.id)).catch(() => null);
      if (!pj || (pj.brutos || []).some(x => x.mac && !x.driveId)) { volver(); return aviso(`Los brutos de este pedido están en la carpeta Brutos de ${nombreMotor(p.brutosMac)} y no se suben a Drive (para que el trabajo vaya rápido), así que solo se puede editar allí.`, 'error', 10000); }
    }
    if (!confirm(`¿Pasar este pedido a ${nombreMotor(otro)}? Seguirá desde lo último que hay en Drive (puede repetir la transcripción).`)) return volver();
    try {
      const r = await fetch('/editor/api/destino', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId, motor: otro }) });
      if (!r.ok) throw new Error('No he podido cambiarlo de equipo.');
      S.servidor = await D.estadoServidor();
      aviso(`Hecho: a partir de ahora lo edita ${nombreMotor(otro)}.${e.error ? ' Pulsa «Reintentar» para que siga.' : ''}`, 'ok', 7000);
      pintarMotor(e);
    } catch (er) { volver(); fallo(er); }
  };
  function pintarMotor(e) {
    const m = motorPedido(p), eq = equipo(m), hay = equipos().length, cancel = e?.estado === 'Cancelado';
    $('#lMotor').hidden = !hay || cancel || (/lista/.test(e?.estado || '') && !e?.error);
    const sel = $('#sMotor');
    if (document.activeElement !== sel) {
      sel.innerHTML = `<option value="servidor">Servidor</option>${equipos().map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}${x.conectado ? '' : ' (desconectado)'}</option>`).join('')}`;
      sel.value = m;
    }
    sel.disabled = enMarcha(e); sel.title = sel.disabled ? 'Está editando: se puede cambiar en la siguiente parada' : '';
    $('#tMotor').innerHTML = cancel ? '<span class="muted">Pedido cancelado. Para retomarlo, «Duplicar pedido».</span>' : !hay && !eq ? '' : !eq ? 'Se edita en el <b>servidor</b>.'
      : `Se edita en <b>${esc(eq.nombre)}</b> <span class="punto ${eq.conectado ? 'on' : ''}"></span> ${eq.conectado ? (eq.trabajando === p.id ? 'trabajando en este pedido' : 'conectado') : '<span class="pe-aviso">no está conectado: el pedido espera a que se encienda (o pásalo a otro equipo)</span>'}`;
    $('#bCancelar').hidden = cancel;
    $('#bEstilo').hidden = cancel || !e;
    $('#bEstiloAtras').hidden = $('#bEstilo').hidden || !$('#bEstiloAtras').dataset.hay;
    { const bp = $('#bProc'), est = e?.estado; bp.hidden = !(est === 'En espera' || est === 'Pendiente'); bp.textContent = est === 'En espera' ? '▶ Procesar ahora' : 'Dejar en espera'; bp.className = est === 'En espera' ? 'btn' : 'btn ghost'; }
    const ba = $('#bAuto'); ba.hidden = cancel;
    ba.disabled = !!e?.automatico; ba.textContent = e?.automatico ? 'En automático ✓' : 'Pasar a automático';
  }
  // Cancelar: el motor deja el pedido (si estaba editando, se para); los brutos y lo hecho se quedan en Drive
  $('#bCancelar').onclick = async () => {
    if (!confirm('¿Cancelar este pedido?\n\nEl motor deja de trabajar en él (si estaba editando, se para) y borra los archivos temporales: su carpeta de trabajo y los vídeos intermedios (cortes y muestras, a la papelera de Drive).\n\nLos brutos y las versiones finales se quedan.\n\nNo se puede deshacer: para retomarlo, usa «Duplicar pedido».')) return;
    const b = $('#bCancelar'); b.disabled = true;
    const sg = seguimiento({ titulo: `Cancelar «${p.nombre}»`, pasos: ['Parar el motor y sacarlo de la cola', 'Marcar el pedido como cancelado', 'Mover su carpeta a «cancelados»'] });
    try {
      const r = await fetch('/editor/api/cancelar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId }) });
      if (!r.ok) throw new Error('No he podido cancelarlo. Vuelve a intentarlo.');
      sg.paso(0, 'ok');
      // estado.json → Cancelado (lo que ve la sala y el panel)
      const ef = await D.hijo(p.salidaId, 'estado.json');
      const e = ef ? await D.leerJSON(ef.id).catch(() => ({})) : {};
      Object.assign(e, { estado: 'Cancelado', esperaAprobacion: null, error: null, restanteSeg: 0, cancelado: new Date().toISOString(), actualizado: new Date().toISOString() });
      for (const x of Object.values(e.puestos || {})) if (x?.estado === 'activo') { x.estado = 'pendiente'; x.linea = 'Cancelado'; }
      await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef?.id || null);
      sg.paso(1, 'ok');
      // la carpeta del pedido, a «02 Pedidos/cancelados»
      try {
        const pid = p.pedidoCarpetaId, inf = pid && await D.info(pid), can = await D.asegurarCarpeta(await carpeta('pedidos'), 'cancelados');
        if (inf?.parents?.[0] && inf.parents[0] !== can.id) await D.mover(pid, inf.parents[0], can.id);
        sg.paso(2, 'ok');
      } catch { sg.paso(2, 'aviso', 'No he podido moverla; no pasa nada'); }
      sg.terminar('ok', 'Cancelado. El motor borra ahora sus archivos temporales.');
      await cargar();
    } catch (er) { sg.terminar('mal', er.message); fallo(er); b.disabled = false; }
  };
  // Pasar a automático en cualquier momento (Pascual, 6-dic). Si espera tu aprobación: se aprueba en automático. Si el motor
  // está parado (error, versión lista…): estado.json con automatico. Si está editando: se apunta en respuestas.json (el motor
  // no lo pisa) y, al llegar a la siguiente parada, el motor sigue solo.
  $('#bAuto').onclick = async () => {
    const e = S.estados[p.id] || {}, esp = e.esperaAprobacion;
    if (!confirm('¿Pasar este pedido a automático?\n\nEl motor sigue hasta el vídeo terminado sin pararse a preguntarte (ni corte, ni muestra, ni «Generar» en las revisiones). Luego lo revisas completo en el Revisor.' + (esp ? '\n\nLo que espera ahora tu aprobación se da por aprobado.' : ''))) return;
    if (esp) return responder(esp, 'aprobado', 'Pasar a automático: sin más paradas.', true);
    const b = $('#bAuto'); b.disabled = true;
    try {
      const r = { tipo: 'modo', decision: 'automatico', automatico: true, texto: 'Pasar a automático', cuando: new Date().toISOString(), quien: S.servidor?.usuario || '' };
      const f = await D.hijo(p.salidaId, 'respuestas.json');
      const prev = f ? await D.leerJSON(f.id).catch(() => ({ respuestas: [] })) : { respuestas: [] };
      prev.respuestas = [...(prev.respuestas || []), r];
      await D.guardarArchivo(p.salidaId, 'respuestas.json', prev, 'application/json', f?.id || null);
      if (!enMarcha(e)) {   // motor parado: se puede escribir el estado sin que lo pise
        const ef = await D.hijo(p.salidaId, 'estado.json');
        if (ef) { const x = await D.leerJSON(ef.id); x.automatico = true; await D.guardarArchivo(p.salidaId, 'estado.json', x, 'application/json', ef.id); }
        if (e.error) { const d = await avisar('reintentar'); seguimiento({ titulo: `Automático: «${p.nombre}»`, pasos: [], enlace: enlaceSala() }).seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: d?.aviso, tipo: 'reintentar' }); }
      }
      S.estados[p.id] = { ...e, automatico: true }; pintarMotor(S.estados[p.id]);
      aviso(enMarcha(e) ? 'En automático: en cuanto el motor llegue a la siguiente parada, sigue solo hasta el final.' : e.error ? 'En automático: el motor lo vuelve a intentar y sigue hasta el final.' : 'En automático: a partir de ahora no se para a preguntarte.', 'ok', 8000);
    } catch (er) { fallo(er); b.disabled = false; }
  };
  // Eliminar (Pascual 5-dic; desde el 6-dic en cualquier pedido: si no está cancelado, se cancela primero): primero se hace inventario y se enseña; nada se borra sin confirmar.
  $('#bEliminar').onclick = async () => {
    const b = $('#bEliminar'); b.disabled = true; const txt = b.textContent; b.textContent = 'Mirando qué hay…';
    try { const inv = await inventario(); b.textContent = txt; b.disabled = false; confirmarEliminar(inv); }
    catch (er) { b.textContent = txt; b.disabled = false; fallo(er); }
  };
  const inventario = () => inventarioDe(p);
  const gb = gbDe;
  function confirmarEliminar({ carpetas, avisos, srv }) {
    const dlg = $('#dlg'), form = $('#dlgForm');
    const total = carpetas.reduce((a, c) => a + c.bytes, 0), nArch = carpetas.reduce((a, c) => a + c.archivos, 0);
    const li = (t, d) => `<li><b>${t}</b>${d ? `<span class="muted"> · ${d}</span>` : ''}</li>`;
    const enDrive = carpetas.map(c => li(`${esc(c.que)}: «${esc(c.nombre)}»`, `${c.archivos} archivo(s)${c.bytes ? ', ' + gb(c.bytes) : ''}${c.papelera ? `, ${c.papelera} ya en la papelera` : ''} — ${esc(c.detalle)}`)).join('')
      + (avisos.length ? li(`${avisos.length} aviso(s) del pedido`, 'en «02 Pedidos/avisos»') : '');
    const eqs = srv.equipos || [];
    const fuera = li('Lo que guarda el servidor de AVANIA', `${srv.avisos} aviso(s) en cola, a qué equipo iba y que estaba cancelado`)
      + li(srv.revisiones ? `${srv.revisiones} revisión(es) del Revisor` : 'Revisiones del Revisor', srv.revisiones ? 'marcas y textos; también se borran de cada navegador la próxima vez que abra el Revisor' : 'no hay ninguna de este pedido')
      + li('Carpeta de trabajo del motor', `en el servidor${eqs.length ? ' y en ' + eqs.map(e => `«${esc(e.nombre)}»${e.conectado ? '' : ' (cuando se conecte)'}`).join(', ') : ''}: copias de los brutos, transcripción y recortes`)
      + li('Este navegador', 'subidas a medias y avisos de versiones vistas');
    const notaMac = p.brutosMac ? `<p class="muted peq">El vídeo original que está en la carpeta Brutos de ${esc(nombreMotor(p.brutosMac))} <b>no se borra</b>: es tuyo y lo quitas tú cuando quieras.</p>` : '';
    form.innerHTML = `
      <h2>¿Eliminar «${esc(p.nombre)}» para siempre?</h2>
      ${srv.cancelado ? '' : '<p class="pe-aviso">Este pedido no está cancelado: primero se cancela (si el motor está editando, se para) y después se borra todo.</p>'}
      <p class="muted">Se borra todo lo que queda de este pedido${total ? ` (${nArch} archivo(s), ${gb(total)} en Drive)` : ''}. <b>No va a la papelera: no se puede recuperar.</b></p>
      <h3 class="elim-tit">En Google Drive</h3><ul class="elim-lista">${enDrive || li('Nada', 'ya no queda nada de este pedido en Drive')}</ul>
      <h3 class="elim-tit">Fuera de Drive</h3><ul class="elim-lista">${fuera}</ul>${notaMac}
      ${srv.sinBase ? '<p class="pe-aviso">Ahora mismo no llego a la base de revisiones: las del Revisor no se pueden borrar. Mejor inténtalo en un rato.</p>' : ''}
      <label class="elim-ok"><input type="checkbox" id="eSi"> Entiendo que se borra todo y no se puede deshacer</label>
      <div class="dlg-pie"><button value="no" class="btn ghost">No, dejarlo</button><button type="button" class="btn peligro" id="eBorrar" disabled>Borrar todo para siempre</button></div>`;
    $('#eSi', form).onchange = ev => { $('#eBorrar', form).disabled = !ev.target.checked; };
    $('#eBorrar', form).onclick = async () => {
      const bt = $('#eBorrar', form); bt.disabled = true; bt.textContent = 'Borrando…';
      try { const fallos = await eliminar({ carpetas, avisos, srv }); dlg.close(); quitarDelIndice(fallos); }
      catch (er) { fallo(er); bt.textContent = 'Borrar todo para siempre'; bt.disabled = false; }
    };
    dlg.showModal();
  }
  const eliminar = inv => eliminarDe(p, inv);
  async function quitarDelIndice(fallos) {
    try { const l = (await leerIndice()).filter(x => x.id !== p.id); await guardarIndice(l); }
    catch { S.pedidos = S.pedidos.filter(x => x.id !== p.id); }
    aviso(fallos.length ? `Pedido eliminado, pero Drive no me ha dejado borrar: ${fallos.join(', ')}. Bórralo a mano desde Drive.` : 'Pedido eliminado. No queda nada de él.', fallos.length ? 'error' : 'ok', 9000);
    ir('pedidos');
  }
  const enlaceSala = () => ({ url: `/editor/#pedido/${p.id}`, texto: 'Ver el pedido' });
  async function avisar(tipo) {
    const r = await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, pedido: p.id, carpetaSalida: p.salidaId }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'No he podido avisar al motor. Vuelve a intentarlo.');
    try { const av = await D.asegurarCarpeta(await (await import('./estado.js')).carpeta('pedidos'), 'avisos'); await D.guardarArchivo(av.id, `${p.id} ${tipo} ${Date.now()}.json`, { tipo, pedido: p.id, salidaId: p.salidaId, cuando: new Date().toISOString() }, 'application/json', null); } catch { }
    return d;
  }
  // Miniaturas y vídeos: por id de Drive o por ruta dentro de la carpeta de salida
  const cacheRutas = new Map();
  async function idDe(ref) {
    if (!ref) return null;
    if (typeof ref === 'object') return ref.fileId || idDe(ref.archivo);
    if (/^[\w-]{20,}$/.test(ref)) return ref;
    if (cacheRutas.has(ref)) return cacheRutas.get(ref);
    const k = p.salidaId + '|' + ref; if (cache.id(k)) { cacheRutas.set(ref, cache.id(k)); return cache.id(k); }   // ya se buscó otro día
    const partes = ref.split('/'), nombre = partes.pop(), dir = partes.join('/');
    let padreId = p.salidaId;
    if (dir) { padreId = cache.id(p.salidaId + '|dir:' + dir); if (!padreId) { const d = await D.porRuta(dir, { desde: p.salidaId }); padreId = d?.id || null; if (padreId) cache.ponerId(p.salidaId + '|dir:' + dir, padreId); } }
    const f = padreId && await D.hijo(padreId, nombre);
    if (f?.id) { cacheRutas.set(ref, f.id); cache.ponerId(k, f.id); }   // si aún no está, se vuelve a buscar en la siguiente vuelta
    return f?.id || null;
  }
  async function cargar(rapido = false) {
    try {
      if (!rapido) await leerEstados([p]);
      const e = S.estados[p.id]; if (!e || !$('#sala')) return;
      if (!rapido && !e._resumen) { const salas = { ...(cache.leer().salas || {}) }; delete salas[p.id]; salas[p.id] = e; const ks = Object.keys(salas); for (const x of ks.slice(0, Math.max(0, ks.length - 8))) delete salas[x]; cache.poner({ salas }); }
      // Miniaturas: se resuelven antes de pintar
      const minis = {};
      await Promise.all(Object.entries(e.puestos || {}).map(async ([k, d]) => { if (d?.miniatura) minis[d.miniatura] = await idDe(d.miniatura).catch(() => null); }));
      pintarSala($('#sala'), e, { brutos: e.brutos || 1, sencillo: document.documentElement.classList.contains('ed-sencillo'), miniatura: ref => minis[ref] ? `<img src="${medio(minis[ref])}" alt="Resultado" loading="lazy">` : '' });
      $('#tEstado').textContent = (e.estado || '—') + (e.automatico && !/lista/i.test(e.estado || '') ? ' · en automático' : ''); $('#tEstado').className = 'pe-est ' + claseEstado(e);
      $('#tFalta').textContent = e.restanteSeg != null ? minutos(e.restanteSeg) : '—';
      $('#tRetraso').textContent = tarda(p, e) ? 'El motor no ha respondido aún: avísame y lo miro.' : `Actualizado ${hace(e.actualizado)}. Puede ir hasta medio minuto por detrás.`;
      $('#bReint').hidden = !e.error || e.estado === 'Cancelado';
      if (!rapido && (!S.servidorT || Date.now() - S.servidorT > 15e3)) { S.servidor = await D.estadoServidor().catch(() => S.servidor); S.servidorT = Date.now(); }
      pintarMotor(e);
      clearInterval(reloj); const t0 = new Date(e.inicio || p.enviado).getTime();
      const parado = /lista/.test(e.estado || '');   // con la versión lista, el reloj se para
      const pon = () => { const x = $('#tTrans'); if (x) x.textContent = minutos(((parado ? new Date(e.actualizado).getTime() : Date.now()) - t0) / 1000); }; pon(); if (!parado) reloj = setInterval(pon, 1000);
      // Parada para aprobar
      const esp = e.esperaAprobacion, clave = esp ? `${esp.tipo}:${esp.archivo || esp.fileId}` : null;
      if (clave !== ultimaEspera) { ultimaEspera = clave; await pintarTurno(e); }
      await pintarVersiones(e);
      if (!celebrado && /lista/.test(e.estado || '') && (e.versiones || []).length) {
        celebrado = true;
        const visto = JSON.parse(localStorage.getItem('editor-celebrados') || '[]'), k = p.id + ':' + e.versiones.length;
        if (!visto.includes(k)) { confeti(); localStorage.setItem('editor-celebrados', JSON.stringify([...visto, k].slice(-100))); }
      }
    } catch (er) { fallo(er); }
  }
  async function pintarTurno(e) {
    const caja = $('#tuTurno'), esp = e.esperaAprobacion;
    if (!esp) { caja.innerHTML = ''; return; }
    const vid = esp.archivo || esp.fileId ? await idDe(esp) : null;
    if (esp.tipo === 'revision') {
      // Puesto 10 «Actualizar la revisión»: las correcciones del Revisor ya están aplicadas al montaje; «Generar» = render (8) + control de calidad (9)
      // Visor (6-dic, Pascual: «con un icono muy pequeñito no podemos saber si está bien hecho»): el vídeo de la revisión al
      // lado de cada corrección, con su estado en grande y «▶ Ver» que salta a ese momento.
      const puntos = Array.isArray(esp.puntos) ? esp.puntos : [];
      const seg = t => { if (t == null || t === '') return null; if (typeof t === 'number') return t; const p = String(t).trim().split(':').map(Number); return p.some(isNaN) ? null : p.reduce((a, x) => a * 60 + x, 0); };
      const enVid = x => seg(x.tiempoPrevia) ?? seg(x.tiempo);
      const hechas = puntos.filter(x => x.hecho !== false).length, sin = puntos.length - hechas;
      caja.innerHTML = `<section class="col ed-card turno rev-turno"><h2>Te toca: revisión actualizada</h2>
        <p class="muted">Correcciones del Revisor aplicadas al montaje${esp.version ? ` para la versión ${esc(esp.version)}` : ''}. Compruébalas aquí: pulsa <b>▶ Ver</b> en cada una. Si están bien, <b>Generar</b> hace el render y el control de calidad.</p>
        ${puntos.length ? `<div class="rev-resumen"><span class="rev-chip si">✓ ${hechas} hecha${hechas === 1 ? '' : 's'}</span>${sin ? `<span class="rev-chip no">! ${sin} sin hacer</span>` : ''}<span class="muted peq">de ${puntos.length} correcciones</span></div>` : ''}
        <div class="rev-visor ${vid ? '' : 'sin-video'}">
          <div class="rev-video">${vid ? `<video id="revVid" src="${medio(vid)}" controls preload="metadata" playsinline></video><div class="rev-ahora" id="revAhora" hidden></div>`
            : '<div class="rev-sin">El motor no ha dejado vídeo de esta revisión, así que no se puede comprobar aquí. Pide «Pedir cambios» → «Hazme el vídeo de la revisión», o pulsa Generar y revisa la versión nueva en el Revisor.</div>'}</div>
          ${puntos.length ? `<ol class="rev-tarjetas" id="revTarjetas">${puntos.map((x, i) => { const t = enVid(x); return `<li class="rev-t ${x.hecho === false ? 'no' : 'si'}" data-i="${i}" ${t != null ? `data-t="${t}"` : ''}>
            <div class="rev-t-cab"><span class="rev-num">${i + 1}</span>${x.tiempo ? `<span class="rev-tiempo" title="Momento en la versión que revisaste">${esc(x.tiempo)}</span>` : ''}<span class="rev-est">${x.hecho === false ? '! Sin hacer' : '✓ Hecha'}</span></div>
            <p>${esc(x.texto || '')}</p>${x.nota ? `<small><b>Motor:</b> ${esc(x.nota)}</small>` : ''}
            ${vid && t != null ? `<button type="button" class="btn ghost rev-ver" data-i="${i}">▶ Ver en el vídeo${x.tiempoPrevia == null ? ' <span class="muted peq">(aprox.)</span>' : ''}</button>` : ''}</li>`; }).join('')}</ol>` : (esp.nota ? '' : '<p class="muted">El motor no ha detallado las correcciones.</p>')}
        </div>
        ${esp.nota ? `<p>${esc(esp.nota)}</p>` : ''}
        <div class="fila"><button type="button" class="btn" id="tAprobar">Generar</button><button type="button" class="btn ghost" id="tCambios">Pedir cambios</button></div>
        <div id="tCambiosCaja" hidden><textarea id="tTexto" rows="3" placeholder="Qué más quieres cambiar antes de generar (p. ej., la 3 sigue mal: el subtítulo tapa la cara)…"></textarea><button type="button" class="btn" id="tEnviarCambios">Enviar los cambios</button></div>
      </section>`;
      const v = $('#revVid');
      if (v) {
        const tarjetas = $$('#revTarjetas .rev-t'), ahora = $('#revAhora');
        const marcar = i => { tarjetas.forEach(t => t.classList.toggle('viendo', +t.dataset.i === i)); ahora.hidden = i < 0; if (i >= 0) ahora.textContent = `Corrección ${i + 1}: ${puntos[i].texto || ''}`; };
        $$('.rev-ver', caja).forEach(b => b.onclick = () => {
          const i = +b.dataset.i, t = enVid(puntos[i]);
          v.currentTime = Math.max(0, t - 1.5); v.play().catch(() => {}); marcar(i);
          if (matchMedia('(max-width: 900px)').matches) v.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        v.addEventListener('timeupdate', () => {
          const c = v.currentTime; let mejor = -1;
          puntos.forEach((x, i) => { const t = enVid(x); if (t != null && c >= t - 1.5 && c <= t + 4) mejor = i; });
          marcar(mejor);
        });
      }
    } else {
    const que = esp.tipo === 'muestra' ? 'la muestra' : 'el corte';
    caja.innerHTML = `<section class="col ed-card turno"><h2>Te toca: aprueba ${que}</h2>
      ${vid ? `<video src="${medio(vid)}" controls preload="metadata" playsinline></video>` : '<p class="muted">El vídeo aún se está sincronizando con Drive…</p>'}
      ${esp.nota ? `<p>${esc(esp.nota)}</p>` : ''}
      <div class="fila"><button type="button" class="btn" id="tAprobar">Aprobar</button><button type="button" class="btn ghost" id="tCambios">Pedir cambios</button><button type="button" class="btn ghost" id="tAuto" title="Aprueba esto y el motor hace el resto sin volver a parar">Aprobar y terminar en automático</button></div>
      <div id="tCambiosCaja" hidden><textarea id="tTexto" rows="3" placeholder="Qué quieres cambiar (p. ej., quita la toma del minuto 0:42, empieza por la frase del precio…)"></textarea><button type="button" class="btn" id="tEnviarCambios">Enviar los cambios</button></div>
    </section>`;
    }
    $('#tAprobar').onclick = () => responder(esp, 'aprobado', '');
    if ($('#tAuto')) $('#tAuto').onclick = () => { if (confirm('¿Terminar en automático?\n\nSe aprueba lo que ves y el motor hace el resto del vídeo de una vez, sin volver a parar. Después lo revisas completo en el Revisor y mandas las correcciones (también se aplican y se generan solas).')) responder(esp, 'aprobado', 'Terminar en automático: sin más paradas.', true); };
    $('#tCambios').onclick = () => { $('#tCambiosCaja').hidden = false; $('#tTexto').focus(); };
    $('#tEnviarCambios').onclick = () => { const t = $('#tTexto').value.trim(); if (!t) return aviso('Escribe qué quieres cambiar.', 'error'); responder(esp, 'cambios', t); };
  }
  async function responder(esp, decision, texto, automatico = false) {
    const gen0 = esp.tipo === 'revision' && decision === 'aprobado', que = { corte: 'el corte', muestra: 'la muestra', revision: 'la revisión' }[esp.tipo] || esp.tipo;
    const sg = seguimiento({ titulo: `${automatico ? 'Terminar en automático' : gen0 ? 'Generar la versión nueva' : decision === 'aprobado' ? 'Aprobar ' + que : 'Cambios en ' + que} · «${p.nombre}»`, pasos: ['Guardar tu respuesta en Drive'], enlace: enlaceSala() });
    try {
      $$('#tuTurno button').forEach(b => b.disabled = true);
      const r = { tipo: esp.tipo, archivo: esp.archivo || esp.fileId || null, decision, texto, cuando: new Date().toISOString(), quien: S.servidor?.usuario || '', ...(automatico ? { automatico: true } : {}) };
      // 1) respuesta en su propio archivo (no la pisa el motor); 2) también dentro de estado.json, como pide el pedido
      const f = await D.hijo(p.salidaId, 'respuestas.json');
      const prev = f ? await D.leerJSON(f.id).catch(() => ({ respuestas: [] })) : { respuestas: [] };
      prev.respuestas = [...(prev.respuestas || []), r];
      await D.guardarArchivo(p.salidaId, 'respuestas.json', prev, 'application/json', f?.id || null);
      const ef = await D.hijo(p.salidaId, 'estado.json');
      if (ef) { const e = await D.leerJSON(ef.id); e.respuestas = [...(e.respuestas || []), r]; e.ultimaRespuesta = r; if (automatico) e.automatico = true; await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef.id); }
      sg.paso(0, 'ok');
      const dAv = await avisar('aprobacion');
      sg.seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: dAv?.aviso, parada: esp, tipo: 'aprobacion' });
      const gen = esp.tipo === 'revision' && decision === 'aprobado';
      aviso(automatico ? 'En automático: el motor termina el vídeo entero sin volver a parar.' : gen ? 'Generando: vuelve al render y al control de calidad.' : decision === 'aprobado' ? 'Aprobado. El motor sigue.' : 'Cambios enviados. El motor los aplica y te lo vuelve a enseñar.', 'ok');
      $('#tuTurno').innerHTML = `<section class="col ed-card turno hecho"><b>${gen ? '✓ Generando la versión nueva' : decision === 'aprobado' ? '✓ Aprobado' : '✓ Cambios enviados'}</b> <span class="muted">Esperando al motor…</span></section>`;
    } catch (e) { sg.terminar('mal', e.message); fallo(e); $$('#tuTurno button').forEach(b => b.disabled = false); }
  }
  // Aprobar (8-dic, Pascual): la versión aprobada se copia a «12 Definitivos/<cliente>/» (lo hace el servidor) y queda en
  // aprobado.json de la salida. Se lee una vez al abrir la sala y después de aprobar.
  let aprobado;   // undefined = sin leer; null = sin aprobar
  const leerAprobado = async () => { try { const f = await D.hijo(p.salidaId, 'aprobado.json'); aprobado = f ? await D.leerJSON(f.id) : null; } catch { aprobado = aprobado ?? null; } };
  async function aprobar(v, btn) {
    const otra = aprobado && Number(aprobado.version) !== Number(v);
    if (!confirm(`¿Aprobar la versión ${v} de «${p.nombre}»?\n\nSe guarda una copia del vídeo en Drive, en «Definitivos / ${p.cliente}».${otra ? `\n\nLa copia de la versión ${aprobado.version}, aprobada antes, va a la papelera.` : ''}`)) return;
    await ocupado(btn, 'Guardando en Definitivos…', async () => {
      const r = await fetch('/editor/api/aprobar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ salidaId: p.salidaId, version: v }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return aviso(d.error || 'No se ha podido aprobar.', 'error', 8000);
      aprobado = d; aviso(`Aprobada la versión ${v}. Guardada en Definitivos.`, 'ok', 6000);
      pintarVersiones(S.estados[p.id] || {});
    });
  }
  async function pintarVersiones(e) {
    const caja = $('#versiones'), vs = e.versiones || [];
    caja.hidden = !vs.length; if (!vs.length) return;
    if (aprobado === undefined) await leerAprobado();
    const filas = await Promise.all(vs.map(async v => ({ ...v, id: await idDe(v) })));
    const ultima = Math.max(...vs.map(v => Number(v.v) || 0)), apV = aprobado ? Number(aprobado.version) : null;
    const donde = aprobado ? 'Definitivos / ' + esc(p.cliente) + ' / ' + esc(aprobado.nombre || '') : '';
    caja.innerHTML = `<h2>Versiones</h2>
      ${aprobado ? `<div class="aprobado-ok"><b>✓ Aprobada la versión ${esc(aprobado.version)}</b><span class="muted">Guardada en «${donde}» · ${new Date(aprobado.cuando).toLocaleString('es-ES')}</span>${aprobado.carpetaId ? `<a class="btn ghost peq" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/${encodeURIComponent(aprobado.carpetaId)}">Abrir en Drive</a>` : ''}</div>` : ''}
      ${filas.map(v => `<div class="version"><b>v${esc(v.v)}</b><span class="muted">${esc(v.archivo || '')}</span>
      ${v.id ? `<a class="btn" href="/?drive=${encodeURIComponent(v.id)}&pedido=${encodeURIComponent(p.salidaId)}&cliente=${encodeURIComponent(p.cliente)}&nombre=${encodeURIComponent(p.nombre)}&version=${encodeURIComponent(v.v)}&estilo=${encodeURIComponent(p.estilo || '')}">Abrir en el Revisor</a>
      <a class="btn ghost" href="${medio(v.id)}" target="_blank" rel="noopener">Ver</a>
      ${Number(v.v) === apV ? '<span class="v-aprobada">✓ Aprobada</span>' : `<button type="button" class="btn${Number(v.v) === ultima ? '' : ' ghost'}" data-aprobar="${esc(v.v)}" title="Aprobar esta versión y guardarla en Drive, en Definitivos">✓ Aprobar</button>`}` : '<span class="muted">sincronizando…</span>'}</div>`).join('')}`;
    $$('[data-aprobar]', caja).forEach(b => b.onclick = () => aprobar(b.dataset.aprobar, b));
  }
  // La última vez que se abrió esta sala (7-dic): se pinta al momento y luego se lee Drive
  const guardada = cache.leer().salas?.[p.id];
  const tt = $('#tuTurno'); tt.dataset.provisional = '1';   // hasta leer Drive, lo de «Te toca» no se puede pulsar (podría estar viejo)
  const prev = S.estados[p.id];
  if (guardada && (!prev || prev._resumen)) { S.estados[p.id] = guardada; await cargar(true); }
  else if (prev?._resumen && prev._fid) {   // desde el tablero: se sabe qué archivo es, se lee directamente (una consulta)
    try { S.estados[p.id] = { ...(await D.leerJSON(prev._fid)), _mod: prev._mod, _fid: prev._fid }; await cargar(true); } catch { }
  }
  else if (S.estados[p.id] && !S.estados[p.id]._resumen) await cargar(true);
  await cargar();
  delete tt.dataset.provisional;
  const t = setInterval(() => cargar(), 20e3);
  return { salir: () => { clearInterval(t); clearInterval(reloj); } };
}
const minutos = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h} h ${m} min` : m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`; };
