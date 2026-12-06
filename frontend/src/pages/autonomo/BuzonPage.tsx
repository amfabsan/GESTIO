import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, FileText, Smartphone, ChevronDown, AlertCircle, RefreshCw, Info } from 'lucide-react'
import { WhatsappModal } from '../../features/whatsapp/components/WhatsappModal'
import { PageHeader } from '../../components/ui/PageHeader'
import { Vacio } from '../../components/ui/Vacio'
import { card, etiqueta } from '../../components/ui/estilos'
import { useAuth } from '../../context/useAuth'
import { DropzoneSubida } from '../../features/documentos/components/DropzoneSubida'
import { EstadoBadge } from '../../features/documentos/components/EstadoBadge'
import { HistorialDocumento } from '../../features/documentos/components/HistorialDocumento'
import { AclaracionesDocumento } from '../../features/documentos/components/ConversacionDocumento'
import { textoEstadoExtraccion } from '../../features/documentos/estadosDocumento'
import { FILTROS_BUZON, cumpleFiltro, tieneAnomaliaAbierta, esErrorReintentable, describirEstado, type FiltroBuzon } from '../../features/documentos/filtrosBuzon'
import { useDocumentos } from '../../features/documentos/hooks/useDocumentos'
import { formatearEuros, formatearFecha } from '../../utils/formato'
import type { NivelConfianza, Documento } from '../../types/documentos'

const TEXTO_CONFIANZA: Record<NivelConfianza, string> = { ALTO: 'alta', MEDIO: 'media', DUDOSO: 'dudosa' }

// Mapeo de mensajes vacíos específicos por filtro
const MENSAJES_VACIOS: Record<FiltroBuzon, string> = {
  TODOS: 'No hay documentos. Comienza subiendo una factura o ticket.',
  PENDIENTES: 'No hay documentos pendientes de validar. ¡Todos tus documentos han sido procesados!',
  ACLARACION_SOLICITADA: 'No hay documentos con aclaraciones solicitadas.',
  VALIDADO: 'No hay documentos validados aún. Continúa subiendo documentos.',
}

/**
 * Retorna el mensaje de error legible según el estado del documento
 */
function obtenerMensajeError(documento: Documento): string | null {
  if (documento.estado === 'ERROR') {
    const ultimoIntento = documento.intentos?.[documento.intentos.length - 1]
    if (ultimoIntento?.detalle) {
      return `Error: ${ultimoIntento.detalle}`
    }
    return 'Error al procesar el documento. Puedes reintentar.'
  }
  return null
}

