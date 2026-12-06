// Panel de pedidos y detalle con la sala de edición. El estado de cada pedido lo escribe el motor en estado.json.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { pintarSala, confeti } from './sala.js';
import { seguimiento, ocupado } from '/js/seguimiento.js';
import { S, $, $$, esc, aviso, fallo, medio, carpeta, equipos, equipo, nombreMotor } from './estado.js';
import { ir, avisoSinDrive } from './main.js';
import { duplicar } from './pedido.js';

const INDICE = 'pedidos.json';   // en la raíz: lista de pedidos enviados desde la web
const SIN_RESPUESTA_MS = 5 * 60e3;
let temporizador = null;

async function leerIndice() {
  if (!S.raiz) return [];
  const f = await D.hijo(S.raiz, INDICE);
  if (!f) return [];
  try { const d = await D.leerJSON(f.id); return Array.isArray(d.pedidos) ? d.pedidos : []; } catch { return []; }
}
export async function anotarPedido(p) {
  const l = (await leerIndice()).filter(x => x.id !== p.id); l.unshift(p);
  await D.guardarArchivo(S.raiz, INDICE, { version: 1, pedidos: l });
  S.pedidos = l;
}
// Lee de una vez los estado.json de todos los pedidos (una consulta a Drive por cada 40)
async function leerEstados(pedidos) {
  const porCarpeta = new Map(pedidos.map(p => [p.salidaId, p]));
  const ids = [...porCarpeta.keys()];
  for (let i = 0; i < ids.length; i += 40) {
    const trozo = ids.slice(i, i + 40);
    const fs = await D.buscarVarios(`name='estado.json' and (${trozo.map(id => `'${id}' in parents`).join(' or ')})`);
    await Promise.all(fs.map(async f => {
      const p = porCarpeta.get((f.parents || []).find(x => porCarpeta.has(x))); if (!p) return;
      const prev = S.estados[p.id];
      if (prev && prev._mod === f.modifiedTime) return;
      try { S.estados[p.id] = { ...(await D.leerJSON(f.id)), _mod: f.modifiedTime, _fid: f.id }; } catch { }
    }));
  }
}
const enMarcha = e => !!e && !e.esperaAprobacion && !e.error && !/lista/i.test(e.estado || '') && !!e.estado && e.estado !== 'Pendiente';
const tarda = (p, e) => e && e.estado === 'Pendiente' && Date.now() - new Date(p.enviado).getTime() > SIN_RESPUESTA_MS && !(equipo(motorPedido(p)) && !equipo(motorPedido(p)).conectado);   // Mac apagado: espera, no es un fallo
const claseEstado = e => !e ? '' : e.estado === 'Cancelado' ? 'cancelado' : e.error ? 'error' : e.esperaAprobacion ? 'espera' : /lista/.test(e.estado) ? 'listo' : e.estado === 'Pendiente' ? 'pendiente' : 'va';
// Dónde se edita un pedido (lo decide el servidor: destinos.json)
export const motorPedido = p => { const d = S.servidor?.destinos || {}, m = d[p.id] || d['s:' + p.salidaId]; return equipo(m) ? m : 'servidor'; };
const hace = iso => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : new Date(iso).toLocaleDateString('es-ES'); };

