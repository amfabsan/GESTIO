import type { ReactNode } from 'react'
import { FileText } from 'lucide-react'
import type { ConversacionDocumento } from '../mensajesApi'
import { formatearFecha } from '../../../utils/formato'
import { obtenerIniciales } from '../../../utils/usuarios'

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

// «12:14» si es de hoy, «Ayer», el día de la semana si es de esta semana y la fecha si es anterior.
function cuandoRelativo(iso: string) {
  const fecha = new Date(iso)
  const hoy = new Date()
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()
  const dias = Math.floor((inicioHoy - new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()).getTime()) / 86_400_000)
  if (dias <= 0) return fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (dias === 1) return 'Ayer'
  if (dias < 7) return DIAS[fecha.getDay()]
  return formatearFecha(iso).slice(0, 6)
}

type Props = {
  conversaciones: ConversacionDocumento[]
  usuarioId?: string
  seleccionada?: string
  // Mensajes navega con un enlace; el panel del Calendario solo cambia de estado.
  renderEnlace: (conversacion: ConversacionDocumento, contenido: ReactNode, clase: string, actual: boolean) => ReactNode
}

// Fila de conversación del Figma «Mensajes». El avatar es el del interlocutor cuando el último mensaje es suyo;
// si es tuyo, el contrato no dice quién responde, así que se muestra el icono del documento en vez de inventarlo.
export function ListaConversaciones({ conversaciones, usuarioId, seleccionada, renderEnlace }: Props) {
  return (
    <ul className="space-y-1">
      {conversaciones.map(c => {
        const propio = c.ultimoMensaje.autorId === usuarioId
        const actual = seleccionada === c.documentoId
        const contenido = (
          <>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento" aria-hidden="true">
              {propio ? <FileText className="size-4" /> : obtenerIniciales(c.ultimoMensaje.autor) || '?'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-tinta">{c.nombreArchivo}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-texto-suave">
                  <time dateTime={c.ultimoMensaje.fecha}>{cuandoRelativo(c.ultimoMensaje.fecha)}</time>
                  {c.sinLeer > 0 && <span className="size-2 rounded-full bg-acento" aria-label={`${c.sinLeer} sin leer`} />}
                </span>
              </span>
              <span className={`mt-0.5 block truncate text-xs ${c.sinLeer > 0 ? 'font-medium text-tinta' : 'text-texto-suave'}`}>
                {propio ? 'Tú' : c.ultimoMensaje.autor}: {c.ultimoMensaje.contenido}
              </span>
            </span>
          </>
        )
        return (
          <li key={c.documentoId}>
            {renderEnlace(c, contenido, `flex w-full items-start gap-3 rounded-[14px] px-3 py-3 text-left transition-colors ${actual ? 'bg-acento-suave/70' : 'hover:bg-fondo'}`, actual)}
          </li>
        )
      })}
    </ul>
  )
}
