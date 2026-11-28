import { Game } from '../src/sim/game.js';
import { placeBuilding, checkPlace } from '../src/sim/construction.js';
import { spawnEnemy, equipGuard } from '../src/sim/enemies.js';
import { createSurvivor } from '../src/sim/survivors.js';
const g = Game.create({ seed: 7 }); g.stage = 3; g.stock.res.ammo = 500; g.stock.res.weapons = 10;
let n = 0; for (const type of ['tent', 'tent', 'shack', 'storage', 'mine', 'sawmill', 'workshop', 'infirmary', 'tower', 'turret', 'house_wood', 'pen', 'barracks']) for (let k = 0; k < 3; k++) for (let y = 29; y < 52; y++) { let ok = false; for (let x = 26; x < 54; x++) if (checkPlace(g, type, x, y, 0).ok) { placeBuilding(g, type, x, y, 0, { free: true, built: true, silent: true }); ok = true; n++; break; } if (ok) break; }
for (let i = 0; i < 26; i++) { const s = createSurvivor(g, {}); s.x = 40 + (i % 5); s.y = 41; g.survivors.push(s); } g.assignBeds();
for (const s of g.survivors.slice(0, 6)) equipGuard(g, s, true);
for (let i = 0; i < 40; i++) spawnEnemy(g, 'zombie', 10 + (i % 10), 12 + Math.floor(i / 10));
const t0 = performance.now(); const steps = 3000; for (let i = 0; i < steps; i++) g.step(0.1); const ms = (performance.now() - t0) / steps;
console.log(`edifici ${g.buildings.size}, superstiti ${g.survivors.length}, nemici ${g.enemies.length}: ${ms.toFixed(2)} ms per passo di simulazione (budget a 4x: 16 ms)`);
process.exit(ms < 8 ? 0 : 1);
