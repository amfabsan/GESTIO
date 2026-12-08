import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
    Bell,
    Calculator,
    CalendarDays,
    CircleHelp,
    ClipboardCheck,
    FileText,
    Handshake,
    House,
    Inbox,
    Menu,
    MessagesSquare,
    Users,
    UsersRound,
    X,
} from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { AyudaDialogo } from './AyudaDialogo'
import { useConversaciones } from '../../features/documentos/hooks/useConversaciones'
import { BandejNotificaciones } from '../../features/notificaciones/components/BandejNotificaciones'
import { obtenerEtiquetaRol, obtenerIniciales, obtenerNombreCompleto } from '../../utils/usuarios'

type Icono = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
// «tambien»: otras rutas en las que el enlace cuenta como activo (p. ej. una pestaña de la misma pantalla).
type Enlace = { ruta: string; texto: string; icono: Icono; tambien?: string[] }

// Enlaces de navegación; las acciones sin ruta (como Ayuda) se añaden aparte en el menú común.
const ENLACES_AUTONOMO: Enlace[] = [
    { ruta: '/autonomo/inicio', texto: 'Inicio', icono: House },
    { ruta: '/autonomo/buzon', texto: 'Buzón', icono: Inbox },
    { ruta: '/autonomo/calendario', texto: 'Calendario', icono: CalendarDays },
    { ruta: '/autonomo/facturas', texto: 'Facturas', icono: FileText },
    { ruta: '/autonomo/estimacion', texto: 'Estimación', icono: Calculator },
    { ruta: '/autonomo/contactos', texto: 'Contactos', icono: Users },
    { ruta: '/autonomo/mi-asesoria', texto: 'Mi asesoría', icono: Handshake },
    { ruta: '/notificaciones', texto: 'Notificaciones', icono: Bell },
]

const ENLACES_GESTOR: Enlace[] = [
    // Solicitudes es una pestaña de Clientes (Figma «Gestor_Clientes_Solicitudes»), no un enlace propio.
    { ruta: '/gestor/clientes', texto: 'Clientes', icono: UsersRound, tambien: ['/gestor/solicitudes'] },
    { ruta: '/gestor/bandeja-validacion', texto: 'Bandeja', icono: ClipboardCheck },
    { ruta: '/notificaciones', texto: 'Notificaciones', icono: Bell },
]

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
    `flex h-[42px] items-center gap-3 rounded-control px-3 text-[17px] font-medium transition-colors ${
        isActive ? 'bg-acento text-white' : 'text-white/85 hover:bg-white/10 hover:text-white'
    }`

function Separador() {
    return <hr className="mx-[-2px] my-5 border-white/15" />
}

