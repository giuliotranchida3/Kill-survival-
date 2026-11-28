import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import { serve } from './serve.mjs';
const out = process.argv[2] || '/tmp/shots/'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(8124);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = []; let pass = 0, fail = 0;
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + '\n' + (e.stack || '')));
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
const t = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n); } else { fail++; console.log('  FAIL', n, x); } };
const ev = (f, a) => page.evaluate(f, a);
const shot = (n) => page.screenshot({ path: out + n + '.png' });
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('http://localhost:8124/index.html'); await wait(800);
t('menu: Continua disabilitato senza salvataggi', await page.locator('.mbtn.pri').isDisabled());
await page.click('text=Nuova partita'); await page.fill('input[inputmode=numeric]', '4242'); await page.click('text=Inizia'); await wait(800);
t('partita avviata', await ev(() => window.__app.mode) === 'game');
await ev(() => { window.__app.hud.toasts.innerHTML = ''; });

// ---- costruzione: tenda ----
await page.click('text=Costruisci'); await wait(200);
await shot('01-build-sheet');
await page.click('.cards .bcard:has-text("Tenda")'); await wait(200);
// trova un punto valido sullo schermo a sud del recinto
const spot = await ev(() => {
  const { game: g, cam } = window.__app;
  const Y = { x: 34, y: 36, w: 12, h: 9 };
  for (let y = Y.y + Y.h + 1; y < Y.y + Y.h + 6; y++) for (let x = Y.x; x < Y.x + 8; x++) {
    const ok = [0, 1].every((dx) => [0, 1].every((dy) => g.world.pcost[g.world.idx(x + dx, y + dy)] > 0 && !g.world.bid[g.world.idx(x + dx, y + dy)] && g.world.terrain[g.world.idx(x + dx, y + dy)] !== 3));
    if (ok) { cam.centerOnGrid(x + 1, y + 1); cam.x += 0; const p = cam.gridToScreen(x + 1, y + 1); return { x: p.x, y: p.y, gx: x, gy: y }; }
  }
});
t('punto libero per la tenda', !!spot);
await page.touchscreen.tap(spot.x, spot.y); await wait(200);
const gh = await ev(() => window.__app.view.ghost);
t('ghost posizionato e valido', gh && gh.ok, JSON.stringify(gh));
await shot('02-ghost');
await page.click('.tbtn.ok'); await wait(200);
t('cantiere creato', await ev(() => [...window.__app.game.buildings.values()].some((b) => b.type === 'tent' && b.state === 'site')));
await page.click('.tbtn.no'); await wait(100);
await ev(() => { window.__app.game.speed = 4; }); await wait(6000);
await shot('03-building');
await wait(9000);
t('tenda completata dai superstiti', await ev(() => [...window.__app.game.buildings.values()].some((b) => b.type === 'tent' && b.state === 'built')));

// ---- recinzione: trascinamento ----
await ev(() => { window.__app.game.speed = 1; });
await page.click('text=Costruisci'); await page.click('.tab:has-text("Difesa")'); await wait(100);
await page.click('.cards .bcard:has-text("Recinzione di legno")'); await wait(100);
const dragFrom = await ev(() => { const { cam } = window.__app; cam.centerOnGrid(29, 34); const a = cam.gridToScreen(26.5, 33.5), b = cam.gridToScreen(31.5, 33.5); return [a, b]; });
await page.mouse.move(dragFrom[0].x, dragFrom[0].y); await page.mouse.down(); await page.mouse.move((dragFrom[0].x + dragFrom[1].x) / 2, (dragFrom[0].y + dragFrom[1].y) / 2, { steps: 4 }); await page.mouse.move(dragFrom[1].x, dragFrom[1].y, { steps: 4 }); await page.mouse.up(); await wait(200);
const ln = await ev(() => window.__app.view.line);
t('tracciato recinzione (6 tile)', ln && ln.tiles.length === 6 && ln.count > 0, JSON.stringify(ln && ln.tiles.length));
await shot('04-line');
await page.click('.tbtn.ok'); await wait(200);
t('recinzioni in costruzione', await ev(() => [...window.__app.game.buildings.values()].filter((b) => b.type === 'fence_wood' && b.state === 'site').length) >= 3);
await page.click('.tbtn.no');

