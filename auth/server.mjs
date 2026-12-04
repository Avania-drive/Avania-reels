// Acceso de Avania Reels · Revisor: pantalla de entrada con email y contraseña (como Avania Setex) y sesión de 30 días.
// La contraseña no se guarda aquí: la comprueba nginx con su fichero de claves (servidor interno :8081).
// Sin dependencias. Corre en el contenedor avania-reels-acceso.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PUERTO = 3000;
const DIAS = 30;
const COOKIE = 'revisor_sesion';
const FICHERO_SECRETO = '/datos/sesion.key';
const COMPROBAR = 'http://web:8081/comprobar';

let secreto;
try { secreto = fs.readFileSync(FICHERO_SECRETO); } catch {
  secreto = crypto.randomBytes(32);
  fs.writeFileSync(FICHERO_SECRETO, secreto, { mode: 0o600 });
}

const firma = p => crypto.createHmac('sha256', secreto).update(p).digest('base64url');
function crearSesion(email) {
  const p = Buffer.from(JSON.stringify({ e: email, x: Date.now() + DIAS * 864e5 })).toString('base64url');
  return `${p}.${firma(p)}`;
}
function leerSesion(tok) {
  if (!tok) return null;
  const [p, s] = tok.split('.');
  if (!p || !s) return null;
  const ok = firma(p);
  if (s.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(ok))) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url')); return d.x > Date.now() ? d : null; } catch { return null; }
}
function cookies(req) {
  const o = {};
  for (const c of (req.headers.cookie || '').split(';')) { const i = c.indexOf('='); if (i > 0) o[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim()); }
  return o;
}

// Freno a quien prueba contraseñas: 8 fallos en 15 minutos por IP
const fallos = new Map();
const recientes = ip => (fallos.get(ip) || []).filter(t => Date.now() - t < 15 * 6e4);
setInterval(() => { for (const [ip] of fallos) if (!recientes(ip).length) fallos.delete(ip); }, 6e5).unref();

async function claveCorrecta(email, clave) {
  try {
    const r = await fetch(COMPROBAR, { headers: { Authorization: 'Basic ' + Buffer.from(`${email}:${clave}`).toString('base64') } });
    return r.status === 200;
  } catch { return false; }
}

function json(res, codigo, datos, extra = {}) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(JSON.stringify(datos));
}
function cuerpo(req) {
  return new Promise(ok => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 4096) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } });
    req.on('error', () => ok({}));
  });
}

const cookieSesion = tok => `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS * 86400}`;
const cookieFuera = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const sesion = leerSesion(cookies(req)[COOKIE]);

  if (url.pathname === '/acceso/comprobar') { res.writeHead(sesion ? 204 : 401, sesion ? { 'X-Usuario': sesion.e } : {}); return res.end(); }
  if (url.pathname === '/acceso/yo') return sesion ? json(res, 200, { ok: true, email: sesion.e }) : json(res, 401, { ok: false });

  if (url.pathname === '/acceso/entrar' && req.method === 'POST') {
    const ip = String(req.headers['x-cliente'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    if (recientes(ip).length >= 8) return json(res, 429, { ok: false, error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' });
    const { email, password } = await cuerpo(req);
    const mail = String(email || '').trim().toLowerCase();
    if (!mail || !password || mail.includes(':') || mail.length > 200 || String(password).length > 500) return json(res, 400, { ok: false, error: 'Escribe tu email y tu contraseña.' });
    if (await claveCorrecta(mail, String(password))) {
      fallos.delete(ip);
      return json(res, 200, { ok: true }, { 'Set-Cookie': cookieSesion(crearSesion(mail)) });
    }
    fallos.set(ip, [...recientes(ip), Date.now()]);
    await new Promise(r => setTimeout(r, 600));
    return json(res, 401, { ok: false, error: 'Email o contraseña incorrectos.' });
  }

  if (url.pathname === '/acceso/salir' && req.method === 'POST') return json(res, 200, { ok: true }, { 'Set-Cookie': cookieFuera });

  json(res, 404, { ok: false });
}).listen(PUERTO, () => console.log(`acceso escuchando en :${PUERTO}`));
