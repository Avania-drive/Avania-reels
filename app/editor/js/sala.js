// La «sala de edición»: un puesto por fase (10: «Actualizar la revisión», las correcciones del Revisor) con su icono de cristal en 3D (SVG propio) que se anima cuando le toca.
// Lee el estado.json que escribe el motor (ver docs/estado-json.md).
import { PUESTOS } from './catalogo.js';

// Iconos de cristal en 3D, uno por puesto: detrás, una pieza de color con volumen (degradados y brillo); delante,
// un cristal esmerilado que deja ver la pieza desenfocada. Mientras el puesto trabaja: flota, le pasa un brillo y su pieza se mueve.
const NAVY = '#051c2c', ROJO = '#d50037', BLANCO = '#ffffff';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const COLORES = {
  recepcion: [['#ffc27a', '#ff6a3d', '#c81d3a'], ['#ffe08a', '#ffb02e', '#e07800']],
  escucha: [['#d4b8ff', '#8a5cff', '#4b1fb8'], ['#ffb3e0', '#ff4fa0', '#c2186b']],
  corte: [['#ffa3c0', '#ec2d62', '#9e1039'], ['#ffd1dc', '#ff7a9c', '#d5345e']],
  subtitulos: [['#a6dcff', '#3a86ff', '#1c3fb8'], ['#ffd27a', '#ff9f1c', '#d96a00']],
  graficos: [['#ffe08a', '#ff8a3d', '#e0482a'], ['#ff9be6', '#c04bff', '#6a1fc4']],
  sonido: [['#8ff5e8', '#1fb8cc', '#11609e'], ['#d0a8ff', '#7a4bff', '#3d1fa8']],
  color: [['#ffa6c9', '#ff3d7f', '#c0124f'], ['#fff09a', '#ffc93c', '#e09400'], ['#8ff0dc', '#16c2a3', '#0b7d6e']],
  render: [['#ffe6a0', '#ff8a1f', '#e0303a'], ['#ffd0a8', '#ff6a3d', '#b81d2f']],
  calidad: [['#b0f5cf', '#25c48f', '#0d7a66'], ['#7b8ba3', '#33425a', '#141d2c']],
  revision: [['#ffd9a3', '#ff9f43', '#d9622b'], ['#c9b8ff', '#7d5cff', '#4126b8']],
};
let uid = 0;
const pon = (el, attrs) => el.replace(/\/>\s*$/, ` ${attrs}/>`);

