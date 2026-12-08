# Aggiornare la regulation

La build contiene una sola regulation. `config/regulations.json` identifica quella
attiva e le fonti fissate per ogni regulation supportata. `src/lib/regulation.js`
espone lo snapshot attivo a catalogo, team, import Showdown, Mega e calcolatore.
Gli snapshot storici non sono inclusi nel bundle se non vengono importati.

Le osservazioni del metagame hanno una pipeline distinta: vedere
[competitive-stats.md](competitive-stats.md). Un cambio regulation non riutilizza
automaticamente le statistiche di quella precedente: la vista Competitivo mostra
esplicitamente l'assenza di uno snapshot compatibile finché non viene importato.
Il controllo offline dei dati competitivi è incluso in `build` e non richiede
l'accesso a Smogon durante un aggiornamento delle meccaniche.

La [libreria Squadre salvate](saved-teams.md) conserva anche archivi di regulation
precedenti: ID, formato e commit devono corrispondere alla build per caricarli.
Un cambio regulation non elimina le copie storiche e non le converte implicitamente.
Il trasferimento Showdown usa soltanto snapshot della regulation/revisione attiva
e valori SP Champions verificati. L’esportazione ranked richiede forma, strumenti,
abilità e mosse compatibili con il catalogo/learnset attivi, senza associare
automaticamente la stagione nativa alla regulation. Natura e SP sono scelte
indipendenti; gli SP devono rispettare i limiti Champions e provenire da una voce
effettivamente pubblicata dalla fonte.

Il trasferimento dei team Limitless richiede evento pubblico VGC della regulation
attiva e revisione del catalogo coerente. Usa gli alias verificati del provider;
forme e valori sconosciuti bloccano la sostituzione. Non deduce Mega o SP dai set.
I campi non pubblicati sono conservati come `build.missingFields` nel workspace
e nei backup v2: non vanno reinterpretati automaticamente al cambio regulation.
La lettura degli archivi v1 resta supportata senza riscrittura automatica.

## Aggiornamento ordinario

Prerequisiti: Node.js 24, dipendenze installate con `npm ci`, working tree controllato
con `git status`. La generazione usa la rete solo per sorgenti non ancora in cache.

1. Aggiungere o aggiornare la voce in `config/regulations.json`: label, nome e ID
   del formato Showdown, commit completo, mod, parent mod, famiglia delle meccaniche
   ed esclusioni verificate. Non usare `master` o nomi di branch come commit.
   Per una nuova regulation impostare `previousRegulation` con l'ID della
   precedente supportata nella stessa famiglia. La catena deve terminare e ogni
   riferimento deve esistere. Limitless la usa per la consultazione dei tornei
   quando l'API non ha ancora registrato il formato attivo.
2. Eseguire `npm run data:regulation -- --regulation md` per generare lo snapshot
   senza attivarlo. L'importazione conserva le forme con destinazioni Mega distinte
   e filtra le mosse marcate come non standard nel mod della regulation.
3. Eseguire `npm run data:diff -- mc md`. Esaminare aggiunte, rimozioni e modifiche
   a Pokémon, learnset, mosse, oggetti, Mega e copertura del motore.
4. Quando dati e regole sono stati verificati, eseguire `npm run data:update -- md`.
   Il comando genera e attiva lo snapshot, aggiorna le immagini mancanti, valida
   dati, asset e copertura completa del motore, esegue test, lint e build. Se un passaggio fallisce ripristina
   configurazione, puntatore attivo e file dati precedenti; cache e nuovi asset
   scaricati possono restare disponibili. Non pubblica e non crea commit.
5. Controllare il sito in locale: etichette, catalogo, importazione team, mosse,
   Mega, danni nelle due direzioni, condizioni e optimizer, desktop e mobile.
   Esaminare `git diff` prima del commit. Il push su `main` resta il passaggio
   separato che pubblica il sito attraverso il workflow Pages esistente.

Le immagini esistenti vengono riutilizzate quando identità, sorgente e file
corrispondono; `npm run assets:pokemon -- --force` forza la rigenerazione.
La mappa conserva anche le immagini storiche per evitare download nei ritorni
a una regulation precedente. Non si sostituiscono forme mancanti con altre forme.

## Controlli e copertura

`npm run data:check` verifica che configurazione e snapshot attivo coincidano,
che statistiche, learnset e collegamenti Mega siano integri, che le immagini
esistano e che tipo, categoria e potenza delle mosse implementate coincidano
con lo snapshot. Mostra un riepilogo della copertura.

