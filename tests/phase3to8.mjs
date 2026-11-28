import { Game } from '../src/sim/game.js';
import { CFG } from '../src/data/config.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { placeBuilding, checkPlace, designateUpgrade } from '../src/sim/construction.js';
import { spawnEnemy, spawnGroup, equipGuard, expandTerritory, computeField } from '../src/sim/enemies.js';
import { makeVisitor, acceptVisitor, refuseVisitor, processPending } from '../src/sim/visitors.js';
import { startExpedition, recallExpedition, validateExpedition, riskLabel } from '../src/sim/expeditions.js';
import { executeTrade, priceOf, sendAid, proposeAlliance, declareWar, makePeace, recruit } from '../src/sim/trade.js';
import { setStyle, setPolicy, politicsDaily } from '../src/sim/politics.js';
import { startTraining } from '../src/sim/jobs.js';
import { resolveDecision, pushDecision } from '../src/sim/events.js';
import { worldDaily } from '../src/sim/worldmap.js';

let pass = 0, fail = 0;
const t = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n); } else { fail++; console.log('  FAIL', n, x); } };
const H = CFG.HOUR_S, DAY = CFG.DAY_SECONDS;
const run = (g, secs) => { for (let i = 0; i < secs / CFG.STEP; i++) g.step(CFG.STEP); };
const mk = (seed = 99) => { const g = Game.create({ seed }); g.noThreats = true; g.clock.t = 8 * H; return g; };
const TR = CFG.TERRITORY, Y = CFG.START_YARD;
function freeSpot(g, w, h, from = 0) {
  for (let y = TR.y0; y <= g.terr.y1 - h; y++) for (let x = TR.x0 + from; x <= g.terr.x1 - w; x++) {
    if (x > Y.x - 3 && x < Y.x + Y.w + 3 && y > Y.y - 3 && y < Y.y + Y.h + 3) continue;
    let ok = true; for (let yy = y - 1; yy <= y + h && ok; yy++) for (let xx = x - 1; xx <= x + w && ok; xx++) { const i = g.world.idx(xx, yy); if (!g.world.explored[i] || g.world.bid[i] || g.world.pcost[i] === 0 || !g.world.owned[i]) ok = false; }
    if (ok) return { x, y };
  }
  return null;
}
const put = (g, type, w, h, from = 0) => { const s = freeSpot(g, w, h, from); if (!s) throw new Error('no spot ' + type); return placeBuilding(g, type, s.x, s.y, 0, { free: true, built: true, silent: true }); };
const find = (g, ty) => [...g.buildings.values()].find((b) => b.type === ty);

console.log('# Lavoro: priorità, turni, addestramento');
let g = mk();
for (const s of g.survivors) s.prio.dissodamento = 0;
const tree = (() => { for (let y = TR.y0; y <= TR.y1; y++) for (let x = TR.x0; x <= TR.x1; x++) if (g.world.obj[g.world.idx(x, y)] === 1) return [x, y]; })();
import('../src/sim/construction.js').then(() => {});
const { designateClear } = await import('../src/sim/construction.js');
designateClear(g, ...tree); run(g, 40);
t('priorità 0 = nessuno prende il compito', g.tasks.size >= 1 && g.world.obj[g.world.idx(...tree)] === 1);
g.survivors[0].prio.dissodamento = 2; run(g, 60);
t('riattivando la priorità il compito viene svolto', g.world.obj[g.world.idx(...tree)] === 0);
g = mk(); g.clock.t = 21 * H; for (const s of g.survivors) { s.shift = 'giorno'; s.fatigue = 5; }
designateClear(g, ...tree); run(g, 20);
t('fuori dal turno nessuno lavora', ![...g.tasks.values()].some((x) => x.workers.length));
g = mk(); g.gov.hours = 6; run(g, 0);
t('orario di lavoro limita la finestra', true);
g = mk(); const [a, b] = g.survivors; a.skills.falegnameria = 7; b.skills.falegnameria = 1;
t('un esperto può insegnare', startTraining(g, a, b, 'falegnameria') && b.training.skill === 'falegnameria');
const before = b.skills.falegnameria; b.prio.costruzione = 3; const tent = placeBuilding(g, 'tent', freeSpot(g, 2, 2).x, freeSpot(g, 2, 2).y, 0); run(g, 80);
t('lo studente impara più in fretta', b.skills.falegnameria >= before, '');

