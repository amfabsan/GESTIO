# Despliegue de GESTIO: Supabase + Azure App Service

Arquitectura de la demo:

| Pieza | Dónde | Imagen / recurso |
|---|---|---|
| Base de datos | Supabase (`mfqkglomhhzqifzxdccz`, eu-central-1) | PostgreSQL vía Session pooler |
| Originales de documentos | Supabase Storage | bucket privado `documentos` (10 MB por archivo) |
| Backend (API + OCR) | Azure App Service, plan Linux **B1** | `docker/Dockerfile.backend` |
| Frontend (React + nginx) | Azure App Service, **mismo plan B1** | `docker/Dockerfile.frontend` |

El navegador solo habla con el frontend. nginx reenvía `/api` al backend, así que es el mismo origen y no hace falta CORS.

> La app no tiene autenticación real (cabecera `X-Usuario-Id`). Es una demo con datos inventados; no subir datos personales reales.

## 0. Ya hecho (2026-12-16)

- Las 27 migraciones de EF Core están aplicadas en Supabase y los datos de demo cargados (Ramón, Pedro, Lucía, Javier).
- El bucket privado `documentos` está creado.
- Los secretos locales están en `backend/.env.supabase`, ignorado por git y por Docker.

## 1. Construir y subir las imágenes a Docker Hub

Las imágenes no contienen secretos: `.dockerignore` excluye `**/.env*` y los secretos van en la configuración de Azure. Por eso los repositorios de Docker Hub pueden ser públicos. El plan gratuito solo permite un repositorio privado.

Desde la raíz del repo, con `<usuario>` como tu usuario de Docker Hub y `<tag>` como, por ejemplo, el commit corto (`git rev-parse --short HEAD`):

```powershell
docker login
docker build -f docker/Dockerfile.backend -t <usuario>/gestio-backend:<tag> .
docker build -f docker/Dockerfile.frontend --build-arg VITE_GOOGLE_MAPS_API_KEY=<clave-maps> -t <usuario>/gestio-frontend:<tag> .
docker push <usuario>/gestio-backend:<tag>
docker push <usuario>/gestio-frontend:<tag>
```

La clave de Google Maps acaba dentro del JavaScript público. Restríngela en Google Cloud a la URL del frontend (`https://<frontend>.azurewebsites.net/*`).

## 2. Plan de App Service (portal de Azure, suscripción Azure for Students)

1. Crea un grupo de recursos, por ejemplo `gestio-rg`, en la región **West Europe**.
2. Crea un **App Service plan** de **Linux**, nivel **B1** (1,75 GB de RAM).

En el plan F1 gratuito no cabe el OCR (se midió un pico de unos 900 MB con el OCR latino). Además, ese plan no tiene «Always On».

## 3. Web App del backend

Crea una Web App en el plan anterior:

- **Publicar:** Contenedor. **Sistema operativo:** Linux.
- **Imagen:** Docker Hub, `<usuario>/gestio-backend:<tag>`.
- **Configuración → General:** **Always On = activado**. Sin él, la app se duerme y los recordatorios en segundo plano no se ejecutan.

En **Configuración → Variables de entorno**, añade estas variables (los valores secretos, sin comillas):

| Nombre | Valor |
|---|---|
| `WEBSITES_PORT` | `8080` |
| `ConnectionStrings__DefaultConnection` | `Host=aws-0-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.mfqkglomhhzqifzxdccz;Password=<contraseña de la BD>;SSL Mode=Require` |
| `Almacenamiento__Proveedor` | `Supabase` |
| `Almacenamiento__Supabase__Url` | `https://mfqkglomhhzqifzxdccz.supabase.co` |
| `Almacenamiento__Supabase__Bucket` | `documentos` |
| `Almacenamiento__Supabase__ClaveSecreta` | la clave `sb_secret_…` (no la `service_role` antigua) |
| `Verifactu__UrlPublicaBase` | `https://<frontend>.azurewebsites.net` (la URL del **frontend**) |

Sobre estas variables:

- `ASPNETCORE_ENVIRONMENT` no hace falta: sin ella la API arranca en **Production**, que no aplica migraciones ni carga datos de demo.
- Si falta `Verifactu__UrlPublicaBase`, la API arranca igual, pero los QR apuntarían a `http://localhost:5173`. Si se cambia después, los QR ya emitidos dejan de funcionar.
- Si `Almacenamiento` está incompleto, la API **no arranca**. El motivo aparece en el log.
- El canal de WhatsApp queda desactivado (`Whatsapp:Habilitado = false`).

## 4. Web App del frontend

Crea otra Web App en el **mismo plan**, sin coste extra:

- **Imagen:** Docker Hub, `<usuario>/gestio-frontend:<tag>`.
- **Variables de entorno:**

| Nombre | Valor |
|---|---|
| `WEBSITES_PORT` | `80` |
| `BACKEND_URL` | `https://<backend>.azurewebsites.net` (sin barra final) |

## 5. Comprobación de punta a punta

1. Abre `https://<frontend>.azurewebsites.net` y elige el perfil de Ramón.
2. Sube una factura de `demo-facturas/`. Debe quedar en «pendiente de validación», y el archivo debe aparecer en Supabase, en Storage → `documentos`.
3. Emite una factura y abre su QR desde el móvil. `/f/<código>` debe cargar la página pública.
4. Si algo falla, mira **Supervisión → Secuencia de registro** de cada Web App.

## 6. Actualizar a una versión nueva

1. Repite el paso 1 con un `<tag>` nuevo.
2. Cambia el tag en **Centro de implementación** de cada Web App.
3. Si el cambio trae **migraciones nuevas**, aplícalas **antes** de cambiar la imagen del backend. Desde Git Bash, en `backend/`:

```bash
set -a; . ./.env.supabase; set +a
cd src/Gestio.Api
dotnet ef migrations list --connection "Host=aws-0-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.mfqkglomhhzqifzxdccz;Password='$SUPABASE_DB_PASSWORD';SSL Mode=Require"
dotnet ef database update --connection "Host=aws-0-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.mfqkglomhhzqifzxdccz;Password='$SUPABASE_DB_PASSWORD';SSL Mode=Require"
```

El primer comando solo muestra qué migraciones faltan (`Pending`). El segundo las aplica.

## 7. Coste y límites

- **B1:** el crédito de Azure for Students paga el plan mientras dure. El precio exacto está en el portal (Cost Management). **Detener** una Web App **no** detiene el cobro del plan. Para dejar de gastar, borra el plan o baja a F1.
- **Supabase Free:** pausa el proyecto tras 7 días sin actividad. Se reactiva desde el panel. Tiene 500 MB de base de datos y 1 GB de Storage.
- **Mantenimiento:** Supabase o Azure pueden reiniciar las apps. Los archivos están en Supabase, así que no se pierden.
