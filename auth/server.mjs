// Acceso de Avania Reels: pantalla de entrada con email y contraseña (como Avania Setex), sesión de 30 días y, desde el 23-dic
// (pedido de Pascual), administración de usuarios con permiso por app (Editor y Revisor).
//  - Propietario: quien entra con el fichero de claves de nginx (/etc/avania-reels/htpasswd, lo comprueba nginx en :8081; aquí no se lee).
//    Tiene siempre todo: las dos apps y la administración. Sus sesiones no llevan «u».
//  - Usuarios dados de alta en la página «Usuarios»: /datos/usuarios.json (solo root). Contraseña con scrypt; nunca en claro.
//    Se les da un enlace de un solo uso (7 días) para crear su contraseña. Sus sesiones llevan «u» y la versión de su contraseña:
//    al desactivarlos, borrarlos o cambiar la contraseña, la sesión deja de valer en la siguiente petición.
// nginx pregunta en cada página y función: /acceso/comprobar?app=editor|revisor|admin|alguna → 204 (sí), 401 (sin sesión) o 403 (sin permiso).
// Sin dependencias. Corre en el contenedor avania-reels-acceso.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PUERTO = 3000;
const DIAS = 30;
const COOKIE = 'revisor_sesion';
const FICHERO_SECRETO = '/datos/sesion.key';
const FICHERO_USUARIOS = '/datos/usuarios.json';
const COMPROBAR = 'http://web:8081/comprobar';
const DIAS_ENLACE = 7;
const APPS = ['editor', 'revisor'];
const CLAVE_MIN = 10;

let secreto;
try { secreto = fs.readFileSync(FICHERO_SECRETO); } catch {
  secreto = crypto.randomBytes(32);
  fs.writeFileSync(FICHERO_SECRETO, secreto, { mode: 0o600 });
}

// ---------- Usuarios ----------
let usuarios = [];
try { usuarios = JSON.parse(fs.readFileSync(FICHERO_USUARIOS, 'utf8')).usuarios || []; } catch (e) { if (e.code !== 'ENOENT') console.error('usuarios.json ilegible:', e.message); }
function guardar() {
  const tmp = `${FICHERO_USUARIOS}.nuevo`;
  fs.writeFileSync(tmp, JSON.stringify({ usuarios }, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, FICHERO_USUARIOS);
}
const buscar = email => usuarios.find(u => u.email === email);
const limpiarEmail = v => String(v || '').trim().toLowerCase();
const emailValido = e => /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(e) && e.length <= 200;
const sha = t => crypto.createHash('sha256').update(t).digest('hex');

function hashClave(clave) {
  const sal = crypto.randomBytes(16);
  return `scrypt$${sal.toString('base64')}$${crypto.scryptSync(clave, sal, 64).toString('base64')}`;
}
function claveBuena(u, clave) {
  const [tipo, sal, h] = String(u.hash || '').split('$');
  if (tipo !== 'scrypt' || !sal || !h) return false;
  const a = crypto.scryptSync(clave, Buffer.from(sal, 'base64'), 64), b = Buffer.from(h, 'base64');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function nuevoEnlace(u) {
  const t = crypto.randomBytes(24).toString('base64url');
  u.inv = { h: sha(t), x: Date.now() + DIAS_ENLACE * 864e5 };
  return `/clave?t=${t}`;
}
const porEnlace = t => (t ? usuarios.find(u => u.inv && u.inv.x > Date.now() && u.inv.h === sha(String(t))) : null);
const publico = u => ({ email: u.email, nombre: u.nombre || '', apps: { editor: !!u.apps?.editor, revisor: !!u.apps?.revisor }, admin: !!u.admin, activo: u.activo !== false,
  conClave: !!u.hash, enlaceHasta: u.inv && u.inv.x > Date.now() ? new Date(u.inv.x).toISOString() : null, creado: u.creado || null, ultimaEntrada: u.ultimaEntrada || null });

// ---------- Sesiones ----------
const firma = p => crypto.createHmac('sha256', secreto).update(p).digest('base64url');
function crearSesion(email, u) {
  const p = Buffer.from(JSON.stringify({ e: email, x: Date.now() + DIAS * 864e5, ...(u ? { u: 1, v: u.v || 0 } : {}) })).toString('base64url');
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
// Quién es y qué puede, mirado en cada petición (los cambios valen al momento). null = la sesión ya no vale.
function permisos(sesion) {
  if (!sesion) return null;
  if (!sesion.u) return { email: sesion.e, propietario: true, admin: true, apps: { editor: true, revisor: true } };
  const u = buscar(sesion.e);
  if (!u || u.activo === false || !u.hash || (u.v || 0) !== sesion.v) return null;
  return { email: u.email, nombre: u.nombre || '', propietario: false, admin: !!u.admin, apps: { editor: !!u.apps?.editor, revisor: !!u.apps?.revisor } };
}
const inicioDe = p => (p.apps.revisor ? '/' : p.apps.editor ? '/editor/' : p.admin ? '/usuarios' : '/entrar?sin-acceso');
function cookies(req) {
  const o = {};
  for (const c of (req.headers.cookie || '').split(';')) { const i = c.indexOf('='); if (i > 0) o[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim()); }
  return o;
}

// Freno a quien prueba contraseñas o enlaces: 8 fallos en 15 minutos por IP
const fallos = new Map();
const recientes = ip => (fallos.get(ip) || []).filter(t => Date.now() - t < 15 * 6e4);
setInterval(() => { for (const [ip] of fallos) if (!recientes(ip).length) fallos.delete(ip); }, 6e5).unref();
const ipDe = req => String(req.headers['x-cliente'] || '').split(',')[0].trim() || req.socket.remoteAddress;
const fallo = async ip => { fallos.set(ip, [...recientes(ip), Date.now()]); await new Promise(r => setTimeout(r, 600)); };

async function claveDelPropietario(email, clave) {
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
    req.on('data', c => { d += c; if (d.length > 8192) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } });
    req.on('error', () => ok({}));
  });
}
// Cambios solo desde la propia web (además de SameSite=Lax en la cookie)
const mismoSitio = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).hostname === String(req.headers.host || '').split(':')[0]; } catch { return false; } };

