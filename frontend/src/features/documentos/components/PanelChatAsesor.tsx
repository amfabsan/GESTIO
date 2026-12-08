import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Info, Upload, X } from 'lucide-react'
import { useVinculacionActiva } from '../../inicio/hooks/useResumenInicio'
import { obtenerIniciales } from '../../../utils/usuarios'
import type { ObligacionFiscal } from '../../obligaciones/obligacionesApi'
import { estadoVencimiento, nombreTrimestre } from '../../obligaciones/estadoObligacion'

export function PanelChatAsesor({ obligacion, contexto, onCerrar }: { obligacion?: ObligacionFiscal; contexto: string; onCerrar: () => void }) {
  const asesoria = useVinculacionActiva()
  const cerrar = useRef<HTMLButtonElement>(null)
  const nombre = asesoria.datos ? asesoria.datos.nombreAsesoria ?? `Asesoría ${asesoria.datos.codigoAsesoria}` : null

  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => { if (evento.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPulsar)
    cerrar.current?.focus()
    return () => window.removeEventListener('keydown', alPulsar)
  }, [onCerrar])

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/40" onMouseDown={evento => { if (evento.target === evento.currentTarget) onCerrar() }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="titulo-chat-asesor" className="flex h-full w-full flex-col overflow-y-auto bg-tarjeta shadow-2xl sm:max-w-[420px]">
        <header className="flex items-center gap-3 border-b border-borde px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento" aria-hidden="true">{nombre ? obtenerIniciales(nombre) : '?'}</span>
          <div className="min-w-0 flex-1">
            <h2 id="titulo-chat-asesor" className="truncate font-bold text-tinta">{nombre ?? (asesoria.cargando ? 'Cargando…' : 'Sin asesoría vinculada')}</h2>
            <p className="text-xs text-texto-suave">Tu asesoría</p>
          </div>
          <button ref={cerrar} type="button" onClick={onCerrar} aria-label="Cerrar el chat" className="grid size-9 shrink-0 place-items-center rounded-control bg-fondo text-tinta hover:bg-borde"><X className="size-5" /></button>
        </header>
        <p className="flex items-center gap-2 bg-fondo px-5 py-2 text-xs text-texto-suave"><Info className="size-3.5 shrink-0" aria-hidden="true" />{contexto}</p>

        <div className="flex flex-1 flex-col gap-5 p-5">
          {obligacion ? (
            <section aria-label="Obligación seleccionada" className="rounded-[20px] border border-borde bg-tarjeta p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-texto-suave">Obligación seleccionada</p>
                  <h3 className="mt-1 font-bold text-tinta">Modelo {obligacion.modelo} · {obligacion.nombre}</h3>
                  <p className="mt-1 text-sm text-texto-suave">{nombreTrimestre(obligacion.periodo)} · {obligacion.ejercicio}</p>
                </div>
                <span className={`shrink-0 rounded-pastilla px-2.5 py-1 text-[11px] font-semibold ${estadoVencimiento(obligacion).clase}`}>
                  {estadoVencimiento(obligacion).texto}
                </span>
              </div>
              <p className="mt-3 text-xs text-texto-suave">{obligacion.obligatoriosConfirmados}/{obligacion.totalObligatorios} documentos obligatorios confirmados</p>
              <Link to="/autonomo/buzon" className="mt-4 inline-flex h-10 items-center gap-2 rounded-pastilla bg-tinta px-4 text-sm font-semibold text-white hover:bg-tinta-hover">
                <Upload className="size-4" aria-hidden="true" /> Subir al Buzón
              </Link>
            </section>
          ) : (
            <p className="rounded-control bg-fondo p-4 text-sm text-texto-suave">Selecciona una obligación para consultar su contexto en el chat.</p>
          )}
          <section aria-label="Disponibilidad de la conversación" className="rounded-[20px] border border-borde bg-fondo p-4">
            <h3 className="font-semibold text-tinta">Conversación no disponible</h3>
            <p className="mt-2 text-sm leading-6 text-texto-suave">PB-19 solo permite conversaciones vinculadas a documentos del Buzón. Aún no admite conversaciones sobre obligaciones fiscales, por lo que no se pueden enviar mensajes desde este contexto.</p>
          </section>
        </div>
      </aside>
    </div>
  )
}
