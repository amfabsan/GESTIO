# Plan UT27 · Recepción de documentos por WhatsApp

Brief: `.claude/briefs/UT27-whatsapp.md`. Cinco capas, cada una compila y pasa `run-checks` por sí sola.

## Capa 1 · Dominio y persistencia

- `Domain/Enums/OrigenDocumento.cs`: añadir `WHATSAPP = 2` (la columna ya es texto de 20).
- `Domain/Entities/Documento.cs`: `string? ReferenciaMensaje` (id `wamid.…` del mensaje, máx. 128).
- `Domain/Entities/NumeroWhatsapp.cs` + `Domain/Enums/EstadoNumeroWhatsapp.cs` (`PENDIENTE`, `VERIFICADO`):
  `Id, UsuarioId, Telefono? (E.164 sin «+»), Estado, CodigoVerificacion?, CodigoCaducaEn?, FechaVerificacion?`.
- `Domain/Entities/MensajeWhatsappRecibido.cs` + `Domain/Enums/ResultadoMensajeWhatsapp.cs`
  (`EN_CURSO`, `DOCUMENTO_CREADO`, `RECHAZADO`, `NO_VINCULADO`, `FALLIDO`, `VERIFICACION`, `IGNORADO`):
  `MensajeId, Telefono, Tipo, FechaRecepcion, Resultado, Motivo?, DocumentoId?`. Sirve para la idempotencia y como registro
  de fallos (requisito 8). No guarda el contenido del archivo.
- Configuraciones Fluent:
  - índice único `documentos.ReferenciaMensaje` (filtrado `IS NOT NULL`);
  - índice único `numeros_whatsapp.UsuarioId` (un número por autónomo);
  - índice único `numeros_whatsapp.Telefono` filtrado a `Estado = 'VERIFICADO'` (un número verificado solo puede pertenecer a
    una cuenta: «asociado de forma inequívoca»);
  - índice único `numeros_whatsapp.CodigoVerificacion` filtrado `IS NOT NULL`;
  - clave primaria `mensajes_whatsapp.MensajeId`.
- Migración `UT27WhatsApp`.
- Pruebas: `[PostgreSqlFact]` de los índices únicos (dos documentos con la misma referencia, dos verificados con el mismo teléfono).

## Capa 2 · Vinculación y verificación del número (PA 3605)

- `Services/Whatsapp/VinculacionWhatsappService.cs`:
  - `IniciarAsync(autónomo)`: crea o reinicia su `NumeroWhatsapp` en `PENDIENTE` con el código `GESTIO-XXXXXX`
    (6 caracteres de un alfabeto de 31 sin ambiguos, `RandomNumberGenerator`; unos 887 millones de combinaciones),
    que caduca a los 15 min. Si ya estaba verificado, la nueva verificación lo sustituye solo cuando se complete.
  - `ObtenerAsync(autónomo)`: estado, teléfono enmascarado (`+34 6•• ••• •12`), código pendiente y caducidad, y el número del
    canal de GESTIO que hay que escribir.
  - `VerificarDesdeMensajeAsync(telefono, texto)`: si el texto contiene un código vigente, asocia **el número que lo envía**
    (lo autentica WhatsApp) y lo marca `VERIFICADO`. Si ese teléfono ya está verificado en otra cuenta, se rechaza con un
    mensaje genérico. Un código caducado o inexistente da la misma respuesta genérica.
  - Solo el rol `AUTONOMO` puede vincular.
- `Controllers/WhatsappVinculacionController.cs`: `GET` y `POST /api/whatsapp/vinculacion` (cabecera `X-Usuario-Id`, como el resto).
- Pruebas (PA 3605): código válido → verificado; caducado → no; número ya verificado en otra cuenta → no y sin revelar nada;
  gestor → 403; reiniciar invalida el código anterior.

## Capa 3 · Recepción de archivos (PA 3600-3604, 3606, 3607)

- `Domain/Interfaces/IProveedorWhatsapp.cs`: `ObtenerMediaAsync(mediaId)` (metadatos: mime y tamaño),
  `DescargarMediaAsync(mediaId, máximo)` (en `MemoryStream`, se corta si supera el máximo) y `EnviarTextoAsync(telefono, texto)`.
