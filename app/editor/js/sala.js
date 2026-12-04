// La «sala de edición»: un robot de trabajo por puesto (robots.js) que se anima cuando le toca; el 10, «Actualizar la revisión», aplica las correcciones del Revisor.
// Lee el estado.json que escribe el motor (ver docs/estado-json.md).
import { PUESTOS } from './catalogo.js';
import { figura } from './robots.js';

// Los puestos los hacen robots de trabajo (app/editor/js/robots.js). Antes eran iconos de cristal (4-dic, cambiados el mismo día).
const NAVY = '#051c2c', ROJO = '#d50037', BLANCO = '#ffffff';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
