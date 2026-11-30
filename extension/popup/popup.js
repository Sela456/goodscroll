const $ = (id) => document.getElementById(id);
let settings = null;
let currentSite = null;
const SITE_NAMES = { youtube: 'YouTube', x: 'X', reddit: 'Reddit' };
const ALL_SITES = Object.keys(SITE_NAMES);

function siteFromUrl(url) {
  try {
    const h = new URL(url).hostname;
    if (/(^|\.)youtube\.com$/.test(h)) return 'youtube';
    if (/(^|\.)(x|twitter)\.com$/.test(h)) return 'x';
    if (/(^|\.)reddit\.com$/.test(h)) return 'reddit';
  } catch (e) { /* not a web page */ }
  return null;
}

async function load() {
  const { settings: s, modelStatus } = await chrome.storage.local.get(['settings', 'modelStatus']);
  settings = s || {
    enabled: true, plan: 'free', judge: 'embedding', mode: 'blur', sensitivity: 3,
    filters: [], examples: { block: [], allow: [] }
  };
  settings.pausedSites = settings.pausedSites || [];
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentSite = tab && tab.url ? siteFromUrl(tab.url) : null;
  } catch (e) { currentSite = null; }
  render();
  renderStatus(modelStatus);
  chrome.runtime.sendMessage({ type: 'warmup' }).catch(() => {});
}

function save() {
  return chrome.storage.local.set({ settings });
}

function render() {
  $('enabled').checked = !!settings.enabled;
  const row = $('siteRow');
  row.hidden = !currentSite;
  if (currentSite) {
    const paused = (settings.pausedSites || []).includes(currentSite);
    $('siteName').textContent = SITE_NAMES[currentSite];
    row.querySelector('span').firstChild.textContent = paused ? 'Paused on ' : 'Filtering on ';
    $('pauseSite').setAttribute('aria-pressed', String(paused));
    $('pauseSite').textContent = paused ? 'Resume' : 'Pause here';
  }
  $('sensitivity').value = settings.sensitivity || 3;
  document.querySelectorAll('input[name="mode"]').forEach((r) => { r.checked = r.value === settings.mode; });

  const list = $('filters');
  list.textContent = '';
  if (!settings.filters.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No filters yet. Add one below.';
    list.appendChild(li);
  }
  for (const f of settings.filters) {
    const li = document.createElement('li');
    if (!f.on) li.className = 'off';
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = f.on;
    cb.addEventListener('change', () => { f.on = cb.checked; save(); render(); });
    const span = document.createElement('span');
    span.textContent = f.text;
    label.append(cb, span);
    const top = document.createElement('div');
    top.className = 'top';
    const chips = document.createElement('div');
    chips.className = 'sites';
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', `Sites for ${f.text}`);
    for (const site of ALL_SITES) {
      const on = !f.sites || f.sites.includes(site);
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = SITE_NAMES[site];
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? `Applies on ${SITE_NAMES[site]}. Click to switch off there.` : `Off on ${SITE_NAMES[site]}. Click to switch on.`;
      b.addEventListener('click', () => {
        let list = f.sites ? [...f.sites] : [...ALL_SITES];
        list = on ? list.filter((x) => x !== site) : [...list, site];
        if (!list.length) return; // keep at least one site
        f.sites = list.length === ALL_SITES.length ? null : ALL_SITES.filter((x) => list.includes(x));
        save(); render();
      });
      chips.appendChild(b);
    }
    const del = document.createElement('button');
    del.className = 'del';
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', `Remove filter: ${f.text}`);
    del.addEventListener('click', () => {
      settings.filters = settings.filters.filter((x) => x !== f);
      save(); render();
    });
    top.append(label, del);
    li.append(top, chips);
    list.appendChild(li);
  }

  const ex = settings.examples || { block: [], allow: [] };
  const parts = [];
  if (ex.block.length) parts.push(`${ex.block.length} hidden`);
  if (ex.allow.length) parts.push(`${ex.allow.length} allowed`);
  $('learned').textContent = 'Learned from you: ' + (parts.join(', ') || 'nothing yet');
  $('resetExamples').hidden = !parts.length;
}

function renderStatus(st) {
  const el = $('status');
  const box = $('statusBox');
  const detail = $('statusDetail');
  box.classList.toggle('warn', !!st && st.state === 'error');
  detail.hidden = !(st && st.state === 'error' && st.message);
  detail.textContent = detail.hidden ? '' : 'Details: ' + String(st.message).slice(0, 220);
  $('retry').hidden = !(st && st.state === 'error');
  if (!st || st.state === 'idle') {
    el.textContent = 'Getting the AI ready…';
  } else if (st.state === 'loading') {
    el.textContent = `Setting up the AI (first time only)… ${st.progress || 0}%`;
  } else if (st.state === 'ready') {
    el.textContent = 'AI ready · checking posts on your computer';
  } else {
    el.textContent = 'AI could not load. Using exact-phrase matching for now.';
  }
}

$('retry').addEventListener('click', () => {
  renderStatus({ state: 'loading', progress: 0 });
  chrome.runtime.sendMessage({ type: 'warmup' }).catch(() => {});
});

$('pauseSite').addEventListener('click', () => {
  if (!currentSite) return;
  const set = new Set(settings.pausedSites || []);
  if (set.has(currentSite)) set.delete(currentSite); else set.add(currentSite);
  settings.pausedSites = [...set];
  save(); render();
});
$('enabled').addEventListener('change', (e) => { settings.enabled = e.target.checked; save(); });
$('sensitivity').addEventListener('change', (e) => { settings.sensitivity = Number(e.target.value); save(); });
document.querySelectorAll('input[name="mode"]').forEach((r) =>
  r.addEventListener('change', () => { settings.mode = r.value; save(); })
);
$('add').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('newFilter').value.trim();
  if (!text) return;
  settings.filters.push({ id: 'f' + Date.now(), text, on: true, sites: null });
  $('newFilter').value = '';
  save(); render();
});
$('resetExamples').addEventListener('click', () => {
  settings.examples = { block: [], allow: [] };
  save(); render();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.modelStatus) renderStatus(changes.modelStatus.newValue);
  if (changes.settings && changes.settings.newValue) {
    settings = changes.settings.newValue;
    render();
  }
});

$('feedback').addEventListener('click', () => {
  const v = chrome.runtime.getManifest().version;
  const subject = encodeURIComponent(`GoodScroll feedback (v${v})`);
  const body = encodeURIComponent('What happened, and on which site?\n\n');
  chrome.tabs.create({ url: `mailto:hello.goodscroll@gmail.com?subject=${subject}&body=${body}` });
});

load();
