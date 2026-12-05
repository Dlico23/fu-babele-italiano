# Fabula Ultima in italiano su Foundry VTT: istruzioni complete

Usa solo moduli pubblici e i **tuoi** PDF. Nel modulo di traduzione i testi dei manuali sono cifrati e si sbloccano solo se carichi i PDF corrispondenti.

## Cosa serve
- Foundry VTT v13 o v14 con il sistema **Fabula Ultima (projectfu)** installato.
- I PDF italiani che possiedi: Manuale Base, Atlante High Fantasy, Atlante Natural Fantasy, Atlante Techno Fantasy e, se li hai, Premi Start.
- Un'installazione raggiunta con **HTTPS** (o `localhost`): lo sblocco usa le funzioni crittografiche del browser, che in HTTP semplice sulla rete locale non funzionano.
- Un account GM.

**Prima di cominciare, fai un backup** della cartella dati di Foundry (almeno `Data/worlds/<tuo mondo>`). L'importazione e il pulsante di traduzione modificano il mondo.

## 1. Installa i moduli
In Foundry: **Setup → Add-on Modules → Install Module**.

1. **libWrapper** e **Babele**: cercali per nome nell'elenco.
2. **Traduzione italiana dei compendi**: nel campo *Manifest URL* incolla
   `https://github.com/Dlico23/fu-babele-italiano/releases/latest/download/module.json`
3. **fu-parser** (importa oggetti e mostri dai PDF, in questa versione anche italiani): nel campo *Manifest URL* incolla
   `https://github.com/Dlico23/fu-parser/releases/latest/download/module.json`

## 2. Attiva i moduli nel mondo
Entra nel mondo come GM, apri **Impostazioni → Gestisci moduli**, attiva libWrapper, Babele, fu-parser e il modulo di traduzione italiana, salva e lascia ricaricare.

## 3. Imposta la lingua
In **Impostazioni → Impostazioni di gioco → Lingua principale** scegli **Italiano**. Babele traduce solo se la lingua del client è l'italiano: l'impostazione vale per ogni giocatore.

## 4. Sblocca la traduzione con i tuoi manuali
1. **Impostazioni → Impostazioni di gioco**, scheda del modulo di traduzione italiana.
2. Clicca **Sblocca traduzione** e seleziona insieme i tuoi PDF.
3. Il modulo riconosce da solo ogni manuale e sblocca solo quelli riconosciuti. Un PDF non supportato non sblocca niente.
4. Accetta il ricaricamento. Da quel momento i compendi sono in italiano per tutti i giocatori, che non devono caricare nulla.

I PDF non vengono inviati a nessun server: la lettura avviene nel browser. Le chiavi sbloccate sono salvate nelle impostazioni del mondo.

## 5. Importa oggetti e mostri dai PDF (facoltativo)
1. Carica il PDF nella cartella dati di Foundry con il selettore file (per esempio in `fu-import/`) e crea due cartelle per le immagini (per esempio `fu-import/actors` e `fu-import/items`).
2. Impostazioni → pulsante **Import PDF** di fu-parser.
3. Scegli il tipo di libro. Il Manuale Base italiano si importa come **Core Rulebook (v1.1)**; gli Atlanti con il loro nome (High, Techno e Natural Fantasy).
4. Indica il PDF e le due cartelle per le immagini, poi premi **Import Data**.
5. Importa ogni libro **una sola volta**: ripetere l'operazione crea doppioni (il pulsante **Remove PDF Imports** serve a ripulire).
6. Alla fine **cancella il PDF dalla cartella dati**: finché c'è, chi conosce l'indirizzo può scaricarlo.

## 6. Traduci gli elementi già presenti nel mondo
Nella stessa scheda del modulo clicca **Traduci elementi del mondo** e conferma. Sostituisce con l'italiano nomi e testi ancora identici all'originale inglese (serve il backup fatto all'inizio). Nomi e testi che non sono nel dizionario restano com'erano.

## Se qualcosa non va
- **Compendi ancora in inglese:** controlla la lingua (passo 3) e che lo sblocco sia completato (passo 4).
- **I PDF non vengono riconosciuti:** servono i PDF originali italiani delle edizioni supportate; una versione diversa non sblocca.
- **Errore sulle funzioni crittografiche:** stai usando HTTP semplice; usa HTTPS o `localhost`.
- **Pagine mancanti nell'import:** fu-parser indica quali.

## Nota sui diritti
Il modulo non contiene testi leggibili e si sblocca solo con i tuoi PDF. Chi ridistribuisce deve valutare per conto proprio la questione dei diritti.
