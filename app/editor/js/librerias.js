// Librerías del pedido: estilos, tipografías, colores, iconos y música.
import * as D from './drive.js';
import * as K from './catalogo.js';
import { S, $, B, $$, esc, uid, aviso, fallo, carpeta, guardarBorrador, guardarAjustes, guardarLibs, estilos, estilo, paletas, paleta, contraste, medio } from './estado.js';
import { avisoSinDrive } from './main.js';
import { pintarSeleccion } from './pedido.js';

const cambio = () => { guardarBorrador(); pintarSeleccion(); };
const css = f => `font-family:'${f.familia}';font-weight:${f.peso};font-style:${f.cursiva ? 'italic' : 'normal'}`;

// ═══════════ Estilos ═══════════
let miniaturas = null;   // nombre → id (carpeta de miniaturas)
async function cargarMiniaturas() {
  if (miniaturas || !S.drive) return miniaturas || {};
  try { const id = await carpeta('miniaturas'); miniaturas = Object.fromEntries((await D.listar(id, { tipo: "mimeType contains 'image/'" })).map(f => [f.name.replace(/\.[^.]+$/, '').toUpperCase(), f.id])); }
  catch { miniaturas = {}; }
  return miniaturas;
}
// Miniaturas de muestra del proyecto (app/data/miniaturas, deploy/miniaturas/generar.mjs). Mandan las de Drive si las hay.
const PROYECTO = new Set(['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'E00', 'E01', 'E02', 'E03']);
const urlMini = (mins, cod) => mins?.[cod] ? medio(mins[cod]) : PROYECTO.has(cod) ? `/data/miniaturas/${cod}.png` : null;
export async function vistaEstilos(caja) {
  const b = B(), lista = estilos();
  caja.innerHTML = `<div class="ed-cab"><h1>Estilos</h1><p class="muted">Elige un estilo principal y, si quieres, complementos (por ejemplo, R08 + R09). Son los mismos estilos que el Revisor.</p>
    <div class="fila"><button type="button" class="btn ghost" id="eImportar">Importar estilo</button><span class="muted peq">Principal: <b>${esc(b.estilo.principal || '—')}</b>${b.estilo.complementos.length ? ` · Complementos: <b>${esc(b.estilo.complementos.join(', '))}</b>` : ''}</span></div></div>
    <div class="ed-estilos" id="eGrid"></div>`;
  avisoSinDrive(caja, 'ver las miniaturas e importar estilos');
  const mins = await cargarMiniaturas();
  $('#eGrid').innerHTML = lista.map(e => {
    const papel = b.estilo.principal === e.codigo ? 'principal' : b.estilo.complementos.includes(e.codigo) ? 'complemento' : '';
    return `<button type="button" class="estilo col ${papel}" data-c="${esc(e.codigo)}">
      <span class="e-img">${urlMini(mins, e.codigo) ? `<img src="${urlMini(mins, e.codigo)}" alt="" loading="lazy">` : `<span class="e-sin">${esc(e.codigo)}<small>miniatura pendiente</small></span>`}</span>
      ${papel ? `<span class="e-papel">${papel === 'principal' ? 'Principal' : 'Complemento'}</span>` : ''}
      <span class="e-txt"><b>${esc(e.codigo)} · ${esc(e.nombre)}</b><span class="muted peq">${esc(e.paraQue || e.resumen?.split('. ')[0] || 'Resumen pendiente de leer su documento')}</span>
      <span class="etqs">${(e.etiquetas || []).map(t => `<i>${esc(t)}</i>`).join('')}</span></span>
    </button>`;
  }).join('');
  $$('.estilo', caja).forEach(x => x.onclick = () => fichaEstilo(x.dataset.c, () => vistaEstilos(caja)));
  $('#eImportar').onclick = () => importarEstilo(() => vistaEstilos(caja));
}
function fichaEstilo(cod, alCambiar) {
  const e = estilo(cod), b = B(), dlg = $('#dlg'), form = $('#dlgForm');
  const par = K.PAREJAS.find(x => x.id === e.pareja), pal = e.paleta ? paleta(e.paleta) : null;
  const esPrincipal = b.estilo.principal === cod, esComp = b.estilo.complementos.includes(cod);
  form.innerHTML = `<h2>${esc(e.codigo)} · ${esc(e.nombre)}</h2>
    ${urlMini(miniaturas, cod) ? `<img class="f-img" src="${urlMini(miniaturas, cod)}" alt="">` : ''}
    <p>${esc(e.resumen || 'Resumen pendiente: se rellena al leer su documento (' + (e.doc || 'sin documento') + ').')}</p>
    ${(e.etiquetas || []).length ? `<p class="etqs">${e.etiquetas.map(t => `<i>${esc(t)}</i>`).join('')}</p>` : ''}
    <div class="ed-grid2"><div><b>Paleta</b>${pal ? `<div class="sw">${(pal.colores || []).map(c => `<i style="background:${c.hex}" title="${esc(c.nombre)} ${c.hex}"></i>`).join('')}</div><span class="muted peq">${esc(pal.nombre)}</span>` : '<p class="muted peq">La del documento del estilo</p>'}</div>
      <div><b>Tipografías recomendadas</b>${par ? par.fuentes.map(f => `<div style="${css(f)};font-size:20px">${esc(f.familia)}</div>`).join('') + `<span class="muted peq">Pareja «${esc(par.nombre)}»</span>` : '<p class="muted peq">—</p>'}</div></div>
    <p class="muted peq">Documento: ${esc(e.doc || '—')}</p>
    <div class="dlg-pie">
      <button value="no" class="btn ghost">Cerrar</button>
      ${par || pal ? '<button type="button" class="btn ghost" id="fUsar">Usar sus letras y colores</button>' : ''}
      <button type="button" class="btn ghost" id="fComp">${esComp ? 'Quitar complemento' : 'Añadir como complemento'}</button>
      <button type="button" class="btn" id="fPrin">${esPrincipal ? 'Quitar como principal' : 'Elegir como principal'}</button>
    </div>`;
  $('#fPrin').onclick = () => { b.estilo.complementos = b.estilo.complementos.filter(c => c !== cod); b.estilo.principal = esPrincipal ? null : cod; if (!esPrincipal && !b.colores.paleta && !b.letras.pareja) usar(e); cambio(); dlg.close(); alCambiar(); };
  $('#fComp').onclick = () => { if (esComp) b.estilo.complementos = b.estilo.complementos.filter(c => c !== cod); else { if (b.estilo.principal === cod) b.estilo.principal = null; b.estilo.complementos.push(cod); } cambio(); dlg.close(); alCambiar(); };
  $('#fUsar')?.addEventListener('click', () => { usar(e); cambio(); aviso('Letras y colores del estilo aplicados.', 'ok'); dlg.close(); alCambiar(); });
  dlg.showModal();
}
function usar(e) {
  const b = B(), par = K.PAREJAS.find(x => x.id === e.pareja);
  if (par) aplicarPareja(par);
  if (e.paleta) b.colores.paleta = e.paleta;
  if (e.iconos && !b.iconos.modelo) b.iconos.modelo = e.iconos;
}
function siguienteCodigo() {
  const n = Math.max(10, ...estilos().map(e => /^R(\d+)$/.exec(e.codigo)?.[1]).filter(Boolean).map(Number));
  return 'R' + String(n + 1).padStart(2, '0');
}
function importarEstilo(alAcabar) {
  if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
  const dlg = $('#dlg'), form = $('#dlgForm'), cod = siguienteCodigo();
  form.innerHTML = `<h2>Importar estilo · ${cod}</h2>
    <p class="muted">Sube un documento .md con la descripción (el mismo formato que los recursos) y, si quieres, un vídeo o una imagen de referencia. Si solo subes un vídeo, el motor lo analizará y creará el recurso.</p>
    <label>Nombre del estilo<input id="iNombre" placeholder="p. ej., Titulares en rojo"></label>
    <label>Documento .md<input type="file" id="iDoc" accept=".md,text/markdown,text/plain"></label>
    <label>Vídeo o imagen de referencia (opcional)<input type="file" id="iRef" accept="video/*,image/*"></label>
    <div class="prog" id="iProg" hidden><i></i></div>
    <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="iOk">Importar</button></div>`;
  $('#iOk').onclick = async () => {
    const nombre = $('#iNombre').value.trim(), doc = $('#iDoc').files[0], ref = $('#iRef').files[0];
    if (!doc && !ref) return aviso('Sube el documento o, al menos, un vídeo de referencia.', 'error');
    if (!nombre) return aviso('Ponle un nombre.', 'error');
    $('#iOk').disabled = true; $('#iProg').hidden = false;
    try {
      const rec = await carpeta('recursos');
      const base = `RECURSO-${cod.slice(1)} ${nombre.replace(/[\\/:*?"<>|]/g, '-')}`;
      let resumen = '';
      if (doc) { const txt = await doc.text(); resumen = txt.replace(/^#.*$/gm, '').replace(/[*_`>#-]/g, '').trim().split(/\n\s*\n/)[0]?.slice(0, 300) || ''; await D.guardarArchivo(rec, base + '.md', txt, 'text/markdown', null); }
      if (ref) await D.subir(ref, rec, { nombre: base + ' referencia.' + ref.name.split('.').pop(), alProgreso: (n, t) => { $('#iProg i').style.width = (n / t * 100) + '%'; } });
      if (ref && ref.type.startsWith('image/')) await D.subir(ref, await carpeta('miniaturas'), { nombre: cod + '.' + ref.name.split('.').pop() });
      S.libs.estilos.push({ id: cod.toLowerCase(), codigo: cod, nombre, descripcion: '', resumen, doc: base, activo: true, importado: new Date().toISOString(), pendienteAnalisis: !doc });
      await guardarLibs(); miniaturas = null;
      if (!doc) { B().analizarNuevo = [...(B().analizarNuevo || []), `${cod} «${nombre}»: analizar el vídeo de referencia y crear el documento del recurso`]; guardarBorrador(); }
      aviso(`Estilo ${cod} importado.${doc ? '' : ' El motor creará su documento en el próximo pedido.'}`, 'ok', 7000);
      dlg.close(); alAcabar();
    } catch (e) { fallo(e); $('#iOk').disabled = false; }
  };
  dlg.showModal();
}

// ═══════════ Tipografías ═══════════
function aplicarPareja(par) {
  const b = B();
  b.letras.pareja = par.id; b.letras.cuantas = Math.min(3, par.fuentes.length);
  b.letras.fuentes = par.fuentes.map((f, i) => ({ rol: K.ROLES_FUENTE[i], ...f }));
}
// Parejas propias (16-dic-2026, Pascual): las que se guardan con «Añadir a parejas recomendadas». Van en los ajustes de Drive
// (como las tipografías importadas), así se ven desde cualquier ordenador.
const propias = () => S.ajustes?.parejasPropias || [];
const parejas = () => [...K.PAREJAS, ...propias().map(p => ({ ...p, propia: true }))];
const firma = fs => fs.map(f => `${f.familia}|${+f.peso || 400}|${f.cursiva ? 1 : 0}`).join('·');
const familias = () => [...K.FUENTES.map(f => f.f), ...(S.ajustes?.fuentesImportadas || []).map(f => f.familia)];
const pesosDe = fam => K.FUENTES.find(f => f.f === fam)?.pesos || [400, 700];
async function cargarImportadas() {
  for (const f of S.ajustes?.fuentesImportadas || []) {
    if ([...document.fonts].some(x => x.family === f.familia)) continue;
    try { const ff = new FontFace(f.familia, await (await fetch(medio(f.id))).arrayBuffer()); await ff.load(); document.fonts.add(ff); } catch { }
  }
}
export async function vistaLetras(caja) {
  const b = B(), L = b.letras;
  const muestra = localStorage.getItem('editor-muestra') || 'Implantes en un día: sonríe sin miedo';
  caja.innerHTML = `<div class="ed-cab"><h1>Tipografías</h1><p class="muted">Cuántas letras usar y cuáles. Por defecto, 2: una para títulos y otra para subtítulos; la tercera solo para acentos (cursiva o manuscrita).</p></div>
    <section class="col ed-card">
      <div class="fila"><b>¿Cuántas?</b><div class="seg">${[1, 2, 3].map(n => `<button type="button" data-n="${n}" class="${L.cuantas === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <label class="ancho-auto">Texto de ejemplo<input id="lMuestra" value="${esc(muestra)}"></label></div>
      <div class="ed-fuentes" id="lSlots"></div>
      <div class="fila" id="lGuardarPar"></div>
    </section>
    <section class="col ed-card"><h2>Parejas recomendadas</h2><div class="ed-parejas">${parejas().map(p => `<button type="button" class="pareja ${L.pareja === p.id ? 'on' : ''}" data-p="${p.id}">
      <b>${esc(p.nombre)}</b>${p.fuentes.map(f => `<span style="${css(f)}">${esc(f.familia)}</span>`).join('')}
      <span class="muted peq">${esc([(p.estilos || []).join(', '), p.propia ? 'Añadida por ti' : '', p.nota].filter(Boolean).join(' · '))}</span>
      ${p.propia ? `<span class="pareja-quitar" role="button" tabindex="0" data-quitar="${p.id}" title="Quitar de las parejas recomendadas">Quitar</span>` : ''}</button>`).join('')}</div></section>
    <section class="col ed-card"><h2>Importar tipografía</h2><p class="muted">Archivos .ttf u .otf. Se copian a la carpeta de tipografías para que el motor los use.</p>
      <label class="btn ghost">Elegir archivo<input type="file" id="lImp" accept=".ttf,.otf,font/ttf,font/otf" hidden></label>
      ${(S.ajustes?.fuentesImportadas || []).length ? `<p class="peq">Importadas: ${S.ajustes.fuentesImportadas.map(f => esc(f.familia) + (f.licencia === 'con licencia' ? ' (con licencia)' : '')).join(', ')}</p>` : ''}</section>`;
  cargarImportadas().then(slots);
  function slots() {
    const t = $('#lMuestra').value;
    $('#lSlots').innerHTML = L.fuentes.slice(0, L.cuantas).map((f, i) => `<div class="slot" data-i="${i}">
      <div class="fila"><select class="sRol">${K.ROLES_FUENTE.map(r => `<option ${r === f.rol ? 'selected' : ''}>${r}</option>`).join('')}</select>
        <select class="sFam">${familias().map(x => `<option ${x === f.familia ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <select class="sPeso">${pesosDe(f.familia).map(p => `<option ${+p === +f.peso ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <label class="ed-check"><input type="checkbox" class="sCur" ${f.cursiva ? 'checked' : ''}> cursiva</label></div>
      <div class="vista-letra" style="${css(f)}">${esc(t)}</div></div>`).join('');
    $$('.slot').forEach(s => {
      const f = L.fuentes[+s.dataset.i];
      const upd = () => { f.rol = $('.sRol', s).value; f.familia = $('.sFam', s).value; f.peso = +$('.sPeso', s).value; { const ps = pesosDe(f.familia).map(Number); if (!ps.includes(f.peso)) f.peso = ps.reduce((a, x) => Math.abs(x - f.peso) < Math.abs(a - f.peso) ? x : a, ps[0]); } f.cursiva = $('.sCur', s).checked; L.pareja = null; cambio(); slots(); };
      $$('select,input', s).forEach(c => c.onchange = upd);
    });
    botonPareja();
  }
  // «Añadir a parejas recomendadas»: con dos o más tipografías elegidas que no sean ya una pareja de la lista
  function botonPareja() {
    const fs = L.fuentes.slice(0, L.cuantas), ya = parejas().find(p => firma(p.fuentes) === firma(fs));
    $('#lGuardarPar').innerHTML = L.cuantas < 2 ? '' : ya
      ? `<span class="muted peq">Esta combinación ya está en las parejas recomendadas («${esc(ya.nombre)}»).</span>`
      : `<button type="button" class="btn ghost" id="lAddPar">＋ Añadir a parejas recomendadas</button>`;
    const btn = $('#lAddPar'); if (!btn) return;
    btn.onclick = async () => {
      const nombre = (prompt('Nombre de la pareja:', fs.map(f => f.familia).filter((x, i, a) => a.indexOf(x) === i).join(' + ')) || '').trim().slice(0, 60);
      if (!nombre) return;
      if (parejas().some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) return aviso(`Ya hay una pareja llamada «${nombre}».`, 'error');
      const nueva = { id: 'propia-' + uid(), nombre, fuentes: fs.map(f => ({ familia: f.familia, peso: +f.peso || 400, cursiva: !!f.cursiva })), estilos: [], cuando: new Date().toISOString() };
      btn.disabled = true;
      try {
        S.ajustes.parejasPropias = [...propias(), nueva];
        await guardarAjustes();
        L.pareja = nueva.id; cambio(); aviso(`Pareja «${nombre}» añadida a las recomendadas.`, 'ok'); vistaLetras(caja);
      } catch (e) { S.ajustes.parejasPropias = propias().filter(p => p.id !== nueva.id); btn.disabled = false; fallo(e); }
    };
  }
  $$('[data-n]', caja).forEach(x => x.onclick = () => {
    L.cuantas = +x.dataset.n;
    while (L.fuentes.length < L.cuantas) L.fuentes.push({ rol: K.ROLES_FUENTE[L.fuentes.length], familia: L.fuentes.length === 2 ? 'Instrument Serif' : 'Inter', peso: 400, cursiva: L.fuentes.length === 2 });
    cambio(); vistaLetras(caja);
  });
  $('#lMuestra').oninput = e => { localStorage.setItem('editor-muestra', e.target.value); $$('.vista-letra').forEach(v => v.textContent = e.target.value); };
  $$('[data-quitar]', caja).forEach(x => {
    const quitar = async ev => {
      ev.stopPropagation(); ev.preventDefault();
      const p = propias().find(y => y.id === x.dataset.quitar);
      if (!p || !confirm(`¿Quitar «${p.nombre}» de las parejas recomendadas? Los pedidos que ya la usan no cambian.`)) return;
      const antes = propias();
      try {
        S.ajustes.parejasPropias = antes.filter(y => y.id !== p.id); await guardarAjustes();
        if (L.pareja === p.id) { L.pareja = null; cambio(); }
        aviso(`«${p.nombre}» quitada.`, 'ok'); vistaLetras(caja);
      } catch (e) { S.ajustes.parejasPropias = antes; fallo(e); }
    };
    x.onclick = quitar; x.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') quitar(ev); };
  });
  $$('[data-p]', caja).forEach(x => x.onclick = () => {
    const p = parejas().find(y => y.id === x.dataset.p);
    if (p.id === 'clinical-nueva' && !confirm('La nueva marca de AVANIA Clinical (Space Grotesk + Space Mono) aún está por confirmar. ¿Usarla en este pedido?')) return;
    aplicarPareja(p); cambio(); vistaLetras(caja);
  });
  $('#lImp').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
    let familia = f.name.replace(/\.(ttf|otf)$/i, '').replace(/[-_](Regular|Bold|Black|Medium|Light|Italic|SemiBold|ExtraBold)$/i, '').replace(/[-_]/g, ' ');
    try { const ff = new FontFace(familia, await f.arrayBuffer()); await ff.load(); document.fonts.add(ff); } catch { return aviso('Ese archivo no parece una fuente válida.', 'error'); }
    const libre = K.FUENTES.some(x => x.f.toLowerCase() === familia.toLowerCase());
    const necesitaLic = K.FUENTES_CON_LICENCIA.some(x => familia.toLowerCase().includes(x));
    let licencia = 'libre';
    if (necesitaLic) { if (!confirm(`«${familia}» no es una fuente libre: para usarla en vídeos de clientes necesitas su licencia.\n\n¿Tienes la licencia?`)) return; licencia = 'con licencia'; }
    else if (!libre) { if (!confirm(`¿«${familia}» es libre (p. ej., de Google Fonts) o tienes su licencia?\n\nSi no lo sabes, pulsa Cancelar y compruébalo antes.`)) return; licencia = 'confirmada por Pascual'; }
    try {
      const sub = await D.subir(f, await carpeta('tipografias'));
      S.ajustes.fuentesImportadas = [...(S.ajustes.fuentesImportadas || []).filter(x => x.familia !== familia), { familia, archivo: f.name, id: sub.id, licencia, cuando: new Date().toISOString() }];
      await guardarAjustes(); aviso(`Tipografía «${familia}» importada.`, 'ok'); vistaLetras(caja);
    } catch (er) { fallo(er); }
  };
}

// ═══════════ Colores ═══════════
export async function vistaColores(caja) {
  const b = B(), sel = b.colores.paleta ? paleta(b.colores.paleta) : null;
  caja.innerHTML = `<div class="ed-cab"><h1>Colores</h1><p class="muted">Paletas guardadas. <b>Los colores son de los gráficos, no de la imagen</b>: si eliges «No tocar el color», el motor no corrige la grabación.</p></div>
    <div class="ed-colores">
      <section class="col ed-card"><h2>Paletas</h2><div class="ed-paletas">${paletas().map(p => { const q = paleta(p.id); return `<button type="button" class="paleta ${b.colores.paleta === p.id ? 'on' : ''}" data-p="${esc(p.id)}">
        <span class="sw">${(q.colores || []).map(c => `<i style="background:${c.hex}" title="${esc(c.nombre)} · ${c.hex}"></i>`).join('') || '<em class="muted peq">sin códigos</em>'}</span>
        <b>${esc(p.nombre)}</b>${p.pendiente ? `<span class="mal-txt peq">${esc(p.pendiente)}</span>` : ''}${p.propia ? '<span class="muted peq">propia</span>' : ''}</button>`; }).join('')}</div>
        <button type="button" class="btn ghost" id="cNueva">Paleta propia</button></section>
      <section class="col ed-card" id="cVista">${sel ? vistaPaleta(sel) : '<div class="empty"><b>Elige una paleta</b>Verás un subtítulo, una palabra resaltada, una tarjeta y una píldora pintados con ella.</div>'}</section>
    </div>`;
  $$('[data-p]', caja).forEach(x => x.onclick = () => { b.colores.paleta = x.dataset.p; cambio(); vistaColores(caja); });
  $('#cNueva').onclick = () => editorPaleta(sel, () => vistaColores(caja));
}
const rol = (p, r) => p.colores.find(c => c.rol === r)?.hex;
function vistaPaleta(p) {
  const fondo = rol(p, 'fondo') || '#1b1b1b', texto = rol(p, 'texto') || '#ffffff', acento = rol(p, 'acento') || rol(p, 'resaltado') || '#d50037';
  const resal = rol(p, 'resaltado') || acento, tarjeta = rol(p, 'tarjeta') || acento, neg = rol(p, 'negativo');
  const textoTarjeta = [texto, '#ffffff', '#000000', fondo].sort((a, c) => contraste(c, tarjeta) - contraste(a, tarjeta))[0];
  const pruebas = [
    ['Texto sobre el fondo', texto, fondo, 4.5], ['Acento sobre el fondo', acento, fondo, 3], ['Resaltado sobre el fondo', resal, fondo, 3],
    ['Texto sobre las tarjetas', texto, tarjeta, 4.5], ...(neg ? [['Negativo sobre el fondo', neg, fondo, 3]] : []),
  ].filter(([, a, c]) => a && c && a !== c);
  const fondoReal = !rol(p, 'fondo');
  return `<h2>${esc(p.nombre)}</h2>
    <div class="maqueta" style="background:${p.degradado && !rol(p, 'fondo') ? `linear-gradient(160deg,${p.degradado.join(',')})` : fondo}">
      ${fondoReal ? '<span class="m-nota">Sin color de fondo: va sobre la imagen</span>' : ''}
      <span class="m-pildora" style="background:${acento};color:${[fondo, '#fff', '#000'].sort((a, c) => contraste(c, acento) - contraste(a, acento))[0]}">NUEVO</span>
      <div class="m-tarjeta" style="background:${tarjeta};color:${textoTarjeta}"><b>3 citas</b><span>sin esperas</span></div>
      <p class="m-sub" style="color:${texto}">Sonríe <span style="color:${resal}">sin miedo</span> desde el primer día</p>
    </div>
    <div class="sw grande">${p.colores.map(c => `<span><i style="background:${c.hex}"></i><b>${esc(c.nombre)}</b><span class="muted peq">${esc(K.ROLES_COLOR[c.rol] || c.rol)} · ${c.hex}</span></span>`).join('')}</div>
    <h3>Contraste</h3>
    <ul class="contraste">${pruebas.map(([n, a, c, min]) => { const r = contraste(a, c); return `<li class="${r < min ? 'mal' : 'bien'}">${r < min ? '✗' : '✓'} ${esc(n)}: ${r.toFixed(1)} ${r < min ? `— <b>no se lee bien</b> (mínimo ${min})` : ''}</li>`; }).join('') || '<li class="muted">Faltan colores para comprobar el contraste.</li>'}</ul>`;
}
function editorPaleta(base, alAcabar) {
  const dlg = $('#dlg'), form = $('#dlgForm');
  const cols = base?.colores?.length ? base.colores.map(c => ({ ...c })) : [{ hex: '#051c2c', rol: 'fondo', nombre: 'Fondo' }, { hex: '#ffffff', rol: 'texto', nombre: 'Texto' }, { hex: '#d50037', rol: 'acento', nombre: 'Acento' }];
  function dib() {
    form.innerHTML = `<h2>Paleta propia</h2>
      <label>Nombre<input id="pNom" value="${esc(base && base.propia ? base.nombre : '')}" placeholder="p. ej., Clínica Sonrisa"></label>
      <label class="peq">Pegar códigos (uno o varios: #0b1d2c, #00aca6…)<input id="pPegar"></label>
      <div class="ed-colores-edit">${cols.map((c, i) => `<div class="fila" data-i="${i}"><input type="color" value="${c.hex}"><input class="hx" value="${c.hex}" size="8"><select>${Object.entries(K.ROLES_COLOR).map(([k, v]) => `<option value="${k}" ${k === c.rol ? 'selected' : ''}>${v}</option>`).join('')}</select><input class="nm" value="${esc(c.nombre)}" placeholder="Nombre"><button type="button" class="ctl" data-q>✕</button></div>`).join('')}</div>
      <button type="button" class="btn ghost" id="pMas">+ Color</button>
      <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="pOk">Guardar paleta</button></div>`;
    $$('[data-i]', form).forEach(f => { const c = cols[+f.dataset.i];
      const [col, hx, sel, nm] = $$('input,select', f);
      col.oninput = () => { c.hex = col.value; hx.value = col.value; };
      hx.onchange = () => { if (/^#?[0-9a-f]{6}$/i.test(hx.value.trim())) { c.hex = '#' + hx.value.trim().replace('#', ''); col.value = c.hex; } else aviso('Código de color no válido (p. ej., #00aca6).', 'error'); };
      sel.onchange = () => c.rol = sel.value; nm.oninput = () => c.nombre = nm.value;
      $('[data-q]', f).onclick = () => { cols.splice(+f.dataset.i, 1); dib(); };
    });
    $('#pMas', form).onclick = () => { cols.push({ hex: '#888888', rol: 'otro', nombre: '' }); dib(); };
    $('#pPegar', form).onchange = e => { for (const m of e.target.value.matchAll(/#?([0-9a-f]{6})\b/gi)) cols.push({ hex: '#' + m[1], rol: 'otro', nombre: '' }); dib(); };
    $('#pOk', form).onclick = async () => {
      const nombre = $('#pNom', form).value.trim(); if (!nombre) return aviso('Ponle un nombre a la paleta.', 'error');
      if (!S.drive) return aviso('Conecta Google Drive para guardarla (se guarda en ajustes.json).', 'error');
      const id = 'propia-' + (base?.propia ? base.id.replace('propia-', '') : uid());
      S.ajustes.paletasPropias = [...(S.ajustes.paletasPropias || []).filter(p => p.id !== id), { id, nombre, colores: cols.map(c => ({ ...c, nombre: c.nombre || K.ROLES_COLOR[c.rol] })), propia: true }];
      try { await guardarAjustes(); B().colores.paleta = id; cambio(); dlg.close(); alAcabar(); aviso('Paleta guardada.', 'ok'); } catch (er) { fallo(er); }
    };
  }
  dib(); dlg.showModal();
}

// ═══════════ Iconos ═══════════
const dibujo = (n, cls = '') => `<svg viewBox="0 0 24 24" class="ic ${cls}" aria-hidden="true">${K.ICONOS_BASE[n]}</svg>`;
export async function vistaIconos(caja) {
  const b = B(), I = b.iconos, ejemplos = Object.keys(K.ICONOS_BASE).slice(0, 6);
  caja.innerHTML = `<div class="ed-cab"><h1>Iconos</h1><p class="muted">Un modelo para todo el vídeo y, si quieres, iconos concretos que tienen que salir sí o sí. Nunca logos de otras marcas.</p></div>
    <div class="ed-modelos">${K.MODELOS_ICONO.map(m => `<button type="button" class="modelo col ${I.modelo === m.id ? 'on' : ''}" data-m="${m.id}">
      <span class="ejemplos m${m.id}">${ejemplos.map(n => `<span title="${esc(n)}">${dibujo(n)}</span>`).join('')}</span>
      <b>${m.id} · ${esc(m.nombre)}</b><span class="muted peq">${esc(m.detalle)} · ${esc(m.origen)}</span></button>`).join('')}</div>
    <section class="col ed-card"><h2>Biblioteca${I.modelo ? ' · ' + esc(I.modelo) : ''}</h2>
      <div class="fila"><input id="iBus" placeholder="Buscar: diente, calendario, monedas…"><label class="btn ghost">Importar iconos<input type="file" id="iImp" accept="image/png,image/svg+xml,.svg,.png" multiple hidden></label></div>
      <div class="ed-biblio" id="iBib"><div class="muted">${S.drive ? 'Cargando…' : 'Conecta Google Drive para ver la biblioteca.'}</div></div>
      ${I.obligatorios.length ? `<p class="peq">Obligatorios: ${I.obligatorios.map(esc).join(', ')}</p>` : ''}</section>
    <section class="col ed-card"><h2>Pedir iconos nuevos</h2><p class="muted">Escribe qué iconos necesitas; el motor los genera con el modelo elegido.</p>
      <textarea id="iPedir" rows="3" placeholder="p. ej., un diente brillando, una agenda con una estrella">${esc(I.pedir)}</textarea></section>`;
  $$('[data-m]', caja).forEach(x => x.onclick = () => { I.modelo = I.modelo === x.dataset.m ? null : x.dataset.m; cambio(); vistaIconos(caja); });
  $('#iPedir').oninput = e => { I.pedir = e.target.value; guardarBorrador(); };
  let archivos = [];
  async function cargar() {
    if (!S.drive) return;
    try {
      const raiz = await carpeta('iconos');
      const modelos = I.modelo ? [I.modelo] : K.MODELOS_ICONO.map(m => m.id);
      archivos = [];
      for (const m of modelos) { const c = await D.hijo(raiz, m, true); if (c) archivos.push(...(await D.listar(c.id, { tipo: "mimeType contains 'image/'" })).map(f => ({ ...f, modelo: m }))); }
      pintarBib();
    } catch (e) { $('#iBib').innerHTML = `<div class="mal-txt">${esc(e.message)}</div>`; }
  }
  function pintarBib() {
    const q = $('#iBus').value.trim().toLowerCase();
    const l = archivos.filter(f => !q || f.name.toLowerCase().includes(q));
    $('#iBib').innerHTML = l.length ? l.map(f => { const n = f.name.replace(/\.[^.]+$/, ''), on = I.obligatorios.includes(`${f.modelo}/${n}`); return `<button type="button" class="bib ${on ? 'on' : ''}" data-n="${esc(f.modelo + '/' + n)}" title="${on ? 'Quitar de obligatorios' : 'Marcar como obligatorio'}"><img src="${medio(f.id)}" alt="" loading="lazy"><span>${esc(n)}</span><i>${esc(f.modelo)}</i></button>`; }).join('')
      : `<div class="muted">${archivos.length ? 'Ningún icono con ese nombre.' : 'Aún no hay iconos en la carpeta de este modelo. Impórtalos o pídelos nuevos.'}</div>`;
    $$('.bib').forEach(x => x.onclick = () => { const n = x.dataset.n; I.obligatorios = I.obligatorios.includes(n) ? I.obligatorios.filter(y => y !== n) : [...I.obligatorios, n]; cambio(); pintarBib(); });
  }
  $('#iBus').oninput = pintarBib;
  $('#iImp').onchange = async e => {
    const fs = [...e.target.files]; e.target.value = '';
    if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
    const destino = I.modelo || (prompt('¿A qué modelo van? Escribe IC1…IC5 o el nombre de un modelo nuevo', 'IC5') || '').trim();
    if (!destino) return;
    try { const c = await D.asegurarCarpeta(await carpeta('iconos'), destino); for (const f of fs) await D.subir(f, c.id); aviso(`${fs.length} icono(s) importado(s) a ${destino}.`, 'ok'); cargar(); } catch (er) { fallo(er); }
  };
  cargar();
}

// ═══════════ Música y efectos de sonido ═══════════
const AUDIO = "mimeType contains 'audio/' or name contains '.mp3' or name contains '.wav' or name contains '.m4a'";
export async function vistaMusica(caja) {
  const b = B(), M = b.musica;
  caja.innerHTML = `<div class="ed-cab"><h1>Música</h1><p class="ed-nota alerta peq">No uses música de vídeos de otros canales: YouTube y Meta pueden bloquear el vídeo.</p></div>
    <section class="col ed-card"><h2>Para este pedido</h2>
      <div class="ed-grid2"><label>Pista<select id="mPista"><option value="">Elige…</option><option value="__sin" ${M.sin ? 'selected' : ''}>Sin música</option></select></label>
        <label>Empieza en el segundo<input type="number" id="mInicio" min="0" step="1" value="${+M.inicio || 0}"></label></div>
      <div class="seg niveles">${K.NIVELES_MUSICA.map(n => `<button type="button" data-nv="${n.id}" class="${M.nivel === n.id ? 'on' : ''}" title="${esc(n.detalle)}"><b>${n.nombre}</b><span class="peq">${esc(n.detalle)}</span></button>`).join('')}</div>
      <p class="muted peq">Volumen final siempre −14 LUFS.</p></section>
    <section class="col ed-card"><h2>Pistas</h2><div class="fila"><label class="btn ghost">Importar música<input type="file" id="mImp" accept=".mp3,.wav,.m4a,audio/*" hidden></label></div><div id="mLista" class="ed-pistas"><div class="muted">${S.drive ? 'Cargando…' : 'Conecta Google Drive para ver tus pistas.'}</div></div></section>
    <section class="col ed-card"><h2>Efectos de sonido</h2>
      <div class="fila"><b>¿Cuántos?</b><div class="seg">${K.CANTIDAD_SONIDOS.map(c => `<button type="button" data-sc="${c}" class="${M.sonidos === c ? 'on' : ''}">${c}</button>`).join('')}</div></div>
      <div class="fila etqs-sel">${K.SONIDOS.map(s => `<label class="ed-check"><input type="checkbox" data-st="${s}" ${M.tiposSonido.includes(s) ? 'checked' : ''}> ${s}</label>`).join('')}</div>
      <div class="fila"><label class="btn ghost">Importar efecto<input type="file" id="sImp" accept=".mp3,.wav,.m4a,audio/*" multiple hidden></label></div>
      <div id="sLista" class="ed-pistas peq"></div></section>`;
  $('#mInicio').oninput = e => { M.inicio = Math.max(0, +e.target.value || 0); guardarBorrador(); };
  $$('[data-nv]', caja).forEach(x => x.onclick = () => { M.nivel = x.dataset.nv; cambio(); $$('[data-nv]').forEach(y => y.classList.toggle('on', y === x)); });
  $$('[data-sc]', caja).forEach(x => x.onclick = () => { M.sonidos = x.dataset.sc; cambio(); $$('[data-sc]').forEach(y => y.classList.toggle('on', y === x)); });
  $$('[data-st]', caja).forEach(x => x.onchange = () => { M.tiposSonido = $$('[data-st]').filter(y => y.checked).map(y => y.dataset.st); guardarBorrador(); });
  let pistas = [], fichas = {};
  async function cargar() {
    if (!S.drive) return;
    try {
      const mid = await carpeta('musica');
      const todo = await D.listar(mid);
      pistas = todo.filter(f => /\.(mp3|wav|m4a|aac|aif+)$/i.test(f.name) || (f.mimeType || '').startsWith('audio/'));
      const fi = todo.filter(f => f.name.endsWith('.ficha.json'));
      fichas = {}; await Promise.all(fi.map(async f => { try { fichas[f.name.replace('.ficha.json', '')] = { ...(await D.leerJSON(f.id)), _id: f.id }; } catch { } }));
      const sel = $('#mPista'); sel.innerHTML = `<option value="">Elige…</option><option value="__sin" ${M.sin ? 'selected' : ''}>Sin música</option>` + pistas.map(p => `<option value="${p.id}" ${M.pista === p.id ? 'selected' : ''}>${esc(fichas[p.name]?.titulo || p.name)}</option>`).join('');
      pintarPistas();
      const sid = await carpeta('sonidos');
      const sonidos = (await D.listar(sid)).filter(f => /\.(mp3|wav|m4a|aac)$/i.test(f.name) || (f.mimeType || '').startsWith('audio/'));
      $('#sLista').innerHTML = sonidos.length ? sonidos.map(s => `<div class="pista"><b>${esc(s.name)}</b><audio controls preload="none" src="${medio(s.id)}"></audio></div>`).join('') : '<div class="muted">Aún no hay efectos en la carpeta.</div>';
    } catch (e) { $('#mLista').innerHTML = `<div class="mal-txt">${esc(e.message)}</div>`; }
  }
  function pintarPistas() {
    const faltan = K.MUSICA_CONOCIDA.filter(c => !pistas.some(p => p.name.toLowerCase().includes(c.buscar)));
    $('#mLista').innerHTML = (pistas.length ? pistas.map(p => { const f = fichas[p.name] || {}, con = K.MUSICA_CONOCIDA.find(c => p.name.toLowerCase().includes(c.buscar));
      return `<div class="pista ${M.pista === p.id ? 'on' : ''}" data-id="${p.id}"><div class="fila"><b>${esc(f.titulo || p.name)}</b>${!f.titulo && con ? `<span class="pe-aviso tu">Conocida: dala de alta</span>` : ''}
        <span class="muted peq">${[f.bpm ? f.bpm + ' BPM' : null, f.ambiente, f.licencia, f.uso].filter(Boolean).map(esc).join(' · ') || 'Sin ficha'}</span></div>
        <div class="fila"><audio controls preload="none" src="${medio(p.id)}"></audio><button type="button" class="btn ghost peq" data-f="${p.id}">Ficha</button><button type="button" class="btn peq" data-u="${p.id}">Usar</button></div></div>`; }).join('') : '<div class="muted">No hay pistas en la carpeta de música.</div>')
      + (faltan.length ? `<p class="muted peq">No encuentro en la carpeta: ${faltan.map(c => '«' + esc(c.titulo) + '»').join(', ')}. Súbelas con «Importar música».</p>` : '');
    $$('[data-u]').forEach(x => x.onclick = () => { const p = pistas.find(y => y.id === x.dataset.u); M.pista = p.id; M.pistaNombre = fichas[p.name]?.titulo || p.name; M.sin = false; cambio(); $('#mPista').value = p.id; pintarPistas(); });
    $$('[data-f]').forEach(x => x.onclick = () => ficha(pistas.find(y => y.id === x.dataset.f)));
    $$('audio').forEach(a => a.addEventListener('loadedmetadata', () => { const t = a.closest('.pista')?.querySelector('.muted'); if (t && !t.dataset.d) { t.dataset.d = 1; t.textContent += ` · ${Math.floor(a.duration / 60)}:${String(Math.round(a.duration % 60)).padStart(2, '0')}`; } }, { once: true }));
  }
  function ficha(p, nueva = null) {
    const f = { ...(fichas[p.name] || {}), ...(nueva || {}) }, con = K.MUSICA_CONOCIDA.find(c => p.name.toLowerCase().includes(c.buscar));
    if (!f.titulo && con) { f.titulo = con.titulo; f.uso = f.uso || con.uso; }
    const dlg = $('#dlg'), form = $('#dlgForm');
    form.innerHTML = `<h2>Ficha de la pista</h2><p class="muted peq">${esc(p.name)}</p>
      <div class="ed-grid2"><label>Título<input id="fT" value="${esc(f.titulo || '')}"></label><label>BPM<input id="fB" type="number" value="${esc(f.bpm || '')}"></label>
      <label>Ambiente<select id="fA"><option></option>${K.AMBIENTES.map(a => `<option ${a === f.ambiente ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label>Licencia<select id="fL"><option></option>${K.LICENCIAS.map(a => `<option ${a === f.licencia ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label class="ancho">Para qué la uso<input id="fU" value="${esc(f.uso || '')}"></label></div>
      <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="fOk">Guardar</button></div>`;
    $('#fOk').onclick = async () => {
      const d = { titulo: $('#fT').value.trim(), bpm: +$('#fB').value || null, ambiente: $('#fA').value, licencia: $('#fL').value, uso: $('#fU').value.trim(), archivo: p.name, driveId: p.id };
      if (!d.licencia) return aviso('Indica la licencia de la pista.', 'error');
      try { await D.guardarArchivo(await carpeta('musica'), p.name + '.ficha.json', d, 'application/json', fichas[p.name]?._id || null); dlg.close(); aviso('Ficha guardada.', 'ok'); cargar(); } catch (e) { fallo(e); }
    };
    dlg.showModal();
  }
  $('#mPista').onchange = e => { const v = e.target.value; M.sin = v === '__sin'; M.pista = M.sin || !v ? null : v; const p = pistas.find(x => x.id === v); M.pistaNombre = p ? fichas[p.name]?.titulo || p.name : ''; cambio(); pintarPistas(); };
  $('#mImp').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
    const lic = prompt(`Licencia de «${f.name}»: escribe 1 (propia), 2 (libre de derechos) o 3 (banco con licencia).\n\nNo uses música de vídeos de otros canales: YouTube y Meta pueden bloquear el vídeo.`);
    const licencia = { 1: 'Propia', 2: 'Libre de derechos', 3: 'Banco con licencia' }[String(lic).trim()];
    if (!licencia) return aviso('Sin licencia no se importa.', 'error');
    try { const sub = await D.subir(f, await carpeta('musica')); await cargar(); ficha({ id: sub.id, name: sub.name }, { licencia, titulo: f.name.replace(/\.[^.]+$/, '') }); } catch (er) { fallo(er); }
  };
  $('#sImp').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error'); try { const c = await carpeta('sonidos'); for (const f of fs) await D.subir(f, c); aviso('Efecto(s) importado(s).', 'ok'); cargar(); } catch (er) { fallo(er); } };
  cargar();
}
