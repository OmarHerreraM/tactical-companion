/* Diagnóstico del dispositivo. Solo ES5: corre en Safari de iOS 9. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function fill(id, rows) {
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      html += '<dt>' + esc(rows[i][0]) + '</dt><dd>' + rows[i][1] + '</dd>';
    }
    $(id).innerHTML = html;
  }
  function yn(v) { return v ? '<span class="yes">SÍ</span>' : '<span class="no">NO</span>'; }

  // Reloj
  function tick() {
    var d = new Date();
    $('clock').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  tick(); setInterval(tick, 1000);

  // Datos del dispositivo
  var ua = navigator.userAgent;
  var m = ua.match(/OS (\d+)_(\d+)(?:_(\d+))?/);
  var iosVersion = m ? m[1] + '.' + m[2] + (m[3] ? '.' + m[3] : '') : 'desconocida';
  var device = /iPad/.test(ua) ? 'iPad' : (/iPhone/.test(ua) ? 'iPhone' : 'Otro');
  var screenTxt = screen.width + ' × ' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x';
  var viewport = window.innerWidth + ' × ' + window.innerHeight;
  var standalone = !!window.navigator.standalone;

  fill('device', [
    ['Tipo', esc(device)],
    ['Versión de iOS', esc(iosVersion)],
    ['Pantalla', esc(screenTxt)],
    ['Área visible', esc(viewport)],
    ['Modo app (pantalla de inicio)', yn(standalone)]
  ]);

  // Compatibilidad: lo que necesitamos para las siguientes fases
  var probe = document.createElement('div').style;
  var caps = {
    websocket: 'WebSocket' in window,
    flexbox: ('flex' in probe) || ('webkitFlex' in probe),
    fetch: 'fetch' in window,
    promise: 'Promise' in window,
    localStorage: (function () { try { localStorage.setItem('t', '1'); localStorage.removeItem('t'); return true; } catch (e) { return false; } })(),
    eventSource: 'EventSource' in window
  };
  fill('caps', [
    ['WebSocket (datos en vivo)', yn(caps.websocket)],
    ['Flexbox', yn(caps.flexbox)],
    ['EventSource', yn(caps.eventSource)],
    ['localStorage', yn(caps.localStorage)],
    ['fetch (no lo necesitamos)', yn(caps.fetch)],
    ['Promise (no lo necesitamos)', yn(caps.promise)]
  ]);

  // Enlace con el servidor
  function xhr(method, url, body, cb) {
    var r = new XMLHttpRequest();
    r.open(method, url, true);
    r.timeout = 4000;
    if (body) r.setRequestHeader('Content-Type', 'application/json');
    r.onload = function () { cb(r.status >= 200 && r.status < 300 ? null : r.status, r.responseText); };
    r.onerror = r.ontimeout = function () { cb('error'); };
    r.send(body || null);
  }

  var reported = false;
  function ping() {
    var t0 = Date.now();
    xhr('GET', '/api/ping?_=' + t0, null, function (err, text) {
      var link = $('link');
      if (err) {
        link.className = 'status bad';
        link.textContent = 'SIN ENLACE';
        return;
      }
      var data = {};
      try { data = JSON.parse(text); } catch (e) {}
      link.className = 'status ok';
      link.textContent = 'ENLACE ACTIVO';
      fill('net', [
        ['Servidor', esc(data.server || '?')],
        ['Latencia', esc((Date.now() - t0) + ' ms')],
        ['Dirección', esc(location.host)]
      ]);
      if (!reported) {
        reported = true;
        xhr('POST', '/api/device-report', JSON.stringify({
          tipo: device,
          ios: iosVersion,
          pantalla: screenTxt,
          visible: viewport,
          modoApp: standalone,
          websocket: caps.websocket,
          flexbox: caps.flexbox,
          eventSource: caps.eventSource,
          userAgent: ua
        }), function () {});
      }
    });
  }
  ping(); setInterval(ping, 3000);
})();
