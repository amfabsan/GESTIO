using System.Globalization;
using System.Security.Cryptography;
using Gestio.Api.Common;
using Gestio.Api.Domain.Entities;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Domain.Errores;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Infrastructure.Data;
using Gestio.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Gestio.Api.Tests;

// AVD, entregable 1: reglas de extracción (RF01) y reintento con historial (RF02),
// más la integridad del original tras un fallo (RNF02). Lector simulado y base de datos en memoria.
public sealed class ExtraccionReintentoAvdTests
{
    private static readonly UsuarioActual Ramon = new(DbInitializer.RamonId, Rol.AUTONOMO);
    private static readonly byte[] PdfOriginal = "%PDF-1.7\nFactura original de prueba AVD\n%%EOF"u8.ToArray();
    private const string TextoFacturaCorrecta =
        "COMERCIO DELTA S.L.\nCIF: B12345674\nFecha: 11/10/2026\nBase imponible: 100,00 EUR\nIVA 21%: 21,00 EUR\nTOTAL: 121,00 EUR";

    // ---------------------------------------------------------------- RF01 A2: 120 combinaciones

    private static readonly decimal[] Importes =
        [0.01m, 1m, 9.99m, 12.34m, 99.90m, 100m, 1234.56m, 9999.99m, 12345.67m, 999999.99m];
    private static readonly string[] Formatos = ["N2", "F2"];
    private static readonly string[] Etiquetas = ["TOTAL", "TOTAL A PAGAR", "IMPORTE TOTAL"];
    private static readonly string[] FinesDeLinea = ["\n", "\r\n"];

    public static TheoryData<decimal, string, string, string> CombinacionesTotal()
    {
        var datos = new TheoryData<decimal, string, string, string>();
        foreach (var importe in Importes)
        foreach (var formato in Formatos)
        foreach (var etiqueta in Etiquetas)
        foreach (var fin in FinesDeLinea)
            datos.Add(importe, formato, etiqueta, fin == "\n" ? "LF" : "CRLF");
        return datos;
    }

    [Theory]
    [MemberData(nameof(CombinacionesTotal))]
    public void RF01_A2_TotalGenerado_SeLeeExactoYNoSeInventanBaseNiCuota(
        decimal importe, string formato, string etiqueta, string finDeLinea)
    {
        var fin = finDeLinea == "LF" ? "\n" : "\r\n";
        var cifra = importe.ToString(formato, CultureInfo.GetCultureInfo("es-ES"));
        var texto = $"COMERCIO DELTA S.L.{fin}Fecha: 11/10/2026{fin}{etiqueta}: {cifra} EUR{fin}";

        var extraccion = ExtractorCampos.Extraer(texto, Guid.NewGuid());

        Assert.Equal(importe, extraccion.Total);
        Assert.Null(extraccion.BaseImponible);
        Assert.Null(extraccion.CuotaIva);
    }

    // ---------------------------------------------------------------- RF02 A3: 12 transiciones

    public static TheoryData<EstadoDocumento, bool, bool> Transiciones()
    {
        var datos = new TheoryData<EstadoDocumento, bool, bool>();
        foreach (var estado in Enum.GetValues<EstadoDocumento>())
        {
            datos.Add(estado, false, estado == EstadoDocumento.SUBIDO);
            datos.Add(estado, true, estado is EstadoDocumento.ERROR or EstadoDocumento.PENDIENTE_VALIDACION);
        }
        return datos;
    }

    [Theory]
    [MemberData(nameof(Transiciones))]
    public async Task RF02_A3_EstadoYOperacion_SoloSeAdmitenLasTransicionesPermitidas(
        EstadoDocumento estado, bool reintento, bool permitida)
    {
        await using var context = CrearContexto($"{nameof(Transiciones)}-{estado}-{reintento}");
        await DbInitializer.SeedAsync(context, incluirFacturasRamon: false);
        var storage = new AlmacenamientoAvd();
        var documento = await CrearDocumentoAsync(context, storage, estado);
        var lector = new LectorAvd();

        var resultado = await CrearServicio(context, storage, lector).ProcesarAsync(Ramon, documento.Id, reintento, default);

        var intentos = await context.Set<IntentoProcesamiento>().CountAsync(i => i.DocumentoId == documento.Id);
        if (permitida)
        {
            Assert.True(resultado.EsCorrecto);
            Assert.Equal(EstadoDocumento.PENDIENTE_VALIDACION, resultado.Valor!.Estado);
            Assert.Equal(1, intentos);
            Assert.Equal(1, lector.Llamadas);
        }
        else
        {
            Assert.False(resultado.EsCorrecto);
            Assert.Equal(TipoError.CONFLICTO, resultado.Error!.Tipo);
            Assert.Equal(0, intentos);
            Assert.Equal(0, lector.Llamadas);
            Assert.Equal(estado, (await context.Documentos.AsNoTracking().SingleAsync(d => d.Id == documento.Id)).Estado);
        }
    }

