import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { useAuth } from '../../../context/useAuth'
import { obtenerDetalleError } from '../../../services/apiClient'
import { formatearFecha } from '../../../utils/formato'
import { enviarMensaje, EVENTO_CONVERSACIONES, marcarMensajesLeidos, obtenerMensajes, type MensajeDocumento } from '../mensajesApi'

const LIMITE = 1000

export function AclaracionesDocumento({ documentoId, abrir = false }: { documentoId: string; abrir?: boolean }) {
    const [abierto, setAbierto] = useState(abrir)
    return (
        <details open={abierto} onToggle={evento => setAbierto(evento.currentTarget.open)} className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-violet-700">Aclaraciones del documento</summary>
            {abierto && <div className="mt-3"><ConversacionDocumento documentoId={documentoId} /></div>}
        </details>
    )
}

// `claseLista` fija el alto de la lista de mensajes: por defecto el de Buzón y bandeja; Mensajes y el panel
// de chat del Calendario la estiran para ocupar su tarjeta.
export function ConversacionDocumento({ documentoId, claseLista }: { documentoId: string; claseLista?: string }) {
    const { perfilActivo } = useAuth()
    return <Hilo key={`${perfilActivo?.id}/${documentoId}`} documentoId={documentoId} usuarioId={perfilActivo?.id} claseLista={claseLista} />
}

// Separador de día con la misma fecha local que la hora mostrada bajo cada burbuja.
function etiquetaDia(iso: string) {
    const fecha = new Date(iso)
    const hoy = new Date()
    const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1)
    if (fecha.toDateString() === hoy.toDateString()) return 'Hoy'
    if (fecha.toDateString() === ayer.toDateString()) return 'Ayer'
    return formatearFecha(iso)
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

function Hilo({ documentoId, usuarioId, claseLista = 'max-h-96 min-h-28' }: { documentoId: string; usuarioId?: string; claseLista?: string }) {
    const [mensajes, setMensajes] = useState<MensajeDocumento[]>()
    const [texto, setTexto] = useState('')
    const [error, setError] = useState('')
    const [errorCarga, setErrorCarga] = useState('')
    const [enviando, setEnviando] = useState(false)
    const [version, setVersion] = useState(0)
    const lista = useRef<HTMLDivElement>(null)
    const campo = useId()
    const ultimo = mensajes?.at(-1)?.id

    useEffect(() => {
        const controller = new AbortController()
        const leidos = new Set<string>()
        let actualizando = false
        async function actualizar() {
            if (actualizando) return
            actualizando = true
            try {
                const datos = await obtenerMensajes(documentoId, controller.signal)
                if (controller.signal.aborted) return
                setMensajes(datos)
                setErrorCarga('')
                if (document.visibilityState !== 'visible') return
                const recibidos = datos.filter(m => m.autorId !== usuarioId && !leidos.has(m.id)).map(m => m.id)
                if (recibidos.length) {
                    // Si falla la confirmación de lectura, se reintenta en la siguiente consulta.
                    void marcarMensajesLeidos(documentoId, recibidos, controller.signal)
                        .then(() => recibidos.forEach(id => leidos.add(id)))
                        .catch(() => undefined)
                }
            } catch (excepcion) {
                if (!controller.signal.aborted) {
                    setMensajes(undefined)
                    setErrorCarga(obtenerDetalleError(excepcion) ?? 'No se pudo cargar la conversación.')
                }
            } finally {
                actualizando = false
            }
        }

        void actualizar()
        const intervalo = window.setInterval(actualizar, 5000)
        return () => {
            controller.abort()
            window.clearInterval(intervalo)
        }
    }, [documentoId, usuarioId, version])

    useEffect(() => {
        if (lista.current) lista.current.scrollTop = lista.current.scrollHeight
    }, [ultimo])

    async function enviar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault()
        if (enviando) return
        if (!texto.trim() || texto.length > LIMITE) {
            setError('Escribe un mensaje de entre 1 y 1.000 caracteres.')
            return
        }

        setError('')
        setEnviando(true)
        try {
            const mensaje = await enviarMensaje(documentoId, texto)
            setMensajes(actuales => [...(actuales ?? []), mensaje])
            setTexto('')
            setVersion(actual => actual + 1)
            window.dispatchEvent(new Event(EVENTO_CONVERSACIONES))
        } catch (excepcion) {
            setError(obtenerDetalleError(excepcion) ?? 'No se pudo enviar el mensaje.')
        } finally {
            setEnviando(false)
        }
    }

    return (
        <section aria-label="Conversación del documento" className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <div ref={lista} role="log" aria-label="Mensajes" className={`${claseLista} overflow-y-auto pr-1`}>
                {errorCarga && <p role="alert" className="text-sm text-error">{errorCarga}</p>}
                {!mensajes && !errorCarga && <p className="text-sm text-texto-suave">Cargando mensajes…</p>}
                {mensajes?.length === 0 && <p className="text-sm text-texto-suave">Todavía no hay mensajes sobre este documento.</p>}
                <ol className="flex flex-col gap-3">
                    {mensajes?.map((mensaje, indice) => {
                        const propio = mensaje.autorId === usuarioId
                        const dia = etiquetaDia(mensaje.fecha)
                        const nuevoDia = indice === 0 || etiquetaDia(mensajes[indice - 1].fecha) !== dia
                        return (
                            <li key={mensaje.id} className="flex flex-col">
                                {nuevoDia && <span className="mx-auto mb-2 rounded-pastilla bg-fondo px-3 py-0.5 text-[11px] font-medium text-texto-suave">{dia}</span>}
                                <div className={`max-w-[80%] ${propio ? 'self-end text-right' : 'self-start'}`}>
                                    <p className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-left text-sm [overflow-wrap:anywhere] ${propio ? 'bg-acento text-white' : 'bg-fondo text-tinta'}`}>
                                        {mensaje.contenido}
                                    </p>
                                    <p className="mt-1 px-1 text-[11px] text-texto-suave">
                                        {propio ? '' : `${mensaje.autor} · `}<time dateTime={mensaje.fecha}>{hora(mensaje.fecha)}</time>
                                    </p>
                                </div>
                            </li>
                        )
                    })}
                </ol>
            </div>
            {mensajes && <form onSubmit={enviar} className="shrink-0 space-y-1">
                <label htmlFor={campo} className="sr-only">Mensaje</label>
                <div className="flex items-end gap-2">
                    <textarea id={campo} rows={1} placeholder="Escribe un mensaje…" value={texto}
                        readOnly={enviando} aria-describedby={`${campo}-limite`} aria-invalid={Boolean(error)}
                        onChange={evento => { setTexto(evento.target.value); setError('') }}
                        className="max-h-32 min-h-11 min-w-40 flex-1 resize-y rounded-[22px] border border-acento/50 bg-white px-4 py-2.5 text-sm text-tinta outline-none focus:border-acento focus:ring-2 focus:ring-acento/15" />
                    <button type="submit" disabled={enviando}
                        className="flex h-11 shrink-0 items-center gap-2 rounded-pastilla bg-acento px-5 text-sm font-semibold text-white transition-colors hover:bg-acento-hover disabled:opacity-60">
                        <Send aria-hidden="true" size={16} /> {enviando ? 'Enviando…' : 'Enviar'}
                    </button>
                </div>
                <p id={`${campo}-limite`} className={`px-1 text-[11px] ${texto.length > LIMITE ? 'text-error' : 'text-texto-suave'}`}>
                    {texto.length} / 1.000 caracteres
                </p>
                {error && <p role="alert" className="text-sm text-error">{error}</p>}
            </form>}
        </section>
    )
}
