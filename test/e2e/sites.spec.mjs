// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// The main journey on each of the three sites (mock pages served under the real addresses).
import { test, expect, env, ui, type, watchScreen, SITES, PROMPT, PLANTED, OPEN, CLOSE } from './fixtures.mjs';

for (const site of Object.keys(SITES)) {
  const S = SITES[site];

  test.describe(site, () => {
    test('seals on send, restores the reply while it streams, carries on after the address changes', async ({ context, setup, mock }) => {
      expect((await setup()).connected).toBe(true);
      const page = await context.newPage();
      await page.goto(S.start);
      await expect(ui(page).locator('.pill')).toContainText('On. Private details stay on this device');
      await watchScreen(page);

      // First message, sent with Enter.
      await type(page, site, PROMPT);
      await page.keyboard.press('Enter');
      const reply = page.locator(S.reply).first();
      await expect(reply).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });

      // What the "AI site" received: placeholders and the guide, none of the planted values.
      let sent = await mock.messages();
      expect(sent).toHaveLength(1);
      for (const value of PLANTED) expect(sent[0].text, 'leaked: ' + value).not.toContain(value);
      expect(sent[0].text).toContain(OPEN + 'NAME_1' + CLOSE);
      expect(sent[0].text).toContain(OPEN + 'AMT_1' + CLOSE);
      expect(sent[0].text).toContain('[Privacy guide for this chat.');
      expect(sent[0].text).toContain('COMPUTE TAGS');

      // What the person reads: real values, computed results, and their own message as they typed it.
      await expect(reply).toContainText('Dear Priyanka Venkataraman, this is a reminder that');
      await expect(reply).toContainText('$48,750');
      await expect(reply).toContainText('is due on 5 November 2026');
      await expect(reply).toContainText('late fee would come to $975');
      await expect(reply).toContainText('double the amount is $97,500');
      await expect(reply).toContainText('Please quote Priyanka with the payment');   // written without brackets by the "AI"
      const mine = page.locator(S.user).first();
      await expect(mine).toContainText('Priyanka Venkataraman at Corvus Labs');
      await expect(mine).not.toContainText('Privacy guide');
      await expect(page.locator('#thread')).not.toContainText(OPEN);

      // The bar by the chat box, and what it opens to show.
      const pill = ui(page).locator('.pill');
      await expect(pill).toContainText('8 details stay on this device');
      await pill.click();
      const panel = ui(page).locator('.panel');
      await expect(panel).toContainText('Priyanka');
      await expect(panel).toContainText(OPEN + 'NAME_1' + CLOSE);
      await expect(panel).toContainText('50100234567891');
      await expect(panel).toContainText(/Receipt \d+/);
      await pill.click();

      // The address now has the chat's id. A second message, sent with the button, uses the same mapping.
      await expect(page).toHaveURL(S.chat);
      await type(page, site, 'What is her email address?');
      await page.locator(S.send).click();
      const second = page.locator(S.reply).nth(1);
      await expect(second).toContainText('The email on file is priyanka@corvuslabs.example.', { timeout: 20000 });
      await expect(second).toContainText('The account ends in 7891.');
      sent = await mock.messages();
      expect(sent).toHaveLength(2);
      expect(sent[1].conversation).toBe(sent[0].conversation);
      expect(sent[1].text).not.toContain('Privacy guide');                   // the guide goes once per chat
      for (const value of PLANTED) expect(sent[1].text).not.toContain(value);

      // At no frame and after no change was a bracket on screen: never half a placeholder.
      expect(await page.evaluate(() => window.__seen)).toEqual([]);

      // After a reload the page has forgotten everything; values come back from the gateway.
      await page.reload();
      await expect(page.locator(S.reply).first()).toContainText('Dear Priyanka Venkataraman', { timeout: 20000 });
      await expect(page.locator(S.reply).nth(1)).toContainText('priyanka@corvuslabs.example');
      await expect(page.locator(S.user).first()).toContainText('Priyanka Venkataraman at Corvus Labs');
      await expect(page.locator('#thread')).not.toContainText(OPEN);
      // And the chat continues under the same mapping, without sending the guide again.
      await type(page, site, 'Thank you. What is her email again?');
      await page.keyboard.press('Enter');
      await expect(page.locator(S.reply).nth(2)).toContainText('priyanka@corvuslabs.example', { timeout: 20000 });
      sent = await mock.messages();
      expect(sent[2].text).not.toContain('Privacy guide');
    });

    test('copying gives real values (the site Copy button and a normal selection)', async ({ context, setup }) => {
      await setup();
      const page = await context.newPage();
      await page.goto(S.start);
      await type(page, site, PROMPT);
      await page.keyboard.press('Enter');
      const reply = page.locator(S.reply).first();
      await expect(reply).toContainText('Contact: priyanka@corvuslabs.example', { timeout: 20000 });

      await page.locator(S.copy).first().click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Dear Priyanka Venkataraman');
      let copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain('$975');
      expect(copied).not.toContain(OPEN);

      await page.evaluate((sel) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(sel));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        document.execCommand('copy');
      }, S.reply);
      copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain('Dear Priyanka Venkataraman');
      expect(copied).not.toContain(OPEN);
    });

    test('gateway not reachable: nothing is sent and the banner says so', async ({ context, setup, mock }) => {
      expect((await setup({ gatewayUrl: env.dead })).connected).toBe(false);
      const page = await context.newPage();
      await page.goto(S.start);
      await expect(ui(page).locator('.pill')).toContainText('Not connected. Nothing can be sent.');
      await type(page, site, PROMPT);
      await page.keyboard.press('Enter');
      const banner = ui(page).locator('.banner');
      await expect(banner).toContainText('Nothing was sent.');
      await expect(banner).toContainText('could not reach its gateway');
      await page.locator(S.box).click();
      await page.locator(S.send).click({ force: true }).catch(() => {});      // the button is no way round it either
      await page.waitForTimeout(600);
      expect(await mock.log()).toEqual([]);
      await expect(page.locator(S.box)).toContainText('Priyanka Venkataraman');   // their text is still there to send later
      await expect(page.locator(S.user)).toHaveCount(0);
    });

    test('wrong token: nothing is sent', async ({ context, setup, mock }) => {
      expect((await setup({ token: 'et_not_a_real_token' })).reason).toBe('auth');
      const page = await context.newPage();
      await page.goto(S.start);
      await type(page, site, PROMPT);
      await page.keyboard.press('Enter');
      await expect(ui(page).locator('.banner')).toContainText('did not accept your token');
      await page.waitForTimeout(400);
      expect(await mock.log()).toEqual([]);
    });

    test('not set up yet, own install: the site works as normal, with a warning', async ({ context, setup, mock }) => {
      expect((await setup({ token: '' })).setup).toBe(true);
      const page = await context.newPage();
      await page.goto(S.start);
      await expect(ui(page).locator('.pill')).toContainText('Not set up. Messages are sent as typed.');
      await type(page, site, 'Hello there');
      await page.keyboard.press('Enter');
      await expect(ui(page).locator('.banner')).toContainText('Finish setup to protect your chats');
      await expect.poll(async () => (await mock.messages()).length).toBe(1);
      expect((await mock.messages())[0].text).toContain('Hello there');
    });

    test('the gateway refuses the message (422): nothing is sent', async ({ context, setup, mock }) => {
      expect((await setup({ gatewayUrl: env.stub })).connected).toBe(true);
      const page = await context.newPage();
      await page.goto(S.start);
      await type(page, site, PROMPT);
      await page.keyboard.press('Enter');
      const banner = ui(page).locator('.banner');
      await expect(banner).toContainText('Nothing was sent.');
      await expect(banner).toContainText('safety check');
      await expect(banner).toContainText('r_stub422');
      await page.waitForTimeout(400);
      expect(await mock.log()).toEqual([]);
      await expect(page.locator(S.box)).toContainText('Priyanka Venkataraman');
    });

    test('switch off: the site is covered by the block screen until it is turned on', async ({ context, setup, sw }) => {
      await setup({ enabled: false });
      const page = await context.newPage();
      await page.goto(S.start);
      const block = ui(page).locator('.block');
      await expect(block).toBeVisible();
      await expect(block).toContainText('ExtraTunnel is off');
      await expect(block.locator('button')).toHaveCount(1);
      // The page underneath takes no typing.
      await page.keyboard.type('secret');
      expect(await page.locator(S.box).innerText()).not.toContain('secret');
      await block.getByRole('button', { name: 'Turn on' }).click();
      await expect(block).toBeHidden();
      expect(await sw.evaluate(() => publicState().enabled)).toBe(true);
      await expect(ui(page).locator('.pill')).toContainText('On. Private details stay on this device');
    });

    test('files: attaching is stopped, and a message with a file is not sent', async ({ context, setup, mock }) => {
      await setup();
      const page = await context.newPage();
      await page.goto(S.start);
      let chooser = false;
      page.on('filechooser', () => { chooser = true; });
      const attach = { chatgpt: '[data-testid="composer-plus-btn"]', claude: '[data-testid="input-menu-plus"]', gemini: '.upload-card-button' }[site];
      await page.locator(attach).click();
      await expect(ui(page).locator('.banner')).toContainText('The file was not attached.');
      await page.waitForTimeout(300);
      expect(chooser).toBe(false);

      // A file dropped onto the chat box.
      await page.evaluate((sel) => {
        const data = new DataTransfer();
        data.items.add(new File(['account 50100234567891'], 'statement.txt', { type: 'text/plain' }));
        document.querySelector(sel).dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
      }, S.box);
      await page.waitForTimeout(300);
      expect(await mock.log()).toEqual([]);                                   // no upload reached the site

      if (site === 'gemini') {
        // A file that arrives without a picker (from cloud storage) is caught when send is pressed.
        await page.locator('#drive').click();
        await type(page, site, 'Summarise the attached report');
        await page.keyboard.press('Enter');
        await expect(ui(page).locator('.banner').last()).toContainText('file or image attached');
        await page.waitForTimeout(300);
        expect((await mock.messages())).toEqual([]);
      }
    });
  });
}