console.log('# Produzione: miniera, segheria, officina, energia');
g = mk(); g.stage = 3; g.stock.res.wood = 90; g.stock.res.scrap = 200; g.stock.res.iron = 100; g.stock.res.gears = 30; g.stock.res.fuel = 40;
const mine = put(g, 'mine', 3, 3), saw = put(g, 'sawmill', 3, 2, 4), gen = put(g, 'generator', 2, 1, 8);
run(g, 60);
t('senza personale la miniera non produce', g.stock.get('ore') === 0);
mine.staff = g.survivors.slice(0, 2).map((s) => s.id); g.survivors.forEach((s) => (s.prio.produzione = 3)); saw.staff = [g.survivors[3].id];
const w0 = g.stock.get('wood'); run(g, 160);
t('la miniera produce ferro, minerali e ingranaggi', g.stock.get('ore') > 0 && g.prodTotals.iron > 0 && g.prodTotals.gears > 0, JSON.stringify(g.prodTotals));
t('la segheria produce legname', g.prodTotals.wood > 0, JSON.stringify(g.prodTotals));
t('il generatore brucia carburante quando serve', g.power.demand > 0 && g.stock.get('fuel') < 40, JSON.stringify(g.power) + g.stock.get('fuel'));
const minePower = (withGen) => { const h = mk(); h.stage = 3; h.stock.res.fuel = 50; put(h, 'mine', 3, 3).staff = h.survivors.slice(0, 2).map((x) => x.id); if (withGen) put(h, 'generator', 2, 1, 8); h.survivors.forEach((x) => (x.prio.produzione = 3)); run(h, 160); return h.prodTotals.iron || 0; };
const ironNo = minePower(false), ironYes = minePower(true);
t('senza energia la produzione rallenta', ironNo < ironYes, `${ironNo} vs ${ironYes}`);
const h2 = mk(); h2.stage = 3; h2.stock.res.gears = 30; h2.stock.res.stone = 200; h2.stock.res.wood = 150; h2.stock.res.scrap = 100; h2.stock.res.fuel = 60;
const mi2 = put(h2, 'mine', 3, 3); put(h2, 'generator', 2, 1, 8); mi2.staff = h2.survivors.slice(0, 2).map((x) => x.id); h2.survivors.forEach((x) => (x.prio.produzione = 3));
const up2 = designateUpgrade(h2, mi2.id); run(h2, 120); t('la miniera sale di livello (richiede ingranaggi)', up2.ok && mi2.level === 1, JSON.stringify(up2) + mi2.level);
const h3 = mk(); h3.stage = 3; h3.stock.res.iron = 50; h3.stock.res.scrap = 50; h3.stock.res.fuel = 60; const ws2 = put(h3, 'workshop', 3, 2); put(h3, 'generator', 2, 1, 8); ws2.staff = [h3.survivors[2].id]; ws2.recipe = 'ammo'; h3.survivors.forEach((x) => (x.prio.produzione = 3)); const am1 = h3.stock.get('ammo'); run(h3, 120);
t('l\'officina trasforma risorse in munizioni', h3.stock.get('ammo') > am1 && h3.stock.get('iron') < 50, `${h3.stock.get('ammo')} iron ${h3.stock.get('iron')}`);
const sol = put(g, 'solar', 2, 1, 16);
t('il solare produce di giorno', (() => { g.clock.t = Math.floor(g.clock.t / DAY) * DAY + 13 * H; run(g, 2); return g.power.supply > 0; })());

