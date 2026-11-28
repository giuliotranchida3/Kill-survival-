import { CFG } from '../data/config.js';
import { ANIMALS, PEN_MAX } from '../data/animals.js';
import { addTask, hasTaskFor } from './tasks.js';

const DAY = CFG.DAY_SECONDS;
export function initPen(b) { b.pen = { species: null, animals: [], acc: { food: 0, wool: 0, manure: 0 }, tendT: 0, hunger: 0 }; }
export function buyAnimal(g, b, species) {
  const pen = b.pen, a = ANIMALS[species];
  if (!pen || b.state !== 'built') return { ok: false, reason: 'Recinto non pronto.' };
  if (pen.species && pen.species !== species && pen.animals.length) return { ok: false, reason: 'Un recinto ospita una sola specie.' };
  if (pen.animals.length >= PEN_MAX) return { ok: false, reason: 'Il recinto è pieno.' };
  if (g.stock.get('money') < a.cost) return { ok: false, reason: `Servono ${a.cost} monete.` };
  g.stock.res.money -= a.cost; pen.species = species;
  pen.animals.push({ x: g.rng.float(0.3, b.w - 0.3), y: g.rng.float(0.3, b.h - 0.3), tx: 0, ty: 0, hp: 100, dir: 1 });
  return { ok: true };
}
export function slaughter(g, b) {
  const pen = b.pen; if (!pen || !pen.animals.length) return { ok: false, reason: 'Nessun animale.' };
  const a = ANIMALS[pen.species]; pen.animals.pop(); const got = g.stock.add('food', a.meat);
  if (!pen.animals.length) pen.species = null;
  g.log(`Macellato 1 capo (${a.name.toLowerCase()}): +${got} pasti di carne.`, 'ok'); return { ok: true };
}
// consumi e produzioni giornaliere
export function livestockDaily(g) {
  for (const b of g.buildings.values()) {
    const pen = b.pen; if (!pen || b.state !== 'built' || !pen.animals.length) continue;
    const a = ANIMALS[pen.species], n = pen.animals.length, tended = g.clock.t - pen.tendT < 2.2 * DAY;
    const needF = a.feed * n, needW = a.water * n * (g.drought > 0 ? 1.3 : 1);
    const fed = g.stock.get('food') >= needF && g.stock.get('water') >= needW;
    if (fed) { g.stock.res.food -= needF; g.stock.res.water -= needW; } else g.warnOnce('animals', 'Gli animali non hanno cibo o acqua a sufficienza!');
    for (const an of pen.animals) an.hp = Math.max(0, Math.min(100, an.hp + (fed && tended ? 8 : -28)));
    const before = pen.animals.length; pen.animals = pen.animals.filter((an) => an.hp > 0);
    if (pen.animals.length < before) { g.log(`${before - pen.animals.length} animali sono morti per denutrizione o trascuratezza.`, 'warn'); if (!pen.animals.length) pen.species = null; }
    if (fed && tended) for (const k in a.prod) pen.acc[k] = (pen.acc[k] || 0) + a.prod[k] * pen.animals.length;
  }
}
export function ensurePenTasks(g) {
  for (const b of g.buildings.values()) {
    const pen = b.pen; if (!pen || b.state !== 'built' || b.demolish || !pen.animals.length) continue;
    if (hasTaskFor(g, b.id, 'tend')) continue;
    const acc = Object.values(pen.acc).reduce((s, v) => s + v, 0);
    if (acc >= 2.5 || g.clock.t - pen.tendT > 1.1 * DAY) addTask(g, { type: 'tend', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: 8 + pen.animals.length, prio: 3, skill: 'agricoltura', maxW: 1 });
  }
}
export function finishTend(g, t, b) {
  const pen = b.pen; if (!pen) return; const got = [];
  for (const k of ['food', 'wool', 'manure']) { const n = Math.floor(pen.acc[k] || 0); if (n <= 0) continue; const key = k === 'manure' ? 'fertilizer' : k; const a = g.stock.add(key, n); pen.acc[k] -= n; if (a) got.push(`${a} ${key}`); }
  pen.tendT = g.clock.t; if (got.length) g.log(`Allevamento: raccolti ${got.join(', ')}.`, 'ok');
}
// movimento visivo degli animali dentro il recinto
export function updatePens(g, dt) {
  for (const b of g.buildings.values()) {
    const pen = b.pen; if (!pen || !pen.animals.length) continue;
    for (const an of pen.animals) {
      if (!an.tx || Math.hypot(an.tx - an.x, an.ty - an.y) < 0.1) { if (g.rng.chance(dt * 0.4)) { an.tx = g.rng.float(0.3, b.w - 0.3); an.ty = g.rng.float(0.3, b.h - 0.3); } continue; }
      const d = Math.hypot(an.tx - an.x, an.ty - an.y), st = Math.min(d, 0.35 * dt); an.x += (an.tx - an.x) / d * st; an.y += (an.ty - an.y) / d * st; an.dir = an.tx > an.x ? 1 : -1;
    }
  }
}
