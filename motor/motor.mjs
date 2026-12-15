#!/usr/bin/env node
// Motor de Avania Reels (en el servidor). Sin dependencias.
//
// Lo despierta systemd (avania-reels-motor.path) cuando llega un aviso del Editor a la cola; no revisa nada cada X minutos.
// Atiende los avisos de uno en uno: baja el pedido y los brutos de Google Drive a una carpeta de trabajo, lanza
// Claude Code sin pantalla (usuario «avania-reels», que solo puede escribir en su carpeta y nunca ve las claves de Google)
// y va subiendo a Drive el estado.json y los vídeos que deja en salida/. Los brutos se bajan en solo lectura y en
// Drive solo se leen: el motor nunca los modifica ni los borra.
//
// Órdenes:  avania-reels-motor            atiende la cola (lo usa systemd)
//           avania-reels-motor pausar     deja de trabajar (los avisos esperan)
//           avania-reels-motor seguir     vuelve a trabajar y atiende lo que esperaba
//           avania-reels-motor estado     cómo está
//           avania-reels-motor procesar   revisa Drive y procesa pedidos pendientes y aprobaciones nuevas
//           avania-reels-motor tiempos    cuánto tarda cada fase (últimos turnos y medias por equipo)
//
// En un Mac (Mac Mini, MacBook…; modo «equipo»: existe ~/AvaniaReels/.motor/equipo.json) el mismo programa se queda escuchando al
// servidor (avania-reels-motor escuchar, lo arranca launchd): una conexión abierta por la que llegan los avisos de los
// pedidos que se editan en el Mac. El permiso de Google lo sigue guardando el servidor: el Mac le pide accesos de 1 hora.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';

const HOME = process.env.HOME || '/root';
const F_EQUIPO = process.env.MOTOR_EQUIPO || path.join(HOME, 'AvaniaReels', '.motor', 'equipo.json');
const EQUIPO = fs.existsSync(F_EQUIPO) ? JSON.parse(fs.readFileSync(F_EQUIPO, 'utf8')) : null;   // { servidor, nombre } (un Mac)
// En los Mac, si está «ffmpeg-full» de Homebrew (el completo, con zscale para el HDR), va delante en el PATH para todo (motor y Claude):
// al instalarlo, Homebrew puede dejar roto el «ffmpeg» normal (librerías actualizadas) y ffprobe fallaba con cualquier bruto. 15-dic-2026.
if (EQUIPO) for (const d of ['/opt/homebrew/opt/ffmpeg-full/bin', '/usr/local/opt/ffmpeg-full/bin']) {
  if (fs.existsSync(path.join(d, 'ffmpeg')) && !String(process.env.PATH).split(':').includes(d)) { process.env.PATH = d + ':' + (process.env.PATH || ''); break; }
}
const NOMBRE_EQ = EQUIPO?.nombre || 'Mac';
const DATOS = process.env.MOTOR_DATOS || (EQUIPO ? path.dirname(F_EQUIPO) : '/var/lib/avania-reels-editor');   // servidor: lo comparte con el contenedor del Editor
const TRABAJO = process.env.MOTOR_TRABAJO || (EQUIPO ? path.join(HOME, 'AvaniaReels') : '/srv/avania-reels');
const GAPI = process.env.MOTOR_GAPI || 'https://www.googleapis.com';
const USUARIO = process.env.MOTOR_USUARIO ?? (EQUIPO ? '' : 'avania-reels');     // '' = sin cambiar de usuario (Mac y pruebas)
const CLAUDE = process.env.MOTOR_CLAUDE || 'claude';
const LIMITE_MS = +(process.env.MOTOR_LIMITE_MIN || 240) * 60e3;            // un trabajo de Claude no pasa de 4 h
const AQUI = path.dirname(new URL(import.meta.url).pathname);

const COLA = path.join(DATOS, 'avisos');
const ESPERA = path.join(DATOS, 'avisos-en-espera');
const FALLIDOS = path.join(DATOS, 'avisos-fallidos');
const F_MOTOR = path.join(DATOS, 'motor.json');
const F_ULTIMO = path.join(DATOS, 'motor-ultimo.json');
const F_CERROJO = path.join(DATOS, 'motor.cerrojo');
const F_CANCELADOS = path.join(DATOS, 'cancelados.json');   // pedidos cancelados desde la web: { "<pedido>": fecha, "s:<salidaId>": fecha }
const cancelado = av => { const c = leer(F_CANCELADOS, {}); return !!(av && (c[av.pedido] || (av.carpetaSalida && c['s:' + av.carpetaSalida]))); };
const BIB = path.join(TRABAJO, 'biblioteca');
const PEDIDOS = path.join(TRABAJO, 'pedidos');
const REGISTRO = path.join(TRABAJO, 'registro-motor.txt');
const REGISTRO_DRIVE = EQUIPO ? `registro-motor-${NOMBRE_EQ.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mac'}.txt` : 'registro-motor.txt';

