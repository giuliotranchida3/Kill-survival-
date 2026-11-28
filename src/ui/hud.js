import { h, $, esc, costHtml, bar } from './dom.js';
import { BUILDINGS, CATS, STAGES, RES, lvStats } from '../data/buildings.js';
import { SEASONS, WEATHER_NAMES } from '../sim/clock.js';
import { designateRepair, designateDemolish, designateUpgrade, designateClear, upgradeInfo, repairCost, maxHpOf, refundOf, hasTaskAt } from '../sim/construction.js';
import { cancelTasksFor } from '../sim/tasks.js';
import { PROFESSIONS } from '../data/people.js';
import { activityOf, fullName } from '../sim/survivors.js';
import { OBSTACLES } from '../data/buildings.js';
import { CROPS } from '../data/crops.js';
import { fieldStatus } from '../sim/farming.js';

const ICON = { bedroll: '🛏️', tent: '⛺', shack: '🛖', house_wood: '🏠', storage: '📦', storage_large: '🏭', fence_wood: '🚧', gate_wood: '🚪', road: '🛤️', campfire: '🔥', garden: '🌱', well: '⛲', cistern: '🛢️', latrine: '🚽', kitchen_basic: '🍳', kitchen_wood: '🍳', bathroom: '🚿', house_prefab: '🏘️', storage_basic: '📦', };
const WICON = { clear: '☀️', cloudy: '☁️', rain: '🌧️', fog: '🌫️', snow: '❄️' };
const SICON = ['🌱', '☀️', '🍂', '❄️'];

export class HUD {
  constructor(app) {
    this.app = app; this.root = $('#hud'); this.sheet = null; this.cat = 'alloggi'; this.lastCard = '';
    this.build();
  }
  get g() { return this.app.game; }
  build() {
    const r = this.root; r.innerHTML = '';
    this.resEl = h('div', { class: 'chips' });
    this.timeEl = h('div', { class: 'timebox' });
    this.speedEl = h('div', { class: 'speed' }, ...[[0, '⏸'], [1, '▶'], [2, '⏩'], [4, '⏭']].map(([v, t]) => h('button', { 'data-sp': v, onclick: () => this.setSpeed(v), 'aria-label': 'Velocità ' + v }, t)));
    this.top = h('div', { class: 'top' },
      h('div', { class: 'row' }, this.resEl, h('button', { class: 'icon-btn', id: 'btn-menu', onclick: () => this.app.openPause(), 'aria-label': 'Menu' }, '☰')),
      h('div', { class: 'row sub' }, this.timeEl, this.speedEl));
    this.toasts = h('div', { class: 'toasts' });
    this.toolbar = h('div', { class: 'toolbar', hidden: true });
    this.card = h('div', { class: 'card', hidden: true });
    this.navBtns = {
      people: this.nb('👥', 'Persone', () => { this.closeSheet(); this.app.panels.people(); }),
      clear: this.nb('🪓', 'Dissoda', () => { this.closeSheet(); this.app.ctrl.startRect('clear'); }),
      build: this.nb('🔨', 'Costruisci', () => this.toggleBuild(), 'main'),
      community: this.nb('🏘️', 'Comunità', () => { this.closeSheet(); this.app.panels.community(); }),
      log: this.nb('📜', 'Diario', () => { this.closeSheet(); this.logSeen = this.g.logs.length; this.app.panels.log(); }),
    };
    this.bottom = h('nav', { class: 'bottom', 'aria-label': 'Sezioni' }, ...Object.values(this.navBtns));
    this.sheetEl = h('div', { class: 'sheet', hidden: true });
    r.append(this.top, this.toasts, this.toolbar, this.card, this.bottom, this.sheetEl);
  }
  nb(icon, label, fn, kind = '') {
    return h('button', { class: 'nb ' + kind, onclick: () => { try { navigator.vibrate && navigator.vibrate(8); } catch { /* */ } fn(); } },
      h('span', { class: 'ni' }, icon, h('i', { class: 'badge', hidden: true })), h('span', { class: 'nl' }, label));
  }
  setBadge(key, n, urgent) { const b = this.navBtns[key].querySelector('.badge'); b.hidden = !n; b.textContent = n > 9 ? '9+' : n === true ? '!' : String(n); b.classList.toggle('urgent', !!urgent); }
  updateNav() {
    const g = this.g, v = this.app.view, P = this.app.panels, tool = v.tool;
    const on = {
      build: this.sheet === 'build' || tool === 'place' || tool === 'line' || tool === 'move',
      clear: tool === 'rect', people: P.cur === 'people' || P.cur === 'person', community: P.cur === 'community', log: P.cur === 'log',
    };
    for (const k in on) this.navBtns[k].classList.toggle('on', !!on[k]);
    // notifiche: problemi reali della comunità
    const bad = g.survivors.filter((s) => s.hunger >= 70 || s.thirst >= 70 || s.sick || s.health < 50).length;
    this.setBadge('people', bad, true);
    const cons = g.consumption(), dF = g.stock.get('food') / Math.max(0.1, cons.food - g.production().food), dW = g.stock.get('water') / Math.max(0.1, cons.water);
    this.setBadge('community', dF < 2 || dW < 2 ? true : 0, true);
    if (this.logSeen === undefined || this.logSeen > g.logs.length) this.logSeen = g.logs.length;
    if (this.app.panels.cur === 'log') this.logSeen = g.logs.length;
    this.setBadge('log', g.logs.length - this.logSeen, false);
    this.setBadge('clear', g.stats().tasks && 0, false);
  }
  setSpeed(v) { if (this.g) { this.g.speed = v; this.refresh(); } }

