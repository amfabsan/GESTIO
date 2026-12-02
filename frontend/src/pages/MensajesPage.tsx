import { useEffect, useState } from 'react'
import { FileText, MessageCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { ConversacionDocumento } from '../features/documentos/components/ConversacionDocumento'
import { EstadoBadge } from '../features/documentos/components/EstadoBadge'
import { ListaConversaciones } from '../features/documentos/components/ListaConversaciones'
import { useConversaciones } from '../features/documentos/hooks/useConversaciones'
import { rutaConversacion } from '../features/documentos/mensajesApi'
import { apiClient } from '../services/apiClient'
import type { Documento } from '../types/documentos'

// Figma «Mensajes». Las conversaciones son siempre sobre un documento: el backend no tiene chat por factura
// o por obligación, así que los filtros son los reales (Todas / Sin leer).
const tarjeta = 'rounded-[30px] border border-borde bg-tarjeta shadow-tarjeta'

export function MensajesPage() {
    const { perfilActivo, esGestor } = useAuth()
    const { documentoId } = useParams()
    const consulta = useConversaciones(perfilActivo?.id)
    const [soloSinLeer, setSoloSinLeer] = useState(false)
    const conversaciones = consulta?.datos ?? []
    const sinLeer = conversaciones.filter(c => c.sinLeer > 0).length
    const visibles = soloSinLeer ? conversaciones.filter(c => c.sinLeer > 0) : conversaciones

    return (
        <div className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]">
            <div className="mx-auto max-w-[1160px]">
                <h1 className="text-[34px] font-bold leading-tight sm:text-[40px]">Mensajes</h1>
                <p className="mt-1 text-lg font-medium text-texto-gris">Habla con {esGestor ? 'tus clientes' : 'tu asesoría'} sobre los documentos del Buzón</p>

                <div className="mt-8 grid gap-7 lg:h-[calc(100dvh-230px)] lg:min-h-[520px] lg:grid-cols-[minmax(17rem,380px)_minmax(0,1fr)]">
                    <section aria-labelledby="titulo-conversaciones" className={`${tarjeta} flex min-h-0 min-w-0 flex-col p-5`}>
                        <div className="flex items-center gap-3.5">
                            <span className="grid size-[42px] shrink-0 place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true"><MessageCircle className="size-5" /></span>
                            <div>
                                <h2 id="titulo-conversaciones" className="text-lg font-bold">Conversaciones</h2>
                                <p className="text-xs text-texto-suave">Sobre documentos del Buzón</p>
                            </div>
                        </div>
                        <div className="my-4 flex flex-wrap gap-2 border-b border-borde pb-4" aria-label="Filtrar conversaciones">
                            {[false, true].map(filtro => (
                                <button type="button" key={String(filtro)} aria-pressed={soloSinLeer === filtro}
                                    onClick={() => setSoloSinLeer(filtro)}
                                    className="rounded-pastilla border border-borde bg-white px-3.5 py-1.5 text-xs font-semibold text-tinta transition-colors hover:bg-fondo aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white">
                                    {filtro ? `Sin leer (${sinLeer})` : `Todas (${conversaciones.length})`}
                                </button>
                            ))}
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {!consulta && <p className="text-sm text-texto-suave">Cargando conversaciones…</p>}
                            {consulta?.error && <p role="alert" className="text-sm text-error">{consulta.error}</p>}
                            {consulta && !consulta.error && !visibles.length && (
                                <p className="text-sm text-texto-suave">{soloSinLeer ? 'No hay conversaciones sin leer.' : 'Abre un documento para iniciar una conversación.'}</p>
                            )}
                            <ListaConversaciones
                                conversaciones={visibles}
                                usuarioId={perfilActivo?.id}
                                seleccionada={documentoId}
                                renderEnlace={(c, contenido, clase, actual) => (
                                    <Link to={rutaConversacion(c.documentoId)} aria-current={actual ? 'page' : undefined} className={clase}>{contenido}</Link>
                                )}
                            />
                        </div>
                    </section>
                    <section className={`${tarjeta} flex min-h-[420px] min-w-0 flex-col p-5 lg:min-h-0`} aria-label="Conversación">
                        {documentoId
                            ? <DetalleConversacion key={`${perfilActivo?.id}/${documentoId}`} id={documentoId} esGestor={esGestor} />
                            : <p className="m-auto text-sm text-texto-suave">Selecciona una conversación.</p>}
                    </section>
                </div>
            </div>
        </div>
    )
}

function DetalleConversacion({ id, esGestor }: { id: string; esGestor: boolean }) {
    const [documento, setDocumento] = useState<Documento>()
    const [error, setError] = useState(false)

    useEffect(() => {
        const controller = new AbortController()
        apiClient.get<Documento>(`/documentos/${id}`, { signal: controller.signal })
            .then(({ data }) => setDocumento(data))
            .catch(() => { if (!controller.signal.aborted) setError(true) })
        return () => controller.abort()
    }, [id])

    if (error) return <p role="alert" className="text-sm text-error">No se pudo abrir el documento.</p>
    if (!documento) return <p className="text-sm text-texto-suave">Cargando documento…</p>

    const bandeja = esGestor ? '/gestor/bandeja-validacion' : '/autonomo/buzon'
    return (
        <>
            <header className="mb-4 flex flex-wrap items-center gap-3 border-b border-borde pb-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-acento-suave text-acento" aria-hidden="true"><FileText className="size-5" /></span>
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold">{documento.nombreArchivo}</h2>
                    <p className="text-xs text-texto-suave">{documento.usuario}</p>
                </div>
                <EstadoBadge estado={documento.estado} />
                <Link to={`${bandeja}?documento=${id}`} className="rounded-pastilla bg-fondo px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-borde">Ver documento</Link>
            </header>
            <ConversacionDocumento documentoId={id} claseLista="min-h-40 flex-1" />
        </>
    )
}