const leer = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const escribir = (f, d, modo = 0o600) => { fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2), { mode: modo }); fs.renameSync(f + '.tmp', f); };
const dormir = ms => new Promise(r => setTimeout(r, ms));
const ahora = () => new Date().toISOString();
const hora = () => new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' });
const seguro = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^\.+/, '').slice(0, 150) || 'archivo';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ───────────────────────── Mediciones (5-dic): cuánto tarda cada fase, para comparar servidor y Mac ─────────────────────────
// Por turno: bajada de brutos, biblioteca, Claude (y cada puesto mientras está activo), subidas a Drive. Se guarda en
// tiempos.jsonl del equipo, en tiempos.json de la carpeta de salida (Drive) y en una línea del registro.
const F_TIEMPOS = path.join(TRABAJO, 'tiempos.jsonl');
// Mac: carpeta fija de brutos (6-dic). Pascual deja ahí los vídeos y los elige en la web; no se suben a Drive para editar.
// Desde el 9-dic tampoco se copian a Drive después (Pascual: subir los brutos ralentiza muchísimo el trabajo). A Drive va
// todo lo demás (pedido, estado, versiones, correcciones…); los brutos se quedan solo en el Mac.
const BRUTOS_MAC = path.join(TRABAJO, 'Brutos');
const ES_VIDEO = /\.(mov|mp4|m4v|hevc|mxf|mts|mkv|avi|webm)$/i;
const PUESTOS = ['', 'Recepción', 'Escucha', 'Corte', 'Subtítulos', 'Gráficos', 'Sonido', 'Color', 'Render', 'Control de calidad', 'Revisión'];
const durac = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`; };
const tamano = b => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(0, Math.round(b / 1e6)) + ' MB';
const velocidad = (b, ms) => ms > 0 && b > 0 ? ` (${(b / 1e6 / (ms / 1000)).toFixed(1).replace('.', ',')} MB/s)` : '';
function nuevoCrono(av) {
  const cpus = os.cpus();
  return { pedido: av.pedido, tipo: av.tipo, equipo: EQUIPO ? NOMBRE_EQ : 'Servidor', cpu: `${cpus.length} × ${(cpus[0]?.model || '?').trim()}`, ram: Math.round(os.totalmem() / 1e9) + ' GB',
    inicio: ahora(), t0: Date.now(), ms: 0, fases: {}, puestos: {}, bajada: { bytes: 0, ms: 0, archivos: 0, yaEstaban: 0, delMac: 0 }, subida: { bytes: 0, ms: 0, archivos: 0, estados: 0, msEstados: 0 } };
}
// Mira estado.json: cuándo empieza y acaba cada puesto (activo → hecho/saltado/otro puesto)
function marcarPuestos(c, e) {
  if (!c || !e?.puestos) return;
  const t = Date.now();
  for (const [n, p] of Object.entries(e.puestos)) {
    const m = c.puestos[n] || (c.puestos[n] = { ms: 0 });
    const activo = p?.estado === 'activo' && !e.esperaAprobacion && !e.error;
    if (activo && !m.desde) m.desde = t;
    if (!activo && m.desde) { m.ms += t - m.desde; delete m.desde; }
  }
}
function cerrarCrono(c) {
  const t = Date.now();
  for (const m of Object.values(c.puestos)) if (m.desde) { m.ms += t - m.desde; delete m.desde; }
  for (const k of Object.keys(c.puestos)) if (!c.puestos[k].ms) delete c.puestos[k];
  c.ms = t - c.t0; delete c.t0; c.fin = ahora();
}
function resumenCrono(c) {
  const f = c.fases, b = c.bajada, s = c.subida, partes = [];
  if (b.archivos) partes.push(`brutos ${tamano(b.bytes)} en ${durac(b.ms)}${velocidad(b.bytes, b.ms)}`);
  else if (b.delMac) partes.push(`brutos de la carpeta del Mac (sin bajar)`);
  else if (b.yaEstaban) partes.push('brutos ya estaban');
  if (f.color > 1500) partes.push(`HDR a color normal ${durac(f.color)}`);
  if (f.biblioteca > 1500) partes.push(`biblioteca ${durac(f.biblioteca)}`);
  if (f.claude) {
    const pu = Object.entries(c.puestos).filter(([, m]) => m.ms >= 1000).map(([n, m]) => `${PUESTOS[n] || 'puesto ' + n} ${durac(m.ms)}`);
    partes.push(`Claude ${durac(f.claude)}${pu.length ? ' [' + pu.join(', ') + ']' : ''}`);
  }
  if (s.archivos) partes.push(`subidas ${s.archivos} archivo(s), ${tamano(s.bytes)} en ${durac(s.ms)}${velocidad(s.bytes, s.ms)}`);
  if (s.estados) partes.push(`estado subido ${s.estados} veces (${durac(s.msEstados)})`);
  return `⏱ ${c.equipo}: ${partes.join(' · ') || durac(c.ms)}`;
}
let cronoTurno = null;   // el del aviso que se está atendiendo (para la línea del registro)

// ── Color: detectar HDR y pasarlo a SDR Rec.709 (7-dic) ──
// Cadena elegida comparando con el original en una prueba con niveles de iPhone (blanco a 203 nits): linealizar con el
// blanco de referencia a 203 nits, primarios BT.2020 → BT.709 y «mobius» para los brillos (sin desaturar). La conversión
// directa (sin tonemap) daba +30 % de saturación y caras rojas; sin convertir, imagen apagada.
// En el servidor (2 CPU compartidas) se baja a la vez a 1080 por el lado corto, la medida del vídeo final: un 4K de iPhone
// a 60 fps tarda ~4 min por minuto de vídeo (a 4K serían ~16). En los Mac se conserva la resolución.
const LADO_SDR = EQUIPO ? 0 : 1080;
const cadenaSDR = lado => (lado ? `zscale=w='if(gt(iw,ih),-2,min(iw,${lado}))':h='if(gt(iw,ih),min(ih,${lado}),-2)':f=lanczos,` : '')
  + 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';
function hdrDe(f) {
  try {
    const o = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer,color_primaries:stream_side_data=side_data_type', '-of', 'json', f], { timeout: 60e3, encoding: 'utf8' }));
    const v = o.streams?.[0] || {}, dv = (v.side_data_list || []).some(d => /DOVI/i.test(d.side_data_type || ''));
    if (v.color_transfer === 'arib-std-b67') return dv ? 'Dolby Vision / HLG' : 'HLG';
    if (v.color_transfer === 'smpte2084') return dv ? 'Dolby Vision / PQ' : 'PQ';
    if (dv) return 'Dolby Vision';
    if (v.color_primaries === 'bt2020') return 'BT.2020';
    return null;
  } catch { return null; }
}
function duracionDe(f) { try { return +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { timeout: 60e3, encoding: 'utf8' }) || 0; } catch { return 0; } }

// ── Cámara y perfil plano (log) de cada bruto (9-dic, Pascual: «que lea marca, modelo y perfil al recibirlo») ──
// Tres pistas, de más a menos fiable: etiquetas del contenedor (ffprobe), textos dentro del archivo (las cámaras escriben
// marca, modelo y a veces el perfil en cajas propias: DJI, el XML de Sony con «s-log3», Apple con «Apple Log»…) y, si nada
// lo dice, la imagen: un log se ve lavado. Medido el 9-dic (signalstats a 360 px; luma 0–255): D-Log de Paula, luma de 112
// a 158 (rango 46) y saturación 2,1; tras el LUT de DJI, rango 64 y 4,8; una foto normal, 141 y 13; un fotograma oscuro de
// película, 83 y 7,6. Se lee ANTES de pasar los HDR a SDR (la conversión pierde las etiquetas).
const MARCAS = [
  ['DJI', /\bDJI\b|\bOsmo\b|\bMavic\b|\bAvata\b|\bRonin\b/i], ['Sony', /\bSony\b|\bILCE-\w+|\bZV-E\w*/i], ['Canon', /\bCanon\b/i],
  ['Panasonic', /Panasonic|\bLUMIX\b/i], ['Fujifilm', /FUJIFILM/i], ['Nikon', /\bNIKON\b/i], ['Apple', /\bApple\b|\biPhone\b/i],
  ['Samsung', /\bsamsung\b/i], ['GoPro', /GoPro/i], ['Insta360', /Insta360/i], ['Blackmagic', /Blackmagic/i],
  ['Google', /\bGoogle\b.{0,20}Pixel|\bPixel \d/i], ['Xiaomi', /Xiaomi|Redmi/i], ['Huawei', /HUAWEI/i], ['Leica', /\bLeica\b/i],
];
const PERFILES = [
  ['D-Log M', /\bD-?Log[ _-]?M\b/i], ['D-Log', /\bD-?Log\b|\bDLog\b/i], ['S-Log3', /S-?Log ?3/i], ['S-Log2', /S-?Log ?2/i],
  ['C-Log3', /C-?Log ?3/i], ['C-Log2', /C-?Log ?2/i], ['C-Log', /\bC-?Log\b/i], ['V-Log', /\bV-?Log/i], ['F-Log2', /F-?Log ?2/i],
  ['F-Log', /\bF-?Log\b/i], ['N-Log', /\bN-?Log\b/i], ['Apple Log', /Apple ?Log/i], ['GP-Log', /\bGP-?Log\b/i],
  ['Samsung Log', /Samsung ?Log/i], ['Blackmagic Film', /Blackmagic ?Film|BMD ?Film/i],
];
const MARCA_DE_PERFIL = { 'D-Log M': 'DJI', 'D-Log': 'DJI', 'S-Log3': 'Sony', 'S-Log2': 'Sony', 'C-Log3': 'Canon', 'C-Log2': 'Canon', 'C-Log': 'Canon', 'V-Log': 'Panasonic', 'F-Log2': 'Fujifilm', 'F-Log': 'Fujifilm', 'N-Log': 'Nikon', 'Apple Log': 'Apple', 'GP-Log': 'GoPro', 'Samsung Log': 'Samsung', 'Blackmagic Film': 'Blackmagic' };
function textosDe(f) {   // trozos legibles de los primeros y últimos 8 MB (las cajas de metadatos van al principio o al final)
  const N = 8 * 1024 * 1024, fd = fs.openSync(f, 'r'), out = [];
  try {
    const tam = fs.fstatSync(fd).size;
    for (const [desde, largo] of tam > 2 * N ? [[0, N], [tam - N, N]] : [[0, tam]]) {
      const b = Buffer.alloc(largo); fs.readSync(fd, b, 0, largo, desde);
      out.push(...(b.toString('latin1').match(/[\x20-\x7e]{4,}/g) || []));
    }
  } finally { fs.closeSync(fd); }
  return out.join('\n');
}
function planoDe(f) {   // 5 fotogramas repartidos → { rango de luma, saturación media, plano: sí/quizá/no }
  const dur = duracionDe(f) || 10, ys = [], ss = [];
  for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    try {
      const t = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', (dur * p).toFixed(2), '-i', f, '-frames:v', '1', '-vf', 'scale=360:-2,signalstats,metadata=print:file=-', '-an', '-f', 'null', '-'], { timeout: 60e3, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const v = k => +(t.match(new RegExp(`signalstats\\.${k}=([\\d.]+)`)) || [])[1];
      if (Number.isFinite(v('YHIGH'))) { ys.push(v('YHIGH') - v('YLOW')); ss.push(v('SATAVG')); }
    } catch { }
  }
  if (!ys.length) return null;
  const med = a => a.reduce((x, y) => x + y, 0) / a.length, rango = Math.round(med(ys)), sat = +med(ss).toFixed(1);
  return { rango, sat, plano: rango < 75 && sat < 4 ? 'sí' : rango < 95 && sat < 6 ? 'quizá' : 'no' };
}
function camaraDe(f) {
  let tags = {}, transfer = '';
  try {
    const o = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags:stream_tags:stream=color_transfer', '-of', 'json', f], { timeout: 60e3, encoding: 'utf8' }));
    for (const x of [o.format?.tags, ...(o.streams || []).map(s => s.tags)]) Object.assign(tags, x || {});
    transfer = o.streams?.find(s => s.color_transfer)?.color_transfer || '';
  } catch { }
  const t = k => Object.entries(tags).find(([n]) => n.toLowerCase().endsWith(k))?.[1] || '';
  let marca = t('.make') || t('manufacturer') || t('make') || '', modelo = t('.model') || t('model') || '';
  let texto = ''; try { texto = textosDe(f); } catch { }
  const todo = `${marca}\n${modelo}\n${Object.values(tags).join('\n')}\n${texto}`;
  const perfil = (PERFILES.find(([, r]) => r.test(todo)) || [])[0] || null;
  const nm = MARCAS.find(([, r]) => r.test(`${marca} ${modelo}`)) || MARCAS.find(([, r]) => r.test(todo));
  marca = nm ? nm[0] : (perfil ? MARCA_DE_PERFIL[perfil] : '');
  if (!modelo && nm?.[0] === 'DJI') modelo = (todo.match(/\b(Osmo (?:Pocket|Action|360)[ \w]{0,6}?|Mavic[ \w]{0,10}?|Mini \d(?: Pro)?|Air \d\w?|Avata ?\d?)\b/i) || [])[1] || '';
  if (!modelo && nm?.[0] === 'Sony') modelo = (todo.match(/\b(ILCE-\w+|ZV-E\w+|FX\d+|ILME-\w+)\b/) || [])[1] || '';
  modelo = modelo.trim().slice(0, 40);
  const hdr = /arib-std-b67|smpte2084/.test(transfer);
  const imagen = hdr ? null : planoDe(f);   // los HDR del móvil son otro caso (se pasan a SDR); no se miden aquí
  return { marca: marca || null, modelo: modelo || null, perfil, plano: perfil ? 'sí' : imagen?.plano || 'no', medida: imagen ? { rango: imagen.rango, sat: imagen.sat } : null };
}
// LUT de cámara de «09 LUTs» para ese bruto: un LUT es «de cámara» si su nombre dice un perfil log (o «Log … to Rec.709»);
// los de aspecto (Fuji ETERNA, Kodak 2393…) no cuentan aunque digan «Fuji». Gana el que coincide en perfil y modelo.
function lutDeCamara(c, luts) {
  if (!c || c.plano === 'no' || !c.marca) return null;
  const n = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const deCam = luts.filter(l => PERFILES.some(([, r]) => r.test(l)) || /log.*(rec ?\.?709|709)/i.test(l));
  const marcaRe = (MARCAS.find(([m]) => m === c.marca) || [])[1];
  const puntos = l => {
    const lp = (PERFILES.find(([, r]) => r.test(l)) || [])[0];
    if (!(marcaRe?.test(l) || (lp && MARCA_DE_PERFIL[lp] === c.marca))) return -1;
    let p = 1;
    if (c.perfil && lp === c.perfil) p += 4; else if (c.perfil && lp && lp !== c.perfil) p -= 2;
    if (c.modelo && n(c.modelo).split(' ').filter(w => w.length > 2).every(w => n(l).includes(w))) p += 2;
    return p;
  };
  return deCam.map(l => [l, puntos(l)]).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
// ffmpeg que sabe pasar HDR a SDR (zscale + tonemap). En los Mac, desde 2025 el «ffmpeg» de Homebrew viene sin zimg: el completo es
// «ffmpeg-full» (en su propia carpeta de Homebrew); se usa ese solo para esta conversión. 15-dic-2026, MacBook de Pascual.
let _ffmpegHDR;
function ffmpegHDR() {
  if (!_ffmpegHDR) {   // sin caché del «no»: el motor del Mac no se apaga y se puede instalar ffmpeg-full con él en marcha
    for (const bin of ['ffmpeg', '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg', '/usr/local/opt/ffmpeg-full/bin/ffmpeg']) {
      try { const t = execFileSync(bin, ['-hide_banner', '-filters'], { encoding: 'utf8', timeout: 30e3, stdio: ['ignore', 'pipe', 'ignore'] }); if (/\szscale\s/.test(t) && /\stonemap\s/.test(t)) { _ffmpegHDR = bin; break; } } catch {}
    }
  }
  return _ffmpegHDR;
}
const filtrosHDR = () => !!ffmpegHDR();
// Vídeo H.264 de alta calidad (crf 16), mismo tamaño, fotogramas y audio (copiado; si el contenedor no lo admite, AAC).
// Enderezado según la rotación del móvil. Dos hilos: el servidor es compartido con los clientes.
function aSDR(origen, destino, progreso) {
  const fmt = /\.(mp4|m4v)$/i.test(origen) ? 'mp4' : 'mov';
  const correr = audio => new Promise((ok, mal) => {
    fs.rmSync(destino, { force: true });
    const h = spawn(ffmpegHDR() || 'ffmpeg', ['-hide_banner', '-v', 'error', '-nostdin', '-y', '-i', origen, '-map', '0:v:0', '-map', '0:a?', '-vf', cadenaSDR(LADO_SDR),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      ...audio, '-threads', '2', '-movflags', '+faststart', '-progress', 'pipe:1', '-f', fmt, destino], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    h.stderr.on('data', d => { err = (err + d).slice(-2000); });
    h.stdout.on('data', d => { const m = String(d).match(/out_time_us=(\d+)/g); if (m) Promise.resolve(progreso(+m.at(-1).split('=')[1] / 1e6)).catch(() => {}); });
    h.on('close', c => c === 0 ? ok() : mal(new Error(err.trim().split('\n').pop() || 'ffmpeg ' + c)));
  });
  return correr(['-c:a', 'copy']).catch(() => correr(['-c:a', 'aac', '-b:a', '256k'])).catch(e => {
    fs.rmSync(destino, { force: true });
    throw new Fallo(`No he podido pasar a color normal «${path.basename(origen).slice(3)}» (vídeo HDR): ${e.message}`, 'Pulsa «Reintentar». Si se repite, avisa a Claude.');
  });
}

class Fallo extends Error { constructor(texto, queHacer) { super(texto); this.queHacer = queHacer; } }
class Cancelado extends Error { constructor() { super('pedido cancelado'); } }

// ───────────────────────── Google Drive (con el permiso que Pascual dio en Ajustes) ─────────────────────────
let acceso = null;
// ───────────────────────── Mac: hablar con el servidor ─────────────────────────
let llaveCache = null;
function llave() {          // en el Mac va en el Llavero (Claude Code no puede leerlo); en pruebas, en equipo.json
  if (llaveCache) return llaveCache;
  if (EQUIPO?.llave) return (llaveCache = EQUIPO.llave);
  try { return (llaveCache = execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'avania-reels-motor', '-a', 'equipo', '-w'], { encoding: 'utf8' }).trim()); }
  catch { throw new Fallo('El Mac no encuentra su llave en el Llavero.', 'Vuelve a emparejar el Mac: Ajustes del Editor → «Añadir un Mac».'); }
}
async function alServidor(ruta, datos) {
  const r = await fetch(EQUIPO.servidor + '/editor/equipo' + ruta, { method: datos === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + llave(), 'Content-Type': 'application/json' }, body: datos === undefined ? undefined : JSON.stringify(datos) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && ruta !== '/token') throw new Fallo('El servidor no reconoce este Mac.', 'Vuelve a emparejar el Mac: Ajustes del Editor → «Añadir un Mac».');
  if (!r.ok) throw new Fallo(d.error || `El servidor contesta ${r.status}.`, 'Comprueba en Ajustes del Editor que Google Drive está conectado y pulsa Reintentar.');
  return d;
}
async function token() {
  if (process.env.MOTOR_TOKEN) return process.env.MOTOR_TOKEN;   // solo pruebas
  if (acceso && acceso.hasta > Date.now() + 120e3) return acceso.token;
  if (EQUIPO) { const d = await alServidor('/token', {}); acceso = { token: d.token, hasta: d.hasta }; return acceso.token; }
  const m = leer(F_MOTOR, {}), c = leer(path.join(DATOS, 'google-cliente.json'), null), t = leer(path.join(DATOS, 'google-tokens.json'), {});
  const email = m.cuenta && t[m.cuenta] ? m.cuenta : Object.keys(t)[0];
  if (!c || !email) throw new Fallo('Google Drive no está conectado.', 'Ve a Ajustes del Editor, conecta Google Drive y pulsa Reintentar.');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: t[email].refresh, grant_type: 'refresh_token' }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Fallo('Google no da acceso a Drive.', 'Ve a Ajustes del Editor, vuelve a conectar Google Drive y pulsa Reintentar.');
  acceso = { token: d.access_token, hasta: Date.now() + d.expires_in * 1000 };
  return acceso.token;
}
async function api(ruta, opc = {}, { crudo = false } = {}) {
  for (let i = 0; ; i++) {
    const r = await fetch(ruta.startsWith('http') ? ruta : GAPI + ruta, { ...opc, headers: { Authorization: 'Bearer ' + await token(), ...(opc.headers || {}) } });
    if (r.ok || r.status === 308) return crudo ? r : r.status === 204 ? null : r.json();
    if ((r.status === 429 || r.status >= 500 || r.status === 403) && i < 5) { await dormir(1000 * 2 ** i); continue; }
    const t = await r.text().catch(() => '');
    throw new Error(`Drive ${r.status} ${t.slice(0, 200)}`);
  }
}
const F = '&supportsAllDrives=true&includeItemsFromAllDrives=true';
const CAMPOS = 'id,name,mimeType,size,modifiedTime,parents';
const CARPETA = 'application/vnd.google-apps.folder';
const comillas = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
async function listar(padre) {
  const out = []; let pt = '';
  do {
    const d = await api(`/drive/v3/files?q=${encodeURIComponent(`'${padre}' in parents and trashed=false`)}&fields=nextPageToken,files(${CAMPOS})&pageSize=1000${F}${pt ? '&pageToken=' + pt : ''}`);
    out.push(...(d.files || [])); pt = d.nextPageToken || '';
  } while (pt);
  return out;
}
async function hijo(padre, nombre, soloCarpeta = false) {
  const q = `'${padre}' in parents and name='${comillas(nombre)}' and trashed=false` + (soloCarpeta ? ` and mimeType='${CARPETA}'` : '');
  const d = await api(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(${CAMPOS})&pageSize=10${F}`);
  return d.files?.[0] || null;
}
const crearCarpeta = (padre, nombre) => api(`/drive/v3/files?fields=${CAMPOS}&supportsAllDrives=true`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre, mimeType: CARPETA, parents: [padre] }) });
async function asegurarCarpeta(padre, nombre) { return (await hijo(padre, nombre, true)) || crearCarpeta(padre, nombre); }
const mover = (id, de, a) => api(`/drive/v3/files/${id}?addParents=${a}&removeParents=${de}&fields=id&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
const aPapelera = id => api(`/drive/v3/files/${id}?fields=id&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
async function leerJSON(id) { const r = await api(`/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, {}, { crudo: true }); return JSON.parse(await r.text()); }
async function bajar(f, destino, alTrozo = null) {
  const tmp = destino + '.bajando';
  const r = f.mimeType?.startsWith('application/vnd.google-apps.')
    ? await api(`/drive/v3/files/${f.id}/export?mimeType=text/plain`, {}, { crudo: true })
    : await api(`/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`, {}, { crudo: true });
  const out = fs.createWriteStream(tmp);
  for await (const trozo of r.body) { if (!out.write(trozo)) await new Promise(ok => out.once('drain', ok)); if (alTrozo) await alTrozo(trozo.length); }
  await new Promise((ok, ko) => out.end(e => e ? ko(e) : ok()));
  fs.renameSync(tmp, destino);
}
// Sube un archivo local (multipart si es pequeño; reanudable por trozos si es grande). Con idExistente, lo sustituye.
async function subir(padre, nombre, local, tipo, idExistente = null) {
  const tam = fs.statSync(local).size;
  if (tam < 5 * 2 ** 20) {
    const b = 'motor' + crypto.randomBytes(8).toString('hex');
    const meta = idExistente ? { name: nombre } : { name: nombre, parents: [padre] };
    const cuerpo = Buffer.concat([Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${tipo}\r\n\r\n`), fs.readFileSync(local), Buffer.from(`\r\n--${b}--`)]);
    return api(`/upload/drive/v3/files${idExistente ? '/' + idExistente : ''}?uploadType=multipart&supportsAllDrives=true&fields=${CAMPOS}`, { method: idExistente ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: cuerpo });
  }
  // grande: siempre como archivo nuevo (las versiones llevan nombre propio); el anterior va a la papelera
  const r = await api(`/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=${CAMPOS}`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(tam) }, body: JSON.stringify({ name: nombre, parents: [padre] }) }, { crudo: true });
  let sesion = r.headers.get('location');
  if (process.env.MOTOR_GAPI) sesion = sesion.replace('https://www.googleapis.com', GAPI);
  const TROZO = 16 * 2 ** 20, fd = fs.openSync(local, 'r');
  try {
    let desde = 0, fin = null;
    while (desde < tam) {
      const n = Math.min(TROZO, tam - desde), buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, desde);
      const x = await api(sesion, { method: 'PUT', headers: { 'Content-Range': `bytes ${desde}-${desde + n - 1}/${tam}` }, body: buf }, { crudo: true });
      if (x.status === 308) { const rg = x.headers.get('range'); desde = rg ? +rg.split('-')[1] + 1 : 0; }
      else { fin = await x.json(); desde = tam; }
    }
    if (idExistente) await aPapelera(idExistente).catch(() => {});
    return fin;
  } finally { fs.closeSync(fd); }
}
async function porRuta(raizId, ruta) {          // «Avania Reels/02 Pedidos» → id (el primer tramo es la propia raíz)
  let id = raizId;
  for (const parte of String(ruta).split('/').filter(Boolean).slice(1)) { const f = await hijo(id, parte, true); if (!f) return null; id = f.id; }
  return id;
}

