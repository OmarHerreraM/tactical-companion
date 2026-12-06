/* Tactical Companion - HUD del iPad.
   Solo ES5 (Safari de iOS 9): sin let/const, sin arrow functions, sin fetch. */
(function () {
  'use strict';

  var SEGMENTS = 20;
  var NET_POINTS = 60;
  var DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  var MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

  function $(id) { return document.getElementById(id); }
  function q(el, sel) { return el.querySelector(sel); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }

  function fmtBytes(b) {
    if (b == null) return '--';
    var u = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return (b >= 100 || i === 0 ? Math.round(b) : b.toFixed(1)) + ' ' + u[i];
  }
  function fmtRate(b) { return b == null ? '--' : fmtBytes(b) + '/s'; }
  function fmtUptime(s) {
    var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return (d ? d + 'D ' : '') + pad(h) + 'H ' + pad(m) + 'M';
  }

  // ---------- Reloj ----------
  function tickClock() {
    var d = new Date();
    setText($('clock'), pad(d.getHours()) + ':' + pad(d.getMinutes()));
    setText($('date'), DAYS[d.getDay()] + ' ' + pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear());
  }
  tickClock();
  setInterval(tickClock, 5000);

  // ---------- Medidores ----------
  function buildBar(gauge) {
    var bar = q(gauge, '.bar');
    var html = '';
    for (var i = 0; i < SEGMENTS; i++) html += '<i></i>';
    bar.innerHTML = html;
    return bar.getElementsByTagName('i');
  }

  var gauges = {};
  ['cpu', 'gpu', 'mem', 'disk'].forEach(function (k) {
    var el = $('g-' + k);
    gauges[k] = { el: el, num: q(el, '.num'), sub: q(el, '.g-sub'), bar: q(el, '.bar'), segs: buildBar(el) };
  });

  function setGauge(k, pct, sub) {
    var g = gauges[k];
    if (pct == null || isNaN(pct)) {
      setText(g.num, '--');
      setText(g.sub, sub || 'SIN DATOS');
      pct = 0;
    } else {
      pct = Math.max(0, Math.min(100, pct));
      setText(g.num, String(Math.round(pct)));
      setText(g.sub, sub || '');
    }
    var on = Math.round(pct / 100 * SEGMENTS);
    for (var i = 0; i < SEGMENTS; i++) g.segs[i].className = i < on ? 'on' : '';
    var level = pct >= 90 ? 'crit' : (pct >= 75 ? 'warn' : '');
    g.bar.className = 'bar ' + level;
    g.el.className = 'gauge ' + level;
  }

  // ---------- Gráfica de red (canvas) ----------
  var rxHist = [], txHist = [];
  var canvas = $('netChart');
  var ctx = canvas.getContext('2d');

  function drawNet() {
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    // Cuadrícula
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (var y = 0; y <= 4; y++) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(y * h / 4) + 0.5); ctx.lineTo(w, Math.round(y * h / 4) + 0.5); ctx.stroke();
    }
    var max = 1024 * 50; // mínimo 50 KB/s de escala
    for (var i = 0; i < rxHist.length; i++) max = Math.max(max, rxHist[i], txHist[i]);
    function line(arr, color, fill) {
      if (arr.length < 2) return;
      var step = w / (NET_POINTS - 1);
      var x0 = w - (arr.length - 1) * step;
      ctx.beginPath();
      for (var j = 0; j < arr.length; j++) {
        var px = x0 + j * step, py = h - 2 - (arr[j] / max) * (h - 6);
        if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      if (fill) {
        ctx.lineTo(w, h); ctx.lineTo(x0, h); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
      }
    }
    line(rxHist, '#ffaa1e', 'rgba(255,170,30,0.12)');
    line(txHist, '#7fb3ff', null);
  }

  // ---------- Pintar estado ----------
  var lastData = 0;

  function render(s) {
    lastData = Date.now();

    setText($('host'), (s.host || 'ESTACIÓN').toUpperCase());
    document.body.className = s.mode === 'game' ? 'mode-game' : 'mode-pc';
    setText($('modeText'), s.mode === 'game' ? 'EN COMBATE' : 'EN ESPERA');

    var cores = s.cpu.cores ? s.cpu.cores + ' HILOS' : '';
    setGauge('cpu', s.cpu.load, cores);
    setGauge('gpu', s.gpu.load, s.gpu.name ? s.gpu.name.replace(/\(R\)|\(TM\)/g, '').toUpperCase() : null);
    setGauge('mem', s.mem ? s.mem.used / s.mem.total * 100 : null,
      s.mem ? fmtBytes(s.mem.used) + ' / ' + fmtBytes(s.mem.total) : null);
    setGauge('disk', s.disk ? s.disk.used / s.disk.total * 100 : null,
      s.disk ? s.disk.mount + ' · ' + fmtBytes(s.disk.total - s.disk.used) + ' LIBRES' : null);

    // Red
    if (s.net) {
      rxHist.push(s.net.rx); txHist.push(s.net.tx);
      if (rxHist.length > NET_POINTS) { rxHist.shift(); txHist.shift(); }
      setText($('netRx'), fmtRate(s.net.rx));
      setText($('netTx'), fmtRate(s.net.tx));
      setText($('netState'), 'ACTIVA');
      drawNet();
    } else {
      setText($('netState'), s.sources.windows ? 'CALIBRANDO' : 'SIN DATOS');
    }

    // Temperaturas
    function temp(id, v) {
      var el = $(id);
      setText(el, v == null ? '--' : Math.round(v) + '°');
      el.className = 'v' + (v != null && v >= 85 ? ' hot' : '');
    }
    temp('tCpu', s.cpu.temp);
    temp('tGpu', s.gpu.temp);
    $('tempHint').style.display = s.sources.lhm ? 'none' : '';

    // Batería
    var bp = $('batPanel');
    if (s.battery) {
      bp.className = 'panel panel-bat';
      var p = s.battery.percent;
      var fill = $('batFill');
      fill.style.width = p + '%';
      fill.className = 'fill' + (p <= 20 ? ' low' : (p <= 40 ? ' mid' : ''));
      setText($('batPct'), p + '%');
      setText($('batState'), s.battery.pluggedIn ? 'CONECTADA' : 'BATERÍA');
    } else {
      bp.className = 'panel panel-bat hidden';
    }

    // Sistema
    setText($('uptime'), fmtUptime(s.uptime));
    setText($('cpuModel'), (s.cpu.model || '--').replace(/\(R\)|\(TM\)/g, '').toUpperCase());
    setText($('gpuName'), (s.gpu.name || '--').replace(/\(R\)|\(TM\)/g, '').toUpperCase());

    // Cinta superior
    var msg;
    if (s.mode === 'game') {
      msg = 'JUEGO DETECTADO: ' + String(s.game.process).toUpperCase() + ' · MODO COMBATE ACTIVO';
    } else {
      msg = 'ESTACIÓN OPERATIVA · CPU ' + Math.round(s.cpu.load) + '% · RAM ' +
        Math.round(s.mem.used / s.mem.total * 100) + '% · SIN OPERACIONES EN CURSO';
    }
    setText($('ticker'), msg);

    var d = new Date(s.t);
    setText($('lastUpdate'), 'ACT ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()));
  }

  function setLink(ok) {
    var el = $('link');
    el.className = 'link ' + (ok ? 'ok' : 'bad');
    setText(el, ok ? '● ENLACE ACTIVO' : '● SIN ENLACE');
    if (!ok && document.body.className.indexOf('offline') < 0) {
      document.body.className += ' offline';
      setText($('modeText'), 'SIN SEÑAL');
    }
  }

  // ---------- Conexión: EventSource con respaldo por sondeo ----------
  var es = null;
  var pollTimer = null;

  function handle(text) {
    try { render(JSON.parse(text)); setLink(true); } catch (e) { /* ignora mensajes rotos */ }
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      var r = new XMLHttpRequest();
      r.open('GET', '/api/stats?_=' + Date.now(), true);
      r.timeout = 4000;
      r.onload = function () { if (r.status === 200) handle(r.responseText); };
      r.send();
    }, 2000);
  }

  function connect() {
    if (!window.EventSource) { startPolling(); return; }
    es = new EventSource('/api/stream');
    es.addEventListener('stats', function (e) { handle(e.data); }, false);
    es.onerror = function () { setLink(false); }; // EventSource reintenta solo
  }

  // Vigía: si pasan 8 s sin datos, se marca sin enlace; a los 20 s se reabre la conexión.
  setInterval(function () {
    var idle = Date.now() - lastData;
    if (lastData && idle > 8000) setLink(false);
    if (es && idle > 20000) {
      es.close(); lastData = Date.now() - 9000; connect();
    }
  }, 4000);

  connect();
})();