`npm run data:check -- --details` elenca le mosse offensive mancanti e abilità/oggetti
non classificati dal motore. Non tutti gli oggetti e le abilità hanno effetti
sul danno diretto: la classificazione deve distinguerli prima di poter dichiarare
la copertura completa. La presenza nel dataset non equivale a un effetto implementato.
Le abilità risolte dai sorgenti Showdown includono un'impronta dei callback,
priorità, flag e condizioni annidate. `championsAbilityCoverage.js` contiene le
sole impronte revisionate: l'importatore non aggiunge approvazioni automaticamente.
Il report distingue abilità sconosciute, cambiate, parziali e senza effetto diretto.
Anche gli oggetti hanno impronte revisionate separatamente dai dati importati,
nel file `championsItemCoverage.js`; cambi a callback, Fling o bonus statistici
impediscono il riuso automatico dell'effetto precedente.
Un'abilità sconosciuta o cambiata impedisce risultati numerici e garanzie optimizer
nel matchup interessato. Se il comportamento è identico, una nuova specie può
riutilizzare l'implementazione senza modifiche al motore.

Aura Guard di Mega Lucario Z è implementata dai sorgenti Showdown fissati,
con test di contatto, Long Reach e Mold Breaker. La reference locale non la contiene;
le sue lacune non vengono interpretate come assenza dell'effetto nel gioco.
Dettagli sul motore, sulle fonti e sui confronti in [damage-coverage.md](damage-coverage.md).

`npm run data:check -- --complete` restituisce errore se rimangono voci
non coperte/non classificate. Il controllo passa per M-D ed è obbligatorio in
`verify`, `data:update` e Pages: una nuova regulation non può essere pubblicata
con abilità o oggetti ancora da revisionare. La copertura dichiarata non sostituisce
la verifica delle interazioni nelle fonti e nei test.

`npm run verify` esegue validazione dati, test, lint e build. La pipeline Pages
valida i dati prima della pubblicazione. I test dell'interfaccia dati e dei team
usano la regulation attiva; i casi specifici dello snapshot M-C restano regressioni
storiche. Per una regulation futura verificare anche che i casi di integrazione
continuino a usare specie e mosse disponibili, mantenendo le verifiche storiche.
Il workflow `regulations.yml` esegue la transizione storica su pull request e
su avvio manuale, senza pubblicare il sito.

Un cambio di regole, banlist, mod o meccaniche non riconosciute interrompe
l'importazione. Una regulation futura può richiedere codice: la pipeline rende
visibili gli interventi necessari, non può implementare automaticamente nuovi effetti.

## Descrizioni delle mosse, degli strumenti e attribuzione

La pipeline importa `data/text/moves.ts` dalla stessa revisione Showdown dei dati
di battaglia. Per ogni mossa risolve `shortDesc` dal testo generale, applica gli
override dei parent mod in ordine e infine quello del mod della regulation.
Un testo definito direttamente sulla mossa ha precedenza, come in Showdown.
In M-B, ad esempio, la catena è testo generale → `champions` → `championsregmb`.
Le descrizioni inglesi vengono salvate nello snapshot: l'app non richiede dati
esterni durante la navigazione e non mantiene un dizionario manuale degli effetti.

Una descrizione breve mancante o vuota interrompe l'importazione indicando la
mossa interessata. `data:check -- --details` elenca `incompleteMovePresentation`:
mosse con testo mancante o precisione non valida. La verifica `--complete`, usata
anche prima della pubblicazione, si interrompe se questo elenco non è vuoto.
Il confronto fra regulation rileva anche le modifiche ai testi importati.
Questi controlli verificano la completezza dei dati; l'accuratezza dei testi
dipende dalla fonte e la copertura del motore danni resta una verifica separata.

Gli strumenti seguono lo stesso flusso: `data/text/items.ts` viene letto dalla
revisione fissata e il testo breve è risolto nell'ordine generale → parent mod →
mod della regulation, con precedenza al testo definito direttamente sull'oggetto.
Il risultato è conservato in `items[].description`, senza cambiare le impronte
delle meccaniche. Un testo mancante o vuoto interrompe l'importazione;
`data:check -- --details` elenca `incompleteItemDescriptions`, che deve essere
vuoto per il controllo `--complete`. Il confronto fra regulation rileva anche
le modifiche alle descrizioni degli strumenti. Non si modifica a mano lo snapshot.

I tooltip del competitivo usano queste descrizioni, i testi delle mosse e delle
abilità già presenti e gli effetti delle nature derivati dalla tabella esistente.
I testi della fonte restano in inglese e sono attribuiti a Showdown con la licenza
già distribuita; le spiegazioni delle nature sono in italiano. Nella ranked storica
il riferimento rimane la regulation attiva, dichiarata nel tooltip.

