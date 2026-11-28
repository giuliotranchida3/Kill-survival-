import { CFG } from './data/config.js';
import { Game } from './sim/game.js';
import { Camera } from './render/camera.js';
import { Renderer } from './render/renderer.js';
import { Controller } from './ui/controller.js';
import { HUD } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import './ui/panels2.js';
import { h, $, ask, notice } from './ui/dom.js';
import { saveGame, loadGame, lastSlot, loadSettings, saveSettings, listSaves } from './core/save.js';

const canvas = $('#game');
const cam = new Camera();
const renderer = new Renderer(canvas);
const view = { tool: 'none', ghost: null, line: null, rect: null, selection: null, follow: null };

const app = {
  game: null, cam, view, renderer, settings: loadSettings(), mode: 'menu', paused: false, lastSave: 0,
  applySettings() { saveSettings(this.settings); renderer.settings = { effects: this.settings.effects, grid: this.settings.grid, labels: true }; },
  toast(m, k) { app.hud.toast(m, k); },
};
app.applySettings();
app.ctrl = new Controller(canvas, cam, view, {
  onTool: () => app.hud && app.hud.refresh(), onSelect: () => app.hud && app.hud.refresh(),
  toast: (m, k) => app.hud.toast(m, k),
  onKey: (e) => {
    if (app.mode !== 'game') return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); app.game.speed = app.game.speed ? 0 : 1; app.hud.refresh(); }
    else if (k === 'escape') { if (view.tool !== 'none') app.ctrl.cancelTool(); else if (!$('#modal').hidden) app.panels.close(); else app.openPause(); }
    else if (k === 'r') app.ctrl.rotate(); else if (k === 'enter') app.ctrl.confirm();
    else if (k === '1') app.hud.setSpeed(1); else if (k === '2') app.hud.setSpeed(2); else if (k === '3') app.hud.setSpeed(4);
  },
});
app.panels = new Panels(app);
app.hud = new HUD(app);

// ---------- dimensioni ----------
function resize() {
  const w = innerWidth, h2 = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.style.width = w + 'px'; canvas.style.height = h2 + 'px';
  renderer.resize(w, h2, dpr); cam.resize(w, h2);
}
addEventListener('resize', resize); resize();

// ---------- flusso partita ----------
function startGame(g, fresh) {
  app.game = g; app.mode = 'game'; app.paused = false; app.lastSave = performance.now();
  app.ctrl.setGame(g); view.selection = null;
  g.bus.on('decision', (d) => { app.panels.decision(d); try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch { /* */ } });
  g.bus.on('knock', () => { try { navigator.vibrate && navigator.vibrate(40); } catch { /* */ } app.hud.toast('🚪 Qualcuno bussa al cancello — tocca l\'avviso in alto', 'warn'); });
  g.bus.on('over', () => app.panels.open('Fine della partita', h('div', { class: 'menulist' }, h('p', {}, 'Tutti i superstiti sono morti. La comunità si è estinta.'), h('button', { class: 'mbtn pri', onclick: () => app.toMenu() }, '🏠 Menu principale'))));
  g.bus.on('log', (l) => { if (l.kind !== 'info' || app.settings.toasts) app.hud.toast(l.text, l.kind); });
  $('#menu').hidden = true; $('#hud').hidden = false; app.panels.close();
  const c = g.world.center; cam.zoom = Math.max(0.9, Math.min(1.6, cam.w / 520)); cam.centerOnGrid(c.x, c.y);
  app.hud.closeSheet(); app.hud.refresh();
  if (fresh) setTimeout(() => app.hud.toast('Tocca un superstite o un edificio per i dettagli. Usa 🔨 Costruisci e 🪓 Dissoda.', 'info'), 600);
}
app.newGame = (name, seed) => startGame(Game.create({ name: name || 'Nuova Comunità', seed: seed || undefined }), true);
app.loadSlot = (slot) => { const g = loadGame(slot); if (!g) { notice('Salvataggio non valido o mancante.'); return; } startGame(g, false); app.hud.toast('Partita caricata', 'ok'); };
app.save = (slot = 'auto', quiet = true) => {
  if (!app.game) return; const r = saveGame(app.game, slot); app.lastSave = performance.now();
  if (!quiet) app.hud.toast(r.ok ? 'Partita salvata' : 'Salvataggio non riuscito', r.ok ? 'ok' : 'warn');
};
app.toMenu = () => { if (app.game) app.save('auto'); app.mode = 'menu'; app.game = null; app.panels.close(); $('#hud').hidden = true; $('#menu').hidden = false; app.menu.show(); };
app.openPause = () => {
  const g = app.game; if (!g) return; const prev = g.speed; g.speed = 0; app.hud.refresh();
  const resume = () => { app.panels.close(); };
  app.onPanelClosed = () => { if (app.game && app.game.speed === 0 && prev !== 0) app.game.speed = prev; app.hud.refresh(); app.onPanelClosed = null; };
  const P = app.panels;
  P.open('Pausa', h('div', { class: 'menulist' },
    h('button', { class: 'mbtn pri', onclick: resume }, '▶ Riprendi'),
    h('button', { class: 'mbtn', onclick: () => P.saves({ mode: 'save', back: app.openPause }) }, '💾 Salva partita'),
    h('button', { class: 'mbtn', onclick: () => P.saves({ mode: 'load', back: app.openPause }) }, '📂 Carica partita'),
    h('button', { class: 'mbtn', onclick: () => P.settings({ back: app.openPause }) }, '⚙️ Impostazioni'),
    h('button', { class: 'mbtn', onclick: () => ask('Tornare al menu principale? La partita viene salvata automaticamente.', () => { app.onPanelClosed = null; app.toMenu(); }, { yes: 'Torna al menu' }) }, '🏠 Menu principale')));
};

// ---------- menu principale ----------
import('./ui/menus.js').then(({ MainMenu }) => { app.menu = new MainMenu(app); app.menu.show(); });

// ---------- ciclo principale ----------
let last = performance.now(), hudT = 0, tAcc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; tAcc += dt;
  if (app.mode === 'game' && app.game) {
    const g = app.game;
    app.ctrl.update(dt);
    if (view.follow) { const s = g.survivorById(view.follow); if (s) { const p = { x: (s.x - s.y) * 32, y: (s.x + s.y) * 16 }; cam.x += (p.x - cam.x) * Math.min(1, dt * 5); cam.y += (p.y - cam.y) * Math.min(1, dt * 5); } }
    g.update(dt); cam.update(dt);
    hudT += dt; if (hudT > 0.25) { hudT = 0; app.hud.refresh(); }
    if (app.settings.autosave && now - app.lastSave > app.settings.autosave * 1000 && g.speed > 0) app.save('auto');
    renderer.draw(g, cam, view, tAcc);
  } else if (app.mode === 'menu' && app.menu && app.menu.demo) {
    app.menu.tick(dt, tAcc); renderer.draw(app.menu.demo, cam, { tool: 'none' }, tAcc);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('visibilitychange', () => { if (document.hidden && app.mode === 'game') app.save('auto'); });
addEventListener('pagehide', () => { if (app.mode === 'game') app.save('auto'); });
window.__app = app;   // utile per debug e test automatici
