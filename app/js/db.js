// Guardado local en el navegador (IndexedDB). Nada sale del ordenador.
const NOMBRE = 'revisor-edit-ai';
let dbp;

function abrir() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NOMBRE, 2);
    r.onupgradeneeded = () => {
      const d = r.result, hay = n => d.objectStoreNames.contains(n);
      if (!hay('videos')) d.createObjectStore('videos', { keyPath: 'id' });     // revisión de cada vídeo
      if (!hay('capturas')) d.createObjectStore('capturas', { keyPath: 'id' }); // fotogramas (Blob) por anotación
      if (!hay('ondas')) d.createObjectStore('ondas', { keyPath: 'id' });       // forma de onda calculada
      if (!hay('accesos')) d.createObjectStore('accesos', { keyPath: 'id' });   // acceso al archivo para reabrirlo
      if (!hay('ajustes')) d.createObjectStore('ajustes', { keyPath: 'k' });    // clientes, librerías, últimos valores
      if (!hay('adjuntos')) d.createObjectStore('adjuntos', { keyPath: 'id' }); // 7-dic: archivos para insertar (Blob) por id
    };
    r.onblocked = () => { try { alert('Cierra las otras pestañas del Revisor o del Editor y recarga esta: hay que actualizar la base de datos del navegador.'); } catch { } };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };   // otra pestaña con versión nueva: no bloquearla
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, modo, fn) {
  return abrir().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, modo);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

export const get = (s, k) => tx(s, 'readonly', o => o.get(k));
export const put = (s, v) => tx(s, 'readwrite', o => o.put(v));
export const del = (s, k) => tx(s, 'readwrite', o => o.delete(k));
export const all = s => tx(s, 'readonly', o => o.getAll());

export async function ajuste(k, def) { const r = await get('ajustes', k); return r ? r.v : def; }

// Ajustes que también se guardan en el servidor (Postgres avania_reels, Pascual 4-dic-2026): los mismos en el Mac Mini
// y en cualquier ordenador. Manda el cambio más reciente (t, ms). Sin conexión se guardan aquí y se suben al volver.
const EN_SERVIDOR = new Set(['clientes', 'librerias', 'ultimo', 'plantillas']);   // plantillas: las del Editor (6-dic)
const API_AJUSTES = '/editor/api/ajustes';
async function subirAjuste(k, v, t) {
  try {
    const r = await fetch(`${API_AJUSTES}/${k}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v, t }) });
    return r.ok;
  } catch { return false; }
}
export async function guardarAjuste(k, v) {
  const t = Date.now();
  await put('ajustes', { k, v, t, pendiente: EN_SERVIDOR.has(k) });
  if (EN_SERVIDOR.has(k) && await subirAjuste(k, v, t)) {
    const r = await get('ajustes', k);
    if (r && r.t === t) await put('ajustes', { k, v: r.v, t });
  }
}
/** Al abrir la app: trae del servidor los ajustes más nuevos y sube los que solo están (o son más nuevos) aquí. */
let sinc = null;
export function sincronizarAjustes() {
  if (!sinc) sinc = (async () => {
    let srv;
    try {
      const r = await fetch(API_AJUSTES, { cache: 'no-store' });
      if (!r.ok) return;
      srv = (await r.json()).ajustes || {};
    } catch { return; }
    for (const k of EN_SERVIDOR) {
      const loc = await get('ajustes', k), s = srv[k];
      const tl = loc ? (loc.t || 1) : 0;   // los guardados antes de esto no tienen fecha: cede el servidor
      if (s && s.t >= tl) { if (!loc || s.t > tl || loc.pendiente) await put('ajustes', { k, v: s.v, t: s.t }); }
      else if (loc && await subirAjuste(k, loc.v, tl)) await put('ajustes', { k, v: loc.v, t: tl });
    }
  })();
  return sinc;
}

// Pedir al navegador que no borre estos datos aunque falte espacio
export function persistir() { try { navigator.storage?.persist?.(); } catch { } }
