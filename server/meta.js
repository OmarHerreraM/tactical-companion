'use strict';

// Armas meta.
// - Carga data/meta.json (incluido en el repo).
// - Una vez al día descarga la versión publicada en metaUrl (por defecto, el repo en GitHub).
//   Solo se acepta si es HTTPS, pesa menos de 512 KB, pasa la validación y es más nueva.
// - La copia descargada se guarda en .data/meta.json.

const fs = require('fs');
const path = require('path');
const https = require('https');
const store = require('./store');
const { validate } = require('./meta-schema');

const BUNDLED = path.join(__dirname, '..', 'data', 'meta.json');
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 512 * 1024;

let current = null;
let lastCheck = { at: null, result: 'pendiente' };
let onUpdate = function () {};

function load() {
  const candidates = [];
  try { candidates.push(JSON.parse(fs.readFileSync(BUNDLED, 'utf8'))); } catch (e) { console.error('[meta] data/meta.json ilegible: ' + e.message); }
  const downloaded = store.readJson('meta.json', null);
  if (downloaded) candidates.push(downloaded);
  candidates.forEach(function (m) {
    if (validate(m).length === 0 && (!current || m.updated > current.updated)) current = m;
  });
}

function download(url, cb) {
  const req = https.get(url, { timeout: 10000, headers: { 'User-Agent': 'tactical-companion' } }, function (res) {
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    let size = 0;
    const chunks = [];
    res.on('data', function (c) {
      size += c.length;
      if (size > MAX_BYTES) { req.destroy(new Error('archivo demasiado grande')); return; }
      chunks.push(c);
    });
    res.on('end', function () { cb(null, Buffer.concat(chunks).toString('utf8')); });
  });
  req.on('timeout', function () { req.destroy(new Error('tiempo agotado')); });
  req.on('error', function (e) { cb(e); });
}

function check(url) {
  if (!url) { lastCheck = { at: Date.now(), result: 'sin metaUrl configurada' }; return; }
  if (!/^https:\/\//.test(url)) { lastCheck = { at: Date.now(), result: 'metaUrl debe ser https' }; return; }
  download(url, function (err, body) {
    if (err) { lastCheck = { at: Date.now(), result: 'error: ' + err.message }; return; }
    let m;
    try { m = JSON.parse(body); } catch (e) { lastCheck = { at: Date.now(), result: 'JSON inválido' }; return; }
    const errors = validate(m);
    if (errors.length) {
      lastCheck = { at: Date.now(), result: 'rechazado: ' + errors[0] };
      console.warn('[meta] Actualización rechazada: ' + errors.slice(0, 3).join(' | '));
      return;
    }
    if (current && m.updated <= current.updated) {
      lastCheck = { at: Date.now(), result: 'sin cambios' };
      return;
    }
    store.writeJson('meta.json', m);
    current = m;
    lastCheck = { at: Date.now(), result: 'actualizado a ' + m.updated };
    console.log('[meta] Meta actualizado: ' + m.season + ' (' + m.updated + ')');
    onUpdate(get());
  });
}

function start(cfg, cb) {
  onUpdate = cb || onUpdate;
  load();
  // Primera revisión a los 30 s del arranque, luego cada 24 h.
  setTimeout(function () { check(cfg.metaUrl); }, 30000).unref();
  setInterval(function () { check(cfg.metaUrl); }, DAY_MS).unref();
}

function get() {
  return { meta: current, lastCheck: lastCheck };
}

module.exports = { start: start, get: get };
