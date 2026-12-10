// Nuevo pedido: brutos (1–5) subidos a Drive, datos, opciones y «Enviar a edición».
import * as D from './drive.js';
import * as K from './catalogo.js';
import { analizar, tam, dur, esVideo } from './brutos.js';
import { S, $, B, $$, esc, uid, slug, hoy, aviso, fallo, carpeta, guardarBorrador, nuevoBorrador, estilo, paleta, guardarClientes, equipos, equipo, medio } from './estado.js';
import { ir, elegirCarpeta, avisoSinDrive } from './main.js';
import * as PL from './plantillas.js';
import { seguimiento } from '/js/seguimiento.js';
import { barraCambio } from './cambio.js';

const RT = new Map();   // uid → { file, estado, cargado, total, vel, ctrl }   (brutos y recursos del tutorial)
// ¿Es un tutorial? (estilo R11 como principal o complemento)
export const esTutorial = b => [b.estilo?.principal, ...(b.estilo?.complementos || [])].includes(K.ESTILO_TUTORIAL);
const dos = n => String(n).padStart(2, '0');
const limpio = s => String(s || '').trim().replace(/[\\/:*?"<>|]/g, '-');
const nombreCarpetaTutorial = b => `${dos(+b.tutorial.numero || 0)} ${limpio(b.datos.nombre) || 'Tutorial'}`;
// Lote (7-dic, Pascual: «enviarte archivos por lotes y dejarte trabajando»): un pedido por bruto con la misma configuración
const enLote = (b = B()) => !!b.lote && !esTutorial(b);
const maxBrutos = (b = B()) => enLote(b) ? K.MAX_LOTE : K.MAX_BRUTOS;
const procesarYa = (b = B()) => b.procesar !== false;
const sinExt = n => String(n || '').replace(/\.[^.]{1,5}$/, '').trim();
const nombreLote = (b, x) => [b.datos.nombre.trim(), sinExt(x.nombre)].filter(Boolean).join(' · ');

export async function vistaNuevo(caja) {
  const b = B(), d = b.datos;
  const clientes = [...S.clientes]; if (d.cliente && !clientes.includes(d.cliente)) clientes.push(d.cliente);
  caja.innerHTML = `
  <div class="ed-cab"><h1>Nuevo pedido</h1><p class="muted">Sube de 1 a 5 brutos (o hasta 20 en lote: un vídeo por bruto), rellena los datos y elige estilo, letras, colores, iconos y música en el menú. Todo se guarda solo mientras lo preparas.</p></div>
  <section class="col ed-card pl-sec" id="plSec"></section>
  ${esTutorial(b) ? `<section class="col ed-card tut">
    <h2>Tutorial <span class="muted peq">(estilo ${K.ESTILO_TUTORIAL})</span></h2>
    <div class="ed-grid2">
      <label>Tutorial nº<input id="tNum" inputmode="numeric" value="${esc(b.tutorial.numero)}" placeholder="—"></label>
      <div class="tut-carpeta"><span class="muted peq">Carpeta en Drive</span><b id="tCarpeta"></b><span class="muted peq">Dentro: brutos, capturas y salida. El número se cuenta por cliente.</span></div>
    </div>
  </section>` : ''}
  <section class="col ed-card">
    <h2>Brutos <span class="muted peq" id="brutosMax">(de 1 a ${maxBrutos(b)}${enLote(b) ? ': cada uno será un vídeo' : ''})</span></h2>
    <div id="macBrutos"></div>
    <div class="ed-soltar" id="zona" tabindex="0">
      <b id="zonaTit">Arrastra aquí los brutos</b><span class="muted">MP4, MOV, HEVC, ProRes… Se suben directamente a tu Google Drive (aguanta archivos de varios GB y sigue si se corta la conexión).</span>
      <div class="fila"><label class="btn">Elegir archivos<input type="file" id="fIn" accept="video/*,.mov,.mp4,.m4v,.hevc,.mxf,.mts" multiple hidden></label><button type="button" class="btn ghost" id="fDrive">Elegir uno que ya está en Drive</button></div>
    </div>
    <ol class="ed-brutos" id="lista"></ol>
  </section>
  ${esTutorial(b) ? `<section class="col ed-card">
    <h2>Capturas y recursos <span class="muted peq">(hasta ${K.MAX_RECURSOS})</span></h2>
    <div class="ed-soltar" id="rZona" tabindex="0">
      <b>Arrastra aquí las capturas, grabaciones de pantalla y documentos</b><span class="muted">Imágenes (PNG, JPG…), vídeos de pantalla y guion o pasos (PDF, Word, texto). Ordénalas como salen en el vídeo: al enviar se numeran 01, 02, 03…</span>
      <div class="fila"><label class="btn">Elegir archivos<input type="file" id="rIn" accept="${K.ACEPTA_RECURSOS}" multiple hidden></label></div>
    </div>
    <ol class="ed-recursos" id="rLista"></ol>
  </section>` : ''}

  <section class="col ed-card">
    <h2>Datos del pedido</h2>
    <div class="ed-grid2">
      <label>Cliente<select id="dCliente"><option value="">Elige…</option>${clientes.map(c => `<option ${c === d.cliente ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__nuevo">+ Añadir cliente…</option></select></label>
      <label>Nombre del vídeo${enLote(b) ? ' <span class="muted peq">(opcional en lote: va delante del nombre de cada archivo)</span>' : ''}<input id="dNombre" value="${esc(d.nombre)}" placeholder="p. ej., Implantes en un día"></label>
      <label>Destino<select id="dDestino">${K.DESTINOS.map(x => `<option ${x === d.destino ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Formato<select id="dFormato">${K.FORMATOS.map(x => `<option ${x === d.formato ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Duración objetivo<input id="dDuracion" value="${esc(d.duracion)}" placeholder="p. ej., 45 s o 8–10 min"></label>
      <label>Llamada a la acción<select id="dCta"><option value="">Elige…</option>${K.CTAS.map(x => `<option ${x === d.cta ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="ancho">Texto de la llamada a la acción<input id="dCtaTexto" value="${esc(d.ctaTexto)}" placeholder="p. ej., Comenta IMPLANTE y te mando la info"></label>
      <label class="ancho">Guion o pauta <span class="muted peq">(pega el texto o adjunta un .md)</span><textarea id="dGuion" rows="5">${esc(d.guion)}</textarea>
        <span class="fila peq"><label class="btn ghost peq">Adjuntar .md<input type="file" id="dGuionF" accept=".md,.txt,text/markdown,text/plain" hidden></label><span class="muted" id="dGuionN">${esc(d.guionArchivo)}</span></span></label>
      <label class="ancho">Nombres difíciles <span class="muted peq">(marcas y tecnicismos, para que la transcripción no se equivoque)</span><input id="dDificiles" value="${esc(d.nombresDificiles)}" placeholder="Duesthetic, all-on-4, ortodoncia invisible…"></label>
      <label class="ancho">Notas<textarea id="dNotas" rows="3">${esc(d.notas)}</textarea></label>
    </div>
  </section>

  <section class="col ed-card">
    <h2>Opciones de edición</h2>
    <div class="ed-opciones">${(Object.entries(K.OPCIONES).forEach(([k, o]) => { if (o.antiguos?.[b.opciones[k]]) b.opciones[k] = o.antiguos[b.opciones[k]]; }), '')}${Object.entries(K.OPCIONES).map(([k, o]) => `<div class="opc"><b>${o.titulo}</b><div class="seg">${o.valores.map(v => `<button type="button" data-o="${k}" data-val="${esc(v)}" class="${b.opciones[k] === v ? 'on' : ''}">${esc(v)}</button>`).join('')}</div></div>`).join('')}</div>
    <div id="lutSec"></div>
    <p class="muted peq">Regla fija: los colores elegidos son de los gráficos, no de la imagen. Si eliges «No tocar», el motor no corrige la grabación.</p>
    <p class="muted peq"><b>Automático:</b> el motor no para a que apruebes el corte ni la muestra; hace el vídeo entero de una vez y luego lo revisas completo en el Revisor (las correcciones también se aplican y se generan solas).</p>
  </section>
  <section class="col ed-card" id="envioSec"></section>
  ${equipos().length ? `<section class="col ed-card">
    <h2>Dónde se edita</h2>
    <div class="seg" id="oMotor"><button type="button" data-m="servidor">Servidor</button>${equipos().map(e => `<button type="button" data-m="${esc(e.id)}"><span class="punto ${e.conectado ? 'on' : ''}"></span>${esc(e.nombre)}</button>`).join('')}</div>
    <p class="muted peq" id="oMotorNota"></p>
  </section>` : ''}`;
  if ($('#oMotor')) {
    const pintaMotor = () => {
      const m = motorDe(b), e = equipo(m);
      $$('#oMotor [data-m]').forEach(x => x.classList.toggle('on', x.dataset.m === m));
      $('#oMotorNota').textContent = !e ? 'Siempre encendido. Va algo más lento que un Mac.'
        : e.conectado ? `«${e.nombre}» está conectado${e.trabajando ? ` (ahora edita «${e.trabajando}»; este pedido esperará su turno)` : ''}.`
        : `«${e.nombre}» no está conectado ahora. Si lo eliges, el pedido espera a que se encienda (o lo pasas a otro equipo desde la sala de edición).`;
    };
    $$('#oMotor [data-m]').forEach(x => x.onclick = () => { b.motor = x.dataset.m; try { localStorage.setItem('editor-motor', b.motor); } catch { } guardarBorrador(); pintaMotor(); pintarMac(); pintarSeleccion(); });
    pintaMotor();
  }
  avisoSinDrive(caja, 'subir los brutos');

  pintarBrutos(); pintarMac(); pintarPlantilla(caja); pintarEnvio();
  if (esTutorial(b)) prepararTutorial(caja);
  const zona = $('#zona');
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('encima'); };
  zona.ondragleave = () => zona.classList.remove('encima');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('encima'); anadir([...e.dataTransfer.files]); };
  $('#fIn').onchange = e => { anadir([...e.target.files]); e.target.value = ''; };
  $('#fDrive').onclick = async () => {
    if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
    if (B().brutos.length >= maxBrutos()) return aviso(`Como mucho ${maxBrutos()} brutos${enLote() ? ' en un lote' : ' por pedido'}.`, 'error');
    const r = await elegirCarpeta('Elegir un bruto de Drive', { archivos: "mimeType contains 'video/'" });
    if (!r?.archivo) return;
    const f = r.archivo, m = f.videoMediaMetadata || {};
    B().brutos.push({ uid: uid(), nombre: f.name, tamano: +f.size || null, papel: papelPorDefecto(), nota: '', driveId: f.id, deDrive: true,
      meta: { duracion: m.durationMillis ? m.durationMillis / 1000 : null, ancho: m.width || null, alto: m.height || null, orientacion: m.width ? (m.width > m.height ? 'Horizontal' : m.width < m.height ? 'Vertical' : 'Cuadrado') : null, miniatura: f.thumbnailLink || null, color: { texto: 'Se leerá en el motor' } } });
    guardarBorrador(); pintarBrutos();
  };

  // Datos
  const enlazar = (id, k) => { $(id).oninput = $(id).onchange = e => { d[k] = e.target.value; guardarBorrador(); pintarSeleccion(); }; };
  enlazar('#dNombre', 'nombre'); $('#dNombre').addEventListener('input', () => { if (enLote()) { pintarBrutos(); pintarEnvio(); } }); enlazar('#dDestino', 'destino'); enlazar('#dFormato', 'formato'); enlazar('#dDuracion', 'duracion');
  enlazar('#dCta', 'cta'); enlazar('#dCtaTexto', 'ctaTexto'); enlazar('#dGuion', 'guion'); enlazar('#dDificiles', 'nombresDificiles'); enlazar('#dNotas', 'notas');
  $('#dDestino').addEventListener('change', e => { const f = { 'YouTube 16:9': '16:9', Reel: '9:16', Short: '9:16', LinkedIn: '4:5' }[e.target.value]; if (f) { d.formato = f; $('#dFormato').value = f; guardarBorrador(); } });
  $('#dCliente').onchange = async e => {
    if (e.target.value === '__nuevo') {
      const n = (prompt('Nombre del cliente nuevo') || '').trim();
      if (n) { await guardarClientes([...S.clientes.filter(c => c !== n), n]); d.cliente = n; } guardarBorrador(); return vistaNuevo(caja);
    }
    d.cliente = e.target.value; guardarBorrador(); pintarSeleccion();
    // Plantilla predeterminada del cliente: se pone sola si el pedido no tiene plantilla o tiene otra sin tocar
    const def = PL.porDefecto(d.cliente), act = PL.plantilla(b.plantilla);
    if (def && def.id !== b.plantilla && (!act || !PL.conCambios(b, act))) {
      PL.aplicar(b, def); aviso(`Puesta la plantilla «${def.nombre}» (predeterminada de ${d.cliente}).`, 'ok', 7000);
      if (esTutorial(b) && !b.tutorial.carpeta) b.tutorial.numero = '';
      return vistaNuevo(caja);
    }
    if (esTutorial(b) && !b.tutorial.carpeta) { b.tutorial.numero = ''; sugerirNumero(); }
  };
  $('#dGuionF').onchange = async e => { const f = e.target.files[0]; if (!f) return; d.guion = await f.text(); d.guionArchivo = f.name; $('#dGuion').value = d.guion; $('#dGuionN').textContent = f.name; guardarBorrador(); };
  $$('[data-o]', caja).forEach(x => x.onclick = () => { b.opciones[x.dataset.o] = x.dataset.val; guardarBorrador(); $$(`[data-o="${x.dataset.o}"]`).forEach(y => y.classList.toggle('on', y === x)); if (x.dataset.o === 'color') pintarLut(); });
  pintarLut();
}

// ───────── LUT (9-dic, pedido de Pascual) ─────────
// Con «Aplicar LUT» se elige cuál, de la carpeta «09 LUTs». Cada LUT puede tener al lado su imagen de ejemplo
// «<nombre del LUT>.ejemplo.jpg» (el motor no la baja: solo sincroniza .cube/.3dl/.md/.txt).
const ES_LUT = /\.(cube|3dl)$/i, ES_EJEMPLO = /\.ejemplo\.(jpe?g|png|webp)$/i;
const baseLut = n => n.replace(/\.[^.]+$/, '');
const SIN_LUTS = 'Aún no hay LUTs en la carpeta «09 LUTs». Impórtalos con «Importar LUT».';
let luts = null;   // { lista: [{ id, name, ejemplo }] }
let repintarLuts = () => pintarLut();   // la galería que se ve ahora (pedido o Librerías › Looks)
async function cargarLuts(forzar = false) {
  if (luts?.lista && !forzar) return luts.lista;
  const todo = await D.listar(await carpeta('luts'));
  const ej = Object.fromEntries(todo.filter(f => ES_EJEMPLO.test(f.name)).map(f => [f.name.replace(ES_EJEMPLO, ''), f.id]));
  luts = { lista: todo.filter(f => ES_LUT.test(f.name)).map(f => ({ id: f.id, name: f.name, ejemplo: ej[baseLut(f.name)] || null })) };
  return luts.lista;
}
const PLANA = 'Imagen plana (log), cámara desconocida';
export function pintarLut() {
  const sec = $('#lutSec'); if (!sec) return;
  const b = B();
  if (b.opciones.color === 'Look de película') return pintarLook(sec, b);
  if (b.opciones.color === PLANA) { sec.innerHTML = `<p class="muted peq lut-plana">Para vídeos grabados en log (imagen gris y lavada) cuando no se sabe con qué cámara ni hay LUT. El motor mira si la cámara está en los datos del vídeo y, si hay un LUT de esa marca en «09 LUTs», lo usa; si no, hace una corrección fuerte a ojo (contraste, color y piel) comparando fotogramas antes de aplicarla a todo.</p>`; return; }
  if (b.opciones.color !== 'Aplicar LUT') { sec.innerHTML = ''; return; }
  pintarLutEn(sec, b);
}
// Galería de LUTs en una caja: la del pedido (con «Aplicar LUT») o la de Librerías › Looks (`alElegir` repinta la vista entera).
function pintarLutEn(sec, b, alElegir = null) {
  const enLib = !!alElegir, elegido = () => b.opciones.color === 'Aplicar LUT';
  const pinta = (lista, msg = '') => {
    const sel = elegido() ? b.opciones.lut || null : null;
    sec.innerHTML = `<div class="opc lut-cab"><b>LUT</b><div class="fila"><select id="lutSel">${enLib && !elegido() ? '<option value="-" selected>Sin LUT</option>' : ''}<option value="">Automático (el de la cámara de cada bruto)</option>${(lista || []).map(l => `<option value="${l.id}" ${sel?.id === l.id ? 'selected' : ''}>${esc(baseLut(l.name))}</option>`).join('')}${sel && lista && !lista.some(l => l.id === sel.id) ? `<option value="${esc(sel.id)}" selected>${esc(baseLut(sel.nombre))} (ya no está en la carpeta)</option>` : ''}</select>
        <button type="button" class="btn ghost peq" id="lutImp">Importar LUT</button></div></div>
      ${msg ? `<p class="muted peq">${msg}</p>` : ''}
      ${lista?.length ? `<div class="lut-galeria">${lista.map(l => `<div class="lut ${sel?.id === l.id ? 'on' : ''}" data-lut="${l.id}" role="button" tabindex="0" title="Usar este LUT">
          ${l.ejemplo ? `<img src="${medio(l.ejemplo)}" alt="" loading="lazy">` : `<span class="lut-sin">Sin imagen de ejemplo</span>`}
          <span class="lut-n">${esc(baseLut(l.name))}</span>
          <button type="button" class="btn ghost peq" data-lutej="${l.id}">${l.ejemplo ? 'Cambiar ejemplo' : 'Añadir ejemplo'}</button></div>`).join('')}</div>` : ''}
      <p class="muted peq">${enLib ? 'Al elegir un LUT, «Color de la imagen» del pedido pasa a «Aplicar LUT». ' : ''}Automático: el motor lee la marca, el modelo y el perfil (D-Log, S-Log3, C-Log, V-Log…) de cada bruto al recibirlo y, si está grabado en log y hay un LUT de esa cámara aquí, lo usa; los brutos normales no llevan LUT. Si eliges uno, lo aplica a todos los brutos del pedido.</p>`;
    $('#lutSel', sec).onchange = e => elegir(e.target.value, lista);
    $$('[data-lut]', sec).forEach(x => {
      x.onclick = ev => { if (!ev.target.closest('[data-lutej]')) elegir(x.dataset.lut, lista); };
      x.onkeydown = ev => { if (ev.key === 'Enter' && ev.target === x) elegir(x.dataset.lut, lista); };
    });
    $$('[data-lutej]', sec).forEach(x => x.onclick = () => dialogoLut(lista.find(l => l.id === x.dataset.lutej)));
    $('#lutImp', sec).onclick = () => dialogoLut(null);
  };
  const elegir = (id, lista) => {
    if (id === '-') return;
    const l = (lista || []).find(y => y.id === id);
    b.opciones.lut = l ? { id: l.id, nombre: l.name } : (id && b.opciones.lut?.id === id ? b.opciones.lut : null);
    b.opciones.color = 'Aplicar LUT';
    guardarBorrador(); alElegir ? alElegir() : pinta(lista, lista?.length ? '' : SIN_LUTS);
  };
  repintarLuts = () => pintarLutEn(sec, b, alElegir);
  if (!S.drive) return pinta(null, 'Conecta Google Drive en Ajustes para ver tus LUTs.');
  if (luts?.lista) return pinta(luts.lista, luts.lista.length ? '' : SIN_LUTS);
  pinta(null, 'Cargando LUTs…');
  cargarLuts().then(l => { if (sec.isConnected && (enLib || B().opciones.color === 'Aplicar LUT')) pinta(l, l.length ? '' : SIN_LUTS); })
    .catch(e => pinta(null, `<span class="mal-txt">${esc(e.message)}</span>`));
}
// Lo que va en pedido.json → opciones.look: el motor copia el fotograma a biblioteca/looks/ y usa grade/evitar como receta.
const lookJSON = b => { const l = b.opciones.color === 'Look de película' && K.lookPorId(b.opciones.look); return l ? { id: l.id, pelicula: l.pelicula, nombre: l.nombre, original: l.original, imagen: 'looks/' + l.imagen, grade: l.grade, evitar: l.evitar } : null; };
// «Look de película» (9-dic): galería de los 10 looks de la guía con su fotograma, nombre y paleta. Antes del look el motor pasa
// siempre los brutos D-Log por el LUT de DJI (si no, el look sale lavado). «Copiar prompt» = el prompt de la guía para Higgsfield.
const urlLook = l => '/editor/looks/' + encodeURIComponent(l.imagen);
function pintarLook(sec, b, alElegir = null) {
  const sel = b.opciones.color === 'Look de película' ? b.opciones.look || '' : '';
  sec.innerHTML = `<div class="opc lut-cab"><b>Look</b><div class="fila"><select id="lookSel"><option value="">Elige una película…</option>${K.LOOKS.map(l => `<option value="${l.id}" ${sel === l.id ? 'selected' : ''}>${esc(l.pelicula)} · ${esc(l.nombre)}</option>`).join('')}</select></div></div>
    <div class="lut-galeria look-galeria">${K.LOOKS.map(l => `<div class="lut look ${sel === l.id ? 'on' : ''}" data-look="${l.id}" role="button" tabindex="0" title="Usar el look de ${esc(l.pelicula)}">
        <img src="${urlLook(l)}" alt="Fotograma de ${esc(l.pelicula)}" loading="lazy">
        <span class="look-pal">${l.paleta.map(c => `<i style="background:${c}"></i>`).join('')}</span>
        <span class="lut-n">${esc(l.pelicula)}</span><span class="look-es">${esc(l.nombre)}</span>
        <span class="look-txt">${esc(l.es)}</span>
        <button type="button" class="btn ghost peq" data-lookp="${l.id}" title="Copia el prompt de la guía (en inglés) para pegarlo en una herramienta de IA que reilumina vídeo, como Higgsfield Relight">Copiar prompt</button></div>`).join('')}</div>
    <p class="muted peq">${alElegir ? 'Al elegir un look, «Color de la imagen» del pedido pasa a «Look de película». ' : ''}El motor imita el color, el contraste, el grano y el brillo de la película (no cambia de dónde viene la luz ni añade nada). Los brutos en D-Log pasan antes por el LUT de DJI. La piel se mantiene natural.</p>`;
  const elegir = id => {
    b.opciones.look = K.lookPorId(id) ? id : null;
    if (b.opciones.look) b.opciones.color = 'Look de película';
    guardarBorrador(); alElegir ? alElegir() : pintarLook(sec, b);
  };
  $('#lookSel', sec).onchange = e => elegir(e.target.value);
  $$('[data-look]', sec).forEach(x => {
    x.onclick = ev => { if (!ev.target.closest('[data-lookp]')) elegir(x.dataset.look); };
    x.onkeydown = ev => { if (ev.key === 'Enter' && ev.target === x) elegir(x.dataset.look); };
  });
  $$('[data-lookp]', sec).forEach(x => x.onclick = async () => {
    try { await navigator.clipboard.writeText(K.promptLook(K.lookPorId(x.dataset.lookp))); aviso('Prompt copiado.', 'ok'); }
    catch { aviso('No se ha podido copiar: el navegador no lo permite.', 'error'); }
  });
}
// ───────── Librerías › Looks (10-dic, pedido de Pascual) ─────────
// Looks de película y LUTs en una sola página del menú. Elegir uno cambia «Color de la imagen» del pedido (o del cambio de estilo).
export function vistaLooks(caja) {
  const pinta = () => {
    const b = B(), c = b.opciones.color, lk = c === 'Look de película' && K.lookPorId(b.opciones.look);
    const ahora = lk ? `Look de película · ${esc(lk.pelicula)} (${esc(lk.nombre)})` : c === 'Aplicar LUT' ? `LUT · ${b.opciones.lut ? esc(baseLut(b.opciones.lut.nombre)) : 'automático (el de la cámara)'}` : esc(c || K.OPCIONES.color.def);
    caja.innerHTML = `<div class="ed-cab"><h1>Looks</h1><p class="muted">Looks de película y LUTs para el color del vídeo. El que elijas se usa en ${S.enCambio ? 'el cambio de estilo' : 'el pedido'} que estás preparando.</p></div>
      <div class="looks-ahora"><span class="muted">Ahora:</span> <b id="lkAhora">${ahora}</b>
        ${lk || c === 'Aplicar LUT' ? '<button type="button" class="btn ghost peq" id="lkQuitar">Quitar (color como se grabó)</button>' : ''}</div>
      <h2 class="looks-tit">Looks de película</h2><div id="lkPeli"></div>
      <h2 class="looks-tit">LUTs</h2><div id="lkLut"></div>`;
    pintarLook($('#lkPeli', caja), b, refrescar);
    pintarLutEn($('#lkLut', caja), b, refrescar);
    const q = $('#lkQuitar', caja); if (q) q.onclick = () => { b.opciones.color = K.OPCIONES.color.def; b.opciones.look = null; b.opciones.lut = null; refrescar(); };
  };
  const refrescar = () => { guardarBorrador(); pinta(); pintarSeleccion(); };
  pinta();
  return { salir: () => { repintarLuts = () => pintarLut(); } };
}
// Imagen de ejemplo reducida a 960 px por el lado largo (JPEG), para que la galería cargue rápido.
async function reducir(f) {
  try {
    const bm = await createImageBitmap(f), k = Math.min(1, 960 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
    return bl ? new File([bl], 'ejemplo.jpg', { type: 'image/jpeg', lastModified: Date.now() }) : f;
  } catch { return f; }
}
// Importar un LUT nuevo con su imagen de ejemplo, o poner o cambiar la imagen de uno que ya está.
function dialogoLut(existente) {
  if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
  const dlg = $('#dlg'), form = $('#dlgForm');
  const txtOk = existente ? 'Guardar imagen' : 'Importar';
  form.innerHTML = `<h2>${existente ? 'Imagen de ejemplo del LUT' : 'Importar LUT'}</h2>
    ${existente ? `<p class="muted peq">${esc(existente.name)}</p>` : `<p class="muted peq">Archivo .cube o .3dl y, si quieres, una imagen que enseñe cómo queda (por ejemplo, una captura de un vídeo con el LUT puesto); se puede añadir después. Se guardan en la carpeta «09 LUTs» de Drive.</p>
    <label class="ancho">Archivo del LUT<input type="file" id="lutF" accept=".cube,.3dl"></label>`}
    <label class="ancho">Imagen de ejemplo${existente ? '' : ' <span class="muted">(opcional)</span>'}<input type="file" id="lutE" accept="image/jpeg,image/png,image/webp"></label>
    <div class="lut-previa" id="lutPrev"></div>
    <div class="dlg-pie"><button value="no" class="btn ghost">Cancelar</button><button type="button" class="btn" id="lutOk">${txtOk}</button></div>`;
  $('#lutE', form).onchange = e => { const f = e.target.files[0]; $('#lutPrev', form).innerHTML = f ? `<img src="${URL.createObjectURL(f)}" alt="">` : ''; };
  $('#lutOk', form).onclick = async () => {
    const lf = existente ? null : $('#lutF', form).files[0], ef = $('#lutE', form).files[0];
    if (!existente && !lf) return aviso('Elige el archivo del LUT (.cube o .3dl).', 'error');
    if (lf && !ES_LUT.test(lf.name)) return aviso('El LUT tiene que ser un archivo .cube o .3dl.', 'error');
    if (existente && !ef) return aviso('Elige la imagen de ejemplo.', 'error');
    const btn = $('#lutOk', form), listo = () => { btn.disabled = false; btn.textContent = txtOk; };
    btn.disabled = true; btn.textContent = 'Subiendo…';
    try {
      const cid = await carpeta('luts'), lista = await cargarLuts(true);
      let nombre = existente?.name || lf.name;
      if (lf) {
        if (lista.some(l => l.name === lf.name)) { listo(); return aviso(`Ya hay un LUT llamado «${lf.name}». Cámbiale el nombre al archivo o usa «Cambiar ejemplo» en el que ya está.`, 'error'); }
        nombre = (await D.subir(lf, cid)).name;
      }
      const viejo = existente?.ejemplo;
      if (ef) {
        await D.subir(await reducir(ef), cid, { nombre: baseLut(nombre) + '.ejemplo.jpg' });
        if (viejo) await D.aPapelera(viejo).catch(() => { });
      }
      const nueva = await cargarLuts(true);
      if (lf) { const l = nueva.find(x => x.name === nombre); if (l) { B().opciones.lut = { id: l.id, nombre: l.name }; B().opciones.color = 'Aplicar LUT'; guardarBorrador(); } }
      dlg.close(); aviso(lf ? `LUT «${baseLut(nombre)}» importado y elegido para este pedido.` : 'Imagen de ejemplo guardada.', 'ok'); repintarLuts(); pintarSeleccion();
    } catch (e) { listo(); fallo(e); }
  };
  dlg.showModal();
}

// Mac elegido en «Dónde se edita»: lista de su carpeta Brutos (no se sube nada; el Mac los edita desde ahí)
let listaMac = { id: null, datos: null };
async function pintarMac(refrescar = false) {
  const caja = $('#macBrutos'); if (!caja) return;
  const b = B(), e = equipo(motorDe(b));
  $('#zonaTit').textContent = e ? `¿No está en «${e.nombre}»? Arrástralo aquí y se sube a Drive` : 'Arrastra aquí los brutos';
  if (!e) { caja.innerHTML = ''; return; }
  if (listaMac.id !== e.id || refrescar || !listaMac.datos) {
    if (listaMac.id !== e.id) listaMac = { id: e.id, datos: null };
    caja.innerHTML = `<div class="mac-brutos"><p class="muted peq">${refrescar ? 'Leyendo' : 'Buscando'} la carpeta Brutos de «${esc(e.nombre)}»…</p></div>`;
    try { const r = await fetch(`/editor/api/equipo-brutos?id=${encodeURIComponent(e.id)}${refrescar ? '&refrescar=1' : ''}`); listaMac = { id: e.id, datos: r.ok ? await r.json() : null }; }
    catch { listaMac = { id: e.id, datos: null }; }
    if (equipo(motorDe(B()))?.id !== e.id) return;   // ha cambiado de equipo mientras tanto
  }
  const d = listaMac.datos || {}, lista = d.lista || [], elegidos = new Set(b.brutos.filter(x => x.mac && x.equipo === e.id).map(x => x.mac));
  const hace = t => { const m = Math.round((Date.now() - new Date(t)) / 60e3); return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es-ES'); };
  caja.innerHTML = `<div class="mac-brutos">
    <div class="mb-cab"><div><b>Carpeta Brutos de «${esc(e.nombre)}»</b><code>${esc(d.carpeta || '~/AvaniaReels/Brutos')}</code></div>
      <button type="button" class="btn ghost" id="mbAct">Actualizar lista</button></div>
    <p class="muted peq">Deja los vídeos en esa carpeta del Mac y márcalos aquí. <b>No se suben a Drive</b> (ni antes ni después): el Mac los edita desde ahí y a Drive solo va lo demás (pedido, versiones, correcciones), para que vaya rápido.</p>
    ${!d.conectado && !lista.length ? `<p class="mb-aviso peq">«${esc(e.nombre)}» no está conectado: enciéndelo para ver su carpeta.</p>`
      : !d.lista ? '<p class="muted peq">El Mac todavía no ha mandado la lista. Pulsa «Actualizar lista».</p>'
      : !lista.length ? '<p class="muted peq">La carpeta está vacía. Copia ahí los vídeos (desde la cámara, AirDrop, una tarjeta…) y pulsa «Actualizar lista».</p>'
      : `<ul class="mb-lista">${lista.map(x => {
          const copiando = Date.now() - new Date(x.modificado) < 15e3;
          return `<li><label class="${elegidos.has(x.nombre) ? 'on' : ''}"><input type="checkbox" data-n="${esc(x.nombre)}" ${elegidos.has(x.nombre) ? 'checked' : ''} ${copiando ? 'disabled' : ''}>
            <span class="mb-n" title="${esc(x.nombre)}">${esc(x.nombre)}</span>
            <span class="muted peq">${[tam(x.tamano), x.duracion ? dur(x.duracion) : null, x.ancho ? `${x.ancho}×${x.alto}` : null, copiando ? 'copiándose…' : hace(x.modificado)].filter(Boolean).map(esc).join(' · ')}</span></label></li>`; }).join('')}</ul>`}
  </div>`;
  $('#mbAct').onclick = () => pintarMac(true);
  $$('.mb-lista input', caja).forEach(c => c.onchange = () => {
    const x = lista.find(y => y.nombre === c.dataset.n), bb = B(); if (!x) return;
    if (c.checked) {
      if (bb.brutos.length >= maxBrutos(bb)) { c.checked = false; return aviso(`Como mucho ${maxBrutos(bb)} brutos${enLote(bb) ? ' en un lote' : ' por pedido'}.`, 'error'); }
      const or = x.ancho ? (x.ancho > x.alto ? 'Horizontal' : x.ancho < x.alto ? 'Vertical' : 'Cuadrado') : null;
      bb.brutos.push({ uid: uid(), nombre: x.nombre, tamano: x.tamano, papel: papelPorDefecto(), nota: '', driveId: null, mac: x.nombre, equipo: e.id,
        meta: { duracion: x.duracion, ancho: x.ancho, alto: x.alto, orientacion: or, miniatura: null, color: { texto: 'Se leerá en el motor' } } });
    } else bb.brutos = bb.brutos.filter(y => !(y.mac === x.nombre && y.equipo === e.id));
    guardarBorrador(); pintarBrutos(); pintarSeleccion(); pintarMac();
  });
}

// Plantilla del pedido (arriba del todo): elegir, ver si se ha cambiado algo y guardarlo
function pintarPlantilla(caja) {
  const sec = $('#plSec'); if (!sec) return;
  const b = B(), l = PL.lista(), pl = PL.plantilla(b.plantilla), cambios = PL.conCambios(b, pl), r = PL.resumen(PL.foto(b));
  const grupos = [...new Set(l.map(p => p.cliente || ''))].sort((a, z) => (a === b.datos.cliente ? -1 : z === b.datos.cliente ? 1 : 0) || (a || '~').localeCompare(z || '~'));
  sec.innerHTML = `<h2>Plantilla</h2>
    <div class="pl-fila">
      <select id="plSel"><option value="">${l.length ? 'Sin plantilla (lo eliges todo a mano)' : 'Todavía no hay plantillas'}</option>${grupos.map(g => `<optgroup label="${esc(g || 'Para cualquier cliente')}">${l.filter(p => (p.cliente || '') === g).map(p => `<option value="${esc(p.id)}" ${p.id === b.plantilla ? 'selected' : ''}>${p.predeterminada ? '★ ' : ''}${esc(p.nombre)}</option>`).join('')}</optgroup>`).join('')}</select>
      ${pl && cambios ? `<button type="button" class="btn ghost" id="plGuardarCambios">Guardar los cambios en la plantilla</button>` : ''}
      <button type="button" class="btn ghost" id="plGuardarNueva">Guardar como plantilla</button>
    </div>
    <p class="muted peq"><span class="inv-pal">${r.colores}</span>${esc(r.texto)}${pl ? (cambios ? ' · <span class="pe-aviso">has cambiado algo respecto a la plantilla</span>' : ' · <b>igual que la plantilla</b>') : ''}</p>`;
  $('#plSel').onchange = e => {
    const n = PL.plantilla(e.target.value);
    if (!n) { b.plantilla = null; guardarBorrador(); pintarSeleccion(); return pintarPlantilla(caja); }
    PL.aplicar(b, n); aviso(`Puesta la plantilla «${n.nombre}».`, 'ok'); pintarSeleccion(); vistaNuevo(caja);
  };
  $('#plGuardarNueva').onclick = () => PL.dialogoGuardar(b, () => { pintarSeleccion(); pintarPlantilla(caja); });
  if ($('#plGuardarCambios')) $('#plGuardarCambios').onclick = async () => {
    if (!confirm(`¿Guardar en «${pl.nombre}» el estilo, las letras, los colores, los iconos, la música y las opciones de este pedido? Los pedidos ya enviados no cambian.`)) return;
    try { await PL.actualizarCon(b, pl.id); pintarSeleccion(); pintarPlantilla(caja); } catch (e) { fallo(e); }
  };
}

// «Cómo se envía» (7-dic): un vídeo o un lote (un pedido por bruto) y procesar ya o dejarlo en «Enviados»
function pintarEnvio() {
  const sec = $('#envioSec'); if (!sec) return;
  const b = B(), tut = esTutorial(b), lote = enLote(b), pr = procesarYa(b);
  sec.innerHTML = `<h2>Cómo se envía</h2>
    <div class="ed-opciones">
      ${tut ? '' : `<div class="opc"><b>Vídeos</b><div class="seg" id="oLote"><button type="button" data-v="0" class="${lote ? '' : 'on'}">Un vídeo con todos los brutos</button><button type="button" data-v="1" class="${lote ? 'on' : ''}">Lote: un vídeo por bruto</button></div></div>`}
      <div class="opc"><b>Procesar al enviar</b><div class="seg" id="oProcesar"><button type="button" data-v="1" class="${pr ? 'on' : ''}">Sí, empieza ya</button><button type="button" data-v="0" class="${pr ? '' : 'on'}">No, que espere en «Enviados»</button></div></div>
    </div>
    <p class="muted peq">${lote ? `<b>Lote:</b> cada bruto (hasta ${K.MAX_LOTE}) se envía como un pedido aparte, con esta misma configuración y el nombre de su archivo${b.datos.nombre.trim() ? ` detrás de «${esc(b.datos.nombre.trim())}»` : ''}. ` : ''}${pr ? 'El motor empieza en cuanto lo recibe; si son varios, uno detrás de otro.' : 'Se queda en «Enviados» con el interruptor apagado. Cuando quieras, enciéndelo en el tablero de Pedidos (o «Procesar todos») y pasa a edición.'}</p>`;
  $$('#oLote [data-v]', sec).forEach(x => x.onclick = () => {
    const si = x.dataset.v === '1';
    if (!si && b.brutos.length > K.MAX_BRUTOS) return aviso(`Hay ${b.brutos.length} brutos: un vídeo admite como mucho ${K.MAX_BRUTOS}. Quita alguno antes.`, 'error', 7000);
    b.lote = si; guardarBorrador(); pintarEnvio(); pintarBrutos(); pintarSeleccion();
    const m = $('#brutosMax'); if (m) m.textContent = `(de 1 a ${maxBrutos(b)}${enLote(b) ? ': cada uno será un vídeo' : ''})`;
  });
  $$('#oProcesar [data-v]', sec).forEach(x => x.onclick = () => { b.procesar = x.dataset.v === '1'; guardarBorrador(); pintarEnvio(); pintarSeleccion(); });
}

const papelPorDefecto = () => B().brutos.some(x => x.papel === 'Principal') ? 'Segunda cámara' : 'Principal';

async function anadir(files) {
  const b = B();
  const videos = files.filter(esVideo), otros = files.length - videos.length;
  if (otros) aviso(`${otros} archivo(s) no parecen vídeo y no se han añadido.`, 'error');
  const sitio = maxBrutos(b) - b.brutos.length;
  if (videos.length > sitio) aviso(`Como mucho ${maxBrutos(b)} brutos${enLote(b) ? ' en un lote' : ' por pedido'}. ${sitio ? `Solo caben ${sitio} más.` : 'Quita alguno para añadir otro.'}`, 'error', 7000);
  for (const file of videos.slice(0, Math.max(0, sitio))) {
    // ¿Es un bruto cuya subida se cortó? Se retoma.
    let x = b.brutos.find(y => !y.driveId && y.nombre === file.name && y.tamano === file.size);
    if (!x) { x = { uid: uid(), nombre: file.name, tamano: file.size, papel: papelPorDefecto(), nota: '', driveId: null, meta: null }; b.brutos.push(x); }
    RT.set(x.uid, { file, estado: 'leyendo', cargado: 0, total: file.size });
    guardarBorrador(); pintarBrutos();
    analizar(file).then(m => { x.meta = m; guardarBorrador(); pintarBrutos(); }).catch(() => {});
    subirUno(x);
  }
}

async function carpetaBrutos() {
  const b = B();
  if (b.carpetaBrutos) return b.carpetaBrutos;
  if (esTutorial(b)) { const t = await carpetaTutorial(); b.carpetaBrutos = t.brutos; guardarBorrador(); return t.brutos; }
  if (!b.id) b.id = `${hoy()} ${slug(b.datos.nombre) || 'pedido'}-${uid().slice(-4)}`;
  const raiz = await carpeta('brutos');
  const f = await D.asegurarCarpeta(raiz, b.id);
  b.carpetaBrutos = f.id; guardarBorrador(); return f.id;
}
async function subirUno(x) {
  const rt = RT.get(x.uid); if (!rt) return;
  if (!S.drive) { rt.estado = 'sin-drive'; return pintarBrutos(); }
  rt.ctrl = new AbortController(); rt.estado = 'subiendo'; rt.error = null;
  let ult = { t: performance.now(), n: 0 };
  try {
    const padre = await carpetaBrutos();
    const f = await D.subir(rt.file, padre, { senal: rt.ctrl.signal, alProgreso: (n, total) => {
      rt.cargado = n; rt.total = total;
      const t = performance.now(); if (t - ult.t > 1500) { rt.vel = (n - ult.n) / ((t - ult.t) / 1000); ult = { t, n }; }
      pintarProgreso(x.uid);
    } });
    x.driveId = f.id; rt.estado = 'subido'; guardarBorrador();
  } catch (e) {
    if (e.name === 'AbortError') rt.estado = 'pausado';
    else { rt.estado = 'error'; rt.error = e.message; }
  }
  pintarBrutos(); pintarSeleccion();
}

function estadoDe(x) {
  const rt = RT.get(x.uid);
  if (x.driveId) return { cls: 'ok', txt: x.deDrive ? 'Ya estaba en Drive' : 'Subido a Drive ✓' };
  if (x.mac) return { cls: 'ok', txt: `En la carpeta Brutos de «${equipo(x.equipo)?.nombre || 'el Mac'}» · no se sube` };
  if (!rt) return { cls: 'mal', txt: 'Subida interrumpida: vuelve a elegir este archivo y seguirá donde iba' };
  return { subiendo: { cls: 'va', txt: 'Subiendo…' }, leyendo: { cls: 'va', txt: 'Preparando…' }, pausado: { cls: 'mal', txt: 'En pausa' }, error: { cls: 'mal', txt: rt.error || 'Error' }, 'sin-drive': { cls: 'mal', txt: 'Conecta Google Drive para subirlo' } }[rt.estado] || { cls: '', txt: rt.estado };
}
function pintarBrutos() {
  const ol = $('#lista'); if (!ol) return;
  const b = B();
  ol.innerHTML = b.brutos.map((x, i) => {
    const m = x.meta || {}, e = estadoDe(x), rt = RT.get(x.uid);
    const pct = x.driveId || x.mac ? 100 : rt?.total ? Math.floor(rt.cargado / rt.total * 100) : 0;
    return `<li class="bruto" draggable="true" data-uid="${x.uid}">
      <span class="asa" title="Arrastra para cambiar el orden">⋮⋮</span><span class="num">${i + 1}</span>
      <div class="mini">${m.miniatura ? `<img src="${esc(m.miniatura)}" alt="" referrerpolicy="no-referrer">` : '<span>sin vista previa</span>'}</div>
      <div class="info">
        <b title="${esc(x.nombre)}">${esc(x.nombre)}</b>
        <span class="muted peq">${[tam(x.tamano), m.duracion != null ? dur(m.duracion) : null, m.ancho ? `${m.ancho}×${m.alto}` : null, m.orientacion, m.color?.texto].filter(Boolean).map(esc).join(' · ') || 'Leyendo datos…'}</span>
        <div class="prog ${e.cls}" data-prog="${x.uid}"><i style="width:${pct}%"></i></div>
        <span class="peq est ${e.cls}" data-est="${x.uid}">${esc(e.txt)}${!x.driveId && rt?.estado === 'subiendo' ? ` · ${pct} % · ${tam(rt.cargado)} de ${tam(rt.total)}` : ''}</span>
      </div>
      <div class="campos">
        ${enLote(b) ? `<span class="peq lote-nom" title="Nombre del vídeo de este bruto">Vídeo: <b>${esc(nombreLote(b, x))}</b></span>` : `<select data-k="papel">${K.PAPELES.map(p => `<option ${p === x.papel ? 'selected' : ''}>${p}</option>`).join('')}</select>`}
        <input data-k="nota" placeholder="Nota (opcional)" value="${esc(x.nota)}">
      </div>
      <div class="acc">
        ${rt && !x.driveId && rt.estado === 'subiendo' ? '<button type="button" class="ctl" data-a="pausa" title="Pausar">❚❚</button>' : ''}
        ${rt && !x.driveId && ['pausado', 'error', 'sin-drive'].includes(rt.estado) ? '<button type="button" class="ctl" data-a="seguir" title="Seguir subiendo">▶</button>' : ''}
        <button type="button" class="ctl" data-a="quitar" title="Quitar del pedido">✕</button>
      </div></li>`;
  }).join('');
  $$('.bruto', ol).forEach(li => {
    const x = b.brutos.find(y => y.uid === li.dataset.uid);
    $$('[data-k]', li).forEach(c => c.oninput = c.onchange = () => { x[c.dataset.k] = c.value; guardarBorrador(); });
    $$('[data-a]', li).forEach(btn => btn.onclick = async () => {
      const rt = RT.get(x.uid);
      if (btn.dataset.a === 'pausa') rt?.ctrl?.abort();
      if (btn.dataset.a === 'seguir') subirUno(x);
      if (btn.dataset.a === 'quitar') {
        if (!confirm(`¿Quitar «${x.nombre}» del pedido?${x.driveId && !x.deDrive ? ' (El archivo se queda en Drive.)' : ''}`)) return;
        rt?.ctrl?.abort(); RT.delete(x.uid); b.brutos = b.brutos.filter(y => y !== x); guardarBorrador(); pintarBrutos(); pintarSeleccion(); if (x.mac) pintarMac();
      }
    });
    // Orden arrastrable
    li.ondragstart = e => { e.dataTransfer.setData('text/x-bruto', x.uid); li.classList.add('moviendo'); };
    li.ondragend = () => li.classList.remove('moviendo');
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-bruto')) { e.preventDefault(); li.classList.add('sobre'); } };
    li.ondragleave = () => li.classList.remove('sobre');
    li.ondrop = e => {
      const de = e.dataTransfer.getData('text/x-bruto'); if (!de) return;
      e.preventDefault(); e.stopPropagation(); li.classList.remove('sobre');
      const a = b.brutos.findIndex(y => y.uid === de), z = b.brutos.findIndex(y => y.uid === x.uid);
      const [m] = b.brutos.splice(a, 1); b.brutos.splice(z, 0, m); guardarBorrador(); pintarBrutos();
    };
  });
}
let tProg = 0;
function pintarProgreso(id) {
  const t = performance.now(); if (t - tProg < 250) return; tProg = t;
  const rt = RT.get(id), x = B().brutos.find(y => y.uid === id); if (!rt || !x) return;
  const pct = Math.floor(rt.cargado / rt.total * 100);
  const bar = document.querySelector(`[data-prog="${id}"] i`); if (bar) bar.style.width = pct + '%';
  const est = document.querySelector(`[data-est="${id}"]`);
  if (est) est.textContent = `Subiendo… · ${pct} % · ${tam(rt.cargado)} de ${tam(rt.total)}${rt.vel ? ` · ${tam(rt.vel)}/s` : ''}`;
}
window.addEventListener('beforeunload', e => { if ([...RT.values()].some(r => r.estado === 'subiendo')) { e.preventDefault(); e.returnValue = ''; } });

// ───────── Tutoriales (R11): número, carpeta propia y capturas/recursos ─────────
function prepararTutorial(caja) {
  const b = B();
  const pintaCarpeta = () => { const c = $('#tCarpeta'); if (c) c.textContent = `11 Tutoriales / ${b.datos.cliente || '(cliente)'} / ${+b.tutorial.numero > 0 ? nombreCarpetaTutorial(b) : '(número) ' + (b.datos.nombre || '(nombre del vídeo)')}`; };
  $('#tNum').oninput = e => { b.tutorial.numero = e.target.value.replace(/\D/g, '').slice(0, 3); guardarBorrador(); pintaCarpeta(); pintarSeleccion(); };
  $('#dNombre').addEventListener('input', pintaCarpeta);
  $('#dCliente').addEventListener('change', pintaCarpeta);
  pintaCarpeta(); pintarRecursos();
  if (!b.tutorial.numero) sugerirNumero().then(pintaCarpeta);
  const zona = $('#rZona');
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('encima'); };
  zona.ondragleave = () => zona.classList.remove('encima');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('encima'); anadirRecursos([...e.dataTransfer.files]); };
  $('#rIn').onchange = e => { anadirRecursos([...e.target.files]); e.target.value = ''; };
}
// Siguiente número libre del cliente: el mayor «NN …» de su carpeta de tutoriales + 1
async function sugerirNumero() {
  const b = B(); if (!b.datos.cliente || !S.drive) return;
  try {
    const cli = await D.hijo(await carpeta('tutoriales', { crear: true }), limpio(b.datos.cliente), true);
    const usados = cli ? (await D.listar(cli.id, { soloCarpetas: true })).map(f => +(f.name.match(/^(\d+)\s/) || [])[1] || 0) : [];
    if (b.tutorial.numero) return;   // lo ha escrito mientras tanto
    b.tutorial.numero = String(Math.max(0, ...usados) + 1); guardarBorrador();
    const i = $('#tNum'); if (i) i.value = b.tutorial.numero;
  } catch { }
}
// La carpeta del tutorial (se crea al subir el primer archivo): 11 Tutoriales/<cliente>/<NN> <nombre>/{brutos,capturas}
let creandoTutorial = null;   // el bruto y las capturas pueden pedirla a la vez: se crea una sola vez
function carpetaTutorial() {
  const t = B().tutorial;
  if (t.carpeta && t.brutos && t.capturas) return Promise.resolve(t);
  return creandoTutorial ||= crearCarpetaTutorial().finally(() => { creandoTutorial = null; });
}
async function crearCarpetaTutorial() {
  const b = B(), t = b.tutorial;
  if (!b.datos.cliente || !b.datos.nombre.trim() || !(+t.numero > 0)) throw new Error('Antes de subir archivos del tutorial, pon el cliente, el nombre del vídeo y el número del tutorial.');
  const cli = await D.asegurarCarpeta(await carpeta('tutoriales', { crear: true }), limpio(b.datos.cliente));
  const nombre = nombreCarpetaTutorial(b);
  if (await D.hijo(cli.id, nombre, true)) throw new Error(`Ya hay una carpeta «${nombre}» en los tutoriales de ${b.datos.cliente}. Cambia el número del tutorial.`);
  const c = await D.crearCarpeta(cli.id, nombre);
  const [br, ca] = await Promise.all([D.crearCarpeta(c.id, 'brutos'), D.crearCarpeta(c.id, 'capturas')]);
  Object.assign(t, { carpeta: c.id, carpetaNombre: nombre, cliente: cli.id, brutos: br.id, capturas: ca.id });
  if (!b.id) b.id = `${hoy()} ${slug(b.datos.nombre) || 'tutorial'}-${uid().slice(-4)}`;
  guardarBorrador();
  const n = $('#tNum'); if (n) { n.disabled = true; n.title = 'La carpeta ya está creada con este número'; }
  return t;
}
let colaRecursos = Promise.resolve();
function anadirRecursos(files) {
  const b = B();
  const sitio = K.MAX_RECURSOS - b.recursos.length;
  if (files.length > sitio) aviso(`Como mucho ${K.MAX_RECURSOS} capturas y recursos por tutorial. ${sitio ? `Solo caben ${sitio} más.` : ''}`, 'error', 7000);
  for (const file of files.slice(0, Math.max(0, sitio))) {
    let x = b.recursos.find(y => !y.driveId && y.nombre === file.name && y.tamano === file.size);
    if (!x) { x = { uid: uid(), nombre: file.name, tamano: file.size, tipo: K.tipoRecurso(file), nota: '', driveId: null }; b.recursos.push(x); }
    RT.set(x.uid, { file, estado: 'en cola', cargado: 0, total: file.size, vista: x.tipo === 'imagen' ? URL.createObjectURL(file) : null });
    colaRecursos = colaRecursos.then(() => subirRecurso(x));   // de una en una: no satura la conexión
  }
  guardarBorrador(); pintarRecursos(); pintarSeleccion();
}
async function subirRecurso(x) {
  const rt = RT.get(x.uid); if (!rt || x.driveId || !B().recursos.includes(x)) return;
  if (!S.drive) { rt.estado = 'sin-drive'; return pintarRecursos(); }
  rt.estado = 'subiendo'; rt.ctrl = new AbortController(); pintarRecursos();
  try {
    const t = await carpetaTutorial();
    const f = await D.subir(rt.file, t.capturas, { senal: rt.ctrl.signal, alProgreso: (n, total) => { rt.cargado = n; rt.total = total; const i = document.querySelector(`[data-rprog="${x.uid}"] i`); if (i) i.style.width = Math.floor(n / total * 100) + '%'; } });
    x.driveId = f.id; rt.estado = 'subido'; guardarBorrador();
  } catch (e) { rt.estado = e.name === 'AbortError' ? 'pausado' : 'error'; rt.error = e.message; if (rt.estado === 'error') aviso(e.message, 'error', 8000); }
  pintarRecursos(); pintarSeleccion();
}
function pintarRecursos() {
  const ol = $('#rLista'); if (!ol) return;
  const b = B();
  const icono = { imagen: '🖼', video: '🎬', documento: '📄' };
  ol.innerHTML = b.recursos.map((x, i) => {
    const rt = RT.get(x.uid), est = x.driveId ? ['ok', 'En Drive ✓'] : !rt ? ['mal', 'Subida interrumpida: vuelve a añadir este archivo'] : ({ 'en cola': ['va', 'En cola'], subiendo: ['va', 'Subiendo…'], pausado: ['mal', 'En pausa'], error: ['mal', rt.error || 'Error'], 'sin-drive': ['mal', 'Conecta Google Drive'] })[rt.estado] || ['va', ''];
    return `<li class="recurso" draggable="true" data-uid="${x.uid}">
      <span class="asa" title="Arrastra para cambiar el orden">⋮⋮</span><span class="num">${dos(i + 1)}</span>
      <div class="rmini">${rt?.vista ? `<img src="${rt.vista}" alt="">` : `<span>${icono[x.tipo] || '📄'}</span>`}</div>
      <div class="info"><b title="${esc(x.nombre)}">${esc(x.nombre)}</b><span class="muted peq">${esc(x.tipo)} · ${tam(x.tamano)}</span>
        ${x.driveId ? '' : `<div class="prog ${est[0]}" data-rprog="${x.uid}"><i style="width:${rt?.total ? Math.floor(rt.cargado / rt.total * 100) : 0}%"></i></div>`}
        <span class="peq est ${est[0]}">${esc(est[1])}</span></div>
      <input data-k="nota" placeholder="Qué se ve o qué hay que señalar (opcional)" value="${esc(x.nota)}">
      <div class="acc">${rt && !x.driveId && ['pausado', 'error', 'sin-drive'].includes(rt.estado) ? '<button type="button" class="ctl" data-a="seguir" title="Seguir">▶</button>' : ''}<button type="button" class="ctl" data-a="quitar" title="Quitar">✕</button></div></li>`;
  }).join('');
  $$('.recurso', ol).forEach(li => {
    const x = b.recursos.find(y => y.uid === li.dataset.uid);
    $('[data-k=nota]', li).oninput = e => { x.nota = e.target.value; guardarBorrador(); };
    $$('[data-a]', li).forEach(btn => btn.onclick = () => {
      if (btn.dataset.a === 'seguir') { colaRecursos = colaRecursos.then(() => subirRecurso(x)); return; }
      if (!confirm(`¿Quitar «${x.nombre}» del tutorial?${x.driveId ? ' (Se queda en la carpeta de capturas de Drive.)' : ''}`)) return;
      RT.get(x.uid)?.ctrl?.abort(); RT.delete(x.uid); b.recursos = b.recursos.filter(y => y !== x); guardarBorrador(); pintarRecursos(); pintarSeleccion();
    });
    li.ondragstart = e => { e.dataTransfer.setData('text/x-recurso', x.uid); li.classList.add('moviendo'); };
    li.ondragend = () => li.classList.remove('moviendo');
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-recurso')) { e.preventDefault(); li.classList.add('sobre'); } };
    li.ondragleave = () => li.classList.remove('sobre');
    li.ondrop = e => {
      const de = e.dataTransfer.getData('text/x-recurso'); if (!de) return;
      e.preventDefault(); e.stopPropagation(); li.classList.remove('sobre');
      const a = b.recursos.findIndex(y => y.uid === de), z = b.recursos.findIndex(y => y.uid === x.uid);
      const [m] = b.recursos.splice(a, 1); b.recursos.splice(z, 0, m); guardarBorrador(); pintarRecursos();
    };
  });
}

// ───────── Barra del pedido (abajo) y resumen en el menú ─────────
export function pintarSeleccion() {
  const b = B(); if (!b) return;
  const e = b.estilo.principal ? [b.estilo.principal, ...b.estilo.complementos].join(' + ') : '';
  $('#selEstilo').textContent = e;
  $('#selLetras').textContent = b.letras.fuentes.slice(0, b.letras.cuantas).length ? String(b.letras.cuantas) : '';
  $('#selColores').innerHTML = b.colores.paleta ? (paleta(b.colores.paleta)?.colores || []).slice(0, 3).map(c => `<i style="background:${c.hex}"></i>`).join('') : '';
  $('#selIconos').textContent = b.iconos.modelo || '';
  $('#selMusica').textContent = b.musica.sin ? 'sin' : b.musica.pista ? '♪' : '';
  { const s = $('#selLooks'); if (s) s.textContent = b.opciones.color === 'Look de película' && b.opciones.look ? '🎞' : b.opciones.color === 'Aplicar LUT' ? 'LUT' : ''; }
  { const pl = PL.plantilla(b.plantilla), s = $('#selPlantilla'); if (s) { s.textContent = pl ? (PL.conCambios(b, pl) ? '★*' : '★') : ''; s.title = pl ? pl.nombre + (PL.conCambios(b, pl) ? ' (con cambios)' : '') : ''; } }
  pintarBarra(!$('#barraPedido').hidden);
}
export function pintarBarra(ver) {
  const bar = $('#barraPedido'); bar.hidden = !ver; $('#main').classList.toggle('con-barra', ver); if (!ver) return;
  if (S.enCambio) return barraCambio(bar);
  const b = B(), faltan = queFalta();
  const subiendo = b.brutos.filter(x => !x.driveId && !x.mac).length;
  bar.innerHTML = `<div class="resumen">
      <span><b>${enLote(b) ? `Lote de ${b.brutos.length} vídeo${b.brutos.length === 1 ? '' : 's'}${b.datos.nombre.trim() ? ' · ' + esc(b.datos.nombre.trim()) : ''}` : esc(b.datos.nombre || 'Pedido sin nombre')}</b>${b.datos.cliente ? ' · ' + esc(b.datos.cliente) : ''}</span>
      <span class="muted">${b.brutos.length} bruto(s)${subiendo ? ` · ${subiendo} sin subir` : ''} · ${esc(b.estilo.principal || 'sin estilo')} · ${b.colores.paleta ? esc(paleta(b.colores.paleta)?.nombre || '') : 'sin paleta'}${equipo(motorDe(b)) ? ` · en «${esc(equipo(motorDe(b)).nombre)}»` : ''}</span>
    </div>
    <span class="faltan" title="${esc(faltan.join('\n'))}">${faltan.length ? `Falta: ${esc(faltan[0])}${faltan.length > 1 ? ` (+${faltan.length - 1})` : ''}` : '<span class="ok-txt">Todo listo</span>'}</span>
    <button type="button" class="btn ghost" id="bDescartar" title="Empezar un pedido nuevo desde cero">Descartar</button>
    <button type="button" class="btn" id="bEnviar">${textoEnviar(b)}</button>`;
  $('#bEnviar').onclick = enviar;
  $('#bDescartar').onclick = () => { if (!confirm('¿Descartar este pedido y empezar uno nuevo? Los brutos ya subidos se quedan en Drive.')) return; for (const r of RT.values()) r.ctrl?.abort(); RT.clear(); nuevoBorrador(); ir('nuevo'); };
}
const textoEnviar = (b = B()) => `${enLote(b) ? `Enviar ${b.brutos.length} vídeo${b.brutos.length === 1 ? '' : 's'}` : 'Enviar'}${procesarYa(b) ? ' a edición' : ' (en espera)'}`;
export function queFalta() {
  const b = B(), d = b.datos, f = [];
  if (!S.drive) f.push('conectar Google Drive (Ajustes)');
  if (!b.brutos.length) f.push('al menos un bruto');
  if (b.brutos.some(x => !x.driveId && !x.mac)) f.push('que terminen de subirse los brutos');
  { const m = b.brutos.find(x => x.mac && x.equipo !== motorDe(b)); if (m) f.push(`editarlo en «${equipo(m.equipo)?.nombre || 'el Mac'}», que es donde está «${m.nombre}» («Dónde se edita»)`); }
  if (b.brutos.length && !enLote(b) && !b.brutos.some(x => x.papel === 'Principal')) f.push('marcar un bruto como «Principal»');
  if (!d.cliente) f.push('el cliente'); if (!enLote(b) && !d.nombre.trim()) f.push('el nombre del vídeo');
  if (!b.estilo.principal) f.push('el estilo principal (Estilos)');
  if (esTutorial(b)) {
    if (!(+b.tutorial.numero > 0)) f.push('el número del tutorial');
    if (b.recursos.some(x => !x.driveId)) f.push('que terminen de subirse las capturas y recursos');
  }
  if (!b.letras.fuentes.slice(0, b.letras.cuantas).every(x => x.familia)) f.push('las tipografías');
  if (!b.colores.paleta) f.push('la paleta de colores (Colores)');
  else if (!(paleta(b.colores.paleta)?.colores || []).length) f.push('los códigos de la paleta elegida');
  if (!b.musica.sin && !b.musica.pista) f.push('la música o «Sin música»');
  return f;
}

// ───────── Enviar a edición ─────────
// Motor elegido: el del borrador o, si no, el último que se usó. Si ese equipo ya no existe, el servidor.
export function motorDe(b) {
  let m = b.motor; if (!m) try { m = localStorage.getItem('editor-motor'); } catch { }
  return equipo(m) ? m : 'servidor';
}
export function pedidoJSON(b, rutas) {
  const p = paleta(b.colores.paleta);
  return {
    version: 1, tipo: 'pedido-edicion', id: b.id, enviado: new Date().toISOString(), por: S.servidor?.usuario || '',
    cliente: b.datos.cliente, nombre: b.datos.nombre.trim(), destino: b.datos.destino, formato: b.datos.formato,
    duracionObjetivo: b.datos.duracion, llamadaAccion: { tipo: b.datos.cta, texto: b.datos.ctaTexto },
    guion: b.datos.guion, guionArchivo: b.datos.guionArchivo, nombresDificiles: b.datos.nombresDificiles.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean), notas: b.datos.notas,
    brutos: b.brutos.map((x, i) => ({ orden: i + 1, papel: x.papel, nota: x.nota, nombre: x.nombre, driveId: x.driveId, tamano: x.tamano, ...(x.mac && !x.driveId ? { mac: x.mac, equipo: x.equipo } : {}),
      duracion: x.meta?.duracion ?? null, resolucion: x.meta?.ancho ? `${x.meta.ancho}x${x.meta.alto}` : null, orientacion: x.meta?.orientacion || null, color: x.meta?.color?.texto || null })),
    opciones: { densidadAnimaciones: b.opciones.densidad, colorImagen: b.opciones.color, lut: b.opciones.color === 'Aplicar LUT' && b.opciones.lut ? { archivo: b.opciones.lut.nombre, driveId: b.opciones.lut.id } : null, look: lookJSON(b), subtitulos: b.opciones.subtitulos === 'Sí', muestraAntes: b.opciones.muestra === 'Sí', automatico: b.opciones.paradas === 'Automático' },
    estilo: { principal: b.estilo.principal, complementos: b.estilo.complementos, documentos: [b.estilo.principal, ...b.estilo.complementos].map(c => estilo(c)?.doc).filter(Boolean) },
    tipografias: b.letras.fuentes.slice(0, b.letras.cuantas).map(f => ({ rol: f.rol, familia: f.familia, peso: f.peso, cursiva: !!f.cursiva })),
    paleta: p ? { id: p.id, nombre: p.nombre, colores: p.colores, degradado: p.degradado || null } : null,
    iconos: { modelo: b.iconos.modelo, obligatorios: b.iconos.obligatorios, pedirNuevos: b.iconos.pedir },
    musica: b.musica.sin ? { sinMusica: true } : { pista: b.musica.pistaNombre, driveId: b.musica.pista, empiezaEnSegundo: +b.musica.inicio || 0, nivel: b.musica.nivel, lufsFinal: -14 },
    efectosSonido: { cantidad: b.musica.sonidos, tipos: b.musica.tiposSonido },
    analizarYCrearRecurso: b.analizarNuevo || [],
    ...(esTutorial(b) ? {
      tutorial: { numero: +b.tutorial.numero, carpetaId: b.tutorial.carpeta, carpetaNombre: b.tutorial.carpetaNombre },
      recursos: b.recursos.filter(x => x.driveId).map((x, i) => ({ orden: i + 1, nombre: x.nombreDrive || `${dos(i + 1)} ${x.nombre}`, original: x.nombre, tipo: x.tipo, nota: x.nota, driveId: x.driveId, tamano: x.tamano })),
    } : {}),
    motor: motorDe(b),
    plantilla: PL.plantilla(b.plantilla) ? { id: b.plantilla, nombre: PL.plantilla(b.plantilla).nombre, conCambios: PL.conCambios(b, PL.plantilla(b.plantilla)) } : null,
    rutas,
  };
}
export function pedidoMD(p) {
  const l = [];
  l.push(`# Pedido de edición — ${p.nombre} (${p.cliente})`, '');
  l.push('**Instrucciones fijas:** Sigue CELULAR-CLAUDE.md y el documento del estilo elegido; aplica las tipografías, la paleta, los iconos y la música de este pedido por encima de lo que diga el estilo; manda el corte para aprobar; haz la muestra si está marcada; deja todo en la carpeta de salidas indicada.', '');
  l.push(`- **Pedido:** ${p.id}`, `- **Enviado:** ${new Date(p.enviado).toLocaleString('es-ES')}`, `- **Destino y formato:** ${p.destino} · ${p.formato}`, `- **Duración objetivo:** ${p.duracionObjetivo || '—'}`, `- **Llamada a la acción:** ${[p.llamadaAccion.tipo, p.llamadaAccion.texto].filter(Boolean).join(' — ') || '—'}`, '');
  l.push('## Brutos', ...p.brutos.map(b => `${b.orden}. **${b.papel}** — ${b.nombre} (${[b.duracion != null ? Math.round(b.duracion) + ' s' : null, b.resolucion, b.orientacion, b.color].filter(Boolean).join(' · ')})${b.mac ? ' — en la carpeta Brutos del Mac' : ''}${b.nota ? ` — Nota: ${b.nota}` : ''}`), '');
  if (p.plantilla) l.push(`- **Plantilla:** ${p.plantilla.nombre}${p.plantilla.conCambios ? ' (con cambios en este pedido)' : ''}`, '');
  l.push('## Estilo', `- Principal: **${p.estilo.principal}**${p.estilo.complementos.length ? ` + complementos ${p.estilo.complementos.join(', ')}` : ''}`, `- Documentos: ${p.estilo.documentos.join(', ') || '—'}`, '');
  l.push('## Tipografías', ...p.tipografias.map(f => `- ${f.rol}: ${f.familia} ${f.peso}${f.cursiva ? ' cursiva' : ''}`), '');
  l.push('## Paleta', p.paleta ? `**${p.paleta.nombre}**` : '—', ...(p.paleta?.colores || []).map(c => `- ${c.nombre} (${K.ROLES_COLOR[c.rol] || c.rol}): ${c.hex}`), '', 'Los colores son de los gráficos, no de la imagen.', '');
  l.push('## Opciones', `- Densidad de animaciones: ${p.opciones.densidadAnimaciones}`, `- Color de la imagen: ${p.opciones.colorImagen}${/No tocar/.test(p.opciones.colorImagen) ? ' → no corregir la grabación' : ''}${p.opciones.colorImagen === 'Aplicar LUT' ? (p.opciones.lut ? ` → LUT **${p.opciones.lut.archivo}** (en biblioteca/luts/), a todos los brutos` : ' → automático: a cada bruto en log, el LUT de su cámara (camara-brutos.json → `lut`); los normales sin LUT') : ''}${p.opciones.colorImagen === PLANA ? ' → corrección fuerte a ojo de la imagen log (ver «Imagen plana» del puesto 7); si camara-brutos.json trae `lut` para un bruto, primero ese LUT' : ''}${p.opciones.colorImagen === 'Look de película' ? (p.opciones.look ? ` → look de **${p.opciones.look.pelicula}** («${p.opciones.look.nombre}»; fotograma en biblioteca/${p.opciones.look.imagen}). Receta (grade): ${p.opciones.look.grade} Evitar: ${p.opciones.look.evitar}` : ' → **sin look elegido**: corrección ligera') : ''}`, `- Subtítulos: ${p.opciones.subtitulos ? 'sí' : 'no'}`, `- Muestra antes del vídeo completo: ${p.opciones.muestraAntes ? 'sí' : 'no'}`, `- Paradas para aprobar: ${p.opciones.automatico ? '**automático, sin paradas** (vídeo entero de una vez)' : 'sí (corte y muestra)'}`, '');
  l.push('## Iconos', `- Modelo: ${p.iconos.modelo || 'el del estilo'}`, ...(p.iconos.obligatorios.length ? [`- Obligatorios: ${p.iconos.obligatorios.join(', ')}`] : []), ...(p.iconos.pedirNuevos ? [`- Generar nuevos (con el modelo elegido, nunca logos de otras marcas): ${p.iconos.pedirNuevos}`] : []), '');
  l.push('## Música y sonido', p.musica.sinMusica ? '- Sin música' : `- Pista: ${p.musica.pista}, desde el segundo ${p.musica.empiezaEnSegundo}, nivel ${p.musica.nivel}. Volumen final −14 LUFS.`, `- Efectos de sonido: ${p.efectosSonido.cantidad}${p.efectosSonido.tipos.length ? ' (' + p.efectosSonido.tipos.join(', ') + ')' : ''}`, '');
  if (p.tutorial) l.push('## Tutorial', `- Tutorial nº ${p.tutorial.numero} · carpeta «${p.tutorial.carpetaNombre}»`, '', `## Capturas y recursos (${p.recursos.length}, en el orden en que salen)`, ...p.recursos.map(r => `${r.orden}. ${r.nombre} (${r.tipo})${r.nota ? ` — ${r.nota}` : ''}`), '');
  if (p.nombresDificiles.length) l.push('## Nombres difíciles (para la transcripción)', p.nombresDificiles.join(', '), '');
  if (p.analizarYCrearRecurso.length) l.push('## Analizar y crear recurso nuevo', ...p.analizarYCrearRecurso.map(a => `- ${a}`), '');
  if (p.guion) l.push('## Guion o pauta', p.guion, '');
  if (p.notas) l.push('## Notas', p.notas, '');
  l.push('## Salidas', `- Carpeta: ${p.rutas.salidaRuta}`, '- intermedias/ (corte_v1.mp4, muestra_v1.mp4…), finales/ (nombre_v1.mp4…), estado.json, estado.md, correcciones/');
  return l.join('\n');
}

// Antes de enviar, el inventario de lo que se pide (6-dic, pedido de Pascual): al enviar, el motor empieza solo
async function enviar() {
  const falta = queFalta();
  if (falta.length) return aviso('Antes de enviar falta: ' + falta.join(', ') + '.', 'error', 9000);
  const b = B(), p = pedidoJSON(b, {}), e = equipo(p.motor), dlg = $('#dlg'), form = $('#dlgForm'), lote = enLote(b), pr = procesarYa(b);
  const fila = (t, d) => d === '' || d == null ? '' : `<div class="inv-f"><span>${t}</span><b>${d}</b></div>`;
  const bloque = (t, html) => html ? `<section class="inv-b"><h3 class="elim-tit">${t}</h3>${html}</section>` : '';
  const brutos = p.brutos.map(x => `<li><b>${esc(x.papel)}</b> · ${esc(x.nombre)}<span class="muted"> · ${[tam(x.tamano), x.duracion != null ? dur(x.duracion) : null, x.orientacion, x.mac ? `en la carpeta Brutos de «${esc(equipo(x.equipo)?.nombre || 'el Mac')}» (no se sube)` : 'en Drive'].filter(Boolean).join(' · ')}</span>${x.nota ? `<br><span class="muted">Nota: ${esc(x.nota)}</span>` : ''}</li>`).join('');
  const sw = (p.paleta?.colores || []).map(c => `<i class="inv-sw" style="background:${esc(c.hex)}" title="${esc(c.nombre)} ${esc(c.hex)}"></i>`).join('');
  const o = p.opciones, palabras = (p.guion || '').trim() ? p.guion.trim().split(/\s+/).length : 0;
  form.innerHTML = `
    <h2>${lote ? `¿Enviar un lote de ${b.brutos.length} vídeo${b.brutos.length === 1 ? '' : 's'}?` : `¿Enviar «${esc(p.nombre)}» a edición?`}</h2>
    <p class="muted">Revisa lo que vas a pedir. ${pr ? `En cuanto lo envíes, ${e ? `«${esc(e.nombre)}»` : 'el servidor'} empieza a editar solo${lote ? ', un vídeo detrás de otro' : ''}.` : `Se ${lote ? 'quedan' : 'queda'} en «Enviados» sin empezar: ${lote ? 'los' : 'lo'} pones en marcha con el interruptor del tablero de Pedidos.`}</p>
    <div class="inv-claves">
      <div><span>Dónde se edita</span><b>${e ? `«${esc(e.nombre)}»${e.conectado ? '' : ' · no está conectado: empezará cuando se encienda'}` : 'Servidor'}</b></div>
      ${p.plantilla ? `<div class="inv-ancho"><span>Plantilla</span><b>«${esc(p.plantilla.nombre)}»${p.plantilla.conCambios ? ' · con cambios en este pedido' : ' · tal cual'}</b></div>` : ''}
      <div class="${pr ? '' : 'auto'}"><span>Al enviar</span><b>${pr ? 'Procesar ya' : 'En espera (interruptor apagado)'}</b></div>
      ${lote ? `<div class="inv-ancho"><span>Lote</span><b>${b.brutos.length} pedidos, uno por bruto, con la misma configuración</b></div>` : ''}
      <div class="${o.automatico ? 'auto' : ''}"><span>Paradas</span><b>${o.automatico ? 'Automático: hace el vídeo entero sin pararse' : `Con paradas: te pedirá aprobar el corte${o.muestraAntes ? ' y la muestra' : ''}`}</b></div>
    </div>
    ${bloque('Vídeo', fila('Cliente', esc(p.cliente)) + fila('Destino y formato', esc(`${p.destino} · ${p.formato}`)) + fila('Duración objetivo', esc(p.duracionObjetivo || '—')) + fila('Llamada a la acción', esc([p.llamadaAccion.tipo, p.llamadaAccion.texto].filter(Boolean).join(' — ') || '—')))}
    ${lote ? bloque(`Vídeos del lote (${b.brutos.length})`, `<ol class="elim-lista">${b.brutos.map(x => `<li><b>${esc(nombreLote(b, x))}</b><span class="muted"> · ${esc(x.nombre)}${x.tamano ? ' · ' + tam(x.tamano) : ''}</span></li>`).join('')}</ol>`) : bloque(`Brutos (${p.brutos.length})`, `<ol class="elim-lista">${brutos}</ol>`)}
    ${p.tutorial ? bloque('Tutorial', fila('Número y carpeta', esc(`${p.tutorial.numero} · ${nombreCarpetaTutorial(b)}`)) + fila('Capturas y recursos', `${p.recursos.length}`)) : ''}
    ${bloque('Estilo y aspecto',
      fila('Estilo', esc(p.estilo.principal + (p.estilo.complementos.length ? ' + ' + p.estilo.complementos.join(', ') : '')))
      + fila('Tipografías', esc(p.tipografias.map(f => `${f.familia} ${f.peso}${f.cursiva ? ' cursiva' : ''} (${f.rol})`).join(' · ') || '—'))
      + fila('Colores', p.paleta ? `<span class="inv-pal">${sw}</span> ${esc(p.paleta.nombre)}` : 'los del estilo')
      + fila('Iconos', esc([p.iconos.modelo || 'los del estilo', p.iconos.obligatorios.length ? `obligatorios: ${p.iconos.obligatorios.join(', ')}` : '', p.iconos.pedirNuevos ? `nuevos: ${p.iconos.pedirNuevos}` : ''].filter(Boolean).join(' · '))))}
    ${bloque('Música y sonido', fila('Música', esc(p.musica.sinMusica ? 'Sin música' : `${p.musica.pista} · desde el segundo ${p.musica.empiezaEnSegundo} · nivel ${p.musica.nivel}`)) + fila('Efectos de sonido', esc(`${p.efectosSonido.cantidad}${p.efectosSonido.tipos.length ? ' (' + p.efectosSonido.tipos.join(', ') + ')' : ''}`)))}
    ${bloque('Opciones', fila('Animaciones', esc(o.densidadAnimaciones)) + fila('Color de la imagen', esc(o.colorImagen + (o.colorImagen === 'Look de película' ? ' · ' + (o.look ? `${o.look.pelicula} (${o.look.nombre})` : 'sin elegir') : '') + (o.colorImagen === 'Aplicar LUT' ? ' · ' + (o.lut ? o.lut.archivo.replace(/\.[^.]+$/, '') : 'automático (el de la cámara)') : ''))) + fila('Subtítulos', o.subtitulos ? 'Sí' : 'No') + fila('Muestra antes del vídeo completo', o.automatico ? 'No (automático)' : o.muestraAntes ? 'Sí' : 'No'))}
    ${bloque('Textos', fila('Guion o pauta', palabras ? `${palabras} palabras${p.guionArchivo ? ` (${esc(p.guionArchivo)})` : ''}` : 'sin guion') + fila('Nombres difíciles', esc(p.nombresDificiles.join(', '))) + fila('Notas', esc(p.notas || '')) + fila('Analizar y crear recurso', esc((p.analizarYCrearRecurso || []).join(', '))))}
    <div class="dlg-pie"><button value="no" class="btn ghost">Volver y cambiar</button><button type="button" class="btn" id="invEnviar">Sí, ${textoEnviar(b).toLowerCase()}</button></div>`;
  $('#invEnviar', form).onclick = () => { dlg.close(); enviarYa(); };
  dlg.showModal();
  dlg.scrollTop = 0;
}

async function enviarYa() {
  const falta = queFalta();
  if (falta.length) return aviso('Antes de enviar falta: ' + falta.join(', ') + '.', 'error', 9000);
  const btn = $('#bEnviar'); btn.disabled = true; btn.textContent = 'Enviando…';
  const b = B(), lote = enLote(b), pr = procesarYa(b);
  // Lote: un borrador por bruto (mismo todo, nombre del archivo, ese bruto como principal)
  const partes = lote ? b.brutos.map(x => ({ ...b, id: null, lote: false, brutos: [{ ...x, papel: 'Principal' }], datos: { ...b.datos, nombre: nombreLote(b, x) } })) : [b];
  const sg = seguimiento({ titulo: lote ? `Enviar un lote de ${partes.length} vídeos` : `Enviar «${b.datos.nombre.trim()}»`,
    pasos: lote ? partes.map(x => `«${x.datos.nombre}»`) : ['Crear las carpetas en Drive', 'Guardar el pedido (pedido.json, ficha y estado)'] });
  const hechos = [];
  try {
    for (const [i, parte] of partes.entries()) {
      if (lote) sg.paso(i, 'va');
      const r = await crearPedido(parte, { procesar: pr, sg: lote ? null : sg });
      hechos.push(r);
      if (lote) sg.paso(i, 'ok', pr ? 'en cola' : 'en espera');
      if (lote) b.brutos = b.brutos.filter(x => x.uid !== parte.brutos[0].uid);   // si algo falla a medias, lo enviado no se repite
      if (lote) guardarBorrador();
    }
    if (!lote && pr) sg.seguirMotor({ pedido: hechos[0].id, salidaId: hechos[0].salidaId, aviso: hechos[0].aviso, tipo: 'pedido' });
    else sg.terminar('ok', pr ? `${hechos.length} pedido${hechos.length === 1 ? '' : 's'} en cola. El motor los hace uno detrás de otro.` : `${hechos.length === 1 ? 'Pedido' : hechos.length + ' pedidos'} en «Enviados», en espera.`);
    localStorage.setItem('editor-ultimo-pedido', JSON.stringify(hechos[hechos.length - 1].p));
    nuevoBorrador(); RT.clear();
    const e = equipo(hechos[0].p.motor);
    if (!pr) aviso(`${hechos.length === 1 ? 'Pedido guardado' : hechos.length + ' pedidos guardados'} en «Enviados», en espera. Enciende el interruptor cuando quieras que empiece.`, 'ok', 8000);
    else aviso(e && !e.conectado ? `${lote ? hechos.length + ' pedidos enviados' : 'Pedido enviado'} a «${e.nombre}». Empezará en cuanto se conecte.` : `${lote ? hechos.length + ' pedidos enviados' : 'Pedido enviado'}${e ? ` a «${e.nombre}»` : ''}. El motor empieza en cuanto recibe el aviso (normalmente en menos de un minuto).`, 'ok', 8000);
    ir(lote || !pr ? 'pedidos' : 'pedido/' + encodeURIComponent(hechos[0].id));
  } catch (e) {
    sg.terminar('mal', (hechos.length ? `Enviados ${hechos.length} de ${partes.length}; los que faltan siguen en el borrador. ` : '') + e.message);
    fallo(e); btn.disabled = false; btn.textContent = textoEnviar(B());
    if (hechos.length) pintarBrutos();
  }
}

// Crea un pedido en Drive (carpetas, pedido.json, ficha, estado, índice) y, si toca, avisa al motor
async function crearPedido(b, { procesar, sg }) {
    if (!b.id) b.id = `${hoy()} ${slug(b.datos.nombre)}-${uid().slice(-4)}`;
    const nombreSalida = `${hoy()} ${b.datos.nombre.trim().replace(/[\\/:*?"<>|]/g, '-')}`;
    const [pedidosId, salidasId] = await Promise.all([carpeta('pedidos'), carpeta('salidas')]);
    const pendientes = await D.asegurarCarpeta(pedidosId, 'pendientes');
    const avisos = await D.asegurarCarpeta(pedidosId, 'avisos');
    let salida, nombreFinal, salidaRuta;
    if (esTutorial(b)) {
      // Tutorial: todo en su carpeta (brutos, capturas y salida); si ha cambiado el nombre, se renombra; capturas numeradas 01, 02…
      const t = await carpetaTutorial(), nombre = nombreCarpetaTutorial(b);
      if (t.carpetaNombre !== nombre) { await D.renombrar(t.carpeta, nombre); t.carpetaNombre = nombre; }
      for (const [i, x] of b.recursos.entries()) {
        const n = `${dos(i + 1)} ${x.nombre.replace(/^\d{2,3} /, '')}`;
        if (x.nombreDrive !== n) { await D.renombrar(x.driveId, n); x.nombreDrive = n; }
      }
      salida = await D.hijo(t.carpeta, 'salida', true) || await D.crearCarpeta(t.carpeta, 'salida');
      nombreFinal = nombre; salidaRuta = `${S.ajustes.rutas.tutoriales.ruta}/${b.datos.cliente}/${nombre}/salida`;
    } else {
    const cli = await D.asegurarCarpeta(salidasId, b.datos.cliente.replace(/[\\/:*?"<>|]/g, '-'));
    salida = await D.hijo(cli.id, nombreSalida, true);
    nombreFinal = salida ? `${nombreSalida} (${uid().slice(-4)})` : nombreSalida;
    salida = await D.crearCarpeta(cli.id, nombreFinal);
    salidaRuta = `${S.ajustes.rutas.salidas.ruta}/${b.datos.cliente}/${nombreFinal}`;
    }
    for (const s of ['intermedias', 'finales', 'correcciones']) if (!await D.hijo(salida.id, s, true)) await D.crearCarpeta(salida.id, s);
    const carpetaPedido = await D.crearCarpeta(pendientes.id, b.id);
    const rutas = { salidaId: salida.id, salidaRuta, pedidoCarpetaId: carpetaPedido.id, brutosCarpetaId: b.carpetaBrutos || null };
    const p = pedidoJSON(b, rutas);
    sg?.paso(0, 'ok');
    await D.guardarArchivo(carpetaPedido.id, 'pedido.json', p, 'application/json', null);
    await D.guardarArchivo(carpetaPedido.id, 'pedido.md', pedidoMD(p), 'text/markdown', null);
    // «Procesar: No» → estado «En espera»: el motor no lo coge hasta que se enciende el interruptor del tablero
    const est = { version: 1, pedido: b.id, cliente: p.cliente, nombre: p.nombre, estado: procesar ? 'Pendiente' : 'En espera', puestoActivo: 0, puestos: {}, esperaAprobacion: null, error: null, enviado: p.enviado, actualizado: p.enviado, versiones: [], respuestas: [], muestraAntes: p.opciones.muestraAntes, automatico: !!p.opciones.automatico, colorOriginal: /No tocar/.test(p.opciones.colorImagen), brutos: p.brutos.length };
    await D.guardarArchivo(salida.id, 'estado.json', est, 'application/json', null);
    await D.guardarArchivo(salida.id, 'pedido.json', p, 'application/json', null);
    await D.guardarArchivo(avisos.id, `${b.id}.json`, { tipo: 'pedido', pedido: b.id, salidaId: salida.id, cuando: p.enviado }, 'application/json', null);
    sg?.paso(1, 'ok');
    let aviso_ = null;
    // En espera y para un Mac: el servidor apunta ya dónde se edita (al encenderlo en el tablero, el aviso va a ese equipo)
    if (!procesar && p.motor && p.motor !== 'servidor') await fetch('/editor/api/destino', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido: b.id, carpetaSalida: salida.id, motor: p.motor }) }).catch(() => {});
    if (procesar) {
      const rAv = await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'pedido', pedido: b.id, carpetaSalida: salida.id, motor: p.motor }) });
      aviso_ = (await rAv.json().catch(() => ({}))).aviso || null;
    }
    // Índice de pedidos (para el panel) y estado en la caché, para que el tablero lo pinte al momento en su columna
    const { anotarPedido, apuntarEstado } = await import('./pedidos.js');
    apuntarEstado(b.id, est);
    await anotarPedido({ id: b.id, cliente: p.cliente, nombre: p.nombre, enviado: p.enviado, salidaId: salida.id, pedidoCarpetaId: carpetaPedido.id, carpetaTutorial: p.tutorial?.carpetaId || null, motor: p.motor, brutosMac: p.brutos.find(x => x.mac)?.equipo || null, estilo: [p.estilo.principal, ...p.estilo.complementos].join(' + ') });
    return { id: b.id, salidaId: salida.id, aviso: aviso_, p };
}

export function duplicar(p) {
  if (B().brutos.length && !confirm('Tienes un pedido a medias. ¿Lo sustituyo por la copia? (Sus brutos ya subidos se quedan en Drive.)')) return;
  nuevoBorrador(nuevoDesde(p)); RT.clear(); ir('nuevo');
}
export function nuevoDesde(p) {
  const base = { id: null, creado: Date.now(), brutos: [], carpetaBrutos: null, analizarNuevo: [], motor: p.motor || null, tutorial: { numero: '', carpeta: null, carpetaNombre: '', brutos: null, capturas: null }, recursos: [] };
  return {
    ...base,
    datos: { cliente: p.cliente, nombre: p.nombre + ' (copia)', destino: p.destino, formato: p.formato, duracion: p.duracionObjetivo || '', cta: p.llamadaAccion?.tipo || '', ctaTexto: p.llamadaAccion?.texto || '', guion: p.guion || '', guionArchivo: p.guionArchivo || '', nombresDificiles: (p.nombresDificiles || []).join(', '), notas: p.notas || '' },
    opciones: { densidad: p.opciones.densidadAnimaciones, color: p.opciones.colorImagen, lut: p.opciones.lut ? { id: p.opciones.lut.driveId, nombre: p.opciones.lut.archivo } : null, look: p.opciones.look?.id || null, subtitulos: p.opciones.subtitulos ? 'Sí' : 'No', muestra: p.opciones.muestraAntes ? 'Sí' : 'No', paradas: p.opciones.automatico ? 'Automático' : 'Con paradas' },
    estilo: { principal: p.estilo.principal, complementos: p.estilo.complementos || [] },
    letras: { cuantas: p.tipografias.length, fuentes: p.tipografias.map(f => ({ ...f })), pareja: null },
    colores: { paleta: p.paleta?.id || null },
    iconos: { modelo: p.iconos.modelo, obligatorios: p.iconos.obligatorios || [], pedir: '' },
    musica: p.musica.sinMusica ? { pista: null, pistaNombre: '', sin: true, inicio: 0, nivel: 'baja', sonidos: p.efectosSonido?.cantidad || 'Pocos', tiposSonido: p.efectosSonido?.tipos || [] } : { pista: p.musica.driveId, pistaNombre: p.musica.pista, sin: false, inicio: p.musica.empiezaEnSegundo, nivel: p.musica.nivel, sonidos: p.efectosSonido?.cantidad || 'Pocos', tiposSonido: p.efectosSonido?.tipos || [] },
  };
}
