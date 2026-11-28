import { RNG } from '../core/util.js';
import { spawnGroup } from './enemies.js';

export const PLACE_TYPES = {
  citta: { name: 'Città abbandonata', icon: '🏙️', danger: 3, loot: { scrap: [20, 50], wood: [5, 20], food: [10, 30], ammo: [0, 10], medicine: [0, 4], fuel: [0, 6] }, surv: 0.3, desc: 'Strade vuote e palazzi crollati. Piena di zombie ma ricca di materiali.' },
  villaggio: { name: 'Villaggio rurale', icon: '🏘️', danger: 1, loot: { food: [15, 40], wood: [10, 30], water: [10, 30] }, surv: 0.4, desc: 'Poche case di campagna, orti ormai selvatici.' },
  supermercato: { name: 'Supermercato', icon: '🛒', danger: 2, loot: { food: [40, 90], water: [20, 40], medicine: [0, 3] }, surv: 0.15, desc: 'Scaffali saccheggiati ma con ancora scorte nei magazzini.' },
  ospedale: { name: 'Ospedale', icon: '🏥', danger: 3, loot: { medicine: [8, 20], bandages: [10, 25] }, surv: 0.2, desc: 'Reparti bui. Medicine e bende, ma infetti ovunque.' },
  fabbrica: { name: 'Fabbrica', icon: '🏭', danger: 3, loot: { scrap: [30, 60], iron: [8, 20], gears: [3, 8], fuel: [2, 8] }, surv: 0.1, desc: 'Macchinari arrugginiti: metallo, ferro e ingranaggi.' },
  miniera: { name: 'Miniera abbandonata', icon: '⛏️', danger: 3, loot: { iron: [15, 35], ore: [10, 25], stone: [20, 40], gears: [2, 6] }, surv: 0.05, desc: 'Gallerie profonde. Minerali preziosi e qualcosa di strano nel buio.' },
  foresta: { name: 'Foresta', icon: '🌲', danger: 2, loot: { wood: [40, 90], food: [10, 25] }, surv: 0.1, desc: 'Fitta e silenziosa: legname e selvaggina.' },
  base: { name: 'Base militare', icon: '🪖', danger: 4, loot: { weapons: [1, 3], ammo: [20, 45], medicine: [2, 6], iron: [5, 15] }, surv: 0.2, desc: 'Cancelli divelti e bunker. Armi, munizioni, e chi le custodisce.' },
  insediamento: { name: 'Insediamento', icon: '⛺', danger: 1, loot: {}, surv: 0, desc: '' },
};
export const SETTLE_KINDS = {
  villaggio: { name: 'Villaggio agricolo', icon: '🏡', produces: ['wood', 'food'], needs: ['medicine', 'scrap', 'gears'], pop: 24, money: 120, def: 3, desc: 'Comunità di contadini e boscaioli. Molto legname, poche medicine.' },
  mercato: { name: 'Mercato commerciale', icon: '🏪', produces: [], needs: [], pop: 40, money: 600, def: 4, desc: 'Crocevia di carovane: compra e vende un po\' di tutto.' },
  fortezza: { name: 'Città fortificata', icon: '🏰', produces: ['weapons', 'ammo'], needs: ['scrap', 'medicine', 'food'], pop: 60, money: 320, def: 9, desc: 'Mura alte e arsenale: armi in cambio di metalli e medicine.' },
  industriale: { name: 'Insediamento industriale', icon: '🏗️', produces: ['gears', 'iron', 'scrap'], needs: ['food', 'water', 'medicine'], pop: 45, money: 260, def: 5, desc: 'Officine sempre accese: ingranaggi in cambio di cibo.' },
  porto: { name: 'Porto', icon: '⚓', produces: ['food', 'fuel'], needs: ['wood', 'stone', 'gears'], pop: 35, money: 230, def: 4, desc: 'Pesca e carburante recuperato dalle navi.' },
};
// [tipo, nome, distanza km, sottotipo insediamento]
const SPECS = [
  ['villaggio', 'Pian dei Prati', 3.5], ['foresta', 'Bosco della Lupa', 4.5], ['supermercato', 'Ipermercato Aurora', 6],
  ['citta', 'Valmora', 9], ['fabbrica', 'Tessitura Riva', 11], ['ospedale', 'Ospedale San Luca', 12], ['insediamento', 'Valle Verde', 13, 'villaggio'],
  ['miniera', 'Miniera del Corvo', 16], ['insediamento', 'Crocevia', 18, 'mercato'], ['supermercato', 'Centro Orione', 20], ['insediamento', 'Ferrovia', 22, 'industriale'],
  ['foresta', 'Foresta Nera', 24], ['base', 'Base Aeronautica Zeta', 26], ['citta', 'Nuova Brenta', 28], ['villaggio', 'Borgo Sassi', 30],
  ['insediamento', 'Forte Aquila', 33, 'fortezza'], ['fabbrica', 'Raffineria Nord', 35], ['insediamento', 'Porto Sereno', 38, 'porto'],
];
const GOODS = ['wood', 'stone', 'scrap', 'food', 'water', 'iron', 'ore', 'gears', 'fuel', 'ammo', 'medicine', 'bandages', 'weapons'];

