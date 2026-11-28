import { CFG } from '../data/config.js';
import { RES } from '../data/buildings.js';
import { CROPS } from '../data/crops.js';
import { spawnGroup } from './enemies.js';
import { removeBuilding } from './construction.js';
import { infect, woundSurvivor } from './medical.js';
import { addTask, hasTaskFor } from './tasks.js';
import { makeVisitor, processPending as _pp } from './visitors.js';
import { createSurvivor, fullName } from './survivors.js';

const HOUR = CFG.HOUR_S, DAY = CFG.DAY_SECONDS;

// ---------- decisioni del giocatore (modali) ----------
export function pushDecision(g, d) { d.id = g.nextId++; d.expire = g.clock.t + 12 * HOUR; g.decisions.push(d); g.bus.emit('decision', d); g.log(d.title, 'warn'); return d; }
export function resolveDecision(g, id, opt) {
  const d = g.decisions.find((x) => x.id === id); if (!d) return { ok: false };
  g.decisions = g.decisions.filter((x) => x !== d);
  if (d.type === 'raiders') return raidersChoice(g, d, opt);
  return { ok: true };
}
function raidersChoice(g, d, opt) {
  const { food, scrap, n } = d.data; const guards = g.survivors.filter((s) => s.role === 'guardia').length;
  if (opt === 'pay') {
    if (g.stock.get('food') < food || g.stock.get('scrap') < scrap) return fightRaiders(g, n, 'Non potevi pagare: attaccano!');
    g.stock.res.food -= food; g.stock.res.scrap -= scrap; g.bandits = (g.bandits || 0) + 1; g.log('Hai pagato il tributo: i malviventi se ne vanno.', 'info'); return { ok: true };
  }
  if (opt === 'negotiate') {
    const chance = Math.min(0.75, 0.25 + 0.08 * guards + (g.gov && g.gov.style === 'democratico' ? 0.1 : 0));
    if (g.rng.chance(chance)) { g.stock.res.food = Math.max(0, g.stock.res.food - Math.floor(food / 2)); g.log('Trattativa riuscita: tributo dimezzato.', 'ok'); return { ok: true }; }
    return fightRaiders(g, n, 'La trattativa è fallita: i malviventi attaccano!');
  }
  if (opt === 'ally') {
    if ((g.bandits || 0) < 2 || g.stock.get('money') < 100) return fightRaiders(g, n, 'Non hai le carte in regola per un\'alleanza: attaccano!');
    g.stock.res.money -= 100; g.banditPact = g.clock.day + 20; g.log('Patto con i malviventi: per 20 giorni non ti attaccheranno.', 'ok'); return { ok: true };
  }
  return fightRaiders(g, n, 'Hai scelto di combattere!');
}
function fightRaiders(g, n, msg) { spawnGroup(g, 'raider', n, msg); g.recentRaid = g.clock.day; return { ok: true }; }

export function expireDecisions(g) { for (const d of [...g.decisions]) if (g.clock.t > d.expire) resolveDecision(g, d.id, 'fight'); }

// ---------- incendi ----------
const FLAM = (b) => b.state === 'built' && !b.def.flat && b.def.cost.wood > 0 && b.def.kind !== 'road';
export function updateFires(g, dt) {
  for (const b of [...g.buildings.values()]) {
    if (!b.fire) continue;
    if (g.weather.type === 'rain' && g.weather.precip > 0.5) { b.fire = 0; continue; }
    b.fireT = (b.fireT || 0) + dt; b.hp -= 2.4 * dt;
    if (b.fireT > 14 && g.rng.chance(0.02 * dt * 10)) {
      const n = [...g.buildings.values()].find((o) => o !== b && !o.fire && FLAM(o) && Math.abs(o.x - b.x) <= b.w + 0 && Math.abs(o.y - b.y) <= b.h + 0 && g.rng.chance(0.5));
      if (n) { n.fire = 1; n.fireT = 0; g.log(`L'incendio si propaga a ${n.def.name}!`, 'warn'); }
    }
    if (b.hp <= 0) { g.log(`${b.def.name} è bruciato.`, 'warn'); b.fire = 0; removeBuilding(g, b); g.efield = null; continue; }
    else if (b.fireT > 38) { b.fire = 0; }
  }
}
export function ensureFireTasks(g) {
  for (const b of g.buildings.values()) if (b.fire && !hasTaskFor(g, b.id, 'extinguish') && g.stock.get('water') >= 3) addTask(g, { type: 'extinguish', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: 5, prio: 5, skill: 'costruzione', maxW: 3 });
}