export async function vistaPedidos(caja) {
  caja.innerHTML = `<div class="ed-cab"><h1>Pedidos</h1><p class="muted">El estado de cada pedido lo escribe el motor; esta pantalla lo lee de Drive cada 20 segundos.</p>
    <div class="fila"><button type="button" class="btn" id="pNuevo">Nuevo pedido</button><span class="filtros" id="pFiltro"></span></div></div>
    <div class="ed-pedidos" id="pLista"><div class="empty">Cargando…</div></div>`;
  $('#pNuevo').onclick = () => ir('nuevo');
  if (avisoSinDrive(caja, 'ver los pedidos')) { $('#pLista').innerHTML = ''; return; }
  async function cargar() {
    try {
      S.pedidos = await leerIndice();
      S.servidor = await D.estadoServidor().catch(() => S.servidor);
      await leerEstados(S.pedidos);
      const l = $('#pLista'); if (!l) return;
      l.innerHTML = S.pedidos.length ? S.pedidos.map(p => {
        const e = S.estados[p.id], t = tarda(p, e);
        return `<button type="button" class="ped col ${t ? 'tarda' : claseEstado(e)}" data-id="${esc(p.id)}">
          <span class="pe-est">${esc(e?.estado || 'Leyendo…')}</span>
          <b>${esc(p.nombre)}</b><span class="muted">${esc(p.cliente)} · ${esc(p.estilo || '')}</span>
          <span class="muted peq">Enviado ${hace(p.enviado)}${e?.actualizado && e.actualizado !== p.enviado ? ` · última noticia ${hace(e.actualizado)}` : ''}${equipo(motorPedido(p)) ? ` · <span class="pe-motor">${esc(equipo(motorPedido(p)).nombre)}</span>` : ''}</span>
          ${t ? '<span class="pe-aviso">El motor no responde: avísame y lo miro (el servidor debería contestar en menos de un minuto).</span>' : ''}
          ${e?.esperaAprobacion ? `<span class="pe-aviso tu">${e.esperaAprobacion.tipo === 'revision' ? 'Te toca: revisión actualizada, pulsa Generar' : `Te toca: aprueba ${e.esperaAprobacion.tipo === 'muestra' ? 'la muestra' : 'el corte'}`}</span>` : ''}
          ${e?.error ? `<span class="pe-aviso">${esc(e.error.texto || 'Ha fallado algo')}</span>` : ''}
        </button>`;
      }).join('') : '<div class="empty"><b>Aún no hay pedidos</b>Pulsa «Nuevo pedido» para empezar.</div>';
      $$('.ped', l).forEach(b => b.onclick = () => ir('pedido/' + encodeURIComponent(b.dataset.id)));
    } catch (e) { fallo(e); }
  }
  await cargar();
  temporizador = setInterval(cargar, 20e3);
  return { salir: () => clearInterval(temporizador) };
}

