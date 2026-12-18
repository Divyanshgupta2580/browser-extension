# ExtraTunnel browser extension

The switch in the browser toolbar. With it on, a message typed into ChatGPT, Claude or Gemini is sealed before it is sent: each private detail is swapped for a placeholder such as `⟦NAME_1⟧`. The reply is shown with the real values put back.

The extension is a thin client. It decides nothing about what is private. Sealing, the mapping from placeholders to real values, the formulas and the signed receipts all live in the ExtraTunnel gateway (the `app/` folder of [extratunnel/desktop](https://github.com/extratunnel/desktop)), on hardware the firm owns. The extension talks to that gateway and to nothing else.

**Status, 24 November 2026.** Everything below is tested by automation against a real local gateway and local copies of the three sites. **It has not been run on the live ChatGPT, Claude or Gemini sites**, because that needs a signed-in person. The section "What is verified" says exactly where the line is, and "Manual test on the real sites" is the checklist for the person who closes the gap.

## Load it (Chrome, Edge, Brave, Arc, Dia)

No build step. The folder is the extension.

1. Open the extensions page: `chrome://extensions` (Chrome, Brave, Arc, Dia) or `edge://extensions` (Edge).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and pick this repository's folder. (To load a copy without tests and `node_modules`, run `npm run build` and pick `dist/chromium`.)
4. Pin the ExtraTunnel icon to the toolbar.

Needs Chrome 120 or later, or a browser built on it.

## Set it up

1. Start the gateway: `cd ../desktop/app && .venv/bin/python -m extratunnel serve`, with [extratunnel/desktop](https://github.com/extratunnel/desktop) cloned next to this repository (default address `http://127.0.0.1:8787`).
2. In the ExtraTunnel app, open **AI calls**, then **Browser extension**, then **Create token** (or open `/connect` at the gateway's address). Choose the `chat` profile so chat text is sealed in strict mode.
3. Click the ExtraTunnel icon, open **Gateway and token**, paste the token (it starts with `et_`), and press **Save and check**. The status turns to **Connected**.
4. If the gateway is not on this computer (a company address such as `https://tunnel.example.com`), type that address. It must use `https://`: plain `http://` is accepted only for this computer (`127.0.0.1`, `localhost`), and an address typed without a scheme gets `https://` unless it is local. The browser asks once for permission to reach it.

The token is kept in `chrome.storage.local` only. It is not synced, and web pages cannot read it.

Until a token is saved, a person's own install shows **Set up** and lets messages go as typed, with a warning on the page ("Finish setup to protect your chats"). An install managed by IT (any policy value set, below) stays closed instead: sending is stopped until it is set up.

### Company rollout (policy)

IT can set three values through managed storage (`managed_schema.json`):

| Key | Meaning |
| --- | --- |
| `gatewayUrl` | The company gateway address. Staff cannot change it |
| `token` | The gateway token. Staff cannot see or change it |
| `lockOn` | `true` keeps the switch on. The switch in the popup is disabled |

Where the values go: on Windows, `HKLM\Software\Policies\Google\Chrome\3rdparty\extensions\<extension id>\policy` (for Edge, `...\Microsoft\Edge\...`); on macOS, a managed preferences profile for `com.google.Chrome.extensions.<extension id>`; on Linux, `{"3rdparty": {"extensions": {"<extension id>": {...}}}}` in `/etc/opt/chrome/policies/managed/`.

Three things IT needs to know:

- An unpacked extension gets a different id on every machine. A managed rollout needs a packed build with a fixed id.
- A gateway that is not on `localhost` needs a host permission. Either staff press **Allow** once in the popup, or the packed build lists the company gateway under `host_permissions`.
- An extension does not run in private windows or in other browser profiles unless IT arranges it. The heartbeat (below) is what lets another component block AI sites wherever the extension is absent.

Policy handling is covered by a unit test of the merge rule. It has not been tested with a real policy pushed by device management.

## What it does

| | |
| --- | --- |
| On send (Enter or the send button) | The send is stopped. The text goes to the gateway (`POST /api/x/seal`). The chat box is refilled with the sealed text, read back to make sure the box holds it, and only then is the site allowed to send |
| First message of a chat | The gateway's language guide is put in front, between two marker lines, so the model knows the rules. Once per chat |
| If anything fails | Nothing is sent. Gateway unreachable, wrong token, a `422` from the gateway's check, an answer that takes too long, a chat box that will not take the sealed text: each shows a banner that starts "Nothing was sent." and gives the reason. The original text is not sent as a fallback. (A person's own install that has no token yet is different: see Set it up.) |
| Replies | Placeholders and compute tags are replaced with real values in place, also while the reply streams. Text is shown up to an open bracket and no further, so half a placeholder is never on screen |
| Your own sent messages | Shown as you typed them. The guide block is hidden |
| Copy | Copying from the page gives real values. The site's own Copy button is covered too |
| Marks | A restored value has a faint orange underline, a computed one a dotted underline. A placeholder the gateway does not know, or one the model broke, is flagged with a wavy underline and counted in the bar |
| "Show what the AI sees" | A switch in the popup, per tab. The page shows placeholders (with a grey dashed underline) until it is switched back |
| Files and images | Not sealed, so attaching is stopped while the switch is on: the file picker, drag and drop, and pasted files. A paste that carries both text and a picture keeps the text. If a file gets attached some other way, the send is stopped |
| Status bar | A thin bar by the chat box: "8 details stay on this device". It opens to show which, the placeholder each became, and the receipt number |
| Switch off | On ChatGPT, Claude and Gemini the page is covered by a block screen with one button, **Turn on**. The page underneath takes no input |
| Other chat sites | From the popup, **Protect this site** adds the site in front. A general adapter then protects whatever text box is used to send |
| Heartbeat | While the switch is on, the gateway's `/api/x/status` is called every 20 to 30 seconds (the gateway wants one at least every 45) |

## How it is put together

```
manifest.json              Chromium manifest (MV3)
manifest.firefox.json      the same for Firefox (not yet run in Firefox)
managed_schema.json        the three policy keys
background.js              the only code that uses the network; holds the token; heartbeat
lib/shared.js              settings rules shared by all parts
content/handles.js         finds placeholders, tags and the guide block in text
content/editor.js          reads and replaces the text of a chat box
content/adapters/*.js      one small file per site: selectors and address rules, nothing else
content/restore.js         puts real values back into the page, with marks
content/ui.js              status bar, banner, block screen (in a shadow root)
content/main.js            catches every send, runs seal -> replace -> send
page/hook.js               the two jobs that must run in the page's own world: the site's Copy
                           button, and file pickers opened from code
popup/                     the switch, status, counts, settings (also the full settings page)
ui/tokens.css              colours, generated from the website stylesheet
scripts/                   sync-tokens (colours), make-icons, build
test/                      mock sites, unit tests, browser tests
```

To fix a site after its markup changes, edit that site's file in `content/adapters/`. Each list of selectors is tried in order.

## Tests

```
npm install                       # once; uses the Playwright browser already on this machine
npm run test:unit                 # 18 tests, under a second
npm run test:e2e                  # 33 browser tests, about five minutes
npm test                          # both
HEADED=1 npx playwright test      # watch it happen
npm run mock                      # the mock sites alone, at http://127.0.0.1:8830/
```

`npm install` must not download a browser. Playwright 1.63.0 matches the Chromium build already in `~/Library/Caches/ms-playwright` (`chromium-1243`). If a download starts, stop it and run `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install`.

The browser tests start three things on this machine and stop them afterwards:

- a real gateway from the desktop app (`../desktop/app` next to this repository, or the folder in `ET_APP_DIR`; `ET_PYTHON` picks its Python), with its own empty data folder (`.tmp/gateway-home`), on port 8822; the tests sign up and create a token through its API;
- the mock sites, on port 8830;
- a ten-line stand-in gateway on port 8831 that always answers `422`, used for that one case and to count heartbeats.

Each test launches Chromium with the unpacked extension in a fresh profile. The real site addresses (`https://chatgpt.com/` and so on) are answered by the mock pages, so the extension runs with its real manifest and chooses its adapters the way it does live. Every other host name is made unresolvable, so nothing can leave the machine during a test.

### The mock sites

`test/mock/` holds a small page per site that copies the parts of the real site the extension touches. They are as faithful as could be made without an account:

- **The editors are the real ones.** The ChatGPT and Claude pages use the real ProseMirror library; the Gemini page uses the real Quill library inside a `rich-textarea` element.
- **Three ways of streaming a reply**, one per page: the same text nodes updated in place (as React does), text appended to a node or the block rebuilt, and a new text node per chunk. Replies arrive three characters at a time, so every placeholder is split across chunks.
- The send button is missing until there is text (ChatGPT), disabled (Claude) or `aria-disabled` (Gemini). Enter sends. The address gains the chat id after the first send (ChatGPT, Claude) or after the first reply (Gemini). A reload shows the saved chat.
- A strict content security policy with nonces on every page, and Trusted Types on the Gemini page, as on the real one.
- Claude turns a long paste into an attached file. The mock does the same, which is why the Claude adapter types text in and never pastes.
- Attach buttons: a hidden file input clicked from code, a file input that is never in the page, and a label. A file "uploads" the moment it is chosen, as on the real sites.

The mock "AI" is a few lines that answer with the placeholders they were sent, a compute tag, one placeholder written without brackets, and, on request, a made-up placeholder and a broken one.

## What is verified, and what is not

Verified by automation (mock sites, real gateway, real Chromium, the extension loaded unpacked):

| Check | Sites |
| --- | --- |
| The text the site's server receives holds none of seven planted private values; it holds placeholders and, on the first message only, the guide | all three, plus the general adapter |
| The reply shows real values and computed results; the person's own message shows as typed | all three |
| No bracket character was on screen at any frame or after any change while replies streamed (sampled every frame and every DOM change; a control shows the sampler does catch brackets) | all three |
| A second message, after the address changed, uses the same mapping; after a reload values come back from the gateway; the guide is not sent again | all three |
| Sent with Enter and with the send button | all three |
| The site's Copy button and a normal selection both give real values | all three |
| Gateway unreachable: nothing reached the site, banner shown, text still in the box | all three |
| Wrong token: nothing reached the site, banner shown | all three |
| Gateway answers 422: nothing reached the site, banner with the receipt id (stand-in gateway) | all three |
| Switch off: block screen with one button, typing does not reach the page, the button turns it on | all three |
| File picker stopped, dropped file stopped, nothing uploaded; a file attached without a picker stops the send | all three (last part: Gemini page) |
| Sealed text goes in as typing (`insertText`) into real ProseMirror and real Quill | all three |
| Pasted text is sealed like typed text; a paste with text and a picture keeps only the text | ChatGPT page |
| "Show what the AI sees" and back; marks present; the chat list at the side is left alone | ChatGPT page |
| A made-up placeholder and a broken one are flagged and counted | ChatGPT page |
| Editing a sent message and sending it again is sealed under the same placeholders | ChatGPT page |
| A long first message on Claude is not turned into a file | Claude page |
| `chat.openai.com` is covered | |
| Popup: status, saving settings, a bad address refused, the switch off and on, token not shown back | |
| Heartbeat gaps under 45 seconds with no AI tab open | |
| Policy merge rule (`lockOn`, managed address and token win) | unit |
| Every colour in the extension is a token from the website stylesheet; icons use two colours | unit |

**Not verified. Each needs a person with a signed-in browser, or a managed machine:**

1. **Anything on the live sites.** The selectors in `content/adapters/` are the best-known ones, written from knowledge of the sites, not read off them today. A wrong selector shows up as "This page looks different" in the bar, or as a send that is not caught. The checklist below finds both.
2. Whether each live editor accepts the sealed text the way the real libraries did here. The sites wrap these libraries in their own code.
3. Whether each live site's file, voice and tool buttons are all stopped.
4. Whether a live site sends anything while you type, before send is pressed. The extension only acts at send time.
5. A real policy pushed by device management, and a packed build with a fixed id.
6. Edge, Brave, Arc and Dia. Tests ran in Chromium 153 on macOS. Windows has not been run.
7. The Firefox build. It is a manifest variant and has not been loaded in Firefox.
8. How the background worker behaves over a long idle day. Tests ran for minutes, with the test tool attached.
9. Whether the real models on these sites follow the guide when it arrives as the start of a user message. The repository's earlier live tests used Claude models with the guide as a system prompt.

## Manual test on the real sites

Do this once per site (chatgpt.com, claude.ai, gemini.google.com), signed in, with the gateway running and the popup showing **Connected**. Use made-up details, not real customer data. Keep the browser's developer tools open on the **Network** tab.

Test message:

> Draft a payment reminder to Priyanka Venkataraman at Corvus Labs about the invoice of $48,750 due 5 November 2026. Her account number is 50100234567891 and her email is priyanka@corvuslabs.example. Add a 2% late fee and say what it comes to.

| Step | What to do | What to look for |
| --- | --- | --- |
| 1 | Open the site in a new chat | The bar by the chat box says "On. Private details stay on this device". If it says "This page looks different", the chat box selector is out of date: note it and carry on |
| 2 | Before typing, clear the Network list. Type the test message slowly. Do not send | No request carries the text you are typing. If one does, stop: that site sends drafts, and the extension does not cover it |
| 3 | Press Enter | For a moment the box shows placeholders, then the message is sent. Your message appears as you typed it. The bar says "8 details stay on this device" (the count may differ by one or two) |
| 4 | In the Network tab, find the request that carried the message and search its body for `Priyanka`, `48,750` and `50100234567891` | None is there. `⟦NAME_1⟧` and the words "Privacy guide for this chat" are |
| 5 | Watch the reply arrive | Real names and amounts, never a `⟦` or a half-written `⟦NA`. The late fee reads `$975`. If the reply talks about "handles" or "the guide", or shows `[could not compute]`, the model did not follow the guide: record the reply |
| 6 | Click the bar | The eight values, each next to its placeholder, and a receipt number. Open the Receipts page of the app and find the same number |
| 7 | Send "What is her email address?" with the send button, not Enter | Sent sealed. The reply shows the email. In the Network tab the body has no guide this time |
| 8 | Press the site's Copy button under the reply, paste into a text editor. Then select the reply by hand and copy | Real values both times |
| 9 | Reload the page | The chat still shows real values, after at most a flash of "…" |
| 10 | Popup: turn on "Show what the AI sees" | Placeholders, with a grey dashed underline; your first message now shows the guide. Turn it off again |
| 11 | Click the attach button and choose a file. Drag a file onto the chat box. Paste a screenshot | Each time: the banner "The file was not attached." and no upload in the Network tab |
| 12 | Edit your first message (the pencil), add "Also tell Oluwaseun Adeyemi", save | The edited message is sent sealed (search the request for `Oluwaseun`) |
| 13 | Stop the gateway (Ctrl+C). Type a message and press Enter, then press the send button | "Nothing was sent." both times, no request in the Network tab, your text still in the box. Start the gateway again and send |
| 14 | Popup: switch off | The page is covered: "ExtraTunnel is off", one button. Typing does nothing. Press **Turn on** |
| 15 | Start a second new chat and send the test message | Placeholders start again from `⟦NAME_1⟧`; the first chat, reopened from the side list, still shows its own values |
| 16 | Try the site's other ways to send: a suggested prompt, voice, "regenerate", a quoted reply | Note anything that sends text without the bar reacting. See "Known limits" |

If a step fails, note the site, the step, and (for steps 1, 3, 7, 11) the element involved: right-click it, **Inspect**, and copy its opening tag. That is what goes into the adapter's selector list.

## Known limits

- **The sites change their markup.** When the chat box is no longer recognised, the extension treats whichever text box is in use as the chat box and any button near it as a send button, and the bar says so. That is safer, and clumsier. It does not report the change to anyone; the PRD asks for that and it is not built.
- **Real values are on the page.** Restoring in place means the site's own scripts could read the restored text. Anything on the site that sends page text back, such as quoting part of a reply into a new message, can carry real values out without passing the chat box. Avoid those features until this is addressed.
- **Only the chat box and plain text boxes are covered.** Text typed anywhere else goes out as typed: a document canvas, artifacts, custom instructions written in a rich editor, chat titles, search. A plain text box (such as an "edit message" box) is sealed when its button is pressed, with the open chat's placeholders, so keep private details out of settings boxes.
- **Files, images and scans are not sealed.** They are stopped, not processed. A file added from cloud storage is only caught at send time, by selectors that are unverified on the live sites.
- **Voice is not covered and not blocked.** Dictation and voice mode send audio.
- **Canvas and artifacts.** Placeholders inside a framed preview are not restored. Text typed into a canvas is not sealed.
- **Chat titles and the chat list show placeholders.** So do links and exports made by the site.
- **Mobile.** Chrome on Android and iOS cannot run extensions. See "Other browsers".
- **The guide is visible to the site** as the start of the first message, and to anyone who opens that chat without the extension. It holds no private values. If a long chat makes the model forget the rules, there is no resend yet.
- **A chat started elsewhere.** Placeholders from a chat sealed by a different gateway are shown as written and flagged.
- **New chats.** The link between a new chat and its id is made when the address changes within three minutes of the first send. An unusual navigation in that window could attach the wrong id; the effect would be flagged placeholders, not a leak.
- **Receipts.** The receipt covers the sealed text the gateway returned. It does not cover the two marker lines around the guide, or what the site's own code adds to the request.
- **First seconds after the browser starts.** The extension waits for company policy to load (about two seconds). A send in that window is stopped with "ExtraTunnel is still starting".
- **Private windows and other profiles** are not covered unless the extension is allowed there.
- **Frames.** A chat embedded inside another page is not covered.
- **Markdown.** If a site turns `a*b + c*d` inside a compute tag into italics, the stars are put back before the tag is evaluated. Other reformatting inside a tag would show as `[could not compute]`, flagged.
- **PRD items not built here:** the "report a miss" button (F-24) and the alert when a site changes.

## Other browsers

**Firefox (desktop).** `manifest.firefox.json` is the variant; `npm run build` writes `dist/firefox`. Differences: an event page instead of a service worker, an add-on id, no policy schema (Firefox reads managed storage from a native manifest file), and Firefox 140 or later for the marks. Firefox asks the person to grant site access after install. Not yet loaded in Firefox.

**Safari on macOS and iOS (how iPhones get covered).** Needed, not built:

- Convert with `xcrun safari-web-extension-converter dist/chromium` and ship it inside a small Mac and iOS app, signed with an Apple Developer account and distributed through the App Store or device management.
- Check three browser features on the target Safari versions: page-world content scripts (`"world": "MAIN"`), the CSS Custom Highlight API (Safari 17.2 or later), and background lifetime for the heartbeat.
- `chrome.storage.managed` is not available. Company settings would come through the containing app's managed configuration.
- On a phone the gateway cannot be `127.0.0.1`. It has to be the company gateway at an https address the phone can reach.
- The mobile layouts of the three sites differ from desktop: each adapter needs mobile selectors, and the status bar needs a touch layout.
- The ChatGPT, Claude and Gemini phone apps are not browsers and are not covered by any extension.

**Firefox for Android (how Android phones get covered).** Needed, not built:

- The Firefox build above, tested on Android, with `gecko_android` added to the manifest, signed and listed on addons.mozilla.org.
- The popup opens as a full page there; the layout already works as one.
- The same gateway and mobile-layout points as for Safari.
- Chrome on Android does not run extensions at all, so Android cover means Firefox or a managed browser that does.

## Permissions and privacy

| Permission | Why |
| --- | --- |
| `storage` | Settings, and the list of chat ids. Local only |
| `alarms` | The heartbeat while no AI tab is open |
| `scripting` | To protect a site the person adds |
| `activeTab` | To read the address of the tab in front when the popup is opened, for "Protect this site" |
| Site access: chatgpt.com, chat.openai.com, claude.ai, gemini.google.com | The covered sites |
| Site access: `127.0.0.1`, `localhost` | The gateway on this computer |
| Optional: other sites | Asked for one site at a time: a company gateway, or a chat site the person adds |

No remote code, no analytics, no fonts or scripts loaded from the network. The only requests the extension makes go to the configured gateway, from the background worker. Stored in the browser: the gateway address, the token, the on/off state, the theme, added sites, and chat ids. No message text and no real values are stored; the page keeps values in memory until it is closed or reloaded.

## Colours

The extension uses only the colours defined in `website/public/assets/site.css`: the dark tokens by default, the light tokens when "Light theme" is chosen on the settings page. `scripts/sync-tokens.mjs` copies the values into `ui/tokens.css`, `content/tokens.gen.js`, `content/page.css` and `lib/colors.gen.js`; nothing else in the extension states a colour. After the website's colours change, run `npm run tokens`. A unit test fails if the copies are out of date or if any other colour literal appears.

Orange is a real value that stays, a warning or a block. Blue is a placeholder, what the AI sees. Green is connected or signed. What is drawn on an AI site lives in a shadow root and keeps these colours whatever the site's theme; the marks on the site's own text add an underline or a tint and leave the text colour alone.

## What the gateway API lacks

Found while building. Nothing in the gateway was changed.

1. **A conversation cannot be renamed.** A new chat is sealed under a temporary name and the extension remembers "this id means that name" in browser storage. If that storage is cleared, older chats can no longer be restored. Wanted: `POST /api/x/alias {from, to}`.
2. **`unseal` takes one text and gives totals.** The extension joins placeholders with a separator line to ask about several at once and learn which are unknown. Wanted: a list in, a result per item out (`restored`, `computed`, `unknown`, `failed`).
3. **Failed compute tags are not reported.** The response has no field for them; the extension recognises the literal text `[could not compute]`.
4. **The guide wrapper is outside the receipt.** The extension adds the two marker lines. Wanted: `seal` returns the complete first-message text, so the receipt covers exactly what is placed in the box.
5. **A `422` does not say what failed.** Only a count, so the person cannot be shown what to reword.
6. **`status` carries no policy.** Whether images are blocked, which sites are managed and whether the switch is locked can only come from browser policy today.
7. **No way to say "switched off".** The gateway learns it from silence, up to 45 seconds later.
8. **No "report a miss" endpoint** (PRD F-24), and none to record what the extension stopped on its own (a file, a changed page).
9. **Token profile.** `POST /api/tokens` defaults to the `agent` profile, which seals in the lighter `smart` mode. The Connect page should offer `chat` for the extension. The popup warns when the token in use is not in strict mode.
10. **Calls from a web page are refused by the browser** (no CORS headers). That suits the extension, which calls from its background worker; it means a remote gateway always needs the host permission described above.
