export const RES_KEYS = ['wood', 'stone', 'scrap', 'food', 'water', 'iron', 'ore', 'gears', 'fuel', 'ammo', 'medicine', 'bandages', 'weapons', 'wool', 'fertilizer', 'money'];
export class Stock {
  constructor() { this.res = {}; for (const k of RES_KEYS) this.res[k] = 0; this.baseCap = 100; this.waterBase = 60; this.cap = 100; this.capW = 60; }
  recalcCaps(buildings) {
    let c = this.baseCap, w = this.waterBase;
    for (const b of buildings.values()) if (b.state === 'built') { const v = b.def.lv[Math.min(b.level, b.def.lv.length - 1)].cap; if (v) c += v; if (b.def.capWater) w += b.def.capWater; }
    this.cap = c; this.capW = w;
  }
  capOf(k) { return k === 'water' ? this.capW : k === 'money' ? 1e9 : this.cap; }
  get(k) { return this.res[k] || 0; }
  has(cost) { for (const k in cost) if (this.get(k) < cost[k]) return false; return true; }
  missing(cost) { const m = {}; for (const k in cost) if (this.get(k) < cost[k]) m[k] = cost[k] - this.get(k); return m; }
  spend(cost) { for (const k in cost) this.res[k] -= cost[k]; }
  refund(cost) { for (const k in cost) this.res[k] = (this.res[k] || 0) + cost[k]; }
  add(k, n) { const room = Math.max(0, this.capOf(k) - this.get(k)); const a = Math.min(room, n); this.res[k] = this.get(k) + a; return a; }
  pack() { return { res: { ...this.res }, baseCap: this.baseCap, waterBase: this.waterBase }; }
  static unpack(d) { const s = new Stock(); s.res = { ...s.res, ...d.res }; s.baseCap = d.baseCap; s.waterBase = d.waterBase ?? 60; s.cap = s.baseCap; s.capW = s.waterBase; return s; }
}
