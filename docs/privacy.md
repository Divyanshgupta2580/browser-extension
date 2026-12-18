# Privacy and data flows

What the extension sends, stores and can access. It matches the README's "What leaves your device" table and the [privacy policy](https://extratunnel.ai/legal/privacy?utm_source=github&utm_medium=readme&utm_campaign=browser-extension). If you find a request that isn't listed here, please [report it](../SECURITY.md).

## Requests the extension makes

All of them come from `background.js`, and all go to the gateway address you configured (by default `http://127.0.0.1:8787`; any other address must use `https://`).

| Request | What is sent | When |
| --- | --- | --- |
| `POST /api/x/seal` | The message you're sending, a conversation id and the site | Each time you send on a protected site |
| `POST /api/x/unseal` | Placeholders from a reply or from your earlier messages, and the conversation id | While a reply is shown, and when a chat is reopened |
| `GET /api/x/status` | Nothing but the token | Every 20 to 30 seconds while the switch is on (the heartbeat), and when the popup opens |

The chat site then receives the **sealed** message from its own page, as it would any message. What the gateway does next (receipts, its own connections) is described in [extratunnel/desktop](https://github.com/extratunnel/desktop/blob/main/docs/privacy.md).

## Stored in the browser

In `chrome.storage.local` (not synced): the gateway address, the token, the switch state, the theme, sites you added, and the link between chat ids and the gateway's conversation names. No message text and no real values are stored by the extension. The token can't be read by web pages.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Settings and the list of chat ids. Local only |
| `alarms` | The heartbeat while no AI tab is open |
| `scripting` | To protect a site you add |
| `activeTab` | To read the address of the tab in front when the popup opens, for **Protect this site** |
| Site access: chatgpt.com, chat.openai.com, claude.ai, gemini.google.com | The covered sites |
| Site access: `127.0.0.1`, `localhost` | The gateway on this computer |
| Optional: other sites | Asked for one site at a time: a company gateway, or a chat site you add |

## Not in the extension

No analytics, no remote code, no fonts or scripts loaded from the network, no requests to ExtraTunnel's servers.

## Limits worth knowing

Restored values are on the page, so the site's own scripts can read them; features that send page text back (such as quoting part of a reply into a new message) can carry them out without passing the chat box. Text typed outside the chat box and plain text boxes (canvases, custom instructions in rich editors, chat titles) isn't sealed. Files, images and voice aren't sealed: files and images are stopped while the switch is on, voice isn't. The full list is in [guide.md](guide.md#known-limits).
