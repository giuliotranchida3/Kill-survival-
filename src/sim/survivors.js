import { CFG } from '../data/config.js';
import { OBSTACLES } from '../data/buildings.js';
import { FIRST_M, FIRST_F, LAST, PROFESSIONS, SKILLS, TRAITS, TRAIT_KEYS, PROBLEMS, FEARS, HABITS, SKIN, HAIR } from '../data/people.js';
import { findPath } from './pathfinding.js';
import { claimTask, releaseWorker, applyWork, taskLabel } from './tasks.js';
import { nearestFree } from './construction.js';
import { defaultPrio, onShift } from './jobs.js';
import { needsCare, findInfirmary } from './medical.js';
import { guardTick, guardPost } from './enemies.js';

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
    hunger: rng.int(5, 25), thirst: rng.int(5, 25), hygiene: rng.int(70, 100), bladder: rng.int(0, 30), sick: false, sickT: 0, illness: null, cool: {}, use: null,
    wound: 0, bandaged: false, infected: false, armed: false, post: 0, patientOf: 0, discharge: false, away: 0, role: 'civile', shift: 'giorno', prio: defaultPrio(prof), faction: '',
    x: opts.x ?? 40.5, y: opts.y ?? 40.5, facing: 1, anim: rng.float(0, 6), state: 'idle', timer: rng.float(0.2, 1.5),
    path: [], pi: 0, goal: null, task: null, bed: null, inside: null, lying: false, workMul: 1, fatMul: 1, relations: [], exp: 0,
  };
  for (const t of traits) { const d = TRAITS[t]; if (d.workMul) s.workMul *= d.workMul; if (d.fatMul) s.fatMul *= d.fatMul; }
  return s;
}

export const fullName = (s) => `${s.first} ${s.last}`;
export function topSkills(s, n = 3) { return Object.entries(s.skills).sort((a, b) => b[1] - a[1]).slice(0, n); }

const HOUR = CFG.HOUR_S;
const USE_LABEL = { eat: 'Mangia', drink: 'Beve', toilet: 'Usa il bagno', wash: 'Si lava' };
const NEED_GO = { eat: 'Va a mangiare', drink: 'Va a bere', toilet: 'Cerca un bagno', wash: 'Va a lavarsi' };
const DUR = { eat: 4, drink: 2, toilet: 4, wash: 5 };