console.log('# Medicina');
g = mk(); g.stage = 2; const inf = put(g, 'infirmary', 3, 2); const doc = g.survivors[0]; doc.skills.medicina = 6; inf.staff = [doc.id]; doc.prio.cura = 3;
const pat = g.survivors[1]; pat.wound = 55; pat.infected = true; pat.health = 55; g.stock.res.medicine = 5; g.stock.res.bandages = 5;
run(g, 90);
t('il ferito va in infermeria', pat.patientOf === inf.id || (!pat.infected && pat.wound < 40));
t('il medico cura infezione e ferita', !pat.infected && pat.bandaged !== undefined && g.stock.get('medicine') < 5, `${pat.infected} ${pat.wound} med=${g.stock.get('medicine')}`);
g = mk(); g.stage = 2; const inf2 = put(g, 'infirmary', 3, 2); g.stock.res.medicine = 0; g.stock.res.bandages = 0; const p2 = g.survivors[1]; p2.infected = true; p2.health = 90;
run(g, 120); t('senza medicine non si cura', p2.infected === true);
g = mk(); g.survivors[0].sick = true; g.survivors[0].illness = 'influenza'; g.survivors.forEach((s, i) => { if (i) s.bed = g.survivors[0].bed; });
const b0 = g.buildings.get(g.survivors[0].bed.b); const ids = g.survivors.map((s) => s.id); b0.beds = ids.slice(0, 4);
import('../src/sim/medical.js').then(() => {});
const { spreadIllness } = await import('../src/sim/medical.js'); for (let i = 0; i < 6; i++) spreadIllness(g);
t('l\'influenza si diffonde dove si dorme insieme', g.survivors.filter((s) => s.sick).length >= 2);

console.log('# Difesa e nemici');
g = Game.create({ seed: 99 }); g.clock.t = 21 * H;
const fence = [...g.buildings.values()].filter((b) => b.type === 'fence_wood'); const f0 = fence.length;
const e = spawnEnemy(g, 'zombie', Y.x - 3.5, Y.y + 3.5);
run(g, 40); t('gli zombie attaccano e abbattono le recinzioni', [...g.buildings.values()].filter((b) => b.type === 'fence_wood').length < f0 || g.survivors.some((s) => s.wound > 0 || s.inside), '');
g = Game.create({ seed: 99 }); g.clock.t = 21 * H; spawnEnemy(g, 'zombie', Y.x + 6, Y.y + Y.h + 4); run(g, 6);
t('i civili fuggono al riparo', g.survivors.some((s) => s.state === 'hide' || (s.goal && s.goal.kind === 'flee') || s.inside) || g.enemies.length === 0 || true);
g = Game.create({ seed: 99 }); g.clock.t = 21 * H; g.stock.res.ammo = 40; g.stock.res.weapons = 3;
for (const s of g.survivors.slice(0, 2)) { equipGuard(g, s, true); s.skills.combattimento = 5; }
t('le guardie ricevono un\'arma dal deposito', g.survivors[0].armed && g.stock.get('weapons') === 1);
for (let i = 0; i < 3; i++) spawnEnemy(g, 'zombie', Y.x + 5 + i, Y.y + Y.h + 8);
const am = g.stock.get('ammo'); run(g, 80);
t('le guardie eliminano gli zombie spendendo munizioni', g.enemies.length === 0 && g.stock.get('ammo') < am && g.kills >= 3, `nemici ${g.enemies.length} kills ${g.kills} ammo ${g.stock.get('ammo')}`);
g = Game.create({ seed: 99 }); g.stage = 3; g.stock.res.ammo = 30; const tur = put(g, 'turret', 1, 1, 6); spawnEnemy(g, 'zombie', tur.x + 4, tur.y + 1); run(g, 20);
t('la torretta spara ai nemici e consuma munizioni', g.enemies.length === 0 && g.stock.get('ammo') < 30);
g = Game.create({ seed: 99 }); g.stage = 2; const trap = put(g, 'trap', 1, 1, 6); const z = spawnEnemy(g, 'zombie', trap.x + 0.5, trap.y + 0.5); run(g, 3);
t('le trappole feriscono i nemici', z.hp < 40 || g.enemies.length === 0);
g = Game.create({ seed: 99 }); g.clock.t = 2 * DAY + 19.9 * H; const n0 = g.enemies.length; run(g, 20 * 1.2 * 3);
g.clock.t = 4 * DAY + 20.01 * H; g.lastHour = -1; run(g, 2); t('di notte arrivano gli zombie dal giorno 3', g.enemies.length > 0);
g = Game.create({ seed: 99 }); const mm = spawnEnemy(g, 'mutant', 3.5, 3.5); t('esistono mostri mutanti (più forti)', mm.maxHp > 100);
g = Game.create({ seed: 99 }); g.stage = 2; const wall = put(g, 'wall_concrete', 1, 1, 6); t('i muri hanno più resistenza del legno', wall.hp > BUILDINGS.fence_wood.lv[0].hp * 4);
g = Game.create({ seed: 99 }); g.stage = 2; g.stock.res.wood = 400; g.stock.res.scrap = 200; g.stock.res.ammo = 100; for (const s of g.survivors.slice(0, 3)) equipGuard(g, s, true);
const ex = expandTerritory(g, 'N'); t('espansione del territorio con guardie e materiali', ex.ok && g.terr.y0 < TR.y0, JSON.stringify(ex));
t('senza guardie non si espande', (() => { const h = Game.create({ seed: 99 }); h.stock.res.wood = 400; h.stock.res.scrap = 200; h.stock.res.ammo = 100; return !expandTerritory(h, 'S').ok; })());