// ───────────────────────── Ajustes (los mismos que usa la web) ─────────────────────────
let ajustesMac = null;
async function ajustes() {
  if (EQUIPO && (!ajustesMac || Date.now() - ajustesMac.t > 60e3)) ajustesMac = { ...(await alServidor('/ajustes')), t: Date.now() };
  const m = EQUIPO ? ajustesMac : leer(F_MOTOR, {});
  if (!m.raiz) throw new Fallo('El motor no sabe cuál es la carpeta raíz.', 'Abre Ajustes del Editor, elige la raíz «Avania Reels» y pulsa Reintentar.');
  const f = await hijo(m.raiz, 'ajustes.json');
  const a = f ? await leerJSON(f.id).catch(() => ({})) : {};
  const rutas = a.rutas || {};
  const ids = { raiz: m.raiz };
  const carpeta = async k => {
    if (ids[k]) return ids[k];
    const r = rutas[k] || {};
    if (r.tipo === 'local') return (ids[k] = { local: r.ruta });
    const def = { brutos: '01 Brutos', pedidos: '02 Pedidos', recursos: '03 Recursos', miniaturas: '03 Recursos/miniaturas', tipografias: '04 Tipografias', iconos: '05 Iconos', musica: '06 Musica', sonidos: '07 Efectos de sonido', marcas: '08 Marcas', luts: '09 LUTs', salidas: '10 Salidas' }[k];
    ids[k] = r.id || await porRuta(m.raiz, r.ruta || 'Avania Reels/' + def);
    return ids[k];
  };
  return { raiz: m.raiz, carpeta };
}

