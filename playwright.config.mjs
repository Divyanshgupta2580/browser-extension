// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
import { defineConfig } from '@playwright/test';

// One browser at a time: every test loads the unpacked extension into its own fresh profile and
// talks to one shared local gateway and one shared mock site server (started in global-setup).
export default defineConfig({
  testDir: 'test/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  outputDir: '.tmp/test-results',
  globalSetup: './test/e2e/global-setup.mjs',
});
