'use strict';

// Teclas rápidas globales (solo Windows): marcan acciones de la partida sin tocar el iPad.
// Se activan SOLO mientras estás en modo combate (si hotkeysOnlyInGame es true), para no
// "robar" esas teclas al resto de programas el resto del tiempo.

const path = require('path');
const { spawn } = require('child_process');

const ACTIONS = ['kill', 'teamKill', 'down', 'undo'];
const MODS = { CTRL: 0x2, CONTROL: 0x2, ALT: 0x1, SHIFT: 0x4, WIN: 0x8 };
const MOD_NOREPEAT = 0x4000; // mantener pulsada la tecla no repite la acción

// Nombre de tecla -> código virtual de Windows. Lista cerrada a propósito.
function vkFor(name) {
  let m;
  if ((m = /^F([1-9]|1\d|2[0-4])$/.exec(name))) return 0x70 + Number(m[1]) - 1;
  if ((m = /^NUMPAD([0-9])$/.exec(name))) return 0x60 + Number(m[1]);
  if (/^[A-Z]$/.test(name)) return name.charCodeAt(0);
  if (/^[0-9]$/.test(name)) return name.charCodeAt(0);
  const named = {
    MULTIPLY: 0x6A, ADD: 0x6B, SUBTRACT: 0x6D, DECIMAL: 0x6E, DIVIDE: 0x6F,
    INSERT: 0x2D, DELETE: 0x2E, HOME: 0x24, END: 0x23, PAGEUP: 0x21, PAGEDOWN: 0x22,
    PAUSE: 0x13, SCROLLLOCK: 0x91
  };
  return named[name] || null;
}

// "Ctrl+Shift+F9" -> { mod, vk, label } o null si no es válida.
function parseCombo(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 40) return null;
  const parts = text.toUpperCase().replace(/\s+/g, '').split('+');
  const key = parts.pop();
  let mod = MOD_NOREPEAT;
  for (let i = 0; i < parts.length; i++) {
    if (!MODS[parts[i]]) return null;
    mod |= MODS[parts[i]];
  }
  const vk = vkFor(key);
  if (!vk) return null;
  return { mod: mod, vk: vk, label: text.trim().toUpperCase() };
}

let cfgKeys = {};      // action -> { mod, vk, label }
let invalid = [];
let child = null;
let wanted = false;
let failed = [];
let onAction = function () {};

function configure(cfg, cb) {
  onAction = cb;
  const src = cfg.hotkeys || {};
  cfgKeys = {};
  invalid = [];
  ACTIONS.forEach(function (a) {
    if (!src[a]) return;
    const c = parseCombo(src[a]);
    if (c) cfgKeys[a] = c;
    else invalid.push(a + '="' + String(src[a]).slice(0, 40) + '"');
  });
  if (invalid.length) console.warn('[teclas] Ignoradas por no ser válidas: ' + invalid.join(', '));
}

function spec() {
  return ACTIONS
    .map(function (a, i) { return cfgKeys[a] ? (i + 1) + ':' + cfgKeys[a].mod + ':' + cfgKeys[a].vk : null; })
    .filter(Boolean)
    .join(';');
}

function startChild() {
  const s = spec();
  if (!s || process.platform !== 'win32') return;
  failed = [];
  child = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(__dirname, 'collectors', 'hotkeys.ps1'),
    '-Spec', s,
    '-ParentPid', String(process.pid)
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });

  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', function (chunk) {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      const m = /^(OK|FAIL|HOT) (\d+)$/.exec(line);
      if (!m) continue;
      const action = ACTIONS[Number(m[2]) - 1];
      if (!action) continue;
      if (m[1] === 'FAIL') {
        failed.push(action);
        console.warn('[teclas] ' + cfgKeys[action].label + ' ya la usa otro programa; elige otra para "' + action + '".');
      } else if (m[1] === 'HOT') {
        onAction(action);
      }
    }
  });
  const me = child;
  child.on('exit', function () {
    if (child === me) child = null;
    // Si se cerró solo y lo seguimos necesitando, se reintenta.
    if (wanted && !child) setTimeout(function () { if (wanted && !child) startChild(); }, 3000);
  });
}

// Activa o desactiva las teclas (se llama en cada muestra del servidor).
function setActive(on) {
  if (on === wanted) return;
  wanted = on;
  if (on) { startChild(); console.log('[teclas] Activadas: ' + summary()); }
  else if (child) { const c = child; child = null; c.kill(); console.log('[teclas] Desactivadas.'); }
}

function summary() {
  return ACTIONS.filter(function (a) { return cfgKeys[a]; })
    .map(function (a) { return a + '=' + cfgKeys[a].label; }).join(', ') || '(ninguna)';
}

function status() {
  const keys = {};
  ACTIONS.forEach(function (a) { if (cfgKeys[a]) keys[a] = cfgKeys[a].label; });
  return { supported: process.platform === 'win32', active: wanted && !!child, keys: keys, failed: failed.slice() };
}

function stop() { wanted = false; if (child) child.kill(); }

module.exports = { configure: configure, setActive: setActive, status: status, stop: stop, summary: summary, _parseCombo: parseCombo };
