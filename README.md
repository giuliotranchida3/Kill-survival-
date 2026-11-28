# Rise of Civilization — gestionale/survival post-apocalittico

Si parte da un piccolo orto recintato con 4 superstiti e si ricostruisce, lentamente, una civiltà.
Visuale isometrica 2.5D dall'alto, pensata per il touchscreen. Gioco originale: le ispirazioni (gestione politica,
city builder, survival) sono combinate in un'esperienza nuova.

## Come giocare
```bash
npm start            # server statico su http://localhost:8080  (oppure qualsiasi server statico sulla cartella)
```
Apri l'indirizzo dal telefono (stessa rete) oppure dal browser. Su iOS/Android si può "aggiungere alla schermata Home" (manifest incluso).

**Controlli touch**: 1 dito = sposta la mappa · 2 dita = zoom e spostamento · tocco = seleziona.
Negli strumenti di tracciato (recinzioni, sentieri, dissodamento) 1 dito disegna, 2 dita muovono la mappa.
**Mouse/tastiera**: rotella = zoom · WASD/frecce = sposta · clic destro = trascina · Spazio = pausa · R = ruota · Invio = conferma · Esc = annulla · 1/2/3 = velocità.

## Test
```bash
npm test             # 36 + 30 + 86 test sulla simulazione e prova di prestazioni (Node, senza browser)
npm run build        # crea dist/rise-of-civilization.html (file unico, giocabile ovunque)
npm run test:e2e     # test end-to-end con Chromium + Playwright (touch, pinch, salvataggio, layout)
```

## Documentazione
- [`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md) — piano tecnico, moduli, regole
- [`docs/FASE1.md`](docs/FASE1.md) — stato della Fase 1: cosa è completo e cosa manca
- [`docs/FASE2.md`](docs/FASE2.md) — stato della Fase 2
- [`docs/FASI3-8.md`](docs/FASI3-8.md) — fasi 3–8, arrivi, produzione, mappa, spedizioni, commercio
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — le 8 fasi
