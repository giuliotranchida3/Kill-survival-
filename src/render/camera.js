import { CFG } from '../data/config.js';
import { clamp } from '../core/util.js';

export const HW = 32, HH = 16;
export const isoX = (gx, gy) => (gx - gy) * HW;
export const isoY = (gx, gy, z = 0) => (gx + gy) * HH - z;

export class Camera {
  constructor() { this.x = 0; this.y = 0; this.zoom = 1.25; this.w = 800; this.h = 600; this.vx = 0; this.vy = 0; this.minZoom = 0.45; this.maxZoom = 3; }
  resize(w, h) { this.w = w; this.h = h; this.clampZoom(); this.clampPos(); }
  centerOnGrid(gx, gy) { this.x = isoX(gx, gy); this.y = isoY(gx, gy); this.clampPos(); }
  toWorld(sx, sy) { return { x: (sx - this.w / 2) / this.zoom + this.x, y: (sy - this.h / 2) / this.zoom + this.y }; }
  screenToGrid(sx, sy) {
    const p = this.toWorld(sx, sy); const u = p.x / HW, v = p.y / HH;
    return { x: (u + v) / 2, y: (v - u) / 2 };
  }
  gridToScreen(gx, gy, z = 0) { return { x: (isoX(gx, gy) - this.x) * this.zoom + this.w / 2, y: (isoY(gx, gy, z) - this.y) * this.zoom + this.h / 2 }; }
  clampZoom() { this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom); }
  clampPos() {
    // il centro resta dentro la mappa
    const gx = (this.x / HW + this.y / HH) / 2, gy = (this.y / HH - this.x / HW) / 2;
    const cx = clamp(gx, 2, CFG.MAP_W - 2), cy = clamp(gy, 2, CFG.MAP_H - 2);
    if (cx !== gx || cy !== gy) { this.x = isoX(cx, cy); this.y = isoY(cx, cy); }
  }
  panScreen(dx, dy) { this.x -= dx / this.zoom; this.y -= dy / this.zoom; this.clampPos(); }
  zoomAt(sx, sy, factor) {
    const before = this.toWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x; this.y += before.y - after.y; this.clampPos();
  }
  update(dt) {
    if (Math.abs(this.vx) > 1 || Math.abs(this.vy) > 1) {
      this.x -= (this.vx * dt) / this.zoom; this.y -= (this.vy * dt) / this.zoom;
      const k = Math.pow(0.003, dt); this.vx *= k; this.vy *= k; this.clampPos();
    } else { this.vx = 0; this.vy = 0; }
  }
}
