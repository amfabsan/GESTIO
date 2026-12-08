import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CalendarDays, Calculator, FileCheck2, Info, ListChecks, MessageCircle, Search } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { Vacio } from '../components/ui/Vacio'
import { obtenerDetalleError } from '../services/apiClient'
import { obtenerIniciales } from '../utils/usuarios'
import { buscarEvidenciasChecklist, generarCalendario, obtenerCalendario, obtenerChecklist } from '../features/obligaciones/obligacionesApi'
import type { CalendarioFiscal, ObligacionFiscal } from '../features/obligaciones/obligacionesApi'
import { CalendarioMes } from '../features/obligaciones/CalendarioMes'
import { DetalleObligacion } from '../features/obligaciones/DetalleObligacion'
import { ResumenChecklist } from '../features/obligaciones/ResumenChecklist'
import { SelectorPastilla } from '../components/ui/SelectorPastilla'
import { MESES_CORTOS, colorPunto, estadoVencimiento, nombreTrimestre, partesFecha } from '../features/obligaciones/estadoObligacion'
import { periodoDe, trimestreEnCurso } from '../features/inicio/trimestre'
import { PanelChatAsesor } from '../features/documentos/components/PanelChatAsesor'

type NavegacionCalendarioState = {
    obligacionId?: string
    ejercicio?: number
} | null

