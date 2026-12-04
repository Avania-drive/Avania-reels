-- Base avania_reels · ajustes del Revisor y del Editor que antes vivían solo en el navegador (4-dic-2026, Pascual:
-- «guarda todo lo que consideres en la base de datos»). Así se ven igual en el Mac Mini y en cualquier ordenador.
-- Claves: clientes (lista de clientes), librerias (estilos y efectos editados), ultimo (últimos valores del formulario).
-- Ni vídeos ni capturas ni claves: las conexiones de Google y los equipos siguen en /var/lib/avania-reels-editor (solo root).
CREATE TABLE IF NOT EXISTS ajustes (
  clave       text PRIMARY KEY,
  valor       jsonb NOT NULL,
  actualizado bigint NOT NULL,             -- ms del navegador: manda la más reciente
  usuario     text,
  cambiado    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ajustes OWNER TO reels_app;
