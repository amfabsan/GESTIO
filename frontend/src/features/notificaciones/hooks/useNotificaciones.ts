import { useCallback, useEffect, useState } from 'react'
import { apiClient } from '../../../services/apiClient'

export interface Notificacion {
    id: string
    tipo: string
    mensaje: string
    entidadId?: string
    entidadSecundariaId?: string
    fechaCreacion: string
    leida: boolean
    fechaLectura?: string
    ejercicio?: number
}

interface UseNotificacionesResult {
    notificaciones: Notificacion[]
    noLeidasCount: number
    cargando: boolean
    error: string | null
    marcarComoLeida: (id: string) => Promise<void>
    marcarTodasComoLeidas: () => Promise<void>
    recargar: () => Promise<void>
    diasAntelacion: number
    actualizarDiasAntelacion: (dias: number) => Promise<void>
}

export function useNotificaciones(usuarioId?: string): UseNotificacionesResult {
    const [notificaciones, setNotificaciones] = useState<Notificacion[]>([])
    const [noLeidasCount, setNoLeidasCount] = useState(0)
    const [cargando, setCargando] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [diasAntelacion, setDiasAntelacion] = useState(7)

    const obtenerNotificaciones = useCallback(async () => {
        if (!usuarioId) return

        try {
            setCargando(true)
            setError(null)

            const [{ data: datos }, { data: contador }, { data: preferencias }] = await Promise.all([
                apiClient.get<Notificacion[]>('/notificaciones?cantidad=50'),
                apiClient.get<{ cantidad: number }>('/notificaciones/no-leidas/cantidad'),
                apiClient.get<{ diasAntelacion: number }>('/notificaciones/preferencias'),
            ])
            setNotificaciones(datos)
            setNoLeidasCount(contador.cantidad)
            setDiasAntelacion(preferencias.diasAntelacion)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error desconocido')
        } finally {
            setCargando(false)
        }
    }, [usuarioId, notificaciones])

    const marcarComoLeida = async (id: string) => {
        try {
            const estabaLeida = notificaciones.find((item) => item.id === id)?.leida ?? false
            await apiClient.put(`/notificaciones/${id}/leer`)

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
            if (!estabaLeida) setNoLeidasCount((prev) => Math.max(0, prev - 1))
        } catch (err) {
            console.error('Error al marcar como leída:', err)
            throw err
        }
    }

    const marcarTodasComoLeidas = async () => {
        try {
            await apiClient.put('/notificaciones/leer-todas')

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

    const actualizarDiasAntelacion = async (dias: number) => {
        await apiClient.put('/notificaciones/preferencias', { diasAntelacion: dias })
        setDiasAntelacion(dias)
    }

    // Obtener notificaciones al montar y cada 30 segundos
    useEffect(() => {
        if (!usuarioId) return

        // Función interna para evitar dependencias circulares
        const cargarInicial = async () => {
            try {
                setCargando(true)
                setError(null)

                const [{ data: datos }, { data: contador }, { data: preferencias }] = await Promise.all([
                    apiClient.get<Notificacion[]>('/notificaciones?cantidad=50'),
                    apiClient.get<{ cantidad: number }>('/notificaciones/no-leidas/cantidad'),
                    apiClient.get<{ diasAntelacion: number }>('/notificaciones/preferencias'),
                ])
                setNotificaciones(datos)
                setNoLeidasCount(contador.cantidad)
                setDiasAntelacion(preferencias.diasAntelacion)
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Error desconocido')
            } finally {
                setCargando(false)
            }
        }

        // Cargar inicial
        cargarInicial().catch(() => {
            // Ya logged en cargarInicial
        })

        // Actualizar notificaciones cada 30 segundos
        const intervalo = setInterval(async () => {
            try {
                const [{ data: datos }, { data: contador }] = await Promise.all([
                    apiClient.get<Notificacion[]>('/notificaciones?cantidad=50'),
                    apiClient.get<{ cantidad: number }>('/notificaciones/no-leidas/cantidad'),
                ])
                setNotificaciones(datos)
                setNoLeidasCount(contador.cantidad)
            } catch (err) {
                console.error('Error al obtener notificaciones:', err)
            }
        }, 30000) // Cada 30 segundos

        return () => clearInterval(intervalo)
    }, [usuarioId])

    return {
        notificaciones,
        noLeidasCount,
        cargando,
        error,
        marcarComoLeida,
        marcarTodasComoLeidas,
        recargar: obtenerNotificaciones,
        diasAntelacion,
        actualizarDiasAntelacion,
    }
}
