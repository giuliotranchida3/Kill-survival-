import { CFG } from '../data/config.js';
import { CROPS } from '../data/crops.js';
import { T } from './world.js';
import { addTask, hasTaskFor } from './tasks.js';

const DAY = CFG.DAY_SECONDS, HOUR = CFG.HOUR_S;
export const SEASON_TEMP = [0.9, 1.1, 0.7, 0];
export const fieldArea = (b) => b.w * b.h;
export const waterNeed = (b) => Math.ceil(fieldArea(b) * 0.5);

export function initField(g, b) {
  let soil = 0, n = 0;
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    const t = g.world.terrain[g.world.idx(x, y)];
    soil += t === T.GRASS ? 1 : t === T.DIRT ? 0.82 : t === T.SAND ? 0.5 : 0.4; n++;
  }
  b.field = { crop: null, stage: 'empty', growth: 0, water: 0.5, soil: Math.round((soil / n) * 100) / 100, stress: 0, blight: false };
}

export function fieldStatus(g, b) {
  const f = b.field, c = f.crop && CROPS[f.crop]; if (!c) return 'Nessuna coltura scelta';
  const season = g.clock.season;
  switch (f.stage) {
    case 'empty': return 'Da preparare (aratura)';
    case 'prepared': return c.seasons.includes(season) ? 'Pronto per la semina' : 'In attesa della stagione giusta';
    case 'growing': return f.growth < 0.12 ? 'Semina germogliante' : f.water <= 0.2 ? 'Assetato! Serve irrigazione' : f.blight ? 'Cresce (malattia)' : 'In crescita';
    case 'ready': return 'Pronto per il raccolto';
  }
  return '';
}

// aggiorna la crescita e l'umidità dei campi (continuo)
export function updateFields(g, dt) {
  const season = g.clock.season, w = g.weather;
  for (const b of g.buildings.values()) {
    if (!b.def.field || b.state !== 'built') continue;
    const f = b.field; if (!f) continue;
    if (w.type === 'rain' && w.precip > 0.3) f.water = Math.min(1, f.water + (dt / HOUR) * 0.9 * w.precip);
    if (f.stage !== 'growing') continue;
    const c = CROPS[f.crop]; if (!c) { f.stage = 'empty'; continue; }
    f.water = Math.max(0, f.water - (dt / DAY) * c.water);
    const temp = season === 3 ? (c.hardy ? 0.25 : 0) : SEASON_TEMP[season];
    const wet = f.water > 0.2 ? 1 : 0.2;
    if (f.water <= 0.2) f.stress = Math.min(1, f.stress + dt / (c.days * DAY));
    f.growth += (dt / (c.days * DAY)) * temp * wet * (f.blight ? 0.6 : 1);
    if (f.growth >= 1) { f.growth = 1; f.stage = 'ready'; g.log(`${c.name}: raccolto pronto in un campo.`, 'ok'); }
  }
}

// eventi orari: gelo, malattie
export function fieldsHourly(g) {
  const season = g.clock.season;
  if (g.lastSeason !== season) {
    if (season === 3 && g.lastSeason !== undefined) {
      let lost = 0;
      for (const b of g.buildings.values()) if (b.def.field && b.field && b.field.stage === 'growing' && !CROPS[b.field.crop].hardy) { b.field.stage = 'empty'; b.field.growth = 0; b.field.stress = 0; lost++; }
      if (lost) g.log(`Il gelo invernale ha distrutto le colture di ${lost} camp${lost > 1 ? 'i' : 'o'}!`, 'warn');
      else g.log('È arrivato l\'inverno: solo le colture resistenti crescono.', 'info');
    }
    g.lastSeason = season;
  }
  for (const b of g.buildings.values()) {
    const f = b.def.field && b.state === 'built' && b.field; if (!f || f.stage !== 'growing' || f.blight || f.water < 0.5) continue;
    if (g.rng.chance(0.035 / 24)) { f.blight = true; g.log(`Malattia in un campo di ${CROPS[f.crop].name.toLowerCase()}: il raccolto sarà ridotto.`, 'warn'); }
  }
}

// crea automaticamente i compiti necessari
export function ensureTasks(g) {
  const season = g.clock.season;
  for (const b of g.buildings.values()) {
    if (b.state !== 'built' || b.demolish) continue;
    if (b.def.field && b.field && b.field.crop) {
      if (hasTaskFor(g, b.id)) continue;
      const f = b.field, c = CROPS[f.crop], k = fieldArea(b) / 12;
      const base = { bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, prio: 3, skill: 'agricoltura', maxW: 2 };
      if (f.stage === 'empty') addTask(g, { ...base, type: 'prepare', total: Math.max(6, c.prep * k) });
      else if (f.stage === 'prepared' && c.seasons.includes(season)) addTask(g, { ...base, type: 'sow', total: Math.max(5, c.sow * k) });
      else if (f.stage === 'growing' && f.water < 0.35 && g.stock.get('water') >= waterNeed(b)) addTask(g, { ...base, type: 'water', total: 8 * k + 2 });
      else if (f.stage === 'ready') addTask(g, { ...base, type: 'harvest', total: Math.max(6, c.harvest * k), prio: 4 });
    }
    const pr = b.def.produce;
    if (pr && g.stock.get(pr.res) < g.stock.capOf(pr.res) * 0.85 && !hasTaskFor(g, b.id, 'produce'))
      addTask(g, { type: 'produce', bid: b.id, x: b.x, y: b.y, w: b.w, h: b.h, total: pr.time, prio: g.stock.get(pr.res) < 25 ? 4 : 1, skill: 'costruzione', maxW: 1 });
  }
}

export function finishFarmTask(g, t, b, s) {
  const f = b.field;
  switch (t.type) {
    case 'prepare': f.stage = 'prepared'; break;
    case 'sow': f.stage = 'growing'; f.growth = 0; f.stress = 0; f.blight = false; break;
    case 'water': { const n = waterNeed(b); if (g.stock.get('water') >= n) { g.stock.res.water -= n; f.water = 1; } break; }
    case 'harvest': {
      const c = CROPS[f.crop]; const skill = s ? (s.skills.agricoltura || 0) : 0;
      let n = fieldArea(b) * c.yield * f.soil * (1 + 0.06 * skill) * (f.blight ? 0.55 : 1) * (1 - f.stress * 0.5);
      n = Math.max(1, Math.round(n));
      const a = g.stock.add('food', n);
      g.log(`Raccolto: ${c.name} (+${a} pasti)${a < n ? ' — magazzino pieno, parte è andata persa' : ''}.`, a < n ? 'warn' : 'ok');
      f.stage = 'empty'; f.growth = 0; f.stress = 0; f.blight = false;
      break;
    }
  }
}
