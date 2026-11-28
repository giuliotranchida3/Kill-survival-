import { OBSTACLES, lvStats } from '../data/buildings.js';
import { findPath } from './pathfinding.js';
import { completeBuilding, removeBuilding, maxHpOf, refundOf } from './construction.js';
import { finishFarmTask } from './farming.js';
import { CROPS } from '../data/crops.js';
import { catOf, onShift, trainingMult, checkProfession } from './jobs.js';
import { finishProduce, staffOf } from './production.js';
import { finishTreat } from './medical.js';
import { finishTend } from './livestock.js';

export function addTask(g, t) {
  t.id = g.nextTaskId++; t.workers = []; t.blockedUntil = 0; t.remaining = t.total;
  t.maxW = t.maxW || Math.min(3, Math.max(1, Math.round((t.w * t.h) / 3)));
  g.tasks.set(t.id, t);
  return t;
}
export function hasTaskFor(g, bid, type) {
  for (const t of g.tasks.values()) if (t.bid === bid && (!type || t.type === type)) return t.id;
  return 0;
}
function dropTask(g, t) {
  for (const sid of t.workers) { const s = g.survivorById(sid); if (s && s.task === t.id) { s.task = null; if (s.state === 'work' || (s.state === 'walk' && s.goal && s.goal.kind === 'task')) { s.state = 'idle'; s.path = []; s.timer = 0; } } }
  g.tasks.delete(t.id);
}
export function cancelTasksFor(g, bid, type, taskId) {
  for (const t of [...g.tasks.values()]) {
    if (taskId && t.id !== taskId) continue;
    if (bid != null && t.bid !== bid) continue;
    if (type && t.type !== type) continue;
    const b = t.bid ? g.buildings.get(t.bid) : null;
    if (b) { if (t.type === 'repair') b.repairing = false; if (t.type === 'upgrade') b.upgrading = false; if (t.type === 'demolish') b.demolish = false; }
    dropTask(g, t);
  }
}
export function releaseWorker(g, s) {
  const t = g.tasks.get(s.task);
  if (t) t.workers = t.workers.filter((id) => id !== s.id);
  s.task = null;
}

export function taskLabel(g, t) {
  const b = t.bid ? g.buildings.get(t.bid) : null;
  switch (t.type) {
    case 'build': return `Costruisce: ${b ? b.def.name : '?'}`;
    case 'demolish': return `Demolisce: ${b ? b.def.name : '?'}`;
    case 'repair': return `Ripara: ${b ? b.def.name : '?'}`;
    case 'upgrade': return `Migliora: ${b ? b.def.name : '?'}`;
    case 'clear': return `Dissoda: ${OBSTACLES[t.obj] ? OBSTACLES[t.obj].name : 'area'}`;
    case 'prepare': return 'Ara il campo';
    case 'sow': return `Semina: ${b && b.field && CROPS[b.field.crop] ? CROPS[b.field.crop].name.toLowerCase() : 'campo'}`;
    case 'water': return 'Irriga il campo';
    case 'harvest': return 'Raccoglie il campo';
    case 'produce': return b && b.type === 'well' ? 'Attinge acqua' : t.recipe ? `Produce: ${b.def.recipes[t.recipe].name.toLowerCase()}` : `Lavora: ${b ? b.def.name : '?'}`;
    case 'treat': return 'Cura un paziente';
    case 'tend': return 'Accudisce gli animali';
    case 'extinguish': return 'Spegne l\'incendio';
  }
  return 'Lavora';
}
export function taskTool(t, g) {
  if (t.type === 'clear') return OBSTACLES[t.obj] ? OBSTACLES[t.obj].tool : 'hand';
  if (t.type === 'demolish') return 'pick';
  if (t.type === 'prepare') return 'shovel';
  if (t.type === 'extinguish') return 'bucket';
  if (t.type === 'treat') return 'hand';
  if (t.type === 'sow' || t.type === 'water' || t.type === 'harvest' || t.type === 'produce') return 'hand';
  return 'hammer';
}

// Assegna al superstite il compito migliore raggiungibile
export function claimTask(g, s) {
  if (!g.tasks.size || s.role === 'guardia' || !onShift(g, s) || (g.strike && g.strike[s.faction] > g.clock.t)) return null;
  const now = g.clock.t, cand = [];
  for (const t of g.tasks.values()) {
    if (t.workers.length >= t.maxW || t.blockedUntil > now) continue;
    const pr = s.prio[catOf(t)]; if (!pr) continue;
    const b = t.bid ? g.buildings.get(t.bid) : null;
    const staff = b && b.staff && b.staff.includes(s.id);
    if (t.staffOnly && !staff) continue;
    if (t.needSkill && !staff && (s.skills[t.needSkill] || 0) < 2) continue;
    const d = Math.abs(t.x + t.w / 2 - s.x) + Math.abs(t.y + t.h / 2 - s.y);
    cand.push([pr * 10000 + (staff ? 6000 : 0) + t.prio * 1000 - d, t]);
  }
  cand.sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < Math.min(4, cand.length); i++) {
    const t = cand[i][1];
    const path = findPath(g.world, Math.floor(s.x), Math.floor(s.y), { x: t.x, y: t.y, w: t.w, h: t.h, mode: 'adj' });
    if (path) { t.workers.push(s.id); s.task = t.id; return { task: t, path }; }
    t.blockedUntil = now + 8;
  }
  return null;
}

