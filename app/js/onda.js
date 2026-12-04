// Forma de onda y fotogramas por segundo sin cargar el vídeo en memoria.
// MP4/MOV: se lee el índice (moov) y el audio AAC por trozos del disco y se descodifica con WebCodecs.
// Otros formatos pequeños: decodeAudioData. Así un vídeo de 2 GB no cuelga el navegador.

const typ = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
const rd = async (file, a, b) => new DataView(await file.slice(a, b).arrayBuffer());

async function leerMoov(file) {
  let off = 0, n = 0;
  const size = file.size;
  while (off + 8 <= size && n++ < 10000) {
    const h = await rd(file, off, Math.min(off + 16, size));
    if (h.byteLength < 8) return null;
    let bs = h.getUint32(0); const t = typ(h, 4); let hs = 8;
    if (bs === 1) { if (h.byteLength < 16) return null; bs = Number(h.getBigUint64(8)); hs = 16; }
    else if (bs === 0) bs = size - off;
    if (bs < hs) return null;
    if (n === 1 && !/^[\x20-\x7e]{4}$/.test(t)) return null; // no es MP4/MOV
    if (t === 'moov') return bs > 256 * 1024 * 1024 ? null : rd(file, off, off + bs);
    off += bs;
  }
  return null;
}

function* hijos(dv, a, b) {
  let o = a;
  while (o + 8 <= b) {
    let s = dv.getUint32(o); const t = typ(dv, o + 4); let h = 8;
    if (s === 1) { s = Number(dv.getBigUint64(o + 8)); h = 16; } else if (s === 0) s = b - o;
    if (s < h || o + s > b) return;
    yield { t, a: o + h, b: o + s };
    o += s;
  }
}
function buscar(dv, a, b, ruta) {
  for (const k of hijos(dv, a, b)) if (k.t === ruta[0]) return ruta.length === 1 ? k : buscar(dv, k.a, k.b, ruta.slice(1));
  return null;
}

function pistas(dv) {
  const res = [];
  for (const tr of hijos(dv, 8, dv.byteLength)) {
    if (tr.t !== 'trak') continue;
    const mdia = buscar(dv, tr.a, tr.b, ['mdia']); if (!mdia) continue;
    const hdlr = buscar(dv, mdia.a, mdia.b, ['hdlr']);
    const mdhd = buscar(dv, mdia.a, mdia.b, ['mdhd']);
    const stbl = buscar(dv, mdia.a, mdia.b, ['minf', 'stbl']);
    if (!hdlr || !mdhd || !stbl) continue;
    const v1 = dv.getUint8(mdhd.a) === 1;
    res.push({
      tipo: typ(dv, hdlr.a + 8),
      escala: v1 ? dv.getUint32(mdhd.a + 20) : dv.getUint32(mdhd.a + 12),
      caja: n => buscar(dv, stbl.a, stbl.b, [n]),
    });
  }
  return res;
}

const FPS_TIPICOS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120];
function normFps(f) {
  const c = FPS_TIPICOS.reduce((b, x) => (Math.abs(x - f) < Math.abs(b - f) ? x : b));
  return Math.abs(f - c) / c < 0.01 ? c : Math.round(f * 100) / 100;
}

function fpsDe(dv, ps) {
  const v = ps.find(p => p.tipo === 'vide'); if (!v) return null;
  const st = v.caja('stts'); if (!st) return null;
  let mejor = 0, mejorN = 0;
  const c = dv.getUint32(st.a + 4);
  for (let i = 0; i < c; i++) {
    const n = dv.getUint32(st.a + 8 + i * 8), d = dv.getUint32(st.a + 12 + i * 8);
    if (n > mejorN && d > 0) { mejorN = n; mejor = d; }
  }
  return mejor ? normFps(v.escala / mejor) : null;
}

