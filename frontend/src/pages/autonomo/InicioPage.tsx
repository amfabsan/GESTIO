import { useMemo, useState } from 'react'
import { useAuth } from '../../context/useAuth'
import { useDocumentos } from '../../features/documentos/hooks/useDocumentos'
import { useEstimacion } from '../../features/estimacion/hooks/useEstimacion'
import { useObligacionesDelPeriodo, useVinculacionActiva } from '../../features/inicio/hooks/useResumenInicio'
import { periodoDe, trimestreEnCurso } from '../../features/inicio/trimestre'
import {
  SeccionIngresosGastos,
  TarjetaAsesoria,
  TarjetaChecklist,
  TarjetaDocumentosRecientes,
  TarjetaPagoTrimestre,
  TarjetaPorRevisar,
} from '../../features/inicio/components/TarjetasInicio'

// Inicio según el Figma «Home» con datos reales: cada tarjeta lee una API que ya existe y,
// si no hay dato, lo dice («Sin calcular», «Sin asesoría vinculada»…) en lugar de inventarlo.
export function InicioPage() {
  const { perfilActivo } = useAuth()
  const [periodo] = useState(() => trimestreEnCurso(new Date()))

  const estimacion = useEstimacion(perfilActivo?.id, periodo.ejercicio, periodo.trimestre)
  const documentos = useDocumentos(perfilActivo?.id)
  const obligaciones = useObligacionesDelPeriodo(perfilActivo?.id, periodo.ejercicio, periodoDe(periodo))
  const asesoria = useVinculacionActiva()

  const idsDocumentosBuzon = useMemo(() => new Set(documentos.documentos.map(d => d.id)), [documentos.documentos])
  const modelo303 = obligaciones.datos.find(o => o.modelo === '303')
  const plazo = modelo303
    ? new Date(`${modelo303.fechaPrevista}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
    : null
  const nombre = perfilActivo?.nombre.trim()

  return (
    <div className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]">
      <div className="mx-auto max-w-[1160px]">
        <header>
          <h1 className="text-[34px] font-bold leading-tight sm:text-[40px]">Hola{nombre ? `, ${nombre}` : ''}</h1>
          <p className="mt-1 text-lg font-medium text-texto-gris">Ten a mano el estado de tu gestión y la ayuda de tu asesoría.</p>
        </header>

        <div className="mt-8 grid gap-9 xl:grid-cols-[minmax(0,1fr)_364px]">
          <div className="min-w-0 space-y-9">
            <TarjetaPagoTrimestre
              periodo={periodo}
              estimacion={estimacion.estimacion}
              cargando={estimacion.cargando}
              error={estimacion.error}
              plazo={plazo}
            />
            <SeccionIngresosGastos
              periodo={periodo}
              estimacion={estimacion.estimacion}
              cargando={estimacion.cargando}
              idsDocumentosBuzon={idsDocumentosBuzon}
            />
          </div>
          <div className="grid items-start gap-9 md:grid-cols-2 xl:flex xl:flex-col">
            <TarjetaAsesoria vinculacion={asesoria.datos} cargando={asesoria.cargando} error={asesoria.error} />
            <TarjetaPorRevisar documentos={documentos.documentos} cargando={documentos.cargando} error={documentos.error} />
          </div>
        </div>

        <div className="mt-9 grid gap-9 xl:grid-cols-2">
          <TarjetaChecklist periodo={periodo} obligaciones={obligaciones.datos} cargando={obligaciones.cargando} error={obligaciones.error} />
          <TarjetaDocumentosRecientes documentos={documentos.documentos} cargando={documentos.cargando} error={documentos.error} />
        </div>
      </div>
    </div>
  )
}