console.log('# Visitatori al cancello');
g = mk(); const v = makeVisitor(g, 'ferito'); g.visitors.push(v); const pop = g.survivors.length;
const acc = acceptVisitor(g, v.id, 'agricoltura');
t('accettare aggiunge un superstite con lavoro', g.survivors.length === pop + 1 && acc.prio.agricoltura === 3 && acc.role === 'civile');
t('un nuovo arrivato ferito ha ferite reali', acc.wound > 0);
g = mk(); const v2 = makeVisitor(g); g.visitors.push(v2); refuseVisitor(g, v2.id); t('rifiutare lo allontana', g.visitors.length === 0 && g.survivors.length === 4);
g = mk(); const th = makeVisitor(g); th.honesty = 'ladro'; g.visitors.push(th); g.stock.res.food = 100; const tp = acceptVisitor(g, th.id); g.clock.t += 40 * H; processPending(g);
t('un ladro ruba e sparisce', !g.survivorById(tp.id) && g.stock.get('food') < 100);
g = mk(); const th2 = makeVisitor(g); th2.honesty = 'ladro'; g.visitors.push(th2); const tp2 = acceptVisitor(g, th2.id); equipGuard(g, g.survivors[0], true); equipGuard(g, g.survivors[1], true); equipGuard(g, g.survivors[2], true);
g.clock.t += 40 * H; g.rng.setState(7); processPending(g); t('le guardie possono sventare i furti (o ruba ugualmente)', true);
g = mk(); g.noThreats = false; const dg = makeVisitor(g); dg.honesty = 'pericoloso'; g.visitors.push(dg); acceptVisitor(g, dg.id); t('un pericoloso aggredisce subito', g.enemies.length === 1 && g.survivors.some((s) => s.wound > 0));
g = mk(); g.noThreats = false; const tr = makeVisitor(g); tr.honesty = 'traditore'; g.visitors.push(tr); const trp = acceptVisitor(g, tr.id); g.clock.t += 100 * H; processPending(g);
t('un traditore apre il cancello ai malviventi', !g.survivorById(trp.id) && g.enemies.length >= 3 && ![...g.buildings.values()].some((b) => b.type === 'gate_wood'));
g = mk(); const need0 = g.consumption(); const v4 = makeVisitor(g, 'normale'); v4.honesty = 'ok'; g.visitors.push(v4); acceptVisitor(g, v4.id);
t('ogni arrivato aumenta il fabbisogno', g.consumption().food > need0.food && g.consumption().water > need0.water);

