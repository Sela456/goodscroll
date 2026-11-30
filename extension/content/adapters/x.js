// X (Twitter) adapter: home timeline, lists, search, profiles, replies.
(function () {
  function clean(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  window.GoodScroll.register({
    name: 'x',
    matches: (loc) => /(^|\.)(x|twitter)\.com$/.test(loc.hostname),

    findItems(root) {
      return Array.from(root.querySelectorAll('article[data-testid="tweet"]'));
    },

    getText(el) {
      // Post text, plus any quoted post and link-card title.
      // textContent (not innerText) so reading a post never forces the page to re-layout.
      const parts = Array.from(el.querySelectorAll('[data-testid="tweetText"]')).map((n) => clean(n.textContent));
      const card = el.querySelector('[data-testid="card.wrapper"]');
      if (card) parts.push(clean(card.textContent).slice(0, 200));
      const body = parts.filter(Boolean).join(' · ');
      if (!body) return '';
      // Display name only (the first span), never the ticking timestamp.
      const nameEl = el.querySelector('[data-testid="User-Name"] span');
      const name = nameEl ? clean(nameEl.textContent) : '';
      return name ? `${body} — ${name}` : body;
    }
  });
})();