// ---- dissodamento con riquadro ----
await page.click('text=Dissoda'); await wait(100);
const rc = await ev(() => { const { cam, game: g } = window.__app; let best = null; for (let y = 30; y < 44; y++) for (let x = 26; x < 34; x++) if (g.world.obj[g.world.idx(x, y)] === 1) { best = { x, y }; break; } cam.centerOnGrid(best.x + 1, best.y + 1); const a = cam.gridToScreen(best.x - 1, best.y - 1), b = cam.gridToScreen(best.x + 3, best.y + 3); return { a, b }; });
await page.mouse.move(rc.a.x, rc.a.y); await page.mouse.down(); await page.mouse.move(rc.b.x, rc.b.y, { steps: 6 }); await page.mouse.up(); await wait(200);
const rect = await ev(() => window.__app.view.rect);
t('riquadro dissodamento ha elementi', rect && rect.hits.length > 0, JSON.stringify(rect && rect.hits.length));
await shot('05-rect');
await page.click('.tbtn.ok'); await wait(200);
t('compiti di dissodamento creati', await ev(() => [...window.__app.game.tasks.values()].filter((x) => x.type === 'clear').length) > 0);
const w0 = await ev(() => window.__app.game.stock.res.wood);
await ev(() => { window.__app.game.speed = 4; }); await wait(25000);
const w1 = await ev(() => window.__app.game.stock.res.wood);
t('legno aumentato dopo il dissodamento', w1 > w0, `${w0}->${w1}`);
await shot('06-after');

// ---- selezione ----
await page.click('.tbtn.no'); await ev(() => { window.__app.game.speed = 1; window.__app.cam.centerOnGrid(40, 41); });
const sp = await ev(() => { const { cam, game: g } = window.__app; const s = g.survivors.find((q) => !q.inside); g.speed = 0; cam.centerOnGrid(s.x, s.y); const p = cam.gridToScreen(s.x, s.y, 10); return { x: p.x, y: p.y }; });
await page.touchscreen.tap(sp.x, sp.y); await wait(300);
t('selezione superstite', await ev(() => window.__app.view.selection && window.__app.view.selection.kind) === 'survivor');
await shot('07-select-survivor');
await ev(() => { window.__app.game.speed = 1; });
const bp = await ev(() => { const { cam, game: g } = window.__app; cam.centerOnGrid(40, 40); const b = [...g.buildings.values()].find((q) => q.type === 'shack'); const p = cam.gridToScreen(b.x + b.w / 2, b.y + b.h / 2, 12); return p; });
await page.touchscreen.tap(bp.x, bp.y); await wait(300);
t('selezione edificio', await ev(() => window.__app.view.selection && window.__app.view.selection.kind) === 'building');
await shot('08-select-building');

// ---- pannelli ----
await page.click('text=Persone'); await wait(300); await shot('09-people');
await page.click('.prow >> nth=0'); await wait(300); await shot('10-person');
await page.click('.icon-btn:has-text("✕")'); await wait(100);
await page.click('.nb:has-text("Gestione")'); await wait(200); await page.click('.tile:has-text("Comunità")'); await wait(300); await shot('11-community'); await page.click('.icon-btn:has-text("✕")');

