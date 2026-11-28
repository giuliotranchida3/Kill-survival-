import { CFG } from '../data/config.js';
import { clamp } from '../core/util.js';
import { RES } from '../data/buildings.js';
import { createSurvivor, fullName } from './survivors.js';
import { woundSurvivor } from './medical.js';
import { placeDanger, travelHours, discover, discoverNear, PLACE_TYPES } from './worldmap.js';
import { executeTrade, emissaryEffect, describeTrade, canTrade } from './trade.js';
import { gatePos } from './visitors.js';

const HOUR = CFG.HOUR_S;
export const MISSIONS = {
  saccheggio: { name: 'Recupero risorse', icon: '🎒', desc: 'Raccogli ciò che resta nel luogo.' },
  esplora: { name: 'Esplorazione', icon: '🧭', desc: 'Scopri nuove località vicine. Poco bottino.' },
  commercio: { name: 'Commercio', icon: '🪙', desc: 'Vendi e compra presso un insediamento.' },
  emissario: { name: 'Emissario', icon: '🤝', desc: 'Stabilisci contatti e migliora i rapporti con doni.' },
};
export const MEMBER_CAP = 18, WEIGHT = { weapons: 4 };
const LOOT_ORDER = ['weapons', 'medicine', 'bandages', 'gears', 'ammo', 'iron', 'fuel', 'ore', 'food', 'water', 'scrap', 'stone', 'wood'];

export const memberPower = (s, armed, ammoOk) => 1 + 0.35 * (s.skills.combattimento || 0) + (armed ? 2.2 * (ammoOk ? 1 : 0.5) : 0) + (s.health / 100) * 0.5 - (s.wound > 25 ? 0.6 : 0);
export function eligible(g, s) { return !s.away && s.health >= 35 && s.wound < 50 && !s.patientOf && s.state !== 'sleep'; }
export function riskLabel(g, place, spec) {
  const members = spec.members.map((id) => g.survivorById(id)).filter(Boolean); if (!members.length) return { label: '—', pct: 0 };
  const armed = Math.min(spec.weapons || 0, members.length); const ammoOk = (spec.ammo || 0) >= 4;
  const P = members.reduce((a, s, i) => a + memberPower(s, i < armed, ammoOk), 0); const E = placeDanger(g, place) * 2.4 + 1;
  const win = clamp(0.5 + (P - E) * 0.13, 0.05, 0.97); const pct = Math.round((1 - win) * 100);
  return { label: pct < 12 ? 'Basso' : pct < 30 ? 'Medio' : pct < 55 ? 'Alto' : 'Mortale', pct, power: P, enemy: E };
}

export function validateExpedition(g, spec) {
  const place = g.places.find((p) => p.id === spec.placeId); if (!place || !place.discovered) return { ok: false, reason: 'Destinazione sconosciuta.' };
  if (!spec.members.length) return { ok: false, reason: 'Scegli almeno un superstite.' };
  for (const id of spec.members) { const s = g.survivorById(id); if (!s || !eligible(g, s)) return { ok: false, reason: `${s ? s.first : 'Un membro'} non è in condizioni di partire.` }; }
  if (g.expeditions.some((e) => e.placeId === place.id && e.status === 'active' && e.mission === spec.mission && spec.mission === 'saccheggio')) return { ok: false, reason: 'Una squadra è già diretta lì.' };
  const need = { food: spec.food || 0, water: spec.water || 0, medicine: spec.medicine || 0, ammo: spec.ammo || 0, weapons: spec.weapons || 0 };
  for (const k in spec.cargo || {}) need[k] = (need[k] || 0) + spec.cargo[k];
  need.money = (spec.budget || 0) + ((spec.gift && spec.gift.money) || 0);
  for (const k in (spec.gift || {})) if (k !== 'money') need[k] = (need[k] || 0) + spec.gift[k];
  if (!g.stock.has(need)) return { ok: false, reason: 'Non hai abbastanza risorse da portare.' };
  if (need.weapons > spec.members.length) return { ok: false, reason: 'Troppe armi per i membri.' };
  const cap = spec.members.length * MEMBER_CAP, cargoW = Object.entries(spec.cargo || {}).reduce((a, [k, v]) => a + v * (WEIGHT[k] || 1), 0);
  if (cargoW > cap) return { ok: false, reason: 'Il carico supera la capacità di trasporto.' };
  if ((spec.mission === 'commercio' || spec.mission === 'emissario') && !(place.settlement && place.settlement.state === 'attivo')) return { ok: false, reason: 'Questo luogo non è un insediamento attivo.' };
  if (spec.mission === 'commercio' && !canTrade(g, place) && !place.settlement.contact) { /* il primo viaggio stabilisce il contatto */ }
  if (spec.mission === 'commercio' && place.settlement.war) return { ok: false, reason: 'Siete in guerra: non commerciano con te.' };
  return { ok: true, need, place };
}

