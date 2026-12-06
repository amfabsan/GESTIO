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

        // Validación de obligación: usuario debe ser autonomo o gestor
        var usuario = await _context.Usuarios.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == usuarioId, ct);

        return usuario?.Rol == Rol.AUTONOMO || usuario?.Rol == Rol.GESTOR;
    }
}