// urgenza di ogni bisogno: >= 1 significa "da soddisfare ora"
function needRatios(s) { return { drink: s.thirst / 50, eat: s.hunger / 55, toilet: s.bladder / 70, wash: (100 - s.hygiene) / 60 }; }
export function needAction(g, s, minRatio = 1) {
  const r = needRatios(s); let best = null, bv = minRatio;
  for (const k in r) { if (r[k] >= bv && !(s.cool[k] > g.clock.t)) { bv = r[k]; best = k; } }
  return best ? { kind: best, ratio: bv } : null;
}
function findService(g, s, kind) {
  let best = null, bd = 1e9;
  for (const b of g.buildings.values()) {
    if (b.state !== 'built' || b.demolish) continue;
    const sv = b.def.serve && b.def.serve[kind]; if (!sv || b.users.length >= sv.slots) continue;
    const d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y); if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function supplyOk(g, kind, b) {
  if (kind === 'eat') return g.stock.get('food') >= (g.gov ? g.gov.rationFood() : 1);
  if (kind === 'drink') return g.stock.get('water') >= 1;
  if (kind === 'wash') return g.stock.get('water') >= ((b && b.def.serve.wash.water) || 2);
  return true;
}
function releaseUse(g, s) {
  if (s.use && s.use.bid) { const b = g.buildings.get(s.use.bid); if (b) b.users = b.users.filter((id) => id !== s.id); }
  s.use = null;
}
function goNeed(g, s, kind) {
  stopTask(g, s);
  if (kind !== 'toilet' && !supplyOk(g, kind, null)) { s.cool[kind] = g.clock.t + 25; if (kind === 'eat') g.warnOnce('food', 'Il cibo è finito: gli abitanti hanno fame!'); if (kind === 'drink') g.warnOnce('water', 'L\'acqua è finita: gli abitanti hanno sete!'); return false; }
  const b = findService(g, s, kind);
  if (b && supplyOk(g, kind, b)) {
    const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' });
    if (path) { b.users.push(s.id); s.use = { kind, bid: b.id, t: 0 }; setPath(s, path, { kind: 'need', need: kind, bid: b.id }); if (!path.length) arrive(g, s); return true; }
  }
  if (kind === 'eat' || kind === 'drink') { s.use = { kind, bid: 0, t: 0, raw: true }; s.state = 'use'; s.path = []; s.goal = null; return true; }
  s.cool[kind] = g.clock.t + 20; return false;
}
function finishUse(g, s) {
  const u = s.use; const b = u.bid ? g.buildings.get(u.bid) : null;
  const sv = b && b.def.serve && b.def.serve[u.kind];
  if (u.kind === 'eat') {
    const rf = g.gov ? g.gov.rationFood() : 1, rh = g.gov ? g.gov.rationHunger() : 1;
    if (g.stock.get('food') >= rf) { g.stock.res.food -= rf; s.hunger = Math.max(0, s.hunger - 35 * rh * (u.raw ? 0.6 : sv ? sv.mul : 1)); s.comfort += (sv && sv.mood) || 1.5; s.ate = g.clock.t; }
    else s.cool.eat = g.clock.t + 25;
  } else if (u.kind === 'drink') {
    if (g.stock.get('water') >= 1) { g.stock.res.water -= 1; s.thirst = Math.max(0, s.thirst - 45 * (u.raw ? 0.8 : 1)); }
    else s.cool.drink = g.clock.t + 25;
  } else if (u.kind === 'toilet') s.bladder = 0;
  else if (u.kind === 'wash') {
    const need = (sv && sv.water) || 2;
    if (g.stock.get('water') >= need) { g.stock.res.water -= need; s.hygiene = Math.min(100, s.hygiene + ((sv && sv.gain) || 40)); s.comfort += 1; }
    else s.cool.wash = g.clock.t + 25;
  }
  releaseUse(g, s); s.state = 'idle'; s.timer = 0.3; s.goal = null;
}
function nightFor(g, s) {
  if (g.gov && g.gov.curfew && s.role !== 'guardia') { const h = g.clock.hour; if (h >= 19.5 || h < 5.5) return true; }   // coprifuoco: tutti a letto
  if (s.shift === 'notte') { const h = g.clock.hour; return h >= 7 && h < 19; } return g.clock.isNight(); }
function wantsSleep(g, s) {
  if (s.patientOf && !s.discharge) return false;
  return (nightFor(g, s) && s.fatigue > 20) || s.fatigue >= 92;
}

export function activityOf(g, s) {
  switch (s.state) {
    case 'fight': return 'Combatte!';
    case 'hide': return 'Si nasconde';
    case 'use': return USE_LABEL[s.use ? s.use.kind : 'eat'];
    case 'sleep': return s.inside ? 'Dorme in casa' : 'Dorme';
    case 'work': { const t = g.tasks.get(s.task); return t ? taskLabel(g, t) : 'Lavora'; }
    case 'walk': {
      if (!s.goal) return 'Cammina';
      if (s.goal.kind === 'task') { const t = g.tasks.get(s.task); return t ? `Va a: ${taskLabel(g, t).toLowerCase()}` : 'Cammina'; }
      if (s.goal.kind === 'need') return NEED_GO[s.goal.need];
      if (s.goal.kind === 'flee') return 'Fugge al riparo';
      if (s.goal.kind === 'patient') return 'Va in infermeria';
      if (s.goal.kind === 'post') return 'Raggiunge il posto di guardia';
      if (s.goal.kind === 'bed') return 'Va a dormire';
      if (s.goal.kind === 'sleepspot') return 'Cerca un posto per dormire';
      return 'Passeggia';
    }
    default: return s.role === 'guardia' ? 'In guardia' : s.patientOf ? 'In cura' : 'Riposa';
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
  const need = needAction(g, s);
  const sleepy = wantsSleep(g, s);
  if (need && (need.ratio >= 1.3 || !sleepy) && goNeed(g, s, need.kind)) return;
  if (!sleepy || need) { /* continua */ }
  if (s.patientOf && !s.discharge) { const inf = g.buildings.get(s.patientOf); if (inf && inf.state === 'built') { if (goTo(g, s, inf, 'patient')) return; } else s.patientOf = 0; }
  if (!s.patientOf && needsCare(s) && !sleepy) { const inf = findInfirmary(g, s); if (inf && goTo(g, s, inf, 'patient')) return; }
  if (sleepy && s.bladder >= 40 && !(s.cool.toilet > g.clock.t) && goNeed(g, s, 'toilet')) return;
  if (sleepy) return goSleep(g, s);
  if (s.role === 'guardia') {
    if (onShift(g, s) || g.enemies.length) {
      const post = guardPost(g, s) || g.nearestBuilding('gate_wood', s.x, s.y) || g.nearestBuilding('gate_metal', s.x, s.y);
      if (post && Math.hypot(post.x + 0.5 - s.x, post.y + 0.5 - s.y) > 2.4 && goTo(g, s, post, 'post')) return;
      s.timer = g.rng.float(2, 4); return;
    }
  }
  const c = claimTask(g, s);
  if (c) { setPath(s, c.path, { kind: 'task', tid: c.task.id }); if (!c.path.length) arrive(g, s); return; }
  for (const b of g.buildings.values()) if (b.staff && b.staff.includes(s.id) && onShift(g, s)) { s.timer = 0.6; return; }   // il personale resta al posto di lavoro
  if (!chooseWander(g, s)) s.timer = g.rng.float(1.5, 3);
  else s.timer = 0;
}

function goTo(g, s, b, kind) {
  stopTask(g, s);
  const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' });
  if (!path) return false;
  setPath(s, path, { kind, bid: b.id }); if (!path.length) arrive(g, s); return true;
}
function threatNear(g, s, r) { for (const e of g.enemies) if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 < r * r) return true; return false; }
function startFlee(g, s) {
  let best = null, bd = 1e9;
  for (const b of g.buildings.values()) { if (b.state !== 'built' || b.def.flat || b.def.walk || !(b.def.shelter > 0)) continue; const d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y); if (d < bd) { bd = d; best = b; } }
  if (!best) return false;
  releaseUse(g, s); return goTo(g, s, best, 'flee');
}

