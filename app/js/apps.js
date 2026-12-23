// Barra «Editor · Revisor» común (23-dic): solo enseña las apps que el usuario tiene activadas y, a los administradores,
// el acceso a «Usuarios» abajo del menú. Quien no tiene una app tampoco puede abrirla: lo impide nginx.
(async () => {
  try {
    const r = await fetch('/acceso/yo', { credentials: 'same-origin', cache: 'no-store' });
    const j = await r.json();
    if (!j.ok) return;
    const nav = document.querySelector('#sidebar .apps');
    if (nav) {
      for (const a of nav.querySelectorAll('a')) {
        const app = a.getAttribute('href') === '/' ? 'revisor' : 'editor';
        if (!j.apps[app]) a.remove();
      }
      if (nav.children.length < 2) nav.classList.add('una');
    }
    if (j.admin && !document.getElementById('menuUsuarios')) {
      const salir = document.getElementById('menuLogout');
      const a = document.createElement('a');
      a.id = 'menuUsuarios'; a.href = '/usuarios'; a.title = 'Usuarios';
      a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/></svg>Usuarios';
      salir?.before(a);
    }
  } catch { }
})();
