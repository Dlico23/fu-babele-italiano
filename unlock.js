// Sblocco della traduzione con i manuali dell'utente.
// Il modulo contiene solo dati cifrati (locked/<gruppo>.enc). La chiave di ogni gruppo si ricava dal testo di
// 12 pagine fisse del PDF del manuale corrispondente (stessa logica di fingerprint.mjs). Le chiavi sbloccate
// stanno nell'impostazione del mondo `keys`, cosi' i giocatori non devono caricare niente.
export const MOD = 'projectfu-it-babele';
const route = (p) => foundry.utils.getRoute(`modules/${MOD}/${p}`);
const te = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const canCrypto = () => !!globalThis.crypto?.subtle;

async function getJson(path) {
  const r = await fetch(route(path));
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

let indexPromise;
export const getIndex = () => (indexPromise ??= getJson('locked/index.json'));

export async function keyForText(group, text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(`fu-it-babele:v1:${group}:${text}`)));
}

async function decryptGroup(group, keyBytes) {
  const blob = await getJson(`locked/${group}.enc`);
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(blob.iv), additionalData: te.encode(group)}, key, b64(blob.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

export const storedKeys = () => game.settings.get(MOD, 'keys') ?? {};

// Gruppi sbloccati dalle chiavi salvate + parte libera, uniti per pack e per dizionario.
let dataPromise;
export function loadData() {
  return (dataPromise ??= (async () => {
    const index = await getIndex();
    const packs = {};
    const dict = {names: {}, texts: {}};
    const add = (payload) => {
      for (const [pack, d] of Object.entries(payload.packs ?? {})) {
        const t = (packs[pack] ??= {entries: {}});
        for (const [k, v] of Object.entries(d)) {
          if (k === 'entries') Object.assign(t.entries, v);
          else t[k] = v;
        }
      }
      Object.assign(dict.names, payload.dict?.names);
      Object.assign(dict.texts, payload.dict?.texts);
    };
    const free = await Promise.all(index.free.map(async (f) => [f, await getJson(`free/${f}`)]));
    add({packs: Object.fromEntries(free.filter(([f]) => f !== 'dict.json').map(([f, d]) => [f.replace(/\.json$/, ''), d])),
         dict: free.find(([f]) => f === 'dict.json')?.[1]});
    const unlocked = [];
    if (canCrypto()) {
      for (const [g, hexKey] of Object.entries(storedKeys())) {
        if (!index.groups[g]) continue;
        try {
          add(await decryptGroup(g, unhex(hexKey)));
          unlocked.push(g);
        } catch (e) {
          console.warn(`${MOD} | chiave per ${g} non valida`, e);
        }
      }
    } else {
      console.warn(`${MOD} | crypto.subtle non disponibile (serve HTTPS): solo la parte libera.`);
    }
    return {packs, dict, unlocked};
  })());
}

// Scrive i file decifrati (parte libera + gruppi sbloccati) in modules/<id>/compendium/, la cartella che Babele
// legge con register(). Solo il GM; eseguito dopo lo sblocco e di nuovo se cambiano versione del modulo o chiavi.
const FP = () => foundry.applications.apps.FilePicker.implementation;
const signature = () => JSON.stringify([game.modules.get(MOD).version, Object.keys(storedKeys()).sort()]);

export async function materialize() {
  const {packs} = await loadData();
  const dir = `modules/${MOD}/compendium`;
  try { await FP().createDirectory('data', dir); } catch { /* esiste gia' */ }
  for (const [pack, data] of Object.entries(packs)) {
    const file = new File([JSON.stringify(data)], `${pack}.json`, {type: 'application/json'});
    await FP().upload('data', dir, file, {}, {notify: false});
  }
  await game.settings.set(MOD, 'materialized', signature());
  return Object.keys(packs).length;
}

export const needsMaterialize = () => game.settings.get(MOD, 'materialized') !== signature();

export const getDict = async () => (await loadData()).dict;

// --- Lettura del PDF nel browser (pdf.js incluso nel modulo, legacy build 4.0.269) ---
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
let pdfjsPromise;
async function pdfjs() {
  return (pdfjsPromise ??= (async () => {
    const lib = await import(route('lib/pdfjs/pdf.min.mjs'));
    lib.GlobalWorkerOptions.workerSrc = route('lib/pdfjs/pdf.worker.min.mjs');
    return lib;
  })());
}

export async function fingerprintText(file) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true, verbosity: 0}).promise;
  const n = doc.numPages;
  const pages = new Set();
  for (let k = 1; k <= 12; k++) pages.add(Math.max(1, Math.round((n * k) / 13)));
  let text = '';
  for (const p of pages) text += norm((await (await doc.getPage(p)).getTextContent()).items.map((i) => i.str).join(' '));
  await doc.destroy();
  return text;
}

// Prova ogni gruppo con l'impronta del PDF: l'etichetta GCM dice se la chiave e' giusta.
export async function unlockWithFiles(files) {
  if (!canCrypto()) throw new Error(game.i18n.localize('PFUIT.Unlock.NoCrypto'));
  const index = await getIndex();
  const keys = {...storedKeys()};
  const report = [];
  for (const file of files) {
    let matched = null;
    const text = await fingerprintText(file);
    for (const g of Object.keys(index.groups)) {
      const key = await keyForText(g, text);
      try {
        await decryptGroup(g, key);
        keys[g] = hex(key);
        matched = g;
        break;
      } catch { /* non e' questo gruppo */ }
    }
    report.push({name: file.name, group: matched});
  }
  await game.settings.set(MOD, 'keys', keys);
  dataPromise = undefined; // i dati in memoria erano senza le chiavi nuove: vanno riletti prima di scrivere i file
  return report;
}
