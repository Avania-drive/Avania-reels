// Utilidades comunes: tiempos, huella del archivo, descargas y ZIP sin dependencias.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// mm:ss.d (minutos, segundos y décimas)
export function fmt(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const tn = Math.round(t * 10);
  const m = Math.floor(tn / 600), s = Math.floor((tn % 600) / 10), d = tn % 10;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

// mm:ss
export function fmtDur(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const s = Math.round(t);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Acepta 12.4 · 0:12.4 · 00:12,4 · 1:02:03.5
export function parseT(str) {
  if (str == null) return null;
  const s = String(str).trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d+(:\d+){0,2}(\.\d+)?$/.test(s)) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + parseFloat(p), 0);
}

export function fechaLarga(d = new Date()) {
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function fmtBytes(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' GB';
  if (n >= 1e6) return Math.round(n / 1e6) + ' MB';
  return Math.round(n / 1e3) + ' KB';
}

// Huella del vídeo: tamaño + primer y último mega. No lee el archivo entero.
export async function huella(file) {
  const MB = 1024 * 1024;
  const a = await file.slice(0, MB).arrayBuffer();
  const b = await file.slice(Math.max(0, file.size - MB)).arrayBuffer();
  const tam = new TextEncoder().encode(String(file.size));
  const all = new Uint8Array(tam.length + a.byteLength + b.byteLength);
  all.set(tam, 0); all.set(new Uint8Array(a), tam.length); all.set(new Uint8Array(b), tam.length + a.byteLength);
  const h = await crypto.subtle.digest('SHA-256', all);
  return 'v_' + [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}

export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function nombreArchivo(s) {
  return String(s).replace(/[\/\\:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
}

// ---- ZIP (sin compresión: las JPG ya van comprimidas) ----
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export async function zip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let off = 0;
  const now = new Date();
  const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const name = enc.encode(f.name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosT, true); lh.setUint16(12, dosD, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosT, true); ch.setUint16(14, dosD, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    central.push(ch.buffer, name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + (p.byteLength ?? p.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

// Aviso en el centro de la pantalla mientras se guarda algo (7-dic, Pascual: «Guardando en la carpeta»).
// cartel(titulo, detalle) → { detalle(txt), listo(txt), cerrar() }. No bloquea la página.
export function cartel(titulo, detalle = '') {
  const el = document.createElement('div');
  el.className = 'cartel'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="cartel-caja"><i class="sg-i va"></i><b></b><small></small></div>';
  const [, b, s] = el.firstChild.children;
  b.textContent = titulo; s.textContent = detalle;
  document.body.append(el); requestAnimationFrame(() => el.classList.add('show'));
  const cerrar = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); };
  return {
    detalle: t => { s.textContent = t; },
    listo: (t, ms = 1400) => { el.firstChild.firstChild.className = 'sg-i ok'; el.firstChild.firstChild.textContent = '✓'; b.textContent = t; s.textContent = ''; setTimeout(cerrar, ms); },
    cerrar,
  };
}

let toastT;
export function aviso(msg, tipo = '', ms = 3200) {
  const el = $('#toast');
  el.textContent = msg; el.className = 'show ' + tipo;
  clearTimeout(toastT); toastT = setTimeout(() => (el.className = ''), ms);
}
