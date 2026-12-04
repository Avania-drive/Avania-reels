// Los «agentes de trabajo» de la sala: un robot blanco en 3D por puesto (visor oscuro, ojos azules que brillan, antena),
// cada uno con el objeto de su tarea al lado. Dibujo propio en SVG (Pascual, 4-dic-2026: «así quiero los agentes de trabajo»).
// Mientras el puesto trabaja: flota, teclea, le sale el bocadillo de «escribiendo…» y su objeto se mueve (ver editor.css, prefijo rb-).

// Color del objeto de cada puesto: [claro, medio, oscuro]
const COLORES = {
  recepcion: [['#ffc27a', '#ff8a3d', '#d9532b'], ['#ffe9c2', '#f5c98a', '#c98d3e']],
  escucha: [['#d4b8ff', '#8a5cff', '#4b1fb8'], ['#ffb3e0', '#ff4fa0', '#c2186b']],
  corte: [['#ffa3c0', '#ec2d62', '#9e1039'], ['#cfd8e3', '#5b6b80', '#2a3442']],
  subtitulos: [['#a6dcff', '#3a86ff', '#1c3fb8'], ['#ffd27a', '#ff9f1c', '#d96a00']],
  graficos: [['#ffe08a', '#ff8a3d', '#e0482a'], ['#ff9be6', '#c04bff', '#6a1fc4']],
  sonido: [['#8ff5e8', '#1fb8cc', '#11609e'], ['#d0a8ff', '#7a4bff', '#3d1fa8']],
  color: [['#ffa6c9', '#ff3d7f', '#c0124f'], ['#fff09a', '#ffc93c', '#e09400'], ['#8ff0dc', '#16c2a3', '#0b7d6e']],
  render: [['#ffe6a0', '#ff8a1f', '#e0303a'], ['#ffd0a8', '#ff6a3d', '#b81d2f']],
  calidad: [['#b0f5cf', '#25c48f', '#0d7a66'], ['#d8e0ea', '#8795a8', '#3c4a5e']],
  revision: [['#ffd9a3', '#ff9f43', '#d9622b'], ['#c9b8ff', '#7d5cff', '#4126b8']],
};
let uid = 0;