function defs(u, id) {
  const deg = (n, [a, b, c]) => `<linearGradient id="${n}${u}" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  const [a, b, c] = COLORES[id];
  return `<defs>${deg('a', a)}${deg('b', b)}${c ? deg('c', c) : ''}
    <linearGradient id="vi${u}" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".45" stop-color="${a[0]}" stop-opacity=".42"/><stop offset="1" stop-color="${a[1]}" stop-opacity=".38"/></linearGradient>
    <linearGradient id="bo${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".45" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient>
    <radialGradient id="br${u}" cx=".32" cy=".28" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".45" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="so${u}"><stop offset="0" stop-color="${a[2]}" stop-opacity=".45"/><stop offset="1" stop-color="${a[2]}" stop-opacity="0"/></radialGradient>
    <filter id="f${u}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4.5"/></filter>
    <filter id="d${u}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="${a[2]}" flood-opacity=".55"/></filter>
    <filter id="s${u}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="${a[2]}" flood-opacity=".35"/></filter>
  </defs>`;
}

// Cristal: tapa lo de detrás con el fondo de la tarjeta, pinta esa pieza desenfocada, el velo blanco, el borde con luz y el brillo que pasa.
function vidrio(u, k, forma, fondo, encima = '') {
  return `<clipPath id="k${u}${k}">${forma}</clipPath>
    <g class="v-vidrio" filter="url(#s${u})">
      <g clip-path="url(#k${u}${k})">
        <rect x="-20" y="-20" width="160" height="150" style="fill:var(--panel,#fff)"/>
        <g filter="url(#f${u})" opacity=".95">${fondo}</g>
      </g>
      ${pon(forma, `fill="url(#vi${u})" stroke="url(#bo${u})" stroke-width="1.3"`)}
      <g clip-path="url(#k${u}${k})"><rect class="v-brillo" x="-70" y="-20" width="22" height="150" fill="#fff" opacity="0" transform="skewX(-22)"/></g>
      <g filter="url(#d${u})">${encima}</g>
    </g>`;
}
const esfera = (u, g, cx, cy, r, cls = '') => `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${g}${u})"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#br${u})"/></g>`;

const ICONOS = {
  recepcion: (u, n) => {
    const caja = `<g class="r-caja">
      <path d="M36 30 L60 19 L84 30 L60 41Z" fill="url(#b${u})"/><path d="M36 30 L60 41 L60 69 L36 58Z" fill="url(#a${u})"/>
      <path d="M60 41 L84 30 L84 58 L60 69Z" fill="url(#a${u})"/><path d="M60 41 L84 30 L84 58 L60 69Z" fill="#000" opacity=".2"/>
      <path d="M48 24.5 L72 35.5" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>
      <path d="M37 31 L60 41.5 L83 31" stroke="#fff" stroke-opacity=".45" stroke-width="1" fill="none"/></g>`;
    const k = Math.max(1, Math.min(5, n || 1));
    const puntos = Array.from({ length: k }, (_, i) => `<circle class="r-punto" cx="${60 + (i - (k - 1) / 2) * 10}" cy="80" r="3" fill="#fff"/>`).join('');
    return caja + vidrio(u, 1, '<rect x="22" y="54" width="76" height="38" rx="13"/>', caja,
      `<path d="M42 66 h36" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".95"/>${puntos}`);
  },
  escucha: u => {
    const fondo = esfera(u, 'a', 40, 38, 24, 'e-bola') + esfera(u, 'b', 96, 26, 10, 'e-bola2');
    const barras = [10, 20, 30, 16, 24, 12].map((h, i) => `<rect class="e-barra" x="${45 + i * 7.4}" y="${57 - h / 2}" width="4.2" height="${h}" rx="2.1" fill="#fff"/>`).join('');
    return fondo + vidrio(u, 1, '<path d="M48 36h38a14 14 0 0 1 14 14v14a14 14 0 0 1-14 14H62l-13 11v-11a14 14 0 0 1-13-14V50a14 14 0 0 1 12-14z"/>', fondo, barras);
  },
  corte: u => {
    const tijeras = `<g class="c-tijeras">
      <g class="c-hojaA"><path d="M45 66 L71 13 Q76 12 76 17 L55 68Z" fill="url(#a${u})"/><path d="M47 62 L70 16" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>
        <circle cx="76" cy="80" r="10" fill="none" stroke="url(#a${u})" stroke-width="7"/></g>
      <g class="c-hojaB"><path d="M75 66 L49 13 Q44 12 44 17 L65 68Z" fill="url(#b${u})"/>
        <circle cx="44" cy="80" r="10" fill="none" stroke="url(#b${u})" stroke-width="7"/></g>
      <circle cx="60" cy="46" r="3.4" fill="#fff"/></g>`;
    const agujeros = Array.from({ length: 14 }, (_, i) => `<rect x="${8 + i * 9}" y="57" width="4.5" height="3.5" rx="1" fill="#fff" opacity=".9"/><rect x="${8 + i * 9}" y="71" width="4.5" height="3.5" rx="1" fill="#fff" opacity=".9"/>`).join('');
    return tijeras + vidrio(u, 1, '<rect x="12" y="52" width="96" height="27" rx="8"/>', tijeras,
      `<g clip-path="url(#k${u}1)"><g class="c-pelicula">${agujeros}</g></g><path class="c-linea" d="M60 50 v31" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/>`);
  },
  subtitulos: u => {
    const fondo = `<g class="t-cuadro"><rect x="54" y="12" width="48" height="48" rx="14" fill="url(#a${u})" transform="rotate(12 78 36)"/><rect x="54" y="12" width="48" height="48" rx="14" fill="url(#br${u})" transform="rotate(12 78 36)"/></g>` + esfera(u, 'b', 28, 30, 11, 't-bola');
    return fondo + vidrio(u, 1, '<rect x="16" y="34" width="82" height="56" rx="15"/>', fondo,
      `<text x="29" y="61" font-size="20" font-weight="800" fill="#fff" font-family="Inter,system-ui,sans-serif">Aa</text>
       <rect class="t-l1" x="29" y="69" width="54" height="5.5" rx="2.75" fill="#fff"/><rect class="t-l2" x="29" y="78" width="34" height="5.5" rx="2.75" fill="#fff" opacity=".85"/>
       <rect class="t-cursor" x="66" y="76.5" width="2.4" height="8.5" rx="1.2" fill="#fff"/>`);
  },
  graficos: u => {
    const fondo = `<g class="g-tri"><path d="M82 14 L104 52 L60 52Z" fill="url(#b${u})" stroke="url(#b${u})" stroke-width="6" stroke-linejoin="round"/><path d="M82 14 L104 52 L60 52Z" fill="url(#br${u})"/></g>` + esfera(u, 'a', 36, 38, 19, 'g-bola');
    const chispa = (cx, cy, s, cls) => `<g transform="translate(${cx} ${cy}) scale(${s})"><path class="${cls}" d="M0 -12 Q2 -2 12 0 Q2 2 0 12 Q-2 2 -12 0 Q-2 -2 0 -12Z" fill="#fff"/></g>`;
    return fondo + vidrio(u, 1, '<rect x="22" y="44" width="78" height="47" rx="15"/>', fondo,
      chispa(56, 68, 1, 'g-chispa') + chispa(80, 58, .5, 'g-chispa2') + chispa(84, 78, .38, 'g-chispa3'));
  },
  sonido: u => {
    const nota = `<g class="s-nota"><ellipse cx="40" cy="64" rx="13" ry="9.5" transform="rotate(-22 40 64)" fill="url(#a${u})"/><ellipse cx="37" cy="61" rx="6" ry="3.5" transform="rotate(-22 37 61)" fill="#fff" opacity=".5"/>
      <rect x="47" y="16" width="7" height="50" rx="3.5" fill="url(#a${u})"/><path d="M50 16 q24 3 26 24 q-9-9-26-9z" fill="url(#a${u})"/></g>` + esfera(u, 'b', 94, 28, 12, 's-bola');
    const pistas = [58, 74, 90].map((x, i) => `<path d="M${x} 57 v28" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/><rect class="s-mando s-m${i + 1}" x="${x - 6.5}" y="${[74, 61, 69][i]}" width="13" height="7.5" rx="3.75" fill="#fff"/>`).join('');
    return nota + vidrio(u, 1, '<rect x="42" y="48" width="64" height="45" rx="14"/>', nota, pistas);
  },
  color: u => {
    const fondo = `<g class="o-rueda">${esfera(u, 'a', 47, 38, 17)}${esfera(u, 'b', 73, 38, 17)}${esfera(u, 'c', 60, 60, 17)}</g>`;
    return fondo + vidrio(u, 1, '<path d="M60 32 C60 32 85 58 85 72 A25 25 0 0 1 35 72 C35 58 60 32 60 32Z"/>', fondo,
      `<ellipse cx="49" cy="70" rx="4" ry="8" fill="#fff" opacity=".75" transform="rotate(20 49 70)"/>`)
      + `<g class="v-cartel"><rect x="20" y="88" width="80" height="17" rx="8.5" fill="#fff" fill-opacity=".92" stroke="${NAVY}" stroke-opacity=".15"/><text x="60" y="99.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="${NAVY}" font-family="Inter,system-ui,sans-serif">Color original</text></g>`;
  },
  render: u => {
    const fondo = esfera(u, 'a', 60, 40, 27, 'h-sol') + esfera(u, 'b', 98, 22, 8, 'h-chispa');
    return fondo + vidrio(u, 1, '<rect x="26" y="44" width="68" height="49" rx="17"/>', fondo,
      `<circle cx="60" cy="68.5" r="15" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4"/>
       <circle class="h-anillo" cx="60" cy="68.5" r="15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="94.2" stroke-dashoffset="30" transform="rotate(-90 60 68.5)"/>
       <path d="M56 61.5 L67 68.5 L56 75.5Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`);
  },
  calidad: u => {
    const escudo = `<g class="q-escudo"><path d="M54 12 L80 22 V46 C80 64 68 76 54 82 C40 76 28 64 28 46 V22Z" fill="url(#a${u})"/>
      <path d="M54 12 L80 22 V46 C80 64 68 76 54 82 C40 76 28 64 28 46 V22Z" fill="url(#br${u})"/>
      <path class="q-check" d="M42 46 L51 55 L67 37" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    // La lupa aumenta lo que tiene debajo (sin desenfocar) y se pasea por el escudo
    return escudo + `<g class="q-lupa">
      <path d="M89 82 L103 96" stroke="url(#b${u})" stroke-width="9" stroke-linecap="round"/><path d="M90 81 L101 92" stroke="#fff" stroke-opacity=".3" stroke-width="2" stroke-linecap="round"/>
      <clipPath id="k${u}1"><circle cx="76" cy="66" r="20"/></clipPath>
      <g filter="url(#s${u})"><g clip-path="url(#k${u}1)"><rect x="40" y="30" width="80" height="80" style="fill:var(--panel,#fff)"/>
        <g class="q-dentro"><g transform="translate(76 66) scale(1.3) translate(-76 -66)">${escudo}</g></g></g>
      <circle cx="76" cy="66" r="20" fill="url(#vi${u})" fill-opacity=".55" stroke="url(#bo${u})" stroke-width="3"/>
      <path d="M63 58 A15 15 0 0 1 74 50" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".85"/></g></g>`;
  },
  revision: u => {
    // Lápiz que corrige detrás y una hoja de cristal con la lista de correcciones que se van marcando
    const lapiz = `<g class="w-lapiz"><g transform="rotate(32 84 40)"><rect x="78" y="4" width="13" height="54" rx="4" fill="url(#a${u})"/><rect x="78" y="4" width="13" height="54" rx="4" fill="url(#br${u})"/>
      <rect x="78" y="4" width="13" height="9" rx="4" fill="url(#b${u})"/><path d="M78 58 L84.5 72 L91 58Z" fill="url(#a${u})"/><path d="M82.3 67 L84.5 72 L86.7 67Z" fill="#33425a"/></g></g>` + esfera(u, 'b', 28, 22, 9, 'w-bola');
    const filas = [44, 60, 76].map((y, i) => `<path class="w-tick w-t${i + 1}" d="M30 ${y} l4.5 4.5 l8 -9" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="48" y="${y - 2.5}" width="${[28, 21, 25][i]}" height="5.5" rx="2.75" fill="#fff" opacity=".92"/>`).join('');
    return lapiz + vidrio(u, 1, '<rect x="18" y="28" width="68" height="64" rx="15"/>', lapiz, filas);
  },
};

export function figura(id, datos = {}) {
  const u = 'v' + (++uid);
  return `<svg class="icono3d i-${id}" viewBox="0 0 120 110" aria-hidden="true">${defs(u, id)}
    <ellipse class="v-sombra" cx="60" cy="102" rx="34" ry="5" fill="url(#so${u})"/>
    <g class="v-icono">${ICONOS[id](u, datos.brutos)}</g>
    <g class="v-error"><circle cx="102" cy="16" r="11" fill="#f59e0b"/><circle cx="102" cy="16" r="11" fill="url(#br${u})"/><path d="M102 10 v7" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="102" cy="22" r="1.8" fill="#fff"/></g>
  </svg>`;
}

// estado.json → lo que se pinta
export function pintarSala(caja, est, { brutos = 1, sencillo = false, miniatura = () => '' } = {}) {
  const pu = est?.puestos || {};
  const activo = Number(est?.puestoActivo || 0);
  const espera = est?.esperaAprobacion || null;
  const error = est?.error || null;
  caja.classList.toggle('sencillo', !!sencillo);
  caja.classList.toggle('esperando', !!espera);
  caja.innerHTML = PUESTOS.map(p => {
    const d = pu[p.n] || pu[p.id] || {};
    let st = d.estado || (p.n < activo ? 'hecho' : p.n === activo ? 'activo' : 'pendiente');
    // Puesto 10 (correcciones del Revisor): solo trabaja cuando el motor lo marca; con la versión lista, hecho si ya hubo correcciones
    if (p.id === 'revision' && !d.estado) st = activo === 10 && !/lista/i.test(est?.estado || '') ? 'activo' : (est?.correccionesAplicadas || []).length ? 'hecho' : 'pendiente';
    if (error && Number(error.puesto) === p.n) st = 'error';
    if (st === 'activo' && espera) st = 'espera';
    const saltado = st === 'saltado' || (p.id === 'color' && d.colorOriginal);
    const linea = st === 'error' ? (error?.texto || d.linea) : d.linea || (st === 'hecho' ? 'Hecho' : st === 'pendiente' ? (p.id === 'revision' ? 'Espera tus correcciones del Revisor' : 'En espera') : p.hace);
    const pct = st === 'activo' && d.porcentaje != null ? `<div class="p-barra"><i style="width:${Math.max(0, Math.min(100, d.porcentaje))}%"></i></div>` : '';
    const mini = d.miniatura ? miniatura(d.miniatura) : '';
    return `<article class="puesto st-${st}${saltado ? ' saltado' : ''}" data-n="${p.n}">
      <header><span class="p-num">${p.n}</span><b>${esc(p.nombre)}</b>${st === 'hecho' ? '<span class="p-check" title="Hecho">✓</span>' : ''}</header>
      <div class="p-escena">${figura(p.id, { brutos })}</div>
      <div class="p-quien">${esc(p.quien)}</div>
      <p class="p-linea">${esc(linea)}</p>
      ${d.dato ? `<p class="p-dato">${esc(d.dato)}</p>` : ''}${pct}
      ${st === 'error' && error?.queHacer ? `<p class="p-que">Qué hacer: ${esc(error.queHacer)}</p>` : ''}
      ${mini ? `<div class="p-mini">${mini}</div>` : ''}
    </article>`;
  }).join('');
}

// Confeti con los colores AVANIA (se apaga solo)
export function confeti(destino = document.body) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'confeti'; destino.appendChild(c);
  const g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = [NAVY, ROJO, BLANCO, '#ff4d7a'];
  const ps = Array.from({ length: 160 }, () => ({ x: W / 2 + (Math.random() - .5) * 200, y: H / 3, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 4, c: cols[Math.random() * 4 | 0], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  const t0 = performance.now();
  (function paso(t) {
    g.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.strokeStyle = NAVY; g.lineWidth = .5; g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.strokeRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); }
    if (t - t0 < 4500) requestAnimationFrame(paso); else c.remove();
  })(t0);
}