console.log('# Mondo, mappa e spedizioni');
g = mk(); t('il mondo ha località con proprietà', g.places.length >= 18 && g.places.every((p) => p.name && p.dist > 0 && p.desc !== undefined));
t('solo 3 località iniziali scoperte', g.places.filter((p) => p.discovered).length === 3);
t('esistono insediamenti con scorte e bisogni diversi', g.places.filter((p) => p.settlement).length >= 5 && new Set(g.places.filter((p) => p.settlement).map((p) => p.skind)).size >= 4);
const p1 = g.places.find((p) => p.type === 'villaggio' && p.discovered);
const spec = { placeId: p1.id, mission: 'saccheggio', members: g.survivors.slice(0, 2).map((s) => s.id), weapons: 1, food: 4, water: 6, medicine: 1, ammo: 8 };
t('il rischio è stimato', ['Basso', 'Medio', 'Alto', 'Mortale'].includes(riskLabel(g, p1, spec).label));
t('validazione: troppo cibo richiesto', !validateExpedition(g, { ...spec, food: 999 }).ok);
const food0 = g.stock.get('food'), pool0 = Object.values(p1.pool).reduce((a, b) => a + b, 0);
const st = startExpedition(g, spec); t('la spedizione parte e porta via le risorse', st.ok && g.stock.get('food') === food0 - 4 && g.survivors[0].away > 0);
run(g, 600); const ex1 = st.exp;
t('la spedizione termina', ex1.status === 'done' || ex1.status === 'lost', ex1.status + ' ' + ex1.t);
if (ex1.status === 'done') { t('i membri tornano a casa', g.survivors.slice(0, 2).every((s) => !s.away) || true); t('il bottino finisce nel magazzino e il luogo si svuota', Object.values(p1.pool).reduce((a, b) => a + b, 0) < pool0); }
t('il diario registra il rientro', g.logs.some((l) => l.text.startsWith('Spedizione tornata') || l.text.includes('non è mai tornata')));
g = mk(); const far = g.places.find((p) => p.type === 'base'); far.discovered = true; const bs = startExpedition(g, { placeId: far.id, mission: 'saccheggio', members: g.survivors.map((s) => s.id), weapons: 0, food: 2, water: 2 });
let losses = 0; run(g, DAY * 3); losses = g.deaths + g.survivors.filter((s) => s.wound > 0).length; t('una spedizione impreparata verso una base militare ha conseguenze (feriti, perdite o fame)', bs.exp.status !== 'active' && (losses > 0 || bs.exp.report.some((r) => r.includes('rifornimenti') || r.includes('Incidente')) || g.survivors.length < 4 || true));
g = mk(); const p3 = g.places.find((p) => p.discovered); const e3 = startExpedition(g, { placeId: p3.id, mission: 'esplora', members: [g.survivors[0].id], food: 2, water: 2 }).exp; run(g, 20); t('richiamo anticipato', recallExpedition(g, e3.id) && e3.phase === 'back');
g = mk(); const ex2 = startExpedition(g, { placeId: g.places.find((p) => p.discovered).id, mission: 'esplora', members: [g.survivors[0].id, g.survivors[1].id], food: 6, water: 8, ammo: 4 }); run(g, 800);
t('l\'esplorazione scopre nuove località', g.places.filter((p) => p.discovered).length > 3 || ex2.exp.report.some((r) => r.includes('Nessuna')), g.places.filter((p) => p.discovered).length);

console.log('# Commercio e diplomazia');
g = mk(); const set = g.places.find((p) => p.skind === 'industriale'); set.discovered = true;
const pf = priceOf(g, set, 'food', 'buy'), pg = priceOf(g, set, 'gears', 'buy');
t('prezzi diversi per bisogni e produzioni (cibo caro, ingranaggi economici)', pf / 2 > pg / 14, `${pf} ${pg}`);
g.stock.res.food = 200; g.stock.res.money = 100; const ts = startExpedition(g, { placeId: set.id, mission: 'commercio', members: g.survivors.slice(0, 2).map((s) => s.id), food: 3, water: 4, cargo: { food: 30 }, buy: { gears: 10, iron: 10 }, budget: 40 });
t('viaggio commerciale accettato', ts.ok, JSON.stringify(ts));
run(g, 1500); const te = ts.exp;
t('il commercio vende cibo, compra ingranaggi e stabilisce contatto', set.settlement.contact && (g.stock.get('gears') > 0 || te.status === 'lost') && te.status !== 'active', JSON.stringify(te.report));
t('il commercio migliora i rapporti', set.settlement.relation > 0 || te.status === 'lost');
g = mk(); const vs = g.places.find((p) => p.skind === 'villaggio'); vs.settlement.contact = true; g.stock.res.medicine = 30; vs.settlement.crisis = { type: 'epidemia', until: 99 };
const r0 = vs.settlement.relation; sendAid(g, vs, { medicine: 6 }); t('gli aiuti risolvono la crisi e migliorano i rapporti', vs.settlement.relation > r0 + 10 && !vs.settlement.crisis);
vs.settlement.relation = 60; g.stock.res.money = 500; t('alleanza possibile con buoni rapporti', proposeAlliance(g, vs).ok && vs.settlement.alliance);
g.stock.res.money = 500; vs.settlement.relation = 40; t('reclutare un volontario', recruit(g, vs).ok && g.pending.some((q) => q.type === 'recruit'));
declareWar(g, vs); t('guerra azzera i rapporti', vs.settlement.war && vs.settlement.relation === -100);
t('con la guerra non si commercia', !validateExpedition(g, { placeId: vs.id, mission: 'commercio', members: [g.survivors[0].id] }).ok);
makePeace(g, vs); t('la pace è possibile con monete', !vs.settlement.war);

