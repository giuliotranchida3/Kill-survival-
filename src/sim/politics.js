import { CFG } from '../data/config.js';
import { removeBuilding } from './construction.js';
import { woundSurvivor } from './medical.js';

export const FACTIONS = {
  operai: { name: 'Operai', icon: '🛠️', wants: 'Salari, orari ragionevoli' },
  commercianti: { name: 'Commercianti', icon: '🪙', wants: 'Tasse basse, commerci attivi' },
  militari: { name: 'Militari', icon: '🎖️', wants: 'Difesa forte, munizioni' },
  scienziati: { name: 'Scienziati', icon: '🔬', wants: 'Infermeria, apertura, energia' },
  ambientalisti: { name: 'Ambientalisti', icon: '🌿', wants: 'Campi, poca industria' },
  popolazione: { name: 'Popolazione', icon: '👥', wants: 'Cibo, acqua, case, poche tasse' },
  proprietari: { name: 'Proprietari', icon: '🏠', wants: 'Tasse basse, nessuna emergenza' },
};
export const STYLES = {
  democratico: { name: 'Democratico', desc: 'Più consenso tra popolazione e ambientalisti. Nessun bonus alla produzione.' },
  autoritario: { name: 'Autoritario', desc: '+5% produzione, i proprietari ti sostengono, ma la popolazione soffre.' },
  militare: { name: 'Militare', desc: 'Difesa +10%, militari entusiasti, la popolazione è scontenta.' },
};
const OPER = ['muratore', 'falegname', 'meccanico', 'elettricista', 'fabbro', 'artigiano', 'minatore', 'boscaiolo'];
export function factionOf(s) {
  if (s.age >= 52) return 'proprietari';
  const p = s.profession;
  if (OPER.includes(p)) return 'operai'; if (p === 'cuoco') return 'commercianti';
  if (p === 'soldato' || p === 'combattente' || p === 'esploratore') return 'militari';
  if (p === 'medico') return 'scienziati'; if (p === 'agricoltore' || p === 'cacciatore') return 'ambientalisti';
  return 'popolazione';
}

export class Government {
  constructor() {
    this.style = 'democratico'; this.tax = 1; this.wage = 0; this.ration = 'normale'; this.hours = 8; this.emergency = false; this.curfew = false;
    this.approval = {}; for (const k in FACTIONS) this.approval[k] = 55;
    this.lowDays = 0; this.styleDay = -99; this.lastIncome = 0; this.lastWages = 0;
  }
  workMul(s) {
    let m = this.hours === 6 ? 0.93 : this.hours === 10 ? 1.07 : 1;
    if (this.style === 'autoritario') m *= 1.05; if (this.emergency) m *= 1.08;
    if ((this.approval[s.faction] ?? 60) < 35) m *= 0.88;
    return m;
  }
  defMul() { return (this.emergency ? 1.2 : 1) * (this.style === 'militare' ? 1.1 : 1); }
  rationFood() { return this.ration === 'ridotto' ? 0.7 : this.ration === 'abbondante' ? 1.3 : 1; }
  rationHunger() { return this.ration === 'ridotto' ? 0.8 : this.ration === 'abbondante' ? 1.2 : 1; }
  fatMul() { return this.hours === 10 ? 1.15 : this.hours === 6 ? 0.9 : 1; }
  moodDelta(s) {
    let d = 0; if (this.emergency) d -= 5; if (this.curfew) d -= 2; if (this.ration === 'ridotto') d -= 3; else if (this.ration === 'abbondante') d += 3;
    if (this.tax >= 3) d -= 3; if (this.wage >= 2) d += 2; d += ((this.approval[s.faction] ?? 55) - 55) * 0.08;
    d += this.style === 'democratico' ? 1.5 : this.style === 'autoritario' ? -2 : -1; return d;
  }
  pack() { return { ...this, approval: { ...this.approval } }; }
  static unpack(d) { const g = new Government(); Object.assign(g, d); return g; }
}

export function setStyle(g, style) {
  const gov = g.gov; if (gov.style === style) return { ok: false, reason: 'È già il tuo stile di governo.' };
  if (g.clock.day - gov.styleDay < 12) return { ok: false, reason: `Devi attendere ancora ${Math.ceil(12 - (g.clock.day - gov.styleDay))} giorni per cambiare stile.` };
  gov.style = style; gov.styleDay = g.clock.day;
  for (const k in gov.approval) gov.approval[k] -= 4;    // transizione turbolenta
  g.log(`Nuovo stile di governo: ${STYLES[style].name}.`, 'info'); return { ok: true };
}
export function setPolicy(g, key, val) {
  const gov = g.gov; gov[key] = val;
  if (key === 'emergency') g.log(val ? 'Dichiarato lo stato di emergenza.' : 'Stato di emergenza revocato.', val ? 'warn' : 'info');
}

