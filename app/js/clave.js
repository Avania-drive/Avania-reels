// Crear la contraseña con el enlace de un solo uso que da un administrador en «Usuarios» (23-dic). Al crearla, entra directamente.
{
const t = new URLSearchParams(location.search).get('t') || '';
const f = document.getElementById('loginForm'), txt = document.getElementById('claveTxt'), err = document.getElementById('loginErr');
// El enlace no se queda en el historial ni en la barra
history.replaceState(null, '', '/clave');
(async () => {
  try {
    const r = await fetch('/acceso/enlace?t=' + encodeURIComponent(t), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { txt.textContent = j.error || 'Este enlace ya no vale. Pide uno nuevo a quien te dio de alta.'; return; }
    txt.textContent = `Hola${j.nombre ? ' ' + j.nombre : ''}. Crea tu contraseña para entrar en Avania Reels con ${j.email}.`;
    f.email.value = j.email;
    for (const el of f.querySelectorAll('[hidden]')) el.hidden = false;
    f.email.hidden = true;
    f.password.focus();
  } catch { txt.textContent = 'Sin conexión. Vuelve a abrir el enlace.'; }
})();
f.addEventListener('submit', async (e) => {
  e.preventDefault();
  err.textContent = '';
  if (f.password.value !== f.password2.value) { err.textContent = 'Las dos contraseñas no coinciden.'; return; }
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    const r = await fetch('/acceso/enlace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ t, password: f.password.value }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { location.replace(j.inicio || '/'); return; }
    err.textContent = j.error || 'No se ha podido guardar. Prueba otra vez.';
  } catch { err.textContent = 'Sin conexión. Prueba otra vez.'; }
  btn.disabled = false;
});
}