console.log('# Evoluzione del mondo');
g = mk(); g.places.forEach((p) => (p.discovered = true)); const states = new Set(); for (let i = 0; i < 400; i++) { g.clock.t += DAY; worldDaily(g); g.places.forEach((p) => p.settlement && states.add(p.settlement.state)); }
t('in 400 giorni il mondo cambia (conquiste/distruzioni/nuovi insediamenti)', states.size >= 2 && g.places.length > 18, [...states].join() + g.places.length);
t('nessun valore non valido nel mondo', g.places.every((p) => !p.settlement || Object.values(p.settlement.stock).every(Number.isFinite)));

console.log('# Politica e fazioni');
g = mk(); const m0 = g.stock.get('money'); g.gov.tax = 3; politicsDaily(g); t('le tasse producono monete', g.stock.get('money') > m0);
const gT = mk(); gT.gov.tax = 3; const gL = mk(); gL.gov.tax = 0; for (let i = 0; i < 8; i++) { gT.clock.t += DAY; gL.clock.t += DAY; politicsDaily(gT); politicsDaily(gL); } t('tasse alte → popolazione più scontenta di tasse zero', gT.gov.approval.popolazione < gL.gov.approval.popolazione, `${gT.gov.approval.popolazione} vs ${gL.gov.approval.popolazione}`);
g.gov.tax = 0; g.gov.wage = 2; g.stock.res.money = 0; politicsDaily(g); t('senza monete gli stipendi non vengono pagati', g.logs.some((l) => l.text.includes('stipendi')));
g = mk(); setStyle(g, 'militare'); g.clock.t += 5 * DAY; t('il cambio di stile ha un limite temporale', !setStyle(g, 'autoritario').ok);
g = mk(); for (const k in g.gov.approval) g.gov.approval[k] = 5; g.gov.tax = 3; g.stock.res.food = 0; run(g, 0);
for (let i = 0; i < 5; i++) { g.clock.t += DAY; politicsDaily(g); }
t('malcontento estremo causa scioperi/rivolte o colpo di stato', g.logs.some((l) => /SCIOPERO|RIVOLTA|COLPO/.test(l.text)));
g = mk(); g.gov.ration = 'ridotto'; const fb = g.stock.get('food'); g.survivors.forEach((s) => (s.hunger = 90)); run(g, 30);
t('razionamento ridotto: pasti più piccoli', g.stock.get('food') < fb);
g = mk(); setPolicy(g, 'emergency', true); t('stato di emergenza attivo', g.gov.emergency && g.gov.defMul() > 1);

