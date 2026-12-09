# salida/estado.json · el contrato con la web

La web (sala de edición y panel de pedidos) lee este archivo cada 15–20 s. Escríbelo entero y de golpe
(`estado.json.tmp` + `mv`). Rutas de archivos: relativas a `salida/` (el motor añade los `fileId` de Drive).

```json
{
  "version": 1,
  "pedido": "2026-12-04 reel-implantes-a1b2",        // no lo cambies
  "cliente": "…", "nombre": "…",                      // no los cambies
  "estado": "En edición",                             // texto corto que ve Pascual. Con «lista» dentro = versión terminada.
                                                      // La web lo crea «Pendiente» (en cola) o «En espera» (Procesar: No; el motor no lo coge hasta que pasa a «Pendiente»)
  "puestoActivo": 3,                                  // 1–10 (10 = actualizar la revisión con las correcciones del Revisor)
  "puestos": {
    "1": { "estado": "hecho", "linea": "Brutos recibidos y comprobados", "dato": "2 brutos · 1,4 GB" },
    "2": { "estado": "hecho", "dato": "1.214 palabras" },
    "3": { "estado": "activo", "linea": "Quitando silencios: 14 de 31", "porcentaje": 45,
           "miniatura": "intermedias/miniaturas/corte.jpg" },
    "7": { "estado": "saltado", "dato": "Color original (lo pide el pedido)" }
  },                                                  // estado: hecho | activo | pendiente | error | saltado
  "esperaAprobacion": { "tipo": "corte", "archivo": "intermedias/corte_v1.mp4",
                        "nota": "He quitado 23 silencios y la toma repetida del principio." },   // o null
  // con correcciones del Revisor (puesto 10): { "tipo": "revision", "version": 2, "archivo": "intermedias/revision_v2.mp4", "nota": "…",
  //   "puntos": [ { "tiempo": "0:12.4", "tiempoPrevia": "0:10.9", "texto": "Subtítulo: «implante» bien escrito", "hecho": true },
  //               { "tiempo": "0:31.0", "tiempoPrevia": "0:28.2", "texto": "Quitar el icono", "hecho": false, "nota": "No hay icono en ese momento" } ] }
  // archivo (la previa con todo aplicado) es obligatorio; tiempoPrevia = dónde se ve cada arreglo en ella.
  // La web enseña la previa al lado de cada punto con «▶ Ver» y el botón «Generar» (= decision "aprobado") → render (8) y control de calidad (9).
  "error": { "puesto": 3, "texto": "El bruto 2 no tiene audio.", "queHacer": "Súbelo otra vez con audio y pulsa Reintentar." },  // o null
  "inicio": "2026-12-04T10:02:00Z",                   // lo pone el motor
  "actualizado": "2026-12-04T10:14:31Z",
  "restanteSeg": 900,                                 // tu estimación de lo que falta
  "versiones": [ { "v": 1, "archivo": "finales/reel-implantes_v1.mp4" } ],
  "correccionesAplicadas": [ "Correcciones - … - v1 (2026-12-04 12-30).md" ],
  "estilosAplicados": [ 1 ],
  "respuestas": [ … ], "ultimaRespuesta": { … },      // los escribe la web: consérvalos tal cual
  "muestraAntes": true, "automatico": false, "colorOriginal": false, "brutos": 2   // los pone la web al enviar: no los cambies
  // automatico: true = sin paradas (ni corte, ni muestra, ni revisión): hasta la versión lista de una vez. La web lo puede
  // activar en una parada («Aprobar y terminar en automático»): consérvalo al reescribir el estado.
}
```

`salida/respuestas.json` (lo escribe la web):

```json
{ "respuestas": [ { "tipo": "corte" | "muestra" | "revision", "archivo": "intermedias/corte_v1.mp4", "decision": "aprobado" | "cambios",
                    "texto": "Quita la frase del minuto 0:32", "cuando": "…", "quien": "…" } ] }
```