const FRECS = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function audioDe(dv, ps) {
  const a = ps.find(p => p.tipo === 'soun'); if (!a) return { error: 'sin audio' };
  const stsd = a.caja('stsd'), stsz = a.caja('stsz'), stsc = a.caja('stsc'), stts = a.caja('stts');
  const stco = a.caja('stco') || a.caja('co64');
  if (!stsd || !stsz || !stsc || !stts || !stco) return { error: 'índice incompleto' };
  const e = stsd.a + 8, eTam = dv.getUint32(e), fmt = typ(dv, e + 4);
  if (fmt !== 'mp4a') return { error: 'códec ' + fmt };
  const c = e + 8, ver = dv.getUint16(c + 8);
  let canales = dv.getUint16(c + 16), frec = dv.getUint32(c + 24) >>> 16;
  if (ver === 2) { frec = Math.round(dv.getFloat64(c + 32)); canales = dv.getUint32(c + 40); }
  // esds (en MOV puede ir dentro de «wave»)
  let p = -1;
  for (let o = c + 28; o + 4 <= e + eTam; o++) if (typ(dv, o) === 'esds') { p = o + 4 + 4; break; }
  if (p < 0) return { error: 'sin esds' };
  const tag = () => { const t = dv.getUint8(p++); let len = 0; for (let i = 0; i < 4; i++) { const b = dv.getUint8(p++); len = (len << 7) | (b & 0x7f); if (!(b & 0x80)) break; } return { t, len }; };
  let d = tag();
  if (d.t === 3) { p += 2; const f = dv.getUint8(p++); if (f & 0x80) p += 2; if (f & 0x40) p += dv.getUint8(p) + 1; if (f & 0x20) p += 2; d = tag(); }
  if (d.t !== 4) return { error: 'esds raro' };
  const oti = dv.getUint8(p); p += 13; d = tag();
  if (d.t !== 5) return { error: 'sin configuración' };
  const asc = new Uint8Array(dv.buffer.slice(dv.byteOffset + p, dv.byteOffset + p + d.len));
  let codec;
  if (oti === 0x40 || oti === 0x67 || oti === 0x66) {
    let aot = asc[0] >> 3; if (aot === 31) aot = 32 + (((asc[0] & 7) << 3) | (asc[1] >> 5));
    codec = 'mp4a.40.' + aot;
    if (aot < 31) {
      const sfi = ((asc[0] & 7) << 1) | (asc[1] >> 7), cc = (asc[1] >> 3) & 15;
      if (!frec && FRECS[sfi]) frec = FRECS[sfi];
      if (cc > 0 && cc < 7) canales = cc;
    }
  } else if (oti === 0x6B || oti === 0x69) codec = 'mp3';
  else return { error: 'códec ' + oti };

  // Tabla de muestras: dónde está cada trozo de audio dentro del archivo
  const fijo = dv.getUint32(stsz.a + 4), n = dv.getUint32(stsz.a + 8);
  const tam = i => fijo || dv.getUint32(stsz.a + 12 + i * 4);
  const es64 = typ(dv, stco.a - 4) === 'co64';
  const nch = dv.getUint32(stco.a + 4);
  const offCh = i => es64 ? Number(dv.getBigUint64(stco.a + 8 + i * 8)) : dv.getUint32(stco.a + 8 + i * 4);
  const nsc = dv.getUint32(stsc.a + 4), sc = [];
  for (let i = 0; i < nsc; i++) sc.push([dv.getUint32(stsc.a + 8 + i * 12), dv.getUint32(stsc.a + 12 + i * 12)]);
  const trozos = [];
  let s = 0, k = 0;
  for (let ch = 0; ch < nch && s < n; ch++) {
    while (k + 1 < nsc && sc[k + 1][0] <= ch + 1) k++;
    const m = Math.min(sc[k][1], n - s);
    let bytes = 0; for (let j = 0; j < m; j++) bytes += tam(s + j);
    trozos.push({ off: offCh(ch), s, m, bytes });
    s += m;
  }
  const ts = new Float64Array(n);
  { let t = 0, i = 0; const ce = dv.getUint32(stts.a + 4);
    for (let q = 0; q < ce && i < n; q++) { const cnt = dv.getUint32(stts.a + 8 + q * 8), dl = dv.getUint32(stts.a + 12 + q * 8); for (let r = 0; r < cnt && i < n; r++) { ts[i++] = t; t += dl; } } }
  return { codec, frec, canales, asc, escala: a.escala, n, tam, trozos, ts };
}

