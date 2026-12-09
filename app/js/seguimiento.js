// Panel de seguimiento (6-dic, pedido de Pascual: «hay muchos huecos en muchas acciones que se quedan paradas, sin saber si lo
// has hecho o no»). Tarjetas abajo a la derecha que dicen, paso a paso, qué está pasando: guardar, avisar al motor, que el
// motor lo recoja, qué está haciendo y cuándo está listo (o el error y qué hacer). Comunes al Revisor y al Editor; se
// guardan en localStorage, así que siguen al recargar o al pasar del Revisor al Editor.
const CLAVE = 'avania-seguimientos';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const leerTodos = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };
const guardarTodos = l => { try { localStorage.setItem(CLAVE, JSON.stringify(l.slice(-6))); } catch { } };
const vivos = new Map();   // id → { s (datos), el, t (temporizador) }

// 7-dic (Pascual: «el panel tapa el botón de abajo a la derecha»): arriba a la derecha y se puede encoger entero a una
// pastilla pequeña (`avania-seguimientos-min`); al empezar uno nuevo se vuelve a abrir.
const CLAVE_MIN = 'avania-seguimientos-min';
const estaMin = () => { try { return localStorage.getItem(CLAVE_MIN) === '1'; } catch { return false; } };
function ponerMin(si) { try { localStorage.setItem(CLAVE_MIN, si ? '1' : '0'); } catch { } resumen(); }
function caja() {
  let c = document.getElementById('seguimientos');
  if (!c) {
    c = document.createElement('div'); c.id = 'seguimientos'; c.setAttribute('aria-live', 'polite');
    c.innerHTML = '<button type="button" class="sg-pill" title="Ver el seguimiento" aria-label="Ver el seguimiento"></button>';
    c.firstChild.onclick = () => ponerMin(false);
    document.body.appendChild(c);
  }
  return c;
}
function resumen() {
  const c = caja(), l = [...vivos.values()].map(v => v.s), vanN = l.filter(s => !s.fin).length, mal = l.some(s => s.fin === 'mal');
  c.classList.toggle('min', estaMin() && l.length > 0);
  c.hidden = !l.length;
  c.firstChild.innerHTML = `${vanN ? ICONO.va : mal ? ICONO.mal : ICONO.ok}<span>${vanN ? `${vanN} en marcha` : mal ? 'Con error' : 'Hecho'}</span>`;
}
function guardar(s) { const l = leerTodos().filter(x => x.id !== s.id); l.push(s); guardarTodos(l); }
function quitar(id) { guardarTodos(leerTodos().filter(x => x.id !== id)); const v = vivos.get(id); if (v) { clearTimeout(v.t); v.el.remove(); vivos.delete(id); } resumen(); }

const ICONO = { espera: '<i class="sg-i espera"></i>', va: '<i class="sg-i va"></i>', ok: '<i class="sg-i ok">✓</i>', mal: '<i class="sg-i mal">✕</i>', aviso: '<i class="sg-i aviso">!</i>' };
function pintar(s) {
  let v = vivos.get(s.id);
  if (!v) {
    const el = document.createElement('section'); el.className = 'sg-card'; el.dataset.id = s.id;
    caja().appendChild(el); v = { s, el, t: null }; vivos.set(s.id, v);
  }
  v.s = s;
  const fin = s.fin, total = s.pasos.length, hechos = s.pasos.filter(p => p.estado === 'ok').length;
  v.el.className = `sg-card ${fin ? 'fin-' + fin : ''} ${s.plegado ? 'plegado' : ''}`;
  v.el.innerHTML = `
    <header><span class="sg-est">${fin === 'ok' ? ICONO.ok : fin === 'mal' ? ICONO.mal : ICONO.va}</span>
      <b title="${esc(s.titulo)}">${esc(s.titulo)}</b>
      <span class="sg-n">${fin ? '' : `${hechos}/${total}`}</span>
      <button type="button" class="sg-b" data-a="min" title="Encoger el panel" aria-label="Encoger el panel">–</button>
      <button type="button" class="sg-b" data-a="plegar" title="${s.plegado ? 'Desplegar' : 'Plegar'}" aria-label="${s.plegado ? 'Desplegar' : 'Plegar'}">${s.plegado ? '▴' : '▾'}</button>
      <button type="button" class="sg-b" data-a="cerrar" title="Cerrar" aria-label="Cerrar">×</button></header>
    <ol class="sg-pasos">${s.pasos.map(p => `<li class="${p.estado}">${ICONO[p.estado] || ICONO.espera}<span><b>${esc(p.texto)}</b>${p.detalle ? `<small>${esc(p.detalle)}</small>` : ''}</span></li>`).join('')}</ol>
    ${s.resultado ? `<p class="sg-res ${fin || ''}">${esc(s.resultado)}</p>` : ''}
    ${s.enlace && decodeURIComponent(location.pathname + location.hash) !== s.enlace.url ? `<a class="sg-enlace" href="${esc(s.enlace.url)}">${esc(s.enlace.texto)}</a>` : ''}`;
  v.el.querySelector('[data-a=cerrar]').onclick = () => {
    if (!s.fin && s.salidaId && !confirm('¿Cerrar el seguimiento? El trabajo sigue igual; solo dejas de verlo aquí.')) return;
    quitar(s.id);
  };
  v.el.querySelector('[data-a=plegar]').onclick = () => { s.plegado = !s.plegado; guardar(s); pintar(s); };
  v.el.querySelector('[data-a=min]').onclick = () => ponerMin(true);
  resumen();
}

