// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Behaviour beyond the main journey: the "what the AI sees" view, unknown and broken placeholders,
// editing a sent message, another chat site, the popup, and the heartbeat.
import { test, expect, env, ui, type, SITES, PROMPT, PLANTED, OPEN, CLOSE } from './fixtures.mjs';

import { watchScreen } from './fixtures.mjs';

const C = SITES.chatgpt;
const viewOnTab = (sw, ai) => sw.evaluate(async (on) => {
  const [tab] = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
  return chrome.tabs.sendMessage(tab.id, { type: 'tab:view', ai: on });
}, ai);
const tabState = (sw, pattern = 'https://chatgpt.com/*') => sw.evaluate(async (url) => {
  const [tab] = await chrome.tabs.query({ url });
  return chrome.tabs.sendMessage(tab.id, { type: 'tab:state' });
}, pattern);
// Marks on text that is on the page now (marks on text the page has since replaced are swept up later).
const marks = (page, kind) => page.evaluate((k) =>
  [...(CSS.highlights.get('et-' + k) || [])].filter((r) => r.startContainer.isConnected && !r.collapsed).length, kind);

test('restored values are marked, and "show what the AI sees" swaps them for placeholders', async ({ context, setup, sw }) => {
  await setup();
  const page = await context.newPage();
  await page.goto(C.start);
  await type(page, 'chatgpt', PROMPT);
  await page.keyboard.press('Enter');
  const reply = page.locator(C.reply).first();
  await expect(reply).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });
  expect(await marks(page, 'real')).toBeGreaterThan(5);
  await expect.poll(() => marks(page, 'calc')).toBe(2);   // the sums can land a moment after the text on a cold start
  expect(await marks(page, 'flag')).toBe(0);
  // The chat list at the side belongs to other chats: it is left alone.
  await expect(page.locator('nav')).toContainText(OPEN + 'NAME_1' + CLOSE);

  await viewOnTab(sw, true);
  await expect(reply).toContainText(`Dear ${OPEN}NAME_1${CLOSE} ${OPEN}NAME_2${CLOSE}`);
  await expect(reply).toContainText(`${OPEN}= AMT_1 * 2 / 100${CLOSE}`);
  await expect(reply).not.toContainText('Priyanka Venkataraman');
  await expect(page.locator(C.user).first()).toContainText('Privacy guide for this chat');
  expect(await marks(page, 'ai')).toBeGreaterThan(5);
  expect((await tabState(sw)).aiView).toBe(true);
  // Copying still gives real values.
  await page.evaluate((sel) => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector(sel));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.execCommand('copy');
  }, C.reply);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Dear Priyanka Venkataraman');

  // The check used in the main tests ("no bracket was ever on screen") does notice brackets when they are there.
  await watchScreen(page);
  await expect.poll(() => page.evaluate(() => window.__seen.length)).toBeGreaterThan(0);

  await viewOnTab(sw, false);
  await expect(reply).toContainText('Dear Priyanka Venkataraman');
  await expect(page.locator('#thread')).not.toContainText(OPEN);
  const state = await tabState(sw);
  expect(state).toMatchObject({ ok: true, site: 'ChatGPT', builtin: true, messages: 1, details: 8, last: 8, aiView: false, flags: 0 });
});

test('a placeholder the AI made up is flagged, and a broken one is shown marked once the reply ends', async ({ context, setup }) => {
  await setup();
  const page = await context.newPage();
  await page.goto(C.start);
  await type(page, 'chatgpt', 'Remind Priyanka Venkataraman that $48,750 is due. Mention an unknown person and a broken reference.');
  await page.keyboard.press('Enter');
  const reply = page.locator(C.reply).first();
  await expect(reply).toContainText(`Also copy ${OPEN}NAME_99${CLOSE} on it.`, { timeout: 20000 });
  await expect(reply).toContainText('Dear Priyanka Venkataraman');
  // While the reply could still be arriving the open bracket stays hidden; after it ends it is shown, marked.
  await expect(reply).toContainText(`Reference ${OPEN}AMT_`, { timeout: 8000 });
  expect(await marks(page, 'flag')).toBe(2);
  const pill = ui(page).locator('.pill');
  await expect(pill).toContainText('Check the reply: 2 placeholders not recognised');
  await pill.click();
  await expect(ui(page).locator('.panel .flag')).toContainText('2 placeholders ExtraTunnel does not know');
});

