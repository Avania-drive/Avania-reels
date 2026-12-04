// Análisis de color de un bruto en segundo plano (worker): así la página no se para aunque lleguen 5 brutos a la vez.
const MB8 = 8 * 1024 * 1024;
// Busca en el índice del vídeo las marcas de color: 'colr' (nclx) con la curva de transferencia, cajas de Dolby Vision y textos de D-Log.
async function leerColor(file) {
  const partes = [new Uint8Array(await file.slice(0, Math.min(MB8, file.size)).arrayBuffer())];
  if (file.size > MB8) partes.push(new Uint8Array(await file.slice(Math.max(MB8, file.size - MB8)).arrayBuffer()));
  const r = { hdr: false, dolbyVision: false, dlog: false, transferencia: null, texto: 'No se ha podido leer' };
  let leido = false;
  for (const b of partes) {
    for (const marca of ['dvcC', 'dvvC', 'dvwC']) if (buscar(b, marca) >= 0) r.dolbyVision = true;
    let i = -1;
    while ((i = buscar(b, 'colr', i + 1)) >= 0) {
      if (String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]) === 'nclx') {
        const tr = (b[i + 10] << 8) | b[i + 11];
        leido = true;
        r.transferencia = tr;
        if (tr === 16 || tr === 18) r.hdr = true;
      }
    }
    for (const t of ['D-Log', 'D-LOG', 'DLog', 'dlog', 'D_Log', 'DJI D-Log']) if (buscar(b, t) >= 0) r.dlog = true;
    if (buscar(b, 'DJI') >= 0) r.dji = true;
    if (buscar(b, 'Apple iPhone') >= 0 || buscar(b, 'com.apple.quicktime.model') >= 0) r.iphone = true;
  }
  if (r.dolbyVision) r.texto = 'HDR · Dolby Vision' + (r.iphone ? ' (iPhone)' : '');
  else if (r.hdr) r.texto = r.transferencia === 18 ? 'HDR (HLG)' : 'HDR (PQ)';
  else if (r.dlog) r.texto = 'D-Log (DJI)';
  else if (leido) r.texto = 'SDR (color normal)';
  else if (r.dji) r.texto = 'DJI: no indica si es D-Log';
  return r;
}
function buscar(b, txt, desde = 0) {
  const n = txt.length, c0 = txt.charCodeAt(0);
  outer: for (let i = desde; i <= b.length - n; i++) {
    if (b[i] !== c0) continue;
    for (let j = 1; j < n; j++) if (b[i + j] !== txt.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}


self.onmessage = async e => { try { self.postMessage({ ok: await leerColor(e.data) }); } catch (x) { self.postMessage({ error: String(x) }); } };
