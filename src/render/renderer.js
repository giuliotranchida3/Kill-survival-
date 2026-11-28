import { CFG } from '../data/config.js';
import { OBJ, OBSTACLES, BUILDINGS } from '../data/buildings.js';
import { T } from '../sim/world.js';
import { taskTool } from '../sim/tasks.js';
import { hash2, lerp, clamp } from '../core/util.js';
import { HW, HH, isoX, isoY } from './camera.js';
import { drawObstacle, drawBuildingSprite, drawScaffold, drawSurvivor, drawEnemy, spriteHeight, shade } from './sprites.js';

const hex = (s) => { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb = (c, f = 1) => `rgb(${clamp(c[0] * f, 0, 255) | 0},${clamp(c[1] * f, 0, 255) | 0},${clamp(c[2] * f, 0, 255) | 0})`;
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const SNOW = [226, 232, 236];
const BASE = {
  [T.GRASS]: [['#6f9148', '#7aa04e', '#9b9b48', '#9fb09a'], 0],
  [T.DIRT]: [['#8f7250', '#8f7250', '#8a6c4a', '#8f7e68'], 1],
  [T.ASPHALT]: [['#4b4e53', '#4b4e53', '#4b4e53', '#585d62'], 2],
  [T.WATER]: [['#3b7391', '#3a7f9a', '#3a6a82', '#5d8da3'], 3],
  [T.CONCRETE]: [['#8c8c86', '#8c8c86', '#868680', '#9a9c9c'], 4],
  [T.SAND]: [['#c8b987', '#d2c18a', '#c0ae7c', '#d4d0bc'], 5],
};

function buildPalette() {
  // palette[stagione][terreno][variante 0..7][posseduto 0/1]
  const pal = [];
  for (let s = 0; s < 4; s++) {
    pal[s] = [];
    for (const t in BASE) {
      const c = hex(BASE[t][0][s]); const arr = [];
      for (let v = 0; v < 8; v++) { const f = 0.92 + v * 0.0225; arr.push([rgb(c, f * 0.8), rgb(c, f)]); }
      pal[s][t] = arr;
    }
  }
  return pal;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.pal = buildPalette(); this.tv = null;
    this.light = document.createElement('canvas'); this.lctx = this.light.getContext('2d');
    this.dpr = 1; this.w = 0; this.h = 0; this.frame = 0;
    this.settings = { effects: true, grid: true, labels: true };
  }
  resize(w, h, dpr) {
    this.dpr = dpr; this.w = w; this.h = h;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.light.width = Math.max(2, Math.round(w / 3)); this.light.height = Math.max(2, Math.round(h / 3));
  }
  initTiles(world) {
    this.tv = new Uint8Array(world.w * world.h);
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) this.tv[x + y * world.w] = (hash2(x, y, 13) * 8) | 0;
    this.tvFor = world;
  }

  draw(g, cam, view, time, settings = this.settings) {
    const ctx = this.ctx, world = g.world, W = world.w, H = world.h;
    if (this.tvFor !== world) this.initTiles(world);
    this.frame++;
    const season = g.clock.season, night = g.clock.daylight() < 0.35;
    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0e12'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const z = cam.zoom * dpr;
    ctx.setTransform(z, 0, 0, z, (cam.w / 2 - cam.x * cam.zoom) * dpr, (cam.h / 2 - cam.y * cam.zoom) * dpr);

    // area visibile in coordinate mondo
    const wx0 = cam.x - cam.w / 2 / cam.zoom, wx1 = cam.x + cam.w / 2 / cam.zoom, wy0 = cam.y - cam.h / 2 / cam.zoom, wy1 = cam.y + cam.h / 2 / cam.zoom;
    const a0 = wx0 / HW - 1, a1 = wx1 / HW + 1;                       // i - j
    const gb0 = wy0 / HH - 2, gb1 = wy1 / HH + 1;                      // i + j (terreno)
    const ob1 = wy1 / HH + 9;                                          // oggetti alti: margine extra sotto
    const rows = [];
    for (let j = 0; j < H; j++) {
      const imin = Math.max(0, Math.ceil(Math.max(a0 + j, gb0 - j))), imax = Math.min(W - 1, Math.floor(Math.min(a1 + j, ob1 - j)));
      rows.push(imin, imax);
    }
    const pal = this.pal[season], tv = this.tv;
    const detail = cam.zoom > 0.8;
    const t = time;

    // ---------- terreno ----------
    const border = new Path2D();
    let hasBorder = false;
    for (let j = 0; j < H; j++) {
      const imin = rows[j * 2], imax = Math.min(rows[j * 2 + 1], Math.floor(Math.min(a1 + j, gb1 - j)));
      for (let i = imin; i <= imax; i++) {
        const idx = i + j * W, px = (i - j) * HW, py = (i + j) * HH;
        if (!world.explored[idx]) { ctx.fillStyle = '#0b0e12'; this.diamond(px, py, 0.8); continue; }
        const own = world.owned[idx], ter = world.terrain[idx];
        ctx.fillStyle = pal[ter][tv[idx]][own]; this.diamond(px, py, 0.7);
        if (detail) {
          const hsh = hash2(i, j, 91);
          if (ter === T.GRASS && hsh < 0.3) {
            ctx.strokeStyle = season === 3 ? 'rgba(255,255,255,.5)' : 'rgba(35,70,25,.35)'; ctx.lineWidth = 1; ctx.beginPath();
            const bx = px + (hsh - 0.15) * 90, by = py + 16;
            ctx.moveTo(bx, by); ctx.lineTo(bx - 1.5, by - 4); ctx.moveTo(bx + 2, by); ctx.lineTo(bx + 3, by - 4.5); ctx.stroke();
          } else if (ter === T.WATER) {
            const ph = Math.sin(t * 1.3 + i * 0.9 + j * 0.5);
            if (ph > 0.55) { ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px - 7, py + 16); ctx.lineTo(px + 6, py + 16); ctx.stroke(); }
          } else if (ter === T.ASPHALT && hsh < 0.12) {
            ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px - 8, py + 12); ctx.lineTo(px + 2, py + 18); ctx.lineTo(px + 6, py + 15); ctx.stroke();
          }
        }
        // bordo della nebbia
        if (!world.explored[idx - 1] && i > 0 || !world.explored[idx + 1] && i < W - 1 || j > 0 && !world.explored[idx - W] || j < H - 1 && !world.explored[idx + W]) { ctx.fillStyle = 'rgba(11,14,18,.45)'; this.diamond(px, py, 0); }
        // bordo del territorio
        if (own) {
          if (i + 1 < W && !world.owned[idx + 1] || i + 1 >= W) { border.moveTo(px + HW, py + HH); border.lineTo(px, py + 2 * HH); hasBorder = true; }
          if (j + 1 < H && !world.owned[idx + W] || j + 1 >= H) { border.moveTo(px - HW, py + HH); border.lineTo(px, py + 2 * HH); hasBorder = true; }
          if (i > 0 && !world.owned[idx - 1]) { border.moveTo(px - HW, py + HH); border.lineTo(px, py); hasBorder = true; }
          if (j > 0 && !world.owned[idx - W]) { border.moveTo(px + HW, py + HH); border.lineTo(px, py); hasBorder = true; }
        }
      }
    }
    if (hasBorder) { ctx.strokeStyle = 'rgba(240,200,90,.75)'; ctx.lineWidth = 2.2; ctx.setLineDash([7, 5]); ctx.stroke(border); ctx.setLineDash([]); }

    // griglia di costruzione
    const building = view.tool && view.tool !== 'none';
    if (building && settings.grid) this.drawGrid(world, rows, a0, a1, gb1);

    const nearFn = (gx, gy, r) => { for (const s of g.survivors) if (!s.inside && Math.abs(s.x - gx) < r && Math.abs(s.y - gy) < r) return true; return false; };
    const env = {
      night, season, t, near: nearFn,
      typeAt: (gx, gy) => { if (!world.inb(gx, gy)) return ''; const id = world.bid[gx + gy * W]; if (!id) return ''; const b = g.buildings.get(id); return b ? b.def.kind : ''; },
      stockRatio: g.stock.res.wood / g.stock.cap, windF: 0.4 + 0.35 * Math.sin(g.clock.t / 700) + 0.4 * g.weather.precip,
    };

    // ---------- edifici piatti (strade, orti) e marcatori a terra ----------
    const list = [];
    for (const b of g.buildings.values()) {
      const idx = b.x + b.y * W;
      if (!world.explored[idx]) continue;
      const sx = isoX(b.x + b.w / 2, b.y + b.h / 2), sy = isoY(b.x + b.w / 2, b.y + b.h / 2);
      if (sx < wx0 - 160 || sx > wx1 + 160 || sy < wy0 - 160 || sy > wy1 + 200) continue;
      if (b.def.flat) {
        if (b.state === 'site') { ctx.globalAlpha = 0.35 + 0.65 * b.progress; drawBuildingSprite(ctx, b, env, t); ctx.globalAlpha = 1; } else drawBuildingSprite(ctx, b, env, t);
      } else list.push([b.x + b.y + b.w + b.h - 1.5, 1, b]);
    }
    // demolizioni in corso
    for (const tk of g.tasks.values()) {
      if (tk.type === 'demolish') this.flatQuad(tk.x, tk.y, tk.w, tk.h, 'rgba(220,60,40,.38)', 'rgba(255,120,90,.9)');
      else if (tk.type === 'clear') { this.flatQuad(tk.x, tk.y, 1, 1, 'rgba(240,160,40,.28)', 'rgba(255,190,70,.95)'); }
    }

    // ---------- oggetti ----------
    for (let j = 0; j < H; j++) {
      const imin = rows[j * 2], imax = rows[j * 2 + 1];
      for (let i = imin; i <= imax; i++) {
        const idx = i + j * W; const o = world.obj[idx];
        if (o && world.explored[idx]) list.push([i + j + 0.5, 0, idx, o]);
      }
    }
    for (const e of g.enemies) {
      const sx = isoX(e.x, e.y), sy = isoY(e.x, e.y);
      if (sx < wx0 - 40 || sx > wx1 + 40 || sy < wy0 - 20 || sy > wy1 + 80) continue;
      if (!world.explored[Math.floor(e.x) + Math.floor(e.y) * W]) continue;
      list.push([e.x + e.y + 0.02, 3, e]);
    }
    for (const v of g.visitors) list.push([v.x + v.y + 0.02, 4, v]);
    for (const s of g.survivors) {
      if (s.inside || s.away) continue;
      const sx = isoX(s.x, s.y), sy = isoY(s.x, s.y);
      if (sx < wx0 - 40 || sx > wx1 + 40 || sy < wy0 - 20 || sy > wy1 + 80) continue;
      if (!world.explored[Math.floor(s.x) + Math.floor(s.y) * W]) continue;
      list.push([s.x + s.y + 0.02, 2, s]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const it of list) {
      if (it[1] === 0) { const idx = it[2], i = idx % W, j = (idx / W) | 0; drawObstacle(ctx, it[3], i, j, world.objVar[idx], season, t); }
      else if (it[1] === 1) this.drawBuilding(it[2], env, t, g);
      else if (it[1] === 3) drawEnemy(ctx, it[2], t);
      else if (it[1] === 4) { const v = it[2]; drawSurvivor(ctx, { ...v.person, x: v.x, y: v.y, state: 'idle', facing: 1, anim: 0, use: null, sick: false }, t, {}); const bx = isoX(v.x, v.y), by = isoY(v.x, v.y) - 40 - Math.abs(Math.sin(t * 5)) * 4; ctx.font = '700 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = v.kind === 'mercante' ? '#f0b84a' : '#ff6a5a'; ctx.fillText(v.kind === 'mercante' ? '🪙' : '❗', bx, by); ctx.textAlign = 'left'; }
      else { const s = it[2]; let tool = null; if (s.state === 'work') { const tk = g.tasks.get(s.task); if (tk) tool = taskTool(tk); } drawSurvivor(ctx, s, t, { tool }); }
    }

    // tracciati dei colpi
    ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255,230,140,.9)';
    for (const s of g.survivors) if (s.shootT > 0 && s.shootAt) { ctx.beginPath(); ctx.moveTo(isoX(s.x, s.y), isoY(s.x, s.y, 14)); ctx.lineTo(isoX(s.shootAt[0], s.shootAt[1]), isoY(s.shootAt[0], s.shootAt[1], 10)); ctx.stroke(); }
    for (const b of g.buildings.values()) if (b.shootT > 0 && b.shootAt) { ctx.beginPath(); ctx.moveTo(isoX(b.x + 0.5, b.y + 0.5), isoY(b.x + 0.5, b.y + 0.5, 16)); ctx.lineTo(isoX(b.shootAt[0], b.shootAt[1]), isoY(b.shootAt[0], b.shootAt[1], 10)); ctx.stroke(); }
    // ---------- barre di avanzamento e icone ----------
    const inv = Math.max(1, 0.85 / cam.zoom);
    for (const tk of g.tasks.values()) {
      if (!tk.workers.length) continue;
      const p = clamp(1 - tk.remaining / tk.total, 0, 1);
      const b = tk.bid ? g.buildings.get(tk.bid) : null;
      const hgt = b ? spriteHeight(b) + 12 : 40;
      this.bar(tk.x + tk.w / 2, tk.y + tk.h / 2, hgt, p, tk.type === 'demolish' ? '#e0584a' : '#f0b84a', inv);
    }
    for (const b of g.buildings.values()) {
      if (b.state === 'site' && b.progress > 0 && !b.def.flat && b.def.kind !== 'fence' && b.progress < 1 && !hasWorker(g, b)) this.bar(b.x + b.w / 2, b.y + b.h / 2, spriteHeight(b) + 12, b.progress, '#8aa0a8', inv);
    }

    // ---------- selezione ----------
    const sel = view.selection;
    if (sel) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 5);
      if (sel.kind === 'building') { const b = g.buildings.get(sel.id); if (b) this.flatQuad(b.x, b.y, b.w, b.h, 'rgba(255,255,255,.12)', `rgba(255,255,255,${pulse})`, 2.2); }
      else if (sel.kind === 'survivor') { const s = g.survivorById(sel.id); if (s && !s.inside) { ctx.strokeStyle = `rgba(120,230,255,${pulse})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(isoX(s.x, s.y), isoY(s.x, s.y), 13, 6.5, 0, 0, 7); ctx.stroke(); this.label(s.x, s.y, 36, `${s.first} ${s.last}`, inv); } }
      else if (sel.kind === 'tile') this.flatQuad(sel.x, sel.y, 1, 1, 'rgba(255,255,255,.1)', `rgba(255,255,255,${pulse})`, 2);
    }

    // ---------- anteprime di costruzione ----------
    this.drawPreview(g, view, env, t);

    // ---------- illuminazione, meteo ----------
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (settings.effects) { this.drawLighting(g, cam, night); this.drawWeather(g, t); }
    else { const dl = g.clock.daylight(); if (dl < 1) { ctx.fillStyle = `rgba(10,16,50,${0.5 * (1 - dl)})`; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); } }
  }

  diamond(px, py, e) {
    const ctx = this.ctx; ctx.beginPath();
    ctx.moveTo(px, py - e); ctx.lineTo(px + HW + e, py + HH); ctx.lineTo(px, py + 2 * HH + e); ctx.lineTo(px - HW - e, py + HH); ctx.closePath(); ctx.fill();
  }
  flatQuad(x, y, w, h, fill, stroke, lw = 1.6) {
    const ctx = this.ctx; ctx.beginPath();
    ctx.moveTo(isoX(x, y), isoY(x, y)); ctx.lineTo(isoX(x + w, y), isoY(x + w, y)); ctx.lineTo(isoX(x + w, y + h), isoY(x + w, y + h)); ctx.lineTo(isoX(x, y + h), isoY(x, y + h)); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  bar(gx, gy, z, p, color, s = 1) {
    const ctx = this.ctx, x = isoX(gx, gy), y = isoY(gx, gy, z); const w = 30 * s, h = 4.5 * s;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); ctx.fillStyle = color; ctx.fillRect(x - w / 2, y, w * p, h);
  }
  label(gx, gy, z, text, s = 1) {
    const ctx = this.ctx, x = isoX(gx, gy), y = isoY(gx, gy, z);
    ctx.font = `600 ${11 * s}px system-ui, sans-serif`; ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 8 * s;
    ctx.fillStyle = 'rgba(10,14,18,.75)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 12 * s, w, 16 * s, 4 * s); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(text, x, y); ctx.textAlign = 'left';
  }
  drawGrid(world, rows, a0, a1, gb1) {
    const ctx = this.ctx, W = world.w; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let j = 0; j < world.h; j++) {
      const imin = rows[j * 2], imax = Math.min(rows[j * 2 + 1], Math.floor(Math.min(a1 + j, gb1 - j)));
      for (let i = imin; i <= imax; i++) {
        const idx = i + j * W; if (!world.owned[idx] || !world.explored[idx]) continue;
        const px = (i - j) * HW, py = (i + j) * HH;
        ctx.moveTo(px, py); ctx.lineTo(px + HW, py + HH); ctx.lineTo(px, py + 2 * HH);
      }
    }
    ctx.stroke();
  }

  drawBuilding(b, env, t, g) {
    const ctx = this.ctx;
    if (b.state === 'built') {
      if (b.demolish) ctx.globalAlpha = 0.85;
      drawBuildingSprite(ctx, b, env, t); ctx.globalAlpha = 1;
      if (b.hp < (b.def.lv[Math.min(b.level, b.def.lv.length - 1)].hp) * 0.5 && !b.def.flat && b.def.kind !== 'fence' && b.def.kind !== 'gate') { /* danneggiato */ }
      return;
    }
    // cantiere: sprite rivelato dal basso verso l'alto + impalcatura
    if (b.def.kind === 'fence' || b.def.kind === 'gate') { ctx.globalAlpha = 0.3 + 0.7 * b.progress; drawBuildingSprite(ctx, b, env, t); ctx.globalAlpha = 1; return; }
    const hs = spriteHeight(b); const bottom = isoY(b.x + b.w, b.y + b.h), top = isoY(b.x, b.y, hs + 14);
    const range = bottom - top, clipTop = bottom - range * Math.max(0.05, b.progress);
    drawScaffold(ctx, b);
    ctx.save(); ctx.beginPath(); ctx.rect(isoX(b.x, b.y + b.h) - 30, clipTop, isoX(b.x + b.w, b.y) - isoX(b.x, b.y + b.h) + 60, bottom - clipTop + 10); ctx.clip();
    ctx.globalAlpha = 0.92; drawBuildingSprite(ctx, b, env, t); ctx.restore(); ctx.globalAlpha = 1;
  }

  drawPreview(g, view, env, t) {
    const ctx = this.ctx;
    const fake = (type, x, y, rot, w, h) => ({ id: 0, type, x, y, rot, w, h, level: 0, hp: 9999, beds: [], state: 'built', def: BUILDINGS[type], progress: 1 });
    if (view.tool === 'place' && view.ghost) {
      const gh = view.ghost, def = BUILDINGS[gh.type]; const sz = gh.rot & 1 ? [def.h, def.w] : [def.w, def.h];
      const ok = gh.ok;
      this.flatQuad(gh.x, gh.y, sz[0], sz[1], ok ? 'rgba(80,220,120,.35)' : 'rgba(240,70,60,.4)', ok ? 'rgba(120,255,160,.95)' : 'rgba(255,110,100,.95)', 2);
      ctx.globalAlpha = ok ? 0.7 : 0.4; drawBuildingSprite(ctx, fake(gh.type, gh.x, gh.y, gh.rot, sz[0], sz[1]), env, t); ctx.globalAlpha = 1;
    } else if (view.tool === 'line' && view.line) {
      const def = BUILDINGS[view.line.type];
      for (const tl of view.line.tiles) {
        this.flatQuad(tl.x, tl.y, 1, 1, tl.ok ? 'rgba(80,220,120,.3)' : 'rgba(240,70,60,.4)', tl.ok ? 'rgba(120,255,160,.8)' : 'rgba(255,110,100,.8)', 1.4);
      }
      if (view.line.tiles.length < 80) for (const tl of view.line.tiles) if (tl.ok) { ctx.globalAlpha = 0.6; drawBuildingSprite(ctx, fake(view.line.type, tl.x, tl.y, 0, 1, 1), env, t); ctx.globalAlpha = 1; }
    } else if (view.tool === 'rect' && view.rect) {
      const r = view.rect; const col = r.kind === 'demolish' ? ['rgba(240,70,60,.18)', 'rgba(255,120,100,.8)'] : ['rgba(240,170,50,.16)', 'rgba(255,200,90,.85)'];
      this.flatQuad(r.x0, r.y0, r.x1 - r.x0 + 1, r.y1 - r.y0 + 1, col[0], col[1], 2);
      for (const h of r.hits) this.flatQuad(h.x, h.y, h.w || 1, h.h || 1, r.kind === 'demolish' ? 'rgba(240,70,60,.4)' : 'rgba(255,190,60,.4)', null);
    } else if (view.tool === 'move' && view.ghost) {
      const gh = view.ghost, b = g.buildings.get(gh.id); if (!b) return;
      const sz = gh.rot & 1 ? [b.def.h, b.def.w] : [b.def.w, b.def.h];
      this.flatQuad(gh.x, gh.y, sz[0], sz[1], gh.ok ? 'rgba(80,200,255,.35)' : 'rgba(240,70,60,.4)', gh.ok ? 'rgba(120,230,255,.95)' : 'rgba(255,110,100,.95)', 2);
      ctx.globalAlpha = 0.65; drawBuildingSprite(ctx, { ...fake(b.type, gh.x, gh.y, gh.rot, sz[0], sz[1]), level: b.level }, env, t); ctx.globalAlpha = 1;
    }
  }

  drawLighting(g, cam, night) {
    const ctx = this.ctx, cw = this.canvas.width, ch = this.canvas.height;
    const dl = g.clock.daylight(), dark = 1 - dl;
    const tw = Math.max(0, 1 - Math.abs(dl * 2 - 1)) * (dl > 0.02 && dl < 0.98 ? 1 : 0);
    const cloud = g.weather.cloud;
    const alpha = clamp(0.64 * dark + 0.16 * cloud * dl + 0.1 * g.weather.precip, 0, 0.78);
    if (alpha < 0.01) return;
    const N = [8, 14, 48], D = [150, 60, 40];
    const c = mixc(N, D, tw * 0.75);
    const lc = this.lctx, lw = this.light.width, lh = this.light.height;
    lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, lw, lh);
    lc.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`; lc.fillRect(0, 0, lw, lh);
    const sx = lw / cam.w, sy = lh / cam.h;
    lc.globalCompositeOperation = 'destination-out';
    const lights = [];
    if (dark > 0.05) {
      for (const b of g.buildings.values()) {
        if (b.state !== 'built' || !g.world.explored[b.x + b.y * g.world.w]) continue;
        if (b.def.light) lights.push([b.x + 0.5, b.y + 0.5, 10, b.def.light, 1]);
        else if (b.def.shelter >= 0.5 && b.def.walk !== true && b.beds.some(Boolean)) lights.push([b.x + b.w / 2, b.y + b.h / 2, 14, 2.2, 0.55]);
        else if (b.type === 'kitchen_basic') lights.push([b.x + 1, b.y + 1, 10, 2.5, 0.5]);
        else if (b.type === 'tower' || b.type === 'command' || b.type === 'infirmary' || b.type === 'barracks') lights.push([b.x + b.w / 2, b.y + b.h / 2, 26, 3.2, 0.7]);
        if (b.fire) lights.push([b.x + b.w / 2, b.y + b.h / 2, 14, 4, 1]);
      }
    }
    for (const L of lights) {
      const p = cam.gridToScreen(L[0], L[1], L[2]); const r = L[3] * HW * 1.25 * cam.zoom * Math.min(sx, sy) * 1.0;
      const fl = 1 + Math.sin(this.frame * 0.3 + L[0] * 5) * 0.04;
      const gr = lc.createRadialGradient(p.x * sx, p.y * sy, 0, p.x * sx, p.y * sy, r * fl);
      gr.addColorStop(0, `rgba(0,0,0,${L[4]})`); gr.addColorStop(0.55, `rgba(0,0,0,${L[4] * 0.55})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = gr; lc.beginPath(); lc.arc(p.x * sx, p.y * sy, r * fl, 0, 7); lc.fill();
    }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.light, 0, 0, cw, ch);
    // bagliore caldo additivo
    if (dark > 0.15) {
      ctx.globalCompositeOperation = 'lighter';
      for (const L of lights) {
        const p = cam.gridToScreen(L[0], L[1], L[2]); const px = p.x * this.dpr, py = p.y * this.dpr; const r = L[3] * HW * 0.9 * cam.zoom * this.dpr;
        const gr = ctx.createRadialGradient(px, py, 0, px, py, r);
        const a = 0.2 * dark * L[4] * (1 + Math.sin(this.frame * 0.4 + L[1] * 3) * 0.08);
        gr.addColorStop(0, `rgba(255,150,60,${a})`); gr.addColorStop(1, 'rgba(255,100,20,0)');
        ctx.fillStyle = gr; ctx.fillRect(px - r, py - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  drawWeather(g, t) {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height, wt = g.weather;
    if (wt.fog > 0.02) { ctx.fillStyle = `rgba(190,198,204,${wt.fog * 0.38})`; ctx.fillRect(0, 0, w, h); }
    if (wt.precip > 0.04) {
      const n = Math.floor(wt.precip * (wt.type === 'snow' ? 90 : 170) * Math.min(1.4, w / 800 + 0.3));
      const sc = this.dpr;
      if (wt.type === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (let i = 0; i < n; i++) { const x = ((i * 137.5 + Math.sin(t * 0.6 + i) * 30 + t * 12) % (w / sc + 40)) * sc, y = ((i * 71.3 + t * 55 * (0.6 + (i % 5) * 0.12)) % (h / sc)) * sc; ctx.fillRect(x, y, 2.2 * sc, 2.2 * sc); }
      } else {
        ctx.strokeStyle = 'rgba(190,210,235,.5)'; ctx.lineWidth = 1 * sc; ctx.beginPath();
        for (let i = 0; i < n; i++) { const x = ((i * 97.3 + t * 90) % (w / sc + 60) - 30) * sc, y = ((i * 53.7 + t * 620 * (0.8 + (i % 4) * 0.12)) % (h / sc)) * sc; ctx.moveTo(x, y); ctx.lineTo(x - 5 * sc, y + 14 * sc); }
        ctx.stroke();
      }
    }
  }
}
function hasWorker(g, b) { for (const t of g.tasks.values()) if (t.bid === b.id && t.workers.length) return true; return false; }