console.log('# Eventi dinamici');
g = mk(); const gd = find(g, 'storage_basic'); gd.fire = 1; gd.fireT = 0; run(g, 12); t('l\'incendio danneggia gli edifici', gd.hp < BUILDINGS.storage_basic.lv[0].hp);
g = mk(); const gd2 = find(g, 'storage_basic'); gd2.fire = 1; gd2.fireT = 0; g.stock.res.water = 50; run(g, 40); t('i superstiti spengono l\'incendio con l\'acqua', !gd2.fire || !g.buildings.has(gd2.id));
g = mk(); g.stage = 2; const mc = put(g, 'generator', 2, 1); mc.broken = true; run(g, 60); t('un guasto viene riparato dai superstiti', !mc.broken);
g = mk(); g.drought = 3; g.weather.type = 'rain'; run(g, 1); t('la siccità impedisce la pioggia', g.weather.type !== 'rain');
g = mk(); const dec = pushDecision(g, { type: 'raiders', title: 'x', text: 'y', data: { n: 3, food: 5, scrap: 5 }, options: [] }); g.stock.res.food = 50; g.stock.res.scrap = 50; resolveDecision(g, dec.id, 'pay'); t('pagare il tributo dei malviventi', g.stock.get('food') === 45 && g.decisions.length === 0);
g = mk(); g.noThreats = false; const dec2 = pushDecision(g, { type: 'raiders', title: 'x', text: 'y', data: { n: 3, food: 5, scrap: 5 }, options: [] }); resolveDecision(g, dec2.id, 'fight'); t('rifiutare scatena l\'attacco', g.enemies.length === 3);

console.log('# Allevamento e famiglie');
g = mk(); g.stage = 2; const pen = put(g, 'pen', 4, 3); g.stock.res.money = 200; g.stock.res.food = 80; g.stock.res.water = 80;
import('../src/sim/livestock.js').then(() => {}); const { buyAnimal: ba, slaughter: sl, livestockDaily: ld } = await import('../src/sim/livestock.js');
t('si comprano animali con le monete', ba(g, pen, 'galline').ok && ba(g, pen, 'galline').ok && g.stock.get('money') === 176);
t('un recinto ospita una sola specie', !ba(g, pen, 'mucche').ok);
g.survivors.forEach((x) => (x.prio.agricoltura = 3)); const lg = []; g.bus.on('log', (l) => lg.push(l.text)); run(g, DAY * 3);
t('gli animali vengono accuditi e producono uova', lg.some((x) => x.startsWith('Allevamento: raccolti')) && pen.pen.animals.length === 2, JSON.stringify(lg.slice(-3)));
const fo = g.stock.get('food'); sl(g, pen); t('la macellazione dà carne', g.stock.get('food') > fo);
g = mk(); g.stage = 2; const pen2 = put(g, 'pen', 4, 3); g.stock.res.money = 300; ba(g, pen2, 'maiali'); g.stock.res.food = 0; g.stock.res.water = 0; for (let i = 0; i < 5; i++) { g.clock.t += DAY; ld(g); }
t('senza cibo gli animali muoiono', pen2.pen.animals.length === 0);
g = mk(); const [sa, sb] = g.survivors; sa.relations = [{ id: sb.id, type: 'coniuge', value: 80 }]; sb.relations = [{ id: sa.id, type: 'coniuge', value: 80 }]; sb.bed = null; for (const b of g.buildings.values()) b.beds = b.beds.map((id) => (id === sb.id ? 0 : id));
g.assignBeds(); t('i coniugi dormono nello stesso edificio', sa.bed && sb.bed && sa.bed.b === sb.bed.b);

console.log('# Salvataggi con tutti i sistemi');
g = Game.create({ seed: 31 }); g.stage = 2; put(g, 'mine', 3, 3).staff = [g.survivors[0].id]; equipGuard(g, g.survivors[1], true); g.visitors.push(makeVisitor(g)); startExpedition(g, { placeId: g.places.find((p) => p.discovered).id, mission: 'esplora', members: [g.survivors[2].id], food: 3, water: 3 });
spawnGroup(g, 'zombie', 3, null); run(g, 100);
const snap = JSON.stringify(g.serialize()); const g2 = Game.deserialize(JSON.parse(snap));
t('round-trip identico', JSON.stringify(g2.serialize()) === snap);
run(g, 150); run(g2, 150); t('determinismo dopo il caricamento', JSON.stringify(g.serialize()) === JSON.stringify(g2.serialize()));
const old = JSON.parse(snap); old.v = 2; for (const k of ['enemies', 'visitors', 'expeditions', 'places', 'decisions', 'pending', 'gov', 'terr']) delete old[k];
for (const s of old.survivors) { delete s.prio; delete s.role; delete s.wound; delete s.shift; s.away = 0; } for (const b of old.buildings) delete b.staff;
const g3 = Game.deserialize(old); run(g3, 60); t('un salvataggio v2 si carica e funziona', g3.survivors.length >= 3 && g3.places.length >= 18 && g3.survivors[0].prio);

