// Avania Reels · Editor · núcleo: menú, vistas, Ajustes, conexión con Google Drive.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { S, $, $$, esc, aviso, fallo, cargarAjustes, guardarAjustes, cargarLibs, cargarBorrador, ponerCambio, AJUSTES_BASE, guardarClientes, cache, aplicarAjustes } from './estado.js';
import * as P from './pedido.js';
import * as L from './librerias.js';
import * as Pd from './pedidos.js';
import { reanudar, ocupado } from '/js/seguimiento.js';
import { vistaPlantillas } from './plantillas.js';
import { vistaCambio, VISTAS_CAMBIO, avisoCambio } from './cambio.js';

const VISTAS = {
  pedidos: Pd.vistaPedidos, pedido: Pd.vistaDetalle, nuevo: P.vistaNuevo, cambiar: vistaCambio,
  plantillas: vistaPlantillas, estilos: L.vistaEstilos, letras: L.vistaLetras, colores: L.vistaColores, iconos: L.vistaIconos, musica: L.vistaMusica, looks: P.vistaLooks,
  ajustes: vistaAjustes,
};
let vistaActual = null;
let libsListas = Promise.resolve();

export function ir(v) { if (location.hash !== '#' + v) location.hash = v; else pintar(); }
window.addEventListener('hashchange', pintar);
async function pintar() {
  const [v, arg] = (location.hash.slice(1) || 'pedidos').split('/');
  const nombre = VISTAS[v.split('?')[0]] ? v.split('?')[0] : 'pedidos';
  vistaActual?.salir?.();
  // Cambiar el estilo de un pedido enviado (9-dic): solo dentro de su resumen y de los menús; al salir de ahí, se deja
  if (S.cambio && !VISTAS_CAMBIO.includes(nombre)) ponerCambio(null);
  S.enCambio = !!S.cambio && VISTAS_CAMBIO.includes(nombre);
  document.body.classList.toggle('en-cambio', S.enCambio);
  $$('#menu [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === nombre || (nombre === 'pedido' && b.dataset.v === 'pedidos')));
  const caja = $('#vista'); caja.scrollTop = 0;
  document.body.classList.remove('sideopen');
  // Las librerías (estilos, clientes…) solo hacen falta fuera de Pedidos: la lista y la sala no las esperan
  if (!['pedidos', 'pedido'].includes(nombre)) await libsListas;
  try { vistaActual = (await VISTAS[nombre](caja, decodeURIComponent(arg || ''))) || null; }
  catch (e) { fallo(e); }
  avisoCambio(S.enCambio && nombre !== 'cambiar');
  P.pintarBarra(['nuevo', 'cambiar', 'plantillas', 'estilos', 'letras', 'colores', 'iconos', 'musica', 'looks'].includes(nombre));
  P.pintarSeleccion();
}
export { pintar };

// ───────── Menú (igual que el Revisor) ─────────
function enlazarMenu() {
  const html = document.documentElement;
  $('#sideToggle').onclick = () => {
    const min = !html.classList.contains('side-min');
    html.classList.toggle('side-min', min);
    try { localStorage.setItem('revisor-menu-plegado', min ? '1' : '0'); } catch { }
    marcarTema();
  };
  $('#menuBtn').onclick = () => document.body.classList.add('sideopen');
  $('#sideBack').onclick = () => document.body.classList.remove('sideopen');
  $$('#menu [data-v]').forEach(b => b.onclick = () => ir(b.dataset.v));
  $('#menuAcct').onclick = () => ir('ajustes');
  $('#grpPedido').onclick = () => { const a = $('#grpPedido').getAttribute('aria-expanded') !== 'true'; $('#grpPedido').setAttribute('aria-expanded', String(a)); $('#subPedido').hidden = !a; };
  $('#menuLogout').onclick = async () => { try { await fetch('/acceso/salir', { method: 'POST' }); } catch { } location.replace('/entrar'); };
  // Tema: el mismo selector que el Revisor
  $('#temaSel').addEventListener('click', e => {
    const b = e.target.closest('[data-tema]'); if (!b) return;
    const orden = ['light', 'dark', 'auto'], actual = temaActual();
    const plegado = html.classList.contains('side-min') && !document.body.classList.contains('sideopen');
    ponerTema(plegado && b.dataset.tema === actual ? orden[(orden.indexOf(actual) + 1) % 3] : b.dataset.tema);
  });
  addEventListener('storage', e => { if (e.key === 'revisor-tema') { const t = e.newValue; t === 'light' || t === 'dark' ? html.setAttribute('data-theme', t) : html.removeAttribute('data-theme'); marcarTema(); } });
  marcarTema();
}
const temaActual = () => { const t = document.documentElement.getAttribute('data-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; };
function ponerTema(t) {
  t === 'light' || t === 'dark' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme');
  try { t === 'auto' ? localStorage.removeItem('revisor-tema') : localStorage.setItem('revisor-tema', t); } catch { }
  marcarTema();
}
function marcarTema() {
  const t = temaActual(), n = { light: 'Claro', dark: 'Oscuro', auto: 'Sistema' };
  $$('#temaSel [data-tema]').forEach(b => { const on = b.dataset.tema === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.title = on ? 'Tema: ' + n[t] : n[b.dataset.tema]; });
}

// ───────── Estado de la conexión ─────────
export async function refrescarConexion() {
  // Estado del servidor y acceso a Drive a la vez (antes, uno detrás de otro)
  const [sv, tk] = await Promise.all([D.estadoServidor(), D.token().then(() => true, () => false)]);
  S.servidor = sv; S.servidorT = Date.now();
  S.drive = !!(S.servidor.conectadas.length && tk);
  pintarCuenta();
  if (S.drive) {
    const c = cache.leer(), raizMotor = S.servidor.motor.raiz || null;
    S.raiz = raizMotor || c.raiz || null;
    // La raíz se comprueba a la vez que se leen los ajustes (con su id de la última vez)
    const [f] = await Promise.all([S.raiz ? D.info(S.raiz).catch(() => null) : null, S.raiz ? cargarAjustes(c.raiz === S.raiz ? c.ajustesId : null).catch(() => null) : null]);
    if (S.raiz && (!f || f.trashed)) S.raiz = null;   // la raíz guardada ya no existe
    if (!S.raiz) { const g = await D.porRuta('Avania Reels').catch(() => null); if (g) S.raiz = g.id; await cargarAjustes(); }
    cache.poner({ servidor: S.servidor, raiz: S.raiz });
  } else S.ajustes = S.ajustes || AJUSTES_BASE();
}
function pintarCuenta() {
  $('#menuUser').textContent = S.drive ? D.cuenta() : S.servidor.clienteGoogle ? 'sin conectar' : 'falta configurarlo';
  $('#menuAv').textContent = S.drive ? (D.cuenta()[0] || 'G').toUpperCase() : 'G';
  const m = S.servidor.motor;
  $('#vivo').classList.toggle('on', S.drive && !m.pausado);
  $('#vivoTxt').textContent = !S.drive ? 'Drive sin conectar' : m.pausado ? 'motor en pausa' : 'motor activo';
}
export function avisoSinDrive(caja, que = 'esto') {
  if (S.drive) return false;
  caja.insertAdjacentHTML('afterbegin', `<div class="ed-nota alerta"><b>Falta conectar Google Drive.</b> Para ${esc(que)} necesito entrar en tu Drive. <a href="#ajustes">Ve a Ajustes</a> y sigue los pasos.</div>`);
  return true;
}

// ───────── Ajustes: motor en el Mac Mini ─────────
const INSTALAR_MAC = 'curl -fsSL https://raw.githubusercontent.com/Avania-drive/Avania-reels/main/deploy/instalar-mac.sh | bash';
const haceTxt = iso => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1000; return s < 90 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : 'el ' + new Date(iso).toLocaleDateString('es-ES'); };
let vigiaMac = null;
function pintarMac() {
  const caja = $('#macEstado'); if (!caja) return;
  const lista = S.servidor?.equipos || [];
  caja.innerHTML = `
    <p class="muted">El motor puede trabajar también en tus Mac (Mac Mini, MacBook…), que van más rápido que el servidor. En cada pedido eliges dónde se edita; las aprobaciones y las correcciones van al mismo equipo que su pedido.</p>
    ${lista.length ? `<div class="ed-equipos">${lista.map(e => `
      <div class="ed-equipo"><div><span class="punto ${e.conectado ? 'on' : ''}"></span><b>${esc(e.nombre)}</b>:
        ${e.conectado ? (e.trabajando ? `conectado, editando «${esc(e.trabajando)}»` : 'conectado y esperando pedidos') : `desconectado${e.visto ? ' (última vez ' + haceTxt(e.visto) + ')' : ''}; sus pedidos esperan a que se encienda`}.
        ${e.enCola ? ` Avisos esperando: ${e.enCola}.` : ''}${e.conectado && !e.actualizado ? ' Poniéndose al día con la última versión.' : ''}
        ${e.ultimo ? `<div class="muted peq">Último trabajo: ${esc(e.ultimo.pedido)} · ${e.ultimo.bien ? 'bien' : 'con un problema'} · ${haceTxt(e.ultimo.cuando)}</div>` : ''}</div>
        <button type="button" class="btn ghost peq" data-quitar="${esc(e.id)}" data-nombre="${esc(e.nombre)}">Quitar</button></div>`).join('')}</div>` : ''}
    <div class="fila"><button type="button" class="btn ${lista.length ? 'ghost' : ''}" id="macCodigo">${lista.length ? 'Añadir otro Mac' : 'Añadir un Mac'}</button></div>
    <p class="muted peq">Para volver a emparejar un Mac que ya está en la lista, haz lo mismo en ese Mac: se reconoce por su nombre y no se duplica.</p>`;
  $('#macCodigo').onclick = async () => {
    try {
      const r = await fetch('/editor/api/equipos/codigo', { method: 'POST' }); const d = await r.json();
      if (!r.ok) throw new Error('No he podido crear el código.');
      const pasos = $('#macPasos'); pasos.hidden = false;
      pasos.innerHTML = `<ol class="ed-pasos">
        <li>En el Mac, abre el <b>Terminal</b> (pulsa ⌘ + espacio, escribe «Terminal» y pulsa Intro).</li>
        <li>Copia esta orden, pégala en el Terminal y pulsa Intro:<div class="ed-orden"><code id="macOrden">${esc(INSTALAR_MAC)}</code><button type="button" class="btn ghost peq" id="macCopiar">Copiar</button></div>
          <span class="muted peq">Si te dice que falta Homebrew, instálalo con la orden de brew.sh (y las dos líneas de «Next steps» que te enseña al final) y vuelve a pegar esta.</span></li>
        <li>Cuando te pida el código, escribe: <b class="ed-codigo">${esc(d.codigo)}</b> <span class="muted peq">(vale ${d.minutos} minutos y solo una vez)</span></li>
        <li>Si ese Mac ya tenía el motor y quieres emparejarlo otra vez, añade <code>-s -- --emparejar</code> al final de la orden: <code>… | bash -s -- --emparejar</code>.</li>
        <li>Al final te preguntará si el Mac puede quedarse sin dormir y, si hace falta, te dirá que inicies sesión en Claude: escribe <code>claude</code>, dentro <code>/login</code>, y al terminar <code>/exit</code>.</li>
        <li>Aquí verás «conectado» en cuanto el Mac esté listo.</li></ol>`;
      $('#macCopiar').onclick = async () => { try { await navigator.clipboard.writeText(INSTALAR_MAC); aviso('Orden copiada.', 'ok'); } catch { aviso('Selecciona la orden y cópiala a mano.', 'error'); } };
      // Mientras estás en esta pantalla, mira cada 5 s si se ha emparejado y conectado un Mac
      clearInterval(vigiaMac);
      const antes = new Map((S.servidor?.equipos || []).map(e => [e.id, e.alta]));
      vigiaMac = setInterval(async () => {
        if (!$('#macEstado')) return clearInterval(vigiaMac);
        const sv = await D.estadoServidor().catch(() => null); if (!sv) return;
        const nuevo = (sv.equipos || []).find(e => e.conectado && antes.get(e.id) !== e.alta);
        if (nuevo) { clearInterval(vigiaMac); S.servidor = sv; $('#macPasos').hidden = true; pintarMac(); aviso(`✓ «${nuevo.nombre}» conectado.`, 'ok', 8000); }
      }, 5000);
      setTimeout(() => clearInterval(vigiaMac), 20 * 60e3);
    } catch (e) { fallo(e); }
  };
  $$('[data-quitar]', caja).forEach(b => b.onclick = async () => {
    if (!confirm(`¿Quitar «${b.dataset.nombre}»? Dejará de recibir pedidos y lo que tuviera pendiente pasa al servidor. Para volver a usarlo, tendrás que emparejarlo otra vez.`)) return;
    await fetch('/editor/api/equipos/quitar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.dataset.quitar }) });
    S.servidor = await D.estadoServidor(); pintarMac(); aviso(`«${b.dataset.nombre}» quitado. Sus pedidos pendientes pasan al servidor.`, 'ok');
  });
}

// ───────── Ajustes ─────────
// «2 · Carpetas» plegable (7-dic, Pascual). Se recuerda en este navegador; sin elección: abierto solo si falta Drive o la raíz
function carpetasAbiertas() {
  let v = null; try { v = localStorage.getItem('editor-ajustes-carpetas'); } catch { }
  return v === null ? !(S.drive && S.raiz) : v === '1';
}
async function vistaAjustes(caja) {
  const sv = S.servidor || {};
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const g = q.get('google');
  if (g) {
    const [que, quien] = g.split(':');
    const txt = { ok: `Google Drive conectado con ${quien}.`, cancelado: 'Has cancelado la conexión con Google.', caducado: 'La conexión ha tardado demasiado. Vuelve a pulsar «Conectar con Google».', 'no-permitida': `La cuenta ${quien} no está en la lista de cuentas permitidas.`, 'sin-drive': 'Google no ha dado permiso para Drive: marca la casilla de Drive al conectar.', error: 'Google no ha aceptado la conexión. Revisa el ID de cliente y la clave.', 'sin-cliente': 'Falta el ID de cliente.' }[que] || g;
    aviso(txt, que === 'ok' ? 'ok' : 'error', 9000);
    history.replaceState(null, '', '#ajustes');
    if (que === 'ok') { await refrescarConexion(); }
  }
  if (!S.ajustes) S.ajustes = AJUSTES_BASE();
  const aj = S.ajustes;
  caja.innerHTML = `
  <div class="ed-cab"><h1>Ajustes</h1><p class="muted">Dónde vive cada cosa. Por defecto, todo dentro de la carpeta «Avania Reels» de tu Google Drive. Se guarda en <b>ajustes.json</b> dentro de la raíz, y el motor usa exactamente estas rutas.</p></div>

  <section class="col ed-card">
    <h2>1 · Google Drive</h2>
    ${sv.clienteGoogle ? `
      <p>${S.drive ? `<span class="ok-txt">✓ Conectado con <b>${esc(D.cuenta())}</b>.</span> La web sube los brutos a Drive y el motor lee y escribe con este permiso.` : 'Falta conectar tu cuenta de Google.'}</p>
      <div class="fila"><a class="btn" href="/editor/api/google/conectar">${S.drive ? 'Volver a conectar' : 'Conectar con Google'}</a>
      ${S.drive ? `<button type="button" class="btn ghost" id="gDesc">Desconectar</button>` : ''}
      <button type="button" class="btn ghost" id="gCambiarCliente">Cambiar ID de cliente</button></div>` : ''}
    <div id="gCliente" ${sv.clienteGoogle ? 'hidden' : ''}>
      <p>Pega aquí los dos datos del «ID de cliente OAuth» que has creado en Google Cloud. La clave secreta se queda guardada en el servidor y no se vuelve a enseñar nunca.</p>
      <div class="ed-grid2"><label>ID de cliente<input id="gId" placeholder="123…-abc.apps.googleusercontent.com" autocomplete="off" value="${esc(sv.clientId || '')}"></label>
      <label>Clave secreta del cliente<input id="gSecreto" type="password" placeholder="GOCSPX-…" autocomplete="new-password"></label></div>
      <button type="button" class="btn" id="gGuardar">Guardar</button>
    </div>
    <details class="ed-det"><summary>Cuentas de Google que pueden conectar (${(sv.cuentas || []).length})</summary>
      <p class="muted">Una por línea. pascual.vila@avania.es siempre está.</p>
      <textarea id="gCuentas" rows="3">${esc((sv.cuentas || []).join('\n'))}</textarea>
      <button type="button" class="btn ghost" id="gCuentasOk">Guardar cuentas</button>
    </details>
  </section>

  <details class="col ed-card aj-plegable" id="ajCarpetas" ${carpetasAbiertas() ? 'open' : ''}>
    <summary><span class="ar-flecha" aria-hidden="true"></span><h2>2 · Carpetas</h2><span class="muted peq aj-resumen">${K.RUTAS.length} rutas${S.raiz ? ' · raíz elegida' : ''}</span></summary>
    ${!S.drive ? '<p class="muted">Conecta Google Drive para elegir y comprobar las carpetas.</p>' : ''}
    <div class="ed-tabla rutas">
      <div class="th"><span>Ruta</span><span>Para qué</span><span>Dónde</span><span>Carpeta</span><span>Estado</span></div>
      ${K.RUTAS.map(r => { const x = aj.rutas[r.k] || {}; return `
      <div class="tr" data-k="${r.k}"><b>${esc(r.nombre)}</b><span class="muted">${esc(r.para)}</span>
        <select class="rTipo" ${r.k === 'raiz' ? 'disabled' : ''}><option value="drive" ${x.tipo !== 'local' ? 'selected' : ''}>Google Drive</option><option value="local" ${x.tipo === 'local' ? 'selected' : ''}>Carpeta del servidor</option></select>
        <span class="rDonde"><input class="rRuta" value="${esc(x.ruta || r.def)}" title="${x.id ? 'Carpeta elegida en Drive' : 'Ruta dentro de tu Drive'}"><button type="button" class="ctl rElegir" title="Elegir carpeta en Drive o pegar enlace">…</button></span>
        <span class="rEst" title="Pulsa «Comprobar»">·</span></div>`; }).join('')}
    </div>
    <div class="fila"><button type="button" class="btn" id="rCrear" ${S.drive ? '' : 'disabled'}>Crear estructura en Drive</button>
      <button type="button" class="btn ghost" id="rComprobar" ${S.drive ? '' : 'disabled'}>Comprobar</button>
      <button type="button" class="btn ghost" id="rGuardar" ${S.drive && S.raiz ? '' : 'disabled'}>Guardar ajustes</button></div>
    <p class="muted peq">«Carpeta del servidor» solo la usa el motor (está en el servidor de AVANIA); la web la enseña como texto.</p>
  </details>

  <section class="col ed-card">
    <h2>3 · Clientes</h2>
    <p class="muted">La misma lista que en el Revisor. Uno por línea.</p>
    <textarea id="cLista" rows="5">${esc(S.clientes.join('\n'))}</textarea>
    <button type="button" class="btn ghost" id="cGuardar">Guardar clientes</button>
  </section>

  <section class="col ed-card">
    <h2>4 · Motor y sala de edición</h2>
    <p>El motor monta los vídeos en el servidor de AVANIA (o en uno de tus Mac, si lo eliges en el pedido) y empieza solo cuando envías un pedido o apruebas algo. Ahora está <b>${sv.motor?.pausado ? 'en pausa' : 'activo'}</b>.${sv.avisosEnCola ? ` Avisos en cola: ${sv.avisosEnCola}.` : ''}</p>
    <div class="fila"><button type="button" class="btn ${sv.motor?.pausado ? '' : 'ghost'}" id="mPausa">${sv.motor?.pausado ? 'Activar el motor' : 'Pausar el motor'}</button></div>
    <label class="ed-check"><input type="checkbox" id="aSencillo" ${aj.sencillo ? 'checked' : ''}> Modo sencillo: sala de edición sin animaciones (por si un día va lento)</label>
  </section>

  <section class="col ed-card" id="secMac">
    <h2>5 · Motor en tus Mac</h2>
    <div id="macEstado"></div>
    <div id="macPasos" hidden></div>
  </section>`;
  pintarMac();
  $('#ajCarpetas').ontoggle = e => { try { localStorage.setItem('editor-ajustes-carpetas', e.target.open ? '1' : '0'); } catch { } };

  $('#gCambiarCliente')?.addEventListener('click', () => { $('#gCliente').hidden = false; });
  $('#gGuardar').onclick = async () => {
    const r = await fetch('/editor/api/google/cliente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: $('#gId').value.trim(), clientSecret: $('#gSecreto').value.trim() }) });
    const d = await r.json(); if (!r.ok) return aviso(d.error, 'error', 8000);
    aviso('Guardado. Ahora pulsa «Conectar con Google».', 'ok'); await refrescarConexion(); pintar();
  };
  $('#gDesc')?.addEventListener('click', async () => {
    if (!confirm('¿Desconectar Google Drive? El motor dejará de poder trabajar hasta que vuelvas a conectar.')) return;
    await fetch('/editor/api/google/desconectar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: D.cuenta() }) });
    location.reload();
  });
  $('#gCuentasOk').onclick = async () => {
    const r = await fetch('/editor/api/cuentas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lista: $('#gCuentas').value.split(/[\s,;]+/) }) });
    const d = await r.json(); $('#gCuentas').value = d.cuentas.join('\n'); aviso('Cuentas guardadas.', 'ok');
  };
  $('#cGuardar').onclick = ev => ocupado(ev.currentTarget, 'Guardando…', async () => { const l = [...new Set($('#cLista').value.split('\n').map(s => s.trim()).filter(Boolean))]; await guardarClientes(l); aviso('Clientes guardados (también en el Revisor).', 'ok'); });
  $('#mPausa').onclick = ev => ocupado(ev.currentTarget, sv.motor?.pausado ? 'Reanudando…' : 'Pausando…', async () => { await fetch('/editor/api/motor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pausado: !sv.motor?.pausado }) }); await refrescarConexion(); aviso(sv.motor?.pausado ? 'Motor reanudado.' : 'Motor en pausa: los avisos esperan hasta que lo reanudes.', 'ok'); pintar(); });
  $('#aSencillo').onchange = async e => {
    aj.sencillo = e.target.checked; document.documentElement.classList.toggle('ed-sencillo', aj.sencillo);
    try { localStorage.setItem('editor-sencillo', aj.sencillo ? '1' : '0'); } catch { }
    if (S.drive && S.raiz) guardarAjustes().catch(fallo);
  };

  const leerTabla = () => { for (const tr of $$('.rutas .tr')) { const k = tr.dataset.k, x = aj.rutas[k] || (aj.rutas[k] = {}); const ruta = $('.rRuta', tr).value.trim(); if (ruta !== x.ruta) x.id = k === 'raiz' ? x.id : null; x.ruta = ruta; x.tipo = $('.rTipo', tr).value; } };
  $$('.rutas .tr').forEach(tr => {
    $('.rElegir', tr).onclick = async () => {
      if (!S.drive) return aviso('Conecta Google Drive primero.', 'error');
      const f = await elegirCarpeta(K.RUTAS.find(r => r.k === tr.dataset.k).nombre); if (!f) return;
      const x = aj.rutas[tr.dataset.k]; x.tipo = 'drive'; x.id = f.id; x.ruta = f.ruta; $('.rRuta', tr).value = f.ruta; $('.rTipo', tr).value = 'drive';
      S.ids[tr.dataset.k] = f.id;
      if (tr.dataset.k === 'raiz') { S.raiz = f.id; if (await fijarRaiz(f.id)) return; }
      $('#rGuardar').disabled = false;
    };
  });
  $('#rCrear').onclick = async () => {
    leerTabla();
    const b = $('#rCrear'); b.disabled = true; b.textContent = 'Creando…';
    try {
      if (!S.raiz) { const f = await D.porRuta(aj.rutas.raiz.ruta || 'Avania Reels', { crear: true }); S.raiz = f.id; aj.rutas.raiz.id = f.id; if (await fijarRaiz(f.id)) return aviso('Esa carpeta ya tenía ajustes: los he cargado. Pulsa otra vez «Crear estructura» si falta algo.', 'ok', 8000); }
      let creadas = 0;
      for (const r of K.RUTAS) {
        const x = aj.rutas[r.k]; if (x.tipo !== 'drive') continue;
        let id = x.id;
        if (!id) { const antes = await D.porRuta(x.ruta); if (!antes) creadas++; id = (antes || await D.porRuta(x.ruta, { crear: true })).id; x.id = id; }
        S.ids[r.k] = id;
        for (const s of r.subs || []) { if (!await D.hijo(id, s, true)) { await D.crearCarpeta(id, s); creadas++; } }
      }
      await guardarAjustes();
      aviso(creadas ? `Estructura lista: ${creadas} carpeta(s) nueva(s).` : 'La estructura ya estaba completa.', 'ok');
      comprobar();
    } catch (e) { fallo(e); } finally { b.disabled = false; b.textContent = 'Crear estructura en Drive'; }
  };
  $('#rComprobar').onclick = () => { leerTabla(); comprobar(); };
  $('#rGuardar').onclick = ev => ocupado(ev.currentTarget, 'Guardando en Drive…', async () => { leerTabla(); try { await guardarAjustes(); aviso('Ajustes guardados en Drive (ajustes.json).', 'ok'); } catch (e) { fallo(e); } });

  async function comprobar() {
    for (const tr of $$('.rutas .tr')) {
      const k = tr.dataset.k, x = aj.rutas[k], est = $('.rEst', tr);
      est.className = 'rEst'; est.textContent = '…';
      if (x.tipo === 'local') { est.textContent = 'motor'; est.title = 'Carpeta del servidor: solo la usa el motor'; continue; }
      try {
        const f = x.id ? await D.info(x.id) : await D.porRuta(x.ruta);
        if (!f) { est.classList.add('mal'); est.textContent = '✗'; est.title = 'No existe. Pulsa «Crear estructura en Drive».'; continue; }
        x.id = f.id; S.ids[k] = f.id;
        const puede = f.capabilities?.canAddChildren !== false;
        const faltan = [];
        for (const s of (K.RUTAS.find(r => r.k === k).subs || [])) if (!await D.hijo(f.id, s, true)) faltan.push(s);
        est.classList.add(puede && !faltan.length ? 'bien' : 'mal');
        est.textContent = puede && !faltan.length ? '✓' : '✗';
        est.title = !puede ? 'Existe, pero no tienes permiso para escribir.' : faltan.length ? 'Faltan dentro: ' + faltan.join(', ') : 'Existe y hay permiso.';
      } catch (e) { est.classList.add('mal'); est.textContent = '✗'; est.title = e.message; }
    }
  }
  if (S.drive && S.raiz) comprobar();
}
// Apunta la raíz en el servidor (la usa el motor). Si esa carpeta ya trae su ajustes.json, se cargan esos ajustes.
async function fijarRaiz(id) {
  await fetch('/editor/api/motor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raiz: id }) });
  S.servidor.motor.raiz = id; S.ajustes.rutas.raiz.id = id;
  if (await D.hijo(id, 'ajustes.json')) { S.ids = {}; await cargarAjustes(); pintar(); return true; }
  return false;
}

// ───────── Elegir carpeta de Drive (navegador propio, o pegar enlace) ─────────
export function elegirCarpeta(titulo = 'Elegir carpeta', { archivos = null } = {}) {
  return new Promise(resolver => {
    const dlg = $('#dlg'), form = $('#dlgForm');
    let pila = [{ id: S.raiz || 'root', nombre: S.raiz ? 'Avania Reels' : 'Mi unidad' }];
    if (S.raiz) pila.unshift({ id: 'root', nombre: 'Mi unidad' });
    const ruta = () => pila.slice(1).map(p => p.nombre).join('/') || '';
    async function dibujar() {
      const actual = pila[pila.length - 1];
      form.innerHTML = `<h2>${esc(titulo)}</h2>
        <nav class="migas">${pila.map((p, i) => `<button type="button" data-i="${i}">${esc(p.nombre)}</button>`).join('<span>›</span>')}</nav>
        <div class="ed-lista-drive" id="ldr"><div class="muted">Cargando…</div></div>
        <label class="peq">O pega el enlace de una ${archivos ? 'carpeta o archivo' : 'carpeta'} de Drive<input id="ldEnlace" placeholder="https://drive.google.com/drive/folders/…"></label>
        <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button>${archivos ? '' : '<button type="button" class="btn" id="ldEsta">Elegir esta carpeta</button>'}</div>`;
      $$('.migas [data-i]', form).forEach(b => b.onclick = () => { pila = pila.slice(0, +b.dataset.i + 1); dibujar(); });
      $('#ldEsta', form)?.addEventListener('click', () => { dlg.close(); resolver({ id: actual.id, ruta: ruta() || actual.nombre }); });
      $('#ldEnlace', form).onchange = async e => {
        const id = D.idDeEnlace(e.target.value); if (!id) return aviso('No reconozco ese enlace de Drive.', 'error');
        try { const f = await D.info(id); dlg.close(); resolver({ id: f.id, ruta: f.name, archivo: f.mimeType !== D.CARPETA ? f : null }); } catch (er) { fallo(er); }
      };
      try {
        const lista = await D.listar(actual.id, archivos ? { tipo: `mimeType='${D.CARPETA}' or ${archivos}`, orden: 'folder,name' } : { soloCarpetas: true });
        $('#ldr', form).innerHTML = lista.length ? lista.map(f => `<button type="button" class="ld-it ${f.mimeType === D.CARPETA ? 'carpeta' : 'archivo'}" data-id="${f.id}">${f.mimeType === D.CARPETA ? '📁' : '🎞️'} ${esc(f.name)}${f.size ? `<span class="muted"> · ${(f.size / 1e9).toFixed(2)} GB</span>` : ''}</button>`).join('') : '<div class="muted">Carpeta vacía</div>';
        $$('.ld-it', form).forEach(b => b.onclick = () => {
          const f = lista.find(x => x.id === b.dataset.id);
          if (f.mimeType === D.CARPETA) { pila.push({ id: f.id, nombre: f.name }); dibujar(); }
          else { dlg.close(); resolver({ id: f.id, ruta: f.name, archivo: f }); }
        });
      } catch (e) { $('#ldr', form).innerHTML = `<div class="mal-txt">${esc(e.message)}</div>`; }
    }
    dlg.onclose = () => { if (dlg.returnValue === 'no') resolver(null); dlg.returnValue = ''; };
    dibujar(); dlg.showModal();
  });
}

// ───────── Arranque ─────────
(async function inicio() {
  enlazarMenu();
  cargarBorrador(); reanudar();
  // Letras para las vistas previas (Google Fonts, como en Avania Setex)
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = K.URL_FUENTES; document.head.appendChild(l);
  libsListas = cargarLibs().catch(fallo);
  // Arranque rápido (7-dic): con lo guardado de la última vez se pinta ya y la conexión se comprueba por detrás;
  // si algo ha cambiado (Drive desconectado, otra raíz), se vuelve a pintar.
  const c = cache.leer();
  if (c.servidor && c.raiz && c.ajustes && D.tokenGuardado()) {
    S.servidor = c.servidor; S.raiz = c.raiz; S.ajustes = c.ajustes; S.ajustesId = c.ajustesId || null; S.drive = true;
    aplicarAjustes(); pintarCuenta();
    pintar();
    refrescarConexion().then(() => { if (!S.drive || S.raiz !== c.raiz) pintar(); }).catch(fallo);
  } else {
    try { await refrescarConexion(); } catch (e) { fallo(e); }
    pintar();
  }
  setInterval(() => refrescarConexion().catch(() => {}), 5 * 60e3);
})();
