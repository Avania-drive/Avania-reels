// Tema elegido (claro, oscuro o el del sistema). Se aplica antes de pintar para que no parpadee.
// Sin elección guardada = sistema (como Avania Setex). Lo usan /entrar y la app.
try {
  var t = localStorage.getItem('revisor-tema');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) { }
