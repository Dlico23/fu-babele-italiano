import {MOD, getDict, getIndex, loadData, unlockWithFiles, materialize, needsMaterialize} from './unlock.js';
// Same rule as extract_texts.py: string leaves under these keys (or summary.value) are prose.
const TEXT_KEYS = new Set(['description', 'content', 'message', 'dismiss', 'merge', 'effect', 'advanced', 'basic',
  'superior', 'trigger', 'text', 'domains', 'alwaysAvailableEffects']);
const NAME_PARENTS = new Set([null, 'prototypeToken', 'items', 'effects']);

// Deep-merge a sparse translation into a compendium value: arrays keyed by element _id, else by index.
function overlay(value, tr) {
  if (tr === undefined || tr === null) return value;
  if (typeof tr === 'string') return typeof value === 'string' ? tr : value;
  if (typeof tr !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((el, i) => {
      const key = el?._id != null && el._id in tr ? el._id : String(i);
      return key in tr ? overlay(el, tr[key]) : el;
    });
  }
  if (value && typeof value === 'object') {
    const out = {...value};
    for (const [k, t] of Object.entries(tr)) if (k in value) out[k] = overlay(value[k], t);
    return out;
  }
  return value;
}

Hooks.once('babele.init', (babele) => {
  babele.register({module: MOD, lang: 'it', dir: 'compendium'});
  babele.registerConverters({fuOverlay: (value, translation) => (translation ? overlay(value, translation) : undefined)});
  const system = {system: {path: 'system', converter: 'fuOverlay'}};
  babele.registerMapping({Actor: system, Item: system, ActiveEffect: system});
});

// Oggetti copiati da versioni precedenti del sistema hanno la descrizione inglese con differenze di formulazione
// rispetto al testo attuale. Si usa la traduzione del testo piu' simile solo se e' quasi identico
// (>= 80% di parole in comune, oppure >= 75% se contiene gli stessi numeri e dadi): altrimenti resta com'e'.
const FUZZY_SAME_NUMBERS = 0.75;
const FUZZY_MIN = 0.8;
const fuzzyIndex = new WeakMap();
const plain = (t) => t.replace(/@[A-Za-z]+\[[^\]]*\](\{[^}]*\})?/g, ' ').replace(/<[^>]*>/g, ' ');
const tokens = (t) => new Set(plain(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2));
const numbers = (t) => (plain(t).match(/\d*d\d+|\d+/gi) ?? []).map((x) => x.toLowerCase()).sort().join(',');
const similarity = (a, b) => {
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common / (a.size + b.size - common || 1);
};
function fuzzyText(v, dict) {
  if (v.length < 60) return undefined;
  let index = fuzzyIndex.get(dict);
  if (!index) {
    index = Object.keys(dict.texts).filter((k) => k.length >= 60).map((k) => ({k, t: tokens(k), n: numbers(k)}));
    fuzzyIndex.set(dict, index);
  }
  const t = tokens(v);
  if (t.size < 8) return undefined;
  const n = numbers(v);
  let best = null, bestScore = 0;
  for (const c of index) {
    const score = similarity(t, c.t);
    if (score < FUZZY_SAME_NUMBERS || (score < FUZZY_MIN && c.n !== n)) continue;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best ? dict.texts[best.k] : undefined;
}

// Ogni regola di projectfu ha un `fuid` stabile (es. "mirage"). Per gli oggetti con descrizione inglese che non
// coincide col testo attuale si usa la traduzione della voce del compendio con lo stesso fuid, ma solo se la
// descrizione e' ancora riconoscibile (>= 40% di parole in comune con l'originale inglese del compendio).
const FUID_MIN = 0.4;
async function buildFuidIndex(dict) {
  const map = new Map();
  for (const pack of game.packs) {
    if (pack.metadata.packageName !== 'projectfu' || pack.documentName !== 'Item') continue;
    for (const d of await pack.getDocuments()) {
      const fuid = d.system?.fuid, en = d.system?.description;
      const it = typeof en === 'string' ? (dict.texts[en] ?? fuzzyText(en, dict)) : undefined;
      if (fuid && it && !map.has(fuid)) map.set(fuid, {en, it, t: tokens(en)});
    }
  }
  dict.byFuid = map;
}
function fuidChange(doc, out, dict) {
  const entry = dict.byFuid?.get(doc.system?.fuid);
  const cur = doc.system?.description;
  if (!entry || typeof cur !== 'string' || out?.system?.description !== undefined) return;
  if (cur === entry.it || similarity(tokens(cur), entry.t) < FUID_MIN) return;
  // gia' in italiano? (parole italiane frequenti piu' numerose di quelle inglesi)
  const words = plain(cur).toLowerCase().match(/[a-zàèéìòù]+/g) ?? [];
  const en = words.filter((w) => ['the', 'you', 'your', 'and', 'that', 'with', 'when', 'each', 'after', 'before'].includes(w)).length;
  const it = words.filter((w) => ['il', 'di', 'che', 'per', 'una', 'del', 'della', 'con', 'quando', 'ogni', 'dopo', 'prima', 'puoi', 'sei'].includes(w)).length;
  if (en <= it) return;
  return entry.it;
}

// Returns the translated value, or undefined when nothing changes. Only exact English originals are replaced,
// so texts edited by users stay untouched.
function translateValue(v, key, parentKey, dict) {
  if (typeof v === 'string') {
    if (key === 'name') return NAME_PARENTS.has(parentKey) ? dict.names[v] : undefined;
    if (TEXT_KEYS.has(key) || (key === 'value' && parentKey === 'summary')) return dict.texts[v] ?? fuzzyText(v, dict);
    return undefined;
  }
  if (Array.isArray(v)) {
    let changed = false;
    const out = v.map((x) => {
      const t = translateValue(x, key, parentKey, dict);
      if (t === undefined) return x;
      changed = true;
      return x && typeof x === 'object' ? foundry.utils.mergeObject(foundry.utils.deepClone(x), t) : t;
    });
    return changed ? out : undefined;
  }
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === 'flags' || k === '_stats') continue;
      const t = translateValue(x, k, key, dict);
      if (t !== undefined) out[k] = t;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return undefined;
}