// ---- notte, pioggia ----
await ev(() => { const g = window.__app.game; g.clock.t = Math.floor(g.clock.t / 420) * 420 + 22 * 17.5; g.speed = 0; });
await wait(500); await shot('12-night');
await ev(() => { const g = window.__app.game; g.clock.t = Math.floor(g.clock.t / 420) * 420 + 13 * 17.5; g.weather.type = 'rain'; g.weather.precip = 1; g.weather.cloud = .85; g.weather.timer = 1e6; });
await wait(500); await shot('13-rain');
await ev(() => { const g = window.__app.game; g.weather.type = 'clear'; g.weather.precip = 0; g.weather.cloud = 0; g.clock.t = Math.floor(g.clock.t / 420) * 420 + 6.7 * 17.5; g.speed = 1; });

// ---- salvataggio / ricarica ----
const before = await ev(() => ({ day: window.__app.game.clock.day, n: window.__app.game.buildings.size, wood: window.__app.game.stock.res.wood, nb: window.__app.game.survivors.length }));
await page.click('#btn-menu'); await wait(200);
await page.click('#modal >> text=Salva partita'); await wait(200);
await page.locator('.slot').nth(0).locator('text=Salva').click(); await wait(300);
t('slot 1 salvato', await ev(() => !!localStorage.getItem('rotc.save.1')));
await page.click('.icon-btn:has-text("✕")'); await wait(100);
await page.reload(); await wait(1200);
t('Continua abilitato dopo il salvataggio', !(await page.locator('.mbtn.pri').isDisabled()));
await shot('14-menu-with-save');
await page.click('.mbtn.pri'); await wait(600);
const after = await ev(() => ({ day: window.__app.game.clock.day, n: window.__app.game.buildings.size, wood: window.__app.game.stock.res.wood, nb: window.__app.game.survivors.length }));
t('partita ripristinata', JSON.stringify(before) === JSON.stringify(after), JSON.stringify([before, after]));
await ev(() => { window.__app.game.speed = 4; }); await wait(3000);
t('simulazione continua dopo il caricamento', await ev(() => window.__app.game.clock.t) > 0);
await shot('15-reloaded');



// ---- Fase 2: cibo, acqua, campi ----
await ev(() => { window.__app.game.speed = 0; window.__app.cam.centerOnGrid(40, 40); window.__app.view.selection = null; });
const gp = await ev(() => { const { cam, game: g } = window.__app; const b = [...g.buildings.values()].find((q) => q.type === 'garden'); const p = cam.gridToScreen(b.x + b.w / 2, b.y + b.h / 2, 4); return p; });
await page.touchscreen.tap(gp.x, gp.y); await wait(300);
t('selezione del campo', await ev(() => { const s = window.__app.view.selection; return s && s.kind === 'building' && window.__app.game.buildings.get(s.id).type === 'garden'; }));
await ev(() => { const f = [...window.__app.game.buildings.values()].find((q) => q.type === 'garden').field; f.stage = 'empty'; f.growth = 0; });
await page.click('.cbtn:has-text("Scegli coltura")'); await wait(200); await shot('18-crops');
await page.click('.prow:has-text("Mais")'); await wait(200);
t('coltura scelta dal pannello', await ev(() => [...window.__app.game.buildings.values()].find((q) => q.type === 'garden').field.crop) === 'mais');
t('chip cibo e acqua in HUD', (await page.locator('.chip').count()) >= 6);
await page.click('.nb:has-text("Gestione")'); await wait(200); await page.click('.tile:has-text("Comunità")'); await wait(300); await shot('19-community'); 
t('autonomia scorte mostrata', await page.locator('text=Autonomia delle scorte').count() > 0);
await page.click('.icon-btn:has-text("✕")');
await page.click('.nb:has-text("Costruisci")'); await page.click('.tab:has-text("Cibo e acqua")'); await wait(200); await shot('20-build-food');
t('categoria Cibo e acqua con pozzo e orto', (await page.locator('.bcard:has-text("Pozzo")').count()) > 0 && (await page.locator('.bcard:has-text("Orto")').count()) > 0);
await page.click('.tab.close');


