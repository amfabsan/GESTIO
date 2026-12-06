using Microsoft.EntityFrameworkCore;
using Gestio.Api.Common;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Infrastructure.Data;
using Gestio.Api.Infrastructure.Identidad;
using Gestio.Api.Infrastructure.Storage;
using Gestio.Api.Services;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<Gestio.Api.Infrastructure.Data.ApplicationDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));
builder.Services.AddScoped<Gestio.Api.Infrastructure.VeriFactu.VeriFactuService>();
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendDevelopment", policy => policy
        .WithOrigins("http://localhost:5173", "https://localhost:5173")
        .AllowAnyHeader()
        .AllowAnyMethod());
});

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserService, UsuarioActualDesdeCabecera>();
builder.Services.AddScoped<PanelGestorService>();

builder.Services.Configure<DocumentosOptions>(builder.Configuration.GetSection(DocumentosOptions.Seccion));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IFileStorageService, LocalFileStorageService>();
builder.Services.AddScoped<DocumentosService>();
builder.Services.AddScoped<AccesoDocumentos>();
builder.Services.AddScoped<HistorialDocumentoService>();
builder.Services.AddScoped<ILectorDocumento, LectorDocumentoLocal>();
builder.Services.AddSingleton<MotorOcrLatin>();
builder.Services.AddScoped<VinculacionesService>();
builder.Services.AddScoped<ContactosService>();
builder.Services.AddScoped<FacturacionService>();
builder.Services.AddScoped<Gestio.Api.Services.Verifactu.RegistroFacturacionService>();
// UT23 (PB-23): QR y consulta pública. La URL base se valida al arrancar: sin ella no se emite ningún QR roto.
builder.Services.AddOptions<VerifactuOptions>()
    .Bind(builder.Configuration.GetSection(VerifactuOptions.Seccion))
    .Validate(o => VerifactuOptions.EsUrlBaseValida(o.UrlPublicaBase?.Trim()),
        $"{VerifactuOptions.Seccion}:UrlPublicaBase debe ser una URL http(s) absoluta sin query ni fragmento.")
    .ValidateOnStart();
builder.Services.AddSingleton<Gestio.Api.Infrastructure.VeriFactu.QrFacturaService>();
builder.Services.AddScoped<Gestio.Api.Services.Verifactu.ConsultaPublicaFacturaService>();
builder.Services.AddScoped<PerfilesFiscalesService>();
builder.Services.AddScoped<GeneradorObligaciones>();
builder.Services.AddScoped<ObligacionesFiscalesService>();
builder.Services.AddScoped<ChecklistObligacionesService>();
builder.Services.AddScoped<VinculacionEvidenciasChecklistService>();
builder.Services.AddScoped<EstimacionIvaService>();
builder.Services.AddScoped<InclusionGastoService>();
// UT27: canal de WhatsApp.
builder.Services.AddOptions<WhatsappOptions>()
    .Bind(builder.Configuration.GetSection(WhatsappOptions.Seccion))
    .Validate(WhatsappOptions.EsValida,
        $"{WhatsappOptions.Seccion}: con Habilitado = true hacen falta NumeroCanal, PhoneNumberId, TokenAcceso, AppSecret, TokenVerificacion y una UrlGraph https.")
    .ValidateOnStart();
builder.Services.AddScoped<Gestio.Api.Services.Whatsapp.VerificacionNumeroWhatsappService>();
builder.Services.AddScoped<Gestio.Api.Services.Whatsapp.RecepcionWhatsappService>();
builder.Services.AddSingleton<Gestio.Api.Services.Whatsapp.ColaMensajesWhatsapp>();
builder.Services.AddHostedService<Gestio.Api.Services.Whatsapp.ProcesadorMensajesWhatsapp>();
// Con el canal habilitado, la WhatsApp Cloud API de Meta; si no, un proveedor que no envía nada.
if (builder.Configuration.GetValue<bool>($"{WhatsappOptions.Seccion}:Habilitado"))
    builder.Services.AddHttpClient<IProveedorWhatsapp, Gestio.Api.Infrastructure.Whatsapp.ProveedorWhatsappMeta>(cliente =>
    {
        cliente.Timeout = TimeSpan.FromSeconds(30);
        // Sin User-Agent, el CDN de descarga de Meta puede responder una página HTML en lugar del archivo.
        cliente.DefaultRequestHeaders.UserAgent.ParseAdd("Gestio/1.0");
    });
else
    builder.Services.AddSingleton<IProveedorWhatsapp, Gestio.Api.Infrastructure.Whatsapp.ProveedorWhatsappDesactivado>();

builder.Services.AddScoped<NotificacionesService>();
builder.Services.AddScoped<EventosNotificacionesService>();
builder.Services.AddScoped<ValidadorAccesoNotificacionesService>();

// Para ejecutar tareas periódicas de recordatorios (ej: cada día a las 00:00)
builder.Services.AddHostedService<RecordatoriosObligacionesBackgroundService>();

builder.Services.AddControllers();
builder.Services.AddProblemDetails();

builder.Services.AddOpenApi();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    await using var scope = app.Services.CreateAsyncScope();
    var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

    await dbContext.Database.MigrateAsync();

    if (builder.Configuration.GetValue<bool>("DatabaseConfig:SeedSampleData"))
    {
        await DbInitializer.SeedAsync(dbContext, incluirFacturasRamon: false);
        await DbInitializer.SeedSolicitudesDemoAsync(dbContext);
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseCors("FrontendDevelopment");
}

app.UseHttpsRedirection();

app.UseAuthorization();

app.MapControllers();

app.Run();

/// <summary>
/// Servicio que se ejecuta periódicamente para generar recordatorios de obligaciones
/// </summary>
public sealed class RecordatoriosObligacionesBackgroundService : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<RecordatoriosObligacionesBackgroundService> _logger;

    public RecordatoriosObligacionesBackgroundService(IServiceProvider serviceProvider, ILogger<RecordatoriosObligacionesBackgroundService> logger)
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