- `Services/Whatsapp/MensajeEntrante.cs`: `MensajeId, Telefono, Tipo (IMAGEN/DOCUMENTO/TEXTO/OTRO), MediaId?, NombreArchivo?, MimeType?, Texto?`.
- `Services/Whatsapp/RecepcionWhatsappService.cs`, `ProcesarAsync(MensajeEntrante)`:
  1. **Reclama el mensaje**: inserta `MensajeWhatsappRecibido(EN_CURSO)`. Si la clave ya existe → entrega repetida: no se hace
     nada ni se responde (PA 3603).
  2. Busca un `NumeroWhatsapp` `VERIFICADO` con ese teléfono. Si es texto, intenta verificar un código (capa 2).
     Si no hay número verificado → `NO_VINCULADO`, respuesta genérica, **el archivo no se descarga** (PA 3606).
  3. Texto o tipo no admitido de un número vinculado → respuesta con la ayuda (solo se admiten PDF, JPG, PNG).
  4. Comprueba el tamaño con los metadatos antes de descargar; descarga en memoria; nombre: el del documento, o
     `whatsapp-<fecha>.jpg/png` para las fotos.
  5. Llama a `DocumentosService.SubirAsync` con `origen = WHATSAPP` y `referenciaMensaje`. Es el mismo método que la web:
     mismas comprobaciones de tipo/tamaño/firma, mismo hash, duplicados de PB-10, mismo evento de historial y mismo
     procesamiento (PA 3601).
  6. Éxito → `DOCUMENTO_CREADO` y confirmación: «Hemos recibido tu documento «X». Queda pendiente de procesamiento y revisión.»
     (no afirma que esté validado). Error de validación → `RECHAZADO` + el mensaje de PB-05 (PA 3602).
     Fallo de almacenamiento o descarga → `FALLIDO`, `LogError`, respuesta de error y **ninguna confirmación** (PA 3604).
  7. Un fallo al enviar la respuesta se registra, pero no deshace el documento.
- `Services/DocumentosService.cs`: `SubirAsync` gana dos parámetros opcionales (`origen`, `referenciaMensaje`). La web no cambia.
  El texto del evento de subida dice «recibido por WhatsApp» cuando corresponde.
- Pruebas con un `ProveedorWhatsappFalso` (graba los mensajes enviados) y almacenamiento en memoria o que falla:
  una por PA. La 3607 consulta como gestor con vinculación ACTIVA, PENDIENTE y FINALIZADA (reutiliza `AccesoDocumentos`).

## Capa 4 · Integración con Meta (webhook real)

- `Common/WhatsappOptions.cs` (sección `Whatsapp`): `Habilitado, NumeroVisible, PhoneNumberId, TokenAcceso, AppSecret,
  TokenVerificacion, VersionApi = "v21.0", UrlGraph = "https://graph.facebook.com"`. Si `Habilitado`, se validan al arrancar.
  Los secretos van en `dotnet user-secrets`; en `appsettings.json` solo `Habilitado: false`.
- `Infrastructure/Whatsapp/FirmaWebhookMeta.cs`: HMAC-SHA256 del cuerpo sin procesar con el App Secret; comparación
  con `CryptographicOperations.FixedTimeEquals`.
- `Infrastructure/Whatsapp/LectorWebhookMeta.cs`: JSON de Meta → `MensajeEntrante[]`. Ignora los `statuses`.
- `Infrastructure/Whatsapp/ProveedorWhatsappMeta.cs`: `HttpClient` tipado (`AddHttpClient`, ya incluido en ASP.NET Core).
- `Controllers/WhatsappWebhookController.cs`:
  - `GET /api/whatsapp/webhook`: reto `hub.mode`/`hub.verify_token`/`hub.challenge`.
  - `POST`: lee el cuerpo, firma inválida → 401 sin procesar nada (requisito 5); válida → procesa cada mensaje y responde 200.
    Canal deshabilitado → 404.
