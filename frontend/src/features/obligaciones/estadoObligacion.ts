import type { ObligacionFiscal } from './obligacionesApi'

// Textos del Figma «Calendario_Lista_Checklist» a partir de los datos reales de la obligación.
export function estadoVencimiento(o: ObligacionFiscal): { texto: string; clase: string } {
  if (o.estado === 'PRESENTADA') return { texto: 'Presentada', clase: 'bg-fondo text-texto-suave' }
  if (o.estado === 'LISTA') return { texto: 'Documentación completa', clase: 'bg-ok-fondo text-ok' }
  const faltan = Math.max(o.totalObligatorios - o.obligatoriosConfirmados, 0)
  if (faltan === 0) return { texto: 'Pendiente de revisión', clase: 'bg-aviso-fondo text-aviso' }
  return { texto: `Falta${faltan === 1 ? '' : 'n'} ${faltan} documento${faltan === 1 ? '' : 's'}`, clase: 'bg-aviso-fondo text-aviso' }
}

// Color del punto de la lista compacta (vista Mes).
export function colorPunto(o: ObligacionFiscal) {
  return o.estado === 'LISTA' ? 'bg-ok' : o.estado === 'PRESENTADA' ? 'bg-texto-tenue' : 'bg-aviso'
}

export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// fechaPrevista es una fecha sin hora: se parte a mano para que la zona horaria no mueva el día.
export function partesFecha(iso: string) {
  const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number)
  return { anio, mes: mes - 1, dia }
}

export const nombreTrimestre = (periodo: string) => /^[1-4]T$/.test(periodo) ? `${periodo[0]}.º trimestre` : periodo