// Analiza el MP4/MOV: devuelve { fps, audio } o null si no es MP4/MOV
export async function analizar(file) {
  try {
    const dv = await leerMoov(file); if (!dv) return null;
    const ps = pistas(dv);
    return { fps: fpsDe(dv, ps), audio: audioDe(dv, ps) };
  } catch (e) { console.warn('analizar', e); return null; }
}

function nuevasOndas(duracion) {
  const res = Math.min(50, 60000 / Math.max(1, duracion)); // puntos por segundo
  return { res, picos: new Float32Array(Math.ceil(duracion * res) + 2) };
}

export async function ondaMp4(file, au, duracion, progreso, cancelado) {
  if (!('AudioDecoder' in window)) throw new Error('sin WebCodecs');
  const cfg = { codec: au.codec, sampleRate: au.frec, numberOfChannels: au.canales };
  if (au.codec.startsWith('mp4a')) cfg.description = au.asc;
  const ok = await AudioDecoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
  if (!ok.supported) throw new Error('códec de audio no compatible');
  const { res, picos } = nuevasOndas(duracion);
  let tmp = new Float32Array(4096), fallo = null;
  const dec = new AudioDecoder({
    output: ad => {
      try {
        const n = ad.numberOfFrames, sr = ad.sampleRate;
        if (tmp.length < n) tmp = new Float32Array(n);
        ad.copyTo(tmp.subarray(0, n), { planeIndex: 0, format: 'f32-planar' });
        const t0 = ad.timestamp / 1e6, paso = res / sr;
        let b = Math.floor(t0 * res), lim = (b + 1) / paso - t0 * sr, max = picos[b] || 0;
        for (let i = 0; i < n; i++) {
          if (i >= lim) { if (b < picos.length) picos[b] = max; b++; lim = (b + 1) / paso - t0 * sr; max = picos[b] || 0; }
          const v = tmp[i] < 0 ? -tmp[i] : tmp[i]; if (v > max) max = v;
        }
        if (b < picos.length) picos[b] = max;
      } finally { ad.close(); }
    },
    error: e => { fallo = e; },
  });
  dec.configure(cfg);
  const MAXLOTE = 6 * 1024 * 1024, HUECO = 512 * 1024;
  let i = 0, desdeFlush = 0;
  const tr = au.trozos;
  while (i < tr.length) {
    if (fallo) throw fallo;
    if (cancelado()) { dec.close(); return null; }
    // juntar trozos cercanos en una sola lectura
    const ini = tr[i].off; let fin = ini + tr[i].bytes, j = i + 1;
    while (j < tr.length && tr[j].off >= fin && tr[j].off - fin < HUECO && tr[j].off + tr[j].bytes - ini < MAXLOTE) { fin = tr[j].off + tr[j].bytes; j++; }
    const buf = await file.slice(ini, fin).arrayBuffer();
    for (let q = i; q < j; q++) {
      let o = tr[q].off - ini;
      for (let r = 0; r < tr[q].m; r++) {
        const sIdx = tr[q].s + r, sz = au.tam(sIdx);
        if (o + sz <= buf.byteLength && sz > 0) {
          dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(au.ts[sIdx] / au.escala * 1e6), data: new Uint8Array(buf, o, sz) }));
          desdeFlush++;
        }
        o += sz;
      }
    }
    i = j;
    if (desdeFlush > 600) { await dec.flush(); desdeFlush = 0; progreso(i / tr.length); }
  }
  await dec.flush(); dec.close();
  if (fallo) throw fallo;
  return { res, picos };
}

// Para WebM y otros: solo si el archivo no es enorme
export async function ondaSimple(file, duracion) {
  const ctx = new OfflineAudioContext(1, 1, 8000);
  const ab = await ctx.decodeAudioData(await file.arrayBuffer());
  const d = ab.getChannelData(0), sr = ab.sampleRate;
  const { res, picos } = nuevasOndas(duracion || ab.duration);
  for (let i = 0; i < d.length; i++) { const b = Math.floor(i / sr * res); const v = Math.abs(d[i]); if (v > picos[b]) picos[b] = v; }
  return { res, picos };
}
