# Plan UT23 · PB-23 (propuesta de Claude, pendiente de aprobar)

## Idea central

Al emitir, la factura recibe un **código público aleatorio** (`Factura.CodigoPublico`) que se guarda en la misma
transacción y el mismo `SaveChanges` que la emisión y el registro de UT22. El QR codifica solo `<UrlPublicaBase>/f/<código>`.
El backend genera la imagen con QRCoder, que ya está en el csproj, a partir del código guardado; por eso es siempre la
misma. Una página pública sin sesión muestra emisor, serie y número, fecha y total, junto con el aviso de demostración.

Realismo VeriFactu: el QR se coloca en la factura y se acompaña de la leyenda, como en el sistema real. Lo que se
aparta del real **a propósito** es que la URL de la AEAT incluye NIF, número, fecha e importe; aquí está prohibido
(requisito 2 y prueba 1609), así que se usa un identificador opaco y la página de GESTIO hace el papel del «cotejo».

## Capas (cada una compila y se prueba por sí sola)

### Capa 1 · Dominio y persistencia
- `Domain/Entities/Factura.cs`: `string? CodigoPublico`.
- `Services/Verifactu/CodigoPublicoFactura.cs`: `Generar()` usa `RandomNumberGenerator.GetString`, con alfabeto
  base62 y 22 caracteres (≈131 bits, sin sesgo de módulo), y `EsFormatoValido(string)`.
- `FacturaConfiguration.cs`: columna con longitud máxima 22 y un índice único filtrado (`"CodigoPublico" IS NOT NULL`).
- Migración `CodigoPublicoFacturaUT23` (con el backfill de la sección 6 si se aprueba).
- Pruebas: formato, longitud y alfabeto; 10.000 generaciones sin repetidos; índice único (`[PostgreSqlFact]`).

### Capa 2 · Servicio
- `FacturacionService.EmitirAsync`: asigna `CodigoPublico` justo antes de `PrepararAltaAsync`. Si `SaveChanges` falla,
  se revierte con todo lo demás.
- `Infrastructure/VeriFactu/QrFacturaService.cs` (QRCoder): construye la URL con `Verifactu:UrlPublicaBase` y genera
  la imagen PNG en base64 con nivel de corrección M. La construcción del contenido va separada para poder probarla.
- `Services/Verifactu/ConsultaPublicaFacturaService.cs`: si el formato no es válido, devuelve 404 sin consultar la BD.
  Si es válido, busca la factura `EMITIDA` con ese código y proyecta solo los 4 campos. Cualquier fallo devuelve el
  mismo error genérico.
- Pruebas: 1601, 1603, 1604, 1605, 1608 y 1609 a nivel de servicio; si la emisión se revierte, no queda código.

### Capa 3 · API
- `FacturaResponse`: `Qr { Url, ImagenPngBase64 }` solo si la factura está emitida y tiene código; `null` si no.
- `Controllers/FacturasPublicasController.cs`: `GET /api/publico/facturas/{codigo}` sin leer `ICurrentUserService`
  y sin ningún otro verbo. Respuesta `FacturaPublicaResponse(EmisorNombre, SerieNumero, Fecha, Total, Aviso)`.
- `appsettings.Development.json`: `Verifactu:UrlPublicaBase`.
- Pruebas: con y sin cabecera la respuesta es idéntica; la respuesta tiene exactamente esos campos; 404 uniforme.

### Capa 4 · Frontend
- `features/facturacion/QrPublicoPage.tsx` y la ruta `/f/:codigo` **fuera** de `AppLayout` y de los guards. Hace la
  llamada sin `X-Usuario-Id`. El diseño sigue el prototipo: aviso ámbar y tarjeta, o «Enlace no válido».
- `FacturaDetalleModal.tsx`: vista imprimible con el bloque QR y la leyenda «Demostración académica: factura no
  cotejable en la AEAT», un recuadro discontinuo en los borradores y «Descargar PDF» = `window.print()` con CSS `@media print`.
- `vite.config.ts`: `server.host: true` para que el móvil llegue por la red local (decisión pendiente).
- Comprobación: lint, build y capturas (vista imprimible, PDF, móvil, enlace no válido, borrador).

## Supuestos sin comprobar
- El móvil y el PC están en la misma wifi y el cortafuegos de Windows deja pasar el puerto 5173.
- Ninguna prueba existente compara `FacturaResponse` campo a campo; si lo hiciera, se rompería al añadir `Qr`.
