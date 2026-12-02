#!/usr/bin/env node
// Hook PreToolUse: impide a Claude
//   - ejecutar `git push` (cualquier forma) desde Bash o PowerShell,
//   - usar --no-verify (o `git commit -n`) o desactivar hooks (core.hooksPath),
//   - modificar o borrar los hooks de git instalados,
//   - escribir aprobados de examen (.git/gestio-verify/approved) o ejecutar el script de aprobación.
// Es un filtro por patrones: bloquea de más antes que de menos, pero NO es infalible
// frente a indirecciones (p. ej. un script que haga el push por dentro).
'use strict';

function denegar(motivos) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Bloqueado por .claude/hooks/pretooluse-guard.js: ' + motivos.join(' '),
      },
    }),
  );
  process.exit(0);
}

const APROBADOS = /gestio-verify[\\/]+approved|aprobar-examen/i;
const HOOKS_GIT = /\.git[\\/]+hooks/i;
const VERBOS_ESCRITURA = /\b(rm|mv|cp|chmod|tee|truncate|ln|sed\s+-i|Remove-Item|Set-Content|Add-Content|Out-File|Copy-Item|Move-Item|New-Item|del|erase)\b|>/i;

function revisarComando(c) {
  const m = [];
  // `push` como subcomando de git, admitiendo opciones globales (-C dir, -c k=v, --git-dir=x).
  // No debe coincidir con rutas como .git/hooks/pre-push.
  if (/(^|[\s;&|(`"'])git(\s+(-[Cc]\s+\S+|--?[\w-]+(=\S+)?))*\s+push\b/i.test(c)) m.push('`git push` está prohibido en esta sesión; el envío lo hace el desarrollador.');
  if (/--no-verify\b/i.test(c)) m.push('`--no-verify` está prohibido: no se saltan hooks.');
  if (/\bgit\b[^\n;|&]*\bcommit\b[^\n;|&]*\s-[a-zA-Z]*n\b/.test(c)) m.push('`git commit -n` equivale a --no-verify.');
  if (/core\.hooksPath/i.test(c)) m.push('Cambiar core.hooksPath desactivaría los hooks.');
  if (HOOKS_GIT.test(c) && VERBOS_ESCRITURA.test(c)) m.push('No se modifican los hooks de git desde la sesión.');
  if (APROBADOS.test(c)) m.push('Los aprobados de examen solo los escribe el desarrollador.');
  return m;
}

function revisarRuta(p) {
  const m = [];
  if (APROBADOS.test(p)) m.push('Los aprobados de examen solo los escribe el desarrollador.');
  if (HOOKS_GIT.test(p)) m.push('No se modifican los hooks de git desde la sesión.');
  return m;
}

let entrada = '';
process.stdin.on('data', (d) => (entrada += d));
process.stdin.on('end', () => {
  let ev;
  try {
    ev = JSON.parse(entrada);
  } catch {
    process.stderr.write('pretooluse-guard: entrada ilegible; se bloquea por seguridad.');
    process.exit(2);
  }
  const herramienta = ev.tool_name || '';
  const e = ev.tool_input || {};
  let motivos = [];
  if (herramienta === 'Bash' || herramienta === 'PowerShell') {
    motivos = revisarComando(String(e.command || ''));
  } else if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(herramienta)) {
    motivos = revisarRuta(String(e.file_path || e.notebook_path || ''));
  }
  if (motivos.length) denegar(motivos);
  process.exit(0);
});