- `Program.cs`: registro de opciones, servicios y `HttpClient`.
- Pruebas: firma válida, inválida y ausente; lector con cargas reales de ejemplo (imagen, documento, texto, statuses);
  proveedor contra un `HttpMessageHandler` falso (descarga en dos pasos y envío); el controlador procesa el mismo cuerpo
  dos veces → un documento.

## Capa 5 · Frontend (siguiendo el Figma cuando sea accesible; si no, `estilos.ts`)

- `features/whatsapp/whatsappApi.ts`, `hooks/useVinculacionWhatsapp.ts`, `components/VinculacionWhatsappCard.tsx`:
  estado, botón «Vincular número», el código grande y el número al que enviarlo, cuenta atrás y sondeo hasta `VERIFICADO`.
- Ubicación: tarjeta en `PerfilFiscalPage` (rol autónomo) o en una página nueva `/autonomo/whatsapp` con enlace en `Navbar`
  (a decidir según el Figma).
- Buzón: etiqueta «WhatsApp» en los documentos con ese origen.
- Comprobación: `npm run lint && npm run build` y capturas.

## Demo con móvil real (configuración del desarrollador)

App de Meta con WhatsApp, móvil añadido como destinatario de prueba, `dotnet user-secrets set Whatsapp:…`,
túnel HTTPS (cloudflared/ngrok) → URL del webhook en Meta con el token de verificación, suscripción al campo `messages`.

## Revisión del escéptico y decisiones del desarrollador (2026-11-25)

Estas decisiones **sustituyen** a lo que diga arriba cuando choquen.

- **D1 → segundo plano** (decidido por el desarrollador). En la petición del webhook, de forma síncrona, solo se hace esto:
  firma → lectura → reclamar el mensaje → identificar el número. Los números no vinculados y los códigos de verificación
  se resuelven ahí mismo. Si es un archivo de un número vinculado, se guarda la fila `EN_CURSO` con `MediaId`, `MimeType` y
  `NombreArchivo`, se encola en un `Channel` y se responde 200. Un `BackgroundService` (`ProcesadorMensajesWhatsapp`) descarga el
  archivo, llama a `SubirAsync(..., procesar: false)`, **confirma** y luego llama a `ProcesarAsync`: mismos estados que la
  web, y la confirmación sale antes del OCR, así que «pendiente de procesamiento» es cierto. Al arrancar, se vuelven a encolar
  las filas `EN_CURSO`.
- **D2 → número escrito + código** (desarrollador). El autónomo escribe su número; el código solo vale si llega
  **desde ese número**. Campos: `TelefonoVerificado?`, `TelefonoPendiente?`, `CodigoVerificacion?`, `CodigoCaducaEn?`,
  `FechaVerificacion?`. El número verificado anterior sigue activo hasta que se verifique el nuevo. El código tiene que ser el
  mensaje completo (`GESTIO-XXXXXX`, sin distinguir mayúsculas ni espacios), no un trozo de un texto más largo.
- **D3/D4 → reprocesar si falló** (desarrollador). Si llega otra vez un mensaje ya terminado (`DOCUMENTO_CREADO`,
  `RECHAZADO`, `NO_VINCULADO`), se ignora en silencio. Si llega otra vez un `FALLIDO`, o un `EN_CURSO` de hace más de 5 min, se
  vuelve a encolar. El índice único de `documentos.ReferenciaMensaje` impide un segundo documento; si ya existe, se marca
  `DOCUMENTO_CREADO` sin confirmar otra vez.
