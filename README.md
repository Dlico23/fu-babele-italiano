# Fabula Ultima (projectfu) – Traduzione italiana dei compendi

Modulo per **Foundry VTT** (v13–v14) che traduce in italiano i compendi del sistema [projectfu](https://github.com/League-of-Fabulous-Developers/FoundryVTT-Fabula-Ultima) tramite [Babele](https://foundryvtt.com/packages/babele), e aggiunge un pulsante per tradurre gli elementi già presenti nel mondo (attori, oggetti, diari, tabelle).

> Progetto non ufficiale di appassionati. *Fabula Ultima* e i suoi manuali appartengono ai rispettivi titolari (Need Games / Italian edition); il modulo non è affiliato né approvato da loro.

## Installazione
1. In Foundry: **Add-on Modules → Install Module**, incolla nel campo *Manifest URL*:
   `https://github.com/Dlico23/fu-babele-italiano/releases/latest/download/module.json`
2. Installa anche **Babele** e **libWrapper**, attiva i tre moduli nel mondo e imposta la lingua di Foundry su **Italiano**.

## Sbloccare la traduzione con i tuoi manuali
I testi dei manuali sono nel modulo **cifrati** e si sbloccano solo con i PDF italiani che possiedi.

1. Come GM: **Impostazioni → Configurazione del modulo → Fabula Ultima (projectfu) – Traduzione italiana → Sblocca traduzione**.
2. Scegli i PDF (Manuale Base, Atlanti High / Natural / Techno Fantasy, Premi Start). Ogni manuale sblocca la propria parte.
3. Ricarica il mondo quando richiesto. Le chiavi restano salvate nel mondo: dopo gli aggiornamenti del modulo i file si rigenerano da soli.
4. Per gli elementi già nel mondo: **Traduci elementi del mondo** (sostituisce solo nomi e testi ancora identici all'originale inglese; i testi modificati a mano restano. Fai prima un backup).

I PDF vengono letti **nel tuo browser**: non sono inviati né salvati da nessuna parte. Il modulo non contiene chiavi.

### Note tecniche
- Serve una connessione **HTTPS** (o `localhost`): la decifratura usa le API crittografiche del browser, disponibili solo in contesto sicuro.
- La chiave di ogni manuale deriva dal testo di 12 pagine fisse del PDF (pdf.js). Un'edizione diversa da quelle supportate (Manuale Base v1.4, Atlanti v1.1) non sblocca niente: apri una *issue* indicando versione e dove l'hai preso.
- Dopo il ricaricamento Babele traduce i compendi uno alla volta: su macchine lente possono servire alcuni secondi.
- Senza manuali restano tradotti solo i contenuti non presenti nei manuali e le etichette.

## Licenza
Codice sotto licenza MIT (vedi `LICENSE`). Il contenuto di `locked/` è una traduzione di testi dei manuali: non è coperto dalla licenza MIT e si può usare solo insieme ai manuali corrispondenti. `lib/pdfjs` è pdf.js (Apache-2.0).

---

## English (short)
Italian translation of the *projectfu* (Fabula Ultima) compendia for Foundry VTT, via Babele. The translated text taken from the Italian manuals ships **encrypted**; the GM unlocks each part by selecting the matching Italian PDFs (read locally in the browser, never uploaded). Requires HTTPS or localhost. Unofficial fan project.

Istruzioni complete passo per passo: [ISTRUZIONI.md](ISTRUZIONI.md).
