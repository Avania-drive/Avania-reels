// Guardado local en el navegador (IndexedDB). Nada sale del ordenador.
const NOMBRE = 'revisor-edit-ai';
let dbp;

function abrir() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NOMBRE, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('videos', { keyPath: 'id' });   // revisión de cada vídeo
      d.createObjectStore('capturas', { keyPath: 'id' }); // fotogramas (Blob) por anotación
      d.createObjectStore('ondas', { keyPath: 'id' });    // forma de onda calculada
      d.createObjectStore('accesos', { keyPath: 'id' });  // acceso al archivo para reabrirlo
      d.createObjectStore('ajustes', { keyPath: 'k' });   // clientes, librerías, últimos valores
    };
    r.onsuccess = () => res(r.result);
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
export const guardarAjuste = (k, v) => put('ajustes', { k, v });

// Pedir al navegador que no borre estos datos aunque falte espacio
export function persistir() { try { navigator.storage?.persist?.(); } catch { } }
