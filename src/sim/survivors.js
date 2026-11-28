import { CFG } from '../data/config.js';
import { OBSTACLES } from '../data/buildings.js';
import { FIRST_M, FIRST_F, LAST, PROFESSIONS, SKILLS, TRAITS, TRAIT_KEYS, PROBLEMS, FEARS, HABITS, SKIN, HAIR } from '../data/people.js';
import { findPath } from './pathfinding.js';
import { claimTask, releaseWorker, applyWork, taskLabel } from './tasks.js';
import { nearestFree } from './construction.js';

export function createSurvivor(g, opts = {}) {
  const rng = g.rng;
  const gender = opts.gender || (rng.chance(0.5) ? 'M' : 'F');
  const prof = opts.profession || rng.pick(Object.keys(PROFESSIONS));
  const skills = {};
  for (const k in SKILLS) skills[k] = Math.round(rng.float(0, 1.4) * 10) / 10;
  for (const [k, [a, b]] of Object.entries(PROFESSIONS[prof].main)) skills[k] = Math.round(rng.float(a, b) * 10) / 10;
  const nt = rng.int(1, 2), traits = [];
  while (traits.length < nt) { const t = rng.pick(TRAIT_KEYS); if (!traits.includes(t)) traits.push(t); }
  const s = {
    id: g.nextId++, first: rng.pick(gender === 'M' ? FIRST_M : FIRST_F), last: opts.last || rng.pick(LAST), gender,
    age: opts.age || rng.int(19, 62), profession: prof, skills, traits,
    look: { skin: rng.int(0, 5), hair: rng.int(0, 5), style: rng.int(0, 3), scale: Math.round(rng.float(0.94, 1.06) * 100) / 100, shade: rng.int(0, 2) },
    problem: rng.pick(PROBLEMS), fear: rng.pick(FEARS), habit: rng.pick(HABITS),
    health: 100, fatigue: rng.int(5, 25), mood: 65, comfort: 0,
    // riservati per la Fase 2 (fame, sete, igiene): non ancora simulati
    hunger: 0, thirst: 0, hygiene: 100,
    x: opts.x ?? 40.5, y: opts.y ?? 40.5, facing: 1, anim: rng.float(0, 6), state: 'idle', timer: rng.float(0.2, 1.5),
    path: [], pi: 0, goal: null, task: null, bed: null, inside: null, lying: false, workMul: 1, fatMul: 1, relations: [], exp: 0,
  };
  for (const t of traits) { const d = TRAITS[t]; if (d.workMul) s.workMul *= d.workMul; if (d.fatMul) s.fatMul *= d.fatMul; }
  return s;
}

export const fullName = (s) => `${s.first} ${s.last}`;
export function topSkills(s, n = 3) { return Object.entries(s.skills).sort((a, b) => b[1] - a[1]).slice(0, n); }

const HOUR = CFG.HOUR_S;
function wantsSleep(g, s) {
  const night = g.clock.isNight();
  return (night && s.fatigue > 20) || s.fatigue >= 92;
}

export function activityOf(g, s) {
  switch (s.state) {
    case 'sleep': return s.inside ? 'Dorme in casa' : 'Dorme';
    case 'work': { const t = g.tasks.get(s.task); return t ? taskLabel(g, t) : 'Lavora'; }
    case 'walk': {
      if (!s.goal) return 'Cammina';
      if (s.goal.kind === 'task') { const t = g.tasks.get(s.task); return t ? `Va a: ${taskLabel(g, t).toLowerCase()}` : 'Cammina'; }
      if (s.goal.kind === 'bed') return 'Va a dormire';
      if (s.goal.kind === 'sleepspot') return 'Cerca un posto per dormire';
      return 'Passeggia';
    }
    default: return 'Riposa';
  }
}

function setPath(s, path, goal) { s.path = path; s.pi = 0; s.goal = goal; s.state = 'walk'; }
function stopTask(g, s) { if (s.task) releaseWorker(g, s); }

