import { CFG } from '../data/config.js';
import { lvStats } from '../data/buildings.js';
import { addTask, hasTaskFor } from './tasks.js';

export const needsCare = (s) => (s.wound > 12 && !s.bandaged) || s.infected || (s.sick && s.illness);
export const infirmaries = (g) => [...g.buildings.values()].filter((b) => b.type === 'infirmary' && b.state === 'built' && !b.broken);
export const capacityOf = (b) => lvStats(b.def, b.level).patients || 0;
export function patientsOf(g, b) { return g.survivors.filter((s) => s.patientOf === b.id); }

// cerca un'infermeria con un letto libero
export function findInfirmary(g, s) {
  let best = null, bd = 1e9;
  for (const b of infirmaries(g)) {
    if (patientsOf(g, b).length >= capacityOf(b)) continue;
    const d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y); if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// compiti di cura per i pazienti ricoverati
export function ensureTreat(g) {
  for (const b of infirmaries(g)) {
    for (const p of patientsOf(g, b)) {
      if (!p.inside) continue;
      if (!needsCare(p)) { if (p.health > 55) p.discharge = true; continue; }
      if (hasTaskFor(g, b.id, 'treat')) { /* un compito per infermeria */ }
      const open = [...g.tasks.values()].some((t) => t.type === 'treat' && t.pid === p.id); if (open) continue;
      const canBandage = p.wound > 12 && !p.bandaged && g.stock.get('bandages') >= 1;
      const canMed = (p.infected || (p.sick && p.illness)) && g.stock.get('medicine') >= 1;
      if (!canBandage && !canMed) continue;
      addTask(g, { type: 'treat', pid: p.id, bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: 10, prio: 4, skill: 'medicina', needSkill: 'medicina', maxW: 1 });
    }
  }
}

export function finishTreat(g, t, doc) {
  const p = g.survivorById(t.pid); if (!p) return;
  const sk = doc ? doc.skills.medicina || 0 : 0;
  let did = [];
  if (p.wound > 12 && !p.bandaged && g.stock.get('bandages') >= 1) { g.stock.res.bandages -= 1; p.wound *= Math.max(0.15, 0.45 - 0.03 * sk); p.bandaged = true; did.push('ferita fasciata'); }
  if ((p.infected || (p.sick && p.illness)) && g.stock.get('medicine') >= 1) {
    g.stock.res.medicine -= 1;
    if (p.infected) { p.infected = false; did.push('infezione curata'); }
    if (p.sick) { p.sick = false; p.illness = null; p.sickT = 0; did.push('malattia curata'); }
    p.health = Math.min(100, p.health + 12);
  }
  if (did.length) g.log(`${doc ? doc.first : 'Un medico'} ha curato ${p.first} ${p.last}: ${did.join(', ')}.`, 'ok');
}

export function woundSurvivor(s, amount) { s.wound = Math.min(100, (s.wound || 0) + amount); s.bandaged = false; }
export function infect(g, s, illness) { if (s.sick) return false; s.sick = true; s.sickT = 0; s.illness = illness; return true; }

// contagio giornaliero tra persone che dormono nello stesso edificio
export function spreadIllness(g) {
  const sickByBed = new Map();
  for (const s of g.survivors) if (s.sick && s.illness === 'influenza' && s.bed) sickByBed.set(s.bed.b, true);
  for (const s of g.survivors) if (!s.sick && s.bed && sickByBed.get(s.bed.b) && g.rng.chance(0.3)) { infect(g, s, 'influenza'); g.log(`${s.first} ${s.last} ha preso l'influenza.`, 'warn'); }
}
export { CFG };