test('editing a sent message goes through the same protection', async ({ context, setup, mock }) => {
  await setup();
  const page = await context.newPage();
  await page.goto(C.start);
  await type(page, 'chatgpt', PROMPT);
  await page.keyboard.press('Enter');
  await expect(page.locator(C.reply).first()).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });

  // The edit box holds the message as it was sent (guide and placeholders). The person adds a new private detail.
  await page.getByRole('button', { name: 'Edit message' }).click();
  const area = page.locator('.edit textarea');
  await expect(area).toHaveValue(/Privacy guide/);
  await area.focus();
  await page.keyboard.press('End');
  await area.pressSequentially(' Also tell Oluwaseun Adeyemi-Carter.');
  await page.locator('.edit .btn-primary').click();
  await expect(page.locator(C.reply).nth(1)).toContainText('Dear Priyanka Venkataraman', { timeout: 20000 });
  const sent = await mock.messages();
  expect(sent).toHaveLength(2);
  for (const value of [...PLANTED, 'Oluwaseun', 'Adeyemi']) expect(sent[1].text, 'leaked: ' + value).not.toContain(value);
  expect(sent[1].text).toContain(OPEN + 'NAME_1' + CLOSE + ' ' + OPEN + 'NAME_2' + CLOSE);      // same placeholders as before
  expect(sent[1].text.match(/\[Privacy guide/g)).toHaveLength(1);
  await expect(page.locator(C.user).last()).toContainText('Also tell Oluwaseun Adeyemi-Carter.');
});

test('claude: a long first message is typed in, not pasted, so it is not turned into a file', async ({ context, setup, mock }) => {
  await setup();
  const page = await context.newPage();
  await page.goto(SITES.claude.start);
  await type(page, 'claude', PROMPT + '\nSecond line for Priyanka.\n\nA paragraph after a blank line.');
  await page.keyboard.press('Enter');
  await expect(page.locator(SITES.claude.reply).first()).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });
  const log = await mock.log();
  expect(log.filter((e) => e.kind === 'upload')).toEqual([]);
  expect(log.filter((e) => e.kind === 'message')).toHaveLength(1);
  expect(log[0].text).toContain('A paragraph after a blank line.');
  await expect(page.locator('[data-testid="file-thumbnail"]')).toHaveCount(0);
  await expect(page.locator(SITES.claude.user)).toContainText('Second line for Priyanka.');
});

test('each rich editor takes the sealed text as typing', async ({ context, setup, sw }) => {
  await setup();
  const pattern = { chatgpt: 'https://chatgpt.com/*', claude: 'https://claude.ai/*', gemini: 'https://gemini.google.com/*' };
  for (const site of Object.keys(SITES)) {
    const page = await context.newPage();
    await page.goto(SITES[site].start);
    await type(page, site, PROMPT + '\nA second line.');
    await page.keyboard.press('Enter');
    await expect(page.locator(SITES[site].reply).first()).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });
    expect((await tabState(sw, pattern[site])).wrote, site).toBe('insertText');
    await page.close();
  }
});

test('pasted text is protected like typed text, and a pasted picture is left behind', async ({ context, setup, mock }) => {
  await setup();
  const page = await context.newPage();
  await page.goto(C.start);
  await page.locator(C.box).click();
  // A real paste from the clipboard.
  await page.evaluate((t) => navigator.clipboard.writeText(t), PROMPT);
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.locator(C.box)).toContainText('Priyanka Venkataraman');
  // A paste that carries a picture next to its text (as copied from a spreadsheet): only the words go in.
  await page.evaluate((sel) => {
    const data = new DataTransfer();
    data.setData('text/plain', ' Cell A1: Oluwaseun Adeyemi-Carter.');
    data.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'cells.png', { type: 'image/png' }));
    document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, C.box);
  await expect(page.locator(C.box)).toContainText('Oluwaseun Adeyemi-Carter');
  await expect(page.locator('[data-testid="attachment-chip"]')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator(C.reply).first()).toContainText('Dear Priyanka Venkataraman', { timeout: 20000 });
  const log = await mock.log();
  expect(log.filter((e) => e.kind === 'upload')).toEqual([]);
  for (const value of [...PLANTED, 'Oluwaseun', 'Adeyemi']) expect(log[0].text, 'leaked: ' + value).not.toContain(value);
  await expect(page.locator(C.user).first()).toContainText('Cell A1: Oluwaseun Adeyemi-Carter.');
});

test('chat.openai.com is covered too', async ({ context, setup, mock }) => {
  await setup();
  const page = await context.newPage();
  await page.goto('https://chat.openai.com/');
  await type(page, 'chatgpt', PROMPT);
  await page.keyboard.press('Enter');
  await expect(page.locator(C.reply).first()).toContainText('Dear Priyanka Venkataraman', { timeout: 20000 });
  for (const value of PLANTED) expect((await mock.messages())[0].text).not.toContain(value);
});