// ---------- eventi giornalieri ----------
const EV = {
  epidemia: { w: (g) => (g.survivors.length >= 4 ? 1.2 : 0), run(g) { const k = Math.min(g.survivors.length, g.rng.int(1, 3)); const pool = [...g.survivors].sort(() => g.rng.next() - 0.5).slice(0, k); for (const s of pool) infect(g, s, 'influenza'); g.log(`EPIDEMIA: l'influenza colpisce ${pool.map((s) => s.first).join(', ')}. Serve un'infermeria e medicine!`, 'warn'); } },
  carestia: { w: (g) => (hasFields(g) ? 1 : 0), run(g) { let n = 0; for (const b of g.buildings.values()) if (b.field && b.field.stage === 'growing' && !b.field.blight) { b.field.blight = true; n++; } g.log(n ? `Una malattia delle piante colpisce ${n} camp${n > 1 ? 'i' : 'o'}: il raccolto sarà scarso.` : 'Un parassita minaccia i campi, ma non c\'è nulla di seminato.', 'warn'); } },
  incendio: { w: (g) => ([...g.buildings.values()].some(FLAM) ? 1 : 0), run(g) { const c = [...g.buildings.values()].filter(FLAM); const b = g.rng.pick(c); b.fire = 1; b.fireT = 0; g.log(`INCENDIO a ${b.def.name}! Servono acqua e braccia per spegnerlo.`, 'warn'); } },
  tempesta: { w: () => 1.2, run(g) { g.weather.type = g.clock.season === 3 ? 'snow' : 'rain'; g.weather.precip = 1; g.weather.timer = 7 * HOUR; let n = 0; for (const b of g.buildings.values()) if (b.state === 'built' && !b.def.flat && g.rng.chance(b.def.kind === 'fence' ? 0.35 : 0.2)) { b.hp = Math.max(1, b.hp - b.hp * g.rng.float(0.12, 0.35)); n++; } g.log(`TEMPESTA: ${n} strutture danneggiate. Ripara le recinzioni!`, 'warn'); } },
  siccita: { w: (g) => (g.drought > 0 ? 0 : g.clock.season === 1 ? 1.6 : 0.5), run(g) { g.drought = g.rng.int(5, 8); g.log(`SICCITÀ: niente pioggia per ~${g.drought} giorni, i pozzi rendono meno e i campi si seccano.`, 'warn'); } },
  guasto: { w: (g) => ([...g.buildings.values()].some(isMech) ? 1.2 : 0), run(g) { const b = g.rng.pick([...g.buildings.values()].filter(isMech)); b.broken = true; g.log(`GUASTO: ${b.def.name} si è fermato. Serve una riparazione (meglio se di un meccanico).`, 'warn'); } },
  carburante: { w: (g) => (g.stock.get('fuel') > 6 ? 0.7 : 0), run(g) { const l = Math.floor(g.stock.get('fuel') * 0.4); g.stock.res.fuel -= l; g.log(`CARENZA DI CARBURANTE: una perdita ha disperso ${l} unità.`, 'warn'); } },
  scoperta: { w: () => 1, run(g) { const ks = ['wood', 'stone', 'scrap', 'iron', 'medicine', 'ammo', 'food']; const a = g.rng.pick(ks), b = g.rng.pick(ks); const na = g.rng.int(15, 45), nb = g.rng.int(5, 20); g.stock.add(a, na); g.stock.add(b, nb); g.log(`Scoperta: un deposito sepolto nel territorio contiene ${na} ${RES[a].name.toLowerCase()} e ${nb} ${RES[b].name.toLowerCase()}!`, 'ok'); } },
  razziatori: { w: (g) => (g.clock.day >= 6 && !(g.banditPact > g.clock.day) ? 1 + 0.4 * g.stage : 0), run(g) {
    const n = Math.min(9, 2 + Math.floor(g.clock.day / 9) + g.stage); const food = Math.max(8, Math.floor(g.stock.get('food') * 0.2)), scrap = Math.max(6, Math.floor(g.stock.get('scrap') * 0.2));
    pushDecision(g, { type: 'raiders', title: '⚠ Malviventi al cancello', text: `Un gruppo di ${n} uomini armati chiede un tributo: ${food} cibo e ${scrap} metallo. Se rifiuti, attaccheranno.`, data: { n, food, scrap },
      options: [{ id: 'pay', label: `Paga (${food}🍲 ${scrap}⚙️)` }, { id: 'negotiate', label: 'Negozia', desc: 'Più guardie hai, più è probabile.' }, { id: 'ally', label: 'Proponi un patto (100🪙)', desc: 'Richiede di aver già pagato 2 volte.' }, { id: 'fight', label: 'Combatti' }] }); } },
  arrivi: { w: (g) => (g.visitors.length < 3 ? 0.9 : 0), run(g) { const v = makeVisitor(g); g.visitors.push(v); g.log('Un gruppetto di sopravvissuti si avvicina al cancello.', 'warn'); g.bus.emit('knock', v); } },
};
const isMech = (b) => b.state === 'built' && !b.broken && (b.def.produce && !b.def.produce.open || b.def.power || b.def.turret);
const hasFields = (g) => [...g.buildings.values()].some((b) => b.field && b.state === 'built');

