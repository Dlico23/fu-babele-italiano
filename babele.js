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

// Returns the translated value, or undefined when nothing changes. Only exact English originals are replaced,
// so texts edited by users stay untouched.
function translateValue(v, key, parentKey, dict) {
  if (typeof v === 'string') {
    if (key === 'name') return NAME_PARENTS.has(parentKey) ? dict.names[v] : undefined;
    if (TEXT_KEYS.has(key) || (key === 'value' && parentKey === 'summary')) return dict.texts[v];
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
