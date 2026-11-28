import { CFG } from '../data/config.js';
import { BUILDINGS, STAGES } from '../data/buildings.js';
import { PROFESSIONS, LAST } from '../data/people.js';
import { RNG, b64encode, b64decode } from '../core/util.js';
import { Bus } from '../core/bus.js';
import { World, generateWorld } from './world.js';
import { Clock, Weather } from './clock.js';
import { Stock } from './stock.js';
import { createSurvivor, updateSurvivor } from './survivors.js';
import { placeBuilding, attachDef, computeScore, maxHpOf, bedsOf, removeBuilding } from './construction.js';
import { updateFields, fieldsHourly, ensureTasks, initField } from './farming.js';
import { CROPS } from '../data/crops.js';
import { releaseWorker } from './tasks.js';
import { Government, politicsDaily, factionOf } from './politics.js';
import { updateEnemies, updateTurrets, nightDirector, enemyHourly, computeField } from './enemies.js';
import { ensureProduction, updatePower } from './production.js';
import { ensureTreat, spreadIllness } from './medical.js';
import { visitorsHourly, expireVisitors, processPending } from './visitors.js';
import { generatePlaces, worldDaily } from './worldmap.js';
import { updateExpeditions } from './expeditions.js';
import { updateFires, ensureFireTasks, ensureBrokenTasks, eventsDaily, merchantsDaily, processRecruits, expireDecisions } from './events.js';
import { defaultPrio } from './jobs.js';
import { livestockDaily, ensurePenTasks, updatePens } from './livestock.js';

export class Game {
  constructor() {
    this.bus = new Bus();
    this.nextId = 1; this.nextTaskId = 1;
    this.buildings = new Map(); this.tasks = new Map(); this.survivors = [];
    this.clock = new Clock(); this.weather = new Weather(); this.stock = new Stock();
    this.speed = 1; this.acc = 0; this.logs = []; this.stage = 0; this.score = 0; this.dirtyScore = true;
    this.name = 'Nuova Comunità'; this.seed = 1; this.rng = new RNG(1); this.simTick = 0; this.bedTimer = 0;
    this.noThreats = false; this.enemies = []; this.visitors = []; this.expeditions = []; this.places = []; this.decisions = []; this.pending = []; this.gov = new Government();
    this.power = { supply: 0, demand: 0, ratio: 1, fuelUse: 0 }; this.terr = { ...CFG.TERRITORY }; this.expansions = 0; this.kills = 0; this.prodTotals = {}; this.tradeVolume = 0;
    this.bandits = 0; this.banditPact = 0; this.recentRaid = 0; this.drought = 0; this.lastDay = 1; this.strike = {}; this.efield = null; this.efieldT = 0; this.alarm = 0;
    this.filth = 0; this.lastHour = -1; this.lastSeason = undefined; this.warned = {}; this.over = false; this.deaths = 0;
  }

  static create({ seed = Date.now() % 2147483647, name = 'Nuova Comunità' } = {}) {
    const g = new Game(); g.seed = seed; g.name = name; g.rng = new RNG(seed);
    g.world = generateWorld(seed);
    g.stock.res = { ...g.stock.res, wood: 40, stone: 20, scrap: 15, food: 34, water: 44, medicine: 4, bandages: 4, ammo: 12, weapons: 1, fuel: 8, money: 40 };
    g.places = generatePlaces(seed);
    g.buildStart();
    g.stock.recalcCaps(g.buildings);
    g.spawnInitialSurvivors();
    for (const sv of g.survivors) sv.faction = factionOf(sv);
    g.assignBeds();
    g.updateScore(true);
    g.log('Hai trovato un orto recintato. Costruisci, dissoda e fai sopravvivere i tuoi compagni.', 'info');
    return g;
  }

