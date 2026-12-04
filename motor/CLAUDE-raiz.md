# Motor de Avania Reels (servidor)

Aquí trabaja el motor del Avania Reels · Editor (reels.goavania.com/editor). Cada pedido tiene su carpeta en `pedidos/`,
con su propio CLAUDE.md: el motor lanza Claude Code dentro de ella sin pantalla.

- **«Procesa los pedidos pendientes»** (o «y las aprobaciones nuevas»): ejecuta `avania-reels-motor procesar`. El motor mira
  Drive, pone en cola lo pendiente y lo atiende de uno en uno; se sigue en la web. Para ver cómo va: `avania-reels-motor estado`.
- Pausar y volver a activar: `avania-reels-motor pausar` · `avania-reels-motor seguir` (también desde Ajustes del Editor).
- Registro de cada trabajo: `registro-motor.txt` (aquí y en la carpeta Avania Reels de Drive).
- No trabajes a mano dentro de `pedidos/` salvo que Pascual lo pida, y nunca toques `brutos/`.
