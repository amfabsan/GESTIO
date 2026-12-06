import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, Loader2, UserPlus } from 'lucide-react'
import { apiClient, obtenerDetalleError } from '../../services/apiClient'
import type { Vinculacion } from '../../types/vinculaciones'

function nombreCompleto(vinculacion: Vinculacion) {
  const autonomo = vinculacion.autonomo
  if (!autonomo) return 'Autónomo'
  return `${autonomo.nombre} ${autonomo.primerApellido} ${autonomo.segundoApellido}`
}

function iniciales(vinculacion: Vinculacion) {
  const autonomo = vinculacion.autonomo
  return autonomo ? `${autonomo.nombre[0] ?? ''}${autonomo.primerApellido[0] ?? ''}`.toUpperCase() : 'AU'
}

// «Recibida hoy», «hace 1 día», «hace 3 días»: el Figma lo expresa en relativo.
function recibida(fecha: string) {
  const dias = Math.floor((Date.now() - new Date(fecha).getTime()) / 86_400_000)
  if (dias <= 0) return 'Recibida hoy'
  return `Recibida hace ${dias} ${dias === 1 ? 'día' : 'días'}`
}

// Pestaña «Solicitudes» del Figma «Gestor_Clientes_Solicitudes». Misma lógica que la antigua SolicitudesPage
// (lista de PENDIENTE, aceptar/rechazar y recarga); avisa al padre para que actualice contadores y cartera.
export function SolicitudesVinculacion({ onCambio }: { onCambio: () => void }) {
  const [vinculaciones, setVinculaciones] = useState<Vinculacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [procesandoId, setProcesandoId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)

  const cargarVinculaciones = useCallback(async (signal?: AbortSignal) => {
    setCargando(true)
    setError(null)
    try {
      const respuesta = await apiClient.get<Vinculacion[]>('/vinculaciones', { signal })
      setVinculaciones(respuesta.data)
    } catch (excepcion) {
      if (!signal?.aborted) setError(obtenerDetalleError(excepcion) ?? 'No se han podido cargar las solicitudes.')
    } finally {
      if (!signal?.aborted) setCargando(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => cargarVinculaciones(controller.signal))
    return () => controller.abort()
  }, [cargarVinculaciones])

  const pendientes = useMemo(
    () => vinculaciones
      .filter(v => v.estado === 'PENDIENTE')
      .sort((a, b) => new Date(b.fechaSolicitud).getTime() - new Date(a.fechaSolicitud).getTime()),
    [vinculaciones],
  )

  async function gestionarSolicitud(vinculacion: Vinculacion, accion: 'aceptar' | 'rechazar') {
    setProcesandoId(vinculacion.id)
    setError(null)
    setMensaje(null)
    try {
      await apiClient.post(`/vinculaciones/${vinculacion.id}/${accion}`)
      setMensaje(accion === 'aceptar'
        ? `Solicitud de ${nombreCompleto(vinculacion)} aceptada.`
        : `Solicitud de ${nombreCompleto(vinculacion)} rechazada.`)
      await cargarVinculaciones()
      onCambio()
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'No se ha podido actualizar la solicitud.')
    } finally {
      setProcesandoId(null)
    }
  }

  return (
    <section className="rounded-[24px] border border-borde bg-tarjeta p-6 shadow-tarjeta" aria-label="Solicitudes de vinculación">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-control border border-borde text-tinta" aria-hidden="true"><UserPlus className="size-4" /></span>
        <h2 className="font-bold text-tinta">Solicitudes de vinculación</h2>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-3 rounded-control bg-error-fondo p-3 text-sm text-error" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {mensaje && <p className="mt-4 rounded-control bg-ok-fondo p-3 text-sm text-ok" role="status">{mensaje}</p>}

      {cargando ? (
        <p className="flex items-center justify-center gap-2 py-12 text-sm text-texto-suave" aria-busy="true">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" /> Cargando solicitudes…
        </p>
      ) : pendientes.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-fondo text-texto-suave" aria-hidden="true"><Check className="size-6" /></span>
          <p className="mt-4 font-semibold">No tienes solicitudes pendientes</p>
          <p className="mt-1 max-w-md text-sm text-texto-suave">Cuando un autónomo solicite vincularse con tu asesoría, aparecerá aquí para que puedas revisarla.</p>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-borde">
          {pendientes.map(vinculacion => {
            const procesando = procesandoId === vinculacion.id
            const nombre = nombreCompleto(vinculacion)
            return (
              <li key={vinculacion.id} className="grid gap-3 py-3.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-acento-suave text-xs font-bold text-acento" aria-hidden="true">{iniciales(vinculacion)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-tinta">{nombre}</p>
                    <p className="text-xs text-texto-suave">Código de asesoría {vinculacion.codigoAsesoria}</p>
                  </div>
                </div>
                <div className="pl-12 sm:pl-0">
                  <p className="text-sm font-semibold text-tinta">NIF {vinculacion.autonomo?.nif ?? 'no disponible'}</p>
                  <p className="text-xs text-texto-suave" title={new Date(vinculacion.fechaSolicitud).toLocaleString('es-ES')}>{recibida(vinculacion.fechaSolicitud)}</p>
                </div>
                <div className="flex gap-2 pl-12 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => void gestionarSolicitud(vinculacion, 'rechazar')}
                    disabled={procesandoId !== null}
                    aria-label={`Rechazar solicitud de ${nombre}`}
                    className="inline-flex h-9 min-w-28 items-center justify-center gap-2 rounded-pastilla border border-borde bg-tarjeta px-5 text-xs font-semibold text-tinta hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {procesando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Rechazar
                  </button>
                  <button
                    type="button"
                    onClick={() => void gestionarSolicitud(vinculacion, 'aceptar')}
                    disabled={procesandoId !== null}
                    aria-label={`Aceptar solicitud de ${nombre}`}
                    className="inline-flex h-9 min-w-28 items-center justify-center gap-2 rounded-pastilla bg-tinta px-5 text-xs font-semibold text-white hover:bg-tinta-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {procesando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Aceptar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
