#!/usr/bin/env node
// Ejecuta la comprobación definida y guarda la salida SIN PROCESAR en .claude/reports/.
//
// Uso: node .claude/scripts/run-checks.js [--frontend] [--solo-backend]
//   Por defecto: backend siempre; frontend (lint + build) solo si hay cambios en frontend/.
//
// Escribe:
//   .claude/reports/<fecha>.log  -> comandos, salida completa y código de salida de cada uno
//   .claude/reports/latest.json  -> huella del árbol, HEAD, rama y resultados (lo lee el hook Stop)
// Sale con código != 0 si alguna comprobación falla. El informe se escribe igualmente:
// el informe registra lo que pasó, no certifica que todo pasara.
'use strict';
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { huella, raizRepo } = require('../hooks/lib/fingerprint');

const root = raizRepo(__dirname);
const args = process.argv.slice(2);
const antes = huella(root);

const tocaFrontend = antes.cambiados.some((p) => p.replace(/\\/g, '/').startsWith('frontend/'));
const comandos = [{ cwd: '.', cmd: 'dotnet test backend/Gestio.slnx' }];
if (!args.includes('--solo-backend') && (tocaFrontend || args.includes('--frontend'))) {
  comandos.push({ cwd: 'frontend', cmd: 'npm run lint' });
  comandos.push({ cwd: 'frontend', cmd: 'npm run build' });
}

const rama = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root }).toString().trim();
const inicio = new Date();
const sello = inicio.toISOString().replace(/[:.]/g, '-');
const dirInformes = path.join(root, '.claude', 'reports');
fs.mkdirSync(dirInformes, { recursive: true });
const logRel = path.posix.join('.claude', 'reports', sello + '.log');
const logAbs = path.join(root, logRel);

let log = '';
const escribir = (t) => { log += t; process.stdout.write(t); };
escribir(`# GESTIO run-checks\n# fecha=${inicio.toISOString()}\n# rama=${rama}\n# HEAD=${antes.head}\n# huella_antes=${antes.huella}\n# archivos_cambiados=${antes.cambiados.length}\n\n`);

const resultados = [];
for (const { cwd, cmd } of comandos) {
  escribir(`$ (cd ${cwd} && ${cmd})\n`);
  const r = spawnSync(cmd + ' 2>&1', {
    cwd: path.join(root, cwd),
    shell: true,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
  });
  escribir((r.stdout || '') + (r.error ? String(r.error) + '\n' : ''));
  const codigo = r.status === null ? -1 : r.status;
  escribir(`\n[exit=${codigo}]\n\n`);
  resultados.push({ cwd, cmd, exit: codigo });
}

const despues = huella(root);
if (despues.huella !== antes.huella) {
  escribir('# AVISO: el árbol cambió durante la ejecución; el informe no vale para el estado final.\n');
}
const ok = resultados.every((r) => r.exit === 0);
escribir(`# resultado=${ok ? 'TODO SUPERADO' : 'HAY FALLOS'}\n`);

fs.writeFileSync(logAbs, log, 'utf8');
fs.writeFileSync(
  path.join(dirInformes, 'latest.json'),
  JSON.stringify(
    {
      fecha: inicio.toISOString(),
      rama,
      head: antes.head,
      huella: antes.huella === despues.huella ? despues.huella : null,
      log: logRel,
      resultados,
      ok,
    },
    null,
    2,
  ),
  'utf8',
);
process.stdout.write(`\nInforme: ${logRel}\n`);
process.exit(ok ? 0 : 1);
