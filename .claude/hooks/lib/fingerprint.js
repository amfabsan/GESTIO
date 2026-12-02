// Huella del estado del árbol de trabajo respecto a HEAD.
// La usan run-checks.js (al escribir el informe) y stop-require-report.js (al exigirlo),
// de modo que un informe solo vale para el estado exacto de los archivos en que se generó.
'use strict';
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Artefactos del propio flujo de verificación: no cuentan como «cambio».
const EXCLUIDOS = ['.claude/reports/', '.claude/exams/', '.claude/briefs/', '.claude/review/'];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, maxBuffer: 512 * 1024 * 1024 });
}

function raizRepo(desde) {
  return git(['rev-parse', '--show-toplevel'], desde || process.cwd()).toString().trim();
}

function excluido(p) {
  const n = p.replace(/\\/g, '/');
  return EXCLUIDOS.some((e) => n.startsWith(e));
}

function huella(root) {
  const h = crypto.createHash('sha256');
  const head = git(['rev-parse', 'HEAD'], root).toString().trim();
  h.update('HEAD ' + head + '\n');

  const pathspec = ['--', '.', ...EXCLUIDOS.map((e) => ':(exclude)' + e)];
  const diff = git(['diff', 'HEAD', '--binary', ...pathspec], root);
  h.update(diff);

  const sinSeguimiento = git(['ls-files', '--others', '--exclude-standard', '-z'], root)
    .toString()
    .split('\0')
    .filter((p) => p && !excluido(p))
    .sort();
  for (const p of sinSeguimiento) {
    h.update('U ' + p + '\n');
    h.update(fs.readFileSync(path.join(root, p)));
  }

  const cambiados = git(['diff', 'HEAD', '--name-only', ...pathspec], root)
    .toString()
    .split('\n')
    .filter(Boolean)
    .concat(sinSeguimiento);

  return { huella: h.digest('hex'), head, cambiados, sucio: cambiados.length > 0 };
}

module.exports = { huella, raizRepo, EXCLUIDOS };