function makeSettlement(rng, kind) {
  const k = SETTLE_KINDS[kind], stock = {};
  for (const r of GOODS) stock[r] = rng.int(4, 22);
  for (const r of k.produces) stock[r] = rng.int(90, 170);
  for (const r of k.needs) stock[r] = rng.int(0, 6);
  if (kind === 'mercato') for (const r of GOODS) stock[r] = rng.int(30, 70);
  return { kind, relation: 0, contact: false, state: 'attivo', pop: k.pop, stock, produces: [...k.produces], needs: [...k.needs], money: k.money, alliance: false, war: false, crisis: null, blockedUntil: 0, deal: null, trades: 0, def: k.def };
}
export function makePlace(rng, id, type, name, dist, skind) {
  const T = PLACE_TYPES[type], ang = rng.float(0, Math.PI * 2);
  const loot = {}; for (const r in T.loot) loot[r] = rng.int(T.loot[r][0], T.loot[r][1]);
  const p = { id, type, name, dist: Math.round(dist * 10) / 10, x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, desc: T.desc, danger: Math.max(1, Math.min(5, T.danger + (dist > 28 ? 1 : 0))), max: { ...loot }, pool: { ...loot }, discovered: false, visited: 0, secured: 0, survChance: T.surv, settlement: null, ruined: false, hidden: false };
  if (type === 'insediamento') { p.settlement = makeSettlement(rng, skind); p.skind = skind; p.desc = SETTLE_KINDS[skind].desc; p.danger = 1; }
  return p;
}
export function generatePlaces(seed) {
  const rng = new RNG((seed ^ 0x51ed270b) >>> 0); const places = [];
  SPECS.forEach((sp, i) => { const p = makePlace(rng, i + 1, sp[0], sp[1], sp[2] * rng.float(0.9, 1.12), sp[3]); if (i < 3) p.discovered = true; places.push(p); });
  // dispone gli angoli in modo ben distribuito
  places.forEach((p, i) => { const ang = i * 2.39996 + rng.float(-0.2, 0.2); p.x = Math.cos(ang) * p.dist; p.y = Math.sin(ang) * p.dist; });
  return places;
}
export const placeDanger = (g, p) => Math.max(0.5, p.danger - 0.35 * p.secured) + (p.settlement && p.settlement.blockedUntil > g.clock.day ? 1 : 0) + (p.settlement && p.settlement.state === 'conquistato' ? 2 : 0);
export const travelHours = (p) => p.dist / 4;
export function discover(g, p, how) {
  if (p.discovered || p.hidden) return false; p.discovered = true;
  g.log(`Nuova località scoperta: ${p.name} (${PLACE_TYPES[p.type].name}, ${p.dist} km)${how ? ' — ' + how : ''}.`, 'ok'); g.bus.emit('discover', p); return true;
}
export function discoverNear(g, from, n = 1, radius = 16) {
  const c = g.places.filter((p) => !p.discovered && !p.hidden && Math.hypot(p.x - from.x, p.y - from.y) < radius).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  let k = 0; for (const p of c) { if (k >= n) break; if (discover(g, p, 'trovata durante il viaggio')) k++; } return k;
}