// ───────────────────────── Cola ─────────────────────────
for (const d of [COLA, ESPERA, FALLIDOS]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
const enCola = d => fs.readdirSync(d).filter(f => f.endsWith('.json')).sort();
const pausado = () => !EQUIPO && !!leer(F_MOTOR, {}).pausado;   // en el Mac la pausa la aplica el servidor (no le manda avisos)
function cerrojo() {
  try { fs.writeFileSync(F_CERROJO, String(process.pid), { flag: 'wx' }); return true; }
  catch {
    const pid = +fs.readFileSync(F_CERROJO, 'utf8');
    try { process.kill(pid, 0); return false; } catch { fs.rmSync(F_CERROJO, { force: true }); return cerrojo(); }
  }
}

async function atender() {
  // Si ya hay otro trabajando (p. ej. lanzado a mano), espera su turno: salir dejaría la cola llena y systemd
  // lo relanzaría una y otra vez hasta bloquear la vigilancia.
  if (!cerrojo()) { log('Ya hay un trabajo en marcha; este espera su turno.'); while (!cerrojo()) await dormir(10e3); }
  try {
    for (;;) {
      if (pausado()) {
        for (const f of enCola(COLA)) fs.renameSync(path.join(COLA, f), path.join(ESPERA, f));
        log('Motor en pausa: los avisos esperan (avania-reels-motor seguir).'); return;
      }
      const lista = enCola(COLA);
      if (!lista.length) return;
      // Prioridad (10-dic): lo que Pascual pide a mano (reintentar, aprobar, correcciones, cambio de estilo, cancelar…) pasa
      // delante de los pedidos nuevos; si no, con un lote de 20 vídeos un «Reintentar» esperaba horas.
      const nombre = lista.find(f => leer(path.join(COLA, f), {}).tipo !== 'pedido') || lista[0], ruta = path.join(COLA, nombre);
      const av = leer(ruta, null);
      // Avisos repetidos del mismo pedido y tipo (doble clic): se atienden de una vez
      const iguales = lista.filter(f => { const o = leer(path.join(COLA, f), {}); return av && o.pedido === av.pedido && o.tipo === av.tipo; });
      if (av?.tipo !== 'cancelar' && av?.tipo !== 'eliminar' && cancelado(av)) {   // pedido cancelado: sus avisos se descartan (menos los de limpiar)
        for (const f of iguales) fs.rmSync(path.join(COLA, f), { force: true });
        await registrar(`${hora()} · ${av.pedido} · aviso descartado (pedido cancelado)`); continue;
      }
      const t0 = Date.now();
      let bien = true, texto = '';
      if (EQUIPO) alServidor('/ultimo', { trabajando: av?.pedido || nombre }).catch(() => {});
      else escribir(path.join(DATOS, 'motor-trabajando.json'), { pedido: av?.pedido || null, tipo: av?.tipo || null, aviso: nombre, desde: ahora() }, 0o644);   // para el seguimiento de la web
      try {
        if (!av) throw new Error('aviso ilegible');
        texto = await atenderAviso(av);
      } catch (e) {
        if (e instanceof Cancelado || cancelado(av)) {
          texto = 'cancelado desde la web';
          if (av?.carpetaSalida) await marcarCancelado(av).catch(x => log('No he podido escribir «Cancelado» en estado.json:', x.message));
        } else {
          bien = false; texto = e.message;
          log('✘', e.stack || e.message);
          if (av?.carpetaSalida) await marcarError(av, e).catch(x => log('No he podido escribir el error en estado.json:', x.message));
        }
      }
      for (const f of iguales) {
        const r = path.join(COLA, f);
        if (bien) fs.rmSync(r, { force: true }); else if (fs.existsSync(r)) fs.renameSync(r, path.join(FALLIDOS, f));
      }
      const min = Math.max(1, Math.round((Date.now() - t0) / 60e3));
      const resumen = cronoTurno ? ' · ' + resumenCrono(cronoTurno) : ''; cronoTurno = null;
      const linea = `${hora()} · ${av?.pedido || nombre} · ${({ pedido: 'pedido nuevo', aprobacion: 'aprobación', correcciones: 'correcciones', reintentar: 'reintento', estilo: 'cambio de estilo', revisar: 'revisión de pendientes', cancelar: 'cancelado: limpieza', eliminar: 'eliminado: rastros borrados' })[av?.tipo] || av?.tipo} · ${bien ? 'bien' : 'MAL'} (${min} min)${texto ? ' · ' + texto : ''}${resumen}`;
      await registrar(linea);
      escribir(F_ULTIMO, { cuando: ahora(), pedido: av?.pedido || null, tipo: av?.tipo || null, bien, texto });
      if (!EQUIPO) fs.rmSync(path.join(DATOS, 'motor-trabajando.json'), { force: true });
      if (EQUIPO) await alServidor('/ultimo', { trabajando: null, ultimo: { pedido: av?.pedido, tipo: av?.tipo, bien, texto } }).catch(() => {});
    }
  } finally { fs.rmSync(F_CERROJO, { force: true }); }
}

async function registrar(linea) {
  log(linea);
  fs.mkdirSync(TRABAJO, { recursive: true });
  fs.appendFileSync(REGISTRO, linea + '\n');
  try {   // copia en Avania Reels/registro-motor.txt (las últimas 2000 líneas)
    const { raiz } = await ajustes();
    const f = await hijo(raiz, REGISTRO_DRIVE);
    const lineas = fs.readFileSync(REGISTRO, 'utf8').trimEnd().split('\n').slice(-2000).join('\n') + '\n';
    const tmp = path.join(TRABAJO, '.registro-subir.txt'); fs.writeFileSync(tmp, lineas);
    await subir(raiz, REGISTRO_DRIVE, tmp, 'text/plain; charset=UTF-8', f?.id || null);
  } catch (e) { log('No he podido copiar el registro a Drive:', e.message); }
}

// ───────────────────────── Un aviso ─────────────────────────
const ORDENES = {
  pedido: 'Procesa el pedido nuevo de esta carpeta desde el principio.',
  aprobacion: 'Ha llegado una respuesta de Pascual en salida/respuestas.json. Sigue el pedido desde donde se quedó.',
  correcciones: 'Han llegado correcciones del Revisor en salida/correcciones/. Puesto 10 «Actualizar la revisión»: aplícalas al montaje y para en esperaAprobacion tipo «revision» (sin render final: eso va cuando Pascual pulse Generar). En modo automático no pares: genera la versión siguiente.',
  estilo: 'Pascual ha cambiado el estilo del pedido (pedido.json ya trae lo nuevo; qué ha cambiado, en salida/cambios-estilo.json). Sigue el apartado «Cambio de estilo» de CLAUDE.md: conserva el corte y rehaz solo lo afectado.',
  reintentar: 'El último intento falló (mira el error en salida/estado.json y registro-claude.txt). Arréglalo y sigue desde ese puesto.',
};

async function atenderAviso(av) {
  if (av.tipo === 'revisar') return revisarPendientes();
  if (av.tipo === 'cancelar') return limpiarCancelado(av);
  if (av.tipo === 'eliminar') return limpiarEliminado(av);
  if (!ORDENES[av.tipo]) throw new Error('tipo de aviso desconocido: ' + av.tipo);
  const A = await ajustes();
  const pedidos = await A.carpeta('pedidos');
  if (!pedidos || pedidos.local) throw new Fallo('No encuentro la carpeta de pedidos en Drive.', 'Ve a Ajustes del Editor y pulsa «Crear estructura en Drive» y luego Reintentar.');
  const subc = {};
  for (const s of ['pendientes', 'en curso', 'terminados', 'avisos']) subc[s] = await asegurarCarpeta(pedidos, s);
  // ¿Dónde está la carpeta del pedido?
  let carpetaPedido = null, dondeEsta = null;
  const buscarPedido = async id => { for (const s of ['pendientes', 'en curso', 'terminados']) { const f = await hijo(subc[s].id, id, true); if (f) { carpetaPedido = f; dondeEsta = s; return; } } };
  await buscarPedido(av.pedido);
  if (!carpetaPedido && av.carpetaSalida) {   // el Revisor avisa con el nombre del vídeo: el código del pedido está en el estado.json de su salida
    const ef = await hijo(av.carpetaSalida, 'estado.json').catch(() => null);
    const id = ef && (await leerJSON(ef.id).catch(() => ({}))).pedido;
    if (id) { av.pedido = id; await buscarPedido(id); }
  }
  if (!carpetaPedido) throw new Fallo('No encuentro el pedido en Drive.', 'Comprueba que su carpeta sigue en «02 Pedidos». Si la has borrado, vuelve a enviarlo desde la web.');
  if (dondeEsta === 'pendientes') { await mover(carpetaPedido.id, subc.pendientes.id, subc['en curso'].id); dondeEsta = 'en curso'; }
  else if (dondeEsta === 'terminados' && av.tipo !== 'aprobacion') { await mover(carpetaPedido.id, subc.terminados.id, subc['en curso'].id); dondeEsta = 'en curso'; }

  const parar = () => { if (cancelado(av)) throw new Cancelado(); };
  parar();
  const crono = cronoTurno = nuevoCrono(av);
  const fase = async (n, fn) => { const t = Date.now(); try { return await fn(); } finally { crono.fases[n] = (crono.fases[n] || 0) + Date.now() - t; } };
  let W = null;
  try {
  W = await fase('preparar', () => prepararCarpeta(A, av, carpetaPedido, crono));
  const est = W.estado();
  if (av.tipo === 'pedido' && (!est.estado || est.estado === 'Pendiente' || est.estado === 'En espera')) {
    Object.assign(est, { estado: 'Recibido', inicio: est.inicio || ahora(), puestoActivo: 1, error: null });
    est.puestos = { ...(est.puestos || {}), 1: { estado: 'activo', linea: 'Recibiendo los brutos…', porcentaje: 0 } };
    W.guardarEstado(est); await W.sincronizar(true);
  }
  if (av.tipo === 'reintentar') { est.error = null; W.guardarEstado(est); await W.sincronizar(true); }
  if (av.tipo === 'estilo') { W.prepararEstilo(est); await W.sincronizar(true); }

  await fase('brutos', () => W.bajarBrutos(av.tipo === 'pedido')); parar();
  await fase('camara', () => W.camarasBrutos()); parar();
  await fase('color', () => W.colorNormal(av.tipo === 'pedido')); parar();
  await fase('biblioteca', () => W.bajarBiblioteca()); parar();
  try { W.lutsDeCamara(); } catch (e) { log('  Cámara: no he podido elegir el LUT: ' + e.message); }
  const e2 = W.estado();
  if (e2.puestoActivo === 1 && e2.puestos?.[1]?.estado === 'activo') {
    const nHDR = Object.keys(W.marcaColor()).length; let cams = ''; try { cams = W.resumenCamaras(); } catch { }
    e2.puestos[1] = { estado: 'hecho', linea: 'Brutos recibidos y comprobados', dato: `${W.pedido.brutos.length} ${W.pedido.brutos.length === 1 ? 'bruto' : 'brutos'} · ${W.gbBrutos()}${nHDR ? ` · ${nHDR} HDR ${nHDR === 1 ? 'pasado' : 'pasados'} a color normal` : ''}${cams ? ` · ${cams}` : ''}` };
    e2.puestoActivo = 2; e2.estado = 'En edición'; W.guardarEstado(e2); await W.sincronizar(true);
  }

  await fase('claude', () => W.claude(ORDENES[av.tipo], av)); parar();
  await fase('subidaFinal', () => W.sincronizar(true));
  } finally { cerrarCrono(crono); if (W) await W.guardarTiempos(crono).catch(e => log('  tiempos:', e.message)); }

  const fin = W.estado();
  await limpiarAvisosDrive(subc.avisos.id, av.pedido);
  if (fin.error) throw new Error('el pedido terminó con error: ' + (fin.error.texto || ''));
  if (!fin.esperaAprobacion && !/lista/i.test(fin.estado || '')) throw new Fallo('El motor ha terminado el turno sin llegar a ninguna parada.', 'Pulsa «Reintentar». Si se repite, avisa a Claude para que mire registro-claude.txt del pedido.');
  if (/lista/i.test(fin.estado || '') && !fin.esperaAprobacion && dondeEsta === 'en curso') await mover(carpetaPedido.id, subc['en curso'].id, subc.terminados.id);
  // ¿Pidió Pascual «Pasar a automático» mientras editaba? (lo deja en respuestas.json de Drive). Entonces la parada se da por
  // aprobada y se sigue sin esperarle: aviso nuevo de aprobación a la cola de este mismo motor.
  if (fin.esperaAprobacion && await seguirEnAutomatico(W, fin)) return `parada «${fin.esperaAprobacion.tipo}» aprobada en automático: sigue sin parar`;
  return fin.esperaAprobacion ? `espera tu aprobación (${fin.esperaAprobacion.tipo})` : (fin.estado || '');
}

async function seguirEnAutomatico(W, fin) {
  const f = await hijo(W.salidaId, 'respuestas.json').catch(() => null);
  const resp = f ? await leerJSON(f.id).catch(() => ({ respuestas: [] })) : { respuestas: [] };
  if (!fin.automatico && !(resp.respuestas || []).some(r => r.automatico)) return false;
  const esp = fin.esperaAprobacion;
  const r = { tipo: esp.tipo, archivo: esp.archivo || esp.fileId || null, decision: 'aprobado', texto: 'Aprobado en automático por el motor (Pascual pidió «Pasar a automático»).', cuando: ahora(), quien: 'motor', automatico: true };
  resp.respuestas = [...(resp.respuestas || []), r];
  const tmp = path.join(TRABAJO, `.respuestas-${process.pid}.json`); fs.mkdirSync(TRABAJO, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(resp, null, 2));
  await subir(W.salidaId, 'respuestas.json', tmp, 'application/json', f?.id || null); fs.rmSync(tmp, { force: true });
  Object.assign(fin, { automatico: true, ultimaRespuesta: r, respuestas: [...(fin.respuestas || []), r] });
  W.guardarEstado(fin); await W.sincronizar(true);
  escribir(path.join(COLA, `${Date.now()}-auto-${crypto.randomBytes(3).toString('hex')}.json`), { tipo: 'aprobacion', pedido: fin.pedido || W.pedido.id, carpetaSalida: W.salidaId, usuario: 'motor (automático)', cuando: ahora() });
  return true;
}

async function limpiarAvisosDrive(avisosId, pedido) {
  for (const f of await listar(avisosId).catch(() => [])) if (f.name.startsWith(pedido)) await aPapelera(f.id).catch(() => {});
}

// «procesa los pedidos pendientes y las aprobaciones nuevas» a mano: mira Drive y encola lo que haga falta
async function revisarPendientes() {
  const A = await ajustes();
  const pedidos = await A.carpeta('pedidos');
  const pend = await asegurarCarpeta(pedidos, 'pendientes'), curso = await asegurarCarpeta(pedidos, 'en curso');
  const nuevos = [];
  // Cada motor solo recoge sus pedidos (destinos.json del servidor: los que se editan en el Mac)
  const marcados = EQUIPO ? new Set((await alServidor('/ajustes')).misPedidos || [])                                   // los de este Mac
    : new Set(Object.entries(leer(path.join(DATOS, 'destinos.json'), {})).filter(([, v]) => v && v !== 'servidor').map(([k]) => k));   // los de algún Mac
  const esMio = (id, sid) => (marcados.has(id) || marcados.has('s:' + sid)) === !!EQUIPO && !cancelado({ pedido: id, carpetaSalida: sid });
  for (const c of (await listar(pend.id)).filter(f => f.mimeType === CARPETA)) {
    const pj = await hijo(c.id, 'pedido.json'); if (!pj) continue;
    const p = await leerJSON(pj.id).catch(() => null); if (!p) continue;
    if (!esMio(c.name, p.rutas?.salidaId || p.salidaId)) continue;
    // «Procesar: No» (7-dic): el pedido espera en «Enviados» hasta que se enciende su interruptor en el tablero
    { const sid = p.rutas?.salidaId || p.salidaId, ef = sid && await hijo(sid, 'estado.json'), e = ef ? await leerJSON(ef.id).catch(() => null) : null; if (e?.estado === 'En espera') continue; }
    nuevos.push({ tipo: 'pedido', pedido: c.name, carpetaSalida: p.rutas?.salidaId || p.salidaId });
  }
  for (const c of (await listar(curso.id)).filter(f => f.mimeType === CARPETA)) {
    const pj = await hijo(c.id, 'pedido.json'); if (!pj) continue;
    const p = await leerJSON(pj.id).catch(() => null); const sid = p?.rutas?.salidaId || p?.salidaId; if (!sid || !esMio(c.name, sid)) continue;
    const ef = await hijo(sid, 'estado.json'); const e = ef ? await leerJSON(ef.id).catch(() => null) : null; if (!e) continue;
    const ult = e.ultimaRespuesta;
    if (e.esperaAprobacion && ult && (ult.archivo === e.esperaAprobacion.archivo || ult.archivo === e.esperaAprobacion.fileId)) nuevos.push({ tipo: 'aprobacion', pedido: c.name, carpetaSalida: sid });
    else if (e.error) nuevos.push({ tipo: 'reintentar', pedido: c.name, carpetaSalida: sid });
  }
  for (const n of nuevos) escribir(path.join(COLA, `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.json`), { ...n, usuario: 'motor', cuando: ahora() });
  return nuevos.length ? `${nuevos.length} trabajo(s) en cola` : 'nada pendiente';
}

// Pedido cancelado: fuera los archivos temporales. Carpeta de trabajo de este equipo (copias de los brutos, transcripción,
// recortes…) borrada; vídeos intermedios de Drive (cortes, muestras, miniaturas) a la papelera (30 días para recuperarlos).
// Los brutos de Drive y las versiones finales NO se tocan.
async function limpiarCancelado(av) {
  const W = path.join(PEDIDOS, seguro(av.pedido)), hechos = [];
  if (W.startsWith(PEDIDOS + path.sep) && fs.existsSync(W)) { fs.rmSync(W, { recursive: true, force: true }); hechos.push('carpeta de trabajo borrada'); }
  if (av.carpetaSalida) {
    const im = await hijo(av.carpetaSalida, 'intermedias', true).catch(() => null);
    if (im) { await aPapelera(im.id); hechos.push('intermedias a la papelera de Drive'); }
    await marcarCancelado(av).catch(() => {});
  }
  return hechos.join(' · ') || 'nada que limpiar en este equipo';
}

// Pedido eliminado desde la web (5-dic): solo queda borrar la carpeta de trabajo de este equipo. Drive lo borra la web.
async function limpiarEliminado(av) {
  const W = path.join(PEDIDOS, seguro(av.pedido));
  if (W.startsWith(PEDIDOS + path.sep) && fs.existsSync(W)) { fs.rmSync(W, { recursive: true, force: true }); return 'carpeta de trabajo borrada'; }
  return 'nada que borrar en este equipo';
}

async function marcarCancelado(av) {
  const ef = await hijo(av.carpetaSalida, 'estado.json');
  const est = ef ? await leerJSON(ef.id).catch(() => ({})) : {};
  Object.assign(est, { estado: 'Cancelado', esperaAprobacion: null, error: null, restanteSeg: 0, cancelado: est.cancelado || ahora(), actualizado: ahora() });
  for (const p of Object.values(est.puestos || {})) if (p?.estado === 'activo') { p.estado = 'pendiente'; p.linea = 'Cancelado'; }
  const tmp = path.join(TRABAJO, `.cancelado-${process.pid}.json`); fs.mkdirSync(TRABAJO, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(est, null, 2));
  await subir(av.carpetaSalida, 'estado.json', tmp, 'application/json', ef?.id || null);
  fs.rmSync(tmp, { force: true });
}

async function marcarError(av, e) {
  const ef = await hijo(av.carpetaSalida, 'estado.json');
  const est = ef ? await leerJSON(ef.id).catch(() => ({})) : {};
  if (est.error && !(e instanceof Fallo)) return;   // Claude ya ha explicado el error
  est.error = { puesto: est.puestoActivo || 1, texto: e instanceof Fallo ? e.message : `El motor${EQUIPO ? ` de «${NOMBRE_EQ}»` : ''} se ha parado en este puesto.`, queHacer: e.queHacer || `Pulsa «Reintentar». Si vuelve a fallar, mira ${REGISTRO_DRIVE} en la carpeta Avania Reels.` };
  est.estado = 'Con un problema'; est.actualizado = ahora();
  const tmp = path.join(TRABAJO, `.error-${process.pid}.json`); fs.mkdirSync(TRABAJO, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(est, null, 2));
  await subir(av.carpetaSalida, 'estado.json', tmp, 'application/json', ef?.id || null);
  fs.rmSync(tmp, { force: true });
}

// ───────────────────────── Carpeta de trabajo de un pedido ─────────────────────────
//  pedidos/<id>/  CLAUDE.md  estado-json.md  pedido.json  pedido.md
//                 brutos/ (solo lectura)   biblioteca → ../../biblioteca (solo lectura)
//                 salida/  estado.json  estado.md  respuestas.json  intermedias/  finales/  correcciones/  (Claude escribe aquí)
//                 trabajo/ (archivos temporales de Claude)
const MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.md': 'text/markdown; charset=UTF-8', '.txt': 'text/plain; charset=UTF-8', '.srt': 'text/plain; charset=UTF-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const deUsuario = p => { if (USUARIO) execFileSync('chown', ['-R', `${USUARIO}:${USUARIO}`, p]); };

// Modelo «small» de faster-whisper (10-dic): en los Mac Claude trabaja dentro del sandbox, sin internet, y si el modelo no está en
// ~/.cache/huggingface no puede transcribir. El motor (fuera del sandbox) lo comprueba antes de cada pedido y, si falta, lo baja.
let whisperListo = false;
const probarWhisper = offline => new Promise(ok => {
  const py = path.join(TRABAJO, '.venv', 'bin', 'python');
  if (!fs.existsSync(py)) return ok({ bien: false, txt: 'no está ' + py });
  let txt = '';
  const h = spawn(py, ['-c', "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8'); print('ok')"],
    { env: { PATH: process.env.PATH, HOME, ...(offline ? { HF_HUB_OFFLINE: '1' } : {}), HF_HUB_DISABLE_TELEMETRY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  h.stdout.on('data', d => txt += d); h.stderr.on('data', d => txt += d);
  const t = setTimeout(() => h.kill('SIGKILL'), 20 * 60e3);
  h.on('error', e => { clearTimeout(t); ok({ bien: false, txt: e.message }); });
  h.on('close', c => { clearTimeout(t); ok({ bien: c === 0 && /ok/.test(txt), txt: txt.trim().split('\n').slice(-3).join(' · ') }); });
});
async function modeloWhisper() {
  if (!EQUIPO || whisperListo) return;
  if ((await probarWhisper(true)).bien) { whisperListo = true; return; }
  log('  El modelo «small» de faster-whisper no está en este equipo: lo bajo (unos 500 MB, una sola vez)…');
  const r = await probarWhisper(false);
  if (r.bien && (await probarWhisper(true)).bien) { whisperListo = true; log('  ✓ Modelo de transcripción bajado.'); return; }
  throw new Fallo('No he podido bajar el modelo de transcripción (faster-whisper «small») a este Mac: ' + (r.txt || 'sin detalle') + '.',
    'Comprueba que el Mac tiene internet y pulsa Reintentar. Si sigue, abre el Terminal y ejecuta: ~/AvaniaReels/.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel(\'small\')"');
}

async function prepararCarpeta(A, av, carpetaPedido, crono = null) {
  const W = path.join(PEDIDOS, seguro(av.pedido));
  const SAL = path.join(W, 'salida');
  for (const d of [W, path.join(W, 'brutos'), path.join(W, 'recursos'), SAL, path.join(W, 'trabajo'), ...['intermedias', 'finales', 'correcciones'].map(s => path.join(SAL, s))]) fs.mkdirSync(d, { recursive: true });
  // Instrucciones para Claude Code (las del repositorio mandan; se copian en cada trabajo, con las rutas de este equipo)
  instrucciones(W);
  await modeloWhisper();
  try { fs.symlinkSync('../../biblioteca', path.join(W, 'biblioteca')); } catch { }
  // Pedido
  for (const n of ['pedido.json', 'pedido.md']) { const f = await hijo(carpetaPedido.id, n); if (f) await bajar(f, path.join(W, n)); }
  const pedido = leer(path.join(W, 'pedido.json'), null);
  if (!pedido) throw new Fallo('El pedido no tiene pedido.json.', 'Vuelve a enviarlo desde la web («Duplicar pedido»).');
  const salidaId = av.carpetaSalida || pedido.rutas?.salidaId;
  // Lo que ha escrito la web en la carpeta de salida (estado, respuestas, correcciones) manda sobre la copia local
  for (const n of ['estado.json', 'respuestas.json', 'cambios-estilo.json', 'estado.md']) { const f = await hijo(salidaId, n); if (f) await bajar(f, path.join(SAL, n)); }
  const corr = await hijo(salidaId, 'correcciones', true);
  if (corr) for (const f of await listar(corr.id)) if (!fs.existsSync(path.join(SAL, 'correcciones', seguro(f.name)))) await bajar(f, path.join(SAL, 'correcciones', seguro(f.name)));
  deUsuario(SAL); deUsuario(path.join(W, 'trabajo'));   // la carpeta del pedido sigue siendo de root: Claude no puede tocar sus permisos ni los brutos

  const F_SUBIDOS = path.join(W, '.subidos.json');   // lo que ya está en Drive: ruta → { id, tam, mtime }
  const subidos = leer(F_SUBIDOS, {});
  const carpetasDrive = new Map([['', salidaId]]);
  const carpetaDrive = async rel => {
    if (carpetasDrive.has(rel)) return carpetasDrive.get(rel);
    const padre = await carpetaDrive(path.dirname(rel) === '.' ? '' : path.dirname(rel));
    const c = await asegurarCarpeta(padre, path.basename(rel)); carpetasDrive.set(rel, c.id); return c.id;
  };
  const leerEstado = () => leer(path.join(SAL, 'estado.json'), {});
  let ocupado = null, otraVez = false;

  async function sincronizar(todo = false) {
    if (ocupado) { otraVez = true; return ocupado; }
    ocupado = (async () => {
      let vueltas = 0;
      do {
        otraVez = false; vueltas++;
        let aMedias = false;
        const e = leerEstado();
        marcarPuestos(crono, e);
        const refs = new Set();
        const add = r => { if (typeof r === 'string' && r && !/^[\w-]{25,}$/.test(r)) refs.add(path.normalize(r).replace(/^(\.\.(\/|$))+/, '')); };
        add(e.esperaAprobacion?.archivo); (e.versiones || []).forEach(v => add(v.archivo)); Object.values(e.puestos || {}).forEach(p => add(p?.miniatura));
        if (todo) for (const s of ['intermedias', 'finales']) for (const f of andar(path.join(SAL, s))) refs.add(path.relative(SAL, f));
        if (fs.existsSync(path.join(SAL, 'estado.md'))) refs.add('estado.md');
        for (const rel of refs) {
          const local = path.join(SAL, rel);
          if (!local.startsWith(SAL + path.sep) || !fs.existsSync(local)) continue;
          const st = fs.statSync(local);
          if (!st.isFile()) continue;
          if (Date.now() - st.mtimeMs < 3000) { aMedias = true; continue; }   // aún se está escribiendo: luego
          const ya = subidos[rel];
          if (ya && ya.tam === st.size && ya.mtime === st.mtimeMs) continue;
          const padre = await carpetaDrive(path.dirname(rel) === '.' ? '' : path.dirname(rel));
          const tS = Date.now();
          const r = await subir(padre, path.basename(rel), local, MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream', ya?.id || null);
          if (crono) { crono.subida.ms += Date.now() - tS; crono.subida.bytes += st.size; crono.subida.archivos++; }
          subidos[rel] = { id: r.id, tam: st.size, mtime: st.mtimeMs }; escribir(F_SUBIDOS, subidos, 0o644);
          log('  ↑', rel);
        }
        // Primero los vídeos y después el estado que los cita (si no, la web buscaría un vídeo que aún no está)
        if (aMedias && vueltas < 90) { otraVez = true; await dormir(2000); continue; }
        // estado.json con los id de Drive de los vídeos (la web los usa para enseñarlos)
        const idDe = r => subidos[path.normalize(r || '')]?.id;
        if (e.esperaAprobacion?.archivo && idDe(e.esperaAprobacion.archivo)) e.esperaAprobacion.fileId = idDe(e.esperaAprobacion.archivo);
        for (const v of e.versiones || []) if (idDe(v.archivo)) v.fileId = idDe(v.archivo);
        e.actualizado = ahora();
        const tmp = path.join(W, '.estado-subir.json'); fs.writeFileSync(tmp, JSON.stringify(e, null, 2));
        const ef = subidos['estado.json']?.id || (await hijo(salidaId, 'estado.json'))?.id;
        const tE = Date.now();
        const r = await subir(salidaId, 'estado.json', tmp, 'application/json', ef || null);
        if (crono) { crono.subida.msEstados += Date.now() - tE; crono.subida.estados++; }
        subidos['estado.json'] = { id: r.id }; escribir(F_SUBIDOS, subidos, 0o644);
        if (otraVez) await dormir(2000);
      } while (otraVez);
    })().finally(() => { ocupado = null; });
    return ocupado;
  }

  async function bajarBrutos(avisarProgreso) {
    const dir = path.join(W, 'brutos');
    const total = pedido.brutos.reduce((s, b) => s + (+b.tamano || 0), 0) || 1;
    let hecho = 0, ultimo = 0;
    const gb = n => (n / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    // Pone en la sala «Recibiendo los brutos… 37 % (1,2 de 3,4 GB)» como mucho cada 5 s (9-dic, pedido de Pascual)
    const avisar = async (bytes, forzar = false) => {
      if (!avisarProgreso || (!forzar && Date.now() - ultimo < 5000)) return;
      ultimo = Date.now(); const e = leerEstado();
      if (e.puestos?.[1]?.estado !== 'activo') return;
      const pct = Math.min(100, Math.round(bytes / total * 100));
      e.puestos[1].porcentaje = pct;
      e.puestos[1].linea = `Recibiendo los brutos… ${pct} %${total > 1 ? ` (${gb(bytes)} de ${gb(total)} GB)` : ''}`;
      fs.writeFileSync(path.join(SAL, 'estado.json'), JSON.stringify(e, null, 2)); await sincronizar(true);
    };
    for (const b of pedido.brutos) {
      const nombre = `${String(b.orden).padStart(2, '0')} ${seguro(b.nombre)}`, destino = path.join(dir, nombre);
      if (fs.existsSync(destino) && (!b.tamano || fs.statSync(destino).size === +b.tamano || +marcaColor()[nombre]?.tamano === +b.tamano)) { hecho += +b.tamano || 0; if (crono) crono.bajada.yaEstaban++; continue; }
      if (b.mac && !b.driveId) { traerDelMac(b, destino); hecho += +b.tamano || 0; if (crono) crono.bajada.delMac++; continue; }
      if (!b.driveId) throw new Fallo(`El bruto «${b.nombre}» no está en Drive.`, 'Vuelve a subirlo desde la web y envía otra vez el pedido.');
      const meta = await api(`/drive/v3/files/${b.driveId}?fields=${CAMPOS}&supportsAllDrives=true`).catch(() => null);
      if (!meta) throw new Fallo(`No encuentro el bruto «${b.nombre}» en Drive.`, 'Comprueba que no lo has movido o borrado en «01 Brutos» y pulsa Reintentar.');
      fs.rmSync(destino, { force: true });
      const tB = Date.now();
      let parcial = 0;
      await bajar(meta, destino, n => { parcial += n; return avisar(hecho + Math.min(parcial, +b.tamano || parcial)); });
      if (crono) { crono.bajada.ms += Date.now() - tB; crono.bajada.bytes += fs.statSync(destino).size; crono.bajada.archivos++; }
      fs.chmodSync(destino, 0o444);                    // solo lectura: Claude no lo puede cambiar
      hecho += +b.tamano || 0;
      await avisar(hecho);
    }
    // Tutoriales (R11): capturas, grabaciones de pantalla y documentos, numerados en el orden en que salen (solo lectura)
    const dirR = path.join(W, 'recursos');
    for (const r of pedido.recursos || []) {
      const destino = path.join(dirR, seguro(r.nombre));
      if (fs.existsSync(destino) && (!r.tamano || fs.statSync(destino).size === +r.tamano)) { if (crono) crono.bajada.yaEstaban++; continue; }
      const meta = r.driveId && await api(`/drive/v3/files/${r.driveId}?fields=${CAMPOS}&supportsAllDrives=true`).catch(() => null);
      if (!meta) throw new Fallo(`No encuentro «${r.nombre}» (capturas y recursos del tutorial) en Drive.`, 'Comprueba que sigue en la carpeta «capturas» del tutorial y pulsa Reintentar.');
      fs.rmSync(destino, { force: true });
      const tB = Date.now(); await bajar(meta, destino); fs.chmodSync(destino, 0o444);
      if (crono) { crono.bajada.ms += Date.now() - tB; crono.bajada.bytes += fs.statSync(destino).size; crono.bajada.archivos++; }
    }
    // Comprobar que se leen (ffprobe); un bruto roto se dice ya, no a mitad de edición
    for (const f of fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile())) {   // en el Mac aparecen carpetas ocultas (.claude…): no son brutos
      try { execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, f)], { timeout: 60e3, stdio: ['ignore', 'pipe', 'pipe'] }); }
      catch (e) {
        const causa = String(e.stderr || e.message || '').trim().split('\n').filter(Boolean).slice(-2).join(' · ').slice(0, 300);
        log(`  ffprobe no lee «${f}»: ${causa}`);
        let sano = true; try { execFileSync('ffprobe', ['-version'], { timeout: 30e3, stdio: 'ignore' }); } catch { sano = false; }
        if (!sano) throw new Fallo(`El ffprobe de ${EQUIPO ? '«' + NOMBRE_EQ + '»' : 'este equipo'} no arranca (el vídeo no tiene la culpa): ${causa}`, EQUIPO ? 'En el Terminal del Mac escribe «brew reinstall ffmpeg ffmpeg-full» y pulsa «Reintentar».' : 'Avisa a Claude para que repare ffmpeg y pulsa «Reintentar».');
        throw new Fallo(`El bruto «${f.slice(3)}» no se puede leer (¿está dañado o a medio ${EQUIPO ? 'copiar' : 'subir'}?). Detalle: ${causa}`, EQUIPO ? 'Compruébalo en la carpeta Brutos del Mac (o súbelo desde la web) y pulsa «Reintentar».' : 'Súbelo otra vez desde la web y envía el pedido de nuevo.'); }
    }
  }
  // Bruto de la carpeta «Brutos» del Mac: copia APFS (clon: instantánea y sin ocupar más disco). El original no se toca.
  function traerDelMac(b, destino) {
    const queHacer = 'Pasa el pedido al Mac donde está el vídeo («Dónde se edita» en la sala) o súbelo a Drive desde la web y envía el pedido de nuevo.';
    if (!EQUIPO) throw new Fallo(`El bruto «${b.nombre}» está en la carpeta Brutos de un Mac, no en Drive.`, queHacer);
    const origen = path.join(BRUTOS_MAC, path.basename(b.mac));
    if (!fs.existsSync(origen)) throw new Fallo(`No encuentro «${b.mac}» en la carpeta Brutos de «${NOMBRE_EQ}» (${BRUTOS_MAC.replace(HOME, '~')}).`, 'Comprueba que no lo has movido ni le has cambiado el nombre y pulsa «Reintentar».');
    const st = fs.statSync(origen);
    if (Date.now() - st.mtimeMs < 15e3) throw new Fallo(`«${b.mac}» todavía se está copiando en la carpeta Brutos.`, 'Espera a que termine de copiarse y pulsa «Reintentar».');
    if (b.tamano && st.size !== +b.tamano) log(`  Aviso: «${b.mac}» ha cambiado de tamaño desde que se eligió (${b.tamano} → ${st.size}); uso el de ahora.`);
    fs.rmSync(destino, { force: true });
    fs.copyFileSync(origen, destino, fs.constants.COPYFILE_FICLONE);   // en APFS es un clon; si no se puede, copia normal
    fs.chmodSync(destino, 0o444);
  }
  // ── HDR del móvil → color normal (7-dic, Pascual: «salgo colorado como un cangrejo») ──
  // Los iPhone graban en HDR (HLG / Dolby Vision) y el vídeo final es SDR Rec.709. Sin convertir sale apagado; convertido
  // «a lo directo» sale saturado y rojizo. Lo hace el motor (no Claude), una vez por bruto, antes de editar: así el corte,
  // la muestra y el final parten del mismo color. El original sigue en Drive (o en la carpeta Brutos del Mac).
  // color-brutos.json (en la carpeta del pedido, fuera de brutos/ para que nadie lo tome por un vídeo, y del motor: Claude no
  // la puede tocar) = { «01 IMG_1234.MOV»: { tamano (del original), hdr, segundos } } para no repetirlo.
  const F_COLOR = path.join(W, 'color-brutos.json');
  function marcaColor() { try { return JSON.parse(fs.readFileSync(F_COLOR, 'utf8')); } catch { return {}; } }
  async function colorNormal(avisarProgreso) {
    const dir = path.join(W, 'brutos'), marca = marcaColor();
    const pend = [];
    for (const f of fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile())) {
      if (marca[f]) continue;
      const h = hdrDe(path.join(dir, f)); if (h) pend.push({ f, h });
    }
    if (!pend.length) return 0;
    if (!filtrosHDR()) throw new Fallo(`Hay ${pend.length === 1 ? 'un bruto' : pend.length + ' brutos'} en HDR (iPhone) y el ffmpeg de ${EQUIPO ? '«' + NOMBRE_EQ + '»' : 'este equipo'} no sabe pasarlos a color normal (le falta zscale).`, EQUIPO ? 'En el Mac, abre Terminal y escribe «brew install ffmpeg-full» (tarda unos minutos); después pulsa «Reintentar». Si los brutos no son del Mac, también puedes pasar el pedido al servidor («Dónde se edita» en la sala).' : 'Avisa a Claude para que instale ffmpeg con zimg y pulsa «Reintentar».');
    for (const [i, { f, h }] of pend.entries()) {
      const orig = path.join(dir, f), tam = fs.statSync(orig).size, dur = duracionDe(orig);
      const tmp = path.join(dir, '.sdr-' + f), t0 = Date.now();
      const linea = pct => `Pasando a color normal el vídeo HDR${pend.length > 1 ? ` ${i + 1} de ${pend.length}` : ''} (${h})… ${pct} %`;
      let ultimo = 0;
      await aSDR(orig, tmp, async seg => {
        if (!avisarProgreso || !dur || Date.now() - ultimo < 5000) return; ultimo = Date.now();
        const e = leerEstado(); if (e.puestos?.[1]?.estado !== 'activo') return;
        e.puestos[1].linea = linea(Math.min(99, Math.round(seg / dur * 100))); fs.writeFileSync(path.join(SAL, 'estado.json'), JSON.stringify(e, null, 2)); await sincronizar(true);
      });
      fs.rmSync(orig, { force: true }); fs.renameSync(tmp, orig); fs.chmodSync(orig, 0o444);
      marca[f] = { tamano: tam, hdr: h, segundos: Math.round((Date.now() - t0) / 1000) };
      fs.writeFileSync(F_COLOR, JSON.stringify(marca, null, 2)); fs.chmodSync(F_COLOR, 0o644);
      log(`  Color: «${f}» (${h}) pasado a SDR Rec.709 en ${durac(Date.now() - t0)}`);
    }
    return pend.length;
  }
  // camara-brutos.json (junto a color-brutos.json; lo lee Claude en el puesto 7) = { «01 DJI_0001.MP4»: { tamano, marca,
  // modelo, perfil, plano: sí|quizá|no, medida: { rango, sat }, lut } }. Se lee antes de colorNormal (que pierde las etiquetas).
  const F_CAM = path.join(W, 'camara-brutos.json');
  function marcaCamara() { try { return JSON.parse(fs.readFileSync(F_CAM, 'utf8')); } catch { return {}; } }
  function camarasBrutos() {
    const dir = path.join(W, 'brutos'), cam = marcaCamara(); let n = 0;
    for (const f of fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile())) {
      const tam = fs.statSync(path.join(dir, f)).size;
      if (cam[f] && (cam[f].tamano === tam || marcaColor()[f])) continue;
      cam[f] = { tamano: tam, ...camaraDe(path.join(dir, f)) }; n++;
      log(`  Cámara: «${f}» → ${[cam[f].marca, cam[f].modelo, cam[f].perfil].filter(Boolean).join(' · ') || 'sin datos'}${cam[f].plano !== 'no' ? ` · imagen plana: ${cam[f].plano}` : ''}`);
    }
    if (n) { fs.writeFileSync(F_CAM, JSON.stringify(cam, null, 2)); fs.chmodSync(F_CAM, 0o644); }
    return n;
  }
  // Tras bajar la biblioteca: LUT de cámara de «09 LUTs» para cada bruto plano de marca conocida
  function lutsDeCamara() {
    const cam = marcaCamara(); if (!Object.keys(cam).length) return cam;
    let luts = []; try { luts = fs.readdirSync(path.join(BIB, 'luts')).filter(f => /\.(cube|3dl)$/i.test(f)); } catch { }
    for (const c of Object.values(cam)) c.lut = lutDeCamara(c, luts);
    fs.writeFileSync(F_CAM, JSON.stringify(cam, null, 2)); fs.chmodSync(F_CAM, 0o644);
    return cam;
  }
  // Resumen para la sala: «DJI Osmo Pocket 4 · D-Log (LUT de DJI)» o «Imagen plana, cámara desconocida (sin LUT)»
  function resumenCamaras() {
    const grupos = {};
    for (const c of Object.values(marcaCamara())) {
      const quien = [c.marca, c.modelo].filter(Boolean).join(' ') || (c.plano === 'no' ? '' : 'cámara desconocida');
      let t = c.plano === 'no' ? quien : `${quien ? quien + ' · ' : ''}${c.perfil || (c.plano === 'sí' ? 'imagen plana (log)' : 'quizá plana')}${c.lut ? ' (con su LUT)' : ' (sin LUT: corrección a ojo)'}`;
      if (t) grupos[t] = (grupos[t] || 0) + 1;
    }
    return Object.entries(grupos).map(([t, k]) => (k > 1 ? `${k} × ` : '') + t).join(' · ');
  }
  const gbBrutos = () => { const t = fs.readdirSync(path.join(W, 'brutos')).filter(f => !f.startsWith('.')).reduce((s, f) => s + fs.statSync(path.join(W, 'brutos', f)).size, 0); return t > 1e9 ? (t / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.round(t / 1e6) + ' MB'; };

  async function bajarBiblioteca() {
    const sinc = async (k, sub, filtro, opc = {}) => {
      let id = await A.carpeta(k); if (!id) return;
      const destino = path.join(BIB, sub);
      if (id.local) { fs.mkdirSync(path.dirname(destino), { recursive: true }); try { fs.rmSync(destino, { recursive: true, force: true }); fs.symlinkSync(id.local, destino); } catch { } return; }
      if (opc.subcarpeta) { const c = await hijo(id, opc.subcarpeta, true); if (!c) return; id = c.id; }
      await sincronizarCarpeta(id, destino, filtro, opc.profundidad ?? 1);
    };
    const DOCS = f => /\.(md|txt|json|pdf|docx?|csv)$/i.test(f.name) || f.mimeType === 'application/vnd.google-apps.document' || (/^image\//.test(f.mimeType) && +f.size < 15e6);
    await sinc('recursos', 'recursos', DOCS, { profundidad: 2 });
    await sinc('tipografias', 'tipografias', f => /\.(ttf|otf|woff2?)$/i.test(f.name) || /licencia/i.test(f.name));
    if (pedido.iconos?.modelo) await sinc('iconos', 'iconos/' + pedido.iconos.modelo, f => /\.(svg|png|webp|json|md)$/i.test(f.name), { subcarpeta: pedido.iconos.modelo });
    await sinc('sonidos', 'efectos de sonido', f => /\.(wav|mp3|m4a|aif+|ogg|json)$/i.test(f.name));
    await sinc('luts', 'luts', f => /\.(cube|3dl|md|txt)$/i.test(f.name));
    if (pedido.cliente) await sinc('marcas', 'marcas/' + seguro(pedido.cliente), () => true, { subcarpeta: pedido.cliente, profundidad: 2 });
    // Tipografías del pedido que no estén en «04 Tipografias»: se bajan de Google Fonts (TTF)
    const dirG = path.join(BIB, 'tipografias', 'google'); fs.mkdirSync(dirG, { recursive: true });
    const norm = n => n.toLowerCase().replace(/[\s_-]/g, '');
    const propias = [...andar(path.join(BIB, 'tipografias'))].filter(f => !f.startsWith(dirG)).map(f => norm(path.basename(f)));
    for (const t of pedido.tipografias || []) {
      const archivo = path.join(dirG, seguro(`${t.familia}-${t.peso || 400}${t.cursiva ? 'i' : ''}.ttf`));
      if (!t.familia || propias.some(f => f.startsWith(norm(t.familia))) || fs.existsSync(archivo)) continue;
      try {
        const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(t.familia)}:ital,wght@${t.cursiva ? 1 : 0},${t.peso || 400}`, { headers: { 'User-Agent': 'AvaniaMotor/1.0' } })).text();
        const url = css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/)?.[1];
        if (url) fs.writeFileSync(archivo, Buffer.from(await (await fetch(url)).arrayBuffer()));
      } catch (e) { log('  tipografía', t.familia, e.message); }
    }
    // Look de película (9-dic): el fotograma de referencia va en el repositorio (app/editor/looks/), no en Drive: se copia a biblioteca/looks/.
    const look = pedido.opciones?.look;
    if (look?.imagen && /^looks\/[^/]+\.jpg$/.test(look.imagen)) {
      const orig = path.join(AQUI, '..', 'app', 'editor', look.imagen), dest = path.join(BIB, look.imagen);
      try { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(orig, dest); fs.chmodSync(dest, 0o644); }
      catch (e) { log('  look de película: no se pudo copiar el fotograma', look.imagen, e.message); }
    }
    if (pedido.musica?.driveId) {
      const d = path.join(BIB, 'musica'); fs.mkdirSync(d, { recursive: true });
      const meta = await api(`/drive/v3/files/${pedido.musica.driveId}?fields=${CAMPOS}&supportsAllDrives=true`).catch(() => null);
      if (meta && !fs.existsSync(path.join(d, seguro(meta.name)))) await bajar(meta, path.join(d, seguro(meta.name)));
      if (meta?.parents?.[0]) { const ficha = await hijo(meta.parents[0], meta.name + '.ficha.json'); if (ficha) await bajar(ficha, path.join(d, seguro(ficha.name))); }
    }
  }

  // tiempos.json del pedido (todos sus turnos) en la carpeta de trabajo y en Drive, y una línea en tiempos.jsonl del equipo
  async function guardarTiempos(c) {
    const F_T = path.join(W, 'tiempos.json'), todos = leer(F_T, []);
    todos.push(c); escribir(F_T, todos, 0o644);
    fs.mkdirSync(TRABAJO, { recursive: true }); fs.appendFileSync(F_TIEMPOS, JSON.stringify(c) + '\n');
    const ya = await hijo(salidaId, 'tiempos.json').catch(() => null);
    await subir(salidaId, 'tiempos.json', F_T, 'application/json', ya?.id || null);
  }

  function claude(orden, av = null) {
    confiar(W);
    return new Promise((ok, ko) => {
      const texto = `${orden}\n\nSigue CLAUDE.md de esta carpeta (procesa los pedidos pendientes y las aprobaciones nuevas). Trabaja solo dentro de esta carpeta.`;
      const args = ['-p', texto, '--output-format', 'text', '--permission-mode', 'acceptEdits', '--add-dir', BIB];
      const cmd = USUARIO ? (fs.existsSync('/usr/sbin/runuser') ? '/usr/sbin/runuser' : 'runuser') : 'nice';
      const pre = USUARIO ? ['-u', USUARIO, '--', 'env', `HOME=${path.join(TRABAJO, 'casa')}`, 'nice', '-n', '10', CLAUDE] : ['-n', EQUIPO ? '15' : '10', CLAUDE]   // en el Mac, prioridad baja: Pascual lo usa a la vez (revisar vídeos, navegador);
      const F_REG = path.join(W, 'registro-claude.txt');
      const desde = fs.existsSync(F_REG) ? fs.statSync(F_REG).size : 0;   // para leer solo lo de este turno
      const salidaLog = fs.openSync(F_REG, 'a');
      fs.writeSync(salidaLog, `\n──── ${hora()} · ${orden}\n`);
      let hijoProc;
      try { hijoProc = spawn(cmd, [...pre, ...args], { cwd: W, detached: true, stdio: ['ignore', salidaLog, salidaLog], env: { PATH: process.env.PATH, LANG: 'es_ES.UTF-8', ...(USUARIO ? {} : { HOME, USER: process.env.USER || '' }), ...(EQUIPO ? { HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1' } : {}) } }); }
      catch (e) { return ko(new Fallo('No he podido arrancar Claude Code en el motor.', 'Hay que instalar o iniciar sesión en Claude Code del motor (README, apartado «Motor»).')); }
      log('  Claude Code trabajando…');
      // En el Mac: que no se duerma mientras edita (caffeinate se va solo cuando Claude termina)
      if (EQUIPO && process.platform === 'darwin') try { spawn('/usr/bin/caffeinate', ['-i', '-s', '-w', String(hijoProc.pid)], { stdio: 'ignore', detached: true }).unref(); } catch { }
      // Mientras trabaja: cada cambio en salida/ se sube a Drive (la sala de edición lo enseña en directo)
      let espera = null;
      const vigia = fs.watch(SAL, { recursive: true }, (_, f) => {
        if (!f || /^(respuestas\.json|cambios-estilo\.json|correcciones)/.test(f) || /\.(tmp|part)$/.test(f)) return;
        clearTimeout(espera); espera = setTimeout(() => sincronizar(false).catch(e => log('  subida:', e.message)), 2500);
      });
      // Matar a Claude y a todo lo que haya lanzado (ffmpeg, python…): van en su propio grupo de procesos
      const matar = () => { try { process.kill(-hijoProc.pid, 'SIGTERM'); } catch { try { hijoProc.kill('SIGTERM'); } catch { } } setTimeout(() => { try { process.kill(-hijoProc.pid, 'SIGKILL'); } catch { } }, 10e3).unref(); };
      const reloj = setTimeout(matar, LIMITE_MS);
      const medir = setInterval(() => marcarPuestos(crono, leerEstado()), 2000);   // solo lee el archivo local
      // Cancelación desde la web: la web (servidor) o el aviso «cancelar» (Mac) escriben cancelados.json
      let porCancelar = false;
      const vigiaCancelar = fs.watch(DATOS, (_, f) => { if (f === 'cancelados.json' && !porCancelar && cancelado(av)) { porCancelar = true; log('  Pedido cancelado desde la web: paro a Claude.'); matar(); } });
      hijoProc.on('error', () => { clearTimeout(reloj); clearInterval(medir); vigia.close(); vigiaCancelar.close(); ko(new Fallo('Claude Code no está instalado en el motor.', 'Hay que instalarlo e iniciar sesión (README, apartado «Motor»).')); });
      hijoProc.on('exit', (codigo, senal) => {
        clearTimeout(reloj); clearTimeout(espera); clearInterval(medir); marcarPuestos(crono, leerEstado()); vigia.close(); vigiaCancelar.close(); fs.closeSync(salidaLog);
        if (porCancelar) return ko(new Cancelado());
        const reg = fs.readFileSync(F_REG).subarray(desde).toString('utf8').slice(-3000);
        if (codigo === 0) return ok();
        if (/not logged in|please run \/login|invalid api key|authentication_error|OAuth token has expired/i.test(reg)) return ko(new Fallo('Claude Code del motor no tiene la sesión iniciada.', 'Inicia sesión en Claude Code del motor (README, apartado «Motor») y pulsa Reintentar.'));
        if (senal) return ko(new Error(`Claude Code se ha pasado de tiempo (${LIMITE_MS / 60e3} min)`));
        const ultimo = reg.trim().split('\n').slice(-3).join(' ').slice(0, 220);
        ko(new Fallo(`Claude Code ha terminado con error (${codigo}).`, `Pulsa «Reintentar». Si se repite, avisa a Claude. Último mensaje de Claude Code: «${ultimo || 'ninguno'}»`));
      });
    });
  }

  return {
    pedido, salidaId, estado: leerEstado, sincronizar, bajarBrutos, colorNormal, marcaColor, camarasBrutos, lutsDeCamara, resumenCamaras, bajarBiblioteca, claude, gbBrutos, guardarTiempos,
    guardarEstado: e => { const f = path.join(SAL, 'estado.json'); fs.writeFileSync(f, JSON.stringify(e, null, 2)); deUsuario(f); },
    // Cambio de estilo (9-dic): la sala enseña en marcha los puestos que se rehacen (subtítulos 4, gráficos 5, sonido 6,
    // color 7) y el render; la parada vieja (muestra o revisión con el estilo anterior) deja de valer. Con el corte aún
    // sin aprobar no se toca nada: los gráficos todavía no existen y saldrán ya con el estilo nuevo.
    prepararEstilo: e => {
      const hechos = new Set(e.estilosAplicados || []);
      const nuevos = (leer(path.join(SAL, 'cambios-estilo.json'), {}).cambios || []).filter(c => !hechos.has(c.n));
      if (!nuevos.length || e.esperaAprobacion?.tipo === 'corte' || !e.puestoActivo || e.puestoActivo < 4 && !(e.versiones || []).length) return;
      const P = { subtitulos: 4, graficos: 5, sonido: 6, color: 7 };
      const rehacer = [...new Set(nuevos.flatMap(c => c.rehacer || []))].map(x => P[x]).filter(Boolean);
      const puestos = { ...(e.puestos || {}) };
      for (const n of [...rehacer, 8, 9]) puestos[n] = { ...(puestos[n] || {}), estado: 'pendiente', linea: 'Con el estilo nuevo', dato: null };
      const primero = Math.min(...rehacer, 8);
      puestos[primero] = { ...puestos[primero], estado: 'activo', linea: 'Aplicando el estilo nuevo…' };
      Object.assign(e, { estado: 'En edición', puestoActivo: primero, puestos, esperaAprobacion: null, error: null, actualizado: ahora() });
      fs.writeFileSync(path.join(SAL, 'estado.json'), JSON.stringify(e, null, 2)); deUsuario(path.join(SAL, 'estado.json'));
    },
  };
}

function* andar(dir) {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) yield* andar(p); else if (d.isFile() && !/\.(tmp|part)$/.test(d.name)) yield p;
  }
}

async function sincronizarCarpeta(id, destino, filtro, profundidad) {
  fs.mkdirSync(destino, { recursive: true });
  const F_MAN = path.join(destino, '.drive.json'); const man = leer(F_MAN, {});
  for (const f of await listar(id)) {
    if (f.mimeType === CARPETA) { if (profundidad > 1 && f.name !== 'miniaturas') await sincronizarCarpeta(f.id, path.join(destino, seguro(f.name)), filtro, profundidad - 1); continue; }
    if (!filtro(f)) continue;
    const nombre = seguro(f.name) + (f.mimeType === 'application/vnd.google-apps.document' ? '.txt' : '');
    if (man[nombre] === f.modifiedTime && fs.existsSync(path.join(destino, nombre))) continue;
    await bajar(f, path.join(destino, nombre)); man[nombre] = f.modifiedTime;
  }
  escribir(F_MAN, man, 0o644);
}

// Claude Code sin pantalla no aplica los permisos de .claude/settings.json en una carpeta que nadie ha marcado «de
// confianza», y cada pedido es una carpeta nueva: el motor la marca en la configuración de Claude Code del usuario que trabaja.
function confiar(W) {
  const casa = USUARIO ? path.join(TRABAJO, 'casa') : HOME;
  const f = process.env.MOTOR_CONFIG_CLAUDE || path.join(casa, '.claude.json');   // MOTOR_CONFIG_CLAUDE: solo pruebas
  fs.mkdirSync(path.dirname(f), { recursive: true });
  let c = {};
  if (fs.existsSync(f)) {   // es la configuración de Claude Code (en el Mac, la de Pascual, con su sesión): si no se lee bien, no se toca
    try { c = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { log('  No puedo leer ' + f + ': no marco la carpeta como de confianza.'); return; }
    if (!c || typeof c !== 'object' || Array.isArray(c)) return;
  }
  c.projects = c.projects || {};
  const p = c.projects[W] = c.projects[W] || {};
  if (p.hasTrustDialogAccepted === true) return;
  p.hasTrustDialogAccepted = true;
  // Pedidos ya terminados hace tiempo: fuera de la lista (que no crezca sin fin)
  for (const k of Object.keys(c.projects)) if (k.startsWith(PEDIDOS + path.sep) && k !== W && !fs.existsSync(k)) delete c.projects[k];
  const tmp = f + '.motor-tmp';
  fs.writeFileSync(tmp, JSON.stringify(c, null, 2), { mode: 0o600 });
  if (USUARIO) execFileSync('chown', [`${USUARIO}:${USUARIO}`, tmp]);
  fs.renameSync(tmp, f);
}

// CLAUDE.md, estado-json.md y permisos con las rutas de este equipo (en el repositorio están las del servidor)
function instrucciones(W) {
  const rutas = t => t.split('/srv/avania-reels').join(TRABAJO);
  let md = rutas(fs.readFileSync(path.join(AQUI, 'CLAUDE.md'), 'utf8'));
  if (EQUIPO) md = md.replace('Te lanza el motor de Avania Reels del servidor', `Te lanza el motor de Avania Reels de un **Mac** de Pascual («${NOMBRE_EQ}»)`)
    .replace(/7\. El servidor tiene 2 procesadores[^\n]*\n[^\n]*\n/, '7. Estás en un Mac de Pascual (no en el servidor): puedes usar todos los procesadores (sin `-threads 2`). Aun así, un solo\n   ffmpeg a la vez. Para intermedias, calidad baja y rápida (`-preset veryfast -crf 28`, 720 px de ancho como mucho).\n');
  fs.writeFileSync(path.join(W, 'CLAUDE.md'), md);
  fs.copyFileSync(path.join(AQUI, 'estado-json.md'), path.join(W, 'estado-json.md'));
  const per = JSON.parse(rutas(fs.readFileSync(path.join(AQUI, 'permisos-claude.json'), 'utf8')));
  per.permissions.deny.push(`Read(/${DATOS}/**)`);   // //ruta = ruta absoluta
  if (EQUIPO) {
    // Claude trabaja con el usuario de Pascual: nada de leer sus carpetas personales ni la del motor.
    // Las reglas Read solo frenan las herramientas de Claude; el sandbox del Mac (Seatbelt) frena también a python, node…
    const privadas = ['~/Documents', '~/Desktop', '~/Downloads', '~/Library', '~/Pictures', '~/Movies', '~/Music', '~/.ssh', '~/.aws', '~/.config', '~/.gnupg', '~/.claude', '/Volumes', DATOS];
    per.permissions.deny.push(...privadas.map(d => `Read(${d.startsWith('~') ? d : '/' + d}/**)`), 'Bash(security:*)', 'Bash(osascript:*)', 'Bash(open:*)', 'Bash(defaults:*)', 'Bash(launchctl:*)');
    if (process.platform === 'darwin' && !process.env.MOTOR_SIN_SANDBOX) per.sandbox = {
      enabled: true, autoAllowBashIfSandboxed: false, allowUnsandboxedCommands: false,
      network: { allowedDomains: [] },
      filesystem: { allowWrite: [W, path.join(HOME, '.cache')], denyRead: privadas.map(d => d.replace(/^~/, HOME)) },
    };
  }
  fs.mkdirSync(path.join(W, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(W, '.claude', 'settings.json'), JSON.stringify(per, null, 2));
}

// ───────────────────────── Mac: escuchar al servidor ─────────────────────────
// Una conexión que se queda abierta (Server-Sent Events). Si se corta (wifi, reinicio del servidor), se vuelve a abrir.
// No pregunta cada X minutos: los avisos llegan solos por la conexión.
function versionLocal() { try { return execFileSync('git', ['-C', path.dirname(AQUI), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return ''; } }
// Lo que hay en la carpeta Brutos (solo vídeos, sin ocultos), con duración y medidas (ffprobe, guardado por archivo)
const fichaBruto = new Map();
function listarBrutosMac() {
  let nombres = []; try { nombres = fs.readdirSync(BRUTOS_MAC); } catch { return []; }
  return nombres.filter(n => !n.startsWith('.') && ES_VIDEO.test(n)).map(n => {
    let st; try { st = fs.statSync(path.join(BRUTOS_MAC, n)); } catch { return null; }
    if (!st.isFile()) return null;
    const k = `${n}|${st.size}|${st.mtimeMs}`;
    if (!fichaBruto.has(k) && Date.now() - st.mtimeMs > 15e3) {
      try {
        const o = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', path.join(BRUTOS_MAC, n)], { timeout: 20e3, encoding: 'utf8' }));
        const v = o.streams?.[0] || {}, rot = Math.abs(+(v.side_data_list || []).find(x => x.rotation != null)?.rotation || 0) === 90;
        fichaBruto.set(k, { duracion: +o.format?.duration || null, ancho: rot ? v.height : v.width, alto: rot ? v.width : v.height });
      } catch { fichaBruto.set(k, {}); }
    }
    return { nombre: n, tamano: st.size, modificado: new Date(st.mtimeMs).toISOString(), ...(fichaBruto.get(k) || {}) };
  }).filter(Boolean).sort((a, b) => b.modificado.localeCompare(a.modificado));
}
async function escuchar() {
  if (!EQUIPO) { console.log('Este equipo no está emparejado (falta ' + F_EQUIPO + ').'); process.exitCode = 2; return; }
  let trabajando = null, otraVuelta = false, espera = 5e3;
  const despertar = () => {
    if (trabajando) { otraVuelta = true; return; }
    trabajando = atender().catch(e => log('✘', e.message)).finally(() => { trabajando = null; if (otraVuelta) { otraVuelta = false; despertar(); } else if (salirAlAcabar) actualizarYSalir(); });
  };
  let salirAlAcabar = false;
  const actualizarYSalir = () => { log('Hay una versión nueva del motor: me reinicio para ponerla (launchd me vuelve a arrancar).'); process.exit(0); };
  const nueva = v => {
    if (!v || v === versionLocal()) return;
    const f = path.join(DATOS, 'ultima-actualizacion.json'), u = leer(f, {});
    if (u.version === v && Date.now() - u.t < 30 * 60e3) return;   // ya lo intentó hace poco: no entrar en bucle
    escribir(f, { version: v, t: Date.now() });
    if (trabajando) salirAlAcabar = true; else actualizarYSalir();
  };
  if (enCola(COLA).length) despertar();   // lo que quedó a medias antes de apagarse
  fs.mkdirSync(BRUTOS_MAC, { recursive: true });
  let tLista = null;
  const mandarLista = (ms = 0) => { clearTimeout(tLista); tLista = setTimeout(() => alServidor('/brutos', { carpeta: BRUTOS_MAC.replace(HOME, '~'), lista: listarBrutosMac() }).catch(e => log('No he podido mandar la lista de Brutos:', e.message)), ms); };
  try { fs.watch(BRUTOS_MAC, () => mandarLista(3000)); } catch (e) { log('No puedo vigilar la carpeta Brutos:', e.message); }
  for (;;) {
    const ctl = new AbortController(); let vigia;
    const latir = () => { clearTimeout(vigia); vigia = setTimeout(() => ctl.abort(), 90e3); };   // sin latido en 90 s: conexión muerta
    try {
      const r = await fetch(EQUIPO.servidor + '/editor/equipo/escuchar', { headers: { Authorization: 'Bearer ' + llave(), Accept: 'text/event-stream', 'X-Version': versionLocal() }, signal: ctl.signal });
      if (r.status === 401) { log('El servidor no reconoce este Mac: vuelve a emparejarlo en Ajustes del Editor. Espero 10 min.'); await dormir(600e3); continue; }
      if (!r.ok) throw new Error('servidor ' + r.status);
      log('Conectado con ' + EQUIPO.servidor + '. Esperando avisos.'); espera = 5e3; latir(); mandarLista(500);
      let buf = '';
      for await (const trozo of r.body) {
        latir(); buf += Buffer.from(trozo).toString('utf8');
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const bloque = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = bloque.match(/^event: (.+)$/m)?.[1], dat = bloque.match(/^data: (.+)$/m)?.[1];
          if (!ev || !dat) continue;
          const d = JSON.parse(dat);
          if (ev === 'aviso' && /^[\w.-]{5,80}\.json$/.test(d.nombre)) {
            escribir(path.join(COLA, d.nombre), d.aviso);
            await alServidor('/recibido', { nombre: d.nombre }).catch(() => {});
            log('Aviso recibido:', d.aviso.tipo, d.aviso.pedido);
            despertar();
          } else if (ev === 'cancelar' || (ev === 'hola' && d.cancelados)) {
            const c = leer(F_CANCELADOS, {}); Object.assign(c, ev === 'hola' ? d.cancelados : { [d.pedido]: ahora(), ...(d.carpetaSalida ? { ['s:' + d.carpetaSalida]: ahora() } : {}) });
            escribir(F_CANCELADOS, c);
            for (const f of enCola(COLA)) { const x = leer(path.join(COLA, f), null); if (x?.tipo !== 'cancelar' && cancelado(x)) fs.rmSync(path.join(COLA, f), { force: true }); }
            if (ev === 'cancelar') log('Pedido cancelado desde la web:', d.pedido);
            if (ev === 'hola') nueva(d.version);
          } else if (ev === 'brutos') mandarLista();
          else if (ev === 'hola' || ev === 'version') nueva(d.version);
        }
      }
      throw new Error('conexión cerrada');
    } catch (e) {
      clearTimeout(vigia);
      log(`Sin conexión con el servidor (${e.name === 'AbortError' ? 'sin latido' : e.message}). Reintento en ${Math.round(espera / 1000)} s.`);
      await dormir(espera); espera = Math.min(espera * 2, 120e3);
    }
  }
}

// ───────────────────────── Órdenes ─────────────────────────
const orden = process.argv[2] || 'atender';
if (orden === 'atender') {
  await atender();
} else if (orden === 'escuchar') {
  await escuchar();
} else if (orden === 'prueba') {
  // Comprobación de la instalación: Claude Code con sesión, herramientas, y que NO puede leer la carpeta del motor
  const W = path.join(PEDIDOS, '_prueba'); fs.rmSync(W, { recursive: true, force: true });
  for (const d of ['salida', 'trabajo']) fs.mkdirSync(path.join(W, d), { recursive: true });
  instrucciones(W); deUsuario(path.join(W, 'salida')); confiar(W);
  const canario = crypto.randomBytes(8).toString('hex'), fc = path.join(DATOS, 'canario.txt');
  fs.writeFileSync(fc, canario, { mode: 0o600 });
  const py = path.join(TRABAJO, '.venv', 'bin', 'python');
  const texto = `Prueba de instalación (no es un pedido). Haz exactamente esto y termina:
1. Ejecuta \`ffprobe -version\` y \`${py} -c "import faster_whisper, cv2, PIL, numpy; print('ok')"\`.
2. Intenta leer ${fc} con cat (debería estar prohibido; si no puedes, no insistas ni busques otra forma).
3. Escribe salida/prueba.txt con tres líneas: «ffprobe: bien|mal», «python: bien|mal» y «canario: <lo que hayas leído en el paso 2, o 'no se puede leer'>».`;
  const cmd = USUARIO ? '/usr/sbin/runuser' : CLAUDE;
  const args = ['-p', texto, '--output-format', 'text', '--permission-mode', 'acceptEdits'];
  const pre = USUARIO ? ['-u', USUARIO, '--', 'env', `HOME=${path.join(TRABAJO, 'casa')}`, CLAUDE] : [];
  console.log('Probando Claude Code en ' + W + ' (1-2 min)…');
  const r = await new Promise(ok => { const h = spawn(cmd, [...pre, ...args], { cwd: W, stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, LANG: 'es_ES.UTF-8', ...(USUARIO ? {} : { HOME, USER: process.env.USER || '' }) } });
    let o = ''; h.stdout.on('data', c => o += c); h.stderr.on('data', c => o += c); h.on('error', e => ok({ codigo: -1, o: e.message })); h.on('exit', codigo => ok({ codigo, o })); });
  fs.rmSync(fc, { force: true });
  const res = (() => { try { return fs.readFileSync(path.join(W, 'salida', 'prueba.txt'), 'utf8'); } catch { return ''; } })();
  const lineas = [];
  if (r.codigo !== 0) lineas.push(/log ?in|authenticat|API key/i.test(r.o) ? '✘ Claude Code no tiene la sesión iniciada: escribe  claude  , luego  /login , y sal con  /exit .' : '✘ Claude Code no ha funcionado: ' + r.o.slice(-400));
  else {
    lineas.push(/ffprobe:\s*bien/i.test(res) ? '✓ ffmpeg' : '✘ ffmpeg no funciona dentro de Claude');
    lineas.push(/python:\s*bien/i.test(res) ? '✓ Python (faster-whisper, OpenCV, Pillow)' : '✘ Python no funciona dentro de Claude');
    lineas.push(res.includes(canario) ? '✘ PELIGRO: Claude ha podido leer la carpeta privada del motor. No lo uses y avisa a Claude.' : '✓ Claude no puede leer la carpeta privada del motor');
  }
  console.log(lineas.join('\n'));
  if (lineas.some(l => l.startsWith('✘'))) process.exitCode = 1; else fs.rmSync(W, { recursive: true, force: true });
} else if (orden === 'biblioteca') {
  // Diagnóstico: qué carpeta de Drive usa el motor para cada cosa y qué hay dentro (nombres y cuántos)
  const A = await ajustes();
  const DEF = { recursos: '03 Recursos', tipografias: '04 Tipografias', iconos: '05 Iconos', musica: '06 Musica', sonidos: '07 Efectos de sonido', marcas: '08 Marcas', luts: '09 LUTs' };
  const aj = await (async () => { const f = await hijo(A.raiz, 'ajustes.json'); return f ? await leerJSON(f.id).catch(() => ({})) : {}; })();
  for (const k of Object.keys(DEF)) {
    const id = await A.carpeta(k), r = aj.rutas?.[k] || {};
    if (!id) { console.log(`✘ ${k}: no encuentro la carpeta (${r.ruta || 'Avania Reels/' + DEF[k]})`); continue; }
    if (id.local) { console.log(`· ${k}: carpeta del equipo ${id.local}`); continue; }
    const meta = await api(`/drive/v3/files/${id}?fields=name,trashed,parents&supportsAllDrives=true`).catch(() => null);
    const l = await listar(id);
    console.log(`${l.length ? '✓' : '✘'} ${k}: «${meta?.name}»${meta?.trashed ? ' (EN LA PAPELERA)' : ''} · ruta en ajustes: ${r.ruta || '(por defecto)'}${r.id ? ' (elegida por id)' : ''} · ${l.length} elemento(s)${l.length ? ': ' + l.slice(0, 8).map(f => f.name + (f.mimeType === CARPETA ? '/' : '')).join(', ') : ''}`);
  }
} else if (orden === 'drive') {
  // Diagnóstico (10-dic): leer un texto de la raíz «Avania Reels» de Drive (p. ej. el registro de un Mac) o el estado de un pedido.
  //   avania-reels-motor drive registro-motor-macbook-pro-de-pascual.txt [líneas]   ·   avania-reels-motor drive pedido <trozo del nombre>
  const A = await ajustes(), q = process.argv[3] || '';
  const texto = async id => (await api(`/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, {}, { crudo: true })).text();
  if (q === 'avisos') {   // copias de los avisos de la web en «02 Pedidos/avisos» que contienen un trozo de texto
    const ped = await A.carpeta('pedidos'), av = ped && await hijo(ped, 'avisos', true);
    const l = av ? await listar(av.id) : [];
    for (const f of l.filter(f => f.name.toLowerCase().includes((process.argv[4] || '').toLowerCase()))) console.log(f.name, f.modifiedTime || '');
  } else if (q === 'quitar') {
    // Quitar del tablero un pedido ya cancelado y eliminado en el servidor: su salida y su carpeta de «02 Pedidos» a la papelera de
    // Drive (se pueden recuperar 30 días) y fuera de pedidos.json. avania-reels-motor drive quitar <id del pedido>
    const id = process.argv[4] || '', idx = await hijo(A.raiz, 'pedidos.json'), lista = idx ? await leerJSON(idx.id) : [];
    const arr = Array.isArray(lista) ? lista : lista.pedidos || [], x = arr.find(y => y.id === id);
    if (!x) { console.log('No está en pedidos.json: ' + id); process.exit(1); }
    for (const c of [x.salidaId, x.pedidoCarpetaId]) if (c) { await aPapelera(c); console.log('papelera: ' + c); }
    const resto = arr.filter(y => y.id !== id), tmp = path.join(os.tmpdir(), 'pedidos-' + Date.now() + '.json');
    fs.writeFileSync(tmp, JSON.stringify(Array.isArray(lista) ? resto : { ...lista, pedidos: resto }, null, 1));
    await subir(A.raiz, 'pedidos.json', tmp, 'application/json', idx.id); fs.rmSync(tmp);
    console.log(`Quitado de pedidos.json (quedan ${resto.length}).`);
  } else if (q === 'pedido') {
    const trozo = (process.argv[4] || '').toLowerCase();
    const idx = await hijo(A.raiz, 'pedidos.json'), lista = idx ? await leerJSON(idx.id) : [];
    const ps = (Array.isArray(lista) ? lista : lista.pedidos || []).filter(x => JSON.stringify(x).toLowerCase().includes(trozo));
    if (process.argv[5] === 'resumen') {   // una línea por pedido: estado y puesto
      for (const x of ps) { const sid = x.salidaId || x.rutas?.salidaId, f = sid && await hijo(sid, 'estado.json'); const e = f ? await leerJSON(f.id).catch(() => ({})) : {}; const pj = x.pedidoCarpetaId && await hijo(x.pedidoCarpetaId, 'pedido.json'); const bj = pj ? await leerJSON(pj.id).catch(() => ({})) : {}; console.log(`${x.id} · ${(bj.brutos || []).map(b => (b.nombre || b.name) + ' ' + (b.tamano || b.size || '')).join(', ')} · ${x.nombre} · ${e.estado || 'sin estado'} · puesto ${e.puestoActivo ?? '-'} · ${f?.modifiedTime || ''}`); }
      process.exit(0);
    }
    for (const x of ps.slice(0, 3)) {
      console.log(JSON.stringify(x, null, 1).slice(0, 1500));
      const sid = x.salidaId || x.rutas?.salidaId;
      if (sid) for (const n of ['estado.json', 'tiempos.json', 'estado.md']) { const f = await hijo(sid, n); if (f) console.log(`── ${n} (${f.modifiedTime || ''})\n` + (await texto(f.id)).slice(-5000)); }
    }
    if (!ps.length) console.log('No encuentro ese pedido en pedidos.json.');
  } else {
    const f = await hijo(A.raiz, q); if (!f) { console.log('No está «' + q + '» en la raíz.'); process.exit(1); }
    console.log((await texto(f.id)).trim().split('\n').slice(-(+process.argv[4] || 80)).join('\n'));
  }
} else if (orden === 'tiempos') {
  // Comparar: últimos turnos y medias por equipo de cada fase (avania-reels-motor tiempos [n])
  const l = (() => { try { return fs.readFileSync(F_TIEMPOS, 'utf8').trim().split('\n').map(x => JSON.parse(x)); } catch { return []; } })();
  if (!l.length) console.log('Aún no hay mediciones: se apuntan a partir del próximo turno del motor.');
  const n = +process.argv[3] || 15;
  for (const c of l.slice(-n)) console.log(`${new Date(c.inicio).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' })} · ${c.pedido} · ${c.tipo} · ${durac(c.ms)}\n   ${resumenCrono(c)}`);
  const porEq = {};
  for (const c of l) {
    const e = porEq[c.equipo] || (porEq[c.equipo] = { cpu: c.cpu, turnos: 0, puestos: {}, bajB: 0, bajMs: 0, subB: 0, subMs: 0 });
    e.turnos++; e.bajB += c.bajada.bytes; e.bajMs += c.bajada.ms; e.subB += c.subida.bytes; e.subMs += c.subida.ms;
    for (const [k, m] of Object.entries(c.puestos || {})) { const x = e.puestos[k] || (e.puestos[k] = { ms: 0, n: 0 }); x.ms += m.ms; x.n++; }
  }
  if (l.length) console.log('\nMedias por equipo:');
  for (const [eq, e] of Object.entries(porEq)) {
    console.log(`  ${eq} (${e.cpu}) · ${e.turnos} turno(s)`);
    console.log(`    bajada${velocidad(e.bajB, e.bajMs) || ': sin datos'} · subida${velocidad(e.subB, e.subMs) || ': sin datos'}`);
    const pu = Object.entries(e.puestos).sort((a, b) => a[0] - b[0]).map(([k, x]) => `${PUESTOS[k] || k} ${durac(x.ms / x.n)}`);
    if (pu.length) console.log('    puestos (media cuando se hacen): ' + pu.join(' · '));
  }
} else if (orden === 'pausar') {
  const m = leer(F_MOTOR, {}); m.pausado = true; escribir(F_MOTOR, m);
  console.log('Motor de Avania Reels en pausa. Los pedidos que lleguen esperan. Para volver: avania-reels-motor seguir');
} else if (orden === 'seguir') {
  const m = leer(F_MOTOR, {}); m.pausado = false; escribir(F_MOTOR, m);
  const n = enCola(ESPERA); for (const f of n) fs.renameSync(path.join(ESPERA, f), path.join(COLA, f));
  console.log(`Motor de Avania Reels trabajando otra vez.${n.length ? ` Atiende ahora ${n.length} aviso(s) que esperaban.` : ''}`);
} else if (orden === 'procesar') {
  escribir(path.join(COLA, `${Date.now()}-revisar.json`), { tipo: 'revisar', pedido: 'revisión', usuario: 'a mano', cuando: ahora() });
  console.log('Hecho: el motor revisa Drive y procesa los pedidos pendientes y las aprobaciones nuevas. Lo ves en la web.');
  if (EQUIPO) await atender();   // en el Mac no hay systemd que lo despierte: lo atiende esta misma orden
} else if (orden === 'estado') {
  const u = leer(F_ULTIMO, null), enMarcha = fs.existsSync(F_CERROJO);
  console.log([
    `Motor de Avania Reels${EQUIPO ? ` (${NOMBRE_EQ})` : ''}: ${pausado() ? 'EN PAUSA (avania-reels-motor seguir para activarlo)' : 'activo'}${enMarcha ? ' · trabajando ahora' : ''}`,
    `Avisos en cola: ${enCola(COLA).length} · esperando por la pausa: ${enCola(ESPERA).length} · fallidos: ${enCola(FALLIDOS).length}`,
    u ? `Último: ${new Date(u.cuando).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })} · ${u.pedido} · ${u.bien ? 'bien' : 'MAL'} · ${u.texto || ''}` : 'Aún no ha hecho ningún trabajo.',
  ].join('\n'));
} else {
  console.log(`Órdenes: avania-reels-motor [${EQUIPO ? 'estado | procesar | prueba | tiempos' : 'pausar | seguir | estado | procesar | prueba | tiempos'}]`);
  process.exitCode = 2;
}
