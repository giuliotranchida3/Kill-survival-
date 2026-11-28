import { CFG } from '../data/config.js';
import { createSurvivor, fullName } from './survivors.js';
import { applyPreset } from './jobs.js';
import { spawnGroup, spawnEnemy } from './enemies.js';
import { woundSurvivor, infect } from './medical.js';
import { removeBuilding } from './construction.js';

const HOUR = CFG.HOUR_S;
export const KIND_LABEL = { normale: 'Superstite', ferito: 'Ferito', malato: 'Malato', affamato: 'Affamato', armato: 'Armato', mercante: 'Mercante' };
const SPECIAL = ['medico', 'agricoltore', 'meccanico', 'boscaiolo', 'combattente', 'minatore', 'cuoco'];

export function gatePos(g) {
  let gate = null; for (const b of g.buildings.values()) if (b.def.kind === 'gate' && b.state === 'built') { gate = b; if (b.y >= g.world.center.y) break; }
  if (!gate) { const Y = CFG.START_YARD; return { out: { x: Y.x + 5.5, y: Y.y + Y.h + 1.6 }, in: { x: Y.x + 5.5, y: Y.y + Y.h - 1.5 }, gate: null }; }
  const south = gate.y >= g.world.center.y;
  return { out: { x: gate.x + 0.5, y: gate.y + (south ? 1.6 : -0.6) }, in: { x: gate.x + 0.5, y: gate.y + (south ? -0.6 : 1.6) }, gate };
}

export function makeVisitor(g, forceKind) {
  const rng = g.rng, d = g.clock.day;
  const r = rng.next();
  let kind = forceKind || (r < 0.5 ? 'normale' : r < 0.64 ? 'ferito' : r < 0.74 ? 'malato' : r < 0.84 ? 'affamato' : 'armato');
  let honesty = 'ok'; const h = rng.next();
  if (!forceKind) { if (d >= 8 && h < 0.04) honesty = 'traditore'; else if (d >= 5 && h < 0.09) honesty = 'pericoloso'; else if (h < 0.19) honesty = 'ladro'; }
  const prof = rng.chance(0.55) ? rng.pick(SPECIAL) : undefined;
  const p = createSurvivor(g, { profession: prof, age: rng.int(19, 60) });
  p.x = 0; p.y = 0; p.fatigue = rng.int(30, 70);
  if (kind === 'ferito') { p.wound = rng.int(25, 60); p.health = rng.int(50, 75); if (rng.chance(0.35)) p.infected = true; }
  if (kind === 'malato') { p.sick = true; p.illness = 'influenza'; p.health = rng.int(55, 80); }
  if (kind === 'affamato') { p.hunger = rng.int(70, 95); p.thirst = rng.int(55, 85); p.health = rng.int(60, 85); }
  if (kind === 'armato') p.armed = true;
  const guard = g.survivors.some((s) => s.role === 'guardia' && s.armed);
  let hint = '';
  const bad = honesty !== 'ok';
  if (bad && rng.chance(guard ? 0.7 : 0.3)) hint = rng.pick(['Evita il tuo sguardo e guarda le casse.', 'Ha un sorriso troppo largo e le mani sempre in tasca.', 'La sua storia ha qualche incongruenza.', 'Controlla continuamente le uscite.']);
  else if (!bad && rng.chance(0.3)) hint = rng.pick(['Sembra sincero e stanco.', 'Parla con calma e mostra le mani.', 'Chiede solo un tetto e un po\' d\'acqua.']);
  const gp = gatePos(g);
  return { id: g.nextId++, person: p, kind, honesty, hint, t0: g.clock.t, expire: g.clock.t + 14 * HOUR, x: gp.out.x + rng.float(-0.4, 0.4), y: gp.out.y + 0.2 };
}

export function visitorsHourly(g) {
  const h = Math.floor(g.clock.hour); if (![8, 11, 15, 18].includes(h) || g.clock.day < 2) return;
  if (g.visitors.length >= 3) return;
  const cons = g.consumption(); const fd = g.stock.get('food') / Math.max(0.1, cons.food);
  let chance = 0.13 + 0.015 * g.stage + (g.gov && g.gov.approval.popolazione > 65 ? 0.04 : 0) - (fd < 2 ? 0.05 : 0);
  if (g.gov && g.gov.emergency) chance -= 0.06;
  if (g.rng.chance(chance)) {
    const v = makeVisitor(g); g.visitors.push(v);
    g.log(`${KIND_LABEL[v.kind] === 'Superstite' ? 'Qualcuno' : 'Un ' + KIND_LABEL[v.kind].toLowerCase()} bussa al cancello!`, 'warn'); g.bus.emit('knock', v);
  }
}

export function expireVisitors(g) {
  for (const v of [...g.visitors]) if (g.clock.t > v.expire) { g.visitors = g.visitors.filter((q) => q !== v); if (!v.trader) g.log(`${fullName(v.person)} se n'è andato dal cancello.`, 'info'); }
}