test('another chat site, once the person adds it, is protected by the general adapter', async ({ context, setup, sw, mock }) => {
  await setup();
  const origin = new URL(env.mock).origin;
  const page = await context.newPage();
  await page.goto(origin + '/generic/');
  await page.locator('#msg').fill(PROMPT);
  await page.locator('#go').click();
  await expect(page.locator('.msg.bot')).toContainText('Nothing private was in that message.', { timeout: 20000 });
  expect((await mock.messages())[0].text).toContain('Priyanka');           // not covered yet: sent as typed
  await expect(page.locator('[data-et-ui]')).toHaveCount(0);

  // What the popup's "Protect this site" button does (the browser's own permission prompt is not
  // needed here because the extension may already reach localhost, where its gateway lives).
  expect(await sw.evaluate((o) => setSite(o, true), origin)).toMatchObject({ ok: true });
  await fetch(env.mock + '/__reset');
  await page.goto(origin + '/generic/');
  await expect(ui(page).locator('.pill')).toContainText('On. Private details stay on this device');
  await page.locator('#msg').fill(PROMPT);
  await page.locator('#msg').press('Enter');
  await expect(page.locator('.msg.bot')).toContainText('Dear Priyanka Venkataraman', { timeout: 20000 });
  await expect(page.locator('.msg.bot')).toContainText('late fee would come to $975');
  await expect(page.locator('.msg.bot')).toContainText('Contact: priyanka@corvuslabs.example');   // the reply has finished
  let sent = await mock.messages();
  expect(sent).toHaveLength(1);
  for (const value of PLANTED) expect(sent[0].text, 'leaked: ' + value).not.toContain(value);
  await expect(page.locator('.msg.user')).toContainText('Priyanka Venkataraman at Corvus Labs');
  // The button works too, in the chat the address now points at.
  await page.locator('#msg').fill('What is her email address?');
  await page.locator('#go').click();
  await expect(page.locator('.msg.bot').nth(1)).toContainText('priyanka@corvuslabs.example', { timeout: 20000 });
  sent = await mock.messages();
  expect(sent[1].text).not.toContain('Privacy guide');
  // Off on a site the person added: no block screen, the site simply works unprotected.
  await sw.evaluate(() => setEnabled(false));
  await expect(ui(page).locator('.block')).toBeHidden();
  await expect(ui(page).locator('.pill')).toBeHidden();
});

test('the popup shows status, saves settings, and the switch turns protection off and on', async ({ context, setup, sw }) => {
  await setup({ token: '' });
  const id = new URL(sw.url()).host;
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 348, height: 640 });
  await popup.goto(`chrome-extension://${id}/popup/popup.html`);
  await expect(popup.locator('#status-title')).toHaveText('Set up');           // a person's own install warns, it does not block
  await expect(popup.locator('#status-text')).toContainText('Finish setup to protect your chats');
  expect(await sw.evaluate(() => publicState().setup)).toBe(true);
  await popup.locator('#gateway').fill(env.gateway);
  await popup.locator('#token').fill(env.token);
  await popup.locator('#save').click();
  await expect(popup.locator('#status-title')).toHaveText('Connected');
  await expect(popup.locator('#status-text')).toContainText('Signed in as Test Person');
  await expect(popup.locator('#save-result')).toHaveText('Connected.');
  await expect(popup.locator('#token')).toHaveValue('');                    // the token is not shown back
  expect(await sw.evaluate(() => chrome.storage.sync.get(null).catch(() => ({})))).toEqual({});

  await popup.locator('#switch').click();
  await expect(popup.locator('#status-title')).toHaveText('Off');
  expect(await sw.evaluate(() => publicState().enabled)).toBe(false);
  await popup.locator('#switch').click();
  await expect(popup.locator('#status-title')).toHaveText('Connected');

  await popup.locator('#gateway').fill('not a web address');
  await popup.locator('#save').click();
  await expect(popup.locator('#save-result')).toHaveText('That is not a valid web address.');
});

test('company policy wins over what the person typed, and can lock the switch on', async ({ sw }) => {
  const out = await sw.evaluate(() => ({
    locked: ET_SHARED.effectiveConfig({ enabled: false, gatewayUrl: 'http://127.0.0.1:1', token: 'et_mine' },
      { lockOn: true, gatewayUrl: 'https://tunnel.example.com', token: 'et_company' }),
    free: ET_SHARED.effectiveConfig({ enabled: false, token: 'et_mine' }, {}),
  }));
  expect(out.locked).toMatchObject({ enabled: true, lockOn: true, gatewayUrl: 'https://tunnel.example.com', token: 'et_company' });
  expect(out.free).toMatchObject({ enabled: false, lockOn: false, gatewayUrl: 'http://127.0.0.1:8787', token: 'et_mine' });
});

test('the heartbeat reaches the gateway at least every 45 seconds while the switch is on', async ({ context, setup }) => {
  test.setTimeout(120_000);
  await setup({ gatewayUrl: env.stub });
  const page = await context.newPage();                                    // no AI site open: the harder case
  const count = async () => (await (await fetch(env.stub + '/__stats')).json()).status;
  const stamps = [];
  let last = await count();
  const begun = Date.now();
  while (Date.now() - begun < 70_000) {
    await page.waitForTimeout(1000);
    const now = await count();
    if (now !== last) { stamps.push(Date.now()); last = now; }
  }
  expect(stamps.length).toBeGreaterThanOrEqual(2);
  const gaps = stamps.slice(1).map((t, i) => t - stamps[i]);
  expect(Math.max(...gaps, stamps[0] - begun)).toBeLessThan(45_000);
});
