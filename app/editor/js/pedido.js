// Nuevo pedido: brutos (1–5) subidos a Drive, datos, opciones y «Enviar a edición».
import * as D from './drive.js';
import * as K from './catalogo.js';
import { analizar, tam, dur, esVideo } from './brutos.js';
import { S, $, $$, esc, uid, slug, hoy, aviso, fallo, carpeta, guardarBorrador, nuevoBorrador, estilo, paleta, guardarClientes, equipos, equipo } from './estado.js';
import { ir, elegirCarpeta, avisoSinDrive } from './main.js';

const RT = new Map();   // uid → { file, estado, cargado, total, vel, ctrl }
const B = () => S.borrador;

export async function vistaNuevo(caja) {
  const b = B(), d = b.datos;
  const clientes = [...S.clientes]; if (d.cliente && !clientes.includes(d.cliente)) clientes.push(d.cliente);
  caja.innerHTML = `
  <div class="ed-cab"><h1>Nuevo pedido</h1><p class="muted">Sube de 1 a 5 brutos, rellena los datos y elige estilo, letras, colores, iconos y música en el menú. Todo se guarda solo mientras lo preparas.</p></div>
  <section class="col ed-card">
    <h2>Brutos <span class="muted peq">(de 1 a ${K.MAX_BRUTOS})</span></h2>
    <div class="ed-soltar" id="zona" tabindex="0">
      <b>Arrastra aquí los brutos</b><span class="muted">MP4, MOV, HEVC, ProRes… Se suben directamente a tu Google Drive (aguanta archivos de varios GB y sigue si se corta la conexión).</span>
      <div class="fila"><label class="btn">Elegir archivos<input type="file" id="fIn" accept="video/*,.mov,.mp4,.m4v,.hevc,.mxf,.mts" multiple hidden></label><button type="button" class="btn ghost" id="fDrive">Elegir uno que ya está en Drive</button></div>
    </div>
    <ol class="ed-brutos" id="lista"></ol>
  </section>

  <section class="col ed-card">
    <h2>Datos del pedido</h2>
    <div class="ed-grid2">
      <label>Cliente<select id="dCliente"><option value="">Elige…</option>${clientes.map(c => `<option ${c === d.cliente ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__nuevo">+ Añadir cliente…</option></select></label>
      <label>Nombre del vídeo<input id="dNombre" value="${esc(d.nombre)}" placeholder="p. ej., Implantes en un día"></label>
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
    <div class="ed-opciones">${Object.entries(K.OPCIONES).map(([k, o]) => `<div class="opc"><b>${o.titulo}</b><div class="seg">${o.valores.map(v => `<button type="button" data-o="${k}" data-val="${esc(v)}" class="${b.opciones[k] === v ? 'on' : ''}">${esc(v)}</button>`).join('')}</div></div>`).join('')}</div>
    <p class="muted peq">Regla fija: los colores elegidos son de los gráficos, no de la imagen. Si eliges «No tocar», el motor no corrige la grabación.</p>
    <p class="muted peq"><b>Automático:</b> el motor no para a que apruebes el corte ni la muestra; hace el vídeo entero de una vez y luego lo revisas completo en el Revisor (las correcciones también se aplican y se generan solas).</p>
  </section>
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
    $$('#oMotor [data-m]').forEach(x => x.onclick = () => { b.motor = x.dataset.m; try { localStorage.setItem('editor-motor', b.motor); } catch { } guardarBorrador(); pintaMotor(); pintarSeleccion(); });
    pintaMotor();
  }
  avisoSinDrive(caja, 'subir los brutos');

  pintarBrutos();
  const zona = $('#zona');
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('encima'); };
  zona.ondragleave = () => zona.classList.remove('encima');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('encima'); anadir([...e.dataTransfer.files]); };
  $('#fIn').onchange = e => { anadir([...e.target.files]); e.target.value = ''; };
  $('#fDrive').onclick = async () => {
    if (!S.drive) return aviso('Conecta Google Drive en Ajustes.', 'error');
    if (B().brutos.length >= K.MAX_BRUTOS) return aviso(`Como mucho ${K.MAX_BRUTOS} brutos por pedido.`, 'error');
    const r = await elegirCarpeta('Elegir un bruto de Drive', { archivos: "mimeType contains 'video/'" });
    if (!r?.archivo) return;
    const f = r.archivo, m = f.videoMediaMetadata || {};
    B().brutos.push({ uid: uid(), nombre: f.name, tamano: +f.size || null, papel: papelPorDefecto(), nota: '', driveId: f.id, deDrive: true,
      meta: { duracion: m.durationMillis ? m.durationMillis / 1000 : null, ancho: m.width || null, alto: m.height || null, orientacion: m.width ? (m.width > m.height ? 'Horizontal' : m.width < m.height ? 'Vertical' : 'Cuadrado') : null, miniatura: f.thumbnailLink || null, color: { texto: 'Se leerá en el motor' } } });
    guardarBorrador(); pintarBrutos();
  };

  // Datos
  const enlazar = (id, k) => { $(id).oninput = $(id).onchange = e => { d[k] = e.target.value; guardarBorrador(); pintarSeleccion(); }; };
  enlazar('#dNombre', 'nombre'); enlazar('#dDestino', 'destino'); enlazar('#dFormato', 'formato'); enlazar('#dDuracion', 'duracion');
  enlazar('#dCta', 'cta'); enlazar('#dCtaTexto', 'ctaTexto'); enlazar('#dGuion', 'guion'); enlazar('#dDificiles', 'nombresDificiles'); enlazar('#dNotas', 'notas');
  $('#dDestino').addEventListener('change', e => { const f = { 'YouTube 16:9': '16:9', Reel: '9:16', Short: '9:16' }[e.target.value]; if (f) { d.formato = f; $('#dFormato').value = f; guardarBorrador(); } });
  $('#dCliente').onchange = async e => {
    if (e.target.value === '__nuevo') {
      const n = (prompt('Nombre del cliente nuevo') || '').trim();
      if (n) { await guardarClientes([...S.clientes.filter(c => c !== n), n]); d.cliente = n; } guardarBorrador(); return vistaNuevo(caja);
    }
    d.cliente = e.target.value; guardarBorrador(); pintarSeleccion();
  };
  $('#dGuionF').onchange = async e => { const f = e.target.files[0]; if (!f) return; d.guion = await f.text(); d.guionArchivo = f.name; $('#dGuion').value = d.guion; $('#dGuionN').textContent = f.name; guardarBorrador(); };
  $$('[data-o]', caja).forEach(x => x.onclick = () => { b.opciones[x.dataset.o] = x.dataset.val; guardarBorrador(); $$(`[data-o="${x.dataset.o}"]`).forEach(y => y.classList.toggle('on', y === x)); });
}

