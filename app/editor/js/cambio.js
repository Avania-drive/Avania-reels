// Cambiar el estilo de un pedido ya enviado (9-dic, Pascual: «una vez que está metido en edición, ¿cómo podemos hacer los
// cambios de estilos, tipografías, colores, iconos, música, los LUTs?»). Botón «Cambiar estilo» de la sala → resumen
// (#cambiar) y los mismos menús del pedido nuevo, que mientras tanto trabajan sobre S.cambio.b (el borrador del pedido
// nuevo no se toca). «Rehacer con este estilo» guarda lo nuevo en pedido.json (las dos copias) y en
// salida/cambios-estilo.json y avisa al motor (tipo «estilo»): conserva el corte y rehace solo lo afectado.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { S, B, $, $$, esc, aviso, fallo, guardarBorrador, ponerCambio, paleta, estilo } from './estado.js';
import { ir } from './main.js';
import { nuevoDesde, pedidoJSON, pedidoMD, pintarLut, pintarSeleccion } from './pedido.js';
import { enMarcha, ponerEstiloEnIndice } from './pedidos.js';
import { seguimiento } from '/js/seguimiento.js';

export const VISTAS_CAMBIO = ['cambiar', 'plantillas', 'estilos', 'letras', 'colores', 'iconos', 'musica', 'looks'];
const OPCIONES = ['densidad', 'color', 'subtitulos'];   // las de estilo (no muestra ni paradas)
// Puestos del motor que rehace cada cosa: 4 subtítulos, 5 gráficos, 6 sonido, 7 color
const PUESTO = { subtitulos: 4, graficos: 5, sonido: 6, color: 7 };

