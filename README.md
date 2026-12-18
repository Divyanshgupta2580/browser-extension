<!-- readme:hero -->
<div align="center">

<!-- art:start -->
<p align="center">
<a href="https://extratunnel.ai/?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/hero.svg"><img alt="ExtraTunnel browser extension: Ask the AI. Keep the details. Messages to ChatGPT, Claude and Gemini are sealed before they are sent. The reply comes back with the real values." src=".github/readme/light/hero.svg" width="100%"></picture></a>
</p>
<!-- art:end -->

**Use ChatGPT, Claude and Gemini at work without handing them your private details: the extension seals names, numbers and secrets through your own ExtraTunnel gateway before a message is sent, and puts the real values back in the reply.**

<!-- art:start -->
<p align="center">
<a href="#install"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/btn-install.svg"><img alt="Load it in Chrome" src=".github/readme/light/btn-install.svg" height="44"></picture></a>
<a href="https://extratunnel.ai/download?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/btn-apps.svg"><img alt="Get the apps" src=".github/readme/light/btn-apps.svg" height="44"></picture></a>
<a href="https://extratunnel.ai/contact-sales?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/btn-companies.svg"><img alt="For companies" src=".github/readme/light/btn-companies.svg" height="44"></picture></a>
</p>
<!-- art:end -->

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-0c0c0d.svg)](LICENSE)
[![CI](https://github.com/extratunnel/browser-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/extratunnel/browser-extension/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/extratunnel/browser-extension?include_prereleases&label=release&color=ff5a1f)](https://github.com/extratunnel/browser-extension/releases)
[![Manifest V3](https://img.shields.io/badge/Chromium-Manifest%20V3-0c0c0d.svg)](#install)

[Español](README.es.md) · [Download](https://extratunnel.ai/download?utm_source=github&utm_medium=readme&utm_campaign=browser-extension) · [Build from source](#build-from-source) · [How it works](#how-it-works) · [What leaves your device](#what-leaves-your-device) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

<img src="docs/images/seal-details.png" width="820" alt="A chat after sending a made-up payment reminder: the reply shows the real name, amount and email, and the panel lists each value and the placeholder the AI saw instead">

</div>

<!-- readme:h:what-it-does -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-what-it-does.svg"><img alt="What it does: Seal before you send. Real values in the reply." src=".github/readme/light/h-what-it-does.svg" width="100%"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/features.svg"><img alt="What it does: ChatGPT, Claude, Gemini: Messages are sealed before they are sent to the AI.; Real values back: Replies are shown with the real names, emails and numbers put back.; Company rollout: Managed policy for Chrome and Edge, so IT can deploy it." src=".github/readme/light/features.svg" width="100%"></picture>
<!-- art:end -->
<a id="what-it-does"></a><!-- art:heading ## What it does -->

| | |
| --- | --- |
| **On send** | Enter or the send button is held back. The text goes to your ExtraTunnel gateway, comes back sealed (each private detail swapped for a placeholder such as `⟦NAME_1⟧`), is put into the chat box and checked, and only then sent |
| **Replies** | Placeholders are swapped back for the real values in place, also while the reply streams, so a half-written placeholder isn't shown. Copying gives real values |
| **If anything fails** | Nothing is sent: gateway unreachable, wrong token, a refused check, a chat box that won't take the sealed text. A banner says so, and your text stays in the box |
| **Files and images** | Not sealed, so attaching is stopped while the switch is on |
| **Show what the AI sees** | One switch in the popup shows the placeholders instead of the real values |
| **Switch off** | The chat sites are covered by a block screen with one button, **Turn on** |
| **Other chat sites** | **Protect this site** in the popup adds a site; a general adapter covers its text box |
| **Company rollout** | IT can set the gateway address, the token and a locked switch through browser policy (`managed_schema.json`) |

<p align="center"><img src="docs/images/popup.png" width="300" alt="The popup: connected to the gateway on this computer, with the switch on"></p>

The screenshots come from the browser tests: a local copy of a chat site, a real gateway and made-up data.

It covers chatgpt.com, chat.openai.com, claude.ai and gemini.google.com in Chrome, Edge, Brave, Arc and other Chromium browsers (version 120 or later). The extension decides nothing about what is private: detection, the mapping from placeholders to real values and the signed receipts live in the gateway, on your computer or your company's server.

<!-- readme:h:install -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-install.svg"><img alt="Install: Load it in your browser." src=".github/readme/light/h-install.svg" width="100%"></picture>
<!-- art:end -->
<a id="install"></a><!-- art:heading ## Install -->

1. Install the ExtraTunnel app for [Mac or Windows](https://extratunnel.ai/download?utm_source=github&utm_medium=readme&utm_campaign=browser-extension), which includes the gateway and this extension. Or run the gateway from source ([extratunnel/desktop](https://github.com/extratunnel/desktop)).
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, choose **Load unpacked** and pick the extension folder: the app's menu item **Show browser add-on folder** shows it, or use a clone of this repository.
3. In the ExtraTunnel app, open **AI calls**, then **Browser extension**, then **Create token**. Paste the token into the extension's popup under **Gateway and token** and press **Save and check**.

A listing in the Chrome Web Store is on the roadmap.

<!-- readme:cta -->
<!-- art:start -->
<p>
<a href="https://extratunnel.ai/contact-sales?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/btn-talk.svg"><img alt="Talk to us" src=".github/readme/light/btn-talk.svg" height="44"></picture></a>
<a href="https://extratunnel.ai/get-demo?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/btn-backtest.svg"><img alt="Back-test your files" src=".github/readme/light/btn-backtest.svg" height="44"></picture></a>
</p>
<!-- art:end -->

<!-- readme:h:build-from-source -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-build-from-source.svg"><img alt="Build from source: Read it, build it, run it." src=".github/readme/light/h-build-from-source.svg" width="100%"></picture>
<!-- art:end -->
<a id="build-from-source"></a><!-- art:heading ## Build from source -->

There is no build step for development: the folder is the extension. You need **Node 22 or later** for the tests and the packaged builds.

```sh
git clone https://github.com/extratunnel/browser-extension.git
cd browser-extension
npm ci
npm test                 # unit tests, under a second
npm run build            # dist/chromium and dist/firefox, without tests and node_modules
```

The browser tests drive a real Chromium with the extension against local copies of the three sites and a real gateway. They need [extratunnel/desktop](https://github.com/extratunnel/desktop) cloned next to this repository and its Python environment set up:

```sh
git clone https://github.com/extratunnel/desktop.git ../desktop
(cd ../desktop/app && uv venv --python 3.12 .venv \
  && uv pip install --python .venv/bin/python -e '.[detector]' \
  && .venv/bin/python -m extratunnel.engine.detect.pull)   # name models, about 140 MB
npx playwright install chromium
npm run test:e2e         # about five minutes; ET_APP_DIR and ET_PYTHON point elsewhere
```

The full guide, including the manual test on the live sites: [docs/guide.md](docs/guide.md).

<!-- readme:h:how-it-works -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-how-it-works.svg"><img alt="How it works: The AI gets stand-ins. You get the real values." src=".github/readme/light/h-how-it-works.svg" width="100%"></picture>
<!-- art:end -->
<a id="how-it-works"></a><!-- art:heading ## How it works -->

```
   chat site (ChatGPT, Claude, Gemini)                 your ExtraTunnel gateway
 ┌──────────────────────────────────────┐             (this computer, or your company's)
 │ content script                       │
 │  catches send ──────► background ────┼── seal ──►  detect, swap, keep the mapping,
 │  puts sealed text in the box        │◄────────────  sign a receipt
 │  site sends the sealed text ─────────┼──────────►  (to the AI provider, as usual)
 │  reply streams in                    │
 │  restore swaps values back ◄─ background ◄─ unseal ─
 └──────────────────────────────────────┘
```

- `content/main.js` catches every send; `content/adapters/` holds one small file per site with its selectors; `content/editor.js` reads and replaces the chat box; `content/restore.js` puts real values back; `content/ui.js` draws the status bar, banners and block screen in a shadow root.
- `background.js` is the only code that uses the network. It holds the token and talks to the gateway (`/api/x/seal`, `/api/x/unseal`, `/api/x/status`).
- `page/hook.js` runs in the page's own world for the two jobs that need it: the site's Copy button, and file pickers opened from code.

More in [docs/architecture.md](docs/architecture.md).

<!-- readme:h:what-leaves-your-device -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-what-leaves-your-device.svg"><img alt="What leaves your device: Short, specific, and written down." src=".github/readme/light/h-what-leaves-your-device.svg" width="100%"></picture>
<!-- art:end -->
<a id="what-leaves-your-device"></a><!-- art:heading ## What leaves your device -->

The extension talks to one place: the gateway you configure. Everything else is the chat site doing what it always does, with sealed text.

| What | Where to | When |
| --- | --- | --- |
| The message you're sending, and placeholders to restore | Your ExtraTunnel gateway: `127.0.0.1` by default, or a company address over `https://` | On each send, and while a reply is shown |
| A heartbeat | Your gateway (`/api/x/status`) | Every 20 to 30 seconds while the switch is on, so the gateway knows the browser is covered |
| The **sealed** message | The chat site (OpenAI, Anthropic, Google) | When you send. The real values stay in the gateway's codebook |

No analytics, no remote code, no fonts or scripts loaded from the network. The browser stores only the gateway address, the token, the switch state, the theme, sites you added and chat ids, in `chrome.storage.local`, which isn't synced. More: [docs/privacy.md](docs/privacy.md) and the [privacy policy](https://extratunnel.ai/legal/privacy?utm_source=github&utm_medium=readme&utm_campaign=browser-extension).

<!-- readme:h:status-and-roadmap -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-status-and-roadmap.svg"><img alt="Status and roadmap: What works today, and what is next." src=".github/readme/light/h-status-and-roadmap.svg" width="100%"></picture>
<!-- art:end -->
<a id="status-and-roadmap"></a><!-- art:heading ## Status and roadmap -->

**Preview (0.9.x).**

- **Tested:** by automation with a real gateway, real Chromium and local copies of the three sites built on the sites' real editor libraries (ProseMirror, Quill): no planted value reaches the site's server, replies are restored without a visible placeholder, failures send nothing, files are stopped.
- **Not verified yet:** the live ChatGPT, Claude and Gemini sites, whose markup changes without notice (a selector that no longer matches shows "This page looks different"); Edge, Brave and Arc; Windows; a real policy pushed by device management; the Firefox build. The guide lists each of these.
- **Not covered:** voice, files and images (stopped, not sealed), canvases and artifacts, and the phone apps of the AI services.
- **Coming:** a packed build in the Chrome Web Store, Firefox, and Safari.

See [CHANGELOG.md](CHANGELOG.md).

<!-- readme:h:what-are-we-selling -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-what-are-we-selling.svg"><img alt="What are we selling?: Free apps. Paid help for companies." src=".github/readme/light/h-what-are-we-selling.svg" width="100%"></picture>
<!-- art:end -->
<a id="what-are-we-selling"></a><!-- art:heading ## What are we selling? -->

ExtraTunnel is **open core**, and we'd rather say so plainly:

- **Free:** this extension, the desktop app and gateway, the Android app and the benchmark, under the AGPL-3.0. Use them, change them, ship your changes under the same licence.
- **Paid:** [ExtraTunnel Cloud](https://extratunnel.ai/pricing?utm_source=github&utm_medium=readme&utm_campaign=browser-extension) for teams (hosted API, console, team policies, fleet reports and support), and a [commercial licence](COMMERCIAL-LICENSE.md) for companies that want to embed ExtraTunnel in a closed product or can't accept the AGPL. The Cloud's code is open too ([extratunnel/cloud](https://github.com/extratunnel/cloud)).

There are no ads, and we don't sell data.

<!-- readme:h:extratunnel-repositories -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-extratunnel-repositories.svg"><img alt="ExtraTunnel repositories: Five repos, one idea." src=".github/readme/light/h-extratunnel-repositories.svg" width="100%"></picture>
<!-- art:end -->
<a id="extratunnel-repositories"></a><!-- art:heading ## ExtraTunnel repositories -->

| Repository | What it is |
| --- | --- |
| [shield-android](https://github.com/extratunnel/shield-android) | The Android app |
| [desktop](https://github.com/extratunnel/desktop) | The Mac and Windows app, and the sealing engine and gateway this extension talks to |
| **[browser-extension](https://github.com/extratunnel/browser-extension)** | This extension |
| [cloud](https://github.com/extratunnel/cloud) | ExtraTunnel Cloud: the API and console on Cloudflare Workers, self-hostable |
| [bench](https://github.com/extratunnel/bench) | The detection benchmark and its held-out data |

<!-- readme:h:contributing -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-contributing.svg"><img alt="Contributing: Help us catch more." src=".github/readme/light/h-contributing.svg" width="100%"></picture>
<!-- art:end -->
<a id="contributing"></a><!-- art:heading ## Contributing -->

Site adapters break when the sites change their markup, so selector fixes are the most useful contribution of all. Start with [CONTRIBUTING.md](CONTRIBUTING.md); AI coding agents read [AGENTS.md](AGENTS.md). Before your first pull request is merged you sign the [Contributor Licence Agreement](CLA.md) by replying to the CLA bot: you keep your copyright, and ExtraTunnel may offer your contribution under the AGPL-3.0 and under its commercial licence. Everyone follows the [Code of Conduct](CODE_OF_CONDUCT.md).

<!-- readme:h:security -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-security.svg"><img alt="Security: Found a hole? Tell us privately." src=".github/readme/light/h-security.svg" width="100%"></picture>
<!-- art:end -->
<a id="security"></a><!-- art:heading ## Security -->

Found a vulnerability? Please don't open a public issue. Report it privately through [GitHub](https://github.com/extratunnel/browser-extension/security/advisories/new) or email **someet@extratunnel.ai**. We confirm within 3 working days. See [SECURITY.md](SECURITY.md).

<!-- readme:h:license -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-license.svg"><img alt="License: AGPL-3.0, or a commercial licence." src=".github/readme/light/h-license.svg" width="100%"></picture>
<!-- art:end -->
<a id="license"></a><!-- art:heading ## License -->

- **Code:** [GNU Affero General Public License v3.0 only](LICENSE).
- **Commercial licence:** for closed products and enterprise terms, see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md) or email someet@extratunnel.ai.
- **Docs and screenshots:** [CC BY 4.0](LICENSE-docs).
- **Third-party material** (the Inter font) keeps its own licence: see [NOTICE](NOTICE).

<!-- readme:h:trademarks-and-forks -->
<!-- art:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/h-trademarks-and-forks.svg"><img alt="Trademarks and forks: Fork the code, not the name." src=".github/readme/light/h-trademarks-and-forks.svg" width="100%"></picture>
<!-- art:end -->
<a id="trademarks-and-forks"></a><!-- art:heading ## Trademarks and forks -->

Forks are welcome. "ExtraTunnel", the logo and the icons are trademarks and aren't covered by the licences above, so **a fork you publish needs its own name, icons and, in Firefox, its own add-on id**. [CONTRIBUTING.md](CONTRIBUTING.md#forks-and-rebranding) lists the places to change, and [TRADEMARKS.md](TRADEMARKS.md) has the full policy. "Based on ExtraTunnel" is fine.

<!-- readme:footer -->
<!-- art:start -->
<a href="https://extratunnel.ai/?utm_source=github&utm_medium=readme&utm_campaign=browser-extension"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/dark/footer.svg"><img alt="ExtraTunnel. Ask the AI. Keep the details. extratunnel.ai" src=".github/readme/light/footer.svg" width="100%"></picture></a>
<!-- art:end -->
