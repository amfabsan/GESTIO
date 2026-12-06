using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gestio.Api.Services;

/// <summary>
/// Servicio que genera automáticamente notificaciones cuando ocurren eventos
/// </summary>
public sealed class EventosNotificacionesService
{
    private readonly ApplicationDbContext _context;
    private readonly NotificacionesService _notificacionesService;
    private readonly TimeProvider _timeProvider;

    public EventosNotificacionesService(
        ApplicationDbContext context,
        NotificacionesService notificacionesService,
        TimeProvider timeProvider)
    {
        _context = context;
        _notificacionesService = notificacionesService;
        _timeProvider = timeProvider;
    }

    /// <summary>
    /// Notifica a los gestores autorizados cuando un documento está listo para validar
    /// </summary>
    public async Task NotificarDocumentoListoParaValidarAsync(Guid documentoId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .Include(d => d.Usuario)
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct);

        if (documento == null) return;

        // Obtener gestores vinculados al autónomo
        var gestoresVinculados = await _context.Vinculaciones
            .Where(v => v.AutonomoId == documento.UsuarioId && v.Estado == EstadoVinculacion.ACTIVA)
            .SelectMany(v => _context.Usuarios.Where(u => u.CodigoAsesoria == v.CodigoAsesoria && u.Rol == Rol.GESTOR))
            .Distinct()
            .ToListAsync(ct);

        // Enviar notificación a cada gestor
        foreach (var gestor in gestoresVinculados)
        {
            await _notificacionesService.NotificarDocumentoPendienteAsync(documentoId, gestor.Id, ct);
        }
    }

    /// <summary>
    /// Notifica cuando se detecta una anomalía
    /// </summary>
    public async Task NotificarAnomaliaAsync(Guid anomaliaId, Guid usuarioResponsableId, CancellationToken ct)
    {
        await _notificacionesService.NotificarAnomaliaAsync(anomaliaId, usuarioResponsableId, ct);
    }

    /// <summary>
    /// Notifica cuando hay un mensaje nuevo en la conversación de un documento
    /// </summary>
    public async Task NotificarMensajeDocumentoAsync(Guid documentoId, Guid mensajeId, Guid usuarioRemitenteId, CancellationToken ct)
    {
        // No notificar al remitente a sí mismo
        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct);

        if (documento?.UsuarioId != usuarioRemitenteId)
        {
            await _notificacionesService.NotificarMensajeNuevoAsync(documentoId, mensajeId, usuarioRemitenteId, ct);
        }
    }

    /// <summary>
    /// Genera recordatorios de obligaciones próximas a vencer
    /// Se ejecuta periódicamente (ej: diariamente)
    /// Los recordatorios de una misma obligación, destinatario y plazo de aviso no se duplicarán
    /// </summary>
    public async Task GenerarRecordatoriosObligacionesAsync(int diasAntelacion = 7, CancellationToken ct = default)
    {
        var hoy = _timeProvider.GetUtcNow().Date;
        var fechaLimite = hoy.AddDays(diasAntelacion);

        // Obtener obligaciones próximas a vencer que no estén presentadas
        var obligacionesProximas = await _context.ObligacionesFiscales
            .AsNoTracking()
            .Where(o => 
                o.FechaPrevista >= DateOnly.FromDateTime(hoy) &&
                o.FechaPrevista <= DateOnly.FromDateTime(fechaLimite) &&
                o.Estado != EstadoObligacion.PRESENTADA)
            .ToListAsync(ct);

        foreach (var obligacion in obligacionesProximas)
        {
            // Verificar si ya existe un recordatorio para este usuario y obligación en los últimos 7 días
            var existe = await _context.Notificaciones
                .AnyAsync(n =>
                    n.EntidadId == obligacion.Id &&
                    n.Tipo == TipoNotificacion.RECORDATORIO_OBLIGACION &&
                    n.UsuarioId == obligacion.AutonomoId &&
                    n.FechaCreacion >= DateTimeOffset.UtcNow.AddDays(-7), ct);

            if (!existe)
            {
                var notificacion = new Notificacion
                {
                    Id = Guid.NewGuid(),
                    UsuarioId = obligacion.AutonomoId,
                    Tipo = TipoNotificacion.RECORDATORIO_OBLIGACION,
                    Mensaje = $"Recordatorio: Obligación '{obligacion.Nombre}' vence el {obligacion.FechaPrevista:dd/MM/yyyy}",
                    EntidadId = obligacion.Id,
                    FechaCreacion = _timeProvider.GetUtcNow(),
                    Leida = false,
                };

                _context.Notificaciones.Add(notificacion);
            }
        }

        if (obligacionesProximas.Count > 0)
            await _context.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Notifica al autónomo que su documento ha sido validado y aprobado
    /// </summary>
    public async Task NotificarDocumentoValidadoAsync(Documento documento, CancellationToken ct)
    {
        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = documento.UsuarioId,
            Tipo = TipoNotificacion.DOCUMENTO_VALIDADO,
            Mensaje = $"Documento '{documento.NombreArchivo}' ha sido validado y aprobado.",
            EntidadId = documento.Id,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
        };

        _context.Notificaciones.Add(notificacion);
        await _context.SaveChangesAsync(ct);
    }
}