    // ---------------------------------------------------------------- RF02 A1 + RNF02: 4 fallos recuperables

    [Theory]
    [InlineData("io")]
    [InlineData("ilegible")]
    [InlineData("cancelacion")]
    [InlineData("sin-campos")]
    public async Task RF02_A1_RNF02_FalloRecuperable_ReintentoConservaHistorialYOriginalIntacto(string fallo)
    {
        await using var context = CrearContexto($"fallo-{fallo}");
        await DbInitializer.SeedAsync(context, incluirFacturasRamon: false);
        var storage = new AlmacenamientoAvd();
        var lector = new LectorAvd { FalloSiguiente = fallo };
        var servicio = CrearServicio(context, storage, lector);

        var subida = await servicio.SubirAsync(Ramon, "factura-avd.pdf", new MemoryStream(PdfOriginal), PdfOriginal.Length, default);
        Assert.True(subida.EsCorrecto);
        var documento = subida.Valor!;
        var huellaAntes = Convert.ToHexStringLower(SHA256.HashData(storage.Archivos[documento.StorageKey!]));
        Assert.Equal(EstadoDocumento.ERROR, documento.Estado);

        var reintento = await servicio.ProcesarAsync(Ramon, documento.Id, true, default);

        Assert.True(reintento.EsCorrecto);
        var final = reintento.Valor!;
        Assert.Equal(EstadoDocumento.PENDIENTE_VALIDACION, final.Estado);
        Assert.Equal(1, await context.Documentos.CountAsync(d => d.UsuarioId == Ramon.Id));

        var intentos = final.Intentos.OrderBy(i => i.Inicio).ToArray();
        Assert.Equal(2, intentos.Length);
        Assert.Equal("ERROR", intentos[0].Resultado);
        Assert.False(string.IsNullOrWhiteSpace(intentos[0].Error));
        Assert.Null(intentos[0].ValoresJson);
        Assert.Equal("CORRECTO", intentos[1].Resultado);
        Assert.Null(intentos[1].Error);
        Assert.NotNull(intentos[1].ValoresJson);
        Assert.All(intentos, i => Assert.True(i.Fin >= i.Inicio));
        Assert.True(intentos[1].Inicio >= intentos[0].Fin);

        // RNF02: misma huella SHA-256 antes del fallo y después del reintento.
        var huellaDespues = Convert.ToHexStringLower(SHA256.HashData(storage.Archivos[documento.StorageKey!]));
        Assert.Equal(huellaAntes, huellaDespues);
        Assert.Equal(documento.HashSha256, huellaDespues);
        Assert.Equal(2, lector.Llamadas);
    }

    // ---------------------------------------------------------------- RF02 A2 y original ausente

    [Fact]
    public async Task RF02_A2_UsuarioAjeno_NoPuedeReextraerNiDescargar_YNoSeEjecutaElLector()
    {
        await using var context = CrearContexto(nameof(RF02_A2_UsuarioAjeno_NoPuedeReextraerNiDescargar_YNoSeEjecutaElLector));
        await DbInitializer.SeedAsync(context, incluirFacturasRamon: false);
        var ajeno = new UsuarioActual(Guid.NewGuid(), Rol.AUTONOMO);
        context.Usuarios.Add(new Usuario
        {
            Id = ajeno.Id, Nombre = "Lucía", PrimerApellido = "Pérez", SegundoApellido = "Gil",
            Email = "lucia.avd@gestio.local", Nif = "11111111H", Rol = Rol.AUTONOMO
        });
        await context.SaveChangesAsync();
        var storage = new AlmacenamientoAvd();
        var documento = await CrearDocumentoAsync(context, storage, EstadoDocumento.ERROR);
        var lector = new LectorAvd();
        var servicio = CrearServicio(context, storage, lector);

        var reintento = await servicio.ProcesarAsync(ajeno, documento.Id, true, default);
        var descarga = await servicio.AbrirOriginalAsync(ajeno, documento.Id, default);

        Assert.False(reintento.EsCorrecto);
        Assert.Equal(TipoError.NO_ENCONTRADO, reintento.Error!.Tipo);
        Assert.Null(descarga);
        Assert.Equal(0, lector.Llamadas);
        Assert.Equal(0, await context.Set<IntentoProcesamiento>().CountAsync(i => i.DocumentoId == documento.Id));
        Assert.Equal(EstadoDocumento.ERROR, (await context.Documentos.AsNoTracking().SingleAsync(d => d.Id == documento.Id)).Estado);
    }

