// Menú plegado (como en Avania Setex): se aplica antes de pintar para que no salte.
try { if (localStorage.getItem('revisor-menu-plegado') === '1') document.documentElement.classList.add('side-min'); } catch { }
