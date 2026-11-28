import { CFG } from '../data/config.js';
import { OBSTACLES, lvStats } from '../data/buildings.js';
import { T } from './world.js';
import { removeBuilding } from './construction.js';
import { woundSurvivor } from './medical.js';

export const ENEMY = {
  zombie: { name: 'Zombie', hp: 40, dmg: 9, speed: 0.6, range: 1.15, cd: 1.2, sight: 7 },
  mutant: { name: 'Mutante', hp: 170, dmg: 24, speed: 0.9, range: 1.4, cd: 1.4, sight: 10 },
  raider: { name: 'Malvivente', hp: 55, dmg: 8, speed: 1.1, range: 5, cd: 1.6, sight: 9, ranged: true },
};
const HOUR = CFG.HOUR_S;

export function spawnEnemy(g, kind, x, y) {
  if (g.enemies.length >= 70 || g.noThreats) return null;
  const d = ENEMY[kind], e = { id: g.nextId++, kind, x, y, hp: d.hp, maxHp: d.hp, cd: g.rng.float(0, 1), dir: 1, anim: g.rng.float(0, 6), wander: null, aggro: false };
  g.enemies.push(e); return e;
}

// 0 libero, -1 bloccato (terreno/ostacolo), >0 id di un edificio che fa da barriera
export function barrierAt(g, x, y) {
  const w = g.world; if (!w.inb(x, y)) return -1;
  const i = w.idx(x, y);
  if (w.terrain[i] === T.WATER) return -1;
  const o = w.obj[i]; if (o && OBSTACLES[o].block) return -1;
  const id = w.bid[i];
  if (id) { const b = g.buildings.get(id); if (b && !b.def.flat && b.def.kind !== 'road' && b.def.kind !== 'trap') return id; }
  return 0;
}

// campo di distanza dalle strutture: i nemici scendono il gradiente e attaccano la prima barriera
export function computeField(g) {
  const w = g.world, W = w.w, H = w.h, n = W * H;
  const dist = new Int16Array(n).fill(-1); const q = new Int32Array(n); let h = 0, t = 0;
  for (const b of g.buildings.values()) {
    if (b.def.flat || b.def.kind === 'road' || b.def.kind === 'trap') continue;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = x + y * W; if (dist[i] < 0) { dist[i] = 0; q[t++] = i; } }
  }
  while (h < t) {
    const c = q[h++], cx = c % W, cy = (c / W) | 0, d = dist[c];
    for (let k = 0; k < 4; k++) {
      const nx = cx + (k === 0) - (k === 1), ny = cy + (k === 2) - (k === 3);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const i = nx + ny * W; if (dist[i] >= 0 || barrierAt(g, nx, ny) !== 0) continue;
      dist[i] = d + 1; q[t++] = i;
    }
  }
  g.efield = dist; g.efieldT = g.clock.t;
}

export function damageBuilding(g, b, dmg) {
  b.hp -= dmg;
  if (b.hp <= 0) {
    if (b.def.kind === 'fence' || b.def.kind === 'gate') g.warnOnce('breach', `${b.def.name} sfondata! Il perimetro è aperto.`);
    else g.log(`${b.def.name} è stato distrutto!`, 'warn');
    removeBuilding(g, b); g.bus.emit('removed', b); g.efield = null;
  }
}
export function hurtSurvivor(g, s, dmg, cause) {
  s.health -= dmg; woundSurvivor(s, dmg * 0.8);
  if (s.health <= 0 && !s.dead) s.dead = cause || 'ucciso da un nemico';
}

function stepToward(g, e, tx, ty, sp, dt, enemy = true) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy); if (d < 0.05) return;
  const st = Math.min(d, sp * dt), ux = dx / d, uy = dy / d;
  const free = (x, y) => (enemy ? barrierAt(g, Math.floor(x), Math.floor(y)) === 0 : g.world.passable(Math.floor(x), Math.floor(y)));
  let nx = e.x + ux * st, ny = e.y + uy * st;
  if (free(nx, ny)) { e.x = nx; e.y = ny; }
  else if (free(e.x + ux * st, e.y)) e.x += ux * st;
  else if (free(e.x, e.y + uy * st)) e.y += uy * st;
  if (Math.abs(dx) > 0.05) e.dir = dx > 0 ? 1 : -1;
}

function nearestSurvivor(g, e, r) {
  let best = null, bd = r * r;
  for (const s of g.survivors) { if (s.inside || s.away) continue; const d = (s.x - e.x) ** 2 + (s.y - e.y) ** 2; if (d < bd) { bd = d; best = s; } }
  return best;
}