export function startExpedition(g, spec) {
  const v = validateExpedition(g, spec); if (!v.ok) return v;
  const place = v.place; g.stock.spend(v.need);
  const members = spec.members.slice();
  const hours = travelHours(place); const tOut = Math.max(0.5, hours) * HOUR, tBack = tOut;
  const tWork = { saccheggio: 2.2, esplora: 3, commercio: 1, emissario: 1.5 }[spec.mission] * HOUR;
  const total = tOut + tWork + tBack;
  const nEv = 1 + Math.floor(hours / 4) + (spec.mission === 'saccheggio' ? 1 : 0);
  const events = []; for (let i = 0; i < nEv; i++) events.push(g.rng.float(0.08, 0.95) * total); events.sort((a, b) => a - b);
  const e = { id: g.nextId++, placeId: place.id, mission: spec.mission, members, weapons: spec.weapons || 0, food: spec.food || 0, water: spec.water || 0, medicine: spec.medicine || 0, ammo: spec.ammo || 0,
    cargo: { ...(spec.cargo || {}) }, buy: { ...(spec.buy || {}) }, budget: spec.budget || 0, gift: { ...(spec.gift || {}) }, cap: members.length * MEMBER_CAP, loot: {}, t: 0, tOut, tWork, tBack, total, events, evi: 0,
    phase: 'out', status: 'active', report: [], fights: 0, dead: [], rescued: [], hungryH: 0, startDay: g.clock.day };
  for (const id of members) { const s = g.survivorById(id); s.away = e.id; releaseAll(g, s); }
  g.expeditions.push(e); e.report.push(`Partiti verso ${place.name} (${MISSIONS[e.mission].name}).`);
  g.log(`Spedizione partita verso ${place.name}: ${members.length} persone, ritorno stimato tra ${(total / HOUR).toFixed(1)} ore.`, 'info'); return { ok: true, exp: e };
}
function releaseAll(g, s) {
  if (s.task) { const t = g.tasks.get(s.task); if (t) t.workers = t.workers.filter((id) => id !== s.id); s.task = null; }
  for (const b of g.buildings.values()) { b.users = (b.users || []).filter((id) => id !== s.id); }
  s.use = null; s.goal = null; s.path = []; s.state = 'idle'; s.inside = null; s.patientOf = 0; s.lying = false;
}
const alive = (g, e) => e.members.map((id) => g.survivorById(id)).filter(Boolean);

export function recallExpedition(g, id) {
  const e = g.expeditions.find((x) => x.id === id && x.status === 'active'); if (!e || e.phase === 'back') return false;
  const frac = e.phase === 'out' ? e.t / e.tOut : 1; e.phase = 'back'; e.tBackLeft = Math.max(HOUR * 0.4, e.tBack * Math.min(1, frac)); e.t = e.tOut + e.tWork; e.total = e.t + e.tBackLeft; e.events = e.events.filter((t) => t < e.t); e.evi = e.events.length;
  e.report.push('Richiamati: tornano indietro.'); g.log('Spedizione richiamata.', 'info'); return true;
}