const papelPorDefecto = () => B().brutos.some(x => x.papel === 'Principal') ? 'Segunda cámara' : 'Principal';

async function anadir(files) {
  const b = B();
  const videos = files.filter(esVideo), otros = files.length - videos.length;
  if (otros) aviso(`${otros} archivo(s) no parecen vídeo y no se han añadido.`, 'error');
  const sitio = K.MAX_BRUTOS - b.brutos.length;
  if (videos.length > sitio) aviso(`Como mucho ${K.MAX_BRUTOS} brutos por pedido. ${sitio ? `Solo caben ${sitio} más.` : 'Quita alguno para añadir otro.'}`, 'error', 7000);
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
  if (!rt) return { cls: 'mal', txt: 'Subida interrumpida: vuelve a elegir este archivo y seguirá donde iba' };
  return { subiendo: { cls: 'va', txt: 'Subiendo…' }, leyendo: { cls: 'va', txt: 'Preparando…' }, pausado: { cls: 'mal', txt: 'En pausa' }, error: { cls: 'mal', txt: rt.error || 'Error' }, 'sin-drive': { cls: 'mal', txt: 'Conecta Google Drive para subirlo' } }[rt.estado] || { cls: '', txt: rt.estado };
}
function pintarBrutos() {
  const ol = $('#lista'); if (!ol) return;
  const b = B();
  ol.innerHTML = b.brutos.map((x, i) => {
    const m = x.meta || {}, e = estadoDe(x), rt = RT.get(x.uid);
    const pct = x.driveId ? 100 : rt?.total ? Math.floor(rt.cargado / rt.total * 100) : 0;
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
        <select data-k="papel">${K.PAPELES.map(p => `<option ${p === x.papel ? 'selected' : ''}>${p}</option>`).join('')}</select>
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
        rt?.ctrl?.abort(); RT.delete(x.uid); b.brutos = b.brutos.filter(y => y !== x); guardarBorrador(); pintarBrutos(); pintarSeleccion();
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

// ───────── Barra del pedido (abajo) y resumen en el menú ─────────
export function pintarSeleccion() {
  const b = B(); if (!b) return;
  const e = b.estilo.principal ? [b.estilo.principal, ...b.estilo.complementos].join(' + ') : '';
  $('#selEstilo').textContent = e;
  $('#selLetras').textContent = b.letras.fuentes.slice(0, b.letras.cuantas).length ? String(b.letras.cuantas) : '';
  $('#selColores').innerHTML = b.colores.paleta ? (paleta(b.colores.paleta)?.colores || []).slice(0, 3).map(c => `<i style="background:${c.hex}"></i>`).join('') : '';
  $('#selIconos').textContent = b.iconos.modelo || '';
  $('#selMusica').textContent = b.musica.sin ? 'sin' : b.musica.pista ? '♪' : '';
  pintarBarra(!$('#barraPedido').hidden);
}
export function pintarBarra(ver) {
  const bar = $('#barraPedido'); bar.hidden = !ver; $('#main').classList.toggle('con-barra', ver); if (!ver) return;
  const b = B(), faltan = queFalta();
  const subiendo = b.brutos.filter(x => !x.driveId).length;
  bar.innerHTML = `<div class="resumen">
      <span><b>${esc(b.datos.nombre || 'Pedido sin nombre')}</b>${b.datos.cliente ? ' · ' + esc(b.datos.cliente) : ''}</span>
      <span class="muted">${b.brutos.length} bruto(s)${subiendo ? ` · ${subiendo} sin subir` : ''} · ${esc(b.estilo.principal || 'sin estilo')} · ${b.colores.paleta ? esc(paleta(b.colores.paleta)?.nombre || '') : 'sin paleta'}${equipo(motorDe(b)) ? ` · en «${esc(equipo(motorDe(b)).nombre)}»` : ''}</span>
    </div>
    <span class="faltan" title="${esc(faltan.join('\n'))}">${faltan.length ? `Falta: ${esc(faltan[0])}${faltan.length > 1 ? ` (+${faltan.length - 1})` : ''}` : '<span class="ok-txt">Todo listo</span>'}</span>
    <button type="button" class="btn ghost" id="bDescartar" title="Empezar un pedido nuevo desde cero">Descartar</button>
    <button type="button" class="btn" id="bEnviar">Enviar a edición</button>`;
  $('#bEnviar').onclick = enviar;
  $('#bDescartar').onclick = () => { if (!confirm('¿Descartar este pedido y empezar uno nuevo? Los brutos ya subidos se quedan en Drive.')) return; for (const r of RT.values()) r.ctrl?.abort(); RT.clear(); nuevoBorrador(); ir('nuevo'); };
}
export function queFalta() {
  const b = B(), d = b.datos, f = [];
  if (!S.drive) f.push('conectar Google Drive (Ajustes)');
  if (!b.brutos.length) f.push('al menos un bruto');
  if (b.brutos.some(x => !x.driveId)) f.push('que terminen de subirse los brutos');
  if (b.brutos.length && !b.brutos.some(x => x.papel === 'Principal')) f.push('marcar un bruto como «Principal»');
  if (!d.cliente) f.push('el cliente'); if (!d.nombre.trim()) f.push('el nombre del vídeo');
  if (!b.estilo.principal) f.push('el estilo principal (Estilos)');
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
    brutos: b.brutos.map((x, i) => ({ orden: i + 1, papel: x.papel, nota: x.nota, nombre: x.nombre, driveId: x.driveId, tamano: x.tamano,
      duracion: x.meta?.duracion ?? null, resolucion: x.meta?.ancho ? `${x.meta.ancho}x${x.meta.alto}` : null, orientacion: x.meta?.orientacion || null, color: x.meta?.color?.texto || null })),
    opciones: { densidadAnimaciones: b.opciones.densidad, colorImagen: b.opciones.color, subtitulos: b.opciones.subtitulos === 'Sí', muestraAntes: b.opciones.muestra === 'Sí', automatico: b.opciones.paradas === 'Automático' },
    estilo: { principal: b.estilo.principal, complementos: b.estilo.complementos, documentos: [b.estilo.principal, ...b.estilo.complementos].map(c => estilo(c)?.doc).filter(Boolean) },
    tipografias: b.letras.fuentes.slice(0, b.letras.cuantas).map(f => ({ rol: f.rol, familia: f.familia, peso: f.peso, cursiva: !!f.cursiva })),
    paleta: p ? { id: p.id, nombre: p.nombre, colores: p.colores, degradado: p.degradado || null } : null,
    iconos: { modelo: b.iconos.modelo, obligatorios: b.iconos.obligatorios, pedirNuevos: b.iconos.pedir },
    musica: b.musica.sin ? { sinMusica: true } : { pista: b.musica.pistaNombre, driveId: b.musica.pista, empiezaEnSegundo: +b.musica.inicio || 0, nivel: b.musica.nivel, lufsFinal: -14 },
    efectosSonido: { cantidad: b.musica.sonidos, tipos: b.musica.tiposSonido },
    analizarYCrearRecurso: b.analizarNuevo || [],
    motor: motorDe(b),
    rutas,
  };
}
export function pedidoMD(p) {
  const l = [];
  l.push(`# Pedido de edición — ${p.nombre} (${p.cliente})`, '');
  l.push('**Instrucciones fijas:** Sigue CELULAR-CLAUDE.md y el documento del estilo elegido; aplica las tipografías, la paleta, los iconos y la música de este pedido por encima de lo que diga el estilo; manda el corte para aprobar; haz la muestra si está marcada; deja todo en la carpeta de salidas indicada.', '');
  l.push(`- **Pedido:** ${p.id}`, `- **Enviado:** ${new Date(p.enviado).toLocaleString('es-ES')}`, `- **Destino y formato:** ${p.destino} · ${p.formato}`, `- **Duración objetivo:** ${p.duracionObjetivo || '—'}`, `- **Llamada a la acción:** ${[p.llamadaAccion.tipo, p.llamadaAccion.texto].filter(Boolean).join(' — ') || '—'}`, '');
  l.push('## Brutos', ...p.brutos.map(b => `${b.orden}. **${b.papel}** — ${b.nombre} (${[b.duracion != null ? Math.round(b.duracion) + ' s' : null, b.resolucion, b.orientacion, b.color].filter(Boolean).join(' · ')})${b.nota ? ` — Nota: ${b.nota}` : ''}`), '');
  l.push('## Estilo', `- Principal: **${p.estilo.principal}**${p.estilo.complementos.length ? ` + complementos ${p.estilo.complementos.join(', ')}` : ''}`, `- Documentos: ${p.estilo.documentos.join(', ') || '—'}`, '');
  l.push('## Tipografías', ...p.tipografias.map(f => `- ${f.rol}: ${f.familia} ${f.peso}${f.cursiva ? ' cursiva' : ''}`), '');
  l.push('## Paleta', p.paleta ? `**${p.paleta.nombre}**` : '—', ...(p.paleta?.colores || []).map(c => `- ${c.nombre} (${K.ROLES_COLOR[c.rol] || c.rol}): ${c.hex}`), '', 'Los colores son de los gráficos, no de la imagen.', '');
  l.push('## Opciones', `- Densidad de animaciones: ${p.opciones.densidadAnimaciones}`, `- Color de la imagen: ${p.opciones.colorImagen}${/No tocar/.test(p.opciones.colorImagen) ? ' → no corregir la grabación' : ''}`, `- Subtítulos: ${p.opciones.subtitulos ? 'sí' : 'no'}`, `- Muestra antes del vídeo completo: ${p.opciones.muestraAntes ? 'sí' : 'no'}`, `- Paradas para aprobar: ${p.opciones.automatico ? '**automático, sin paradas** (vídeo entero de una vez)' : 'sí (corte y muestra)'}`, '');
  l.push('## Iconos', `- Modelo: ${p.iconos.modelo || 'el del estilo'}`, ...(p.iconos.obligatorios.length ? [`- Obligatorios: ${p.iconos.obligatorios.join(', ')}`] : []), ...(p.iconos.pedirNuevos ? [`- Generar nuevos (con el modelo elegido, nunca logos de otras marcas): ${p.iconos.pedirNuevos}`] : []), '');
  l.push('## Música y sonido', p.musica.sinMusica ? '- Sin música' : `- Pista: ${p.musica.pista}, desde el segundo ${p.musica.empiezaEnSegundo}, nivel ${p.musica.nivel}. Volumen final −14 LUFS.`, `- Efectos de sonido: ${p.efectosSonido.cantidad}${p.efectosSonido.tipos.length ? ' (' + p.efectosSonido.tipos.join(', ') + ')' : ''}`, '');
  if (p.nombresDificiles.length) l.push('## Nombres difíciles (para la transcripción)', p.nombresDificiles.join(', '), '');
  if (p.analizarYCrearRecurso.length) l.push('## Analizar y crear recurso nuevo', ...p.analizarYCrearRecurso.map(a => `- ${a}`), '');
  if (p.guion) l.push('## Guion o pauta', p.guion, '');
  if (p.notas) l.push('## Notas', p.notas, '');
  l.push('## Salidas', `- Carpeta: ${p.rutas.salidaRuta}`, '- intermedias/ (corte_v1.mp4, muestra_v1.mp4…), finales/ (nombre_v1.mp4…), estado.json, estado.md, correcciones/');
  return l.join('\n');
}

async function enviar() {
  const falta = queFalta();
  if (falta.length) return aviso('Antes de enviar falta: ' + falta.join(', ') + '.', 'error', 9000);
  const btn = $('#bEnviar'); btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    const b = B();
    if (!b.id) b.id = `${hoy()} ${slug(b.datos.nombre)}-${uid().slice(-4)}`;
    const nombreSalida = `${hoy()} ${b.datos.nombre.trim().replace(/[\\/:*?"<>|]/g, '-')}`;
    const [pedidosId, salidasId] = await Promise.all([carpeta('pedidos'), carpeta('salidas')]);
    const pendientes = await D.asegurarCarpeta(pedidosId, 'pendientes');
    const avisos = await D.asegurarCarpeta(pedidosId, 'avisos');
    const cli = await D.asegurarCarpeta(salidasId, b.datos.cliente.replace(/[\\/:*?"<>|]/g, '-'));
    let salida = await D.hijo(cli.id, nombreSalida, true);
    const nombreFinal = salida ? `${nombreSalida} (${uid().slice(-4)})` : nombreSalida;
    salida = await D.crearCarpeta(cli.id, nombreFinal);
    await Promise.all(['intermedias', 'finales', 'correcciones'].map(s => D.crearCarpeta(salida.id, s)));
    const carpetaPedido = await D.crearCarpeta(pendientes.id, b.id);
    const rutas = { salidaId: salida.id, salidaRuta: `${S.ajustes.rutas.salidas.ruta}/${b.datos.cliente}/${nombreFinal}`, pedidoCarpetaId: carpetaPedido.id, brutosCarpetaId: b.carpetaBrutos || null };
    const p = pedidoJSON(b, rutas);
    await D.guardarArchivo(carpetaPedido.id, 'pedido.json', p, 'application/json', null);
    await D.guardarArchivo(carpetaPedido.id, 'pedido.md', pedidoMD(p), 'text/markdown', null);
    const est = { version: 1, pedido: b.id, cliente: p.cliente, nombre: p.nombre, estado: 'Pendiente', puestoActivo: 0, puestos: {}, esperaAprobacion: null, error: null, enviado: p.enviado, actualizado: p.enviado, versiones: [], respuestas: [], muestraAntes: p.opciones.muestraAntes, automatico: !!p.opciones.automatico, colorOriginal: /No tocar/.test(p.opciones.colorImagen), brutos: p.brutos.length };
    await D.guardarArchivo(salida.id, 'estado.json', est, 'application/json', null);
    await D.guardarArchivo(salida.id, 'pedido.json', p, 'application/json', null);
    await D.guardarArchivo(avisos.id, `${b.id}.json`, { tipo: 'pedido', pedido: b.id, salidaId: salida.id, cuando: p.enviado }, 'application/json', null);
    await fetch('/editor/api/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'pedido', pedido: b.id, carpetaSalida: salida.id, motor: p.motor }) });
    // Índice de pedidos (para el panel)
    const { anotarPedido } = await import('./pedidos.js');
    await anotarPedido({ id: b.id, cliente: p.cliente, nombre: p.nombre, enviado: p.enviado, salidaId: salida.id, pedidoCarpetaId: carpetaPedido.id, motor: p.motor, estilo: [p.estilo.principal, ...p.estilo.complementos].join(' + ') });
    localStorage.setItem('editor-ultimo-pedido', JSON.stringify(p));
    nuevoBorrador(); RT.clear();
    { const e = equipo(p.motor); aviso(e && !e.conectado ? `Pedido enviado a «${e.nombre}». Empezará en cuanto se conecte.` : `Pedido enviado${e ? ` a «${e.nombre}»` : ''}. El motor empieza en cuanto recibe el aviso (normalmente en menos de un minuto).`, 'ok', 9000); }
    ir('pedido/' + encodeURIComponent(b.id));
  } catch (e) { fallo(e); btn.disabled = false; btn.textContent = 'Enviar a edición'; }
}

export function duplicar(p) {
  if (B().brutos.length && !confirm('Tienes un pedido a medias. ¿Lo sustituyo por la copia? (Sus brutos ya subidos se quedan en Drive.)')) return;
  nuevoBorrador(nuevoDesde(p)); RT.clear(); ir('nuevo');
}
function nuevoDesde(p) {
  const base = { id: null, creado: Date.now(), brutos: [], carpetaBrutos: null, analizarNuevo: [], motor: p.motor || null };
  return {
    ...base,
    datos: { cliente: p.cliente, nombre: p.nombre + ' (copia)', destino: p.destino, formato: p.formato, duracion: p.duracionObjetivo || '', cta: p.llamadaAccion?.tipo || '', ctaTexto: p.llamadaAccion?.texto || '', guion: p.guion || '', guionArchivo: p.guionArchivo || '', nombresDificiles: (p.nombresDificiles || []).join(', '), notas: p.notas || '' },
    opciones: { densidad: p.opciones.densidadAnimaciones, color: p.opciones.colorImagen, subtitulos: p.opciones.subtitulos ? 'Sí' : 'No', muestra: p.opciones.muestraAntes ? 'Sí' : 'No', paradas: p.opciones.automatico ? 'Automático' : 'Con paradas' },
    estilo: { principal: p.estilo.principal, complementos: p.estilo.complementos || [] },
    letras: { cuantas: p.tipografias.length, fuentes: p.tipografias.map(f => ({ ...f })), pareja: null },
    colores: { paleta: p.paleta?.id || null },
    iconos: { modelo: p.iconos.modelo, obligatorios: p.iconos.obligatorios || [], pedir: '' },
    musica: p.musica.sinMusica ? { pista: null, pistaNombre: '', sin: true, inicio: 0, nivel: 'baja', sonidos: p.efectosSonido?.cantidad || 'Pocos', tiposSonido: p.efectosSonido?.tipos || [] } : { pista: p.musica.driveId, pistaNombre: p.musica.pista, sin: false, inicio: p.musica.empiezaEnSegundo, nivel: p.musica.nivel, sonidos: p.efectosSonido?.cantidad || 'Pocos', tiposSonido: p.efectosSonido?.tipos || [] },
  };
}
