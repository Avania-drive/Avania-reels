// Plantillas (6-dic, pedido de Pascual): lo de las librerías junto —estilo, tipografías, colores, iconos, música y opciones—
// para que todos los vídeos de un cliente salgan iguales. Cada cliente puede tener varias; la predeterminada (★) se aplica
// sola al elegir ese cliente en un pedido nuevo. Se guardan en el servidor (ajuste «plantillas»): iguales en todos los
// ordenadores. Nada de brutos, nombre, guion, notas ni llamada a la acción: eso es de cada vídeo.
import * as db from '/js/db.js';
import { S, B, $, $$, esc, uid, aviso, fallo, guardarBorrador, paleta } from './estado.js';

const clon = o => JSON.parse(JSON.stringify(o ?? null));
// JSON con las claves ordenadas: para saber si el pedido sigue igual que su plantilla
const estable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);

export const lista = () => S.plantillas || [];
export const plantilla = id => lista().find(p => p.id === id) || null;
export const porDefecto = cliente => (cliente && lista().find(p => p.predeterminada && p.cliente === cliente)) || null;
export async function cargar() { S.plantillas = await db.ajuste('plantillas', []); }
async function guardar(l) { S.plantillas = l; await db.guardarAjuste('plantillas', l); }

/** Lo que guarda una plantilla, sacado de un pedido (borrador). */
export function foto(b) {
  return clon({ estilo: b.estilo, letras: b.letras, colores: b.colores, iconos: b.iconos, musica: b.musica, opciones: b.opciones, destino: b.datos.destino, formato: b.datos.formato });
}
/** Pone la plantilla en el pedido (lo que ya tenía de estilo, letras, colores… se sustituye). */
export function aplicar(b, pl) {
  const f = clon(pl.datos);
  Object.assign(b, { estilo: f.estilo, letras: f.letras, colores: f.colores, iconos: f.iconos, musica: f.musica, opciones: { ...b.opciones, ...f.opciones } });
  b.datos.destino = f.destino || b.datos.destino; b.datos.formato = f.formato || b.datos.formato;
  b.plantilla = pl.id; guardarBorrador();
}
export const conCambios = (b, pl) => !!pl && estable(foto(b)) !== estable(pl.datos);

/** Resumen corto (una línea) y muestras de color. */
export function resumen(d) {
  const p = d.colores?.paleta ? paleta(d.colores.paleta) : null;
  const letras = (d.letras?.fuentes || []).slice(0, d.letras?.cuantas || 0).map(f => f.familia).join(' + ');
  const partes = [
    d.estilo?.principal ? [d.estilo.principal, ...(d.estilo.complementos || [])].join(' + ') : 'sin estilo',
    letras || 'letras del estilo',
    p ? p.nombre : 'colores del estilo',
    d.iconos?.modelo || 'iconos del estilo',
    d.musica?.sin ? 'sin música' : d.musica?.pistaNombre ? `${d.musica.pistaNombre} (${d.musica.nivel})` : 'sin pista elegida',
    `${d.destino || ''} ${d.formato || ''}`.trim(),
    d.opciones?.paradas === 'Automático' ? 'automático' : 'con paradas',
  ];
  return { texto: partes.filter(Boolean).join(' · '), colores: (p?.colores || []).map(c => `<i class="inv-sw" style="background:${esc(c.hex)}" title="${esc(c.nombre)}"></i>`).join('') };
}

