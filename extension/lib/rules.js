// Shared, dependency-free helpers used by the background worker and the AI page.
// Classic script: exposes globalThis.GSRules.
(function () {
  const LEAD = /^(please\s+)?(no|nothing about|nothing on|nothing related to|hide|block|filter out|avoid|without|don'?t show( me)?|stop showing( me)?|never show( me)?)\s+/i;
  const FILLER = /^(any|all|the)\s+|\s+(videos?|posts?|content|stuff)\s*$/i;
  const ABOUT = /^(videos?|posts?|content|stuff)\s+(about|on|of|with)\s+/i;

  // "No crypto hype videos" -> "crypto hype"
  function corePhrase(text) {
    let t = String(text || '').trim().replace(/[.!]+$/, '');
    t = t.replace(LEAD, '');
    t = t.replace(ABOUT, '');
    t = t.replace(FILLER, '').replace(FILLER, '');
    return t.trim().toLowerCase();
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Fast exact check: the whole core phrase appears as words in the post.
  function keywordMatch(itemText, filters) {
    const text = String(itemText || '').toLowerCase();
    for (const f of filters) {
      const p = corePhrase(f.text);
      if (!p) continue;
      const re = new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRe(p) + '($|[^\\p{L}\\p{N}])', 'u');
      if (re.test(text)) return f;
    }
    return null;
  }

  // Exact repeat of a post the user hid ("block") or allowed ("allow") before.
  function exampleMatch(itemText, examples) {
    if (!examples) return null;
    if ((examples.allow || []).includes(itemText)) return 'allow';
    if ((examples.block || []).includes(itemText)) return 'block';
    return null;
  }

  // Sensitivity 1 (gentle) .. 5 (strict) -> cosine-similarity threshold.
  const THRESHOLDS = [0.52, 0.46, 0.40, 0.35, 0.30];
  function threshold(sensitivity) {
    const i = Math.min(5, Math.max(1, Math.round(sensitivity || 3))) - 1;
    return THRESHOLDS[i];
  }

  const SITES = ['youtube', 'x', 'reddit'];

  // A filter applies to a site unless its "sites" list leaves that site out.
  function appliesTo(filter, site) {
    return !filter.sites || !site || filter.sites.includes(site);
  }

  function activeFilters(settings, site) {
    if (!settings.enabled) return [];
    if (site && (settings.pausedSites || []).includes(site)) return [];
    return (settings.filters || []).filter((f) => f.on && String(f.text).trim() && appliesTo(f, site));
  }

  const DEFAULT_SETTINGS = {
    enabled: true,
    plan: 'free',          // 'free' | later: 'smart' (option 2), 'cloud' (option 3)
    judge: 'embedding',    // which judge to use; free tier = on-device embedding model
    mode: 'blur',          // 'blur' shows a covered card, 'hide' removes it
    sensitivity: 3,
    pausedSites: [],
    filters: [
      { id: 'f1', text: 'rage-bait politics', on: false },
      { id: 'f2', text: 'crypto hype', on: false }
    ],
    examples: { block: [], allow: [] } // learned from the two feedback buttons
  };

  globalThis.GSRules = { corePhrase, keywordMatch, exampleMatch, threshold, appliesTo, activeFilters, SITES, DEFAULT_SETTINGS };
})();