    [Fact]
    public async Task RF02_OriginalAusente_ReintentoQuedaEnErrorSinLlamarAlLector()
    {
        await using var context = CrearContexto(nameof(RF02_OriginalAusente_ReintentoQuedaEnErrorSinLlamarAlLector));
        await DbInitializer.SeedAsync(context, incluirFacturasRamon: false);
        var storage = new AlmacenamientoAvd();
        var documento = await CrearDocumentoAsync(context, storage, EstadoDocumento.ERROR);
        storage.Archivos.Remove(documento.StorageKey!);
        var lector = new LectorAvd();

        var resultado = await CrearServicio(context, storage, lector).ProcesarAsync(Ramon, documento.Id, true, default);

        Assert.True(resultado.EsCorrecto);
        Assert.Equal(EstadoDocumento.ERROR, resultado.Valor!.Estado);
        var intento = Assert.Single(resultado.Valor.Intentos);
        Assert.Equal("ERROR", intento.Resultado);
        Assert.Contains("original", intento.Error, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(0, lector.Llamadas);
    }

    // ---------------------------------------------------------------- utilidades

    private static async Task<Documento> CrearDocumentoAsync(ApplicationDbContext context, AlmacenamientoAvd storage, EstadoDocumento estado)
    {
        var clave = await storage.GuardarAsync(new MemoryStream(PdfOriginal), Ramon.Id, ".pdf", default);
        var documento = new Documento
        {
            Id = Guid.NewGuid(),
            UsuarioId = Ramon.Id,
            NombreArchivo = "factura-avd.pdf",
            TipoMime = "application/pdf",
            TamanoBytes = PdfOriginal.Length,
            Origen = OrigenDocumento.SUBIDA_WEB,
            StorageKey = clave,
            HashSha256 = Convert.ToHexStringLower(SHA256.HashData(PdfOriginal)),
            FechaSubida = DateTimeOffset.UtcNow,
            Estado = estado
        };
        context.Documentos.Add(documento);
        await context.SaveChangesAsync();
        return documento;
    }

    private static ApplicationDbContext CrearContexto(string nombre) =>
        new(new DbContextOptionsBuilder<ApplicationDbContext>().UseInMemoryDatabase("avd-" + nombre + "-" + Guid.NewGuid()).Options);

    private static DocumentosService CrearServicio(ApplicationDbContext context, IFileStorageService storage, ILectorDocumento lector) =>
        new(context, storage, Options.Create(new DocumentosOptions { TamanoMaximoBytes = 10 * 1024 * 1024 }),
            TimeProvider.System, NullLogger<DocumentosService>.Instance, lector, new AccesoDocumentos(context));

    // Lector que puede fallar a propósito una vez y después lee una factura correcta.
    private sealed class LectorAvd : ILectorDocumento
    {
        public string? FalloSiguiente { get; set; }
        public int Llamadas { get; private set; }

        public async Task<TextoDocumento> LeerAsync(Stream original, string tipoMime, CancellationToken cancellationToken)
        {
            Llamadas++;
            var fallo = FalloSiguiente;
            FalloSiguiente = null;
            switch (fallo)
            {
                case "io":
                    throw new IOException("Fallo simulado al abrir el archivo.");
                case "ilegible":
                    await original.ReadAtLeastAsync(new byte[8], 8, throwOnEndOfStream: false, cancellationToken);
                    throw new InvalidOperationException("No se reconoce texto útil. Sube un documento más legible.");
                case "cancelacion":
                    throw new OperationCanceledException("Lectura cancelada.");
                case "sin-campos":
                    return new TextoDocumento("Documento de prueba sin ningún dato fiscal reconocible", "lector-avd");
            }
            return new TextoDocumento(TextoFacturaCorrecta, "lector-avd");
        }
    }

    private sealed class AlmacenamientoAvd : IFileStorageService
    {
        public Dictionary<string, byte[]> Archivos { get; } = [];

        public async Task<string> GuardarAsync(Stream contenido, Guid usuarioId, string extension, CancellationToken cancellationToken)
        {
            using var copia = new MemoryStream();
            await contenido.CopyToAsync(copia, cancellationToken);
            var clave = $"{usuarioId:N}/{Guid.NewGuid():N}{extension}";
            Archivos[clave] = copia.ToArray();
            return clave;
        }

        public Task<Stream?> AbrirAsync(string storageKey, CancellationToken cancellationToken) =>
            Task.FromResult<Stream?>(Archivos.TryGetValue(storageKey, out var bytes) ? new MemoryStream(bytes, writable: false) : null);

        public Task EliminarAsync(string storageKey, CancellationToken cancellationToken)
        {
            Archivos.Remove(storageKey);
            return Task.CompletedTask;
        }
    }
}