  buildStart() {
    const Y = CFG.START_YARD, W = this.world, rng = this.rng;
    const put = (type, x, y, rot = 0, hp) => placeBuilding(this, type, x, y, rot, { free: true, built: true, silent: true, hp });
    // il recinto: bordo del rettangolo, con un cancello a sud
    const gateX = Y.x + 5, gateY = Y.y + Y.h - 1;
    const weak = new Set(); while (weak.size < 3) weak.add(rng.int(0, 37));
    let n = 0;
    for (let y = Y.y; y < Y.y + Y.h; y++) for (let x = Y.x; x < Y.x + Y.w; x++) {
      const border = x === Y.x || y === Y.y || x === Y.x + Y.w - 1 || y === Y.y + Y.h - 1;
      if (!border) continue;
      const k = n++;
      if (x === gateX && y === gateY) { put('gate_wood', x, y, 0, 38); continue; }
      const hp = weak.has(k) ? 6 : Math.round(40 * rng.float(0.45, 1));
      put('fence_wood', x, y, 0, hp);
    }
    put('shack', Y.x + 2, Y.y + 1, 0);
    const gd = put('garden', Y.x + 6, Y.y + 2, 0); gd.field.crop = 'patate'; gd.field.stage = 'empty';
    put('well', Y.x + 9, Y.y + 7, 0);
    put('kitchen_basic', Y.x + 2, Y.y + 5, 0);
    put('latrine', Y.x + 10, Y.y + 1, 0);
    put('storage_basic', Y.x + 9, Y.y + 5, 0);
    put('campfire', Y.x + 5, Y.y + 5, 0);
    put('bedroll', Y.x + 7, Y.y + 7, 0);
    W.reveal(Math.floor(W.center.x), Math.floor(W.center.y), 14);
  }

  spawnInitialSurvivors() {
    const rng = this.rng, c = this.world.center;
    const profs = ['muratore', 'falegname', 'agricoltore', rng.pick(['cuoco', 'medico', 'meccanico', 'soldato', 'cacciatore', 'artigiano'])];
    for (let i = profs.length - 1; i > 0; i--) { const j = rng.int(0, i); [profs[i], profs[j]] = [profs[j], profs[i]]; }
    const fam = rng.pick(LAST);
    const list = profs.map((p, i) => createSurvivor(this, {
      profession: p, x: c.x - 1.5 + i * 1.1, y: c.y + 0.5 + (i % 2) * 0.8, last: i < 2 ? fam : undefined,
      gender: i === 0 ? 'M' : i === 1 ? 'F' : undefined, age: i < 2 ? rng.int(30, 50) : undefined,
    }));
    const [a, b, cc, d] = list;
    a.relations.push({ id: b.id, type: 'coniuge', value: 80 }); b.relations.push({ id: a.id, type: 'coniuge', value: 80 });
    cc.relations.push({ id: a.id, type: 'amico', value: 60 }); a.relations.push({ id: cc.id, type: 'amico', value: 55 });
    d.relations.push({ id: cc.id, type: 'rivale', value: 25 }); cc.relations.push({ id: d.id, type: 'rivale', value: 30 });
    this.survivors.push(...list);
  }

