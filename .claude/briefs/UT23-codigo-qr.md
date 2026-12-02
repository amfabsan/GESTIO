# Brief UT23 · PB-23 Código QR en factura

Rama: `UT23-CodigoQRFactura` · Dependencias: PB-21 (emisión), PB-22 (registro encadenado, UT22).

## 1. Solución (según el desarrollador)

Respuesta literal: «piensa tú cuál es la mejor solución que cubra todo», con la condición de que sea lo más realista
posible respecto a VeriFactu sin conectar con la AEAT. **La solución es propuesta de Claude; el desarrollador debe
aprobarla y poder defenderla.** Propuesta en la sección 5.

## 2. Destinatarios

- El cliente que recibe la factura: escanea el QR del PDF con su móvil y ve que la factura existe y coincide.
- El profesor y el tribunal: tienen que entender sin explicaciones que es una simulación, no un cotejo con la AEAT.

## 3. Fuera de alcance (derivado de los requisitos de PB-23)

- Cotejo real con la AEAT, envío de registros y la URL oficial `ValidarQR` de la AEAT. Esa URL lleva NIF, número,
  fecha e importe, y el requisito 2 lo prohíbe.
- Edición, anulación o rectificación desde la página pública.
- Datos del cliente, líneas, documentos, contactos o mensajes en la página pública.
- Revocar o regenerar un QR.
- Generar el PDF en el servidor (necesitaría una dependencia que no está en TechStack.md): se usa la impresión del
  navegador («Guardar como PDF»). *Decisión pendiente.*
- Facturas emitidas antes de esta UT: *decisión pendiente* (ver sección 6).

## 4. «Terminado», de forma observable

| Prueba | Evidencia |
|---|---|
| 1601 Mismo QR en consultas posteriores | Prueba backend: dos consultas devuelven el mismo código, la misma URL y la misma imagen |
| 1602 QR en el PDF | Prueba backend: una factura emitida trae el QR. Captura de la vista imprimible y del PDF guardado |
| 1603 Borrador sin QR | Prueba backend: un borrador no trae QR ni código. Captura de la vista previa del borrador |
| 1604 Enlace que no corresponde a ninguna factura | Prueba backend: un código inexistente, uno modificado, uno malformado y el de un borrador dan la misma respuesta 404 sin datos. Captura de «Enlace no válido» |
| 1605 Consulta pública sin sesión | Prueba backend: el endpoint público responde sin `X-Usuario-Id` y los datos coinciden con la factura. Captura del móvil tras escanear |
| 1607 Sin acceso a información privada | Prueba backend: la respuesta pública contiene solo los campos permitidos; no hay POST, PUT ni DELETE públicos |
| 1608 QR distintos para facturas distintas | Prueba backend: dos emisiones dan códigos distintos. Índice único probado con `[PostgreSqlFact]` |
| 1609 El QR no contiene datos fiscales | Prueba backend: el contenido del QR es exactamente `<base>/f/<código>`, sin NIF, número, fecha ni importe |

Además, `node .claude/scripts/run-checks.js` debe pasar con **0 pruebas omitidas**, lo que exige definir `GESTIO_TEST_POSTGRES`.

## 5. Plan

Ver `.claude/briefs/UT23-plan.md`.

## 6. Decisiones aprobadas por el desarrollador (2026-11-14, «Sí, todas»)

- D1: el código se guarda en `facturas.CodigoPublico`, con un trigger en la BD que impide modificarlo o borrarlo una vez asignado.
- D2: la imagen QR la genera el backend con QRCoder y solo va en el detalle (`FacturaResponse`), no en el listado. La prueba 1601 compara código y URL, no los bytes de la imagen.
- D3: «Descargar PDF» usa la impresión del navegador; no se añade ninguna librería de PDF. La prueba 1602 se demuestra con una captura.
- D4: las facturas emitidas antes de UT23 se quedan sin QR y muestran la leyenda «anterior a la implantación». No se rellenan códigos.
- D5: el QR lleva una URL opaca, `<base>/f/<código>`.
- D6: la página pública muestra solo el nombre del emisor, sin NIF. Código inexistente, malformado o de borrador: el mismo 404.
- D7: `Verifactu:UrlPublicaBase` en la configuración; la URL se recalcula a partir del código. Vite escucha en la red local solo con el script `dev:lan`.
