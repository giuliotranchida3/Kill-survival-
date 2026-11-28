import { CFG } from '../data/config.js';
import { smoothstep, clamp } from '../core/util.js';

export const SEASONS = ['Primavera', 'Estate', 'Autunno', 'Inverno'];
export const WEATHER_NAMES = { clear: 'Sereno', cloudy: 'Nuvoloso', rain: 'Pioggia', fog: 'Nebbia', snow: 'Neve' };

export class Clock {
  constructor(t = CFG.START_HOUR * CFG.HOUR_S) { this.t = t; }
  advance(dt) { this.t += dt; }
  get day() { return Math.floor(this.t / CFG.DAY_SECONDS) + 1; }
  get hour() { return (this.t % CFG.DAY_SECONDS) / CFG.HOUR_S; }
  get season() { return Math.floor(((this.day - 1) / CFG.SEASON_DAYS) % 4); }
  get dayOfSeason() { return ((this.day - 1) % CFG.SEASON_DAYS) + 1; }
  get year() { return Math.floor((this.day - 1) / (CFG.SEASON_DAYS * 4)) + 1; }
  // 0 = notte piena, 1 = giorno pieno
  daylight() {
    const L = [6.2, 7.2, 5.8, 4.6][this.season];
    const rise = 12 - L, set = 12 + L, h = this.hour;
    return smoothstep(rise - 0.9, rise + 0.9, h) * (1 - smoothstep(set - 0.9, set + 0.9, h));
  }
  isNight() { return this.hour >= 21 || this.hour < 5.5; }
  timeString() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

const WTABLE = {
  0: { clear: 4, cloudy: 3, rain: 3, fog: 1 },
  1: { clear: 7, cloudy: 2, rain: 1, fog: 0.3 },
  2: { clear: 3, cloudy: 3, rain: 4, fog: 2 },
  3: { clear: 3, cloudy: 3, snow: 4, fog: 2 },
};
const WTARGET = { clear: [0.05, 0, 0], cloudy: [0.6, 0, 0], rain: [0.85, 1, 0], snow: [0.8, 1, 0], fog: [0.35, 0, 0.7] };

export class Weather {
  constructor() { this.type = 'clear'; this.cloud = 0.05; this.precip = 0; this.fog = 0; this.timer = 3 * CFG.HOUR_S; }
  update(dt, clock, rng) {
    this.timer -= dt;
    if (this.timer <= 0) {
      const tab = WTABLE[clock.season]; let tot = 0; for (const k in tab) tot += tab[k];
      let r = rng.next() * tot, pick = 'clear';
      for (const k in tab) { r -= tab[k]; if (r <= 0) { pick = k; break; } }
      this.type = pick; this.timer = rng.float(2, 5) * CFG.HOUR_S;
    }
    const [c, p, f] = WTARGET[this.type]; const k = Math.min(1, dt * 0.12);
    this.cloud += (c - this.cloud) * k; this.precip += (p - this.precip) * k; this.fog += (f - this.fog) * k;
  }
  // moltiplicatore della velocità di lavoro all'aperto
  workMul() { return 1 - 0.18 * this.precip * (this.type === 'snow' ? 1.6 : 1); }
  get raining() { return this.type === 'rain' && this.precip > 0.15; }
  get snowing() { return this.type === 'snow' && this.precip > 0.15; }
  pack() { return { type: this.type, cloud: this.cloud, precip: this.precip, fog: this.fog, timer: this.timer }; }
  static unpack(d) { const w = new Weather(); Object.assign(w, d); return w; }
}
export { clamp };
