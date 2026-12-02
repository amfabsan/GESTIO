import { ChevronRight, ListChecks } from 'lucide-react'
import type { ObligacionFiscal } from './obligacionesApi'

// Panel derecho del Figma «Calendario_Lista_Checklist»: una fila por obligación con sus documentos obligatorios
// confirmados. Los totales salen de la propia obligación (obligatoriosConfirmados/totalObligatorios), sin pedir cada checklist.
export function ResumenChecklist({ obligaciones, seleccionar }: { obligaciones: ObligacionFiscal[]; seleccionar: (id: string) => void }) {
  const confirmados = obligaciones.reduce((s, o) => s + o.obligatoriosConfirmados, 0)
  const total = obligaciones.reduce((s, o) => s + o.totalObligatorios, 0)
  const porcentaje = total > 0 ? Math.round(confirmados * 100 / total) : 0

  return (
    <section className="rounded-[24px] border border-borde bg-tarjeta p-6 shadow-tarjeta" aria-label="Checklist del trimestre">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-control bg-acento-suave text-acento" aria-hidden="true"><ListChecks className="size-5" /></span>
        <div>
          <h2 className="text-lg font-bold text-tinta">Checklist del periodo</h2>
          <p className="text-[13px] text-texto-suave">{confirmados}/{total} documentos obligatorios confirmados</p>
        </div>
      </div>
      <div role="progressbar" aria-label="Documentos obligatorios confirmados" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} className="mt-4 h-1.5 overflow-hidden rounded-full bg-borde">
        <div className="h-full rounded-full bg-acento" style={{ width: `${porcentaje}%` }} />
      </div>
      {obligaciones.length === 0 ? (
        <p className="mt-5 text-sm text-texto-suave">No hay obligaciones en este periodo.</p>
      ) : (
        <ul className="mt-4 divide-y divide-borde">
          {obligaciones.map(o => {
            const completa = o.totalObligatorios > 0 && o.obligatoriosConfirmados >= o.totalObligatorios
            return (
              <li key={o.id}>
                <button type="button" onClick={() => seleccionar(o.id)} className="flex w-full items-center gap-3 py-3.5 text-left hover:text-acento">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-tinta">Modelo {o.modelo}</span>
                    <span className="block truncate text-xs text-texto-suave">{o.nombre} · {o.periodo}</span>
                  </span>
                  <span className={`shrink-0 rounded-pastilla px-2.5 py-0.5 text-[11px] font-semibold ${completa ? 'bg-ok-fondo text-ok' : 'bg-aviso-fondo text-aviso'}`}>
                    {o.obligatoriosConfirmados}/{o.totalObligatorios} confirmados
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-texto-suave">Pulsa una obligación para ver su checklist y aportar documentos.</p>
    </section>
  )
}
