import { BUILDINGS, OBJ, OBSTACLES, lvStats, sizeOf } from '../data/buildings.js';
import { T } from './world.js';
import { addTask, cancelTasksFor, hasTaskFor } from './tasks.js';
import { initField } from './farming.js';
import { initPen } from './livestock.js';

function defineDef(b) { Object.defineProperty(b, 'def', { value: BUILDINGS[b.type], enumerable: false, writable: true }); return b; }
export const attachDef = defineDef;
export const maxHpOf = (b) => lvStats(b.def, b.level).hp;
export const bedsOf = (b) => lvStats(b.def, b.level).beds || 0;

export function checkPlace(g, type, x, y, rot = 0) {
  const def = BUILDINGS[type]; const { w, h } = sizeOf(def, rot); const world = g.world;
  const bushes = [];
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    if (!world.inb(xx, yy)) return { ok: false, reason: 'Fuori dalla mappa', w, h };
    const i = world.idx(xx, yy);
    if (!world.explored[i]) return { ok: false, reason: 'Area inesplorata', w, h };
    if (!world.owned[i]) return { ok: false, reason: 'Fuori dal tuo territorio', w, h };
    if (world.terrain[i] === T.WATER) return { ok: false, reason: 'Non si può costruire sull\'acqua', w, h };
    const o = world.obj[i];
    if (o) { if (OBSTACLES[o].block) return { ok: false, reason: `${OBSTACLES[o].name}: dissoda prima`, w, h }; bushes.push(i); }
    if (world.bid[i]) return { ok: false, reason: 'Area occupata', w, h };
  }
  return { ok: true, w, h, bushes };
}

function setTiles(g, b, val) {
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
    g.world.bid[g.world.idx(xx, yy)] = val ? b.id : 0;
    g.world.refresh(xx, yy, g.buildings);
  }
}

// sposta fuori i superstiti rimasti sopra una tile diventata bloccata
function ejectFrom(g, b) {
  for (const s of g.survivors) {
    if (s.inside) continue;
    const tx = Math.floor(s.x), ty = Math.floor(s.y);
    if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h && g.world.pcost[g.world.idx(tx, ty)] === 0) {
      const p = nearestFree(g, tx, ty); if (p) { s.x = p.x + 0.5; s.y = p.y + 0.5; }
      s.path = []; s.pi = 0; if (s.state === 'walk') s.state = 'idle';
    }
  }
}
export function nearestFree(g, cx, cy, maxR = 8) {
  for (let r = 1; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy; if (g.world.passable(x, y)) return { x, y };
    }
  return null;
}

export function placeBuilding(g, type, x, y, rot = 0, opts = {}) {
  const def = BUILDINGS[type]; if (!def) return null;
  const chk = checkPlace(g, type, x, y, rot); if (!chk.ok) return null;
  if (!opts.free && !g.stock.has(def.cost)) return null;
  if (!opts.free) g.stock.spend(def.cost);
  const b = defineDef({
    id: g.nextId++, type, x, y, rot, w: chk.w, h: chk.h, level: opts.level || 0, hp: 0, state: 'site', progress: 0,
    paid: opts.free ? (opts.paid || {}) : { ...def.cost }, users: [], staff: [], demolish: false, upgrading: false, repairing: false, beds: [], keepHp: opts.hp ?? null, moved: !!opts.moved,
  });
  for (const i of chk.bushes) { g.world.obj[i] = 0; }
  g.buildings.set(b.id, b);
  setTiles(g, b, true);
  ejectFrom(g, b);
  if (opts.built) completeBuilding(g, b, opts);
  else addTask(g, { type: 'build', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: def.time * (opts.moved ? 0.5 : 1), prio: 3, skill: def.skill });
  g.dirtyScore = true;
  return b;
}

export function completeBuilding(g, b, opts = {}) {
  b.state = 'built'; b.progress = 1; b.level = Math.min(b.level, b.def.lv.length - 1);
  b.hp = b.keepHp ?? opts.hp ?? maxHpOf(b); b.keepHp = null;
  b.beds = new Array(bedsOf(b)).fill(0);
  if (b.def.field && !b.field) initField(g, b);
  if (b.def.pen && !b.pen) initPen(b);
  if (b.def.trap) b.uses = b.def.trap.uses;
  if (b.def.recipes && !b.recipe) b.recipe = Object.keys(b.def.recipes)[0];
  g.efield = null;
  setTiles(g, b, true);
  g.stock.recalcCaps(g.buildings);
  g.assignBeds();
  g.dirtyScore = true;
  if (!opts.silent) { g.log(`${b.def.name}: costruzione completata.`, 'ok'); g.bus.emit('built', b); }
}

export function removeBuilding(g, b) {
  for (const s of g.survivors) {
    if (s.inside === b.id) { const p = nearestFree(g, b.x, b.y, 10) || { x: b.x, y: b.y }; s.x = p.x + 0.5; s.y = p.y + 0.5; s.inside = null; if (s.state === 'sleep') s.state = 'idle'; }
    if (s.bed && s.bed.b === b.id) s.bed = null;
    if (s.patientOf === b.id) { s.patientOf = 0; s.discharge = false; }
    if (s.post === b.id) s.post = 0;
    if (s.use && s.use.bid === b.id) { s.use = null; if (s.state === 'use') { s.state = 'idle'; s.timer = 0; } }
    if (s.goal && s.goal.kind === 'need' && s.goal.bid === b.id) { s.goal = null; if (s.state === 'walk') { s.state = 'idle'; s.path = []; s.timer = 0; } }
  }
  cancelTasksFor(g, b.id);
  g.buildings.delete(b.id);
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) { g.world.bid[g.world.idx(xx, yy)] = 0; g.world.refresh(xx, yy, g.buildings); }
  g.stock.recalcCaps(g.buildings);
  g.assignBeds();
  g.dirtyScore = true;
}

