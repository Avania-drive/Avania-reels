// Google Drive desde el navegador. El permiso lo guarda el servidor (/editor/api/google/token da un acceso de 1 hora).
const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
export const CARPETA = 'application/vnd.google-apps.folder';
let acc = null;

export async function estadoServidor() {
  const r = await fetch('/editor/api/estado', { cache: 'no-store' });
  if (r.status === 401) { location.href = '/entrar'; throw new Error('sin sesión'); }
  return r.json();
}
// El acceso de 1 hora se guarda en la pestaña (sessionStorage) para no pedirlo otra vez al recargar o cambiar de ventana
try { const g = JSON.parse(sessionStorage.getItem('editor-acceso')); if (g && g.hasta > Date.now() + 120e3) acc = g; } catch { }
export const tokenGuardado = () => !!acc;
export async function token(forzar = false) {
  if (!forzar && acc && acc.hasta > Date.now() + 60e3) return acc.token;
  const r = await fetch('/editor/api/google/token', { cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { acc = null; try { sessionStorage.removeItem('editor-acceso'); } catch { } const e = new Error(d.error || 'Conecta Google Drive en Ajustes.'); e.sinDrive = true; throw e; }
  acc = d; try { sessionStorage.setItem('editor-acceso', JSON.stringify(d)); } catch { }
  return d.token;
}
export const conectado = () => !!acc;
export const cuenta = () => acc?.email || null;

async function api(url, opt = {}, intento = 0) {
  const h = { Authorization: 'Bearer ' + await token(intento > 0), ...(opt.headers || {}) };
  let r;
  try { r = await fetch(url, { ...opt, headers: h }); }
  catch (e) { if (intento < 3) { await espera(800 * (intento + 1)); return api(url, opt, intento + 1); } throw new Error('Sin conexión con Google Drive.'); }
  if (r.status === 401 && intento < 1) return api(url, opt, intento + 1);
  if ((r.status === 429 || r.status >= 500) && intento < 4) { await espera(1000 * 2 ** intento); return api(url, opt, intento + 1); }
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    const msg = d.error?.message || r.statusText;
    const e = new Error(r.status === 404 ? 'No existe en Drive (o no tienes permiso).' : r.status === 403 ? 'Drive no da permiso: ' + msg : 'Drive: ' + msg);
    e.status = r.status; throw e;
  }
  return r;
}
const espera = ms => new Promise(r => setTimeout(r, ms));
const q = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const CAMPOS = 'id,name,mimeType,size,modifiedTime,parents,thumbnailLink,videoMediaMetadata,webViewLink,trashed,capabilities(canAddChildren,canEdit)';

export async function info(id) {
  return (await api(`${API}/files/${id}?fields=${CAMPOS}&supportsAllDrives=true`)).json();
}
export async function listar(padre, { soloCarpetas = false, nombre = null, tipo = null, orden = 'name' } = {}) {
  let cond = `'${padre}' in parents and trashed=false`;
  if (soloCarpetas) cond += ` and mimeType='${CARPETA}'`;
  if (nombre) cond += ` and name='${q(nombre)}'`;
  if (tipo) cond += ` and (${tipo})`;
  const out = []; let pt = '';
  do {
    const u = `${API}/files?q=${encodeURIComponent(cond)}&fields=nextPageToken,files(${CAMPOS})&pageSize=200&orderBy=${orden}&supportsAllDrives=true&includeItemsFromAllDrives=true${pt ? '&pageToken=' + pt : ''}`;
    const d = await (await api(u)).json(); out.push(...d.files); pt = d.nextPageToken;
  } while (pt);
  return out;
}
export async function buscarVarios(cond) {
  const u = `${API}/files?q=${encodeURIComponent(cond + ' and trashed=false')}&fields=files(${CAMPOS})&pageSize=500&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  return (await (await api(u)).json()).files;
}
export async function hijo(padre, nombre, soloCarpetas = false) {
  return (await listar(padre, { nombre, soloCarpetas }))[0] || null;
}
export async function crearCarpeta(padre, nombre) {
  const r = await api(`${API}/files?fields=${CAMPOS}&supportsAllDrives=true`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre, mimeType: CARPETA, parents: [padre] }) });
  return r.json();
}
export async function asegurarCarpeta(padre, nombre) {
  return (await hijo(padre, nombre, true)) || crearCarpeta(padre, nombre);
}
// «Avania Reels/01 Brutos» desde «Mi unidad» (o desde otra carpeta)
export async function porRuta(ruta, { crear = false, desde = 'root' } = {}) {
  let id = desde, ultimo = null;
  for (const parte of ruta.split('/').map(s => s.trim()).filter(Boolean)) {
    ultimo = crear ? await asegurarCarpeta(id, parte) : await hijo(id, parte, true);
    if (!ultimo) return null;
    id = ultimo.id;
  }
  return ultimo || await info(id);
}
export function idDeEnlace(txt) {
  const s = String(txt || '').trim();
  const m = s.match(/\/folders\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/\/d\/([\w-]{10,})/) || s.match(/^([\w-]{20,})$/);
  return m ? m[1] : null;
}

export async function leerTexto(id) { return (await api(`${API}/files/${id}?alt=media&supportsAllDrives=true`)).text(); }
export async function leerJSON(id) { return JSON.parse(await leerTexto(id)); }
export async function leerBlob(id) { return (await api(`${API}/files/${id}?alt=media&supportsAllDrives=true`)).blob(); }

// Crea o sustituye un archivo pequeño (JSON, Markdown…) en una carpeta
export async function guardarArchivo(padre, nombre, contenido, tipo = 'application/json', idExistente = undefined) {
  const cuerpo = typeof contenido === 'string' || contenido instanceof Blob ? contenido : JSON.stringify(contenido, null, 2);
  const existente = idExistente === undefined ? await hijo(padre, nombre) : (idExistente ? { id: idExistente } : null);
  const meta = existente ? { name: nombre } : { name: nombre, parents: [padre] };
  const fd = new FormData();
  fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  fd.append('file', cuerpo instanceof Blob ? cuerpo : new Blob([cuerpo], { type: tipo }));
  const u = existente ? `${UP}/files/${existente.id}?uploadType=multipart&fields=${CAMPOS}&supportsAllDrives=true` : `${UP}/files?uploadType=multipart&fields=${CAMPOS}&supportsAllDrives=true`;
  return (await api(u, { method: existente ? 'PATCH' : 'POST', body: fd })).json();
}
export async function mover(id, deCarpeta, aCarpeta) {
  return (await api(`${API}/files/${id}?addParents=${aCarpeta}&removeParents=${deCarpeta}&fields=id,parents&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
}
export async function renombrar(id, nombre) {
  return (await api(`${API}/files/${id}?fields=id,name&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre }) })).json();
}
// ───────── Borrar para siempre (eliminar pedido; no pasa por la papelera) ─────────
export async function borrarParaSiempre(id) {
  try { await api(`${API}/files/${id}?supportsAllDrives=true`, { method: 'DELETE' }); }
  catch (e) { if (e.status !== 404) throw e; }   // ya no estaba
}
// Hijos de una carpeta, también los que están en la papelera
export async function listarConPapelera(padre) {
  const out = []; let pt = '';
  do {
    const u = `${API}/files?q=${encodeURIComponent(`'${padre}' in parents`)}&fields=nextPageToken,files(id,name,mimeType,size,trashed)&pageSize=500&supportsAllDrives=true&includeItemsFromAllDrives=true${pt ? '&pageToken=' + pt : ''}`;
    const d = await (await api(u)).json(); out.push(...d.files); pt = d.nextPageToken;
  } while (pt);
  return out;
}
// Todo lo que hay dentro de una carpeta (con subcarpetas y papelera): { archivos, carpetas, bytes, papelera, lista }
export async function arbol(id, acc = { archivos: 0, carpetas: 0, bytes: 0, papelera: 0, lista: [] }, prof = 0) {
  for (const f of await listarConPapelera(id)) {
    if (f.trashed) acc.papelera++;
    if (f.mimeType === CARPETA) { acc.carpetas++; if (prof < 6) await arbol(f.id, acc, prof + 1); }
    else { acc.archivos++; acc.bytes += +f.size || 0; if (acc.lista.length < 400) acc.lista.push(f); }
  }
  return acc;
}
export async function aPapelera(id) {
  return (await api(`${API}/files/${id}?supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) })).json();
}