  toast(msg, kind = 'info') {
    if (!this.app.settings.toasts && kind === 'info') return;
    const t = h('div', { class: 'toast ' + kind }, msg); this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
  }

  // ---------- barra superiore ----------
  refresh() {
    const g = this.g; if (!g) return;
    const st = g.stats();
    const cons = g.consumption();
    this.resEl.innerHTML = Object.entries(RES).map(([k, r]) => {
      const v = Math.floor(g.stock.get(k)), cap = g.stock.capOf(k); let cls = v >= cap ? 'full' : '';
      if (k === 'food' && v < cons.food * 1) cls = 'full'; if (k === 'water' && v < cons.water * 0.5) cls = 'full';
      return `<div class="chip ${cls}" title="${r.name} (capacità ${cap})"><b>${r.icon}</b><span>${v}<small>/${cap}</small></span></div>`; }).join('')
      + `<div class="chip" title="Abitanti"><b>👥</b><span>${st.total}<small class="bedc"> · ${st.beds}🛏</small></span></div>`;
    const c = g.clock;
    const night = c.daylight() < 0.35;
    this.timeEl.innerHTML = `<span class="t">${c.timeString()}</span><span class="d">Giorno ${c.day}</span><span class="sep"></span><span>${SICON[c.season]} ${SEASONS[c.season]}</span><span>${night && g.weather.type === 'clear' ? '🌙' : WICON[g.weather.type]}</span>`;
    for (const b of this.speedEl.children) b.classList.toggle('on', +b.dataset.sp === g.speed);
    this.renderCard(); this.renderToolbar(); this.updateNav();
    if (this.sheet === 'build') this.updateBuildSheet();
  }

  // ---------- barra strumento contestuale ----------
  renderToolbar() {
    const v = this.app.view, ctrl = this.app.ctrl, g = this.g, tb = this.toolbar;
    const key = JSON.stringify([v.tool, v.ghost && [v.ghost.ok, v.ghost.reason, v.ghost.type], v.line && [v.line.count, v.line.type], v.rect && v.rect.hits.length, v.rectKind, g.stock.res.wood, g.stock.res.stone, g.stock.res.scrap]);
    if (key === this.tbKey) return; this.tbKey = key;
    if (v.tool === 'none') { tb.hidden = true; return; }
    tb.hidden = false; tb.innerHTML = '';
    const btn = (cls, txt, fn, dis) => h('button', { class: 'tbtn ' + cls, onclick: fn, disabled: dis }, txt);
    let info = '', main = null, extra = [];
    if (v.tool === 'place' || v.tool === 'move') {
      const gh = v.ghost; const def = BUILDINGS[v.tool === 'move' ? g.buildings.get(gh.id).type : gh.type];
      info = `<b>${esc(def.name)}</b> ${v.tool === 'place' ? costHtml(def.cost, g.stock) : '<span class="dim">trasferimento</span>'}<div class="hint ${gh.ok ? '' : 'bad'}">${gh.ok ? 'Tocca la mappa per spostare, poi conferma.' : esc(gh.reason)}</div>`;
      if (def.w !== def.h) extra.push(btn('', '⟳', () => ctrl.rotate()));
      main = btn('ok', '✔', () => ctrl.confirm(), !gh.ok);
    } else if (v.tool === 'line') {
      const l = v.line, def = BUILDINGS[l.type];
      info = `<b>${esc(def.name)}</b> ${l.count ? `× ${l.count} ` + costHtml(l.cost, g.stock) : ''}<div class="hint">${l.count ? 'Conferma per costruire, oppure trascina di nuovo.' : 'Trascina con 1 dito per tracciare. 2 dita per muovere la mappa.'}</div>`;
      main = btn('ok', '✔', () => ctrl.confirm(), !l.count);
    } else if (v.tool === 'rect') {
      const r = v.rect, dem = v.rectKind === 'demolish';
      info = `<b>${dem ? 'Demolisci' : 'Dissoda'}</b> ${r ? `<span class="dim">${r.hits.length} elementi</span>` : ''}<div class="hint">${r && r.hits.length ? 'Conferma per assegnare il lavoro ai superstiti.' : 'Trascina un riquadro sugli alberi, rocce, macerie o edifici.'}</div>`;
      main = btn('ok', '✔', () => ctrl.confirm(), !(r && r.hits.length));
    }
    tb.append(h('div', { class: 'tinfo', html: info }), h('div', { class: 'tbtns' }, ...extra, main, btn('no', '✖', () => ctrl.cancelTool())));
  }