export function BarraLateral() {
    const { perfilActivo, esGestor } = useAuth()
    const { pathname } = useLocation()
    const [abierta, setAbierta] = useState(false)
    const [ayudaAbierta, setAyudaAbierta] = useState(false)
    const refNav = useRef<HTMLElement>(null)
    const refBoton = useRef<HTMLButtonElement>(null)
    const refBotonAyuda = useRef<HTMLButtonElement>(null)

    const conversaciones = useConversaciones(perfilActivo?.id)
    const sinLeer = conversaciones?.datos.reduce((total, item) => total + item.sinLeer, 0) ?? 0

    // En móvil el cajón se cierra al pulsar un enlace (onClick del <nav>) y con Escape. Al abrirlo el foco entra en
    // el primer enlace; al cerrarlo con Escape vuelve al botón ☰.
    useEffect(() => {
        if (!abierta) return
        refNav.current?.querySelector<HTMLElement>('a')?.focus()
        const cerrarConEscape = (evento: KeyboardEvent) => {
            if (evento.key !== 'Escape' || ayudaAbierta) return
            setAbierta(false)
            refBoton.current?.focus()
        }
        window.addEventListener('keydown', cerrarConEscape)
        return () => window.removeEventListener('keydown', cerrarConEscape)
    }, [abierta, ayudaAbierta])

    const cerrarAyuda = () => {
        setAyudaAbierta(false)
        window.requestAnimationFrame(() => refBotonAyuda.current?.focus())
    }

    const navegarDesdeAyuda = () => {
        setAyudaAbierta(false)
        if (abierta) setAbierta(false)
        window.requestAnimationFrame(() => (abierta ? refBoton.current : refBotonAyuda.current)?.focus())
    }

    if (!perfilActivo) return null

    const nombreCompleto = obtenerNombreCompleto(perfilActivo.nombre, perfilActivo.primerApellido, perfilActivo.segundoApellido)
    const enlaces = esGestor ? ENLACES_GESTOR : ENLACES_AUTONOMO

    return (
        <>
            {/* Barra superior solo en móvil (el Figma no trae marcos móviles: decisión nuestra). */}
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-tinta px-4 text-white md:hidden">
                <Link className="text-lg font-bold" to={esGestor ? '/gestor/clientes' : '/autonomo/inicio'}>
                    Gestio
                </Link>
                <div className="flex items-center gap-2">
                    <BandejNotificaciones usuarioId={perfilActivo?.id} />
                    <button
                        ref={refBoton}
                        aria-controls="barra-lateral"
                        aria-expanded={abierta}
                        aria-label={abierta ? 'Cerrar menú' : 'Abrir menú'}
                        className="grid size-10 place-items-center rounded-control hover:bg-white/10"
                        type="button"
                        onClick={() => setAbierta((valor) => !valor)}
                    >
                        {abierta ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
                    </button>
                </div>
            </header>

            {abierta && (
                <div aria-hidden="true" className="fixed inset-0 z-30 bg-tinta/50 md:hidden" onClick={() => setAbierta(false)} />
            )}

            <nav
                id="barra-lateral"
                ref={refNav}
                aria-label="Navegación principal"
                onClick={(evento) => (evento.target as HTMLElement).closest('a') && setAbierta(false)}
                className={`fixed inset-y-0 left-0 z-40 flex w-[205px] shrink-0 flex-col overflow-y-auto px-3 pb-6 pt-16 text-white transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
                    abierta ? 'translate-x-0' : 'invisible -translate-x-full md:visible'
                } bg-degradado-gestio`}
            >
                <ul className="flex flex-col gap-[25px]">
                    {enlaces.map(({ ruta, texto, icono: IconoEnlace, tambien = [] }) => (
                        <li key={ruta}>
                            <NavLink className={({ isActive }) => claseEnlace({ isActive: isActive || tambien.some(r => pathname.startsWith(r)) })} to={ruta}>
                                <IconoEnlace className="size-4 shrink-0" aria-hidden />
                                {texto}
                            </NavLink>
                        </li>
                    ))}
                </ul>

                <Separador />

                <NavLink className={claseEnlace} to="/mensajes">
                    <MessagesSquare className="size-4 shrink-0" aria-hidden />
                    Mensajes
                    {sinLeer > 0 && (
                        <span
                            aria-label={`${sinLeer} ${sinLeer === 1 ? 'mensaje' : 'mensajes'} sin leer`}
                            className="ml-auto grid min-w-[19px] place-items-center rounded-pastilla bg-acento px-1.5 text-xs font-semibold text-white"
                        >
                            {sinLeer}
                        </span>
                    )}
                </NavLink>

                <button
                    ref={refBotonAyuda}
                    type="button"
                    aria-haspopup="dialog"
                    aria-controls="dialogo-ayuda"
                    onClick={() => setAyudaAbierta(true)}
                    className={`${claseEnlace({ isActive: false })} mt-3 w-full text-left`}
                >
                    <CircleHelp className="size-4 shrink-0" aria-hidden />
                    Ayuda
                </button>

                <Separador />

                {/* Tarjeta de cuenta del Figma. Lleva a la elección de perfil (Sprint 1 sin login), como el navbar anterior. */}
                <Link
                    className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-white/10"
                    to="/users"
                    aria-label={`Cambiar usuario. Perfil actual: ${nombreCompleto}`}
                >
                    <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento">
                        {obtenerIniciales(nombreCompleto)}
                    </span>
                    <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{nombreCompleto}</span>
                        <span className="mt-1 inline-block rounded-pastilla bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                            {obtenerEtiquetaRol(perfilActivo.rol)}
                        </span>
                    </span>
                </Link>
            </nav>
            {ayudaAbierta && <AyudaDialogo onCerrar={cerrarAyuda} onNavegar={navegarDesdeAyuda} />}
        </>
    )
}
