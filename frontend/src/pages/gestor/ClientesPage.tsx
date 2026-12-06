// src/pages/gestor/ClientesPage.tsx
import { useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarClock, ChevronRight, ClipboardCheck, Info, ListChecks, Loader2, Search, TriangleAlert, UsersRound } from 'lucide-react'
import { obtenerPanelGestor } from '../../features/panelGestor/panelGestorApi'
import { SolicitudesVinculacion } from '../../features/panelGestor/SolicitudesVinculacion'
import { SelectorPastilla } from '../../components/ui/SelectorPastilla'
import { obtenerDetalleError } from '../../services/apiClient'
import type { PanelAvisoOrigen, PanelClienteFila, PanelGestorResponse } from '../../types/panelGestor'

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const columnas = 'xl:grid-cols-[minmax(240px,2.2fr)_minmax(130px,1fr)_minmax(80px,0.6fr)_minmax(90px,0.7fr)_minmax(110px,0.8fr)_20px]'

// La fecha llega sin hora: se parte a mano para que la zona horaria no mueva el día.
function fechaCorta(fechaIso: string | null) {
    if (!fechaIso) return '—'
    const [, mes, dia] = fechaIso.slice(0, 10).split('-').map(Number)
    return mes && dia ? `${dia} ${MESES_CORTOS[mes - 1]}` : fechaIso
}

// «Urgente» del Figma = anomalías pendientes (lo más grave que da el panel); «Requiere atención» y «Al día» salen del backend.
function estadoCliente(cliente: PanelClienteFila) {
    if (cliente.anomaliasPendientesCount > 0) {
        const n = cliente.anomaliasPendientesCount
        return { texto: `${n} anomalía${n === 1 ? '' : 's'}`, clase: 'bg-error-fondo text-error' }
    }
    if (cliente.requiereAtencion) return { texto: 'Requiere atención', clase: 'bg-aviso-fondo text-aviso' }
    return { texto: 'Al día', clase: 'bg-ok-fondo text-ok' }
}

function Indicador({ icono: Icono, valor, texto }: { icono: ComponentType<{ className?: string }>; valor: number; texto: string }) {
    return (
        <article className="flex items-center gap-4 rounded-[24px] border border-borde bg-tarjeta p-5 shadow-tarjeta">
            <span className="grid size-10 shrink-0 place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true"><Icono className="size-5" /></span>
            <div className="min-w-0">
                <p className="text-[28px] font-bold leading-none text-tinta">{valor}</p>
                <h2 className="mt-1.5 text-xs text-texto-suave">{texto}</h2>
            </div>
        </article>
    )
}

