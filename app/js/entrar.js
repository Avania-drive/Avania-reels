// Pantalla de entrada (como Avania Setex): email y contraseña → sesión de 30 días. Después, a la app que tiene permitida.
{
const err = document.getElementById('loginErr');
// Venía de una app que no tiene activada (nginx manda aquí con ?sin-acceso): a la que sí tiene o, si no tiene ninguna, se explica.
if (location.search.includes('sin-acceso')) {
  fetch('/acceso/yo', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json()).then(j => {
    if (!j.ok) return;
    if (j.inicio && !j.inicio.startsWith('/entrar')) { location.replace(j.inicio); return; }
    document.getElementById('loginForm').innerHTML = `${document.querySelector('#loginForm h1').outerHTML}
      <p>Tu usuario (<b></b>) no tiene activado ni el Editor ni el Revisor.</p>
      <p class="muted" style="margin:0">Pídeselo a quien te dio de alta en Avania Reels.</p>
      <button class="btn" type="button" id="salir">Entrar con otro usuario</button>`;
    document.querySelector('#loginForm b').textContent = j.email;
    document.getElementById('salir').onclick = async () => { await fetch('/acceso/salir', { method: 'POST' }).catch(() => {}); location.replace('/entrar'); };
  }).catch(() => {});
}
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target), btn = e.target.querySelector('button');
  err.textContent = ''; btn.disabled = true;
  try {
    const r = await fetch('/acceso/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { location.replace(j.inicio || '/'); return; }
    err.textContent = j.error || 'No se ha podido entrar. Prueba otra vez.';
  } catch { err.textContent = 'Sin conexión. Prueba otra vez.'; }
  btn.disabled = false;
});
}
