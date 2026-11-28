import { CFG } from '../data/config.js';
import { OBJ, OBSTACLES } from '../data/buildings.js';
import { RNG, hash2, fbm, smoothstep, b64encode, b64decode } from '../core/util.js';

export const T = { GRASS: 0, DIRT: 1, ASPHALT: 2, WATER: 3, CONCRETE: 4, SAND: 5 };

export class World {
  constructor(w = CFG.MAP_W, h = CFG.MAP_H) {
    this.w = w; this.h = h;
    const n = w * h;
    this.terrain = new Uint8Array(n);
    this.obj = new Uint8Array(n);
    this.objVar = new Uint8Array(n);
    this.explored = new Uint8Array(n);
    this.owned = new Uint8Array(n);
    this.pcost = new Uint8Array(n);   // 0 = non attraversabile, altrimenti costo di movimento
    this.bid = new Int32Array(n);     // id edificio che occupa la tile (0 = nessuno)
  }
  idx(x, y) { return x + y * this.w; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  isOwned(x, y) { return this.inb(x, y) && this.owned[x + y * this.w] === 1; }
  reveal(cx, cy, r) {
    const r2 = r * r;
    for (let y = Math.max(0, cy - r); y <= Math.min(this.h - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(this.w - 1, cx + r); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) this.explored[x + y * this.w] = 1;
  }
  // Ricalcola il costo di movimento di una tile (terreno + ostacolo + edificio)
  refresh(x, y, buildings) {
    const i = x + y * this.w;
    let c = CFG.BASE_COST;
    if (this.terrain[i] === T.WATER) c = 0;
    const o = this.obj[i];
    if (o && OBSTACLES[o].block) c = 0;
    const id = this.bid[i];
    if (id) {
      const b = buildings.get(id);
      if (b) {
        if (b.def.walk) c = c === 0 ? 0 : (b.def.kind === 'road' && b.state === 'built' ? CFG.ROAD_COST : c);
        else c = 0;
      }
    }
    this.pcost[i] = c;
  }
  passable(x, y) { return this.inb(x, y) && this.pcost[x + y * this.w] > 0; }
  pack() {
    return {
      terrain: b64encode(this.terrain), obj: b64encode(this.obj), objVar: b64encode(this.objVar),
      explored: b64encode(this.explored), owned: b64encode(this.owned),
    };
  }
  static unpack(d) {
    const w = new World();
    w.terrain = b64decode(d.terrain); w.obj = b64decode(d.obj); w.objVar = b64decode(d.objVar);
    w.explored = b64decode(d.explored); w.owned = b64decode(d.owned);
    return w;
  }
}

const inRect = (x, y, r, m = 0) => x >= r.x - m && y >= r.y - m && x < r.x + r.w + m && y < r.y + r.h + m;

export function generateWorld(seed) {
  const W = CFG.MAP_W, H = CFG.MAP_H;
  const w = new World(W, H);
  const rng = new RNG(seed ^ 0x9e3779b9);
  const Y = CFG.START_YARD, TR = CFG.TERRITORY;
  const cx = Y.x + Y.w / 2, cy = Y.y + Y.h / 2;
  const sd = seed | 0;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W;
    let t = T.GRASS;
    // fiume a sud
    const ry = 66 + 5 * Math.sin(x * 0.11) + (fbm(x * 0.07, 3, sd + 5) - 0.5) * 6;
    if (Math.abs(y - ry) < 2.2) t = T.WATER;
    else if (Math.abs(y - ry) < 3.4) t = T.SAND;
    // lago a nord-est
    const ld = Math.hypot(x - 68, y - 14);
    if (ld < 7 + (fbm(x * 0.2, y * 0.2, sd + 9) - 0.5) * 5) t = T.WATER;
    // stagno nel territorio
    if (((x - 51) / 3.3) ** 2 + ((y - 31) / 2.3) ** 2 < 1) t = T.WATER;
    else if (((x - 51) / 4.4) ** 2 + ((y - 31) / 3.3) ** 2 < 1) t = T.SAND;
    // terra battuta a chiazze
    if (t === T.GRASS && fbm(x * 0.13, y * 0.13, sd + 7) > 0.64) t = T.DIRT;
    // strade asfaltate
    if (t !== T.WATER && ((y === 55 || y === 56) || (x === 61 || x === 62))) t = hash2(x, y, sd) < 0.12 ? T.DIRT : T.ASPHALT;
    // vecchia strada dentro il territorio
    if (t !== T.WATER && (y === 48 || y === 49) && x >= TR.x0 - 6 && x <= TR.x1 + 8) t = hash2(x, y, sd + 3) < 0.15 ? T.DIRT : T.ASPHALT;
    // quartieri in rovina a est
    if (x >= 64 && t === T.GRASS) {
      const lx = (x - 64) % 8, ly = y % 8;
      t = lx < 6 && ly < 6 ? T.CONCRETE : T.ASPHALT;
    }
    // lotto in rovina dentro il territorio
    if (x >= 46 && x <= 53 && y >= 38 && y <= 46 && t !== T.WATER) t = T.CONCRETE;
    if (inRect(x, y, Y, 0)) t = T.DIRT;
    w.terrain[i] = t;
  }

  // oggetti
  const freeZone = (x, y) => inRect(x, y, Y, 3) || (x >= 37 && x <= 42 && y >= 44 && y <= 50);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W, t = w.terrain[i];
    if (t === T.WATER || t === T.ASPHALT || freeZone(x, y)) continue;
    const r = hash2(x, y, sd + 11);
    const v = Math.floor(hash2(x, y, sd + 13) * 256);
    if (t === T.CONCRETE) {
      if (r < 0.28) { w.obj[i] = OBJ.RUIN; w.objVar[i] = v; }
      else if (r < 0.5) { w.obj[i] = OBJ.RUBBLE; w.objVar[i] = v; }
      continue;
    }
    if (t === T.SAND) continue;
    const f = fbm(x * 0.09 + 20, y * 0.09 + 20, sd + 17);
    const dens = smoothstep(0.5, 0.66, f) * 0.78 + 0.02;
    if (r < dens) { w.obj[i] = OBJ.TREE; w.objVar[i] = v; continue; }
    const g = fbm(x * 0.12 + 50, y * 0.12, sd + 19);
    if (g > 0.68 && r < dens + 0.2) { w.obj[i] = OBJ.ROCK; w.objVar[i] = v; continue; }
    if (r < dens + 0.2 + 0.035) { w.obj[i] = hash2(x, y, sd + 23) < 0.2 ? OBJ.DEAD : OBJ.BUSH; w.objVar[i] = v; }
  }
  // auto abbandonate sulle strade
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W;
    if (w.terrain[i] === T.ASPHALT && !w.obj[i] && hash2(x, y, sd + 31) < 0.05) { w.obj[i] = OBJ.CAR; w.objVar[i] = Math.floor(hash2(x, y, sd + 37) * 256); }
  }
  // garantisce un minimo di risorse nel territorio
  const count = (o) => { let c = 0; for (let y = TR.y0; y <= TR.y1; y++) for (let x = TR.x0; x <= TR.x1; x++) if (w.obj[x + y * W] === o) c++; return c; };
  const sprinkle = (o, need, ok) => {
    let have = count(o), guard = 0;
    while (have < need && guard++ < 3000) {
      const x = rng.int(TR.x0, TR.x1), y = rng.int(TR.y0, TR.y1), i = x + y * W;
      if (w.obj[i] || freeZone(x, y) || !ok(w.terrain[i])) continue;
      w.obj[i] = o; w.objVar[i] = rng.int(0, 255); have++;
    }
  };
  sprinkle(OBJ.TREE, 70, (t) => t === T.GRASS || t === T.DIRT);
  sprinkle(OBJ.ROCK, 10, (t) => t === T.GRASS || t === T.DIRT);
  sprinkle(OBJ.RUIN, 6, (t) => t === T.CONCRETE);
  sprinkle(OBJ.RUBBLE, 8, (t) => t === T.CONCRETE);
  // un paio di auto sulla strada nel territorio
  let cars = count(OBJ.CAR), guard = 0;
  while (cars < 3 && guard++ < 500) {
    const x = rng.int(TR.x0, TR.x1), y = 48 + rng.int(0, 1), i = x + y * W;
    if (w.obj[i] || w.terrain[i] !== T.ASPHALT) continue;
    w.obj[i] = OBJ.CAR; w.objVar[i] = rng.int(0, 255); cars++;
  }

  // territorio e nebbia di guerra
  for (let y = TR.y0; y <= TR.y1; y++) for (let x = TR.x0; x <= TR.x1; x++) w.owned[x + y * W] = 1;
  for (let y = TR.y0 - 3; y <= TR.y1 + 3; y++) for (let x = TR.x0 - 3; x <= TR.x1 + 3; x++) if (w.inb(x, y)) w.explored[x + y * W] = 1;
  // costi di movimento iniziali
  const none = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) w.refresh(x, y, none);
  w.center = { x: cx, y: cy };
  return w;
}
