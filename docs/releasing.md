# Releasing (for maintainers)

This repository is exported from ExtraTunnel's private monorepo, which is the source of truth (see [CONTRIBUTING.md](../CONTRIBUTING.md#pull-requests)). Releases are tagged here, on a "Sync from monorepo" commit.

1. **Version.** Set `version` in `manifest.json`, `manifest.firefox.json` and `package.json` (semantic versioning; the desktop app bundles the extension, so match its release when both change).
2. **Changelog.** Move the `Unreleased` entries in [CHANGELOG.md](../CHANGELOG.md) under the new version and date.
3. **Tests.** `npm test` and the **Browser tests** workflow (or `npm run test:e2e` locally) pass. Then run the manual test on the live sites in [guide.md](guide.md#manual-test-on-the-real-sites), signed in, with made-up data.
4. **Build.** `npm run build` writes `dist/chromium` and `dist/firefox`. Zip each folder's contents for the stores.
5. **Tag and publish.** Tag `v<version>`, create a GitHub release with the changelog section and both zips with their SHA-256 sums. Store listings use the maintainers' developer accounts; their keys and credentials are never committed.

## One-time repository setup

- **CLA signatures:** create the `cla-signatures` branch (`git switch --orphan cla-signatures && git commit --allow-empty -m "CLA signatures" && git push origin cla-signatures`), protect it from force-pushes and deletion without requiring pull requests, and allow Actions read and write permissions (see `.github/workflows/cla.yml`).
- **Required checks on `main`:** CI and `CLAAssistant`.
- **Private vulnerability reporting:** on, in Settings > Code security.