export function BuzonPage() {
    const [parametros] = useSearchParams()
    const foco = parametros.get('documento')
    const { perfilActivo } = useAuth()
    const { documentos, cargando, error, errorOriginal, agregarDocumento, abrirOriginal, reintentar, reintentando } = useDocumentos(perfilActivo?.id)
    const [filtro, setFiltro] = useState<FiltroBuzon>('TODOS')
    const [whatsappAbierto, setWhatsappAbierto] = useState(false)
    const [expandidos, setExpandidos] = useState<Set<string>>(new Set(foco ? [foco] : []))

    const filtrados = documentos.filter((documento) => cumpleFiltro(documento, filtro))
    const contar = (id: FiltroBuzon) => documentos.filter((documento) => cumpleFiltro(documento, id)).length

    const toggleExpandido = (documentoId: string) => {
        setExpandidos(prev => {
            const nuevo = new Set(prev)
            if (nuevo.has(documentoId)) nuevo.delete(documentoId)
            else nuevo.add(documentoId)
            return nuevo
        })
    }

    return (
        <div className="min-h-screen bg-fondo text-tinta">
            <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
                <PageHeader titulo="Buzón de documentos" subtitulo="Sube una factura o ticket para extraer sus datos y dejarlos pendientes de validación" />

                <DropzoneSubida onSubido={agregarDocumento} onWhatsapp={() => setWhatsappAbierto(true)} />
                {whatsappAbierto && <WhatsappModal onCerrar={() => setWhatsappAbierto(false)} />}

                {/* Error general del sistema */}
                {error && (
                    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex gap-3">
                        <AlertCircle aria-hidden="true" className="size-5 shrink-0 text-red-600 mt-0.5" />
                        <div>
                            <p className="font-semibold">No se pudieron cargar los documentos</p>
                            <p className="text-xs mt-1">{error}</p>
                        </div>
                    </div>
                )}

                {!error && (
                    <>
                        {/* Filtros en píldoras con contadores */}
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtros de documentos">
                            {FILTROS_BUZON.map(({ id, texto }) => (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    aria-selected={filtro === id}
                                    aria-pressed={filtro === id}
                                    onClick={() => setFiltro(id)}
                                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${filtro === id ? 'bg-tinta text-white' : 'border border-borde bg-white text-texto-suave hover:border-tinta'
                                        }`}
                                >
                                    {texto} <span aria-label={`${contar(id)} documento${contar(id) !== 1 ? 's' : ''}`}>({contar(id)})</span>
                                </button>
                            ))}
                        </div>

                        {/* Error al abrir un documento específico */}
                        {errorOriginal && (
                            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex gap-2">
                                <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-red-600 mt-0.5" />
                                <p>{errorOriginal}</p>
                            </div>
                        )}

                        {/* Lista de documentos con columnas: Documento, Estado, Importe */}
                        <div className={card}>
                            {cargando ? (
                                <Vacio texto="Cargando documentos…" />
                            ) : filtrados.length === 0 ? (
                                <Vacio texto={MENSAJES_VACIOS[filtro]} />
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full" role="grid" aria-label={`Documentos ${filtro.toLowerCase()}`}>
                                        <thead>
                                            <tr className="border-b border-fondo bg-fondo">
                                                <th className={`${etiqueta} px-5 py-3 text-left`} scope="col">Documento</th>
                                                <th className={`${etiqueta} px-3 py-3 text-center`} scope="col">Estado</th>
                                                <th className={`${etiqueta} px-3 py-3 text-right`} scope="col">Importe</th>
                                                <th className="px-3 py-3" scope="col"><span className="sr-only">Acciones</span></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filtrados.map((documento) => {
                                                const estaExpandido = expandidos.has(documento.id)
                                                const tieneError = documento.estado === 'ERROR'
                                                const mensajeError = obtenerMensajeError(documento)

                                                return (
                                                    <tbody key={documento.id}>
                                                        {/* Fila principal */}
                                                        <tr 
                                                            className={`border-b border-fondo transition-colors ${estaExpandido ? 'bg-fondo' : 'hover:bg-fondo'} ${tieneError ? 'bg-red-50' : ''}`}
                                                            role="row"
                                                            aria-label={`${documento.nombreArchivo} - ${describirEstado(documento)}`}
                                                        >
                                                            {/* Columna: Documento (nombre, categoría, fecha, anomalías) */}
                                                            <td className="px-5 py-3.5">
                                                                <div className="flex items-center gap-3">
                                                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-control bg-slate-100 text-slate-600">
                                                                        <FileText aria-hidden="true" className="size-4" />
                                                                    </div>
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <p className="truncate text-sm font-medium">{documento.nombreArchivo}</p>
                                                                            {tieneAnomaliaAbierta(documento) && (
                                                                                <>
                                                                                    <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 text-amber-500" />
                                                                                    <span className="sr-only">Tiene anomalías sin resolver</span>
                                                                                </>
                                                                            )}
                                                                            {tieneError && (
                                                                                <>
                                                                                    <AlertCircle aria-hidden="true" className="size-3.5 shrink-0 text-red-600" />
                                                                                    <span className="sr-only">Error en la extracción</span>
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                        {/* Información secundaria: Categoría y Fecha */}
                                                                        <p className="text-xs text-texto-suave">
                                                                            {documento.categoria || 'Sin categoría'} · {formatearFecha(documento.fechaSubida)}
                                                                            {/* UT27: origen visible para distinguir lo recibido por WhatsApp */}
                                                                            {documento.origen === 'WHATSAPP' && (
                                                                                <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-fondo px-1.5 py-0.5 text-[11px] font-semibold text-tinta">
                                                                                    <Smartphone aria-hidden="true" className="size-2.5" /> WhatsApp
                                                                                </span>
                                                                            )}
                                                                        </p>
                                                                        {/* Mensaje de error si aplica */}
                                                                        {mensajeError && (
                                                                            <p className="mt-1 text-xs text-red-700 font-medium">{mensajeError}</p>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>

                                                            {/* Columna: Estado */}
                                                            <td className="px-3 py-3.5 text-center">
                                                                <EstadoBadge estado={documento.estado} />
                                                            </td>

                                                            {/* Columna: Importe */}
                                                            <td className="px-3 py-3.5 text-right">
                                                                <p className="text-sm font-medium">
                                                                    {documento.extraccion?.total != null ? formatearEuros(documento.extraccion.total) : '—'}
                                                                </p>
                                                            </td>

                                                            {/* Columna: Acciones (expandir/colapsar/reintentar) */}
                                                            <td className="px-3 py-3.5">
                                                                <div className="flex items-center gap-1">
                                                                    {esErrorReintentable(documento) && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => void reintentar(documento.id)}
                                                                            disabled={reintentando}
                                                                            title="Reintentar extracción"
                                                                            className="rounded-lg p-1.5 hover:bg-fondo transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                                            aria-label={`Reintentar extracción de ${documento.nombreArchivo}`}
                                                                        >
                                                                            <RefreshCw 
                                                                                className={`size-5 text-tinta ${reintentando ? 'animate-spin' : ''}`}
                                                                                aria-hidden="true"
                                                                            />
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleExpandido(documento.id)}
                                                                        aria-expanded={estaExpandido}
                                                                        aria-controls={`detalle-${documento.id}`}
                                                                        className="rounded-lg p-1.5 hover:bg-fondo transition-colors"
                                                                        aria-label={`${estaExpandido ? 'Colapsar' : 'Expandir'} detalles de ${documento.nombreArchivo}`}
                                                                    >
                                                                        <ChevronDown 
                                                                            className={`size-5 text-tinta transition-transform ${estaExpandido ? 'rotate-180' : ''}`}
                                                                            aria-hidden="true"
                                                                        />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>

                                                        {/* Fila expandible con detalles */}
                                                        {estaExpandido && (
                                                            <tr className="border-b border-fondo bg-fondo">
                                                                <td colSpan={4} className="px-5 py-4">
                                                                    <div className="space-y-4" id={`detalle-${documento.id}`}>
                                                                        {/* Alerta de error con opción de reintentar */}
                                                                        {tieneError && (
                                                                            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">
                                                                                <div className="flex gap-2">
                                                                                    <AlertCircle aria-hidden="true" className="size-5 shrink-0 text-red-600 mt-0.5" />
                                                                                    <div className="flex-1">
                                                                                        <p className="font-semibold">Error en la extracción de datos</p>
                                                                                        {mensajeError && <p className="text-xs mt-1">{mensajeError}</p>}
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => void reintentar(documento.id)}
                                                                                            disabled={reintentando}
                                                                                            className="mt-2 inline-flex items-center gap-1 text-xs font-bold underline hover:no-underline disabled:opacity-50 disabled:cursor-not-allowed"
                                                                                        >
                                                                                            <RefreshCw className={`size-3 ${reintentando ? 'animate-spin' : ''}`} aria-hidden="true" />
                                                                                            {reintentando ? 'Reintentando...' : 'Reintentar extracción'}
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {/* Sección: Datos propuestos */}
                                                                        <div>
                                                                            <h3 className="text-sm font-semibold mb-2">Datos propuestos</h3>
                                                                            {documento.estado === 'EXTRAYENDO_DATOS' ? (
                                                                                <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-800 flex gap-2">
                                                                                    <div className="size-4 shrink-0 mt-0.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                                                                                    <p className="text-sm">Los datos propuestos estarán disponibles cuando termine la extracción.</p>
                                                                                </div>
                                                                            ) : (
                                                                                <>
                                                                                    <dl className="space-y-1 text-sm">
                                                                                        {([
                                                                                            ['Emisor', 'EmisorNombre', documento.extraccion?.emisorNombre],
                                                                                            ['NIF emisor', 'EmisorNif', documento.extraccion?.emisorNif],
                                                                                            ['Número', 'NumeroFactura', documento.extraccion?.numeroFactura],
                                                                                            ['Fecha emisión', 'FechaEmision', documento.extraccion?.fechaEmision],
                                                                                            ['Base imponible', 'BaseImponible', documento.extraccion?.baseImponible != null ? formatearEuros(documento.extraccion.baseImponible) : null],
                                                                                            ['Tipo IVA', 'TipoIva', (documento.extraccion?.desglosesIva?.length ?? 0) > 1 ? 'Varios tipos (ver desglose)' : documento.extraccion?.tipoIva != null ? `${documento.extraccion.tipoIva}%` : null],
                                                                                            ['Cuota IVA', 'CuotaIva', (documento.extraccion?.desglosesIva?.length ?? 0) > 1 ? 'Ver desglose de IVA' : documento.extraccion?.cuotaIva != null ? formatearEuros(documento.extraccion.cuotaIva) : null],
                                                                                            ['Total', 'Total', documento.extraccion?.total != null ? formatearEuros(documento.extraccion.total) : null],
                                                                                        ] as const).map(([campo, clave, valor]) => {
                                                                                            const confianza = valor != null ? documento.extraccion?.confianzaCampos?.[clave] : undefined
                                                                                            return (
                                                                                                <div key={campo} className="flex justify-between">
                                                                                                    <dt className="font-medium">{campo}:</dt>
                                                                                                    <dd>
                                                                                                        {valor ?? 'No extraído'}
                                                                                                        {confianza && <span className="text-texto-suave"> · confianza {TEXTO_CONFIANZA[confianza]}</span>}
                                                                                                    </dd>
                                                                                                </div>
                                                                                            )
                                                                                        })}
                                                                                    </dl>
                                                                                    
                                                                                    {/* Desglose de IVA */}
                                                                                    {!!documento.extraccion?.desglosesIva?.length && (
                                                                                        <div className="mt-3">
                                                                                            <p className="text-xs font-medium mb-1.5">Desglose de IVA leído</p>
                                                                                            <table className="w-full text-xs border-collapse">
                                                                                                <thead>
                                                                                                    <tr className="border-b border-borde">
                                                                                                        <th className="text-left pb-1">Base</th>
                                                                                                        <th className="text-left pb-1">Tipo</th>
                                                                                                        <th className="text-left pb-1">Cuota</th>
                                                                                                    </tr>
                                                                                                </thead>
                                                                                                <tbody>
                                                                                                    {documento.extraccion.desglosesIva.map((fila, indice) => (
                                                                                                        <tr key={indice} className="border-b border-borde">
                                                                                                            <td className="py-1">{fila.baseImponible != null ? formatearEuros(fila.baseImponible) : 'No extraído'}</td>
                                                                                                            <td className="py-1">{fila.tipoIva != null ? `${fila.tipoIva}%` : 'No extraído'}</td>
                                                                                                            <td className="py-1">{fila.cuotaIva != null ? formatearEuros(fila.cuotaIva) : 'No extraído'}</td>
                                                                                                        </tr>
                                                                                                    ))}
                                                                                                </tbody>
                                                                                            </table>
                                                                                        </div>
                                                                                    )}

                                                                                    {/* Advertencias */}
                                                                                    {documento.extraccion?.advertencias?.map(aviso => (
                                                                                        <p key={aviso} className="mt-2 text-amber-800 text-xs">{aviso}</p>
                                                                                    ))}
                                                                                </>
                                                                            )}
                                                                        </div>

                                                                        {/* Sección: Anomalías */}
                                                                        {documento.anomalias?.filter((a) => !a.resuelta).length > 0 && (
                                                                            <div>
                                                                                <h3 className="text-sm font-semibold mb-2">Anomalías</h3>
                                                                                {documento.anomalias.filter((a) => !a.resuelta).map((anomalia) => (
                                                                                    <div key={anomalia.id} className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800 text-sm">
                                                                                        <p className="font-semibold">{anomalia.descripcion}</p>
                                                                                        {anomalia.documentoRelacionadoId && (
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => void abrirOriginal(anomalia.documentoRelacionadoId!)}
                                                                                                className="mt-1 text-xs font-bold underline hover:no-underline"
                                                                                            >
                                                                                                Ver documento anterior vinculado →
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        )}

                                                                        {/* Sección: Aclaraciones (conversación) */}
                                                                        {documento.anomalias?.some((a) => a.id) && (
                                                                            <div>
                                                                                <h3 className="text-sm font-semibold mb-2">Aclaraciones</h3>
                                                                                <AclaracionesDocumento documentoId={documento.id} />
                                                                            </div>
                                                                        )}

                                                                        {/* Sección: Acceso al original */}
                                                                        <div className="flex gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => void abrirOriginal(documento.id)}
                                                                                className="text-xs font-semibold text-tinta underline hover:no-underline"
                                                                            >
                                                                                Descargar original
                                                                            </button>
                                                                        </div>

                                                                        {/* Sección: Historial (desplegable) */}
                                                                        {documento.intentos.length > 0 && (
                                                                            <details className="text-sm">
                                                                                <summary className="cursor-pointer font-medium">Ver historial de extracción ({documento.intentos.length})</summary>
                                                                                <div className="mt-2 space-y-1">
                                                                                    {documento.intentos.map(intento => (
                                                                                        <p key={intento.id} className="text-xs text-texto-suave">
                                                                                            {formatearFecha(intento.inicio)} · {textoEstadoExtraccion(intento.resultado)}
                                                                                        </p>
                                                                                    ))}
                                                                                </div>
                                                                            </details>
                                                                        )}

                                                                        {/* Sección: Historial de cambios */}
                                                                        <HistorialDocumento documentoId={documento.id} />
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
