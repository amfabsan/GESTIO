using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Gestio.Api.Services;
using Gestio.Api.Domain.Enums;

namespace Gestio.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificacionesController(NotificacionesService notificacionesService, IHttpContextAccessor httpContextAccessor) : ControllerBase
{
    private Guid ObtenerUsuarioId()
    {
        var claim = User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var id) ? id : Guid.Empty;
    }

    /// <summary>
    /// Obtiene las notificaciones recientes del usuario autenticado
    /// </summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<NotificacionDto>>> ObtenerNotificaciones(
        [FromQuery] int cantidad = 50,
        CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        var notificaciones = await notificacionesService.ObtenerNotificacionesAsync(usuarioId, cantidad, ct);

        return Ok(notificaciones.Select(n => new NotificacionDto
        {
            Id = n.Id,
            Tipo = n.Tipo.ToString(),
            Mensaje = n.Mensaje,
            EntidadId = n.EntidadId,
            FechaCreacion = n.FechaCreacion,
            Leida = n.Leida,
            FechaLectura = n.FechaLectura,
        }));
    }

    /// <summary>
    /// Obtiene el conteo de notificaciones no leídas
    /// </summary>
    [HttpGet("no-leidas/cantidad")]
    public async Task<ActionResult<CounterDto>> ContarNoLeidas(CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        var cantidad = await notificacionesService.ContarNoLeidasAsync(usuarioId, ct);
        return Ok(new CounterDto { Cantidad = cantidad });
    }

    /// <summary>
    /// Marca una notificación como leída
    /// </summary>
    [HttpPut("{id}/leer")]
    public async Task<IActionResult> MarcarComoLeida(Guid id, CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        var resultado = await notificacionesService.MarcarComoLeidaAsync(id, usuarioId, ct);

        if (!resultado)
            return NotFound();

        return NoContent();
    }

    /// <summary>
    /// Marca todas las notificaciones como leídas
    /// </summary>
    [HttpPut("leer-todas")]
    public async Task<IActionResult> MarcarTodasComoLeidas(CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        await notificacionesService.MarcarTodasComoLeidasAsync(usuarioId, ct);
        return NoContent();
    }
}

public record NotificacionDto(
    Guid Id,
    string Tipo,
    string Mensaje,
    Guid? EntidadId,
    DateTimeOffset FechaCreacion,
    bool Leida,
    DateTimeOffset? FechaLectura
);

public record CounterDto(int Cantidad);

type ContadorNotificacionesProps = {
  cantidad: number
  className?: string
}

