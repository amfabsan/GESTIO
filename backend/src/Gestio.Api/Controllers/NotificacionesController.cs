using Microsoft.AspNetCore.Mvc;
using Gestio.Api.Services;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Domain.Errores;
using System.Text.Json.Serialization;

namespace Gestio.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class NotificacionesController(
    NotificacionesService notificacionesService,
    ICurrentUserService currentUserService,
    ValidadorAccesoNotificacionesService validadorAcceso,
    EventosNotificacionesService eventosNotificaciones) : ControllerBase
{
    /// <summary>
    /// Obtiene las notificaciones recientes del usuario autenticado
    /// </summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<NotificacionDto>>> ObtenerNotificaciones(
        [FromQuery] int cantidad = 50,
        CancellationToken ct = default)
    {
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();

        var notificaciones = await notificacionesService.ObtenerNotificacionesAsync(usuario.Id, Math.Clamp(cantidad, 1, 100), ct);
        var accesibles = new List<NotificacionDto>();
        foreach (var notificacion in notificaciones)
        {
            if (await validadorAcceso.PuedeAccederAsync(usuario.Id, notificacion.EntidadId,
                    notificacion.EntidadSecundariaId, notificacion.Tipo, ct))
            {
                accesibles.Add(new NotificacionDto(notificacion.Id, notificacion.Tipo.ToString(),
                    notificacion.Mensaje, notificacion.EntidadId, notificacion.EntidadSecundariaId,
                    notificacion.FechaCreacion, notificacion.Leida, notificacion.FechaLectura));
            }
        }

        return Ok(accesibles);
    }

    /// <summary>
    /// Obtiene el conteo de notificaciones no leídas
    /// </summary>
    [HttpGet("no-leidas/cantidad")]
    public async Task<ActionResult<CounterDto>> ContarNoLeidas(CancellationToken ct = default)
    {
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();

        var noLeidas = await notificacionesService.ObtenerNoLeidasAsync(usuario.Id, ct);
        var cantidad = 0;
        foreach (var notificacion in noLeidas)
        {
            if (await validadorAcceso.PuedeAccederAsync(usuario.Id, notificacion.EntidadId,
                    notificacion.EntidadSecundariaId, notificacion.Tipo, ct))
                cantidad++;
        }
        return Ok(new CounterDto(cantidad));
    }

    /// <summary>
    /// Marca una notificación como leída
    /// </summary>
    [HttpPut("{id}/leer")]
    public async Task<IActionResult> MarcarComoLeida(Guid id, CancellationToken ct = default)
    {
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();

        var resultado = await notificacionesService.MarcarComoLeidaAsync(id, usuario.Id, ct);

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
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();

        await notificacionesService.MarcarTodasComoLeidasAsync(usuario.Id, ct);
        return NoContent();
    }

    [HttpGet("preferencias")]
    public async Task<ActionResult<PreferenciasNotificacionesDto>> ObtenerPreferencias(CancellationToken ct)
    {
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();
        return Ok(new PreferenciasNotificacionesDto(await notificacionesService.ObtenerDiasAntelacionAsync(usuario.Id, ct)));
    }

    [HttpPut("preferencias")]
    public async Task<IActionResult> ActualizarPreferencias(PreferenciasNotificacionesDto request, CancellationToken ct)
    {
        var usuario = await currentUserService.ObtenerAsync(ct);
        if (usuario is null) return Unauthorized();
        if (request.DiasAntelacion is < 1 or > 365)
            return Problem(statusCode: 400, detail: "El plazo de antelación debe estar entre 1 y 365 días.");
        await notificacionesService.ActualizarDiasAntelacionAsync(usuario.Id, request.DiasAntelacion, ct);
        await eventosNotificaciones.GenerarRecordatoriosObligacionesAsync(ct: ct, destinatarioId: usuario.Id);
        return NoContent();
    }
}

public record NotificacionDto(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("tipo")] string Tipo,
    [property: JsonPropertyName("mensaje")] string Mensaje,
    [property: JsonPropertyName("entidadId")] Guid? EntidadId,
    [property: JsonPropertyName("entidadSecundariaId")] Guid? EntidadSecundariaId,
    [property: JsonPropertyName("fechaCreacion")] DateTimeOffset FechaCreacion,
    [property: JsonPropertyName("leida")] bool Leida,
    [property: JsonPropertyName("fechaLectura")] DateTimeOffset? FechaLectura
);

public record CounterDto([property: JsonPropertyName("cantidad")] int Cantidad);

public record PreferenciasNotificacionesDto([property: JsonPropertyName("diasAntelacion")] int DiasAntelacion);
