// Avania Reels · Editor · servicio del servidor (contenedor avania-reels-editor). Sin dependencias.
// - Conexión con Google Drive: inicio de sesión con Google (solo cuentas permitidas), guarda el permiso
//   (refresh token) en /datos (fuera de git) y da al navegador accesos de 1 hora para hablar con Drive.
// - Recibe los avisos de la web («pedido enviado», «aprobado»…) y despierta al motor (cola, uno a la vez).
// Todo va detrás de la sesión de reels.goavania.com (nginx auth_request); la cabecera X-Usuario la pone nginx.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PUERTO = 3001;
const DIR = '/datos';
const F_GOOGLE = path.join(DIR, 'google-cliente.json');   // { clientId, clientSecret } (lo pega Pascual en Ajustes)
const F_TOKENS = path.join(DIR, 'google-tokens.json');    // { email: { refresh, conectado } }
const F_CUENTAS = path.join(DIR, 'cuentas.json');         // cuentas de Google permitidas
const F_MOTOR = path.join(DIR, 'motor.json');             // { cuenta, pausado }
const COLA = path.join(DIR, 'avisos');                    // avisos recibidos (los atiende el motor)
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

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/^\/editor\/api/, '');
  const usuario = String(req.headers['x-usuario'] || '');
  try {
    if (p === '/estado') {
      const c = cliente(), tokens = leer(F_TOKENS, {}), m = leer(F_MOTOR, {});
      return json(res, 200, { ok: true, usuario, clienteGoogle: !!c, clientId: c ? c.clientId : null,
        conectadas: Object.keys(tokens).filter(e => cuentas().includes(e)), cuentas: cuentas(), motor: { cuenta: cuentaPara(), pausado: !!m.pausado, raiz: m.raiz || null, ultimo: leer(path.join(DIR, 'motor-ultimo.json'), null) },
        avisosEnCola: fs.readdirSync(COLA).filter(f => f.endsWith('.json')).length });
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
      if (typeof raiz === 'string' && /^[\w-]{10,100}$/.test(raiz)) m.raiz = raiz;
      if (cuenta && leer(F_TOKENS, {})[cuenta]) m.cuenta = cuenta;
      escribir(F_MOTOR, m); return json(res, 200, { ok: true });
    }
    // Aviso de la web: pedido nuevo, aprobación, correcciones… El motor los recoge de esta cola.
    if (p === '/aviso' && req.method === 'POST') {
      const a = await cuerpo(req, 8192);
      const tipo = String(a.tipo || ''), pedido = String(a.pedido || '');
      if (!['pedido', 'aprobacion', 'correcciones', 'reintentar'].includes(tipo) || !/^[\w .\-áéíóúñÁÉÍÓÚÑ]{1,140}$/.test(pedido)) return json(res, 400, { ok: false });
      const nombre = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.json`;
      escribir(path.join(COLA, nombre), { tipo, pedido, carpetaSalida: String(a.carpetaSalida || '').slice(0, 100), usuario, cuando: new Date().toISOString() });
      return json(res, 200, { ok: true });
    }
    // Correcciones del Revisor → carpeta correcciones/ del pedido en Drive, y aviso al motor
    if (p === '/correcciones' && req.method === 'POST') {
      const d = await cuerpo(req, 3 * 1024 * 1024);
      const salidaId = String(d.salidaId || ''), base = String(d.nombre || 'Correcciones').replace(/[\\/:*?"<>|]/g, '-').slice(0, 150);
      if (!/^[\w-]{10,100}$/.test(salidaId) || typeof d.md !== 'string') return json(res, 400, { ok: false, error: 'Faltan datos.' });
      const email = cuentaPara(), a = email && await accesoDe(email);
      if (!a) return json(res, 401, { ok: false, error: 'Google Drive no está conectado (Ajustes del Editor).' });
      const H = { Authorization: 'Bearer ' + a.token };
      const q = encodeURIComponent(`'${salidaId}' in parents and name='correcciones' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
      let r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: H });
      let carpeta = (await r.json()).files?.[0]?.id;
      if (!carpeta) {
        r = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'correcciones', mimeType: 'application/vnd.google-apps.folder', parents: [salidaId] }) });
        if (!r.ok) return json(res, 502, { ok: false, error: 'No he podido crear la carpeta en Drive.' });
        carpeta = (await r.json()).id;
      }
      const subir = async (nombre, tipo, contenido) => {
        const b = 'frontera' + crypto.randomBytes(8).toString('hex');
        const cuerpoM = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nombre, parents: [carpeta] })}\r\n--${b}\r\nContent-Type: ${tipo}\r\n\r\n${contenido}\r\n--${b}--`;
        const x = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name', { method: 'POST', headers: { ...H, 'Content-Type': 'multipart/related; boundary=' + b }, body: Buffer.from(cuerpoM, 'utf8') });
        if (!x.ok) throw new Error('drive ' + x.status);
      };
      const sello = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', 'h');
      await subir(`${base} (${sello}).md`, 'text/markdown; charset=UTF-8', d.md);
      if (d.json) await subir(`${base} (${sello}).json`, 'application/json; charset=UTF-8', JSON.stringify(d.json, null, 2));
      escribir(path.join(COLA, `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.json`), { tipo: 'correcciones', pedido: String(d.pedido || '').slice(0, 140), carpetaSalida: salidaId, usuario, cuando: new Date().toISOString() });
      return json(res, 200, { ok: true });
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
      Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
      req.on('close', () => { try { r.body.cancel(); } catch { } });
      return;
    }
    json(res, 404, { ok: false });
  } catch (e) { console.error(e); json(res, 500, { ok: false, error: 'Fallo del servidor del editor.' }); }
}).listen(PUERTO, () => console.log(`editor escuchando en :${PUERTO}`));
