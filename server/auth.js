'use strict';

// Emparejamiento de dispositivos.
// 1) Al arrancar, el servidor muestra un CÓDIGO de 6 dígitos en la consola.
// 2) El iPad lo escribe una vez y recibe un token largo y aleatorio, que guarda.
// 3) Todas las rutas /api protegidas exigen ese token (cabecera X-TC-Token o ?k= para EventSource).
// La propia PC (127.0.0.1) no necesita token.

const crypto = require('crypto');
const store = require('./store');

const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 5 * 60 * 1000;
const MAX_DEVICES = 10;

let devices = store.readJson('devices.json', []);
const pairingCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const fails = new Map(); // ip -> [timestamps]

function hash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function isLoopback(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function recentFails(ip) {
  const now = Date.now();
  const list = (fails.get(ip) || []).filter(function (t) { return now - t < FAIL_WINDOW_MS; });
  fails.set(ip, list);
  return list;
}

// Devuelve { ok, token } o { ok:false, error, retryInSec }
function pair(ip, code, label) {
  const list = recentFails(ip);
  if (list.length >= MAX_FAILS) {
    return { ok: false, error: 'demasiados intentos', retryInSec: Math.ceil((FAIL_WINDOW_MS - (Date.now() - list[0])) / 1000) };
  }
  if (typeof code !== 'string' || !safeEqual(code, pairingCode)) {
    list.push(Date.now());
    return { ok: false, error: 'código incorrecto' };
  }
  const token = crypto.randomBytes(32).toString('hex');
  devices.push({ id: crypto.randomBytes(4).toString('hex'), hash: hash(token), label: String(label || 'dispositivo').slice(0, 40), ip: ip, pairedAt: Date.now() });
  if (devices.length > MAX_DEVICES) devices = devices.slice(-MAX_DEVICES);
  store.writeJson('devices.json', devices);
  return { ok: true, token: token };
}

function tokenFrom(req) {
  const h = req.headers['x-tc-token'];
  if (typeof h === 'string' && h) return h;
  const m = /[?&]k=([a-f0-9]{64})(?:&|$)/.exec(req.url);
  return m ? m[1] : null;
}

function isAuthorized(req) {
  const ip = req.socket.remoteAddress || '';
  if (isLoopback(ip)) return true;
  const token = tokenFrom(req);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return false;
  const h = hash(token);
  return devices.some(function (d) { return safeEqual(d.hash, h); });
}

function revokeAll() {
  devices = [];
  store.writeJson('devices.json', devices);
}

module.exports = {
  pairingCode: pairingCode,
  pair: pair,
  isAuthorized: isAuthorized,
  isLoopback: isLoopback,
  deviceCount: function () { return devices.length; },
  revokeAll: revokeAll
};