/**
 * Empieza un seguimiento. pasos: [{ texto }]. Devuelve { paso(i, estado, detalle), terminar(fin, texto), seguirMotor(opc) }.
 * estado: espera | va | ok | mal | aviso.
 */
export function seguimiento({ titulo, pasos, enlace = null }) {
  const s = { id: 'sg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo, inicio: Date.now(), enlace,
    pasos: pasos.map((p, i) => ({ texto: typeof p === 'string' ? p : p.texto, estado: i === 0 ? 'va' : 'espera', detalle: '' })), fin: null, resultado: '' };
  guardar(s); ponerMin(false); pintar(s);
  const api = {
    id: s.id,
    paso(i, estado, detalle = '') {
      Object.assign(s.pasos[i], { estado, detalle });
      if (estado === 'ok' && s.pasos[i + 1]?.estado === 'espera' && !s.motor) s.pasos[i + 1].estado = 'va';
      guardar(s); pintar(s); return api;
    },
    terminar(fin, texto = '') {
      s.fin = fin; s.resultado = texto;
      for (const p of s.pasos) if (p.estado === 'va') p.estado = fin === 'ok' ? 'ok' : 'mal';
      guardar(s); pintar(s);
      if (fin === 'ok' && !s.salidaId) setTimeout(() => { const x = leerTodos().find(y => y.id === s.id); if (x && x.fin === 'ok' && !x.plegado) quitar(s.id); }, 9000);   // lo sencillo se va solo
      return api;
    },
    /** Desde aquí lo sigue el motor: pasos «avisado», «lo recoge», «trabajando» y el resultado. */
    seguirMotor({ pedido, salidaId, aviso, parada = null, tipo = 'aprobacion' }) {
      Object.assign(s, { pedido, salidaId, aviso, parada, tipo, motor: true, base: null });
      const desde = s.pasos.length;
      s.pasos.push({ texto: 'Aviso al motor', estado: aviso ? 'ok' : 'mal', detalle: aviso ? 'Avisado; comprobando la cola…' : 'No ha llegado' }, { texto: 'El motor lo recoge', estado: 'va', detalle: '' }, { texto: 'Trabajando', estado: 'espera', detalle: '' });
      s.desde = desde;
      guardar(s); pintar(s); vigilar(s.id); return api;
    },
  };
  return api;
}