function goSleep(g, s) {
  stopTask(g, s);
  const b = s.bed ? g.buildings.get(s.bed.b) : null;
  if (b && b.state === 'built') {
    const flat = b.def.walk;
    const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), flat ? { x: b.x, y: b.y, mode: 'tile' } : { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' });
    if (path) { setPath(s, path, { kind: 'bed', bid: b.id }); return; }
  }
  // senza letto: si cerca un posto vicino al falò
  const fire = g.nearestBuilding('campfire', s.x, s.y);
  if (fire && Math.hypot(fire.x + 0.5 - s.x, fire.y + 0.5 - s.y) > 2.2) {
    const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), { x: fire.x, y: fire.y, w: 1, h: 1, mode: 'adj' });
    if (path) { setPath(s, path, { kind: 'sleepspot' }); return; }
  }
  fallAsleep(g, s, null);
}
function fallAsleep(g, s, bid) {
  s.state = 'sleep'; s.path = []; s.pi = 0; s.goal = null; s.inside = bid || null;
  const b = bid ? g.buildings.get(bid) : null;
  s.lying = !bid; s.sleepQ = b ? (b.def.shelter || 0.1) : (s.bed ? 0.1 : 0);
  s.sleptIn = b ? b.id : 0;
  if (!s.bed) s.comfort = Math.min(s.comfort, -6);
}
function wakeUp(g, s) {
  if (s.inside) {
    const b = g.buildings.get(s.inside);
    const p = b ? nearestFree(g, b.x, b.y, 10) : nearestFree(g, Math.floor(s.x), Math.floor(s.y), 10);
    if (p) { s.x = p.x + 0.5; s.y = p.y + 0.5; }
    s.inside = null;
  }
  s.lying = false; s.state = 'idle'; s.timer = g.rng.float(0.2, 1.2);
  if (s.bed) s.comfort = Math.max(s.comfort, 4 + 10 * (s.sleepQ || 0));
}

function chooseWander(g, s) {
  const night = g.clock.isNight();
  const fire = night ? g.nearestBuilding('campfire', s.x, s.y) : null;
  const c = fire ? { x: fire.x + 0.5, y: fire.y + 0.5 } : g.world.center;
  const R = fire ? 3 : 6;
  for (let k = 0; k < 6; k++) {
    const tx = Math.floor(c.x + g.rng.float(-R, R)), ty = Math.floor(c.y + g.rng.float(-R, R));
    if (!g.world.isOwned(tx, ty) || !g.world.passable(tx, ty)) continue;
    if (tx === Math.floor(s.x) && ty === Math.floor(s.y)) continue;
    const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), { x: tx, y: ty, mode: 'tile' }, 1500);
    if (path && path.length) { setPath(s, path, { kind: 'wander' }); return true; }
  }
  return false;
}

function decide(g, s) {
  if (wantsSleep(g, s)) return goSleep(g, s);
  const c = claimTask(g, s);
  if (c) { setPath(s, c.path, { kind: 'task', tid: c.task.id }); if (!c.path.length) arrive(g, s); return; }
  if (!chooseWander(g, s)) s.timer = g.rng.float(1.5, 3);
  else s.timer = 0;
}

function arrive(g, s) {
  const goal = s.goal; s.path = []; s.pi = 0;
  if (!goal) { s.state = 'idle'; return; }
  if (goal.kind === 'task') {
    const t = g.tasks.get(s.task);
    if (!t) { s.state = 'idle'; s.timer = 0; return; }
    s.state = 'work'; s.workT = 0;
    const dx = t.x + t.w / 2 - s.x; if (Math.abs(dx) > 0.1) s.facing = dx > 0 ? 1 : -1;
  } else if (goal.kind === 'bed') {
    const b = g.buildings.get(goal.bid);
    if (!b) { s.state = 'idle'; return; }
    if (b.def.walk) { s.x = b.x + 0.5; s.y = b.y + 0.5; fallAsleep(g, s, null); s.sleptIn = b.id; s.sleepQ = b.def.shelter || 0.1; }
    else fallAsleep(g, s, b.id);
  } else if (goal.kind === 'sleepspot') fallAsleep(g, s, null);
  else { s.state = 'idle'; s.timer = g.rng.float(2, 7); }
  s.goal = goal.kind === 'task' ? goal : null;
}

