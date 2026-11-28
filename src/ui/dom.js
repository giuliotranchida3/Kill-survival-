export const $ = (sel, root = document) => root.querySelector(sel);
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function costHtml(cost, stock) {
  const ic = { wood: '🪵', stone: '🪨', scrap: '⚙️' };
  return Object.entries(cost).map(([k, v]) => `<span class="cost ${stock && stock.get(k) < v ? 'lack' : ''}">${ic[k]}${v}</span>`).join('');
}
export function bar(label, value, cls = '') {
  const v = Math.max(0, Math.min(100, value));
  if (cls === 'hp') cls = v > 60 ? '' : v > 30 ? 'warn' : 'hp';
  return `<div class="statbar ${cls}"><span class="sl">${label}</span><div class="sb"><i style="width:${v}%"></i></div><span class="sv">${Math.round(v)}</span></div>`;
}
