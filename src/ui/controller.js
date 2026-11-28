import { BUILDINGS, sizeOf, OBSTACLES, OBJ } from '../data/buildings.js';
import { checkPlace, placeBuilding, designateClear, designateDemolish, checkMove, moveBuilding, hasTaskAt } from '../sim/construction.js';
import { clamp } from '../core/util.js';

// Gestione input (touch + mouse + tastiera), strumenti di costruzione e selezione.
export class Controller {
  constructor(canvas, cam, view, hooks) {
    this.canvas = canvas; this.cam = cam; this.view = view; this.hooks = hooks; this.g = null;
    this.ptrs = new Map(); this.gesture = null; this.keys = new Set();
    this.bind();
  }
  setGame(g) { this.g = g; this.cancelTool(); this.view.selection = null; this.view.follow = null; }

  // ---------- strumenti ----------
  cancelTool() { const v = this.view; v.tool = 'none'; v.ghost = null; v.line = null; v.rect = null; v.pending = null; this.hooks.onTool(); }
  startPlace(type) {
    const v = this.view; this.cancelTool(); v.selection = null;
    v.tool = 'place'; v.ghost = { type, x: 0, y: 0, rot: 0, ok: false, reason: '' };
    const c = this.cam.screenToGrid(this.cam.w / 2, this.cam.h * 0.42); this.moveGhost(c.x, c.y);
    this.hooks.onTool();
  }
  startLine(type) { const v = this.view; this.cancelTool(); v.selection = null; v.tool = 'line'; v.line = { type, tiles: [] }; this.hooks.onTool(); }
  startRect(kind) { const v = this.view; this.cancelTool(); v.selection = null; v.tool = 'rect'; v.rect = null; v.rectKind = kind; this.hooks.onTool(); }
  startMove(id) {
    const v = this.view; const b = this.g.buildings.get(id); if (!b) return; this.cancelTool();
    v.tool = 'move'; v.ghost = { id, x: b.x, y: b.y, rot: b.rot, ok: true }; this.hooks.onTool();
  }
  rotate() {
    const gh = this.view.ghost; if (!gh) return;
    gh.rot = (gh.rot + 1) & 3; this.revalidate();
  }
  moveGhost(gx, gy) {
    const gh = this.view.ghost; if (!gh) return;
    const type = this.view.tool === 'move' ? this.g.buildings.get(gh.id).type : gh.type;
    const sz = sizeOf(BUILDINGS[type], gh.rot);
    gh.x = Math.floor(gx - sz.w / 2 + 0.5); gh.y = Math.floor(gy - sz.h / 2 + 0.5);
    this.revalidate();
  }
  revalidate() {
    const v = this.view, gh = v.ghost; if (!gh || !this.g) return;
    if (v.tool === 'place') {
      const c = checkPlace(this.g, gh.type, gh.x, gh.y, gh.rot);
      gh.ok = c.ok; gh.reason = c.reason || '';
      if (c.ok && !this.g.stock.has(BUILDINGS[gh.type].cost)) { gh.ok = false; gh.reason = 'Materiali insufficienti'; }
    } else if (v.tool === 'move') { const c = checkMove(this.g, gh.id, gh.x, gh.y, gh.rot); gh.ok = c.ok; gh.reason = c.reason || ''; }
    this.hooks.onTool();
  }
  confirm() {
    const v = this.view, g = this.g;
    if (v.tool === 'place' && v.ghost) {
      const gh = v.ghost;
      if (!gh.ok) { this.hooks.toast(gh.reason || 'Posizione non valida', 'warn'); return; }
      const b = placeBuilding(g, gh.type, gh.x, gh.y, gh.rot);
      if (b) { this.hooks.toast(`${b.def.name}: cantiere avviato`, 'ok'); this.revalidate(); }
    } else if (v.tool === 'move' && v.ghost) {
      const gh = v.ghost; if (!gh.ok) { this.hooks.toast(gh.reason || 'Posizione non valida', 'warn'); return; }
      moveBuilding(g, gh.id, gh.x, gh.y, gh.rot); this.cancelTool();
    } else if (v.tool === 'line' && v.line && v.line.tiles.length) {
      const def = BUILDINGS[v.line.type]; let n = 0, lack = false;
      for (const t of v.line.tiles) { if (!t.ok) continue; if (!g.stock.has(def.cost)) { lack = true; break; } if (placeBuilding(g, v.line.type, t.x, t.y, 0)) n++; }
      this.hooks.toast(n ? `${n} × ${def.name}: lavori avviati${lack ? ' (materiali esauriti)' : ''}` : (lack ? 'Materiali insufficienti' : 'Nessun punto valido'), n ? 'ok' : 'warn');
      v.line.tiles = []; v.pending = null; this.hooks.onTool();
    } else if (v.tool === 'rect' && v.rect && v.rect.hits.length) {
      let n = 0;
      for (const h of v.rect.hits) { if (v.rect.kind === 'demolish') { if (designateDemolish(g, h.id)) n++; } else if (designateClear(g, h.x, h.y)) n++; }
      this.hooks.toast(v.rect.kind === 'demolish' ? `${n} demolizioni assegnate` : `${n} elementi da dissodare assegnati`, 'ok');
      v.rect = null; v.pending = null; this.hooks.onTool();
    }
  }
  buildLine(a, b) {
    const type = this.view.line.type, g = this.g; const dx = b.x - a.x, dy = b.y - a.y; const tiles = [];
    if (Math.abs(dx) >= Math.abs(dy)) { const s = dx >= 0 ? 1 : -1; for (let x = a.x; x !== b.x + s; x += s) tiles.push({ x, y: a.y }); }
    else { const s = dy >= 0 ? 1 : -1; for (let y = a.y; y !== b.y + s; y += s) tiles.push({ x: a.x, y }); }
    for (const t of tiles) t.ok = checkPlace(g, type, t.x, t.y, 0).ok;
    this.view.line.tiles = tiles;
    const def = BUILDINGS[type]; const valid = tiles.filter((t) => t.ok).length;
    this.view.line.count = valid; this.view.line.cost = Object.fromEntries(Object.entries(def.cost).map(([k, v]) => [k, v * valid]));
    this.hooks.onTool();
  }
  buildRect(a, b) {
    const g = this.g, w = g.world; const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const kind = this.view.rectKind; const hits = [], seen = new Set();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!w.inb(x, y) || !w.owned[w.idx(x, y)] || !w.explored[w.idx(x, y)]) continue;
      if (kind === 'clear') { if (w.obj[w.idx(x, y)] && !hasTaskAt(g, x, y)) hits.push({ x, y }); }
      else { const id = w.bid[w.idx(x, y)]; if (id && !seen.has(id)) { seen.add(id); const bb = g.buildings.get(id); if (bb && !bb.demolish) hits.push({ id, x: bb.x, y: bb.y, w: bb.w, h: bb.h }); } }
    }
    this.view.rect = { kind, x0, y0, x1, y1, hits }; this.hooks.onTool();
  }

  // ---------- selezione ----------
  select(sel) { this.view.selection = sel; this.hooks.onSelect(); }
  pick(sx, sy) {
    const g = this.g, cam = this.cam; let best = null, bd = Math.max(20, 22 * cam.zoom) ** 2;
    for (const s of g.survivors) {
      if (s.inside) continue; const p = cam.gridToScreen(s.x, s.y, 11 * s.look.scale);
      const d = (p.x - sx) ** 2 + (p.y - sy) ** 2; if (d < bd) { bd = d; best = s; }
    }
    if (best) return { kind: 'survivor', id: best.id };
    const gp = cam.screenToGrid(sx, sy); const tx = Math.floor(gp.x), ty = Math.floor(gp.y);
    // oggetti alti: prova anche la tile "sotto" (più in basso sullo schermo)
    for (const [ox, oy] of [[0, 0], [1, 1], [1, 0], [0, 1]]) {
      const x = tx + ox, y = ty + oy; if (!g.world.inb(x, y) || !g.world.explored[g.world.idx(x, y)]) continue;
      const id = g.world.bid[g.world.idx(x, y)]; if (id) return { kind: 'building', id };
      const o = g.world.obj[g.world.idx(x, y)]; if (o && ox + oy <= 1) return { kind: 'tile', x, y };
    }
    return null;
  }
  tap(sx, sy) {
    const v = this.view, gp = this.cam.screenToGrid(sx, sy);
    if (v.tool === 'place' || v.tool === 'move') { this.moveGhost(gp.x, gp.y); return; }
    if (v.tool === 'line' || v.tool === 'rect') {
      const t = { x: Math.floor(gp.x), y: Math.floor(gp.y) };
      if (v.tool === 'line') this.buildLine(t, t); else this.buildRect(t, t);
      return;
    }
    this.view.follow = null;
    this.select(this.pick(sx, sy));
  }

  // ---------- input ----------
  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e)); c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e)); c.addEventListener('pointercancel', (e) => this.up(e, true));
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; this.keys.add(e.key.toLowerCase()); this.hooks.onKey(e); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }
  paintMode() { const t = this.view.tool; return t === 'line' || t === 'rect'; }
  down(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY, sx: e.offsetX, sy: e.offsetY, t: performance.now(), button: e.button, moved: false });
    this.cam.vx = this.cam.vy = 0;
    if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()];
      this.gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      this.paint = null; this.view.follow = null;
    } else if (this.ptrs.size === 1) this.gesture = { type: 'single', pan: e.pointerType === 'mouse' && e.button !== 0 };
  }
  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) { // hover del mouse
      if (e.pointerType === 'mouse' && (this.view.tool === 'place' || this.view.tool === 'move')) { const gp = this.cam.screenToGrid(e.offsetX, e.offsetY); this.moveGhost(gp.x, gp.y); }
      return;
    }
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY;
    if (this.gesture && this.gesture.type === 'pinch' && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      this.cam.panScreen(cx - this.gesture.cx, cy - this.gesture.cy);
      if (this.gesture.d > 0) this.cam.zoomAt(cx, cy, d / this.gesture.d);
      this.gesture.d = d; this.gesture.cx = cx; this.gesture.cy = cy; return;
    }
    if (this.ptrs.size !== 1) return;
    if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 7) p.moved = true;
    if (!p.moved) return;
    if (this.paintMode() && !this.gesture.pan) {
      const a = this.cam.screenToGrid(p.sx, p.sy), b = this.cam.screenToGrid(p.x, p.y);
      const A = { x: Math.floor(a.x), y: Math.floor(a.y) }, B = { x: Math.floor(b.x), y: Math.floor(b.y) };
      if (this.view.tool === 'line') this.buildLine(A, B); else this.buildRect(A, B);
      this.paint = true; return;
    }
    this.view.follow = null;
    this.cam.panScreen(dx, dy);
    const now = performance.now(), dt = Math.max(1, now - (p.lt || now - 16)) / 1000; p.lt = now;
    this.cam.vx = this.cam.vx * 0.5 + (dx / dt) * 0.5; this.cam.vy = this.cam.vy * 0.5 + (dy / dt) * 0.5;
  }
  up(e, cancel) {
    const p = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId);
    if (!p) return;
    if (this.gesture && this.gesture.type === 'pinch') { if (this.ptrs.size < 2) { this.gesture = this.ptrs.size ? { type: 'single', pan: true, dead: true } : null; } this.cam.vx = this.cam.vy = 0; return; }
    if (this.gesture && this.gesture.dead) { this.gesture = null; return; }
    if (!cancel && !p.moved && performance.now() - p.t < 600 && p.button === 0) this.tap(p.x, p.y);
    else if (p.moved && !this.paint) { if (performance.now() - (p.lt || 0) > 90) { this.cam.vx = this.cam.vy = 0; } }
    this.paint = null; this.gesture = null;
  }
  update(dt) {
    const k = this.keys; let dx = 0, dy = 0;
    if (k.has('a') || k.has('arrowleft')) dx += 1; if (k.has('d') || k.has('arrowright')) dx -= 1;
    if (k.has('w') || k.has('arrowup')) dy += 1; if (k.has('s') || k.has('arrowdown')) dy -= 1;
    if (dx || dy) { this.view.follow = null; this.cam.panScreen(dx * 600 * dt, dy * 600 * dt); }
    if (k.has('+') || k.has('=')) this.cam.zoomAt(this.cam.w / 2, this.cam.h / 2, 1 + dt * 1.5);
    if (k.has('-')) this.cam.zoomAt(this.cam.w / 2, this.cam.h / 2, 1 - dt * 1.5);
  }
}
export { clamp };