// ───────── Detalle: sala de edición ─────────
export async function vistaDetalle(caja, id) {
  if (avisoSinDrive(caja, 'ver el pedido')) return;
  if (!S.pedidos.length) S.pedidos = await leerIndice();
  const p = S.pedidos.find(x => x.id === id);
  if (!p) { caja.innerHTML = '<div class="empty"><b>No encuentro ese pedido</b><a href="#pedidos">Volver a pedidos</a></div>'; return; }
  let celebrado = false, ultimaEspera = null, reloj = null;
  caja.innerHTML = `
    <div class="ed-cab sala-cab"><a href="#pedidos" class="volver">‹ Pedidos</a>
      <h1>${esc(p.nombre)}</h1><p class="muted">${esc(p.cliente)} · ${esc(p.estilo || '')} · enviado ${new Date(p.enviado).toLocaleString('es-ES')}</p>
      <p class="sala-motor" id="tMotor"></p>
      <div class="sala-tiempos"><span>Tiempo: <b id="tTrans">—</b></span><span>Falta (estimado): <b id="tFalta">—</b></span><span class="pe-est" id="tEstado">—</span><span class="muted peq" id="tRetraso"></span></div>
      <div class="fila"><button type="button" class="btn ghost" id="bDup">Duplicar pedido</button><button type="button" class="btn ghost" id="bReint" hidden>Reintentar</button><label class="sel-motor" id="lMotor" hidden>Editar en <select id="sMotor"></select></label><button type="button" class="btn ghost peligro" id="bCancelar" hidden>Cancelar pedido</button><button type="button" class="btn ghost" id="bAuto" hidden title="El motor sigue hasta el vídeo terminado sin pararse a preguntarte">Pasar a automático</button><button type="button" class="btn ghost peligro" id="bEliminar">Eliminar pedido</button><a class="btn ghost" id="bCarpeta" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/${esc(p.carpetaTutorial || p.salidaId)}">Abrir la carpeta en Drive</a></div>
    </div>
    <div id="tuTurno"></div>
    <div class="sala" id="sala"></div>
    <section class="col ed-card" id="versiones" hidden></section>`;
  $('#bDup').onclick = ev => ocupado(ev.currentTarget, 'Copiando el pedido…', async () => { try { const f = await D.hijo(p.salidaId, 'pedido.json'); duplicar(await D.leerJSON(f.id)); } catch (e) { fallo(e); } });
  $('#bReint').onclick = ev => ocupado(ev.currentTarget, 'Avisando…', async () => {
    const sg = seguimiento({ titulo: `Reintentar «${p.nombre}»`, pasos: [], enlace: enlaceSala() });
    try { const d = await avisar('reintentar'); sg.seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: d?.aviso, tipo: 'reintentar' }); }
    catch (e) { sg.terminar('mal', e.message); fallo(e); }
  });
  // Cambiar de equipo (servidor, Mac Mini, MacBook…). Solo en una parada: si está editando, que acabe su turno.
  $('#sMotor').onchange = async ev => {
    const e = S.estados[p.id] || {}, ahora = motorPedido(p), otro = ev.target.value;
    const volver = () => { ev.target.value = ahora; };
    if (otro === ahora) return;
    if (enMarcha(e)) { volver(); return aviso(`Ahora mismo lo está editando ${nombreMotor(ahora)}. Espera a la siguiente parada (cuando te toque aprobar o esté lista la versión).`, 'error', 8000); }
    if (p.brutosMac && otro !== p.brutosMac) {   // brutos de la carpeta de un Mac: hasta que estén copiados en Drive, solo allí
      const pj = await D.hijo(p.salidaId, 'pedido.json').then(f => f && D.leerJSON(f.id)).catch(() => null);
      if (!pj || (pj.brutos || []).some(x => x.mac && !x.driveId)) { volver(); return aviso(`Los brutos de este pedido están en la carpeta Brutos de ${nombreMotor(p.brutosMac)} y todavía no se han copiado a Drive (se copian solos al terminar la versión 1). Hasta entonces solo se puede editar allí.`, 'error', 10000); }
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
  async function inventario() {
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
  const gb = n => n >= 1e9 ? (n / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' GB' : (n < 1e6 ? 'menos de 1 MB' : Math.round(n / 1e6).toLocaleString('es-ES') + ' MB');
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
  async function eliminar({ carpetas, avisos, srv }) {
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
  async function quitarDelIndice(fallos) {
    try { const l = (await leerIndice()).filter(x => x.id !== p.id); await D.guardarArchivo(S.raiz, INDICE, { version: 1, pedidos: l }); S.pedidos = l; }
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
    const partes = ref.split('/'), nombre = partes.pop();
    const padre = partes.length ? await D.porRuta(partes.join('/'), { desde: p.salidaId }) : { id: p.salidaId };
    const f = padre && await D.hijo(padre.id, nombre);
    if (f?.id) cacheRutas.set(ref, f.id);   // si aún no está, se vuelve a buscar en la siguiente vuelta
    return f?.id || null;
  }
  async function cargar() {
    try {
      await leerEstados([p]);
      const e = S.estados[p.id]; if (!e || !$('#sala')) return;
      // Miniaturas: se resuelven antes de pintar
      const minis = {};
      await Promise.all(Object.entries(e.puestos || {}).map(async ([k, d]) => { if (d?.miniatura) minis[d.miniatura] = await idDe(d.miniatura).catch(() => null); }));
      pintarSala($('#sala'), e, { brutos: e.brutos || 1, sencillo: document.documentElement.classList.contains('ed-sencillo'), miniatura: ref => minis[ref] ? `<img src="${medio(minis[ref])}" alt="Resultado" loading="lazy">` : '' });
      $('#tEstado').textContent = (e.estado || '—') + (e.automatico && !/lista/i.test(e.estado || '') ? ' · en automático' : ''); $('#tEstado').className = 'pe-est ' + claseEstado(e);
      $('#tFalta').textContent = e.restanteSeg != null ? minutos(e.restanteSeg) : '—';
      $('#tRetraso').textContent = tarda(p, e) ? 'El motor no ha respondido aún: avísame y lo miro.' : `Actualizado ${hace(e.actualizado)}. Puede ir hasta medio minuto por detrás.`;
      $('#bReint').hidden = !e.error || e.estado === 'Cancelado';
      S.servidor = await D.estadoServidor().catch(() => S.servidor); pintarMotor(e);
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
  async function pintarVersiones(e) {
    const caja = $('#versiones'), vs = e.versiones || [];
    caja.hidden = !vs.length; if (!vs.length) return;
    const filas = await Promise.all(vs.map(async v => ({ ...v, id: await idDe(v) })));
    caja.innerHTML = `<h2>Versiones</h2>${filas.map(v => `<div class="version"><b>v${esc(v.v)}</b><span class="muted">${esc(v.archivo || '')}</span>
      ${v.id ? `<a class="btn" href="/?drive=${encodeURIComponent(v.id)}&pedido=${encodeURIComponent(p.salidaId)}&cliente=${encodeURIComponent(p.cliente)}&nombre=${encodeURIComponent(p.nombre)}&version=${encodeURIComponent(v.v)}&estilo=${encodeURIComponent(p.estilo || '')}">Abrir en el Revisor</a>
      <a class="btn ghost" href="${medio(v.id)}" target="_blank" rel="noopener">Ver</a>` : '<span class="muted">sincronizando…</span>'}</div>`).join('')}`;
  }
  await cargar();
  const t = setInterval(cargar, 20e3);
  return { salir: () => { clearInterval(t); clearInterval(reloj); } };
}
const minutos = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h} h ${m} min` : m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`; };
