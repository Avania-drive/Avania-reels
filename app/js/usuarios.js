// Administración de usuarios de Avania Reels (23-dic, pedido de Pascual): alta, Editor/Revisor/Administrador por usuario,
// enlace para crear la contraseña, desactivar y borrar. Todo lo comprueba el servicio de acceso (auth/server.mjs).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = iso => iso ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '';
let D = { yo: {}, usuarios: [] };

async function api(ruta, { method = 'GET', body } = {}) {
  const r = await fetch('/acceso/usuarios' + ruta, { method, credentials: 'same-origin', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { location.replace('/entrar'); throw new Error('Sesión caducada'); }
  if (!r.ok || !j.ok) throw new Error(j.error || 'No se ha podido hacer. Prueba otra vez.');
  return j;
}
const ruta = email => '/' + encodeURIComponent(email);

function enlace(u, url) {
  $('#enlaceQuien').textContent = u.nombre || u.email;
  $('#enlaceUrl').value = location.origin + url;
  $('#enlace').hidden = false;
  $('#enlace').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function fila(u) {
  const soyYo = u.email === D.yo.email;
  const estado = !u.activo ? '<span class="us-tag aviso">Desactivado</span>'
    : !u.conClave ? `<span class="us-tag aviso">${u.enlaceHasta ? 'Sin contraseña aún' : 'Sin contraseña · enlace caducado'}</span>` : '';
  const sub = [u.nombre && u.email, u.ultimaEntrada ? `última entrada ${fecha(u.ultimaEntrada)}` : 'aún no ha entrado'].filter(Boolean).join(' · ');
  const sw = (k, txt, dis = '') => `<label class="av-switch"><input type="checkbox" data-k="${k}" ${(k === 'admin' ? u.admin : u.apps[k]) ? 'checked' : ''} ${dis}><i></i>${txt}</label>`;
  return `<div class="us-fila${u.activo ? '' : ' off'}" data-email="${esc(u.email)}">
    <div class="us-quien"><b>${esc(u.nombre || u.email)}${u.admin ? '<span class="us-tag">Admin</span>' : ''}${estado}</b><small>${esc(sub)}</small></div>
    ${sw('editor', 'Editor')}${sw('revisor', 'Revisor')}${sw('admin', 'Administrador', soyYo ? 'disabled title="No puedes quitártelo a ti mismo"' : '')}
    <div class="us-acc">
      <button type="button" class="btn ghost" data-a="enlace" title="Enlace para crear o cambiar la contraseña">${u.conClave ? 'Nueva contraseña' : 'Enlace'}</button>
      ${soyYo ? '' : `<button type="button" class="btn ghost" data-a="activo">${u.activo ? 'Desactivar' : 'Activar'}</button><button type="button" class="btn danger" data-a="borrar">Borrar</button>`}
    </div>
  </div>`;
}

function pintar() {
  const dueno = D.yo.propietario ? `<div class="us-fila"><div class="us-quien"><b>${esc(D.yo.email)}<span class="us-tag">Propietario</span></b><small>Tú. Acceso a todo; tu contraseña es la de siempre.</small></div>
    <label class="av-switch"><input type="checkbox" checked disabled><i></i>Editor</label><label class="av-switch"><input type="checkbox" checked disabled><i></i>Revisor</label><label class="av-switch"><input type="checkbox" checked disabled><i></i>Administrador</label><div></div></div>` : '';
  const filas = D.usuarios.slice().sort((a, b) => a.email.localeCompare(b.email)).map(fila).join('');
  $('#lista').innerHTML = dueno + (filas || (dueno ? '' : '<p class="muted">Nadie más todavía.</p>'));
}

async function cargar() {
  try { D = await api(''); pintar(); }
  catch (e) { $('#lista').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

$('#lista').addEventListener('change', async e => {
  const k = e.target.dataset.k; if (!k) return;
  const email = e.target.closest('[data-email]').dataset.email, u = D.usuarios.find(x => x.email === email);
  const body = k === 'admin' ? { admin: e.target.checked } : { apps: { [k]: e.target.checked } };
  e.target.disabled = true;
  try { const r = await api(ruta(email), { method: 'PATCH', body }); Object.assign(u, r.usuario); }
  catch (err) { alert(err.message); }
  pintar();
});

$('#lista').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const email = b.closest('[data-email]').dataset.email, u = D.usuarios.find(x => x.email === email);
  try {
    if (b.dataset.a === 'enlace') {
      if (u.conClave && !confirm(`¿Sacar un enlace para que ${u.email} cree una contraseña nueva? La de ahora sigue valiendo hasta que la cambie.`)) return;
      const r = await api(ruta(email) + '/enlace', { method: 'POST' }); Object.assign(u, r.usuario); pintar(); enlace(u, r.enlace);
    } else if (b.dataset.a === 'activo') {
      if (u.activo && !confirm(`¿Desactivar a ${u.email}? No podrá entrar hasta que lo vuelvas a activar.`)) return;
      const r = await api(ruta(email), { method: 'PATCH', body: { activo: !u.activo } }); Object.assign(u, r.usuario); pintar();
    } else if (b.dataset.a === 'borrar') {
      if (!confirm(`¿Borrar a ${u.email}? Deja de poder entrar al momento. Sus pedidos y revisiones no se borran.`)) return;
      await api(ruta(email), { method: 'DELETE' }); D.usuarios = D.usuarios.filter(x => x !== u); pintar();
    }
  } catch (err) { alert(err.message); }
});

$('#alta').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button'); $('#altaErr').textContent = '';
  btn.disabled = true;
  try {
    const r = await api('', { method: 'POST', body: { email: f.email.value, nombre: f.nombre.value, apps: { editor: f.editor.checked, revisor: f.revisor.checked }, admin: f.admin.checked } });
    D.usuarios.push(r.usuario); pintar(); enlace(r.usuario, r.enlace); f.reset();
  } catch (err) { $('#altaErr').textContent = err.message; }
  btn.disabled = false;
});

$('#copiar').onclick = async () => {
  const i = $('#enlaceUrl'); i.select();
  try { await navigator.clipboard.writeText(i.value); } catch { document.execCommand('copy'); }
  $('#copiar').textContent = 'Copiado ✓'; setTimeout(() => { $('#copiar').textContent = 'Copiar'; }, 1800);
};
$('#salir').onclick = async () => { await fetch('/acceso/salir', { method: 'POST' }).catch(() => {}); location.replace('/entrar'); };
// En la barra, solo las apps que tiene quien administra
fetch('/acceso/yo', { cache: 'no-store' }).then(r => r.json()).then(j => { if (j.ok) { $('#irEditor').hidden = !j.apps.editor; $('#irRevisor').hidden = !j.apps.revisor; } }).catch(() => {});
cargar();
