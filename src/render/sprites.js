// Sprite procedurali (nessun asset esterno): tutto è disegnato con poligoni in coordinate isometriche.
import { HW, HH } from './camera.js';
import { OBJ } from '../data/buildings.js';
import { PROFESSIONS, SKIN, HAIR } from '../data/people.js';
import { hash2 } from '../core/util.js';
import { CROPS } from '../data/crops.js';

const X = (gx, gy) => (gx - gy) * HW;
const Y = (gx, gy, z = 0) => (gx + gy) * HH - z;

const cache = new Map();
export function shade(hex, f) {
  const key = hex + f; let v = cache.get(key); if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f >= 1) { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; } else { r *= f; g *= f; b *= f; }
  v = `rgb(${r | 0},${g | 0},${b | 0})`; cache.set(key, v); return v;
}
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = ((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t, g = ((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t, bl = (pa & 255) * (1 - t) + (pb & 255) * t;
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl | 0).toString(16).slice(1).replace(/\..*/, '');
}

function Q(ctx, fill, stroke, ...pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; const px = X(p[0], p[1]), py = Y(p[0], p[1], p[2] || 0); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke(); }
}
function L(ctx, color, lw, a, b) {
  ctx.beginPath(); ctx.moveTo(X(a[0], a[1]), Y(a[0], a[1], a[2] || 0)); ctx.lineTo(X(b[0], b[1]), Y(b[0], b[1], b[2] || 0));
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
}
function box(ctx, x, y, w, h, z0, z1, top, left, right, stroke) {
  Q(ctx, left, stroke, [x, y + h, z0], [x + w, y + h, z0], [x + w, y + h, z1], [x, y + h, z1]);
  Q(ctx, right, stroke, [x + w, y, z0], [x + w, y + h, z0], [x + w, y + h, z1], [x + w, y, z1]);
  Q(ctx, top, stroke, [x, y, z1], [x + w, y, z1], [x + w, y + h, z1], [x, y + h, z1]);
}
// rettangolo su una faccia: face 'L' (rivolta a +y) o 'R' (rivolta a +x)
function face(ctx, f, x, y, w, h, u0, u1, z0, z1, fill, stroke) {
  if (f === 'L') Q(ctx, fill, stroke, [x + u0 * w, y + h, z0], [x + u1 * w, y + h, z0], [x + u1 * w, y + h, z1], [x + u0 * w, y + h, z1]);
  else Q(ctx, fill, stroke, [x + w, y + u0 * h, z0], [x + w, y + u1 * h, z0], [x + w, y + u1 * h, z1], [x + w, y + u0 * h, z1]);
}
function plankLines(ctx, f, x, y, w, h, z0, z1, n, color) {
  for (let i = 1; i < n; i++) { const z = z0 + ((z1 - z0) * i) / n; if (f === 'L') L(ctx, color, 0.6, [x, y + h, z], [x + w, y + h, z]); else L(ctx, color, 0.6, [x + w, y, z], [x + w, y + h, z]); }
}
// tetto a due falde. axis 'x': colmo parallelo all'asse x
function gable(ctx, x, y, w, h, zE, zR, axis, slope, slopeDark, gableC, ov = 0.12) {
  const x0 = x - ov, y0 = y - ov, x1 = x + w + ov, y1 = y + h + ov;
  if (axis === 'x') {
    const ym = y + h / 2;
    Q(ctx, slopeDark, null, [x0, y0, zE], [x1, y0, zE], [x1, ym, zR], [x0, ym, zR]);
    Q(ctx, gableC, null, [x1, y, zE], [x1, y + h, zE], [x1, ym, zR]);
    Q(ctx, slope, 'rgba(0,0,0,.25)', [x0, y1, zE], [x1, y1, zE], [x1, ym, zR], [x0, ym, zR]);
  } else {
    const xm = x + w / 2;
    Q(ctx, slopeDark, null, [x0, y0, zE], [x0, y1, zE], [xm, y1, zR], [xm, y0, zR]);
    Q(ctx, gableC, null, [x, y1, zE], [x + w, y1, zE], [xm, y1, zR]);
    Q(ctx, slope, 'rgba(0,0,0,.25)', [x1, y0, zE], [x1, y1, zE], [xm, y1, zR], [xm, y0, zR]);
  }
}
function shadowEll(ctx, gx, gy, rx, ry, a = 0.28) {
  ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(X(gx, gy), Y(gx, gy), rx, ry, 0, 0, 7); ctx.fill();
}
function shadowQuad(ctx, x, y, w, h, a = 0.25) {
  Q(ctx, `rgba(0,0,0,${a})`, null, [x - 0.05, y - 0.05, 0], [x + w + 0.28, y - 0.05, 0], [x + w + 0.28, y + h + 0.28, 0], [x - 0.05, y + h + 0.28, 0]);
}

// ---------- OSTACOLI ----------
const LEAF = { 0: ['#4f7a35', '#5d8a3e', '#3f6a2d'], 1: ['#3f7030', '#4d8038', '#356028'], 2: ['#b0702a', '#c28a30', '#8f5a22'], 3: ['#6a6f6a', '#7a7f78', '#5a5f5a'] };
export function drawTree(ctx, i, j, v, season, t) {
  const cx = i + 0.5, cy = j + 0.5, px = X(cx, cy), py = Y(cx, cy);
  const pine = (v & 3) === 0, sway = Math.sin(t * 1.4 + i * 0.7 + j * 0.3) * 1.3;
  const sc = 0.85 + ((v >> 2) & 7) / 20;
  shadowEll(ctx, cx + 0.15, cy + 0.15, 17 * sc, 7 * sc);
  const col = LEAF[season];
  ctx.save(); ctx.translate(px, py); ctx.scale(sc, sc);
  ctx.fillStyle = '#5a4026'; ctx.fillRect(-2.5, -26, 5, 26);
  if (season === 3) {   // inverno: rami spogli con neve
    ctx.strokeStyle = '#5a4026'; ctx.lineWidth = 1.6;
    for (const [a, b] of [[-12, -46], [10, -50], [-4, -58], [6, -38], [-9, -34]]) { ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(a + sway * 0.5, b); ctx.stroke(); }
    if (pine) { ctx.fillStyle = '#3a5a3a'; ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(0, -62); ctx.lineTo(14, -20); ctx.fill(); ctx.fillStyle = '#e8eef0'; ctx.beginPath(); ctx.moveTo(-9, -34); ctx.lineTo(0, -62); ctx.lineTo(9, -34); ctx.fill(); }
  } else if (pine) {
    for (let k = 0; k < 3; k++) {
      const w = 17 - k * 3.5, y0 = -16 - k * 16, y1 = y0 - 24;
      ctx.fillStyle = k === 0 ? col[2] : k === 1 ? col[0] : col[1];
      ctx.beginPath(); ctx.moveTo(-w, y0); ctx.lineTo(sway * (k + 1) * 0.3, y1); ctx.lineTo(w, y0); ctx.closePath(); ctx.fill();
    }
  } else {
    const blobs = [[-9, -34, 13], [9, -36, 12], [0, -46, 14], [0, -30, 15]];
    for (let k = 0; k < blobs.length; k++) { const b = blobs[k]; ctx.fillStyle = col[k % 3]; ctx.beginPath(); ctx.arc(b[0] + sway * (b[1] / -40), b[1], b[2], 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.arc(-4 + sway * 0.4, -50, 8, 0, 7); ctx.fill();
  }
  ctx.restore();
}
export function drawBush(ctx, i, j, v, season) {
  const cx = i + 0.5, cy = j + 0.5, px = X(cx, cy), py = Y(cx, cy); const col = LEAF[season];
  shadowEll(ctx, cx, cy, 11, 5, 0.2);
  for (const [dx, dy, r, k] of [[-5, -5, 7, 0], [5, -6, 6, 1], [0, -10, 7, 2]]) { ctx.fillStyle = col[k]; ctx.beginPath(); ctx.arc(px + dx, py + dy, r, 0, 7); ctx.fill(); }
  if (season === 1 && v & 1) { ctx.fillStyle = '#c0404a'; for (const [dx, dy] of [[-4, -6], [3, -9], [6, -4]]) { ctx.beginPath(); ctx.arc(px + dx, py + dy, 1.4, 0, 7); ctx.fill(); } }
}
export function drawDead(ctx, i, j, v) {
  const cx = i + 0.5, cy = j + 0.5, px = X(cx, cy), py = Y(cx, cy);
  shadowEll(ctx, cx, cy, 10, 4, 0.2);
  ctx.strokeStyle = '#4a3c30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 28); ctx.stroke();
  ctx.lineWidth = 1.6; for (const [a, b] of [[-10, -40], [9, -38], [-6, -33], [5, -44]]) { ctx.beginPath(); ctx.moveTo(px, py - 22); ctx.lineTo(px + a, py + b); ctx.stroke(); }
}
export function drawRock(ctx, i, j, v, season) {
  const cx = i + 0.5, cy = j + 0.5, px = X(cx, cy), py = Y(cx, cy); const s = 0.9 + (v % 5) * 0.08;
  shadowEll(ctx, cx + 0.1, cy + 0.1, 20 * s, 8 * s);
  ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
  ctx.fillStyle = '#6f7274'; ctx.beginPath(); ctx.moveTo(-18, -2); ctx.lineTo(-12, -16); ctx.lineTo(0, -22); ctx.lineTo(13, -14); ctx.lineTo(18, -2); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c8f90'; ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(0, -22); ctx.lineTo(13, -14); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#585b5d'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(13, -14); ctx.lineTo(18, -2); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
  if (season === 3) { ctx.fillStyle = '#e8eef0'; ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(0, -22); ctx.lineTo(13, -14); ctx.lineTo(0, -10); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
export function drawRubble(ctx, i, j, v) {
  const cx = i + 0.5, cy = j + 0.5, px = X(cx, cy), py = Y(cx, cy);
  shadowEll(ctx, cx, cy, 20, 8, 0.2);
  const cols = ['#8d8d86', '#7a7a74', '#a09d92', '#6b6a66'];
  for (let k = 0; k < 7; k++) {
    const a = hash2(v, k, 5) * 6.28, r = hash2(v, k, 6) * 14, w = 5 + hash2(v, k, 7) * 7, hh = 3 + hash2(v, k, 8) * 6;
    const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r * 0.5 - 2;
    ctx.fillStyle = cols[k & 3]; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 4, y - hh); ctx.lineTo(x + w / 3, y - hh * 0.8); ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#7a4a34'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px - 6, py - 4); ctx.lineTo(px - 2, py - 16); ctx.moveTo(px + 5, py - 3); ctx.lineTo(px + 9, py - 13); ctx.stroke();
}
export function drawRuin(ctx, i, j, v) {
  const x = i + 0.1, y = j + 0.1; const hh = 18 + (v % 4) * 8;
  shadowQuad(ctx, x, y, 0.8, 0.8, 0.2);
  const alongX = v & 1;
  const C = ['#a3a198', '#8a887f', '#75736b'];
  if (alongX) { box(ctx, x, y + 0.2, 0.85, 0.28, 0, hh, C[0], C[1], C[2], 'rgba(0,0,0,.3)'); box(ctx, x, y + 0.2, 0.3, 0.28, hh, hh + 12, C[0], C[1], C[2]); }
  else { box(ctx, x + 0.2, y, 0.28, 0.85, 0, hh, C[0], C[1], C[2], 'rgba(0,0,0,.3)'); box(ctx, x + 0.2, y + 0.55, 0.28, 0.3, hh, hh + 10, C[0], C[1], C[2]); }
  // finestra sfondata
  if (alongX) face(ctx, 'L', x, y + 0.2, 0.85, 0.28, 0.5, 0.8, 6, hh - 4, '#2c2f33'); else face(ctx, 'R', x + 0.2, y, 0.28, 0.85, 0.3, 0.6, 6, hh - 4, '#2c2f33');
  ctx.strokeStyle = '#7a4a34'; ctx.lineWidth = 1; const px = X(x + 0.4, y + 0.4), py = Y(x + 0.4, y + 0.4, hh + 10);
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 3, py - 9); ctx.stroke();
  // macerie ai piedi
  ctx.fillStyle = '#8a887f'; for (let k = 0; k < 3; k++) { const rx = X(x + 0.7 + hash2(v, k, 1) * 0.2, y + 0.75) + k * 4 - 4, ry = Y(x + 0.7, y + 0.9); ctx.fillRect(rx, ry - 3, 5, 3); }
}
export function drawCar(ctx, i, j, v, season) {
  const x = i + 0.5, y = j + 0.5; const alongX = v & 1; const bodies = ['#8a3a30', '#4a5f7a', '#7a7a70', '#5f6a4a', '#a08040', '#555'];
  const body = bodies[(v >> 1) % bodies.length], rust = '#6a4a34';
  shadowQuad(ctx, x - 0.4, y - 0.25, 0.8, 0.5, 0.25);
  if (alongX) {
    box(ctx, x - 0.42, y - 0.22, 0.84, 0.44, 2, 10, shade(body, 1.15), shade(body, 0.85), shade(body, 0.68), 'rgba(0,0,0,.35)');
    box(ctx, x - 0.2, y - 0.2, 0.42, 0.4, 10, 17, shade(body, 1.1), '#2a3036', '#1f2429');
  } else {
    box(ctx, x - 0.22, y - 0.42, 0.44, 0.84, 2, 10, shade(body, 1.15), shade(body, 0.85), shade(body, 0.68), 'rgba(0,0,0,.35)');
    box(ctx, x - 0.2, y - 0.2, 0.4, 0.42, 10, 17, shade(body, 1.1), '#2a3036', '#1f2429');
  }
  // ruggine / ruote
  ctx.fillStyle = rust; const px = X(x, y), py = Y(x, y, 8); ctx.globalAlpha = 0.5; ctx.fillRect(px - 8, py - 2, 6, 3); ctx.globalAlpha = 1;
  ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.ellipse(px - 12, py + 6, 3.5, 2, 0, 0, 7); ctx.ellipse(px + 12, py + 6, 3.5, 2, 0, 0, 7); ctx.fill();
}
export function drawObstacle(ctx, o, i, j, v, season, t) {
  switch (o) {
    case OBJ.TREE: return drawTree(ctx, i, j, v, season, t);
    case OBJ.BUSH: return drawBush(ctx, i, j, v, season);
    case OBJ.ROCK: return drawRock(ctx, i, j, v, season);
    case OBJ.RUBBLE: return drawRubble(ctx, i, j, v);
    case OBJ.CAR: return drawCar(ctx, i, j, v, season);
    case OBJ.RUIN: return drawRuin(ctx, i, j, v);
    case OBJ.DEAD: return drawDead(ctx, i, j, v);
  }
}

// ---------- EDIFICI ----------
const WOOD = ['#b8895a', '#8d6a43', '#72552f'], PLANK = 'rgba(40,25,10,.35)';
function doorFor(rot) { return rot === 1 ? 'R' : 'L'; }

function drawShack(ctx, b, env) {
  const { x, y, w, h } = b; const axis = w >= h ? 'x' : 'y'; const H = 26;
  shadowQuad(ctx, x, y, w, h);
  const lit = env.night ? '#ffd27a' : '#6d8794';
  box(ctx, x, y, w, h, 0, H, WOOD[0], '#9a7a55', '#7a6044', 'rgba(0,0,0,.3)');
  plankLines(ctx, 'L', x, y, w, h, 0, H, 7, PLANK); plankLines(ctx, 'R', x, y, w, h, 0, H, 7, PLANK);
  const df = doorFor(b.rot);
  face(ctx, df, x, y, w, h, 0.42, 0.62, 0, 17, '#3b2a1c');
  const wf = df === 'L' ? 'L' : 'R';
  face(ctx, wf, x, y, w, h, 0.14, 0.3, 9, 18, lit, '#3b2a1c');
  if (w * h >= 6) face(ctx, wf, x, y, w, h, 0.74, 0.88, 9, 18, lit, '#3b2a1c');
  face(ctx, df === 'L' ? 'R' : 'L', x, y, w, h, 0.4, 0.58, 9, 18, lit, '#3b2a1c');
  gable(ctx, x, y, w, h, H, H + 13, axis, '#a8603e', '#8a4c30', '#7a6044', 0.18);
  // lamiere
  const slopeLines = axis === 'x' ? w : h;
  for (let k = 1; k < slopeLines * 2; k++) { const u = k / (slopeLines * 2); if (axis === 'x') L(ctx, 'rgba(60,20,10,.35)', 0.7, [x + u * w, y + h + 0.18, H - 0.5], [x + u * w, y + h / 2, H + 13]); else L(ctx, 'rgba(60,20,10,.35)', 0.7, [x + w + 0.18, y + u * h, H - 0.5], [x + w / 2, y + u * h, H + 13]); }
  if (b.level > 0) { face(ctx, 'L', x, y, w, h, 0, 1, 0, 3, '#6a5a44'); }
}
function drawHouse(ctx, b, env) {
  const { x, y, w, h } = b; const axis = w >= h ? 'x' : 'y'; const H = 32;
  shadowQuad(ctx, x, y, w, h);
  const lit = env.night ? '#ffd27a' : '#7a95a2';
  box(ctx, x, y, w, h, 0, H, '#d8c8a8', '#c8b690', '#a8977a', 'rgba(0,0,0,.3)');
  plankLines(ctx, 'L', x, y, w, h, 0, H, 9, 'rgba(70,50,30,.3)'); plankLines(ctx, 'R', x, y, w, h, 0, H, 9, 'rgba(70,50,30,.3)');
  const df = doorFor(b.rot), of = df === 'L' ? 'R' : 'L';
  face(ctx, df, x, y, w, h, 0.42, 0.58, 0, 20, '#4a3020');
  face(ctx, df, x, y, w, h, 0.12, 0.3, 11, 22, lit, '#4a3020'); face(ctx, df, x, y, w, h, 0.7, 0.88, 11, 22, lit, '#4a3020');
  face(ctx, of, x, y, w, h, 0.2, 0.4, 11, 22, lit, '#4a3020'); face(ctx, of, x, y, w, h, 0.6, 0.8, 11, 22, lit, '#4a3020');
  gable(ctx, x, y, w, h, H, H + 18, axis, '#7a3a34', '#5e2c28', '#c8b690', 0.22);
  box(ctx, x + w * 0.7, y + h * 0.15, 0.3, 0.3, H, H + 20, '#6a5a50', '#5a4a40', '#483a32');
}
function drawTent(ctx, b, env) {
  const { x, y, w, h } = b; const axis = (b.rot & 1) ? 'y' : 'x'; const Hh = 26;
  shadowQuad(ctx, x, y, w, h, 0.22);
  const C = ['#8a9a62', '#76865a', '#5f6e48'];
  if (axis === 'x') {
    const ym = y + h / 2;
    Q(ctx, C[2], null, [x, y, 0], [x + w, y, 0], [x + w, ym, Hh], [x, ym, Hh]);
    Q(ctx, C[2], 'rgba(0,0,0,.3)', [x + w, y, 0], [x + w, y + h, 0], [x + w, ym, Hh]);
    Q(ctx, C[0], 'rgba(0,0,0,.3)', [x, y + h, 0], [x + w, y + h, 0], [x + w, ym, Hh], [x, ym, Hh]);
    Q(ctx, '#2a2118', null, [x + w, y + h * 0.3, 0], [x + w, y + h * 0.7, 0], [x + w, ym, Hh * 0.62]);
    L(ctx, '#caa86a', 1.2, [x, ym, Hh], [x + w, ym, Hh]);
  } else {
    const xm = x + w / 2;
    Q(ctx, C[2], null, [x, y, 0], [x, y + h, 0], [xm, y + h, Hh], [xm, y, Hh]);
    Q(ctx, C[1], 'rgba(0,0,0,.3)', [x, y + h, 0], [x + w, y + h, 0], [xm, y + h, Hh]);
    Q(ctx, C[0], 'rgba(0,0,0,.3)', [x + w, y, 0], [x + w, y + h, 0], [xm, y + h, Hh], [xm, y, Hh]);
    Q(ctx, '#2a2118', null, [x + w * 0.3, y + h, 0], [x + w * 0.7, y + h, 0], [xm, y + h, Hh * 0.62]);
    L(ctx, '#caa86a', 1.2, [xm, y, Hh], [xm, y + h, Hh]);
  }
  if (env.night && b.beds.some(Boolean)) { ctx.fillStyle = 'rgba(255,200,110,.25)'; ctx.beginPath(); ctx.arc(X(x + w / 2, y + h / 2), Y(x + w / 2, y + h / 2, 10), 14, 0, 7); ctx.fill(); }
}
function drawBedroll(ctx, b) {
  const x = b.x, y = b.y; const col = ['#7a4a4a', '#4a5a7a', '#6a6a3a', '#5a3a6a'][b.id % 4];
  Q(ctx, '#3e342a', null, [x + 0.12, y + 0.1, 0], [x + 0.88, y + 0.1, 0], [x + 0.88, y + 0.9, 0], [x + 0.12, y + 0.9, 0]);
  Q(ctx, col, 'rgba(0,0,0,.3)', [x + 0.18, y + 0.16, 1], [x + 0.82, y + 0.16, 1], [x + 0.82, y + 0.84, 1], [x + 0.18, y + 0.84, 1]);
  Q(ctx, '#e4dccb', 'rgba(0,0,0,.25)', [x + 0.2, y + 0.2, 2], [x + 0.46, y + 0.2, 2], [x + 0.46, y + 0.8, 2], [x + 0.2, y + 0.8, 2]);
}
function crate(ctx, x, y, z, s, k) { box(ctx, x, y, s, s, z, z + s * 22, '#b89462', '#9a7a4a', '#7e6238', 'rgba(0,0,0,.35)'); }
function drawStorage(ctx, b, env) {
  const { x, y, w, h } = b; const H = 20;
  shadowQuad(ctx, x, y, w, h);
  box(ctx, x, y, w, h, 0, H, '#8d9094', '#7a7d80', '#62666a', 'rgba(0,0,0,.35)');
  plankLines(ctx, 'L', x, y, w, h, 0, H, 5, 'rgba(0,0,0,.18)'); plankLines(ctx, 'R', x, y, w, h, 0, H, 5, 'rgba(0,0,0,.18)');
  const df = doorFor(b.rot);
  face(ctx, df, x, y, w, h, 0.3, 0.7, 0, 15, '#4a3a2c', '#2a2118'); L(ctx, '#2a2118', 1, df === 'L' ? [x + w * 0.5, y + h, 0] : [x + w, y + h * 0.5, 0], df === 'L' ? [x + w * 0.5, y + h, 15] : [x + w, y + h * 0.5, 15]);
  Q(ctx, '#8a5a3c', 'rgba(0,0,0,.3)', [x - 0.1, y - 0.1, H], [x + w + 0.1, y - 0.1, H], [x + w + 0.1, y + h + 0.1, H], [x - 0.1, y + h + 0.1, H]);
  Q(ctx, '#a06a46', null, [x - 0.1, y - 0.1, H], [x + w + 0.1, y - 0.1, H], [x + w + 0.1, y + h + 0.1, H], [x - 0.1, y + h + 0.1, H + 4]);
  const full = env.stockRatio || 0;
  if (full > 0.25) crate(ctx, x + w + 0.06, y + 0.2, 0, 0.28);
  if (full > 0.5) crate(ctx, x + w + 0.06, y + 0.55, 0, 0.28);
  if (full > 0.75) crate(ctx, x + w + 0.06, y + 0.2, 6, 0.28);
}
function drawStorageLarge(ctx, b, env) {
  const { x, y, w, h } = b; const H = 30; const axis = w >= h ? 'x' : 'y';
  shadowQuad(ctx, x, y, w, h);
  box(ctx, x, y, w, h, 0, H, '#8d9094', '#7a7d80', '#62666a', 'rgba(0,0,0,.35)');
  plankLines(ctx, 'L', x, y, w, h, 0, H, 6, 'rgba(0,0,0,.18)'); plankLines(ctx, 'R', x, y, w, h, 0, H, 6, 'rgba(0,0,0,.18)');
  const df = doorFor(b.rot); face(ctx, df, x, y, w, h, 0.3, 0.7, 0, 22, '#4a3a2c', '#2a2118');
  gable(ctx, x, y, w, h, H, H + 12, axis, '#6a7480', '#545e6a', '#7a7d80', 0.2);
  if ((env.stockRatio || 0) > 0.4) crate(ctx, x + w + 0.06, y + 0.3, 0, 0.3);
}
function drawStorageBasic(ctx, b, env) {
  const { x, y } = b;
  shadowQuad(ctx, x, y, 2, 2, 0.22);
  crate(ctx, x + 0.1, y + 0.1, 0, 0.5); crate(ctx, x + 0.7, y + 0.15, 0, 0.5); crate(ctx, x + 0.2, y + 0.9, 0, 0.55); crate(ctx, x + 1.1, y + 0.95, 0, 0.55);
  crate(ctx, x + 0.4, y + 0.45, 11, 0.5);
  Q(ctx, '#3f7a96', 'rgba(0,0,0,.3)', [x + 0.05, y + 0.1, 24], [x + 1.3, y + 0.1, 20], [x + 1.6, y + 1.5, 14], [x + 0.2, y + 1.5, 16]);
  Q(ctx, '#4f8aa6', null, [x + 0.05, y + 0.1, 24], [x + 1.3, y + 0.1, 20], [x + 1.0, y + 0.8, 22]);
}
function drawKitchen(ctx, b, env, t) {
  const { x, y } = b; const H = 26;
  shadowQuad(ctx, x, y, 2, 2, 0.22);
  Q(ctx, '#5a4a38', null, [x, y, 0], [x + 2, y, 0], [x + 2, y + 2, 0], [x, y + 2, 0]);
  for (const [px, py] of [[0.05, 0.05], [1.85, 0.05], [0.05, 1.85], [1.85, 1.85]]) box(ctx, x + px, y + py, 0.1, 0.1, 0, H, '#8d6a43', '#7a5a38', '#5e4428');
  box(ctx, x + 0.2, y + 0.2, 0.8, 0.6, 0, 11, '#5a5d60', '#4a4d50', '#3a3d40', 'rgba(0,0,0,.4)');
  box(ctx, x + 0.4, y + 0.3, 0.12, 0.12, 11, 30, '#3a3d40', '#34373a', '#2a2d30');
  ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.ellipse(X(x + 1.45, y + 1.3), Y(x + 1.45, y + 1.3, 5), 7, 3.5, 0, 0, 7); ctx.fill();
  box(ctx, x + 1.2, y + 1.2, 0.5, 0.2, 0, 8, '#8d6a43', '#7a5a38', '#5e4428');
  Q(ctx, '#a8603e', 'rgba(0,0,0,.3)', [x - 0.15, y - 0.15, H + 3], [x + 2.15, y - 0.15, H + 3], [x + 2.15, y + 2.15, H - 3], [x - 0.15, y + 2.15, H - 3]);
  // fumo
  for (let k = 0; k < 3; k++) { const ph = (t * 0.5 + k / 3) % 1; ctx.fillStyle = `rgba(200,200,200,${0.35 * (1 - ph)})`; ctx.beginPath(); ctx.arc(X(x + 0.45, y + 0.35) + ph * 6, Y(x + 0.45, y + 0.35, 32 + ph * 26), 3 + ph * 5, 0, 7); ctx.fill(); }
}
function drawLatrine(ctx, b) {
  const { x, y } = b;
  shadowQuad(ctx, x + 0.15, y + 0.15, 0.7, 0.7, 0.22);
  box(ctx, x + 0.15, y + 0.15, 0.7, 0.7, 0, 24, '#9a7a55', '#8a6a48', '#6e5238', 'rgba(0,0,0,.3)');
  plankLines(ctx, 'L', x + 0.15, y + 0.15, 0.7, 0.7, 0, 24, 6, PLANK);
  face(ctx, 'L', x + 0.15, y + 0.15, 0.7, 0.7, 0.25, 0.75, 0, 18, '#4a3322');
  face(ctx, 'L', x + 0.15, y + 0.15, 0.7, 0.7, 0.42, 0.58, 12, 16, '#c8a850');
  Q(ctx, '#7a5a3a', 'rgba(0,0,0,.3)', [x + 0.05, y + 0.05, 26], [x + 0.95, y + 0.05, 26], [x + 0.95, y + 0.95, 24], [x + 0.05, y + 0.95, 24]);
}
function drawCampfire(ctx, b, env, t) {
  const cx = b.x + 0.5, cy = b.y + 0.5, px = X(cx, cy), py = Y(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(px, py, 15, 7, 0, 0, 7); ctx.fill();
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28; ctx.fillStyle = k % 2 ? '#7c7f80' : '#92969a'; ctx.beginPath(); ctx.ellipse(px + Math.cos(a) * 11, py + Math.sin(a) * 5.5 - 2, 3.4, 2.6, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px - 9, py - 1); ctx.lineTo(px + 7, py - 6); ctx.moveTo(px - 7, py - 6); ctx.lineTo(px + 9, py); ctx.stroke();
  const f = 1 + Math.sin(t * 11 + b.id) * 0.12 + Math.sin(t * 17) * 0.08;
  const flame = (c, w, hgt, dy) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(px - w, py - 3 + dy); ctx.quadraticCurveTo(px - w * 0.7, py - hgt * 0.6, px + Math.sin(t * 9) * 1.5, py - hgt * f); ctx.quadraticCurveTo(px + w * 0.7, py - hgt * 0.6, px + w, py - 3 + dy); ctx.closePath(); ctx.fill(); };
  flame('#e0561c', 8, 26, 0); flame('#f5a62a', 5.5, 19, 0); flame('#ffe28a', 3, 11, 0);
}
function drawGarden(ctx, b, env, t) {
  const { x, y, w, h } = b; const f = b.field; const crop = f && f.crop ? CROPS[f.crop] : null;
  const wet = f ? f.water : 0.5;
  const soilDry = [107, 78, 46], soilWet = [64, 44, 28];
  const mixc = (k) => `rgb(${soilDry[0] + (soilWet[0] - soilDry[0]) * k | 0},${soilDry[1] + (soilWet[1] - soilDry[1]) * k | 0},${soilDry[2] + (soilWet[2] - soilDry[2]) * k | 0})`;
  Q(ctx, '#7a5a36', 'rgba(0,0,0,.35)', [x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]);
  Q(ctx, mixc(wet), null, [x + 0.08, y + 0.08, 0.5], [x + w - 0.08, y + 0.08, 0.5], [x + w - 0.08, y + h - 0.08, 0.5], [x + 0.08, y + h - 0.08, 0.5]);
  const stage = f ? f.stage : 'growing', g = f ? f.growth : 0.5;
  if (stage === 'empty') {   // terra incolta: zolle
    ctx.fillStyle = 'rgba(40,28,16,.45)';
    for (let k = 0; k < w * h * 2; k++) { const gx = x + 0.2 + hash2(b.x + k, b.y, 8) * (w - 0.4), gy = y + 0.2 + hash2(b.x, b.y + k, 9) * (h - 0.4); ctx.beginPath(); ctx.ellipse(X(gx, gy), Y(gx, gy, 1), 3.2, 1.6, 0, 0, 7); ctx.fill(); }
  } else {
    for (let r = 0; r < h; r++) {
      L(ctx, '#3c2a18', 2.6, [x + 0.12, y + r + 0.5, 1], [x + w - 0.12, y + r + 0.5, 1]);
      if (stage === 'prepared') continue;
      for (let k = 0; k < w * 3; k++) {
        const gx = x + 0.2 + k / 3, gy = y + r + 0.5; const px = X(gx, gy), py = Y(gx, gy, 1);
        if (g < 0.12) { ctx.fillStyle = '#c8b07a'; ctx.fillRect(px - 1, py - 1, 1.6, 1.2); continue; }
        const sc = 0.3 + 0.7 * g, ripe = stage === 'ready';
        const leaf = ripe ? '#7aa83c' : f.water <= 0.2 ? '#a8b04a' : f.blight ? '#8a8a3a' : '#4fa03a';
        ctx.strokeStyle = leaf; ctx.lineWidth = 1.5;
        const sw = Math.sin(t * 1.6 + k + r) * 0.8 * g;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 3 * sc + sw, py - 8 * sc); ctx.moveTo(px, py); ctx.lineTo(px + 3 * sc + sw, py - 9 * sc); ctx.moveTo(px, py); ctx.lineTo(px + sw * 0.5, py - 11 * sc); ctx.stroke();
        if (ripe && crop) { ctx.fillStyle = crop.color; ctx.beginPath(); ctx.arc(px + 2, py - 5, 2.2, 0, 7); ctx.arc(px - 2, py - 7, 2, 0, 7); ctx.fill(); }
        else if (f.blight && k % 3 === 0) { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(px - 1, py - 5, 2, 2); }
      }
    }
  }
  L(ctx, '#a07a4a', 1.6, [x, y + h, 1.5], [x + w, y + h, 1.5]); L(ctx, '#8a6a3e', 1.6, [x + w, y, 1.5], [x + w, y + h, 1.5]);
  if (stage === 'growing' && f.water <= 0.2) { ctx.font = '700 13px sans-serif'; ctx.fillText('💧', X(x + w / 2, y + h / 2) - 7, Y(x + w / 2, y + h / 2, 14)); }
  if (stage === 'ready') { ctx.font = '700 14px sans-serif'; ctx.fillText(crop ? crop.icon : '🌾', X(x + w / 2, y + h / 2) - 8, Y(x + w / 2, y + h / 2, 16)); }
}
function drawWell(ctx, b, env, t) {
  const x = b.x, y = b.y;
  shadowQuad(ctx, x + 0.05, y + 0.05, 0.9, 0.9, 0.22);
  box(ctx, x + 0.1, y + 0.1, 0.8, 0.8, 0, 9, '#9a9a94', '#85857f', '#6b6b66', 'rgba(0,0,0,.35)');
  Q(ctx, '#2f6a8a', null, [x + 0.22, y + 0.22, 9.2], [x + 0.78, y + 0.22, 9.2], [x + 0.78, y + 0.78, 9.2], [x + 0.22, y + 0.78, 9.2]);
  L(ctx, '#6e5232', 3, [x + 0.12, y + 0.88, 9], [x + 0.12, y + 0.88, 30]); L(ctx, '#6e5232', 3, [x + 0.88, y + 0.12, 9], [x + 0.88, y + 0.12, 30]);
  Q(ctx, '#a8603e', 'rgba(0,0,0,.3)', [x + 0.0, y + 0.0, 32], [x + 1.0, y + 0.0, 32], [x + 1.0, y + 1.0, 28], [x + 0.0, y + 1.0, 28]);
  L(ctx, '#3a2a1a', 1, [x + 0.5, y + 0.5, 30], [x + 0.5, y + 0.5, 15]); box(ctx, x + 0.43, y + 0.43, 0.14, 0.14, 11, 16, '#8d6a43', '#7a5a38', '#5e4428');
}
function drawCistern(ctx, b, env) {
  const { x, y } = b;
  shadowQuad(ctx, x, y, 2, 2, 0.22);
  box(ctx, x + 0.1, y + 0.1, 1.8, 1.8, 0, 16, '#7d8b94', '#6a7880', '#55626a', 'rgba(0,0,0,.4)');
  Q(ctx, '#2f6a8a', 'rgba(0,0,0,.3)', [x + 0.2, y + 0.2, 16.2], [x + 1.8, y + 0.2, 16.2], [x + 1.8, y + 1.8, 16.2], [x + 0.2, y + 1.8, 16.2]);
  for (let k = 1; k < 4; k++) L(ctx, 'rgba(0,0,0,.25)', 0.8, [x + 0.1, y + 1.9, k * 4], [x + 1.9, y + 1.9, k * 4]);
  box(ctx, x + 1.6, y + 1.9, 0.14, 0.14, 0, 9, '#555', '#444', '#333');
}
function drawKitchenWood(ctx, b, env, t) {
  const { x, y, w, h } = b; const H = 26;
  shadowQuad(ctx, x, y, w, h, 0.22);
  Q(ctx, '#5a4a38', null, [x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]);
  for (const [px, py] of [[0.05, 0.05], [w - 0.15, 0.05], [0.05, h - 0.15], [w - 0.15, h - 0.15]]) box(ctx, x + px, y + py, 0.1, 0.1, 0, H, '#8d6a43', '#7a5a38', '#5e4428');
  box(ctx, x + 0.2, y + 0.2, 1.1, 0.7, 0, 11, '#5a5d60', '#4a4d50', '#3a3d40', 'rgba(0,0,0,.4)');
  box(ctx, x + 0.4, y + 0.3, 0.12, 0.12, 11, 34, '#3a3d40', '#34373a', '#2a2d30');
  box(ctx, x + 1.5, y + 1.0, 1.3, 0.55, 0, 8, '#b8895a', '#9a7648', '#7e5f38', 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.ellipse(X(x + 0.8, y + 0.55), Y(x + 0.8, y + 0.55, 12), 6, 3, 0, 0, 7); ctx.fill();
  gable(ctx, x, y, w, h, H, H + 10, 'x', '#a8603e', '#8a4c30', '#6e5232', 0.15);
  for (let k = 0; k < 3; k++) { const ph = (t * 0.5 + k / 3) % 1; ctx.fillStyle = `rgba(200,200,200,${0.35 * (1 - ph)})`; ctx.beginPath(); ctx.arc(X(x + 0.45, y + 0.35) + ph * 6, Y(x + 0.45, y + 0.35, 38 + ph * 24), 3 + ph * 5, 0, 7); ctx.fill(); }
}
function drawBathroom(ctx, b, env) {
  const { x, y, w, h } = b; const H = 26;
  shadowQuad(ctx, x, y, w, h);
  box(ctx, x, y, w, h, 0, H, '#cfd4d6', '#b8bec0', '#9ea5a8', 'rgba(0,0,0,.3)');
  plankLines(ctx, 'L', x, y, w, h, 0, H, 6, 'rgba(0,0,0,.15)');
  face(ctx, 'L', x, y, w, h, 0.12, 0.4, 0, 19, '#4f7a96'); face(ctx, 'L', x, y, w, h, 0.6, 0.88, 0, 19, '#4f7a96');
  face(ctx, 'R', x, y, w, h, 0.3, 0.7, 10, 20, env.night ? '#ffd27a' : '#7a95a2');
  Q(ctx, '#7a8a92', 'rgba(0,0,0,.3)', [x - 0.1, y - 0.1, H], [x + w + 0.1, y - 0.1, H], [x + w + 0.1, y + h + 0.1, H - 3], [x - 0.1, y + h + 0.1, H - 3]);
  L(ctx, '#556', 2, [x + 0.3, y + 0.3, H], [x + 0.3, y + 0.3, H + 10]); ctx.fillStyle = '#7ab0d0'; ctx.fillRect(X(x + 0.3, y + 0.3) - 3, Y(x + 0.3, y + 0.3, H + 12), 6, 2.5);
}
function drawPrefab(ctx, b, env) {
  const { x, y, w, h } = b; const axis = w >= h ? 'x' : 'y'; const H = 28;
  shadowQuad(ctx, x, y, w, h);
  const lit = env.night ? '#ffd27a' : '#7a95a2';
  box(ctx, x, y, w, h, 0, H, '#e6e8e4', '#d2d5d0', '#b2b6b0', 'rgba(0,0,0,.3)');
  for (let k = 1; k < w * 2; k++) L(ctx, 'rgba(0,0,0,.12)', 0.7, [x + k / 2, y + h, 0], [x + k / 2, y + h, H]);
  const df = b.rot === 1 ? 'R' : 'L', of = df === 'L' ? 'R' : 'L';
  face(ctx, df, x, y, w, h, 0.44, 0.56, 0, 19, '#4a5560');
  for (const u of [0.1, 0.24, 0.68, 0.82]) face(ctx, df, x, y, w, h, u, u + 0.1, 10, 21, lit, '#3a4550');
  for (const u of [0.2, 0.6]) face(ctx, of, x, y, w, h, u, u + 0.2, 10, 21, lit, '#3a4550');
  gable(ctx, x, y, w, h, H, H + 8, axis, '#6c7a86', '#56626c', '#d2d5d0', 0.2);
}
function drawRoad(ctx, b) {
  const x = b.x, y = b.y;
  Q(ctx, '#9a8a68', null, [x + 0.04, y + 0.04, 0], [x + 0.96, y + 0.04, 0], [x + 0.96, y + 0.96, 0], [x + 0.04, y + 0.96, 0]);
  Q(ctx, '#a99a76', 'rgba(70,55,35,.55)', [x + 0.12, y + 0.12, 0], [x + 0.88, y + 0.12, 0], [x + 0.88, y + 0.88, 0], [x + 0.12, y + 0.88, 0]);
  ctx.fillStyle = 'rgba(60,50,35,.35)'; for (let k = 0; k < 4; k++) { const gx = x + 0.2 + hash2(b.x + k, b.y, 3) * 0.6, gy = y + 0.2 + hash2(b.x, b.y + k, 4) * 0.6; ctx.fillRect(X(gx, gy), Y(gx, gy), 1.6, 1); }
}

function isLink(env, gx, gy) { const t = env.typeAt(gx, gy); return t === 'fence' || t === 'gate'; }
function drawFence(ctx, b, env) {
  const x = b.x, y = b.y, cx = x + 0.5, cy = y + 0.5; const hpr = b.hp / (b.def.lv[Math.min(b.level, b.def.lv.length - 1)].hp); const broken = hpr < 0.2, weak = hpr < 0.5;
  const strong = b.level > 0;
  const wood = strong ? '#8a8d90' : '#a07a4c', dark = strong ? '#5e6165' : '#6e5232';
  const links = [[1, 0], [0, 1]];
  for (const [dx, dy] of links) {
    if (!isLink(env, x + dx, y + dy)) continue;
    const bx = cx + dx, by = cy + dy;
    for (const z of [6, 12]) {
      if (broken && z === 12) continue;
      const sag = weak && z === 12 ? -2 : 0;
      L(ctx, dark, 2.4, [cx, cy, z], [bx, by, z + sag]); L(ctx, wood, 1.4, [cx, cy, z + 0.4], [bx, by, z + 0.4 + sag]);
    }
  }
  if (!isLink(env, x + 1, y) && !isLink(env, x - 1, y) && !isLink(env, x, y + 1) && !isLink(env, x, y - 1)) { L(ctx, dark, 2.4, [cx - 0.3, cy + 0.3, 8], [cx + 0.3, cy - 0.3, 8]); }
  const lean = broken ? 3 : weak ? 1.2 : 0;
  const px = X(cx, cy), py = Y(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(px + 1, py + 1, 6, 2.6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + lean, py - (broken ? 11 : 17)); ctx.stroke();
  ctx.strokeStyle = wood; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + lean, py - (broken ? 11 : 17)); ctx.stroke();
  if (weak) { ctx.strokeStyle = 'rgba(20,10,0,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px - 1, py - 8); ctx.lineTo(px + 2, py - 5); ctx.stroke(); }
}
function drawGate(ctx, b, env) {
  const x = b.x, y = b.y; const alongX = isLink(env, x + 1, y) || isLink(env, x - 1, y) || !(isLink(env, x, y + 1) || isLink(env, x, y - 1));
  const wood = '#a07a4c', dark = '#6e5232';
  const open = env.near(x + 0.5, y + 0.5, 1.7);
  const p = (u, z) => alongX ? [x + u, y + 0.5, z] : [x + 0.5, y + u, z];
  for (const u of [0.04, 0.96]) { const a = p(u, 0), c = p(u, 24); L(ctx, dark, 5, a, c); L(ctx, wood, 3.2, a, c); }
  L(ctx, dark, 4, p(0.04, 24), p(0.96, 24));
  const leaf = (u0, u1, bx) => {
    if (open) { const a = p(u0, 4), c = p(u0, 18); L(ctx, dark, 2.2, a, c); return; }
    const A = p(u0, 3), Bq = p(u1, 3), C = p(u1, 19), D = p(u0, 19);
    Q(ctx, wood, dark, A, Bq, C, D); L(ctx, dark, 1, A, C);
  };
  leaf(0.1, 0.5); leaf(0.5, 0.9);
}

const DRAW = { well: drawWell, cistern: drawCistern, kitchen_wood: drawKitchenWood, bathroom: drawBathroom, house_prefab: drawPrefab, shack: drawShack, house_wood: drawHouse, tent: drawTent, bedroll: drawBedroll, storage: drawStorage, storage_large: drawStorageLarge, storage_basic: drawStorageBasic, kitchen_basic: drawKitchen, latrine: drawLatrine, campfire: drawCampfire, garden: drawGarden, road: drawRoad, fence_wood: drawFence, gate_wood: drawGate };
export function drawBuildingSprite(ctx, b, env, t) { const f = DRAW[b.type]; if (f) f(ctx, b, env, t); }
// altezza approssimativa dello sprite (per il reveal dei cantieri)
export function spriteHeight(b) { return { well: 34, cistern: 22, kitchen_wood: 52, bathroom: 40, house_prefab: 52, shack: 44, house_wood: 56, tent: 28, storage: 26, storage_large: 46, storage_basic: 30, kitchen_basic: 48, latrine: 28, campfire: 24, garden: 8, fence_wood: 20, gate_wood: 26, road: 2, bedroll: 4 }[b.type] || 30; }

export function drawScaffold(ctx, b) {
  const { x, y, w, h } = b; if (b.def.flat || b.def.kind === 'fence' || b.def.kind === 'road') return;
  Q(ctx, 'rgba(120,90,50,.35)', 'rgba(255,230,160,.6)', [x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]);
  const H = Math.min(34, spriteHeight(b));
  for (const [px, py] of [[x, y + h], [x + w, y + h], [x + w, y]]) L(ctx, '#8a6a3e', 2, [px, py, 0], [px, py, H]);
  L(ctx, '#8a6a3e', 1.4, [x, y + h, H * 0.6], [x + w, y + h, H * 0.6]); L(ctx, '#8a6a3e', 1.4, [x + w, y + h, H * 0.6], [x + w, y, H * 0.6]);
}

// ---------- PERSONAGGI ----------
export function drawSurvivor(ctx, s, t, opts = {}) {
  const sc = s.look.scale; const px = X(s.x, s.y), py = Y(s.x, s.y);
  const prof = PROFESSIONS[s.profession];
  const skin = SKIN[s.look.skin], hair = HAIR[s.look.hair];
  const shirt = shade(prof.color, [1, 0.88, 1.12][s.look.shade]);
  ctx.save(); ctx.translate(px, py);
  if (s.state === 'sleep' && !s.inside) {   // sdraiato
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = shirt; ctx.fillRect(-8, -7, 14, 6); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(-11, -5, 4.2, 0, 7); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(-12, -6.5, 3.4, 3.1, 6.3); ctx.fill();
    ctx.fillStyle = '#3a3a48'; ctx.fillRect(6, -6, 7, 4);
    const z = (t * 1.2) % 1; ctx.fillStyle = `rgba(255,255,255,${0.8 - z * 0.8})`; ctx.font = '700 9px sans-serif'; ctx.fillText('z', -2 + z * 6, -12 - z * 12);
    ctx.restore(); return;
  }
  ctx.scale(sc * s.facing, sc);
  const walking = s.state === 'walk'; const ph = s.anim * 2.4; const bob = walking ? Math.abs(Math.sin(ph)) * 1.4 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 2.7, 0, 0, 7); ctx.fill();
  // gambe
  const l1 = walking ? Math.sin(ph) * 4 : 0;
  ctx.strokeStyle = '#3d4150'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-1.6, -8 - bob); ctx.lineTo(-1.6 + l1, 0); ctx.moveTo(1.6, -8 - bob); ctx.lineTo(1.6 - l1, 0); ctx.stroke();
  // busto
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-4.2, -17 - bob, 8.4, 10, 2); ctx.fill();
  // braccia + attrezzo
  const working = s.state === 'work';
  const sw = working ? Math.sin((s.workT || 0) * 7) : walking ? Math.sin(ph + 3.1) * 3 : 0;
  ctx.strokeStyle = skin; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-3.6, -15 - bob); ctx.lineTo(-4.5 - (walking ? sw * 0.6 : 0), -8.5 - bob); ctx.stroke();
  const ax = 4.6, ay = -9 - bob;
  ctx.beginPath(); ctx.moveTo(3.6, -15 - bob); ctx.lineTo(working ? 6 + sw * 2 : ax, working ? -13 - bob - sw * 3 : ay); ctx.stroke();
  if (working && opts.tool) {
    const hx = 6 + sw * 2, hy = -13 - bob - sw * 3; ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 4 + sw * 3, hy - 8 + sw * 2); ctx.stroke();
    ctx.fillStyle = opts.tool === 'hammer' ? '#7a7a7a' : '#9a9a9a'; const ex = hx + 4 + sw * 3, ey = hy - 8 + sw * 2;
    if (opts.tool === 'axe' || opts.tool === 'pick') { ctx.fillRect(ex - 3, ey - 1.5, 6, 3); } else if (opts.tool === 'hammer') ctx.fillRect(ex - 2.5, ey - 2, 5, 3.5); else ctx.fillRect(ex - 2, ey - 1, 4, 4);
  }
  // fumetto bisogno / malattia
  if (s.state === 'use' && s.use) { ctx.save(); ctx.scale(s.facing, 1); ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText({ eat: '🍲', drink: '💧', toilet: '🚽', wash: '🧼' }[s.use.kind] || '', 0, -32 - bob); ctx.textAlign = 'left'; ctx.restore(); }
  else if (s.sick) { ctx.save(); ctx.scale(s.facing, 1); ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🤢', 0, -31 - bob); ctx.textAlign = 'left'; ctx.restore(); }
  // testa
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -21 - bob, 4.3, 0, 7); ctx.fill();
  ctx.fillStyle = hair; ctx.beginPath();
  const st = s.look.style;
  if (st === 0) ctx.arc(0, -22 - bob, 4.5, 3.14, 6.28); else if (st === 1) { ctx.arc(0, -22.2 - bob, 4.6, 2.9, 6.5); ctx.fillRect(-4.6, -22 - bob, 2, 6); } else if (st === 2) { ctx.arc(0, -22.5 - bob, 4.6, 3.14, 6.28); ctx.fillRect(-4.6, -22.5 - bob, 9.2, 2); } else { ctx.arc(0, -22.6 - bob, 4.4, 3.4, 6.0); }
  ctx.fill();
  ctx.fillStyle = '#222'; ctx.fillRect(1.2, -21.5 - bob, 1, 1.2);
  ctx.restore();
}