Il Damage Calculator omette il paragrafo quando la fonte dichiara esplicitamente
`No additional effect.`, anche se la frase è seguita da sole indicazioni sui
bersagli. Mantiene le descrizioni degli effetti condizionali, per esempio il
danno aggiuntivo di Earthquake contro Dig. Potenza e precisione restano valori
base, distinti dai modificatori della battaglia.

I credits collegano il repository Showdown e la licenza MIT con copyright,
distribuita in `public/licenses/pokemon-showdown.txt`. La build verifica che
questa copia e quella in `dist/licenses/pokemon-showdown.txt` corrispondano al
testo conservato in `docs/licenses/pokemon-showdown.txt`. Il controllo viene
eseguito anche da `data:update` e per entrambe le build di `data:simulate`.

## Simulazione M-B → M-C

Entrambi gli snapshot sono completi e versionati in `src/data/regulations/`.
Sono ricostruiti dal commit Showdown `1636bf6d0848fb3c9330576963a647d4e179d278`:
M-B usa `championsregmb`, ereditando `champions`; M-C usa `champions`.
La lista manuale `regulationMb.js` è solo un riferimento storico.

```bash
npm run data:simulate -- mb mc
# Dopo il primo recupero dei sorgenti:
npm run data:simulate -- mb mc --offline
```

La simulazione rigenera e confronta gli snapshot con quelli versionati, attiva
ciascuna regulation temporaneamente, verifica caricamento del catalogo, learnset,
import Showdown, collegamenti Mega, separazione dei salvataggi, asset, suite completa e build.
Stampa il confronto e ripristina configurazione, selezione e build originali
anche se una verifica fallisce. Non è una certificazione della completezza del
motore danni e non pubblica il sito. Eseguire il comando senza un server di sviluppo
condiviso: durante la prova i file della regulation attiva cambiano temporaneamente.

Risultati verificati: M-B 318 forme, 496 mosse, 148 oggetti; M-C 351 forme,
510 mosse, 166 oggetti. Il confronto include le sei Mega introdotte da M-C.

## Regulation M-D

Lo snapshot usa Showdown `fa76963dc18f29769c412915476caec2864aff5a`.
Il mod Champions non definisce esplicitamente i learnset di Greninja-Bond e
Tatsugiri Stretchy. `requireModLearnsets` richiede per queste forme una voce
del mod oppure una verifica separata della stessa revisione e dello stesso
formato. Il file [verified-learnsets-md.json](../scripts/data/verified-learnsets-md.json)
registra gli esiti di `TeamValidator.validateTeam` per
`gen9championsvgc2026regmd`. Il controllo segnala le voci prive di evidenza in
`unverifiedLearnsets` e blocca l'attivazione.

Il test usa una squadra con Pelipper, Arcanine, Garchomp, Incineroar e Charizard,
tutti con Protect, natura neutra e 2 SP in HP. Il sesto slot prova una mossa
alla volta tra le 951 voci esistenti con numero positivo del Dex Showdown,
con e senza megapietra. Greninja con Battle Bond al maschile accetta 58 mosse,
Tatsugiri Stretchy con Commander ne accetta 31. I riscontri campione nel
validatore server concordano, inclusi Pound e Counter per Greninja-Bond e
l'esclusione di Triple Axel per Tatsugiri Stretchy.

Se il commit cambia, una lista verificata per una revisione precedente perde
validità. Se il nuovo mod contiene i learnset espliciti, la pipeline usa quelli.
Altrimenti rigenerare il file con il validatore della nuova revisione. Il file
versionato permette il normale import offline senza avviare il simulatore.

L'import Showdown riconosce Greninja-Bond anche quando la testata usa Greninja e
la sezione Ability riporta Battle Bond. Per Rock Slide il testo importato
ricalca la probabilità di tentennamento del callback, pari al 20% secondo il
[bilanciamento ufficiale](https://champions-news.pokemon-home.com/en/page/877.html).
Le 34 aggiunte di mosse annunciate sono coperte dai test, insieme alla
verifica dei due learnset. Confrontare con `npm run data:diff -- mc md` e
`node --test scripts/regulation-md.test.mjs`.

## Salvataggi

La chiave locale è `pokemonstats.team-workspace.v1.<regulation-id>`.
Le squadre di regulation diverse restano separate. Un salvataggio che dichiara
una regulation differente non viene caricato.
M-C recupera la vecchia chiave `pokemonstats.team-workspace.v1` solo se la propria
chiave non esiste; la chiave originale rimane intatta. Il cambio regulation
non converte automaticamente squadre potenzialmente illegali: l'importazione
Showdown permette di trasferirle con le verifiche del formato di destinazione.
