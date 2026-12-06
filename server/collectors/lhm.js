'use strict';

// Lector OPCIONAL de LibreHardwareMonitor (https://github.com/LibreHardwareMonitor/LibreHardwareMonitor).
// Si su "Remote Web Server" está activo, da temperaturas de CPU/GPU. Si no, se ignora en silencio.

const http = require('http');

let latest = null;

function num(v) {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

// Recorre el árbol y devuelve sensores planos: { hw, hwImg, group, name, value }
function flatten(node, ctx, out) {
  const img = String(node.ImageURL || '');
  const isHardware = /images_icon\/(cpu|nvidia|ati|amd|intel|gpu|ram|hdd|mainboard|nic)/i.test(img);
  const next = {
    hw: isHardware ? node.Text : ctx.hw,
    hwImg: isHardware ? img : ctx.hwImg,
    group: !isHardware && node.Children && node.Children.length && !node.SensorId ? node.Text : ctx.group
  };
  if (node.SensorId || (node.Value && (!node.Children || !node.Children.length))) {
    out.push({ hw: next.hw || '', hwImg: next.hwImg || '', group: ctx.group || '', name: node.Text || '', value: num(node.Value) });
  }
  (node.Children || []).forEach(function (c) { flatten(c, next, out); });
  return out;
}

function pick(sensors, hwTest, group, namePrefs) {
  const list = sensors.filter(function (s) { return hwTest(s) && s.group === group && s.value != null; });
  for (let i = 0; i < namePrefs.length; i++) {
    const hit = list.filter(function (s) { return namePrefs[i].test(s.name); })[0];
    if (hit) return hit.value;
  }
  return list.length ? Math.max.apply(null, list.map(function (s) { return s.value; })) : null;
}

function parse(tree) {
  const sensors = flatten(tree, {}, []);
  const isCpu = function (s) { return /\/cpu/i.test(s.hwImg); };
  const isGpu = function (s) { return /\/(nvidia|ati|amd|gpu)/i.test(s.hwImg) || /graphics|geforce|radeon|arc/i.test(s.hw); };
  return {
    cpuTemp: pick(sensors, isCpu, 'Temperatures', [/package/i, /tctl|tdie/i, /average/i]),
    gpuTemp: pick(sensors, isGpu, 'Temperatures', [/gpu core/i, /^gpu$/i]),
    gpuLoad: pick(sensors, isGpu, 'Load', [/gpu core/i, /d3d 3d/i]),
    at: Date.now()
  };
}

function poll(url) {
  const req = http.get(url, { timeout: 1500 }, function (res) {
    if (res.statusCode !== 200) { res.resume(); return; }
    let body = '';
    res.setEncoding('utf8');
    res.on('data', function (c) { if (body.length < 5e6) body += c; });
    res.on('end', function () {
      try { latest = parse(JSON.parse(body)); } catch (e) { /* formato inesperado */ }
    });
  });
  req.on('timeout', function () { req.destroy(); });
  req.on('error', function () { /* LHM no está corriendo: normal */ });
}

let timer = null;
function start(cfg) {
  // Solo se permite consultar LHM en la propia PC (config.js ya lo valida; esto es una segunda barrera).
  if (!cfg.lhmUrl) return;
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(cfg.lhmUrl)) {
    console.warn('[lhm] lhmUrl debe apuntar a 127.0.0.1/localhost; desactivado.');
    return;
  }
  poll(cfg.lhmUrl);
  timer = setInterval(function () { poll(cfg.lhmUrl); }, cfg.sampleIntervalMs);
}

function stop() { if (timer) clearInterval(timer); }

function get() {
  if (!latest || Date.now() - latest.at > 15000) return null;
  return latest;
}

module.exports = { start: start, stop: stop, get: get, _parse: parse };