/** Lo que cuenta como estilo, sacado de un pedido.json (ya normalizado con pedidoJSON). */
function foto(p) {
  const o = p.opciones || {};
  return {
    estilo: { principal: p.estilo?.principal || null, complementos: p.estilo?.complementos || [] },
    tipografias: (p.tipografias || []).map(f => ({ rol: f.rol, familia: f.familia, peso: +f.peso || 400, cursiva: !!f.cursiva })),
    paleta: p.paleta?.id || null,
    iconos: { modelo: p.iconos?.modelo || null, obligatorios: p.iconos?.obligatorios || [] },
    musica: p.musica?.sinMusica ? { sin: true } : { pista: p.musica?.pista || '', id: p.musica?.driveId || null, desde: +p.musica?.empiezaEnSegundo || 0, nivel: p.musica?.nivel || '', efectos: p.efectosSonido?.cantidad || '', tipos: p.efectosSonido?.tipos || [] },
    densidad: o.densidadAnimaciones || '',
    color: { imagen: o.colorImagen || '', lut: o.colorImagen === 'Aplicar LUT' ? (o.lut?.driveId || null) : null, lutNombre: o.colorImagen === 'Aplicar LUT' ? (o.lut?.archivo || null) : null, look: o.colorImagen === 'Look de película' ? (o.look?.id || null) : null, lookNombre: o.colorImagen === 'Look de película' ? (o.look ? `${o.look.pelicula} (${o.look.nombre})` : null) : null },
    subtitulos: !!o.subtitulos,
  };
}
const sinExt = n => String(n || '').replace(/\.[^.]{1,5}$/, '');
// Cada fila del resumen: qué es, dónde se cambia, cómo se lee y qué puestos rehace
const FILAS = [
  { k: 'estilo', que: 'Estilo', menu: 'estilos', rehace: ['subtitulos', 'graficos', 'sonido'],
    txt: f => f.estilo.principal ? [f.estilo.principal, ...f.estilo.complementos].map(c => `${c}${estilo(c)?.nombre ? ' · ' + estilo(c).nombre : ''}`).join(' + ') : 'sin estilo' },
  { k: 'tipografias', que: 'Tipografías', menu: 'letras', rehace: ['subtitulos', 'graficos'],
    txt: f => f.tipografias.map(t => `${t.familia} ${t.peso}${t.cursiva ? ' cursiva' : ''} (${t.rol})`).join(' · ') || '—' },
  { k: 'paleta', que: 'Colores', menu: 'colores', rehace: ['subtitulos', 'graficos'], txt: f => f.paleta ? (paleta(f.paleta)?.nombre || f.paleta) : 'sin paleta' },
  { k: 'iconos', que: 'Iconos', menu: 'iconos', rehace: ['graficos'], txt: f => [f.iconos.modelo || 'los del estilo', f.iconos.obligatorios.length ? 'obligatorios: ' + f.iconos.obligatorios.join(', ') : ''].filter(Boolean).join(' · ') },
  { k: 'musica', que: 'Música y sonido', menu: 'musica', rehace: ['sonido'],
    txt: f => f.musica.sin ? 'Sin música' : `${sinExt(f.musica.pista) || '—'} · desde el segundo ${f.musica.desde} · nivel ${f.musica.nivel} · efectos: ${f.musica.efectos}${f.musica.tipos.length ? ' (' + f.musica.tipos.join(', ') + ')' : ''}` },
  { k: 'densidad', que: 'Animaciones', rehace: ['graficos'], txt: f => f.densidad },
  { k: 'color', que: 'Color de la imagen', rehace: ['color'], txt: f => f.color.imagen === 'Aplicar LUT' ? `Aplicar LUT · ${f.color.lutNombre ? sinExt(f.color.lutNombre) : 'automático (el de la cámara)'}` : f.color.imagen === 'Look de película' ? `Look de película · ${f.color.lookNombre || 'sin elegir'}` : f.color.imagen },
  { k: 'subtitulos', que: 'Subtítulos', rehace: ['subtitulos'], txt: f => f.subtitulos ? 'Sí' : 'No' },
];
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ahora = () => foto(pedidoJSON(S.cambio.b, null));
/** Lista de lo que ha cambiado: [{ k, que, antes, ahora, rehace }] */
export function cambios() {
  const c = S.cambio; if (!c) return [];
  const a = c.antes, n = ahora();
  return FILAS.filter(f => !igual(a[f.k], n[f.k])).map(f => ({ k: f.k, que: f.que, antes: f.txt(a), ahora: f.txt(n), rehace: f.rehace }));
}
function faltan() {
  const b = S.cambio.b, f = [];
  if (!b.estilo.principal) f.push('el estilo principal');
  if (!b.letras.fuentes.slice(0, b.letras.cuantas).every(x => x.familia)) f.push('las tipografías');
  if (!b.colores.paleta) f.push('la paleta de colores');
  else if (!(paleta(b.colores.paleta)?.colores || []).length) f.push('los códigos de la paleta');
  if (!b.musica.sin && !b.musica.pista) f.push('la música o «Sin música»');
  return f;
}
const DONDE = { subtitulos: 'subtítulos', graficos: 'gráficos', sonido: 'sonido', color: 'color' };
const rehaceTxt = cam => { const r = [...new Set(cam.flatMap(x => x.rehace))].sort((x, y) => PUESTO[x] - PUESTO[y]); return r.map(x => DONDE[x]).join(', ').replace(/, ([^,]*)$/, ' y $1'); };

/** Botón «Cambiar estilo» de la sala: prepara el cambio con lo que lleva ahora el pedido y abre el resumen. */
export function empezarCambio(p, pj, volverA = null) {
  // «antes» pasa por la misma conversión que «ahora», para que solo salga lo que de verdad cambia
  ponerCambio({ pedido: { id: p.id, salidaId: p.salidaId, pedidoCarpetaId: p.pedidoCarpetaId, nombre: p.nombre, cliente: p.cliente }, pj, b: borradorDe(pj), antes: foto(pedidoJSON(nuevoDesde(pj), null)) });
  if (volverA) S.cambio.b = borradorDe(conEstilo(pj, volverA));
  ponerCambio(S.cambio);
  ir('cambiar');
}
// Borrador (el de los menús) sacado de un pedido.json
function borradorDe(pj) {
  const b = nuevoDesde(pj);
  b.id = pj.id; b.datos.nombre = pj.nombre; b.plantilla = pj.plantilla?.id || null;
  return b;
}
const clon = o => JSON.parse(JSON.stringify(o ?? null));
// Lo de estilo de un pedido.json (se guarda en el historial para poder volver a él)
function estiloDe(d) {
  const o = d.opciones || {};
  return clon({ estilo: d.estilo, tipografias: d.tipografias, paleta: d.paleta, iconos: d.iconos, musica: d.musica, efectosSonido: d.efectosSonido, plantilla: d.plantilla || null,
    opciones: { densidadAnimaciones: o.densidadAnimaciones, colorImagen: o.colorImagen, lut: o.lut || null, look: o.look || null, subtitulos: o.subtitulos } });
}
const conEstilo = (pj, est) => ({ ...clon(pj), ...clon(est), opciones: { ...pj.opciones, ...clon(est.opciones) } });
// Deshacer una fila: vuelve a lo que lleva ahora el pedido
function deshacer(k) {
  const c = S.cambio, o = borradorDe(c.pj), b = c.b;
  if (k === 'estilo') b.estilo = o.estilo;
  if (k === 'tipografias') b.letras = o.letras;
  if (k === 'paleta') b.colores = o.colores;
  if (k === 'iconos') b.iconos = o.iconos;
  if (k === 'musica') b.musica = o.musica;
  if (k === 'densidad') b.opciones.densidad = o.opciones.densidad;
  if (k === 'color') { b.opciones.color = o.opciones.color; b.opciones.lut = o.opciones.lut; b.opciones.look = o.opciones.look; }
  if (k === 'subtitulos') b.opciones.subtitulos = o.opciones.subtitulos;
  if (!cambios().length) b.plantilla = o.plantilla;
  guardarBorrador();
}
function deshacerTodo() { S.cambio.b = borradorDe(S.cambio.pj); ponerCambio(S.cambio); }