export function refundOf(b) {
  const r = {}; const src = b.state === 'site' ? b.paid : b.def.cost; const k = b.state === 'site' ? (1 - 0.5 * b.progress) : 0.5;
  for (const res in src) { const n = Math.floor(src[res] * k); if (n > 0) r[res] = n; }
  return r;
}

export function designateDemolish(g, id) {
  const b = g.buildings.get(id); if (!b) return false;
  if (b.state === 'site') { g.stock.refund(refundOf(b)); removeBuilding(g, b); return true; }
  const t = hasTaskFor(g, id, 'demolish');
  if (t) { cancelTasksFor(g, id, 'demolish'); b.demolish = false; return true; }
  b.demolish = true;
  addTask(g, { type: 'demolish', bid: id, x: b.x, y: b.y, w: b.w, h: b.h, total: Math.max(2, b.def.time * 0.4), prio: 2, skill: b.def.skill });
  return true;
}

export function repairCost(b) {
  const missing = Math.max(0, (maxHpOf(b) - b.hp) / maxHpOf(b));
  const c = {};
  for (const r in b.def.cost) { const n = Math.ceil(b.def.cost[r] * 0.4 * missing); if (n > 0) c[r] = n; }
  if (!Object.keys(c).length && missing > 0) c[Object.keys(b.def.cost)[0]] = 1;
  return c;
}
export function designateRepair(g, id) {
  const b = g.buildings.get(id);
  if (!b || b.state !== 'built' || b.hp >= maxHpOf(b) - 0.01 || b.repairing || b.demolish) return { ok: false, reason: 'Nessuna riparazione necessaria' };
  const cost = repairCost(b);
  if (!g.stock.has(cost)) return { ok: false, reason: 'Materiali insufficienti', cost };
  g.stock.spend(cost);
  const missing = (maxHpOf(b) - b.hp) / maxHpOf(b);
  b.repairing = true;
  addTask(g, { type: 'repair', bid: id, x: b.x, y: b.y, w: b.w, h: b.h, total: Math.max(1.5, b.def.time * 0.6 * missing), prio: 3, skill: b.def.skill, paid: cost });
  return { ok: true, cost };
}
export function upgradeInfo(b) {
  if (b.state !== 'built') return null;
  const next = b.def.lv[b.level + 1]; return next ? next.up : null;
}
export function designateUpgrade(g, id) {
  const b = g.buildings.get(id); const up = b && upgradeInfo(b);
  if (!up || b.upgrading || b.repairing || b.demolish) return { ok: false, reason: 'Non migliorabile' };
  if (!g.stock.has(up.cost)) return { ok: false, reason: 'Materiali insufficienti', cost: up.cost };
  g.stock.spend(up.cost); b.upgrading = true;
  addTask(g, { type: 'upgrade', bid: id, x: b.x, y: b.y, w: b.w, h: b.h, total: up.time, prio: 3, skill: b.def.skill, paid: up.cost });
  return { ok: true };
}

export function checkMove(g, id, x, y, rot) {
  const b = g.buildings.get(id); if (!b) return { ok: false, reason: 'Edificio inesistente' };
  setTiles(g, b, false);
  const r = checkPlace(g, b.type, x, y, rot);
  setTiles(g, b, true);
  return r;
}
export function moveBuilding(g, id, x, y, rot) {
  const b = g.buildings.get(id); if (!b || b.state !== 'built') return null;
  const chk = checkMove(g, id, x, y, rot); if (!chk.ok) return null;
  const hp = b.hp, level = b.level, paid = {};
  for (const r in b.def.cost) paid[r] = Math.floor(b.def.cost[r] * 0.5);
  removeBuilding(g, b);
  const nb = placeBuilding(g, b.type, x, y, rot, { free: true, moved: true, hp, level, paid });
  if (nb) g.log(`${nb.def.name}: trasferimento in corso.`, 'info');
  return nb;
}

// ---- Dissodamento ostacoli ----
export function designateClear(g, x, y) {
  const w = g.world; if (!w.inb(x, y) || !w.owned[w.idx(x, y)] || !w.explored[w.idx(x, y)]) return false;
  const o = w.obj[w.idx(x, y)]; if (!o) return false;
  const ex = hasTaskAt(g, x, y);
  if (ex) { cancelTasksFor(g, null, 'clear', ex); return true; }
  const od = OBSTACLES[o];
  addTask(g, { type: 'clear', x, y, w: 1, h: 1, total: od.time, prio: 2, skill: od.skill, obj: o });
  return true;
}
export function hasTaskAt(g, x, y) {
  for (const t of g.tasks.values()) if (t.type === 'clear' && t.x === x && t.y === y) return t.id;
  return 0;
}

export function computeScore(g) {
  let s = g.survivors.length * 8;
  for (const b of g.buildings.values()) if (b.state === 'built') s += b.def.value * (1 + 0.5 * b.level);
  return s;
}
export { OBJ };
