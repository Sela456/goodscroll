// Reddit adapter: new Reddit (home, popular, subreddit feeds) and old.reddit.com.
(function () {
  function clean(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  window.GoodScroll.register({
    name: 'reddit',
    matches: (loc) => /(^|\.)reddit\.com$/.test(loc.hostname),

    findItems(root) {
      // New Reddit wraps each feed post in <article> around <shreddit-post>.
      // Old Reddit uses <div class="thing link">.
      return Array.from(root.querySelectorAll('article:has(shreddit-post), div.thing.link'));
    },

    getText(el) {
      let title = '', sub = '';
      const post = el.querySelector('shreddit-post');
      if (post) {
        title = clean(post.getAttribute('post-title') || el.getAttribute('aria-label'));
        sub = clean(post.getAttribute('subreddit-prefixed-name'));
      } else {
        const a = el.querySelector('a.title');
        title = clean(a && a.textContent);
        const s = el.getAttribute('data-subreddit');
        sub = s ? 'r/' + s : '';
      }
      if (!title) return '';
      return sub ? `${title} — ${sub}` : title;
    }
  });
})();
