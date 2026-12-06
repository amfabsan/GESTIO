using System.Diagnostics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Gestio.Api.Common;
using Gestio.Api.Domain.Enums;
using Gestio.Api.Domain.Interfaces;
using Gestio.Api.Infrastructure.Data;
using Gestio.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SkiaSharp;
using Xunit.Abstractions;

namespace Gestio.Api.Tests;

// Solo se ejecuta si el motor OCR local (Tesseract) está instalado.
public sealed class OcrRealFactAttribute : FactAttribute
{
    public OcrRealFactAttribute()
    {
        var instalado = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Tesseract-OCR", "tesseract.exe");
        var enPath = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator)
            .Any(c => File.Exists(Path.Combine(c.Trim('"'), OperatingSystem.IsWindows() ? "tesseract.exe" : "tesseract")));
        if (!File.Exists(instalado) && !enPath && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("Ocr__Tesseract")))
            Skip = "Instala Tesseract (y Poppler) para ejecutar las pruebas con el lector real.";
    }
}

// AVD, entregable 1: el lector real de GESTIO (Poppler para PDF con texto; Tesseract + RapidOcrNet para imágenes)
// sobre un corpus sintético. RF01 A1 (precisión), RF01 A3 (imagen en blanco) y RNF01 (duración).
public sealed class LectorRealAvdTests(ITestOutputHelper salida)
{
    private const int CamposPorDocumento = 5;
    private static readonly TimeSpan LimiteRnf01 = TimeSpan.FromSeconds(30);

