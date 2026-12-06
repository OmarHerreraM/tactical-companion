'use strict';

// Lanza windows-sampler.ps1 como un solo proceso de larga duración y guarda la última muestra.
// Solo en Windows; en otros sistemas no hace nada.

const path = require('path');
const { spawn } = require('child_process');

let latest = null;
let child = null;
let stopped = false;
let restartDelay = 2000;

function start(cfg) {
  if (process.platform !== 'win32') return;
  stopped = false;
  const script = path.join(__dirname, 'windows-sampler.ps1');
  child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive',
    // Bypass solo afecta a ESTE proceso hijo y a este script del repo; no cambia la política del sistema.
    '-ExecutionPolicy', 'Bypass',
    '-File', script,
    '-IntervalMs', String(cfg.sampleIntervalMs),
    '-Games', cfg.gameProcesses.join(','),
    '-ParentPid', String(process.pid)
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', function (chunk) {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      try {
        latest = JSON.parse(line);
        latest.at = Date.now();
        restartDelay = 2000;
      } catch (e) { /* línea incompleta o ruido: se ignora */ }
    }
  });
  child.stderr.on('data', function () { /* silenciado a propósito */ });
  child.on('exit', function () {
    child = null;
    if (stopped) return;
    setTimeout(function () { start(cfg); }, restartDelay);
    restartDelay = Math.min(restartDelay * 2, 60000);
  });
}

function stop() {
  stopped = true;
  if (child) child.kill();
}

function get() {
  // Si la muestra tiene más de 15 s, se considera vieja.
  if (!latest || Date.now() - latest.at > 15000) return null;
  return latest;
}

module.exports = { start: start, stop: stop, get: get };
