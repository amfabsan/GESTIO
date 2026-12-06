import type { Documento, EstadoDocumento } from '../../types/documentos'

export type FiltroBuzon = 'TODOS' | 'PENDIENTES' | 'ACLARACION_SOLICITADA' | 'VALIDADO'

// Reglas de filtrado según la HU:
// - TODOS: incluye ERROR, SUBIDO, EXTRAYENDO_DATOS, PENDIENTE_VALIDACION, ACLARACION_SOLICITADA, VALIDADO
// - PENDIENTES: agrupa todo lo que aún no ha revisado el gestor
// - ACLARACION_SOLICITADA: solo anomalías abiertas
// - VALIDADO: documentos finalizados
const ESTADOS_POR_FILTRO: Record<FiltroBuzon, EstadoDocumento[] | null> = {
  TODOS: null, // null = mostrar todos los estados
  PENDIENTES: ['SUBIDO', 'EXTRAYENDO_DATOS', 'PENDIENTE_VALIDACION'],
  ACLARACION_SOLICITADA: ['ACLARACION_SOLICITADA'],
  VALIDADO: ['VALIDADO'],
}

export const FILTROS_BUZON: { id: FiltroBuzon; texto: string }[] = [
  { id: 'TODOS', texto: 'Todos' },
  { id: 'PENDIENTES', texto: 'Pendientes de validar' },
  { id: 'ACLARACION_SOLICITADA', texto: 'Aclaración pedida' },
  { id: 'VALIDADO', texto: 'Validados' },
]

export function cumpleFiltro(documento: Documento, filtro: FiltroBuzon) {
  const estados = ESTADOS_POR_FILTRO[filtro]
  return estados === null || estados.includes(documento.estado)
}

export function tieneAnomaliaAbierta(documento: Documento) {
  return documento.estado !== 'VALIDADO' && documento.anomalias.some((anomalia) => !anomalia.resuelta)
}

/**
 * Retorna si el documento está en estado de error y es manejable
 * (el usuario puede reintentar la extracción)
 */
export function esErrorReintentable(documento: Documento): boolean {
  return documento.estado === 'ERROR' || 
         (documento.estado === 'SUBIDO' && documento.intentos?.some(i => i.resultado === 'ERROR'))
}

/**
 * Retorna un mensaje descriptivo del estado del documento para accesibilidad
 */
export function describirEstado(documento: Documento): string {
  switch (documento.estado) {
    case 'SUBIDO':
      return 'Documento subido, pendiente de procesamiento'
    case 'EXTRAYENDO_DATOS':
      return 'Extrayendo datos del documento'
    case 'PENDIENTE_VALIDACION':
      return 'Datos extraídos, pendiente de validación por el gestor'
    case 'VALIDADO':
      return 'Documento validado y aceptado'
    case 'ERROR':
      return 'Error en la extracción, puedes reintentar'
    case 'ACLARACION_SOLICITADA':
      return 'El gestor solicita aclaración sobre los datos'
    default:
      return 'Estado desconocido'
  }
}