// Figma «Gestor_Clientes» y «Gestor_Clientes_Solicitudes»: una pantalla con dos pestañas.
// Cada pestaña tiene su ruta (/gestor/clientes y /gestor/solicitudes) para que el enlace lateral siga funcionando.
export function ClientesPage({ pestana = 'cartera' }: { pestana?: 'cartera' | 'solicitudes' }) {
    const navigate = useNavigate()
    const [panel, setPanel] = useState<PanelGestorResponse | null>(null)
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [soloRequiereAtencion, setSoloRequiereAtencion] = useState(false)
    const [ordenarPor, setOrdenarPor] = useState<'proxima' | 'nombre'>('proxima')
    const [busqueda, setBusqueda] = useState('')
    const [version, setVersion] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        obtenerPanelGestor({ soloRequiereAtencion, ordenarPor, busqueda, signal: controller.signal })
            .then((datos) => { if (!controller.signal.aborted) setPanel(datos) })
            .catch((excepcion) => {
                if (!controller.signal.aborted) setError(obtenerDetalleError(excepcion) ?? 'No se ha podido cargar el panel de clientes.')
            })
            .finally(() => { if (!controller.signal.aborted) setCargando(false) })
        return () => controller.abort()
    }, [soloRequiereAtencion, ordenarPor, busqueda, version])

    function actualizarFiltros(actualizar: () => void) {
        setCargando(true)
        setError(null)
        actualizar()
    }

    function navegarDesdeAviso(cliente: PanelClienteFila, aviso: PanelAvisoOrigen) {
        if (aviso.tipo === 'CHECKLIST') {
            navigate(`/gestor/clientes/${cliente.autonomoId}/calendario`, {
                state: { obligacionId: aviso.obligacionFiscalId ?? undefined, ejercicio: aviso.ejercicio ?? undefined },
            })
            return
        }
        navigate('/gestor/bandeja-validacion', { state: { documentoId: aviso.documentoId ?? undefined } })
    }

    const resumen = panel?.resumen ?? { requierenAtencion: 0, obligacionesProximas: 0, checklistsIncompletos: 0, documentosPorValidar: 0, anomaliasPendientes: 0 }
    const nombre = panel?.nombreGestor.split(' ')[0]
    const pestanaClase = (activa: boolean) =>
        `inline-flex h-10 items-center rounded-pastilla px-5 text-sm font-semibold transition-colors ${activa ? 'bg-tinta text-white' : 'border border-borde bg-tarjeta text-tinta hover:bg-fondo'}`

    return (
        <div className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]">
            <div className="mx-auto max-w-[1160px] space-y-6">
                <header>
                    <h1 className="text-[34px] font-bold leading-tight text-tinta sm:text-[40px]">{nombre ? `Hola, ${nombre}` : 'Clientes'}</h1>
                    <p className="mt-1 text-texto-suave">
                        Ten a mano el estado de tu cartera y lo que necesita tu revisión
                        {panel?.nombreAsesoria ? ` · ${panel.nombreAsesoria}` : ''}.
                    </p>
                </header>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de indicadores del panel">
                    <Indicador icono={TriangleAlert} valor={resumen.requierenAtencion} texto="Requieren atención" />
                    <Indicador icono={ClipboardCheck} valor={resumen.documentosPorValidar} texto="Documentos por validar" />
                    <Indicador icono={ListChecks} valor={resumen.checklistsIncompletos} texto="Checklists incompletos" />
                    <Indicador icono={CalendarClock} valor={resumen.obligacionesProximas} texto={`Vencimientos en ≤ ${panel?.diasAntelacionObligaciones ?? 35} días`} />
                </section>

                <nav className="flex gap-2" aria-label="Clientes y solicitudes">
                    <Link to="/gestor/clientes" aria-current={pestana === 'cartera' ? 'page' : undefined} className={pestanaClase(pestana === 'cartera')}>
                        Cartera{panel ? ` (${panel.clientesActivosCount})` : ''}
                    </Link>
                    <Link to="/gestor/solicitudes" aria-current={pestana === 'solicitudes' ? 'page' : undefined} className={pestanaClase(pestana === 'solicitudes')}>
                        Solicitudes{panel ? ` (${panel.solicitudesPendientesCount})` : ''}
                    </Link>
                </nav>

                {pestana === 'solicitudes' ? (
                    <SolicitudesVinculacion onCambio={() => setVersion(v => v + 1)} />
                ) : (
                    <section className="rounded-[24px] border border-borde bg-tarjeta p-6 shadow-tarjeta" aria-label="Cartera de clientes">
                        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                            <div className="flex items-center gap-3 sm:mr-auto">
                                <span className="grid size-9 place-items-center rounded-control border border-borde text-tinta" aria-hidden="true"><UsersRound className="size-4" /></span>
                                <h2 className="font-bold text-tinta">Cartera de clientes</h2>
                            </div>
                            <button
                                type="button"
                                aria-pressed={soloRequiereAtencion}
                                onClick={() => actualizarFiltros(() => setSoloRequiereAtencion(prev => !prev))}
                                className={`inline-flex h-10 items-center rounded-pastilla border px-4 text-sm font-semibold transition-colors ${soloRequiereAtencion ? 'border-acento bg-acento-suave/60 text-acento' : 'border-borde bg-tarjeta text-tinta hover:bg-fondo'}`}
                            >
                                Solo requieren atención
                            </button>
                            <SelectorPastilla
                                etiqueta="Ordenar clientes por"
                                valor={ordenarPor}
                                opciones={[{ valor: 'proxima', texto: 'Vencimiento más próximo' }, { valor: 'nombre', texto: 'Nombre' }]}
                                onCambiar={valor => actualizarFiltros(() => setOrdenarPor(valor as 'proxima' | 'nombre'))}
                            />
                            <label className="relative block w-full sm:w-60">
                                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-texto-suave" aria-hidden="true" />
                                <input
                                    type="search"
                                    value={busqueda}
                                    onChange={(e) => actualizarFiltros(() => setBusqueda(e.target.value))}
                                    placeholder="Buscar cliente o actividad"
                                    aria-label="Buscar cliente o actividad"
                                    className="h-10 w-full rounded-pastilla border border-borde bg-tarjeta pl-10 pr-4 text-sm text-tinta outline-none placeholder:text-texto-suave focus:border-acento"
                                />
                            </label>
                        </div>

                        {error && <p role="alert" className="mt-4 rounded-control bg-error-fondo p-3 text-sm text-error">{error}</p>}

                        {cargando ? (
                            <p className="flex items-center justify-center gap-2 py-16 text-sm text-texto-suave" aria-busy="true">
                                <Loader2 className="size-5 animate-spin" aria-hidden="true" /> Cargando panel de clientes…
                            </p>
                        ) : !panel || panel.clientes.length === 0 ? (
                            <div className="py-14 text-center">
                                <p className="text-sm font-semibold text-tinta">No hay clientes que coincidan con el filtro actual.</p>
                                <p className="mt-1 text-xs text-texto-suave">
                                    {panel?.clientesActivosCount === 0 ? 'Aún no tienes clientes con vinculación activa en tu asesoría.' : 'Prueba a desactivar el filtro o limpiar la búsqueda.'}
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className={`mt-5 hidden items-center gap-4 border-b border-borde pb-3 text-sm font-semibold text-tinta xl:grid ${columnas}`}>
                                    <span>Cliente</span>
                                    <span>Estado</span>
                                    <span>Por validar</span>
                                    <span>Checklists inc.</span>
                                    <span>Vencimiento</span>
                                    <span className="sr-only">Abrir</span>
                                </div>
                                <ul className="divide-y divide-borde">
                                    {panel.clientes.map((cliente) => {
                                        const estado = estadoCliente(cliente)
                                        const avisosVisibles = cliente.avisos.slice(0, 3)
                                        const restantes = Math.max(0, cliente.avisos.length - avisosVisibles.length)
                                        const ruta = `/gestor/clientes/${cliente.autonomoId}/calendario`
                                        return (
                                            <li key={cliente.autonomoId} className={`grid gap-3 py-3.5 xl:items-center xl:gap-4 ${columnas}`}>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-3">
                                                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-acento-suave text-xs font-bold text-acento" aria-hidden="true">{cliente.iniciales}</span>
                                                        <div className="min-w-0">
                                                            <Link to={ruta} className="block truncate text-sm font-semibold text-tinta hover:underline">{cliente.nombreCompleto}</Link>
                                                            <p className="truncate text-xs text-texto-suave">{cliente.actividad ?? `NIF ${cliente.nif}`}</p>
                                                        </div>
                                                    </div>
                                                    {avisosVisibles.length > 0 && (
                                                        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-12">
                                                            {avisosVisibles.map((aviso, idx) => (
                                                                <button
                                                                    key={`${aviso.tipo}-${aviso.obligacionFiscalId ?? aviso.documentoId ?? aviso.anomaliaId ?? idx}`}
                                                                    type="button"
                                                                    title={aviso.detalle}
                                                                    onClick={() => navegarDesdeAviso(cliente, aviso)}
                                                                    className="inline-flex items-center gap-0.5 rounded-pastilla border border-borde px-2 py-0.5 text-[11px] font-medium text-texto-suave transition-colors hover:border-acento hover:text-acento"
                                                                >
                                                                    <span className="max-w-[180px] truncate">{aviso.titulo}</span>
                                                                    <ChevronRight className="size-3" aria-hidden="true" />
                                                                </button>
                                                            ))}
                                                            {restantes > 0 && <Link to={ruta} className="px-1 text-[11px] text-texto-suave hover:underline">+{restantes} más</Link>}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between pl-12 xl:block xl:pl-0">
                                                    <span className="text-xs text-texto-suave xl:hidden">Estado</span>
                                                    <span className={`inline-block rounded-pastilla px-2.5 py-0.5 text-[11px] font-semibold ${estado.clase}`}>{estado.texto}</span>
                                                </div>
                                                <div className="flex items-center justify-between pl-12 text-sm font-semibold text-tinta xl:block xl:pl-0">
                                                    <span className="text-xs font-normal text-texto-suave xl:hidden">Por validar</span>
                                                    {cliente.documentosPorValidarCount}
                                                </div>
                                                <div className="flex items-center justify-between pl-12 text-sm font-semibold text-tinta xl:block xl:pl-0">
                                                    <span className="text-xs font-normal text-texto-suave xl:hidden">Checklists incompletos</span>
                                                    {cliente.checklistsIncompletosCount}
                                                </div>
                                                <div className="flex items-center justify-between pl-12 xl:block xl:pl-0">
                                                    <span className="text-xs text-texto-suave xl:hidden">Vencimiento</span>
                                                    <div className="text-right xl:text-left">
                                                        <p className="text-sm font-semibold text-tinta">{fechaCorta(cliente.proximaObligacionFecha)}</p>
                                                        {cliente.proximaObligacionEtiqueta && <p className="text-[11px] text-texto-suave">{cliente.proximaObligacionEtiqueta}</p>}
                                                    </div>
                                                </div>
                                                <Link to={ruta} aria-label={`Abrir ${cliente.nombreCompleto}`} className="hidden text-texto-suave hover:text-tinta xl:block">
                                                    <ChevronRight className="size-4" aria-hidden="true" />
                                                </Link>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </>
                        )}
                    </section>
                )}

                <p className="flex items-start gap-2 text-xs text-texto-suave">
                    <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                    Una obligación es próxima si vence en {panel?.diasAntelacionObligaciones ?? 35} días o menos. Un cliente requiere atención si tiene una obligación próxima con checklist incompleto, un documento pendiente de validación o una anomalía pendiente. No es una valoración fiscal automática.
                </p>
            </div>
        </div>
    )
}
