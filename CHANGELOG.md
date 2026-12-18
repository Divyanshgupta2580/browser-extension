# Changelog

All notable changes to the ExtraTunnel browser extension. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow `version` in `manifest.json`.

## [Unreleased]

- First public release of the source, as its own repository.
- `npm test` runs the unit tests; `npm run test:all` runs the unit and browser tests. The browser tests find the gateway in `../desktop/app`, or in `ET_APP_DIR`.

## [0.9.4] - 2026-12-18

### Changed
- A gateway that isn't on this computer must use `https://`.
- A fresh install shows **Set up** and lets messages through with a warning on the page until a token is saved; an install managed by IT stays closed instead.
- No blue in the marks drawn on the page or in the seal colour.
- The browser tests set the protection level they test (Business details).
- The Inter font (SIL Open Font License) replaces the previous brand font.

## [0.9.0] - 2026-11-24

### Added
- First version: sealing on send and restoring in place for ChatGPT, Claude and Gemini, a general adapter for other sites, the block screen when off, files and images stopped, "Show what the AI sees", company policy (`gatewayUrl`, `token`, `lockOn`), the heartbeat, a Firefox manifest variant, and unit and browser tests against mock sites built on the real editor libraries.

[Unreleased]: https://github.com/extratunnel/browser-extension/compare/v0.9.4...HEAD
[0.9.4]: https://github.com/extratunnel/browser-extension/releases/tag/v0.9.4
[0.9.0]: https://extratunnel.ai/changelog?utm_source=github&utm_medium=readme&utm_campaign=browser-extension