  // ---------- scheda informazioni ----------
  renderCard() {
    const v = this.app.view, g = this.g, sel = v.selection, el = this.card;
    if (!sel || v.tool !== 'none') { el.hidden = true; this.lastCard = ''; return; }
    let html = '', actions = [], key = '';
    if (sel.kind === 'survivor') {
      const s = g.survivorById(sel.id); if (!s) { v.selection = null; return; }
      key = ['s', s.id, activityOf(g, s), Math.round(s.fatigue / 3), Math.round(s.mood / 3), Math.round(s.health), Math.round(s.hunger / 4), Math.round(s.thirst / 4), Math.round(s.hygiene / 4), s.sick].join();
      html = `<div class="ct"><span class="dot" style="background:${PROFESSIONS[s.profession].color}"></span><div><b>${esc(fullName(s))}</b><small>${PROFESSIONS[s.profession].name} · ${s.age} anni</small></div></div>
        <div class="cact">${esc(activityOf(g, s))}${s.sick ? ' · 🤢 malato' : ''}</div><div class="bars2">${bar('Salute', s.health, 'hp')}${bar('Umore', s.mood, 'mood')}${bar('Fame', s.hunger, 'need')}${bar('Sete', s.thirst, 'need')}${bar('Stanchezza', s.fatigue, 'fat')}${bar('Igiene', s.hygiene, '')}</div>`;
      actions = [['👁 Segui', () => { v.follow = s.id; }], ['📋 Dettagli', () => this.app.panels.person(s.id)]];
    } else if (sel.kind === 'building') {
      const b = g.buildings.get(sel.id); if (!b) { v.selection = null; return; }
      const mhp = maxHpOf(b), st = g.stock;
      const task = [...g.tasks.values()].find((t) => t.bid === b.id);
      key = ['b', b.id, b.state, b.level, Math.round(b.hp), Math.round(b.progress * 20), b.demolish, b.upgrading, b.repairing, b.field ? [b.field.crop, b.field.stage, Math.round(b.field.growth * 20), Math.round(b.field.water * 10), g.clock.season].join('.') : '', b.users.length, Math.floor(st.res.wood / 3), Math.floor(st.res.stone / 3), Math.floor(st.res.scrap / 3), b.beds.join('.')].join();
      let status = '';
      if (b.state === 'site') status = `In costruzione ${Math.round(b.progress * 100)}%${task && task.workers.length ? '' : ' — in attesa di un lavoratore'}`;
      else if (b.demolish) status = 'Demolizione in corso'; else if (b.upgrading) status = 'Miglioramento in corso'; else if (b.repairing) status = 'Riparazione in corso';
      const stats = lvStats(b.def, b.level); let extra = '';
      if (stats.beds) extra += `<div class="kv">Letti: ${b.beds.filter(Boolean).length}/${stats.beds}${b.beds.some(Boolean) ? ' — ' + b.beds.filter(Boolean).map((id) => esc(g.survivorById(id)?.first || '?')).join(', ') : ''}</div>`;
      if (stats.cap) extra += `<div class="kv">Capacità: +${stats.cap}</div>`;
      if (b.def.light) extra += `<div class="kv">Illumina la notte</div>`;
      if (b.def.field && b.state === 'built' && b.field) {
        const f = b.field, c = f.crop && CROPS[f.crop];
        extra += `<div class="kv">Coltura: <b>${c ? c.icon + ' ' + c.name : 'nessuna'}</b> · Terreno ${Math.round(f.soil * 100)}%</div><div class="kv dim">${esc(fieldStatus(g, b))}</div>`;
        if (c && (f.stage === 'growing' || f.stage === 'ready')) extra += bar('Crescita', f.growth * 100, 'fat') + bar('Umidità', f.water * 100, '');
      }
      if (b.def.produce && b.state === 'built') extra += `<div class="kv">Produce ${RES[b.def.produce.res].icon} acqua quando serve (lavoratore richiesto)</div>`;
      if (b.def.serve && b.state === 'built') { const k = Object.keys(b.def.serve).map((q) => ({ eat: 'mangiare', drink: 'bere', toilet: 'servizi', wash: 'lavarsi' }[q])).join(', '); extra += `<div class="kv">Si usa per: ${k}${b.users.length ? ' · in uso: ' + b.users.length : ''}</div>`; }
      if (b.def.phase) extra += `<div class="kv dim">${esc(b.def.desc)}</div>`;
      html = `<div class="ct"><span class="dot big">${ICON[b.type] || '🏚️'}</span><div><b>${esc(b.def.name)}</b><small>Livello ${b.level + 1}${b.def.lv.length > 1 ? '/' + b.def.lv.length : ''}${status ? ' · ' + esc(status) : ''}</small></div></div>
        ${b.state === 'built' ? bar('Integrità', (b.hp / mhp) * 100, 'hp') : bar('Costruzione', b.progress * 100, 'fat')}${extra}`;
      if (b.state === 'site') actions = [['↩ Annulla cantiere', () => { designateDemolish(g, b.id); v.selection = null; this.toast('Cantiere annullato, materiali rimborsati', 'ok'); }]];
      else {
        if (b.hp < mhp - 0.01 && !b.repairing && !b.demolish) { const c = repairCost(b); actions.push([`🔧 Ripara ${plain(c)}`, () => { const r = designateRepair(g, b.id); this.toast(r.ok ? 'Riparazione assegnata' : r.reason, r.ok ? 'ok' : 'warn'); }, !g.stock.has(c)]); }
        const up = upgradeInfo(b); if (up && !b.upgrading && !b.demolish) actions.push([`⬆ Migliora ${plain(up.cost)}`, () => { const r = designateUpgrade(g, b.id); this.toast(r.ok ? 'Miglioramento assegnato' : r.reason, r.ok ? 'ok' : 'warn'); }, !g.stock.has(up.cost)]);
        if (b.def.field && b.state === 'built') actions.unshift(['🌱 Scegli coltura', () => this.app.panels.crops(b.id)]);
        if (!b.demolish && b.def.kind !== 'road' && b.def.kind !== 'fence' && b.def.kind !== 'gate') actions.push(['↔ Sposta', () => this.app.ctrl.startMove(b.id)]);
        actions.push([b.demolish ? '↩ Annulla demolizione' : `🗑 Demolisci ${plain(refundOf(b), '+')}`, () => { designateDemolish(g, b.id); if (!b.demolish) this.toast('Demolizione annullata'); else this.toast('Demolizione assegnata', 'ok'); }]);
      }
    } else if (sel.kind === 'tile') {
      const o = g.world.obj[g.world.idx(sel.x, sel.y)]; if (!o) { v.selection = null; return; }
      const od = OBSTACLES[o]; const has = hasTaskAt(g, sel.x, sel.y);
      key = ['t', sel.x, sel.y, o, has].join();
      const y = Object.entries(od.yield).map(([k, [a, b]]) => `${RES[k].icon}${a}-${b}`).join(' ');
      html = `<div class="ct"><span class="dot big">🪧</span><div><b>${od.name}</b><small>Rimozione ~${od.time}s · resa ${y}</small></div></div>`;
      actions = [[has ? '↩ Annulla' : '🪓 Dissoda', () => { designateClear(g, sel.x, sel.y); }]];
    }
    if (key !== this.lastCard) {
      this.lastCard = key; el.hidden = false; el.innerHTML = html;
      el.append(h('div', { class: 'cbtns' }, ...actions.map(([t, fn, dis]) => h('button', { class: 'cbtn', onclick: () => { fn(); this.lastCard = ''; this.refresh(); }, disabled: dis }, t)), h('button', { class: 'cbtn x', onclick: () => { v.selection = null; v.follow = null; this.renderCard(); } }, '✕')));
    }
  }

