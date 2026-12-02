# Brief UT22: Registro encadenado VeriFactu (simulación académica)

> Estado: **COMPLETO** (13-11-2026), con decisiones de criterio pendientes de que el desarrollador elija tras la revisión del escéptico.

Rama: `UT22-RegistroEncadenadoVerifactu`. Dependencia: PB-21 (`FacturacionService.EmitirAsync`). Entrega por capas: el desarrollador hace commit y push de cada capa.

## 1. Solución
El desarrollador delega el diseño en Claude («haz lo que consideres») y pide **que se le explique al terminar**. El examen cubrirá ese diseño.
Nota para la línea de los viernes: el diseño de la solución es lo que se ha dejado de practicar en esta tarea.

## 2. A quién va dirigida
Al **autónomo** que emite facturas. El gestor vinculado: lo decide Claude buscando lo más profesional (propuesta: solo lectura; decisión de criterio).

## 3. Alcance
**Dentro:** los 8 requisitos funcionales y los criterios de aceptación de la historia, lo más parecido posible al VeriFactu real.
**Fuera:**
- envío a la AEAT;
- QR (UT23);
- anulaciones, firma electrónica y certificación.

**La pestaña «Emitidas» no cambia.** Incluye facturas subidas por otra funcionalidad, que no generan registro, así que «Emitidas (4)» frente a «Registro (3)» es correcto.

**Requisito 7 al pie de la letra (respuesta A):** la aplicación no ofrece ninguna forma de editar ni eliminar registros. El botón «alterar dato / restaurar» del mockup 4 y la casilla «simular fallo» del mockup 5 **no** se implementan en la interfaz. Esos escenarios se cubren con pruebas automáticas y con un procedimiento SQL documentado para las pruebas manuales.

**Formato canónico (respuesta D):** copiarlo para que sea lo más realista posible. Hay un conflicto entre el mockup y la AEAT real; se decide en la decisión D1.

## 4. Terminado, de forma observable
- **Pruebas de aceptación de Worki** (UT 495, Sprint 2):
  - 1589: evitar registros duplicados al reintentar la emisión;
  - 1590: mantener una única secuencia en la cadena;
  - 1591: revertir la emisión si falla la creación del registro;
  - 1592: cadena independiente por autónomo;
  - 1593: impedir la consulta de registros de otro autónomo sin autorización;
  - 1594: detectar una alteración en los datos de un registro;
  - 1595: detectar una alteración en el encadenamiento;
  - 1598: impedir la eliminación de un registro.
  - (No se ven 1596 ni 1597 en la captura: pendiente de confirmar.)
  Cada PA tendrá al menos una prueba automática con su número en el nombre. Las de concurrencia, rollback e inmutabilidad se ejecutan contra PostgreSQL (`GESTIO_TEST_POSTGRES`) y no cuentan como superadas si se omiten.
- **Interfaz** como los mockups 1–3 y 4 (resultado de incoherencia), sin los controles de pruebas.
- `node .claude/scripts/run-checks.js` en verde (backend + lint/build del frontend).
- **Prueba manual del desarrollador** al terminar, con la guía `docs/UT22-verificacion.md`: pasos y SQL para alterar un dato, romper un enlace y forzar un fallo de creación.

## Referencias
- Mockups (5 capturas, 13-11-2026) y código del prototipo: `src/sprint2.ts:458-502` del zip «Crear prototipo - Sprint 2 - UT1413.zip».
- Vector del mockup, verificado con Python: registro #3 → `04804D53…BD7D`.
- Ejemplo oficial de la AEAT (alta), verificado con Python: `…TipoFactura=F1&CuotaTotal=12.35&ImporteTotal=123.45&Huella=&FechaHoraHusoGenRegistro=2024-01-01T19:20:30+01:00` → `3C464DAF…2F60`.
