using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Gestio.Api.Infrastructure.Data;
using Microsoft.Extensions.Logging;

namespace Gestio.Api.Services;

public sealed class NotificacionesService
{
    private readonly ApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<NotificacionesService> _logger;

    public NotificacionesService(ApplicationDbContext context, TimeProvider timeProvider, ILogger<NotificacionesService> logger)
    {
        _context = context;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    public async Task<List<Notificacion>> ObtenerNoLeidasAsync(Guid usuarioId, CancellationToken ct = default) =>
        await _context.Notificaciones.AsNoTracking()
            .Where(n => n.UsuarioId == usuarioId && !n.Leida)
            .OrderByDescending(n => n.FechaCreacion)
            .ToListAsync(ct);

    /// <summary>
    /// Genera una notificación para un usuario sobre un documento pendiente de validación
    /// </summary>
    public async Task<Notificacion> NotificarDocumentoPendienteAsync(Guid documentoId, Guid usuarioGestorId, CancellationToken ct)
    {
        _logger.LogInformation("Creando notificación de documento pendiente: Documento={DocumentoId}, Gestor={UsuarioGestorId}", 
            documentoId, usuarioGestorId);

        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct)
            ?? throw new InvalidOperationException($"Documento {documentoId} no encontrado");

        var claveDeduplicacion = $"DOCUMENTO_PENDIENTE:{usuarioGestorId}:{documentoId}";
        var existente = await _context.Notificaciones.AsNoTracking()
            .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == claveDeduplicacion, ct);
        if (existente != null)
            return existente;

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioGestorId,
            Tipo = TipoNotificacion.DOCUMENTO_PENDIENTE_VALIDACION,
            Mensaje = $"Documento pendiente de validación: {documento.NombreArchivo}",
            EntidadId = documentoId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
            ClaveDeduplicacion = claveDeduplicacion,
        };

        _context.Notificaciones.Add(notificacion);

        try
        {
            await _context.SaveChangesAsync(ct);
            _logger.LogInformation("Notificación guardada exitosamente: {NotificacionId} para usuario {UsuarioGestorId}", 
                notificacion.Id, usuarioGestorId);
        }
        catch (Exception ex)
        {
            _context.Entry(notificacion).State = EntityState.Detached;
            if (ex is DbUpdateException)
            {
                var existenteTrasConflicto = await _context.Notificaciones.AsNoTracking()
                    .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == claveDeduplicacion, ct);
                if (existenteTrasConflicto is not null) return existenteTrasConflicto;
            }
            _logger.LogError(ex, "Error al guardar notificación para documento {DocumentoId} y gestor {UsuarioGestorId}", 
                documentoId, usuarioGestorId);
            throw;
        }

        return notificacion;
    }

    public async Task<Notificacion> NotificarAclaracionSolicitadaAsync(Guid documentoId, Guid usuarioId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct)
            ?? throw new InvalidOperationException($"Documento {documentoId} no encontrado");
        var clave = $"ACLARACION:{usuarioId}:{documentoId}";
        var existente = await _context.Notificaciones.AsNoTracking()
            .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == clave, ct);
        if (existente is not null) return existente;

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioId,
            Tipo = TipoNotificacion.ACLARACION_SOLICITADA,
            Mensaje = $"Tu gestor solicita una aclaración sobre {documento.NombreArchivo}.",
            EntidadId = documentoId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
            ClaveDeduplicacion = clave,
        };
        _context.Notificaciones.Add(notificacion);
        try
        {
            await _context.SaveChangesAsync(ct);
            return notificacion;
        }
        catch (DbUpdateException)
        {
            _context.Entry(notificacion).State = EntityState.Detached;
            return await _context.Notificaciones.AsNoTracking()
                .FirstAsync(n => n.ClaveDeduplicacion == clave, ct);
        }
    }

    /// <summary>
    /// Genera una notificación para un usuario sobre una anomalía detectada.
    /// </summary>
    public async Task<Notificacion> NotificarAnomaliaAsync(Guid anomaliaId, Guid usuarioId, CancellationToken ct)
    {
        var anomalia = await _context.Anomalias.AsNoTracking()
            .Include(a => a.Documento)
            .FirstOrDefaultAsync(a => a.Id == anomaliaId, ct)
            ?? throw new InvalidOperationException($"Anomalía {anomaliaId} no encontrada");

        var existente = await _context.Notificaciones.AsNoTracking()
            .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == $"ANOMALIA:{usuarioId}:{anomaliaId}", ct);

        if (existente != null)
            return existente; // No duplicar

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioId,
            Tipo = TipoNotificacion.ANOMALIA_DETECTADA,
            Mensaje = $"Anomalía detectada en {anomalia.Documento.NombreArchivo}: {anomalia.Descripcion}",
            EntidadId = anomalia.DocumentoId,
            EntidadSecundariaId = anomaliaId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
            ClaveDeduplicacion = $"ANOMALIA:{usuarioId}:{anomaliaId}",
        };

        _context.Notificaciones.Add(notificacion);
        try
        {
            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            _context.Entry(notificacion).State = EntityState.Detached;
            var existenteTrasConflicto = await _context.Notificaciones.AsNoTracking()
                .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == notificacion.ClaveDeduplicacion, ct);
            if (existenteTrasConflicto is null) throw;
            return existenteTrasConflicto;
        }
        return notificacion;
    }

    /// <summary>
    /// Genera una notificación cuando hay un mensaje nuevo en la conversación de un documento
    /// </summary>
    public async Task<Notificacion> NotificarMensajeNuevoAsync(Guid documentoId, Guid mensajeId, Guid usuarioRemitenteId, Guid destinatarioId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct)
            ?? throw new InvalidOperationException($"Documento {documentoId} no encontrado");

        var remitente = await _context.Usuarios.AsNoTracking()
            .Where(u => u.Id == usuarioRemitenteId)
            .Select(u => u.Nombre + " " + u.PrimerApellido)
            .FirstOrDefaultAsync(ct)
            ?? throw new InvalidOperationException($"Usuario {usuarioRemitenteId} no encontrado");

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = destinatarioId,
            Tipo = TipoNotificacion.MENSAJE_NUEVO,
            Mensaje = $"Nuevo mensaje de {remitente} en {documento.NombreArchivo}",
            EntidadId = documentoId,
            EntidadSecundariaId = mensajeId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
            ClaveDeduplicacion = $"MENSAJE:{destinatarioId}:{mensajeId}",
        };

        var existente = await _context.Notificaciones.AsNoTracking()
            .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == notificacion.ClaveDeduplicacion, ct);
        if (existente is not null) return existente;

        _context.Notificaciones.Add(notificacion);
        try
        {
            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            _context.Entry(notificacion).State = EntityState.Detached;
            var existenteTrasConflicto = await _context.Notificaciones.AsNoTracking()
                .FirstOrDefaultAsync(n => n.ClaveDeduplicacion == notificacion.ClaveDeduplicacion, ct);
            if (existenteTrasConflicto is null) throw;
            return existenteTrasConflicto;
        }
        return notificacion;
    }

    /// <summary>
    /// Marca una notificación como leída
    /// </summary>
    public async Task<bool> MarcarComoLeidaAsync(Guid notificacionId, Guid usuarioId, CancellationToken ct)
    {
        var notificacion = await _context.Notificaciones
            .FirstOrDefaultAsync(n => n.Id == notificacionId && n.UsuarioId == usuarioId, ct);

        if (notificacion == null)
            return false;

        notificacion.Leida = true;
        notificacion.FechaLectura = _timeProvider.GetUtcNow();
        await _context.SaveChangesAsync(ct);
        return true;
    }

    /// <summary>
    /// Obtiene todas las notificaciones de un usuario
    /// </summary>
    public async Task<IEnumerable<Notificacion>> ObtenerNotificacionesAsync(Guid usuarioId, int cantidad = 50, CancellationToken ct = default)
    {
        return await _context.Notificaciones
            .Where(n => n.UsuarioId == usuarioId)
            .OrderByDescending(n => n.FechaCreacion)
            .Take(cantidad)
            .ToListAsync(ct);
    }

    /// <summary>
    /// Obtiene el conteo de notificaciones no leídas
    /// </summary>
    public async Task<int> ContarNoLeidasAsync(Guid usuarioId, CancellationToken ct = default)
    {
        return await _context.Notificaciones
            .CountAsync(n => n.UsuarioId == usuarioId && !n.Leida, ct);
    }

    /// <summary>
    /// Marca todas las notificaciones como leídas
    /// </summary>
    public async Task MarcarTodasComoLeidasAsync(Guid usuarioId, CancellationToken ct = default)
    {
        var notificaciones = await _context.Notificaciones
            .Where(n => n.UsuarioId == usuarioId && !n.Leida)
            .ToListAsync(ct);

        var ahora = _timeProvider.GetUtcNow();
        foreach (var notificacion in notificaciones)
        {
            notificacion.Leida = true;
            notificacion.FechaLectura = ahora;
        }

        if (notificaciones.Count > 0)
            await _context.SaveChangesAsync(ct);
    }

    public async Task<int> ObtenerDiasAntelacionAsync(Guid usuarioId, CancellationToken ct)
    {
        var dias = await _context.Usuarios.Where(u => u.Id == usuarioId)
            .Select(u => u.DiasAntelacionNotificaciones)
            .FirstOrDefaultAsync(ct);
        return dias > 0 ? dias : 7;
    }

    public async Task ActualizarDiasAntelacionAsync(Guid usuarioId, int diasAntelacion, CancellationToken ct)
    {
        var usuario = await _context.Usuarios.FirstOrDefaultAsync(u => u.Id == usuarioId, ct)
            ?? throw new InvalidOperationException($"Usuario {usuarioId} no encontrado");
        usuario.DiasAntelacionNotificaciones = diasAntelacion;
        await _context.SaveChangesAsync(ct);
    }
}
