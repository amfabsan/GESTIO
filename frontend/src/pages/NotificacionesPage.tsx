import { Bell, BellRing, CheckCheck, Loader } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { card, btnPrimario, btnSecundario } from '../components/ui/estilos'
import { useAuth } from '../context/useAuth'
import { useNotificaciones, type Notificacion } from '../features/notificaciones/hooks/useNotificaciones'
import { formatearFechaRelativa, vistaTipo } from '../features/notificaciones/tiposNotificacion'

const DIAS_MAXIMOS = 365

const pastilla = 'rounded-pastilla border border-borde bg-white px-4 py-2 text-sm font-semibold text-tinta transition-colors hover:bg-fondo aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white'

export function NotificacionesPage() {
    const { perfilActivo, esGestor } = useAuth()
    const navigate = useNavigate()
    const { notificaciones, noLeidasCount, cargando, marcarComoLeida, marcarTodasComoLeidas, diasAntelacion, actualizarDiasAntelacion } = useNotificaciones(perfilActivo?.id)
    const [filtro, setFiltro] = useState<'todas' | 'no-leidas'>('todas')
    const [diasEditados, setDiasEditados] = useState<number | null>(null)

    const notificacionesFiltradas: Notificacion[] =
        filtro === 'no-leidas' ? notificaciones.filter((n) => !n.leida) : notificaciones
    const diasValidos = diasEditados !== null && Number.isInteger(diasEditados) && diasEditados >= 1 && diasEditados <= DIAS_MAXIMOS

    const irANotificacion = async (notificacion: Notificacion) => {
        if (!notificacion.leida) await marcarComoLeida(notificacion.id)
        const rutaDocumento = esGestor ? '/gestor/bandeja-validacion' : '/autonomo/buzon'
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
    }

    return (
        <div className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]">
            <div className="mx-auto max-w-[920px]">
                <h1 className="text-[34px] font-bold leading-tight sm:text-[40px]">Notificaciones</h1>
                <p className="mt-1 text-lg font-medium text-texto-gris">
                    {noLeidasCount > 0
                        ? `Tienes ${noLeidasCount} ${noLeidasCount === 1 ? 'notificación' : 'notificaciones'} sin leer`
                        : 'Estás al día: no tienes notificaciones sin leer'}
                </p>

                {/* Preferencia de antelación de los recordatorios */}
                <section aria-labelledby="titulo-avisos" className={`${card} mt-8 flex flex-wrap items-center gap-x-5 gap-y-4 p-5`}>
                    <span className="grid size-[42px] shrink-0 place-items-center rounded-control bg-acento-suave text-acento" aria-hidden="true">
                        <BellRing className="size-5" />
                    </span>
                    <div className="min-w-[12rem] flex-1">
                        <h2 id="titulo-avisos" className="text-base font-bold">Recordatorios de obligaciones</h2>
                        <p className="text-sm text-texto-suave">Con cuántos días de antelación quieres el aviso (hasta {DIAS_MAXIMOS}).</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <label htmlFor="dias-antelacion" className="sr-only">Días de antelación</label>
                        <div className="flex h-10 items-center rounded-pastilla border border-borde bg-white pl-4 pr-3 focus-within:border-acento">
                            <input
                                id="dias-antelacion"
                                type="number"
                                min={1}
                                max={DIAS_MAXIMOS}
                                value={diasEditados ?? diasAntelacion}
                                onChange={(evento) => setDiasEditados(evento.target.value === '' ? null : Number(evento.target.value))}
                                className="w-12 bg-transparent text-sm font-semibold text-tinta outline-none"
                            />
                            <span className="text-sm text-texto-suave">días</span>
                        </div>
                        <button
                            type="button"
                            disabled={!diasValidos || diasEditados === diasAntelacion}
                            onClick={() => diasEditados !== null && void actualizarDiasAntelacion(diasEditados)}
                            className={btnPrimario}
                        >
                            Guardar
                        </button>
                    </div>
                </section>

                {/* Listado */}
                <section aria-label="Listado de notificaciones" className={`${card} mt-7 p-5`}>
                    <div className="flex flex-wrap items-center gap-3 border-b border-borde pb-4">
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar notificaciones">
                            <button type="button" aria-pressed={filtro === 'todas'} onClick={() => setFiltro('todas')} className={pastilla}>
                                Todas ({notificaciones.length})
                            </button>
                            <button type="button" aria-pressed={filtro === 'no-leidas'} onClick={() => setFiltro('no-leidas')} className={pastilla}>
                                Sin leer ({noLeidasCount})
                            </button>
                        </div>
                        {noLeidasCount > 0 && (
                            <button type="button" onClick={() => void marcarTodasComoLeidas()} className={`${btnSecundario} ml-auto`}>
                                <CheckCheck className="size-4" aria-hidden="true" />
                                Marcar todas como leídas
                            </button>
                        )}
                    </div>

                    {cargando && notificaciones.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-texto-suave">
                            <Loader className="size-5 animate-spin text-acento" aria-hidden="true" />
                            Cargando notificaciones…
                        </div>
                    ) : notificacionesFiltradas.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 py-12 text-center">
                            <span className="grid size-12 place-items-center rounded-full bg-fondo text-texto-suave" aria-hidden="true">
                                <Bell className="size-5" />
                            </span>
                            <p className="text-sm text-texto-suave">
                                {filtro === 'no-leidas' ? 'No tienes notificaciones sin leer.' : 'Todavía no tienes notificaciones.'}
                            </p>
                        </div>
                    ) : (
                        <ul className="mt-2 divide-y divide-borde">
                            {notificacionesFiltradas.map((notificacion) => (
                                <li key={notificacion.id}>
                                    <FilaNotificacion notificacion={notificacion} onAbrir={() => void irANotificacion(notificacion)} />
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    )
}

function FilaNotificacion({ notificacion, onAbrir }: { notificacion: Notificacion; onAbrir: () => void }) {
    const { texto, icono: Icono, color } = vistaTipo(notificacion.tipo)
    return (
        <button
            type="button"
            onClick={onAbrir}
            className="flex w-full items-start gap-4 rounded-[18px] px-3 py-4 text-left transition-colors hover:bg-fondo focus-visible:outline-2 focus-visible:outline-acento"
        >
            <span className={`grid size-10 shrink-0 place-items-center rounded-full ${color}`} aria-hidden="true">
                <Icono className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm ${notificacion.leida ? 'font-medium text-texto-gris' : 'font-bold text-tinta'}`}>{texto}</span>
                    <span className="text-xs text-texto-tenue">· {formatearFechaRelativa(notificacion.fechaCreacion)}</span>
                </span>
                <span className={`mt-1 block text-sm leading-relaxed ${notificacion.leida ? 'text-texto-suave' : 'text-tinta'}`}>
                    {notificacion.mensaje}
                </span>
            </span>
            {!notificacion.leida && (
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-acento">
                    <span className="sr-only">Sin leer</span>
                </span>
            )}
        </button>
    )
}
