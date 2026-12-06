import { Check, CheckCheck, Loader } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useNotificaciones, type Notificacion } from '../features/notificaciones/hooks/useNotificaciones'

const mapeoTipos: Record<string, { label: string; color: string }> = {
    DOCUMENTO_PENDIENTE_VALIDACION: { label: 'Documento pendiente de validación', color: 'bg-orange-100 text-orange-800' },
    ANOMALIA_DETECTADA: { label: 'Anomalía detectada', color: 'bg-red-100 text-red-800' },
    MENSAJE_NUEVO: { label: 'Mensaje nuevo', color: 'bg-blue-100 text-blue-800' },
    RECORDATORIO_OBLIGACION: { label: 'Recordatorio de obligación', color: 'bg-purple-100 text-purple-800' },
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

export function NotificacionesPage() {
    const { perfilActivo, esGestor } = useAuth()
    const navigate = useNavigate()
    const { notificaciones, noLeidasCount, cargando, marcarComoLeida, marcarTodasComoLeidas, diasAntelacion, actualizarDiasAntelacion } = useNotificaciones(perfilActivo?.id)
    const [filtro, setFiltro] = useState<'todas' | 'no-leidas'>('todas')
    const [diasEditados, setDiasEditados] = useState<number | null>(null)

    const notificacionesFiltradas: Notificacion[] =
        filtro === 'no-leidas' ? notificaciones.filter((n) => !n.leida) : notificaciones

    const irANotificacion = async (notificacion: Notificacion) => {
        if (!notificacion.leida) await marcarComoLeida(notificacion.id)
        const rutaDocumento = esGestor ? '/gestor/bandeja-validacion' : '/autonomo/buzon'
        switch (notificacion.tipo) {
            case 'DOCUMENTO_PENDIENTE_VALIDACION':
            case 'ANOMALIA_DETECTADA':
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
    }

    return (
        <main className="min-h-screen bg-fondo p-6 sm:p-10">
            <div className="max-w-4xl mx-auto">
                {/* Encabezado */}
                <div className="mb-8">
                    <h1 className="text-4xl font-bold text-tinta mb-2">Notificaciones</h1>
                    <p className="text-texto-suave">
                        {noLeidasCount > 0
                            ? `Tienes ${noLeidasCount} notificación${noLeidasCount === 1 ? '' : 'es'} sin leer`
                            : 'No tienes notificaciones sin leer'}
                    </p>
                </div>

                <section className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white p-4">
                    <label htmlFor="dias-antelacion" className="font-medium text-tinta">
                        Avisarme de obligaciones con antelación
                    </label>
                    <input
                        id="dias-antelacion"
                        type="number"
                        min={1}
                        max={90}
                        value={diasEditados ?? diasAntelacion}
                        onChange={(evento) => setDiasEditados(evento.target.value === '' ? null : Number(evento.target.value))}
                        className="w-20 rounded border border-gray-300 px-2 py-1"
                    />
                    <span className="text-sm text-texto-suave">días antes</span>
                    <button
                        type="button"
                        disabled={diasEditados === null || !Number.isInteger(diasEditados) || diasEditados < 1 || diasEditados > 90 || diasEditados === diasAntelacion}
                        onClick={() => diasEditados !== null && void actualizarDiasAntelacion(diasEditados)}
                        className="rounded bg-acento px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
                    >
                        Guardar
                    </button>
                </section>

                {/* Filtros y acciones */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => setFiltro('todas')}
                            className={`px-4 py-2 rounded-control font-medium transition-colors ${
                                filtro === 'todas'
                                    ? 'bg-acento text-white'
                                    : 'bg-white text-tinta border border-gray-200 hover:border-acento'
                            }`}
                        >
                            Todas ({notificaciones.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setFiltro('no-leidas')}
                            className={`px-4 py-2 rounded-control font-medium transition-colors ${
                                filtro === 'no-leidas'
                                    ? 'bg-acento text-white'
                                    : 'bg-white text-tinta border border-gray-200 hover:border-acento'
                            }`}
                        >
                            Sin leer ({noLeidasCount})
                        </button>
                    </div>

                    {noLeidasCount > 0 && (
                        <button
                            type="button"
                            onClick={() => void marcarTodasComoLeidas()}
                            className="ml-auto px-4 py-2 rounded-control bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium transition-colors"
                        >
                            Marcar todas como leídas
                        </button>
                    )}
                </div>

                {/* Lista de notificaciones */}
                {cargando ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader className="animate-spin size-6 text-acento mr-2" aria-hidden />
                        <span className="text-texto-suave">Cargando notificaciones...</span>
                    </div>
                ) : notificacionesFiltradas.length === 0 ? (
                    <div className="bg-white rounded-lg p-12 text-center border border-gray-200">
                        <p className="text-texto-suave">
                            {filtro === 'no-leidas'
                                ? 'No tienes notificaciones sin leer'
                                : 'No tienes notificaciones'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {notificacionesFiltradas.map((notificacion) => {
                            const tipoInfo = mapeoTipos[notificacion.tipo] || {
                                label: notificacion.tipo,
                                color: 'bg-gray-100 text-gray-800',
                            }

                            return (
                                <div
                                    key={notificacion.id}
                                    onClick={() => void irANotificacion(notificacion)}
                                    className={`bg-white rounded-lg p-4 cursor-pointer transition-all border-l-4 ${
                                        notificacion.leida
                                            ? 'border-gray-300 hover:shadow-md'
                                            : 'border-blue-500 hover:shadow-lg'
                                    }`}
                                >
                                    <div className="flex gap-4">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start gap-2 mb-2">
                                                <span
                                                    className={`inline-block px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${tipoInfo.color}`}
                                                >
                                                    {tipoInfo.label}
                                                </span>
                                                {!notificacion.leida && (
                                                    <span className="inline-block w-3 h-3 bg-blue-600 rounded-full shrink-0 mt-1" />
                                                )}
                                            </div>
                                            <p className="text-sm text-tinta leading-relaxed mb-2">
                                                {notificacion.mensaje}
                                            </p>
                                            <p className="text-xs text-texto-suave">
                                                {formatearFechaRelativa(notificacion.fechaCreacion)}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {notificacion.leida ? (
                                                <CheckCheck className="size-5 text-gray-400" aria-hidden />
                                            ) : (
                                                <Check className="size-5 text-blue-600" aria-hidden />
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </main>
    )
}
