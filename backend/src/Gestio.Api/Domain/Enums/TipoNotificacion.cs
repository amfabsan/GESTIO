namespace Gestio.Api.Domain.Enums;

public enum TipoNotificacion
{
    /// <summary>
    /// Documento pendiente de validación
    /// </summary>
    DOCUMENTO_PENDIENTE_VALIDACION = 1,

    /// <summary>
    /// Anomalía detectada en un documento
    /// </summary>
    ANOMALIA_DETECTADA = 2,

    /// <summary>
    /// Mensaje nuevo en conversación de documento
    /// </summary>
    MENSAJE_NUEVO = 3,

    /// <summary>
    /// Recordatorio de obligación próxima a vencer
    /// </summary>
    RECORDATORIO_OBLIGACION = 4,

    /// <summary>
    /// Validación de documento completada
    /// </summary>
    DOCUMENTO_VALIDADO = 5,

    /// <summary>
    /// Aclaración solicitada en documento
    /// </summary>
    ACLARACION_SOLICITADA = 6,
}