export function eventsDaily(g) {
  if (g.drought > 0) { g.drought--; if (g.drought === 0) g.log('La siccità è finita.', 'ok'); }
  if (g.clock.day < 3 || !g.rng.chance(0.62)) return;
  let tot = 0; const ws = Object.entries(EV).map(([k, e]) => { const w = e.w(g); tot += w; return [k, w]; });
  if (tot <= 0) return; let r = g.rng.next() * tot;
  for (const [k, w] of ws) { r -= w; if (r <= 0) { EV[k].run(g); return; } }
}
export function ensureBrokenTasks(g) {
  for (const b of g.buildings.values()) if (b.broken && !hasTaskFor(g, b.id, 'repair')) addTask(g, { type: 'repair', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: 14, prio: 4, skill: 'meccanica', free: true, maxW: 2 });
}

// mercanti itineranti e volontari reclutati
export function merchantsDaily(g) {
  if (g.visitors.length >= 3 || !g.rng.chance(0.2)) return;
  const c = g.places.filter((p) => p.settlement && p.settlement.contact && p.settlement.state === 'attivo' && !p.settlement.war && p.settlement.relation > -20);
  if (!c.length) return;
  const p = g.rng.pick(c), person = createSurvivor(g, { profession: 'artigiano' }); person.x = 0; person.y = 0;
  const gp = (await_gate(g));
  g.visitors.push({ id: g.nextId++, person, kind: 'mercante', honesty: 'ok', hint: `Viene da ${p.name}.`, t0: g.clock.t, expire: g.clock.t + 12 * HOUR, x: gp.x, y: gp.y, trader: { placeId: p.id } });
  g.log(`Un mercante di ${p.name} è al cancello.`, 'ok'); g.bus.emit('knock', null);
}
import { gatePos } from './visitors.js';
function await_gate(g) { const gp = gatePos(g); return { x: gp.out.x + 0.5, y: gp.out.y + 0.2 }; }
export function processRecruits(g) {
  for (const ev of [...g.pending]) if (ev.type === 'recruit' && g.clock.t >= ev.t) {
    g.pending = g.pending.filter((q) => q !== ev); const v = makeVisitor(g, 'normale'); v.honesty = 'ok'; v.hint = 'Si è offerto volontario.'; g.visitors.push(v); g.log('Il volontario inviato da un insediamento è arrivato al cancello.', 'ok'); g.bus.emit('knock', v);
  }
}
export { woundSurvivor, fullName, DAY, CROPS };
