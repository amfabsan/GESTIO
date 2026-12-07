import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye, Pencil, Trash2, Users } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { btnSecundario } from '../../components/ui/estilos'
import { DireccionAutocomplete } from '../../components/ui/DireccionAutocomplete'
import { crearContacto, listarContactos, type Contacto, type GuardarContacto } from '../contactos/contactosApi'
import { FormularioContacto } from '../contactos/components/FormularioContacto'
import { obtenerDetalleError } from '../../services/apiClient'
import { formatearEuros } from '../../utils/formato'
import { FacturaFormulario } from './FacturaFormulario'
import { FacturaDetalleModal } from './FacturaDetalleModal'
import { comprobarFactura, eliminarBorrador, emitirFactura, guardarBorrador, guardarDireccionFiscal, guardarDireccionFiscalEmisor, listarFacturas, obtenerDireccionFiscalEmisor, obtenerFactura, type Factura, type FacturaLista, type GuardarFactura } from './facturacionApi'
import { listarRegistros, type RegistroFacturacion } from './registrosApi'
import { RegistroVerifactuVista } from './RegistroVerifactuVista'

type Props = { autonomoId: string; soloLectura?: boolean; emisorNombre?: string }
type Pestaña = 'EMITIDAS' | 'BORRADORES' | 'REGISTRO'
type Modal = { factura: Factura; modo: 'revision' | 'emitida' | 'consulta'; error?: string | null }

// Medidas del Figma «Facturas_Nueva_Factura_Click» (nodo 8:505).
const tarjeta = 'rounded-[30px] border border-borde bg-tarjeta shadow-tarjeta'
const degradado = 'bg-[linear-gradient(-72deg,#141e38_29.8%,#30158a_57.8%,#6225cd_85.8%)]'
const fechaCorta = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
const iniciales = (nombre: string) => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('') || '?'

