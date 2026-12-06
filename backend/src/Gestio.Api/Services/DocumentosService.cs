using System.Reflection;
using System.Security.Cryptography;
using Gestio.Api.Common;
using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Domain.Errores;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Infrastructure.Data;
using Gestio.Api.Models.Requests;
using Gestio.Api.Models.Responses;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Gestio.Api.Services;

public sealed record ReglasSubida(long TamanoMaximoBytes, IReadOnlyList<TipoArchivoPermitido> TiposPermitidos);

public sealed record ArchivoOriginal(Stream Contenido, string TipoMime, string NombreArchivo);

public sealed class DocumentosService(
    ApplicationDbContext context,
    IFileStorageService storage,
    IOptions<DocumentosOptions> options,
    TimeProvider timeProvider,
    ILogger<DocumentosService> logger,
    ILectorDocumento lector,
    AccesoDocumentos acceso,
    EventosNotificacionesService? eventosNotificaciones = null,
    VinculacionEvidenciasChecklistService? vinculacionEvidencias = null)
{
    // Catálogo asignable (PB-09). SIN_CLASIFICAR es solo el estado inicial: no se puede elegir.
    private static readonly CategoriaDocumento[] CatalogoCategorias =
        [CategoriaDocumento.INGRESO, CategoriaDocumento.GASTO, CategoriaDocumento.OTRO];

    // Se compara por nombre: Enum.TryParse aceptaría también "SIN_CLASIFICAR" o números como "99".
    private static bool TryLeerCategoria(string? valor, out CategoriaDocumento categoria)
    {
        categoria = CatalogoCategorias.FirstOrDefault(c =>
            string.Equals(c.ToString(), valor?.Trim(), StringComparison.OrdinalIgnoreCase));
        return categoria != CategoriaDocumento.SIN_CLASIFICAR;
    }

    public ReglasSubida ObtenerReglasSubida() => new(options.Value.TamanoMaximoBytes, ValidadorArchivo.TiposPermitidos);

    public async Task<IReadOnlyList<Documento>> ListarAsync(UsuarioActual usuario, CancellationToken cancellationToken) =>
        await ConDetalle(ConsultablesPor(usuario))
            .OrderByDescending(documento => documento.FechaSubida)
            .ToListAsync(cancellationToken);

    public Task<Documento?> ObtenerAsync(UsuarioActual usuario, Guid id, CancellationToken cancellationToken) =>
        ConDetalle(ConsultablesPor(usuario))
            .FirstOrDefaultAsync(documento => documento.Id == id, cancellationToken);

    public async Task<ArchivoOriginal?> AbrirOriginalAsync(UsuarioActual usuario, Guid id, CancellationToken cancellationToken)
    {
        var documento = await ConsultablesPor(usuario)
            .AsNoTracking()
            .FirstOrDefaultAsync(documento => documento.Id == id, cancellationToken);
        if (documento?.StorageKey is null) return null;

        var contenido = await storage.AbrirAsync(documento.StorageKey, cancellationToken);
        return contenido is null ? null : new ArchivoOriginal(contenido, documento.TipoMime, documento.NombreArchivo);
    }

    // UT27: la recepción por WhatsApp usa este mismo método (mismas comprobaciones, hash, duplicados de PB-10, historial
    // y estados) con origen WHATSAPP, la referencia del mensaje y procesar = false, para poder confirmar la recepción
    // antes de lanzar la extracción con ProcesarAsync.
    public async Task<Resultado<Documento>> SubirAsync(
        UsuarioActual usuario,
        string nombreArchivo,
        Stream contenido,
        long tamanoBytes,
        CancellationToken cancellationToken,
        OrigenDocumento origen = OrigenDocumento.SUBIDA_WEB,
        string? referenciaMensaje = null,
        bool procesar = true)
    {
        if (usuario.Rol != Rol.AUTONOMO) return DocumentoErrores.SoloAutonomoPuedeSubir;
        if (tamanoBytes <= 0) return DocumentoErrores.ArchivoVacio;
        if (tamanoBytes > options.Value.TamanoMaximoBytes) return DocumentoErrores.TamanoExcedido(options.Value.TamanoMaximoBytes);

        var cabecera = new byte[ValidadorArchivo.BytesCabecera];
        var leidos = await contenido.ReadAtLeastAsync(cabecera, cabecera.Length, throwOnEndOfStream: false, cancellationToken);
        var tipoMime = ValidadorArchivo.ObtenerTipoMimeReal(nombreArchivo, cabecera.AsSpan(0, leidos));
        if (tipoMime is null) return DocumentoErrores.TipoNoPermitido(ValidadorArchivo.TiposPermitidos.Select(tipo => tipo.Extension));

        contenido.Position = 0;
        var hash = Convert.ToHexStringLower(await SHA256.HashDataAsync(contenido, cancellationToken));
        contenido.Position = 0;

        string storageKey;
        try
        {
            storageKey = await storage.GuardarAsync(contenido, usuario.Id, ValidadorArchivo.ExtensionDeAlmacenamiento(tipoMime), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "No se pudo almacenar el archivo subido por {UsuarioId}", usuario.Id);
            return DocumentoErrores.AlmacenamientoFallido;
        }

        var nombre = Path.GetFileName(nombreArchivo);
        if (nombre.Length > 255) nombre = nombre[^255..];

        var ahora = timeProvider.GetUtcNow();
        var documento = new Documento
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuario.Id,
            NombreArchivo = nombre,
            TipoMime = tipoMime,
            TamanoBytes = tamanoBytes,
            Origen = origen,
            ReferenciaMensaje = referenciaMensaje,
            StorageKey = storageKey,
            HashSha256 = hash,
            FechaSubida = ahora,
            Estado = EstadoDocumento.SUBIDO
        };

        documento.Eventos.Add(new EventoDocumento(
            usuario.Id,
            TipoEventoDocumento.SUBIDA,
            ahora,
            origen == OrigenDocumento.WHATSAPP
                ? $"Archivo original recibido por WhatsApp ({tamanoBytes} bytes)."
                : $"Archivo original recibido ({tamanoBytes} bytes)."));

        context.Documentos.Add(documento);

        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            await storage.EliminarAsync(storageKey, CancellationToken.None);
            throw;
        }

        // La carga ya está guardada: un fallo al comprobar duplicados no debe romperla.
        try
        {
            await RegistrarPosibleDuplicadoAsync(documento, CancellationToken.None);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "No se pudo comprobar si {DocumentoId} es un duplicado; la carga se conserva", documento.Id);
            context.ChangeTracker.Clear();
        }

        if (!procesar) return (await ObtenerAsync(usuario, documento.Id, CancellationToken.None))!;

        try
        {
            await ProcesarAsync(usuario, documento.Id, false, CancellationToken.None);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "No se pudo confirmar el procesamiento de {DocumentoId}; la carga original se conserva", documento.Id);
            context.ChangeTracker.Clear();
        }

        return (await ObtenerAsync(usuario, documento.Id, CancellationToken.None))!;
    }

    // Compara el hash SHA-256 del documento recién subido con los ya guardados del MISMO propietario.
    // No borra, fusiona ni valida nada: solo crea la alerta y la anota en el historial.
    private async Task RegistrarPosibleDuplicadoAsync(Documento nuevo, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(nuevo.HashSha256)) return;

        // El filtro por propietario garantiza que nunca se comparen ni se revelen archivos de otros autónomos.
        // Se toma el más antiguo: es el documento "original" del que este sería copia.
        var anterior = await context.Documentos
            .AsNoTracking()
            .Where(d => d.UsuarioId == nuevo.UsuarioId
                        && d.Id != nuevo.Id
                        && d.HashSha256 == nuevo.HashSha256)
            .OrderBy(d => d.FechaSubida)
            .Select(d => new { d.Id, d.NombreArchivo, d.FechaSubida })
            .FirstOrDefaultAsync(cancellationToken);

        if (anterior is null) return;

        var ahora = timeProvider.GetUtcNow();
        var descripcion =
            $"Posible archivo duplicado: es idéntico a «{anterior.NombreArchivo}», subido el {anterior.FechaSubida:dd/MM/yyyy}.";

        // ADVERTENCIA y no BLOQUEANTE: el gestor decide, la detección no impide nada.
        var anomalia = new Anomalia
        {
            Id = Guid.NewGuid(),
            DocumentoId = nuevo.Id,
            DocumentoRelacionadoId = anterior.Id,
            Tipo = TipoAnomalia.POSIBLE_DUPLICADO,
            Descripcion = Truncar(descripcion, 500),
            Severidad = SeveridadAnomalia.ADVERTENCIA,
            Resuelta = false,
            FechaDeteccion = ahora
        };
        context.Add(anomalia);

        // Sin usuario: es una detección automática y el historial la muestra como «Sistema» (PB-08).
        var evento = new EventoDocumento(
            null,
            TipoEventoDocumento.POSIBLE_DUPLICADO,
            ahora,
            Truncar($"Anomalía: posible duplicado de {anterior.NombreArchivo}", 500));
        nuevo.Eventos.Add(evento);
        context.Add(evento);

        await context.SaveChangesAsync(cancellationToken);
    }

    public async Task<Resultado<Documento>> ProcesarAsync(UsuarioActual usuario, Guid id, bool reintento, CancellationToken cancellationToken)
    {
        var documento = await ConsultablesPor(usuario).Include(d => d.Eventos).Include(d => d.ExtraccionIa).Include(d => d.Anomalias)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null) return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);
        if (reintento ? documento.Estado is not (EstadoDocumento.ERROR or EstadoDocumento.PENDIENTE_VALIDACION)
            : documento.Estado != EstadoDocumento.SUBIDO)
            return new Error("documento.estado", "El documento no admite procesamiento en su estado actual.", TipoError.CONFLICTO);

        Stream? contenidoOriginal = null;
        Exception? falloOriginal = null;

        try
        {
            if (documento.StorageKey is not null)
                contenidoOriginal = await storage.AbrirAsync(documento.StorageKey, cancellationToken);
        }
        catch (Exception ex)
        {
            falloOriginal = ex;
        }

        await using var original = contenidoOriginal;

        var intento = new IntentoProcesamiento { DocumentoId = id, Inicio = timeProvider.GetUtcNow() };
        documento.Estado = EstadoDocumento.EXTRAYENDO_DATOS;
        var inicio = new EventoDocumento(reintento ? usuario.Id : null, TipoEventoDocumento.PROCESAMIENTO_INICIADO, intento.Inicio, "Extrayendo datos… Inicio de extracción del original.");
        documento.Eventos.Add(inicio);
        context.Add(inicio);
        context.Add(intento);

        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            context.ChangeTracker.Clear();
            return new Error("documento.ocupado", "Otro procesamiento ya ha comenzado. Actualiza el documento.", TipoError.CONFLICTO);
        }

        var nuevasAnomalias = new List<Anomalia>();

        try
        {
            if (original is null) throw new InvalidOperationException("No se puede acceder al archivo original conservado.", falloOriginal);

            var reconocido = await lector.LeerAsync(original, documento.TipoMime, cancellationToken);
            intento.Version = reconocido.Version;

            var extraccion = ExtractorCampos.Extraer(reconocido, id);
            if (ExtractorCampos.ContarDatos(extraccion) == 0)
                throw new InvalidOperationException("Se ha reconocido texto, pero no se ha podido identificar ningún dato de factura. Prueba con el PDF original o una imagen más nítida y comprueba que el documento sea legible.");

            intento.ValoresJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                extraccion.EmisorNombre,
                extraccion.EmisorNif,
                extraccion.NumeroFactura,
                extraccion.FechaEmision,
                extraccion.BaseImponible,
                extraccion.TipoIva,
                extraccion.CuotaIva,
                extraccion.Total,
                extraccion.DesglosesIva,
                extraccion.Advertencias,
                extraccion.ConfianzaCampos
            });

            extraccion.DatosCrudosJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                texto = reconocido.Texto,
                lecturas = reconocido.Lecturas,
                desglosesIva = extraccion.DesglosesIva,
                advertencias = extraccion.Advertencias,
                confianzaCampos = extraccion.ConfianzaCampos
            });

                if (documento.ExtraccionIa is not null) context.Remove(documento.ExtraccionIa);

                documento.ExtraccionIa = extraccion;
                context.Add(extraccion);
                nuevasAnomalias = RevisarAnomalias(documento);
                documento.Estado = EstadoDocumento.PENDIENTE_VALIDACION;
                intento.Resultado = "CORRECTO";
            }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Fallo de extracción de {DocumentoId}", id);
            intento.Error = ex is InvalidOperationException ? ex.Message : ex is OperationCanceledException
                ? "Se agotó el tiempo de extracción. Puedes reintentar." : "No se pudo extraer el documento. Comprueba su legibilidad e inténtalo de nuevo.";
            intento.Resultado = "ERROR";
            documento.Estado = EstadoDocumento.ERROR;
        }

        intento.Fin = timeProvider.GetUtcNow();
        var fin = new EventoDocumento(
            null,
            intento.Error is null ? TipoEventoDocumento.PROCESAMIENTO_CORRECTO : TipoEventoDocumento.PROCESAMIENTO_FALLIDO,
            intento.Fin.Value,
            intento.Error ?? "PENDIENTE_VALIDACION: datos propuestos disponibles para revisión.");
        documento.Eventos.Add(fin);
        context.Add(fin);

        await context.SaveChangesAsync(CancellationToken.None);

        // Notificar a gestores cuando el documento está listo para validar (PB-28)
        if (intento.Error is null && eventosNotificaciones is not null)
        {
            try
            {
                await eventosNotificaciones.NotificarDocumentoListoParaValidarAsync(documento.Id, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Error al generar notificación de documento listo para validar {DocumentoId}", id);
            }

            // Notificar anomalías detectadas (PB-28)
            foreach (var anomalia in nuevasAnomalias)
            {
                try
                {
                    await eventosNotificaciones.NotificarAnomaliaAsync(anomalia.Id, documento.UsuarioId, CancellationToken.None);
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Error al generar notificación de anomalía {AnomaliaId}", anomalia.Id);
                }
            }
        }

        return (await ObtenerAsync(usuario, id, CancellationToken.None))!;
    }

    public async Task<IReadOnlyList<HistorialCategoria>> ObtenerHistorialCategoriasAsync(
        UsuarioActual usuario,
        Guid id,
        CancellationToken cancellationToken)
    {
        var documento = await ConsultablesPor(usuario)
            .AsNoTracking()
            .Include(d => d.HistorialCategorias)
            .ThenInclude(h => h.Usuario)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return [];

        return documento.HistorialCategorias
            .OrderByDescending(h => h.FechaCambio)
            .ToList();
    }

    public async Task<Resultado<Documento>> CambiarCategoriaAsync(
        UsuarioActual usuario,
        Guid id,
        string? nuevaCategoria,
        CancellationToken cancellationToken)
    {
        if (usuario.Rol != Rol.GESTOR)
            return new Error(
                "documento.categoria.sin_permiso",
                "Solo el gestor de la asesoría puede cambiar la categoría del documento.",
                TipoError.PROHIBIDO);

        var documento = await ConsultablesPor(usuario)
            .Include(d => d.Eventos)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);

        if (documento.Estado == EstadoDocumento.EXTRAYENDO_DATOS)
            return new Error("documento.estado", "No se puede editar el documento mientras se están extrayendo sus datos.", TipoError.CONFLICTO);

        if (!TryLeerCategoria(nuevaCategoria, out var categoria))
            return new Error(
                "documento.categoria.invalida",
                "La categoría indicada no es válida. Usa INGRESO, GASTO u OTRO.",
                TipoError.VALIDACION);

        // Guardar la categoría vigente no es un cambio: no se registra nada (PA 110).
        // Se devuelve con todo su detalle, porque MapearDocumento necesita documento.Usuario.
        if (documento.Categoria == categoria)
            return (await ObtenerAsync(usuario, id, cancellationToken))!;

        var categoriaAnterior = documento.Categoria;
        documento.Categoria = categoria;
        var ahora = timeProvider.GetUtcNow();

        context.HistorialCategorias.Add(new HistorialCategoria
        {
            Id = Guid.NewGuid(),
            DocumentoId = documento.Id,
            UsuarioId = usuario.Id,
            CategoriaAnterior = categoriaAnterior,
            CategoriaNueva = categoria,
            FechaCambio = ahora
        });

        var evento = EventoDocumento.CambioCategoria(usuario.Id, ahora, categoriaAnterior, categoria);
        documento.Eventos.Add(evento);
        context.Add(evento);

        await context.SaveChangesAsync(cancellationToken);

        if (vinculacionEvidencias is not null && documento.Estado == EstadoDocumento.VALIDADO)
        {
            try
            {
                await vinculacionEvidencias.ProponerParaDocumentoAsync(documento.Id, usuario.Id, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "No se pudieron actualizar las evidencias del checklist tras cambiar la categoría de {DocumentoId}", documento.Id);
                context.ChangeTracker.Clear();
            }
        }

        return (await ObtenerAsync(usuario, id, CancellationToken.None))!;
    }

    public async Task<Resultado<Documento>> CorregirAsync(
        UsuarioActual usuario,
        Guid id,
        IEnumerable<CampoValidacionRequest> cambios,
        CancellationToken cancellationToken)
    {
        if (usuario.Rol != Rol.GESTOR)
            return DocumentoErrores.SinPermisoValidacion;

        var documento = await ConsultablesPor(usuario)
            .Include(d => d.ExtraccionIa)
            .Include(d => d.Eventos)
            .Include(d => d.Anomalias)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);

        if (documento.Estado == EstadoDocumento.VALIDADO)
            return DocumentoErrores.DocumentoYaValidado;

        if (documento.Estado != EstadoDocumento.PENDIENTE_VALIDACION)
            return DocumentoErrores.EstadoNoPermitidoParaValidacion;

        if (documento.ExtraccionIa is null)
            return DocumentoErrores.ValidacionCamposObligatorios;

        var listaCambios = cambios.ToList();
        if (listaCambios.Count == 0)
            return DocumentoErrores.ValidacionSinCambios;

        foreach (var cambio in listaCambios)
        {
            if (string.IsNullOrWhiteSpace(cambio.Campo))
                return DocumentoErrores.ValidacionCamposObligatorios;

            if (!TryGetPropiedad(documento.ExtraccionIa, cambio.Campo, out var propiedad))
                return DocumentoErrores.CampoConValorInvalido;

            var valorAnterior = propiedad.GetValue(documento.ExtraccionIa);

            if (!TryConvertirValor(cambio.Campo, cambio.Valor, out var valorNuevo))
            {
                return new Error(
                    "documento.campo_invalido",
                    $"{Etiqueta(cambio.Campo)}: «{cambio.Valor}» no tiene un formato válido.",
                    TipoError.VALIDACION);
            }

            if (Igual(valorAnterior, valorNuevo))
                continue;

            propiedad.SetValue(documento.ExtraccionIa, valorNuevo);

            context.HistorialValidacion.Add(new HistorialValidacion
            {
                Id = Guid.NewGuid(),
                DocumentoId = documento.Id,
                UsuarioId = usuario.Id,
                Campo = propiedad.Name,
                ValorAnterior = FormatearValor(valorAnterior),
                ValorNuevo = FormatearValor(valorNuevo),
                TipoCambio = "CORRECCION",
                FechaCambio = timeProvider.GetUtcNow()
            });

            // context.Add explícito, igual que en ProcesarAsync: sin él, EF Core puede tratar
            // el evento (con Id ya asignado) como existente y lanzar un UPDATE en vez de un INSERT.
            var correccion = EventoDocumento.Correccion(
                usuario.Id,
                timeProvider.GetUtcNow(),
                propiedad.Name,
                FormatearValor(valorAnterior),
                FormatearValor(valorNuevo));
            documento.Eventos.Add(correccion);
            context.Add(correccion);
        }

        var errores = ValidarCampos(documento.ExtraccionIa);
        if (errores.Count > 0)
            return ErrorDeValidacion(errores);

        RevisarAnomalias(documento);

        await context.SaveChangesAsync(cancellationToken);

        // Se devuelve el documento con todo su detalle (Usuario, Anomalias, Historial…),
        // porque MapearDocumento necesita documento.Usuario.
        return (await ObtenerAsync(usuario, id, CancellationToken.None))!;
    }

    public async Task<Resultado<Documento>> AprobarAsync(
        UsuarioActual usuario,
        Guid id,
        CancellationToken cancellationToken)
    {
        if (usuario.Rol != Rol.GESTOR)
            return DocumentoErrores.SinPermisoValidacion;

        var documento = await ConsultablesPor(usuario)
            .Include(d => d.ExtraccionIa)
            .Include(d => d.Eventos)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);

        if (documento.Estado == EstadoDocumento.VALIDADO)
            return DocumentoErrores.DocumentoYaValidado;

        if (documento.Estado != EstadoDocumento.PENDIENTE_VALIDACION)
            return DocumentoErrores.EstadoNoPermitidoParaValidacion;

        if (documento.ExtraccionIa is null)
            return DocumentoErrores.ValidacionCamposObligatorios;

        var errores = ValidarCampos(documento.ExtraccionIa);
        if (errores.Count > 0)
            return ErrorDeValidacion(errores);

        documento.Estado = EstadoDocumento.VALIDADO;

        var evento = new EventoDocumento(
            usuario.Id,
            TipoEventoDocumento.VALIDACION_APROBADA,
            timeProvider.GetUtcNow(),
            "Documento validado y aprobado por el gestor.");
        documento.Eventos.Add(evento);
        context.Add(evento);

        context.HistorialValidacion.Add(new HistorialValidacion
        {
            Id = Guid.NewGuid(),
            DocumentoId = documento.Id,
            UsuarioId = usuario.Id,
            Campo = "DOCUMENTO",
            ValorAnterior = EstadoDocumento.PENDIENTE_VALIDACION.ToString(),
            ValorNuevo = EstadoDocumento.VALIDADO.ToString(),
            TipoCambio = "APROBACION",
            FechaCambio = timeProvider.GetUtcNow()
        });

        await context.SaveChangesAsync(cancellationToken);

        if (vinculacionEvidencias is not null)
        {
            try
            {
                await vinculacionEvidencias.ProponerParaDocumentoAsync(id, usuario.Id, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "No se pudieron proponer evidencias del checklist para {DocumentoId}; la validación se conserva", id);
                context.ChangeTracker.Clear();
            }
        }

        // Generar notificación de documento validado (PB-28)
        if (eventosNotificaciones is not null)
        {
            try
            {
                await eventosNotificaciones.NotificarDocumentoValidadoAsync(documento, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Error al generar notificación de validación para documento {DocumentoId}", id);
            }
        }

        return (await ObtenerAsync(usuario, id, cancellationToken))!;
    }

    public async Task<Resultado<Documento>> SolicitarAclaracionAsync(
        UsuarioActual usuario,
        Guid id,
        string? pregunta,
        CancellationToken cancellationToken)
    {
        if (usuario.Rol != Rol.GESTOR)
            return DocumentoErrores.SinPermisoValidacion;

        if (string.IsNullOrWhiteSpace(pregunta))
            return new Error("documento.aclaracion_vacia", "Escribe la pregunta para el cliente.", TipoError.VALIDACION);

        if (pregunta.Trim().Length > 500)
            return new Error("documento.aclaracion_larga", "La pregunta no puede superar los 500 caracteres.", TipoError.VALIDACION);

        var documento = await ConsultablesPor(usuario)
            .Include(d => d.Eventos)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);

        if (documento.Estado != EstadoDocumento.PENDIENTE_VALIDACION)
            return DocumentoErrores.EstadoNoPermitidoParaValidacion;

        documento.Estado = EstadoDocumento.ACLARACION_SOLICITADA;

        var evento = new EventoDocumento(
            usuario.Id,
            TipoEventoDocumento.ACLARACION_SOLICITADA,
            timeProvider.GetUtcNow(),
            pregunta.Trim());
        documento.Eventos.Add(evento);
        context.Add(evento);

        await context.SaveChangesAsync(cancellationToken);

        if (eventosNotificaciones is not null)
        {
            try
            {
                await eventosNotificaciones.NotificarAclaracionSolicitadaAsync(documento.Id, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Error al generar notificación de aclaración para documento {DocumentoId}", id);
            }
        }

        return (await ObtenerAsync(usuario, id, cancellationToken))!;
    }

    public async Task<Resultado<Documento>> EnviarNotaAsync(
        UsuarioActual usuario,
        Guid id,
        string? nota,
        CancellationToken cancellationToken)
    {
        if (usuario.Rol != Rol.GESTOR)
            return DocumentoErrores.SinPermisoValidacion;

        if (string.IsNullOrWhiteSpace(nota))
            return new Error("documento.nota_vacia", "Escribe la nota para el cliente.", TipoError.VALIDACION);

        if (nota.Trim().Length > 500)
            return new Error("documento.nota_larga", "La nota no puede superar los 500 caracteres.", TipoError.VALIDACION);

        var documento = await ConsultablesPor(usuario)
            .Include(d => d.Eventos)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (documento is null)
            return new Error("documento.no_encontrado", "Documento no encontrado.", TipoError.NO_ENCONTRADO);

        var evento = new EventoDocumento(
            usuario.Id,
            TipoEventoDocumento.NOTA_GESTOR,
            timeProvider.GetUtcNow(),
            nota.Trim());
        documento.Eventos.Add(evento);
        context.Add(evento);

        await context.SaveChangesAsync(cancellationToken);

        return (await ObtenerAsync(usuario, id, cancellationToken))!;
    }

    // Aplica las reglas de PB-11 a los valores vigentes. Crea las anomalías nuevas y da por resueltas las
    // que una corrección ha eliminado, sin borrarlas: queda el registro de que se detectaron.
    private List<Anomalia> RevisarAnomalias(Documento documento)
    {
        if (documento.ExtraccionIa is null) return [];

        var detectadas = DetectorAnomalias.Detectar(documento.ExtraccionIa);
        var pendientes = documento.Anomalias
            .Where(a => !a.Resuelta && a.Campo is not null && DetectorAnomalias.EsDeEstasReglas(a.Tipo))
            .ToList();

        var ahora = timeProvider.GetUtcNow();
        foreach (var pendiente in pendientes)
        {
            var sigue = detectadas.FirstOrDefault(d => d.Tipo == pendiente.Tipo && d.Campo == pendiente.Campo);
            if (sigue is null)
            {
                pendiente.Resuelta = true;
                pendiente.FechaResolucion = ahora;
            }
            else
                pendiente.Descripcion = sigue.Descripcion;
        }

        var nuevasAnomalias = new List<Anomalia>();
        foreach (var nueva in detectadas.Where(d => !pendientes.Any(p => p.Tipo == d.Tipo && p.Campo == d.Campo)))
        {
            // ADVERTENCIA: avisa al gestor pero no bloquea la revisión.
            var anomalia = new Anomalia
            {
                Id = Guid.NewGuid(),
                DocumentoId = documento.Id,
                Tipo = nueva.Tipo,
                Campo = nueva.Campo,
                Descripcion = Truncar(nueva.Descripcion, 500),
                Severidad = SeveridadAnomalia.ADVERTENCIA,
                Resuelta = false,
                FechaDeteccion = ahora
            };
            documento.Anomalias.Add(anomalia);
            context.Add(anomalia);
            nuevasAnomalias.Add(anomalia);
        }

        return nuevasAnomalias;
    }

    private static readonly Dictionary<string, string> Etiquetas = new(StringComparer.OrdinalIgnoreCase)
    {
        [nameof(ExtraccionIa.EmisorNombre)] = "Proveedor",
        [nameof(ExtraccionIa.EmisorNif)] = "NIF",
        [nameof(ExtraccionIa.NumeroFactura)] = "N.º factura",
        [nameof(ExtraccionIa.FechaEmision)] = "Fecha",
        [nameof(ExtraccionIa.BaseImponible)] = "Base imponible",
        [nameof(ExtraccionIa.TipoIva)] = "IVA",
        [nameof(ExtraccionIa.CuotaIva)] = "Cuota de IVA",
        [nameof(ExtraccionIa.Total)] = "Total",
        [nameof(ExtraccionIa.CategoriaSugerida)] = "Categoría",
    };

    // Margen de redondeo entre importes calculados y leídos.
    private const decimal ToleranciaImportes = 0.02m;

    // Tipos de retención de IRPF habituales: el total puede ser base + cuota - retención.
    private static readonly decimal[] RetencionesIrpf = [1m, 2m, 7m, 15m, 19m];

    private static string Etiqueta(string campo) => Etiquetas.GetValueOrDefault(campo.Trim(), campo);

    private static string Euros(decimal importe) =>
        importe.ToString("N2", System.Globalization.CultureInfo.GetCultureInfo("es-ES")) + " €";

    private static Error ErrorDeValidacion(IEnumerable<string> errores) => new(
        "documento.validacion.campos_obligatorios",
        $"Revisa estos campos: {string.Join("; ", errores)}.",
        TipoError.VALIDACION);

    private static List<string> ValidarCampos(ExtraccionIa extraccion)
    {
        var errores = new List<string>();

        void Falta(string campo) => errores.Add($"{Etiqueta(campo)} es obligatorio");

        if (string.IsNullOrWhiteSpace(extraccion.EmisorNombre))
            Falta(nameof(ExtraccionIa.EmisorNombre));
        if (string.IsNullOrWhiteSpace(extraccion.EmisorNif))
            Falta(nameof(ExtraccionIa.EmisorNif));
        if (string.IsNullOrWhiteSpace(extraccion.NumeroFactura))
            Falta(nameof(ExtraccionIa.NumeroFactura));
        if (extraccion.FechaEmision is null)
            Falta(nameof(ExtraccionIa.FechaEmision));
        if (extraccion.Total is null)
            Falta(nameof(ExtraccionIa.Total));

        if (!string.IsNullOrWhiteSpace(extraccion.EmisorNif) && !EsNifValido(extraccion.EmisorNif))
            errores.Add($"{Etiqueta(nameof(ExtraccionIa.EmisorNif))} no tiene un formato válido");

        if (extraccion.FechaEmision is not null && extraccion.FechaEmision.Value > DateOnly.FromDateTime(DateTime.Today.AddDays(30)))
            errores.Add($"{Etiqueta(nameof(ExtraccionIa.FechaEmision))} es posterior a hoy en más de 30 días");

        errores.AddRange(ValidarImportes(extraccion));

        return errores;
    }

    private static IEnumerable<string> ValidarImportes(ExtraccionIa extraccion)
    {
        var baseImponible = extraccion.BaseImponible;
        var tipo = extraccion.TipoIva;
        // Con varios tipos de IVA, TipoIva no describe toda la base: solo se comprueba el total.
        var tipoUnico = extraccion.DesglosesIva.Count <= 1;

        if (baseImponible is { } b && tipo is { } t && extraccion.CuotaIva is { } cuota && tipoUnico &&
            Math.Abs(Math.Round(b * t / 100m, 2) - cuota) > ToleranciaImportes)
            yield return $"{Etiqueta(nameof(ExtraccionIa.CuotaIva))} ({Euros(cuota)}) no es el {t:0.##} % de la base imponible ({Euros(Math.Round(b * t / 100m, 2))})";

        var cuotaEfectiva = extraccion.CuotaIva ??
            (baseImponible is { } bc && tipo is { } tc && tipoUnico ? Math.Round(bc * tc / 100m, 2) : null);

        if (baseImponible is { } bt && cuotaEfectiva is { } ct && extraccion.Total is { } total)
        {
            var diferencia = bt + ct - total;
            var cuadra = Math.Abs(diferencia) <= ToleranciaImportes ||
                RetencionesIrpf.Any(r => Math.Abs(diferencia - Math.Round(bt * r / 100m, 2)) <= ToleranciaImportes);

            if (!cuadra)
                yield return $"{Etiqueta(nameof(ExtraccionIa.Total))} ({Euros(total)}) no coincide con base imponible + cuota de IVA ({Euros(bt + ct)})";
        }
    }

    private static bool EsNifValido(string nif)
    {
        var limpio = nif.Trim().ToUpperInvariant();
        if (limpio.Length < 9) return false;

        if (char.IsLetter(limpio[0]))
        {
            if (limpio.Length != 9) return false;

            var cuerpo = limpio[1..8];
            if (!cuerpo.All(char.IsAsciiDigit)) return false;

            // NIE: X/Y/Z + 7 dígitos + letra de control (X=0, Y=1, Z=2 delante del número).
            if (limpio[0] is 'X' or 'Y' or 'Z')
            {
                const string letras = "TRWAGMYFPDXBNJZSQVHLCKE";
                var prefijo = limpio[0] - 'X';
                var numero = int.Parse($"{prefijo}{cuerpo}");
                return char.IsAsciiLetter(limpio[8]) && letras[numero % 23] == limpio[8];
            }

            // CIF (sociedades): letra + 7 dígitos + dígito o letra de control.
            // Solo se comprueba el formato, no el dígito de control.
            return char.IsAsciiLetterOrDigit(limpio[8]);
        }

        return true;
    }

    private static bool TryGetPropiedad(
    object target,
    string nombreCampo,
    out PropertyInfo propiedad)
    {
        propiedad = target.GetType().GetProperty(
            nombreCampo,
            BindingFlags.Instance |
            BindingFlags.Public |
            BindingFlags.IgnoreCase)!;

        return propiedad is not null;
    }

    private static bool TryConvertirValor(
    string campo,
    string? valor,
    out object? resultado)
    {
        resultado = null;

        if (valor is null)
        {
            return true;
        }

        var nombreCampo = campo.Trim().ToLowerInvariant();
        var valorLimpio = valor.Trim();

        switch (nombreCampo)
        {
            case "numerofactura":
                resultado = valorLimpio;
                return true;

            case "emisornombre":
                resultado = valorLimpio;
                return true;

            case "emisornif":
                resultado = valorLimpio;
                return true;

            case "fechaemision":
                if (DateOnly.TryParse(
                        valorLimpio,
                        System.Globalization.CultureInfo.InvariantCulture,
                        System.Globalization.DateTimeStyles.None,
                        out var fecha))
                {
                    resultado = fecha;
                    return true;
                }

                if (DateOnly.TryParse(
                        valorLimpio,
                        new System.Globalization.CultureInfo("es-ES"),
                        System.Globalization.DateTimeStyles.None,
                        out fecha))
                {
                    resultado = fecha;
                    return true;
                }

                return false;

            case "baseimponible":
            case "tipoiva":
            case "cuotaiva":
            case "total":
                var numeroNormalizado = valorLimpio
                    .Replace("€", string.Empty)
                    .Replace(" ", string.Empty);

                if (numeroNormalizado.Contains(','))
                {
                    numeroNormalizado = numeroNormalizado
                        .Replace(".", string.Empty)
                        .Replace(',', '.');
                }

                if (decimal.TryParse(
                        numeroNormalizado,
                        System.Globalization.NumberStyles.AllowDecimalPoint |
                        System.Globalization.NumberStyles.AllowLeadingSign,
                        System.Globalization.CultureInfo.InvariantCulture,
                        out var numero))
                {
                    resultado = numero;
                    return true;
                }

                return false;

            default:
                return false;
        }
    }

    private static string Truncar(string texto, int maximo) =>
        texto.Length <= maximo ? texto : texto[..(maximo - 1)] + "…";

    private static bool Igual(object? a, object? b)
    {
        if (a is null && b is null) return true;
        if (a is null || b is null) return false;

        return a.Equals(b);
    }

    private static string? FormatearValor(object? valor) =>
        valor switch
        {
            null => null,
            DateOnly d => d.ToString("yyyy-MM-dd"),
            DateTimeOffset dto => dto.ToString("o"),
            decimal d => d.ToString(System.Globalization.CultureInfo.InvariantCulture),
            _ => valor.ToString()
        };

    private IQueryable<Documento> ConsultablesPor(UsuarioActual usuario) => acceso.ConsultablesPor(usuario);

    private static IQueryable<Documento> ConDetalle(IQueryable<Documento> consulta) => consulta
        .AsNoTracking()
        .AsSplitQuery()
        .Include(documento => documento.Usuario)
        .Include(documento => documento.ExtraccionIa)
        .Include(documento => documento.Anomalias)
        .Include(documento => documento.Eventos)
            .ThenInclude(evento => evento.Usuario)
        .Include(documento => documento.Intentos)
        .Include(documento => documento.HistorialValidacion);
}