function fight(g, e, E, label) {
  const mem = alive(g, e); if (!mem.length) return;
  const armed = Math.min(e.weapons, mem.length), ammoOk = e.ammo >= Math.ceil(E / 2);
  const P = mem.reduce((a, s, i) => a + memberPower(s, i < armed, ammoOk), 0);
  const win = clamp(0.5 + (P - E) * 0.13, 0.05, 0.97); e.fights++;
  const used = Math.min(e.ammo, Math.ceil(E)); e.ammo -= used;
  const bw = (x) => g.rng.chance(x);
  if (g.rng.next() < win) {
    const nW = Math.min(mem.length, g.rng.int(0, Math.floor(E / 3))); const picks = [...mem].sort(() => g.rng.next() - 0.5).slice(0, nW);
    for (const s of picks) woundSurvivor(s, g.rng.int(10, 32));
    e.report.push(`${label}: respinti! ${nW ? nW + ' ferito/i.' : 'Nessun ferito.'}`);
    for (const s of mem) s.skills.combattimento = Math.min(10, (s.skills.combattimento || 0) + 0.06);
    if (g.rng.chance(0.35)) { const pl = g.places.find((p) => p.id === e.placeId); pl.secured = Math.min(4, pl.secured + 0.5); }
  } else {
    e.report.push(`${label}: SCONFITTI!`);
    const risk = clamp(E / (P + E), 0.1, 0.8);
    for (const s of mem) {
      if (bw(0.28 * risk * 2)) { killMember(g, e, s, label); } else woundSurvivor(s, g.rng.int(22, 55));
    }
    for (const k in e.loot) { const lost = Math.floor(e.loot[k] * 0.4); e.loot[k] -= lost; }
  }
  // cure di emergenza con le medicine portate
  for (const s of alive(g, e)) if (s.wound > 25 && e.medicine > 0) { e.medicine--; s.wound *= 0.45; s.bandaged = true; }
  if (!alive(g, e).length) { e.status = 'lost'; e.report.push('Nessuno è sopravvissuto.'); g.log(`La spedizione verso ${g.places.find((p) => p.id === e.placeId).name} non è mai tornata...`, 'warn'); }
}
function killMember(g, e, s, where) {
  e.dead.push(fullName(s)); e.members = e.members.filter((id) => id !== s.id); if (e.weapons > e.members.length) e.weapons = e.members.length;
  g.survivors = g.survivors.filter((q) => q !== s);
  for (const b of g.buildings.values()) { b.beds = b.beds.map((id) => (id === s.id ? 0 : id)); b.staff = (b.staff || []).filter((id) => id !== s.id); }
  for (const q of g.survivors) q.relations = q.relations.filter((r) => r.id !== s.id);
  g.deaths++; g.log(`${fullName(s)} è morto in spedizione.`, 'warn'); g.assignBeds();
}

const EVENTS = ['zombie', 'ostili', 'sopravvissuti', 'veicolo', 'edificio', 'scoperta', 'incidente'];
function runEvent(g, e) {
  const place = g.places.find((p) => p.id === e.placeId), dn = placeDanger(g, place), rng = g.rng;
  const w = { zombie: 2 + dn, ostili: 0.6 + (dn - 1) * 0.8 + (place.settlement && place.settlement.blockedUntil > g.clock.day ? 2 : 0), sopravvissuti: 1, veicolo: 1, edificio: 1.2, scoperta: 0.9, incidente: 1 };
  let tot = 0; for (const k of EVENTS) tot += w[k]; let r = rng.next() * tot, ev = 'zombie';
  for (const k of EVENTS) { r -= w[k]; if (r <= 0) { ev = k; break; } }
  const mem = alive(g, e); if (!mem.length) return;
  if (ev === 'zombie') fight(g, e, Math.max(1, rng.int(1, 2) + dn * 1.6 + rng.float(0, 2)), 'Attacco di zombie');
  else if (ev === 'ostili') fight(g, e, Math.max(2, dn * 2.2 + rng.float(1, 3)), 'Incontro con un gruppo ostile');
  else if (ev === 'sopravvissuti') { const p = createSurvivor(g, {}); p.x = 0; p.y = 0; e.rescued.push(p); e.report.push(`Salvato un superstite: ${fullName(p)}.`); }
  else if (ev === 'veicolo') { const f = rng.int(3, 9), sc = rng.int(8, 20); e.loot.fuel = (e.loot.fuel || 0) + f; e.loot.scrap = (e.loot.scrap || 0) + sc; e.report.push(`Veicolo abbandonato: recuperati ${f} carburante e ${sc} metallo.`); }
  else if (ev === 'edificio') {
    const T = PLACE_TYPES[place.type]; const keys = Object.keys(T.loot).length ? Object.keys(T.loot) : ['scrap', 'food'];
    const k = rng.pick(keys), n = rng.int(4, 14); e.loot[k] = (e.loot[k] || 0) + n; e.report.push(`Edificio esplorato: trovati ${n} ${RES[k].name.toLowerCase()}.`);
    if (rng.chance(0.25)) fight(g, e, 2 + dn, 'Imboscata nell\'edificio');
  } else if (ev === 'scoperta') { const n = discoverNear(g, place, 1, 18); e.report.push(n ? 'Scoperta una nuova località!' : 'Nessuna traccia di nuove località.'); }
  else { const s = rng.pick(mem); if (rng.chance(0.55)) { woundSurvivor(s, rng.int(18, 42)); e.report.push(`Incidente: ${s.first} si è ferito.`); } else { const lost = Math.floor(e.food * 0.3); e.food -= lost; e.water = Math.max(0, e.water - 2); e.report.push(`Incidente: perse ${lost} razioni di cibo.`); } }
}

