import type { ComponentType } from 'react'
import { AlertTriangle, Bell, CalendarClock, CircleCheck, FileClock, HelpCircle, MessageCircle } from 'lucide-react'

// Presentación de cada tipo de notificación con los tokens del rediseño (index.css): texto, icono y color de la insignia.
// Compartido por la página /notificaciones y el desplegable de la campana para que ambos se vean igual.
export type TipoNotificacionVista = { texto: string; icono: ComponentType<{ className?: string }>; color: string }

const TIPOS: Record<string, TipoNotificacionVista> = {
    DOCUMENTO_PENDIENTE_VALIDACION: { texto: 'Documento pendiente', icono: FileClock, color: 'bg-aviso-fondo text-aviso' },
    ANOMALIA_DETECTADA: { texto: 'Anomalía detectada', icono: AlertTriangle, color: 'bg-error-fondo text-error' },
    MENSAJE_NUEVO: { texto: 'Mensaje nuevo', icono: MessageCircle, color: 'bg-info-fondo text-info' },
    RECORDATORIO_OBLIGACION: { texto: 'Recordatorio', icono: CalendarClock, color: 'bg-acento-suave text-acento' },
    DOCUMENTO_VALIDADO: { texto: 'Documento validado', icono: CircleCheck, color: 'bg-ok-fondo text-ok' },
    ACLARACION_SOLICITADA: { texto: 'Aclaración solicitada', icono: HelpCircle, color: 'bg-aviso-fondo text-aviso' },
}

export function vistaTipo(tipo: string): TipoNotificacionVista {
    return TIPOS[tipo] ?? { texto: tipo, icono: Bell, color: 'bg-fondo text-texto-suave' }
}

const MINUTO_MS = 60_000

export function formatearFechaRelativa(fecha: string): string {
    const fechaNotif = new Date(fecha)
    const diffMins = Math.floor((Date.now() - fechaNotif.getTime()) / MINUTO_MS)
    const diffHoras = Math.floor(diffMins / 60)
    const diffDias = Math.floor(diffHoras / 24)

    if (diffMins < 1) return 'hace menos de 1 minuto'
    if (diffMins < 60) return `hace ${diffMins} minuto${diffMins > 1 ? 's' : ''}`
    if (diffHoras < 24) return `hace ${diffHoras} hora${diffHoras > 1 ? 's' : ''}`
    if (diffDias < 7) return `hace ${diffDias} día${diffDias > 1 ? 's' : ''}`
    return fechaNotif.toLocaleDateString('es-ES')
}
