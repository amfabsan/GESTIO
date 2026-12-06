using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Gestio.Api.Services;
using System.Security.Claims;
using System.Text.Json.Serialization;

namespace Gestio.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificacionesController(
    NotificacionesService notificacionesService) : ControllerBase
{
    private Guid ObtenerUsuarioId()
    {
        var claim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value 
            ?? User.FindFirst("sub")?.Value;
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
        if (usuarioId == Guid.Empty) return Unauthorized();

        var notificaciones = await notificacionesService.ObtenerNotificacionesAsync(usuarioId, cantidad, ct);

        return Ok(notificaciones.Select(n => new NotificacionDto(
            n.Id,
            n.Tipo.ToString(),
            n.Mensaje,
            n.EntidadId,
            n.EntidadSecundariaId,
            n.FechaCreacion,
            n.Leida,
            n.FechaLectura)));
    }

    /// <summary>
    /// Obtiene el conteo de notificaciones no leídas
    /// </summary>
    [HttpGet("no-leidas/cantidad")]
    public async Task<ActionResult<CounterDto>> ContarNoLeidas(CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        if (usuarioId == Guid.Empty) return Unauthorized();

        var cantidad = await notificacionesService.ContarNoLeidasAsync(usuarioId, ct);
        return Ok(new CounterDto(cantidad));
    }

    /// <summary>
    /// Marca una notificación como leída
    /// </summary>
    [HttpPut("{id}/leer")]
    public async Task<IActionResult> MarcarComoLeida(Guid id, CancellationToken ct = default)
    {
        var usuarioId = ObtenerUsuarioId();
        if (usuarioId == Guid.Empty) return Unauthorized();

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
        if (usuarioId == Guid.Empty) return Unauthorized();

        await notificacionesService.MarcarTodasComoLeidasAsync(usuarioId, ct);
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
