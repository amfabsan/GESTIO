#!/usr/bin/env node
// Hook Stop: Claude no puede terminar el turno si hay cambios respecto a HEAD
// y no existe un informe de pruebas (.claude/reports/latest.json) generado
// para EXACTAMENTE ese estado de los archivos.
// Sin cambios (conversación, preguntas, briefs) -> deja terminar.
'use strict';
const fs = require('fs');
const path = require('path');

function bloquear(motivo) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: motivo }));
  process.exit(0);
}

let entrada = '';
process.stdin.on('data', (d) => (entrada += d));
process.stdin.on('end', () => {
  try {
    const { huella, raizRepo } = require('./lib/fingerprint');
    const root = raizRepo(process.env.CLAUDE_PROJECT_DIR || process.cwd());
    const estado = huella(root);
    if (!estado.sucio) process.exit(0);

    const ruta = path.join(root, '.claude', 'reports', 'latest.json');
    const comoGenerarlo =
      'Ejecuta `node .claude/scripts/run-checks.js`, lee su salida y enséñala sin procesar antes de terminar.';
    if (!fs.existsSync(ruta)) {
      bloquear(`Hay ${estado.cambiados.length} archivo(s) cambiados y no existe informe de pruebas. ${comoGenerarlo}`);
    }
    const informe = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    if (informe.huella !== estado.huella) {
      bloquear(`El último informe de pruebas (${informe.log || 'desconocido'}) no corresponde al estado actual de los archivos: ha habido cambios después. ${comoGenerarlo}`);
    }
    if (!fs.existsSync(path.join(root, informe.log))) {
      bloquear(`latest.json apunta a ${informe.log}, que no existe. ${comoGenerarlo}`);
    }
    process.exit(0);
  } catch (e) {
    // Ante un error del propio hook se bloquea: es preferible a dejar pasar sin informe.
    bloquear('El hook Stop falló al comprobar el informe de pruebas: ' + e.message);
  }
});
