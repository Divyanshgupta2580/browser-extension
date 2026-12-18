// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
import { test as base, chromium, expect } from '@playwright/test';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const EXT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const env = JSON.parse(await readFile(join(EXT, '.tmp', 'env.json'), 'utf8'));
export const OPEN = '⟦', CLOSE = '⟧';

const HOSTS = { 'chatgpt.com': 'chatgpt', 'chat.openai.com': 'chatgpt', 'claude.ai': 'claude', 'gemini.google.com': 'gemini' };
export const SITES = {
  chatgpt: { start: 'https://chatgpt.com/', box: '#prompt-textarea', send: '[data-testid="send-button"]', chat: /\/c\/[\w-]+/,
    user: '[data-message-author-role="user"]', reply: '[data-message-author-role="assistant"]', copy: '[data-testid="copy-turn-action-button"]' },
  claude: { start: 'https://claude.ai/new', box: '[data-testid="chat-input"]', send: 'button[aria-label="Send message"]', chat: /\/chat\/[\w-]+/,
    user: '[data-testid="user-message"]', reply: '.font-claude-response', copy: '[data-testid="action-bar-copy"]' },
  gemini: { start: 'https://gemini.google.com/app', box: 'rich-textarea .ql-editor', send: 'button.send-button', chat: /\/app\/[0-9a-f]+/,
    user: 'user-query', reply: 'model-response message-content', copy: '[data-test-id="copy-button"]' },
};

// A message with private details planted in it. None of these strings may reach the mock server.
export const PROMPT = 'Draft a payment reminder to Priyanka Venkataraman at Corvus Labs about the invoice of $48,750 due ' +
  '5 November 2026. Her account number is 50100234567891 and her email is priyanka@corvuslabs.example.';
export const PLANTED = ['Priyanka', 'Venkataraman', 'Corvus', '48,750', '5 November 2026', '50100234567891', 'priyanka@corvuslabs.example'];

export const test = base.extend({
  // A fresh browser profile with the unpacked extension loaded, exactly as a person would load it.
  context: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'et-ext-'));
    const context = await chromium.launchPersistentContext(dir, {
      channel: 'chromium',
      headless: !process.env.HEADED,
      viewport: { width: 1100, height: 800 },
      args: [
        `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`,
        // Nothing may leave this machine during tests: every host name except localhost fails to resolve.
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
      ],
    });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // The real addresses are answered by the local mock pages, so the extension runs with its real
    // manifest and picks its adapters the way it does on the live sites.
    await context.route(/^https:\/\/(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com)\//, async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const res = await fetch(`${env.mock}/${HOSTS[url.hostname]}${url.pathname}${url.search}`, {
        method: req.method(), body: req.postData() ?? undefined,
        headers: { 'content-type': req.headers()['content-type'] || 'text/plain', 'x-mock-root': 'none' } });
      const headers = { 'content-type': res.headers.get('content-type') || 'text/plain' };
      if (res.headers.get('content-security-policy')) headers['content-security-policy'] = res.headers.get('content-security-policy');
      await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
    });
    await use(context);
    await context.close();
    await rm(dir, { recursive: true, force: true });
  },
  sw: async ({ context }, use) => {
    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await use(sw);
  },
  // Set the extension up as a person would in the popup, and wait until it has checked the gateway.
  setup: async ({ sw }, use) => {
    await use(async (settings = {}) => {
      const want = { gatewayUrl: env.gateway, token: env.token, enabled: true, ...settings };
      await sw.evaluate((s) => chrome.storage.local.set(s), want);
      await expect.poll(() => sw.evaluate(() => publicState().reason), { timeout: 15000 }).not.toBe('starting');
      return sw.evaluate(() => publicState());
    });
  },
  mock: async ({}, use) => {
    await fetch(env.mock + '/__reset');
    await use({
      log: async () => (await (await fetch(env.mock + '/__log')).json()).log,
      messages: async () => (await (await fetch(env.mock + '/__log')).json()).log.filter((e) => e.kind === 'message'),
    });
  },
});
export { expect };

export const ui = (page) => page.locator('[data-et-ui]');
export async function type(page, site, text) {
  await page.locator(SITES[site].box).click();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (i) await page.keyboard.press('Shift+Enter');
    await page.keyboard.type(lines[i]);
  }
}
/** Record what is on screen at every frame and every change, to prove no half-written placeholder shows. */
export async function watchScreen(page) {
  await page.evaluate(() => {
    const thread = document.getElementById('thread');
    window.__seen = [];
    const look = () => {
      const text = thread.innerText;
      if (/[⟦⟧]/.test(text)) window.__seen.push(text.slice(Math.max(0, text.search(/[⟦⟧]/) - 30)).slice(0, 80));
    };
    new MutationObserver(look).observe(thread, { subtree: true, childList: true, characterData: true });
    (function frame() { look(); requestAnimationFrame(frame); })();
  });
}
