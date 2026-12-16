namespace Gestio.Api.Common;

// Despliegue: dónde se guardan los originales de los documentos (sección «Almacenamiento»).
// «Local» guarda en disco (desarrollo); «Supabase» usa la API REST de Supabase Storage, para servidores con disco efímero.
// La clave secreta va en variables de entorno (Almacenamiento__Supabase__ClaveSecreta), nunca en appsettings.json.
public sealed class AlmacenamientoOptions
{
    public const string Seccion = "Almacenamiento";
    public const string ProveedorLocal = "Local";
    public const string ProveedorSupabase = "Supabase";

    public string Proveedor { get; set; } = ProveedorLocal;

    public SupabaseStorageOptions Supabase { get; set; } = new();

    public bool UsaSupabase => string.Equals(Proveedor, ProveedorSupabase, StringComparison.OrdinalIgnoreCase);

    // Se comprueba al arrancar: un proveedor desconocido o Supabase sin URL https, bucket o clave no deja iniciar la API.
    public static bool EsValida(AlmacenamientoOptions o) =>
        string.Equals(o.Proveedor, ProveedorLocal, StringComparison.OrdinalIgnoreCase) ||
        (o.UsaSupabase &&
         Uri.TryCreate(o.Supabase.Url, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps &&
         !string.IsNullOrWhiteSpace(o.Supabase.Bucket) &&
         !string.IsNullOrWhiteSpace(o.Supabase.ClaveSecreta));
}

public sealed class SupabaseStorageOptions
{
    // URL del proyecto, p. ej. https://<ref>.supabase.co
    public string Url { get; set; } = "";

    // Bucket privado creado en el panel de Supabase.
    public string Bucket { get; set; } = "documentos";

    // Clave secreta nueva (sb_secret_…). Se envía solo en la cabecera apikey: no es un JWT y Supabase la rechaza como Bearer.
    public string ClaveSecreta { get; set; } = "";
}
