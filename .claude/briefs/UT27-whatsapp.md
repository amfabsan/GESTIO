# Brief UT27 · Recepción de documentos por WhatsApp

Rama: `UT27-RecepciónPorWhatsApp` · Dependencias: PB-02, PB-04, PB-05, PB-06, PB-08, PB-10.

## 1. Solución (acordada con el desarrollador, 2026-11-25)

Propuesta de Claude que el desarrollador acepta, con una condición suya: **la demo tiene que funcionar con un móvil real**.

- Proveedor: **WhatsApp Cloud API de Meta**, llamada por HTTP con `HttpClient` (sin dependencias nuevas), usando el número
  de prueba gratuito de Meta. Coste: 0 € (los mensajes entrantes y las respuestas dentro de la ventana de 24 h no se cobran).
- Webhook `GET` (reto de verificación de Meta) y `POST` (mensajes) con comprobación de la firma `X-Hub-Signature-256`.
- Descarga del archivo en dos pasos (`GET /{media-id}` → URL → descarga con token) y alta por el mismo flujo de PB-05
  con origen `WHATSAPP` y referencia al id del mensaje.
- Verificación del número: la web muestra un código y el autónomo lo envía desde su móvil al número de GESTIO (mensaje entrante, gratis).
- Proveedor simulado detrás de la misma interfaz, solo para las pruebas automáticas.
- Configuración del desarrollador (no la hace Claude): app de Meta, móvil añadido como destinatario, secretos en
  `dotnet user-secrets` y túnel HTTPS (cloudflared o ngrok) para el webhook. Los secretos no se escriben en el chat.

## 2. Destinatarios

El autónomo y, en la demo, el profesor/tribunal. Nadie más.

## 3. Alcance

- **Dentro**: los mensajes sin adjunto (texto, audio, ubicación…) reciben una respuesta genérica comprensible y no crean nada.
- **Fuera** (al desarrollador le es indiferente; decide Claude y lo deja anotado):
  - Desvincular o cambiar el número.
  - Cola asíncrona con reintentos: el webhook procesa en la misma petición.
  - Plantillas de pago fuera de la ventana de 24 h.
  - Paso a un número de producción de WhatsApp.

## 4. «Terminado», de forma observable

Cada PA tiene al menos una prueba backend; `node .claude/scripts/run-checks.js` pasa con **0 omitidas**; demo con móvil real.

| PA | Evidencia |
|---|---|
| 3600 Recepción de la foto de un ticket en el expediente | Prueba: JPG válido desde número verificado → documento suyo con origen `WHATSAPP` y una confirmación. Demo con el móvil |
| 3601 PDF por WhatsApp con el mismo flujo que la web | Prueba: el PDF pasa por los mismos estados que una subida web. Demo con el móvil |
| 3602 Formato no admitido o tamaño excesivo | Prueba: no se crea documento y la respuesta da un motivo comprensible |
| 3603 Entregas repetidas del proveedor | Prueba: el mismo evento dos veces → un documento y una confirmación |
| 3604 Sin confirmación si falla el almacenamiento | Prueba: con el almacenamiento fallando, no se envía confirmación de recepción correcta |
| 3605 Vinculación y verificación del número | Prueba: solo un número verificado y único origina documentos. Captura de la pantalla de vinculación |
| 3606 Número no vinculado | Prueba: ningún expediente recibe el archivo y la respuesta no revela cuentas |
| 3607 Acceso del gestor según la vinculación | Prueba: el gestor con vinculación ACTIVA lo ve; sin ella, no |

## 5. Plan

Ver `.claude/briefs/UT27-plan.md`.