/** Diálogo «Guardar como plantilla» (nueva, con el pedido que se está preparando). */
export function dialogoGuardar(b, alGuardar) {
  const dlg = $('#dlg'), form = $('#dlgForm'), r = resumen(foto(b));
  const clientes = [...new Set([...(S.clientes || []), b.datos.cliente].filter(Boolean))];
  form.innerHTML = `
    <h2>Guardar como plantilla</h2>
    <p class="muted">Se guarda lo que tiene ahora el pedido: <span class="inv-pal">${r.colores}</span> ${esc(r.texto)}.</p>
    <label>Nombre<input id="plNombre" maxlength="80" value="${esc([b.datos.cliente, b.estilo.principal ? `Reel ${b.estilo.principal}` : ''].filter(Boolean).join(' · '))}"></label>
    <label>Cliente<select id="plCliente"><option value="">Para cualquier cliente</option>${clientes.map(c => `<option ${c === b.datos.cliente ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="elim-ok"><input type="checkbox" id="plDef" ${b.datos.cliente && !porDefecto(b.datos.cliente) ? 'checked' : ''}> Predeterminada de este cliente (se pone sola al elegirlo en un pedido nuevo)</label>
    <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="plGuardar">Guardar plantilla</button></div>`;
  const pintarDef = () => { const c = $('#plCliente', form).value, x = $('#plDef', form); x.disabled = !c; if (!c) x.checked = false; };
  $('#plCliente', form).onchange = pintarDef; pintarDef();
  $('#plGuardar', form).onclick = async () => {
    const nombre = $('#plNombre', form).value.trim(); if (!nombre) return $('#plNombre', form).focus();
    const cliente = $('#plCliente', form).value, def = $('#plDef', form).checked;
    if (lista().some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) return aviso('Ya hay una plantilla con ese nombre.', 'error');
    const pl = { id: 'pl' + uid().slice(-8), nombre, cliente, predeterminada: def, creada: Date.now(), actualizada: Date.now(), datos: foto(b) };
    try {
      await guardar([...lista().map(p => def && p.cliente === cliente ? { ...p, predeterminada: false } : p), pl]);
      b.plantilla = pl.id; guardarBorrador(); dlg.close();
      aviso(`Plantilla «${nombre}» guardada${def ? ` y predeterminada de ${cliente}` : ''}.`, 'ok');
      alGuardar?.(pl);
    } catch (e) { fallo(e); }
  };
  dlg.showModal(); $('#plNombre', form).select();
}
/** Pasa lo que tiene ahora el pedido a su plantilla. */
export async function actualizarCon(b, id) {
  const pl = plantilla(id); if (!pl) return;
  await guardar(lista().map(p => p.id === id ? { ...p, datos: foto(b), actualizada: Date.now() } : p));
  aviso(`Plantilla «${pl.nombre}» actualizada. Los pedidos ya enviados no cambian.`, 'ok');
}

// ───────── Librerías › Plantillas ─────────
export async function vistaPlantillas(caja) {
  const { ir } = await import('./main.js');
  const { pintarSeleccion } = await import('./pedido.js');
  const b = B();
  let filtro = '__todos';   // 9-dic: todas en una cuadrícula (antes una tarjeta por cliente, una encima de otra) y filtro por cliente
  const pintar = () => {
    const l = lista();
    const orden = [...l].sort((a, z) => (a.cliente || '~').localeCompare(z.cliente || '~') || (z.predeterminada - a.predeterminada) || a.nombre.localeCompare(z.nombre));
    const clientes = [...new Set(orden.map(p => p.cliente || ''))];
    if (filtro !== '__todos' && !clientes.includes(filtro)) filtro = '__todos';
    const vis = orden.filter(p => filtro === '__todos' || (p.cliente || '') === filtro);
    const actual = plantilla(b.plantilla);
    caja.innerHTML = `
    <div class="ed-cab"><h1>Plantillas</h1><p class="muted">Todo lo de las librerías junto (estilo, tipografías, colores, iconos, música y opciones), para que los vídeos de cada cliente salgan siempre iguales. La que tiene <b>★</b> es la predeterminada del cliente: se pone sola al elegir ese cliente en un pedido nuevo.</p></div>
    <section class="col ed-card pl-actual">
      <div><b>${S.enCambio ? `Estilo nuevo de «${esc(S.cambio.pedido.nombre)}»` : 'Pedido que estás preparando'}</b><span class="muted peq">${actual ? `Con la plantilla «${esc(actual.nombre)}»${conCambios(b, actual) ? ' · <span class="pe-aviso">con cambios</span>' : ''}` : 'Sin plantilla'} · <span class="inv-pal">${resumen(foto(b)).colores}</span>${esc(resumen(foto(b)).texto)}</span></div>
      <div class="fila">${actual && conCambios(b, actual) ? `<button type="button" class="btn ghost" id="plAct">Guardar los cambios en «${esc(actual.nombre)}»</button>` : ''}<button type="button" class="btn" id="plNueva">Guardar como plantilla nueva</button></div>
    </section>
    ${l.length ? `<section class="col ed-card"><div class="pl-filtro"><h2>${vis.length} plantilla${vis.length === 1 ? '' : 's'}</h2>${clientes.length > 1 ? `<label>Cliente<select id="plFiltro"><option value="__todos">Todos (${l.length})</option>${clientes.map(c => `<option value="${esc(c)}" ${filtro === c ? 'selected' : ''}>${esc(c || 'Para cualquier cliente')} (${l.filter(p => (p.cliente || '') === c).length})</option>`).join('')}</select></label>` : ''}</div>
      <div class="pl-lista">${vis.map(p => {
      const r = resumen(p.datos), uso = p.id === b.plantilla;
      return `<article class="pl-item ${p.predeterminada ? 'def' : ''} ${uso ? 'uso' : ''}" data-id="${esc(p.id)}">
        <div class="pl-cli peq">${esc(p.cliente || 'Para cualquier cliente')}</div>
        <div class="pl-cab"><b>${p.predeterminada ? '<span class="pl-estrella" title="Predeterminada">★</span> ' : ''}${esc(p.nombre)}</b>${uso ? '<span class="chip">En el pedido</span>' : ''}</div>
        <div class="pl-res"><span class="inv-pal">${r.colores}</span><span class="muted peq">${esc(r.texto)}</span></div>
        <div class="pl-acc">
          <button type="button" class="btn" data-a="usar">${uso ? 'Volver a ponerla' : 'Usar en el pedido'}</button>
          ${p.cliente ? `<button type="button" class="btn ghost" data-a="def">${p.predeterminada ? 'Quitar ★' : '★ Predeterminada'}</button>` : ''}
          <button type="button" class="btn ghost" data-a="nombre">Cambiar nombre</button>
          <button type="button" class="btn ghost peligro" data-a="borrar">Borrar</button>
        </div></article>`; }).join('')}</div></section>`
      : '<section class="col ed-card"><p class="muted">Todavía no hay plantillas. Prepara un pedido con su estilo, tipografías, colores, iconos y música, y pulsa «Guardar como plantilla nueva».</p></section>'}`;
    $('#plNueva').onclick = () => dialogoGuardar(b, pintar);
    if ($('#plFiltro')) $('#plFiltro').onchange = e => { filtro = e.target.value; pintar(); };
    if ($('#plAct')) $('#plAct').onclick = async () => { try { await actualizarCon(b, b.plantilla); pintar(); } catch (e) { fallo(e); } };
    $$('.pl-item [data-a]', caja).forEach(bt => bt.onclick = async () => {
      const id = bt.closest('.pl-item').dataset.id, pl = plantilla(id); if (!pl) return;
      try {
        if (bt.dataset.a === 'usar') { aplicar(b, pl); if (pl.cliente && !b.datos.cliente) { b.datos.cliente = pl.cliente; guardarBorrador(); } aviso(`Plantilla «${pl.nombre}» puesta en el pedido.`, 'ok'); pintarSeleccion(); return ir(S.enCambio ? 'cambiar' : 'nuevo'); }
        if (bt.dataset.a === 'def') await guardar(lista().map(p => p.id === id ? { ...p, predeterminada: !pl.predeterminada } : p.cliente === pl.cliente && !pl.predeterminada ? { ...p, predeterminada: false } : p));
        if (bt.dataset.a === 'nombre') {
          const n = (prompt('Nombre de la plantilla', pl.nombre) || '').trim(); if (!n || n === pl.nombre) return;
          if (lista().some(p => p.id !== id && p.nombre.toLowerCase() === n.toLowerCase())) return aviso('Ya hay una plantilla con ese nombre.', 'error');
          await guardar(lista().map(p => p.id === id ? { ...p, nombre: n } : p));
        }
        if (bt.dataset.a === 'borrar') {
          if (!confirm(`¿Borrar la plantilla «${pl.nombre}»? Los pedidos ya enviados no cambian.`)) return;
          await guardar(lista().filter(p => p.id !== id)); if (b.plantilla === id) { b.plantilla = null; guardarBorrador(); }
        }
        pintar();
      } catch (e) { fallo(e); }
    });
  };
  pintar();
}