/** Aviso fijo arriba de los menús mientras se cambia el estilo de un pedido enviado (fuera de #vista: los menús se repintan). */
export function avisoCambio(ver) {
  const n = $('#cambioNota'); if (!n) return;
  n.hidden = !ver; if (!ver) return;
  n.innerHTML = `<a class="btn ghost peq" href="#cambiar">‹ Volver al resumen</a><span>Estás cambiando el estilo de <b>«${esc(S.cambio.pedido.nombre)}»</b>, ya enviado. Lo que elijas aquí es solo para ese pedido; el pedido nuevo que tengas a medias no cambia.</span>`;
}

// ───────── Resumen: antes → ahora, y las opciones de estilo ─────────
export async function vistaCambio(caja) {
  if (S.cambio && !S.cambio.pj) ponerCambio(null);   // a medias con la versión de antes (sin el pedido de partida)
  const c = S.cambio;
  if (!c) { caja.innerHTML = '<div class="empty"><b>No estás cambiando el estilo de ningún pedido</b><span class="muted">Entra en un pedido y pulsa «Cambiar estilo».</span><a href="#pedidos">Ir a Pedidos</a></div>'; return; }
  const b = () => c.b;
  // Estado del pedido (para explicar qué hará el motor); tras recargar la página no está en memoria: se lee de Drive
  let e = S.estados[c.pedido.id];
  if (!e) { try { const f = await D.hijo(c.pedido.salidaId, 'estado.json'); e = f ? await D.leerJSON(f.id) : {}; S.estados[c.pedido.id] = e; } catch { e = {}; } }
  const pintar = () => {
    const a = c.antes, n = ahora();
    $('#cbFilas').innerHTML = FILAS.filter(f => f.menu).map(f => {
      const cam = !igual(a[f.k], n[f.k]);
      return `<div class="cb-fila ${cam ? 'cambiado' : ''}"><b>${f.que}</b>
        <div class="cb-val">${cam ? `<span class="cb-antes">${esc(f.txt(a))}</span><span class="cb-flecha" aria-hidden="true">→</span><span class="cb-ahora">${esc(f.txt(n))}</span>` : `<span>${esc(f.txt(n))}</span>`}</div>
        <div class="cb-acc">${cam ? `<button type="button" class="btn ghost peq" data-deshacer="${f.k}" title="Volver a lo que lleva ahora el pedido">↶ Deshacer</button>` : ''}<a class="btn ghost peq" href="#${f.menu}">Cambiar</a></div></div>`;
    }).join('');
    const op = FILAS.filter(f => !f.menu && !igual(a[f.k], n[f.k]));
    $('#cbOpcCambios').innerHTML = op.length ? op.map(f => `<div class="cb-fila cambiado"><b>${f.que}</b><div class="cb-val"><span class="cb-antes">${esc(f.txt(a))}</span><span class="cb-flecha" aria-hidden="true">→</span><span class="cb-ahora">${esc(f.txt(n))}</span></div><div class="cb-acc"><button type="button" class="btn ghost peq" data-deshacer="${f.k}" title="Volver a lo que lleva ahora el pedido">↶ Deshacer</button></div></div>`).join('') : '';
    $$('[data-deshacer]', caja).forEach(x => x.onclick = () => { deshacer(x.dataset.deshacer); repintar(); });
    pintarSeleccion();
  };
  const nV = (e.versiones || []).length;
  const queHara = enMarcha(e) ? `El motor está trabajando ahora en este pedido: el cambio se hace en cuanto termine lo que está haciendo.`
    : !e.estado || ['Pendiente', 'En espera', 'Recibido'].includes(e.estado) || e.esperaAprobacion?.tipo === 'corte' ? 'Aún no ha llegado a los gráficos: el motor usará directamente el estilo nuevo.'
    : `El motor <b>conserva el corte</b> y rehace solo lo que cambies. ${e.automatico ? `Después genera la versión ${nV + 1} sin parar.` : `Te enseña una muestra con el estilo nuevo y, al aprobarla, genera la versión ${nV + 1}.`}${nV ? ` La versión ${nV} se queda.` : ''}`;
  caja.innerHTML = `
  <div class="ed-cab"><a href="#pedido/${encodeURIComponent(c.pedido.id)}" class="volver">‹ Volver al pedido</a><h1>Cambiar estilo</h1>
    <p class="muted">«${esc(c.pedido.nombre)}» · ${esc(c.pedido.cliente)}. Cambia lo que no te guste y pulsa «Rehacer con este estilo».</p></div>
  <div class="ed-nota">${queHara}</div>
  <section class="col ed-card"><h2>Estilo, letras, colores, iconos y música</h2>
    <div class="cb-lista" id="cbFilas"></div>
    <p class="muted peq">¿Prefieres poner todo de una vez? <a href="#plantillas">Usa una plantilla</a>.</p>
  </section>
  <section class="col ed-card"><h2>Opciones de estilo</h2>
    <div class="ed-opciones">${OPCIONES.map(k => { const o = K.OPCIONES[k]; return `<div class="opc"><b>${o.titulo}</b><div class="seg">${o.valores.map(v => `<button type="button" data-o="${k}" data-val="${esc(v)}" class="${b().opciones[k] === v ? 'on' : ''}">${esc(v)}</button>`).join('')}</div></div>`; }).join('')}</div>
    <div id="lutSec"></div>
    <div class="cb-lista" id="cbOpcCambios"></div>
  </section>
  <section class="col ed-card" id="cbHist" hidden></section>`;
  const repintar = () => {
    $$('[data-o]', caja).forEach(y => y.classList.toggle('on', c.b.opciones[y.dataset.o] === y.dataset.val));
    pintarLut(); pintar();
  };
  vistaCambio.repintar = repintar;
  $$('[data-o]', caja).forEach(x => x.onclick = () => {
    b().opciones[x.dataset.o] = x.dataset.val; guardarBorrador();
    $$(`[data-o="${x.dataset.o}"]`, caja).forEach(y => y.classList.toggle('on', y === x));
    if (x.dataset.o === 'color') pintarLut();
    pintar();
  });
  // El LUT se elige en su galería (pedido.js): al cambiarlo, se vuelve a pintar el resumen
  $('#lutSec').addEventListener('click', () => setTimeout(pintar, 0));
  $('#lutSec').addEventListener('change', () => setTimeout(pintar, 0));
  pintarLut();
  pintar();
  pintarHistorial(caja, repintar);
}

