# Brief: rediseño de interfaces (Figma de Bellas Artes)

Fecha: 2026-11-28 · Rama: `RediseñoInterfaces`
Fuente: Figma `FA5bDeZY2rWUsxVEey7QEA` («Gestió · v3 Revisión (Copia)»), página «Page 1» (pantallas) y «Componentes».

## Solución que el desarrollador cree correcta
Aplicar el diseño del Figma a lo que ya existe en la app. Lo que el Figma trae y la app no tiene
implementado **no se añade ni se muestra** (nada de funcionalidades fantasma: ni botones muertos,
ni maquetas con datos inventados).

## A quién va dirigido
Demo del proyecto y diseño final del producto (autónomo y gestor, todo lo existente).

## Fuera de alcance
Todo lo que necesite backend nuevo: landing con acceso/registro, «Pregúntale a Gestio»,
simulador de desglose (+500 / +1.000), tarjetas o datos que la API no proporciona, etc.
Sigue vigente el rechazo UT23: `/f/:codigo` sin enlaces hacia la app privada.

## «Terminado» observable
- Todo sigue funcionando igual que antes del cambio de interfaz (mismas rutas, mismos flujos,
  mismas llamadas a la API).
- `node .claude/scripts/run-checks.js` en verde (backend + `npm run lint && npm run build`).
- Capturas de las pantallas rediseñadas en la app para compararlas con el Figma.

## Decisiones (tras el escéptico)
- Lo que existe y no está en el Figma (Estimación, Contactos, Mi asesoría, Perfil fiscal) se mantiene con el estilo nuevo.
- Lo fantasma se elimina: «Equipo» y los enlaces falsos «Facturas»/«Calendario» del gestor, y los datos inventados de Inicio.
- Sin recolorado global: tokens semánticos en `@theme` (capa 1) y cada pantalla migra en su capa; grep final sin hex antiguos.
- Tokens con nombre propio; no se redefinen `rounded-*`/`shadow-*` de Tailwind.
- Fuente: Geist con `@fontsource-variable/geist` (aprobado por el desarrollador el 2026-11-28; anotado en TechStack.md).
- Móvil (el Figma no lo trae): barra lateral como cajón con botón ☰ por debajo de `md` (decisión de criterio nuestra).
- La factura impresa conserva sus colores; tras las capas de layout y Facturas se comprueba el PDF.
- «Funciona igual» = checklist manual en el navegador por capa con capturas antes/después (no hay pruebas de frontend).
- Rojo de error #B3261E elegido por nosotros (el Figma solo da el fondo rojo).
