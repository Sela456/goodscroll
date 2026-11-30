<p align="center">
  <img src="docs/logo.png" width="96" height="96" alt="GoodScroll logo">
</p>

<h1 align="center">GoodScroll</h1>

<p align="center">
  <strong>Your feed, minus the stuff you never want to see.</strong><br>
  Plain-English filters for YouTube, X and Reddit. The AI runs privately in your browser.
</p>

<p align="center">
  <a href="https://github.com/sela456/goodscroll/releases/latest"><strong>⬇ Download the latest version</strong></a>
  &nbsp;·&nbsp;
  <a href="https://goodscroll-b32ea.web.app">Website</a>
  &nbsp;·&nbsp;
  <a href="https://goodscroll-b32ea.web.app/privacy">Privacy</a>
</p>

---

## What it does

Type what you never want to see, in plain words, such as **"crypto hype"**, **"rage-bait politics"** or **"GTA 6 spoilers"**. GoodScroll checks every post in your feed and covers the ones that match **before you see them**.

- **Understands meaning, not just words.** One filter like "crypto hype" also catches "altcoin season is here, load up now". Built-in mute lists miss that.
- **Works on YouTube, X (Twitter) and Reddit** (including old.reddit.com), on desktop.
- **Per-site filters.** Keep a filter on for YouTube but off for X, for example.
- **Learns from you.** Click **Hide** on anything that slipped through, or **Shouldn't be hidden** on a mistake.
- **Private by design.** A small AI model runs inside your browser. Your feed, filters and history never leave your computer.
- **You're in control.** Choose how strict it is, whether hidden posts stay covered or disappear, and pause it on any site.

## Install (about 2 minutes)

GoodScroll isn't in the browser stores yet, so you install it in developer mode. It works in **Chrome, Edge, Brave, Opera, Vivaldi** and other Chromium browsers on Windows, Mac and Linux.

