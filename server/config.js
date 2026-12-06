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
  metaUrl: 'https://raw.githubusercontent.com/OmarHerreraM/tactical-companion/main/data/meta.json',
  // Teclas rápidas globales (Windows). Formato: "F9", "Ctrl+Shift+K", "NumPad1"...
  // Vacío o null = desactivada. Tip: asigna los botones laterales del mouse a F13-F24
  // con el software de tu mouse; ningún juego usa esas teclas.
  hotkeys: { kill: 'F9', teamKill: 'F10', down: 'F11', undo: 'F8' },
  // true = las teclas solo funcionan en modo combate (juego detectado o partida activa).
  hotkeysOnlyInGame: true,
  // Umbrales de las alertas automáticas.
  alerts: {
    cpuTemp: 90,       // °C (necesita LibreHardwareMonitor)
    gpuTemp: 88,       // °C (necesita LibreHardwareMonitor)
    memPercent: 92,    // % de RAM usada
    diskFreeGb: 10,    // GB libres en el disco del sistema
    batteryLow: 20,    // % de batería sin cargador
    gameEvents: true   // avisar al abrir o cerrar el juego
  },
  // Avisos emergentes en modo combate: "crit" (solo críticos), "all" o "none".
  toastsInGame: 'crit'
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
  cfg.hotkeys = Object.assign({}, DEFAULTS.hotkeys, user.hotkeys || {});
  cfg.hotkeysOnlyInGame = cfg.hotkeysOnlyInGame !== false;
  cfg.alerts = Object.assign({}, DEFAULTS.alerts, user.alerts || {});

  // El meta solo puede descargarse de archivos "raw" de GitHub por HTTPS (este repo o un fork).
  if (cfg.metaUrl && !/^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/[A-Za-z0-9._\/-]+\.json$/.test(cfg.metaUrl)) {
    console.warn('[config] metaUrl debe ser un archivo .json en https://raw.githubusercontent.com/...; actualización diaria desactivada.');
    cfg.metaUrl = '';
  }
  // LibreHardwareMonitor solo en la propia PC.
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/[A-Za-z0-9._\/-]*$/.test(String(cfg.lhmUrl))) {
    console.warn('[config] lhmUrl debe apuntar a http://127.0.0.1:PUERTO/...; lector de temperaturas desactivado.');
    cfg.lhmUrl = '';
  }
  if (['crit', 'all', 'none'].indexOf(cfg.toastsInGame) < 0) cfg.toastsInGame = DEFAULTS.toastsInGame;
  if (process.env.PORT) cfg.port = Number(process.env.PORT);

  // Validación básica para no pasar basura a procesos externos.
  cfg.sampleIntervalMs = Math.max(1000, Math.min(10000, Number(cfg.sampleIntervalMs) || DEFAULTS.sampleIntervalMs));
  cfg.gameProcesses = (Array.isArray(cfg.gameProcesses) ? cfg.gameProcesses : DEFAULTS.gameProcesses)
    .map(String)
    .filter(function (n) { return /^[A-Za-z0-9_.\- ]{1,64}$/.test(n); });
  return cfg;
}

module.exports = loadConfig();