    [OcrRealFact]
    public async Task RF01_A1_RNF01_Corpus30Documentos_PrecisionEnLegiblesYDuracionMenorDe30s()
    {
        // Con GESTIO_AVD_EVIDENCIAS (lo fija avd/generar-evidencias.ps1) el corpus, su manifiesto y
        // ocr-real.json se conservan como evidencia; sin ella se usa una carpeta temporal.
        var evidencias = Environment.GetEnvironmentVariable("GESTIO_AVD_EVIDENCIAS");
        var conservar = !string.IsNullOrWhiteSpace(evidencias);
        var carpeta = conservar ? Path.Combine(evidencias!, "corpus") : Directory.CreateTempSubdirectory("gestio-avd-corpus-").FullName;
        if (conservar)
        {
            if (Directory.Exists(carpeta)) Directory.Delete(carpeta, true);
            Directory.CreateDirectory(carpeta);
        }
        try
        {
            var corpus = CorpusSintetico.Generar(carpeta);
            // Los valores esperados solo se guardan aparte; el lector nunca los recibe.
            await File.WriteAllTextAsync(Path.Combine(carpeta, "manifiesto.json"), JsonSerializer.Serialize(
                corpus.Select(c => new { c.Id, Archivo = Path.GetFileName(c.Ruta), c.TipoMime, c.Grupo, Esperado = c.Esperado.Campos() }),
                new JsonSerializerOptions { WriteIndented = true }));
            var configuracion = new ConfigurationBuilder().AddEnvironmentVariables().Build();
            using var motorLatin = new MotorOcrLatin(configuracion);
            var lector = new LectorDocumentoLocal(configuracion, motorLatin);
            var resultados = new List<ResultadoDocumento>();

            foreach (var caso in corpus)
            {
                var reloj = Stopwatch.StartNew();
                Dictionary<string, object?> campos = [];
                string? error = null, version = null;
                try
                {
                    await using var archivo = File.OpenRead(caso.Ruta);
                    var texto = await lector.LeerAsync(archivo, caso.TipoMime, CancellationToken.None);
                    var e = ExtractorCampos.Extraer(texto, Guid.NewGuid());
                    version = texto.Version;
                    campos = new()
                    {
                        ["EmisorNombre"] = e.EmisorNombre?.Trim(), ["EmisorNif"] = e.EmisorNif,
                        ["FechaEmision"] = e.FechaEmision, ["BaseImponible"] = e.BaseImponible, ["CuotaIva"] = e.CuotaIva
                    };
                }
                catch (Exception ex) { error = ex.Message; }
                reloj.Stop();

                var esperados = caso.Esperado.Campos();
                var fallos = esperados.Where(par => !Equals(par.Value, campos.GetValueOrDefault(par.Key)))
                    .Select(par => $"{par.Key}: esperado={JsonSerializer.Serialize(par.Value)}, obtenido={JsonSerializer.Serialize(campos.GetValueOrDefault(par.Key))}")
                    .ToArray();
                var r = new ResultadoDocumento(caso.Id, Path.GetFileName(caso.Ruta), caso.Grupo, Math.Round(reloj.Elapsed.TotalSeconds, 4),
                    CamposPorDocumento - fallos.Length, CamposPorDocumento, error, version, fallos, campos);
                resultados.Add(r);
                salida.WriteLine($"{r.Id} {r.Grupo,-18} {r.Segundos,8:F2} s  {r.Correctos}/{r.Comparados}{(fallos.Length > 0 ? "  " + string.Join("; ", fallos) : "")}{(error is null ? "" : "  ERROR: " + error)}");
            }

            var informe = conservar
                ? Path.Combine(evidencias!, "actual", "ocr-real.json")
                : Path.Combine(AppContext.BaseDirectory, "avd", "ocr-real.json");
            Directory.CreateDirectory(Path.GetDirectoryName(informe)!);
            await File.WriteAllTextAsync(informe, JsonSerializer.Serialize(resultados, new JsonSerializerOptions { WriteIndented = true }));

            salida.WriteLine("");
            foreach (var grupo in resultados.GroupBy(r => r.Grupo))
            {
                var tiempos = grupo.Select(r => r.Segundos).Order().ToArray();
                var p95 = tiempos[(int)Math.Ceiling(.95 * tiempos.Length) - 1];
                salida.WriteLine($"{grupo.Key,-18} n={tiempos.Length}  campos={grupo.Sum(r => r.Correctos)}/{grupo.Sum(r => r.Comparados)}  " +
                                 $"media={tiempos.Average():F2} s  p95={p95:F2} s  <30s={tiempos.Count(t => t < LimiteRnf01.TotalSeconds)}/{tiempos.Length}");
            }
            salida.WriteLine("Informe: " + informe);

            // RF01 A1: en el grupo legible (PDF con texto + imagen a 300 ppp) al menos 95 de 100 campos.
            var legibles = resultados.Where(r => r.Grupo != CorpusSintetico.Degradado).ToArray();
            Assert.Equal(20, legibles.Length);
            Assert.True(legibles.Sum(r => r.Correctos) >= 95,
                $"RF01 A1: {legibles.Sum(r => r.Correctos)}/100 campos correctos en el grupo legible (mínimo 95).");

            // RNF01: al menos 19 de 20 documentos legibles tardan menos de 30 s.
            var rapidos = legibles.Count(r => r.Segundos < LimiteRnf01.TotalSeconds);
            Assert.True(rapidos >= 19, $"RNF01: {rapidos}/20 documentos legibles por debajo de 30 s (mínimo 19).");

            // El grupo degradado (150 ppp y giro de 5°) solo se registra: estudio de robustez, sin umbral.
            Assert.Equal(10, resultados.Count(r => r.Grupo == CorpusSintetico.Degradado));
        }
        finally { if (!conservar) Directory.Delete(carpeta, true); }
    }

    [OcrRealFact]
    public async Task RF01_A3_ImagenEnBlanco_RegistraElFalloYConservaElOriginal()
    {
        await using var context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("avd-blanca-" + Guid.NewGuid()).Options);
        await DbInitializer.SeedAsync(context, incluirFacturasRamon: false);
        var usuario = new UsuarioActual(DbInitializer.RamonId, Rol.AUTONOMO);
        var storage = new AlmacenamientoReal();
        var configuracion = new ConfigurationBuilder().AddEnvironmentVariables().Build();
        using var motorLatin = new MotorOcrLatin(configuracion);
        var servicio = new DocumentosService(context, storage,
            Options.Create(new DocumentosOptions { TamanoMaximoBytes = 10 * 1024 * 1024 }), TimeProvider.System,
            NullLogger<DocumentosService>.Instance, new LectorDocumentoLocal(configuracion, motorLatin), new AccesoDocumentos(context));