  // ---------- pannello costruzione ----------
  toggleBuild() { if (this.sheet === 'build') this.closeSheet(); else this.openBuild(); }
  openBuild() { this.app.ctrl.cancelTool(); this.sheet = 'build'; this.sheetEl.hidden = false; this.sheetKey = ''; this.updateBuildSheet(true); }
  closeSheet() { this.sheet = null; this.sheetEl.hidden = true; }
  updateBuildSheet(force) {
    const g = this.g; const key = [this.cat, g.stage, g.stock.res.wood, g.stock.res.stone, g.stock.res.scrap, g.stats().tasks].join();
    if (!force && key === this.sheetKey) return; this.sheetKey = key;
    const el = this.sheetEl; el.innerHTML = '';
    const tabs = h('div', { class: 'tabs' }, ...CATS.map((c) => h('button', { class: 'tab' + (c.id === this.cat ? ' on' : ''), onclick: () => { this.cat = c.id; this.updateBuildSheet(true); } }, c.icon + ' ' + c.name)),
      h('button', { class: 'tab' + (this.cat === 'strumenti' ? ' on' : ''), onclick: () => { this.cat = 'strumenti'; this.updateBuildSheet(true); } }, '🛠️ Strumenti'),
      h('button', { class: 'tab close', onclick: () => this.closeSheet() }, '✕'));
    const list = h('div', { class: 'cards' });
    if (this.cat === 'strumenti') {
      const dm = [...g.buildings.values()].filter((b) => b.state === 'built' && b.hp < maxHpOf(b) - 0.01 && !b.repairing && !b.demolish);
      list.append(this.toolCard('🪓', 'Dissoda', 'Rimuove alberi, rocce, macerie e auto: fornisce risorse.', () => { this.closeSheet(); this.app.ctrl.startRect('clear'); }),
        this.toolCard('🗑️', 'Demolisci', 'Trascina un riquadro sugli edifici da smantellare (rimborso 50%).', () => { this.closeSheet(); this.app.ctrl.startRect('demolish'); }),
        this.toolCard('🔧', 'Ripara tutto', `${dm.length} strutture danneggiate. Usa materiali.`, () => { let n = 0, fail = 0; for (const b of dm) { const r = designateRepair(g, b.id); if (r.ok) n++; else fail++; } this.toast(n ? `${n} riparazioni assegnate${fail ? ` (${fail} senza materiali)` : ''}` : (dm.length ? 'Materiali insufficienti' : 'Nulla da riparare'), n ? 'ok' : 'warn'); this.closeSheet(); }, dm.length === 0));
    } else {
      const defs = Object.values(BUILDINGS).filter((d) => d.cat === this.cat);
      for (const d of defs) {
        const locked = d.stage > g.stage; const lack = !g.stock.has(d.cost);
        const s0 = d.lv[0];
        const sub = d.line ? 'Trascina per tracciare' : `${d.w}×${d.h}${s0.beds ? ' · ' + s0.beds + ' letti' : ''}${s0.cap ? ' · +' + s0.cap + ' cap.' : ''}`;
        list.append(h('button', { class: 'bcard' + (locked ? ' locked' : '') + (lack && !locked ? ' lack' : ''), disabled: locked, onclick: () => { this.closeSheet(); if (d.line) this.app.ctrl.startLine(d.id); else this.app.ctrl.startPlace(d.id); } },
          h('span', { class: 'bi' }, ICON[d.id] || '🏚️'), h('b', {}, d.name), h('small', {}, locked ? `🔒 ${STAGES[d.stage].name}` : sub),
          h('span', { class: 'costs', html: locked ? '' : costHtml(d.cost, g.stock) }), h('small', { class: 'bd' }, d.desc)));
      }
    }
    el.append(tabs, list); el.hidden = false;
  }
  toolCard(icon, name, desc, fn, dis) { return h('button', { class: 'bcard', onclick: fn, disabled: dis }, h('span', { class: 'bi' }, icon), h('b', {}, name), h('small', { class: 'bd' }, desc)); }
}
function plain(c, sign = '') { return Object.entries(c).map(([k, v]) => `${sign}${v}${RES[k].icon}`).join(' '); }
