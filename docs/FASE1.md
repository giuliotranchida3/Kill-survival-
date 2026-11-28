# Fase 1 — stato

## Completato e verificato (test automatici + prova nel browser)
- **Mappa 80×80** generata da seme (deterministica): prati, boschi, rocce, stagno, fiume, laghi, strade, quartieri in rovina, auto abbandonate, macerie, muri in rovina.
- **Nebbia di guerra** (le tile non scoperte sono nere) e **territorio** (bordo tratteggiato dorato). Si costruisce solo nel territorio.
- **Visuale isometrica 2.5D**, zoom con pinch/rotella, spostamento con inerzia, camera "segui superstite".
- **Giorno/notte** con illuminazione (falò e finestre accese), **4 stagioni** (colori di terreno e alberi, neve in inverno), **meteo** (sereno, nuvoloso, pioggia, nebbia, neve) con effetto reale sulla velocità di lavoro all'aperto.
- **Partenza**: orto, baracca (4 letti), cucinino, latrina, deposito improvvisato, falò, giaciglio, recinzione di 37 segmenti in parte danneggiata con cancello, 4 superstiti.
- **Costruzione**: posiziona (anteprima valida/non valida con motivo), ruota, tracciato a trascinamento di recinzioni e sentieri, demolisci con rimborso 50 %, sposta, migliora (livelli), ripara. Ogni edificio ha costo, tempo, abilità richiesta, capacità, livelli e fase di sblocco. **Sono i superstiti a costruire** (cantiere visibile con impalcatura e barra di avanzamento; fino a 3 lavoratori sui cantieri grandi).
- **Dissodamento**: alberi, rocce, macerie, auto, muri in rovina → legno/pietra/metallo (resa reale; se il magazzino è pieno la risorsa va persa e il gioco avvisa).
- **Magazzini** con capacità limitata (base 100 per risorsa + depositi).
- **Superstiti**: nome, età, aspetto (carnagione, capelli), personalità (con effetti su lavoro e stanchezza), professione, 13 abilità che aumentano con l'esperienza e **influenzano concretamente** la velocità di lavoro, salute, stanchezza, umore, relazioni (dati). Camminano con A* (le strade sono più veloci), lavorano con animazione dell'attrezzo, dormono di notte nel letto assegnato (anche sotto una tenda/baracca; senza letto dormono a terra vicino al falò e sono di umore peggiore).
- **Progressione**: punteggio civiltà → fasi (Piccolo orto → … → Città sviluppata). La fase 2 «Accampamento» sblocca Casa in legno e Magazzino grande.
- **Pannelli**: Persone (elenco + scheda), Comunità (popolazione, letti, magazzino, lavori, difese, avanzamento), Diario.
- **Salvataggi**: autosave (intervallo configurabile e alla chiusura/nascondere pagina), 5 slot manuali, Continua, Carica, esporta/importa file, elimina. Round-trip e determinismo verificati.
- **Menu** principale, pausa e impostazioni, tutti funzionanti.

## Non ancora fatto (e perché)
| Mancante | Fase |
|---|---|
| Fame, sete, igiene: i campi esistono ma **non sono simulati** (non compaiono nelle schede) | 2 |
| Orto, cucinino, latrina iniziali sono **solo strutture**: la coltivazione, la cucina e l'uso dei bagni arrivano in Fase 2 | 2 |
| Acqua, allevamento, cibo, filiera | 2 |
| Assegnazione manuale (chi/dove/turno/priorità): ora i superstiti scelgono da soli in base a priorità del compito e distanza | 3 |
| Insegnare professioni; effetto delle relazioni e dei difetti sul gioco | 3 |
| Difesa reale: le recinzioni hanno integrità e si riparano, ma nessuno le attacca ancora; nessuna minaccia | 4 |
| Uscire dal territorio, spedizioni, espansione | 5 |
| Trasporto materiali: i materiali vengono scalati all'avvio del cantiere, non trasportati | 6 |
| Denaro, energia, produzione, commercio, politica, diplomazia, eventi | 6–8 |
| Audio; PWA offline (service worker); ottimizzazione per migliaia di entità | 8 |

## Limiti noti
- Testato in Chromium headless (touch, pinch, layout 360×640, 390×800, 844×390) e non ancora su dispositivi reali.
- Strutture che bloccano completamente un superstite dentro un'area chiusa senza cancello: l'A* fallisce e il compito viene riprovato dopo 8 s.
