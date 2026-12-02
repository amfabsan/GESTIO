import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

type Opcion = { valor: string; texto: string }

// Sustituye al <select> nativo, cuya lista desplegable no se puede estilar. Patrón «listbox» de ARIA:
// botón con aria-expanded, lista con role="listbox", flechas/Inicio/Fin para moverse, Enter o espacio para elegir y Escape para cerrar.
export function SelectorPastilla({ opciones, valor, onCambiar, etiqueta }: {
  opciones: Opcion[]
  valor: string
  onCambiar: (valor: string) => void
  etiqueta: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const idLista = useId()
  const actual = opciones.find(o => o.valor === valor) ?? opciones[0]

  useEffect(() => {
    if (!abierto) return
    lista.current?.focus()
    const alPulsarFuera = (evento: MouseEvent) => {
      if (!contenedor.current?.contains(evento.target as Node)) setAbierto(false)
    }
    document.addEventListener('mousedown', alPulsarFuera)
    return () => document.removeEventListener('mousedown', alPulsarFuera)
  }, [abierto])

  function abrir() {
    setActivo(Math.max(opciones.findIndex(o => o.valor === valor), 0))
    setAbierto(true)
  }

  function elegir(indice: number) {
    onCambiar(opciones[indice].valor)
    setAbierto(false)
    boton.current?.focus()
  }

  function alTeclearLista(evento: KeyboardEvent) {
    const teclas: Record<string, () => void> = {
      ArrowDown: () => setActivo(i => Math.min(i + 1, opciones.length - 1)),
      ArrowUp: () => setActivo(i => Math.max(i - 1, 0)),
      Home: () => setActivo(0),
      End: () => setActivo(opciones.length - 1),
      Enter: () => elegir(activo),
      ' ': () => elegir(activo),
      Escape: () => { setAbierto(false); boton.current?.focus() },
      Tab: () => setAbierto(false),
    }
    const accion = teclas[evento.key]
    if (!accion) return
    if (evento.key !== 'Tab') evento.preventDefault()
    accion()
  }

  return (
    <div ref={contenedor} className="relative">
      <button
        ref={boton}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-label={`${etiqueta}: ${actual?.texto ?? ''}`}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={evento => { if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') { evento.preventDefault(); abrir() } }}
        className={`inline-flex h-10 items-center gap-2 rounded-pastilla border bg-tarjeta pl-4 pr-3 text-sm font-semibold text-tinta transition-colors hover:bg-fondo ${abierto ? 'border-acento' : 'border-borde'}`}
      >
        {actual?.texto}
        <ChevronDown className={`size-4 text-texto-suave transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          tabIndex={-1}
          aria-label={etiqueta}
          aria-activedescendant={`${idLista}-${activo}`}
          onKeyDown={alTeclearLista}
          className="absolute left-0 top-full z-30 mt-2 min-w-full rounded-[18px] border border-borde bg-tarjeta p-1.5 shadow-tarjeta outline-none"
        >
          {opciones.map((o, i) => {
            const elegido = o.valor === valor
            return (
              <li
                key={o.valor}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={elegido}
                onMouseEnter={() => setActivo(i)}
                onClick={() => elegir(i)}
                className={`flex cursor-pointer items-center justify-between gap-4 whitespace-nowrap rounded-[12px] px-3 py-2 text-sm ${elegido ? 'font-semibold text-acento' : 'text-tinta'} ${i === activo ? 'bg-acento-suave/60' : ''}`}
              >
                {o.texto}
                {elegido && <Check className="size-4" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
