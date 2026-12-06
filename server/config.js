'use strict';

// Configuración: valores por defecto + config.json opcional en la raíz del proyecto.
// config.json está en .gitignore; usa config.example.json como plantilla.

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  port: 8787,
  // Cada cuánto se toman y envían las estadísticas (ms).
  sampleIntervalMs: 2000,
  // Nombres de proceso (sin .exe) que activan el "modo partida".
  gameProcesses: ['cod'],
  // Servidor web de LibreHardwareMonitor (opcional, para temperaturas).
  lhmUrl: 'http://127.0.0.1:8085/data.json',
  // De dónde se descarga el meta actualizado una vez al día (archivo "raw" del repo en GitHub).
  // Vacío = solo se usa data/meta.json local.
  metaUrl: ''
};

function loadConfig() {
  const file = path.join(__dirname, '..', 'config.json');
  let user = {};
  if (fs.existsSync(file)) {
    try {
      user = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.error('[config] config.json no es JSON válido, se usan los valores por defecto: ' + e.message);
    }
  }
  const cfg = Object.assign({}, DEFAULTS, user);
  if (process.env.PORT) cfg.port = Number(process.env.PORT);

  // Validación básica para no pasar basura a procesos externos.
  cfg.sampleIntervalMs = Math.max(1000, Math.min(10000, Number(cfg.sampleIntervalMs) || DEFAULTS.sampleIntervalMs));
  cfg.gameProcesses = (Array.isArray(cfg.gameProcesses) ? cfg.gameProcesses : DEFAULTS.gameProcesses)
    .map(String)
    .filter(function (n) { return /^[A-Za-z0-9_.\- ]{1,64}$/.test(n); });
  return cfg;
}

module.exports = loadConfig();