function move(g, s, dt) {
  const W = g.world.w;
  if (s.pi >= s.path.length) return arrive(g, s);
  const idx = s.path[s.pi];
  if (g.world.pcost[idx] === 0) { // percorso bloccato: ricalcola
    const goal = s.goal; let tgt = null;
    if (goal && goal.kind === 'task') { const t = g.tasks.get(s.task); if (t) tgt = { x: t.x, y: t.y, w: t.w, h: t.h, mode: 'adj' }; }
    else if (goal && goal.kind === 'bed') { const b = g.buildings.get(goal.bid); if (b) tgt = b.def.walk ? { x: b.x, y: b.y, mode: 'tile' } : { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' }; }
    const np = tgt && findPath(g.world, Math.floor(s.x), Math.floor(s.y), tgt);
    if (np) { s.path = np; s.pi = 0; } else { stopTask(g, s); s.state = 'idle'; s.path = []; s.timer = 0.5; }
    return;
  }
  const tx = (idx % W) + 0.5, ty = Math.floor(idx / W) + 0.5;
  const cur = Math.floor(s.x) + Math.floor(s.y) * W;
  const here = g.world.pcost[cur];
  let sp = CFG.WALK_SPEED * (here > 0 && here < CFG.BASE_COST ? 1.35 : 1);
  if (s.fatigue > 80) sp *= 0.85;
  const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy), step = sp * dt;
  if (Math.abs(dx) > 0.01) s.facing = dx > 0 ? 1 : -1;
  s.anim += dt * sp * 2.2;
  if (step >= d) { s.x = tx; s.y = ty; s.pi++; g.world.reveal(Math.floor(s.x), Math.floor(s.y), 5); if (s.pi >= s.path.length) arrive(g, s); }
  else { s.x += (dx / d) * step; s.y += (dy / d) * step; }
}

export function updateSurvivor(g, s, dt) {
  const night = g.clock.isNight();
  // --- bisogni (Fase 1: stanchezza e umore) ---
  let fatRate;
  if (s.state === 'sleep') { const q = s.sleepQ || 0; fatRate = -(6 + 9 * q); }
  else if (s.state === 'work') fatRate = 8 * s.fatMul;
  else if (s.state === 'walk') fatRate = 4 * s.fatMul;
  else fatRate = 2.5 * s.fatMul;
  s.fatigue = Math.max(0, Math.min(100, s.fatigue + (fatRate * dt) / HOUR));
  s.comfort *= 1 - Math.min(1, dt * 0.004);
  let target = 60 + s.comfort + (s.fatigue > 75 ? -14 : s.fatigue < 35 ? 6 : 0);
  for (const t of s.traits) if (TRAITS_MOOD[t]) target += TRAITS_MOOD[t];
  if (g.weather.precip > 0.4 && !s.inside) target -= 5;
  s.mood += (target - s.mood) * Math.min(1, dt * 0.03);
  s.mood = Math.max(0, Math.min(100, s.mood));
  if (s.health < 100 && s.state === 'sleep') s.health = Math.min(100, s.health + dt * 0.05);

  switch (s.state) {
    case 'idle':
      s.timer -= dt; if (s.timer <= 0) decide(g, s);
      break;
    case 'walk': {
      // un compito sparito durante il cammino
      if (s.goal && s.goal.kind === 'task' && !g.tasks.has(s.task)) { s.task = null; s.state = 'idle'; s.path = []; s.timer = 0; break; }
      if (s.goal && s.goal.kind === 'wander' && wantsSleep(g, s)) { s.state = 'idle'; s.path = []; s.timer = 0; break; }
      move(g, s, dt); break;
    }
    case 'work': {
      const t = g.tasks.get(s.task);
      if (!t) { s.state = 'idle'; s.task = null; s.timer = 0; break; }
      if (wantsSleep(g, s)) { releaseWorker(g, s); s.state = 'idle'; s.timer = 0; break; }
      s.workT = (s.workT || 0) + dt;
      applyWork(g, s, t, dt);
      break;
    }
    case 'sleep':
      if (!g.clock.isNight() && s.fatigue <= 15) wakeUp(g, s);
      else if (g.clock.hour >= 5.5 && g.clock.hour < 21 && s.fatigue <= 15) wakeUp(g, s);
      break;
  }
}
const TRAITS_MOOD = Object.fromEntries(Object.entries(TRAITS).filter(([, v]) => v.mood).map(([k, v]) => [k, v.mood]));