// Estilos anteriores (9-dic, Pascual: «tienes que ver en el vídeo el cambio, pero no me permite deshacerlo»): cada
// cambio guarda cómo era el estilo justo antes (estiloAntes); «Volver a este estilo» lo pone para rehacerlo.
export async function historialEstilos(salidaId) {
  try { const f = await D.hijo(salidaId, 'cambios-estilo.json'); return f ? ((await D.leerJSON(f.id)).cambios || []).filter(x => x.estiloAntes) : []; } catch { return []; }
}
async function pintarHistorial(caja, repintar) {
  const c = S.cambio, sec = $('#cbHist', caja); if (!sec) return;
  const l = (await historialEstilos(c.pedido.salidaId)).reverse();
  if (!l.length || !sec.isConnected) return;
  const fecha = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  sec.hidden = false;
  sec.innerHTML = `<h2>Volver a un estilo anterior</h2>
    <p class="muted peq">Si el estilo nuevo no te convence al verlo, vuelve al de antes: pulsa «Volver a este estilo» y luego «Rehacer con este estilo». Si solo quieres el vídeo de antes tal cual, la versión anterior sigue en «Versiones» del pedido.</p>
    <div class="cb-lista">${l.map((x, i) => `<div class="cb-fila cb-hist"><b>${i === 0 ? 'Antes del último cambio' : 'Antes del cambio ' + x.n}</b>
      <div class="cb-val"><span>${esc(fecha(x.cuando))} · se cambió ${esc((x.cambios || []).map(y => y.que.toLowerCase()).join(', '))}</span>
        <span class="muted peq">${(x.cambios || []).map(y => `${esc(y.que)}: ${esc(y.antes)}`).join(' · ')}</span></div>
      <div class="cb-acc"><button type="button" class="btn ghost peq" data-volver="${x.n}">↶ Volver a este estilo</button></div></div>`).join('')}</div>`;
  $$('[data-volver]', sec).forEach(bt => bt.onclick = () => {
    const x = l.find(y => String(y.n) === bt.dataset.volver);
    c.b = borradorDe(conEstilo(c.pj, x.estiloAntes)); ponerCambio(c);
    repintar(); $('#vista').scrollTop = 0;
    aviso(cambios().length ? 'Puesto el estilo anterior. Revisa el resumen y pulsa «Rehacer con este estilo».' : 'El pedido ya lleva ese estilo.', 'ok', 6000);
  });
}