export function ContadorNotificaciones({ cantidad, className = '' }: ContadorNotificacionesProps) {
  if (cantidad === 0) return null

  return (
    <span 
      className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-bold ${className}`}
      aria-label={`${cantidad} notificación${cantidad !== 1 ? 'es' : ''} sin leer`}
    >
      {cantidad > 99 ? '99+' : cantidad}
    </span>
  )
}

// (Ejemplo - ajusta según tu estructura real)

import { Bell } from 'lucide-react'
import { useState } from 'react'
import { BuzonNotificaciones } from '../../features/notificaciones/components/BuzonNotificaciones'
import { ContadorNotificaciones } from '../../features/notificaciones/components/ContadorNotificaciones'
import { useNotificaciones } from '../../features/notificaciones/hooks/useNotificaciones'

export function Sidebar() {
  const [notificacionesAbiertas, setNotificacionesAbiertas] = useState(false)
  const { noLeidasCount } = useNotificaciones()

  return (
    <>
      <aside className="border-r border-borde bg-white">
        {/* ... otros elementos del sidebar ... */}

        {/* Botón de Notificaciones */}
        <div className="border-t border-borde p-4">
          <button
            type="button"
            onClick={() => setNotificacionesAbiertas(!notificacionesAbiertas)}
            className="flex items-center"
          >
            <Bell className="h-5 w-5 text-gray-700" />
            <span className="ml-2 text-sm font-medium text-gray-900">Notificaciones</span>
            <ContadorNotificaciones cantidad={noLeidasCount} className="ml-2" />
          </button>
        </div>

        {/* ... otros elementos del sidebar ... */}
      </aside>

      {/*
        Componente de notificaciones (BuzonNotificaciones)
        Aquí deberías implementar el estado y la lógica para abrir/cerrar el buzón de notificaciones
      */}
      {notificacionesAbiertas && (
        <BuzonNotificaciones
          onClose={() => setNotificacionesAbiertas(false)}
          // ... otras props necesarias
        />
      )}
    </>
  )
}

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
    /// </summary>
    public async Task GenerarRecordatoriosObligacionesAsync(int diasAntelacion = 7, CancellationToken ct = default)
    {
        var fechaLimite = _timeProvider.GetUtcNow().AddDays(diasAntelacion).Date;
        var fechaHoy = _timeProvider.GetUtcNow().Date;

        // Obtener obligaciones próximas a vencer
        var obligacionesProximas = await _context.ElementosChecklistObligacion
            .Where(e => 
                e.FechaVencimiento.HasValue &&
                e.FechaVencimiento.Value.Date >= fechaHoy &&
                e.FechaVencimiento.Value.Date <= fechaLimite &&
                !e.Completado)
            .Include(e => e.Obligacion)
            .ToListAsync(ct);

        foreach (var elemento in obligacionesProximas)
        {
            // Verificar si ya existe un recordatorio para este usuario y obligación
            var existe = await _context.Notificaciones
                .AnyAsync(n =>
                    n.EntidadId == elemento.ObligacionId &&
                    n.Tipo == TipoNotificacion.RECORDATORIO_OBLIGACION &&
                    !n.Leida &&
                    n.FechaCreacion.Date == fechaHoy, ct);

            if (!existe)
            {
                // Obtener usuarios autónomos que tienen esta obligación
                // (esto depende de tu modelo de datos)
                // Por ahora, es un ejemplo conceptual
                var notificacion = new Notificacion
                {
                    Id = Guid.NewGuid(),
                    UsuarioId = elemento.UsuarioResponsableId,
                    Tipo = TipoNotificacion.RECORDATORIO_OBLIGACION,
                    Mensaje = $"Recordatorio: Obligación '{elemento.Obligacion.Nombre}' vence el {elemento.FechaVencimiento:dd/MM/yyyy}",
                    EntidadId = elemento.ObligacionId,
                    FechaCreacion = _timeProvider.GetUtcNow(),
                    Leida = false,
                };

                _context.Notificaciones.Add(notificacion);
            }
        }

        await _context.SaveChangesAsync(ct);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Configuración de Notificacion
        modelBuilder.Entity<Notificacion>()
            .HasOne(n => n.Usuario)
            .WithMany()
            .HasForeignKey(n => n.UsuarioId)
            .OnDelete(DeleteBehavior.Cascade);

        // Cuando se elimina una Vinculación, las notificaciones del cliente siguen siendo válidas
        // pero la validación de acceso se hace en tiempo de lectura
    }
}

using Gestio.Api.Domain.Enums;
using Gestio.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gestio.Api.Services;

/// <summary>
/// Valida que un usuario pueda acceder a la entidad referenciada en una notificación
/// </summary>
public sealed class ValidadorAccesoNotificacionesService
{
    private readonly ApplicationDbContext _context;

    public ValidadorAccesoNotificacionesService(ApplicationDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Verifica si un usuario puede acceder a la entidad de una notificación
    /// Retorna false si la vinculación ha sido eliminada o si no tiene permisos
    /// </summary>
    public async Task<bool> PuedeAccederAsync(Guid usuarioId, Guid? entidadId, Guid? entidadSecundariaId, TipoNotificacion tipo, CancellationToken ct)
    {
        var usuario = await _context.Usuarios.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == usuarioId, ct);

        if (usuario == null) return false;

        return tipo switch
        {
            TipoNotificacion.DOCUMENTO_PENDIENTE_VALIDACION or
            TipoNotificacion.ANOMALIA_DETECTADA or
            TipoNotificacion.MENSAJE_NUEVO or
            TipoNotificacion.ACLARACION_SOLICITADA => 
                await ValidarAccesoDocumentoAsync(usuarioId, entidadId, ct),

            TipoNotificacion.DOCUMENTO_VALIDADO => 
                await ValidarAccesoDocumentoAsync(usuarioId, entidadId, ct),

            TipoNotificacion.RECORDATORIO_OBLIGACION => 
                await ValidarAccesoObligacionAsync(usuarioId, entidadId, ct),

            _ => false
        };
    }

    private async Task<bool> ValidarAccesoDocumentoAsync(Guid usuarioId, Guid? documentoId, CancellationToken ct)
    {
        if (documentoId == null) return false;

        var documento = await _context.Documentos.AsNoTracking()
            .Include(d => d.Usuario)
            .FirstOrDefaultAsync(d => d.Id == documentoId, ct);

        if (documento == null) return false;

        var usuario = await _context.Usuarios.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == usuarioId, ct);

        if (usuario == null) return false;

        // Autónomo puede acceder a sus propios documentos
        if (usuario.Rol == Rol.AUTONOMO)
            return documento.UsuarioId == usuarioId;

        // Gestor puede acceder si tiene vinculación ACTIVA
        if (usuario.Rol == Rol.GESTOR)
        {
            var vinculacionActiva = await _context.Vinculaciones.AnyAsync(v =>
                v.AutonomoId == documento.UsuarioId &&
                v.Estado == EstadoVinculacion.ACTIVA &&
                _context.Usuarios.Any(u => u.Id == usuarioId && u.CodigoAsesoria == v.CodigoAsesoria), ct);

            return vinculacionActiva;
        }

        return false;
    }

    private async Task<bool> ValidarAccesoObligacionAsync(Guid usuarioId, Guid? obligacionId, CancellationToken ct)
    {
        if (obligacionId == null) return false;

        // Validación de obligación (depende de tu modelo)
        // Por ahora, retorna true si el usuario es gestor o autónomo
        var usuario = await _context.Usuarios.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == usuarioId, ct);

        return usuario?.Rol == Rol.AUTONOMO || usuario?.Rol == Rol.GESTOR;
    }
}
