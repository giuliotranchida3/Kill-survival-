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
  else if (cls === 'need') cls = v < 40 ? '' : v < 70 ? 'warn' : 'hp';
  return `<div class="statbar ${cls}"><span class="sl">${label}</span><div class="sb"><i style="width:${v}%"></i></div><span class="sv">${Math.round(v)}</span></div>`;
}

// Finestre di conferma/avviso dentro la pagina (confirm/alert non sono disponibili nelle pagine pubblicate)
export function ask(text, onYes, { yes = 'Conferma', no = 'Annulla' } = {}) {
  const root = document.getElementById('app') || document.body;
  const ov = h('div', { class: 'askov' });
  const close = () => ov.remove();
  ov.append(h('div', { class: 'askbox' }, h('p', {}, text),
    h('div', { class: 'cbtns' },
      h('button', { class: 'cbtn', onclick: close }, no),
      onYes ? h('button', { class: 'cbtn pri', onclick: () => { close(); onYes(); } }, yes) : null)));
  root.append(ov);
}
export const notice = (text) => ask(text, null, { no: 'OK' });
