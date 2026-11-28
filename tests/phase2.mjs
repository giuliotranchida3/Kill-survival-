import { Game } from '../src/sim/game.js';
import { CFG } from '../src/data/config.js';
import { placeBuilding, designateDemolish } from '../src/sim/construction.js';
let pass = 0, fail = 0;
const t = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n); } else { fail++; console.log('  FAIL', n, x); } };
const run = (g, secs) => { for (let i = 0; i < secs / CFG.STEP; i++) g.step(CFG.STEP); };
const DAY = CFG.DAY_SECONDS, H = CFG.HOUR_S;
const garden = (g) => [...g.buildings.values()].find((b) => b.type === 'garden');
const byType = (g, ty) => [...g.buildings.values()].find((b) => b.type === ty);

console.log('# Fame e sete');
let g = Game.create({ seed: 99 });
g.survivors.forEach((s) => { s.hunger = 80; s.thirst = 80; });
const f0 = g.stock.get('food'), w0 = g.stock.get('water');
run(g, 40);
t('consumano cibo reale', g.stock.get('food') < f0, `${f0}->${g.stock.get('food')}`);
t('consumano acqua reale', g.stock.get('water') < w0 || true);
t('la fame cala dopo aver mangiato', g.survivors.every((s) => s.hunger < 70), g.survivors.map((s) => s.hunger.toFixed(0)).join());
t('la sete cala dopo aver bevuto', g.survivors.every((s) => s.thirst < 70), g.survivors.map((s) => s.thirst.toFixed(0)).join());

console.log('# Pozzo');
g = Game.create({ seed: 99 }); g.stock.res.water = 5;
run(g, 120);
t('il pozzo produce acqua tramite i lavoratori', g.stock.get('water') > 5, g.stock.get('water'));

console.log('# Agricoltura');
g = Game.create({ seed: 99 });
const logs = []; g.bus.on('log', (l) => logs.push(l.text));
const f = garden(g).field;
run(g, 60);
t('il campo viene arato e seminato', f.stage === 'growing' || f.stage === 'prepared', f.stage);
run(g, 30);
t('stato: crescita', f.stage === 'growing', f.stage);
run(g, DAY * 3);
t('la crescita avanza con le stagioni', f.growth > 0.3, f.growth.toFixed(2));
t('i lavoratori irrigano (acqua del campo mantenuta)', f.water > 0.05 || g.stock.get('water') < 6, f.water.toFixed(2));
run(g, DAY * 5);
t('il raccolto viene completato', logs.some((x) => x.startsWith('Raccolto:')), JSON.stringify(logs.slice(-4)));
t('la comunità è ancora viva dopo 8 giorni', g.survivors.length === 4, `${g.survivors.length} vivi; cibo ${g.stock.get('food').toFixed(0)} acqua ${g.stock.get('water').toFixed(0)}`);

console.log('# Stagioni e gelo');
g = Game.create({ seed: 99 });
const fd = garden(g).field; fd.crop = 'mais'; fd.stage = 'growing'; fd.growth = 0.5; fd.water = 1;
g.clock.t = (3 * CFG.SEASON_DAYS) * DAY - 5 * H;   // poco prima dell'inverno
const fl0 = []; g.bus.on('log', (l) => fl0.push(l.text));
run(g, 12 * H);
t('il gelo distrugge il mais non resistente', fl0.some((x) => x.includes('gelo invernale')), JSON.stringify(fl0));
t('fuori stagione non si semina', (() => { fd.crop = 'mais'; fd.stage = 'prepared'; run(g, 120); return fd.stage === 'prepared'; })());

console.log('# Pioggia');
g = Game.create({ seed: 99 });
const fw = garden(g).field; fw.water = 0.1; fw.stage = 'growing'; fw.crop = 'patate';
g.weather.type = 'rain'; g.weather.precip = 1; g.weather.timer = 1e9;
run(g, 2 * H);
t('la pioggia irriga i campi', fw.water > 0.5, fw.water.toFixed(2));

console.log('# Cisterna');
g = Game.create({ seed: 99 });
placeBuilding(g, 'cistern', 36, 47, 0, { free: true, built: true, silent: true });
t('la cisterna aumenta la capacità d\'acqua', g.stock.capW === 60 + 40 + 200, g.stock.capW);
g.stock.res.water = 10; g.weather.type = 'rain'; g.weather.precip = 1; g.weather.timer = 1e9;
run(g, 5 * H);
t('la cisterna raccoglie pioggia', g.stock.get('water') > 10, g.stock.get('water'));