1. **Download** `goodscroll-vX.Y.Z.zip` from the [latest release](https://github.com/sela456/goodscroll/releases/latest). Get the zip listed under **Assets**, not "Source code".
2. **Unzip it.** You get a folder called `goodscroll`. Keep it somewhere permanent, like your Documents folder: the browser loads GoodScroll from it.
3. **Open your extensions page:**
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
4. **Turn on Developer mode.** It's a switch at the top right in Chrome, and in the left sidebar in Edge.
5. Click **Load unpacked** and choose the `goodscroll` folder (the one that has `manifest.json` directly inside it).
6. **Pin it.** Click the puzzle-piece icon in the toolbar, then the pin next to GoodScroll.

The first time it runs, GoodScroll downloads its AI model (about 25 MB). The popup shows **"Setting up the AI…"**, then **"AI ready"**. After that it works offline.

> Your browser may show a banner about developer-mode extensions when it starts. That's normal for extensions installed this way; you can dismiss it.

## How to use it

1. **Click the GoodScroll icon** to open the popup.
2. **Add a filter** under *Never show me…*, for example `celebrity drama` or `no prank videos`, and click **Add**.
3. **Open YouTube, X or Reddit.** Matching posts are covered with **Hidden by GoodScroll** and the reason, like *Matches "crypto hype"*.
4. On a covered post:
   - **Show anyway** reveals it until you reload the page.
   - **Shouldn't be hidden** reveals it and teaches GoodScroll that posts like it are fine.
5. **Hover over any visible post** and click **Hide** if something slipped through. GoodScroll hides it and learns from it.

### Settings in the popup

| Setting | What it does |
|---|---|
| **On/off switch** (top right) | Turns GoodScroll on or off everywhere. |
| **Site buttons under each filter** (YouTube · X · Reddit) | Tap a site to switch that filter off there. A dashed outline means off. |
| **Pause here** | Appears when you open the popup on YouTube, X or Reddit. Pauses filtering on just that site. |
| **How strict?** | Gentle hides only close matches. Strict hides anything related. If too much is hidden, slide towards Gentle; if too much slips through, slide towards Strict. |
| **Hidden posts should…** | *Stay, covered* keeps a placeholder you can reveal. *Disappear* removes them from the feed. |
| **Learned from you** | How many posts you've taught it to hide or allow. **Reset** clears them. |
| **Send feedback** | Opens an email to us with the version number filled in. |

### Tips for good filters

- **Describe the topic the way people talk about it:** `crypto hype`, `GTA 6 gameplay`, `celebrity breakups`.
- **Use normal spellings.** "GTA 6" works better than "gtavi".
- **One topic per filter.** Two short filters work better than one long one.
- Starting a filter with "no", like `no crypto hype`, is fine. GoodScroll ignores the "no".

## Update to a new version

1. Download the new zip from [Releases](https://github.com/sela456/goodscroll/releases/latest) and unzip it.
2. **Replace the contents of your existing `goodscroll` folder** with the new files. Use the same folder, so your filters and the downloaded AI model are kept.
3. On your extensions page, click the **reload** arrow on the GoodScroll card, then reload any open YouTube, X or Reddit tabs.

## Troubleshooting

| Problem | Fix |
|---|---|
| Popup says **"AI could not load"** | Check your internet connection for the one-time model download, then click **Try again** in the popup. The details line shows the exact error; include it if you report the problem. |
| Nothing is hidden | Make sure at least one filter is ticked, the site isn't paused, and you reloaded the page after installing. |
| Too much is hidden | Slide **How strict?** towards Gentle, or click **Shouldn't be hidden** on mistakes. |
| "Manifest file is missing" when loading | You chose the wrong folder. Pick the folder that has `manifest.json` directly inside it. |
| Something looks broken on a site | Sites change their layout often. Use **Send feedback** or [open an issue](https://github.com/sela456/goodscroll/issues) with the site and a screenshot. |

To see technical errors: on your extensions page, the GoodScroll card shows an **Errors** button if anything failed.

## Privacy

- Post titles, post text, and channel or subreddit names are checked **on your computer** and never sent anywhere.
- Your filters, settings and learned examples are stored in your browser and deleted if you remove the extension.
- The only network request is the one-time AI model download from huggingface.co.
- No accounts, no analytics, no ads, no tracking.

Full policy: [goodscroll-b32ea.web.app/privacy](https://goodscroll-b32ea.web.app/privacy)

## How it works

GoodScroll uses a small open-source AI model (`all-MiniLM-L6-v2`) that turns text into a "meaning fingerprint". When a post loads, GoodScroll holds it back for a moment, compares its fingerprint with your filters, and covers it if they're close enough in meaning. The strictness slider sets how close is close enough. Known posts are remembered, so feeds that constantly rebuild themselves (like X) don't flicker.

```
extension/
  manifest.json            extension settings and permissions
  background.js            settings, feedback, routes posts to the AI
  lib/rules.js             filter phrasing, keyword match, strictness, defaults
  offscreen/judge.js       the AI judge (runs the model in a hidden page)
  content/core.js          site-adapter registry
  content/adapters/        one file per site: youtube.js, x.js, reddit.js
  content/main.js          holds posts back, applies decisions, covers or shows them
  content/goodscroll.css   cover and button styles
  popup/                   the settings popup
  icons/                   toolbar and store icons
scripts/build.mjs          copies the AI runtime into extension/lib and makes the release zip
```

## Building from source

You only need this if you want to run the code from this repository instead of a release download.

```bash
git clone https://github.com/sela456/goodscroll.git
cd goodscroll
npm install
npm run build        # copies the AI runtime into extension/lib
```

Then **Load unpacked** the `extension` folder. `npm run package` also writes a release zip to `dist/` (needs the `zip` command).

## Roadmap

- [x] YouTube, X and Reddit
- [x] Per-site filters and pausing
- [ ] Browser store listings (Edge Add-ons first)
- [ ] Firefox, including Firefox for Android
- [ ] Smarter optional mode for tricky posts like sarcasm and tone
- [ ] More sites (vote on the [website](https://goodscroll-b32ea.web.app))

## Feedback and contact

- **Bugs and ideas:** [open an issue](https://github.com/sela456/goodscroll/issues)
- **Email:** hello.goodscroll@gmail.com

## License

GoodScroll is **source-available**, not open source. You may view the code and install GoodScroll for your own personal use. You may not copy, redistribute, republish or upload it to any store without written permission. See [LICENSE](LICENSE) for the full terms.

Release downloads include third-party components under their own licences: [Transformers.js](https://github.com/huggingface/transformers.js) (Apache-2.0) and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT). The AI model [`Xenova/all-MiniLM-L6-v2`](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (Apache-2.0) is downloaded on first run.
