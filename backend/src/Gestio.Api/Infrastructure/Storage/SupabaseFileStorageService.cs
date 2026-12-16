using System.Net;
using System.Net.Http.Headers;
using Gestio.Api.Common;
using Gestio.Api.Domain.Interfaces;
using Microsoft.Extensions.Options;

namespace Gestio.Api.Infrastructure.Storage;

// Despliegue: guarda cada original en un bucket privado de Supabase Storage mediante su API REST, con la misma clave
// {usuarioId}/{guid}{extension} que LocalFileStorageService. Sin SDK: solo HttpClient.
public sealed class SupabaseFileStorageService(HttpClient http, IOptions<AlmacenamientoOptions> options) : IFileStorageService
{
    private readonly SupabaseStorageOptions supabase = options.Value.Supabase;

    public async Task<string> GuardarAsync(Stream contenido, Guid usuarioId, string extension, CancellationToken cancellationToken)
    {
        var storageKey = $"{usuarioId:N}/{Guid.NewGuid():N}{extension}";

        // La petición no se libera a propósito: liberarla cerraría el flujo, que pertenece al llamador.
        var peticion = Peticion(HttpMethod.Post, "object/" + Ruta(storageKey));
        peticion.Content = new StreamContent(contenido);
        peticion.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        peticion.Headers.Add("x-upsert", "false");

        using var respuesta = await http.SendAsync(peticion, cancellationToken);
        if (!respuesta.IsSuccessStatusCode)
            throw new InvalidOperationException($"Supabase Storage rechazó la subida ({(int)respuesta.StatusCode}).");

        return storageKey;
    }

    public async Task<Stream?> AbrirAsync(string storageKey, CancellationToken cancellationToken)
    {
        using var peticion = Peticion(HttpMethod.Get, "object/authenticated/" + Ruta(storageKey));
        // ResponseHeadersRead: el archivo se lee en streaming y no se carga entero en memoria.
        var respuesta = await http.SendAsync(peticion, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (respuesta.IsSuccessStatusCode) return await respuesta.Content.ReadAsStreamAsync(cancellationToken);

        using (respuesta)
        {
            if (await EsNoEncontrado(respuesta, cancellationToken)) return null;
            throw new InvalidOperationException($"Supabase Storage no pudo abrir el archivo ({(int)respuesta.StatusCode}).");
        }
    }

    public async Task EliminarAsync(string storageKey, CancellationToken cancellationToken)
    {
        using var peticion = Peticion(HttpMethod.Delete, "object/" + Ruta(storageKey));
        using var respuesta = await http.SendAsync(peticion, cancellationToken);
        // Como File.Delete: borrar algo que ya no existe no es un error.
        if (respuesta.IsSuccessStatusCode || await EsNoEncontrado(respuesta, cancellationToken)) return;
        throw new InvalidOperationException($"Supabase Storage no pudo eliminar el archivo ({(int)respuesta.StatusCode}).");
    }

    private HttpRequestMessage Peticion(HttpMethod metodo, string ruta)
    {
        var peticion = new HttpRequestMessage(metodo, new Uri(supabase.Url.TrimEnd('/') + "/storage/v1/" + ruta));
        peticion.Headers.Add("apikey", supabase.ClaveSecreta);
        return peticion;
    }

    // Bucket y clave van escapados por segmento; se rechaza cualquier segmento vacío, «.» o «..».
    private string Ruta(string storageKey)
    {
        var segmentos = storageKey.Split('/');
        if (segmentos.Any(s => s.Length == 0 || s == "." || s == ".."))
            throw new InvalidOperationException("Clave de almacenamiento no válida.");

        return string.Join('/', segmentos.Prepend(supabase.Bucket).Select(Uri.EscapeDataString));
    }

    // Supabase responde 404 o, en versiones anteriores, 400 con un cuerpo «not_found».
    private static async Task<bool> EsNoEncontrado(HttpResponseMessage respuesta, CancellationToken cancellationToken)
    {
        if (respuesta.StatusCode == HttpStatusCode.NotFound) return true;
        if (respuesta.StatusCode != HttpStatusCode.BadRequest) return false;

        var cuerpo = await respuesta.Content.ReadAsStringAsync(cancellationToken);
        return cuerpo.Contains("not_found", StringComparison.OrdinalIgnoreCase)
            || cuerpo.Contains("not found", StringComparison.OrdinalIgnoreCase);
    }
}