function ownChanges(doc, dict) {
  const data = doc.toObject();
  const embedded = new Set(Object.values(doc.constructor.metadata.embedded ?? {}));
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (embedded.has(k) || k === 'flags' || k === '_stats') continue;
    const t = translateValue(v, k, null, dict);
    if (t !== undefined) out[k] = t;
  }
  const byFuid = fuidChange(doc, out, dict);
  if (byFuid !== undefined) out.system = {...(out.system ?? {}), description: byFuid};
  return Object.keys(out).length ? out : null;
}

async function translateChildren(doc, dict, stats) {
  for (const type of Object.keys(doc.constructor.metadata.embedded ?? {})) {
    const children = [...(doc.getEmbeddedCollection(type) ?? [])];
    const updates = children.map((c) => {
      const u = ownChanges(c, dict);
      return u && {_id: c.id, ...u};
    }).filter(Boolean);
    if (updates.length) {
      await doc.updateEmbeddedDocuments(type, updates);
      stats.docs += updates.length;
    }
    for (const child of children) await translateChildren(child, dict, stats);
  }
}

let running = false;

async function translateWorld({confirm = true} = {}) {
  const t = (key, data) => game.i18n.format(`PFUIT.TranslateWorld.${key}`, data ?? {});
  if (!game.user.isGM) return ui.notifications.warn(t('GMOnly'));
  if (running) return ui.notifications.warn(t('Busy'));
  if (confirm) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: {title: t('Title')},
      content: `<p>${t('Confirm')}</p>`,
      rejectClose: false,
    });
    if (!ok) return;
  }
  running = true;
  try {
    ui.notifications.info(t('Start'));
    const dict = await getDict();
    await buildFuidIndex(dict);
    const stats = {docs: 0};
    for (const collection of [game.actors, game.items, game.journal, game.tables]) {
      for (const doc of collection) {
        const u = ownChanges(doc, dict);
        if (u) {
          await doc.update(u);
          stats.docs++;
        }
        await translateChildren(doc, dict, stats);
      }
    }
    ui.notifications.info(t('Done', {count: stats.docs}), {permanent: true});
    return stats;
  } catch (err) {
    console.error(`${MOD} |`, err);
    ui.notifications.error(t('Error', {error: err.message}), {permanent: true});
  } finally {
    running = false;
  }
}

class TranslateWorldMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    translateWorld();
    return this;
  }
}

async function openUnlock() {
  const t = (k, d) => game.i18n.format(`PFUIT.Unlock.${k}`, d ?? {});
  if (!game.user.isGM) return ui.notifications.warn(t('GMOnly'));
  const index = await getIndex();
  const {unlocked} = await loadData();
  const rows = Object.entries(index.groups).map(([g, info]) =>
    `<li>${unlocked.includes(g) ? '🔓' : '🔒'} ${info.manual}${info.entries ? ` <em>(${info.entries})</em>` : ''}</li>`).join('');
  const files = await foundry.applications.api.DialogV2.prompt({
    window: {title: t('Title')},
    content: `<p>${t('Intro')}</p><ul>${rows}</ul><p><input type="file" name="pdfs" accept="application/pdf" multiple></p>`,
    ok: {label: t('Go'), callback: (event, button) => [...button.form.elements.pdfs.files]},
    rejectClose: false,
  });
  if (!files?.length) return;
  try {
    ui.notifications.info(t('Reading'));
    const report = await unlockWithFiles(files);
    if (report.some((r) => r.group)) await materialize();
    const ok = report.filter((r) => r.group);
    const ko = report.filter((r) => !r.group).map((r) => r.name);
    const msg = `${t('Result', {ok: ok.length, total: report.length})}${ko.length ? ` ${t('Unrecognized', {names: ko.join(', ')})}` : ''}`;
    if (!ok.length) return ui.notifications.warn(msg);
    ui.notifications.info(msg);
    const reload = await foundry.applications.api.DialogV2.confirm({window: {title: t('Title')}, content: `<p>${t('Reload')}</p>`, rejectClose: false});
    if (reload) foundry.utils.debouncedReload();
  } catch (err) {
    console.error(`${MOD} |`, err);
    ui.notifications.error(t('Error', {error: err.message}), {permanent: true});
  }
}
class UnlockMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    openUnlock();
    return this;
  }
}

Hooks.once('init', () => {
  game.settings.registerMenu(MOD, 'translateWorld', {
    name: 'PFUIT.TranslateWorld.Name',
    label: 'PFUIT.TranslateWorld.Label',
    hint: 'PFUIT.TranslateWorld.Hint',
    icon: 'fas fa-language',
    type: TranslateWorldMenu,
    restricted: true,
  });
  game.settings.register(MOD, 'keys', {scope: 'world', config: false, type: Object, default: {}});
  game.settings.register(MOD, 'materialized', {scope: 'world', config: false, type: String, default: ''});
  game.settings.registerMenu(MOD, 'unlock', {
    name: 'PFUIT.Unlock.Name',
    label: 'PFUIT.Unlock.Label',
    hint: 'PFUIT.Unlock.Hint',
    icon: 'fas fa-key',
    type: UnlockMenu,
    restricted: true,
  });
  game.modules.get(MOD).api = {translateWorld, unlockWithFiles};
});

// Il GM rigenera i file se mancano o se sono cambiati versione o chiavi (nessun PDF necessario: le chiavi sono salvate).
Hooks.once('ready', async () => {
  if (!game.user.isGM || !needsMaterialize()) return;
  try {
    await materialize();
    const reload = await foundry.applications.api.DialogV2.confirm({
      window: {title: game.i18n.localize('PFUIT.Unlock.Title')},
      content: `<p>${game.i18n.localize('PFUIT.Unlock.Reload')}</p>`,
      rejectClose: false,
    });
    if (reload) foundry.utils.debouncedReload();
  } catch (err) {
    console.error(`${MOD} |`, err);
    ui.notifications.error(game.i18n.format('PFUIT.Unlock.Error', {error: err.message}));
  }
});