- **D6 → añadir desvincular** (desarrollador): `DELETE /api/whatsapp/numero` y un botón en la web.
- **Cambios técnicos que se aceptan sin decisión:**
  - Cuerpo del POST leído en bruto, con un límite de 1 MB, antes de calcular el HMAC.
  - Formato `sha256=<hex>` validado y longitudes comparadas antes de `FixedTimeEquals`.
  - `hub.verify_token` comparado en tiempo constante.
  - El webhook no usa `X-Usuario-Id`.
  - Cada mensaje de un POST se procesa de forma aislada: el fallo de uno no da 500 y no hace que Meta reenvíe el lote.
  - Un número no vinculado recibe **siempre el mismo texto**, sea cual sea el contenido, incluido un código erróneo o un
    número ya verificado en otra cuenta.
  - `mensajes_whatsapp` **no guarda teléfonos**: `UsuarioId?` solo si el número está vinculado; para responder se usa el
    teléfono verificado del usuario.
  - `Motivo` es un código interno, nunca texto del usuario ni nombre de archivo.
  - `ResultadoMensajeWhatsapp` se queda en: `EN_CURSO`, `DOCUMENTO_CREADO`, `RECHAZADO`, `NO_VINCULADO`, `FALLIDO`
    y **`RESPONDIDO`**. Este último se añadió en la capa 1 como estado final de los textos que no crean documento (código,
    ayuda); lo aprobó el desarrollador el 2026-11-25 tras el NO APTO del revisor.
  - Restricciones CHECK añadidas tras la revisión de la capa 1: teléfono E.164 sin «+», código `^GESTIO-[A-Z0-9]{6}$`
    en mayúsculas, `ReferenciaMensaje` si y solo si `Origen = WHATSAPP`.
  - Nombres: `NumeroWhatsapp` / `VerificacionNumeroWhatsappService`, para no confundirlo con las `Vinculaciones` de asesoría.
  - Si falla la base de datos en `SubirAsync` (lanza una excepción, no devuelve un `Resultado`), el mensaje queda `FALLIDO` y no
    hay confirmación; tiene prueba propia.
- **Se anota en el informe sin cambiar el plan:**
  - Identidad por `X-Usuario-Id`: es la deuda del Sprint 1 y afecta también a iniciar la vinculación.
  - Copias del archivo en Meta y en el túnel: quedan fuera del control de GESTIO.
  - La PA 3607 no necesita código nuevo; solo tiene prueba.
  - «0 omitidas» exige `docker compose up -d` y `GESTIO_TEST_POSTGRES`.

## Decisiones tomadas al implementar la capa 2 (pendientes de que el desarrollador las confirme)

- Ruta: `api/whatsapp/numero` (`GET`, `POST verificacion`, `DELETE`) en lugar de `api/whatsapp/vinculacion`, por el criterio
  de nombres (no confundir con las vinculaciones de asesoría).
- Normalización: sin «+»/«00» solo se acepta un móvil español de 9 cifras (6/7) o 11 cifras que empiecen por 34.
- Código: 32 símbolos sin 0/O/1/I (≈1.070 millones), 15 min; se acepta sin guion y con espacios o minúsculas, pero el
  mensaje entero tiene que ser el código.
- Máscara: solo las 3 últimas cifras (`+••••••••222`), sin prefijo (sustituye a `+34 6•• ••• •12`, que fallaba con
  prefijos de 1 o 3 cifras).
- Con el canal deshabilitado no se genera código (`whatsapp.canal_no_disponible`, 503); consultar sí se puede.
- El número verificado en otra cuenta no se revela en la web; la verificación falla igual que con un código erróneo.
- Ante una colisión de índice el servicio solo desconecta su propia entidad (no `ChangeTracker.Clear()`). Su
  `SaveChangesAsync` guardaría también cambios pendientes del llamador: la capa 3 debe guardar la reclamación del
  mensaje **antes** de llamar a la verificación.

## Decisiones tomadas al implementar la capa 3 (pendientes de que el desarrollador las confirme)

- Texto de un número vinculado: si no es un código → ayuda; si es un código rechazado → «código no válido». Un número
  NO vinculado recibe siempre `TextosWhatsapp.NumeroNoVinculado`, también con un código erróneo.