        using var bitmap = new SKBitmap(1240, 1754);
        using (var canvas = new SKCanvas(bitmap)) canvas.Clear(SKColors.White);
        using var png = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        var bytes = png.ToArray();

        var subida = await servicio.SubirAsync(usuario, "blanca.png", new MemoryStream(bytes), bytes.Length, CancellationToken.None);

        Assert.True(subida.EsCorrecto);
        var documento = subida.Valor!;
        salida.WriteLine($"Estado: {documento.Estado}");
        var intento = Assert.Single(documento.Intentos);
        salida.WriteLine($"Intento: {intento.Resultado} — {intento.Error}");
        Assert.Equal(EstadoDocumento.ERROR, documento.Estado);
        Assert.Equal("ERROR", intento.Resultado);
        Assert.False(string.IsNullOrWhiteSpace(intento.Error));
        Assert.Null(documento.ExtraccionIa);
        Assert.Equal(bytes, storage.Archivos[documento.StorageKey!]);
        Assert.Equal(Convert.ToHexStringLower(SHA256.HashData(bytes)), documento.HashSha256);
    }

    private sealed record ResultadoDocumento(string Id, string Archivo, string Grupo, double Segundos, int Correctos, int Comparados,
        string? Error, string? Version, string[] ErroresCampos, Dictionary<string, object?> Campos);

    private sealed class AlmacenamientoReal : IFileStorageService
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
            Task.FromResult<Stream?>(Archivos.TryGetValue(storageKey, out var b) ? new MemoryStream(b, writable: false) : null);

        public Task EliminarAsync(string storageKey, CancellationToken cancellationToken)
        {
            Archivos.Remove(storageKey);
            return Task.CompletedTask;
        }
    }
}

// Corpus sintético: una plantilla de factura con emisor, NIF, fecha e importes variables, en tres formatos.
// Los valores esperados nunca llegan al lector: solo se comparan después.
internal static class CorpusSintetico
{
    public const string PdfTexto = "pdf_texto";
    public const string Imagen300 = "imagen_300ppp";
    public const string Degradado = "imagen_150ppp_giro";

    public sealed record Esperado(string EmisorNombre, string EmisorNif, DateOnly FechaEmision, decimal BaseImponible, decimal CuotaIva)
    {
        public Dictionary<string, object?> Campos() => new()
        {
            ["EmisorNombre"] = EmisorNombre, ["EmisorNif"] = EmisorNif, ["FechaEmision"] = FechaEmision,
            ["BaseImponible"] = BaseImponible, ["CuotaIva"] = CuotaIva
        };
    }

    public sealed record Caso(string Id, string Ruta, string TipoMime, string Grupo, Esperado Esperado);

    private static readonly (string Nombre, char Letra, int Numero)[] Emisores =
    [
        ("COMERCIO DELTA S.L.", 'B', 1234567), ("SUMINISTROS NORTE S.L.", 'B', 9897965), ("PAPELERIA LEVANTE S.L.", 'B', 4612873),
        ("TALLERES RIBERA S.A.", 'A', 4628193), ("ELECTRICIDAD TURIA S.L.", 'B', 9655210), ("FERRETERIA CENTRAL S.L.", 'B', 4601127),
        ("INFORMATICA MAR S.L.", 'B', 1288734), ("LIMPIEZAS ALBA S.L.", 'B', 9871234), ("TRANSPORTES SUR S.A.", 'A', 2876541),
        ("ASESORES BLASCO S.L.", 'B', 4655001)
    ];

