// Revisiones en el servidor de AVANIA (Postgres avania_reels, a través del Editor) para verlas en cualquier ordenador
// (Pascual, 4-dic-2026). Solo marcas y textos: el vídeo y las capturas NO salen del ordenador.
// Manda la versión más reciente (campo actualizado); el servidor no deja que una vieja pise a una nueva.
const API = '/editor/api/revisiones';
const pendientes = new Map();   // id → revisión por subir
let temporizador = null, reintento = null;
let estado = 'ok';              // ok · subiendo · error
const oyentes = new Set();
export const alCambiar = fn => { oyentes.add(fn); fn(estado); };
const poner = e => { if (e !== estado) { estado = e; oyentes.forEach(fn => fn(e)); } };

// Lo que se sube: la revisión tal cual (no lleva imágenes; por si acaso, fuera cualquier campo con un Blob)
const limpia = rec => JSON.parse(JSON.stringify(rec, (k, x) => (x instanceof Blob ? undefined : x)));

export async function lista() {
  const r = await fetch(API, { cache: 'no-store' });
  if (!r.ok) throw new Error('servidor ' + r.status);
  return (await r.json()).revisiones || [];
}

/** La revisión guardada en el servidor ({ revision, borrado }) o null si no se puede consultar. */
export async function leer(id) {
  try {
    const r = await fetch(`${API}/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

export function subir(rec) {
  if (!rec?.id) return;
  pendientes.set(rec.id, limpia(rec));
  clearTimeout(temporizador);
  temporizador = setTimeout(vaciar, 1200);
}

export async function vaciar({ alSalir = false } = {}) {
  clearTimeout(temporizador); temporizador = null;
  if (!pendientes.size) return;
  poner('subiendo');
  for (const [id, rec] of [...pendientes]) {
    try {
      const cuerpo = JSON.stringify({ revision: rec });
      const r = await fetch(`${API}/${encodeURIComponent(id)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: cuerpo,
        keepalive: alSalir && cuerpo.length < 60000,
      });
      if (!r.ok) throw new Error('servidor ' + r.status);
      if (pendientes.get(id) === rec) pendientes.delete(id);
    } catch {
      poner('error');
      clearTimeout(reintento); reintento = setTimeout(vaciar, 30000);
      return;
    }
  }
  poner(pendientes.size ? 'subiendo' : 'ok');
}

/** Revisiones borradas en el servidor (por quien sea, también al eliminar un pedido): Map id → cuándo. */
export async function borradas() {
  const r = await fetch(`${API}?borradas=1`, { cache: 'no-store' });
  if (!r.ok) throw new Error('servidor ' + r.status);
  return new Map((await r.json()).borradas || []);
}

export async function borrar(id) {
  pendientes.delete(id);
  try { await fetch(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' }); } catch { }
}

/** Borra varias del servidor de una vez (23-dic). Devuelve cuántas ha borrado. */
export async function borrarVarias(ids) {
  for (const id of ids) pendientes.delete(id);
  const r = await fetch(`${API}/borrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'No he podido borrarlas en el servidor. Prueba otra vez.');
  return j.borradas;
}

window.addEventListener('online', () => vaciar());
