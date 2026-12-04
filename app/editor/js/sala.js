// La «sala de edición»: un puesto por fase con su muñequito (SVG propio, colores AVANIA) que trabaja cuando le toca.
// Lee el estado.json que escribe el motor (ver docs/estado-json.md).
import { PUESTOS } from './catalogo.js';

const NAVY = '#051c2c', ROJO = '#d50037', BLANCO = '#ffffff';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Cuerpo común: cabeza blanca con borde navy, cuerpo navy, brazos. La cara cambia según el estado.
function cuerpo(extra = '', gorro = '') {
  return `
  <g class="m-cuerpo">
    <rect x="44" y="58" width="32" height="34" rx="12" fill="${NAVY}"/>
    <rect x="47" y="90" width="9" height="16" rx="4" fill="${NAVY}"/><rect x="64" y="90" width="9" height="16" rx="4" fill="${NAVY}"/>
    <g class="m-brazo-i"><rect x="34" y="62" width="10" height="24" rx="5" fill="${NAVY}"/></g>
    <g class="m-brazo-d"><rect x="76" y="62" width="10" height="24" rx="5" fill="${NAVY}"/></g>
    <circle cx="60" cy="42" r="16" fill="${BLANCO}" stroke="${NAVY}" stroke-width="3"/>
    <g class="m-cara">
      <circle class="m-ojo" cx="54" cy="41" r="2.2" fill="${NAVY}"/><circle class="m-ojo" cx="66" cy="41" r="2.2" fill="${NAVY}"/>
      <path class="m-boca m-feliz" d="M54 48q6 5 12 0" stroke="${NAVY}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path class="m-boca m-apuro" d="M54 51q6-4 12 0" stroke="${NAVY}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path class="m-gota" d="M76 34q3 5 0 7q-3-2 0-7z" fill="#5ab4e6"/>
    </g>
    ${gorro}
  </g>${extra}`;
}
const CAFE = `<g class="m-cafe"><rect x="88" y="84" width="14" height="14" rx="3" fill="${BLANCO}" stroke="${NAVY}" stroke-width="2"/><path d="M102 88h3a3 3 0 0 1 0 6h-3" stroke="${NAVY}" stroke-width="2" fill="none"/><path class="m-vapor" d="M93 80q-2-4 0-7M98 80q-2-4 0-7" stroke="${NAVY}" stroke-width="1.6" fill="none" opacity=".5"/></g>`;

