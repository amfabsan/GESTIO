using System.Net;
using System.Text;
using Gestio.Api.Common;
using Gestio.Api.Infrastructure.Storage;
using Microsoft.Extensions.Options;

namespace Gestio.Api.Tests;

// Despliegue: almacenamiento de originales en Supabase Storage por REST. Un HttpMessageHandler falso comprueba
// las peticiones; no sustituye una prueba contra un proyecto de Supabase real.
public sealed class SupabaseFileStorageTests
{
    private const string UrlProyecto = "https://proyecto.supabase.co";
    private const string Clave = "sb_secret_prueba";
    private static readonly Guid Usuario = Guid.Parse("11111111-1111-1111-1111-111111111111");

    [Fact]
    public async Task Guardar_SubeAlBucketConApikeySinBearerYDevuelveLaClave()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.OK));
        var bytes = Encoding.UTF8.GetBytes("contenido de prueba");
        await using var contenido = new MemoryStream(bytes);

        var clave = await Crear(http).GuardarAsync(contenido, Usuario, ".pdf", CancellationToken.None);

        Assert.Matches("^11111111111111111111111111111111/[0-9a-f]{32}\\.pdf$", clave);
        var peticion = Assert.Single(http.Peticiones);
        Assert.Equal(HttpMethod.Post, peticion.Metodo);
        Assert.Equal($"{UrlProyecto}/storage/v1/object/documentos/{clave}", peticion.Url);
        Assert.Equal(Clave, peticion.Apikey);
        Assert.Null(peticion.Autorizacion);
        Assert.Equal("false", peticion.Upsert);
        Assert.Equal(bytes, peticion.Cuerpo);
        Assert.True(contenido.CanRead, "El flujo del llamador no debe cerrarse.");
    }

    [Fact]
    public async Task Guardar_ConRespuestaDeError_Lanza()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.Unauthorized));
        await using var contenido = new MemoryStream([1, 2, 3]);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Crear(http).GuardarAsync(contenido, Usuario, ".png", CancellationToken.None));

        Assert.Contains("401", error.Message);
        Assert.DoesNotContain(Clave, error.Message);
    }

    [Fact]
    public async Task Abrir_Existente_DevuelveElContenidoDesdeLaRutaAutenticada()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent([7, 8, 9]) });

        await using var flujo = await Crear(http).AbrirAsync($"{Usuario:N}/abc.png", CancellationToken.None);

        Assert.NotNull(flujo);
        using var copia = new MemoryStream();
        await flujo.CopyToAsync(copia);
        Assert.Equal([7, 8, 9], copia.ToArray());
        Assert.Equal($"{UrlProyecto}/storage/v1/object/authenticated/documentos/{Usuario:N}/abc.png", Assert.Single(http.Peticiones).Url);
    }

    // Cuerpos copiados de respuestas reales de Supabase Storage (2026-12-16), ambas con HTTP 400.
    private const string ObjetoInexistente = "{\"statusCode\":\"404\",\"error\":\"not_found\",\"message\":\"Object not found\",\"code\":\"NoSuchKey\"}";
    private const string BucketInexistente = "{\"statusCode\":\"404\",\"error\":\"Bucket not found\",\"message\":\"Bucket not found\",\"code\":\"NoSuchBucket\"}";

    [Fact]
    public async Task Abrir_ObjetoInexistente_DevuelveNull()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.BadRequest) { Content = new StringContent(ObjetoInexistente) });

        var flujo = await Crear(http).AbrirAsync($"{Usuario:N}/no-existe.pdf", CancellationToken.None);

        Assert.Null(flujo);
    }

    [Theory]
    [InlineData(BucketInexistente)]
    [InlineData("{\"error\":\"invalid_jwt\"}")]
    [InlineData("")]
    [InlineData("no es json")]
    public async Task Abrir_BucketInexistenteUOtroError_Lanza(string cuerpo)
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.BadRequest) { Content = new StringContent(cuerpo) });

        await Assert.ThrowsAsync<InvalidOperationException>(() => Crear(http).AbrirAsync($"{Usuario:N}/a.pdf", CancellationToken.None));
    }

    [Fact]
    public async Task Eliminar_ConBucketInexistente_Lanza()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.BadRequest) { Content = new StringContent(BucketInexistente) });

        await Assert.ThrowsAsync<InvalidOperationException>(() => Crear(http).EliminarAsync($"{Usuario:N}/a.pdf", CancellationToken.None));
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, "")]
    [InlineData(HttpStatusCode.BadRequest, ObjetoInexistente)]
    public async Task Eliminar_ExistenteOYaBorrado_NoLanza(HttpStatusCode estado, string cuerpo)
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(estado) { Content = new StringContent(cuerpo) });

        await Crear(http).EliminarAsync($"{Usuario:N}/a.pdf", CancellationToken.None);

        var peticion = Assert.Single(http.Peticiones);
        Assert.Equal(HttpMethod.Delete, peticion.Metodo);
        Assert.Equal($"{UrlProyecto}/storage/v1/object/documentos/{Usuario:N}/a.pdf", peticion.Url);
    }

    [Fact]
    public async Task Eliminar_ConErrorDelServidor_Lanza()
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.InternalServerError));

        await Assert.ThrowsAsync<InvalidOperationException>(() => Crear(http).EliminarAsync($"{Usuario:N}/a.pdf", CancellationToken.None));
    }

    [Theory]
    [InlineData("../otro-bucket/a.pdf")]
    [InlineData("usuario/../../a.pdf")]
    [InlineData("usuario//a.pdf")]
    public async Task ClaveConSegmentosNoValidos_SeRechazaSinLlamarASupabase(string clave)
    {
        var http = new HttpStorageFalso(_ => new HttpResponseMessage(HttpStatusCode.OK));

        await Assert.ThrowsAsync<InvalidOperationException>(() => Crear(http).AbrirAsync(clave, CancellationToken.None));

        Assert.Empty(http.Peticiones);
    }

    [Theory]
    [InlineData("Local", "", "", "", true)]
    [InlineData("local", "", "", "", true)]
    [InlineData("Supabase", UrlProyecto, "documentos", Clave, true)]
    [InlineData("Supabase", "http://proyecto.supabase.co", "documentos", Clave, false)]
    [InlineData("Supabase", UrlProyecto, "", Clave, false)]
    [InlineData("Supabase", UrlProyecto, "documentos", "", false)]
    [InlineData("S3", UrlProyecto, "documentos", Clave, false)]
    public void Opciones_SeValidanAlArrancar(string proveedor, string url, string bucket, string clave, bool esperado)
    {
        var opciones = new AlmacenamientoOptions
        {
            Proveedor = proveedor,
            Supabase = new SupabaseStorageOptions { Url = url, Bucket = bucket, ClaveSecreta = clave }
        };

        Assert.Equal(esperado, AlmacenamientoOptions.EsValida(opciones));
    }

    private static SupabaseFileStorageService Crear(HttpStorageFalso handler) =>
        new(new HttpClient(handler), Options.Create(new AlmacenamientoOptions
        {
            Proveedor = AlmacenamientoOptions.ProveedorSupabase,
            Supabase = new SupabaseStorageOptions { Url = UrlProyecto + "/", Bucket = "documentos", ClaveSecreta = Clave }
        }));

    private sealed class HttpStorageFalso(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        public List<(HttpMethod Metodo, string Url, string? Apikey, string? Autorizacion, string? Upsert, byte[]? Cuerpo)> Peticiones { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            static string? Cabecera(HttpRequestMessage r, string nombre) =>
                r.Headers.TryGetValues(nombre, out var valores) ? string.Join(",", valores) : null;

            var cuerpo = request.Content is null ? null : await request.Content.ReadAsByteArrayAsync(cancellationToken);
            Peticiones.Add((request.Method, request.RequestUri!.ToString(), Cabecera(request, "apikey"),
                request.Headers.Authorization?.ToString(), Cabecera(request, "x-upsert"), cuerpo));
            return responder(request);
        }
    }
}
