using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Gestio.Api.Services;

/// <summary>
/// Servicio que genera automáticamente notificaciones cuando ocurren eventos
/// </summary>
public sealed class EventosNotificacionesService
{
    private readonly ApplicationDbContext _context;
    private readonly NotificacionesService _notificacionesService;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<EventosNotificacionesService> _logger;

    public EventosNotificacionesService(
        ApplicationDbContext context,
        NotificacionesService notificacionesService,
        TimeProvider timeProvider,
        ILogger<EventosNotificacionesService> logger)
    {
        _context = context;
        _notificacionesService = notificacionesService;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>
    /// Notifica a los gestores autorizados cuando un documento está listo para validar
    /// </summary>
    public async Task NotificarDocumentoListoParaValidarAsync(Guid documentoId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .Include(d => d.Usuario)
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct);

        if (documento == null)
        {
            _logger.LogWarning("Documento {DocumentoId} no encontrado para notificación", documentoId);
            return;
        }

        _logger.LogInformation("Buscando gestores vinculados para autónomo {UsuarioId} con CodigoAsesoria {CodigoAsesoria}", 
            documento.UsuarioId, documento.Usuario?.CodigoAsesoria);

        // Obtener vinculaciones activas
        var vinculacionesActivas = await _context.Vinculaciones
            .Where(v => v.AutonomoId == documento.UsuarioId && v.Estado == EstadoVinculacion.ACTIVA)
            .Select(v => v.CodigoAsesoria)
            .Distinct()
            .ToListAsync(ct);

        _logger.LogInformation("Encontradas {Count} vinculaciones activas con códigos de asesoría: {Codigos}", 
            vinculacionesActivas.Count, string.Join(", ", vinculacionesActivas));

        // Obtener gestores con esos códigos de asesoría
        var gestoresVinculados = await _context.Usuarios
            .Where(u => u.Rol == Rol.GESTOR && 
                       u.CodigoAsesoria != null &&
                       vinculacionesActivas.Contains(u.CodigoAsesoria))
            .ToListAsync(ct);

        _logger.LogInformation("Encontrados {Count} gestores vinculados: {Gestores}", 
            gestoresVinculados.Count, 
            string.Join(", ", gestoresVinculados.Select(g => g.Id)));

        // Enviar notificación a cada gestor
        foreach (var gestor in gestoresVinculados)
        {
            try
            {
                await _notificacionesService.NotificarDocumentoPendienteAsync(documentoId, gestor.Id, ct);
                _logger.LogInformation("Notificación enviada al gestor {GestorId} para documento {DocumentoId}", gestor.Id, documentoId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error notificando gestor {GestorId} sobre documento {DocumentoId}", gestor.Id, documentoId);
            }
        }

        if (gestoresVinculados.Count == 0)
        {
            _logger.LogWarning("No se encontraron gestores vinculados para autónomo {UsuarioId}", documento.UsuarioId);
        }
    }

    /// <summary>
    /// Notifica cuando se detecta una anomalía
    /// </summary>
    public async Task NotificarAnomaliaAsync(Guid anomaliaId, Guid usuarioResponsableId, CancellationToken ct)
    {
        await _notificacionesService.NotificarAnomaliaAsync(anomaliaId, usuarioResponsableId, ct);

        var autonomoId = await _context.Anomalias.AsNoTracking()
            .Where(a => a.Id == anomaliaId)
            .Select(a => a.Documento.UsuarioId)
            .FirstOrDefaultAsync(ct);
        if (autonomoId == Guid.Empty) return;

        var gestores = await _context.Usuarios
            .Where(u => u.Rol == Rol.GESTOR && u.CodigoAsesoria != null &&
                _context.Vinculaciones.Any(v => v.AutonomoId == autonomoId &&
                    v.Estado == EstadoVinculacion.ACTIVA && v.CodigoAsesoria == u.CodigoAsesoria))
            .Select(u => u.Id)
            .ToListAsync(ct);

        foreach (var gestorId in gestores.Where(id => id != usuarioResponsableId))
            await _notificacionesService.NotificarAnomaliaAsync(anomaliaId, gestorId, ct);
    }

    /// <summary>
    /// Notifica cuando hay un mensaje nuevo en la conversación de un documento
    /// </summary>
    public async Task NotificarMensajeDocumentoAsync(Guid documentoId, Guid mensajeId, Guid usuarioRemitenteId, Guid destinatarioId, CancellationToken ct)
    {
        // No notificar al remitente a sí mismo
        if (destinatarioId == usuarioRemitenteId)
            return;

        await _notificacionesService.NotificarMensajeNuevoAsync(documentoId, mensajeId, usuarioRemitenteId, destinatarioId, ct);
    }

    public async Task NotificarAclaracionSolicitadaAsync(Guid documentoId, CancellationToken ct)
    {
        var documento = await _context.Documentos.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct);
        if (documento is null) return;
        await _notificacionesService.NotificarAclaracionSolicitadaAsync(documentoId, documento.UsuarioId, ct);
    }

