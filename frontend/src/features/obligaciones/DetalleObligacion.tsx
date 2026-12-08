import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronLeft, ExternalLink, FileText, MessageCircle, RotateCcw, Sparkles, X } from 'lucide-react'
import { obtenerDetalleError } from '../../services/apiClient'
import { formatearFecha, formatearFechaHora } from '../../utils/formato'
import { obtenerOriginal } from '../documentos/documentosApi'
import { marcarElementoAportado, obtenerChecklist, revisarElementoChecklist, revisarVinculoEvidencia } from './obligacionesApi'
import type { ChecklistObligacion, ElementoChecklist, ObligacionFiscal, VinculoEvidenciaChecklist } from './obligacionesApi'
import { MESES, partesFecha } from './estadoObligacion'

const ESTADO_ELEMENTO: Record<ElementoChecklist['estado'], { texto: string; clase: string }> = {
  CONFIRMADO: { texto: 'Completo', clase: 'bg-ok-fondo text-ok' },
  APORTADO: { texto: 'En revisión', clase: 'bg-fondo text-texto-suave' },
  PENDIENTE: { texto: 'Falta', clase: 'bg-aviso-fondo text-aviso' },
}
const botonPastilla = 'inline-flex items-center justify-center gap-1.5 rounded-pastilla border border-borde bg-fondo px-4 py-2 text-xs font-semibold text-tinta transition-colors hover:bg-borde disabled:opacity-50'

