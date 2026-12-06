'use strict';

// Almacenamiento local en la carpeta .data/ (ignorada por git).
// Escrituras atómicas: se escribe a un archivo temporal y luego se renombra.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '.data');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function writeJson(name, value) {
  ensureDir();
  const file = path.join(DATA_DIR, name);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
}

// Guarda como mucho una vez cada `ms` milisegundos.
function debouncedWriter(name, ms) {
  let timer = null;
  let pending = null;
  return function (value) {
    pending = value;
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      try { writeJson(name, pending); } catch (e) { console.error('[store] No se pudo guardar ' + name + ': ' + e.message); }
    }, ms);
  };
}

module.exports = { readJson: readJson, writeJson: writeJson, debouncedWriter: debouncedWriter, DATA_DIR: DATA_DIR };