- Un número en verificación todavía no puede enviar documentos.
- Nombres: foto → `whatsapp-<fecha>.jpg/png`; documento sin extensión → se añade la de su MIME.
- Confirmación: «Hemos recibido «X». Queda pendiente de procesamiento y revisión; puedes seguir su estado en tu buzón».
- Un archivo idéntico a otro ya guardado (PB-10) se incorpora con el aviso de posible duplicado y se confirma.
- Tope de 5 intentos por mensaje; después → FALLIDO `intentos_agotados` y respuesta de error.
- EN_CURSO abandonado (más de 5 min) sin archivo guardado → una nueva entrega lo trata como nuevo.
- Si un intento creó el documento y murió antes de extraerlo, el reproceso lo extrae pero no vuelve a confirmar (el
  autónomo puede quedarse sin confirmación en ese caso límite). Si el proceso muere entre confirmar y extraer, el
  documento queda en SUBIDO, igual que una subida web que muere en el mismo punto.
- Desvinculado con el archivo en la cola → NO_VINCULADO sin respuesta (no se guarda el teléfono).
- Hasta la capa 4 se registra `ProveedorWhatsappDesactivado` (no envía, falla al descargar).

## Decisiones tomadas al implementar la capa 4 (pendientes de que el desarrollador las confirme)

- Se descartan los mensajes cuyo `metadata.phone_number_id` no es el configurado (requisito 5), los remitentes sin
  formato E.164 sin «+» y, como tipo no admitido, las imágenes o documentos sin id de adjunto.
- El token solo se envía a una URL de descarga https; `User-Agent: Gestio/1.0`; timeout de 30 s.
- Los errores de la Graph API conservan su cuerpo (máx. 500 caracteres) en el registro.
- Webhook: cuerpo máx. 1 MB (413); firma inválida 401; JSON roto 400; JSON válido con tipos inesperados se ignora (200);
  canal deshabilitado 404. `hub.verify_token` comparado por hash en tiempo constante.
- Opción `NumeroCanal` (el plan decía `NumeroVisible`). `appsettings.json` lleva también los valores no secretos
  (`PhoneNumberId` vacío, `VersionApi`, `UrlGraph`); los secretos van en `dotnet user-secrets`.
- `UserSecretsId` en el csproj (no es una dependencia nueva).

## Decisiones tomadas al implementar la capa 5 (pendientes de que el desarrollador las confirme)

- Ubicación según el Figma: botón «Desde WhatsApp» en el Buzón que abre `Overlay_WhatsApp` (no una tarjeta en el perfil
  ni una página nueva). Archivos: `features/whatsapp/{whatsappApi.ts, hooks/useNumeroWhatsapp.ts, components/WhatsappModal.tsx}`.
- El diseño solo dibuja el estado vinculado; los estados sin número, código pendiente y canal no disponible reutilizan
  su cabecera, tarjeta y botón con textos nuevos.
- QR generado en el backend (QRCoder): `wa.me/<canal>` y, con código pendiente, `wa.me/<canal>?text=<código>`. Cambio de
  backend dentro de esta capa (`QrWhatsapp.cs`, nuevos campos de `NumeroWhatsappResponse`).
- Iconos de lucide-react en lugar de los SVG del Figma. Solo el modal y el botón siguen el estilo v3; el resto de la app
  conserva el suyo.
- Etiqueta «WhatsApp» en la fila del Buzón (no está en el Figma).
- Sondeo cada 3 s solo con código pendiente; las acciones del usuario invalidan las respuestas del sondeo en vuelo.

## Decisiones iniciales (superadas por la sección anterior)

- D1 Procesamiento dentro de la petición del webhook (sin cola). Meta reintenta si tarda; la reclamación del mensaje
  absorbe los reintentos. Riesgo: OCR lento → Meta reintenta → no hay segunda confirmación (bien), pero tampoco se reprocesa
  si el primer intento murió a medias (queda `EN_CURSO`).
- D2 El número se toma del remitente que envía el código, no se escribe en la web: elimina erratas y prueba la posesión.
- D3 Entrega repetida → silencio (ni confirmación ni error).
- D4 Un mensaje `FALLIDO` no se reintenta solo: la respuesta pide reenviar el archivo (llegará con otro id).
- D5 Archivos de números no vinculados: no se descargan (requisito 8, ninguna copia).
- D6 Re-vincular sustituye al número anterior; desvincular queda fuera.
