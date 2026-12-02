# Plan UT22: por capas (cada capa compila y pasa `run-checks` por sí sola)

## Capa 1: Dominio y huella (lógica pura, sin BD)
- `Domain/Enums/TipoRegistroFacturacion.cs` (`ALTA`).
- `Domain/Entities/RegistroFacturacion.cs`: `Id`, `AutonomoId`, `FacturaId`, `Secuencia` (1..n por autónomo), `Tipo`, instantánea de los datos que entran en la huella (`IdEmisorFactura`, `NumSerieFactura` = `{Serie}-{Numero:D4}`, `FechaExpedicionFactura`, `TipoFactura`/`CuotaTotal` si D1 = AEAT, `ImporteTotal`), `FechaHoraHusoGenRegistro` (texto exacto que se hashea) + `Generado` (timestamptz), `AnteriorId`, `HuellaAnterior`, `Huella`.
- `Services/Verifactu/HuellaVerifactu.cs`: `Canonico(...)` + `Calcular(...)` → SHA-256 de UTF-8 en hexadecimal mayúsculas, con InvariantCulture e importes con 2 decimales y punto.
- `Services/Verifactu/VerificadorCadena.cs`: recorre por `Secuencia`, recalcula cada huella y comprueba `AnteriorId` y `HuellaAnterior` contra el registro precedente. Devuelve el primer registro incoherente y el motivo.
- Pruebas: vectores fijos **independientes** (ejemplo oficial de la AEAT y/o registro #3 del mockup, verificados con Python), cadena correcta, dato alterado, enlace alterado, huella anterior alterada, primer registro con anterior.

## Capa 2: Persistencia
- `RegistroFacturacionConfiguration.cs` + migración `registros_facturacion`:
  - índice único `FacturaId` (un alta por factura, req. 4, PA 1589);
  - índice único `AnteriorId` filtrado NOT NULL (un solo sucesor, req. 4, PA 1590);
  - índice único `(AutonomoId)` filtrado `AnteriorId IS NULL` (un único inicio de cadena por autónomo);
  - índice único `(AutonomoId, Secuencia)`;
  - FK Restrict a facturas, usuarios y al propio anterior.
- Inmutabilidad (req. 7, PA 1598): guarda en `ApplicationDbContext.SaveChanges` que rechaza Modified/Deleted de `RegistroFacturacion` + **trigger PostgreSQL** que bloquea UPDATE/DELETE (decisión D3).
- Pruebas PostgreSQL: la migración aplica; UPDATE/DELETE fallan; los índices únicos rechazan un duplicado, una bifurcación y un segundo inicio.

## Capa 3: Servicio (enganche con PB-21)
- `Services/Verifactu/RegistroFacturacionService.cs`:
  - `PrepararAltaAsync(factura)`: lee el último registro del autónomo (máxima `Secuencia`) y añade el nuevo al contexto **sin guardar**;
  - `ListarAsync` y `VerificarAsync`, con autorización (D4).
- `FacturacionService.EmitirAsync`: tras numerar, llama a `PrepararAltaAsync` dentro de la transacción y del `SELECT … FOR UPDATE` que ya existen; un único `SaveChanges` y después el commit. Si falla cualquier cosa, la factura no queda emitida (se descarta la transacción) y se devuelve el error «No se pudo crear el registro de facturación…». Reintento sobre una factura ya EMITIDA: sale antes, sin crear registro (ya existe esa rama).
- Seam de prueba: interfaz `IGeneradorRegistroFacturacion` para forzar el fallo en las pruebas (PA 1591).
- Pruebas: InMemory (primer registro, segundo apunta al primero, reintento sin duplicado, fallo → borrador y sin número, autónomos separados, autorización) + PostgreSQL (dos emisiones concurrentes forman secuencia lineal, rollback real ante violación de unicidad).

## Capa 4: API
- `RegistrosFacturacionController`:
  - `GET /api/autonomos/{autonomoId}/registros-facturacion` (lista con la representación canónica);
  - `GET /api/autonomos/{autonomoId}/registros-facturacion/verificacion`.
- Sin PUT, PATCH ni DELETE. Una prueba comprueba que no existe ninguna ruta de modificación (PA 1598).
- DTOs en `Models/Response/RegistroFacturacionResponses.cs`. Errores con Resultado/ProblemDetails como el resto.

## Capa 5: Frontend
- `features/facturacion/registrosApi.ts`, `RegistroVerifactuVista.tsx`, pestaña «Registro Verifactu (N)» en `FacturacionVista.tsx`, con el aspecto de los mockups 1–4: aviso de «simulación académica», «Verificar cadena», tarjeta por registro, «Inicio de cadena» / «enlaza con #n», representación canónica desplegable y resultado coherente/incoherente con el registro señalado.
- Sin botones de alterar/restaurar ni casilla de simular fallo (req. 7).
- Error de emisión: el modal de emitir muestra el mensaje del backend (mockup 5).
- Gestor (si D4 = sí): misma vista de solo lectura en `FacturasClientePage`.
- `npm run lint && npm run build`.

## Capa 6: Documentación y guía de prueba manual
- `docs/UT22-verificacion.md` (formato de PB-13): archivos, decisiones, formato canónico documentado, PA → prueba, y SQL para las pruebas manuales:
  - alterar un importe (desactivando el trigger dentro de una transacción) y restaurarlo;
  - romper un enlace;
  - forzar el fallo de creación con un trigger temporal que lanza un error en el INSERT.

## Ajustes incorporados tras el escéptico (no son de criterio: corrigen fallos)
- `EmitirAsync` hoy traduce cualquier `UniqueViolation` a «NumeroEnConflicto» (`FacturacionService.cs:197`). Se distinguirá por nombre de restricción para que un conflicto de cadena dé su propio error.
- `Factura.Emitida` y `FechaHoraHusoGenRegistro` usarán el mismo instante (una sola lectura de `timeProvider`).
- `PrepararAltaAsync` exigirá una transacción activa cuando la base sea relacional y lanzará un error si no la hay, para que no se pueda usar sin el bloqueo.
- La verificación comprobará también que el texto de la fecha de generación coincide con el timestamptz guardado.
- Las pruebas InMemory no demuestran atomicidad (`GeneradorObligaciones.cs:15` devuelve null). Rollback, concurrencia e inmutabilidad solo cuentan con PostgreSQL.
- Los SQL de la guía manual irán dentro de `BEGIN … ROLLBACK` por defecto, para no dejar la base alterada.
- Cada índice único tendrá una prueba que falla si se quita.

## Decisiones de criterio (las decide el desarrollador)
- **D1. Formato canónico.** El mockup usa `TipoRegistro=ALTA` y no lleva `CuotaTotal`; la AEAT real usa `TipoFactura=F1&CuotaTotal=…`. Propuesta: AEAT real, verificable con el ejemplo oficial. Alternativa: el mockup tal cual.
- **D2. Fecha de generación.** Se guarda el texto exacto hasheado (`2026-06-16T15:24:01+02:00`, hora de Europe/Madrid) además del timestamptz. Alternativa: recalcular el texto desde UTC, que depende de la base de datos de zonas horarias.
- **D3. Trigger de inmutabilidad en PostgreSQL** además de la guarda en EF. Alternativa: solo la aplicación.
- **D4. Gestor vinculado:** solo lectura (consultar y verificar) reutilizando `PuedeConsultarAsync`. Alternativa: solo el autónomo.
- **D5. Serialización:** se reutiliza el `FOR UPDATE` sobre `usuarios` que ya usa la numeración, con los índices únicos como segunda barrera. Alternativa: advisory lock o `SERIALIZABLE`.
- **D6. ImporteTotal = `Factura.Total`** (base + IVA − retención, como ya calcula PB-21). Duda: no estoy seguro de si la AEAT descuenta la retención en ImporteTotal; hay que comprobarlo.
- **D7. `NumSerieFactura` = `{Serie}-{Numero:D4}`**, como `NumeroVisible` (el mockup usa 3 dígitos).
- **D8. Sin registros retroactivos** para facturas emitidas antes de la UT22.
