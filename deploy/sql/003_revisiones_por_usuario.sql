-- Base avania_reels · cada usuario con sus revisiones (23-dic-2026, Pascual: «cada uno de los usuarios tiene que tener su espacio
-- de vídeos de revisión, porque si no, se están mezclando todos»). La revisión pasa a ser de (propietario, huella del vídeo):
-- dos personas pueden revisar el mismo vídeo sin pisarse. Las de antes son de quien las guardó por última vez
-- (las que no tienen usuario, de Pascual: era el único).
ALTER TABLE revisiones ADD COLUMN IF NOT EXISTS propietario text;
UPDATE revisiones SET propietario = coalesce(usuario, 'pascual.vila@avania.es') WHERE propietario IS NULL;
ALTER TABLE revisiones ALTER COLUMN propietario SET NOT NULL;
ALTER TABLE revisiones DROP CONSTRAINT IF EXISTS revisiones_pkey;
ALTER TABLE revisiones ADD PRIMARY KEY (propietario, id);
CREATE INDEX IF NOT EXISTS revisiones_salida ON revisiones ((datos->'pedido'->>'salidaId'));