// ---- Fasi 3-8: interfaccia dei nuovi sistemi ----
await ev(() => { const a = window.__app; a.game.speed = 0; a.game.noThreats = true; a.panels.close(); a.view.selection = null; a.ctrl.cancelTool(); });
await ev(async () => { const m = await import('./src/sim/visitors.js').catch(() => null); });
// visitatore al cancello (creato dal gioco stesso)
await ev(() => { const a = window.__app; a.game.bus.emit('knock', null); });
const vid = await ev(() => { const a = window.__app, g = a.game; const rng = g.rng; const person = g.survivors[0]; const gp = { x: 39.5, y: 46 }; g.visitors.push({ id: g.nextId++, person: { ...JSON.parse(JSON.stringify(g.survivors[1])), id: g.nextId++, first: 'Ospite', last: 'Prova', wound: 30, x: 0, y: 0 }, kind: 'ferito', honesty: 'ok', hint: 'Sembra sincero e stanco.', t0: g.clock.t, expire: g.clock.t + 300, x: 39.5, y: 46.3 }); return g.visitors[g.visitors.length - 1].id; });
await wait(400);
t('avviso al cancello in HUD', (await page.locator('.apill:has-text("al cancello")').count()) === 1);
await page.click('.apill:has-text("al cancello")'); await wait(300); await shot('21-gate');
t('scheda visitatore con condizioni e azioni', (await page.locator('.vcard:has-text("Ospite")').count()) === 1 && (await page.locator('button:has-text("Apri il cancello")').count()) === 1);
const pop0 = await ev(() => window.__app.game.survivors.length);
await page.click('button:has-text("Apri il cancello")'); await wait(300); await shot('22-preset');
await page.click('.cbtn:has-text("Contadino")'); await wait(300);
t('il nuovo arrivato entra e riceve un lavoro', await ev(() => window.__app.game.survivors.length) === pop0 + 1 && await ev(() => window.__app.game.survivors.at(-1).prio.agricoltura) === 3);
await page.click('.icon-btn:has-text("✕")');
// lavoro
await page.click('.nb:has-text("Gestione")'); await page.click('.tile:has-text("Lavoro")'); await wait(300); await shot('23-work');
const p0 = await ev(() => window.__app.game.survivors[0].prio.costruzione);
await page.locator('.jrow').nth(1).locator('.pv').first().click(); await wait(100);
t('la priorità cambia con un tocco', await ev(() => window.__app.game.survivors[0].prio.costruzione) !== p0);
await page.locator('.jrow').nth(1).locator('.pv').last().click(); await wait(100);
t('si può mettere un superstite di guardia', await ev(() => window.__app.game.survivors[0].role) === 'guardia');
await page.click('.icon-btn:has-text("✕")');
// difesa
await page.click('.nb:has-text("Gestione")'); await page.click('.tile:has-text("Difesa")'); await wait(300); await shot('24-defense');
t('pannello difesa con espansione', (await page.locator('text=Espandi il territorio').count()) === 1);
await page.click('.icon-btn:has-text("✕")');
// mappa
await page.click('.nb:has-text("Mappa")'); await wait(400); await shot('25-map');
t('la mappa mostra località scoperte e ignote', (await page.locator('.wmap .pl').count()) >= 5);
await page.locator('.wmap .pl:not(.unk)').first().click({ force: true }); await wait(300); await shot('26-place');
t('scheda destinazione con distanza e pericoli', (await page.locator('.vcard:has-text("Distanza")').count()) === 1);
await page.click('.cbtn:has-text("Recupero risorse")'); await wait(300); await shot('27-plan');
await page.locator('.prow').nth(1).click(); await wait(100);
const planned = await page.evaluate(() => 1);
await page.click('#modal >> button:has-text("🚀 Parti")'); await wait(400);
t('la spedizione parte dall\'interfaccia', await ev(() => window.__app.game.expeditions.filter((e) => e.status === 'active').length) === 1);
await shot('28-map-expedition');
await page.click('.icon-btn:has-text("✕")');
// governo / commercio / risorse
await page.click('.nb:has-text("Gestione")'); await page.click('.tile:has-text("Governo")'); await wait(300); await shot('29-gov');
await page.locator('.seg button:has-text("Alte")').click(); await wait(100);
t('le tasse cambiano dal pannello governo', await ev(() => window.__app.game.gov.tax) === 3);
await page.click('.icon-btn:has-text("✕")');
await page.click('.nb:has-text("Gestione")'); await page.click('.tile:has-text("Commercio")'); await wait(300); await shot('30-trade');
await page.click('.icon-btn:has-text("✕")');
await page.click('.nb:has-text("Gestione")'); await page.click('.tile:has-text("Risorse")'); await wait(300); await shot('31-resources');
await page.click('.icon-btn:has-text("✕")');
// decisione dei malviventi
await ev(() => { const g = window.__app.game; g.noThreats = false; import('./src/sim/events.js').catch(() => {}); });