    /// <summary>
    /// Genera recordatorios de obligaciones próximas a vencer
    /// Se ejecuta periódicamente (ej: diariamente)
    /// Los recordatorios de una misma obligación, destinatario y plazo de aviso no se duplicarán
    /// </summary>
    public async Task GenerarRecordatoriosObligacionesAsync(int? diasAntelacion = null, CancellationToken ct = default)
    {
        var hoy = _timeProvider.GetUtcNow().Date;
        var fechaMaxima = hoy.AddDays(90);

        // Obtener obligaciones próximas a vencer que no estén presentadas
        var obligacionesProximas = await _context.ObligacionesFiscales
            .AsNoTracking()
            .Where(o => 
                o.FechaPrevista >= DateOnly.FromDateTime(hoy) &&
                o.FechaPrevista <= DateOnly.FromDateTime(fechaMaxima) &&
                o.Estado != EstadoObligacion.PRESENTADA)
            .ToListAsync(ct);

        foreach (var obligacion in obligacionesProximas)
        {
            var destinatarios = await _context.Usuarios
                .Where(u => u.Id == obligacion.AutonomoId ||
                    (u.Rol == Rol.GESTOR && u.CodigoAsesoria != null &&
                     _context.Vinculaciones.Any(v => v.AutonomoId == obligacion.AutonomoId &&
                         v.Estado == EstadoVinculacion.ACTIVA && v.CodigoAsesoria == u.CodigoAsesoria)))
                .Select(u => new { u.Id, u.DiasAntelacionNotificaciones })
                .ToListAsync(ct);

            foreach (var destinatario in destinatarios)
            {
                var plazo = diasAntelacion ?? destinatario.DiasAntelacionNotificaciones;
                if (plazo <= 0 || obligacion.FechaPrevista < DateOnly.FromDateTime(hoy) ||
                    obligacion.FechaPrevista > DateOnly.FromDateTime(hoy.AddDays(plazo)))
                    continue;

                var notificacion = new Notificacion
                {
                    Id = Guid.NewGuid(),
                    UsuarioId = destinatario.Id,
                    Tipo = TipoNotificacion.RECORDATORIO_OBLIGACION,
                    Mensaje = $"Recordatorio: Obligación '{obligacion.Nombre}' vence el {obligacion.FechaPrevista:dd/MM/yyyy}",
                    EntidadId = obligacion.Id,
                    EntidadSecundariaId = obligacion.AutonomoId,
                    Ejercicio = obligacion.Ejercicio,
                    FechaCreacion = _timeProvider.GetUtcNow(),
                    Leida = false,
                    ClaveDeduplicacion = $"OBLIGACION:{destinatario.Id}:{obligacion.Id}:{plazo}",
                };

                if (await _context.Notificaciones.AnyAsync(n =>
                        n.ClaveDeduplicacion == notificacion.ClaveDeduplicacion, ct))
                    continue;

                try
                {
                    _context.Notificaciones.Add(notificacion);
                    await _context.SaveChangesAsync(ct);
                }
                catch (DbUpdateException)
                {
                    _context.Entry(notificacion).State = EntityState.Detached;
                    if (!await _context.Notificaciones.AnyAsync(n =>
                            n.ClaveDeduplicacion == notificacion.ClaveDeduplicacion, ct))
                        throw;
                }
            }
        }
    }

    /// <summary>
    /// Notifica al autónomo que su documento ha sido validado y aprobado
    /// </summary>
    public async Task NotificarDocumentoValidadoAsync(Documento documento, CancellationToken ct)
    {
        var claveDeduplicacion = $"DOCUMENTO_VALIDADO:{documento.UsuarioId}:{documento.Id}";
        if (await _context.Notificaciones.AnyAsync(n => n.ClaveDeduplicacion == claveDeduplicacion, ct))
            return;

        var notificacion = new Notificacion
        {
            Id = Guid.NewGuid(),
            UsuarioId = documento.UsuarioId,
            Tipo = TipoNotificacion.DOCUMENTO_VALIDADO,
            Mensaje = $"Documento '{documento.NombreArchivo}' ha sido validado y aprobado.",
            EntidadId = documento.Id,
            FechaCreacion = _timeProvider.GetUtcNow(),
            Leida = false,
            ClaveDeduplicacion = claveDeduplicacion,
        };

        _context.Notificaciones.Add(notificacion);
        try
        {
            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            _context.Entry(notificacion).State = EntityState.Detached;
            if (!await _context.Notificaciones.AnyAsync(n => n.ClaveDeduplicacion == claveDeduplicacion, ct))
                throw;
        }
    }
}
