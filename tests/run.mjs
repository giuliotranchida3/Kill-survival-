import { Game } from '../src/sim/game.js';
import { CFG } from '../src/data/config.js';
import { BUILDINGS, OBJ } from '../src/data/buildings.js';
import { checkPlace, placeBuilding, designateClear, designateDemolish, designateRepair, designateUpgrade, moveBuilding } from '../src/sim/construction.js';
import { findPath } from '../src/sim/pathfinding.js';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name); } else { fail++; console.log('  FAIL', name, extra); } };
const run = (g, secs) => { for (let i = 0; i < secs / CFG.STEP; i++) g.step(CFG.STEP); };
const Y = CFG.START_YARD;

console.log('# Mondo');
const g = Game.create({ seed: 12345 });
const g2 = Game.create({ seed: 12345 });
t('generazione deterministica', JSON.stringify(g.serialize()) === JSON.stringify(g2.serialize()));
t('4 superstiti iniziali', g.survivors.length === 4);
t('edifici iniziali presenti', ['shack', 'garden', 'kitchen_basic', 'latrine', 'storage_basic', 'campfire', 'bedroll', 'gate_wood'].every((ty) => [...g.buildings.values()].some((b) => b.type === ty)));
const fences = [...g.buildings.values()].filter((b) => b.type === 'fence_wood').length;
t('recinzione: 37 segmenti', fences === 37, fences);
t('almeno un segmento quasi crollato', [...g.buildings.values()].some((b) => b.type === 'fence_wood' && b.hp < 10));
t('letti >= superstiti', g.bedCount() >= g.survivors.length, g.bedCount());
t('ogni superstite ha un letto', g.survivors.every((s) => s.bed));

console.log('# Pathfinding');
const c = g.world.center;
const sx = Math.floor(c.x), sy = Math.floor(c.y);
let p = findPath(g.world, sx, sy, { x: Y.x + 5, y: Y.y + Y.h + 2, mode: 'tile' });
t('uscita dal cancello', p && p.length > 0);
// chiudi il cancello con una struttura non attraversabile per verificare che la recinzione blocchi
const gate = [...g.buildings.values()].find((b) => b.type === 'gate_wood');
t('il cancello è attraversabile', g.world.pcost[g.world.idx(gate.x, gate.y)] > 0);
const fence = [...g.buildings.values()].find((b) => b.type === 'fence_wood');
t('la recinzione blocca', g.world.pcost[g.world.idx(fence.x, fence.y)] === 0);

console.log('# Costruzione');
t('fuori territorio rifiutato', !checkPlace(g, 'tent', 5, 5, 0).ok);
t('acqua rifiutata', !checkPlace(g, 'tent', 50, 30, 0).ok);
t('occupato rifiutato', !checkPlace(g, 'tent', Y.x + 2, Y.y + 1, 0).ok);
// trova uno spot libero vicino al recinto (esterno, a sud)
let spot = null;
for (let y = Y.y + Y.h; y < Y.y + Y.h + 8 && !spot; y++) for (let x = Y.x; x < Y.x + Y.w && !spot; x++) if (checkPlace(g, 'tent', x, y, 0).ok) spot = { x, y };
t('spot libero trovato', !!spot);
const woodBefore = g.stock.get('wood');
const tent = placeBuilding(g, 'tent', spot.x, spot.y, 0);
t('tenda piazzata come cantiere', tent && tent.state === 'site');
t('costo scalato', g.stock.get('wood') === woodBefore - BUILDINGS.tent.cost.wood);
run(g, 90);
t('i superstiti completano la tenda', tent.state === 'built', `progress=${tent.progress}`);
t('letti aumentati', g.bedCount() === 4 + 1 + 2 + 0 || g.bedCount() >= 7, g.bedCount());
t('competenza costruzione cresciuta', g.survivors.some((s) => s.exp > 0));

