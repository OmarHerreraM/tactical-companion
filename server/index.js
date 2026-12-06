'use strict';

// Tactical Companion - servidor local.
// Solo usa módulos integrados de Node (sin dependencias externas).
// Acepta conexiones SOLO desde la red local (LAN / loopback).

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const cfg = require('./config');
const system = require('./collectors/system');
const windows = require('./collectors/windows');
const lhm = require('./collectors/lhm');
const auth = require('./auth');
const match = require('./match');
const meta = require('./meta');
const hotkeys = require('./hotkeys');
const notify = require('./notify');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Únicas rutas /api/ que responden sin emparejar ("MÉTODO ruta").
const PUBLIC_API = Object.freeze({
  'GET /api/ping': true,   // saber si el servidor existe y si ya estoy emparejado
  'POST /api/pair': true   // emparejar con el código de 6 dígitos
});

// Texto seguro para la consola: sin saltos de línea ni caracteres de control
// (evita que alguien falsifique líneas del registro) y con longitud limitada.
const LOG_UNSAFE = new RegExp('[\x00-\x1f\x7f-\x9f' + String.fromCharCode(0x2028, 0x2029) + ']', 'g');
function logSafe(v) {
  return String(v).replace(/[\r\n]/g, '?').replace(LOG_UNSAFE, '?').slice(0, 300);
}
const MAX_STREAM_CLIENTS = 8;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

// ---------- Utilidades ----------

// ¿La IP es de la red privada? (RFC 1918 + loopback + link-local)
function isPrivateAddress(addr) {
  if (!addr) return false;
  const ip = addr.replace(/^::ffff:/, '');
  if (ip === '::1' || ip === '127.0.0.1') return true;
  return /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    /^fe80:/i.test(ip);
}

function lanAddresses() {
  const out = [];
  const ifaces = os.networkInterfaces();
  Object.keys(ifaces).forEach(function (name) {
    (ifaces[name] || []).forEach(function (i) {
      if (i.family === 'IPv4' && !i.internal) out.push(i.address);
    });
  });
  return out;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

// Lee el cuerpo de la petición. Si supera `limit` bytes responde 413 y no llama a cb.
function readBody(req, res, limit, cb) {
  let size = 0;
  let tooBig = false;
  const chunks = [];
  req.on('data', function (c) {
    if (tooBig) return;
    size += c.length;
    if (size > limit) { tooBig = true; chunks.length = 0; return; }
    chunks.push(c);
  });
  req.on('end', function () {
    if (tooBig) {
      res.writeHead(413, { 'Content-Type': MIME['.json'], 'Connection': 'close' });
      res.end(JSON.stringify({ ok: false, error: 'cuerpo demasiado grande (máx. ' + limit + ' bytes)' }));
      return;
    }
    cb(Buffer.concat(chunks).toString('utf8'));
  });
}

function serveStatic(req, res) {
  let urlPath;
  try { urlPath = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); res.end(); return; }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  // Evita salir de /public (path traversal)
  if (filePath.indexOf(PUBLIC_DIR + path.sep) !== 0) { res.writeHead(403); res.end(); return; }
  fs.readFile(filePath, function (err, data) {
    if (err) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY'
    });
    res.end(data);
  });
}

// ---------- Estado en vivo ----------

let state = null;
let prevNet = null;

function buildState(sys) {
  const win = windows.get();
  const hw = lhm.get();

  // Velocidad de red a partir de los contadores acumulados.
  let net = null;
  if (win && win.netRxTotal != null) {
    const now = { rx: win.netRxTotal, tx: win.netTxTotal, at: win.at };
    if (prevNet && now.at > prevNet.at) {
      const dt = (now.at - prevNet.at) / 1000;
      net = {
        rx: Math.max(0, (now.rx - prevNet.rx) / dt),
        tx: Math.max(0, (now.tx - prevNet.tx) / dt)
      };
    }
    if (!prevNet || now.at !== prevNet.at) prevNet = now;
    if (!net && state && state.net) net = state.net;
  }

  const gameProcess = win ? win.game : null;
  const matchActive = match.get().match.active;

  return {
    t: Date.now(),
    host: sys.host,
    mode: gameProcess || matchActive ? 'game' : 'pc',
    game: { running: !!gameProcess, process: gameProcess || null },
    cpu: {
      load: sys.cpu.load,
      model: sys.cpu.model,
      cores: sys.cpu.cores,
      temp: hw ? hw.cpuTemp : null
    },
    gpu: {
      name: win ? win.gpuName : null,
      load: hw && hw.gpuLoad != null ? hw.gpuLoad : (win ? win.gpuLoad : null),
      temp: hw ? hw.gpuTemp : null
    },
    mem: sys.mem,
    disk: sys.disk,
    net: net,
    battery: win ? win.battery || null : null,
    uptime: sys.uptime,
    hotkeys: hotkeys.status(),
    toastsInGame: cfg.toastsInGame,
    sources: { windows: !!win, lhm: !!hw }
  };
}

