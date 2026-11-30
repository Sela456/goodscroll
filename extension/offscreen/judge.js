// GoodScroll judges. Every judge has the same shape:
//   decide(items, filters, examples, threshold) -> [{ id, hide, filter, score, how }]
// The free tier uses the on-device embedding judge. A local language model
// (option 2) and a cloud judge (option 3) can be added to JUDGES later.
import { pipeline, env } from '../lib/transformers.min.js';

const MODEL = 'Xenova/all-MiniLM-L6-v2';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('lib/');
env.backends.onnx.wasm.numThreads = 1;

function report(status) {
  chrome.runtime.sendMessage({ type: 'status', status }).catch(() => {});
}

// ---------- embedding judge (free tier) ----------
let extractorPromise = null;
let modelFailed = false;

function loadModel() {
  if (extractorPromise) return extractorPromise;
  report({ state: 'loading', progress: 0 });
  const files = {};
  extractorPromise = pipeline('feature-extraction', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status === 'progress' && p.total) {
        files[p.file] = { loaded: p.loaded, total: p.total };
        const all = Object.values(files);
        const loaded = all.reduce((a, f) => a + f.loaded, 0);
        const total = all.reduce((a, f) => a + f.total, 0);
        report({ state: 'loading', progress: Math.round((loaded / total) * 100) });
      }
    }
  }).then((ex) => {
    report({ state: 'ready' });
    return ex;
  }).catch((err) => {
    modelFailed = true;
    extractorPromise = null;
    report({ state: 'error', message: String(err && err.message || err) });
    throw err;
  });
  return extractorPromise;
}

const cache = new Map(); // text -> Float32Array (unit length)
const MAX_CACHE = 5000;

async function embed(texts) {
  const missing = [...new Set(texts.filter((t) => !cache.has(t)))];
  if (missing.length) {
    const extractor = await loadModel();
    const out = await extractor(missing, { pooling: 'mean', normalize: true });
    const dim = out.dims[out.dims.length - 1];
    missing.forEach((t, i) => {
      cache.set(t, out.data.slice(i * dim, (i + 1) * dim));
    });
    if (cache.size > MAX_CACHE) {
      for (const k of [...cache.keys()].slice(0, cache.size - MAX_CACHE)) cache.delete(k);
    }
  }
  return texts.map((t) => cache.get(t));
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

async function embeddingJudge(items, filters, examples, threshold) {
  // Each filter is compared in two phrasings; learned examples act as extra filters.
  const targets = [];
  for (const f of filters) {
    const p = GSRules.corePhrase(f.text);
    if (!p) continue;
    targets.push({ text: p, filter: f.text });
    targets.push({ text: 'a post about ' + p, filter: f.text });
  }
  const blockEx = (examples && examples.block) || [];
  const allowEx = (examples && examples.allow) || [];
  for (const t of blockEx) targets.push({ text: t, filter: 'something you hid before', example: true });

  const itemVecs = await embed(items.map((i) => i.text));
  const targetVecs = await embed(targets.map((t) => t.text));
  const allowVecs = allowEx.length ? await embed(allowEx) : [];

  return items.map((it, i) => {
    const ex = GSRules.exampleMatch(it.text, examples);
    if (ex) return { id: it.id, hide: ex === 'block', filter: ex === 'block' ? 'your choice' : null, score: 1, how: 'example' };
    const kw = GSRules.keywordMatch(it.text, filters);
    if (kw) return { id: it.id, hide: true, filter: kw.text, score: 1, how: 'keyword' };

    let best = -1, bestFilter = null;
    targetVecs.forEach((v, j) => {
      // Learned examples are whole post titles, so they need a closer match.
      const s = dot(itemVecs[i], v) - (targets[j].example ? 0.25 : 0);
      if (s > best) { best = s; bestFilter = targets[j].filter; }
    });
    let allowBest = -1;
    for (const v of allowVecs) allowBest = Math.max(allowBest, dot(itemVecs[i], v) - 0.25);

    const hide = best >= threshold && best > allowBest;
    return { id: it.id, hide, filter: hide ? bestFilter : null, score: +best.toFixed(3), how: 'ai' };
  });
}

function keywordOnly(items, filters, examples) {
  return items.map((it) => {
    const ex = GSRules.exampleMatch(it.text, examples);
    if (ex) return { id: it.id, hide: ex === 'block', filter: ex === 'block' ? 'your choice' : null, how: 'example' };
    const f = GSRules.keywordMatch(it.text, filters);
    return { id: it.id, hide: !!f, filter: f ? f.text : null, how: 'keyword' };
  });
}

const JUDGES = {
  embedding: embeddingJudge
  // smart: localLanguageModelJudge,  // option 2 (paid) — later
  // cloud: cloudJudge                // option 3 (paid) — later, via your Railway server
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen') return false;

  if (msg.type === 'warmup') {
    loadModel().catch(() => {});
    return false;
  }
  if (msg.type === 'judge') {
    const run = JUDGES[msg.judge] || embeddingJudge;
    (async () => {
      try {
        if (modelFailed && run === embeddingJudge) {
          modelFailed = false; // try again next time, keyword-only for now
          loadModel().catch(() => {});
          return keywordOnly(msg.items, msg.filters, msg.examples);
        }
        return await run(msg.items, msg.filters, msg.examples, msg.threshold);
      } catch (e) {
        return keywordOnly(msg.items, msg.filters, msg.examples);
      }
    })().then((decisions) => sendResponse({ decisions }));
    return true;
  }
  return false;
});

loadModel().catch(() => {});