// ---- evoluzione giornaliera del mondo esterno ----
export function worldDaily(g) {
  const day = g.clock.day, rng = g.rng;
  for (const p of g.places) {
    if (p.ruined && !p.settlement) { /* niente */ }
    for (const r in p.max) if (p.pool[r] < p.max[r]) p.pool[r] = Math.min(p.max[r], p.pool[r] + p.max[r] * 0.025);
    const s = p.settlement; if (!s || s.state === 'distrutto') continue;
    const known = p.discovered;
    // produzione e consumo
    for (const r of s.produces) s.stock[r] = Math.min(260, s.stock[r] + rng.int(3, 9));
    for (const r of GOODS) if (!s.produces.includes(r)) s.stock[r] = Math.max(0, s.stock[r] - (s.needs.includes(r) ? rng.int(1, 3) : rng.chance(0.3) ? 1 : 0));
    s.money = Math.min(900, s.money + rng.int(2, 8));
    if (s.deal && s.deal.until < day) s.deal = null;
    if (s.crisis && s.crisis.until < day) { if (s.crisis.type === 'carestia' && s.stock.food < 20) s.pop = Math.max(8, s.pop - rng.int(2, 5)); s.crisis = null; if (known && s.contact) g.log(`${p.name}: la crisi è finita.`, 'info'); }
    // crisi
    if (!s.crisis && s.state === 'attivo') {
      if (s.stock.food < 6 && rng.chance(0.3)) { s.crisis = { type: 'carestia', until: day + 9 }; if (known) g.log(`${p.name} è in carestia: ha bisogno di cibo.`, 'warn'); }
      else if (rng.chance(0.015)) { s.crisis = { type: 'epidemia', until: day + 8 }; if (known) g.log(`Epidemia a ${p.name}: servono medicine.`, 'warn'); }
    }
    if (s.state === 'attivo') {
      // assedio
      if (rng.chance(0.028)) {
        const force = rng.int(3, 12) * (1 + day / 60);
        if (force > s.def * (s.alliance ? 1.4 : 1) * rng.float(0.6, 1.5)) {
          if (rng.chance(0.65)) { s.state = 'conquistato'; s.war = true; s.relation = -70; s.alliance = false; p.danger = Math.max(p.danger, 3); p.max = { weapons: 1, ammo: 25 }; p.pool = { weapons: 1, ammo: 25 }; g.log(`${p.name} è stata conquistata da un gruppo ostile!${known ? ' I commerci sono interrotti.' : ''}`, 'warn'); }
          else { s.state = 'distrutto'; p.ruined = true; p.danger = 2; p.max = { scrap: 30, food: 10 }; p.pool = { scrap: 30, food: 10 }; g.log(`${p.name} è stata distrutta.`, 'warn'); }
        } else if (known) g.log(`${p.name} ha respinto un attacco.`, 'info');
      }
      if (rng.chance(0.04)) { s.blockedUntil = day + rng.int(3, 8); if (known && s.contact) g.log(`Strade bloccate verso ${p.name}: i viaggi sono più rischiosi.`, 'warn'); }
      if (rng.chance(0.05) && !s.deal) { const r = rng.pick(GOODS); s.deal = { res: r, until: day + 6 }; s.stock[r] += rng.int(30, 60); if (known && s.contact) g.log(`Occasione commerciale a ${p.name}: ${r} a prezzi scontati per qualche giorno.`, 'ok'); }
      if (s.alliance) { s.relation = Math.max(45, s.relation - 0.3); if (rng.chance(0.05)) { const r = rng.pick(s.produces.length ? s.produces : GOODS), n = rng.int(6, 18); g.stock.add(r, n); g.log(`L'alleato ${p.name} ti invia aiuti: +${n} ${r}.`, 'ok'); } }
    }
    if (s.state === 'conquistato' || s.war) { if (rng.chance(0.07) && p.dist < 30) { spawnGroup(g, 'raider', rng.int(3, 6), `Razziatori da ${p.name} attaccano il rifugio!`); g.recentRaid = day; } }
    s.relation = Math.max(-100, Math.min(100, s.relation));
  }
  // alleanze tra insediamenti
  const act = g.places.filter((p) => p.settlement && p.settlement.state === 'attivo' && !p.settlement.war);
  if (act.length > 1 && rng.chance(0.03)) { const a = rng.pick(act), b = rng.pick(act); if (a !== b) { a.settlement.def += 1; b.settlement.def += 1; if (a.discovered && b.discovered) g.log(`${a.name} e ${b.name} hanno stretto un'alleanza.`, 'info'); } }
  // nuovi insediamenti
  if (rng.chance(0.06) && g.places.length < 30) {
    const kind = rng.pick(['villaggio', 'porto', 'industriale', 'mercato']); const dist = rng.float(8, 40);
    const p = makePlace(rng, g.places.length + 1, 'insediamento', rng.pick(['Nuova Speranza', 'Colle Alto', 'Fonte Chiara', 'Ponte Rotto', 'Campo Base', 'Riva Lunga', 'San Lorenzo']) + ' ' + rng.pick(['II', 'Nord', 'Est', 'Sud', 'Alta']), dist, kind);
    g.places.push(p); g.log('Voci di un nuovo insediamento di superstiti nelle terre esterne...', 'info');
  }
  g.tradeVolume = (g.tradeVolume || 0) * 0.9;
}