// ───────── Barra de abajo mientras se cambia ─────────
export function barraCambio(bar) {
  const c = S.cambio, cam = cambios(), f = faltan();
  bar.innerHTML = `<div class="resumen">
      <span><b>Cambiar estilo · ${esc(c.pedido.nombre)}</b> · ${esc(c.pedido.cliente)}</span>
      <span class="muted">${cam.length ? `${cam.length} cambio${cam.length === 1 ? '' : 's'}: ${esc(cam.map(x => x.que).join(', '))}` : 'Aún no has cambiado nada'}</span>
    </div>
    ${f.length ? `<span class="faltan" title="${esc(f.join('\n'))}">Falta: ${esc(f[0])}</span>` : ''}
    ${cam.length ? '<button type="button" class="btn ghost" id="cbDeshacer" title="Quita todos los cambios: vuelve a lo que lleva ahora el pedido">↶ Deshacer todo</button>' : ''}
    <button type="button" class="btn ghost" id="cbSalir">Salir sin cambiar</button>
    <button type="button" class="btn" id="cbOk" ${cam.length && !f.length ? '' : 'disabled'}>Rehacer con este estilo</button>`;
  $('#cbSalir').onclick = () => { const id = c.pedido.id; ponerCambio(null); ir('pedido/' + encodeURIComponent(id)); };
  $('#cbOk').onclick = () => enviarCambio();
  if ($('#cbDeshacer')) $('#cbDeshacer').onclick = () => {
    deshacerTodo();
    if (location.hash === '#cambiar' && vistaCambio.repintar) vistaCambio.repintar(); else ir('cambiar');
    aviso('Cambios deshechos: el estilo vuelve a ser el que lleva el pedido.', 'ok');
  };
}