    public static IReadOnlyList<Caso> Generar(string carpeta)
    {
        var casos = new List<Caso>();
        var es = CultureInfo.GetCultureInfo("es-ES");
        for (var i = 0; i < 10; i++)
        {
            var (nombre, letra, numero) = Emisores[i];
            var nif = $"{letra}{numero:D7}{ControlCif(numero)}";
            var fecha = new DateOnly(2026, 1 + i, 3 + 2 * i);
            var baseImponible = Math.Round(85.40m + i * 123.17m, 2);
            var cuota = Math.Round(baseImponible * 0.21m, 2, MidpointRounding.AwayFromZero);
            var esperado = new Esperado(nombre, nif, fecha, baseImponible, cuota);
            var lineas = new (string Texto, float Tamano, bool Negrita, float Y)[]
            {
                (nombre, 20, true, 70), ($"CIF: {nif}", 12, false, 95), ("Calle Mayor 12, 46001 Valencia", 12, false, 112),
                ("FACTURA", 18, true, 170), ($"Numero de factura: F2026-{i + 1:D4}", 12, false, 200),
                ($"Fecha: {fecha:dd/MM/yyyy}", 12, false, 218), ("Cliente: Ramon Garcia Lopez", 12, false, 250),
                ("Concepto", 12, true, 300), ("Servicios profesionales del periodo", 12, false, 322),
                ($"Base imponible: {baseImponible.ToString("N2", es)} EUR", 12, false, 400),
                ($"IVA 21%: {cuota.ToString("N2", es)} EUR", 12, false, 420),
                ($"TOTAL: {(baseImponible + cuota).ToString("N2", es)} EUR", 14, true, 445)
            };

            var n = i + 1;
            var pdf = Path.Combine(carpeta, $"FACTURA-{n:D3}-pdf-texto.pdf");
            using (var stream = File.Create(pdf))
            using (var documento = SKDocument.CreatePdf(stream))
            {
                var canvas = documento.BeginPage(595, 842);
                Dibujar(canvas, lineas, 1f);
                documento.EndPage();
                documento.Close();
            }
            casos.Add(new($"REAL-{n:D3}", pdf, "application/pdf", PdfTexto, esperado));

            var png300 = Path.Combine(carpeta, $"FACTURA-{n:D3}-300ppp.png");
            GuardarImagen(png300, lineas, 300, 0);
            casos.Add(new($"REAL-{n + 10:D3}", png300, "image/png", Imagen300, esperado));

            var png150 = Path.Combine(carpeta, $"FACTURA-{n:D3}-150ppp-giro-5.png");
            GuardarImagen(png150, lineas, 150, 5);
            casos.Add(new($"REAL-{n + 20:D3}", png150, "image/png", Degradado, esperado));
        }
        return casos.OrderBy(c => c.Id).ToArray();
    }

    private static void GuardarImagen(string ruta, (string, float, bool, float)[] lineas, int ppp, float giro)
    {
        var escala = ppp / 72f;
        using var bitmap = new SKBitmap((int)(595 * escala), (int)(842 * escala));
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.White);
            if (giro != 0) canvas.RotateDegrees(giro, bitmap.Width / 2f, bitmap.Height / 2f);
            Dibujar(canvas, lineas, escala);
        }
        using var datos = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        File.WriteAllBytes(ruta, datos.ToArray());
    }

    private static void Dibujar(SKCanvas canvas, (string Texto, float Tamano, bool Negrita, float Y)[] lineas, float escala)
    {
        using var normal = SKTypeface.FromFamilyName("Arial");
        using var negrita = SKTypeface.FromFamilyName("Arial", SKFontStyle.Bold);
        using var pintura = new SKPaint { Color = SKColors.Black, IsAntialias = true };
        foreach (var (texto, tamano, esNegrita, y) in lineas)
        {
            using var fuente = new SKFont(esNegrita ? negrita : normal, tamano * escala);
            canvas.DrawText(texto, 60 * escala, y * escala, fuente, pintura);
        }
    }

    // Dígito de control de un CIF de sociedad (letras A y B: control numérico).
    private static int ControlCif(int numero)
    {
        var digitos = numero.ToString("D7");
        var suma = 0;
        for (var i = 0; i < 7; i++)
        {
            var d = digitos[i] - '0';
            if (i % 2 == 0) { var doble = d * 2; suma += doble / 10 + doble % 10; }
            else suma += d;
        }
        return (10 - suma % 10) % 10;
    }
}
