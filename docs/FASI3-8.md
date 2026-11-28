# Fasi 3–8 e nuovi sistemi — stato

Tutto è simulato davvero (nessun numero casuale al posto delle meccaniche) e collegato a risorse, superstiti, calendario e progressione. 86 test di simulazione, 37 passaggi nel browser, 7 sul file pubblicato.

## Fase 3 — Lavoro e persone
- **Priorità per categoria** (costruzione, dissodamento, agricoltura, produzione, cura): spento / bassa / media / alta, per ogni superstite. I compiti vengono scelti per priorità, poi per distanza.
- **Turni** (giorno / notte / sempre) e **orario di lavoro** deciso dal governo (6/8/10 ore). Chi lavora di notte dorme di giorno.
- **Personale assegnato** a miniera, segheria, officina, infermeria: restano al posto di lavoro.
- **Insegnare un mestiere**: un esperto (abilità ≥ 5) addestra un compagno, che impara 4× più in fretta; a 6 acquisisce la professione (nuove professioni: boscaiolo, minatore, combattente).
- Le famiglie (coniugi, genitori, figli) dormono nello stesso edificio.

## Fase 4 — Difesa, zombie, mostri, malviventi
- **Zombie**: vagano di giorno, di notte puntano alla struttura più vicina, **sfondano recinzioni e cancelli**, inseguono i superstiti; orde ogni 7 giorni; da giorno 3.
- **Mutanti** (rari, dal giorno 10): resistenti e pericolosi. **Malviventi**: attacchi a distanza, richiesta di tributo con scelta (paga, negozia, patto, combatti).
- **Difese**: barricate, recinzioni metalliche, muri di cemento e rinforzati, cancello metallico, torre di guardia, torretta automatica (consuma munizioni), trappole, caserma, prigione, centro di comando.
- **Guardie** con arma e munizioni reali (prese dal magazzino), turni, posti di guardia; i civili fuggono al riparo. Feriti, infezioni, morti.
- **Espansione del territorio**: serve materiali e un numero crescente di guardie.

## Nuovi sistemi richiesti
1. **Arrivi al cancello**: visitatori con nome, età, carattere, competenze (medici, agricoltori, meccanici, boscaioli, combattenti, minatori, cuochi) e condizioni (feriti, malati, affamati, armati). Avviso visibile, vibrazione, decisione aprire/rifiutare. Alcuni sono **ladri, traditori o pericolosi** (conseguenze reali: furti, cancello aperto ai malviventi, aggressione). Le guardie aiutano a fiutare i sospetti. Lavoro assegnabile subito. Mercanti itineranti.
2. **Strutture produttive** (costruibili e migliorabili a 3 livelli): **Miniera** (ferro, minerali, ingranaggi), **Segheria** (legname), **Officina** (ingranaggi, munizioni, armi, bende), **Infermeria** (cura con medici, bende e medicine; più letti migliorandola). **Energia**: generatore (carburante), solare, eolica, biomassa; senza energia le macchine rendono il 40%.
3. **Mappa del mondo** interattiva con 18+ destinazioni (città, villaggi, supermercati, ospedali, fabbriche, miniere, foreste, basi militari e 5 insediamenti): distanza, tempo di viaggio, pericolo, risorse, superstiti, località ignote da scoprire.
4. **Spedizioni**: scelta di squadra, armi, cibo, acqua, medicine, munizioni, capacità di carico, stima del rischio. Eventi (zombie, ostili, superstiti da salvare, veicoli, edifici, scoperte, incidenti), feriti, perdite e ritorno a mani vuote; richiamo anticipato.
5. **Commercio e diplomazia**: insediamenti con scorte, bisogni e prezzi propri; viaggi commerciali (vendi/compra), emissari, aiuti, alleanze, guerra e pace, reclutamento, mercanti al cancello.
6. **Il mondo evolve**: insediamenti conquistati o distrutti, nuovi insediamenti, strade bloccate, crisi (carestie, epidemie), offerte commerciali temporanee, razziatori da insediamenti ostili.

## Fase 6 — Economia
Monete (tasse, commercio), 16 risorse con prezzi, energia, carburante, produzione a ricette. Allevamento (galline, capre, pecore, maiali, mucche) con consumi, cure, uova/latte/lana/concime e macellazione; il concime migliora i campi.

## Fase 7 — Politica
Stili di governo (democratico, autoritario, militare), tasse, stipendi, razionamento, orario di lavoro, coprifuoco, stato di emergenza. **7 fazioni** con consenso calcolato dalla simulazione; sotto soglia: proteste, **scioperi**, **rivolte** e **colpo di stato**.

## Fase 8 — Eventi e rifinitura
Epidemie (contagio nei dormitori), malattie delle piante, incendi (da spegnere con l'acqua, si propagano), tempeste (danni), siccità, guasti ai macchinari, perdite di carburante, depositi scoperti, malviventi. Bilanciamento (primi 2 giorni senza minacce), grafica per tutte le nuove strutture, nemici e visitatori, luci notturne, avvisi in HUD, prestazioni verificate (0,06 ms per passo con 85 edifici e 30 superstiti).

## Non fatto
| Mancante | Nota |
|---|---|
| Filiera di trasformazione del cibo (mulino, panificio, formaggio, conserve, cella frigorifera) | il raccolto diventa direttamente «pasti» |
| Acqua potabile / non potabile, tubature, pompe, filtri, depuratori, torri dell'acqua | solo pozzo, cisterna e capacità |
| Pattuglie a percorso e prigionieri gestibili (rilascio/reclutamento) | esistono posti di guardia, turni e celle |
| Zone contaminate sulla mappa e trasporto fisico dei materiali | i materiali sono scalati all'avvio del cantiere |
| Condomini, quartieri, cucine/bagni moderni | ultima casa: prefabbricata |
| Audio, PWA offline, prova su dispositivi reali | testato solo in Chromium simulato |

## Note di bilanciamento
Un giocatore passivo non sopravvive: dal giorno 3 gli zombie arrivano di notte. La difesa (guardie con armi e munizioni, torri) regge l'orda del giorno 7. Il giocatore automatico dei test elimina 50+ nemici in 20 giorni, ma senza costruire né commerciare crolla verso il giorno 22.