const PROPS = {
  recepcion: n => cuerpo(`
    <g class="p-estante"><rect x="88" y="54" width="28" height="3" fill="${NAVY}"/><rect x="88" y="78" width="28" height="3" fill="${NAVY}"/>
      ${Array.from({ length: Math.min(5, n || 1) }, (_, i) => `<rect x="${89 + (i % 3) * 9}" y="${i < 3 ? 69 : 45}" width="8" height="9" fill="${ROJO}" stroke="${NAVY}" stroke-width="1"/>`).join('')}</g>
    <g class="p-caja"><rect x="16" y="72" width="16" height="14" fill="${ROJO}" stroke="${NAVY}" stroke-width="1.5"/><path d="M16 79h16" stroke="${BLANCO}" stroke-width="1.5"/></g>`,
    `<path d="M44 32q16-14 32 0z" fill="${ROJO}"/><rect x="42" y="30" width="36" height="4" rx="2" fill="${ROJO}"/>`),
  escucha: () => cuerpo(`
    <g class="p-libreta"><rect x="84" y="64" width="26" height="30" rx="2" fill="${BLANCO}" stroke="${NAVY}" stroke-width="2"/>
      <path class="p-renglon" d="M88 72h18M88 78h18M88 84h18M88 90h12" stroke="${ROJO}" stroke-width="2"/></g>`,
    `<path d="M43 42a17 17 0 0 1 34 0" stroke="${ROJO}" stroke-width="4" fill="none"/><rect x="39" y="38" width="7" height="12" rx="3" fill="${ROJO}"/><rect x="74" y="38" width="7" height="12" rx="3" fill="${ROJO}"/>`),
  corte: () => cuerpo(`
    <g class="p-pelicula"><rect x="4" y="76" width="32" height="12" fill="${NAVY}"/>${[7, 15, 23, 31].map(x => `<rect x="${x}" y="78" width="4" height="2" fill="${BLANCO}"/><rect x="${x}" y="84" width="4" height="2" fill="${BLANCO}"/>`).join('')}</g>
    <g class="p-tijeras"><circle cx="92" cy="78" r="4" fill="none" stroke="${ROJO}" stroke-width="2.5"/><circle cx="92" cy="90" r="4" fill="none" stroke="${ROJO}" stroke-width="2.5"/>
      <path class="p-hoja1" d="M95 80l16-6" stroke="${NAVY}" stroke-width="3" stroke-linecap="round"/><path class="p-hoja2" d="M95 88l16 6" stroke="${NAVY}" stroke-width="3" stroke-linecap="round"/></g>
    <g class="p-trozos"><rect x="38" y="96" width="5" height="5" fill="${NAVY}"/><rect x="28" y="100" width="4" height="4" fill="${NAVY}"/><rect x="18" y="97" width="5" height="4" fill="${NAVY}"/></g>`),
  subtitulos: () => cuerpo(`
    <g class="p-pizarra"><rect x="84" y="46" width="32" height="34" rx="3" fill="${BLANCO}" stroke="${NAVY}" stroke-width="2"/>
      <rect class="p-letrero l1" x="88" y="52" width="22" height="6" rx="2" fill="${NAVY}"/><rect class="p-letrero l2" x="88" y="61" width="16" height="6" rx="2" fill="${ROJO}"/><rect class="p-letrero l3" x="88" y="70" width="20" height="6" rx="2" fill="${NAVY}"/></g>`),
  graficos: () => cuerpo(`
    <g class="p-tablero"><rect x="82" y="44" width="36" height="38" rx="3" fill="${BLANCO}" stroke="${NAVY}" stroke-width="2"/>
      <rect class="p-tarjeta" x="86" y="50" width="12" height="9" rx="2" fill="${ROJO}"/><circle class="p-icono" cx="108" cy="56" r="5" fill="${NAVY}"/>
      <path class="p-flecha" d="M88 74h20l-5-4M108 74l-5 4" stroke="${NAVY}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`),
  sonido: () => cuerpo(`
    <g class="p-mesa"><rect x="80" y="76" width="38" height="18" rx="3" fill="${NAVY}"/>
      ${[88, 99, 110].map(x => `<g class="p-perilla" style="transform-origin:${x}px 85px"><circle cx="${x}" cy="85" r="4" fill="${BLANCO}"/><path d="M${x} 85v-4" stroke="${ROJO}" stroke-width="2"/></g>`).join('')}</g>
    <g class="p-notas"><text x="88" y="66" fill="${ROJO}" font-size="12">♪</text><text x="102" y="60" fill="${NAVY}" font-size="12">♫</text></g>`,
    `<path d="M43 42a17 17 0 0 1 34 0" stroke="${NAVY}" stroke-width="4" fill="none"/><rect x="39" y="38" width="7" height="12" rx="3" fill="${ROJO}"/><rect x="74" y="38" width="7" height="12" rx="3" fill="${ROJO}"/>`),
  color: () => cuerpo(`
    <g class="p-marco"><rect x="84" y="46" width="32" height="40" fill="${BLANCO}" stroke="${NAVY}" stroke-width="3"/><rect class="p-pintura" x="87" y="49" width="26" height="34" fill="${ROJO}" opacity=".85"/></g>
    <g class="p-brocha"><rect x="74" y="58" width="4" height="18" rx="2" fill="${NAVY}" transform="rotate(-30 76 67)"/><rect x="78" y="52" width="7" height="7" rx="1" fill="${ROJO}" transform="rotate(-30 81 55)"/></g>
    <g class="p-cartel"><rect x="80" y="58" width="40" height="14" rx="3" fill="${BLANCO}" stroke="${NAVY}" stroke-width="1.5"/><text x="100" y="68" text-anchor="middle" font-size="7" font-weight="700" fill="${NAVY}">Color original</text></g>`,
    `<path d="M45 30q15-10 30 0l-2 4h-26z" fill="${ROJO}"/>`),
  render: () => cuerpo(`
    <g class="p-horno"><rect x="82" y="50" width="36" height="42" rx="4" fill="${NAVY}"/><rect x="86" y="58" width="28" height="22" rx="3" fill="#2b3d4c"/>
      <rect class="p-fuego" x="88" y="60" width="24" height="18" rx="2" fill="${ROJO}"/><circle cx="90" cy="86" r="2" fill="${BLANCO}"/><circle cx="98" cy="86" r="2" fill="${BLANCO}"/></g>
    <g class="p-cinta"><rect x="70" y="72" width="14" height="10" rx="1" fill="${BLANCO}" stroke="${NAVY}" stroke-width="1.5"/><path d="M75 75l4 2-4 2z" fill="${ROJO}"/></g>`,
    `<path d="M46 30h28v-6q-14-8-28 0z" fill="${BLANCO}" stroke="${NAVY}" stroke-width="2"/>`),
  calidad: () => cuerpo(`
    <g class="p-fotos">${[0, 1, 2].map(i => `<rect x="${84 + i * 11}" y="${74}" width="10" height="16" rx="1" fill="${BLANCO}" stroke="${NAVY}" stroke-width="1.5"/>`).join('')}</g>
    <g class="p-lupa"><circle cx="96" cy="62" r="8" fill="#ffffff88" stroke="${NAVY}" stroke-width="3"/><path d="M90 68l-8 8" stroke="${NAVY}" stroke-width="4" stroke-linecap="round"/></g>
    <g class="p-sello"><rect x="88" y="44" width="26" height="12" rx="2" fill="none" stroke="${ROJO}" stroke-width="2.5" transform="rotate(-10 101 50)"/><text x="101" y="53" text-anchor="middle" font-size="9" font-weight="800" fill="${ROJO}" transform="rotate(-10 101 50)">OK</text></g>`,
    `<path d="M45 32q15-12 30 0" stroke="${NAVY}" stroke-width="5" fill="none"/>`),
};

export function figura(id, datos = {}) {
  return `<svg class="muneco m-${id}" viewBox="0 0 120 110" aria-hidden="true">${PROPS[id](datos.brutos)}${CAFE}</svg>`;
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
    if (error && Number(error.puesto) === p.n) st = 'error';
    if (st === 'activo' && espera) st = 'espera';
    const saltado = st === 'saltado' || (p.id === 'color' && d.colorOriginal);
    const linea = st === 'error' ? (error?.texto || d.linea) : d.linea || (st === 'hecho' ? 'Hecho' : st === 'pendiente' ? 'En espera' : p.hace);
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