// ───────── Lo que hace el motor (consulta /editor/api/seguimiento cada 3 s) ─────────
const claveParada = e => e ? `${e.tipo}|${e.archivo || ''}|${e.version ?? ''}` : '';
const QUE = { corte: 'El corte está listo: apruébalo en el Editor', muestra: 'La muestra está lista: apruébala en el Editor', revision: 'Correcciones aplicadas: revísalas y pulsa «Generar» en el Editor' };
async function vigilar(id) {
  const v = vivos.get(id); if (!v) return;
  const s = v.s; if (s.fin) return;
  let d = null;
  try {
    const r = await fetch(`/editor/api/seguimiento?salidaId=${encodeURIComponent(s.salidaId)}&pedido=${encodeURIComponent(s.pedido || '')}&aviso=${encodeURIComponent(s.aviso || '')}`, { cache: 'no-store' });
    if (r.ok) d = await r.json();
  } catch { }
  if (!vivos.has(id)) return;
  if (d) actualizar(s, d);
  guardar(s); pintar(s);
  if (!s.fin) v.t = setTimeout(() => vigilar(id), document.hidden ? 10000 : 3000);
}
function actualizar(s, d) {
  const i = s.desde, [pAv, pRec, pTrab] = [s.pasos[i], s.pasos[i + 1], s.pasos[i + 2]], e = d.estado;
  // El estado que había al pulsar no cuenta (p. ej., el error viejo al reintentar): solo lo que cambia después
  if (!s.base && e) s.base = { versiones: e.versiones, parada: claveParada(e.esperaAprobacion), actualizado: e.actualizado || null };
  const nuevo = !!e?.actualizado && Date.parse(e.actualizado) > s.inicio - 5000 && e.actualizado !== s.base?.actualizado;
  if (e?.pedido && (!s.enlace || s.enlace.url !== `/editor/#pedido/${e.pedido}`) && s.salidaId) s.enlace = { url: `/editor/#pedido/${e.pedido}`, texto: 'Ver el pedido en el Editor' };
  // 1) aviso
  if (d.donde === 'espera' || (d.pausado && d.motor === 'servidor' && d.donde === 'cola')) Object.assign(pAv, { estado: 'aviso', detalle: 'El motor está en pausa: lo hará cuando lo reanudes (Ajustes del Editor).' });
  else if (d.motor !== 'servidor' && !d.conectado && d.donde === 'cola') Object.assign(pAv, { estado: 'aviso', detalle: `«${d.nombreMotor}» no está conectado: empezará en cuanto se encienda.` });
  else Object.assign(pAv, { estado: 'ok', detalle: d.motor === 'servidor' ? 'En la cola del servidor' : `Mandado a «${d.nombreMotor}»` });
  // 2) ¿lo ha recogido?
  const empezado = d.esEste || d.donde === 'recogido' || (nuevo && e?.puesto?.estado === 'activo');
  if (empezado) Object.assign(pRec, { estado: 'ok', detalle: d.esEste || nuevo ? '' : 'Recibido; espera su turno' });
  else if (d.donde === 'cola') Object.assign(pRec, { estado: 'va', detalle: d.trabajando ? `Ahora está con «${d.trabajando}»; este va después${d.delante ? ` (${d.delante} delante)` : ''}` : d.delante ? `Esperando su turno (${d.delante} delante)` : 'Esperando su turno…' });
  // 3) trabajando
  if (empezado && (d.esEste || nuevo)) {
    const p = e?.puesto;
    Object.assign(pTrab, { estado: 'va', detalle: p?.linea ? `${p.linea}${p.porcentaje != null && !/%/.test(p.linea) ? ` · ${p.porcentaje} %` : ''}` : (e?.estado || 'En marcha…') });
  } else if (empezado) Object.assign(pTrab, { estado: 'va', detalle: 'Esperando a que el motor termine lo que tiene delante' });
  // 4) ¿ha terminado?
  const fallo = d.donde === 'fallido' || (nuevo && e?.error);
  if (d.cancelado || e?.estado === 'Cancelado') return terminar(s, 'mal', 'El pedido está cancelado.');
  if (fallo) return terminar(s, 'mal', e?.error ? `${e.error.texto}${e.error.queHacer ? ' · ' + e.error.queHacer : ''}` : 'El motor no ha podido terminarlo. Mira el pedido en el Editor y pulsa «Reintentar».');
  if (!e || !s.base) return;
  if (nuevo && e.versiones > s.base.versiones) return terminar(s, 'ok', `Versión ${e.versiones} lista. Ábrela en el Revisor desde el Editor.`);
  const k = claveParada(e.esperaAprobacion);
  if (nuevo && e.esperaAprobacion && k !== s.base.parada && k !== claveParada(s.parada)) return terminar(s, 'ok', QUE[e.esperaAprobacion.tipo] || 'Listo: te toca a ti en el Editor.');
  if (nuevo && !d.esEste && /lista/i.test(e.estado || '') && !e.esperaAprobacion && d.donde === 'recogido' && !['correcciones', 'estilo'].includes(s.tipo) && Date.now() - s.inicio > 15000) return terminar(s, 'ok', e.estado);
}
function terminar(s, fin, texto) {
  s.fin = fin; s.resultado = texto;
  for (const p of s.pasos) if (p.estado === 'va' || p.estado === 'espera') p.estado = fin === 'ok' ? 'ok' : (p.estado === 'va' ? 'mal' : 'espera');
}

/** Botón ocupado: lo desactiva con una ruedita y un texto («Guardando…») hasta que acabe fn. */
export async function ocupado(btn, texto, fn) {
  if (!btn || btn.dataset.ocupado) return;
  const antes = btn.innerHTML; btn.dataset.ocupado = '1'; btn.disabled = true; btn.classList.add('btn-ocupado');
  btn.innerHTML = `<i class="sg-i va"></i>${esc(texto)}`;
  try { return await fn(); }
  finally { if (btn.isConnected) { btn.innerHTML = antes; btn.disabled = false; btn.classList.remove('btn-ocupado'); } delete btn.dataset.ocupado; }
}

/** Al cargar la página: vuelven los seguimientos que estaban abiertos (los de hace más de un día, fuera). */
export function reanudar() {
  const l = leerTodos().filter(s => Date.now() - s.inicio < 24 * 3600e3);
  guardarTodos(l);
  for (const s of l) { pintar(s); if (s.motor && !s.fin) vigilar(s.id); }
  window.addEventListener('storage', ev => {   // otra pestaña (el Revisor y el Editor abiertos a la vez)
    if (ev.key !== CLAVE) return;
    const ids = new Set(leerTodos().map(s => s.id));
    for (const id of [...vivos.keys()]) if (!ids.has(id)) quitar(id);
    for (const s of leerTodos()) if (!vivos.has(s.id)) { pintar(s); if (s.motor && !s.fin) vigilar(s.id); }
  });
}