function arrive(g, s) {
  const goal = s.goal; s.path = []; s.pi = 0;
  if (!goal) { s.state = 'idle'; return; }
  if (goal.kind === 'task') {
    const t = g.tasks.get(s.task);
    if (!t) { s.state = 'idle'; s.timer = 0; return; }
    s.state = 'work'; s.workT = 0;
    const dx = t.x + t.w / 2 - s.x; if (Math.abs(dx) > 0.1) s.facing = dx > 0 ? 1 : -1;
  } else if (goal.kind === 'flee') {
    s.inside = goal.bid; s.state = 'hide'; s.goal = null; return;
  } else if (goal.kind === 'patient') {
    const b = g.buildings.get(goal.bid); if (!b) { s.state = 'idle'; return; }
    s.patientOf = b.id; s.discharge = false; fallAsleep(g, s, b.id); return;
  } else if (goal.kind === 'post') {
    s.state = 'idle'; s.timer = g.rng.float(2, 4); s.goal = null; return;
  } else if (goal.kind === 'need') {
    if (!s.use) { s.state = 'idle'; s.timer = 0; return; }
    s.state = 'use'; s.use.t = 0; s.goal = null; return;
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
    else if (goal && (goal.kind === 'flee' || goal.kind === 'patient' || goal.kind === 'post')) { const b = g.buildings.get(goal.bid); if (b) tgt = { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' }; }
    else if (goal && goal.kind === 'need') { const b = g.buildings.get(goal.bid); if (b) tgt = { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' }; }
    else if (goal && goal.kind === 'bed') { const b = g.buildings.get(goal.bid); if (b) tgt = b.def.walk ? { x: b.x, y: b.y, mode: 'tile' } : { x: b.x, y: b.y, w: b.w, h: b.h, mode: 'adj' }; }
    const np = tgt && findPath(g.world, Math.floor(s.x), Math.floor(s.y), tgt);
    if (np) { s.path = np; s.pi = 0; } else { stopTask(g, s); releaseUse(g, s); s.state = 'idle'; s.path = []; s.timer = 0.5; }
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
  if (s.away) return;
  if (s.shootT > 0) s.shootT -= dt;
  const k = dt / HOUR, sleeping = s.state === 'sleep', working = s.state === 'work';
  // --- bisogni ---
  let fatRate;
  if (sleeping) { const q = s.sleepQ || 0; fatRate = -(6 + 9 * q); }
  else if (working) fatRate = 8 * s.fatMul * (g.gov ? g.gov.fatMul() : 1);
  else if (s.state === 'walk') fatRate = 4 * s.fatMul;
  else fatRate = 2.5 * s.fatMul;
  s.fatigue = Math.max(0, Math.min(100, s.fatigue + fatRate * k));
  const m = sleeping ? 0.5 : 1;
  s.hunger = Math.min(100, s.hunger + (2 + (working ? 0.6 : 0)) * m * k);
  s.thirst = Math.min(100, s.thirst + (2.6 + (working ? 0.9 : 0)) * m * k);
  s.bladder = Math.min(100, s.bladder + 9 * m * k);
  s.hygiene = Math.max(0, s.hygiene - (working ? 1.9 : 1.2) * k);
  if (s.bladder >= 100 && !sleeping) { // incidente: nessun bagno raggiunto
    s.bladder = 35; s.hygiene = Math.max(0, s.hygiene - 25); s.comfort -= 8; g.filth += 1;
    g.warnOnce('toilet', `${s.first} non ha trovato un bagno: servono latrine!`);
  }
  // malattia
  if (!s.sick) { const p = (s.hygiene < 20 ? 0.1 : 0) + (g.filth > 3 ? 0.03 : 0); if (p && g.rng.chance(p * k)) { s.sick = true; s.sickT = 0; s.illness = 'malattia'; g.log(`${s.first} ${s.last} si è ammalato (scarsa igiene).`, 'warn'); } }
  else { s.sickT += s.hygiene > 40 ? dt : dt * 0.4; if (s.sickT >= HOUR * (s.illness === 'influenza' ? 40 : 10)) { s.sick = false; s.illness = null; g.log(`${s.first} ${s.last} è guarito.`, 'ok'); } }
  // salute (la causa di morte è il fattore più pesante)
  let drain = 0, cause = '', top = 0;
  const hit = (d, why) => { drain += d; if (d > top) { top = d; cause = why; } };
  if (s.thirst >= 100) hit(6, 'di sete');
  if (s.hunger >= 100) hit(2, 'di fame');
  if (s.sick) hit(1.2, 'per malattia');
  if (s.wound > 0) {
    hit((s.wound / 100) * 3 * (s.bandaged ? 0.2 : 1), 'per le ferite');
    s.wound = Math.max(0, s.wound - (s.bandaged ? 6 : 1.2) * (sleeping ? 1.5 : 1) * (s.patientOf ? 2 : 1) * k);
    if (s.wound === 0) s.bandaged = false;
    if (!s.bandaged && s.wound > 15 && !s.infected && g.rng.chance(0.06 * (s.hygiene < 40 ? 2 : 1) * k)) { s.infected = true; g.log(`La ferita di ${s.first} ${s.last} si è infettata!`, 'warn'); }
  }
  if (s.infected) hit(2.5, 'per un\'infezione');
  if (drain) { s.health -= drain * k; if (s.health <= 0) { s.dead = cause; return; } }
  else if (s.health < 100 && s.hunger < 70 && s.thirst < 70) s.health = Math.min(100, s.health + (sleeping ? 2.5 : 0.8) * k);
  // umore
  s.comfort *= 1 - Math.min(1, dt * 0.004);
  let target = 60 + s.comfort + (s.fatigue > 75 ? -14 : s.fatigue < 35 ? 6 : 0);
  if (g.gov) target += g.gov.moodDelta(s);
  if (s.wound > 30) target -= 8;
  if (s.hunger > 60) target -= 12; if (s.thirst > 60) target -= 15; if (s.hygiene < 30) target -= 8; if (s.sick) target -= 10;
  for (const t of s.traits) if (TRAITS_MOOD[t]) target += TRAITS_MOOD[t];
  if (g.weather.precip > 0.4 && !s.inside) target -= 5;
  s.mood += (target - s.mood) * Math.min(1, dt * 0.03);
  s.mood = Math.max(0, Math.min(100, s.mood));

  // minacce: i civili fuggono al riparo, le guardie combattono
  if (g.enemies.length) {
    if (s.role === 'guardia') { if (s.state === 'sleep' && g.alarm && s.fatigue < 92) { s.patientOf = 0; wakeUp(g, s); } if (guardTick(g, s, dt)) return; }
    else if (!s.inside && s.state !== 'sleep' && s.state !== 'hide') { s.thT = (s.thT || 0) - dt; if (s.thT <= 0) { s.thT = 0.5; if (threatNear(g, s, 6)) { if (s.task) releaseWorker(g, s); startFlee(g, s); } } }
  } else if (s.state === 'fight') { s.state = 'idle'; s.timer = 0; }
  switch (s.state) {
    case 'fight': s.state = 'idle'; s.timer = 0; break;
    case 'hide': {
      s.thT = (s.thT || 0) - dt;
      if (s.thT <= 0) { s.thT = 0.5; if (!threatNear(g, s, 13)) { const b = g.buildings.get(s.inside); const p = b ? nearestFree(g, b.x, b.y, 10) : null; if (p) { s.x = p.x + 0.5; s.y = p.y + 0.5; } s.inside = null; s.state = 'idle'; s.timer = 0.5; } }
      break;
    }
    case 'idle':
      s.timer -= dt; if (s.timer <= 0) decide(g, s);
      break;
    case 'walk': {
      // un compito sparito durante il cammino
      if (s.goal && s.goal.kind === 'task' && !g.tasks.has(s.task)) { s.task = null; s.state = 'idle'; s.path = []; s.timer = 0; break; }
      if (s.goal && s.goal.kind === 'wander' && (wantsSleep(g, s) || needAction(g, s))) { s.state = 'idle'; s.path = []; s.timer = 0; break; }
      move(g, s, dt); break;
    }
    case 'work': {
      const t = g.tasks.get(s.task);
      if (!t) { s.state = 'idle'; s.task = null; s.timer = 0; break; }
      if (wantsSleep(g, s) || needAction(g, s, 1.18)) { releaseWorker(g, s); s.state = 'idle'; s.timer = 0; break; }
      s.workT = (s.workT || 0) + dt;
      applyWork(g, s, t, dt);
      break;
    }
    case 'use': {
      const u = s.use; if (!u) { s.state = 'idle'; s.timer = 0; break; }
      if (u.bid && !g.buildings.has(u.bid)) { releaseUse(g, s); s.state = 'idle'; s.timer = 0; break; }
      u.t += dt; if (u.t >= DUR[u.kind]) finishUse(g, s);
      break;
    }
    case 'sleep':
      if (s.thirst >= 90 || s.hunger >= 90 || s.bladder >= 96) { wakeUp(g, s); break; }
      if (s.patientOf) { if (s.discharge) { wakeUp(g, s); s.patientOf = 0; s.discharge = false; } }
      else if (!nightFor(g, s) && s.fatigue <= 15) wakeUp(g, s);
      break;
  }
}
const TRAITS_MOOD = Object.fromEntries(Object.entries(TRAITS).filter(([, v]) => v.mood).map(([k, v]) => [k, v.mood]));
