// GoodScroll page logic: hold new posts back, ask the judge, show or cover them.
(function () {
  const GS = window.GoodScroll;
  const adapter = GS.adapters.find((a) => a.matches(location));
  if (!adapter) return;

  const html = document.documentElement;
  const site = adapter.name;
  const FAIL_OPEN_MS = 3000;   // never leave a post invisible longer than this
  const NO_TEXT_MS = 2500;     // cards that never get any text are shown
  const MAX_DECISIONS = 4000;
  const firstSeen = new WeakMap();
  const revealed = new Set();      // "Show anyway" for this session
  const decisions = new Map();     // post text -> { hide, filter }: rebuilt posts reuse the answer instantly
  const inFlight = new Map();      // post text -> elements waiting for that answer
  let queue = [];
  let settings = { enabled: true, mode: 'blur', filters: [] };
  let flushTimer = null;
  let scanTimer = null;
  let lastScan = 0;
  let scanCost = 0;

  function isActive() {
    if (!settings.enabled || (settings.pausedSites || []).includes(site)) return false;
    return (settings.filters || []).some((f) =>
      f.on && String(f.text).trim() && (!f.sites || f.sites.includes(site)));
  }

  function isDarkPage() {
    const bg = getComputedStyle(document.body || html).backgroundColor;
    const m = bg && bg.match(/\d+(\.\d+)?/g);
    if (!m || (m.length === 4 && Number(m[3]) === 0)) return html.hasAttribute('dark');
    const [r, g, b] = m.map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
  }

  function applyRootClasses() {
    html.classList.add('gs-site-' + site);
    html.classList.toggle('gs-dark', isDarkPage());
    html.classList.toggle('gs-active', isActive());
    html.classList.toggle('gs-mode-hide', settings.mode === 'hide');
    html.classList.toggle('gs-mode-blur', settings.mode !== 'hide');
  }

  function remember(text, decision) {
    decisions.delete(text);
    decisions.set(text, decision);
    if (decisions.size > MAX_DECISIONS) decisions.delete(decisions.keys().next().value);
  }

  function setState(el, state, filter) {
    if (el.dataset.gsState !== state) el.dataset.gsState = state;
    if (filter) { if (el.dataset.gsFilter !== filter) el.dataset.gsFilter = filter; }
    else if (el.dataset.gsFilter) delete el.dataset.gsFilter;
    syncOverlay(el);
  }

  function stop(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function button(label, cls, onClick, title) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gs-btn ' + (cls || '');
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', (e) => { stop(e); onClick(); });
    return b;
  }

  // Only covered posts get anything added inside them; visible posts are left untouched.
  function syncOverlay(el) {
    let overlay = el.querySelector(':scope > .gs-overlay');
    if (el.dataset.gsState !== 'blocked') {
      if (overlay) overlay.remove();
      return;
    }
    const why = el.dataset.gsFilter ? `Matches “${el.dataset.gsFilter}”` : '';
    if (overlay) {
      const w = overlay.querySelector('.gs-why');
      if (w.textContent !== why) w.textContent = why;
      return;
    }
    overlay = document.createElement('div');
    overlay.className = 'gs-overlay';
    overlay.addEventListener('click', (e) => e.stopPropagation()); // keep clicks off the site's card
    const title = document.createElement('div');
    title.className = 'gs-title';
    title.textContent = 'Hidden by GoodScroll';
    const w = document.createElement('div');
    w.className = 'gs-why';
    w.textContent = why;
    const row = document.createElement('div');
    row.className = 'gs-row';
    row.append(
      button('Show anyway', '', () => {
        revealed.add(el.dataset.gsText);
        setState(el, 'shown');
      }),
      button("Shouldn't be hidden", 'gs-ghost', () => {
        const text = el.dataset.gsText;
        chrome.runtime.sendMessage({ type: 'feedback', kind: 'allow', text });
        remember(text, { hide: false });
        revealed.add(text);
        setState(el, 'shown');
      }, 'GoodScroll will learn to show posts like this')
    );
    overlay.append(title, w, row);
    el.appendChild(overlay);
  }

  function decide(el, text) {
    if (revealed.has(text)) return setState(el, 'shown');
    const d = decisions.get(text);
    if (d) return setState(el, d.hide ? 'blocked' : 'shown', d.hide ? d.filter : null);
    setState(el, 'pending');
    if (inFlight.has(text)) { inFlight.get(text).add(el); return; }
    inFlight.set(text, new Set([el]));
    queue.push(text);
  }

  function scan() {
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    lastScan = performance.now();
    if (!isActive()) return;
    const now = Date.now();
    for (const el of adapter.findItems(document)) {
      if (!firstSeen.has(el)) firstSeen.set(el, now);
      const text = adapter.getText(el);
      if (!text) {
        if (!el.dataset.gsState && now - firstSeen.get(el) > NO_TEXT_MS) setState(el, 'shown');
        continue;
      }
      if (el.dataset.gsText === text && el.dataset.gsState) {
        if (el.dataset.gsState === 'blocked') syncOverlay(el); // the site may have dropped our cover
        continue;
      }
      el.dataset.gsText = text; // new post, or the site reused this card for another post
      decide(el, text);
    }
    if (queue.length && !flushTimer) flushTimer = setTimeout(flush, 10);
    scanCost = performance.now() - lastScan;
  }

  function scheduleScan(delay) {
    if (!scanTimer) scanTimer = setTimeout(scan, delay);
  }

  function settle(text, decision) {
    const els = inFlight.get(text);
    inFlight.delete(text);
    if (!els) return;
    for (const el of els) {
      if (!el.isConnected || el.dataset.gsText !== text) continue;
      if (revealed.has(text)) setState(el, 'shown');
      else setState(el, decision.hide ? 'blocked' : 'shown', decision.hide ? decision.filter : null);
    }
  }

  function flush() {
    flushTimer = null;
    const batch = queue.splice(0, 40);
    if (!batch.length) return;
    const items = batch.map((text, i) => ({ id: i, text }));

    const timer = setTimeout(() => {
      for (const text of batch) {
        if (inFlight.has(text)) settle(text, { hide: false }); // fail open: the site keeps working
      }
    }, FAIL_OPEN_MS);

    chrome.runtime.sendMessage({ type: 'judge', site, items }).then((res) => {
      clearTimeout(timer);
      for (const d of (res && res.decisions) || []) {
        const text = batch[d.id];
        if (text === undefined) continue;
        const decision = { hide: !!d.hide, filter: d.hide ? d.filter : null };
        remember(text, decision);
        settle(text, decision);
      }
    }).catch(() => {
      clearTimeout(timer);
      for (const text of batch) settle(text, { hide: false });
    });

    if (queue.length) flushTimer = setTimeout(flush, 10);
  }

  // ---------- one floating "Hide" button (nothing is added inside visible posts) ----------
  const flag = button('Hide', 'gs-float-flag', () => {
    const el = flagTarget;
    hideFlag();
    if (!el || !el.dataset.gsText) return;
    const text = el.dataset.gsText;
    chrome.runtime.sendMessage({ type: 'feedback', kind: 'block', text });
    revealed.delete(text);
    remember(text, { hide: true, filter: 'your choice' });
    setState(el, 'blocked', 'your choice');
  }, 'This slipped through: hide it and learn from it');
  let flagTarget = null;

  const FLAG_SPOT = {
    youtube: (r) => ({ top: r.top + 8, left: r.right - 64 }),
    x: (r) => ({ top: r.top + 10, left: r.right - 120 }),
    reddit: (r) => ({ top: r.bottom - 44, left: r.right - 70 })
  };

  function showFlag(el) {
    if (!document.body) return;
    if (!flag.isConnected) html.appendChild(flag);
    flagTarget = el;
    const r = el.getBoundingClientRect();
    const spot = (FLAG_SPOT[site] || FLAG_SPOT.youtube)(r);
    flag.style.top = Math.max(4, spot.top) + 'px';
    flag.style.left = Math.max(4, spot.left) + 'px';
    flag.classList.add('gs-show');
  }

  function hideFlag() {
    flagTarget = null;
    flag.classList.remove('gs-show');
  }

  document.addEventListener('mouseover', (e) => {
    if (!isActive() || e.target === flag) return;
    const el = e.target.closest && e.target.closest('[data-gs-state="shown"]');
    if (el) { if (el !== flagTarget) showFlag(el); }
    else hideFlag();
  }, true);
  window.addEventListener('scroll', hideFlag, { passive: true, capture: true });

  // ---------- settings ----------
  function resetAll() {
    for (const el of document.querySelectorAll('[data-gs-state]')) {
      delete el.dataset.gsText;
      delete el.dataset.gsState;
      delete el.dataset.gsFilter;
      el.querySelectorAll(':scope > .gs-overlay').forEach((n) => n.remove());
    }
    queue = [];
    decisions.clear();
    inFlight.clear();
    hideFlag();
    applyRootClasses();
    scan();
  }

  chrome.storage.local.get('settings').then(({ settings: s }) => {
    if (s) settings = s;
    applyRootClasses();
    scan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const prev = settings;
    settings = changes.settings.newValue || settings;
    const filtersChanged =
      JSON.stringify(prev.filters) !== JSON.stringify(settings.filters) ||
      prev.sensitivity !== settings.sensitivity ||
      prev.enabled !== settings.enabled ||
      JSON.stringify(prev.pausedSites || []) !== JSON.stringify(settings.pausedSites || []);
    if (filtersChanged) resetAll(); else applyRootClasses();
  });

  // Mutation callbacks run before the browser paints, so known posts are handled
  // in the same frame they appear and never blink. If scanning ever gets slow on a
  // very busy page, it is throttled so the page stays smooth.
  new MutationObserver(() => {
    if (!isActive()) return;
    if (scanCost < 4 || performance.now() - lastScan > 40) scan();
    else scheduleScan(40);
  }).observe(document, { childList: true, subtree: true, characterData: true });

  setInterval(() => { scheduleScan(0); html.classList.toggle('gs-dark', isDarkPage()); }, 1000);
})();
