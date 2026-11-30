// Site adapters register here. Each adapter tells GoodScroll where posts are
// on a site and how to read them. Adding Reddit = adding one adapter file.
window.GoodScroll = window.GoodScroll || {
  adapters: [],
  register(adapter) { this.adapters.push(adapter); }
};
