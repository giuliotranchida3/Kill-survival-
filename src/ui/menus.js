import { h, $ } from './dom.js';
import { Game } from '../sim/game.js';
import { CFG } from '../data/config.js';
import { lastSlot, listSaves, slotName } from '../core/save.js';
import { designateClear } from '../sim/construction.js';
import { SEASONS } from '../sim/clock.js';

export class MainMenu {
  constructor(app) { this.app = app; this.el = $('#menu'); this.demo = null; this.panCam = 0; }
  makeDemo() {
    const g = Game.create({ seed: 2024, name: 'Demo' }); g.clock.t = 17.4 * CFG.HOUR_S; g.speed = 1;
    const w = g.world; let n = 0;
    for (let y = 30; y < 46 && n < 8; y++) for (let x = 27; x < 36 && n < 8; x++) if (w.obj[w.idx(x, y)] === 1 && designateClear(g, x, y)) n++;
    this.demo = g;
  }
  tick(dt, t) {
    const g = this.demo; g.update(dt); const cam = this.app.cam; this.panCam += dt * 0.05;
    const c = g.world.center; cam.zoom = Math.max(0.9, cam.w / 640); cam.centerOnGrid(c.x + Math.sin(this.panCam) * 5, c.y + 2 + Math.cos(this.panCam * 0.7) * 2);
  }
  show() {
    if (!this.demo) this.makeDemo();
    this.app.mode = 'menu'; this.el.hidden = false; $('#hud').hidden = true;
    const last = lastSlot(); const el = this.el; el.innerHTML = '';
    const P = this.app.panels;
    el.append(h('div', { class: 'title' }, h('small', {}, 'POST-APOCALYPTIC'), h('h1', {}, 'Rise of Civilization'), h('p', {}, 'Un orto recintato. Pochi sopravvissuti. Una città da ricostruire.')),
      h('div', { class: 'menulist main' },
        h('button', { class: 'mbtn pri', disabled: !last, onclick: () => this.app.loadSlot(last.slot) }, last ? `▶ Continua — ${last.meta.name}, giorno ${last.meta.day}` : '▶ Continua'),
        h('button', { class: 'mbtn', onclick: () => this.newGameDialog() }, '🌱 Nuova partita'),
        h('button', { class: 'mbtn', onclick: () => P.saves({ mode: 'load' }) }, '📂 Carica partita'),
        h('button', { class: 'mbtn', onclick: () => P.saves({ mode: 'manage' }) }, '💾 Salvataggi'),
        h('button', { class: 'mbtn', onclick: () => P.settings() }, '⚙️ Impostazioni')),
      h('div', { class: 'ver' }, 'Fase 2 — Cibo, acqua e igiene'));
  }
  newGameDialog() {
    const name = h('input', { type: 'text', value: 'Nuova Speranza', maxlength: 24, class: 'inp' });
    const seed = h('input', { type: 'text', placeholder: 'Casuale', inputmode: 'numeric', class: 'inp' });
    this.app.panels.open('Nuova partita', h('div', { class: 'settings' },
      h('label', { class: 'setrow col' }, h('span', {}, 'Nome della comunità'), name),
      h('label', { class: 'setrow col' }, h('span', {}, 'Seme della mappa (facoltativo)'), seed),
      h('div', { class: 'dim small' }, 'Inizi con un orto recintato danneggiato, una baracca, un deposito e 4 superstiti. Il territorio circostante è tutto da conquistare.'),
      h('button', { class: 'mbtn pri', onclick: () => { const sv = parseInt(seed.value, 10); this.app.panels.close(); this.app.newGame(name.value.trim(), Number.isFinite(sv) ? sv : undefined); } }, '🌱 Inizia')));
  }
}
