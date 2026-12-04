// Panel de pedidos y detalle con la sala de edición. El estado de cada pedido lo escribe el motor en estado.json.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { pintarSala, confeti } from './sala.js';
import { S, $, $$, esc, aviso, fallo, medio } from './estado.js';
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
const tarda = (p, e) => e && e.estado === 'Pendiente' && Date.now() - new Date(p.enviado).getTime() > SIN_RESPUESTA_MS && !(motorPedido(p) === 'mac' && !S.servidor?.mac?.conectado);   // Mac apagado: espera, no es un fallo
const claseEstado = e => !e ? '' : e.error ? 'error' : e.esperaAprobacion ? 'espera' : /lista/.test(e.estado) ? 'listo' : e.estado === 'Pendiente' ? 'pendiente' : 'va';
// Dónde se edita un pedido (lo decide el servidor: destinos.json)
export const motorPedido = p => { const d = S.servidor?.destinos || {}; return d[p.id] || d['s:' + p.salidaId] || 'servidor'; };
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
          <span class="muted peq">Enviado ${hace(p.enviado)}${e?.actualizado && e.actualizado !== p.enviado ? ` · última noticia ${hace(e.actualizado)}` : ''}${motorPedido(p) === 'mac' ? ' · <span class="pe-motor">Mac Mini</span>' : ''}</span>
          ${t ? '<span class="pe-aviso">El motor no responde: avísame y lo miro (el servidor debería contestar en menos de un minuto).</span>' : ''}
          ${e?.esperaAprobacion ? `<span class="pe-aviso tu">Te toca: aprueba ${e.esperaAprobacion.tipo === 'muestra' ? 'la muestra' : 'el corte'}</span>` : ''}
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
      <div class="fila"><button type="button" class="btn ghost" id="bDup">Duplicar pedido</button><button type="button" class="btn ghost" id="bReint" hidden>Reintentar</button><button type="button" class="btn ghost" id="bMotor" hidden></button><a class="btn ghost" id="bCarpeta" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/${esc(p.salidaId)}">Abrir la carpeta en Drive</a></div>
    </div>
    <div id="tuTurno"></div>
    <div class="sala" id="sala"></div>
    <section class="col ed-card" id="versiones" hidden></section>`;
  $('#bDup').onclick = async () => { try { const f = await D.hijo(p.salidaId, 'pedido.json'); duplicar(await D.leerJSON(f.id)); } catch (e) { fallo(e); } };
  $('#bReint').onclick = () => avisar('reintentar').then(() => aviso('Aviso enviado: el motor lo intenta otra vez.', 'ok'));
  // Pasar el pedido al otro motor (servidor ↔ Mac Mini). Solo en una parada: si está editando, que acabe su turno.
  $('#bMotor').onclick = async () => {
    const e = S.estados[p.id] || {}, ahora = motorPedido(p), otro = ahora === 'mac' ? 'servidor' : 'mac';
    if (enMarcha(e)) return aviso(`Ahora mismo lo está editando ${ahora === 'mac' ? 'el Mac Mini' : 'el servidor'}. Espera a la siguiente parada (cuando te toque aprobar o esté lista la versión).`, 'error', 8000);
    if (!confirm(`¿Pasar este pedido ${otro === 'mac' ? 'al Mac Mini' : 'al servidor'}? Seguirá desde lo último que hay en Drive (puede repetir la transcripción).`)) return;
    try {
      const r = await fetch('/editor/api/destino', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: p.id, carpetaSalida: p.salidaId, motor: otro }) });
      if (!r.ok) throw new Error('No he podido cambiarlo de motor.');
      S.servidor = await D.estadoServidor();
      aviso(`Hecho: a partir de ahora lo edita ${otro === 'mac' ? 'el Mac Mini' : 'el servidor'}.${e.error ? ' Pulsa «Reintentar» para que siga.' : ''}`, 'ok', 7000);
      pintarMotor(e);
    } catch (er) { fallo(er); }
  };
  function pintarMotor(e) {
    const mac = S.servidor?.mac, m = motorPedido(p);
    $('#bMotor').hidden = !mac || /lista/.test(e?.estado || '') && !e?.error;
    $('#bMotor').textContent = m === 'mac' ? 'Pasar al servidor' : 'Pasar al Mac Mini';
    $('#tMotor').innerHTML = !mac && m === 'servidor' ? '' : m === 'servidor' ? 'Se edita en el <b>servidor</b>.'
      : `Se edita en el <b>Mac Mini</b> <span class="punto ${mac?.conectado ? 'on' : ''}"></span> ${mac?.conectado ? (mac.trabajando === p.id ? 'trabajando en este pedido' : 'conectado') : '<span class="pe-aviso">no está conectado: el pedido espera a que se encienda (o pásalo al servidor)</span>'}`;
  }
  async function avisar(tipo) {
    await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, pedido: p.id, carpetaSalida: p.salidaId }) });
    try { const av = await D.asegurarCarpeta(await (await import('./estado.js')).carpeta('pedidos'), 'avisos'); await D.guardarArchivo(av.id, `${p.id} ${tipo} ${Date.now()}.json`, { tipo, pedido: p.id, salidaId: p.salidaId, cuando: new Date().toISOString() }, 'application/json', null); } catch { }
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
      $('#tEstado').textContent = e.estado || '—'; $('#tEstado').className = 'pe-est ' + claseEstado(e);
      $('#tFalta').textContent = e.restanteSeg != null ? minutos(e.restanteSeg) : '—';
      $('#tRetraso').textContent = tarda(p, e) ? 'El motor no ha respondido aún: avísame y lo miro.' : `Actualizado ${hace(e.actualizado)}. Puede ir hasta medio minuto por detrás.`;
      $('#bReint').hidden = !e.error;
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
    const vid = await idDe(esp);
    const que = esp.tipo === 'muestra' ? 'la muestra' : 'el corte';
    caja.innerHTML = `<section class="col ed-card turno"><h2>Te toca: aprueba ${que}</h2>
      ${vid ? `<video src="${medio(vid)}" controls preload="metadata" playsinline></video>` : '<p class="muted">El vídeo aún se está sincronizando con Drive…</p>'}
      ${esp.nota ? `<p>${esc(esp.nota)}</p>` : ''}
      <div class="fila"><button type="button" class="btn" id="tAprobar">Aprobar</button><button type="button" class="btn ghost" id="tCambios">Pedir cambios</button></div>
      <div id="tCambiosCaja" hidden><textarea id="tTexto" rows="3" placeholder="Qué quieres cambiar (p. ej., quita la toma del minuto 0:42, empieza por la frase del precio…)"></textarea><button type="button" class="btn" id="tEnviarCambios">Enviar los cambios</button></div>
    </section>`;
    $('#tAprobar').onclick = () => responder(esp, 'aprobado', '');
    $('#tCambios').onclick = () => { $('#tCambiosCaja').hidden = false; $('#tTexto').focus(); };
    $('#tEnviarCambios').onclick = () => { const t = $('#tTexto').value.trim(); if (!t) return aviso('Escribe qué quieres cambiar.', 'error'); responder(esp, 'cambios', t); };
  }
  async function responder(esp, decision, texto) {
    try {
      $$('#tuTurno button').forEach(b => b.disabled = true);
      const r = { tipo: esp.tipo, archivo: esp.archivo || esp.fileId || null, decision, texto, cuando: new Date().toISOString(), quien: S.servidor?.usuario || '' };
      // 1) respuesta en su propio archivo (no la pisa el motor); 2) también dentro de estado.json, como pide el pedido
      const f = await D.hijo(p.salidaId, 'respuestas.json');
      const prev = f ? await D.leerJSON(f.id).catch(() => ({ respuestas: [] })) : { respuestas: [] };
      prev.respuestas = [...(prev.respuestas || []), r];
      await D.guardarArchivo(p.salidaId, 'respuestas.json', prev, 'application/json', f?.id || null);
      const ef = await D.hijo(p.salidaId, 'estado.json');
      if (ef) { const e = await D.leerJSON(ef.id); e.respuestas = [...(e.respuestas || []), r]; e.ultimaRespuesta = r; await D.guardarArchivo(p.salidaId, 'estado.json', e, 'application/json', ef.id); }
      await avisar('aprobacion');
      aviso(decision === 'aprobado' ? 'Aprobado. El motor sigue.' : 'Cambios enviados. El motor los aplica y te lo vuelve a enseñar.', 'ok');
      $('#tuTurno').innerHTML = `<section class="col ed-card turno hecho"><b>${decision === 'aprobado' ? '✓ Aprobado' : '✓ Cambios enviados'}</b> <span class="muted">Esperando al motor…</span></section>`;
    } catch (e) { fallo(e); $$('#tuTurno button').forEach(b => b.disabled = false); }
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