  // ---- utilità ----
  survivorById(id) { for (const s of this.survivors) if (s.id === id) return s; return null; }
  log(text, kind = 'info') {
    this.logs.push({ t: this.clock.t, day: this.clock.day, text, kind });
    if (this.logs.length > CFG.MAX_LOG) this.logs.shift();
    this.bus.emit('log', { text, kind });
  }
  warnOnce(key, text) { const d = this.clock.day; if (this.warned[key] === d) return; this.warned[key] = d; this.log(text, 'warn'); }
  // consumo giornaliero stimato dai ritmi reali di bisogno (pasti/giorno, acqua/giorno)
  consumption() {
    const n = this.survivors.length; let irrig = 0;
    for (const b of this.buildings.values()) if (b.def.field && b.state === 'built' && b.field && b.field.crop && b.field.stage === 'growing') irrig += 9 * CROPS[b.field.crop].water * (b.w * b.h / 12);
    return { food: n * (2.3 * 24) / 35, water: n * (3.0 * 24) / 45 + irrig, irrig };
  }
  production() {
    let food = 0;
    for (const b of this.buildings.values()) if (b.def.field && b.state === 'built' && b.field && b.field.crop && (b.field.stage === 'growing' || b.field.stage === 'ready')) { const c = CROPS[b.field.crop]; food += (b.w * b.h) * c.yield * b.field.soil / c.days; }
    return { food };
  }
  nearestBuilding(type, x, y) {
    let best = null, bd = 1e9;
    for (const b of this.buildings.values()) { if (b.type !== type || b.state !== 'built') continue; const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  assignBeds() {
    const homes = [...this.buildings.values()].filter((b) => b.state === 'built' && bedsOf(b) > 0)
      .sort((a, b) => (b.def.shelter || 0) - (a.def.shelter || 0) || a.id - b.id);
    const alive = new Set(this.survivors.map((s) => s.id));
    for (const b of homes) for (let k = 0; k < b.beds.length; k++) if (b.beds[k] && (!alive.has(b.beds[k]) || !this.survivorById(b.beds[k]).bed || this.survivorById(b.beds[k]).bed.b !== b.id)) b.beds[k] = 0;
    for (const s of this.survivors) {
      if (s.bed) { const b = this.buildings.get(s.bed.b); if (b && b.state === 'built' && b.beds[s.bed.k] === s.id) continue; s.bed = null; }
      // le famiglie abitano insieme: prima la casa del coniuge o del familiare
      let placed = false;
      for (const r of s.relations) if (['coniuge', 'genitore', 'figlio', 'fratello'].includes(r.type)) { const o = this.survivorById(r.id); const bb = o && o.bed && this.buildings.get(o.bed.b); if (bb && bb.state === 'built') { const k = bb.beds.indexOf(0); if (k >= 0) { bb.beds[k] = s.id; s.bed = { b: bb.id, k }; placed = true; break; } } }
      if (placed) continue;
      for (const b of homes) { const k = b.beds.indexOf(0); if (k >= 0) { b.beds[k] = s.id; s.bed = { b: b.id, k }; break; } }
    }
  }
  bedCount() { let n = 0; for (const b of this.buildings.values()) if (b.state === 'built') n += bedsOf(b); return n; }

  updateScore(silent) {
    this.score = computeScore(this); this.dirtyScore = false;
    let st = 0; for (let i = 0; i < STAGES.length; i++) if (this.score >= STAGES[i].score) st = i;
    if (st > this.stage) {
      this.stage = st;
      const unlocked = Object.values(BUILDINGS).filter((d) => d.stage === st && d.cat !== 'hidden').map((d) => d.name);
      if (!silent) this.log(`Nuova fase: ${STAGES[st].name}!${unlocked.length ? ' Sbloccati: ' + unlocked.join(', ') + '.' : ''}`, 'ok');
      this.bus.emit('stage', st);
    }
  }

  // ---- ciclo di simulazione ----
  step(dt) {
    this.clock.advance(dt);
    this.weather.update(dt, this.clock, this.rng);
    for (const s of this.survivors) updateSurvivor(this, s, dt);
    if (this.survivors.some((s) => s.dead)) this.buryDead();
    updateFields(this, dt);
    updatePens(this, dt); updateEnemies(this, dt); updateTurrets(this, dt); updatePower(this, dt); updateFires(this, dt); updateExpeditions(this, dt);
    if (this.drought > 0 && this.weather.type === 'rain') { this.weather.type = 'clear'; this.weather.precip = 0; }
    const hr = Math.floor(this.clock.t / CFG.HOUR_S);
    if (hr !== this.lastHour) { this.lastHour = hr; this.hourly(); }
    if (this.clock.day !== this.lastDay) { this.lastDay = this.clock.day; this.daily(); }
    this.simTick++;
    if (this.simTick % 10 === 5) { ensureTasks(this); ensureProduction(this); ensureTreat(this); ensureFireTasks(this); ensureBrokenTasks(this); ensurePenTasks(this); }
    if (this.simTick % 10 === 0 && this.dirtyScore) this.updateScore();
    if (this.simTick % 50 === 0) {
      this.assignBeds();
      for (const b of this.buildings.values()) if (b.users && b.users.length) b.users = b.users.filter((id) => { const q = this.survivorById(id); return q && q.use && q.use.bid === b.id; });
    }
  }
  hourly() {
    this.stock.res.food = Math.max(0, this.stock.res.food * (1 - 0.04 / 24));   // il cibo si deteriora (~4% al giorno)
    this.filth = Math.max(0, this.filth - 1 / 24);
    if (this.weather.type === 'rain' && this.weather.precip > 0.3) for (const b of this.buildings.values()) if (b.state === 'built' && b.def.rain) this.stock.add('water', b.def.rain * this.weather.precip);
    fieldsHourly(this);
    const hh = Math.floor(this.clock.hour);
    enemyHourly(this); visitorsHourly(this); expireVisitors(this); processPending(this); processRecruits(this); expireDecisions(this);
    if (hh === 20) nightDirector(this);
  }
  daily() {
    livestockDaily(this); worldDaily(this); politicsDaily(this); eventsDaily(this); merchantsDaily(this); spreadIllness(this);
  }
  buryDead() {
    for (const s of [...this.survivors]) {
      if (!s.dead) continue;
      this.log(`${s.first} ${s.last} è morto ${s.dead}.`, 'warn'); this.deaths++;
      releaseWorker(this, s);
      for (const b of this.buildings.values()) { b.users = b.users.filter((id) => id !== s.id); b.beds = b.beds.map((id) => (id === s.id ? 0 : id)); }
      this.survivors = this.survivors.filter((q) => q !== s);
      for (const b of this.buildings.values()) b.staff = (b.staff || []).filter((id) => id !== s.id);
      for (const q of this.survivors) q.relations = q.relations.filter((r) => r.id !== s.id);
      this.bus.emit('death', s);
    }
    this.assignBeds();
    if (!this.survivors.length && !this.over) { this.over = true; this.speed = 0; this.log('La comunità si è estinta.', 'warn'); this.bus.emit('over'); }
  }
  update(realDt) {
    if (this.speed === 0) return 0;
    this.acc += Math.min(realDt, 0.25) * this.speed;
    let n = 0;
    while (this.acc >= CFG.STEP && n < 80) { this.step(CFG.STEP); this.acc -= CFG.STEP; n++; }
    if (n === 80) this.acc = 0;
    return n;
  }

  // ---- stato per UI ----
  stats() {
    const total = this.survivors.length; let working = 0, sleeping = 0, idle = 0;
    for (const s of this.survivors) { if (s.state === 'work') working++; else if (s.state === 'sleep') sleeping++; else if (s.state === 'walk' && s.goal && s.goal.kind === 'task') working++; else idle++; }
    let fenceN = 0, fenceHp = 0, fenceMax = 0;
    for (const b of this.buildings.values()) if (b.def.kind === 'fence' && b.state === 'built') { fenceN++; fenceHp += b.hp; fenceMax += maxHpOf(b); }
    return { total, working, sleeping, idle, beds: this.bedCount(), fenceN, fenceHealth: fenceMax ? fenceHp / fenceMax : 1, tasks: this.tasks.size };
  }

  // ---- salvataggio ----
  serialize() {
    const bl = [];
    for (const b of this.buildings.values()) bl.push({ ...b });
    return {
      v: CFG.VERSION, seed: this.seed, name: this.name, speed: this.speed, t: this.clock.t, stage: this.stage,
      nextId: this.nextId, nextTaskId: this.nextTaskId, rng: this.rng.getState(), logs: this.logs,
      world: this.world.pack(), stock: this.stock.pack(), weather: this.weather.pack(),
      buildings: bl, tasks: [...this.tasks.values()], survivors: this.survivors, simTick: this.simTick,
      enemies: this.enemies, visitors: this.visitors, expeditions: this.expeditions, places: this.places, decisions: this.decisions, pending: this.pending, gov: this.gov.pack(),
      efield: this.efield && this.enemies.length ? b64encode(new Uint8Array(this.efield.buffer)) : null, efieldT: this.efieldT,
      alarm: this.alarm, power: this.power, terr: this.terr, expansions: this.expansions, kills: this.kills, prodTotals: this.prodTotals, tradeVolume: this.tradeVolume, bandits: this.bandits, banditPact: this.banditPact, recentRaid: this.recentRaid, drought: this.drought, lastDay: this.lastDay, strike: this.strike,
      filth: this.filth, lastHour: this.lastHour, lastSeason: this.lastSeason, warned: this.warned, over: this.over, deaths: this.deaths,
    };
  }
  static deserialize(d) {
    const g = new Game();
    migrate(d);
    g.seed = d.seed; g.name = d.name; g.speed = d.speed; g.clock = new Clock(d.t); g.stage = d.stage;
    g.nextId = d.nextId; g.nextTaskId = d.nextTaskId; g.rng = new RNG(1); g.rng.setState(d.rng); g.logs = d.logs || [];
    g.world = World.unpack(d.world); g.world.center = { x: CFG.START_YARD.x + CFG.START_YARD.w / 2, y: CFG.START_YARD.y + CFG.START_YARD.h / 2 };
    g.stock = Stock.unpack(d.stock); g.weather = Weather.unpack(d.weather); g.simTick = d.simTick || 0;
    for (const b of d.buildings) { attachDef(b); g.buildings.set(b.id, b); for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) g.world.bid[g.world.idx(x, y)] = b.id; }
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) g.world.refresh(x, y, g.buildings);
    for (const t of d.tasks) g.tasks.set(t.id, t);
    g.enemies = d.enemies; g.visitors = d.visitors; g.expeditions = d.expeditions; g.places = d.places; g.decisions = d.decisions; g.pending = d.pending; g.gov = Government.unpack(d.gov);
    g.terr = d.terr; g.expansions = d.expansions; g.kills = d.kills; g.prodTotals = d.prodTotals; g.tradeVolume = d.tradeVolume; g.bandits = d.bandits; g.banditPact = d.banditPact; g.recentRaid = d.recentRaid; g.drought = d.drought; g.lastDay = d.lastDay; g.strike = d.strike;
    g.alarm = d.alarm || 0; if (d.power) g.power = d.power; g.efield = d.efield ? new Int16Array(b64decode(d.efield).buffer) : null; g.efieldT = d.efieldT || 0;
    g.survivors = d.survivors; g.filth = d.filth || 0; g.lastHour = d.lastHour ?? -1; g.lastSeason = d.lastSeason; g.warned = d.warned || {}; g.over = !!d.over; g.deaths = d.deaths || 0;
    for (const b of g.buildings.values()) if (b.def.field && !b.field) initField(g, b);
    g.stock.recalcCaps(g.buildings);
    g.updateScore(true);
    return g;
  }
}

