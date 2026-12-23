// Avania Reels · Editor · servicio del servidor (contenedor avania-reels-editor). Sin dependencias.
// - Conexión con Google Drive: inicio de sesión con Google (solo cuentas permitidas), guarda el permiso
//   (refresh token) en /datos (fuera de git) y da al navegador accesos de 1 hora para hablar con Drive.
// - Recibe los avisos de la web («pedido enviado», «aprobado»…) y despierta al motor (cola, uno a la vez).
// - Motor en los Mac (opcional, uno o varios: Mac Mini, MacBook…): cada uno se conecta a /editor/equipo/escuchar (conexión
//   que se queda abierta, sin preguntar cada X minutos) y recibe por ahí los avisos de los pedidos que se editan en él.
// Todo va detrás de la sesión de reels.goavania.com (nginx auth_request); la cabecera X-Usuario la pone nginx.
// Excepción: /editor/equipo/* (lo usa el Mac, sin sesión): se entra con la llave del equipo que se da al emparejarlo.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

const PUERTO = 3001;
const DIR = '/datos';
const F_GOOGLE = path.join(DIR, 'google-cliente.json');   // { clientId, clientSecret } (lo pega Pascual en Ajustes)
const F_TOKENS = path.join(DIR, 'google-tokens.json');    // { email: { refresh, conectado } }
const F_CUENTAS = path.join(DIR, 'cuentas.json');         // cuentas de Google permitidas
const F_MOTOR = path.join(DIR, 'motor.json');             // { cuenta, pausado }
const COLA = path.join(DIR, 'avisos');                    // avisos recibidos (los atiende el motor del servidor)
const F_EQUIPOS = path.join(DIR, 'equipos.json');         // { <id>: { nombre, huella (sha256 de su llave), alta } } · cola de cada uno: avisos-<id>/
const F_DESTINOS = path.join(DIR, 'destinos.json');       // dónde se edita cada pedido: { "<pedido>": "<id>", "s:<salidaId>": "<id>" } (sin entrada = servidor)
const F_VERSION = path.join(DIR, 'version');              // commit publicado (lo escribe actualizar.sh): los Mac se actualizan solos
const F_ULTIMOS = path.join(DIR, 'equipos-ultimo.json');  // último trabajo de cada equipo
const F_PG = path.join(DIR, 'postgres.url');             // conexión a la base avania_reels (Postgres local avania-postgres; la crea el servidor, no se copia)
const F_CANCELADOS = path.join(DIR, 'cancelados.json');   // pedidos cancelados: { "<pedido>": fecha, "s:<salidaId>": fecha } (el motor lo vigila)
const BASE = process.env.BASE_URL || 'https://reels.goavania.com';
const VUELTA = BASE + '/editor/api/google/vuelta';
const SCOPES = 'openid email https://www.googleapis.com/auth/drive';
fs.mkdirSync(COLA, { recursive: true });

const leer = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const escribir = (f, d) => { fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };
const cuentas = () => leer(F_CUENTAS, ['pascual.vila@avania.es']);
const cliente = () => leer(F_GOOGLE, null);

function json(res, codigo, datos, extra = {}) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(JSON.stringify(datos));
}
function cuerpo(req, max = 65536) {
  return new Promise(ok => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > max) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } });
    req.on('error', () => ok({}));
  });
}
function cookies(req) {
  const o = {};
  for (const c of (req.headers.cookie || '').split(';')) { const i = c.indexOf('='); if (i > 0) o[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim()); }
  return o;
}
const emailValido = e => /^[^\s@:]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length < 200;

// Accesos de 1 hora en memoria (no se guardan en disco)
const accesos = new Map();
async function accesoDe(email) {
  const a = accesos.get(email);
  if (a && a.hasta > Date.now() + 120e3) return a;
  const t = leer(F_TOKENS, {})[email], c = cliente();
  if (!t || !c) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: t.refresh, grant_type: 'refresh_token' }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) { if (d.error === 'invalid_grant') { const all = leer(F_TOKENS, {}); delete all[email]; escribir(F_TOKENS, all); } return null; }
  const n = { token: d.access_token, hasta: Date.now() + d.expires_in * 1000 };
  accesos.set(email, n); return n;
}
// Cuenta de Google con la que trabaja quien está en la web: la suya si la ha conectado; si no, la del motor.
function cuentaPara() {
  const tokens = leer(F_TOKENS, {}), m = leer(F_MOTOR, {});
  if (m.cuenta && tokens[m.cuenta]) return m.cuenta;
  return Object.keys(tokens).find(e => cuentas().includes(e)) || null;
}