function gather(g, e, place) {
  const mem = alive(g, e); if (!mem.length) return;
  const skill = mem.reduce((a, s) => a + (s.skills.esplorazione || 0), 0) / mem.length;
  const f = e.mission === 'esplora' ? 0.2 : Math.min(1, 0.5 + 0.1 * mem.length) * (1 + 0.04 * skill);
  let used = Object.entries(e.loot).reduce((a, [k, v]) => a + v * (WEIGHT[k] || 1), 0) + Object.entries(e.cargo).reduce((a, [k, v]) => a + v * (WEIGHT[k] || 1), 0);
  const cap = e.cap, got = [];
  for (const k of LOOT_ORDER) {
    const avail = Math.floor((place.pool[k] || 0) * f); if (avail <= 0) continue;
    const w = WEIGHT[k] || 1, room = Math.floor((cap - used) / w), n = Math.min(avail, room); if (n <= 0) continue;
    place.pool[k] -= n; e.loot[k] = (e.loot[k] || 0) + n; used += n * w; got.push(`${n} ${RES[k].name.toLowerCase()}`);
  }
  place.visited++; e.report.push(got.length ? `Recuperato: ${got.join(', ')}.` : 'Il luogo è già stato svuotato.');
  if (used >= cap - 2) e.report.push('Carico al limite: parte del bottino è rimasta lì.');
  if (e.mission === 'esplora') { const n = discoverNear(g, place, 2, 20); e.report.push(n ? `Scoperte ${n} nuove località.` : 'Nessuna nuova località nei dintorni.'); }
}

function onArrive(g, e, place) {
  const s = place.settlement;
  if (e.mission === 'commercio' || e.mission === 'emissario') {
    if (!s || s.state !== 'attivo') { e.report.push('Hanno trovato il luogo cambiato: nessuno con cui trattare.'); return; }
    if (!s.contact) { s.contact = true; g.log(`Contatto stabilito con ${place.name}!`, 'ok'); e.report.push('Contatto stabilito.'); }
    if (e.mission === 'emissario') { emissaryEffect(g, place, e.gift); e.report.push('Doni consegnati.'); for (const k in e.gift) e.gift[k] = 0; }
    else {
      const rep = executeTrade(g, place, e.cargo, e.buy, e.budget); e.report.push('Scambio: ' + describeTrade(rep) + '.');
      for (const k in rep.sold) e.cargo[k] -= rep.sold[k];
      for (const k in rep.bought) e.loot[k] = (e.loot[k] || 0) + rep.bought[k];
      e.budget = rep.moneyLeft;
    }
  } else if (s && !s.contact) { s.contact = true; e.report.push(`Avvistato l'insediamento di ${place.name}: contatto stabilito.`); g.log(`Contatto stabilito con ${place.name}.`, 'ok'); }
}

