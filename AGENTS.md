# AGENTS.md

Instructions for AI coding agents (and a quick orientation for people). This is the ExtraTunnel browser extension: a Manifest V3 extension in plain JavaScript, with no build step and no runtime dependencies. It seals chat messages through an ExtraTunnel gateway ([extratunnel/desktop](https://github.com/extratunnel/desktop)) and restores the replies. Keep changes small, tested and honest.

## Commands

Node 22 or later.

| What | Command |
| --- | --- |
| Install the dev tools (Playwright, the editor libraries for the mock sites) | `npm ci` |
| Unit tests | `npm test` (the same as `npm run test:unit`) |
| Browser tests | `npm run test:e2e` (needs a gateway: `../desktop/app` with its `.venv` (installed with the `detector` extra and `tokenizers<1`, models fetched with `python -m extratunnel.engine.detect.pull`), or `ET_APP_DIR` and `ET_PYTHON`; and `npx playwright install chromium`) |
| Unit and browser tests | `npm run test:all` |
| Packaged builds | `npm run build` (writes `dist/chromium` and `dist/firefox`) |
| The mock sites alone | `npm run mock` (http://127.0.0.1:8830/) |
| Colours and icons | `npm run tokens` (regenerates `ui/tokens.css`, `content/tokens.gen.js`, `lib/colors.gen.js` and the icons) |
| Secret scan | `gitleaks dir --config .gitleaks.toml .` |

## Layout

| Path | What |
| --- | --- |
| `manifest.json`, `manifest.firefox.json` | Chromium (MV3) and Firefox manifests |
| `background.js` | The only code that uses the network: holds the token, calls the gateway, heartbeat |
| `content/main.js` | Catches every send and runs seal, replace, send |
| `content/adapters/*.js` | One file per site: selectors and address rules, nothing else |
| `content/editor.js`, `restore.js`, `handles.js`, `ui.js` | The chat box, restoring values, finding placeholders, the status bar and banners |
| `page/hook.js` | Runs in the page's world: the site's Copy button and file pickers opened from code |
| `popup/` | The popup and the settings page |
| `lib/shared.js` | Settings rules shared by all parts (policy merge) |
| `test/unit/` | `node --test` unit tests |
| `test/e2e/`, `test/mock/` | Playwright tests against local copies of the three sites |
| `docs/` | The full guide, architecture, privacy |

## Conventions

- Every new source file starts with the two SPDX lines used in the files around it (`SPDX-License-Identifier: AGPL-3.0-only`).
- Only `background.js` may use the network, and only to reach the configured gateway. No remote code, no analytics, nothing loaded from a CDN. New permissions need a reason in `docs/privacy.md`.
- When the extension can't seal a message, nothing is sent. Keep every failure path that way, and cover it with a test.
- A site fix goes in that site's file in `content/adapters/`. Add the new selector in front of the old ones, keep the old ones, and mirror the markup in `test/mock/sites/` so the browser tests cover it.
- Test data is made up: fictional people ("Alex"), `example.com` addresses, obviously fake numbers.
- Colours come from the generated tokens; don't hard-code new ones.

## Claims and wording

ExtraTunnel is a security product, so wording is part of correctness. In UI text, docs and commit messages:

- Don't write "never", "guarantee", "100%", "fully private", "nothing leaves" or similar absolutes. Say what was tested, and on what: the browser tests run against mock sites, not the live ones.
- Say **readiness**, not compliance. ExtraTunnel doesn't make anyone compliant or certified.
- Plain language, short sentences, no marketing superlatives.

## Pull requests

One change per pull request, `npm test` passing (and `npm run test:e2e` for anything that touches the content scripts), and the checklist in the pull request template. A maintainer reviews every change (see `.github/CODEOWNERS`). Contributors sign the CLA once.
