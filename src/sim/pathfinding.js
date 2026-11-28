import { MinHeap } from '../core/util.js';

let cache = null;
function buffers(n) {
  if (!cache || cache.n !== n) cache = { n, g: new Float32Array(n), par: new Int32Array(n), seen: new Int32Array(n), closed: new Int32Array(n), stamp: 0, heap: new MinHeap() };
  return cache;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const MINC = 6; // costo minimo di una tile (strada) per un'euristica ammissibile

// target: {x,y,w,h,mode:'adj'|'tile'}.  Ritorna array di indici tile (senza la partenza) o null.
export function findPath(world, sx, sy, target, maxNodes = 7000) {
  const W = world.w, H = world.h, n = W * H;
  const B = buffers(n); const stamp = ++B.stamp; const { g, par, seen, closed, heap } = B;
  const tw = target.w || 1, th = target.h || 1;
  const adj = target.mode !== 'tile';
  const isGoal = (x, y) => {
    if (world.pcost[x + y * W] === 0) return false;
    const dx = Math.max(target.x - x, 0, x - (target.x + tw - 1));
    const dy = Math.max(target.y - y, 0, y - (target.y + th - 1));
    return adj ? dx + dy <= 1 : dx + dy === 0;
  };
  const hfn = (x, y) => {
    const dx = Math.max(target.x - x, 0, x - (target.x + tw - 1));
    const dy = Math.max(target.y - y, 0, y - (target.y + th - 1));
    const m = Math.max(dx, dy), mn = Math.min(dx, dy);
    const d = (m - mn) + mn * 1.4142;
    return Math.max(0, d - (adj ? 1 : 0)) * MINC;
  };
  const s = sx + sy * W;
  if (isGoal(sx, sy)) return [];
  heap.clear(); g[s] = 0; par[s] = -1; seen[s] = stamp; heap.push(hfn(sx, sy), s);
  let expanded = 0;
  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur] === stamp) continue;
    closed[cur] = stamp;
    const cx = cur % W, cy = (cur / W) | 0;
    if (cur !== s && isGoal(cx, cy)) {
      const out = []; let c = cur;
      while (c !== s) { out.push(c); c = par[c]; }
      return out.reverse();
    }
    if (++expanded > maxNodes) return null;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = nx + ny * W; const pc = world.pcost[ni];
      if (pc === 0) continue;
      let step = pc;
      if (d >= 4) {
        if (world.pcost[nx + cy * W] === 0 || world.pcost[cx + ny * W] === 0) continue; // niente scorciatoie sugli spigoli
        step = pc * 1.4142;
      }
      const ng = g[cur] + step;
      if (seen[ni] !== stamp || ng < g[ni]) {
        seen[ni] = stamp; g[ni] = ng; par[ni] = cur;
        heap.push(ng + hfn(nx, ny), ni);
      }
    }
  }
  return null;
}
