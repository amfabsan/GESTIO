import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpLeft, BookmarkCheck, Euro, FileText, MessageCircle } from 'lucide-react'
import type { CategoriaDocumento, Documento, EstadoDocumento } from '../../../types/documentos'
import type { EstimacionResponse } from '../../../types/estimacion'
import type { Vinculacion } from '../../../types/vinculaciones'
import type { ObligacionFiscal } from '../../obligaciones/obligacionesApi'
import { EstadoBadge } from '../../documentos/components/EstadoBadge'
import { formatearEuros } from '../../../utils/formato'
import type { TrimestreFiscal } from '../trimestre'

// Medidas del Figma «Home» (nodo 8:58): tarjetas de 30 px de radio con borde «righe» y la sombra común.
export const tarjetaInicio = 'rounded-[30px] border border-borde bg-tarjeta shadow-tarjeta'
const degradado = 'bg-[linear-gradient(-72deg,#141e38_29.8%,#30158a_57.8%,#6225cd_85.8%)]'
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// Las fechas sin hora (fechaPrevista, fechaEmision) se leen a mediodía para que la zona horaria no cambie el día.
const leerFecha = (valor: string) => new Date(valor.length === 10 ? `${valor}T12:00:00` : valor)
const diaMes = (valor: string) => {
  const fecha = leerFecha(valor)
  return `${String(fecha.getDate()).padStart(2, '0')} ${MESES_CORTOS[fecha.getMonth()]}`
}
const diaMesAnio = (valor: string) => `${diaMes(valor)} ${leerFecha(valor).getFullYear()}`

const ESTADO_PENDIENTE: Record<Exclude<EstadoDocumento, 'VALIDADO'>, string> = {
  SUBIDO: 'Subido, sin procesar',
  EXTRAYENDO_DATOS: 'Extrayendo datos…',
  PENDIENTE_VALIDACION: 'Pendiente de validar',
  ACLARACION_SOLICITADA: 'Tu asesoría pide una aclaración',
  ERROR: 'Error al procesar',
}

const CATEGORIA: Record<CategoriaDocumento, string> = {
  SIN_CLASIFICAR: 'Pendiente de clasificar',
  INGRESO: 'Ingreso',
  GASTO: 'Gasto',
  OTRO: 'Otro',
}

const nombreDocumento = (d: Documento) => d.extraccion?.emisorNombre?.trim() || d.nombreArchivo

function Cabecera({ icono, titulo, subtitulo, derecha }: { icono: ReactNode; titulo: string; subtitulo?: string; derecha?: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5">
      <span className="grid size-[42px] shrink-0 place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true">{icono}</span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold text-tinta">{titulo}</h2>
        {subtitulo && <p className="text-[13px] text-texto-suave">{subtitulo}</p>}
      </div>
      {derecha}
    </div>
  )
}