// ───────── Subida reanudable (archivos de varios GB) ─────────
// Lee el archivo por trozos (no lo carga entero). Si se corta, pregunta a Drive hasta dónde llegó y sigue.
// La dirección de la subida se guarda en el navegador: si se recarga la página y se vuelve a elegir el mismo archivo, continúa.
const TROZO = 32 * 1024 * 1024;   // múltiplo de 256 KB, como pide Drive
const claveSubida = (f, padre) => `editor-subida:${padre}:${f.name}:${f.size}:${f.lastModified}`;

export async function subir(file, padre, { alProgreso = () => {}, senal = null, nombre = null } = {}) {
  const clave = claveSubida(file, padre);
  let sesion = localStorage.getItem(clave), inicio = 0;
  if (sesion) {
    const hecho = await consultar(sesion, file.size).catch(() => null);
    if (hecho && hecho.terminado) { localStorage.removeItem(clave); return hecho.archivo; }
    if (hecho) inicio = hecho.siguiente; else sesion = null;
  }
  if (!sesion) {
    const r = await api(`${UP}/files?uploadType=resumable&supportsAllDrives=true&fields=${CAMPOS}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': file.type || 'application/octet-stream', 'X-Upload-Content-Length': String(file.size) },
      body: JSON.stringify({ name: nombre || file.name, parents: [padre] }),
    });
    sesion = r.headers.get('Location');
    if (!sesion) throw new Error('Drive no ha abierto la subida.');
    localStorage.setItem(clave, sesion);
  }
  let fallos = 0;
  alProgreso(inicio, file.size);
  while (true) {
    if (senal?.aborted) throw new DOMException('Cancelada', 'AbortError');
    const fin = Math.min(inicio + TROZO, file.size);
    try {
      const r = await subirTrozo(sesion, file.slice(inicio, fin), inicio, fin, file.size, (n) => alProgreso(inicio + n, file.size), senal);
      fallos = 0;
      if (r.status === 200 || r.status === 201) { localStorage.removeItem(clave); alProgreso(file.size, file.size); return JSON.parse(r.texto); }
      if (r.status === 308) { inicio = siguienteDe(r.rango); alProgreso(inicio, file.size); continue; }
      if (r.status === 404 || r.status === 410) { localStorage.removeItem(clave); throw new Error('La subida ha caducado en Drive. Vuelve a añadir el archivo.'); }
      throw Object.assign(new Error('Drive ha respondido ' + r.status), { reintentar: r.status >= 500 || r.status === 429 });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      if (e.reintentar === false || ++fallos > 30) throw e;
      // Sin conexión o error temporal: espera y pregunta hasta dónde llegó
      await espera(Math.min(30e3, 1500 * fallos));
      const hecho = await consultar(sesion, file.size).catch(() => null);
      if (hecho?.terminado) { localStorage.removeItem(clave); return hecho.archivo; }
      if (hecho) inicio = hecho.siguiente;
    }
  }
}
const siguienteDe = rango => rango ? Number(rango.split('-')[1]) + 1 : 0;
async function consultar(sesion, total) {
  const r = await fetch(sesion, { method: 'PUT', headers: { 'Content-Range': `bytes */${total}` } });
  if (r.status === 200 || r.status === 201) return { terminado: true, archivo: await r.json() };
  if (r.status === 308) return { siguiente: siguienteDe(r.headers.get('Range')) };
  throw new Error('estado ' + r.status);
}
function subirTrozo(sesion, blob, inicio, fin, total, alAvance, senal) {
  return new Promise((ok, mal) => {
    const x = new XMLHttpRequest();
    x.open('PUT', sesion);
    x.setRequestHeader('Content-Range', `bytes ${inicio}-${fin - 1}/${total}`);
    x.upload.onprogress = e => alAvance(e.loaded);
    x.onload = () => ok({ status: x.status, rango: x.getResponseHeader('Range'), texto: x.responseText });
    x.onerror = () => mal(new Error('Se ha cortado la conexión'));
    x.ontimeout = () => mal(new Error('La conexión va muy lenta'));
    if (senal) senal.addEventListener('abort', () => { x.abort(); mal(new DOMException('Cancelada', 'AbortError')); }, { once: true });
    x.send(blob);
  });
}
export function subidasPendientes() { return Object.keys(localStorage).filter(k => k.startsWith('editor-subida:')).length; }
