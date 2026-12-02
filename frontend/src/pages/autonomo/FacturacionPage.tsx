import { useAuth } from '../../context/useAuth'
import { FacturacionVista } from '../../features/facturacion/FacturacionVista'

export function FacturacionPage() {
  const { perfilActivo } = useAuth()
  if (!perfilActivo) return null
  const emisorNombre = [perfilActivo.nombre, perfilActivo.primerApellido, perfilActivo.segundoApellido].filter(Boolean).join(' ')
  return <FacturacionVista autonomoId={perfilActivo.id} emisorNombre={emisorNombre} />
}