async function enviarCambio() {
  const c = S.cambio, p = c.pedido, cam = cambios();
  if (!cam.length) return aviso('No has cambiado nada.', 'error');
  const lista = cam.map(x => `• ${x.que}: ${x.antes} → ${x.ahora}`).join('\n');
  if (!confirm(`¿Rehacer «${p.nombre}» con este estilo?\n\n${lista}\n\nEl motor conserva el corte y rehace ${rehaceTxt(cam)}. Las versiones ya hechas se quedan.`)) return;
  const bt = $('#cbOk'); if (bt) { bt.disabled = true; bt.textContent = 'Guardando…'; }
  const sg = seguimiento({ titulo: `Cambiar estilo · «${p.nombre}»`, pasos: ['Guardar el estilo nuevo en el pedido', 'Avisar al motor'], enlace: { url: `/editor/#pedido/${p.id}`, texto: 'Ver el pedido' } });
  try {
    const n = pedidoJSON(c.b, null), cuando = new Date().toISOString();
    // 1) pedido.json: la copia de la carpeta del pedido (la que lee el motor en cada turno) y la de la salida; y su ficha
    let hecho = false, previo = null;
    for (const padre of [p.pedidoCarpetaId, p.salidaId].filter(Boolean)) {
      const f = await D.hijo(padre, 'pedido.json').catch(() => null); if (!f) continue;
      const d = await D.leerJSON(f.id);
      if (padre === p.pedidoCarpetaId) previo = estiloDe(d);
      Object.assign(d, { estilo: n.estilo, tipografias: n.tipografias, paleta: n.paleta, iconos: n.iconos, musica: n.musica, efectosSonido: n.efectosSonido, plantilla: n.plantilla,
        estiloCambiado: cuando });
      d.opciones = { ...d.opciones, densidadAnimaciones: n.opciones.densidadAnimaciones, colorImagen: n.opciones.colorImagen, lut: n.opciones.lut, look: n.opciones.look || null, subtitulos: n.opciones.subtitulos };
      await D.guardarArchivo(padre, 'pedido.json', d, 'application/json', f.id);
      if (padre === p.pedidoCarpetaId) { const md = await D.hijo(padre, 'pedido.md').catch(() => null); await D.guardarArchivo(padre, 'pedido.md', pedidoMD(d), 'text/markdown', md?.id || null).catch(() => {}); hecho = true; }
    }
    if (!hecho) throw new Error('No encuentro la ficha del pedido (pedido.json) en «02 Pedidos». No he cambiado nada en el motor.');
    // 2) Lo que ha cambiado, para el motor (solo lo lee) y para el historial
    const fc = await D.hijo(p.salidaId, 'cambios-estilo.json').catch(() => null);
    const hist = fc ? await D.leerJSON(fc.id).catch(() => ({ cambios: [] })) : { cambios: [] };
    hist.cambios = [...(hist.cambios || []), { n: (hist.cambios || []).length + 1, cuando, quien: S.servidor?.usuario || '',
      cambios: cam.map(({ que, antes, ahora }) => ({ que, antes, ahora })), rehacer: [...new Set(cam.flatMap(x => x.rehace))].sort((x, y) => PUESTO[x] - PUESTO[y]), estiloAntes: previo }];
    await D.guardarArchivo(p.salidaId, 'cambios-estilo.json', hist, 'application/json', fc?.id || null);
    await ponerEstiloEnIndice(p.id, [n.estilo.principal, ...n.estilo.complementos].join(' + ')).catch(() => {});
    sg.paso(0, 'ok');
    // 3) ¿Hay que avisar? Si aún no ha llegado a los gráficos (en espera, pendiente o esperando el corte), no: usará lo nuevo
    const ef = await D.hijo(p.salidaId, 'estado.json').catch(() => null);
    const e = ef ? await D.leerJSON(ef.id).catch(() => ({})) : {};
    const antesDeGraficos = !enMarcha(e) && (!e.estado || ['Pendiente', 'En espera'].includes(e.estado) || e.esperaAprobacion?.tipo === 'corte');
    ponerCambio(null);
    if (antesDeGraficos) {
      sg.paso(1, 'ok', 'No hace falta: aún no ha hecho los gráficos');
      sg.terminar('ok', 'Guardado. El motor usará el estilo nuevo cuando llegue a los gráficos.');
      aviso('Estilo cambiado. El motor lo usará cuando llegue a los gráficos.', 'ok', 7000);
    } else {
      const r = await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'estilo', pedido: p.id, carpetaSalida: p.salidaId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'He guardado el estilo nuevo, pero no he podido avisar al motor. Pulsa «Reintentar» en el pedido.');
      sg.paso(1, 'ok');
      sg.seguirMotor({ pedido: p.id, salidaId: p.salidaId, aviso: d.aviso, tipo: 'estilo' });
      aviso(enMarcha(e) ? 'Estilo cambiado. El motor lo rehace en cuanto termine lo que está haciendo.' : 'Estilo cambiado. El motor conserva el corte y rehace ' + rehaceTxt(cam) + '.', 'ok', 8000);
    }
    ir('pedido/' + encodeURIComponent(p.id));
  } catch (er) {
    sg.terminar('mal', er.message); fallo(er);
    if (bt?.isConnected) { bt.disabled = false; bt.textContent = 'Rehacer con este estilo'; }
  }
}