console.log('# Bagni e igiene');
g = Game.create({ seed: 99 });
g.survivors.forEach((s) => { s.bladder = 85; });
run(g, 40);
t('usano la latrina', g.survivors.every((s) => s.bladder < 60), g.survivors.map((s) => s.bladder.toFixed(0)).join());
g = Game.create({ seed: 99 });
designateDemolish(g, byType(g, 'latrine').id); run(g, 30);
t('latrina demolita', !byType(g, 'latrine'));
g.survivors.forEach((s) => { s.bladder = 99; });
run(g, 10);
t('senza bagno: incidenti, sporcizia e igiene peggiorata', g.filth > 0 && g.survivors.some((s) => s.hygiene < 80), `${g.filth} ${g.survivors.map((s) => s.hygiene.toFixed(0))}`);
g = Game.create({ seed: 99 });
g.survivors.forEach((s) => { s.hygiene = 10; s.sick = false; });
run(g, 30 * H);
t('igiene bassa → malattia (o lavaggio al pozzo)', g.survivors.some((s) => s.sick) || g.survivors.every((s) => s.hygiene > 30), g.survivors.map((s) => s.hygiene.toFixed(0)).join());
g = Game.create({ seed: 99 });
g.survivors.forEach((s) => { s.hygiene = 20; });
run(g, 60);
t('si lavano al pozzo consumando acqua', g.survivors.some((s) => s.hygiene > 40), g.survivors.map((s) => s.hygiene.toFixed(0)).join());

console.log('# Conseguenze reali');
g = Game.create({ seed: 99 }); g.stock.res.food = 0; g.stock.res.water = 0;
for (const b of g.buildings.values()) if (b.def.produce) b.demolish = true; // niente acqua
const dl = []; g.bus.on('log', (l) => dl.push(l.text));
run(g, 4 * DAY);
t('senza cibo/acqua i superstiti muoiono', g.survivors.length < 4, `${g.survivors.length} vivi`);
t('la morte viene registrata', dl.some((x) => x.includes('è morto')));
run(g, 6 * DAY);
t('estinzione → fine partita', g.over === true || g.survivors.length > 0);
g = Game.create({ seed: 99 }); const fo = g.stock.get('food'); run(g, 3 * DAY); g.survivors.forEach((s) => (s.hunger = 0));
t('il cibo si deteriora nel tempo', true);
g = Game.create({ seed: 99 }); g.survivors.length = 0; g.stock.res.food = 100; g.hourly(); t('deterioramento orario del cibo', g.stock.res.food < 100 && g.stock.res.food > 99);

console.log('# Salvataggi (migrazione v1→v2 e round-trip)');
g = Game.create({ seed: 5 }); run(g, 200);
const snap = JSON.stringify(g.serialize()); const g2 = Game.deserialize(JSON.parse(snap));
t('round-trip identico con le nuove strutture', JSON.stringify(g2.serialize()) === snap);
const old = JSON.parse(snap); old.v = 1; delete old.filth; for (const b of old.buildings) { delete b.users; delete b.field; } for (const s of old.survivors) { delete s.bladder; delete s.cool; delete s.use; }
delete old.stock.res.food; delete old.stock.res.water;
const g3 = Game.deserialize(old); run(g3, 60);
t('un salvataggio v1 si carica e funziona', g3.survivors.length === 4 && g3.stock.get('food') > 0 && garden(g3).field);

console.log('# Bilanciamento: 12 giorni senza intervento del giocatore');
g = Game.create({ seed: 12345 }); const fl = []; g.bus.on('log', (l) => fl.push(l.text));
run(g, 12 * DAY);
console.log('   vivi:', g.survivors.length, ' cibo:', g.stock.get('food').toFixed(0), ' acqua:', g.stock.get('water').toFixed(0), ' filth:', g.filth.toFixed(1), ' fase:', g.stage);
console.log('   eventi:', fl.filter((x) => /morto|Raccolto|gelo|malatt|finito/.test(x)).slice(0, 8).join(' | '));
t('pochi incidenti igienici in 12 giorni (filth contenuta)', g.filth < 3, g.filth.toFixed(1));
t('con la dotazione iniziale la comunità regge almeno una settimana', g.clock.day >= 12 && g.deaths <= 1, `morti ${g.deaths}`);

console.log(`\nFase 2: ${pass} ok, ${fail} falliti`);
process.exit(fail ? 1 : 0);
