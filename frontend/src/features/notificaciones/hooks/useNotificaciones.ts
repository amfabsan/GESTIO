import { useCallback, useEffect, useState } from 'react'

export interface Notificacion {
    id: string
    tipo: string
    mensaje: string
    entidadId?: string
    entidadSecundariaId?: string
    fechaCreacion: string
    leida: boolean
    fechaLectura?: string
}

interface UseNotificacionesResult {
    notificaciones: Notificacion[]
    noLeidasCount: number
    cargando: boolean
    error: string | null
    marcarComoLeida: (id: string) => Promise<void>
    marcarTodasComoLeidas: () => Promise<void>
    recargar: () => Promise<void>
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export function useNotificaciones(usuarioId?: string): UseNotificacionesResult {
    const [notificaciones, setNotificaciones] = useState<Notificacion[]>([])
    const [noLeidasCount, setNoLeidasCount] = useState(0)
    const [cargando, setCargando] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const obtenerNotificaciones = useCallback(async () => {
        if (!usuarioId) return

        try {
            setCargando(true)
            setError(null)

            const response = await fetch(`${API_BASE}/notificaciones?cantidad=50`, {
                credentials: 'include',
            })

            if (!response.ok) {
                throw new Error('Error al obtener notificaciones')
            }

            const datos = await response.json()
            setNotificaciones(datos)

            // Contar las no leídas
            const sinLeer = datos.filter((n: Notificacion) => !n.leida).length
            setNoLeidasCount(sinLeer)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error desconocido')
        } finally {
            setCargando(false)
        }
    }, [usuarioId])

    const obtenerCuentaNoLeidas = useCallback(async () => {
        if (!usuarioId) return

        try {
            const response = await fetch(`${API_BASE}/notificaciones/no-leidas/cantidad`, {
                credentials: 'include',
            })

            if (!response.ok) {
                throw new Error('Error al obtener contador')
            }

            const { cantidad } = await response.json()
            setNoLeidasCount(cantidad)
        } catch (err) {
            console.error('Error al obtener contador de no leídas:', err)
        }
    }, [usuarioId])

    const marcarComoLeida = async (id: string) => {
        try {
            const response = await fetch(`${API_BASE}/notificaciones/${id}/leer`, {
                method: 'PUT',
                credentials: 'include',
            })

            if (!response.ok) {
                throw new Error('Error al marcar como leída')
            }

            // Actualizar estado local
            setNotificaciones((prev) =>
                prev.map((n) =>
                    n.id === id
                        ? {
                              ...n,
                              leida: true,
                              fechaLectura: new Date().toISOString(),
                          }
                        : n
                )
            )
            setNoLeidasCount((prev) => Math.max(0, prev - 1))
        } catch (err) {
            console.error('Error al marcar como leída:', err)
            throw err
        }
    }

    const marcarTodasComoLeidas = async () => {
        try {
            const response = await fetch(`${API_BASE}/notificaciones/leer-todas`, {
                method: 'PUT',
                credentials: 'include',
            })

            if (!response.ok) {
                throw new Error('Error al marcar todas como leídas')
            }

            // Actualizar estado local
            const ahora = new Date().toISOString()
            setNotificaciones((prev) =>
                prev.map((n) => ({
                    ...n,
                    leida: true,
                    fechaLectura: ahora,
                }))
            )
            setNoLeidasCount(0)
        } catch (err) {
            console.error('Error al marcar todas como leídas:', err)
            throw err
        }
    }

    // Obtener notificaciones al montar y cada 30 segundos
    useEffect(() => {
        if (!usuarioId) return

        // Cargar inicial
        // eslint-disable-next-line react-hooks/set-state-in-effect
        obtenerNotificaciones().catch(() => {
            // Ya logged en el callback
        })

        const intervalo = setInterval(() => {
            void obtenerCuentaNoLeidas()
        }, 30000) // Cada 30 segundos solo el contador

        return () => clearInterval(intervalo)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [usuarioId]) // Sin incluir obtenerNotificaciones ni obtenerCuentaNoLeidas

    return {
        notificaciones,
        noLeidasCount,
        cargando,
        error,
        marcarComoLeida,
        marcarTodasComoLeidas,
        recargar: obtenerNotificaciones,
    }
}