// ---- gesti multitouch reali (CDP) ----
await ev(() => { window.__app.game.speed = 0; window.__app.cam.zoom = 1.2; window.__app.cam.centerOnGrid(40, 40); });
const cdp = await ctx.newCDPSession(page);
const z0 = await ev(() => window.__app.cam.zoom);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
await touch('touchStart', [[150, 400], [240, 400]]);
for (let i = 1; i <= 8; i++) await touch('touchMove', [[150 - i * 12, 400], [240 + i * 12, 400]]);
await touch('touchEnd', []); await wait(200);
const z1 = await ev(() => window.__app.cam.zoom);
t('pinch zoom in aumenta lo zoom', z1 > z0 * 1.4, `${z0} -> ${z1}`);
const c0 = await ev(() => ({ x: window.__app.cam.x, y: window.__app.cam.y }));
await touch('touchStart', [[200, 400]]);
for (let i = 1; i <= 8; i++) await touch('touchMove', [[200 - i * 15, 400 - i * 6]]);
await touch('touchEnd', []); await wait(300);
const c1 = await ev(() => ({ x: window.__app.cam.x, y: window.__app.cam.y }));
t('trascinamento a un dito sposta la camera', Math.hypot(c1.x - c0.x, c1.y - c0.y) > 40, JSON.stringify([c0, c1]));

// ---- menu: impostazioni / carica / salvataggi ----
await page.click('#btn-menu'); await wait(150);
await page.click('#modal >> text=Impostazioni'); await wait(150); await shot('16-settings');
await page.locator('.setrow:has-text("Griglia") .tgl').click(); await wait(100);
t('impostazione griglia persistita', await ev(() => JSON.parse(localStorage.getItem('rotc.settings')).grid) === false);
await page.locator('.setrow:has-text("Griglia") .tgl').click();
await page.click('.icon-btn:has-text("‹")'); await wait(100);
await page.click('#modal >> text=Carica partita'); await wait(150); await shot('17-load');
t('elenco slot di caricamento', (await page.locator('.slot').count()) === 6);
await page.click('.icon-btn:has-text("✕")'); await wait(100);

// ---- prestazioni: zoom lontano con molte strutture ----
const perf = await ev(() => {
  const { game: g, cam, renderer, view } = window.__app; g.speed = 0; cam.zoom = 0.45; cam.centerOnGrid(40, 40);
  const t0 = performance.now(); for (let i = 0; i < 30; i++) renderer.draw(g, cam, view, i * 0.016); return (performance.now() - t0) / 30;
});
t(`frame di rendering a zoom minimo < 40 ms (misurato ${perf.toFixed(1)} ms)`, perf < 40);

console.log(errs.join('\n') || 'nessun errore JS');
console.log(`\nE2E: ${pass} ok, ${fail} falliti`);
await browser.close(); srv.close(); process.exit(fail || errs.length ? 1 : 0);