export function updateEnemies(g, dt) {
  if (!g.enemies.length) { g.alarm = 0; return; }
  if (!g.efield || g.clock.t - g.efieldT > 4) computeField(g);
  const W = g.world.w, night = g.clock.isNight(), dmgMul = g.diffMul || 1;
  let nearest = 1e9; const c = g.world.center;
  for (const e of g.enemies) {
    const d = ENEMY[e.kind]; e.cd -= dt; e.anim += dt;
    const tgtS = nearestSurvivor(g, e, d.sight);
    let acted = false;
    if (tgtS) {
      const dist = Math.hypot(tgtS.x - e.x, tgtS.y - e.y);
      if (dist <= d.range) { if (e.cd <= 0) { e.cd = d.cd; hurtSurvivor(g, tgtS, d.dmg * dmgMul, `ucciso da ${d.name.toLowerCase()}`); } acted = true; if (tgtS.x !== e.x) e.dir = tgtS.x > e.x ? 1 : -1; }
      else if (!d.ranged || dist > d.range * 0.8) { stepToward(g, e, tgtS.x, tgtS.y, d.speed, dt); e.aggro = true; acted = true; }
      else acted = true;
    }
    if (!acted) {
      const tx = Math.floor(e.x), ty = Math.floor(e.y), i = tx + ty * W;
      // barriera adiacente (o a tiro per i ranged) -> attacco
      let target = null, bestHp = 1e9;
      const R = d.ranged ? Math.floor(d.range) : 1;
      for (let dy = -R; dy <= R && !target; dy++) for (let dx = -R; dx <= R; dx++) {
        if (!d.ranged && Math.abs(dx) + Math.abs(dy) !== 1) continue;
        const id = barrierAt(g, tx + dx, ty + dy); if (id > 0) { const b = g.buildings.get(id); if (b && b.hp < bestHp) { bestHp = b.hp; target = b; } }
      }
      if (target) { if (e.cd <= 0) { e.cd = d.cd; damageBuilding(g, target, d.dmg * dmgMul * (e.kind === 'mutant' ? 1.5 : 1)); } e.dir = target.x > e.x ? 1 : -1; }
      else if (night || e.aggro || e.kind !== 'zombie') {
        if (!g.efield) computeField(g);
        const cur = g.efield[i]; let best = null, bv = cur < 0 ? 1e9 : cur;
        for (let k = 0; k < 8; k++) {
          const nx = tx + [1, -1, 0, 0, 1, 1, -1, -1][k], ny = ty + [0, 0, 1, -1, 1, -1, 1, -1][k];
          if (nx < 0 || ny < 0 || nx >= W || ny >= g.world.h) continue;
          const v = g.efield[nx + ny * W]; if (v >= 0 && v < bv && barrierAt(g, nx, ny) === 0) { bv = v; best = [nx, ny]; }
        }
        if (best) stepToward(g, e, best[0] + 0.5, best[1] + 0.5, d.speed, dt); else wander(g, e, d, dt);
      } else wander(g, e, d, dt);
    }
    // trappole
    const tb = g.world.bid[Math.floor(e.x) + Math.floor(e.y) * W];
    if (tb) { const b = g.buildings.get(tb); if (b && b.type === 'trap' && b.state === 'built' && b.uses > 0 && !e.trapT) { e.hp -= b.def.trap.dmg; b.uses--; e.trapT = 2; g.log('Una trappola è scattata.', 'info'); if (b.uses <= 0) { removeBuilding(g, b); g.efield = null; } } }
    if (e.trapT) e.trapT -= dt;
    nearest = Math.min(nearest, Math.hypot(e.x - c.x, e.y - c.y));
  }
  reap(g);
  const r = g.terr, m = 7;
  g.alarm = g.enemies.filter((e) => e.x > r.x0 - m && e.x < r.x1 + m && e.y > r.y0 - m && e.y < r.y1 + m).length;
}
function wander(g, e, d, dt) {
  if (!e.wander || Math.hypot(e.wander[0] - e.x, e.wander[1] - e.y) < 0.4) e.wander = [e.x + g.rng.float(-5, 5), e.y + g.rng.float(-5, 5)];
  stepToward(g, e, e.wander[0], e.wander[1], d.speed * 0.45, dt);
}
function reap(g) {
  const dead = g.enemies.filter((e) => e.hp <= 0);
  if (dead.length) { g.kills += dead.length; g.enemies = g.enemies.filter((e) => e.hp > 0); g.warnOnce('kill', `${dead.length} nemico/i eliminato/i.`); }
}

