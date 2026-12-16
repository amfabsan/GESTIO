using Microsoft.EntityFrameworkCore;
using Gestio.Api.Common;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Infrastructure.Data;
using Gestio.Api.Infrastructure.Identidad;
using Gestio.Api.Infrastructure.Storage;
using Gestio.Api.Services;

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
// Despliegue: originales en disco (Local, por defecto) o en Supabase Storage para servidores con disco efímero.
builder.Services.AddOptions<AlmacenamientoOptions>()
    .Bind(builder.Configuration.GetSection(AlmacenamientoOptions.Seccion))
    .Validate(AlmacenamientoOptions.EsValida,
        $"{AlmacenamientoOptions.Seccion}: Proveedor debe ser Local o Supabase; con Supabase hacen falta Url https, Bucket y ClaveSecreta.")
    .ValidateOnStart();
var almacenamiento = builder.Configuration.GetSection(AlmacenamientoOptions.Seccion).Get<AlmacenamientoOptions>() ?? new();
if (almacenamiento.UsaSupabase)
    builder.Services.AddHttpClient<IFileStorageService, SupabaseFileStorageService>(cliente => cliente.Timeout = TimeSpan.FromSeconds(60));
else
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
// PB-28: Sistema de Notificaciones
builder.Services.AddScoped<NotificacionesService>();
builder.Services.AddScoped<EventosNotificacionesService>();
builder.Services.AddScoped<ValidadorAccesoNotificacionesService>();
builder.Services.AddHostedService<RecordatoriosObligacionesBackgroundService>();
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
