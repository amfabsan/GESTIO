import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ObligacionFiscal } from './obligacionesApi'
import { MESES, partesFecha } from './estadoObligacion'

type Props = {
  // Año y mes van juntos: el 4T vence en enero del año siguiente y la cuadrícula debe poder llegar ahí.
  anio: number
  mes: number
  cambiarMes: (anio: number, mes: number) => void
  obligaciones: ObligacionFiscal[]
  seleccionar: (id: string) => void
  seleccionada?: string
}

// Cuadrícula del Figma «Calendario_mes_modelo_303»: días en casillas, los que tienen vencimiento en violeta.
// Si un día tiene varias obligaciones, la casilla selecciona la primera y la lista de la izquierda permite elegir cualquiera.
export function CalendarioMes({ anio, mes, cambiarMes, obligaciones, seleccionar, seleccionada }: Props) {
  const inicio = (new Date(anio, mes, 1).getDay() + 6) % 7
  const dias = new Date(anio, mes + 1, 0).getDate()
  const delDia = (dia: number) => obligaciones.filter(o => {
    const f = partesFecha(o.fechaPrevista)
    return f.anio === anio && f.mes === mes && f.dia === dia
  })
  const mover = (delta: number) => {
    const destino = new Date(anio, mes + delta, 1)
    cambiarMes(destino.getFullYear(), destino.getMonth())
  }

  return (
    <div role="region" aria-label="Calendario mensual">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mes anterior" onClick={() => mover(-1)} className="grid size-8 place-items-center rounded-full border border-borde text-tinta hover:bg-fondo"><ChevronLeft className="size-4" /></button>
        <h3 className="text-lg font-bold text-tinta first-letter:uppercase">{MESES[mes]} {anio}</h3>
        <button type="button" aria-label="Mes siguiente" onClick={() => mover(1)} className="grid size-8 place-items-center rounded-full border border-borde text-tinta hover:bg-fondo"><ChevronRight className="size-4" /></button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-sm">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(dia => <span className="pb-1 text-xs text-texto-suave" key={dia}>{dia}</span>)}
        {Array.from({ length: inicio }, (_, i) => <span key={`vacio-${i}`} />)}
        {Array.from({ length: dias }, (_, i) => {
          const dia = i + 1
          const entradas = delDia(dia)
          if (entradas.length === 0) {
            return <span key={dia} className="grid aspect-square place-items-center rounded-control border border-borde text-tinta">{dia}</span>
          }
          const marcada = entradas.some(o => o.id === seleccionada)
          return (
            <button
              type="button"
              key={dia}
              aria-pressed={marcada}
              title={entradas.map(o => `Modelo ${o.modelo} · ${o.nombre}`).join('\n')}
              aria-label={`${dia}: ${entradas.map(o => `Modelo ${o.modelo}`).join(', ')}`}
              onClick={() => seleccionar(entradas[0].id)}
              className={`grid aspect-square place-items-center rounded-control font-semibold text-white transition ${marcada ? 'bg-acento ring-2 ring-acento/30 ring-offset-2' : 'bg-acento/85 hover:bg-acento'}`}
            >
              {dia}
            </button>
          )
        })}
      </div>
    </div>
  )
}