export function skillOf(s, key) { return s.skills[key] || 0; }

// Moltiplicatore totale di velocità di lavoro
export function workRate(g, s, t) {
  const k = skillOf(s, t.skill), c = skillOf(s, 'costruzione');
  let m = 1 + 0.10 * k + (t.skill === 'costruzione' ? 0 : 0.08 * c);
  m *= s.workMul; if (s.sick) m *= 0.6;
  if (s.fatigue > 80) m *= 0.7; else if (s.fatigue > 60) m *= 0.9;
  if (s.mood < 30) m *= 0.8; else if (s.mood > 75) m *= 1.05;
  m *= g.weather.workMul();
  if (t.type === 'produce') { const b = g.buildings.get(t.bid); if (b && b.def.produce && b.def.produce.power) m *= 0.4 + 0.6 * g.power.ratio; }
  if (g.gov) m *= g.gov.workMul(s);
  return m;
}

export function applyWork(g, s, t, dt) {
  const rate = workRate(g, s, t);
  t.remaining -= dt * rate;
  const sk = t.skill; s.skills[sk] = Math.min(10, (s.skills[sk] || 0) + dt * 0.004 * trainingMult(g, s, sk) * (1 - (s.skills[sk] || 0) / 11));
  if (s.training) checkProfession(g, s, sk);
  if (sk !== 'costruzione') s.skills.costruzione = Math.min(10, (s.skills.costruzione || 0) + dt * 0.0012);
  s.exp = (s.exp || 0) + dt;
  const b = t.bid ? g.buildings.get(t.bid) : null;
  if (t.type === 'build' && b) b.progress = Math.min(1, 1 - t.remaining / t.total);
  if (t.remaining <= 0) finishTask(g, t, s);
}

export function finishTask(g, t, s) {
  const b = t.bid ? g.buildings.get(t.bid) : null;
  switch (t.type) {
    case 'build': if (b) completeBuilding(g, b); break;
    case 'demolish': if (b) { const r = refundOf(b); for (const k in r) g.stock.add(k, r[k]); g.log(`${b.def.name}: demolizione completata.`, 'info'); removeBuilding(g, b); g.bus.emit('removed', b); } break;
    case 'repair': if (b) { b.hp = maxHpOf(b); b.repairing = false; b.broken = false; g.log(`${b.def.name}: riparazione completata.`, 'ok'); } break;
    case 'upgrade': if (b) { b.level++; b.hp = maxHpOf(b); b.upgrading = false; b.beds = b.beds.concat(new Array(Math.max(0, (lvStats(b.def, b.level).beds || 0) - b.beds.length)).fill(0)); g.stock.recalcCaps(g.buildings); g.assignBeds(); g.dirtyScore = true; g.log(`${b.def.name}: migliorato al livello ${b.level + 1}.`, 'ok'); } break;
    case 'prepare': case 'sow': case 'water': case 'harvest': if (b && b.field) finishFarmTask(g, t, b, s); break;
    case 'produce': if (b && b.def.produce) finishProduce(g, t, b, s); break;
    case 'treat': finishTreat(g, t, s); break;
    case 'tend': if (b) finishTend(g, t, b); break;
    case 'extinguish': if (b) { b.fire = 0; g.log(`Incendio spento: ${b.def.name}.`, 'ok'); } break;
    case 'clear': {
      const i = g.world.idx(t.x, t.y); const o = g.world.obj[i]; const od = OBSTACLES[o];
      if (od) {
        const got = []; let lost = false;
        for (const r in od.yield) { const n = g.rng.int(od.yield[r][0], od.yield[r][1]); if (!n) continue; const a = g.stock.add(r, n); if (a < n) lost = true; if (a) got.push(`+${a} ${r}`); }
        g.world.obj[i] = 0; g.world.refresh(t.x, t.y, g.buildings);
        if (lost) g.log('Magazzino pieno: parte delle risorse è andata persa. Costruisci un deposito!', 'warn');
        g.bus.emit('cleared', { x: t.x, y: t.y, obj: o, got });
      }
      break;
    }
  }
  for (const sid of t.workers) { const w = g.survivorById(sid); if (w) { w.task = null; if (w.state === 'work') { w.state = 'idle'; w.timer = 0; } } }
  g.tasks.delete(t.id);
}
