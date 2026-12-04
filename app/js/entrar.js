// Pantalla de entrada (como Avania Setex): email y contraseña → sesión de 30 días.
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target), err = document.getElementById('loginErr'), btn = e.target.querySelector('button');
  err.textContent = ''; btn.disabled = true;
  try {
    const r = await fetch('/acceso/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { location.replace('/'); return; }
    err.textContent = j.error || 'No se ha podido entrar. Prueba otra vez.';
  } catch { err.textContent = 'Sin conexión. Prueba otra vez.'; }
  btn.disabled = false;
});
