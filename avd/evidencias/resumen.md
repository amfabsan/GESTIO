# Resumen de evidencias AVD

Generado por `avd/analizar_evidencias.py` a partir de las salidas sin procesar.

## Tabla 2. Pruebas ejecutadas antes y después de la ampliación

| Ejecución | Pruebas xUnit | Superadas | Fallidas | Omitidas |
|---|---|---|---|---|
| Suite existente | 507 | 454 | 0 | 53 |
| Suite ampliada | 647 | 594 | 0 | 53 |

Casos AVD nuevos: 140 (140 superados). Desglose:

- RF01 A1 + RNF01: 1 casos, 1 superados
- RF01 A2: 120 casos, 120 superados
- RF01 A3: 1 casos, 1 superados
- RF02: 1 casos, 1 superados
- RF02 A1 + RNF02: 4 casos, 4 superados
- RF02 A2: 1 casos, 1 superados
- RF02 A3: 12 casos, 12 superados

## Tabla 3. Cobertura por archivo antes y después de ampliar las pruebas

| Archivo | Líneas antes | Líneas después | Ramas antes | Ramas después |
|---|---|---|---|---|
| DocumentosService.cs | 512/628 (81,53 %) | 512/628 (81,53 %) | 219/274 (79,93 %) | 223/274 (81,39 %) |
| ExtractorCampos.cs | 184/186 (98,92 %) | 185/186 (99,46 %) | 246/306 (80,39 %) | 249/306 (81,37 %) |
| ExtractorCampos.Disposicion.cs | 245/246 (99,59 %) | 245/246 (99,59 %) | 327/384 (85,16 %) | 332/384 (86,46 %) |
| ExtractorCampos.Impuestos.cs | 54/56 (96,43 %) | 54/56 (96,43 %) | 69/76 (90,79 %) | 70/76 (92,11 %) |
| LectorDocumentoLocal.cs | 26/218 (11,93 %) | 203/218 (93,12 %) | 6/126 (4,76 %) | 103/126 (81,75 %) |
| PreprocesadorDocumento.cs | 330/409 (80,68 %) | 383/409 (93,64 %) | 199/260 (76,54 %) | 214/260 (82,31 %) |
| MotorOcrLatin.cs | 28/40 (70,00 %) | 39/40 (97,50 %) | 7/14 (50,00 %) | 11/14 (78,57 %) |
| DisposicionDocumento.cs | 19/22 (86,36 %) | 22/22 (100,00 %) | 6/6 (100,00 %) | 6/6 (100,00 %) |
| ValidadorArchivo.cs | 27/28 (96,43 %) | 28/28 (100,00 %) | 7/8 (87,50 %) | 8/8 (100,00 %) |
| **Total seleccionado** | **1425/1833 (77,74 %)** | **1671/1833 (91,16 %)** | **1086/1454 (74,69 %)** | **1216/1454 (83,63 %)** |

## Tabla 4. Precisión y duración por tipo de documento

| Grupo | n | Campos correctos | Media s | p95 s | Menos de 30 s |
|---|---|---|---|---|---|
| PDF con texto | 10 | 50/50 (100,00 %) | 0,09 | 0,13 | 10/10 |
| Imagen 300 ppp | 10 | 50/50 (100,00 %) | 19,96 | 20,70 | 10/10 |
| Imagen 150 ppp y giro | 10 | 48/50 (96,00 %) | 15,47 | 15,86 | 10/10 |

Diferencias de campo registradas:

- REAL-025 (FACTURA-005-150ppp-giro-5.png): FechaEmision: esperado="2026-05-11", obtenido=null
- REAL-028 (FACTURA-008-150ppp-giro-5.png): FechaEmision: esperado="2026-08-17", obtenido=null

Figura 1: `evidencias/figura1.png`. CSV de resultados: `evidencias/actual/resultados.csv`.