export function acceptVisitor(g, id, preset) {
  const v = g.visitors.find((q) => q.id === id); if (!v) return null;
  g.visitors = g.visitors.filter((q) => q !== v);
  const gp = gatePos(g), p = v.person;
  if (v.honesty === 'pericoloso') {
    spawnEnemy(g, 'raider', gp.in.x, gp.in.y);
    const near = g.rng.pick(g.survivors); if (near) woundSurvivor(near, 28);
    g.log(`${fullName(p)} era un malvivente: ha aggredito qualcuno appena entrato!`, 'warn'); g.recentRaid = g.clock.day; return null;
  }
  p.x = gp.in.x; p.y = gp.in.y; p.state = 'idle'; p.timer = 0.5; p.newcomer = true; p.look = p.look;
  p.mood = 62; p.relations = [];
  if (p.armed) { g.stock.res.weapons += 1; p.armed = false; }
  g.survivors.push(p); g.assignBeds();
  if (preset) applyPreset(g, p, preset);
  if (v.honesty === 'ladro') g.pending.push({ type: 'theft', pid: p.id, t: g.clock.t + g.rng.int(6, 30) * HOUR });
  if (v.honesty === 'traditore') g.pending.push({ type: 'betray', pid: p.id, t: g.clock.t + g.rng.int(30, 70) * HOUR });
  g.log(`${fullName(p)} è entrato nel rifugio (${p.profession}).`, 'ok'); g.bus.emit('accepted', p);
  return p;
}
export function refuseVisitor(g, id) {
  const v = g.visitors.find((q) => q.id === id); if (!v) return;
  g.visitors = g.visitors.filter((q) => q !== v);
  if (v.honesty !== 'ok' && g.rng.chance(0.2)) g.pending.push({ type: 'revenge', t: g.clock.t + g.rng.int(40, 120) * HOUR });
  g.log(`Hai rifiutato ${fullName(v.person)}.`, 'info');
}

// eventi differiti: furti, tradimenti, vendette
export function processPending(g) {
  for (const ev of [...g.pending]) {
    if (g.clock.t < ev.t || ev.type === 'recruit') continue;
    g.pending = g.pending.filter((q) => q !== ev);
    if (ev.type === 'theft') {
      const p = g.survivorById(ev.pid); if (!p) continue;
      const watchers = g.survivors.filter((s) => s.role === 'guardia' && s.id !== p.id);
      if (watchers.length && g.rng.chance(Math.min(0.85, 0.3 + 0.2 * watchers.length))) {
        const prison = [...g.buildings.values()].find((b) => b.type === 'prison' && b.state === 'built' && (b.prisoners || []).length < b.def.cells);
        g.log(`Una guardia ha sorpreso ${fullName(p)} a rubare! ${prison ? 'È in prigione.' : 'È stato cacciato.'}`, 'ok');
        if (prison) { prison.prisoners = prison.prisoners || []; prison.prisoners.push({ name: fullName(p) }); }
      } else {
        const keys = ['food', 'money', 'scrap', 'ammo', 'medicine', 'fuel'], lost = [];
        for (const k of keys) { const q = Math.floor(g.stock.get(k) * g.rng.float(0.15, 0.4)); if (q > 0) { g.stock.res[k] -= q; lost.push(`${q} ${k}`); } }
        g.log(`${fullName(p)} era un ladro: è sparito di notte con ${lost.join(', ') || 'poco'}!`, 'warn');
      }
      removeSurvivor(g, p);
    } else if (ev.type === 'betray') {
      const p = g.survivorById(ev.pid); if (!p) continue;
      const gate = [...g.buildings.values()].find((b) => b.def.kind === 'gate');
      if (gate) { g.log(`${fullName(p)} era un traditore: ha aperto il cancello ai malviventi!`, 'warn'); removeBuilding(g, gate); }
      spawnGroup(g, 'raider', g.rng.int(3, 5), null); g.recentRaid = g.clock.day; removeSurvivor(g, p);
    } else if (ev.type === 'revenge') { spawnGroup(g, 'raider', g.rng.int(2, 4), 'Malviventi rifiutati tornano per vendicarsi!'); g.recentRaid = g.clock.day; }
  }
}
export function removeSurvivor(g, p) {
  if (p.task) { const t = g.tasks.get(p.task); if (t) t.workers = t.workers.filter((id) => id !== p.id); }
  for (const b of g.buildings.values()) { b.users = (b.users || []).filter((id) => id !== p.id); b.beds = b.beds.map((id) => (id === p.id ? 0 : id)); b.staff = (b.staff || []).filter((id) => id !== p.id); }
  g.survivors = g.survivors.filter((q) => q !== p); g.assignBeds();
}