const TODO = 'todo'
const tarjeta = 'rounded-[30px] border border-borde bg-tarjeta shadow-tarjeta'
const pastilla = (activa: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-pastilla border px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${activa ? 'border-acento bg-acento-suave/60 text-acento' : 'border-borde bg-tarjeta text-tinta hover:bg-fondo'}`

export function CalendarioFiscalPage() {
    const { autonomoId } = useParams()
    const location = useLocation()
    const navState = location.state as NavegacionCalendarioState
    const { perfilActivo, esGestor } = useAuth()
    const id = esGestor ? autonomoId : perfilActivo?.id
    const [ejercicioManual, setEjercicioManual] = useState<number | null>(null)
    const [obligacionProcesada, setObligacionProcesada] = useState(navState?.obligacionId)
    const ejercicio = obligacionProcesada === navState?.obligacionId
        ? ejercicioManual ?? navState?.ejercicio ?? 2026
        : navState?.ejercicio ?? 2026

    return (
        <Contenido
            key={`${perfilActivo?.id}-${id}-${ejercicio}-${navState?.obligacionId ?? ''}`}
            id={id}
            ejercicio={ejercicio}
            seleccionInicial={navState?.obligacionId}
            seleccionarEjercicio={(valor) => {
                setObligacionProcesada(navState?.obligacionId)
                setEjercicioManual(valor)
            }}
            esGestor={esGestor}
        />
    )
}

function Contenido({
    id,
    ejercicio,
    seleccionInicial,
    seleccionarEjercicio,
    esGestor,
}: {
    id?: string
    ejercicio: number
    seleccionInicial?: string
    seleccionarEjercicio: (n: number) => void
    esGestor: boolean
}) {
    const [datos, setDatos] = useState<CalendarioFiscal | null>(null)
    const [cargando, setCargando] = useState(true)
    const [generando, setGenerando] = useState(false)
    const [buscandoEvidencias, setBuscandoEvidencias] = useState(false)
    const [error, setError] = useState('')
    const [mensaje, setMensaje] = useState('')
    const [vista, setVista] = useState<'lista' | 'mes'>('lista')
    const [mostrarPresentadas, setMostrarPresentadas] = useState<boolean | null>(null)
    // id '' = el autónomo ha vuelto al resumen del checklist a propósito (distinto de «sin elegir»).
    const [seleccion, setSeleccion] = useState<{ inicial?: string; id?: string }>({ inicial: seleccionInicial })
    const [periodoElegido, setPeriodoElegido] = useState<string | null>(null)
    const [mesElegido, setMesElegido] = useState<{ anio: number; mes: number } | null>(null)
    const [chatAbierto, setChatAbierto] = useState(false)
    const origenChat = useRef<HTMLElement | null>(null)
    const [version, setVersion] = useState(0)

    const abrirChat = (origen: HTMLElement) => {
        origenChat.current = origen
        setChatAbierto(true)
    }
    const cerrarChat = useCallback(() => {
        setChatAbierto(false)
        window.requestAnimationFrame(() => origenChat.current?.focus())
    }, [])

    useEffect(() => {
        if (!id) return
        const controller = new AbortController()
        obtenerCalendario(id, ejercicio, controller.signal)
            .then(r => { if (!controller.signal.aborted) setDatos(r) })
            .catch(e => { if (!controller.signal.aborted) setError(obtenerDetalleError(e) ?? 'No se ha podido consultar el calendario fiscal.') })
            .finally(() => { if (!controller.signal.aborted) setCargando(false) })
        return () => controller.abort()
    }, [id, ejercicio])

    async function generar() {
        if (!id) return
        setGenerando(true); setError(''); setMensaje('')
        try {
            setDatos(await generarCalendario(id, ejercicio))
            setVersion(v => v + 1)
            setMensaje('Calendario actualizado correctamente, sin duplicados.')
        } catch (e) {
            setError(obtenerDetalleError(e) ?? 'No se ha podido generar el calendario.')
        } finally {
            setGenerando(false)
        }
    }

    const obligaciones = datos?.obligaciones ?? []
    const inicial = obligaciones.find(o => o.id === seleccionInicial)

    // Filtro de trimestre: solo los periodos que existen en los datos. Por defecto, el de la obligación que llega
    // desde otra pantalla; si no, el trimestre en curso (si está en este ejercicio); si no, todo el año.
    const periodos = [...new Set(obligaciones.map(o => o.periodo))].sort()
    const enCurso = trimestreEnCurso(new Date())
    const periodoPorDefecto = inicial?.periodo
        ?? (enCurso.ejercicio === ejercicio && periodos.includes(periodoDe(enCurso)) ? periodoDe(enCurso) : TODO)
    const periodo = periodoElegido ?? periodoPorDefecto
    const delPeriodo = obligaciones.filter(o => periodo === TODO || o.periodo === periodo)

    const mostrarObligacionesPresentadas = mostrarPresentadas ?? inicial?.estado === 'PRESENTADA'
    const visibles = delPeriodo.filter(o => mostrarObligacionesPresentadas || o.estado !== 'PRESENTADA')
    const presentadas = delPeriodo.filter(o => o.estado === 'PRESENTADA').length

    const seleccionId = seleccion.inicial === seleccionInicial ? seleccion.id ?? seleccionInicial : seleccionInicial
    // El gestor siempre tiene una obligación abierta (la necesita «Buscar evidencias»); el autónomo empieza en el resumen.
    const seleccionada = visibles.find(o => o.id === seleccionId) ?? (esGestor ? visibles[0] : undefined)
    const seleccionar = (obligacionId: string) => setSeleccion({ inicial: seleccionInicial, id: obligacionId })

    const primera = visibles[0] ? partesFecha(visibles[0].fechaPrevista) : null
    const mesVista = mesElegido ?? (primera ? { anio: primera.anio, mes: primera.mes } : { anio: ejercicio, mes: 0 })

    const rutaPerfil = esGestor ? `/gestor/clientes/${id}/perfil-fiscal` : '/autonomo/perfil-fiscal'
    const actualizarObligacion = (actualizada: ObligacionFiscal) =>
        setDatos(actual => actual
            ? { ...actual, obligaciones: actual.obligaciones.map(o => o.id === actualizada.id ? actualizada : o) }
            : actual)

    async function buscarEvidencias() {
        if (!id || !seleccionada || seleccionada.estado === 'PRESENTADA') return
        setBuscandoEvidencias(true); setError(''); setMensaje('')
        try {
            const cantidad = await buscarEvidenciasChecklist(id, seleccionada.id)
            const checklist = await obtenerChecklist(id, seleccionada.id)
            actualizarObligacion(checklist.obligacion)
            setVersion(v => v + 1)
            setMensaje(cantidad > 0
                ? `Búsqueda completada: ${cantidad} evidencia${cantidad === 1 ? '' : 's'} propuesta${cantidad === 1 ? '' : 's'}.`
                : 'Búsqueda completada: no se encontraron nuevas coincidencias.')
        } catch (e) {
            setError(obtenerDetalleError(e) ?? 'No se han podido buscar evidencias para esta obligación.')
        } finally {
            setBuscandoEvidencias(false)
        }
    }

    const nombreCliente = datos?.nombreAutonomo ?? 'Cliente'
    const inicialesCliente = obtenerIniciales(nombreCliente) || 'CL'
    const hayIncompletas = visibles.some(o => o.estado !== 'PRESENTADA' && o.obligatoriosConfirmados < o.totalObligatorios)
    const textoPeriodo = periodo === TODO ? `ejercicio ${ejercicio}` : `${nombreTrimestre(periodo)} ${ejercicio}`

    return (
        <div className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]">
            <div className="mx-auto max-w-[1160px]">
                {esGestor ? (
                    <>
                        <Link to="/gestor/clientes" className="inline-block text-sm font-medium text-texto-suave hover:text-tinta">
                            ← Volver al panel de clientes
                        </Link>
                        <div className="mt-5 flex items-center gap-3.5">
                            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tinta text-sm font-bold text-white" aria-hidden="true">
                                {inicialesCliente}
                            </span>
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h1 className="text-3xl font-bold text-tinta sm:text-[34px]">{nombreCliente}</h1>
                                    {datos && (hayIncompletas ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-aviso-fondo px-2.5 py-0.5 text-xs font-bold text-aviso">● Requiere atención</span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-ok-fondo px-2.5 py-0.5 text-xs font-bold text-ok">● Sin incidencias</span>
                                    ))}
                                </div>
                                {datos?.perfil && <p className="mt-1 text-xs text-texto-suave">IVA: {datos.perfil.regimenIva} · IRPF: {datos.perfil.regimenIrpf}</p>}
                            </div>
                        </div>
                        <nav aria-label="Secciones del cliente" className="mt-6 flex gap-6 overflow-x-auto border-b border-borde text-sm font-semibold">
                            <Link to={`/gestor/clientes/${id}/perfil-fiscal`} className="flex items-center gap-2 whitespace-nowrap pb-3 text-texto-suave hover:text-tinta">
                                <FileCheck2 className="size-4" aria-hidden="true" /> Perfil fiscal
                            </Link>
                            <span className="flex items-center gap-2 whitespace-nowrap border-b-2 border-acento pb-3 text-tinta">
                                <ListChecks className="size-4" aria-hidden="true" /> Obligaciones y checklist
                            </span>
                            <Link to={`/gestor/clientes/${id}/estimacion`} className="flex items-center gap-2 whitespace-nowrap pb-3 text-texto-suave hover:text-tinta">
                                <Calculator className="size-4" aria-hidden="true" /> Estimación
                            </Link>
                        </nav>
                    </>
                ) : (
                    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                        <div>
                            <h1 className="text-[34px] font-bold leading-tight text-tinta sm:text-[40px]">Mi trimestre</h1>
                            <p className="mt-1 text-texto-suave">
                                Vencimientos y documentos · {textoPeriodo}
                                {datos?.perfil && <> · <Link to={rutaPerfil} className="underline underline-offset-2 hover:text-tinta">IVA {datos.perfil.regimenIva} · IRPF {datos.perfil.regimenIrpf}</Link></>}
                            </p>
                        </div>
                        <button type="button" onClick={evento => abrirChat(evento.currentTarget)} className="inline-flex h-11 shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-pastilla bg-tinta px-5 text-sm font-semibold text-white hover:bg-tinta-hover sm:self-auto">
                            <MessageCircle className="size-4" aria-hidden="true" /> Chat con mi asesor
                        </button>
                    </header>
                )}

                <div className="my-6 flex flex-wrap items-center gap-2">
                    <div className="inline-flex gap-1 rounded-pastilla border border-borde bg-tarjeta p-1" role="group" aria-label="Ejercicio fiscal">
                        {[2026, 2027].map(a => (
                            <button type="button" key={a} disabled={generando} aria-pressed={a === ejercicio} onClick={() => seleccionarEjercicio(a)}
                                className={`h-8 rounded-pastilla px-4 text-sm font-semibold ${a === ejercicio ? 'bg-tinta text-white' : 'text-texto-suave hover:text-tinta'}`}>
                                {a}
                            </button>
                        ))}
                    </div>
                    {datos?.perfilConfigurado && (
                        <>
                            <SelectorPastilla
                                etiqueta="Periodo"
                                valor={periodo}
                                opciones={[{ valor: TODO, texto: 'Todo el año' }, ...periodos.map(p => ({ valor: p, texto: nombreTrimestre(p) }))]}
                                onCambiar={valor => { setPeriodoElegido(valor); setMesElegido(null) }}
                            />
                            {presentadas > 0 && (
                                <button type="button" className={pastilla(mostrarObligacionesPresentadas)} aria-pressed={mostrarObligacionesPresentadas} onClick={() => setMostrarPresentadas(!mostrarObligacionesPresentadas)}>
                                    {mostrarObligacionesPresentadas ? 'Ocultar presentadas' : `Ver presentadas (${presentadas})`}
                                </button>
                            )}
                            <div className="flex flex-wrap gap-2 sm:ml-auto">
                                {esGestor && seleccionada && seleccionada.estado !== 'PRESENTADA' && (
                                    <button type="button" className={pastilla(false)} disabled={buscandoEvidencias || generando} onClick={() => void buscarEvidencias()}>
                                        <Search className="size-4" aria-hidden="true" /> {buscandoEvidencias ? 'Buscando…' : 'Buscar evidencias'}
                                    </button>
                                )}
                                <button type="button" disabled={generando || buscandoEvidencias} onClick={() => void generar()}
                                    className="inline-flex h-9 items-center rounded-pastilla bg-acento px-4 text-sm font-semibold text-white hover:bg-acento-hover disabled:opacity-50">
                                    {generando ? 'Generando…' : 'Generar calendario'}
                                </button>
                            </div>
                        </>
                    )}
                </div>

                <p className="mb-5 flex items-start gap-2 text-xs text-texto-suave">
                    <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                    {datos?.avisoFechas ?? 'Fechas configuradas para la demostración'}. Son ficticias y no representan plazos oficiales verificados de la AEAT. Las correspondencias fiscales son simplificaciones académicas. No se presentan declaraciones ante la AEAT.
                </p>
                {error && <p role="alert" className="mb-4 rounded-control bg-error-fondo p-4 text-sm text-error">{error}</p>}
                {mensaje && <p role="status" className="mb-4 rounded-control bg-ok-fondo p-3 text-sm text-ok">{mensaje}</p>}

                {cargando ? (
                    <p role="status" className="text-texto-suave">Cargando calendario fiscal…</p>
                ) : datos && !datos.perfilConfigurado ? (
                    <section className={`${tarjeta} p-8 text-center`}>
                        <h2 className="font-semibold">No hay perfil fiscal configurado para {ejercicio}</h2>
                        <p className="mx-auto mt-3 max-w-xl text-sm text-texto-suave">Sin un perfil configurado no se generan obligaciones por suposición. Tu gestor debe configurarlo primero.</p>
                        <Link to={rutaPerfil} className="mt-4 inline-block text-sm underline">Consultar perfil fiscal</Link>
                    </section>
                ) : datos && (
                    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                        <section className={`${tarjeta} p-6`} aria-label="Próximos vencimientos">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <span className="grid size-10 place-items-center rounded-control bg-acento-suave text-acento" aria-hidden="true"><CalendarDays className="size-5" /></span>
                                    <div>
                                        <h2 className="text-lg font-bold text-tinta">Próximos vencimientos</h2>
                                        <p className="text-[13px] text-texto-suave">{visibles.length} obligacion{visibles.length === 1 ? '' : 'es'} · {textoPeriodo}</p>
                                    </div>
                                </div>
                                <div className="flex gap-2" role="group" aria-label="Vista de obligaciones">
                                    <button type="button" aria-pressed={vista === 'lista'} className={pastilla(vista === 'lista')} onClick={() => setVista('lista')}>Lista</button>
                                    <button type="button" aria-pressed={vista === 'mes'} className={pastilla(vista === 'mes')} onClick={() => setVista('mes')}>Mes</button>
                                </div>
                            </div>

                            {visibles.length === 0 ? (
                                <div className="mt-4">
                                    <Vacio texto={delPeriodo.length ? 'Todas las obligaciones de este periodo están presentadas. Puedes mostrarlas con «Ver presentadas».' : obligaciones.length ? 'No hay obligaciones en este periodo.' : 'Todavía no hay obligaciones generadas. Pulsa «Generar calendario».'} />
                                </div>
                            ) : vista === 'lista' ? (
                                <ul aria-label="Listado de obligaciones" className="mt-4 divide-y divide-borde">
                                    {visibles.map(o => {
                                        const f = partesFecha(o.fechaPrevista)
                                        const estado = estadoVencimiento(o)
                                        const actual = seleccionada?.id === o.id
                                        return (
                                            <li key={o.id}>
                                                <button type="button" aria-pressed={actual} onClick={() => seleccionar(o.id)}
                                                    className={`flex w-full items-center gap-4 rounded-[16px] px-3 py-3.5 text-left transition-colors ${actual ? 'bg-acento-suave/60' : 'hover:bg-fondo'}`}>
                                                    <time dateTime={o.fechaPrevista} className="w-12 shrink-0 text-center leading-none">
                                                        <span className="block text-2xl font-bold text-tinta">{f.dia}</span>
                                                        <span className="mt-1 block text-xs uppercase text-texto-suave">{MESES_CORTOS[f.mes]}</span>
                                                    </time>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate font-semibold text-tinta">Modelo {o.modelo} • {o.nombre}</span>
                                                        <span className="mt-0.5 block text-xs text-texto-suave">{nombreTrimestre(o.periodo)} • {o.ejercicio}</span>
                                                    </span>
                                                    <span className={`shrink-0 rounded-pastilla px-2.5 py-1 text-[11px] font-semibold ${estado.clase}`}>{estado.texto}</span>
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ul>
                            ) : (
                                <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                                    <ul aria-label="Listado de obligaciones" className="space-y-1">
                                        {visibles.map(o => {
                                            const f = partesFecha(o.fechaPrevista)
                                            const actual = seleccionada?.id === o.id
                                            return (
                                                <li key={o.id}>
                                                    <button type="button" aria-pressed={actual} onClick={() => { seleccionar(o.id); setMesElegido({ anio: f.anio, mes: f.mes }) }}
                                                        className={`flex w-full items-start gap-3 rounded-[12px] px-2.5 py-2 text-left ${actual ? 'bg-acento-suave/60' : 'hover:bg-fondo'}`}>
                                                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${colorPunto(o)}`} aria-hidden="true" />
                                                        <span className="min-w-0">
                                                            <span className="block text-sm font-semibold text-tinta">Modelo {o.modelo}</span>
                                                            <span className="block text-xs text-texto-suave">{f.dia} {MESES_CORTOS[f.mes]} · {estadoVencimiento(o).texto}</span>
                                                        </span>
                                                    </button>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                    <CalendarioMes
                                        anio={mesVista.anio}
                                        mes={mesVista.mes}
                                        cambiarMes={(anio, mes) => setMesElegido({ anio, mes })}
                                        obligaciones={visibles}
                                        seleccionar={seleccionar}
                                        seleccionada={seleccionada?.id}
                                    />
                                </div>
                            )}
                        </section>

                        {seleccionada && id ? (
                            <DetalleObligacion
                                key={`${seleccionada.id}-${version}`}
                                autonomoId={id}
                                obligacionId={seleccionada.id}
                                esGestor={esGestor}
                                onActualizado={actualizarObligacion}
                                onVolver={esGestor ? undefined : () => setSeleccion({ inicial: seleccionInicial, id: '' })}
                                onAbrirChat={esGestor ? undefined : abrirChat}
                            />
                        ) : esGestor ? (
                            <section className={`${tarjeta} p-6`}>
                                <Vacio texto="Selecciona una obligación para consultar su detalle." />
                            </section>
                        ) : (
                            <ResumenChecklist obligaciones={visibles} seleccionar={seleccionar} />
                        )}
                    </div>
                )}
            </div>
            {chatAbierto && !esGestor && (
                <PanelChatAsesor
                    obligacion={seleccionada}
                    contexto={seleccionada
                        ? `Ejercicio ${seleccionada.ejercicio} · ${nombreTrimestre(seleccionada.periodo)} · Modelo ${seleccionada.modelo}`
                        : `Calendario · ${textoPeriodo}`}
                    onCerrar={cerrarChat}
                />
            )}
        </div>
    )
}