console.log('# Dissodamento');
let tree = null;
const TR = CFG.TERRITORY;
outer: for (let y = TR.y0; y <= TR.y1; y++) for (let x = TR.x0; x <= TR.x1; x++) if (g.world.obj[g.world.idx(x, y)] === OBJ.TREE) {
  const pp = findPath(g.world, sx, sy, { x, y, w: 1, h: 1, mode: 'adj' }); if (pp) { tree = { x, y }; break outer; }
}
t('albero raggiungibile nel territorio', !!tree);
const w0 = g.stock.get('wood');
designateClear(g, tree.x, tree.y);
run(g, 60);
t('albero abbattuto', g.world.obj[g.world.idx(tree.x, tree.y)] === 0);
t('legno guadagnato', g.stock.get('wood') > w0, `${w0}->${g.stock.get('wood')}`);

console.log('# Riparazione / miglioramento / demolizione / spostamento');
const weak = [...g.buildings.values()].find((b) => b.type === 'fence_wood' && b.hp < 10);
const r = designateRepair(g, weak.id);
t('riparazione accettata', r.ok);
run(g, 30);
t('recinzione riparata', weak.hp >= 40 - 0.01, weak.hp);
g.clock.t = 8 * CFG.HOUR_S; for (const s of g.survivors) s.fatigue = 10;
const up = designateUpgrade(g, tent.id);
t('miglioramento accettato', up.ok);
run(g, 60);
t('tenda livello 2', tent.level === 1 && tent.beds.length === 3, `${tent.level} ${tent.beds.length}`);
g.clock.t = 8 * CFG.HOUR_S; for (const s of g.survivors) s.fatigue = 10;
const mv = moveBuilding(g, tent.id, spot.x + 4, spot.y, 0);
t('spostamento crea nuovo cantiere', !!mv && mv.state === 'site');
run(g, 20);
t('edificio spostato completato', mv.state === 'built' && mv.level === 1);
designateDemolish(g, mv.id);
run(g, 30);
t('demolito', !g.buildings.has(mv.id));

console.log('# Notte / sonno / meteo');
const g3 = Game.create({ seed: 777 });
// fino alle 23:00
g3.clock.t = 23 * CFG.HOUR_S; for (const s of g3.survivors) s.fatigue = 45;
run(g3, 30);
t('di notte dormono', g3.survivors.filter((s) => s.state === 'sleep').length >= 3, g3.survivors.map((s) => s.state).join());
run(g3, 7 * CFG.HOUR_S);
t('all\'alba si svegliano', g3.survivors.every((s) => s.state !== 'sleep'), g3.survivors.map((s) => s.state + ':' + s.fatigue.toFixed(0)).join());
run(g3, CFG.DAY_SECONDS * 3);
t('giorno/stagione avanzano', g3.clock.day >= 4);
t('nessuno in stato anomalo (NaN)', g3.survivors.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.fatigue)));

console.log('# Salvataggio');
const ga = Game.create({ seed: 4242 });
placeBuilding(ga, 'campfire', Y.x + 3, Y.y + Y.h + 2, 0);
designateClear(ga, ...(() => { for (let y = TR.y0; y <= TR.y1; y++) for (let x = TR.x0; x <= TR.x1; x++) if (ga.world.obj[ga.world.idx(x, y)] === OBJ.TREE) return [x, y]; })());
run(ga, 40);
const snap = JSON.stringify(ga.serialize());
const gb = Game.deserialize(JSON.parse(snap));
t('round-trip identico', JSON.stringify(gb.serialize()) === snap);
run(ga, 120); run(gb, 120);
t('simulazione deterministica dopo il caricamento', JSON.stringify(ga.serialize()) === JSON.stringify(gb.serialize()));
t('dimensione salvataggio ragionevole', snap.length < 300000, snap.length);

console.log(`\nRisultato: ${pass} ok, ${fail} falliti`);
process.exit(fail ? 1 : 0);
