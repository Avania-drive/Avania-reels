// Datos de un bruto leídos en el navegador: miniatura, duración, resolución, orientación y color (HDR / Dolby Vision / D-Log).
// Solo lee los primeros y los últimos 8 MB del archivo (donde está el índice del MP4/MOV), nunca el archivo entero.
const MB8 = 8 * 1024 * 1024;

export async function analizar(file) {
  const out = { nombre: file.name, tamano: file.size, tipo: file.type, duracion: null, ancho: null, alto: null, orientacion: null, color: null, miniatura: null, vistaPrevia: false };
  const [vid, col] = await Promise.all([leerVideo(file).catch(() => null), leerColor(file).catch(() => null)]);
  if (vid) Object.assign(out, vid);
  if (col) out.color = col;
  if (out.ancho && out.alto) out.orientacion = out.ancho > out.alto ? 'Horizontal' : out.ancho < out.alto ? 'Vertical' : 'Cuadrado';
  return out;
}

function leerVideo(file) {
  return new Promise((ok, mal) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    let hecho = false;
    const fin = (r, e) => { if (hecho) return; hecho = true; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); e ? mal(e) : ok(r); };
    const t = setTimeout(() => fin(null, new Error('tarda')), 15000);
    v.muted = true; v.preload = 'metadata'; v.playsInline = true;
    v.onerror = () => { clearTimeout(t); fin(null, new Error('El navegador no puede abrir este formato (p. ej., ProRes): se sube igual.')); };
    v.onloadedmetadata = () => {
      const base = { duracion: isFinite(v.duration) ? v.duration : null, ancho: v.videoWidth || null, alto: v.videoHeight || null };
      if (!v.videoWidth) { clearTimeout(t); return fin(base); }
      v.currentTime = Math.min(1.5, (v.duration || 3) * 0.1);
      v.onseeked = () => {
        clearTimeout(t);
        try {
          const k = 320 / Math.max(v.videoWidth, v.videoHeight);
          const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          base.miniatura = c.toDataURL('image/jpeg', 0.75); base.vistaPrevia = true;
        } catch { }
        fin(base);
      };
    };
    v.src = url;
  });
}

// Marcas de color (HDR, Dolby Vision, D-Log): se buscan en un worker para no congelar la página.
function leerColor(file) {
  return new Promise((ok, mal) => {
    const w = new Worker(new URL('./color-worker.js', import.meta.url));
    const t = setTimeout(() => { w.terminate(); mal(new Error('tarda')); }, 30000);
    w.onmessage = e => { clearTimeout(t); w.terminate(); e.data.ok ? ok(e.data.ok) : mal(new Error(e.data.error)); };
    w.onerror = e => { clearTimeout(t); w.terminate(); mal(e); };
    w.postMessage(file);
  });
}

export const tam = n => n == null ? '' : n >= 1e9 ? (n / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export const dur = s => { if (s == null || !isFinite(s)) return '—'; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
export const esVideo = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|hevc|h265|mxf|avi|mkv|webm|mts|m2ts|3gp)$/i.test(f.name);