export function politicsDaily(g) {
  const gov = g.gov, pop = g.survivors.length; for (const s of g.survivors) if (!s.faction) s.faction = factionOf(s);
  if (!pop) return;
  // economia: tasse e stipendi
  const income = Math.round(pop * [0, 0.8, 1.7, 3][gov.tax] * 10) / 10, wages = Math.round(pop * [0, 0.6, 1.4][gov.wage] * 10) / 10;
  g.stock.res.money += income; gov.lastIncome = income;
  let unpaid = false;
  if (wages > 0) { if (g.stock.res.money >= wages) g.stock.res.money -= wages; else { unpaid = true; g.stock.res.money = 0; g.log('Non hai abbastanza monete per pagare gli stipendi!', 'warn'); } }
  gov.lastWages = wages;
  // metriche
  const avgMood = g.survivors.reduce((a, s) => a + s.mood, 0) / pop;
  const guards = g.survivors.filter((s) => s.role === 'guardia').length;
  const cons = g.consumption(), prod = g.production();
  const fd = g.stock.get('food') / Math.max(0.1, cons.food - prod.food), wd = g.stock.get('water') / Math.max(0.1, cons.water);
  const bl = [...g.buildings.values()].filter((b) => b.state === 'built');
  const count = (f) => bl.filter(f).length;
  const fields = count((b) => b.def.field), gens = count((b) => b.def.power && !b.def.power.solar && !b.def.power.wind);
  const indus = bl.filter((b) => b.def.produce && !b.def.produce.open).reduce((a, b) => a + 1 + b.level, 0);
  const inf = count((b) => b.type === 'infirmary' && (b.staff || []).length), houses = count((b) => b.type === 'house_wood' || b.type === 'house_prefab');
  const sick = g.survivors.filter((s) => s.sick || s.wound > 20).length, teach = g.survivors.filter((s) => s.training).length;
  const style = gov.style, tg = {
    operai: 55 + gov.wage * 10 - (gov.hours - 8) * 3 - (gov.emergency ? 8 : 0) + (avgMood - 60) * 0.3 - (gov.tax >= 3 ? 6 : 0) - (unpaid ? 15 : 0),
    commercianti: 50 - gov.tax * 7 + Math.min(15, (g.tradeVolume || 0) * 0.3) - (g.recentRaid ? 8 : 0) - (style === 'autoritario' ? 5 : 0),
    militari: 45 + Math.min(25, guards * 5) + (g.stock.get('ammo') > 10 ? 5 : -5) + (gov.emergency ? 10 : 0) + (style === 'militare' ? 15 : style === 'democratico' ? -5 : 0),
    scienziati: 50 + (inf ? 10 : -5) + teach * 4 - (gov.ration === 'ridotto' ? 5 : 0) + (style === 'democratico' ? 5 : style === 'militare' ? -10 : 0) + (gens ? 4 : 0),
    ambientalisti: 55 + fields * 3 - indus * 2 - gens * 3 + (gov.ration === 'abbondante' ? 3 : 0) + (style === 'democratico' ? 3 : 0),
    popolazione: 50 + (fd > 3 ? 8 : fd < 1.5 ? -18 : 0) + (wd > 3 ? 4 : wd < 1.5 ? -14 : 0) + (g.bedCount() >= pop ? 6 : -8) - gov.tax * 6 + gov.wage * 4
      + (gov.ration === 'ridotto' ? -10 : gov.ration === 'abbondante' ? 6 : 0) - (gov.curfew ? 6 : 0) - (gov.emergency ? 6 : 0) + (avgMood - 60) * 0.4 - sick * 2 + (style === 'democratico' ? 4 : style === 'autoritario' ? -8 : -5),
    proprietari: 55 - gov.tax * 8 + houses * 3 - (gov.emergency ? 8 : 0) - gov.wage * 4 + (style === 'autoritario' ? 5 : 0),
  };
  let tot = 0;
  for (const k in tg) { const t = Math.max(0, Math.min(100, tg[k])); gov.approval[k] += (t - gov.approval[k]) * 0.3; gov.approval[k] = Math.max(0, Math.min(100, gov.approval[k])); tot += gov.approval[k]; }
  const avg = tot / Object.keys(tg).length; gov.avg = avg;
  // conseguenze
  g.strike = g.strike || {};
  for (const k in gov.approval) {
    const a = gov.approval[k]; const members = g.survivors.filter((s) => s.faction === k).length; if (!members) continue;
    if (a < 20 && !(g.strike[k] > g.clock.t)) { g.strike[k] = g.clock.t + CFG.DAY_SECONDS; g.log(`SCIOPERO: ${FACTIONS[k].name} incrociano le braccia per un giorno!`, 'warn'); }
    else if (a < 35 && g.rng.chance(0.4)) g.log(`Proteste: ${FACTIONS[k].name} sono scontenti (${Math.round(a)}%).`, 'warn');
  }
  if (avg < 22 && g.rng.chance(0.45)) riot(g);
  gov.lowDays = avg < 14 ? gov.lowDays + 1 : 0;
  if (gov.lowDays >= 2) coup(g);
}
function riot(g) {
  const targets = [...g.buildings.values()].filter((b) => b.state === 'built' && !b.def.flat && b.def.kind !== 'road');
  let n = 0; for (let i = 0; i < 3 && targets.length; i++) { const b = targets.splice(g.rng.int(0, targets.length - 1), 1)[0]; b.hp = Math.max(1, b.hp * 0.7); n++; }
  const v = g.rng.pick(g.survivors); if (v) woundSurvivor(v, 20);
  g.log(`RIVOLTA! La folla ha danneggiato ${n} strutture e ferito qualcuno.`, 'warn');
}
function coup(g) {
  const gov = g.gov; gov.lowDays = 0;
  g.log('COLPO DI STATO! Un gruppo ha preso il potere: il governo è passato ai militari.', 'warn');
  gov.style = 'militare'; gov.tax = 0; gov.wage = 0; gov.ration = 'normale'; gov.emergency = false; gov.styleDay = g.clock.day;
  g.stock.res.food = Math.floor(g.stock.res.food * 0.7); g.stock.res.money = Math.floor(g.stock.res.money * 0.5);
  for (const k in gov.approval) gov.approval[k] = 40;
  const v = g.rng.pick(g.survivors); if (v && g.survivors.length > 1) { v.dead = 'durante il colpo di stato'; }
}
export { removeBuilding };