export function FacturacionVista({ autonomoId, soloLectura = false, emisorNombre = '' }: Props) {
  const [facturas, setFacturas] = useState<FacturaLista[]>([])
  const [registros, setRegistros] = useState<RegistroFacturacion[]>([])
  const [errorRegistros, setErrorRegistros] = useState<string | null>(null)
  const [contactos, setContactos] = useState<Contacto[]>([])
  const [dialogoContacto, setDialogoContacto] = useState(false)
  const [guardandoContacto, setGuardandoContacto] = useState(false)
  const [errorContacto, setErrorContacto] = useState<string | null>(null)
  const [direccionFiscalEmisor, setDireccionFiscalEmisor] = useState('')
  const [facturaEditada, setFacturaEditada] = useState<Factura | null>(null)
  // El cliente vive aquí porque lo elige «Clientes habituales». Se fija en los mismos tres sitios donde
  // cambia el borrador abierto (nueva factura, abrir un borrador y guardar), así nunca queda el de otro.
  const [contactoId, setContactoId] = useState('')
  const [reinicioFormulario, setReinicioFormulario] = useState(0)
  const [pestaña, setPestaña] = useState<Pestaña>('EMITIDAS')
  const [modal, setModal] = useState<Modal | null>(null)
  const [eliminar, setEliminar] = useState<FacturaLista | null>(null)
  // Solo la primera carga sustituye la página por «Cargando…»: las recargas tras guardar o eliminar no deben
  // desmontar el formulario, que ahora está siempre a la vista.
  const [cargaInicial, setCargaInicial] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setError(null)
    try {
      // Los registros se piden aparte: si su endpoint falla, las facturas deben seguir funcionando.
      const cadena = listarRegistros(autonomoId).then(
        datos => { setRegistros(datos); setErrorRegistros(null) },
        excepcion => { setRegistros([]); setErrorRegistros(obtenerDetalleError(excepcion) ?? 'No se han podido cargar los registros de facturación.') })
      const [lista, agenda, direccion] = await Promise.all([listarFacturas(autonomoId), listarContactos(autonomoId), soloLectura ? Promise.resolve('') : obtenerDireccionFiscalEmisor(autonomoId)])
      await cadena
      setFacturas(lista)
      setContactos(agenda)
      setDireccionFiscalEmisor(actual => actual.trim() ? actual : direccion)
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'No se ha podido cargar la facturación.')
    } finally {
      setCargaInicial(false)
    }
  }, [autonomoId, soloLectura])

  useEffect(() => { void cargar() }, [cargar])

  const guardarContacto = async (datos: GuardarContacto) => {
    setGuardandoContacto(true)
    setErrorContacto(null)
    try {
      const creado = await crearContacto(autonomoId, datos)
      setContactos(actuales => [...actuales, creado])
      if (creado.activo && (creado.clasificacion === 'CLIENTE' || creado.clasificacion === 'AMBOS')) setContactoId(creado.id)
      setDialogoContacto(false)
    } catch (excepcion) {
      setErrorContacto(obtenerDetalleError(excepcion) ?? 'No se ha podido crear el contacto.')
    } finally {
      setGuardandoContacto(false)
    }
  }

  const borradores = useMemo(() => facturas.filter(factura => factura.estado === 'BORRADOR'), [facturas])
  const emitidas = useMemo(() => facturas.filter(factura => factura.estado === 'EMITIDA'), [facturas])
  const registroPorFactura = useMemo(() => new Map(registros.map(r => [r.facturaId, r])), [registros])
  const clientes = useMemo(() => contactos.filter(c => c.activo && (c.clasificacion === 'CLIENTE' || c.clasificacion === 'AMBOS')), [contactos])

  const nuevaFactura = () => {
    setFacturaEditada(null)
    setContactoId('')
    setReinicioFormulario(actual => actual + 1)
    setError(null)
  }

  const guardar = async (datos: GuardarFactura): Promise<Factura | null> => {
    setGuardando(true)
    setError(null)
    try {
      if (direccionFiscalEmisor.trim()) {
        const guardada = await guardarDireccionFiscalEmisor(autonomoId, direccionFiscalEmisor)
        setDireccionFiscalEmisor(guardada)
      }
      const guardada = await guardarBorrador(autonomoId, datos, facturaEditada?.id)
      setFacturaEditada(guardada)
      setContactoId(guardada.contactoId ?? '')
      await cargar()
      return guardada
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'No se ha podido guardar el borrador.')
      return null
    } finally {
      setGuardando(false)
    }
  }

  const revisar = async (borrador: Factura) => {
    setGuardando(true)
    setError(null)
    try {
      const comprobada = await comprobarFactura(autonomoId, borrador.id)
      setModal({ factura: comprobada, modo: 'revision' })
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'Corrige los errores antes de emitir.')
    } finally {
      setGuardando(false)
    }
  }

  const confirmarEmision = async () => {
    if (!modal) return
    setGuardando(true)
    setModal(actual => actual ? { ...actual, error: null } : actual)
    try {
      const emitida = await emitirFactura(autonomoId, modal.factura.id)
      setModal({ factura: emitida, modo: 'emitida' })
      // La factura emitida ya no se puede editar: el formulario vuelve a «Nueva factura».
      nuevaFactura()
      setPestaña('EMITIDAS')
      await cargar()
    } catch (excepcion) {
      setModal(actual => actual ? { ...actual, error: obtenerDetalleError(excepcion) ?? 'No se ha podido emitir la factura.' } : actual)
    } finally {
      setGuardando(false)
    }
  }

  const consultar = async (facturaId: string) => {
    setGuardando(true)
    try {
      const detalle = await obtenerFactura(autonomoId, facturaId)
      setModal({ factura: detalle, modo: 'consulta' })
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'No se ha podido consultar la factura.')
    } finally {
      setGuardando(false)
    }
  }

  const editarBorrador = async (facturaId: string) => {
    setGuardando(true)
    setError(null)
    try {
      const borrador = await obtenerFactura(autonomoId, facturaId)
      setFacturaEditada(borrador)
      setContactoId(borrador.contactoId ?? '')
      setModal(null)
      document.getElementById('titulo-nueva-factura')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (excepcion) {
      setError(obtenerDetalleError(excepcion) ?? 'No se ha podido abrir el borrador.')
    } finally {
      setGuardando(false)
    }
  }

  const guardarDireccion = async (id: string, direccion: string) => {
    try {
      await guardarDireccionFiscal(autonomoId, id, direccion)
      setContactos(actuales => actuales.map(contacto => contacto.id === id ? { ...contacto, direccion } : contacto))
      setError(null)
    } catch (excepcion) {
      throw new Error(obtenerDetalleError(excepcion) ?? 'No se ha podido guardar la dirección fiscal.', { cause: excepcion })
    }
  }

  const confirmarEliminacion = async () => {
    if (!eliminar) return
    setErrorEliminar(null)
    try {
      await eliminarBorrador(autonomoId, eliminar.id)
      if (facturaEditada?.id === eliminar.id) nuevaFactura()
      setEliminar(null)
      await cargar()
    } catch (excepcion) {
      setErrorEliminar(obtenerDetalleError(excepcion) ?? 'No se ha podido eliminar el borrador.')
    }
  }

  const irAEdicionDesdeModal = () => {
    if (modal?.factura.estado === 'BORRADOR') void editarBorrador(modal.factura.id)
  }

  const pestañas: { clave: Pestaña; titulo: string; contador: number }[] = [
    { clave: 'EMITIDAS', titulo: 'Emitidas', contador: emitidas.length },
    { clave: 'BORRADORES', titulo: 'Borradores', contador: borradores.length },
    { clave: 'REGISTRO', titulo: 'Cadena VERI*FACTU', contador: registros.length },
  ]

  const registroFacturas = (
    <section className={`${tarjeta} p-6`} aria-labelledby="titulo-registro-facturas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-registro-facturas" className="text-lg font-bold text-tinta">Registro de facturas</h2>
        <nav className="flex flex-wrap gap-1 rounded-pastilla bg-fondo p-1" aria-label="Secciones de facturación">
          {pestañas.map(item => (
            <button key={item.clave} type="button" onClick={() => setPestaña(item.clave)} aria-current={pestaña === item.clave ? 'page' : undefined}
              className={`rounded-pastilla px-3.5 py-1.5 text-sm transition-colors ${pestaña === item.clave ? 'bg-tinta font-semibold text-white' : 'text-texto-suave hover:text-tinta'}`}>
              {item.titulo} ({item.contador})
            </button>
          ))}
        </nav>
      </div>

      {pestaña === 'EMITIDAS' && (emitidas.length === 0 ? <Vacio texto="No hay facturas emitidas." /> : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-center text-sm">
            <thead className="text-[13px] font-semibold text-tinta"><tr className="border-b border-borde"><th className="py-2.5 font-semibold">N.º de factura</th><th className="py-2.5 font-semibold">Cliente</th><th className="py-2.5 font-semibold">Emisión</th><th className="py-2.5 font-semibold">Total</th><th className="py-2.5 font-semibold">VERI*FACTU</th></tr></thead>
            <tbody>
              {emitidas.map(factura => {
                const registro = registroPorFactura.get(factura.id)
                return (
                  <tr key={factura.id} className="cursor-pointer border-b border-borde last:border-0 hover:bg-fondo/60" onClick={() => void consultar(factura.id)}>
                    <td className="py-2.5"><button type="button" className="font-medium text-tinta hover:underline" onClick={evento => { evento.stopPropagation(); void consultar(factura.id) }}>{factura.numeroVisible}</button></td>
                    <td className="py-2.5 text-tinta">{factura.clienteNombre || '—'}</td>
                    <td className="py-2.5 text-tinta">{fechaCorta(factura.fecha)}</td>
                    <td className="py-2.5 text-tinta">{factura.total === null ? '—' : formatearEuros(factura.total)}</td>
                    <td className="py-2.5">
                      {errorRegistros ? <span className="text-xs text-texto-suave" title={errorRegistros}>No disponible</span>
                        : registro ? <span className="rounded-pastilla bg-ok-fondo px-2.5 py-1 text-[11px] font-semibold text-ok">Registrada #{registro.secuencia}</span>
                          : <span className="rounded-pastilla bg-error-fondo px-2.5 py-1 text-[11px] font-semibold text-error">Sin registro</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}

      {pestaña === 'BORRADORES' && (borradores.length === 0 ? <Vacio texto="No hay borradores guardados." /> : (
        <ul className="mt-4 divide-y divide-borde">
          {borradores.map(factura => (
            <li key={factura.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 ${facturaEditada?.id === factura.id ? 'rounded-control bg-acento-suave/50 px-2' : ''}`}>
              <div className="min-w-0">
                <p className="font-medium text-tinta">{factura.clienteNombre || 'Cliente sin seleccionar'}{facturaEditada?.id === factura.id && <span className="ml-2 text-xs font-semibold text-acento">Abierto en el formulario</span>}</p>
                <p className="text-xs text-texto-suave">{fechaCorta(factura.fecha)} · {factura.numeroLineas} {factura.numeroLineas === 1 ? 'línea' : 'líneas'} · {factura.total === null ? 'Importe pendiente' : formatearEuros(factura.total)} · <span className="text-aviso">sin número asignado</span></p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={btnSecundario} type="button" onClick={() => void consultar(factura.id)}><Eye size={15} />Vista previa</button>
                {!soloLectura && <>
                  <button className={btnSecundario} type="button" onClick={() => void editarBorrador(factura.id)}><Pencil size={15} />Editar</button>
                  <button className="inline-flex items-center gap-2 rounded-pastilla border border-error-fondo px-4 py-2 text-sm font-semibold text-error hover:bg-error-fondo/40" type="button" onClick={() => { setEliminar(factura); setErrorEliminar(null) }}><Trash2 size={15} />Eliminar</button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      ))}

      {pestaña === 'REGISTRO' && (errorRegistros
        ? <p role="alert" className="mt-4 rounded-control bg-error-fondo p-3 text-sm text-error">{errorRegistros}</p>
        : <RegistroVerifactuVista autonomoId={autonomoId} registros={registros} />)}
    </section>
  )

  return (
    <section className="min-h-screen bg-fondo px-4 py-7 text-tinta sm:px-8 lg:px-9 lg:py-[50px]" aria-labelledby="titulo-facturacion">
      <div className="mx-auto max-w-[1160px]">
        <PageHeader titulo="Facturas" subtitulo={soloLectura ? 'Consulta de facturas del autónomo vinculado.' : 'Emite facturas a tus clientes y consulta las anteriores'} />
        {error && <p role="alert" className="mt-4 rounded-control bg-error-fondo p-3 text-sm text-error">{error}</p>}
        {cargaInicial ? <p className="py-10 text-sm text-texto-suave" role="status">Cargando facturas…</p>
          : soloLectura ? <div className="mt-6">{registroFacturas}</div>
            : (
              <div className="mt-6 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_330px]">
                <div className="min-w-0 space-y-7">
                  <section className={`${degradado} flex flex-wrap items-center justify-between gap-5 rounded-[24px] px-6 py-6 text-white shadow-tarjeta`} aria-label="Datos del emisor">
                    <div className="flex items-center gap-4">
                      <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-white/15 text-lg font-bold" aria-hidden="true">{iniciales(emisorNombre)}</span>
                      <div>
                        <p className="text-base font-semibold">{emisorNombre || 'Emisor'}</p>
                        <p className="text-xs text-white/70">Emisor de las facturas</p>
                      </div>
                    </div>
                    <label className="w-full max-w-[340px] text-right">
                      <span className="mb-1 block text-xs text-white/75">Dirección fiscal (obligatoria para emitir)</span>
                      <DireccionAutocomplete
                        multiline
                        disabled={guardando}
                        className="w-full rounded-control border border-white/20 bg-white/10 px-3 py-2 text-right text-sm text-white placeholder:text-white/50 outline-none focus:border-white/60"
                        value={direccionFiscalEmisor}
                        onChange={setDireccionFiscalEmisor}
                        placeholder="Calle, número, código postal y municipio"
                      />
                      <span className="mt-1 block text-[11px] text-white/60">Se guarda en tu perfil al guardar el borrador.</span>
                    </label>
                  </section>

                  {registroFacturas}

                  <FacturaFormulario
                    key={`${facturaEditada?.id ?? 'nueva'}-${reinicioFormulario}`}
                    factura={facturaEditada}
                    contactoId={contactoId}
                    contactos={contactos}
                    guardando={guardando}
                    onGuardar={guardar}
                    onGuardarDireccion={guardarDireccion}
                    onRevisar={borrador => void revisar(borrador)}
                    onCancelar={nuevaFactura}
                  />
                </div>

                <aside className={`${tarjeta} p-6 xl:sticky xl:top-6`} aria-labelledby="titulo-clientes-habituales">
                  <div className="flex items-center gap-3.5 border-b border-borde pb-4">
                    <span className="grid size-[42px] shrink-0 place-items-center rounded-control bg-fondo text-tinta" aria-hidden="true"><Users className="size-5" /></span>
                    <div>
                      <h2 id="titulo-clientes-habituales" className="text-lg font-bold text-tinta">Clientes habituales</h2>
                      <p className="text-xs text-texto-suave">Elige a quién va la factura</p>
                    </div>
                  </div>
                  {clientes.length === 0 ? <p className="py-6 text-center text-sm text-texto-suave">Aún no tienes clientes en tu agenda.</p> : (
                    <ul className="mt-2 max-h-[360px] overflow-y-auto" role="radiogroup" aria-label="Cliente de la factura">
                      {clientes.map(cliente => (
                        <li key={cliente.id}>
                          <label className={`flex cursor-pointer items-center gap-3 rounded-control px-2 py-2.5 transition-colors ${contactoId === cliente.id ? 'bg-acento-suave/60' : 'hover:bg-fondo'}`}>
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento" aria-hidden="true">{iniciales(cliente.nombre)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-tinta">{cliente.nombre}</span>
                              <span className="block truncate text-xs text-texto-suave">{cliente.email || `NIF ${cliente.nif}`}</span>
                            </span>
                            <input type="radio" name="cliente-factura" className="size-4 accent-acento disabled:cursor-not-allowed" checked={contactoId === cliente.id} disabled={guardando} onChange={() => setContactoId(cliente.id)} />
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" className="mt-4 flex h-11 w-full items-center justify-center rounded-pastilla border border-borde bg-white text-sm font-semibold text-tinta transition-colors hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-50" disabled={guardando || guardandoContacto} onClick={() => { setErrorContacto(null); setDialogoContacto(true) }}>Añadir cliente</button>
                </aside>
              </div>
            )}
      </div>
      {modal && <FacturaDetalleModal factura={modal.factura} modo={modal.modo} cargando={guardando} error={modal.error} onVolver={() => setModal(null)} onConfirmar={() => void confirmarEmision()} onCerrar={() => setModal(null)} onEditar={irAEdicionDesdeModal} onConsultar={() => setModal(actual => actual ? { ...actual, modo: 'consulta' } : actual)} />}
      {dialogoContacto && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-tinta/55 p-0 sm:items-center sm:p-4" onMouseDown={evento => { if (evento.target === evento.currentTarget && !guardandoContacto) setDialogoContacto(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="titulo-alta-contacto-factura" className="max-h-[95vh] w-full overflow-y-auto rounded-t-2xl bg-fondo p-5 shadow-2xl sm:max-w-xl sm:rounded-2xl sm:p-7">
          <div className="mb-5">
            <h2 id="titulo-alta-contacto-factura" className="text-2xl text-tinta">Añadir cliente</h2>
            <p className="mt-1 text-sm text-texto-suave">Introduce los datos para incorporarlo a tu agenda.</p>
          </div>
          <FormularioContacto key="nuevo-cliente-factura" enviando={guardandoContacto} error={errorContacto} onCancelar={() => setDialogoContacto(false)} onGuardar={datos => void guardarContacto(datos)} />
        </section>
      </div>}
      {eliminar && <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/55 p-4"><section role="alertdialog" aria-modal="true" aria-labelledby="titulo-eliminar-factura" className="w-full max-w-md rounded-2xl bg-fondo p-6 shadow-2xl"><h2 id="titulo-eliminar-factura" className="text-xl font-bold">Eliminar borrador</h2><p className="mt-2 text-sm text-tinta">¿Quieres eliminar este borrador? Esta acción no se puede deshacer.</p>{errorEliminar && <p role="alert" className="mt-3 text-sm text-error">{errorEliminar}</p>}<div className="mt-5 flex justify-end gap-2"><button className={btnSecundario} type="button" onClick={() => setEliminar(null)}>Cancelar</button><button className="rounded-pastilla bg-error px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90" type="button" onClick={() => void confirmarEliminacion()}>Eliminar</button></div></section></div>}
    </section>
  )
}

function Vacio({ texto }: { texto: string }) {
  return <p className="py-8 text-center text-sm text-texto-suave">{texto}</p>
}
