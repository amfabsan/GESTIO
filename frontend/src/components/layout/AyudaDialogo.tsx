import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { CircleHelp, X } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { useVinculacionActiva } from '../../features/inicio/hooks/useResumenInicio'
import { obtenerIniciales } from '../../utils/usuarios'

const RESPUESTAS = [
  {
    pregunta: '¿GESTIO envía mis facturas a la AEAT?',
    respuesta: 'No. La facturación disponible tiene finalidad académica y no envía facturas ni declaraciones a la AEAT.',
  },
  {
    pregunta: '¿Las fechas del calendario son oficiales?',
    respuesta: 'No. El calendario se basa en un catálogo académico orientativo. Comprueba los plazos oficiales antes de actuar.',
  },
  {
    pregunta: '¿Cómo subo y reviso documentos?',
    respuesta: 'Súbelos desde el Buzón. Allí podrás consultar su estado; las correcciones y la validación se realizan en el flujo de revisión correspondiente.',
  },
  {
    pregunta: '¿Puedo recibir documentos por WhatsApp?',
    respuesta: 'La recepción por WhatsApp depende de que esa función esté disponible en GESTIO. Esta ayuda no envía ni vincula documentos.',
  },
]

export function AyudaDialogo({ onCerrar, onNavegar }: { onCerrar: () => void; onNavegar: () => void }) {
  const { esGestor } = useAuth()
  const dialogo = useRef<HTMLElement>(null)

  useEffect(() => {
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogo.current?.querySelector<HTMLButtonElement>('[data-cerrar-ayuda]')?.focus()
    return () => { document.body.style.overflow = overflowAnterior }
  }, [])

  function gestionarTeclado(evento: ReactKeyboardEvent<HTMLElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      evento.stopPropagation()
      onCerrar()
      return
    }

    if (evento.key !== 'Tab' || !dialogo.current) return
    const elementos = Array.from(dialogo.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
    )).filter(elemento => !elemento.hasAttribute('hidden') && elemento.getClientRects().length > 0)
    if (!elementos.length) return

    const primero = elementos[0]
    const ultimo = elementos[elementos.length - 1]
    if (evento.shiftKey && document.activeElement === primero) {
      evento.preventDefault()
      ultimo.focus()
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault()
      primero.focus()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/50 p-0 sm:items-center sm:p-4"
      onMouseDown={evento => { if (evento.target === evento.currentTarget) onCerrar() }}
    >
      <section
        ref={dialogo}
        id="dialogo-ayuda"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-ayuda"
        aria-describedby="descripcion-ayuda"
        onKeyDown={gestionarTeclado}
        className="flex max-h-[92dvh] w-full max-w-[600px] flex-col overflow-y-auto rounded-t-[24px] bg-tarjeta p-5 shadow-2xl sm:rounded-[24px] sm:p-7"
      >
        <header className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-acento" aria-hidden="true">
            <CircleHelp className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="titulo-ayuda" className="text-xl font-bold text-tinta">¿En qué te ayudamos?</h2>
            <p id="descripcion-ayuda" className="mt-1 text-sm text-texto-suave">Respuestas rápidas para usar GESTIO.</p>
          </div>
          <button
            type="button"
            data-cerrar-ayuda
            onClick={onCerrar}
            aria-label="Cerrar ayuda"
            className="grid size-10 shrink-0 place-items-center rounded-control bg-fondo text-tinta hover:bg-borde"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="mt-5 space-y-3">
          {RESPUESTAS.map(({ pregunta, respuesta }) => (
            <details key={pregunta} className="rounded-control border border-borde bg-fondo px-4 py-3">
              <summary className="cursor-pointer font-semibold text-tinta">{pregunta}</summary>
              <p className="mt-2 text-sm leading-6 text-texto-suave">{respuesta}</p>
            </details>
          ))}
        </div>

        <section className="mt-5 rounded-[18px] border border-borde bg-fondo p-4" aria-label="Acceso al asesor">
          {esGestor ? <AccesoMensajes onNavegar={onNavegar} /> : <AccesoAsesoria onNavegar={onNavegar} />}
        </section>

        <footer className="mt-5 flex justify-end">
          <button type="button" onClick={onCerrar} className="h-10 rounded-pastilla border border-borde px-5 text-sm font-semibold text-tinta hover:bg-fondo">
            Cerrar
          </button>
        </footer>
      </section>
    </div>
  )
}

function AccesoAsesoria({ onNavegar }: { onNavegar: () => void }) {
  const asesoria = useVinculacionActiva()
  const [contactoNoDisponible, setContactoNoDisponible] = useState(false)
  const vinculacion = asesoria.datos
  const nombre = vinculacion
    ? vinculacion.nombreAsesoria ?? `Asesoría ${vinculacion.codigoAsesoria}`
    : null

  if (asesoria.cargando) {
    return <p role="status" className="text-sm text-texto-suave">Consultando tu asesoría…</p>
  }

  if (!vinculacion) {
    return (
      <div>
        <h3 className="font-semibold text-tinta">Mi asesoría</h3>
        <p className="mt-1 text-sm leading-6 text-texto-suave">
          {asesoria.error ? 'No se ha podido consultar la vinculación.' : 'Todavía no tienes una asesoría vinculada.'}
        </p>
        <Link to="/autonomo/mi-asesoria" onClick={onNavegar} className="mt-3 inline-flex h-10 items-center rounded-pastilla bg-tinta px-4 text-sm font-semibold text-white hover:bg-tinta-hover">
          Ir a Mi asesoría
        </Link>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento" aria-hidden="true">
          {obtenerIniciales(nombre ?? '') || '?'}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-tinta">{nombre}</h3>
          <p className="text-xs text-texto-suave">Tu asesoría</p>
        </div>
        <Link to="/autonomo/mi-asesoria" onClick={onNavegar} className="text-xs font-semibold text-tinta underline underline-offset-2 hover:text-acento">
          Mi asesoría
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setContactoNoDisponible(true)}
        className="mt-4 h-10 rounded-pastilla border border-borde bg-tarjeta px-4 text-sm font-semibold text-tinta hover:bg-borde"
      >
        Contactar
      </button>
      {contactoNoDisponible && (
        <p role="status" className="mt-3 text-sm leading-6 text-texto-suave">
          El contacto desde Ayuda no está disponible todavía. Los mensajes de GESTIO deben estar vinculados a un documento.
        </p>
      )}
    </div>
  )
}

function AccesoMensajes({ onNavegar }: { onNavegar: () => void }) {
  return (
    <div>
      <h3 className="font-semibold text-tinta">¿Necesitas ayuda con un cliente?</h3>
      <p className="mt-1 text-sm leading-6 text-texto-suave">
        Las conversaciones disponibles se vinculan a documentos. No se enviará un mensaje desde esta ayuda.
      </p>
      <Link to="/mensajes" onClick={onNavegar} className="mt-3 inline-flex h-10 items-center rounded-pastilla border border-borde bg-tarjeta px-4 text-sm font-semibold text-tinta hover:bg-borde">
        Ver Mensajes
      </Link>
    </div>
  )
}
