import { useEffect, useState } from 'react'
import { apiClient, obtenerDetalleError } from '../../../services/apiClient'
import type { Vinculacion } from '../../../types/vinculaciones'
import { obtenerCalendario, type ObligacionFiscal } from '../../obligaciones/obligacionesApi'

interface Carga<T> {
  datos: T
  cargando: boolean
  error: string | null
}

// Solo lee el calendario: Inicio no lo genera (eso se hace desde Calendario, a propósito).
export function useObligacionesDelPeriodo(autonomoId: string | undefined, ejercicio: number, periodo: string) {
  const [estado, setEstado] = useState<Carga<ObligacionFiscal[]>>({ datos: [], cargando: true, error: null })

  useEffect(() => {
    if (!autonomoId) return
    const controller = new AbortController()
    obtenerCalendario(autonomoId, ejercicio, controller.signal)
      .then(calendario => setEstado({ datos: calendario.obligaciones.filter(o => o.periodo === periodo), cargando: false, error: null }))
      .catch(error => {
        if (controller.signal.aborted) return
        setEstado({ datos: [], cargando: false, error: obtenerDetalleError(error) ?? 'No se ha podido cargar el calendario.' })
      })
    return () => controller.abort()
  }, [autonomoId, ejercicio, periodo])

  return estado
}

export function useVinculacionActiva() {
  const [estado, setEstado] = useState<Carga<Vinculacion | null>>({ datos: null, cargando: true, error: null })

  useEffect(() => {
    const controller = new AbortController()
    apiClient.get<Vinculacion[]>('/vinculaciones', { signal: controller.signal })
      .then(({ data }) => setEstado({ datos: data.find(v => v.estado === 'ACTIVA') ?? null, cargando: false, error: null }))
      .catch(error => {
        if (controller.signal.aborted) return
        setEstado({ datos: null, cargando: false, error: obtenerDetalleError(error) ?? 'No se ha podido cargar tu asesoría.' })
      })
    return () => controller.abort()
  }, [])

  return estado
}