// ───────── Dónde se edita cada pedido y cola de cada motor ─────────
// Motores: «servidor» o el id de un equipo emparejado (Mac Mini, MacBook…). Cada equipo tiene su cola.
const listaEquipos = () => leer(F_EQUIPOS, {});
const esMotor = m => m === 'servidor' || (typeof m === 'string' && /^[\w-]{2,40}$/.test(m) && !!listaEquipos()[m]);
const colaDe = m => m === 'servidor' ? COLA : path.join(DIR, m === 'mac' ? 'avisos-mac' : 'avisos-' + m);
const colas = () => ['servidor', ...Object.keys(listaEquipos())];
const enCola = m => { try { return fs.readdirSync(colaDe(m)).filter(f => f.endsWith('.json')).sort(); } catch { return []; } };
const destinoDe = (pedido, salidaId) => { const d = leer(F_DESTINOS, {}); const m = d[pedido] || (salidaId && d['s:' + salidaId]); return esMotor(m) ? m : 'servidor'; };
function fijarDestino(pedido, salidaId, motor) {
  if (!esMotor(motor)) return;
  const d = leer(F_DESTINOS, {});
  for (const k of [pedido, salidaId && 's:' + salidaId]) if (k) { if (motor === 'servidor') delete d[k]; else d[k] = motor; }
  escribir(F_DESTINOS, d);
}
const canceladoP = (pedido, salidaId) => { const c = leer(F_CANCELADOS, {}); return !!(c[pedido] || (salidaId && c['s:' + salidaId])); };
const nombreAviso = () => `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.json`;
function encolar(av, motor) {
  if (canceladoP(av.pedido, av.carpetaSalida)) return null;   // pedido cancelado: nada más para el motor
  motor = esMotor(motor) ? motor : destinoDe(av.pedido, av.carpetaSalida);
  fs.mkdirSync(colaDe(motor), { recursive: true });
  const nombre = nombreAviso();
  escribir(path.join(colaDe(motor), nombre), av);
  if (motor !== 'servidor') mandarA(motor);
  ultimoAviso = nombre;
  return motor;
}
let ultimoAviso = null;   // nombre del último aviso encolado (para el seguimiento en la web)
// Seguimiento de un aviso (6-dic): dónde está (en cola, en espera por pausa, fallido o ya recogido), quién lo edita y,
// leyendo estado.json de Drive, en qué va el pedido. Lo consultan el Revisor y el Editor cada pocos segundos.
const GAPI = process.env.EDITOR_GAPI || 'https://www.googleapis.com';
const cacheEstado = new Map();   // salidaId → { t, estado }
async function estadoDeDrive(salidaId) {
  const c = cacheEstado.get(salidaId); if (c && Date.now() - c.t < 2500) return c.estado;
  const email = cuentaPara(), a = email && await accesoDe(email); if (!a) return null;
  const H = { Authorization: 'Bearer ' + a.token };
  const q = encodeURIComponent(`'${salidaId}' in parents and name='estado.json' and trashed=false`);
  const l = await (await fetch(`${GAPI}/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: H })).json().catch(() => ({}));
  const id = l.files?.[0]?.id; if (!id) return null;
  const r = await fetch(`${GAPI}/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: H });
  const e = r.ok ? await r.json().catch(() => null) : null;
  const pa = e?.puestos?.[e.puestoActivo] || null;
  const estado = e && { pedido: e.pedido || null, estado: e.estado || null, puestoActivo: e.puestoActivo ?? null, puesto: pa ? { estado: pa.estado, linea: pa.linea || null, porcentaje: pa.porcentaje ?? null } : null,
    esperaAprobacion: e.esperaAprobacion ? { tipo: e.esperaAprobacion.tipo, archivo: e.esperaAprobacion.archivo || e.esperaAprobacion.fileId || null, version: e.esperaAprobacion.version ?? null } : null,
    error: e.error ? { texto: e.error.texto || '', queHacer: e.error.queHacer || '' } : null, versiones: (e.versiones || []).length, restanteSeg: e.restanteSeg ?? null, actualizado: e.actualizado || null, automatico: !!e.automatico };
  cacheEstado.set(salidaId, { t: Date.now(), estado }); return estado;
}
// Vídeo de una versión de un pedido (6-dic, Pascual: «en Revisiones guardadas no me encuentra el archivo»): el Revisor guarda
// el pedido (carpeta de salida) y la versión; con eso se busca en Drive el archivo de estado.json → versiones.
async function videoDeVersion(salidaId, version) {
  const email = cuentaPara(), a = email && await accesoDe(email); if (!a) return { error: 'sin-drive' };
  const H = { Authorization: 'Bearer ' + a.token };
  const hijo = async (padre, nombre) => {
    const q = encodeURIComponent(`'${padre}' in parents and name='${nombre.replace(/['\\]/g, '\\$&')}' and trashed=false`);
    const l = await (await fetch(`${GAPI}/drive/v3/files?q=${q}&fields=files(id,name,size)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: H })).json().catch(() => ({}));
    return l.files?.[0] || null;
  };
  const ef = await hijo(salidaId, 'estado.json'); if (!ef) return { error: 'sin-pedido' };
  const r = await fetch(`${GAPI}/drive/v3/files/${ef.id}?alt=media&supportsAllDrives=true`, { headers: H });
  const e = r.ok ? await r.json().catch(() => null) : null; if (!e) return { error: 'sin-pedido' };
  const vs = e.versiones || [], n = Number(String(version || '').replace(/^v/i, ''));
  const ver = (n && vs.find(x => Number(x.v) === n)) || null;
  if (!ver) return { error: 'sin-version', versiones: vs.map(x => x.v) };
  if (ver.fileId) return { id: ver.fileId, archivo: ver.archivo || null };
  let padre = salidaId; const partes = String(ver.archivo || '').split('/').filter(Boolean), nombre = partes.pop();
  for (const d of partes) { const f = await hijo(padre, d); if (!f) return { error: 'sin-archivo', archivo: ver.archivo }; padre = f.id; }
  const f = nombre && await hijo(padre, nombre);
  return f ? { id: f.id, archivo: ver.archivo, tamano: +f.size || null } : { error: 'sin-archivo', archivo: ver.archivo };
}
// Carpeta correcciones/ de la salida de un pedido (la crea si no está)
async function carpetaCorrecciones(salidaId, H) {
  const q = encodeURIComponent(`'${salidaId}' in parents and name='correcciones' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const l = await (await fetch(`${GAPI}/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: H })).json().catch(() => ({}));
  if (l.files?.[0]?.id) return l.files[0].id;
  const r = await fetch(`${GAPI}/drive/v3/files?supportsAllDrives=true&fields=id`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'correcciones', mimeType: 'application/vnd.google-apps.folder', parents: [salidaId] }) });
  return r.ok ? (await r.json()).id : null;
}
function dondeAviso(nombre) {
  if (!/^[\w.-]{5,80}\.json$/.test(nombre || '')) return { donde: null };
  for (const m of colas()) { const l = enCola(m), i = l.indexOf(nombre); if (i >= 0) return { donde: 'cola', motor: m, delante: i }; }
  if (fs.existsSync(path.join(DIR, 'avisos-en-espera', nombre))) return { donde: 'espera' };
  if (fs.existsSync(path.join(DIR, 'avisos-fallidos', nombre))) return { donde: 'fallido' };
  return { donde: 'recogido' };
}
// Al cambiar de motor, lo que esperaba en otra cola pasa a la nueva
function pasarCola(pedido, salidaId, motor) {
  let n = 0;
  fs.mkdirSync(colaDe(motor), { recursive: true });
  for (const m of colas()) {
    if (m === motor) continue;
    for (const f of enCola(m)) {
      const av = leer(path.join(colaDe(m), f), null);
      if (av && (av.pedido === pedido || (salidaId && av.carpetaSalida === salidaId))) { fs.renameSync(path.join(colaDe(m), f), path.join(colaDe(motor), f)); n++; }
    }
  }
  if (n && motor !== 'servidor') mandarA(motor);
  return n;
}

// ───────── Equipos (Macs con el motor) ─────────
// ───────── Revisiones del Revisor en Postgres (Pascual, 4-dic: verlas en cualquier ordenador) ─────────
// Solo marcas y textos: ni el vídeo ni las capturas salen del ordenador. Manda la versión más reciente (actualizado, ms).
let pg = null;
async function base() {
  if (pg) return pg;
  const url = fs.readFileSync(F_PG, 'utf8').trim();
  const { default: postgres } = await import('./vendor/postgres/index.js');
  pg = postgres(url, { max: 3, idle_timeout: 60, connect_timeout: 10, onnotice: () => { } });
  return pg;
}
const ID_REV = /^[\w-]{4,128}$/;
const CLAVES_AJUSTES = new Set(['clientes', 'librerias', 'ultimo', 'plantillas']);
const resumenRev = r => ({ id: r.id, actualizado: Number(r.actualizado), borrado: r.borrado, nombre: r.datos?.nombre || '', cliente: r.datos?.cliente || '',
  version: r.datos?.version || '', archivo: r.datos?.archivo?.nombre || '', correcciones: (r.datos?.anotaciones || []).length,
  salidaId: r.datos?.pedido?.salidaId || null, drive: !!(r.datos?.drive?.id || r.datos?.pedido?.salidaId) });

const huella = k => crypto.createHash('sha256').update(String(k)).digest('hex');
const codigos = new Map();          // código de emparejar → { hasta, intentos }
const vivos = new Map();            // id → { res (conexión abierta), enviados, visto, trabajando, version }
const vivo = id => { if (!vivos.has(id)) vivos.set(id, { res: null, enviados: new Set(), visto: null, trabajando: null, version: null }); return vivos.get(id); };
function equipoDe(req) {
  const k = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!/^[a-f0-9]{64}$/.test(k)) return null;
  const h = Buffer.from(huella(k));
  for (const [id, e] of Object.entries(listaEquipos())) if (e.huella && crypto.timingSafeEqual(h, Buffer.from(e.huella))) return { id, ...e };
  return null;
}
const version = () => { try { return fs.readFileSync(F_VERSION, 'utf8').trim(); } catch { return null; } };
function sse(res, evento, datos) { try { res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`); } catch { } }
function mandarA(id) {
  const v = vivos.get(id);
  if (!v?.res || leer(F_MOTOR, {}).pausado) return;
  for (const f of enCola(id)) {
    if (v.enviados.has(f)) continue;
    const av = leer(path.join(colaDe(id), f), null); if (!av) continue;
    v.enviados.add(f); sse(v.res, 'aviso', { nombre: f, aviso: av });
  }
}
const mandarATodos = () => { for (const id of Object.keys(listaEquipos())) mandarA(id); };
function estadoEquipos() {
  const ult = leer(F_ULTIMOS, {});
  return Object.entries(listaEquipos()).map(([id, e]) => {
    const v = vivos.get(id) || {}, con = !!v.res;
    return { id, nombre: e.nombre, alta: e.alta, conectado: con, visto: con ? new Date().toISOString() : v.visto || e.visto || null,
      trabajando: con ? v.trabajando || null : null, ultimo: ult[id] || null, enCola: enCola(id).length,
      actualizado: !v.version || !version() || v.version === version() };
  });
}
// Latido cada 25 s (que ningún intermediario corte la conexión) y aviso de versión nueva
let versionVista = version();
setInterval(() => {
  const v = version();
  for (const x of vivos.values()) if (x.res) { try { x.res.write(': latido\n\n'); } catch { } if (v && v !== versionVista) sse(x.res, 'version', { version: v }); }
  versionVista = v;
}, 25e3).unref();
function quitarEquipo(id) {
  const eq = listaEquipos(); if (!eq[id]) return;
  delete eq[id]; escribir(F_EQUIPOS, eq);
  const v = vivos.get(id); if (v?.res) v.res.end(); vivos.delete(id);
  // sus pedidos y lo que esperaba en su cola vuelven al servidor
  const d = leer(F_DESTINOS, {}); for (const k of Object.keys(d)) if (d[k] === id) delete d[k]; escribir(F_DESTINOS, d);
  try { for (const f of fs.readdirSync(colaDe(id))) fs.renameSync(path.join(colaDe(id), f), path.join(COLA, f)); fs.rmdirSync(colaDe(id)); } catch { }
}

async function rutaEquipo(req, res, p) {
  // Emparejar: el Mac manda el código de un solo uso que enseña Ajustes y recibe su llave (solo se ve aquí, una vez).
  // Si ya había un equipo con el mismo nombre (se vuelve a emparejar el mismo Mac), se le cambia la llave.
  if (p === '/emparejar' && req.method === 'POST') {
    const { codigo, nombre } = await cuerpo(req, 2048);
    const c = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (const [k, v] of codigos) { if (v.hasta < Date.now()) codigos.delete(k); }
    const x = codigos.get(c);
    if (!x) { for (const v of codigos.values()) if (++v.intentos > 10) codigos.clear(); return json(res, 403, { ok: false, error: 'Código no válido o caducado. Pide otro en Ajustes del Editor.' }); }
    codigos.clear();
    const nom = String(nombre || 'Mac').replace(/[\x00-\x1f]/g, '').trim().slice(0, 60) || 'Mac';
    const eq = listaEquipos();
    const id = Object.keys(eq).find(k => eq[k].nombre === nom) || 'eq' + crypto.randomBytes(3).toString('hex');
    const llave = crypto.randomBytes(32).toString('hex');
    eq[id] = { nombre: nom, huella: huella(llave), alta: new Date().toISOString() };
    escribir(F_EQUIPOS, eq);
    const v = vivos.get(id); if (v?.res) v.res.end();   // si estaba conectado con la llave anterior, fuera
    return json(res, 200, { ok: true, llave, id });
  }
  const eq = equipoDe(req);
  if (!eq) return json(res, 401, { ok: false, error: 'Este Mac no está emparejado (o lo han quitado en Ajustes).' });
  const v = vivo(eq.id);
  if (p === '/escuchar') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    if (v.res) v.res.end();   // una sola conexión por equipo: la nueva manda
    v.res = res; v.enviados = new Set();
    v.version = String(req.headers['x-version'] || '') || null;
    sse(res, 'hola', { version: version(), pausado: !!leer(F_MOTOR, {}).pausado, id: eq.id, nombre: eq.nombre, cancelados: leer(F_CANCELADOS, {}) });
    mandarA(eq.id);
    req.on('close', () => { if (v.res === res) { v.res = null; v.visto = new Date().toISOString(); } });
    return;
  }
  if (p === '/recibido' && req.method === 'POST') {
    const { nombre } = await cuerpo(req, 2048);
    if (/^[\w.-]{5,80}\.json$/.test(String(nombre || ''))) fs.rmSync(path.join(colaDe(eq.id), nombre), { force: true });
    return json(res, 200, { ok: true });
  }
  if (p === '/ultimo' && req.method === 'POST') {
    const d = await cuerpo(req, 8192);
    v.trabajando = d.trabajando ? String(d.trabajando).slice(0, 140) : null;
    if (d.ultimo && typeof d.ultimo === 'object') {
      const u = leer(F_ULTIMOS, {});
      u[eq.id] = { cuando: new Date().toISOString(), pedido: String(d.ultimo.pedido || '').slice(0, 140), tipo: String(d.ultimo.tipo || '').slice(0, 30), bien: !!d.ultimo.bien, texto: String(d.ultimo.texto || '').slice(0, 300) };
      escribir(F_ULTIMOS, u);
    }
    return json(res, 200, { ok: true });
  }
  // Lista de la carpeta «Brutos» del Mac (los brutos que se editan allí no se suben a Drive). Solo en memoria: el Mac la
  // manda al conectarse, cuando cambia algo en la carpeta y cuando la web pide «Actualizar lista».
  if (p === '/brutos' && req.method === 'POST') {
    const d = await cuerpo(req, 262144);
    const lista = (Array.isArray(d.lista) ? d.lista : []).slice(0, 500).map(x => ({
      nombre: String(x?.nombre || '').replace(/[\x00-\x1f/\\]/g, '').slice(0, 200), tamano: Math.max(0, +x?.tamano || 0), modificado: String(x?.modificado || '').slice(0, 40),
      duracion: +x?.duracion || null, ancho: +x?.ancho || null, alto: +x?.alto || null })).filter(x => x.nombre);
    v.brutos = { carpeta: String(d.carpeta || '').slice(0, 300), lista, t: Date.now() };
    return json(res, 200, { ok: true });
  }
  if (p === '/token' && req.method === 'POST') {
    const email = cuentaPara(); const a = email && await accesoDe(email);
    if (!a) return json(res, 401, { ok: false, error: 'Google Drive no está conectado (Ajustes del Editor).' });
    return json(res, 200, { ok: true, token: a.token, hasta: a.hasta });
  }
  if (p === '/ajustes') {
    const m = leer(F_MOTOR, {}), d = leer(F_DESTINOS, {}), mios = Object.keys(d).filter(k => d[k] === eq.id);
    return json(res, 200, { ok: true, raiz: m.raiz || null, pausado: !!m.pausado, version: version(), id: eq.id, nombre: eq.nombre, misPedidos: mios, pedidosMac: mios });
  }
  json(res, 404, { ok: false });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/editor/equipo/')) {   // el Mac (sin sesión web: con su llave)
    try { return await rutaEquipo(req, res, url.pathname.slice('/editor/equipo'.length)); }
    catch (e) { console.error(e); return json(res, 500, { ok: false }); }
  }
  if (!url.pathname.startsWith('/editor/api/')) return json(res, 404, { ok: false });
  const p = url.pathname.replace(/^\/editor\/api/, '');
  const usuario = String(req.headers['x-usuario'] || '');
  try {
    if (p === '/estado') {
      const c = cliente(), tokens = leer(F_TOKENS, {}), m = leer(F_MOTOR, {});
      return json(res, 200, { ok: true, usuario, clienteGoogle: !!c, clientId: c ? c.clientId : null,
        conectadas: Object.keys(tokens).filter(e => cuentas().includes(e)), cuentas: cuentas(), motor: { cuenta: cuentaPara(), pausado: !!m.pausado, raiz: m.raiz || null, ultimo: leer(path.join(DIR, 'motor-ultimo.json'), null) },
        avisosEnCola: fs.readdirSync(COLA).filter(f => f.endsWith('.json')).length, equipos: estadoEquipos(), destinos: leer(F_DESTINOS, {}) });
    }
    if (p === '/google/cliente' && req.method === 'POST') {
      const { clientId, clientSecret } = await cuerpo(req);
      if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(String(clientId || '')) || !/^[\w-]{10,100}$/.test(String(clientSecret || '')))
        return json(res, 400, { ok: false, error: 'El ID de cliente o la clave no tienen el formato de Google. Cópialos otra vez.' });
      escribir(F_GOOGLE, { clientId, clientSecret }); accesos.clear();
      return json(res, 200, { ok: true });
    }
    if (p === '/google/conectar') {
      const c = cliente(); if (!c) return json(res, 400, { ok: false, error: 'Falta el ID de cliente de Google (Ajustes).' });
      const estado = crypto.randomBytes(16).toString('hex');
      const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: VUELTA, response_type: 'code', scope: SCOPES, access_type: 'offline', prompt: 'consent select_account', state: estado, include_granted_scopes: 'true' });
      res.writeHead(302, { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, 'Set-Cookie': `editor_g=${estado}; Path=/editor/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600` });
      return res.end();
    }
    if (p === '/google/vuelta') {
      const vuelta = m => { res.writeHead(302, { Location: '/editor/#ajustes?google=' + encodeURIComponent(m), 'Set-Cookie': 'editor_g=; Path=/editor/api/google; Max-Age=0' }); res.end(); };
      if (url.searchParams.get('error')) return vuelta('cancelado');
      if (!url.searchParams.get('state') || url.searchParams.get('state') !== cookies(req).editor_g) return vuelta('caducado');
      const c = cliente(); if (!c) return vuelta('sin-cliente');
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: VUELTA, grant_type: 'authorization_code' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.id_token) return vuelta('error');
      const info = JSON.parse(Buffer.from(d.id_token.split('.')[1], 'base64url'));   // viene directo de Google por HTTPS
      const email = String(info.email || '').toLowerCase();
      if (!info.email_verified || !cuentas().includes(email)) return vuelta('no-permitida:' + email);
      if (!String(d.scope || '').includes('auth/drive')) return vuelta('sin-drive');
      const tokens = leer(F_TOKENS, {});
      tokens[email] = { refresh: d.refresh_token || (tokens[email] || {}).refresh, conectado: new Date().toISOString() };
      escribir(F_TOKENS, tokens);
      accesos.set(email, { token: d.access_token, hasta: Date.now() + d.expires_in * 1000 });
      const m = leer(F_MOTOR, {}); if (!m.cuenta) escribir(F_MOTOR, { ...m, cuenta: email });
      return vuelta('ok:' + email);
    }
    if (p === '/google/token') {
      const email = cuentaPara(); if (!email) return json(res, 401, { ok: false, error: 'Conecta Google Drive en Ajustes.' });
      const a = await accesoDe(email); if (!a) return json(res, 401, { ok: false, error: 'Google ha retirado el permiso. Vuelve a conectar Google Drive en Ajustes.' });
      return json(res, 200, { ok: true, email, token: a.token, hasta: a.hasta });
    }
    if (p === '/google/desconectar' && req.method === 'POST') {
      const { email } = await cuerpo(req); const tokens = leer(F_TOKENS, {});
      if (tokens[email]) { fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(tokens[email].refresh), { method: 'POST' }).catch(() => {}); delete tokens[email]; escribir(F_TOKENS, tokens); accesos.delete(email); }
      return json(res, 200, { ok: true });
    }
    if (p === '/cuentas' && req.method === 'POST') {
      const { lista } = await cuerpo(req);
      const l = [...new Set((Array.isArray(lista) ? lista : []).map(e => String(e).trim().toLowerCase()).filter(emailValido))];
      if (!l.includes('pascual.vila@avania.es')) l.unshift('pascual.vila@avania.es');
      escribir(F_CUENTAS, l); return json(res, 200, { ok: true, cuentas: l });
    }
    if (p === '/motor' && req.method === 'POST') {
      const { pausado, cuenta, raiz } = await cuerpo(req); const m = leer(F_MOTOR, {});
      if (typeof pausado === 'boolean') m.pausado = pausado;
      if (pausado === false) {   // al reactivarlo, lo que esperaba por la pausa vuelve a la cola (y despierta al motor)
        const esp = path.join(DIR, 'avisos-en-espera');
        try { for (const f of fs.readdirSync(esp)) fs.renameSync(path.join(esp, f), path.join(COLA, f)); } catch { }
      }
      if (pausado === false) setImmediate(mandarATodos);
      if (typeof raiz === 'string' && /^[\w-]{10,100}$/.test(raiz)) m.raiz = raiz;
      if (cuenta && leer(F_TOKENS, {})[cuenta]) m.cuenta = cuenta;
      escribir(F_MOTOR, m); return json(res, 200, { ok: true });
    }
    // Aviso de la web: pedido nuevo, aprobación, correcciones… El motor los recoge de esta cola.
    if (p === '/aviso' && req.method === 'POST') {
      const a = await cuerpo(req, 8192);
      const tipo = String(a.tipo || ''), pedido = String(a.pedido || '');
      if (!['pedido', 'aprobacion', 'correcciones', 'estilo', 'reintentar'].includes(tipo) || !/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      const carpetaSalida = String(a.carpetaSalida || '').slice(0, 100);
      if (canceladoP(pedido, carpetaSalida)) return json(res, 409, { ok: false, error: 'Este pedido está cancelado. Para retomarlo, usa «Duplicar pedido».' });
      if (esMotor(a.motor)) fijarDestino(pedido, carpetaSalida, a.motor);   // el pedido nuevo dice dónde se edita
      const motor = encolar({ tipo, pedido, carpetaSalida, usuario, cuando: new Date().toISOString() });
      return json(res, 200, { ok: true, motor, aviso: motor ? ultimoAviso : null });
    }
    // Retirar de la cola un pedido que aún no ha empezado (7-dic, interruptor «Procesar» del tablero): no lo cancela, solo lo
    // saca de las colas (y de la espera por pausa) para que vuelva a «Enviados». Si un Mac ya lo ha recibido, no se puede.
    if (p === '/retirar' && req.method === 'POST') {
      const a = await cuerpo(req, 4096);
      const pedido = String(a.pedido || ''), salidaId = String(a.carpetaSalida || '');
      if (!/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      const es = av => av && av.tipo === 'pedido' && (av.pedido === pedido || (salidaId && av.carpetaSalida === salidaId));
      let quitados = 0, recibido = false;
      for (const m of colas()) for (const f of enCola(m)) {
        const av = leer(path.join(colaDe(m), f), null); if (!es(av)) continue;
        if (m !== 'servidor' && vivos.get(m)?.enviados?.has(f)) { recibido = true; continue; }
        fs.rmSync(path.join(colaDe(m), f), { force: true }); quitados++;
      }
      const esp = path.join(DIR, 'avisos-en-espera');
      let l = []; try { l = fs.readdirSync(esp).filter(x => x.endsWith('.json')); } catch { }
      for (const f of l) if (es(leer(path.join(esp, f), null))) { fs.rmSync(path.join(esp, f), { force: true }); quitados++; }
      return json(res, 200, { ok: true, quitados, recibido });
    }
    // Cancelar un pedido: fuera de todas las colas, y el motor que lo esté editando para (vigila cancelados.json / aviso a los Mac)
    if (p === '/cancelar' && req.method === 'POST') {
      const a = await cuerpo(req, 4096);
      const pedido = String(a.pedido || ''), salidaId = String(a.carpetaSalida || '');
      if (!/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      const c = leer(F_CANCELADOS, {}), cuando = new Date().toISOString();
      c[pedido] = cuando; if (/^[\w-]{10,100}$/.test(salidaId)) c['s:' + salidaId] = cuando;
      const claves = Object.keys(c).sort((x, y) => c[x] < c[y] ? -1 : 1); for (const k of claves.slice(0, Math.max(0, claves.length - 400))) delete c[k];   // que no crezca sin fin
      escribir(F_CANCELADOS, c);
      let quitados = 0;
      for (const dir of [...colas().map(colaDe), path.join(DIR, 'avisos-en-espera')]) {
        let l = []; try { l = fs.readdirSync(dir).filter(x => x.endsWith('.json')); } catch { }
        for (const f of l) { const av = leer(path.join(dir, f), null); if (av && (av.pedido === pedido || (salidaId && av.carpetaSalida === salidaId))) { fs.rmSync(path.join(dir, f), { force: true }); quitados++; } }
      }
      for (const v of vivos.values()) if (v.res) sse(v.res, 'cancelar', { pedido, carpetaSalida: salidaId });
      // Limpieza: cada motor (servidor y Macs) borra su carpeta de trabajo del pedido; el primero manda a la papelera las intermedias
      for (const m of colas()) {
        fs.mkdirSync(colaDe(m), { recursive: true });
        escribir(path.join(colaDe(m), nombreAviso()), { tipo: 'cancelar', pedido, carpetaSalida: /^[\w-]{10,100}$/.test(salidaId) ? salidaId : '', usuario, cuando });
        if (m !== 'servidor') mandarA(m);
      }
      return json(res, 200, { ok: true, quitados });
    }
    // Eliminar un pedido cancelado y todos sus rastros fuera de Drive (Pascual, 5-dic). Drive lo borra la web con el permiso del usuario.
    // GET = qué hay (para la confirmación) · POST = borrar: colas, destinos, cancelados, revisiones del Revisor y aviso «eliminar»
    // a cada motor (servidor y Macs) para que borren su carpeta de trabajo.
    if (p === '/eliminar') {
      const a = req.method === 'POST' ? await cuerpo(req, 4096) : Object.fromEntries(url.searchParams);
      const pedido = String(a.pedido || ''), salidaId = /^[\w-]{10,100}$/.test(String(a.carpetaSalida || '')) ? String(a.carpetaSalida) : '';
      if (!/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      const c = leer(F_CANCELADOS, {});
      const cancelado = !!(c[pedido] || (salidaId && c['s:' + salidaId]));
      const esDe = av => av && (av.pedido === pedido || (salidaId && av.carpetaSalida === salidaId));
      const dirs = [...colas().map(colaDe), ...['avisos-en-espera', 'avisos-fallidos'].map(d => path.join(DIR, d))];
      const enColas = [];
      for (const dir of dirs) { let l = []; try { l = fs.readdirSync(dir).filter(x => x.endsWith('.json')); } catch { } for (const f of l) if (esDe(leer(path.join(dir, f), null))) enColas.push(path.join(dir, f)); }
      let sql = null; try { sql = await base(); } catch { }
      const revs = sql && salidaId ? await sql`select propietario, id from revisiones where not borrado and datos->'pedido'->>'salidaId' = ${salidaId}` : [];
      const eqs = listaEquipos();
      if (req.method === 'GET') return json(res, 200, { ok: true, cancelado, revisiones: revs.length, avisos: enColas.length, sinBase: !sql,
        equipos: Object.entries(eqs).map(([id, e]) => ({ id, nombre: e.nombre, conectado: !!vivos.get(id)?.res })) });
      if (req.method !== 'POST') return json(res, 405, { ok: false });
      if (!cancelado) return json(res, 409, { ok: false, error: 'Solo se pueden eliminar pedidos cancelados. Cancélalo primero.' });
      for (const f of enColas) fs.rmSync(f, { force: true });
      // Revisiones del Revisor: se vacían y quedan marcadas como borradas (así ningún navegador las vuelve a subir y cada uno borra su copia)
      if (revs.length) await sql`update revisiones set datos = '{}'::jsonb, borrado = true, actualizado = ${Date.now()}, cambiado = now(), usuario = ${usuario || null} where not borrado and datos->'pedido'->>'salidaId' = ${salidaId}`;
      const d = leer(F_DESTINOS, {}); delete d[pedido]; if (salidaId) delete d['s:' + salidaId]; escribir(F_DESTINOS, d);
      { const c2 = leer(F_CANCELADOS, {}); delete c2[pedido]; if (salidaId) delete c2['s:' + salidaId]; escribir(F_CANCELADOS, c2); }
      for (const f of [F_ULTIMOS, path.join(DIR, 'motor-ultimo.json'), path.join(DIR, 'motor-ultimo-mac.json')]) {
        const x = leer(f, null); if (!x) continue;
        if (x.pedido === pedido) fs.rmSync(f, { force: true });
        else if (f === F_ULTIMOS) { let cambia = false; for (const k of Object.keys(x)) if (x[k]?.pedido === pedido) { delete x[k]; cambia = true; } if (cambia) escribir(f, x); }
      }
      const cuando = new Date().toISOString();
      for (const m of colas()) {
        fs.mkdirSync(colaDe(m), { recursive: true });
        escribir(path.join(colaDe(m), nombreAviso()), { tipo: 'eliminar', pedido, carpetaSalida: salidaId, usuario, cuando });
        if (m !== 'servidor') mandarA(m);
      }
      return json(res, 200, { ok: true, revisiones: revs.length, avisos: enColas.length, equipos: Object.values(eqs).map(e => e.nombre) });
    }
    if (p === '/video-version' && req.method === 'GET') {
      const salidaId = String(url.searchParams.get('salidaId') || ''), version = String(url.searchParams.get('version') || '');
      if (!/^[\w-]{10,100}$/.test(salidaId) || !/^v?\d{1,3}$/i.test(version)) return json(res, 400, { ok: false });
      try { const r = await videoDeVersion(salidaId, version); return json(res, 200, { ok: !r.error, ...r }); }
      catch (e) { return json(res, 200, { ok: false, error: 'drive', detalle: String(e.message || e).slice(0, 200) }); }
    }
    if (p === '/seguimiento' && req.method === 'GET') {
      const salidaId = String(url.searchParams.get('salidaId') || ''), pedido = String(url.searchParams.get('pedido') || '');
      if (!/^[\w-]{10,100}$/.test(salidaId)) return json(res, 400, { ok: false });
      const av = dondeAviso(String(url.searchParams.get('aviso') || ''));
      const m = av.motor || destinoDe(pedido, salidaId), eq = m !== 'servidor' ? listaEquipos()[m] : null, v = eq ? vivos.get(m) : null;
      const trabS = leer(path.join(DIR, 'motor-trabajando.json'), null);   // lo escribe el motor del servidor mientras atiende un aviso
      const trabajando = eq ? (v?.trabajando || null) : (trabS && Date.now() - Date.parse(trabS.desde || 0) < 6 * 3600e3 ? trabS.pedido : null);
      let estado = null, sinDrive = false;
      try { estado = await estadoDeDrive(salidaId); if (!estado) sinDrive = !cuentaPara(); } catch { }
      return json(res, 200, { ok: true, ...av, motor: m, nombreMotor: eq ? eq.nombre : 'el servidor', conectado: eq ? !!v?.res : true,
        pausado: !!leer(F_MOTOR, {}).pausado, trabajando, esEste: !!trabajando && trabajando === pedido, cancelado: canceladoP(pedido, salidaId), estado, sinDrive });
    }
    // Brutos de la carpeta «Brutos» de un Mac. Con refrescar=1 se le pide que la vuelva a leer (espera hasta 4 s)
    if (p === '/equipo-brutos' && req.method === 'GET') {
      const id = String(url.searchParams.get('id') || '');
      if (!listaEquipos()[id]) return json(res, 404, { ok: false, error: 'Ese equipo no existe.' });
      const v = vivo(id);
      if (url.searchParams.get('refrescar') && v.res) {
        const antes = v.brutos?.t || 0; sse(v.res, 'brutos', {});
        for (let i = 0; i < 20 && (v.brutos?.t || 0) === antes; i++) await new Promise(r => setTimeout(r, 200));
      }
      return json(res, 200, { ok: true, conectado: !!v.res, carpeta: v.brutos?.carpeta || null, lista: v.brutos?.lista || null, t: v.brutos?.t || null });
    }
    // Cambiar de motor un pedido (servidor ↔ un Mac): lo que esperaba en la otra cola pasa a esta
    if (p === '/destino' && req.method === 'POST') {
      const a = await cuerpo(req, 4096);
      const pedido = String(a.pedido || ''), salidaId = String(a.carpetaSalida || '');
      if (!esMotor(a.motor) || !/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      fijarDestino(pedido, /^[\w-]{10,100}$/.test(salidaId) ? salidaId : '', a.motor);
      return json(res, 200, { ok: true, movidos: pasarCola(pedido, salidaId, a.motor) });
    }
    // Emparejar un Mac: código de un solo uso (15 min) que se teclea en el Mac al instalar el motor
    if (p === '/equipos/codigo' && req.method === 'POST') {
      const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const c = [...crypto.randomBytes(8)].map(b => ABC[b % 32]).join('');
      codigos.clear(); codigos.set(c, { hasta: Date.now() + 15 * 60e3, intentos: 0 });
      return json(res, 200, { ok: true, codigo: c.slice(0, 4) + '-' + c.slice(4), minutos: 15 });
    }
    if (p === '/equipos/quitar' && req.method === 'POST') {
      const { id } = await cuerpo(req, 1024);
      quitarEquipo(String(id || ''));
      return json(res, 200, { ok: true });
    }
    // Archivo para insertar de una corrección del Revisor (7-dic: diapositivas, capturas, vídeos…) → correcciones/ del pedido.
    // El cuerpo es el archivo tal cual; se pasa a Drive por trozos (subida reanudable), sin guardarlo aquí.
    if (p === '/correcciones/archivo' && req.method === 'POST') {
      const salidaId = String(url.searchParams.get('salidaId') || ''), nombre = String(url.searchParams.get('nombre') || '').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 180);
      const tam = +req.headers['content-length'] || 0, tipo = String(req.headers['content-type'] || 'application/octet-stream').slice(0, 120);
      if (!/^[\w-]{10,100}$/.test(salidaId) || !nombre || !tam) return json(res, 400, { ok: false, error: 'Faltan datos.' });
      if (tam > 2e9) return json(res, 413, { ok: false, error: 'El archivo pasa de 2 GB.' });
      const email = cuentaPara(), a = email && await accesoDe(email);
      if (!a) return json(res, 401, { ok: false, error: 'Google Drive no está conectado (Ajustes del Editor).' });
      const H = { Authorization: 'Bearer ' + a.token };
      const carpeta = await carpetaCorrecciones(salidaId, H);
      if (!carpeta) return json(res, 502, { ok: false, error: 'No he podido crear la carpeta en Drive.' });
      // ¿Ya está (reenvío)? Se sustituye su contenido en vez de duplicarlo
      const q = encodeURIComponent(`'${carpeta}' in parents and name='${nombre.replace(/['\\]/g, '\\$&')}' and trashed=false`);
      const ya = (await (await fetch(`${GAPI}/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: H })).json().catch(() => ({}))).files?.[0]?.id;
      const ini = await fetch(ya ? `${GAPI}/upload/drive/v3/files/${ya}?uploadType=resumable&supportsAllDrives=true` : `${GAPI}/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true`, {
        method: ya ? 'PATCH' : 'POST', headers: { ...H, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(tam) },
        body: JSON.stringify(ya ? {} : { name: nombre, parents: [carpeta] }) });
      const destino = ini.headers.get('location');
      if (!ini.ok || !destino) return json(res, 502, { ok: false, error: 'Drive no ha aceptado la subida.' });
      const r = await fetch(destino, { method: 'PUT', headers: { 'Content-Type': tipo, 'Content-Length': String(tam) }, body: Readable.toWeb(req), duplex: 'half' }).catch(e => ({ ok: false, status: 0, e }));
      if (!r.ok) return json(res, 502, { ok: false, error: 'No se ha podido subir a Drive' + (r.status ? ` (${r.status})` : '') + '. Vuelve a intentarlo.' });
      const f = await r.json().catch(() => ({}));
      return json(res, 200, { ok: true, id: f.id || ya, nombre });
    }
    // Aprobar una versión (8-dic, Pascual): copia el vídeo a «12 Definitivos/<cliente>/<nombre>.mp4» (copia dentro de Drive,
    // sin bajarlo) y lo apunta en aprobado.json de la salida. Si se aprueba otra versión, la copia anterior va a la papelera.
    if (p === '/aprobar' && req.method === 'POST') {
      const d = await cuerpo(req, 8192);
      const salidaId = String(d.salidaId || ''), version = String(d.version ?? '');
      if (!/^[\w-]{10,100}$/.test(salidaId) || !/^v?\d{1,3}$/i.test(version)) return json(res, 400, { ok: false, error: 'Faltan datos.' });
      const email = cuentaPara(), a = email && await accesoDe(email);
      if (!a) return json(res, 401, { ok: false, error: 'Google Drive no está conectado (Ajustes del Editor).' });
      const raiz = leer(F_MOTOR, {}).raiz;
      if (!raiz) return json(res, 409, { ok: false, error: 'Falta elegir la carpeta raíz «Avania Reels» en Ajustes del Editor.' });
      const H = { Authorization: 'Bearer ' + a.token }, Q = '&supportsAllDrives=true&includeItemsFromAllDrives=true';
      const esc = t => String(t).replace(/['\\]/g, '\\$&');
      const buscar = async (padre, nombre, carpeta = false) => {
        const q = encodeURIComponent(`'${padre}' in parents and name='${esc(nombre)}' and trashed=false${carpeta ? " and mimeType='application/vnd.google-apps.folder'" : ''}`);
        return (await (await fetch(`${GAPI}/drive/v3/files?q=${q}&fields=files(id,name)${Q}`, { headers: H })).json().catch(() => ({}))).files?.[0] || null;
      };
      const leerJ = async id => { const r = await fetch(`${GAPI}/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: H }); return r.ok ? r.json().catch(() => null) : null; };
      const carpeta = async (padre, nombre) => (await buscar(padre, nombre, true))?.id || (await (await fetch(`${GAPI}/drive/v3/files?fields=id&supportsAllDrives=true`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre, mimeType: 'application/vnd.google-apps.folder', parents: [padre] }) })).json()).id;
      const v = await videoDeVersion(salidaId, version);
      if (v.error) return json(res, 404, { ok: false, error: v.error === 'sin-version' ? `El pedido no tiene la versión ${version} en Drive.` : 'No encuentro el vídeo de esa versión en Drive.' });
      // Nombre y cliente: pedido.json de la salida (lo actualiza «Cambiar nombre»), si no estado.json
      const pj = await buscar(salidaId, 'pedido.json'), ej = await buscar(salidaId, 'estado.json');
      const info = (pj && await leerJ(pj.id)) || (ej && await leerJ(ej.id)) || {};
      const limpio = t => String(t || '').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 150);
      const cliente = limpio(info.cliente) || 'Sin cliente', nombre = limpio(info.nombre) || 'Vídeo';
      // Carpeta «Definitivos»: la de ajustes.json (rutas.definitivos) o «12 Definitivos» dentro de la raíz
      const aj = await (async () => { const f = await buscar(raiz, 'ajustes.json'); return f ? (await leerJ(f.id)) || {} : {}; })();
      const r = aj.rutas?.definitivos || {};
      let defId = r.tipo !== 'local' && r.id;
      if (!defId) { defId = raiz; for (const parte of String(r.ruta || 'Avania Reels/12 Definitivos').split('/').filter(Boolean).slice(1)) defId = await carpeta(defId, parte); }
      const cli = await carpeta(defId, cliente);
      // La copia anterior de este pedido (otra versión aprobada antes) va a la papelera
      const af = await buscar(salidaId, 'aprobado.json'), antes = af ? await leerJ(af.id) : null;
      if (antes?.definitivoId) await fetch(`${GAPI}/drive/v3/files/${antes.definitivoId}?supportsAllDrives=true`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }).catch(() => {});
      const ext = (String(v.archivo || '').match(/\.(\w{2,4})$/) || [, 'mp4'])[1];
      let final = `${nombre}.${ext}`;
      if (await buscar(cli, final)) final = `${nombre} (${new Date().toISOString().slice(0, 10)}).${ext}`;
      const c = await fetch(`${GAPI}/drive/v3/files/${v.id}/copy?supportsAllDrives=true&fields=id,name`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: final, parents: [cli] }) });
      if (!c.ok) return json(res, 502, { ok: false, error: 'Drive no ha dejado copiar el vídeo a Definitivos. Vuelve a intentarlo.' });
      const copia = await c.json();
      const n = Number(version.replace(/^v/i, ''));
      const ap = { version: n, archivo: v.archivo || null, cuando: new Date().toISOString(), usuario, definitivoId: copia.id, carpetaId: cli, nombre: final, ruta: `${String(r.ruta || 'Avania Reels/12 Definitivos')}/${cliente}/${final}` };
      const b = 'frontera' + crypto.randomBytes(8).toString('hex');
      const cuerpoM = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(af ? {} : { name: 'aprobado.json', parents: [salidaId] })}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(ap, null, 2)}\r\n--${b}--`;
      await fetch(af ? `${GAPI}/upload/drive/v3/files/${af.id}?uploadType=multipart&supportsAllDrives=true` : `${GAPI}/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true`, { method: af ? 'PATCH' : 'POST', headers: { ...H, 'Content-Type': 'multipart/related; boundary=' + b }, body: Buffer.from(cuerpoM, 'utf8') }).catch(() => {});
      return json(res, 200, { ok: true, ...ap });
    }
    // Correcciones del Revisor → carpeta correcciones/ del pedido en Drive, y aviso al motor
    if (p === '/correcciones' && req.method === 'POST') {
      const d = await cuerpo(req, 3 * 1024 * 1024);
      const salidaId = String(d.salidaId || ''), base = String(d.nombre || 'Correcciones').replace(/[\\/:*?"<>|]/g, '-').slice(0, 150);
      if (!/^[\w-]{10,100}$/.test(salidaId) || typeof d.md !== 'string') return json(res, 400, { ok: false, error: 'Faltan datos.' });
      const email = cuentaPara(), a = email && await accesoDe(email);
      if (!a) return json(res, 401, { ok: false, error: 'Google Drive no está conectado (Ajustes del Editor).' });
      const H = { Authorization: 'Bearer ' + a.token };
      const carpeta = await carpetaCorrecciones(salidaId, H);
      if (!carpeta) return json(res, 502, { ok: false, error: 'No he podido crear la carpeta en Drive.' });
      const subir = async (nombre, tipo, contenido) => {
        const b = 'frontera' + crypto.randomBytes(8).toString('hex');
        const cuerpoM = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nombre, parents: [carpeta] })}\r\n--${b}\r\nContent-Type: ${tipo}\r\n\r\n${contenido}\r\n--${b}--`;
        const x = await fetch(GAPI + '/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name', { method: 'POST', headers: { ...H, 'Content-Type': 'multipart/related; boundary=' + b }, body: Buffer.from(cuerpoM, 'utf8') });
        if (!x.ok) throw new Error('drive ' + x.status);
      };
      const sello = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', 'h');
      await subir(`${base} (${sello}).md`, 'text/markdown; charset=UTF-8', d.md);
      if (d.json) await subir(`${base} (${sello}).json`, 'application/json; charset=UTF-8', JSON.stringify(d.json, null, 2));
      const motor = encolar({ tipo: 'correcciones', pedido: String(d.pedido || '').slice(0, 140), carpetaSalida: salidaId, usuario, cuando: new Date().toISOString() });
      return json(res, 200, { ok: true, motor, aviso: motor ? ultimoAviso : null, cancelado: !motor });
    }
    // Revisiones del Revisor: cada usuario las suyas (23-dic, columna propietario = el email de la sesión; deploy/sql/003).
    if (p.startsWith('/revisiones') && !usuario) return json(res, 401, { ok: false, error: 'Sin usuario.' });
    if (p === '/revisiones' && req.method === 'GET' && url.searchParams.has('borradas')) {
      const sql = await base();
      const filas = await sql`select id, actualizado from revisiones where borrado and propietario = ${usuario} order by cambiado desc limit 2000`;
      return json(res, 200, { ok: true, borradas: filas.map(r => [r.id, Number(r.actualizado)]) });
    }
    if (p === '/revisiones' && req.method === 'GET') {
      const sql = await base();
      const filas = await sql`select id, datos, actualizado, borrado from revisiones where not borrado and propietario = ${usuario} order by actualizado desc limit 2000`;
      return json(res, 200, { ok: true, revisiones: filas.map(resumenRev) });
    }
    // Borrar varias a la vez (23-dic: «Borrar seleccionadas» / todas las terminadas)
    if (p === '/revisiones/borrar' && req.method === 'POST') {
      const d = await cuerpo(req, 200_000);
      const ids = (Array.isArray(d.ids) ? d.ids : []).map(String).filter(x => ID_REV.test(x)).slice(0, 2000);
      if (!ids.length) return json(res, 400, { ok: false, error: 'No hay revisiones que borrar.' });
      const sql = await base();
      const filas = await sql`update revisiones set datos = '{}'::jsonb, borrado = true, actualizado = ${Date.now()}, cambiado = now(), usuario = ${usuario}
        where propietario = ${usuario} and id in ${sql(ids)} returning id`;
      return json(res, 200, { ok: true, borradas: filas.length });
    }
    const mr = p.match(/^\/revisiones\/([^/]+)$/);
    if (mr) {
      const id = mr[1];
      if (!ID_REV.test(id)) return json(res, 400, { ok: false });
      const sql = await base();
      if (req.method === 'GET') {
        const [r] = await sql`select datos, actualizado, borrado from revisiones where propietario = ${usuario} and id = ${id}`;
        return json(res, 200, { ok: true, revision: r && !r.borrado ? { ...r.datos, actualizado: Number(r.actualizado) } : null, borrado: !!r?.borrado, borradoEn: r?.borrado ? Number(r.actualizado) : null });
      }
      if (req.method === 'PUT') {
        const d = await cuerpo(req, 3_500_000);
        const rec = d.revision;
        if (!rec || rec.id !== id || !Array.isArray(rec.anotaciones) || !Number.isFinite(Number(rec.actualizado))) return json(res, 400, { ok: false, error: 'Revisión no válida.' });
        const act = Math.round(Number(rec.actualizado));
        // Solo se guarda si es igual o más nueva que la del servidor (y no resucita una borrada más tarde)
        const [r] = await sql`
          insert into revisiones (propietario, id, datos, actualizado, usuario) values (${usuario}, ${id}, ${sql.json(rec)}, ${act}, ${usuario})
          on conflict (propietario, id) do update set datos = excluded.datos, actualizado = excluded.actualizado, usuario = excluded.usuario, borrado = false, cambiado = now()
            where excluded.actualizado >= revisiones.actualizado
          returning actualizado`;
        return json(res, 200, { ok: true, guardada: !!r });
      }
      if (req.method === 'DELETE') {
        await sql`update revisiones set datos = '{}'::jsonb, borrado = true, actualizado = ${Date.now()}, cambiado = now(), usuario = ${usuario} where propietario = ${usuario} and id = ${id}`;
        return json(res, 200, { ok: true });
      }
      return json(res, 405, { ok: false });
    }
    // Ajustes del navegador (clientes, librerías, últimos valores) en Postgres: los mismos en cualquier ordenador.
    if (p === '/ajustes' && req.method === 'GET') {
      const sql = await base();
      const filas = await sql`select clave, valor, actualizado from ajustes`;
      return json(res, 200, { ok: true, ajustes: Object.fromEntries(filas.map(f => [f.clave, { v: f.valor, t: Number(f.actualizado) }])) });
    }
    const ma = p.match(/^\/ajustes\/([a-z]+)$/);
    if (ma && req.method === 'PUT') {
      const clave = ma[1];
      if (!CLAVES_AJUSTES.has(clave)) return json(res, 400, { ok: false });
      const d = await cuerpo(req, 3_500_000), t = Math.round(Number(d.t));
      if (d.v === undefined || !Number.isFinite(t)) return json(res, 400, { ok: false, error: 'Ajuste no válido.' });
      const sql = await base();
      const [r] = await sql`
        insert into ajustes (clave, valor, actualizado, usuario) values (${clave}, ${sql.json(d.v)}, ${t}, ${usuario || null})
        on conflict (clave) do update set valor = excluded.valor, actualizado = excluded.actualizado, usuario = excluded.usuario, cambiado = now()
          where excluded.actualizado >= ajustes.actualizado
        returning actualizado`;
      return json(res, 200, { ok: true, guardado: !!r });
    }
    // Ver un vídeo de Drive (corte, muestra, final) en la web, con saltos: el servidor lo pide a Drive con el permiso guardado.
    const mv = p.match(/^\/(?:video|medio)\/([\w-]{10,100})$/);
    if (mv) {
      const email = cuentaPara(), a = email && await accesoDe(email);
      if (!a) return json(res, 401, { ok: false });
      const h = { Authorization: 'Bearer ' + a.token }; if (req.headers.range) h.Range = req.headers.range;
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${mv[1]}?alt=media&supportsAllDrives=true`, { headers: h });
      const out = { 'Cache-Control': 'private, max-age=300', 'Accept-Ranges': 'bytes' };
      for (const k of ['content-type', 'content-length', 'content-range']) if (r.headers.get(k)) out[k] = r.headers.get(k);
      res.writeHead(r.status, out);
      if (!r.body) return res.end();
      const { Readable } = await import('node:stream');
      // Si se cierra o se salta el vídeo, se corta el trozo con destroy(): cancelar el body bloqueado daba una promesa rechazada que tiraba el servicio
      const flujo = Readable.fromWeb(r.body).on('error', () => res.destroy());
      flujo.pipe(res);
      req.on('close', () => flujo.destroy());
      return;
    }
    json(res, 404, { ok: false });
  } catch (e) { console.error(e); json(res, 500, { ok: false, error: 'Fallo del servidor del editor.' }); }
}).listen(PUERTO, () => console.log(`editor escuchando en :${PUERTO}`));
