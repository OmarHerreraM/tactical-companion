'use strict';

// Notificaciones: alertas automáticas de la PC + avisos enviados por scripts locales.
// Solo texto plano con límites de longitud; el iPad lo escapa al mostrarlo.

const store = require('./store');

const LEVELS = ['info', 'warn', 'crit'];
const MAX_ITEMS = 30;
const RATE_PER_MIN = 30;

let items = store.readJson('notifications.json', []);
if (!Array.isArray(items)) items = [];
let nextId = items.reduce(function (m, n) { return Math.max(m, n.id || 0); }, 0) + 1;
const save = store.debouncedWriter('notifications.json', 2000);
let onPush = function () {};
let recentPushes = [];

function clip(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

// Crea una notificación. Devuelve la notificación o null si se rechaza.
function push(n) {
  const title = clip(n.title, 60);
  if (!title) return null;
  const item = {
    id: nextId++,
    at: Date.now(),
    level: LEVELS.indexOf(n.level) >= 0 ? n.level : 'info',
    source: clip(n.source || 'sistema', 24) || 'sistema',
    title: title,
    text: clip(n.text, 200),
    read: false
  };
  items.unshift(item);
  if (items.length > MAX_ITEMS) items.length = MAX_ITEMS;
  save(items);
  onPush(item);
  return item;
}

// Para avisos externos: máximo RATE_PER_MIN por minuto entre todos.
function pushExternal(n) {
  const now = Date.now();
  recentPushes = recentPushes.filter(function (t) { return now - t < 60000; });
  if (recentPushes.length >= RATE_PER_MIN) return { ok: false, error: 'demasiados avisos, espera un minuto' };
  recentPushes.push(now);
  const item = push({ level: n.level, source: n.source || 'externo', title: n.title, text: n.text });
  return item ? { ok: true, id: item.id } : { ok: false, error: 'title es obligatorio' };
}

function markRead() {
  let changed = false;
  items.forEach(function (n) { if (!n.read) { n.read = true; changed = true; } });
  if (changed) save(items);
  return changed;
}

function clear() {
  items = [];
  save(items);
}

function list() {
  return { items: items, unread: items.filter(function (n) { return !n.read; }).length };
}

// ---------- Alertas automáticas ----------
// Cada regla tiene estado: se dispara al cruzar el umbral y se rearma al volver
// a la normalidad (con margen), con un tiempo mínimo entre avisos iguales.

const COOLDOWN_MS = 10 * 60 * 1000;
const ruleState = {};
let prev = null;

function rule(key, active, clearCond, make) {
  const st = ruleState[key] || (ruleState[key] = { on: false, last: 0 });
  if (!st.on && active && Date.now() - st.last > COOLDOWN_MS) {
    st.on = true;
    st.last = Date.now();
    push(make());
  } else if (st.on && clearCond) {
    st.on = false;
  }
}

function evaluate(s, cfg) {
  if (!s) return;
  const a = cfg.alerts;
  const GB = 1024 * 1024 * 1024;

  if (s.cpu.temp != null) {
    rule('cpuTemp', s.cpu.temp >= a.cpuTemp, s.cpu.temp < a.cpuTemp - 5, function () {
      return { level: 'crit', source: 'térmico', title: 'CPU a ' + Math.round(s.cpu.temp) + '°C', text: 'Temperatura del procesador por encima de ' + a.cpuTemp + '°C.' };
    });
  }
  if (s.gpu.temp != null) {
    rule('gpuTemp', s.gpu.temp >= a.gpuTemp, s.gpu.temp < a.gpuTemp - 5, function () {
      return { level: 'crit', source: 'térmico', title: 'GPU a ' + Math.round(s.gpu.temp) + '°C', text: 'Temperatura de la tarjeta gráfica por encima de ' + a.gpuTemp + '°C.' };
    });
  }
  if (s.mem) {
    const pct = s.mem.used / s.mem.total * 100;
    rule('mem', pct >= a.memPercent, pct < a.memPercent - 5, function () {
      return { level: 'warn', source: 'memoria', title: 'Memoria al ' + Math.round(pct) + '%', text: 'Cierra programas que no uses para evitar tirones en el juego.' };
    });
  }
  if (s.disk) {
    const freeGb = (s.disk.total - s.disk.used) / GB;
    rule('disk', freeGb < a.diskFreeGb, freeGb > a.diskFreeGb + 2, function () {
      return { level: 'warn', source: 'disco', title: 'Quedan ' + freeGb.toFixed(1) + ' GB en ' + s.disk.mount, text: 'Las actualizaciones del juego pueden fallar con poco espacio.' };
    });
  }
  if (s.battery) {
    const b = s.battery;
    rule('batLow', !b.pluggedIn && b.percent <= a.batteryLow, b.pluggedIn || b.percent > a.batteryLow + 5, function () {
      return { level: b.percent <= 10 ? 'crit' : 'warn', source: 'energía', title: 'Batería al ' + b.percent + '%', text: 'Conecta el cargador.' };
    });
    if (prev && prev.battery && prev.battery.pluggedIn && !b.pluggedIn) {
      push({ level: 'warn', source: 'energía', title: 'Cargador desconectado', text: 'La PC está funcionando con batería (' + b.percent + '%).' });
    }
  }
  if (a.gameEvents && prev) {
    if (!prev.game.running && s.game.running) {
      push({ level: 'info', source: 'juego', title: 'Juego detectado', text: 'Modo combate activado (' + s.game.process + ').' });
    } else if (prev.game.running && !s.game.running) {
      push({ level: 'info', source: 'juego', title: 'Juego cerrado', text: 'De vuelta al modo estación.' });
    }
  }
  prev = s;
}

function start(cb) { onPush = cb; }

module.exports = { start: start, push: push, pushExternal: pushExternal, evaluate: evaluate, list: list, markRead: markRead, clear: clear, LEVELS: LEVELS };
