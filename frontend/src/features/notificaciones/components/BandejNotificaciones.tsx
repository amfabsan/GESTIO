import { Bell, Check, Loader } from 'lucide-react'
import { useRef, useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/useAuth'
import { useNotificaciones, type Notificacion } from '../hooks/useNotificaciones'
import { formatearFechaRelativa, vistaTipo } from '../tiposNotificacion'

interface BandejNotificacionesProps {
    usuarioId?: string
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

    const irANotificacion = (notificacion: Notificacion) => {
        const rutaDocumento = esGestor ? '/gestor/bandeja-validacion' : '/autonomo/buzon'
        // Según el tipo, navegar a la entidad correspondiente
        switch (notificacion.tipo) {
            case 'DOCUMENTO_PENDIENTE_VALIDACION':
            case 'ANOMALIA_DETECTADA':
            case 'MENSAJE_NUEVO':
                if (notificacion.entidadId) navigate(`${rutaDocumento}?documento=${notificacion.entidadId}`)
                break
            case 'RECORDATORIO_OBLIGACION':
                if (notificacion.entidadId) {
                    navigate(esGestor && notificacion.entidadSecundariaId
                        ? `/gestor/clientes/${notificacion.entidadSecundariaId}/calendario`
                        : '/autonomo/calendario', { state: { obligacionId: notificacion.entidadId } })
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

    const abrirNotificacion = async (notificacion: Notificacion) => {
        if (!notificacion.leida) await marcarComoLeida(notificacion.id)
        irANotificacion(notificacion)
    }

    const marcar = async (id: string) => {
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
                aria-expanded={abierta}
                onClick={() => setAbierta(!abierta)}
                className="relative grid size-10 place-items-center rounded-control transition-colors hover:bg-white/10"
            >
                <Bell className="size-5 text-white" aria-hidden />
                {noLeidasCount > 0 && (
                    <span className="absolute right-1 top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-pastilla bg-acento px-1 text-[10px] font-bold text-white ring-2 ring-tinta">
                        {noLeidasCount > 9 ? '9+' : noLeidasCount}
                    </span>
                )}
            </button>

            {/* Panel de notificaciones */}
            {abierta && (
                <div
                    ref={refPanelNotificaciones}
                    className="fixed inset-x-3 top-16 z-50 flex max-h-[min(28rem,calc(100dvh-5rem))] flex-col sm:left-auto sm:w-96 overflow-hidden rounded-[18px] border border-borde bg-tarjeta text-tinta shadow-tarjeta"
                >
                    {/* Encabezado */}
                    <div className="flex items-center justify-between gap-2 border-b border-borde px-4 py-3">
                        <h2 className="text-base font-bold">Notificaciones</h2>
                        {noLeidasCount > 0 && (
                            <button
                                type="button"
                                onClick={() => void marcarTodasComoLeidas()}
                                className="rounded-pastilla px-2.5 py-1 text-xs font-semibold text-acento transition-colors hover:bg-acento-suave"
                            >
                                Marcar todas como leídas
                            </button>
                        )}
                    </div>

                    {/* Lista de notificaciones */}
                    <div className="flex-1 overflow-y-auto p-1.5">
                        {cargando && notificaciones.length === 0 && (
                            <div className="flex items-center justify-center gap-2 py-8 text-sm text-texto-suave">
                                <Loader className="size-5 animate-spin text-acento" aria-hidden />
                                Cargando…
                            </div>
                        )}

                        {!cargando && notificaciones.length === 0 && (
                            <div className="flex flex-col items-center gap-2 py-8 text-sm text-texto-suave">
                                <Bell className="size-6 opacity-50" aria-hidden />
                                No hay notificaciones
                            </div>
                        )}

                        <ul>
                            {notificaciones.map((notificacion) => {
                                const { texto, icono: Icono, color } = vistaTipo(notificacion.tipo)
                                return (
                                    <li key={notificacion.id} className={`flex items-start gap-1 rounded-[12px] ${notificacion.leida ? '' : 'bg-acento-suave/40'}`}>
                                        <button
                                            type="button"
                                            onClick={() => void abrirNotificacion(notificacion)}
                                            className="flex min-w-0 flex-1 items-start gap-3 rounded-[12px] p-2.5 text-left transition-colors hover:bg-fondo"
                                        >
                                            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${color}`} aria-hidden="true">
                                                <Icono className="size-4" />
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className={`block text-xs ${notificacion.leida ? 'font-medium text-texto-gris' : 'font-bold text-tinta'}`}>
                                                    {texto} <span className="font-normal text-texto-tenue">· {formatearFechaRelativa(notificacion.fechaCreacion)}</span>
                                                </span>
                                                <span className={`mt-0.5 block text-sm leading-snug ${notificacion.leida ? 'text-texto-suave' : 'text-tinta'}`}>
                                                    {notificacion.mensaje}
                                                </span>
                                            </span>
                                        </button>
                                        {!notificacion.leida && (
                                            <button
                                                type="button"
                                                onClick={() => void marcar(notificacion.id)}
                                                className="m-1.5 grid size-8 shrink-0 place-items-center rounded-full text-acento transition-colors hover:bg-acento-suave"
                                                aria-label="Marcar como leída"
                                            >
                                                <Check className="size-4" aria-hidden />
                                            </button>
                                        )}
                                    </li>
                                )
                            })}
                        </ul>
                    </div>

                    <Link
                        to="/notificaciones"
                        onClick={() => setAbierta(false)}
                        className="border-t border-borde px-4 py-3 text-center text-sm font-semibold text-tinta transition-colors hover:bg-fondo"
                    >
                        Ver todas las notificaciones
                    </Link>
                </div>
            )}
        </div>
    )
}
