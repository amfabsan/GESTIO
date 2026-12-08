# Sistema de Notificaciones - PB-28

## Implementación completada

### Backend (C# / .NET)

✅ **Entidades y Enum**
- `Notificacion.cs` - Entidad principal con propiedades: Id, UsuarioId, Tipo, Mensaje, EntidadId, EntidadSecundariaId, FechaCreacion, Leida, FechaLectura
- `TipoNotificacion.cs` - Enum con 6 tipos: DOCUMENTO_PENDIENTE_VALIDACION, ANOMALIA_DETECTADA, MENSAJE_NUEVO, RECORDATORIO_OBLIGACION, DOCUMENTO_VALIDADO, ACLARACION_SOLICITADA

✅ **Configuración EF Core**
- DbSet<Notificacion> agregado en ApplicationDbContext
- Configuración de relación Usuario-Notificación con DeleteBehavior.Cascade
- Índices en UsuarioId, Leida y FechaCreacion
- Migración: 20261201120000_AgregarNotificaciones.cs

✅ **Servicios**
- `NotificacionesService.cs` - CRUD y operaciones básicas (crear, marcar leída, consultar)
- `EventosNotificacionesService.cs` - Orquestación de eventos (documentos, anomalías, mensajes, recordatorios)
- `ValidadorAccesoNotificacionesService.cs` - Validación de permisos al abrir notificaciones
- `RecordatoriosObligacionesBackgroundService.cs` - Servicio de background que genera recordatorios diariamente

✅ **Controlador API**
- `NotificacionesController.cs`
  - GET /api/notificaciones - Obtener notificaciones recientes
  - GET /api/notificaciones/no-leidas/cantidad - Contador de no leídas
  - PUT /api/notificaciones/{id}/leer - Marcar una como leída
  - PUT /api/notificaciones/leer-todas - Marcar todas como leídas

✅ **Registros en DI**
- Agregados en Program.cs con comentario PB-28
- Incluye background service para recordatorios diarios

### Frontend (React / TypeScript)

✅ **Hook personalizado**
- `useNotificaciones.ts` - Hook que maneja:
  - Obtención de notificaciones cada 30 segundos
  - Contador de no leídas
  - Marcar como leída/todas como leídas
  - Estados de carga y error

✅ **Componentes**
- `BandejNotificaciones.tsx` - Panel dropdown de notificaciones en la barra lateral
  - Icono de campana con contador
  - Lista de notificaciones con tipos codificados por color
  - Navegación automática a la entidad relacionada

✅ **Página completa**
- `NotificacionesPage.tsx` - Página dedicada con:
  - Filtrado (Todas / Sin leer)
  - Acción de marcar todas como leídas
  - Interfaz limpia y accesible

✅ **Integración en rutas**
- Nueva ruta `/notificaciones` en AppRoutes.tsx
- Enlace en menú lateral (ENLACES_AUTONOMO y ENLACES_GESTOR)
- Componente BandejNotificaciones en header móvil

✅ **UI/UX**
- Icono de campana con badge de contador
- Tipos de notificaciones con colores distintivos
- Fecha relativa "hace 2 minutos"
- Indicador visual de no leída (punto azul)

## Siguientes pasos para completar la HU

### Backend
1. **Integración en eventos existentes**
   - Invocar `EventosNotificacionesService.NotificarDocumentoListoParaValidarAsync()` cuando un documento pase a estado LISTO_PARA_VALIDAR
   - Invocar `EventosNotificacionesService.NotificarAnomaliaAsync()` cuando se detecte una anomalía
   - Invocar `EventosNotificacionesService.NotificarMensajeDocumentoAsync()` cuando hay nuevo mensaje en conversación
   - El background service ejecuta recordatorios automáticamente

2. **Preferencias de usuario** (opcional, mejora)
   - Agregar field `PreferenciasNotificaciones` a Usuario (plazo de antelación por defecto)
   - Permitir que cada usuario configure su plazo de aviso

3. **Deduplicación robusta**
   - Mejorar lógica con clave única (obligacion + usuario + plazo) para evitar duplicados incluso con concurrencia
   - Considerar usar índice único compuesto en BD

### Frontend
1. **Navegación mejorada**
   - Cuando se abre una notificación de DOCUMENTO_PENDIENTE_VALIDACION desde gestor, validar acceso antes de navegar
   - Manejar caso donde vinculación se perdió (mostrar error)

2. **Autorefresh de contador**
   - Implementar WebSocket o SignalR para actualización en tiempo real (opcional)
   - Actualmente hace polling cada 30 segundos

3. **Integración en otras páginas**
   - Mostrar contador en Inicio o Dashboard
   - Notificación de navegador (opcional)

### Pruebas
1. Crear tests de aceptación según criterios de la HU
2. Validar deduplicación de recordatorios
3. Probar acceso denegado tras perder vinculación
4. Verificar contador se actualiza al marcar como leída

## Configuración requerida

```env
# .env o appsettings.json
VITE_API_URL=http://localhost:5000/api
```

## Notas técnicas

- El timeProvider es inyectado para pruebas deterministas
- Las notificaciones no se eliminan nunca (soft delete por estado leída)
- El acceso se valida en tiempo de lectura, no de creación
- Background service escala a múltiples replicas con lógica de deduplicación
