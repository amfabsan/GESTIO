# Brief: Facturas del autónomo fiel al Figma

Fecha: 2026-12-02 · Rama: `master` (sin commits de Claude)
Fuente: Figma `FA5bDeZY2rWUsxVEey7QEA`, nodo `8:505` («Facturas_Nueva_Factura_Click»).

## Solución que el desarrollador cree correcta
Llevar la pantalla de Facturas al layout del Figma (tarjeta degradada del emisor, «Registro de facturas»,
«Nueva factura» con resumen a la derecha, «Clientes habituales» y botones Revisar y emitir / Guardar borrador / Cancelar)
**sin perder** borradores, emitidas ni el registro VERI*FACTU (cadena de huellas).

## A quién va dirigido
Autónomo en la demo; el gestor sigue viendo la misma vista en modo solo lectura.

## Fuera de alcance
- Backend nuevo: «Vencimiento», email del emisor, estados Aceptada/Rechazada de la AEAT (no hay envío real).
- «Pregúntale a Gestio».
- Cambiar el flujo: guardar borrador → comprobar → modal de revisión → emitir siguen igual.

## «Terminado» observable
- `node .claude/scripts/run-checks.js` en verde.
- En el navegador: crear borrador, editarlo, revisar/emitir abre el modal; pestañas Emitidas, Borradores y Cadena VERI*FACTU visibles;
  la vista del gestor (`/gestor/clientes/:id/facturas`) sigue en solo lectura.
