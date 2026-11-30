// YouTube adapter: home feed, search results, subscriptions, sidebar, Shorts shelves.
(function () {
  const OUTER = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-reel-item-renderer'
  ];
  // Newer YouTube layouts; only counted when not inside one of the OUTER cards.
  const INNER = ['yt-lockup-view-model', 'ytm-shorts-lockup-view-model', 'ytm-shorts-lockup-view-model-v2'];
  const ALL = OUTER.concat(INNER).join(',');
  const OUTER_SEL = OUTER.join(',');

  function clean(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function first(el, selectors) {
    for (const sel of selectors) {
      const n = el.querySelector(sel);
      if (!n) continue;
      const t = clean(n.getAttribute('title') || n.textContent);
      if (t) return t;
    }
    return '';
  }

  window.GoodScroll.register({
    name: 'youtube',
    matches: (loc) => /(^|\.)youtube\.com$/.test(loc.hostname),

    findItems(root) {
      return Array.from(root.querySelectorAll(ALL)).filter((el) => {
        if (OUTER.includes(el.localName)) return true;
        return !(el.parentElement && el.parentElement.closest(OUTER_SEL));
      });
    },

    getText(el) {
      const title = first(el, [
        '#video-title',
        'a#video-title-link',
        '.yt-lockup-metadata-view-model__title',
        'h3 a',
        'h3'
      ]);
      if (!title) return '';
      const channel = first(el, [
        'ytd-channel-name #text',
        '#channel-name #text',
        '.yt-content-metadata-view-model__metadata-text'
      ]);
      return channel ? `${title} — ${channel}` : title;
    }
  });
})();
