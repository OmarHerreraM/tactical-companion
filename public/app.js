/* Tactical Companion - HUD del iPad.
   Solo ES5 (Safari de iOS 9): sin let/const, sin arrow functions, sin fetch, sin Promise. */
(function () {
  'use strict';

  var SEGMENTS = 20;
  var NET_POINTS = 60;
  var TOKEN_KEY = 'tc_token';
  var DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  var MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  var PLACE_TXT = { win: 'VICTORIA', top5: 'TOP 5', top10: 'TOP 10', other: 'OTRO' };

  // ---------- Utilidades ----------
  function $(id) { return document.getElementById(id); }
  function q(el, sel) { return el.querySelector(sel); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
  function hasClass(el, c) { return (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function toggleClass(el, c, on) {
    var has = hasClass(el, c);
    if (on && !has) el.className = (el.className + ' ' + c).replace(/^\s+/, '');
    if (!on && has) el.className = (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function clean(s) { return String(s || '--').replace(/\(R\)|\(TM\)/g, '').replace(/\s+/g, ' ').toUpperCase(); }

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
  function fmtDuration(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s);
  }

  // ---------- Token / peticiones ----------
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* modo privado */ } }

  function api(method, url, body, cb) {
    var r = new XMLHttpRequest();
    r.open(method, url, true);
    r.timeout = 5000;
    var t = getToken();
    if (t) r.setRequestHeader('X-TC-Token', t);
    if (body) r.setRequestHeader('Content-Type', 'application/json');
    r.onload = function () {
      var data = null;
      try { data = JSON.parse(r.responseText); } catch (e) { /* vacío */ }
      cb(r.status, data);
    };
    r.onerror = r.ontimeout = function () { cb(0, null); };
    r.send(body ? JSON.stringify(body) : null);
  }

  // ---------- Botones táctiles (sin el retraso de 300 ms de iOS) ----------
  var lastTouch = 0;
  function onTap(el, fn) {
    el.addEventListener('touchstart', function () { toggleClass(el, 'pressed', true); }, false);
    el.addEventListener('touchcancel', function () { toggleClass(el, 'pressed', false); }, false);
    el.addEventListener('touchend', function (e) {
      e.preventDefault();
      toggleClass(el, 'pressed', false);
      lastTouch = Date.now();
      fn(el);
    }, false);
    el.addEventListener('click', function () {
      if (Date.now() - lastTouch < 600) return; // ya se manejó con touchend
      fn(el);
    }, false);
  }

  // ---------- Reloj ----------
  function tickClock() {
    var d = new Date();
    setText($('clock'), pad(d.getHours()) + ':' + pad(d.getMinutes()));
    setText($('date'), DAYS[d.getDay()] + ' ' + pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear());
  }
  tickClock();
  setInterval(tickClock, 5000);

  // ---------- Vista (PC / combate) ----------
  var serverMode = 'pc';
  var viewOverride = null;
  var offline = true;

  function applyBodyClass() {
    var view = viewOverride || serverMode;
    if (view !== 'game' && view !== 'arsenal') view = 'pc';
    document.body.className =
      (serverMode === 'game' ? 'mode-game' : 'mode-pc') + ' view-' + view + (offline ? ' offline' : '');
    if (offline) setText($('modeText'), 'SIN SEÑAL');
    else setText($('modeText'), serverMode === 'game' ? 'EN COMBATE' : 'EN ESPERA');
    if (view === 'game') drawNetSoon = true;
  }

  onTap($('modeBadge'), function () {
    var current = viewOverride || serverMode;
    if (current === 'arsenal') viewOverride = null;
    else {
      viewOverride = current === 'game' ? 'pc' : 'game';
      if (viewOverride === serverMode) viewOverride = null;
    }
    applyBodyClass();
    if ((viewOverride || serverMode) === 'pc') drawNet();
  });

  onTap($('navArsenal'), function () {
    viewOverride = viewOverride === 'arsenal' ? null : 'arsenal';
    applyBodyClass();
    if (!viewOverride && serverMode === 'pc') drawNet();
  });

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

  // ---------- Gráfica de red ----------
  var rxHist = [], txHist = [];
  var canvas = $('netChart');
  var ctx = canvas.getContext('2d');
  var drawNetSoon = false;

  function drawNet() {
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (var y = 0; y <= 4; y++) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(y * h / 4) + 0.5); ctx.lineTo(w, Math.round(y * h / 4) + 0.5); ctx.stroke();
    }
    var max = 1024 * 50;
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

  // ---------- Pintar estadísticas de PC ----------
  var lastData = 0;
  var lastStats = null;

  function renderStats(s) {
    lastData = Date.now();
    lastStats = s;

    setText($('host'), (s.host || 'ESTACIÓN').toUpperCase());
    if (s.mode !== serverMode) { serverMode = s.mode; if (viewOverride !== 'arsenal') viewOverride = null; }
    applyBodyClass();

    var memPct = s.mem ? s.mem.used / s.mem.total * 100 : null;
    setGauge('cpu', s.cpu.load, s.cpu.cores ? s.cpu.cores + ' HILOS' : '');
    setGauge('gpu', s.gpu.load, s.gpu.name ? clean(s.gpu.name) : null);
    setGauge('mem', memPct, s.mem ? fmtBytes(s.mem.used) + ' / ' + fmtBytes(s.mem.total) : null);
    setGauge('disk', s.disk ? s.disk.used / s.disk.total * 100 : null,
      s.disk ? s.disk.mount + ' · ' + fmtBytes(s.disk.total - s.disk.used) + ' LIBRES' : null);

    if (s.net) {
      rxHist.push(s.net.rx); txHist.push(s.net.tx);
      if (rxHist.length > NET_POINTS) { rxHist.shift(); txHist.shift(); }
      setText($('netRx'), fmtRate(s.net.rx));
      setText($('netTx'), fmtRate(s.net.tx));
      setText($('netState'), 'ACTIVA');
      if (hasClass(document.body, 'view-pc')) drawNet();
    } else {
      setText($('netState'), s.sources.windows ? 'CALIBRANDO' : 'SIN DATOS');
    }

    function temp(id, v) {
      var el = $(id);
      setText(el, v == null ? '--' : Math.round(v) + '°');
      el.className = 'v' + (v != null && v >= 85 ? ' hot' : '');
    }
    temp('tCpu', s.cpu.temp);
    temp('tGpu', s.gpu.temp);
    $('tempHint').style.display = s.sources.lhm ? 'none' : '';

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

    setText($('uptime'), fmtUptime(s.uptime));
    setText($('cpuModel'), clean(s.cpu.model));
    setText($('gpuName'), clean(s.gpu.name));

    // Franja compacta en la vista de combate
    setText($('xCpu'), Math.round(s.cpu.load) + '%');
    setText($('xGpu'), s.gpu.load == null ? '--' : Math.round(s.gpu.load) + '%');
    setText($('xRam'), memPct == null ? '--' : Math.round(memPct) + '%');
    var t = s.cpu.temp != null ? s.cpu.temp : s.gpu.temp;
    setText($('xTemp'), t == null ? '--' : Math.round(t) + '°');
    setText($('xNet'), s.net ? fmtRate(s.net.rx) : '--');

    renderKeys(s.hotkeys);
    updateTicker();
    var d = new Date(s.t);
    setText($('lastUpdate'), 'ACT ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()));
  }

  // ---------- Teclas rápidas ----------
  var KEY_TXT = { kill: 'BAJA', teamKill: 'COMPAÑERO', down: 'DERRIBO', undo: 'DESHACER' };
  var lastKeysHtml = '';

  function renderKeys(h) {
    var html = '';
    if (h && h.supported && h.keys) {
      html = h.active ? '<span class="on">● TECLAS ACTIVAS</span>' : 'TECLAS INACTIVAS';
      var order = ['kill', 'teamKill', 'down', 'undo'];
      for (var i = 0; i < order.length; i++) {
        var k = order[i];
        if (!h.keys[k]) continue;
        var bad = h.failed && h.failed.indexOf(k) >= 0;
        html += '<b' + (bad ? ' class="bad"' : '') + '>' + esc(h.keys[k]) + '</b>' + KEY_TXT[k] + (bad ? ' (OCUPADA)' : '');
      }
    }
    if (html !== lastKeysHtml) { $('keysHint').innerHTML = html; lastKeysHtml = html; }
  }

  // ---------- Partida ----------
  var matchState = null;
  var clockSkew = 0; // diferencia entre el reloj del servidor y el del iPad

  function bumpIfChanged(id, value) {
    var el = $(id);
    var txt = String(value);
    if (el.textContent !== txt) {
      el.textContent = txt;
      el.className = 'big';
      void el.offsetWidth; // reinicia la animación
      el.className = 'big bump';
    }
  }

  function renderMatch(m) {
    matchState = m;
    if (m.now) clockSkew = m.now - Date.now();
    var g = m.match;

    bumpIfChanged('mKills', g.kills);
    bumpIfChanged('mTeamTotal', g.kills + g.teamKills);
    bumpIfChanged('mStreak', g.streak);
    setText($('mTeamOnly'), 'COMPAÑEROS ' + g.teamKills);
    setText($('mBest'), 'MEJOR ' + g.bestStreak);
    setText($('mDowns'), 'DERRIBOS ' + g.downs);

    var st = $('mStatus');
    setText(st, g.active ? '● EN PARTIDA' : 'SIN PARTIDA');
    st.className = 'status-pill' + (g.active ? ' live' : '');

    var bm = $('btnMatch');
    setText(q(bm, 'span'), g.active ? 'TERMINAR PARTIDA' : 'INICIAR PARTIDA');
    bm.className = 'btn btn-match' + (g.active ? ' live' : '');
    $('btnUndo').className = 'btn btn-undo' + (m.canUndo ? '' : ' disabled');

    var s = m.session;
    setText($('sMatches'), String(s.matches));
    setText($('sKills'), String(s.kills));
    setText($('sAvg'), s.matches ? (s.kills / s.matches).toFixed(1) : '0.0');
    setText($('sWins'), String(s.wins));

    var html = '';
    for (var i = 0; i < m.history.length; i++) {
      var h = m.history[i];
      var d = new Date(h.endedAt);
      html += '<li><span class="place' + (h.placement === 'win' ? ' win' : '') + '">' + PLACE_TXT[h.placement] + '</span>' +
        '<span class="kills">' + h.kills + ' B</span>' +
        '<span>EQ ' + (h.kills + h.teamKills) + '</span>' +
        '<span>' + fmtDuration(h.endedAt - h.startedAt) + '</span>' +
        '<span>' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span></li>';
    }
    $('history').innerHTML = html || '<li class="empty">SIN REGISTROS</li>';

    tickTimer();
    updateTicker();
  }

  function tickTimer() {
    if (!matchState) return;
    var g = matchState.match;
    setText($('mTimer'), g.active && g.startedAt ? fmtDuration(Date.now() + clockSkew - g.startedAt) : '00:00');
  }
  setInterval(tickTimer, 1000);

  function updateTicker() {
    var msg;
    var g = matchState && matchState.match;
    if (g && g.active) {
      msg = 'PARTIDA EN CURSO · ' + g.kills + ' BAJAS · EQUIPO ' + (g.kills + g.teamKills) + ' · RACHA ' + g.streak;
    } else if (lastStats && lastStats.game && lastStats.game.running) {
      msg = 'JUEGO DETECTADO: ' + String(lastStats.game.process).toUpperCase() + ' · TOCA INICIAR PARTIDA O +1 BAJA';
    } else if (lastStats) {
      msg = 'ESTACIÓN OPERATIVA · CPU ' + Math.round(lastStats.cpu.load) + '% · RAM ' +
        Math.round(lastStats.mem.used / lastStats.mem.total * 100) + '% · SIN OPERACIONES EN CURSO';
    } else {
      msg = 'ESTABLECIENDO ENLACE CON LA ESTACIÓN…';
    }
    setText($('ticker'), msg);
  }

  function sendAction(type, extra) {
    var body = { type: type };
    if (extra) for (var k in extra) body[k] = extra[k];
    api('POST', '/api/match/action', body, function (status, data) {
      if (status === 401) return showPair();
      if (data && data.state) renderMatch(data.state);
    });
  }

  var buttons = document.querySelectorAll('[data-action]');
  for (var b = 0; b < buttons.length; b++) {
    onTap(buttons[b], function (el) {
      var action = el.getAttribute('data-action');
      if (action === 'toggleMatch') {
        if (matchState && matchState.match.active) showPlace(true);
        else sendAction('start');
      } else if (action === 'newSession') {
        if (window.confirm('¿Empezar una sesión nueva? Las estadísticas de la sesión actual se reinician.')) sendAction('newSession');
      } else if (action === 'undo') {
        if (matchState && matchState.canUndo) sendAction('undo');
      } else {
        sendAction(action);
      }
    });
  }

  // Resultado de la partida
  function showPlace(on) { toggleClass($('placeOverlay'), 'show', on); }
  var places = document.querySelectorAll('[data-place]');
  for (var p = 0; p < places.length; p++) {
    onTap(places[p], function (el) {
      showPlace(false);
      sendAction('end', { placement: el.getAttribute('data-place') });
    });
  }
  onTap($('placeCancel'), function () { showPlace(false); });

  // ---------- Arsenal (armas meta) ----------
  var ROLE_TXT = { long: 'LARGO ALCANCE', close: 'CORTO ALCANCE', sniper: 'FRANCOTIRADOR', support: 'APOYO DE FRANCO' };
  var TIER_ORDER = { S: 0, A: 1, B: 2, C: 3 };
  var metaData = null;
  var roleFilter = 'all';
  var selectedId = null;
  var selectedBuild = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function weaponById(id) {
    if (!metaData) return null;
    for (var i = 0; i < metaData.weapons.length; i++) if (metaData.weapons[i].id === id) return metaData.weapons[i];
    return null;
  }

  function renderWeaponList() {
    var list = $('weaponList');
    if (!metaData) { list.innerHTML = '<div class="empty">SIN DATOS DEL META</div>'; return; }
    var ws = metaData.weapons.filter(function (w) { return roleFilter === 'all' || w.role === roleFilter; });
    ws.sort(function (a, b) {
      return (TIER_ORDER[a.tier] - TIER_ORDER[b.tier]) || ((b.pickRate || 0) - (a.pickRate || 0)) || (a.rank - b.rank);
    });
    if (!ws.length) { list.innerHTML = '<div class="empty">SIN ARMAS</div>'; return; }
    if (!weaponById(selectedId) || (roleFilter !== 'all' && weaponById(selectedId).role !== roleFilter)) {
      selectedId = ws[0].id; selectedBuild = 0;
    }
    var html = '';
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      html += '<div class="w-card' + (w.id === selectedId ? ' sel' : '') + '" data-weapon="' + esc(w.id) + '" role="button">' +
        '<div class="w-tier tier-' + esc(w.tier) + '">' + esc(w.tier) + '</div>' +
        '<div><div class="w-name">' + esc(w.name).toUpperCase() + '</div>' +
        '<div class="w-type">' + esc(w.type).toUpperCase() + '</div></div>' +
        '<div class="w-rank">' + (w.pickRate != null ? esc(w.pickRate) + '%' : '') + '</div></div>';
    }
    list.innerHTML = html;
    var cards = list.querySelectorAll('[data-weapon]');
    for (var c = 0; c < cards.length; c++) {
      onTap(cards[c], function (el) {
        selectedId = el.getAttribute('data-weapon');
        selectedBuild = 0;
        renderWeaponList();
      });
    }
    renderWeaponDetail();
  }

  function renderWeaponDetail() {
    var box = $('weaponDetail');
    var w = weaponById(selectedId);
    if (!w) { box.innerHTML = '<div class="empty">ELIGE UN ARMA</div>'; return; }
    var b = w.builds[selectedBuild] || w.builds[0];

    var html = '<div class="d-head"><div class="d-tier tier-' + esc(w.tier) + '">' + esc(w.tier) + '</div>' +
      '<div><div class="d-name">' + esc(w.name).toUpperCase() + '</div>' +
      '<div class="d-sub">' + esc(w.type).toUpperCase() + ' · ' + ROLE_TXT[w.role] + ' · #' + esc(w.rank) + '</div></div></div>';

    html += '<div class="d-stats">' +
      '<div><div class="k">USO</div><div class="v">' + (w.pickRate != null ? esc(w.pickRate) + '%' : '--') + '</div></div>' +
      '<div><div class="k">TTK</div><div class="v">' + (w.ttkMs != null ? esc(w.ttkMs) + ' MS' : '--') + '</div></div>' +
      '<div><div class="k">ACUERDO</div><div class="v agree-' + esc(w.agreement) + '">' + esc(w.agreement).toUpperCase() + '</div></div></div>';

    if (w.builds.length > 1) {
      html += '<div class="build-tabs">';
      for (var i = 0; i < w.builds.length; i++) {
        html += '<div class="chip' + (i === selectedBuild ? ' on' : '') + '" data-build="' + i + '" role="button">' + esc(w.builds[i].label).toUpperCase() + '</div>';
      }
      html += '</div>';
    } else {
      html += '<div class="build-tabs"><div class="chip on">' + esc(b.label).toUpperCase() + '</div></div>';
    }

    html += '<ol class="att">';
    for (var a = 0; a < b.attachments.length; a++) {
      html += '<li><span class="n">' + pad(a + 1) + '</span><span class="slot">' + esc(b.attachments[a].slot) +
        '</span><span class="name">' + esc(b.attachments[a].name) + '</span></li>';
    }
    html += '</ol>';

    if (w.note) html += '<div class="d-note">' + esc(w.note) + '</div>';
    var names = [];
    for (var s = 0; s < metaData.sources.length; s++) {
      if (w.sources.indexOf(metaData.sources[s].id) >= 0) names.push(metaData.sources[s].name);
    }
    html += '<div class="d-src">FUENTES: ' + esc(names.join(' · ')).toUpperCase() + '</div>';

    box.innerHTML = html;
    box.scrollTop = 0;
    var tabs = box.querySelectorAll('[data-build]');
    for (var t = 0; t < tabs.length; t++) {
      onTap(tabs[t], function (el) {
        selectedBuild = parseInt(el.getAttribute('data-build'), 10) || 0;
        renderWeaponDetail();
      });
    }
  }

  var chips = document.querySelectorAll('[data-role]');
  for (var ch = 0; ch < chips.length; ch++) {
    onTap(chips[ch], function (el) {
      roleFilter = el.getAttribute('data-role');
      for (var i = 0; i < chips.length; i++) chips[i].className = 'chip' + (chips[i] === el ? ' on' : '');
      renderWeaponList();
    });
  }

  function loadMeta() {
    api('GET', '/api/meta?_=' + Date.now(), null, function (status, data) {
      if (status !== 200 || !data || !data.meta) return;
      metaData = data.meta;
      setText($('metaInfo'), 'META: ' + metaData.season.toUpperCase() + ' · ACTUALIZADO ' + metaData.updated +
        ' · ' + metaData.weapons.length + ' ARMAS · ' + metaData.sources.length + ' FUENTES');
      renderWeaponList();
    });
  }

  // ---------- Comunicaciones ----------
  var toastTimer = null;
  var toastQueue = [];
  var toastShowing = false;

  function hhmm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  function renderNotifications(data) {
    var html = '';
    for (var i = 0; i < data.items.length; i++) {
      var n = data.items[i];
      html += '<li class="lv-' + esc(n.level) + (n.read ? '' : ' new') + '">' +
        '<span class="c-time">' + hhmm(n.at) + '</span>' +
        '<div class="c-body"><div class="c-title">' + esc(n.title) + '</div>' +
        (n.text ? '<div class="c-text">' + esc(n.text) + '</div>' : '') + '</div>' +
        '<span class="c-src">' + esc(n.source) + '</span></li>';
    }
    $('comms').innerHTML = html || '<li class="comms-empty">SIN MENSAJES ENTRANTES</li>';
    setText($('unread'), data.unread ? String(data.unread) : '');
  }

  function shouldToast(n) {
    var inGame = serverMode === 'game';
    var pref = lastStats && lastStats.toastsInGame || 'crit';
    if (!inGame) return true;
    if (pref === 'none') return false;
    return pref === 'all' || n.level === 'crit';
  }

  function nextToast() {
    if (toastShowing || !toastQueue.length) return;
    var n = toastQueue.shift();
    toastShowing = true;
    setText($('toastSource'), n.source);
    setText($('toastTime'), hhmm(n.at));
    setText($('toastTitle'), n.title);
    setText($('toastText'), n.text || '');
    $('toast').className = 'toast show lv-' + n.level;
    toastTimer = setTimeout(hideToast, n.level === 'crit' ? 12000 : 6000);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    $('toast').className = $('toast').className.replace(' show', '');
    setTimeout(function () { toastShowing = false; nextToast(); }, 400);
  }

  function onNotify(n) {
    if (!shouldToast(n)) return;
    toastQueue.push(n);
    if (toastQueue.length > 5) toastQueue.shift();
    nextToast();
  }

  onTap($('toast'), hideToast);
  onTap($('commsClear'), function () {
    if (window.confirm('¿Borrar todos los mensajes?')) api('POST', '/api/notifications/clear', {}, function () {});
  });
  // Al ver el panel de comunicaciones, se marcan como leídos.
  onTap($('comms'), function () {
    if ($('unread').textContent) api('POST', '/api/notifications/read', {}, function () {});
  });

  // ---------- Emparejamiento ----------
  function showPair() {
    if (es) { es.close(); es = null; }
    toggleClass($('pairOverlay'), 'show', true);
  }

  onTap($('pairBtn'), function () {
    var code = $('pairCode').value.replace(/\D/g, '');
    if (code.length !== 6) { setText($('pairMsg'), 'EL CÓDIGO TIENE 6 DÍGITOS'); return; }
    setText($('pairMsg'), 'VERIFICANDO…');
    api('POST', '/api/pair', { code: code, label: /iPad/.test(navigator.userAgent) ? 'iPad' : 'navegador' }, function (status, data) {
      if (status === 200 && data && data.token) {
        setToken(data.token);
        setText($('pairMsg'), '');
        $('pairCode').value = '';
        $('pairCode').blur();
        toggleClass($('pairOverlay'), 'show', false);
        connect();
      } else if (status === 429) {
        setText($('pairMsg'), 'DEMASIADOS INTENTOS. ESPERA ' + (data && data.retryInSec || 300) + ' S');
      } else {
        setText($('pairMsg'), 'CÓDIGO INCORRECTO');
      }
    });
  });

  // ---------- Conexión ----------
  var es = null;
  var pollTimer = null;

  function setLink(ok) {
    offline = !ok;
    var el = $('link');
    el.className = 'link ' + (ok ? 'ok' : 'bad');
    setText(el, ok ? '● ENLACE ACTIVO' : '● SIN ENLACE');
    applyBodyClass();
  }

  function parse(text, fn) {
    try { fn(JSON.parse(text)); setLink(true); } catch (e) { /* mensaje roto */ }
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      api('GET', '/api/stats?_=' + Date.now(), null, function (status, data) {
        if (status === 401) return showPair();
        if (status === 200 && data) { renderStats(data); setLink(true); }
      });
      api('GET', '/api/match?_=' + Date.now(), null, function (status, data) {
        if (status === 200 && data) renderMatch(data);
      });
    }, 2000);
  }

  function connect() {
    if (es) { es.close(); es = null; }
    if (!window.EventSource) { startPolling(); return; }
    var t = getToken();
    es = new EventSource('/api/stream' + (t ? '?k=' + t : ''));
    es.addEventListener('stats', function (e) { parse(e.data, renderStats); }, false);
    es.addEventListener('match', function (e) { parse(e.data, renderMatch); }, false);
    es.addEventListener('notifications', function (e) { parse(e.data, renderNotifications); }, false);
    es.addEventListener('notify', function (e) { parse(e.data, onNotify); }, false);
    es.addEventListener('meta', function () {
      loadMeta();
      setText($('ticker'), 'ARSENAL ACTUALIZADO · NUEVO META DISPONIBLE');
    }, false);
    loadMeta();
    es.onerror = function () {
      setLink(false);
      // ¿Se cayó la red o el servidor ya no reconoce este dispositivo?
      api('GET', '/api/ping?_=' + Date.now(), null, function (status, data) {
        if (status === 200 && data && !data.paired) showPair();
      });
    };
  }

  // Vigía: 8 s sin datos = sin enlace; 20 s = reabrir la conexión.
  setInterval(function () {
    var idle = Date.now() - lastData;
    if (lastData && idle > 8000) setLink(false);
    if (es && lastData && idle > 20000) { lastData = Date.now() - 9000; connect(); }
  }, 4000);

  // Arranque: comprobar si este dispositivo ya está emparejado.
  api('GET', '/api/ping?_=' + Date.now(), null, function (status, data) {
    if (status === 200 && data && (data.paired || isLocal)) connect();
    else if (status === 200) showPair();
    else { setLink(false); setTimeout(function () { location.reload(); }, 5000); }
  });
})();
