using Gestio.Api.Domain.Enums;

namespace Gestio.Api.Domain.Entities;

/// <summary>
/// Representa una notificación individual para un usuario.
/// Puede referirse a documentos, anomalías, obligaciones o mensajes.
/// </summary>
public sealed class Notificacion
{
    public Guid Id { get; set; }

    /// <summary>
    /// Usuario destinatario de la notificación
    /// </summary>
    public Guid UsuarioId { get; set; }

    /// <summary>
    /// Tipo de notificación (documento, anomalía, obligación, mensaje)
    /// </summary>
    public TipoNotificacion Tipo { get; set; }

    /// <summary>
    /// Mensaje descriptivo de la notificación
    /// </summary>
    public required string Mensaje { get; set; }

    /// <summary>
    /// Referencia a la entidad relacionada (DocumentoId, AnomaliaId, ObligacionId, etc.)
    /// </summary>
    public Guid? EntidadId { get; set; }

    /// <summary>
    /// ID secundario si es necesario (ej: AutonomoId para notificaciones de cliente)
    /// </summary>
    public Guid? EntidadSecundariaId { get; set; }

    public string? ClaveDeduplicacion { get; set; }

    public int? Ejercicio { get; set; }

    /// <summary>
    /// Fecha de creación de la notificación
    /// </summary>
    public DateTimeOffset FechaCreacion { get; set; }

    /// <summary>
    /// Si la notificación ha sido leída
    /// </summary>
    public bool Leida { get; set; }

    /// <summary>
    /// Fecha cuando se marcó como leída (null si aún no está leída)
    /// </summary>
    public DateTimeOffset? FechaLectura { get; set; }

    public Usuario Usuario { get; set; } = null!;
}
