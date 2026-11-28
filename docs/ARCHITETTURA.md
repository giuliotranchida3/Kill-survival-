# Piano tecnico

## Scelta della tecnologia
**HTML5 Canvas 2D + JavaScript ES modules, senza build step e senza dipendenze di runtime.**
- Gira in qualsiasi browser mobile, è installabile come PWA e si può impacchettare con Capacitor per gli store.
- Grafica isometrica 2.5D con sprite procedurali: nessun asset esterno, tutto disegnato dal codice (edifici, alberi, personaggi, illuminazione).
- Un motore 3D (Unity/Godot) darebbe più effetti ma richiede toolchain pesanti e iterazioni più lente; Canvas 2D basta per una vista isometrica con migliaia di oggetti.

## Principi
1. **Simulazione separata dal rendering.** `src/sim/` non tocca DOM né canvas: si testa in Node ed è deterministica.
2. **Nessun `Math.random` nella simulazione.** Solo `RNG` con stato salvato → i salvataggi riprendono identici (verificato dai test).
3. **Passo fisso 0,1 s**, velocità 0/1/2/4× (`Game.update`). Il rendering interpola solo visivamente.
4. **Tutto comunica tramite lo stato di `Game`** (stock, edifici, compiti, superstiti, orologio, meteo).
5. **Dati separati dal codice** (`src/data/`): aggiungere un edificio = aggiungere una voce in `buildings.js`.

## Moduli
```
src/
  core/    util.js (RNG, noise, heap, base64) · bus.js · save.js (slot, export/import, impostazioni)
  data/    config.js · buildings.js (edifici, livelli, ostacoli, fasi) · people.js (nomi, professioni, abilità, tratti)
  sim/     world.js (generazione mappa, griglie, nebbia, territorio) · pathfinding.js (A* a costi)
           construction.js (piazzamento, demolizione, riparazione, miglioramento, spostamento, dissodamento)
           tasks.js (bacheca compiti, velocità di lavoro, XP) · survivors.js (bisogni, IA, sonno)
           clock.js (giorno/stagioni/meteo) · stock.js (risorse e capienza) · game.js (stato, passo, salvataggio)
  render/  camera.js (proiezione iso, zoom, pan) · sprites.js (disegni procedurali) · renderer.js (terreno, nebbia,
           ordinamento di profondità, luci, meteo, anteprime)
  ui/      controller.js (touch/mouse, strumenti, selezione) · hud.js (barra, schede, pannello costruzione)
           panels.js (persone, comunità, diario, salvataggi, impostazioni) · menus.js (menu principale) · dom.js
  main.js  ciclo principale e flusso partita
tests/     run.mjs (simulazione) · e2e.mjs (browser) · layouts.mjs · shot.mjs · serve.mjs
```

## Convenzioni di gioco (Fase 1)
- 1 tile = 1 cella; proiezione 64×32 px. Giorno = 420 s a 1× (17,5 s per ora). Stagione = 8 giorni.
- Un edificio ha `lv[]` (statistiche per livello, `up` = costo per salire), `cost`, `time`, `skill`, `stage` (fase di sblocco).
- Compiti (`build`, `demolish`, `repair`, `upgrade`, `clear`) in una bacheca comune; ogni superstite libero sceglie per priorità e distanza e **raggiunge fisicamente** il bersaglio con A*.
- Velocità di lavoro = `1 + 0,10·abilità + 0,08·costruzione`, × tratti, stanchezza, umore, meteo.
- Salvataggio: versione `CFG.VERSION` nel file; i dati di mondo (terreno, ostacoli, nebbia, territorio) sono salvati interi, quindi i salvataggi non dipendono dal generatore.