// Aplica una acción de partida (venga del iPad o de una tecla rápida) y avisa a todos.
function doMatchAction(action) {
  const changed = match.apply(action);
  if (changed) {
    const m = match.get();
    broadcast('match', m);
    if (state) {
      state.mode = state.game.running || m.match.active ? 'game' : 'pc';
      broadcast('stats', state);
    }
  }
  return changed;
}

// ---------- Server-Sent Events (EventSource, soportado por Safari de iOS 9) ----------

const streams = new Set();

function broadcast(event, data) {
  const msg = 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
  streams.forEach(function (res) { res.write(msg); });
}

function openStream(req, res) {
  if (streams.size >= MAX_STREAM_CLIENTS) { res.writeHead(503); res.end(); return; }
  req.socket.setTimeout(0);
  req.socket.setNoDelay(true);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  // Relleno inicial: algunos navegadores viejos no muestran eventos hasta recibir ~2 KB.
  res.write(':' + new Array(2049).join(' ') + '\n');
  res.write('retry: 3000\n\n');
  if (state) res.write('event: stats\ndata: ' + JSON.stringify(state) + '\n\n');
  res.write('event: match\ndata: ' + JSON.stringify(match.get()) + '\n\n');
  res.write('event: notifications\ndata: ' + JSON.stringify(notify.list()) + '\n\n');
  streams.add(res);
  req.on('close', function () { streams.delete(res); });
}

function tick() {
  system.sample(function (sys) {
    state = buildState(sys);
    hotkeys.setActive(!cfg.hotkeysOnlyInGame || state.mode === 'game');
    state.hotkeys = hotkeys.status();
    // Las alertas esperan a que Windows haya mandado al menos una muestra (evita falsos "cambios").
    if (state.sources.windows || process.platform !== 'win32') notify.evaluate(state, cfg);
    broadcast('stats', state);
  });
}

// Comentario cada 15 s para que routers/proxies no cierren la conexión.
setInterval(function () {
  streams.forEach(function (res) { res.write(': ping\n\n'); });
}, 15000);

// ---------- Rutas ----------

