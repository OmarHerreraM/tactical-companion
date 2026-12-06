'use strict';

// Validación estricta de data/meta.json.
// La usan el servidor (al descargar actualizaciones) y la CI (en cada pull request).
// Cualquier archivo que no cumpla se rechaza completo.

const TIERS = ['S', 'A', 'B', 'C'];
const ROLES = ['long', 'close', 'sniper', 'support'];
const AGREEMENT = ['alta', 'media', 'baja'];

function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 120); }
function isUrl(v) { return isStr(v, 300) && /^https:\/\/[^\s<>"']+$/.test(v); }
function isDate(v) { return isStr(v, 10) && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)); }
function isNum(v, min, max) { return typeof v === 'number' && isFinite(v) && v >= min && v <= max; }

// Devuelve una lista de errores (vacía = válido).
function validate(meta) {
  const errors = [];
  const err = function (path, msg) { if (errors.length < 50) errors.push(path + ': ' + msg); };

  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return ['raíz: debe ser un objeto'];
  if (meta.schemaVersion !== 1) err('schemaVersion', 'debe ser 1');
  if (!isStr(meta.game, 40)) err('game', 'texto requerido');
  if (!isStr(meta.season, 60)) err('season', 'texto requerido');
  if (!isDate(meta.updated)) err('updated', 'fecha AAAA-MM-DD requerida');

  const sourceIds = {};
  if (!Array.isArray(meta.sources) || meta.sources.length === 0 || meta.sources.length > 20) {
    err('sources', 'lista de 1 a 20 fuentes');
  } else {
    meta.sources.forEach(function (s, i) {
      const p = 'sources[' + i + ']';
      if (!s || !isStr(s.id, 30) || !/^[a-z0-9-]+$/.test(s.id)) err(p + '.id', 'id en minúsculas requerido');
      else sourceIds[s.id] = true;
      if (!s || !isStr(s.name, 60)) err(p + '.name', 'requerido');
      if (!s || !isUrl(s.url)) err(p + '.url', 'URL https requerida');
      if (!s || !isDate(s.checked)) err(p + '.checked', 'fecha requerida');
    });
  }

  if (!Array.isArray(meta.weapons) || meta.weapons.length === 0 || meta.weapons.length > 80) {
    err('weapons', 'lista de 1 a 80 armas');
    return errors;
  }

  const ids = {};
  meta.weapons.forEach(function (w, i) {
    const p = 'weapons[' + i + ']';
    if (!w || typeof w !== 'object') { err(p, 'debe ser un objeto'); return; }
    if (!isStr(w.id, 40) || !/^[a-z0-9-]+$/.test(w.id)) err(p + '.id', 'id en minúsculas requerido');
    else if (ids[w.id]) err(p + '.id', 'duplicado: ' + w.id);
    else ids[w.id] = true;
    if (!isStr(w.name, 40)) err(p + '.name', 'requerido');
    if (!isStr(w.type, 20)) err(p + '.type', 'requerido');
    if (ROLES.indexOf(w.role) < 0) err(p + '.role', 'uno de ' + ROLES.join(', '));
    if (TIERS.indexOf(w.tier) < 0) err(p + '.tier', 'uno de ' + TIERS.join(', '));
    if (!isNum(w.rank, 1, 99)) err(p + '.rank', 'número 1-99');
    if (AGREEMENT.indexOf(w.agreement) < 0) err(p + '.agreement', 'uno de ' + AGREEMENT.join(', '));
    if (w.pickRate != null && !isNum(w.pickRate, 0, 100)) err(p + '.pickRate', '0-100');
    if (w.ttkMs != null && !isNum(w.ttkMs, 100, 5000)) err(p + '.ttkMs', '100-5000');
    if (w.note != null && !isStr(w.note, 200)) err(p + '.note', 'máximo 200 caracteres');
    if (!Array.isArray(w.sources) || w.sources.length === 0) err(p + '.sources', 'al menos una fuente');
    else w.sources.forEach(function (s) { if (!sourceIds[s]) err(p + '.sources', 'fuente desconocida: ' + s); });

    if (!Array.isArray(w.builds) || w.builds.length === 0 || w.builds.length > 4) {
      err(p + '.builds', 'de 1 a 4 configuraciones');
      return;
    }
    w.builds.forEach(function (b, j) {
      const bp = p + '.builds[' + j + ']';
      if (!b || !isStr(b.label, 30)) err(bp + '.label', 'requerido');
      if (!b || !Array.isArray(b.attachments) || b.attachments.length < 1 || b.attachments.length > 8) {
        err(bp + '.attachments', 'de 1 a 8 accesorios');
        return;
      }
      b.attachments.forEach(function (a, k) {
        if (!a || !isStr(a.slot, 30) || !isStr(a.name, 50)) err(bp + '.attachments[' + k + ']', 'slot y name requeridos');
      });
    });
  });

  return errors;
}

module.exports = { validate: validate, ROLES: ROLES, TIERS: TIERS };
