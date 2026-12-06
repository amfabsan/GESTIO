using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Gestio.Api.Infrastructure.Data;

namespace Gestio.Api.Services;

public sealed class NotificacionesService
{
    private readonly ApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    public NotificacionesService(ApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    /// <summary>
    /// Genera una notificación para un usuario sobre un documento pendiente de validación
    /// </summary>
    public async Task<Notificacion> NotificarDocumentoPendienteAsync(Guid documentoId, Guid usuarioGestorId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct)
            ?? throw new InvalidOperationException($"Documento {documentoId} no encontrado");

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioGestorId,
            Tipo = TipoNotificacion.DOCUMENTO_PENDIENTE_VALIDACION,
            Mensaje = $"Documento pendiente de validación: {documento.NombreArchivo}",
            EntidadId = documentoId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
        };

        _context.Notificaciones.Add(notificacion);
        await _context.SaveChangesAsync(ct);
        return notificacion;
    }

    /// <summary>
    /// Genera una notificación para un usuario sobre una anomalía detectada
    /// Sin duplicados: verifica que no exista ya una notificación sin leer para esta anomalía
    /// </summary>
    public async Task<Notificacion> NotificarAnomaliaAsync(Guid anomaliaId, Guid usuarioId, CancellationToken ct)
    {
        var anomalia = await _context.Anomalias.AsNoTracking()
            .Include(a => a.Documento)
            .FirstOrDefaultAsync(a => a.Id == anomaliaId, ct)
            ?? throw new InvalidOperationException($"Anomalía {anomaliaId} no encontrada");

        // Verificar que no exista ya una notificación sin leer para esta anomalía
        var existente = await _context.Notificaciones.AsNoTracking()
            .FirstOrDefaultAsync(n => 
                n.UsuarioId == usuarioId && 
                n.Tipo == TipoNotificacion.ANOMALIA_DETECTADA && 
                n.EntidadId == anomaliaId && 
                !n.Leida, ct);

        if (existente != null)
            return existente; // No duplicar

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioId,
            Tipo = TipoNotificacion.ANOMALIA_DETECTADA,
            Mensaje = $"Anomalía detectada en {anomalia.Documento.NombreArchivo}: {anomalia.Descripcion}",
            EntidadId = anomaliaId,
            EntidadSecundariaId = anomalia.DocumentoId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
        };

        _context.Notificaciones.Add(notificacion);
        await _context.SaveChangesAsync(ct);
        return notificacion;
    }

    /// <summary>
    /// Genera una notificación cuando hay un mensaje nuevo en la conversación de un documento
    /// </summary>
    public async Task<Notificacion> NotificarMensajeNuevoAsync(Guid documentoId, Guid mensajeId, Guid usuarioIdRemitente, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .Include(d => d.Usuario)
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct)
            ?? throw new InvalidOperationException($"Documento {documentoId} no encontrado");

        var remitente = await _context.Usuarios.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == usuarioIdRemitente, ct)
            ?? throw new InvalidOperationException($"Usuario {usuarioIdRemitente} no encontrado");

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = documento.UsuarioId,
            Tipo = TipoNotificacion.MENSAJE_NUEVO,
            Mensaje = $"Nuevo mensaje de {remitente.Nombre} {remitente.PrimerApellido} en {documento.NombreArchivo}",
            EntidadId = documentoId,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
        };

        _context.Notificaciones.Add(notificacion);
        await _context.SaveChangesAsync(ct);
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
}
