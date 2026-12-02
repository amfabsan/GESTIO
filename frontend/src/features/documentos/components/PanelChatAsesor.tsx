import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Info, X } from 'lucide-react'
import { useAuth } from '../../../context/useAuth'
import { useVinculacionActiva } from '../../inicio/hooks/useResumenInicio'
import { useConversaciones } from '../hooks/useConversaciones'
import { ConversacionDocumento } from './ConversacionDocumento'
import { ListaConversaciones } from './ListaConversaciones'
import { obtenerIniciales } from '../../../utils/usuarios'

// Panel lateral del Figma «Calendario_Chat». El backend solo tiene conversaciones sobre documentos, así que el panel
// lista esas conversaciones y abre su hilo; solo hay un hilo vivo a la vez (el sondeo es el mismo que en Mensajes).
export function PanelChatAsesor({ contexto, onCerrar }: { contexto: string; onCerrar: () => void }) {
  const { perfilActivo } = useAuth()
  const asesoria = useVinculacionActiva()
  const consulta = useConversaciones(perfilActivo?.id)
  const [abierta, setAbierta] = useState<string | null>(null)
  const nombre = asesoria.datos ? asesoria.datos.nombreAsesoria ?? `Asesoría ${asesoria.datos.codigoAsesoria}` : null
  const conversacion = consulta?.datos.find(c => c.documentoId === abierta)

  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => { if (evento.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [onCerrar])

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/40" onMouseDown={evento => { if (evento.target === evento.currentTarget) onCerrar() }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="titulo-chat-asesor" className="flex h-full w-full max-w-[420px] flex-col bg-tarjeta shadow-2xl">
        <header className="flex items-center gap-3 border-b border-borde px-5 py-4">
          {abierta ? (
            <button type="button" onClick={() => setAbierta(null)} aria-label="Volver a las conversaciones" className="grid size-9 shrink-0 place-items-center rounded-control bg-fondo text-tinta hover:bg-borde"><ChevronLeft className="size-5" /></button>
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento" aria-hidden="true">{nombre ? obtenerIniciales(nombre) : '?'}</span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id="titulo-chat-asesor" className="truncate font-bold text-tinta">{abierta ? conversacion?.nombreArchivo ?? 'Conversación' : nombre ?? (asesoria.cargando ? 'Cargando…' : 'Sin asesoría vinculada')}</h2>
            <p className="text-xs text-texto-suave">{abierta ? nombre ?? 'Tu asesoría' : 'Tu asesoría'}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar el chat" className="grid size-9 shrink-0 place-items-center rounded-control bg-fondo text-tinta hover:bg-borde"><X className="size-5" /></button>
        </header>
        <p className="flex items-center gap-2 bg-fondo px-5 py-2 text-xs text-texto-suave"><Info className="size-3.5 shrink-0" aria-hidden="true" />{contexto} · las conversaciones son sobre documentos del Buzón</p>

        <div className="flex min-h-0 flex-1 flex-col p-5">
          {abierta ? (
            <ConversacionDocumento key={abierta} documentoId={abierta} claseLista="min-h-0 flex-1" />
          ) : !consulta ? (
            <p className="text-sm text-texto-suave">Cargando conversaciones…</p>
          ) : consulta.error ? (
            <p role="alert" className="text-sm text-error">{consulta.error}</p>
          ) : consulta.datos.length === 0 ? (
            <div className="m-auto max-w-xs text-center text-sm text-texto-suave">
              <p>Todavía no tienes conversaciones con tu asesoría.</p>
              <p className="mt-1">Se abren desde un documento del Buzón, en «Aclaraciones del documento».</p>
              <Link to="/autonomo/buzon" className="mt-4 inline-flex h-10 items-center rounded-pastilla bg-tinta px-5 font-semibold text-white hover:bg-tinta-hover">Ir al Buzón</Link>
            </div>
          ) : (
            <div className="min-h-0 overflow-y-auto">
              <ListaConversaciones
                conversaciones={consulta.datos}
                usuarioId={perfilActivo?.id}
                renderEnlace={(c, contenido, clase) => <button type="button" className={clase} onClick={() => setAbierta(c.documentoId)}>{contenido}</button>}
              />
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
