# Fase 2 — stato

## Completato e verificato (30 test di simulazione + e2e + bundle)
- **Fame, sete, igiene, vescica** per ogni superstite, con consumi reali. Gli abitanti vanno **fisicamente** a mangiare (cucinino, falò, cucina), a bere (pozzo, cisterna), ai servizi (latrina, bagno) e a lavarsi (pozzo, bagno). Senza strutture mangiano/bevono sul posto con resa ridotta; senza bagno avvengono incidenti (igiene e sporcizia peggiorano).
- **Conseguenze**: fame e sete a 100 tolgono salute, a 0 il superstite muore (e la partita finisce se muoiono tutti); igiene bassa → malattia (lavoro −40 %, salute in calo); umore influenzato da fame, sete, sporcizia e malattia.
- **Agricoltura**: 10 colture (patate, mais, grano, pomodori, carote, insalata, cipolle, fagioli, zucche, frutta), con tempo di crescita, fabbisogno d'acqua, stagioni di semina, resa, qualità del terreno (erba/terra/sabbia/cemento), resistenza al gelo e malattie. Fasi visibili sul campo: aratura → semina → irrigazione → crescita → raccolto. I superstiti eseguono le fasi in automatico; gli agricoltori rendono di più.
- **Stagioni**: la crescita dipende dalla stagione; l'inverno ferma o distrugge le colture non resistenti.
- **Acqua**: pozzo manuale (un lavoratore attinge), cisterna (raccoglie la pioggia, +200 capacità), capacità separata per l'acqua, pioggia che irriga i campi.
- **Cibo**: magazzino con capacità, **deterioramento ~4 %/giorno**.
- **Edifici nuovi**: Orto (costruibile), Pozzo, Cisterna, Latrina, Cucinino (ora costruibili), Cucina in legno e Bagno comune (fase «Accampamento»), Casa prefabbricata (fase 3). Progressione abitativa: giaciglio → tenda → baracca → casa in legno → prefabbricata.
- **Pannello Comunità**: scorte con **previsione di autonomia** in giorni (consumo reale vs produzione dei campi), sporcizia e malati.
- **Salvataggi** versione 2 con migrazione automatica dei salvataggi della Fase 1.

## Non ancora fatto
| Mancante | Fase |
|---|---|
| Allevamento (galline, mucche…) e prodotti animali | 2b / 6 |
| Filiera di trasformazione (mulino, panificio, formaggio, conserve, cella frigorifera): oggi il raccolto diventa direttamente «pasti» | 6 |
| Acqua non potabile vs potabile, tubature, pompe, filtri, torri dell'acqua | 6 |
| Docce/cucine moderne e quartieri residenziali (stadi avanzati) | 6+ |
| Assegnazione manuale di lavori, turni e priorità; medico che cura i malati | 3 |
| Trasporto materiali: i costi sono scalati all'avvio del cantiere | 6 |

## Link di gioco
`npm run build` crea `dist/rise-of-civilization.html`, un unico file senza dipendenze esterne.
