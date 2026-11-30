// GoodScroll background worker: stores settings, routes posts to the judge.
importScripts('lib/rules.js');

const OFFSCREEN_URL = 'offscreen/offscreen.html';
const MAX_EXAMPLES = 200;

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...GSRules.DEFAULT_SETTINGS, ...(settings || {}) };
}

async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings) await chrome.storage.local.set({ settings: GSRules.DEFAULT_SETTINGS });
  await chrome.storage.local.set({ modelStatus: { state: 'idle' } });
  warmUp();
});
chrome.runtime.onStartup.addListener(warmUp);

let creating = null;
async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
  });
  if (contexts.length) return;
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['WORKERS'],
      justification: 'Runs the on-device AI model that checks posts against your filters.'
    }).finally(() => { creating = null; });
  }
  await creating;
}

async function warmUp() {
  try {
    await ensureOffscreen();
    chrome.runtime.sendMessage({ target: 'offscreen', type: 'warmup' }).catch(() => {});
  } catch (e) { /* ignore */ }
}

// Keyword-only fallback if the AI page cannot be reached.
function keywordJudge(items, filters, examples) {
  return items.map((it) => {
    const ex = GSRules.exampleMatch(it.text, examples);
    if (ex) return { id: it.id, hide: ex === 'block', filter: ex === 'block' ? 'your choice' : null, how: 'example' };
    const f = GSRules.keywordMatch(it.text, filters);
    return { id: it.id, hide: !!f, filter: f ? f.text : null, how: 'keyword' };
  });
}

async function judge(items, site) {
  const s = await getSettings();
  const filters = GSRules.activeFilters(s, site);
  if (!filters.length) {
    return items.map((it) => ({ id: it.id, hide: false }));
  }
  try {
    await ensureOffscreen();
    const res = await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'judge',
      judge: s.judge,
      items,
      filters,
      examples: s.examples,
      threshold: GSRules.threshold(s.sensitivity)
    });
    if (res && Array.isArray(res.decisions)) return res.decisions;
  } catch (e) { /* fall through */ }
  return keywordJudge(items, filters, s.examples);
}

async function addExample(kind, text) {
  const s = await getSettings();
  const ex = { block: [...s.examples.block], allow: [...s.examples.allow] };
  const other = kind === 'block' ? 'allow' : 'block';
  ex[other] = ex[other].filter((t) => t !== text);
  if (!ex[kind].includes(text)) ex[kind].push(text);
  ex[kind] = ex[kind].slice(-MAX_EXAMPLES);
  await saveSettings({ examples: ex });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target === 'offscreen') return false;

  if (msg.type === 'status') { // from the AI page
    chrome.storage.local.set({ modelStatus: msg.status });
    return false;
  }
  if (msg.type === 'judge') {
    judge(msg.items || [], msg.site).then((decisions) => sendResponse({ decisions }));
    return true;
  }
  if (msg.type === 'feedback') {
    addExample(msg.kind, msg.text).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'warmup') {
    warmUp();
    return false;
  }
  return false;
});