// Panel derecho del Figma «Calendario_mes_modelo_303». Conserva todas las acciones del checklist (marcar aportado,
// revisión del gestor, evidencias propuestas, historial); solo cambia la presentación.
export function DetalleObligacion({ autonomoId, obligacionId, esGestor, onActualizado, onVolver, onAbrirChat }: {
  autonomoId: string
  obligacionId: string
  esGestor: boolean
  onActualizado: (obligacion: ObligacionFiscal) => void
  onVolver?: () => void
  onAbrirChat?: (origen: HTMLElement) => void
}) {
  const [detalle, setDetalle] = useState<ChecklistObligacion | null>(null)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [procesando, setProcesando] = useState<string | null>(null)
  const [abriendoDocumentoId, setAbriendoDocumentoId] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    obtenerChecklist(autonomoId, obligacionId, controller.signal)
      .then(r => { if (!controller.signal.aborted) setDetalle(r) })
      .catch(e => { if (!controller.signal.aborted) setError(obtenerDetalleError(e) ?? 'No se ha podido consultar el checklist.') })
    return () => controller.abort()
  }, [autonomoId, obligacionId])

  async function cambiar(elemento: ElementoChecklist, accion: 'marcar' | 'desmarcar' | 'confirmar' | 'pendiente') {
    setProcesando(elemento.id); setError(''); setMensaje('')
    try {
      const actualizado = esGestor
        ? await revisarElementoChecklist(autonomoId, obligacionId, elemento.id, accion === 'confirmar')
        : await marcarElementoAportado(autonomoId, obligacionId, elemento.id, accion === 'marcar')
      setDetalle(actualizado)
      onActualizado(actualizado.obligacion)
    } catch (e) {
      setError(obtenerDetalleError(e) ?? 'No se ha podido actualizar el elemento del checklist.')
    } finally {
      setProcesando(null)
    }
  }

  async function cambiarEvidencia(vinculo: VinculoEvidenciaChecklist, accion: 'confirmar' | 'rechazar' | 'retirar') {
    setProcesando(vinculo.id); setError(''); setMensaje('')
    try {
      const actualizado = await revisarVinculoEvidencia(autonomoId, obligacionId, vinculo.id, accion)
      setDetalle(actualizado)
      onActualizado(actualizado.obligacion)
      setMensaje(accion === 'confirmar'
        ? 'Evidencia confirmada por el gestor.'
        : accion === 'rechazar'
          ? 'Propuesta rechazada; ya no cuenta como evidencia.'
          : 'Vinculación retirada; se ha recalculado el checklist.')
    } catch (e) {
      setError(obtenerDetalleError(e) ?? 'No se ha podido actualizar la evidencia.')
      try {
        const actualizado = await obtenerChecklist(autonomoId, obligacionId)
        setDetalle(actualizado)
        onActualizado(actualizado.obligacion)
      } catch {
        // Se conserva el error de la decisión original.
      }
    } finally {
      setProcesando(null)
    }
  }

  async function abrirDocumento(vinculo: VinculoEvidenciaChecklist) {
    const ventana = window.open('', '_blank')
    if (!ventana) {
      setError('Permite las ventanas emergentes para abrir el documento vinculado.')
      return
    }

    setAbriendoDocumentoId(vinculo.id); setError('')
    try {
      const archivo = await obtenerOriginal(vinculo.documentoId)
      const url = URL.createObjectURL(archivo)
      ventana.location.href = url
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      ventana.close()
      setError(obtenerDetalleError(e) ?? 'No se ha podido abrir el documento vinculado.')
    } finally {
      setAbriendoDocumentoId(null)
    }
  }

  const o = detalle?.obligacion
  const porcentaje = detalle && detalle.totalObligatorios > 0
    ? Math.round(detalle.obligatoriosConfirmados * 100 / detalle.totalObligatorios)
    : 0
  const limite = o ? partesFecha(o.fechaPrevista) : null

  return (
    <section className="rounded-[24px] border border-borde bg-tarjeta p-6 shadow-tarjeta" aria-label="Detalle de obligación">
      <div className="flex flex-wrap items-center gap-3 border-b border-borde pb-4">
        {onVolver && (
          <button type="button" onClick={onVolver} aria-label="Volver al resumen del checklist" className="grid size-9 shrink-0 place-items-center rounded-control bg-fondo text-tinta hover:bg-borde"><ChevronLeft className="size-5" /></button>
        )}
        <h2 className="min-w-0 flex-1 text-lg font-bold text-tinta">{o ? `Modelo ${o.modelo}` : 'Obligación'}</h2>
        {o && <span className={`${onAbrirChat ? 'mr-auto' : 'ml-auto'} text-xs text-texto-suave`}>{o.periodo} · {o.ejercicio}</span>}
        {onAbrirChat && <button type="button" onClick={evento => onAbrirChat(evento.currentTarget)} className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pastilla border border-borde bg-fondo px-3 text-xs font-semibold text-tinta hover:bg-borde"><MessageCircle className="size-4" aria-hidden="true" />Chat con mi asesor</button>}
      </div>
      {error && <p role="alert" className="mt-4 rounded-control bg-error-fondo p-3 text-sm text-error">{error}</p>}
      {mensaje && <p role="status" className="mt-4 rounded-control bg-ok-fondo p-3 text-sm text-ok">{mensaje}</p>}
      {!o || !detalle || !limite ? (
        <p role="status" className="py-6 text-sm text-texto-suave">Cargando checklist…</p>
      ) : (
        <>
          <div className="border-b border-borde py-4">
            <p className="font-semibold text-tinta">{o.nombre}</p>
            <p className="mt-0.5 text-[13px] text-texto-suave">Fecha límite · {limite.dia} de {MESES[limite.mes]} de {limite.anio}</p>
          </div>
          <div className="border-b border-borde py-4">
            <p className="font-semibold text-tinta">Estado de presentación</p>
            <p className="mt-0.5 text-[13px] text-texto-suave">{detalle.obligatoriosConfirmados}/{detalle.totalObligatorios} documentos obligatorios confirmados</p>
            <div role="progressbar" aria-label="Progreso de elementos obligatorios" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} className="mt-3 h-1.5 overflow-hidden rounded-full bg-borde">
              <div className="h-full rounded-full bg-acento transition-all" style={{ width: `${porcentaje}%` }} />
            </div>
            {o.estado === 'LISTA' && <p className="mt-3 rounded-control bg-ok-fondo p-3 text-xs text-ok">Lista: todos los elementos obligatorios están confirmados. No significa que se haya presentado; GESTIO no envía información a la AEAT.</p>}
            {o.estado === 'PRESENTADA' && <p className="mt-3 rounded-control bg-fondo p-3 text-xs text-texto-suave">Obligación presentada: el checklist es de solo lectura. GESTIO no envía declaraciones a la AEAT.</p>}
          </div>

          <ul className="divide-y divide-borde">
            {detalle.elementos.map(elemento => {
              const evidenciaConfirmada = elemento.evidencias.some(e => e.estado === 'CONFIRMADA')
              const estado = ESTADO_ELEMENTO[elemento.estado]
              return (
                <li key={elemento.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-tinta">
                      {elemento.descripcion}
                      {!elemento.obligatorio && <span className="ml-2 rounded bg-fondo px-1.5 py-0.5 align-middle text-[9px] font-medium uppercase text-texto-suave">Opcional</span>}
                    </p>
                    <span className={`shrink-0 rounded-pastilla px-2.5 py-0.5 text-[11px] font-semibold ${estado.clase}`}>{estado.texto}</span>
                  </div>
                  <p className="mt-1 text-xs text-texto-suave">{textoEstado(elemento)}</p>

                  {o.estado !== 'PRESENTADA' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {esGestor ? (
                        <button
                          type="button"
                          className={elemento.estado === 'CONFIRMADO' ? botonPastilla : 'inline-flex items-center justify-center rounded-pastilla bg-tinta px-4 py-2 text-xs font-semibold text-white hover:bg-tinta-hover disabled:opacity-50'}
                          disabled={procesando !== null || (elemento.estado === 'CONFIRMADO' && evidenciaConfirmada)}
                          title={elemento.estado === 'CONFIRMADO' && evidenciaConfirmada ? 'Retira primero la evidencia confirmada.' : undefined}
                          onClick={() => void cambiar(elemento, elemento.estado === 'CONFIRMADO' ? 'pendiente' : 'confirmar')}
                        >
                          {procesando === elemento.id ? 'Guardando…' : elemento.estado === 'CONFIRMADO' ? 'A pendiente' : 'Confirmar'}
                        </button>
                      ) : elemento.estado !== 'CONFIRMADO' && (
                        <>
                          {elemento.estado === 'PENDIENTE' && <Link to="/autonomo/buzon" className="inline-flex items-center justify-center rounded-pastilla bg-tinta px-4 py-2 text-xs font-semibold text-white hover:bg-tinta-hover">Subir al Buzón</Link>}
                          <button type="button" className={botonPastilla} disabled={procesando !== null} onClick={() => void cambiar(elemento, elemento.estado === 'APORTADO' ? 'desmarcar' : 'marcar')}>
                            {procesando === elemento.id ? 'Guardando…' : elemento.estado === 'APORTADO' ? 'Desmarcar' : 'Marcar aportado'}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {elemento.evidencias.length > 0 && (
                    <div className="mt-3 space-y-3">
                      {elemento.evidencias.map(vinculo => {
                        const propuesta = vinculo.estado === 'PROPUESTA'
                        const confirmada = vinculo.estado === 'CONFIRMADA'
                        const colores = propuesta ? 'border-acento/30 bg-acento-suave text-tinta' : confirmada ? 'border-ok/30 bg-ok-fondo/60 text-tinta' : 'border-borde bg-fondo text-texto-suave'
                        return (
                          <article key={vinculo.id} className={`rounded-[14px] border p-3 ${colores}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="flex items-center gap-1.5 text-xs font-bold">
                                {propuesta
                                  ? <><Sparkles className="size-3.5" aria-hidden="true" /> Propuesta de GESTIO · pendiente de confirmación</>
                                  : confirmada
                                    ? <><CheckCircle2 className="size-3.5" aria-hidden="true" /> Evidencia documental verificada</>
                                    : <><X className="size-3.5" aria-hidden="true" /> {vinculo.estado === 'RECHAZADA' ? 'Propuesta rechazada' : 'Vinculación retirada'}</>}
                              </p>
                              <span className="rounded-pastilla bg-white/70 px-2 py-0.5 text-[10px] font-semibold">{vinculo.estado}</span>
                            </div>
                            <button type="button" disabled={abriendoDocumentoId === vinculo.id} onClick={() => void abrirDocumento(vinculo)} className="mt-2 inline-flex items-center gap-1.5 text-left text-xs font-semibold underline underline-offset-2 disabled:opacity-60">
                              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                              {abriendoDocumentoId === vinculo.id ? 'Abriendo documento…' : vinculo.nombreArchivo}
                              <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                            </button>
                            <p className="mt-1 text-[11px] opacity-80">
                              Categoría {vinculo.categoriaDocumento}
                              {vinculo.fechaEmision && ` · emitido el ${formatearFecha(`${vinculo.fechaEmision}T12:00:00`)}`}
                              {' · coincidencia por categoría y periodo'}
                            </p>
                            {confirmada && vinculo.confirmadaPor && vinculo.fechaConfirmacion && (
                              <p className="mt-1 text-[11px] font-medium">Confirmada por {vinculo.confirmadaPor} · {formatearFechaHora(vinculo.fechaConfirmacion)}</p>
                            )}
                            <details className="mt-2 text-[11px] opacity-80">
                              <summary className="cursor-pointer">Historial de evidencia ({vinculo.historial.length})</summary>
                              <ol className="mt-1 space-y-1 pl-4">
                                {vinculo.historial.map(c => <li key={c.id}>{c.usuario} · {c.estadoAnterior ? `${c.estadoAnterior} → ` : ''}{c.estadoNuevo} · {formatearFechaHora(c.fecha)}</li>)}
                              </ol>
                            </details>
                            {esGestor && o.estado !== 'PRESENTADA' && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {propuesta && <>
                                  <button type="button" className="rounded-pastilla bg-acento px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50" disabled={procesando !== null} onClick={() => void cambiarEvidencia(vinculo, 'confirmar')}>
                                    {procesando === vinculo.id ? 'Guardando…' : 'Confirmar evidencia'}
                                  </button>
                                  <button type="button" className="rounded-pastilla border border-acento/40 bg-white px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50" disabled={procesando !== null} onClick={() => void cambiarEvidencia(vinculo, 'rechazar')}>Rechazar</button>
                                </>}
                                {confirmada && <button type="button" className="inline-flex items-center gap-1 rounded-pastilla border border-ok/40 bg-white px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50" disabled={procesando !== null} onClick={() => void cambiarEvidencia(vinculo, 'retirar')}>
                                  <RotateCcw className="size-3" aria-hidden="true" /> Retirar evidencia
                                </button>}
                              </div>
                            )}
                          </article>
                        )
                      })}
                    </div>
                  )}

                  {elemento.historial.length > 0 && (
                    <details className="mt-2 text-xs text-texto-suave">
                      <summary className="cursor-pointer">Historial ({elemento.historial.length})</summary>
                      <ol className="mt-2 space-y-2 pl-4">
                        {elemento.historial.map(c => (
                          <li key={c.id}>{c.usuario} · {c.estadoAnterior} → {c.estadoNuevo} · {formatearFechaHora(c.fecha)} ({c.origen === 'GESTOR' ? 'revisión del gestor' : c.origen === 'VINCULACION_EVIDENCIA' ? 'evidencia documental' : 'marca manual'})</li>
                        ))}
                      </ol>
                    </details>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-[11px] text-texto-suave">{detalle.avisoPlantilla} {detalle.avisoFechas}; no se presentan declaraciones a la AEAT.</p>
        </>
      )}
    </section>
  )
}

function textoEstado(elemento: ElementoChecklist): string {
  if (elemento.estado === 'CONFIRMADO' && elemento.origen === 'VINCULACION_EVIDENCIA') {
    return `Confirmado por evidencia documental · ${elemento.usuarioUltimoCambio ?? 'gestor'} · ${elemento.fechaUltimoCambio ? formatearFechaHora(elemento.fechaUltimoCambio) : ''}`
  }
  if (elemento.estado === 'CONFIRMADO') return `Confirmado · revisión del gestor ${elemento.usuarioUltimoCambio ?? ''} · ${elemento.fechaUltimoCambio ? formatearFechaHora(elemento.fechaUltimoCambio) : ''}`
  if (elemento.estado === 'APORTADO') return `Aportado, pendiente de revisión · marca manual de ${elemento.usuarioUltimoCambio ?? ''} · ${elemento.fechaUltimoCambio ? formatearFechaHora(elemento.fechaUltimoCambio) : ''}`
  if (elemento.origen === 'GESTOR') return `Pendiente · devuelto por ${elemento.usuarioUltimoCambio ?? 'el gestor'} · ${elemento.fechaUltimoCambio ? formatearFechaHora(elemento.fechaUltimoCambio) : ''}`
  return 'Pendiente'
}