const cookieSesion = tok => `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS * 86400}`;
const cookieFuera = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function appsDe(v, antes = {}) {
  const o = { editor: !!antes.editor, revisor: !!antes.revisor };
  if (v && typeof v === 'object') for (const a of APPS) if (a in v) o[a] = !!v[a];
  return o;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ruta = url.pathname;
  const sesion = leerSesion(cookies(req)[COOKIE]);
  const yo = permisos(sesion);

  if (ruta === '/acceso/comprobar') {
    if (!yo) { res.writeHead(401); return res.end(); }
    const app = url.searchParams.get('app');
    // app=alguna: funciones comunes a las dos apps (las del Editor que usa también el Revisor)
    const vale = !app || (app === 'admin' ? yo.admin : app === 'alguna' ? (yo.apps.editor || yo.apps.revisor) : yo.apps[app] === true);
    res.writeHead(vale ? 204 : 403, vale ? { 'X-Usuario': yo.email } : {});
    return res.end();
  }
  if (ruta === '/acceso/yo') return yo ? json(res, 200, { ok: true, ...yo, inicio: inicioDe(yo) }) : json(res, 401, { ok: false });

  if (ruta === '/acceso/entrar' && req.method === 'POST') {
    const ip = ipDe(req);
    if (recientes(ip).length >= 8) return json(res, 429, { ok: false, error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' });
    const { email, password } = await cuerpo(req);
    const mail = limpiarEmail(email), clave = String(password || '');
    if (!mail || !clave || mail.includes(':') || mail.length > 200 || clave.length > 500) return json(res, 400, { ok: false, error: 'Escribe tu email y tu contraseña.' });
    const u = buscar(mail);
    if (u ? u.activo !== false && claveBuena(u, clave) : await claveDelPropietario(mail, clave)) {
      fallos.delete(ip);
      if (u) { u.ultimaEntrada = new Date().toISOString(); guardar(); }
      const p = permisos({ e: mail, ...(u ? { u: 1, v: u.v || 0 } : {}) });
      return json(res, 200, { ok: true, inicio: inicioDe(p) }, { 'Set-Cookie': cookieSesion(crearSesion(mail, u)) });
    }
    await fallo(ip);
    return json(res, 401, { ok: false, error: 'Email o contraseña incorrectos.' });
  }

  if (ruta === '/acceso/salir' && req.method === 'POST') return json(res, 200, { ok: true }, { 'Set-Cookie': cookieFuera });

  // Enlace para crear la contraseña (alta nueva o contraseña olvidada)
  if (ruta === '/acceso/enlace') {
    const ip = ipDe(req);
    if (recientes(ip).length >= 8) return json(res, 429, { ok: false, error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' });
    if (req.method === 'GET') {
      const u = porEnlace(url.searchParams.get('t'));
      if (!u || u.activo === false) { await fallo(ip); return json(res, 404, { ok: false, error: 'Este enlace ya no vale (caducado o usado). Pide uno nuevo a quien te dio de alta.' }); }
      return json(res, 200, { ok: true, email: u.email, nombre: u.nombre || '' });
    }
    if (req.method === 'POST') {
      if (!mismoSitio(req)) return json(res, 403, { ok: false, error: 'No permitido.' });
      const { t, password } = await cuerpo(req);
      const u = porEnlace(t), clave = String(password || '');
      if (!u || u.activo === false) { await fallo(ip); return json(res, 404, { ok: false, error: 'Este enlace ya no vale (caducado o usado). Pide uno nuevo a quien te dio de alta.' }); }
      if (clave.length < CLAVE_MIN || clave.length > 200) return json(res, 400, { ok: false, error: `La contraseña tiene que tener al menos ${CLAVE_MIN} caracteres.` });
      u.hash = hashClave(clave); u.v = (u.v || 0) + 1; u.inv = null; u.ultimaEntrada = new Date().toISOString();
      guardar();
      console.log(`acceso: ${u.email} ha creado su contraseña`);
      return json(res, 200, { ok: true, inicio: inicioDe(permisos({ e: u.email, u: 1, v: u.v })) }, { 'Set-Cookie': cookieSesion(crearSesion(u.email, u)) });
    }
  }

  // ---------- Administración de usuarios (solo administradores) ----------
  if (ruta === '/acceso/usuarios' || ruta.startsWith('/acceso/usuarios/')) {
    if (!yo) return json(res, 401, { ok: false, error: 'Tu sesión ha caducado. Vuelve a entrar.' });
    if (!yo.admin) return json(res, 403, { ok: false, error: 'Solo un administrador puede gestionar usuarios.' });
    if (req.method !== 'GET' && !mismoSitio(req)) return json(res, 403, { ok: false, error: 'No permitido.' });
    const [, , , objetivo, accion] = ruta.split('/');   // /acceso/usuarios/<email>/<accion>
    const email = objetivo ? limpiarEmail(decodeURIComponent(objetivo)) : '';

    if (!email && req.method === 'GET') return json(res, 200, { ok: true, yo: { email: yo.email, propietario: yo.propietario }, usuarios: usuarios.map(publico) });

    if (!email && req.method === 'POST') {
      const b = await cuerpo(req);
      const nuevo = limpiarEmail(b.email);
      if (!emailValido(nuevo)) return json(res, 400, { ok: false, error: 'Escribe un email válido.' });
      if (buscar(nuevo)) return json(res, 409, { ok: false, error: 'Ese email ya está dado de alta.' });
      if (yo.propietario && nuevo === yo.email) return json(res, 409, { ok: false, error: 'Ese es tu email de propietario: ya tienes acceso a todo.' });
      const u = { email: nuevo, nombre: String(b.nombre || '').trim().slice(0, 80), apps: appsDe(b.apps), admin: !!b.admin, activo: true, hash: null, v: 0,
        creado: new Date().toISOString(), por: yo.email };
      const enlace = nuevoEnlace(u);
      usuarios.push(u); guardar();
      console.log(`acceso: ${yo.email} da de alta a ${nuevo}`);
      return json(res, 200, { ok: true, usuario: publico(u), enlace });
    }

    const u = email && buscar(email);
    if (!u) return json(res, 404, { ok: false, error: 'Usuario no encontrado.' });
    const soyYo = u.email === yo.email;

    if (req.method === 'PATCH' && !accion) {
      const b = await cuerpo(req);
      if (soyYo && (b.admin === false || b.activo === false)) return json(res, 409, { ok: false, error: 'No puedes quitarte a ti mismo la administración ni desactivarte.' });
      if ('nombre' in b) u.nombre = String(b.nombre || '').trim().slice(0, 80);
      if ('apps' in b) u.apps = appsDe(b.apps, u.apps);
      if ('admin' in b) u.admin = !!b.admin;
      if ('activo' in b) u.activo = !!b.activo;
      guardar();
      console.log(`acceso: ${yo.email} cambia a ${u.email}: ${JSON.stringify(publico(u).apps)}${u.admin ? ' admin' : ''}${u.activo === false ? ' desactivado' : ''}`);
      return json(res, 200, { ok: true, usuario: publico(u) });
    }
    if (req.method === 'POST' && accion === 'enlace') {
      const enlace = nuevoEnlace(u); guardar();
      console.log(`acceso: ${yo.email} saca un enlace de contraseña para ${u.email}`);
      return json(res, 200, { ok: true, usuario: publico(u), enlace });
    }
    if (req.method === 'DELETE' && !accion) {
      if (soyYo) return json(res, 409, { ok: false, error: 'No puedes borrarte a ti mismo.' });
      usuarios = usuarios.filter(x => x !== u); guardar();
      console.log(`acceso: ${yo.email} borra a ${u.email}`);
      return json(res, 200, { ok: true });
    }
  }

  json(res, 404, { ok: false });
}).listen(PUERTO, () => console.log(`acceso escuchando en :${PUERTO} (${usuarios.length} usuarios dados de alta)`));
