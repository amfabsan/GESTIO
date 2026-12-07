import { useMemo, useState, type FormEvent } from 'react'
import { Plus, ReceiptText, Trash2 } from 'lucide-react'
import { btnSecundario } from '../../components/ui/estilos'
import { DireccionAutocomplete } from '../../components/ui/DireccionAutocomplete'
import type { Contacto } from '../contactos/contactosApi'
import type { Factura, GuardarFactura } from './facturacionApi'

type Props = {
  factura: Factura | null
  // El cliente lo elige «Clientes habituales» (fuera del formulario); FacturacionVista lo reinicia
  // en los mismos sitios donde cambia el borrador abierto.
  contactoId: string
  contactos: Contacto[]
  guardando: boolean
  onGuardar: (datos: GuardarFactura) => Promise<Factura | null>
  onGuardarDireccion: (contactoId: string, direccion: string) => Promise<void>
  onRevisar: (factura: Factura) => void
  onCancelar: () => void
}

type LineaCampo = { descripcion: string; cantidad: string; precioUnitario: string; ivaPorcentaje: string }

const lineaVacia = (): LineaCampo => ({ descripcion: '', cantidad: '', precioUnitario: '', ivaPorcentaje: '21' })
const redondear = (importe: number) => Math.sign(importe) * Math.floor(Math.abs(importe) * 100 + 0.5000001) / 100
const euro = (importe: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(importe)
const numero = (valor: string) => valor.trim() === '' || !Number.isFinite(Number(valor)) ? null : Number(valor)

// Estilo de los campos del Figma «Facturas_Nueva_Factura_Click»: fondo gris, sin borde y foco violeta.
const claseCampo = 'w-full rounded-control border border-transparent bg-fondo px-3 py-2.5 text-sm text-tinta outline-none transition focus:border-acento focus:bg-white focus:ring-2 focus:ring-acento/15 disabled:opacity-60 read-only:text-texto-suave'
const etiqueta = 'mb-1.5 block text-xs font-medium text-tinta'

export function FacturaFormulario({ factura, contactoId, contactos, guardando, onGuardar, onGuardarDireccion, onRevisar, onCancelar }: Props) {
  const [fecha, setFecha] = useState(factura?.fecha ?? new Date().toISOString().slice(0, 10))
  const [retencion, setRetencion] = useState(factura?.retencionPorcentaje ? 'otra' : '0')
  const [otraRetencion, setOtraRetencion] = useState(factura?.retencionPorcentaje?.toString() ?? '')
  const [lineas, setLineas] = useState<LineaCampo[]>(factura?.lineas.map(linea => ({
    descripcion: linea.descripcion ?? '', cantidad: linea.cantidad?.toString() ?? '',
    precioUnitario: linea.precioUnitario?.toString() ?? '', ivaPorcentaje: linea.ivaPorcentaje?.toString() ?? '21',
  })) ?? [lineaVacia()])
  const [sucio, setSucio] = useState(false)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  const [direccionEditada, setDireccionEditada] = useState<{ contactoId: string; valor: string } | null>(null)
  const [guardandoDireccion, setGuardandoDireccion] = useState(false)
  const [errorDireccion, setErrorDireccion] = useState('')
  const [mensajeDireccion, setMensajeDireccion] = useState('')
  const [errorRetencion, setErrorRetencion] = useState('')
  const cliente = contactos.find(contacto => contacto.id === contactoId)
  const direccion = direccionEditada && direccionEditada.contactoId === cliente?.id ? direccionEditada.valor : cliente?.direccion ?? ''
  const porcentajeRetencion = retencion === 'otra' ? numero(otraRetencion) : null
  const contactoInicial = factura?.contactoId ?? ''

  const datos = useMemo<GuardarFactura>(() => ({
    contactoId: contactoId || null,
    fecha,
    retencionPorcentaje: porcentajeRetencion,
    lineas: lineas.map(linea => ({
      descripcion: linea.descripcion.trim() || null,
      cantidad: numero(linea.cantidad),
      precioUnitario: numero(linea.precioUnitario),
      ivaPorcentaje: numero(linea.ivaPorcentaje),
    })),
  }), [contactoId, fecha, lineas, porcentajeRetencion])

  const cuotaLinea = (linea: GuardarFactura['lineas'][number]) =>
    linea.cantidad === null || linea.precioUnitario === null || linea.ivaPorcentaje === null
      ? null
      : redondear(redondear(linea.cantidad * linea.precioUnitario) * linea.ivaPorcentaje / 100)

  const desglose = useMemo(() => {
    const bases = new Map<number, number>()
    for (const linea of datos.lineas) {
      if (!linea.descripcion || linea.cantidad === null || linea.cantidad <= 0 || linea.precioUnitario === null || linea.precioUnitario < 0 || linea.ivaPorcentaje === null) continue
      bases.set(linea.ivaPorcentaje, (bases.get(linea.ivaPorcentaje) ?? 0) + linea.cantidad * linea.precioUnitario)
    }
    const grupos = [...bases.entries()].sort(([a], [b]) => a - b).map(([tipo, base]) => {
      const baseRedondeada = redondear(base)
      return { tipo, base: baseRedondeada, cuota: redondear(baseRedondeada * tipo / 100) }
    })
    const base = redondear(grupos.reduce((suma, grupo) => suma + grupo.base, 0))
    const cuota = redondear(grupos.reduce((suma, grupo) => suma + grupo.cuota, 0))
    const retencionImporte = porcentajeRetencion && porcentajeRetencion > 0 ? redondear(base * porcentajeRetencion / 100) : 0
    return { grupos, base, cuota, retencion: retencionImporte, total: redondear(base + cuota - retencionImporte) }
  }, [datos.lineas, porcentajeRetencion])

  const cambiarLinea = (indice: number, campo: keyof LineaCampo, valor: string) => {
    setSucio(true)
    setLineas(actuales => actuales.map((linea, posicion) => posicion === indice ? { ...linea, [campo]: valor } : linea))
  }

  const retencionValida = () => {
    if (retencion === 'otra' && (porcentajeRetencion === null || porcentajeRetencion < 0 || porcentajeRetencion > 100)) {
      setErrorRetencion('Indica una retención entre 0 % y 100 %.')
      return false
    }
    setErrorRetencion('')
    return true
  }

  const guardar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (!retencionValida()) return
    const guardada = await onGuardar(datos)
    if (guardada) onRevisar(guardada)
  }

  const guardarBorrador = () => {
    if (retencionValida()) void onGuardar(datos)
  }

  // Cancelar descarta lo que no se ha guardado: si hay cambios, se pide confirmación antes.
  const cancelar = () => {
    if (sucio || contactoId !== contactoInicial) setConfirmarCancelar(true)
    else onCancelar()
  }

  const guardarDireccion = async () => {
    if (!cliente) return
    setGuardandoDireccion(true)
    setErrorDireccion('')
    setMensajeDireccion('')
    try {
      await onGuardarDireccion(cliente.id, direccion)
      setDireccionEditada({ contactoId: cliente.id, valor: direccion })
      setMensajeDireccion('Dirección fiscal guardada en el contacto.')
    } catch (error) {
      setErrorDireccion(error instanceof Error ? error.message : 'No se ha podido guardar la dirección.')
    } finally {
      setGuardandoDireccion(false)
    }
  }

  const serie = `F-${fecha ? fecha.slice(0, 4) : new Date().getFullYear()}`

  return (
    <form onSubmit={guardar}>
      <section className="rounded-[30px] border border-borde bg-tarjeta p-6 shadow-tarjeta" aria-labelledby="titulo-nueva-factura">
        <div className="flex items-center gap-3.5 border-b border-borde pb-4">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true"><ReceiptText className="size-5" /></span>
          <div className="min-w-0">
            <h2 id="titulo-nueva-factura" className="text-lg font-bold text-tinta">{factura ? 'Editar borrador' : 'Nueva factura'}</h2>
            <p className="truncate text-xs text-texto-suave">Cliente: {cliente ? `${cliente.nombre} · NIF ${cliente.nif}` : 'sin seleccionar'} · Serie {serie}, número al emitir</p>
          </div>
        </div>

        {!cliente ? (
          <p className="mt-4 flex items-center gap-3 rounded-control border border-acento/30 bg-acento-suave px-4 py-3 text-sm text-acento">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-acento text-xs font-bold text-white" aria-hidden="true">1</span>
            Antes de empezar, selecciona el cliente en «Clientes habituales».
          </p>
        ) : (
          <section className="mt-4 rounded-control border border-borde bg-white p-4" aria-label="Datos fiscales del cliente">
            <p className="text-xs font-semibold uppercase tracking-wide text-texto-suave">Cliente</p>
            <p className="mt-1 font-semibold text-tinta">{cliente.nombre}</p>
            <p className="text-sm text-texto-suave">NIF {cliente.nif}</p>
            <p className="text-sm text-texto-suave">{direccion || 'Dirección fiscal sin indicar'}</p>
            {!direccion && (
              <div className="mt-3 rounded-control bg-aviso-fondo p-4 text-sm">
                <p className="font-medium text-aviso">La dirección fiscal es necesaria para emitir. Puedes guardar el borrador mientras tanto.</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <DireccionAutocomplete className={`${claseCampo} bg-white`} placeholder="Calle, número, CP y municipio" value={direccion} onChange={valor => { setSucio(true); setDireccionEditada({ contactoId: cliente.id, valor }); setErrorDireccion(''); setMensajeDireccion('') }} />
                  <button className={`${btnSecundario} shrink-0`} type="button" disabled={guardando || guardandoDireccion || !direccion.trim()} onClick={() => void guardarDireccion()}>{guardandoDireccion ? 'Guardando…' : 'Guardar en el contacto'}</button>
                </div>
                {errorDireccion && <p role="alert" className="mt-2 text-xs text-error">{errorDireccion}</p>}
                {mensajeDireccion && <p role="status" className="mt-2 text-xs text-ok">{mensajeDireccion}</p>}
              </div>
            )}
          </section>
        )}

        <div className="mt-5 space-y-5">
          {lineas.map((linea, indice) => {
            const cuota = cuotaLinea(datos.lineas[indice])
            return (
              <fieldset key={indice} className="space-y-3">
                <legend className="sr-only">Línea {indice + 1}</legend>
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1"><span className={etiqueta}>Concepto</span>
                    <input className={claseCampo} maxLength={500} value={linea.descripcion} placeholder="Ej.: Catering evento de julio" onChange={evento => cambiarLinea(indice, 'descripcion', evento.target.value)} />
                  </label>
                  {lineas.length > 1 && (
                    <button type="button" aria-label={`Eliminar línea ${indice + 1}`} className="grid size-10 shrink-0 place-items-center rounded-control text-texto-suave hover:bg-error-fondo hover:text-error" onClick={() => { setSucio(true); setLineas(actuales => actuales.filter((_, posicion) => posicion !== indice)) }}><Trash2 size={17} /></button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <label><span className={etiqueta}>Cantidad</span><input className={claseCampo} type="number" min="0" step="0.0001" value={linea.cantidad} onChange={evento => cambiarLinea(indice, 'cantidad', evento.target.value)} /></label>
                  <label><span className={etiqueta}>Precio unitario</span><input className={claseCampo} type="number" min="0" step="0.0001" value={linea.precioUnitario} onChange={evento => cambiarLinea(indice, 'precioUnitario', evento.target.value)} /></label>
                  <label><span className={etiqueta}>IVA</span><select className={claseCampo} value={linea.ivaPorcentaje} onChange={evento => cambiarLinea(indice, 'ivaPorcentaje', evento.target.value)}><option value="">Selecciona IVA</option><option value="0">0 %</option><option value="4">4 %</option><option value="10">10 %</option><option value="21">21 %</option></select></label>
                  <label><span className={etiqueta}>Importe IVA</span><input readOnly tabIndex={-1} className={claseCampo} value={cuota === null ? '—' : euro(cuota)} /></label>
                </div>
              </fieldset>
            )
          })}
        </div>
        <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-acento hover:underline" onClick={() => { setSucio(true); setLineas(actuales => [...actuales, lineaVacia()]) }}><Plus size={15} />Añadir línea</button>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className={etiqueta}>Retención IRPF</span>
              <select className={claseCampo} value={retencion} onChange={evento => { setSucio(true); setRetencion(evento.target.value); setErrorRetencion('') }}><option value="0">Sin retención</option><option value="otra">Otra retención</option></select>
            </label>
            {retencion === 'otra' && <label><span className={etiqueta}>Porcentaje de retención</span>
              <div className="flex items-center gap-2"><input className={claseCampo} type="number" min="0" max="100" step="0.01" value={otraRetencion} onChange={evento => { setSucio(true); setOtraRetencion(evento.target.value); setErrorRetencion('') }} /><span className="text-sm">%</span></div>
            </label>}
            <label><span className={etiqueta}>Fecha de emisión</span><input type="date" className={claseCampo} value={fecha} onChange={evento => { setSucio(true); setFecha(evento.target.value) }} /></label>
            {errorRetencion && <p role="alert" className="text-xs text-error sm:col-span-2">{errorRetencion}</p>}
          </div>

          <aside className="rounded-[18px] bg-fondo p-5 text-[13px]" aria-label="Resumen de la factura">
            <dl className="space-y-2.5">
              <div className="flex justify-between gap-3 text-texto-suave"><dt>Base imponible</dt><dd className="font-medium text-tinta">{euro(desglose.base)}</dd></div>
              {desglose.grupos.length === 0
                ? <div className="flex justify-between gap-3 text-texto-suave"><dt>IVA</dt><dd className="font-medium text-tinta">{euro(0)}</dd></div>
                : desglose.grupos.map(grupo => <div key={grupo.tipo} className="flex justify-between gap-3 text-texto-suave"><dt>IVA ({grupo.tipo} %)</dt><dd className="font-medium text-tinta">{euro(grupo.cuota)}</dd></div>)}
              <div className="flex justify-between gap-3 text-texto-suave"><dt>Retención IRPF ({porcentajeRetencion ?? 0} %)</dt><dd className="font-medium text-tinta">{desglose.retencion > 0 ? `− ${euro(desglose.retencion)}` : euro(0)}</dd></div>
            </dl>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-t-2 border-borde pt-3">
              <span className="text-sm font-bold text-tinta">Total factura</span>
              <span className="text-xl font-bold text-tinta">{euro(desglose.total)}</span>
            </div>
            <p className="mt-2 text-[11px] text-texto-suave">Estimación: el cálculo definitivo lo valida el servidor al revisar.</p>
          </aside>
        </div>

        <p className="mt-5 rounded-control bg-fondo px-4 py-3 text-xs text-texto-suave">
          Al emitir la factura, Gestio genera su registro VERI*FACTU encadenado (simulación académica, sin envío a la Agencia Tributaria).
        </p>
      </section>

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="submit" className="inline-flex h-12 min-w-[180px] items-center justify-center rounded-pastilla bg-acento px-8 text-[15px] font-semibold text-white transition-colors hover:bg-acento-hover disabled:opacity-50" disabled={guardando}>Revisar y emitir</button>
        <button type="button" className="inline-flex h-12 items-center justify-center rounded-pastilla border border-borde bg-white px-6 text-[15px] font-semibold text-tinta transition-colors hover:bg-fondo disabled:opacity-50" disabled={guardando} onClick={guardarBorrador}>{guardando ? 'Guardando…' : 'Guardar borrador'}</button>
        <button type="button" className="inline-flex h-12 items-center justify-center rounded-pastilla border border-borde bg-white px-6 text-[15px] font-semibold text-tinta transition-colors hover:bg-fondo disabled:opacity-50" disabled={guardando} onClick={cancelar}>Cancelar</button>
      </div>

      {confirmarCancelar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/55 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-cancelar-factura" className="w-full max-w-md rounded-2xl bg-fondo p-6 shadow-2xl">
            <h2 id="titulo-cancelar-factura" className="text-xl font-bold">Descartar cambios</h2>
            <p className="mt-2 text-sm text-tinta">Hay cambios sin guardar en esta factura. Si cancelas, se perderán{factura ? ' (el borrador guardado no se borra)' : ''}.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button className={btnSecundario} type="button" onClick={() => setConfirmarCancelar(false)}>Seguir editando</button>
              <button className="rounded-pastilla bg-tinta px-5 py-2.5 text-sm font-semibold text-white hover:bg-tinta-hover" type="button" onClick={() => { setConfirmarCancelar(false); onCancelar() }}>Descartar</button>
            </div>
          </section>
        </div>
      )}
    </form>
  )
}
