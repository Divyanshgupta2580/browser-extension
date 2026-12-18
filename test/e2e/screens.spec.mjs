// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Saves pictures of everything the extension draws, into .tmp/shots, for a person to look over.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test, expect, env, ui, type, SITES, PROMPT, EXT } from './fixtures.mjs';

const dir = join(EXT, '.tmp', 'shots');

test('pictures of the bar, the banner, the block screen and the popup', async ({ context, setup, sw }) => {
  await mkdir(dir, { recursive: true });
  await setup();
  for (const site of ['chatgpt', 'gemini']) {
    const page = await context.newPage();
    await page.goto(SITES[site].start);
    await type(page, site, PROMPT);
    await page.keyboard.press('Enter');
    await expect(page.locator(SITES[site].reply).first()).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });
    await page.screenshot({ path: join(dir, site + '-1-reply.png') });
    await ui(page).locator('.pill').click();
    await page.screenshot({ path: join(dir, site + '-2-details.png') });
    await ui(page).locator('.pill').click();
    if (site === 'chatgpt') {
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
        return chrome.tabs.sendMessage(tab.id, { type: 'tab:view', ai: true });
      });
      await page.screenshot({ path: join(dir, site + '-3-what-the-ai-sees.png') });
      await page.locator('[data-testid="composer-plus-btn"]').click();
      await expect(ui(page).locator('.banner')).toBeVisible();
      await page.screenshot({ path: join(dir, site + '-4-banner.png') });
    }
    await page.close();
  }
  const id = new URL(sw.url()).host;
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 348, height: 560 });
  await popup.goto(`chrome-extension://${id}/popup/popup.html`);
  await popup.evaluate(() => { document.body.className = 'popup'; });       // as it looks from the toolbar
  await expect(popup.locator('#status-title')).toHaveText('Connected');
  await popup.screenshot({ path: join(dir, 'popup-connected.png'), fullPage: true });
  await popup.setViewportSize({ width: 900, height: 900 });
  await popup.evaluate(() => { document.body.className = 'page'; });
  await popup.screenshot({ path: join(dir, 'settings-page.png'), fullPage: true });
  await popup.locator('#theme').click();
  await expect(popup.locator('html')).toHaveAttribute('data-theme', 'light');
  await popup.screenshot({ path: join(dir, 'settings-page-light.png'), fullPage: true });
  await popup.locator('#theme').click();

  await sw.evaluate(() => setEnabled(false));
  const blocked = await context.newPage();
  await blocked.goto(SITES.claude.start);
  await expect(ui(blocked).locator('.block')).toBeVisible();
  await blocked.screenshot({ path: join(dir, 'block-screen.png') });
  await popup.setViewportSize({ width: 348, height: 560 });
  await popup.evaluate(() => { document.body.className = 'popup'; });
  await popup.reload();
  await popup.evaluate(() => { document.body.className = 'popup'; });
  await expect(popup.locator('#status-title')).toHaveText('Off');
  await popup.screenshot({ path: join(dir, 'popup-off.png'), fullPage: true });
});
