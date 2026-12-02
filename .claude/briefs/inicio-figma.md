# Brief: Inicio del autónomo fiel al Figma

Fecha: 2026-12-02 · Rama: `master` (sin commits de Claude)
Fuente: Figma `FA5bDeZY2rWUsxVEey7QEA`, nodo `8:58` («Home»).

## Solución que el desarrollador cree correcta
Copiar el layout del Figma (tarjeta degradada «A pagar este trimestre», tarjeta de asesoría, «Por revisar»,
«Ingresos y gastos», checklist del trimestre y «Documentos recientes") **solo con datos reales**
de APIs que ya existen. Lo que no se calcula se muestra como «Sin calcular», nunca con una cifra inventada.
«Pregúntale a Gestio» no se pone.

## A quién va dirigido
Autónomo en la demo del proyecto.

## Fuera de alcance
- Backend nuevo (modelos 130/111/115, desglose por categorías tipo «Ventas caja / TPV», nombre del gestor).
- «Pregúntale a Gestio» y el punto verde de «en línea» del asesor.
- Cambiar otras pantallas.

## «Terminado» observable
- `node .claude/scripts/run-checks.js` en verde.
- Captura de `/autonomo/inicio` con la misma estructura que el Figma y datos de la API (o estados vacíos honestos).
- Cada tarjeta enlaza a una pantalla existente (Estimación, Mensajes/Mi asesoría, Buzón, Calendario).
