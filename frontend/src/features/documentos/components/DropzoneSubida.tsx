import { useRef, useState, type DragEvent } from 'react'
import { CheckCircle2, Loader2, Smartphone, Upload, InfoIcon } from 'lucide-react'
import { btnPrimario } from '../../../components/ui/estilos'
import type { Documento } from '../../../types/documentos'
import { formatearTamano } from '../../../utils/archivos'
import { useUploadDocumento } from '../hooks/useUploadDocumento'
import { describirTiposPermitidos } from '../validarArchivo'

type DropzoneSubidaProps = {
  onSubido: (documento: Documento) => void
  onWhatsapp?: () => void
}

/**
 * PB-27 no está disponible aún, así que el botón de WhatsApp se muestra deshabilitado
 * con una explicación clara del estado
 */
const WHATSAPP_DISPONIBLE = false
const MENSAJE_WHATSAPP_NO_DISPONIBLE = 'La recepción por WhatsApp estará disponible próximamente'

export function DropzoneSubida({ onSubido, onWhatsapp }: DropzoneSubidaProps) {
  const { configuracion, subiendo, error, exito, subir } = useUploadDocumento(onSubido)
  const [arrastrando, setArrastrando] = useState(false)
  const [mostrarTooltipWhatsapp, setMostrarTooltipWhatsapp] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const deshabilitado = !configuracion || subiendo
  const extensionesAceptadas = configuracion?.tiposPermitidos.map((tipo) => tipo.extension).join(',')

  async function procesarArchivo(archivo: File) {
    await subir(archivo)
    if (inputRef.current) inputRef.current.value = ''
  }

  function manejarDrop(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    setArrastrando(false)
    if (deshabilitado) return
    const archivo = evento.dataTransfer.files[0]
    if (archivo) void procesarArchivo(archivo)
  }

  return (
    <section className="space-y-3" aria-label="Subir documento">
      <div
        onDragOver={(evento) => {
          evento.preventDefault()
          if (!deshabilitado) setArrastrando(true)
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={manejarDrop}
        onClick={() => {
          if (!deshabilitado) inputRef.current?.click()
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all sm:p-10 ${
          arrastrando ? 'border-acento bg-amber-50' : 'border-borde bg-white hover:border-tinta'
        } ${deshabilitado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-fondo">
          {subiendo
            ? <Loader2 aria-hidden="true" className="size-6 animate-spin text-tinta" />
            : <Upload aria-hidden="true" className="size-6 text-tinta" />}
        </div>
        <p className="font-semibold text-tinta">
          {subiendo ? 'Cargando documento… Consulta el estado de la extracción en el listado.' : 'Arrastra tu archivo aquí o haz clic para seleccionarlo'}
        </p>
        {configuracion && (
          <p className="mt-1 text-sm text-texto-suave">
            {describirTiposPermitidos(configuracion)} · Facturas, tickets, recibos · Máximo {formatearTamano(configuracion.tamanoMaximoBytes)}
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button type="button" className={btnPrimario} disabled={deshabilitado}>
            <Upload aria-hidden="true" className="size-4" /> Seleccionar archivo
          </button>
          
          {/* Botón WhatsApp deshabilitado con tooltip explicativo */}
          <div className="relative">
            <button
              type="button"
              disabled={!WHATSAPP_DISPONIBLE || deshabilitado}
              onClick={(evento) => {
                evento.stopPropagation()
                if (WHATSAPP_DISPONIBLE && onWhatsapp) onWhatsapp()
              }}
              onMouseEnter={() => setMostrarTooltipWhatsapp(true)}
              onMouseLeave={() => setMostrarTooltipWhatsapp(false)}
              onFocus={() => setMostrarTooltipWhatsapp(true)}
              onBlur={() => setMostrarTooltipWhatsapp(false)}
              title={WHATSAPP_DISPONIBLE ? undefined : MENSAJE_WHATSAPP_NO_DISPONIBLE}
              className={`inline-flex h-12 items-center justify-center gap-2 rounded-[24px] border px-6 text-[15px] font-semibold transition-colors ${
                WHATSAPP_DISPONIBLE && !deshabilitado
                  ? 'border-borde bg-white text-tinta hover:border-tinta cursor-pointer'
                  : 'border-borde bg-gray-50 text-gray-400 cursor-not-allowed opacity-60'
              }`}
              aria-label={WHATSAPP_DISPONIBLE ? 'Recibir documento desde WhatsApp' : MENSAJE_WHATSAPP_NO_DISPONIBLE}
            >
              <Smartphone aria-hidden="true" className="size-[18px]" /> Desde WhatsApp
            </button>

            {/* Tooltip explicativo cuando no está disponible */}
            {!WHATSAPP_DISPONIBLE && mostrarTooltipWhatsapp && (
              <div 
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-tinta text-white text-xs rounded-lg whitespace-nowrap pointer-events-none z-10 flex items-center gap-1.5"
                role="tooltip"
              >
                <InfoIcon aria-hidden="true" className="size-3" />
                {MENSAJE_WHATSAPP_NO_DISPONIBLE}
              </div>
            )}
          </div>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={extensionesAceptadas}
        disabled={deshabilitado}
        onChange={(evento) => {
          const archivo = evento.target.files?.[0]
          if (archivo) void procesarArchivo(archivo)
        }}
      />

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex gap-2">
          <div className="shrink-0 mt-0.5">
            <svg className="size-4 text-red-600" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          </div>
          <p>{error}</p>
        </div>
      )}
      {exito && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-green-600" /> {exito}
        </div>
      )}
    </section>
  )
}