// aggiorna i salvataggi delle versioni precedenti
function migrate(d) {
  if (d.v < 2) {
    d.stock.res = { food: 30, water: 40, ...d.stock.res };
    for (const s of d.survivors) Object.assign(s, { hunger: 10, thirst: 10, hygiene: 85, bladder: 10, sick: false, sickT: 0, cool: {}, use: null }, s.hunger ? {} : {});
    for (const b of d.buildings) { b.users = b.users || []; }
    d.v = 2;
  }
  if (d.v < 3) {
    d.stock.res = { medicine: 2, bandages: 2, ammo: 6, weapons: 0, fuel: 4, money: 30, iron: 0, ore: 0, gears: 0, ...d.stock.res };
    for (const s of d.survivors) Object.assign(s, { wound: 0, bandaged: false, infected: false, illness: null, armed: false, post: 0, patientOf: 0, discharge: false, away: 0, role: 'civile', shift: 'giorno', prio: defaultPrio(s.profession), faction: factionOf(s) });
    for (const b of d.buildings) b.staff = b.staff || [];
    d.stock.res = { wool: 0, fertilizer: 0, ...d.stock.res };
    const mk = new Government(); d.gov = mk.pack(); d.enemies = []; d.visitors = []; d.expeditions = []; d.places = generatePlaces(d.seed); d.decisions = []; d.pending = [];
    d.terr = { ...CFG.TERRITORY }; d.expansions = 0; d.kills = 0; d.prodTotals = {}; d.tradeVolume = 0; d.bandits = 0; d.banditPact = 0; d.recentRaid = 0; d.drought = 0; d.lastDay = Math.floor(d.t / CFG.DAY_SECONDS) + 1; d.strike = {};
    d.v = 3;
  }
}