function defs(u, id) {
  const deg = (n, [a, b, c]) => `<linearGradient id="${n}${u}" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  const [a, b, c] = COLORES[id];
  return `<defs>${deg('a', a)}${deg('b', b)}${c ? deg('c', c) : ''}
    <radialGradient id="rb${u}" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#f3f6f9"/><stop offset=".8" stop-color="#cfd7e1"/><stop offset="1" stop-color="#a3afbe"/></radialGradient>
    <linearGradient id="rv${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#36414f"/><stop offset="1" stop-color="#0b1017"/></linearGradient>
    <radialGradient id="ro${u}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#eafdff"/><stop offset=".4" stop-color="#6ae8ff"/><stop offset="1" stop-color="#139fd6"/></radialGradient>
    <radialGradient id="br${u}" cx=".32" cy=".28" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".45" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="so${u}"><stop offset="0" stop-color="#3c4a5e" stop-opacity=".32"/><stop offset="1" stop-color="#3c4a5e" stop-opacity="0"/></radialGradient>
    <filter id="g${u}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="s${u}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="1.8" flood-color="#3c4a5e" flood-opacity=".25"/></filter>
  </defs>`;
}

// El robot (a la derecha). extra: lo que lleva puesto (cascos, gafas…)
function robot(u, { extra = '', gafas = false } = {}) {
  const ojo = cx => `<ellipse cx="${cx}" cy="39" rx="4.6" ry="5" fill="url(#ro${u})" filter="url(#g${u})"/><ellipse cx="${cx - 1.4}" cy="37.3" rx="1.3" ry="1.1" fill="#fff" opacity=".9"/>`;
  return `<g class="rb-robot" filter="url(#s${u})">
    <path d="M81 17 V8" stroke="#c3ccd7" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="81" cy="6.5" r="3.8" fill="url(#rb${u})"/><circle class="rb-antena" cx="81" cy="6.5" r="2.4" fill="#6ae8ff" filter="url(#g${u})"/>
    <g transform="rotate(28 64 67)"><ellipse class="rb-bI" cx="64" cy="67" rx="4.6" ry="8.5" fill="url(#rb${u})"/></g>
    <g transform="rotate(-28 98 67)"><ellipse class="rb-bD" cx="98" cy="67" rx="4.6" ry="8.5" fill="url(#rb${u})"/></g>
    <ellipse cx="81" cy="70" rx="14.5" ry="13.5" fill="url(#rb${u})"/>
    <circle class="rb-luz" cx="81" cy="70" r="2.4" fill="url(#a${u})"/>
    <ellipse cx="81" cy="37" rx="23.5" ry="21" fill="url(#rb${u})"/>
    <ellipse cx="72" cy="24" rx="9" ry="5" fill="#fff" opacity=".75"/>
    <rect x="61.5" y="30" width="39" height="17" rx="8.5" fill="url(#rv${u})"/>
    <path d="M65 33.5 q8 -2.5 18 -2" stroke="#fff" stroke-opacity=".22" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <g class="rb-ojos">${ojo(73)}${ojo(89)}</g>
    ${gafas ? `<g fill="none" stroke="#dfe6ee" stroke-width="1.8"><circle cx="73" cy="39" r="7.2"/><circle cx="89" cy="39" r="7.2"/><path d="M80.2 38.5 h1.6 M65.8 37 l-4 -2 M96.2 37 l4 -2"/></g>` : ''}
    ${extra}
  </g>`;
}

// Bocadillo de «escribiendo…» (sale cuando el puesto trabaja o te espera)
const bocadillo = `<g class="rb-bocadillo"><path d="M14 6 h30 a7 7 0 0 1 7 7 v6 a7 7 0 0 1 -7 7 h-20 l-6 6 v-6 h-4 a7 7 0 0 1 -7 -7 v-6 a7 7 0 0 1 7 -7z" fill="#fff" stroke="#dde3ea" stroke-width="1.2"/>
  <circle class="rb-p rb-p1" cx="20" cy="16" r="2.6" fill="#62b9da"/><circle class="rb-p rb-p2" cx="29" cy="16" r="2.6" fill="#62b9da"/><circle class="rb-p rb-p3" cx="38" cy="16" r="2.6" fill="#62b9da"/></g>`;

// Cascos (escucha y sonido)
const cascos = (u, g) => `<path d="M58.5 37 a22.5 22.5 0 0 1 45 0" stroke="url(#${g}${u})" stroke-width="3.4" fill="none"/>
  <rect x="54" y="31" width="8" height="15" rx="4" fill="url(#${g}${u})"/><rect x="100" y="31" width="8" height="15" rx="4" fill="url(#${g}${u})"/>`;

// El objeto de cada puesto (a la izquierda, sobre la mesa)
const OBJETOS = {
  recepcion: (u, n) => {
    const k = Math.max(1, Math.min(5, n || 1));
    const puntos = Array.from({ length: k }, (_, i) => `<circle cx="${32 + (i - (k - 1) / 2) * 6}" cy="83" r="2" fill="#fff"/>`).join('');
    return `<g class="rb-caja"><path d="M14 64 L32 56 L50 64 L32 72Z" fill="url(#b${u})"/><path d="M14 64 L32 72 V94 L14 86Z" fill="url(#a${u})"/>
      <path d="M50 64 L32 72 V94 L50 86Z" fill="url(#a${u})" opacity=".78"/><path d="M23 60 L41 68 V74" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none"/>
      <path d="M14 64 L32 72 V94 L14 86Z" fill="url(#br${u})"/>${puntos}</g>`;
  },
  escucha: u => `<g class="rb-mic"><rect x="24" y="50" width="15" height="26" rx="7.5" fill="url(#a${u})"/><rect x="24" y="50" width="15" height="26" rx="7.5" fill="url(#br${u})"/>
      <path d="M27 58 h9 M27 63 h9 M27 68 h9" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M19 68 a12.5 12.5 0 0 0 25 0" stroke="#c3ccd7" stroke-width="2.6" fill="none"/><path d="M31.5 81 V91 M24 92 h15" stroke="#c3ccd7" stroke-width="3" stroke-linecap="round"/></g>
    <g class="rb-ondas" fill="none" stroke="url(#b${u})" stroke-width="2.6" stroke-linecap="round"><path class="rb-o1" d="M47 57 q4 6 0 12"/><path class="rb-o2" d="M52 53 q7 10 0 20"/></g>`,
  corte: u => {
    const agujeros = Array.from({ length: 6 }, (_, i) => `<rect x="${12 + i * 7.5}" y="74" width="3.6" height="3" rx="1" fill="#fff" opacity=".85"/><rect x="${12 + i * 7.5}" y="87" width="3.6" height="3" rx="1" fill="#fff" opacity=".85"/>`).join('');
    return `<g class="rb-peli"><rect x="8" y="71" width="48" height="22" rx="3" fill="url(#b${u})"/>${agujeros}<rect x="12" y="79" width="17" height="6" rx="1.5" fill="url(#a${u})" opacity=".85"/><rect x="34" y="79" width="17" height="6" rx="1.5" fill="url(#a${u})" opacity=".85"/></g>
      <g class="rb-tijera"><g class="rb-hA"><path d="M24 64 L44 44 Q47 43 47 46 L29 67Z" fill="url(#a${u})"/><circle cx="21" cy="68" r="5.5" fill="none" stroke="url(#a${u})" stroke-width="3.6"/></g>
        <g class="rb-hB"><path d="M29 64 L49 52 Q51 54 49 56 L31 69Z" fill="url(#a${u})" opacity=".85"/><circle cx="27" cy="73" r="5.5" fill="none" stroke="url(#a${u})" stroke-width="3.6"/></g></g>`;
  },
  subtitulos: u => `<g class="rb-tarjeta"><rect x="8" y="54" width="48" height="36" rx="8" fill="#fff" stroke="#dde3ea" stroke-width="1.2"/>
      <text x="15" y="72" font-size="14" font-weight="800" fill="url(#a${u})" font-family="Inter,system-ui,sans-serif">Aa</text>
      <rect class="rb-l1" x="15" y="77" width="34" height="4.5" rx="2.25" fill="url(#a${u})"/><rect class="rb-l2" x="15" y="83.5" width="22" height="4.5" rx="2.25" fill="url(#b${u})"/></g>`,
  graficos: u => `<g class="rb-tri"><path d="M38 48 L54 76 L22 76Z" fill="url(#b${u})" stroke="url(#b${u})" stroke-width="4" stroke-linejoin="round"/><path d="M38 48 L54 76 L22 76Z" fill="url(#br${u})"/></g>
    <g class="rb-bola"><circle cx="22" cy="82" r="11" fill="url(#a${u})"/><circle cx="22" cy="82" r="11" fill="url(#br${u})"/></g>
    <path class="rb-chispa" d="M48 82 Q49.5 88 55 89.5 Q49.5 91 48 97 Q46.5 91 41 89.5 Q46.5 88 48 82Z" fill="url(#a${u})"/>`,
  sonido: u => `<g class="rb-nota"><ellipse cx="22" cy="82" rx="9" ry="6.8" transform="rotate(-22 22 82)" fill="url(#a${u})"/><rect x="27" y="50" width="5" height="33" rx="2.5" fill="url(#a${u})"/>
      <path d="M29.5 50 q16 2 18 16 q-6 -6 -18 -6z" fill="url(#a${u})"/><ellipse cx="20" cy="80" rx="3.5" ry="2" transform="rotate(-22 20 80)" fill="#fff" opacity=".55"/></g>
    <g class="rb-ecu">${[0, 1, 2].map(i => `<rect class="rb-e${i + 1}" x="${41 + i * 5.5}" y="${76 - [10, 16, 7][i]}" width="3.6" height="${[10, 16, 7][i] + 14}" rx="1.8" fill="url(#b${u})"/>`).join('')}</g>`,
  color: u => `<g class="rb-paleta"><path d="M30 54 C14 54 6 66 8 77 C10 88 22 94 32 92 C38 91 37 85 41 83 C46 81 54 82 55 72 C56 61 45 54 30 54Z" fill="#fff" stroke="#dde3ea" stroke-width="1.2"/>
      <circle cx="20" cy="70" r="5" fill="url(#a${u})"/><circle cx="31" cy="63" r="5" fill="url(#b${u})"/><circle cx="43" cy="67" r="5" fill="url(#c${u})"/><circle cx="21" cy="83" r="4.4" fill="#3a86ff"/></g>
    <g class="rb-pincel"><path d="M44 92 L58 60" stroke="#c98d3e" stroke-width="3.6" stroke-linecap="round"/><path d="M41.5 90 l5 2.4 l-3 6 q-3 1 -4.5 -1.5z" fill="url(#a${u})"/></g>
    <g class="v-cartel"><rect x="20" y="96" width="80" height="13" rx="6.5" fill="#fff" fill-opacity=".95" stroke="#051c2c" stroke-opacity=".15"/><text x="60" y="105.3" text-anchor="middle" font-size="8" font-weight="700" fill="#051c2c" font-family="Inter,system-ui,sans-serif">Color original</text></g>`,
  render: u => `<g class="rb-portatil"><path d="M12 52 h40 a3 3 0 0 1 3 3 v28 h-46 v-28 a3 3 0 0 1 3 -3z" fill="#eef2f6" stroke="#cfd7e1" stroke-width="1.2"/>
      <rect x="13.5" y="55.5" width="37" height="24" rx="1.5" fill="url(#b${u})" opacity=".9"/>
      <path d="M28 61 L39 67.5 L28 74Z" fill="#fff"/><rect x="16" y="76" width="32" height="2" rx="1" fill="#fff" opacity=".35"/><rect class="rb-progreso" x="16" y="76" width="32" height="2" rx="1" fill="#fff"/>
      <path d="M4 83 h56 l-4 7 h-48z" fill="url(#rb${u})" stroke="#cfd7e1" stroke-width="1"/><rect x="26" y="84.5" width="12" height="2" rx="1" fill="#b9c3cf"/></g>`,
  calidad: u => `<g class="rb-escudo"><path d="M31 50 L50 57 V73 C50 85 41 93 31 97 C21 93 12 85 12 73 V57Z" fill="url(#a${u})"/><path d="M31 50 L50 57 V73 C50 85 41 93 31 97 C21 93 12 85 12 73 V57Z" fill="url(#br${u})"/>
      <path class="rb-check" d="M22 73 L29 80 L41 66" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  revision: u => `<g class="rb-hoja"><rect x="10" y="54" width="40" height="44" rx="6" fill="#fff" stroke="#dde3ea" stroke-width="1.2"/><rect x="22" y="50" width="16" height="8" rx="3" fill="url(#b${u})"/>
      ${[66, 77, 88].map((y, i) => `<path class="rb-tick rb-t${i + 1}" d="M16 ${y} l3.5 3.5 l6 -7" stroke="url(#a${u})" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="29" y="${y - 2}" width="${[16, 12, 14][i]}" height="4" rx="2" fill="#cfd7e1"/>`).join('')}</g>
    <g class="rb-lapiz"><g transform="rotate(35 50 70)"><rect x="46" y="50" width="8" height="34" rx="2.5" fill="url(#a${u})"/><rect x="46" y="50" width="8" height="6" rx="2.5" fill="url(#b${u})"/><path d="M46 84 L50 93 L54 84Z" fill="#ffe2bd"/><path d="M48.6 90 L50 93 L51.4 90Z" fill="#3c4a5e"/></g></g>`,
};

const PUESTA = { escucha: u => ({ extra: cascos(u, 'b') }), sonido: u => ({ extra: cascos(u, 'b') }), calidad: () => ({ gafas: true }) };

export function figura(id, datos = {}) {
  const u = 'r' + (++uid);
  const obj = OBJETOS[id] || (() => '');
  return `<svg class="icono3d rb i-${id}" viewBox="0 0 120 110" aria-hidden="true">${defs(u, COLORES[id] ? id : 'render')}
    <ellipse class="v-sombra" cx="81" cy="101" rx="20" ry="4" fill="url(#so${u})"/>
    <ellipse cx="32" cy="99" rx="26" ry="3.5" fill="url(#so${u})"/>
    <g class="v-objeto">${obj(u, datos.brutos)}</g>
    <g class="v-icono">${robot(u, PUESTA[id]?.(u) || {})}</g>
    ${bocadillo}
    <g class="v-error"><circle cx="106" cy="14" r="10" fill="#f59e0b"/><circle cx="106" cy="14" r="10" fill="url(#br${u})"/><path d="M106 8.5 v6.5" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="106" cy="19.5" r="1.7" fill="#fff"/></g>
  </svg>`;
}
