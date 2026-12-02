// Trimestre que Inicio enseña como «este trimestre».
// Es el trimestre natural de hoy, salvo durante el plazo de presentación del anterior
// (1–20 de abril, julio y octubre; 1–30 de enero): entonces lo urgente es el que vence.
export interface TrimestreFiscal {
  ejercicio: number
  trimestre: number
}

export function trimestreEnCurso(hoy: Date): TrimestreFiscal {
  const ejercicio = hoy.getFullYear()
  const mes = hoy.getMonth() // 0–11
  const trimestre = Math.floor(mes / 3) + 1
  const esPrimerMesDelTrimestre = mes % 3 === 0
  const ultimoDiaDelPlazo = mes === 0 ? 30 : 20

  if (esPrimerMesDelTrimestre && hoy.getDate() <= ultimoDiaDelPlazo) {
    return trimestre === 1 ? { ejercicio: ejercicio - 1, trimestre: 4 } : { ejercicio, trimestre: trimestre - 1 }
  }
  return { ejercicio, trimestre }
}

// Las obligaciones guardan el periodo como «1T»…«4T».
export function periodoDe({ trimestre }: TrimestreFiscal) {
  return `${trimestre}T`
}

// Estado que EstimacionPage lee para abrir el mismo trimestre que enseña Inicio.
export type NavegacionEstimacionState = TrimestreFiscal | null