// ---------- difesa: torrette ----------
export function updateTurrets(g, dt) {
  for (const b of g.buildings.values()) {
    const tr = b.def.turret; if (!tr || b.state !== 'built' || b.broken) continue;
    if (b.shootT > 0) b.shootT -= dt;
    b.cdT = (b.cdT || 0) - dt; if (b.cdT > 0) continue;
    if (g.stock.get('ammo') < 1) continue;
    let best = null, bd = tr.range * tr.range;
    for (const e of g.enemies) { const d = (e.x - b.x - 0.5) ** 2 + (e.y - b.y - 0.5) ** 2; if (d < bd) { bd = d; best = e; } }
    if (best) { g.stock.res.ammo -= 1; best.hp -= tr.dmg * (1 + 0.25 * b.level) * (g.gov ? g.gov.defMul() : 1); b.cdT = tr.cd; b.shootT = 0.15; b.shootAt = [best.x, best.y]; }
  }
}

// ---------- difesa: guardie ----------
export function guardPost(g, s) {
  if (s.post) { const b = g.buildings.get(s.post); if (b && b.state === 'built') return b; s.post = 0; }
  let best = null;
  for (const b of g.buildings.values()) {
    if (!b.def.post || b.state !== 'built') continue;
    const taken = g.survivors.some((q) => q.post === b.id && q.id !== s.id); if (!taken) { best = b; break; }
  }
  if (best) s.post = best.id; return best;
}
export function equipGuard(g, s, on) {
  if (on) { s.role = 'guardia'; s.shift = 'notte'; if (!s.armed && g.stock.get('weapons') >= 1) { g.stock.res.weapons -= 1; s.armed = true; } }
  else { s.role = 'civile'; s.shift = 'giorno'; s.post = 0; if (s.armed) { g.stock.res.weapons += 1; s.armed = false; } }
}
const hasCommand = (g) => { for (const b of g.buildings.values()) if (b.def.command && b.state === 'built') return true; return false; };

// ritorna true se la guardia sta combattendo (gestisce il movimento)
export function guardTick(g, s, dt) {
  if (s.role !== 'guardia' || s.away || s.state === 'sleep' || s.state === 'use' || s.state === 'hide') { return false; }
  if (!g.enemies.length || s.fatigue > 94 || s.health < 25) { if (s.state === 'fight') { s.state = 'idle'; s.timer = 0; } return false; }
  const post = guardPost(g, s); const tower = post && post.type === 'tower';
  const sight = 16 + (tower ? 3 : 0);
  let e = null, bd = sight * sight;
  for (const q of g.enemies) { const d = (q.x - s.x) ** 2 + (q.y - s.y) ** 2; if (d < bd) { bd = d; e = q; } }
  if (!e) { if (s.state === 'fight') { s.state = 'idle'; s.timer = 0; } return false; }
  if (s.state !== 'fight') { if (s.task) { const t = g.tasks.get(s.task); if (t) t.workers = t.workers.filter((id) => id !== s.id); s.task = null; } s.state = 'fight'; s.path = []; s.goal = null; s.inside = null; }
  const ranged = s.armed && g.stock.get('ammo') >= 1;
  const range = ranged ? 6 + (tower ? 3 : 0) : 1.4;
  const dist = Math.hypot(e.x - s.x, e.y - s.y);
  s.cdT = (s.cdT || 0) - dt; s.fightT = (s.fightT || 0) + dt;
  if (e.x !== s.x) s.facing = e.x > s.x ? 1 : -1;
  if (dist > range * 0.92) {
    const sp = 1.5, dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy), st = Math.min(d, sp * dt);
    const nx = s.x + (dx / d) * st, ny = s.y + (dy / d) * st;
    if (g.world.passable(Math.floor(nx), Math.floor(ny))) { s.x = nx; s.y = ny; } else if (g.world.passable(Math.floor(nx), Math.floor(s.y))) s.x = nx; else if (g.world.passable(Math.floor(s.x), Math.floor(ny))) s.y = ny;
    s.anim += dt * 3;
  } else if (s.cdT <= 0) {
    const sk = s.skills.combattimento || 0;
    let dmg = (ranged ? 11 : 4) + sk * (ranged ? 1.1 : 0.8);
    dmg *= (hasCommand(g) ? 1.2 : 1) * (g.gov ? g.gov.defMul() : 1);
    if (ranged) g.stock.res.ammo -= 1;
    e.hp -= dmg; s.cdT = ranged ? 1.1 : 1.0; if (ranged) { s.shootT = 0.18; s.shootAt = [e.x, e.y]; }
    s.skills.combattimento = Math.min(10, sk + 0.015);
    if (e.kind === 'zombie' || e.kind === 'mutant') e.aggro = true;
  }
  return true;
}

