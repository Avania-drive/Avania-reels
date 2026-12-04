-- Base avania_reels (Postgres local avania-postgres), usuario reels_app. Creada el 4-dic-2026.
-- Revisiones del Revisor para verlas en cualquier ordenador: solo marcas y textos (ni vídeo ni capturas).
CREATE TABLE IF NOT EXISTS revisiones (
  id          text PRIMARY KEY,            -- huella del vídeo (SHA-256 de tamaño + primer y último mega)
  datos       jsonb NOT NULL,              -- la revisión entera (marcas y textos; sin capturas ni vídeo)
  actualizado bigint NOT NULL,             -- ms del navegador: manda la más reciente
  borrado     boolean NOT NULL DEFAULT false,
  usuario     text,
  cambiado    timestamptz NOT NULL DEFAULT now()
);