export function updateExpeditions(g, dt) {
  for (const e of g.expeditions) {
    if (e.status !== 'active') continue;
    const place = g.places.find((p) => p.id === e.placeId), mem = alive(g, e); if (!mem.length) { e.status = 'lost'; continue; }
    e.t += dt; const h = dt / HOUR;
    // rifornimenti
    e.food = Math.max(0, e.food - 0.1 * mem.length * h); e.water = Math.max(0, e.water - 0.2 * mem.length * h);
    if (e.food <= 0 || e.water <= 0) { e.hungryH += h; for (const s of mem) { s.health -= 4 * h; } if (e.hungryH > 0.05 && !e.warnedHunger) { e.warnedHunger = true; e.report.push('I rifornimenti sono finiti!'); } for (const s of mem) if (s.health <= 0) killMember(g, e, s, ''); if (!alive(g, e).length) { e.status = 'lost'; continue; } }
    while (e.evi < e.events.length && e.t >= e.events[e.evi]) { e.evi++; if (e.status === 'active') runEvent(g, e); if (e.status !== 'active') break; }
    if (e.status !== 'active') continue;
    if (e.phase === 'out' && e.t >= e.tOut) { e.phase = 'work'; e.report.push(`Arrivati a ${place.name}.`); onArrive(g, e, place); }
    else if (e.phase === 'work' && e.t >= e.tOut + e.tWork) { e.phase = 'back'; if (e.mission === 'saccheggio' || e.mission === 'esplora') gather(g, e, place); e.report.push('Rientro verso il rifugio.'); }
    else if (e.phase === 'back' && e.t >= e.total) finishExpedition(g, e);
  }
  if (g.expeditions.some((x) => x.status !== 'active' && !x.closed)) for (const x of g.expeditions) if (x.status === 'lost' && !x.closed) { x.closed = true; for (const id of x.members) { /* già rimossi */ } }
}

export function finishExpedition(g, e) {
  const mem = alive(g, e), gp = gatePos(g);
  const lost = []; let added = [];
  for (const k in e.loot) { const n = Math.floor(e.loot[k]); if (n <= 0) continue; const a = g.stock.add(k, n); if (a < n) lost.push(`${n - a} ${k}`); if (a) added.push(`${a} ${RES[k].icon}`); }
  for (const k in e.cargo) if (e.cargo[k] > 0) g.stock.add(k, e.cargo[k]);
  g.stock.res.food += e.food; g.stock.res.water = Math.min(g.stock.capOf('water'), g.stock.res.water + e.water); g.stock.res.medicine += e.medicine; g.stock.res.ammo += e.ammo; g.stock.res.weapons += e.weapons; g.stock.res.money += Math.floor(e.budget);
  for (const k in e.gift) if (e.gift[k] > 0 && k !== 'money') g.stock.add(k, e.gift[k]);
  for (const s of mem) {
    s.away = 0; s.x = gp.in.x + g.rng.float(-0.6, 0.6); s.y = gp.in.y; s.state = 'idle'; s.timer = 0.5; s.fatigue = Math.min(100, s.fatigue + 25); s.hunger = Math.max(s.hunger, 20); s.thirst = Math.max(s.thirst, 25);
    s.skills.esplorazione = Math.min(10, (s.skills.esplorazione || 0) + 0.25);
  }
  for (const p of e.rescued) { p.x = gp.in.x; p.y = gp.in.y; p.state = 'idle'; p.newcomer = true; p.mood = 58; g.survivors.push(p); }
  g.assignBeds(); e.status = 'done';
  const place = g.places.find((p) => p.id === e.placeId);
  const summary = `Spedizione tornata da ${place.name}: ${mem.length} su ${mem.length + e.dead.length} sopravvissuti${added.length ? ', bottino ' + added.join(' ') : ''}${e.rescued.length ? `, ${e.rescued.length} salvati` : ''}${lost.length ? ` (perso per mancanza di spazio: ${lost.join(', ')})` : ''}.`;
  e.report.push(summary); g.log(summary, e.dead.length ? 'warn' : 'ok'); g.bus.emit('expeditionDone', e);
}
export function activeExpeditions(g) { return g.expeditions.filter((e) => e.status === 'active'); }
export { HOUR };