// ---------- regista dei nemici ----------
export function randomOutsidePoint(g, margin = 9) {
  const w = g.world, r = g.terr;
  for (let k = 0; k < 80; k++) {
    const x = g.rng.int(2, w.w - 3), y = g.rng.int(2, w.h - 3);
    if (x >= r.x0 - margin && x <= r.x1 + margin && y >= r.y0 - margin && y <= r.y1 + margin) continue;
    if (barrierAt(g, x, y) !== 0) continue;
    return { x: x + 0.5, y: y + 0.5 };
  }
  return { x: 3.5, y: 3.5 };
}
export function spawnGroup(g, kind, n, label) {
  const p = randomOutsidePoint(g); let c = 0;
  for (let i = 0; i < n; i++) { const e = spawnEnemy(g, kind, p.x + g.rng.float(-2.5, 2.5), p.y + g.rng.float(-2.5, 2.5)); if (e) { e.aggro = kind !== 'zombie' || g.clock.isNight(); c++; } }
  if (c && label) g.log(label, 'warn');
  g.efield = null; return c;
}
export function nightDirector(g) {   // chiamato alle 20:00
  const d = g.clock.day; if (d < 3) return;
  const base = Math.floor(0.5 + d * 0.25 + g.stage * 0.6);
  let n = g.rng.int(Math.max(1, base - 2), base + 1);
  const horde = d % 7 === 0; if (horde) n = Math.round(n * 2);
  n = Math.min(n, 28);
  spawnGroup(g, 'zombie', n, horde ? `⚠ ORDA! ${n} zombie si dirigono verso il rifugio.` : `Zombie avvistati: ${n} in avvicinamento.`);
  if (d >= 10 && g.rng.chance(0.18 + 0.01 * d)) spawnGroup(g, 'mutant', 1, 'Un mutante emerge dalle zone contaminate!');
}
export function enemyHourly(g) {
  if (g.clock.day >= 2 && !g.clock.isNight() && g.rng.chance(0.04)) spawnGroup(g, 'zombie', 1, null);
  // i nemici lontani dalla base all'alba si disperdono
  if (Math.floor(g.clock.hour) === 6) { const r = g.terr, m = 12; const before = g.enemies.length; g.enemies = g.enemies.filter((e) => e.kind !== 'zombie' || (e.x > r.x0 - m && e.x < r.x1 + m && e.y > r.y0 - m && e.y < r.y1 + m)); if (before > g.enemies.length) g.efield = null; }
}
export function defenseRating(g) {
  let r = 0; for (const b of g.buildings.values()) { if (b.state !== 'built') continue; const hp = lvStats(b.def, b.level).hp; if (b.def.kind === 'fence' || b.def.kind === 'gate') r += hp / 40; if (b.def.turret) r += 12; if (b.def.post) r += 6; }
  const guards = g.survivors.filter((s) => s.role === 'guardia'); for (const s of guards) r += 8 + (s.skills.combattimento || 0) * 2 + (s.armed ? 6 : 0);
  return Math.round(r);
}
export { HOUR };

// ---------- espansione del territorio ----------
export function expansionInfo(g) {
  const n = g.expansions + 1, guards = g.survivors.filter((s) => s.role === 'guardia').length;
  return { n, cost: { wood: 40 * n, scrap: 20 * n, ammo: 8 * n }, guards: n + 1, haveGuards: guards };
}
export function expandTerritory(g, dir) {
  const info = expansionInfo(g), r = g.terr, W = g.world.w, H = g.world.h, step = 5;
  if (info.haveGuards < info.guards) return { ok: false, reason: `Servono almeno ${info.guards} guardie per mettere in sicurezza l'area (ne hai ${info.haveGuards}).` };
  if (g.alarm) return { ok: false, reason: 'Ci sono nemici vicini: aspetta che la zona sia sicura.' };
  if (!g.stock.has(info.cost)) return { ok: false, reason: 'Materiali insufficienti.' };
  const nr = { ...r };
  if (dir === 'N') nr.y0 = Math.max(2, r.y0 - step); else if (dir === 'S') nr.y1 = Math.min(H - 3, r.y1 + step);
  else if (dir === 'W') nr.x0 = Math.max(2, r.x0 - step); else nr.x1 = Math.min(W - 3, r.x1 + step);
  if (nr.x0 === r.x0 && nr.x1 === r.x1 && nr.y0 === r.y0 && nr.y1 === r.y1) return { ok: false, reason: 'Hai raggiunto il confine della mappa.' };
  g.stock.spend(info.cost); g.terr = nr; g.expansions++;
  for (let y = nr.y0; y <= nr.y1; y++) for (let x = nr.x0; x <= nr.x1; x++) g.world.owned[x + y * W] = 1;
  for (let y = nr.y0 - 3; y <= nr.y1 + 3; y++) for (let x = nr.x0 - 3; x <= nr.x1 + 3; x++) if (g.world.inb(x, y)) g.world.explored[x + y * W] = 1;
  g.efield = null; g.log(`Territorio ampliato verso ${{ N: 'nord', S: 'sud', E: 'est', W: 'ovest' }[dir]}: nuova area messa in sicurezza.`, 'ok'); return { ok: true };
}
