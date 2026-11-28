import { CFG } from '../data/config.js';
import { lvStats } from '../data/buildings.js';
import { addTask, hasTaskFor } from './tasks.js';

const HOUR = CFG.HOUR_S;
export const levelMult = (b) => lvStats(b.def, b.level).prod || 1;
export const staffOf = (g, b) => { b.staff = (b.staff || []).filter((id) => g.survivorById(id) && !g.survivorById(id).away); return b.staff; };

// crea i compiti di produzione per pozzo, miniera, segheria, officina
export function ensureProduction(g) {
  for (const b of g.buildings.values()) {
    const pr = b.def.produce; if (!pr || b.state !== 'built' || b.demolish || b.broken) continue;
    if (hasTaskFor(g, b.id, 'produce')) continue;
    const base = { type: 'produce', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, skill: b.def.skill || 'costruzione' };
    if (pr.open) {
      const k = Object.keys(pr.out)[0];
      if (g.stock.get(k) < g.stock.capOf(k) * 0.85) addTask(g, { ...base, total: pr.time, prio: g.stock.get(k) < 25 ? 4 : 1, maxW: 1 });
      continue;
    }
    const staff = staffOf(g, b); if (!staff.length) continue;
    if (pr.recipes) {
      const r = b.def.recipes[b.recipe]; if (!r || !g.stock.has(r.in)) continue;
      const ok = Object.keys(r.out)[0]; if (g.stock.get(ok) >= g.stock.capOf(ok) * 0.97) continue;
      addTask(g, { ...base, total: r.time, prio: 3, staffOnly: true, recipe: b.recipe, maxW: staff.length });
    } else {
      if (g.stock.get(pr.stock) >= g.stock.capOf(pr.stock) * 0.97) continue;
      addTask(g, { ...base, total: pr.time, prio: 3, staffOnly: true, maxW: staff.length });
    }
  }
}

export function finishProduce(g, t, b, s) {
  const pr = b.def.produce; let out = pr.out, mult = levelMult(b);
  if (pr.recipes) { const r = b.def.recipes[t.recipe]; if (!r || !g.stock.has(r.in)) return; g.stock.spend(r.in); out = r.out; mult = 1; }
  const sk = 1 + 0.04 * (s ? s.skills[b.def.skill] || 0 : 0);
  for (const k in out) {
    const n = Math.max(1, Math.round(out[k] * mult * sk * (g.drought && k === 'water' ? 0.6 : 1)));
    const a = g.stock.add(k, n);
    if (a < n) g.warnOnce('full' + k, `Magazzino pieno: ${k} sprecato.`);
    g.prodTotals[k] = (g.prodTotals[k] || 0) + a;
  }
}

// ---- energia ----
export function updatePower(g, dt) {
  let demand = 0, sup = 0; const disp = [];
  const wind = Math.max(0.15, Math.min(1, 0.4 + 0.35 * Math.sin(g.clock.t / 700) + 0.4 * g.weather.precip));
  for (const b of g.buildings.values()) {
    if (b.state !== 'built' || b.broken) continue;
    const p = b.def.power;
    if (p) {
      if (p.solar) sup += p.supply * g.clock.daylight() * (1 - 0.65 * g.weather.cloud);
      else if (p.wind) sup += p.supply * wind;
      else disp.push(b);
    }
    const pr = b.def.produce;
    if (pr && pr.power && !pr.open && b.staff && b.staff.length) demand += pr.power;
  }
  let deficit = Math.max(0, demand - sup);
  disp.sort((a, b) => (b.def.power.wood ? 1 : 0) - (a.def.power.wood ? 1 : 0));   // prima la biomassa
  let fuelUse = 0;
  for (const b of disp) {
    const p = b.def.power; let can = true;
    if (p.fuel && g.stock.get('fuel') <= 0) can = false; if (p.wood && g.stock.get('wood') <= 0) can = false;
    b.running = false;
    if (deficit > 0 && can) {
      const use = Math.min(p.supply, deficit), frac = use / p.supply;
      if (p.fuel) g.stock.res.fuel = Math.max(0, g.stock.res.fuel - p.fuel * frac * dt / HOUR);
      if (p.wood) g.stock.res.wood = Math.max(0, g.stock.res.wood - p.wood * frac * dt / HOUR);
      deficit -= use; sup += use; b.running = true; fuelUse += (p.fuel || 0) * frac;
    }
  }
  g.power = { supply: sup, demand, ratio: demand > 0 ? Math.min(1, sup / demand) : 1, fuelUse };
}
