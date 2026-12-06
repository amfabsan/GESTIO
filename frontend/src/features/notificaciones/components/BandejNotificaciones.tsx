import { Bell, Check, CheckCheck, Loader } from 'lucide-react'
import { useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/useAuth'
import { useNotificaciones } from '../hooks/useNotificaciones'

interface BandejNotificacionesProps {
    usuarioId?: string
}

const mapeoTipos: Record<string, { label: string; color: string }> = {
    DOCUMENTO_PENDIENTE_VALIDACION: { label: 'Documento pendiente', color: 'bg-orange-100 text-orange-800' },
    ANOMALIA_DETECTADA: { label: 'Anomalía detectada', color: 'bg-red-100 text-red-800' },
    MENSAJE_NUEVO: { label: 'Mensaje nuevo', color: 'bg-blue-100 text-blue-800' },
    RECORDATORIO_OBLIGACION: { label: 'Recordatorio', color: 'bg-purple-100 text-purple-800' },
    DOCUMENTO_VALIDADO: { label: 'Documento validado', color: 'bg-green-100 text-green-800' },
    ACLARACION_SOLICITADA: { label: 'Aclaración solicitada', color: 'bg-yellow-100 text-yellow-800' },
}

function formatearFechaRelativa(fecha: string): string {
    const ahora = new Date()
    const fechaNotif = new Date(fecha)
    const diffMs = ahora.getTime() - fechaNotif.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHoras = Math.floor(diffMins / 60)
    const diffDias = Math.floor(diffHoras / 24)

    if (diffMins < 1) return 'hace menos de 1 minuto'
    if (diffMins < 60) return `hace ${diffMins} minuto${diffMins > 1 ? 's' : ''}`
    if (diffHoras < 24) return `hace ${diffHoras} hora${diffHoras > 1 ? 's' : ''}`
    if (diffDias < 7) return `hace ${diffDias} día${diffDias > 1 ? 's' : ''}`
    return fechaNotif.toLocaleDateString('es-ES')
}

export function BandejNotificaciones({ usuarioId }: BandejNotificacionesProps) {
    const navigate = useNavigate()
    const { esGestor } = useAuth()
    const { notificaciones, noLeidasCount, cargando, marcarComoLeida, marcarTodasComoLeidas } =
        useNotificaciones(usuarioId)
    const [abierta, setAbierta] = useState(false)
    const refPanelNotificaciones = useRef<HTMLDivElement>(null)
    const refBotonNotificaciones = useRef<HTMLButtonElement>(null)

    // Cerrar panel al hacer clic fuera
    useEffect(() => {
        if (!abierta) return

        const cerrar = (evento: MouseEvent) => {
            const target = evento.target as Node
            if (
                !refPanelNotificaciones.current?.contains(target) &&
                !refBotonNotificaciones.current?.contains(target)
            ) {
                setAbierta(false)
            }
        }

        document.addEventListener('mousedown', cerrar)
        return () => document.removeEventListener('mousedown', cerrar)
    }, [abierta])

    const irANotificacion = (notificacion: typeof notificaciones[0]) => {
        const rutaDocumento = esGestor ? '/gestor/bandeja-validacion' : '/autonomo/buzon'
        // Según el tipo, navegar a la entidad correspondiente
        switch (notificacion.tipo) {
            case 'DOCUMENTO_PENDIENTE_VALIDACION':
            case 'ANOMALIA_DETECTADA':
                // Ir a buzón/documento
                if (notificacion.entidadId) navigate(`${rutaDocumento}?documento=${notificacion.entidadId}`)
                break
            case 'MENSAJE_NUEVO':
                if (notificacion.entidadId) navigate(`/mensajes/${notificacion.entidadId}`)
                break
            case 'RECORDATORIO_OBLIGACION':
                if (notificacion.entidadId) {
                    navigate(esGestor && notificacion.entidadSecundariaId
                        ? `/gestor/clientes/${notificacion.entidadSecundariaId}/calendario`
                        : '/autonomo/calendario', { state: { obligacionId: notificacion.entidadId, ejercicio: notificacion.ejercicio } })
                }
                break
            case 'DOCUMENTO_VALIDADO':
                if (notificacion.entidadId) navigate(`/autonomo/buzon?documento=${notificacion.entidadId}`)
                break
            default:
                break
        }
        setAbierta(false)
    }

    const abrirNotificacion = async (notificacion: typeof notificaciones[0]) => {
        if (!notificacion.leida) {
            try {
                await marcarComoLeida(notificacion.id)
            } catch (error) {
                console.error('Error al marcar notificación:', error)
            }
        }
        irANotificacion(notificacion)
    }

    const marcar = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation()
        try {
            await marcarComoLeida(id)
        } catch (err) {
            console.error('Error al marcar notificación:', err)
        }
    }

    return (
        <div className="relative">
            {/* Botón de notificaciones */}
            <button
                ref={refBotonNotificaciones}
                type="button"
                aria-label={`${noLeidasCount} notificaciones sin leer`}
                onClick={() => setAbierta(!abierta)}
                className="relative rounded-control p-2 hover:bg-white/10 transition-colors"
            >
                <Bell className="size-5 text-white" aria-hidden />
                {noLeidasCount > 0 && (
                    <span className="absolute top-1 right-1 inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                        {noLeidasCount > 9 ? '9+' : noLeidasCount}
                    </span>
                )}
            </button>

            {/* Panel de notificaciones */}
            {abierta && (
                <div
                    ref={refPanelNotificaciones}
                    className="absolute top-12 right-0 w-96 max-w-[calc(100vw-2rem)] bg-white rounded-lg shadow-xl z-50 flex flex-col max-h-96"
                >
                    {/* Encabezado */}
                    <div className="flex items-center justify-between gap-2 border-b p-4">
                        <h2 className="font-semibold text-gray-900">Notificaciones</h2>
                        {noLeidasCount > 0 && (
                            <button
                                type="button"
                                onClick={() => void marcarTodasComoLeidas()}
                                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                            >
                                Marcar todas como leídas
                            </button>
                        )}
                    </div>

                    {/* Lista de notificaciones */}
                    <div className="overflow-y-auto flex-1">
                        {cargando && (
                            <div className="flex items-center justify-center py-8 text-gray-500">
                                <Loader className="animate-spin size-5" aria-hidden />
                                <span className="ml-2">Cargando...</span>
                            </div>
                        )}

                        {!cargando && notificaciones.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-8 text-gray-500">
                                <Bell className="size-8 mb-2 opacity-50" aria-hidden />
                                <p>No hay notificaciones</p>
                            </div>
                        )}

                        {!cargando &&
                            notificaciones.map((notificacion) => {
                                const tipoInfo = mapeoTipos[notificacion.tipo] || {
                                    label: notificacion.tipo,
                                    color: 'bg-gray-100 text-gray-800',
                                }

                                return (
                                    <div
                                        key={notificacion.id}
                                        onClick={() => void abrirNotificacion(notificacion)}
                                        className={`border-b p-4 cursor-pointer transition-colors ${
                                            notificacion.leida
                                                ? 'bg-white hover:bg-gray-50'
                                                : 'bg-blue-50 hover:bg-blue-100'
                                        }`}
                                    >
                                        <div className="flex gap-3">
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start gap-2">
                                                    <span
                                                        className={`inline-block px-2 py-1 rounded text-xs font-semibold shrink-0 ${tipoInfo.color}`}
                                                    >
                                                        {tipoInfo.label}
                                                    </span>
                                                    {!notificacion.leida && (
                                                        <span
                                                            className="inline-block w-2 h-2 bg-blue-600 rounded-full mt-2 shrink-0"
                                                            aria-label="No leída"
                                                        />
                                                    )}
                                                </div>
                                                <p className="mt-2 text-sm text-gray-700 leading-relaxed">
                                                    {notificacion.mensaje}
                                                </p>
                                                <p className="mt-1 text-xs text-gray-500">
                                                    {formatearFechaRelativa(notificacion.fechaCreacion)}
                                                </p>
                                            </div>

                                            {!notificacion.leida && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => void marcar(e, notificacion.id)}
                                                    className="ml-2 p-1 hover:bg-blue-200 rounded transition-colors shrink-0"
                                                    aria-label="Marcar como leída"
                                                >
                                                    <Check className="size-4 text-blue-600" aria-hidden />
                                                </button>
                                            )}

                                            {notificacion.leida && (
                                                <div className="ml-2 p-1 shrink-0">
                                                    <CheckCheck className="size-4 text-gray-400" aria-hidden />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                    </div>
                </div>
            )}
        </div>
    )
}
