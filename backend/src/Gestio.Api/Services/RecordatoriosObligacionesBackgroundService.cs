using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gestio.Api.Services;

/// <summary>
/// Servicio que se ejecuta periódicamente para generar recordatorios de obligaciones
/// </summary>
public sealed class RecordatoriosObligacionesBackgroundService : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<RecordatoriosObligacionesBackgroundService> _logger;

    public RecordatoriosObligacionesBackgroundService(
        IServiceProvider serviceProvider,
        ILogger<RecordatoriosObligacionesBackgroundService> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                _logger.LogInformation("Iniciando generación de recordatorios de obligaciones");

                using (var scope = _serviceProvider.CreateScope())
                {
                    var eventosService = scope.ServiceProvider.GetRequiredService<EventosNotificacionesService>();
                    await eventosService.GenerarRecordatoriosObligacionesAsync(ct: stoppingToken);
                }

                _logger.LogInformation("Recordatorios de obligaciones generados exitosamente");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al generar recordatorios de obligaciones");
            }

            // Ejecutar al arrancar y repetir cada 24 horas.
            await Task.Delay(TimeSpan.FromHours(24), stoppingToken);
        }
    }
}
