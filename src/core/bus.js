export class Bus {
  constructor() { this.h = {}; }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); return () => { this.h[ev] = this.h[ev].filter((f) => f !== fn); }; }
  emit(ev, data) { const l = this.h[ev]; if (l) for (const f of l.slice()) f(data); }
}
