import { RES } from '../data/buildings.js';
import { createSurvivor, fullName } from './survivors.js';
import { PLACE_TYPES, worldDaily } from './worldmap.js';

export const TRADE_GOODS = ['wood', 'stone', 'scrap', 'food', 'water', 'iron', 'ore', 'gears', 'fuel', 'ammo', 'medicine', 'bandages', 'weapons'];
// prezzo unitario: side 'buy' = quanto paghi tu, 'sell' = quanto ti pagano
export function priceOf(g, place, res, side) {
  const s = place.settlement, base = RES[res].price; let m = 1;
  if (s.produces.includes(res)) m = side === 'buy' ? 0.62 : 0.55; else if (s.needs.includes(res)) m = side === 'buy' ? 1.7 : 1.45; else m = side === 'buy' ? 1.1 : 0.85;
  if (s.crisis && ((s.crisis.type === 'carestia' && res === 'food') || (s.crisis.type === 'epidemia' && (res === 'medicine' || res === 'bandages')))) m *= side === 'buy' ? 2.2 : 2.4;
  if (s.deal && s.deal.res === res && side === 'buy') m *= 0.6;
  const scarcity = s.stock[res] < 8 ? 1.25 : s.stock[res] > 120 ? 0.85 : 1;
  m *= side === 'buy' ? scarcity : 1 / scarcity;
  const rel = 1 - Math.max(-60, Math.min(80, s.relation)) / 400;   // relazioni migliori = prezzi più equi
  m *= side === 'buy' ? rel : 2 - rel; if (s.alliance) m *= side === 'buy' ? 0.9 : 1.1;
  return Math.max(1, Math.round(base * m * 10) / 10);
}
export const canTrade = (g, p) => { const s = p.settlement; return !!s && s.state === 'attivo' && !s.war && s.contact; };

// esegue uno scambio: sells {res:n} (merci tue), buys {res:n} (richieste) con un budget; restituisce il resoconto
export function executeTrade(g, place, sells, buys, budget) {
  const s = place.settlement, rep = { earned: 0, spent: 0, sold: {}, bought: {}, budget };
  let money = budget;
  for (const r in sells) {
    let n = Math.floor(sells[r] || 0); if (n <= 0) continue;
    const pr = priceOf(g, place, r, 'sell'); const afford = Math.floor(s.money / pr); n = Math.min(n, afford, 200 - Math.min(200, Math.floor(s.stock[r] * 0))); if (n <= 0) continue;
    const gain = Math.round(pr * n); s.money -= gain; s.stock[r] += n; money += gain; rep.earned += gain; rep.sold[r] = n;
  }
  for (const r in buys) {
    let n = Math.floor(buys[r] || 0); if (n <= 0) continue;
    const pr = priceOf(g, place, r, 'buy'); n = Math.min(n, Math.floor(s.stock[r]), Math.floor(money / pr)); if (n <= 0) continue;
    const cost = Math.round(pr * n); s.stock[r] -= n; s.money += cost; money -= cost; rep.spent += cost; rep.bought[r] = n;
  }
  rep.moneyLeft = money; const vol = rep.earned + rep.spent;
  s.trades++; s.relation = Math.min(100, s.relation + Math.min(8, vol / 45)); g.tradeVolume = (g.tradeVolume || 0) + vol;
  return rep;
}
export function describeTrade(rep) {
  const f = (o) => Object.entries(o).map(([k, v]) => `${v} ${RES[k].name.toLowerCase()}`).join(', ') || 'nulla';
  return `venduto: ${f(rep.sold)} (+${rep.earned}🪙); comprato: ${f(rep.bought)} (−${rep.spent}🪙)`;
}

// ---- diplomazia ----
export function sendAid(g, place, give) {
  const s = place.settlement; if (!s || !s.contact) return { ok: false, reason: 'Nessun contatto con questo insediamento.' };
  if (!g.stock.has(give)) return { ok: false, reason: 'Risorse insufficienti.' };
  let value = 0; g.stock.spend(give);
  for (const r in give) { s.stock[r] += give[r]; value += give[r] * RES[r].price; }
  let bonus = 1;
  if (s.crisis && ((s.crisis.type === 'carestia' && (give.food || 0) >= 30) || (s.crisis.type === 'epidemia' && (give.medicine || 0) >= 4))) { s.crisis = null; bonus = 2.2; g.log(`I tuoi aiuti hanno salvato ${place.name} dalla crisi!`, 'ok'); }
  s.relation = Math.min(100, s.relation + Math.min(22, (value / 18) * bonus)); if (s.state === 'conquistato') return { ok: true };
  g.log(`Aiuti inviati a ${place.name}: i rapporti migliorano.`, 'ok'); return { ok: true };
}
export function proposeAlliance(g, place) {
  const s = place.settlement;
  if (!s || !s.contact || s.state !== 'attivo') return { ok: false, reason: 'Non è possibile.' };
  if (s.war) return { ok: false, reason: 'Siete in guerra.' };
  if (s.alliance) return { ok: false, reason: 'Siete già alleati.' };
  if (s.relation < 55) return { ok: false, reason: 'I rapporti devono essere almeno a 55.' };
  if (g.stock.get('money') < 150) return { ok: false, reason: 'Servono 150 monete di dote.' };
  g.stock.res.money -= 150; s.alliance = true; s.relation = Math.max(s.relation, 70); g.log(`Alleanza stretta con ${place.name}!`, 'ok'); return { ok: true };
}
export function declareWar(g, place) {
  const s = place.settlement; if (!s) return { ok: false };
  s.war = true; s.alliance = false; s.relation = -100; g.log(`Hai dichiarato guerra a ${place.name}.`, 'warn'); return { ok: true };
}
export function makePeace(g, place) {
  const s = place.settlement; if (!s || !s.war) return { ok: false, reason: 'Non siete in guerra.' };
  if (s.state === 'conquistato') return { ok: false, reason: 'Chi la controlla non vuole trattare.' };
  if (g.stock.get('money') < 100) return { ok: false, reason: 'Servono 100 monete per la pace.' };
  g.stock.res.money -= 100; s.war = false; s.relation = -10; g.log(`Pace con ${place.name}.`, 'ok'); return { ok: true };
}
export function recruit(g, place) {
  const s = place.settlement;
  if (!s || !s.contact || s.state !== 'attivo' || s.war) return { ok: false, reason: 'Non disponibile.' };
  if (s.relation < 30) return { ok: false, reason: 'I rapporti devono essere almeno a 30.' };
  if (s.pop < 12) return { ok: false, reason: 'Non hanno persone da cedere.' };
  if (g.stock.get('money') < 60) return { ok: false, reason: 'Servono 60 monete.' };
  g.stock.res.money -= 60; s.pop -= 1; g.pending.push({ type: 'recruit', t: g.clock.t + 420 * 0.8, place: place.id }); g.log(`Un volontario da ${place.name} è in cammino verso il rifugio.`, 'info'); return { ok: true };
}
export function emissaryEffect(g, place, gift) {
  const s = place.settlement; if (!s) return;
  s.contact = true; let v = 6; for (const r in gift) v += gift[r] * RES[r].price / 10;
  s.relation = Math.min(100, s.relation + Math.min(28, v)); g.log(`L'emissario ha migliorato i rapporti con ${place.name} (${Math.round(s.relation)}).`, 'ok');
}
export { PLACE_TYPES, worldDaily, createSurvivor, fullName };