const server = http.createServer(function (req, res) {
  const remote = req.socket.remoteAddress || '';
  if (!isPrivateAddress(remote)) {
    res.writeHead(403); res.end('Solo red local'); return;
  }

  const route = req.url.split('?')[0];
  const authorized = auth.isAuthorized(req);

  if (process.env.DEBUG && route !== '/api/ping' && route !== '/api/stream') {
    // Solo método y ruta (nunca la query: puede llevar el token ?k=), con caracteres en lista blanca.
    console.log('[REQ] ' + String(req.method).replace(/[^A-Za-z0-9/._\-]/g, '?').slice(0, 10) + ' ' + route.replace(/[^A-Za-z0-9/._\-]/g, '?').slice(0, 120) +
      ' desde ' + remote.replace(/^::ffff:/, '').replace(/[^0-9A-Fa-f.:]/g, '?').slice(0, 45));
  }

  // ----- Control de acceso -----
  // Toda ruta /api/ exige un dispositivo emparejado, salvo la lista cerrada PUBLIC_API.
  // Lo que no es /api/ solo puede ser un archivo estático de public/ (ver serveStatic).
  if (route.indexOf('/api/') === 0 && !PUBLIC_API[req.method + ' ' + route] && !authorized) {
    return sendJson(res, 401, { ok: false, error: 'no emparejado' });
  }

  // ----- Rutas públicas (dentro de la LAN) -----

  if (req.method === 'GET' && route === '/api/ping') {
    // El nombre de la PC solo se revela a dispositivos emparejados.
    return sendJson(res, 200, authorized
      ? { ok: true, paired: true, server: os.hostname(), time: Date.now() }
      : { ok: true, paired: false, time: Date.now() });
  }

  if (req.method === 'POST' && route === '/api/pair') {
    return readBody(req, res, 512, function (body) {
      let p = {};
      try { p = JSON.parse(body); } catch (e) { /* cuerpo inválido */ }
      const result = auth.pair(remote.replace(/^::ffff:/, ''), String(p.code || ''), p.label);
      if (result.ok) console.log('[EMPAREJADO] nuevo dispositivo desde ' + remote.replace(/^::ffff:/, ''));
      sendJson(res, result.ok ? 200 : (result.retryInSec ? 429 : 401), result);
    });
  }

  // ----- Rutas protegidas (el control de acceso de arriba ya exigió emparejamiento) -----

  if (req.method === 'GET' && route === '/api/stats') {
    return sendJson(res, state ? 200 : 503, state || { ok: false });
  }

  if (req.method === 'GET' && route === '/api/stream') {
    return openStream(req, res);
  }

  if (req.method === 'GET' && route === '/api/notifications') {
    return sendJson(res, 200, notify.list());
  }

  // Avisos desde scripts o programas (ver scripts/notify.ps1).
  if (req.method === 'POST' && route === '/api/notify') {
    return readBody(req, res, 2048, function (body) {
      let n = null;
      try { n = JSON.parse(body); } catch (e) { /* cuerpo inválido */ }
      if (!n || typeof n !== 'object') return sendJson(res, 400, { ok: false, error: 'JSON requerido' });
      const r = notify.pushExternal(n);
      sendJson(res, r.ok ? 200 : (r.error.indexOf('demasiados') === 0 ? 429 : 400), r);
    });
  }

  if (req.method === 'POST' && (route === '/api/notifications/read' || route === '/api/notifications/clear')) {
    if (route === '/api/notifications/clear') notify.clear(); else notify.markRead();
    broadcast('notifications', notify.list());
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && route === '/api/meta') {
    return sendJson(res, 200, meta.get());
  }

  if (req.method === 'GET' && route === '/api/match') {
    return sendJson(res, 200, match.get());
  }

  if (req.method === 'POST' && route === '/api/match/action') {
    return readBody(req, res, 512, function (body) {
      let a = null;
      try { a = JSON.parse(body); } catch (e) { /* cuerpo inválido */ }
      if (!a || typeof a.type !== 'string') return sendJson(res, 400, { ok: false });
      const changed = doMatchAction({ type: a.type, placement: a.placement });
      sendJson(res, changed ? 200 : 400, { ok: changed, state: match.get() });
    });
  }

  if (req.method === 'POST' && route === '/api/device-report') {
    return readBody(req, res, 4096, function (body) {
      let info;
      try { info = JSON.parse(body); } catch (e) {
        console.log('[REPORTE INVÁLIDO] desde ' + logSafe(remote) + ' (' + body.length + ' bytes)');
        return sendJson(res, 400, { ok: false });
      }
      if (!info || typeof info !== 'object') return sendJson(res, 400, { ok: false });
      console.log('\n[DISPOSITIVO CONECTADO] desde ' + logSafe(remote.replace(/^::ffff:/, '')));
      Object.keys(info).slice(0, 20).forEach(function (k) {
        console.log('  ' + logSafe(k).slice(0, 40) + ': ' + logSafe(info[k]));
      });
      sendJson(res, 200, { ok: true });
    });
  }

  if (req.method === 'GET') return serveStatic(req, res);
  res.writeHead(405); res.end();
});

notify.start(function (item) {
  broadcast('notify', item);
  broadcast('notifications', notify.list());
});
hotkeys.configure(cfg, function (action) {
  if (doMatchAction({ type: action })) console.log('[teclas] ' + action);
});
windows.start(cfg);
lhm.start(cfg);
meta.start(cfg, function (m) { broadcast('meta', { updated: m.meta.updated, season: m.meta.season }); });
tick();
const loop = setInterval(tick, cfg.sampleIntervalMs);

server.listen(cfg.port, '0.0.0.0', function () {
  console.log('Tactical Companion escuchando en el puerto ' + cfg.port);
  lanAddresses().forEach(function (ip) {
    console.log('  Abre en el iPad:  http://' + ip + ':' + cfg.port);
  });
  console.log('  Procesos de juego vigilados: ' + (cfg.gameProcesses.join(', ') || '(ninguno)'));
  console.log('');
  console.log('  ┌──────────────────────────────────────┐');
  console.log('  │  CÓDIGO DE EMPAREJAMIENTO:  ' + auth.pairingCode + '   │');
  console.log('  └──────────────────────────────────────┘');
  console.log('  Dispositivos emparejados: ' + auth.deviceCount());
  console.log('  Teclas rápidas' + (cfg.hotkeysOnlyInGame ? ' (solo en modo combate)' : '') + ': ' + hotkeys.summary());
});

function shutdown() {
  clearInterval(loop);
  windows.stop();
  lhm.stop();
  hotkeys.stop();
  streams.forEach(function (res) { res.end(); });
  server.close(function () { process.exit(0); });
  setTimeout(function () { process.exit(0); }, 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