function Aviso({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-texto-suave">{children}</p>
}

// ── Tarjeta degradada «A pagar este trimestre» ────────────────────────────────────────────────
interface TarjetaPagoProps {
  periodo: TrimestreFiscal
  estimacion: EstimacionResponse | null
  cargando: boolean
  error: string | null
  plazo: string | null
}

export function TarjetaPagoTrimestre({ periodo, estimacion, cargando, error, plazo }: TarjetaPagoProps) {
  const disponible = !cargando && !error && estimacion?.disponible
  const diferencia = estimacion?.diferencia ?? 0
  const pastillas: { texto: string; valor: string }[] = [
    { texto: 'IVA repercutido', valor: disponible ? formatearEuros(estimacion!.ivaIngresos) : '—' },
    { texto: 'IVA soportado', valor: disponible ? formatearEuros(estimacion!.ivaGastos) : '—' },
    { texto: 'Documentos incluidos', valor: disponible ? String(estimacion!.documentosIncluidos.length) : '—' },
    { texto: 'Por revisar', valor: disponible ? String(estimacion!.elementosPorRevisar.length) : '—' },
  ]

  return (
    <section className={`${degradado} overflow-hidden rounded-[30px] p-7 text-white shadow-tarjeta`} aria-labelledby="titulo-pago">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <span className="grid size-[42px] place-items-center rounded-control bg-white/10" aria-hidden="true"><Euro className="size-5" /></span>
          <div>
            <h2 id="titulo-pago" className="text-lg font-bold">A pagar este trimestre</h2>
            <p className="text-[13px] text-white/65">Estimación orientativa de IVA · Modelo 303</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 rounded-pastilla bg-white/12 px-3.5 py-2 text-[13px] font-medium">
          <span className="size-2 rounded-full bg-white" aria-hidden="true" />
          {periodo.trimestre}.º trimestre {periodo.ejercicio}{plazo ? ` · plazo hasta el ${plazo}` : ''}
        </span>
      </div>

      <div className="my-5 h-px bg-white/18" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white/70">{disponible && diferencia < 0 ? 'IVA estimado a compensar' : 'IVA estimado a ingresar'}</p>
          <p className={`mt-1 font-bold tracking-[-0.03em] ${disponible ? 'text-5xl sm:text-[64px]' : 'text-4xl'}`} aria-live="polite">
            {cargando ? '…' : disponible ? formatearEuros(Math.abs(diferencia)) : 'Sin calcular'}
          </p>
          <p className="mt-2 text-[13px] text-white/60">
            {cargando ? 'Calculando…'
              : error ? error
                : disponible ? 'Calculado con los documentos validados y las facturas emitidas del trimestre'
                  : estimacion?.motivoNoDisponible ?? 'Todavía no hay datos para este trimestre'}
          </p>
        </div>
        <Link
          to="/autonomo/estimacion"
          state={periodo}
          className="inline-flex h-12 items-center justify-center rounded-pastilla border border-borde bg-white px-6 text-[15px] font-semibold text-tinta transition-colors hover:bg-fondo"
        >
          Ver desglose
        </Link>
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {pastillas.map(({ texto, valor }) => (
          <li key={texto} className="rounded-[18px] border border-white/14 bg-white/8 px-4 py-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-white/75">
              <span className="size-2 rounded-full bg-white/80" aria-hidden="true" />{texto}
            </p>
            <p className="mt-1 text-xl font-bold tracking-[-0.01em]">{valor}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ── Tarjeta de la asesoría ────────────────────────────────────────────────────────────────────
export function TarjetaAsesoria({ vinculacion, cargando, error }: { vinculacion: Vinculacion | null; cargando: boolean; error: string | null }) {
  const nombre = vinculacion ? vinculacion.nombreAsesoria ?? `Asesoría ${vinculacion.codigoAsesoria}` : null
  const iniciales = nombre ? nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('') : '?'

  return (
    <section className={`${tarjetaInicio} p-6`} aria-label="Tu asesoría">
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-acento-suave text-lg font-bold text-acento" aria-hidden="true">{iniciales}</span>
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-tinta">{cargando ? 'Cargando…' : nombre ?? 'Sin asesoría vinculada'}</p>
          <p className="text-[13px] text-texto-suave">{error ?? (nombre ? 'Tu asesoría' : 'Vincúlate con el código que te den')}</p>
        </div>
      </div>
      {nombre ? (
        <Link to="/mensajes" className="mt-4 flex h-10 items-center justify-center gap-2 rounded-pastilla bg-tinta text-[15px] font-semibold text-white transition-colors hover:bg-tinta-hover">
          <MessageCircle className="size-4" aria-hidden="true" />Escribir a tu asesoría
        </Link>
      ) : !cargando && (
        <Link to="/autonomo/mi-asesoria" className="mt-4 flex h-10 items-center justify-center rounded-pastilla bg-tinta text-[15px] font-semibold text-white transition-colors hover:bg-tinta-hover">
          Vincular asesoría
        </Link>
      )}
    </section>
  )
}

// ── Tarjeta «Por revisar» ─────────────────────────────────────────────────────────────────────
export function TarjetaPorRevisar({ documentos, cargando, error }: { documentos: Documento[]; cargando: boolean; error: string | null }) {
  const pendientes = documentos
    .filter(d => d.estado !== 'VALIDADO')
    .sort((a, b) => b.fechaSubida.localeCompare(a.fechaSubida))

  return (
    <section className={`${tarjetaInicio} flex flex-col p-6`} aria-label="Documentos por revisar">
      <Cabecera
        icono={<Euro className="size-5" />}
        titulo="Por revisar"
        subtitulo="Documentos del Buzón"
        derecha={pendientes.length > 0 && (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-pastilla bg-aviso-fondo px-2.5 py-1 text-xs font-semibold text-aviso">
            <span className="size-1.5 rounded-full bg-aviso" aria-hidden="true" />{pendientes.length} {pendientes.length === 1 ? 'pendiente' : 'pendientes'}
          </span>
        )}
      />
      <div className="mt-4 flex-1 border-t border-borde">
        {cargando ? <Aviso>Cargando documentos…</Aviso>
          : error ? <Aviso>{error}</Aviso>
            : pendientes.length === 0 ? <Aviso>No tienes documentos pendientes.</Aviso>
              : (
                <ul className="divide-y divide-borde border-b border-borde">
                  {pendientes.slice(0, 3).map(d => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-tinta">{nombreDocumento(d)}</p>
                        <p className="text-[13px] text-texto-suave">{ESTADO_PENDIENTE[d.estado as keyof typeof ESTADO_PENDIENTE] ?? d.estado}</p>
                      </div>
                      <span className="shrink-0 text-sm text-texto-gris">{diaMes(d.fechaSubida)}</span>
                    </li>
                  ))}
                </ul>
              )}
      </div>
      <Link to="/autonomo/buzon" className="mt-5 flex h-12 items-center justify-center rounded-pastilla border border-borde bg-white text-[15px] font-semibold text-tinta transition-colors hover:bg-fondo">
        Ver todos los documentos
      </Link>
    </section>
  )
}

// ── «Ingresos y gastos» con las cuotas de IVA de la estimación ────────────────────────────────
interface IngresosGastosProps {
  periodo: TrimestreFiscal
  estimacion: EstimacionResponse | null
  cargando: boolean
  idsDocumentosBuzon: Set<string>
}

export function SeccionIngresosGastos({ periodo, estimacion, cargando, idsDocumentosBuzon }: IngresosGastosProps) {
  const disponible = !cargando && !!estimacion?.disponible
  const incluidos = estimacion?.documentosIncluidos ?? []
  const ingresos = incluidos.filter(d => d.tipo === 'INGRESO')
  const gastos = incluidos.filter(d => d.tipo === 'GASTO')
  const suma = (lista: typeof incluidos) => lista.reduce((total, d) => total + d.ivaIncluido, 0)
  // Las facturas emitidas no son documentos del Buzón: así se separa el origen de cada ingreso.
  const ingresosBuzon = ingresos.filter(d => idsDocumentosBuzon.has(d.documentoId))
  const ingresosFacturas = ingresos.filter(d => !idsDocumentosBuzon.has(d.documentoId))
  const mayorGasto = [...gastos].sort((a, b) => b.ivaIncluido - a.ivaIncluido)[0]

  const filasIngresos = [
    { texto: `Facturas emitidas (${ingresosFacturas.length})`, valor: suma(ingresosFacturas) },
    { texto: `Documentos del Buzón (${ingresosBuzon.length})`, valor: suma(ingresosBuzon) },
  ]
  const filasGastos = [
    { texto: `Documentos incluidos (${gastos.length})`, valor: suma(gastos) },
    ...(mayorGasto ? [{ texto: `Mayor: ${mayorGasto.emisor ?? 'sin emisor'}`, valor: mayorGasto.ivaIncluido }] : []),
  ]

  return (
    <section aria-labelledby="titulo-ingresos-gastos">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="titulo-ingresos-gastos" className="text-xl font-bold tracking-[-0.01em] text-tinta">Ingresos y gastos</h2>
        <p className="text-sm font-medium text-texto-suave">{periodo.trimestre}.º trimestre {periodo.ejercicio} · cuotas de IVA</p>
        {disponible && (
          <span className="ml-auto rounded-pastilla bg-ok-fondo px-3 py-1 text-[13px] font-semibold text-ok">
            Diferencia · {formatearEuros(estimacion!.diferencia)}
          </span>
        )}
      </div>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 sm:gap-9">
        <TarjetaImporte
          titulo="IVA repercutido (ingresos)"
          icono={<ArrowUp className="size-5" />}
          claseIcono="bg-ok-fondo text-ok"
          importe={disponible ? estimacion!.ivaIngresos : null}
          filas={disponible ? filasIngresos : []}
        />
        <TarjetaImporte
          titulo="IVA soportado (gastos)"
          icono={<ArrowDown className="size-5" />}
          claseIcono="bg-error-fondo text-error"
          importe={disponible ? estimacion!.ivaGastos : null}
          filas={disponible ? filasGastos : []}
        />
      </div>
    </section>
  )
}

function TarjetaImporte({ titulo, icono, claseIcono, importe, filas }: { titulo: string; icono: ReactNode; claseIcono: string; importe: number | null; filas: { texto: string; valor: number }[] }) {
  return (
    <div className={`${tarjetaInicio} px-6 py-5`}>
      <div className="flex items-center gap-3 border-b border-borde pb-4">
        <span className={`grid size-9 shrink-0 place-items-center rounded-[9px] ${claseIcono}`} aria-hidden="true">{icono}</span>
        <div>
          <p className="text-[13px] font-medium text-texto-suave">{titulo}</p>
          <p className="text-[26px] font-bold leading-tight tracking-[-0.015em] text-tinta">{importe === null ? 'Sin calcular' : formatearEuros(importe)}</p>
        </div>
      </div>
      <dl className="mt-3 space-y-2.5 text-[13px]">
        {filas.length === 0 ? <dd className="text-texto-suave">Sin documentos incluidos en la estimación.</dd>
          : filas.map(({ texto, valor }) => (
            <div key={texto} className="flex justify-between gap-3">
              <dt className="truncate text-texto-suave">{texto}</dt>
              <dd className="shrink-0 font-medium text-tinta">{formatearEuros(valor)}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}

// ── Checklist del trimestre ───────────────────────────────────────────────────────────────────
const ESTADO_OBLIGACION: Record<ObligacionFiscal['estado'], { texto: string; clase: string }> = {
  LISTA: { texto: 'Lista', clase: 'bg-ok-fondo text-ok' },
  PRESENTADA: { texto: 'Presentada', clase: 'bg-ok-fondo text-ok' },
  INCOMPLETA: { texto: 'Incompleta', clase: 'bg-aviso-fondo text-aviso' },
  PENDIENTE: { texto: 'Pendiente', clase: 'bg-aviso-fondo text-aviso' },
}

export function TarjetaChecklist({ periodo, obligaciones, cargando, error }: { periodo: TrimestreFiscal; obligaciones: ObligacionFiscal[]; cargando: boolean; error: string | null }) {
  const ordenadas = [...obligaciones].sort((a, b) => a.modelo.localeCompare(b.modelo))
  const cierre = ordenadas[0] ? MESES[leerFecha(ordenadas[0].fechaPrevista).getMonth()] : null

  return (
    <section className={`${tarjetaInicio} p-6`} aria-label="Checklist del trimestre">
      <Cabecera icono={<BookmarkCheck className="size-5" />} titulo={`Checklist ${periodo.trimestre}T${cierre ? ` · Cierre ${cierre}` : ''}`} />
      {cargando ? <Aviso>Cargando obligaciones…</Aviso>
        : error ? <Aviso>{error}</Aviso>
          : ordenadas.length === 0 ? (
            <Aviso>No hay obligaciones de este trimestre. <Link to="/autonomo/calendario" className="font-semibold text-tinta underline">Abrir el calendario</Link></Aviso>
          ) : (
            <ul className="mt-4 divide-y divide-borde">
              {ordenadas.map(o => {
                const estado = ESTADO_OBLIGACION[o.estado]
                return (
                  <li key={o.id}>
                    <Link
                      to="/autonomo/calendario"
                      state={{ ejercicio: o.ejercicio, obligacionId: o.id }}
                      className="flex items-center gap-3 py-3 transition-colors hover:bg-fondo/60"
                    >
                      <span className="w-[80px] shrink-0 font-semibold text-tinta">Mod. {o.modelo}</span>
                      <span className="min-w-0 flex-1 truncate text-texto-gris">{o.nombre}</span>
                      <span className="shrink-0 text-sm text-texto-gris">{o.obligatoriosConfirmados}/{o.totalObligatorios}</span>
                      <span className={`w-[100px] shrink-0 rounded-pastilla py-0.5 text-center text-sm font-semibold ${estado.clase}`}>{estado.texto}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
    </section>
  )
}

// ── Documentos recientes ──────────────────────────────────────────────────────────────────────
export function TarjetaDocumentosRecientes({ documentos, cargando, error }: { documentos: Documento[]; cargando: boolean; error: string | null }) {
  const recientes = [...documentos].sort((a, b) => b.fechaSubida.localeCompare(a.fechaSubida)).slice(0, 5)

  return (
    <section className={`${tarjetaInicio} p-6`} aria-label="Documentos recientes">
      <div className="flex items-center gap-3.5">
        <span className="grid size-[42px] place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true"><FileText className="size-5" /></span>
        <h2 className="text-lg font-bold text-tinta">Documentos recientes</h2>
      </div>
      {cargando ? <Aviso>Cargando documentos…</Aviso>
        : error ? <Aviso>{error}</Aviso>
          : recientes.length === 0 ? <Aviso>Aún no has subido documentos. <Link to="/autonomo/buzon" className="font-semibold text-tinta underline">Ir al Buzón</Link></Aviso>
            : (
              <ul className="mt-3 divide-y divide-borde">
                {recientes.map(d => {
                  const Flecha = d.categoria === 'INGRESO' ? ArrowUpLeft : ArrowDownRight
                  const fecha = d.extraccion?.fechaEmision ?? d.fechaSubida
                  return (
                    <li key={d.id} className="flex items-center gap-4 py-3">
                      <Flecha className={`size-5 shrink-0 ${d.categoria === 'INGRESO' ? 'text-ok' : 'text-texto-suave'}`} aria-label={CATEGORIA[d.categoria]} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base text-tinta">{d.nombreArchivo}</p>
                        <p className="truncate text-xs text-texto-gris">{CATEGORIA[d.categoria]} • {diaMesAnio(fecha)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-base font-semibold text-tinta">{d.extraccion?.total != null ? formatearEuros(d.extraccion.total) : '—'}</span>
                        <EstadoBadge estado={d.estado} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
    </section>
  )
}
