'use strict';

// Estado de partida y sesión. Los datos se capturan A MANO desde el iPad:
// no se lee nada del juego. Se guarda en .data/match.json.

const store = require('./store');

const SESSION_IDLE_MS = 4 * 60 * 60 * 1000; // 4 h sin actividad = sesión nueva
const MAX_HISTORY = 30;
const MAX_UNDO = 60;
const PLACEMENTS = ['win', 'top5', 'top10', 'other'];

const save = store.debouncedWriter('match.json', 1000);

function emptyMatch() {
  return { active: false, startedAt: null, kills: 0, teamKills: 0, downs: 0, streak: 0, bestStreak: 0 };
}
function emptySession(now) {
  return { startedAt: now, matches: 0, kills: 0, teamKills: 0, downs: 0, wins: 0, bestMatchKills: 0 };
}

let data = store.readJson('match.json', null);
if (!data || !data.match || !data.session) {
  data = { match: emptyMatch(), session: emptySession(Date.now()), history: [], lastActivity: Date.now() };
}
let undoStack = [];

function snapshot() {
  return JSON.stringify({ match: data.match, session: data.session, history: data.history });
}

function touch() {
  const now = Date.now();
  if (!data.match.active && now - data.lastActivity > SESSION_IDLE_MS) {
    data.session = emptySession(now);
  }
  data.lastActivity = now;
}

function finishMatch(placement) {
  const m = data.match;
  if (!m.active) return;
  const entry = {
    startedAt: m.startedAt,
    endedAt: Date.now(),
    kills: m.kills,
    teamKills: m.teamKills,
    downs: m.downs,
    bestStreak: m.bestStreak,
    placement: PLACEMENTS.indexOf(placement) >= 0 ? placement : 'other'
  };
  data.history.unshift(entry);
  if (data.history.length > MAX_HISTORY) data.history.length = MAX_HISTORY;

  const s = data.session;
  s.matches += 1;
  s.kills += m.kills;
  s.teamKills += m.teamKills;
  s.downs += m.downs;
  if (entry.placement === 'win') s.wins += 1;
  s.bestMatchKills = Math.max(s.bestMatchKills, m.kills);

  data.match = emptyMatch();
}

function startMatch() {
  if (data.match.active) return;
  data.match = emptyMatch();
  data.match.active = true;
  data.match.startedAt = Date.now();
}

// Aplica una acción. Devuelve true si cambió el estado.
function apply(action) {
  const type = action && action.type;
  if (type === 'undo') {
    const prev = undoStack.pop();
    if (!prev) return false;
    const p = JSON.parse(prev);
    data.match = p.match; data.session = p.session; data.history = p.history;
    save(data);
    return true;
  }

  const before = snapshot();
  touch();
  const m = data.match;

  switch (type) {
    case 'start': startMatch(); break;
    case 'end': finishMatch(action.placement); break;
    case 'kill':
      if (!m.active) startMatch();
      data.match.kills += 1;
      data.match.streak += 1;
      data.match.bestStreak = Math.max(data.match.bestStreak, data.match.streak);
      break;
    case 'teamKill':
      if (!m.active) startMatch();
      data.match.teamKills += 1;
      break;
    case 'down':
      if (!m.active) startMatch();
      data.match.downs += 1;
      data.match.streak = 0;
      break;
    case 'newSession':
      if (m.active) finishMatch('other');
      data.session = emptySession(Date.now());
      break;
    default:
      return false;
  }

  undoStack.push(before);
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  save(data);
  return true;
}

function get() {
  return {
    match: data.match,
    session: data.session,
    history: data.history.slice(0, 8),
    canUndo: undoStack.length > 0,
    now: Date.now()
  };
}

module.exports = { apply: apply, get: get, PLACEMENTS: PLACEMENTS };