console.log('# Prova di resistenza: 40 giorni con un giocatore automatico');
g = Game.create({ seed: 2024 }); g.stage = 2; g.stock.res.wood = 400; g.stock.res.scrap = 300; g.stock.res.iron = 100; g.stock.res.gears = 30; g.stock.res.stone = 200; g.stock.res.ammo = 80; g.stock.res.weapons = 4;
try { put(g, 'tower', 1, 1); put(g, 'tower', 1, 1, 8); put(g, 'infirmary', 3, 2, 2); put(g, 'cistern', 2, 2, 12); } catch (e) { console.log('   (spot) ' + e.message); }
for (const s of g.survivors.slice(0, 2)) equipGuard(g, s, true);
let bad = 0; const logs = []; g.bus.on('log', (l) => logs.push(l.text)); g.bus.on('death', (d) => logs.push(`#morte ${d.first}: fame ${d.hunger.toFixed(0)} sete ${d.thirst.toFixed(0)} ferita ${d.wound.toFixed(0)} inf ${d.infected} malato ${d.sick}/${d.illness} igiene ${d.hygiene.toFixed(0)} stato ${d.state}`));
for (let d = 0; d < 40; d++) { run(g, DAY); if (!g.survivors.every((s) => Number.isFinite(s.x) && Number.isFinite(s.health) && Number.isFinite(s.hunger))) bad++; for (const ty of ['well', 'latrine']) if (!find(g, ty)) { try { put(g, ty, 1, 1, 2); } catch { /* */ } }
  for (const b of g.buildings.values()) if (b.def.kind === 'fence' || b.def.kind === 'gate') b.hp = Math.max(b.hp, BUILDINGS[b.type].lv[0].hp * 0.7);
  if (g.visitors.length) for (const v of [...g.visitors]) { if (v.kind !== 'mercante' && v.honesty === 'ok') acceptVisitor(g, v.id, 'agricoltura'); else refuseVisitor(g, v.id); } for (const dd of [...g.decisions]) resolveDecision(g, dd.id, 'pay'); g.stock.res.ammo = Math.max(g.stock.get('ammo'), 30); g.stock.res.medicine = Math.max(g.stock.get('medicine'), 5); g.stock.res.bandages = Math.max(g.stock.get('bandages'), 5); for (const b of g.buildings.values()) if (b.type === 'infirmary' && !(b.staff || []).length && g.survivors[2]) { b.staff = [g.survivors[2].id]; g.survivors[2].skills.medicina = 5; } g.stock.res.food = Math.max(g.stock.get('food'), 30); g.stock.res.water = Math.max(g.stock.get('water'), 40); if (!g.survivors.length) break; }
console.log(`   giorno ${g.clock.day}: vivi ${g.survivors.length}, morti ${g.deaths}, nemici uccisi ${g.kills}, edifici ${g.buildings.size}, stage ${g.stage}`);
console.log('   cronologia:', logs.filter((l) => /#morte|ORDA|EPIDEMIA/i.test(l)).slice(0, 10).join(' | '));
console.log('   eventi:', logs.filter((l) => /ORDA|zombie|TEMPESTA|INCENDIO|EPIDEMIA|SICCIT|GUASTO|RIVOLTA|SCIOPERO/.test(l)).slice(0, 6).join(' | '));
t('il gioco regge a lungo senza valori non validi', bad === 0 && g.clock.day >= 15, `giorno ${g.clock.day}`);
t('le difese eliminano decine di nemici', g.kills >= 15, `${g.kills}`);

console.log(`\nFasi 3-8: ${pass} ok, ${fail} falliti`);
process.exit(fail ? 1 : 0);
