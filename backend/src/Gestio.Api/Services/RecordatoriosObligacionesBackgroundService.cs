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
        // Esperar hasta la siguiente medianoche para comenzar
        var ahora = DateTime.UtcNow;
        var proximaMedianoche = ahora.Date.AddDays(1);
        var delay = proximaMedianoche - ahora;

        _logger.LogInformation("RecordatoriosObligacionesBackgroundService iniciará en {delay}", delay);
        await Task.Delay(delay, stoppingToken);

        // Ejecutar diariamente
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                _logger.LogInformation("Iniciando generación de recordatorios de obligaciones");

                using (var scope = _serviceProvider.CreateScope())
                {
                    var eventosService = scope.ServiceProvider.GetRequiredService<EventosNotificacionesService>();
                    await eventosService.GenerarRecordatoriosObligacionesAsync(diasAntelacion: 7, stoppingToken);
                }

                _logger.LogInformation("Recordatorios de obligaciones generados exitosamente");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al generar recordatorios de obligaciones");
            }

            // Esperar hasta la siguiente medianoche
            await Task.Delay(TimeSpan.FromHours(24), stoppingToken);
        }
    }
}
